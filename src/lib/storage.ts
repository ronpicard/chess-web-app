import type { Color } from './game'
import { isPlayable } from './game'
import { DEFAULT_LEVEL, LEVELS } from './levels'

export const BOARD_COLORS = ['walnut', 'slate', 'contrast'] as const
export type BoardColors = (typeof BOARD_COLORS)[number]

export interface Settings {
  evaluation: boolean
  legalMoves: boolean
  sound: boolean
  boardColors: BoardColors
}

export interface SavedGame {
  moves: string[]
  resignedBy: Color | null
  player: Color
  levelId: number
}

export const DEFAULT_SETTINGS: Settings = { evaluation: true, legalMoves: true, sound: true, boardColors: 'walnut' }
export const NEW_GAME: SavedGame = { moves: [], resignedBy: null, player: 'w', levelId: DEFAULT_LEVEL }

const isColor = (value: unknown): value is Color => value === 'w' || value === 'b'

function read(key: string): Record<string, unknown> {
  // Storage can be blocked, for example inside an embedded page.
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? '{}')
    return value && typeof value === 'object' ? (value as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // The game still works, it just won't be remembered.
  }
}

export function loadSettings(): Settings {
  const saved = read('ai-chess:settings')
  const flag = (key: 'evaluation' | 'legalMoves' | 'sound') =>
    typeof saved[key] === 'boolean' ? saved[key] : DEFAULT_SETTINGS[key]
  return {
    evaluation: flag('evaluation'),
    legalMoves: flag('legalMoves'),
    sound: flag('sound'),
    boardColors: BOARD_COLORS.find((name) => name === saved.boardColors) ?? DEFAULT_SETTINGS.boardColors,
  }
}

export function loadGame(): SavedGame {
  const saved = read('ai-chess:game')
  if (!isPlayable(saved.moves) || !isColor(saved.player)) return NEW_GAME
  return {
    moves: saved.moves,
    player: saved.player,
    resignedBy: isColor(saved.resignedBy) ? saved.resignedBy : null,
    levelId: LEVELS.some((level) => level.id === saved.levelId) ? (saved.levelId as number) : DEFAULT_LEVEL,
  }
}

export const saveSettings = (settings: Settings) => write('ai-chess:settings', settings)
export const saveGame = (game: SavedGame) => write('ai-chess:game', game)
