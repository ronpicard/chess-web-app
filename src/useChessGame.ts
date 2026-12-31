import { useCallback, useEffect, useMemo, useReducer, useState } from 'react'
import { isAbort } from './lib/engine'
import { fromSideToMove, type Evaluation } from './lib/evaluation'
import { buildPositions, getOutcome, isPlayable, opposite, replay, undoCount, type Color } from './lib/game'
import { getLevel } from './lib/levels'
import { chooseMove, stockfish } from './lib/players'
import { reviewGame, type GameReview } from './lib/review'
import { loadGame, saveGame, type SavedGame } from './lib/storage'

type Action =
  | { type: 'new'; player: Color; levelId: number }
  | { type: 'move'; uci: string; ply: number }
  | { type: 'rewind'; ply: number }
  | { type: 'resign' }

export function gameReducer(state: SavedGame, action: Action): SavedGame {
  switch (action.type) {
    case 'new':
      return { moves: [], resignedBy: null, player: action.player, levelId: action.levelId }
    case 'move': {
      // `ply` says which position the move was meant for, so a late reply can never land in another one.
      const moves = [...state.moves, action.uci]
      return action.ply === state.moves.length && isPlayable(moves) ? { ...state, moves } : state
    }
    case 'rewind':
      return { ...state, moves: state.moves.slice(0, action.ply), resignedBy: null }
    case 'resign':
      return { ...state, resignedBy: state.player }
  }
}

interface Analysis {
  evaluation: Evaluation
  /** Set once the search is finished. */
  bestMove: string | null
}

export type ReviewState =
  | { status: 'none' }
  | { status: 'running'; done: number; total: number }
  | { status: 'done'; review: GameReview }
  | { status: 'failed' }

