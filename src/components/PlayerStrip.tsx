import { material, opposite, PIECE_NAMES, type Color, type Position } from '../lib/game'
import { PieceImage } from './Piece'

interface Props {
  name: string
  detail: string
  rating?: number
  color: Color
  position: Position
  positions: Position[]
  active: boolean
}

export function PlayerStrip({ name, detail, rating, color, position, positions, active }: Props) {
  const { taken, lead } = material(position, positions, color)
  return (
    <div className={`player${active ? ' active' : ''}`}>
      <span className="player-mark" aria-hidden="true">
        <PieceImage color={color} type="k" />
      </span>
      <span className="player-name">
        {name}{' '}
        <small>
          {detail}
          {rating && <span className="rating"> · about {rating}</span>}
        </small>
      </span>
      {taken.length > 0 && (
        <span className="taken" role="img" aria-label={`Has taken ${taken.map((type) => PIECE_NAMES[type]).join(', ')}`}>
          {taken.map((type, index) => (
            <span key={index} className={type === taken[index - 1] ? 'same' : ''}>
              <PieceImage color={opposite(color)} type={type} />
            </span>
          ))}
        </span>
      )}
      {lead > 0 && <span className="lead" aria-label={`Ahead by ${lead} in material`}>+{lead}</span>}
    </div>
  )
}
