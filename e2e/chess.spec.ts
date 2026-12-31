import { expect, test as base, type Page } from '@playwright/test'

/** Fails any test that logs a warning or error. */
const test = base.extend<{ quiet: void }>({
  quiet: [
    async ({ page }, use) => {
      const problems: string[] = []
      page.on('console', (message) => {
        if (message.type() === 'error' || message.type() === 'warning') problems.push(message.text())
      })
      page.on('pageerror', (error) => problems.push(error.message))
      await use()
      expect(problems).toEqual([])
    },
    { auto: true },
  ],
})

interface Saved {
  moves: string
  player?: 'w' | 'b'
  levelId?: number
}

/** Opens the page with a game already under way. */
async function openGame(page: Page, { moves, player = 'w', levelId = 1 }: Saved) {
  await page.addInitScript(
    (game) => {
      if (!localStorage.getItem('ai-chess:game')) localStorage.setItem('ai-chess:game', JSON.stringify(game))
    },
    { moves: moves.split(' ').filter(Boolean), player, levelId, resignedBy: null },
  )
  await page.goto('./')
}

const square = (page: Page, name: string) => page.locator(`[data-square="${name}"]`)
const tapMove = async (page: Page, from: string, to: string) => {
  await square(page, from).click()
  await square(page, to).click()
}
const yourMove = (page: Page) => expect(page.locator('.status')).toContainText('Your move', { timeout: 15_000 })
const savedMoves = (page: Page) =>
  page.evaluate(() => (JSON.parse(localStorage.getItem('ai-chess:game')!) as { moves: string[] }).moves)

const FOOLS_MATE = 'f2f3 e7e5 g2g4'
const LONG_GAME = 'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1 f8e7 f1e1 b7b5 a4b3 d7d6 c2c3 e8g8 h2h3 c6a5 b3c2 c7c5 d2d4 d8c7'

