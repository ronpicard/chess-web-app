import type { BotKind } from './bots'
import type { SearchLimits } from './engine'

export interface Level {
  id: number
  name: string
  family: 'Simple bots' | 'Stockfish 19'
  blurb: string
  /** Rough playing strength, only where the engine is told to aim for one. */
  rating?: number
  play: { type: 'bot'; kind: BotKind; depth: number } | { type: 'stockfish'; elo: number | null; limits: SearchLimits }
}

const stockfish = (id: number, name: string, rating: number, blurb: string, movetime: number): Level => ({
  id,
  name,
  family: 'Stockfish 19',
  blurb,
  rating,
  play: { type: 'stockfish', elo: rating, limits: { movetime } },
})

/** Easiest first. The order is checked by games between neighbours: see README. */
export const LEVELS: Level[] = [
  {
    id: 1,
    name: 'Random',
    family: 'Simple bots',
    blurb: 'Plays any legal move. Good for learning the rules.',
    play: { type: 'bot', kind: 'random', depth: 0 },
  },
  {
    id: 2,
    name: 'Greedy',
    family: 'Simple bots',
    blurb: 'Takes the biggest piece it can and never looks ahead.',
    play: { type: 'bot', kind: 'greedy', depth: 0 },
  },
  {
    id: 3,
    name: 'Minimax 2',
    family: 'Simple bots',
    blurb: 'Looks two half-moves ahead. Seldom leaves a piece hanging.',
    play: { type: 'bot', kind: 'minimax', depth: 2 },
  },
  {
    id: 4,
    name: 'Minimax 3',
    family: 'Simple bots',
    blurb: 'Looks three half-moves ahead and spots simple tactics.',
    play: { type: 'bot', kind: 'minimax', depth: 3 },
  },
  stockfish(5, 'Casual', 1350, 'Stockfish, held back a lot. Slips up often.', 300),
  stockfish(6, 'Club', 1600, 'Solid, with a mistake or two each game.', 300),
  stockfish(7, 'Tournament', 1900, 'Punishes loose pieces and weak kings.', 400),
  stockfish(8, 'Expert', 2200, 'Few mistakes, and none of them big.', 500),
  stockfish(9, 'Master', 2600, 'You will need a plan and some luck.', 700),
  {
    id: 10,
    name: 'Full strength',
    family: 'Stockfish 19',
    blurb: 'No limits. Stronger than any human player.',
    play: { type: 'stockfish', elo: null, limits: { movetime: 1500 } },
  },
]

export const DEFAULT_LEVEL = 3
export const getLevel = (id: number): Level => LEVELS.find((level) => level.id === id) ?? LEVELS[DEFAULT_LEVEL - 1]
