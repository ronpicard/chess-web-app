// @vitest-environment jsdom
import { beforeEach, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, loadGame, loadSettings, NEW_GAME, saveGame, saveSettings } from '../src/lib/storage'
import { gameReducer } from '../src/useChessGame'

beforeEach(() => localStorage.clear())

it('ignores illegal moves and replies meant for an earlier position', () => {
  const game = { ...NEW_GAME, moves: ['e2e4'] }
  expect(gameReducer(game, { type: 'move', uci: 'e7e5', ply: 1 }).moves).toEqual(['e2e4', 'e7e5'])
  expect(gameReducer(game, { type: 'move', uci: 'e7e5', ply: 0 })).toBe(game)
  expect(gameReducer(game, { type: 'move', uci: 'e7e2', ply: 1 })).toBe(game)
})

it('going back also takes back a resignation', () => {
  const game = gameReducer({ ...NEW_GAME, moves: ['e2e4', 'e7e5'] }, { type: 'resign' })
  expect(game.resignedBy).toBe('w')
  expect(gameReducer(game, { type: 'rewind', ply: 0 })).toEqual(NEW_GAME)
})

it('remembers the game and settings', () => {
  const game = { moves: ['e2e4'], resignedBy: null, player: 'b' as const, levelId: 7 }
  saveGame(game)
  saveSettings({ ...DEFAULT_SETTINGS, sound: false, boardColors: 'slate' })
  expect(loadGame()).toEqual(game)
  expect(loadSettings()).toEqual({ evaluation: true, legalMoves: true, sound: false, boardColors: 'slate' })
})

it('starts fresh when what was saved is damaged', () => {
  for (const bad of ['{', 'null', '{"moves":["e2e5"],"player":"w"}', '{"moves":[],"player":"x"}']) {
    localStorage.setItem('ai-chess:game', bad)
    expect(loadGame()).toEqual(NEW_GAME)
  }
  localStorage.setItem('ai-chess:settings', '{"sound":"yes","boardColors":"pink"}')
  expect(loadSettings()).toEqual(DEFAULT_SETTINGS)
})
