import { describe, expect, it } from 'vitest'
import {
  buildPositions,
  describeMove,
  getOutcome,
  isPlayable,
  material,
  replay,
  toPgn,
  undoCount,
  type GameRecord,
} from '../src/lib/game'

const play = (moves: string, startFen?: string) => ({ moves: moves.split(' ').filter(Boolean), startFen })
const outcomeOf = (record: { moves: string[]; startFen?: string }) => getOutcome(replay(record), null)
const lastOf = (moves: string, startFen?: string) => buildPositions(play(moves, startFen)).at(-1)!
/** What the board shows, checked against the rules library square by square. */
const expectBoardToMatchRules = (record: { moves: string[]; startFen?: string }) => {
  const shown = buildPositions(record).at(-1)!.pieces.map(({ square, type, color }) => `${square}${color}${type}`)
  const real = replay(record).board().flat().filter((piece) => piece !== null)
  expect(shown.sort()).toEqual(real.map(({ square, type, color }) => `${square}${color}${type}`).sort())
}

describe('castling', () => {
  const OPEN = 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1'
  it.each([
    ['e1g1', 'g1', 'h1', 'f1'],
    ['e1c1', 'c1', 'a1', 'd1'],
  ])('White %s moves the king and the rook', (move, king, rookId, rookTo) => {
    const { pieces } = lastOf(move, OPEN)
    expect(pieces.find((piece) => piece.id === 'e1')?.square).toBe(king)
    expect(pieces.find((piece) => piece.id === rookId)?.square).toBe(rookTo)
    expectBoardToMatchRules(play(move, OPEN))
  })
  it.each(['e8g8', 'e8c8'])('Black %s matches the rules', (move) => {
    expectBoardToMatchRules(play(`a1b1 ${move}`, OPEN))
  })
  const canCastle = (fen: string, moves = '') =>
    replay(play(moves, fen)).moves({ square: 'e1', verbose: true }).filter((move) => move.isKingsideCastle() || move.isQueensideCastle())
      .map((move) => move.to)
  it('is not allowed through, into or out of check', () => {
    expect(canCastle('4kr2/8/8/8/8/8/8/4K2R w K - 0 1')).toEqual([])
    expect(canCastle('4k1r1/8/8/8/8/8/8/4K2R w K - 0 1')).toEqual([])
    expect(canCastle('4r1k1/8/8/8/8/8/8/4K2R w K - 0 1')).toEqual([])
  })
  it('is allowed when only the rook passes an attacked square', () => {
    expect(canCastle('1r2k3/8/8/8/8/8/8/R3K3 w Q - 0 1')).toEqual(['c1'])
  })
  it('is lost for good once the king or rook has moved', () => {
    expect(canCastle(OPEN, 'e1e2 a8b8 e2e1 b8a8')).toEqual([])
    expect(canCastle(OPEN, 'h1h2 a8b8 h2h1 b8a8')).toEqual(['c1'])
  })
})

describe('en passant', () => {
  it('removes the pawn that was passed, not one on the target square', () => {
    const position = lastOf('e2e4 a7a6 e4e5 d7d5 e5d6')
    expect(position.pieces.some((piece) => piece.id === 'd7')).toBe(false)
    expect(position.pieces.find((piece) => piece.id === 'e2')?.square).toBe('d6')
    expectBoardToMatchRules(play('e2e4 a7a6 e4e5 d7d5 e5d6'))
  })
  it('works for Black', () => expectBoardToMatchRules(play('a2a3 e7e5 a3a4 e5e4 d2d4 e4d3')))
  it('is only allowed straight away', () => {
    expect(isPlayable(['e2e4', 'a7a6', 'e4e5', 'd7d5', 'h2h3', 'h7h6', 'e5d6'])).toBe(false)
  })
  it('is not allowed when it would expose the king', () => {
    const chess = replay(play('e7e5', '8/4p1k1/8/K2P3r/8/8/8/8 b - - 0 1'))
    expect(chess.moves({ square: 'd5', verbose: true }).map((move) => move.to)).toEqual(['d6'])
  })
})

describe('promotion', () => {
  const FEN = '1n2k3/P7/8/8/8/8/8/4K3 w - - 0 1'
  it.each(['q', 'r', 'b', 'n'])('to %s, by moving and by capturing', (piece) => {
    for (const to of ['a8', 'b8']) {
      const position = lastOf(`a7${to}${piece}`, FEN)
      expect(position.pieces.find((item) => item.id === 'a7')).toMatchObject({ square: to, type: piece })
      expectBoardToMatchRules(play(`a7${to}${piece}`, FEN))
    }
  })
  it('needs a choice', () => expect(() => replay(play('a7a8', FEN))).toThrow())
})