for (const [width, height] of [
  [320, 568], [360, 640], [390, 750], [768, 1024], [1200, 750], [1280, 720], [1920, 1080], [844, 390], [700, 512], [1024, 1366],
]) {
  test(`everything fits at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await openGame(page, { moves: LONG_GAME })
    await yourMove(page)
    const inside = async (selector: string) => {
      for (const item of await page.locator(selector).all()) {
        const box = (await item.boundingBox())!
        expect(box.x, selector).toBeGreaterThanOrEqual(0)
        expect(box.y, selector).toBeGreaterThanOrEqual(0)
        expect(box.x + box.width, selector).toBeLessThanOrEqual(width)
        expect(box.y + box.height, selector).toBeLessThanOrEqual(height)
      }
    }
    for (const part of ['.board', '.evaluation', '.player', '.status', '.moves', '.actions button', '.top button']) await inside(part)
    const board = (await page.locator('.board').boundingBox())!
    expect(board.width).toBe(board.height)
    expect(board.width).toBeGreaterThan(Math.min(width, height) * 0.62)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    const panel = (await page.locator('.panel').boundingBox())!
    const table = (await page.locator('.table').boundingBox())!
    const apart = panel.y >= table.y + table.height - 1 || panel.x >= table.x + table.width - 1
    expect(apart, 'the panel must not cover the board').toBe(true)

    await page.getByRole('button', { name: 'New game' }).click()
    await expect(page.getByRole('button', { name: 'Start game' })).toBeInViewport({ ratio: 1 })
    expect(await page.evaluate(() => document.querySelector('dialog')!.scrollWidth <= document.querySelector('dialog')!.clientWidth)).toBe(true)
  })
}

test('tap a piece, see its moves, play one and get a reply', async ({ page }) => {
  await openGame(page, { moves: '' })
  await square(page, 'g1').click()
  await expect(page.locator('.square.target')).toHaveCount(2)
  await square(page, 'f3').click()
  await yourMove(page)
  expect(await savedMoves(page)).toHaveLength(2)
})

test('drag a piece, and drop one somewhere illegal', async ({ page }) => {
  await openGame(page, { moves: '' })
  await square(page, 'e2').dragTo(square(page, 'e5'))
  expect(await savedMoves(page)).toEqual([])
  await square(page, 'e2').dragTo(square(page, 'e4'))
  await expect.poll(() => savedMoves(page)).toContain('e2e4')
})

test('touch works', async ({ browser }) => {
  const context = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 750 } })
  const page = await context.newPage()
  await openGame(page, { moves: '' })
  await square(page, 'd2').tap()
  await square(page, 'd4').tap()
  await expect.poll(() => savedMoves(page)).toContain('d2d4')
  await context.close()
})

test('the opponent’s pieces and turn are off limits', async ({ page }) => {
  await openGame(page, { moves: '' })
  await square(page, 'e7').click()
  await expect(page.locator('.selected')).toHaveCount(0)
  await tapMove(page, 'e2', 'e4')
  // The reply takes at least a moment. Until then nothing can be picked up.
  await square(page, 'd2').click()
  await expect(page.locator('.selected')).toHaveCount(0)
})

test('castle, and take en passant', async ({ page }) => {
  await openGame(page, { moves: 'e2e4 e7e5 g1f3 b8c6 f1c4 f8c5' })
  await tapMove(page, 'e1', 'g1')
  await expect(square(page, 'f1')).toHaveAccessibleName(/White rook/)
  await page.evaluate(() => localStorage.setItem('ai-chess:game', JSON.stringify({ moves: ['e2e4', 'a7a6', 'e4e5', 'd7d5'], player: 'w', levelId: 1 })))
  await page.reload()
  await square(page, 'e5').click()
  await expect(square(page, 'd6')).toHaveClass(/capture/)
  await square(page, 'd6').click()
  await expect(square(page, 'd5')).toHaveAccessibleName('d5, empty')
})

test('promotion asks which piece, and can be cancelled', async ({ page }) => {
  const race = 'a2a4 b7b5 a4b5 a7a6 b5a6 c8b7 a6b7 h7h6'
  await openGame(page, { moves: race })
  await tapMove(page, 'b7', 'a8')
  const picker = page.getByRole('dialog', { name: 'Choose what the pawn becomes' })
  await expect(picker.getByRole('button', { name: 'queen' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(picker).toBeHidden()
  await tapMove(page, 'b7', 'a8')
  await picker.getByRole('button', { name: 'knight' }).click()
  await expect(square(page, 'a8')).toHaveAccessibleName(/White knight/)
  expect(await savedMoves(page)).toContain('b7a8n')
})

test('play with only the keyboard', async ({ page }) => {
  await openGame(page, { moves: '' })
  await square(page, 'e2').focus()
  await page.keyboard.press('Enter')
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('ArrowUp')
  await expect(square(page, 'e4')).toBeFocused()
  await page.keyboard.press('Enter')
  await yourMove(page)
  expect(await savedMoves(page)).toContain('e2e4')
  await page.keyboard.press('Control+z')
  await expect.poll(() => savedMoves(page)).toEqual([])
})

test('undo while the opponent is thinking cancels its move', async ({ page }) => {
  await openGame(page, { moves: '', levelId: 10 })
  await tapMove(page, 'e2', 'e4')
  await expect(page.locator('.status')).toContainText('thinking')
  await page.getByRole('button', { name: 'Undo' }).click()
  await page.waitForTimeout(2500)
  expect(await savedMoves(page)).toEqual([])
})

test('play Black: the opponent opens and the board turns around', async ({ page }) => {
  await openGame(page, { moves: '' })
  await page.getByRole('button', { name: 'New game' }).click()
  await page.getByRole('radio', { name: /Casual/ }).check({ force: true })
  await page.getByRole('radio', { name: 'Black' }).check({ force: true })
  await page.getByRole('button', { name: 'Start game' }).click()
  await yourMove(page)
  expect(await savedMoves(page)).toHaveLength(1)
  const seven = (await square(page, 'e7').boundingBox())!
  const two = (await square(page, 'e2').boundingBox())!
  expect(seven.y).toBeGreaterThan(two.y)
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled()
  await page.getByRole('button', { name: 'Flip' }).click()
  expect((await square(page, 'e7').boundingBox())!.y).toBeLessThan((await square(page, 'e2').boundingBox())!.y)
})

test('hints point to the piece, then the move', async ({ page }) => {
  await openGame(page, { moves: 'e2e4 e7e5 d1h5 b8c6 f1c4 g8f6' })
  const hint = page.getByRole('button', { name: 'Hint' })
  await hint.click()
  await expect(page.locator('.status')).toContainText('Look at your queen on h5')
  await expect(square(page, 'h5')).toHaveClass(/hinted/)
  await hint.click()
  await expect(page.locator('.status')).toContainText('from h5 to f7')
  await expect(page.locator('.arrow')).toBeVisible()
})

test('looking back at earlier moves never changes the game', async ({ page }) => {
  await openGame(page, { moves: LONG_GAME })
  await yourMove(page)
  await page.keyboard.press('ArrowLeft')
  await page.getByRole('button', { name: 'First position' }).click()
  await square(page, 'e2').click()
  await expect(page.locator('.selected')).toHaveCount(0)
  await page.getByRole('button', { name: 'Back to the game' }).click()
  expect(await savedMoves(page)).toHaveLength(22)
})

test('lose, review the game, and try again from the mistake', async ({ page }) => {
  // Black to deliver fool's mate. Played as Black, then reviewed.
  await openGame(page, { moves: FOOLS_MATE, player: 'b' })
  await tapMove(page, 'd8', 'h4')
  await expect(page.locator('.status')).toContainText('You won by checkmate')
  await page.getByRole('button', { name: 'Review this game' }).click()
  await expect(page.locator('.report')).toBeVisible({ timeout: 20_000 })
  await expect(page.getByRole('row', { name: /Accuracy 100%/ })).toBeVisible()
  await page.getByRole('button', { name: 'White: pawn to g4, blunder' }).click()
  await expect(page.locator('.badge')).toHaveText('??')
  for (const [width, height] of [[320, 568], [390, 750], [844, 390]]) {
    await page.setViewportSize({ width, height })
    await expect(page.locator('.board')).toBeInViewport({ ratio: 1 })
    await expect(page.getByRole('button', { name: 'Previous move' })).toBeInViewport({ ratio: 1 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
  }

  await page.evaluate((moves) => localStorage.setItem('ai-chess:game', JSON.stringify({ moves: [...moves.split(' '), 'd8h4'], player: 'w', levelId: 1 })), FOOLS_MATE)
  await page.reload()
  await expect(page.locator('.status')).toContainText('You lost by checkmate')
  await page.getByRole('button', { name: 'Review this game' }).click()
  await page.getByRole('button', { name: 'White: pawn to g4, blunder' }).click({ timeout: 20_000 })
  await page.getByRole('button', { name: 'Try again from here' }).click()
  await yourMove(page)
  expect(await savedMoves(page)).toEqual(['f2f3', 'e7e5'])
})

for (const width of [290, 367, 700, 1127]) {
  test(`embedded at ${width}px, the top right corner stays clear`, async ({ page, baseURL }) => {
    await page.goto('./')
    await page.setContent(`<iframe src="${baseURL}" style="width:${width}px;height:640px;border:0"></iframe>`)
    const frame = page.locator('iframe')
    const edge = (await frame.boundingBox())!.x + width
    for (const name of ['New game', 'Settings']) {
      const box = (await page.frameLocator('iframe').getByRole('button', { name }).boundingBox())!
      expect(box.x + box.width).toBeLessThanOrEqual(edge - 104)
      expect(box.x).toBeGreaterThanOrEqual(0)
    }
  })
}

test('resigning takes two presses', async ({ page }) => {
  await openGame(page, { moves: 'e2e4 e7e5' })
  await page.getByRole('button', { name: 'Resign' }).click()
  await expect(page.locator('.status')).toContainText('Your move')
  await page.getByRole('button', { name: 'Sure?' }).click()
  await expect(page.locator('.status')).toContainText('You resigned')
})

test('the game and settings survive a reload', async ({ page }) => {
  await openGame(page, { moves: 'e2e4 e7e5' })
  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('switch', { name: /Evaluation bar/ }).uncheck()
  await page.keyboard.press('Escape')
  await expect(page.locator('.evaluation')).toHaveCount(0)
  await page.reload()
  await expect(page.locator('.evaluation')).toHaveCount(0)
  await expect(square(page, 'e4')).toHaveAccessibleName(/White pawn/)
})

base('says so when the engine can’t load, and recovers', async ({ page }) => {
  await page.route('**/*.wasm', (route) => route.abort())
  await openGame(page, { moves: '', levelId: 10 })
  await expect(page.getByRole('alert')).toContainText('didn’t load')
  await page.unroute('**/*.wasm')
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.locator('.evaluation-text')).not.toBeEmpty({ timeout: 15_000 })
})
