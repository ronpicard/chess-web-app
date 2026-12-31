import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { Color } from '../lib/game'
import { LEVELS } from '../lib/levels'
import { BOARD_COLORS, type BoardColors, type Settings } from '../lib/storage'
import { Icon } from './icons'
import { PieceImage } from './Piece'

function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    if (!dialog || dialog.open) return
    dialog.showModal()
    // Starts on the current choice, which also scrolls it into view.
    dialog.querySelector<HTMLElement>(':checked')?.focus()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onClose={onClose}
      onClick={(event) => event.target === event.currentTarget && event.currentTarget.close()}
      onKeyDown={(event) => event.stopPropagation()}
    >
      <div className="dialog-body">
        <header>
          <h2>{title}</h2>
          <button type="button" className="plain" aria-label="Close" onClick={() => ref.current?.close()}>
            <Icon name="close" />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  )
}

const SIDES = [
  { value: 'w', label: 'White' },
  { value: 'random', label: 'Random' },
  { value: 'b', label: 'Black' },
] as const

export function NewGameDialog({
  levelId,
  player,
  unfinished,
  onStart,
  onClose,
}: {
  levelId: number
  player: Color
  unfinished: boolean
  onStart: (player: Color, levelId: number) => void
  onClose: () => void
}) {
  const [level, setLevel] = useState(levelId)
  const [side, setSide] = useState<(typeof SIDES)[number]['value']>(player)
  const families = [...new Set(LEVELS.map((item) => item.family))]
  return (
    <Dialog title="New game" onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          onStart(side === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : side, level)
        }}
      >
        <div className="dialog-scroll">
          {families.map((family) => (
            <fieldset key={family} className="levels">
              <legend>{family}</legend>
              {LEVELS.filter((item) => item.family === family).map((item) => (
                <label key={item.id} className="level">
                  <input
                    type="radio"
                    name="level"
                    checked={item.id === level}
                    onChange={() => setLevel(item.id)}
                  />
                  <span className="level-number">{item.id}</span>
                  <span className="level-text">
                    <b>{item.name}</b>
                    {item.rating && <small> about {item.rating}</small>}
                    <span>{item.blurb}</span>
                  </span>
                </label>
              ))}
            </fieldset>
          ))}
        </div>
        <footer>
          <fieldset className="sides">
            <legend>Play as</legend>
            {SIDES.map(({ value, label }) => (
              <label key={value}>
                <input type="radio" name="side" checked={value === side} onChange={() => setSide(value)} />
                <span>
                  <span className="side-pieces" aria-hidden="true">
                    {value !== 'b' && <PieceImage color="w" type="k" />}
                    {value !== 'w' && <PieceImage color="b" type="k" />}
                  </span>
                  {label}
                </span>
              </label>
            ))}
          </fieldset>
          <button type="submit" className="button primary">
            Start game
          </button>
          {unfinished && <p className="note">This replaces the game you’re playing.</p>}
        </footer>
      </form>
    </Dialog>
  )
}

const COLOR_NAMES: Record<BoardColors, string> = { walnut: 'Walnut', slate: 'Slate', contrast: 'High contrast' }

export function SettingsDialog({
  settings,
  onChange,
  onClose,
}: {
  settings: Settings
  onChange: (settings: Settings) => void
  onClose: () => void
}) {
  const toggle = (key: 'evaluation' | 'legalMoves' | 'sound', label: string, help: string) => (
    <label className="switch">
      <span>
        <b>{label}</b>
        <span>{help}</span>
      </span>
      <input
        type="checkbox"
        role="switch"
        checked={settings[key]}
        onChange={(event) => onChange({ ...settings, [key]: event.target.checked })}
      />
    </label>
  )
  return (
    <Dialog title="Settings" onClose={onClose}>
      <div className="dialog-scroll">
        {toggle('evaluation', 'Evaluation bar', 'Shows who is winning, according to Stockfish.')}
        {toggle('legalMoves', 'Show legal moves', 'Marks where the piece you picked up can go.')}
        {toggle('sound', 'Move sounds', 'A soft knock for each move.')}
        <fieldset className="board-colors">
          <legend>Board</legend>
          {BOARD_COLORS.map((name) => (
            <label key={name}>
              <input
                type="radio"
                name="board"
                checked={settings.boardColors === name}
                onChange={() => onChange({ ...settings, boardColors: name })}
              />
              <span>
                <span className="swatch" data-board={name} aria-hidden="true" />
                {COLOR_NAMES[name]}
              </span>
            </label>
          ))}
        </fieldset>
        <p className="note">
          Keyboard: arrow keys step through the moves, or move around the board when it has focus. Ctrl+Z or ⌘Z takes a
          move back.
        </p>
        <p className="note credits">
          Free software under the GPL v3. <a href="https://github.com/ronpicard/chess-web-app">Source code</a>. Engine:{' '}
          <a href="https://github.com/nmrugg/stockfish.js">Stockfish.js 19</a>. Rules:{' '}
          <a href="https://github.com/jhlywa/chess.js">chess.js</a>. Pieces by Colin M.L. Burnett.
        </p>
      </div>
    </Dialog>
  )
}
