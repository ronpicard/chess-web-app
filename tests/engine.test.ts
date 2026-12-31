import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { isAbort, parseInfo, UciEngine, type EngineTransport } from '../src/lib/engine'
import { buildPositions } from '../src/lib/game'
import { LEVELS } from '../src/lib/levels'
import { reviewGame } from '../src/lib/review'
import { nodeStockfish } from './nodeStockfish'

describe('parseInfo', () => {
  it('reads scores and lines', () => {
    expect(parseInfo('info depth 12 seldepth 18 multipv 1 score cp -31 nodes 9 pv e7e5 g1f3')).toEqual({
      depth: 12,
      score: { cp: -31 },
      pv: ['e7e5', 'g1f3'],
    })
    expect(parseInfo('info depth 3 score mate -2 pv a1a2')?.score).toEqual({ mate: -2 })
  })
  it('skips unfinished and unrelated lines', () => {
    expect(parseInfo('info depth 9 score cp 40 lowerbound nodes 1 pv e2e4')).toBeNull()
    expect(parseInfo('info string hello')).toBeNull()
    expect(parseInfo('bestmove e2e4')).toBeNull()
  })
})

function fakeEngine(reply: (command: string, say: (line: string) => void) => void) {
  const sent: string[] = []
  let fail: (error: Error) => void = () => {}
  const connect = async (): Promise<EngineTransport> => {
    let say: (line: string) => void = () => {}
    return {
      post: (command) => {
        sent.push(command)
        queueMicrotask(() => {
          if (command === 'uci') say('uciok')
          else if (command === 'isready') say('readyok')
          else reply(command, say)
        })
      },
      onLine: (listener) => (say = listener),
      onError: (listener) => (fail = listener),
      terminate: () => sent.push('terminate'),
    }
  }
  return { sent, connect, fail: (message: string) => fail(new Error(message)) }
}

describe('UciEngine', () => {
  it('stops a cancelled search before starting the next, and never mixes up answers', async () => {
    const { sent, connect } = fakeEngine((command, say) => {
      if (command === 'stop') say('bestmove a2a3')
      if (command === 'go depth 1') say('bestmove e2e4')
    })
    const engine = new UciEngine(connect)
    const controller = new AbortController()
    const slow = engine.search({ moves: [], limits: { depth: 30 }, signal: controller.signal })
    const next = engine.search({ moves: [], limits: { depth: 1 } })
    await new Promise((resolve) => setTimeout(resolve, 5))
    controller.abort()
    await expect(slow).rejects.toSatisfy(isAbort)
    await expect(next).resolves.toMatchObject({ bestMove: 'e2e4' })
    expect(sent.indexOf('stop')).toBeLessThan(sent.indexOf('go depth 1'))
  })
  it('skips a search cancelled while it waited', async () => {
    const { sent, connect } = fakeEngine((command, say) => command.startsWith('go') && say('bestmove e2e4'))
    const engine = new UciEngine(connect)
    await expect(engine.search({ moves: [], limits: { depth: 9 }, signal: AbortSignal.abort() })).rejects.toSatisfy(isAbort)
    expect(sent).not.toContain('go depth 9')
  })
  it('reports a crash, then recovers with a fresh engine', async () => {
    const fake = fakeEngine((command, say) => command === 'go depth 1' && say('bestmove e2e4'))
    const engine = new UciEngine(fake.connect)
    const doomed = engine.search({ moves: [], limits: { depth: 9 } })
    await new Promise((resolve) => setTimeout(resolve, 5))
    fake.fail('boom')
    await expect(doomed).rejects.toThrow('boom')
    await expect(engine.search({ moves: [], limits: { depth: 1 } })).resolves.toMatchObject({ bestMove: 'e2e4' })
    expect(fake.sent.filter((line) => line === 'uci')).toHaveLength(2)
  })
})

describe('the real Stockfish file this app ships', () => {
  let close: () => void
  let engine: UciEngine
  beforeAll(() => {
    ;({ engine, close } = nodeStockfish())
  })
  afterAll(() => close())

  it('plays mate in one at full strength', async () => {
    const result = await engine.search({ moves: ['f2f3', 'e7e5', 'g2g4'], limits: { depth: 8 } })
    expect(result).toMatchObject({ bestMove: 'd8h4', info: { score: { mate: 1 } } })
  })
  it('accepts every rating the levels use', async () => {
    for (const { play } of LEVELS) {
      if (play.type !== 'stockfish') continue
      const { bestMove } = await engine.search({ moves: ['e2e4'], elo: play.elo, limits: { movetime: 30 } })
      expect(bestMove).toMatch(/^[a-h][1-8][a-h][1-8]$/)
    }
  })
  it('reviews a game and finds the losing move', async () => {
    const record = { moves: ['e2e4', 'e7e5', 'd1h5', 'b8c6', 'f1c4', 'g8f6', 'h5f7'], resignedBy: null }
    const progress: number[] = []
    const review = await reviewGame(record, buildPositions(record), (request) => engine.search({ ...request, limits: { depth: 10 } }), {
      onProgress: (done) => progress.push(done),
    })
    expect(progress).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
    expect(review.moves[5]).toMatchObject({ color: 'b', grade: 'blunder' })
    expect(review.moves[6]).toMatchObject({ grade: 'best', bestSan: 'Qxf7#', loss: 0 })
    expect(review.positions.at(-1)!.chance).toBe(100)
    expect(review.accuracy.w!).toBeGreaterThan(review.accuracy.b!)
  }, 20_000)
})
