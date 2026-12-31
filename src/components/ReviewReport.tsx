import type { ChessGame } from '../useChessGame'
import { GRADES, type GameReview, type Grade, type MoveReview } from '../lib/review'

const GRADE_NAMES: Record<Grade, [string, string]> = {
  best: ['Best move', 'Best moves'],
  good: ['Good', 'Good'],
  inaccuracy: ['Inaccuracy', 'Inaccuracies'],
  mistake: ['Mistake', 'Mistakes'],
  blunder: ['Blunder', 'Blunders'],
}

const isSlip = (move: MoveReview) => move.grade !== 'best' && move.grade !== 'good'

export function ReviewReport({ game, review }: { game: ChessGame; review: GameReview }) {
  const { player, opponent, ply, show } = game
  const slips = review.moves.filter((move) => move.color === player && isSlip(move)).map((move) => move.ply)
  const nextSlip = slips.find((at) => at > ply)
  const previousSlip = slips.findLast((at) => at < ply)
  const count = (color: string, grade: Grade) =>
    review.moves.filter((move) => move.color === color && move.grade === grade).length
  const percent = (value: number | null) => (value === null ? '–' : `${Math.round(value)}%`)

  return (
    <div className="report">
      <EvaluationGraph review={review} ply={ply} onShow={show} />
      <div className="slips">
        <button type="button" className="button" disabled={previousSlip === undefined} onClick={() => show(previousSlip!)}>
          Previous slip
        </button>
        <button type="button" className="button" disabled={nextSlip === undefined} onClick={() => show(nextSlip!)}>
          {slips.length ? 'Next slip' : 'No slips'}
        </button>
      </div>
      <Comment game={game} review={review} />
      <table>
        <thead>
          <tr>
            <td />
            <th scope="col">You</th>
            <th scope="col">Opponent</th>
          </tr>
        </thead>
        <tbody>
          <tr className="accuracy">
            <th scope="row">Accuracy</th>
            <td>{percent(review.accuracy[player])}</td>
            <td>{percent(review.accuracy[opponent])}</td>
          </tr>
          {GRADES.map((grade) => (
            <tr key={grade} className={grade}>
              <th scope="row">{GRADE_NAMES[grade][1]}</th>
              <td>{count(player, grade)}</td>
              <td>{count(opponent, grade)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Comment({ game, review }: { game: ChessGame; review: GameReview }) {
  const { ply, position, player } = game
  const move = review.moves[ply - 1]
  if (!move || !position.move) {
    return <p className="comment">Step through the moves, or jump to where the game turned.</p>
  }
  const who = move.color === player ? 'You' : 'Your opponent'
  const number = `${Math.ceil(ply / 2)}${move.color === 'w' ? '.' : '…'}`
  return (
    <div className="comment">
      <p>
        <strong className={move.grade}>
          {number} {position.move.san}: {GRADE_NAMES[move.grade][0].toLowerCase()}
        </strong>{' '}
        {move.grade === 'best' && 'This is what the engine would play.'}
        {move.grade !== 'best' && move.bestSan && (
          <>
            {isSlip(move) && `${who} gave away ${Math.round(move.loss)}% of the winning chances. `}
            The engine prefers <b>{move.bestSan}</b>.
          </>
        )}
      </p>
      {move.color === player && isSlip(move) && (
        <button type="button" className="button" onClick={() => game.playFrom(ply - 1)}>
          Try again from here
        </button>
      )}
    </div>
  )
}

function EvaluationGraph({ review, ply, onShow }: { review: GameReview; ply: number; onShow: (ply: number) => void }) {
  const last = Math.max(1, review.positions.length - 1)
  const points = review.positions.map(({ chance }, index) => `${(index / last) * 100} ${100 - chance}`)
  return (
    <div className="graph">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <path className="graph-area" d={`M0 100 L${points.join(' L')} L100 100Z`} />
        <path className="graph-middle" d="M0 50H100" />
        <path className="graph-now" d={`M${(ply / last) * 100} 0V100`} />
      </svg>
      <input
        type="range"
        min={0}
        max={review.positions.length - 1}
        value={ply}
        aria-label="Position in the game"
        aria-valuetext={`Move ${Math.ceil(ply / 2)}, White’s winning chance ${Math.round(review.positions[ply].chance)}%`}
        onChange={(event) => onShow(Number(event.target.value))}
      />
    </div>
  )
}
