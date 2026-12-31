import { Chess, DEFAULT_POSITION, type Color, type Move, type PieceSymbol, type Square } from 'chess.js'

export type { Color, PieceSymbol, Square }

/** A game is its moves. Everything else on screen is worked out from them. */
export interface GameRecord {
  /** Moves in UCI form, such as "e2e4" or "e7e8q". */
  moves: string[]
  resignedBy: Color | null
  startFen?: string
}

export type OutcomeReason =
  | 'checkmate'
  | 'stalemate'
  | 'threefold repetition'
  | 'fifty-move rule'
  | 'insufficient material'
  | 'resignation'

export interface Outcome {
  winner: Color | null
  reason: OutcomeReason
}

export interface PlacedPiece {
  /** Stays the same as the piece moves, so the board can slide it. */
  id: string
  square: Square
  type: PieceSymbol
  color: Color
}

/** The board after a given number of half-moves. */
export interface Position {
  ply: number
  fen: string
  turn: Color
  pieces: PlacedPiece[]
  move: Move | null
  checkedKing: Square | null
}

export const PROMOTION_PIECES = ['q', 'r', 'b', 'n'] as const
export type PromotionPiece = (typeof PROMOTION_PIECES)[number]

export const PIECE_NAMES: Record<PieceSymbol, string> = {
  p: 'pawn',
  n: 'knight',
  b: 'bishop',
  r: 'rook',
  q: 'queen',
  k: 'king',
}

export const opposite = (color: Color): Color => (color === 'w' ? 'b' : 'w')
export const colorName = (color: Color) => (color === 'w' ? 'White' : 'Black')
export const toUci = (move: { from: string; to: string; promotion?: string }) =>
  `${move.from}${move.to}${move.promotion ?? ''}`

export function parseUci(uci: string) {
  return { from: uci.slice(0, 2) as Square, to: uci.slice(2, 4) as Square, promotion: uci[4] }
}

/**
 * Replays every move instead of loading a FEN. A FEN has no history,
 * so a game rebuilt from one can never see a threefold repetition.
 */
export function replay(record: Pick<GameRecord, 'moves' | 'startFen'>): Chess {
  const chess = new Chess(record.startFen ?? DEFAULT_POSITION)
  for (const uci of record.moves) chess.move(parseUci(uci))
  return chess
}

export function getOutcome(chess: Chess, resignedBy: Color | null): Outcome | null {
  if (chess.isCheckmate()) return { winner: opposite(chess.turn()), reason: 'checkmate' }
  if (chess.isStalemate()) return { winner: null, reason: 'stalemate' }
  if (chess.isInsufficientMaterial()) return { winner: null, reason: 'insufficient material' }
  if (chess.isThreefoldRepetition()) return { winner: null, reason: 'threefold repetition' }
  if (chess.isDrawByFiftyMoves()) return { winner: null, reason: 'fifty-move rule' }
  if (resignedBy) return { winner: opposite(resignedBy), reason: 'resignation' }
  return null
}

function startingPieces(chess: Chess): PlacedPiece[] {
  return chess
    .board()
    .flat()
    .filter((piece) => piece !== null)
    .map((piece) => ({ id: piece.square, ...piece }))
}

function movePieces(pieces: PlacedPiece[], move: Move): PlacedPiece[] {
  const rank = move.from[1]
  // En passant is the one capture that does not happen on the target square.
  const captured = move.isEnPassant() ? `${move.to[0]}${rank}` : move.captured ? move.to : null
  const rook = move.isKingsideCastle()
    ? { from: `h${rank}`, to: `f${rank}` as Square }
    : move.isQueensideCastle()
      ? { from: `a${rank}`, to: `d${rank}` as Square }
      : null
  return pieces
    .filter((piece) => piece.square !== captured)
    .map((piece) => {
      if (piece.square === move.from) return { ...piece, square: move.to, type: move.promotion ?? piece.type }
      if (rook && piece.square === rook.from) return { ...piece, square: rook.to }
      return piece
    })
}

export function buildPositions(record: Pick<GameRecord, 'moves' | 'startFen'>): Position[] {
  const chess = new Chess(record.startFen ?? DEFAULT_POSITION)
  const snapshot = (pieces: PlacedPiece[], move: Move | null, ply: number): Position => ({
    ply,
    fen: chess.fen(),
    turn: chess.turn(),
    pieces,
    move,
    checkedKing: chess.isCheck() ? (chess.findPiece({ type: 'k', color: chess.turn() })[0] ?? null) : null,
  })
  let pieces = startingPieces(chess)
  const positions = [snapshot(pieces, null, 0)]
  record.moves.forEach((uci, index) => {
    const move = chess.move(parseUci(uci))
    pieces = movePieces(pieces, move)
    positions.push(snapshot(pieces, move, index + 1))
  })
  return positions
}

/** How many half-moves to take back so that it is the player's turn again. Zero means there is nothing to undo. */
export function undoCount(moveCount: number, turn: Color, player: Color): number {
  const steps = turn === player ? 2 : 1
  return moveCount >= steps ? steps : 0
}

const VALUES: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }
const CAPTURE_ORDER: PieceSymbol[] = ['q', 'r', 'b', 'n', 'p']

/** Pieces `color` has captured, and how far ahead it is in material. */
export function material(position: Position, positions: Position[], color: Color) {
  const taken: PieceSymbol[] = []
  for (const { move } of positions.slice(1, position.ply + 1)) {
    if (move?.captured && move.color === color) taken.push(move.captured)
  }
  taken.sort((a, b) => CAPTURE_ORDER.indexOf(a) - CAPTURE_ORDER.indexOf(b))
  const lead = position.pieces.reduce(
    (sum, piece) => sum + (piece.color === color ? VALUES[piece.type] : -VALUES[piece.type]),
    0,
  )
  return { taken, lead: Math.max(0, lead) }
}

/** Rejects saved games that no longer make sense, instead of crashing on them. */
export function isPlayable(moves: unknown): moves is string[] {
  if (!Array.isArray(moves) || !moves.every((move) => typeof move === 'string')) return false
  try {
    replay({ moves })
    return true
  } catch {
    return false
  }
}

/** "Knight takes f3, check", for screen readers. */
export function describeMove(move: Move): string {
  const suffix = move.san.endsWith('#') ? ', checkmate' : move.san.endsWith('+') ? ', check' : ''
  if (move.isKingsideCastle()) return `castles kingside${suffix}`
  if (move.isQueensideCastle()) return `castles queenside${suffix}`
  const action = move.captured ? `takes ${PIECE_NAMES[move.captured]} on` : 'to'
  const promotion = move.promotion ? `, becomes a ${PIECE_NAMES[move.promotion]}` : ''
  return `${PIECE_NAMES[move.piece]} ${action} ${move.to}${promotion}${suffix}`
}

export function toPgn(record: GameRecord, names: { w: string; b: string }, date = new Date()): string {
  const chess = replay(record)
  const outcome = getOutcome(chess, record.resignedBy)
  const result = !outcome ? '*' : !outcome.winner ? '1/2-1/2' : outcome.winner === 'w' ? '1-0' : '0-1'
  const pad = (value: number) => String(value).padStart(2, '0')
  chess.setHeader('Event', 'AI Chess web app')
  chess.setHeader('Site', 'https://ronpicard.github.io/chess-web-app/')
  chess.setHeader('Date', `${date.getFullYear()}.${pad(date.getMonth() + 1)}.${pad(date.getDate())}`)
  chess.setHeader('White', names.w)
  chess.setHeader('Black', names.b)
  chess.setHeader('Result', result)
  return chess.pgn()
}

