import { useEffect, useRef, useState } from 'react'
import { Board } from './components/Board'
import { NewGameDialog, SettingsDialog } from './components/Dialogs'
import { EvaluationBar } from './components/EvaluationBar'
import { Icon } from './components/icons'
import { MoveList } from './components/MoveList'
import { PlayerStrip } from './components/PlayerStrip'
import { ReviewReport } from './components/ReviewReport'
import { colorName, describeMove, opposite, PIECE_NAMES, toPgn, type Color, type Outcome } from './lib/game'
import { getLevel } from './lib/levels'
import { GRADE_MARKS } from './lib/review'
import { playMoveSound } from './lib/sound'
import { loadSettings, saveSettings } from './lib/storage'
import { useChessGame, type ChessGame } from './useChessGame'

function resultText(outcome: Outcome, player: Color) {
  if (!outcome.winner) return `Draw by ${outcome.reason}`
  if (outcome.reason === 'resignation') return outcome.winner === player ? 'You won' : 'You resigned'
  return `${outcome.winner === player ? 'You won' : 'You lost'} by ${outcome.reason}`
}

export function App() {
  const [settings, setSettings] = useState(loadSettings)
  const [dialog, setDialog] = useState<'new' | 'settings' | null>(null)
  const [flipped, setFlipped] = useState(false)
  const game = useChessGame(settings.evaluation)
  const { player, opponent, position, positions, outcome, thinking, live, ply, lastPly, hint, show, undo, undoSteps } = game
  const level = getLevel(game.levelId)
  const orientation = flipped ? opponent : player
  const review = game.review.status === 'done' ? game.review.review : null
  const moveReview = review?.moves[ply - 1]

  useEffect(() => saveSettings(settings), [settings])

  // One knock per new move. Undo and stepping through the game stay quiet.
  const heard = useRef(lastPly)
  useEffect(() => {
    const move = positions[lastPly].move
    if (lastPly === heard.current + 1 && move && settings.sound) {
      playMoveSound(outcome ? 'end' : move.captured ? 'capture' : 'move')
    }
    heard.current = lastPly
  }, [lastPly, positions, outcome, settings.sound])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement || document.querySelector('dialog[open]')) return
      if ((event.ctrlKey || event.metaKey) && !event.shiftKey && event.key.toLowerCase() === 'z') {
        event.preventDefault()
        if (undoSteps) undo()
      } else if (event.ctrlKey || event.metaKey || event.altKey) {
        return
      } else if (event.key === 'ArrowLeft') show(ply - 1)
      else if (event.key === 'ArrowRight') show(ply + 1)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [ply, show, undo, undoSteps])

  const canMove = live && !outcome && !thinking
  const legalMoves = canMove ? game.chess.moves({ verbose: true }) : []
  const names = {
    [player]: 'You',
    [opponent]: `${level.name} (level ${level.id})`,
  } as Record<Color, string>
  const strip = (color: Color) => (
    <PlayerStrip
      name={color === player ? 'You' : level.name}
      detail={color === player ? colorName(color) : `Level ${level.id}`}
      rating={color === player ? undefined : level.rating}
      color={color}
      position={position}
      positions={positions}
      active={!outcome && position.turn === color}
    />
  )
  const reviewed = review?.positions[ply]

  return (
    <div className={`app${settings.evaluation ? '' : ' no-evaluation'}${review ? ' reviewed' : ''}`} data-board={settings.boardColors}>
      <header className="top">
        <h1>AI Chess</h1>
        <button type="button" className="button primary" onClick={() => setDialog('new')}>
          <Icon name="plus" />
          New game
        </button>
        <button type="button" className="plain" aria-label="Settings" onClick={() => setDialog('settings')}>
          <Icon name="settings" />
        </button>
      </header>

      <main>
        <section className="table" aria-label="Board">
          {strip(opposite(orientation))}
          <div className="board-row">
            {settings.evaluation && (
              <EvaluationBar
                evaluation={reviewed?.evaluation ?? game.evaluation}
                outcome={live ? outcome : null}
                orientation={orientation}
              />
            )}
            <Board
              position={position}
              orientation={orientation}
              moves={legalMoves}
              showLegalMoves={settings.legalMoves}
              hintSquare={hint?.move ? hint.move.slice(0, 2) : null}
              arrow={
                hint?.stage === 2
                  ? hint.move
                  : moveReview && moveReview.grade !== 'best' && moveReview.grade !== 'good'
                    ? moveReview.bestMove
                    : null
              }
              badge={
                moveReview && position.move && GRADE_MARKS[moveReview.grade]
                  ? { square: position.move.to, text: GRADE_MARKS[moveReview.grade], grade: moveReview.grade }
                  : null
              }
              onMove={game.play}
            />
          </div>
          {strip(orientation)}
        </section>

        <aside className="panel" aria-label="Game">
          <Status game={game} levelName={level.name} />
          <MoveList positions={positions} ply={ply} reviews={review?.moves ?? null} onShow={show} />
          {review && <ReviewReport key={game.moves.length} game={game} review={review} />}
          {outcome ? (
            <Finished game={game} onFlip={() => setFlipped((value) => !value)} pgn={() => toPgn(game, names as { w: string; b: string })} />
          ) : (
            <div className="actions">
              <button type="button" disabled={!undoSteps} onClick={undo}>
                <Icon name="undo" />
                Undo
              </button>
              <button type="button" disabled={thinking || hint?.stage === 2} onClick={game.askHint}>
                <Icon name="hint" />
                Hint
              </button>
              <button type="button" onClick={() => setFlipped((value) => !value)}>
                <Icon name="flip" />
                Flip
              </button>
              <Resign key={game.moves.length} disabled={lastPly === 0} onResign={game.resign} />
            </div>
          )}
        </aside>
      </main>

      {dialog === 'new' && (
        <NewGameDialog
          levelId={game.levelId}
          player={player}
          unfinished={lastPly > 0 && !outcome}
          onClose={() => setDialog(null)}
          onStart={(nextPlayer, nextLevel) => {
            setFlipped(false)
            game.newGame(nextPlayer, nextLevel)
            setDialog(null)
          }}
        />
      )}
      {dialog === 'settings' && (
        <SettingsDialog settings={settings} onChange={setSettings} onClose={() => setDialog(null)} />
      )}
    </div>
  )
}

