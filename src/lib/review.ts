import type { SearchResult, SearchRequest } from './engine'
import { fromSideToMove, outcomeChance, winChance, type Evaluation } from './evaluation'
import { getOutcome, replay, type Color, type GameRecord, type Position } from './game'
import { Chess } from 'chess.js'

export type Grade = 'best' | 'good' | 'inaccuracy' | 'mistake' | 'blunder'
export const GRADES: Grade[] = ['best', 'good', 'inaccuracy', 'mistake', 'blunder']
export const GRADE_MARKS: Record<Grade, string> = { best: '', good: '', inaccuracy: '?!', mistake: '?', blunder: '??' }

export interface PositionReview {
  /** White's winning chance, 0 to 100. */
  chance: number
  evaluation: Evaluation | null
  bestMove: string | null
}

export interface MoveReview {
  ply: number
  color: Color
  grade: Grade
  /** Winning chance given away, 0 to 100. */
  loss: number
  bestMove: string | null
  bestSan: string | null
}

export interface GameReview {
  positions: PositionReview[]
  moves: MoveReview[]
  accuracy: Record<Color, number | null>
}

export function gradeMove(loss: number, wasBest: boolean): Grade {
  if (wasBest) return 'best'
  if (loss >= 15) return 'blunder'
  if (loss >= 10) return 'mistake'
  if (loss >= 5) return 'inaccuracy'
  return 'good'
}

/** Lichess's curve from winning chance lost to accuracy. https://lichess.org/page/accuracy */
export function moveAccuracy(loss: number): number {
  return Math.min(100, Math.max(0, 103.1668 * Math.exp(-0.04354 * loss) - 3.1669))
}

export function buildReview(positions: Position[], reviews: PositionReview[]): GameReview {
  const moves = positions.slice(1).map((position, index): MoveReview => {
    const before = reviews[index]
    const after = reviews[index + 1]
    const color = positions[index].turn
    const played = position.move!
    const wasBest = `${played.from}${played.to}${played.promotion ?? ''}` === before.bestMove
    const drop = color === 'w' ? before.chance - after.chance : after.chance - before.chance
    // Two searches of neighbouring positions never agree exactly, so the engine's own choice costs nothing.
    const loss = wasBest ? 0 : Math.max(0, drop)
    return {
      ply: position.ply,
      color,
      grade: gradeMove(loss, wasBest),
      loss,
      bestMove: before.bestMove,
      bestSan: before.bestMove ? sanFor(positions[index].fen, before.bestMove) : null,
    }
  })
  const average = (color: Color) => {
    const own = moves.filter((move) => move.color === color)
    return own.length ? own.reduce((sum, move) => sum + moveAccuracy(move.loss), 0) / own.length : null
  }
  return { positions: reviews, moves, accuracy: { w: average('w'), b: average('b') } }
}

export function sanFor(fen: string, uci: string): string {
  const chess = new Chess(fen)
  return chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san
}

type Search = (request: SearchRequest) => Promise<SearchResult>

/** Looks at every position in the game, one after another. */
export async function reviewGame(
  record: GameRecord,
  positions: Position[],
  search: Search,
  { signal, onProgress }: { signal?: AbortSignal; onProgress?: (done: number, total: number) => void } = {},
): Promise<GameReview> {
  const reviews: PositionReview[] = []
  // A resigned game still has a normal last position, so only a finished board counts here.
  const outcome = getOutcome(replay(record), null)
  for (const position of positions) {
    if (outcome && position.ply === positions.length - 1) {
      reviews.push({ chance: outcomeChance(outcome), evaluation: null, bestMove: null })
    } else {
      const { bestMove, info } = await search({
        moves: record.moves.slice(0, position.ply),
        startFen: record.startFen,
        limits: { depth: 16, movetime: 400 },
        signal,
      })
      const evaluation = info ? fromSideToMove(info.score, position.turn) : null
      reviews.push({ chance: evaluation ? winChance(evaluation) : 50, evaluation, bestMove })
    }
    onProgress?.(reviews.length, positions.length)
  }
  return buildReview(positions, reviews)
}