const MIN_REPLY_MS = 450
const keyFor = (moves: string[]) => moves.join(' ')
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export function useChessGame(analyse: boolean) {
  const [game, dispatch] = useReducer(gameReducer, undefined, loadGame)
  const [viewPly, setViewPly] = useState<number | null>(null)
  const [analyses, setAnalyses] = useState<ReadonlyMap<string, Analysis>>(new Map())
  const [hint, setHint] = useState<{ key: string; stage: 1 | 2 } | null>(null)
  const [failure, setFailure] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [reviewRun, setReviewRun] = useState<{ moves: string[]; state: ReviewState } | null>(null)

  const { moves, player, levelId, resignedBy } = game
  const positions = useMemo(() => buildPositions({ moves }), [moves])
  const chess = useMemo(() => replay({ moves }), [moves])
  const outcome = useMemo(() => getOutcome(chess, resignedBy), [chess, resignedBy])
  const turn = chess.turn()
  const over = outcome !== null
  const thinking = !over && turn !== player
  const lastPly = moves.length
  const ply = viewPly === null ? lastPly : Math.min(viewPly, lastPly)
  const live = ply === lastPly
  const key = keyFor(moves)

  useEffect(() => saveGame(game), [game])

  // The opponent. Undo, resign and new game all change these inputs, which cancels the search.
  useEffect(() => {
    if (!thinking) return
    const controller = new AbortController()
    Promise.all([chooseMove(getLevel(levelId), moves, controller.signal), pause(MIN_REPLY_MS)])
      .then(([uci]) => {
        if (!controller.signal.aborted) dispatch({ type: 'move', uci, ply: moves.length })
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted || isAbort(error)) return
        console.warn('The opponent could not move:', error)
        setFailure('The chess engine didn’t load. Check your connection, then try again.')
      })
    return () => controller.abort()
  }, [thinking, moves, levelId, attempt])

  // The evaluation bar and hints share one search, run while it is the player's turn.
  const hintWanted = hint?.key === key
  const needsAnalysis = !over && !thinking && (analyse || hintWanted) && !analyses.get(key)?.bestMove
  useEffect(() => {
    if (!needsAnalysis) return
    const controller = new AbortController()
    const record = (evaluation: Evaluation, bestMove: string | null) =>
      setAnalyses((old) => new Map(old).set(keyFor(moves), { evaluation, bestMove }))
    stockfish
      .search({
        moves,
        limits: { movetime: 1200 },
        signal: controller.signal,
        onInfo: (info) => info.depth >= 8 && record(fromSideToMove(info.score, turn), null),
      })
      .then(({ info, bestMove }) => info && record(fromSideToMove(info.score, turn), bestMove))
      .catch((error: unknown) => {
        if (controller.signal.aborted || isAbort(error)) return
        console.warn('Analysis stopped:', error)
        setHint(null)
        setFailure('Hints and the evaluation bar need the chess engine, which didn’t load.')
      })
    return () => controller.abort()
  }, [needsAnalysis, moves, turn, attempt])

  const reviewing = reviewRun?.state.status === 'running' && reviewRun.moves === moves
  useEffect(() => {
    if (!reviewing) return
    const controller = new AbortController()
    const update = (state: ReviewState) => {
      if (!controller.signal.aborted) setReviewRun({ moves, state })
    }
    reviewGame({ moves, resignedBy: null }, buildPositions({ moves }), (request) => stockfish.search(request), {
      signal: controller.signal,
      onProgress: (done, total) => update({ status: 'running', done, total }),
    })
      .then((review) => update({ status: 'done', review }))
      .catch((error: unknown) => {
        if (isAbort(error)) return
        console.warn('Review stopped:', error)
        update({ status: 'failed' })
      })
    return () => controller.abort()
  }, [reviewing, moves])

  const reset = () => {
    setViewPly(null)
    setHint(null)
    setFailure(null)
  }

  /** The newest evaluation at or before the position on screen. */
  const evaluationAt = (at: number): Evaluation | null => {
    for (let index = at; index >= Math.max(0, at - 2); index--) {
      const found = analyses.get(keyFor(moves.slice(0, index)))
      if (found) return found.evaluation
    }
    return null
  }

  const undoSteps = over && resignedBy ? 0 : undoCount(lastPly, turn, player)
  const show = useCallback(
    (next: number) => {
      const target = Math.max(0, Math.min(next, lastPly))
      setViewPly(target === lastPly ? null : target)
    },
    [lastPly],
  )

  const analysis = analyses.get(key)
  const hintMove = hintWanted ? (analysis?.bestMove ?? null) : null

  return {
    ...game,
    chess,
    positions,
    position: positions[ply],
    ply,
    lastPly,
    live,
    outcome,
    thinking,
    failure,
    undoSteps,
    evaluation: evaluationAt(ply),
    review: (reviewRun?.moves === moves ? reviewRun.state : { status: 'none' }) as ReviewState,
    hint: hintWanted ? { stage: hint.stage, move: hintMove } : null,
    show,
    play: (uci: string) => {
      setHint(null)
      dispatch({ type: 'move', uci, ply: lastPly })
    },
    undo: () => {
      reset()
      if (undoSteps) dispatch({ type: 'rewind', ply: lastPly - undoSteps })
    },
    /** Goes back to the player's nearest turn at or before `at` and plays on from there. */
    playFrom: (at: number) => {
      reset()
      const target = positions[at].turn === player ? at : at - 1
      dispatch({ type: 'rewind', ply: Math.max(0, target) })
    },
    resign: () => {
      reset()
      dispatch({ type: 'resign' })
    },
    newGame: (nextPlayer: Color, nextLevel: number) => {
      reset()
      dispatch({ type: 'new', player: nextPlayer, levelId: nextLevel })
    },
    askHint: () => {
      setViewPly(null)
      setHint(hintMove ? { key, stage: 2 } : { key, stage: 1 })
    },
    startReview: () => setReviewRun({ moves, state: { status: 'running', done: 0, total: positions.length } }),
    retry: () => {
      setFailure(null)
      setAttempt((count) => count + 1)
    },
    opponent: opposite(player),
  }
}

export type ChessGame = ReturnType<typeof useChessGame>
