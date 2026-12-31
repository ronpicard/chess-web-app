import { useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import type { Move } from 'chess.js'
import {
  colorName,
  PIECE_NAMES,
  PROMOTION_PIECES,
  toUci,
  type Color,
  type PlacedPiece,
  type Position,
  type Square,
} from '../lib/game'
import { PieceImage } from './Piece'

const FILES = 'abcdefgh'
const DRAG_START_PX = 5

/** Column and row on screen, counted from the top left. */
export function squareToCell(square: string, orientation: Color) {
  const file = FILES.indexOf(square[0])
  const rank = Number(square[1])
  return orientation === 'w' ? { column: file, row: 8 - rank } : { column: 7 - file, row: rank - 1 }
}

export function cellToSquare(column: number, row: number, orientation: Color): Square | null {
  if (column < 0 || column > 7 || row < 0 || row > 7) return null
  return (orientation === 'w' ? `${FILES[column]}${8 - row}` : `${FILES[7 - column]}${row + 1}`) as Square
}

const cellStyle = (square: string, orientation: Color) => {
  const { column, row } = squareToCell(square, orientation)
  return { '--column': column, '--row': row } as CSSProperties
}

interface BoardProps {
  position: Position
  orientation: Color
  /** Legal moves the player may make now. Empty when the board is only being looked at. */
  moves: Move[]
  showLegalMoves: boolean
  hintSquare?: string | null
  arrow?: string | null
  badge?: { square: string; text: string; grade: string } | null
  onMove: (uci: string) => void
}

interface Drag {
  from: Square
  startX: number
  startY: number
  active: boolean
}

export function Board({ position, orientation, moves, showLegalMoves, hintSquare, arrow, badge, onMove }: BoardProps) {
  const boardRef = useRef<HTMLDivElement>(null)
  const drag = useRef<Drag | null>(null)
  const skipClick = useRef(false)
  const [picked, setPicked] = useState<{ fen: string; square: Square } | null>(null)
  const [promoting, setPromoting] = useState<{ fen: string; from: Square; to: Square } | null>(null)
  const [dragged, setDragged] = useState<{ square: Square; x: number; y: number; over: Square | null } | null>(null)
  const [focusSquare, setFocusSquare] = useState<Square>('e2')

  // Both belong to one position, so a new position drops them without an effect.
  const selected = picked?.fen === position.fen && moves.length ? picked.square : null
  const promotion = promoting?.fen === position.fen && moves.length ? promoting : null

  const pieceAt = new Map(position.pieces.map((piece) => [piece.square, piece]))
  const movable = new Set(moves.map((move) => move.from))
  const targets = new Map(moves.filter((move) => move.from === selected).map((move) => [move.to, move]))
  const mover = moves[0]?.color

  const tryMove = (from: Square, to: Square) => {
    const matches = moves.filter((move) => move.from === from && move.to === to)
    if (!matches.length) return false
    setPicked(null)
    if (matches.length > 1) setPromoting({ fen: position.fen, from, to })
    else onMove(toUci(matches[0]))
    return true
  }

  const activate = (square: Square) => {
    setFocusSquare(square)
    if (selected && square !== selected && tryMove(selected, square)) return
    setPicked(square !== selected && movable.has(square) ? { fen: position.fen, square } : null)
  }

  const squareUnder = (event: PointerEvent): Square | null => {
    const box = boardRef.current!.getBoundingClientRect()
    const size = box.width / 8
    return cellToSquare(Math.floor((event.clientX - box.left) / size), Math.floor((event.clientY - box.top) / size), orientation)
  }

  const onPointerDown = (event: PointerEvent) => {
    skipClick.current = false
    if (event.button !== 0 || !event.isPrimary || promotion) return
    const square = squareUnder(event)
    if (square && movable.has(square)) drag.current = { from: square, startX: event.clientX, startY: event.clientY, active: false }
  }

  const onPointerMove = (event: PointerEvent) => {
    const current = drag.current
    if (!current || !event.isPrimary) return
    if (!current.active) {
      if (Math.hypot(event.clientX - current.startX, event.clientY - current.startY) < DRAG_START_PX) return
      current.active = true
      boardRef.current!.setPointerCapture(event.pointerId)
      setPicked({ fen: position.fen, square: current.from })
    }
    const box = boardRef.current!.getBoundingClientRect()
    setDragged({
      square: current.from,
      x: event.clientX - box.left,
      y: event.clientY - box.top,
      over: squareUnder(event),
    })
  }

  const endDrag = (event: PointerEvent, drop: boolean) => {
    const current = drag.current
    drag.current = null
    setDragged(null)
    if (!current?.active) return
    skipClick.current = true
    // The click that follows a drag arrives before this runs.
    setTimeout(() => (skipClick.current = false))
    const square = drop ? squareUnder(event) : null
    // Dropped somewhere illegal, the piece goes back and stays picked up for tapping.
    if (square && square !== current.from) tryMove(current.from, square)
  }

  const onKeyDown = (event: KeyboardEvent, square: Square) => {
    if (event.key === 'Escape') {
      setPicked(null)
      return
    }
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key]
    if (!step) return
    event.preventDefault()
    event.stopPropagation()
    const { column, row } = squareToCell(square, orientation)
    const next = cellToSquare(column + step[0], row + step[1], orientation)
    if (!next) return
    setFocusSquare(next)
    boardRef.current?.querySelector<HTMLElement>(`[data-square="${next}"]`)?.focus()
  }

  const label = (square: Square, piece: PlacedPiece | undefined) => {
    const parts = [square, piece ? `${colorName(piece.color)} ${PIECE_NAMES[piece.type]}` : 'empty']
    if (square === selected) parts.push('selected')
    if (targets.has(square)) parts.push(piece ? 'can be taken' : 'can move here')
    if (square === position.checkedKing) parts.push('in check')
    return parts.join(', ')
  }

  const squares = Array.from({ length: 64 }, (_, index) => cellToSquare(index % 8, Math.floor(index / 8), orientation)!)

  return (
    <div
      ref={boardRef}
      className="board"
      role="group"
      aria-label="Chess board. Use the arrow keys to move around and Enter to pick up or place a piece."
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={(event) => endDrag(event, true)}
      onPointerCancel={(event) => endDrag(event, false)}
    >
      {squares.map((square, index) => {
        const { column, row } = squareToCell(square, orientation)
        const piece = pieceAt.get(square)
        const target = showLegalMoves && targets.has(square)
        const classes = [
          'square',
          (column + row) % 2 ? 'dark' : 'light',
          movable.has(square) && 'movable',
          (square === position.move?.from || square === position.move?.to) && 'recent',
          square === selected && 'selected',
          square === hintSquare && 'hinted',
          square === position.checkedKing && 'checked',
          target && (piece || targets.get(square)?.isEnPassant() ? 'capture' : 'target'),
          dragged?.over === square && targets.has(square) && 'over',
        ]
        return (
          <button
            key={square}
            type="button"
            data-square={square}
            className={classes.filter(Boolean).join(' ')}
            tabIndex={square === focusSquare ? 0 : -1}
            aria-label={label(square, piece)}
            onClick={() => {
              if (skipClick.current) skipClick.current = false
              else activate(square)
            }}
            onFocus={() => setFocusSquare(square)}
            onKeyDown={(event) => onKeyDown(event, square)}
          >
            {column === 0 && <span className="rank">{square[1]}</span>}
            {index >= 56 && <span className="file">{square[0]}</span>}
          </button>
        )
      })}

      <div className="pieces" aria-hidden="true">
        {/* A fixed order keeps React from moving nodes, which would cut the slide short. */}
        {[...position.pieces]
          .sort((a, b) => a.id.localeCompare(b.id))
          .map((piece) => {
            const held = dragged?.square === piece.square ? dragged : null
            return (
              <div
                key={piece.id}
                className={`piece${held ? ' held' : ''}`}
                style={
                  held
                    ? ({ '--x': `${held.x}px`, '--y': `${held.y}px` } as CSSProperties)
                    : cellStyle(piece.square, orientation)
                }
              >
                <PieceImage color={piece.color} type={piece.type} />
              </div>
            )
          })}
      </div>

      {arrow && <Arrow uci={arrow} orientation={orientation} />}
      {badge && (
        <span className={`badge ${badge.grade}`} style={cellStyle(badge.square, orientation)} aria-hidden="true">
          {badge.text}
        </span>
      )}

      {promotion && mover && (
        <PromotionPicker
          to={promotion.to}
          color={mover}
          orientation={orientation}
          onPick={(piece) => {
            setPromoting(null)
            onMove(`${promotion.from}${promotion.to}${piece}`)
          }}
          onCancel={() => setPromoting(null)}
        />
      )}
    </div>
  )
}