describe('how games end', () => {
  it('finds check and the king in it', () => {
    const position = lastOf('e2e4 f7f6 d1h5')
    expect(position.checkedKing).toBe('e8')
    expect(outcomeOf(play('e2e4 f7f6 d1h5'))).toBeNull()
  })
  it('only allows moves that answer a check', () => {
    expect(replay(play('e2e4 f7f6 d1h5')).moves()).toEqual(['g6'])
  })
  it('checkmate names the winner', () => {
    expect(outcomeOf(play('f2f3 e7e5 g2g4 d8h4'))).toEqual({ winner: 'b', reason: 'checkmate' })
    expect(outcomeOf(play('e2e4 e7e5 d1h5 b8c6 f1c4 g8f6 h5f7'))).toEqual({ winner: 'w', reason: 'checkmate' })
  })
  it('stalemate is reported as stalemate, not just a draw', () => {
    expect(outcomeOf(play('b5c6', 'k7/P7/8/1K6/8/8/8/8 w - - 0 1'))).toBeNull()
    expect(outcomeOf(play('c5b6', 'k7/P7/8/2K5/8/8/8/8 w - - 0 1'))).toEqual({ winner: null, reason: 'stalemate' })
  })
  it('threefold repetition needs the whole game, and three times', () => {
    const shuffle = 'g1f3 g8f6 f3g1 f6g8'
    expect(outcomeOf(play(shuffle))).toBeNull()
    expect(outcomeOf(play(`${shuffle} ${shuffle}`))).toEqual({ winner: null, reason: 'threefold repetition' })
  })
  it('fifty moves without a capture or pawn move', () => {
    expect(outcomeOf(play('a1a2', '4k3/8/8/8/8/8/8/R3K3 w - - 98 80'))).toBeNull()
    expect(outcomeOf(play('a1a2', '4k3/8/8/8/8/8/8/R3K3 w - - 99 80'))).toEqual({ winner: null, reason: 'fifty-move rule' })
  })
  it('checkmate on the fiftieth move still wins', () => {
    expect(outcomeOf(play('a1a8', '7k/8/6K1/8/8/8/8/R7 w - - 99 80'))?.reason).toBe('checkmate')
  })
  it.each([
    ['king against king', '4k3/8/8/8/8/8/3p4/4K3 w - - 0 1', 'e1d2', true],
    ['a lone bishop', '4k3/8/8/8/8/8/3p4/2B1K3 w - - 0 1', 'c1d2', true],
    ['a lone knight', '4k3/8/8/8/8/8/3p4/1N2K3 w - - 0 1', 'b1d2', true],
    ['a rook', '4k3/8/8/8/8/8/3p4/3RK3 w - - 0 1', 'd1d2', false],
  ])('%s: enough to win?', (_name, fen, move, draw) => {
    expect(outcomeOf(play(move, fen))?.reason === 'insufficient material').toBe(draw)
  })
  it('resignation gives the other side the win, but never overrides the board', () => {
    expect(getOutcome(replay(play('e2e4')), 'w')).toEqual({ winner: 'b', reason: 'resignation' })
    expect(getOutcome(replay(play('f2f3 e7e5 g2g4 d8h4')), 'b')?.reason).toBe('checkmate')
  })
})

it('the board matches the rules through a long game of random moves', () => {
  let seed = 7
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let game = 0; game < 8; game++) {
    const moves: string[] = []
    const chess = replay({ moves })
    while (!chess.isGameOver() && moves.length < 160) {
      const options = chess.moves({ verbose: true })
      const move = options[Math.floor(random() * options.length)]
      chess.move(move)
      moves.push(move.lan)
    }
    expectBoardToMatchRules({ moves })
    const { pieces } = buildPositions({ moves }).at(-1)!
    expect(new Set(pieces.map((piece) => piece.id)).size).toBe(pieces.length)
  }
})

it('undo returns to the player’s own turn', () => {
  expect(undoCount(4, 'w', 'w')).toBe(2)
  expect(undoCount(3, 'b', 'w')).toBe(1)
  expect(undoCount(0, 'w', 'w')).toBe(0)
  // Playing Black, the opponent's opening move is not the player's to take back.
  expect(undoCount(1, 'b', 'b')).toBe(0)
})

it('counts captures and material', () => {
  const positions = buildPositions(play('e2e4 d7d5 e4d5 d8d5 b1c3 d5a5'))
  expect(material(positions[3], positions, 'w')).toEqual({ taken: ['p'], lead: 1 })
  expect(material(positions[6], positions, 'w')).toEqual({ taken: ['p'], lead: 0 })
})

it('describes moves in words', () => {
  const words = (moves: string) => describeMove(lastOf(moves).move!)
  expect(words('e2e4 d7d5 e4d5')).toBe('pawn takes pawn on d5')
  expect(words('f2f3 e7e5 g2g4 d8h4')).toBe('queen to h4, checkmate')
  expect(words('e2e4 e7e5 g1f3 g8f6 f1c4 f8c5 e1g1')).toBe('castles kingside')
})

it('rejects saved games that make no sense', () => {
  expect(isPlayable(['e2e4', 'e7e5'])).toBe(true)
  for (const bad of [null, 'e2e4', ['e2e5'], [1], ['']]) expect(isPlayable(bad)).toBe(false)
})

it('writes a PGN with the result', () => {
  const record: GameRecord = { moves: ['f2f3', 'e7e5', 'g2g4', 'd8h4'], resignedBy: null }
  const pgn = toPgn(record, { w: 'You', b: 'Greedy' }, new Date(2026, 0, 5))
  expect(pgn).toContain('[Date "2026.01.05"]')
  expect(pgn).toContain('1. f3 e5 2. g4 Qh4# 0-1')
  expect(toPgn({ moves: ['e2e4'], resignedBy: null }, { w: 'a', b: 'b' })).toMatch(/1\. e4 \*$/)
})
