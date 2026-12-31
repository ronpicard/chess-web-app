import type { Score } from './engine'
import type { Color, Outcome } from './game'

/** Always from White's side: positive means White is better. */
export type Evaluation = Score

export function fromSideToMove(score: Score, turn: Color): Evaluation {
  if (turn === 'w') return score
  // `|| 0` avoids -0, which would print as "-0.0".
  return score.mate !== undefined ? { mate: -score.mate || 0 } : { cp: -score.cp || 0 }
}

/**
 * White's chance of winning, 0 to 100. Lichess fitted this curve to real games.
 * https://lichess.org/page/accuracy
 */
export function winChance(evaluation: Evaluation): number {
  if (evaluation.mate !== undefined) return evaluation.mate > 0 ? 100 : 0
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * evaluation.cp)) - 1)
}

export function outcomeChance(outcome: Outcome): number {
  return outcome.winner === 'w' ? 100 : outcome.winner === 'b' ? 0 : 50
}

export function formatEvaluation(evaluation: Evaluation): string {
  if (evaluation.mate !== undefined) return `${evaluation.mate < 0 ? '−' : ''}M${Math.abs(evaluation.mate)}`
  const pawns = Math.abs(evaluation.cp / 100).toFixed(1)
  return pawns === '0.0' ? '0.0' : `${evaluation.cp > 0 ? '+' : '−'}${pawns}`
}

export function describeEvaluation(evaluation: Evaluation): string {
  if (evaluation.mate !== undefined) {
    return `${evaluation.mate > 0 ? 'White' : 'Black'} has mate in ${Math.abs(evaluation.mate)}`
  }
  const size = Math.abs(evaluation.cp)
  if (size < 40) return 'The position is about even'
  const side = evaluation.cp > 0 ? 'White' : 'Black'
  return `${side} is ${size < 120 ? 'slightly better' : size < 300 ? 'better' : 'winning'}`
}
