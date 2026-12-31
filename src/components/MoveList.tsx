import { useEffect, useRef } from 'react'
import { colorName, describeMove, type Position } from '../lib/game'
import { GRADE_MARKS, type MoveReview } from '../lib/review'
import { Icon } from './icons'

interface Props {
  positions: Position[]
  ply: number
  reviews: MoveReview[] | null
  onShow: (ply: number) => void
}

export function MoveList({ positions, ply, reviews, onShow }: Props) {
  const listRef = useRef<HTMLOListElement>(null)
  const last = positions.length - 1

  useEffect(() => {
    const list = listRef.current
    if (!list) return
    // Scrolls only the list. scrollIntoView would also scroll a page this app is embedded in.
    const centre = () => {
      const current = list.querySelector<HTMLElement>('[aria-current]')
      if (!current) return list.scrollTo({ top: 0 })
      const outer = list.getBoundingClientRect()
      const inner = current.getBoundingClientRect()
      list.scrollBy({ top: inner.top - outer.top - (outer.height - inner.height) / 2 })
    }
    // Runs once straight away, then whenever the list changes size, as it does when a review opens.
    const observer = new ResizeObserver(centre)
    observer.observe(list)
    return () => observer.disconnect()
  }, [ply, last])

  const rounds = []
  for (let index = 1; index <= last; index += 2) rounds.push(positions.slice(index, index + 2))

  return (
    <div className="moves">
      <button type="button" className="step first" aria-label="First position" disabled={ply === 0} onClick={() => onShow(0)}>
        <Icon name="first" />
      </button>
      <button type="button" className="step previous" aria-label="Previous move" disabled={ply === 0} onClick={() => onShow(ply - 1)}>
        <Icon name="previous" />
      </button>
      <ol ref={listRef} className="move-list" aria-label="Moves" tabIndex={-1}>
        {rounds.length === 0 && <li className="no-moves">Moves will appear here</li>}
        {rounds.map((round, index) => (
          <li key={index}>
            <span className="move-number">{index + 1}.</span>
            {round.map((position) => {
              const review = reviews?.[position.ply - 1]
              const mark = review ? GRADE_MARKS[review.grade] : ''
              const name = `${colorName(position.move!.color)}: ${describeMove(position.move!)}`
              return (
                <button
                  key={position.ply}
                  type="button"
                  aria-current={position.ply === ply ? 'true' : undefined}
                  aria-label={mark ? `${name}, ${review!.grade}` : name}
                  className={mark ? review!.grade : undefined}
                  onClick={() => onShow(position.ply)}
                >
                  {position.move!.san}
                  {mark && <b>{mark}</b>}
                </button>
              )
            })}
          </li>
        ))}
      </ol>
      <button type="button" className="step next" aria-label="Next move" disabled={ply === last} onClick={() => onShow(ply + 1)}>
        <Icon name="next" />
      </button>
      <button type="button" className="step last" aria-label="Latest position" disabled={ply === last} onClick={() => onShow(last)}>
        <Icon name="last" />
      </button>
    </div>
  )
}
