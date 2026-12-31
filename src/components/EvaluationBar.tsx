import type { CSSProperties } from 'react'
import { describeEvaluation, formatEvaluation, outcomeChance, winChance, type Evaluation } from '../lib/evaluation'
import { colorName, type Color, type Outcome } from '../lib/game'

interface Props {
  evaluation: Evaluation | null
  outcome: Outcome | null
  orientation: Color
}

export function EvaluationBar({ evaluation, outcome, orientation }: Props) {
  const chance = outcome ? outcomeChance(outcome) : evaluation ? winChance(evaluation) : 50
  const text = outcome
    ? outcome.winner
      ? outcome.winner === 'w' ? '1–0' : '0–1'
      : '½–½'
    : evaluation
      ? formatEvaluation(evaluation)
      : ''
  const label = outcome
    ? outcome.winner
      ? `${colorName(outcome.winner)} won`
      : 'Drawn'
    : evaluation
      ? describeEvaluation(evaluation)
      : 'Not evaluated yet'
  // Leave a sliver for a side that is losing but still playing.
  const share = outcome ? chance : Math.min(97, Math.max(3, chance))
  return (
    <div
      className={`evaluation ${orientation === 'w' ? 'white-below' : 'black-below'}`}
      role="img"
      aria-label={`Evaluation: ${label}`}
      title={label}
      style={{ '--share': share / 100 } as CSSProperties}
    >
      <span className="evaluation-white" />
      <span className={`evaluation-text ${chance >= 50 ? 'on-white' : 'on-black'}`}>{text}</span>
    </div>
  )
}