function Arrow({ uci, orientation }: { uci: string; orientation: Color }) {
  const from = squareToCell(uci.slice(0, 2), orientation)
  const to = squareToCell(uci.slice(2, 4), orientation)
  const [x1, y1, x2, y2] = [from.column + 0.5, from.row + 0.5, to.column + 0.5, to.row + 0.5]
  const length = Math.hypot(x2 - x1, y2 - y1)
  const angle = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI
  const neck = length - 0.42
  return (
    <svg className="arrow" viewBox="0 0 8 8" aria-hidden="true">
      <path
        transform={`translate(${x1} ${y1}) rotate(${angle})`}
        d={`M.3-.09H${neck}V-.26L${length - 0.02} 0 ${neck} .26V.09H.3Z`}
      />
    </svg>
  )
}

function PromotionPicker({
  to,
  color,
  orientation,
  onPick,
  onCancel,
}: {
  to: Square
  color: Color
  orientation: Color
  onPick: (piece: string) => void
  onCancel: () => void
}) {
  const { column, row } = squareToCell(to, orientation)
  return (
    <div className="promotion-shade" onClick={onCancel}>
      <div
        className={`promotion${row === 0 ? '' : ' upward'}`}
        style={{ '--column': column } as CSSProperties}
        role="dialog"
        aria-label="Choose what the pawn becomes"
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          event.stopPropagation()
          if (event.key === 'Escape') onCancel()
          const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0
          if (!step) return
          event.preventDefault()
          const sibling = step > 0 ? 'nextElementSibling' : 'previousElementSibling'
          ;((event.target as HTMLElement)[sibling] as HTMLElement | null)?.focus()
        }}
      >
        {(row === 0 ? PROMOTION_PIECES : [...PROMOTION_PIECES].reverse()).map((piece) => (
          <button
            key={piece}
            type="button"
            autoFocus={piece === 'q'}
            aria-label={PIECE_NAMES[piece]}
            title={PIECE_NAMES[piece]}
            onClick={() => onPick(piece)}
          >
            <PieceImage color={color} type={piece} />
          </button>
        ))}
      </div>
    </div>
  )
}
