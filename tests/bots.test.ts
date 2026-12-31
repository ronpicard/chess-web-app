import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { chooseBotMove, evaluate } from '../src/lib/bots'

const move = (fen: string, kind: 'random' | 'greedy' | 'minimax', depth = 3) => {
  const chess = new Chess(fen)
  const uci = chooseBotMove(chess, kind, depth, () => 0.3)
  // Searching must leave the position as it was.
  expect(chess.fen()).toBe(new Chess(fen).fen())
  return uci
}

describe('minimax', () => {
  it('finds mate in one and mate in two', () => {
    expect(move('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', 'minimax', 1)).toBe('a1a8')
    const first = move('7k/8/8/8/8/8/R7/1R4K1 w - - 0 1', 'minimax', 3)
    expect(['a2a7', 'b1b7', 'a2g2', 'b1g1']).toContain(first)
  })
  it('still moves when every move loses to mate', () => {
    // The old version returned nothing here, and the game froze.
    expect(move('7k/R7/8/8/8/8/8/1R4K1 b - - 0 1', 'minimax', 3)).toBe('h8g8')
  })
  it('does not take a defended pawn with its queen', () => {
    expect(move('4k3/2p5/3p4/8/8/8/3Q4/4K3 w - - 0 1', 'minimax', 2)).not.toBe('d2d6')
  })
  it('promotes, and picks a knight when a queen would be worse', () => {
    expect(move('7k/P7/8/8/8/8/8/K7 w - - 0 1', 'minimax', 2)).toBe('a7a8q')
    expect(move('6r1/5P1k/6pp/8/8/8/6q1/K7 w - - 0 1', 'minimax', 1)).toMatch(/^f7g8/)
  })
})

it('greedy takes the biggest piece', () => {
  expect(move('4k3/8/8/3q1p2/4P3/8/8/4K3 w - - 0 1', 'greedy')).toBe('e4d5')
})

it('random only plays legal moves', () => {
  expect(move('k7/8/1K6/8/8/8/8/7R b - - 0 1', 'random')).toBe('a8b8')
})

it('the start position is even', () => expect(evaluate(new Chess())).toBe(0))
