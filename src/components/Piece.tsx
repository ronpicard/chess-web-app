import type { Color, PieceSymbol } from '../lib/game'
import bB from '../pieces/bB.svg'
import bK from '../pieces/bK.svg'
import bN from '../pieces/bN.svg'
import bP from '../pieces/bP.svg'
import bQ from '../pieces/bQ.svg'
import bR from '../pieces/bR.svg'
import wB from '../pieces/wB.svg'
import wK from '../pieces/wK.svg'
import wN from '../pieces/wN.svg'
import wP from '../pieces/wP.svg'
import wQ from '../pieces/wQ.svg'
import wR from '../pieces/wR.svg'

const IMAGES: Record<Color, Record<PieceSymbol, string>> = {
  w: { p: wP, n: wN, b: wB, r: wR, q: wQ, k: wK },
  b: { p: bP, n: bN, b: bB, r: bR, q: bQ, k: bK },
}

/** Decorative: the square or button around it carries the name. */
export function PieceImage({ color, type }: { color: Color; type: PieceSymbol }) {
  return <img src={IMAGES[color][type]} alt="" draggable={false} />
}
