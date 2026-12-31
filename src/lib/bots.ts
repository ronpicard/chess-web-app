import { Chess, type Move, type PieceSymbol } from 'chess.js'
import { toUci } from './game'

export type BotKind = 'random' | 'greedy' | 'minimax'
type Random = () => number

const VALUES: Record<PieceSymbol, number> = { p: 100, n: 310, b: 325, r: 500, q: 900, k: 0 }
const MATE = 100_000

const pick = <T>(items: T[], random: Random): T => items[Math.floor(random() * items.length)]

export function randomMove(chess: Chess, random: Random = Math.random): Move {
  return pick(chess.moves({ verbose: true }), random)
}

/** Takes the most valuable piece it can reach, without checking what happens next. */
export function greedyMove(chess: Chess, random: Random = Math.random): Move {
  const moves = chess.moves({ verbose: true })
  const gain = (move: Move) =>
    (move.captured ? VALUES[move.captured] : 0) + (move.promotion ? VALUES[move.promotion] : 0)
  const best = Math.max(...moves.map(gain))
  return pick(
    moves.filter((move) => gain(move) === best),
    random,
  )
}

/** Material, plus a small nudge toward the center and toward pushing pawns. Positive is good for White. */
export function evaluate(chess: Chess): number {
  let score = 0
  chess.board().forEach((row, rowIndex) => {
    row.forEach((piece, file) => {
      if (!piece) return
      const centre = 3.5 - Math.max(Math.abs(file - 3.5), Math.abs(rowIndex - 3.5))
      const advance = piece.color === 'w' ? 6 - rowIndex : rowIndex - 1
      const place =
        piece.type === 'p' ? advance * 4 + (file === 3 || file === 4 ? 8 : 0) : piece.type === 'k' ? -centre * 8 : centre * 8
      score += (piece.color === 'w' ? 1 : -1) * (VALUES[piece.type] + place)
    })
  })
  return score
}

/** Captures first: finding good moves early lets alpha-beta skip more of the tree. */
const promise = (move: Move) =>
  (move.captured ? 10 * VALUES[move.captured] - VALUES[move.piece] + 1000 : 0) + (move.promotion === 'q' ? 9000 : 0)
const ordered = (chess: Chess) => chess.moves({ verbose: true }).sort((a, b) => promise(b) - promise(a))

/** Negamax form of minimax: the score is always from the side to move. */
function search(chess: Chess, depth: number, alpha: number, beta: number): number {
  // Listing moves is the slow part. At the last ply only a check can be mate, so skip it otherwise.
  if (depth === 0 && !chess.isCheck()) return chess.turn() === 'w' ? evaluate(chess) : -evaluate(chess)
  const moves = ordered(chess)
  if (moves.length === 0) return chess.isCheck() ? -MATE - depth : 0
  if (chess.isThreefoldRepetition() || chess.isDrawByFiftyMoves() || chess.isInsufficientMaterial()) return 0
  if (depth === 0) return chess.turn() === 'w' ? evaluate(chess) : -evaluate(chess)
  for (const move of moves) {
    chess.move(move)
    const score = -search(chess, depth - 1, -beta, -alpha)
    chess.undo()
    if (score >= beta) return beta
    alpha = Math.max(alpha, score)
  }
  return alpha
}

/** Minimax with alpha-beta pruning. Always returns a move, even when every one of them loses. */
export function minimaxMove(chess: Chess, depth: number, random: Random = Math.random): Move {
  // Shuffled first, so equal moves are not always played in the same order.
  const moves = ordered(chess)
    .map((move) => ({ move, key: random() }))
    .sort((a, b) => promise(b.move) - promise(a.move) || a.key - b.key)
    .map(({ move }) => move)
  let best = moves[0]
  let alpha = -Infinity
  for (const move of moves) {
    chess.move(move)
    const score = -search(chess, depth - 1, -Infinity, -alpha)
    chess.undo()
    if (score > alpha) {
      alpha = score
      best = move
    }
  }
  return best
}

export interface BotRequest {
  kind: BotKind
  depth: number
  moves: string[]
}

export function chooseBotMove(chess: Chess, kind: BotKind, depth: number, random: Random = Math.random): string {
  if (kind === 'random') return toUci(randomMove(chess, random))
  if (kind === 'greedy') return toUci(greedyMove(chess, random))
  return toUci(minimaxMove(chess, depth, random))
}