function Status({ game, levelName }: { game: ChessGame; levelName: string }) {
  const { outcome, player, thinking, failure, live, ply, lastPly, hint, positions, show, retry } = game
  if (failure) {
    return (
      <div className="status alert" role="alert">
        <p>{failure}</p>
        <button type="button" className="button" onClick={retry}>
          Try again
        </button>
      </div>
    )
  }
  const last = positions[lastPly]
  const spoken = last.move ? `${last.move.color === player ? 'You' : levelName}: ${describeMove(last.move)}. ` : ''
  let text: string
  if (outcome) text = resultText(outcome, player)
  else if (thinking) text = `${levelName} is thinking…`
  else if (hint && !hint.move) text = 'Looking for a good move…'
  else if (hint?.move) {
    const from = hint.move.slice(0, 2)
    const piece = last.pieces.find((item) => item.square === from)
    text =
      hint.stage === 1
        ? `Look at your ${PIECE_NAMES[piece!.type]} on ${from}. Press Hint again to see the move.`
        : `Move your ${PIECE_NAMES[piece!.type]} from ${from} to ${hint.move.slice(2, 4)}.`
  } else text = last.checkedKing ? 'You’re in check. Your move.' : `Your move. You play ${colorName(player)}.`
  return (
    <div className={`status${thinking ? ' thinking' : ''}${outcome ? ' over' : ''}`}>
      <p aria-live="polite">
        <span className="visually-hidden">{spoken}</span>
        {text}
      </p>
      {!live && !outcome && (
        <button type="button" className="button" onClick={() => show(lastPly)}>
          Back to the game
        </button>
      )}
      {!live && outcome && <span className="ply">Move {Math.ceil(ply / 2)} of {Math.ceil(lastPly / 2)}</span>}
    </div>
  )
}

/** Two presses, so a stray tap can't end a game. */
function Resign({ disabled, onResign }: { disabled: boolean; onResign: () => void }) {
  const [asking, setAsking] = useState(false)
  return (
    <button
      type="button"
      className={asking ? 'asking' : undefined}
      disabled={disabled}
      onClick={() => (asking ? onResign() : setAsking(true))}
      onBlur={() => setAsking(false)}
    >
      <Icon name="flag" />
      {asking ? 'Sure?' : 'Resign'}
    </button>
  )
}

function Finished({ game, onFlip, pgn }: { game: ChessGame; onFlip: () => void; pgn: () => string }) {
  const [copied, setCopied] = useState<'yes' | 'no' | null>(null)
  const { review, undoSteps } = game
  return (
    <div className="finished">
      {review.status === 'running' && (
        <div className="progress">
          <label htmlFor="review-progress">
            Checking position {Math.min(review.done + 1, review.total)} of {review.total}
          </label>
          <progress id="review-progress" max={review.total} value={review.done} />
        </div>
      )}
      {review.status === 'failed' && <p role="alert">The review stopped because the chess engine didn’t load.</p>}
      {(review.status === 'none' || review.status === 'failed') && game.lastPly > 0 && (
        <button type="button" className="button primary" onClick={game.startReview}>
          {review.status === 'failed' ? 'Try the review again' : 'Review this game'}
        </button>
      )}
      <div className="finished-extra">
        {undoSteps > 0 && (
          <button type="button" className="button" onClick={game.undo}>
            <Icon name="undo" />
            Undo
          </button>
        )}
        <button type="button" className="button" onClick={onFlip}>
          <Icon name="flip" />
          Flip
        </button>
        <button
          type="button"
          className="button"
          onClick={() => {
            // writeText is missing on insecure pages and can be refused inside a frame.
            Promise.resolve()
              .then(() => navigator.clipboard.writeText(pgn()))
              .then(
                () => setCopied('yes'),
                () => setCopied('no'),
              )
          }}
        >
          <Icon name="copy" />
          <span aria-live="polite">{copied === 'yes' ? 'Copied' : copied === 'no' ? 'Couldn’t copy' : 'Copy PGN'}</span>
        </button>
      </div>
    </div>
  )
}
