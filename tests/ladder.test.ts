import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { chooseBotMove } from '../src/lib/bots'
import type { UciEngine } from '../src/lib/engine'
import { getOutcome, parseUci, replay, type Color } from '../src/lib/game'
import { getLevel, LEVELS, type Level } from '../src/lib/levels'
import { nodeStockfish } from './nodeStockfish'

/**
 * Plays each level against the next one up. Slow and a little random, so it is
 * off by default. LADDER=1-9 runs every pair, LADDER=5-7 only those.
 */
const [from, to] = (process.env.LADDER ?? '0-0').split('-').map(Number)
const GAMES = Number(process.env.GAMES ?? 4)
const MOVE_MS = 20
const OPENINGS = ['e2e4 e7e5', 'd2d4 d7d5', 'c2c4 e7e5', 'e2e4 c7c5', 'd2d4 g8f6', 'g1f3 d7d5']

describe.runIf(process.env.LADDER)('every level beats the one below it', () => {
  let engine: UciEngine
  let close: () => void
  beforeAll(() => {
    ;({ engine, close } = nodeStockfish())
  })
  afterAll(() => close())

  it.each(LEVELS.filter(({ id }) => id >= from && id <= to && id < LEVELS.length))(
    'level $id against the next',
    async (lower) => {
      const upper = getLevel(lower.id + 1)
      const choose = async (level: Level, moves: string[]) =>
        level.play.type === 'bot'
          ? chooseBotMove(replay({ moves }), level.play.kind, level.play.depth)
          : (await engine.search({ moves, elo: level.play.elo, limits: { movetime: MOVE_MS } })).bestMove!
      let score = 0
      for (let game = 0; game < GAMES; game++) {
        const upperColor: Color = game % 2 ? 'b' : 'w'
        const moves = OPENINGS[Math.floor(game / 2) % OPENINGS.length].split(' ')
        const chess = replay({ moves })
        while (!chess.isGameOver() && moves.length < 160) {
          const uci = await choose(chess.turn() === upperColor ? upper : lower, moves)
          chess.move(parseUci(uci))
          moves.push(uci)
        }
        let winner = getOutcome(chess, null)?.winner
        if (!chess.isGameOver()) {
          // Too long to finish, so let the engine judge who was winning.
          const { info } = await engine.search({ moves, limits: { depth: 12 } })
          const score = info!.score.mate !== undefined ? info!.score.mate * 1000 : info!.score.cp!
          if (Math.abs(score) > 250) winner = score > 0 === (chess.turn() === 'w') ? 'w' : 'b'
        }
        score += !winner ? 0.5 : winner === upperColor ? 1 : 0
      }
      console.log(`${upper.name} scored ${score}/${GAMES} against ${lower.name}`)
      expect(score / GAMES).toBeGreaterThan(0.5)
    },
    300_000,
  )
})
