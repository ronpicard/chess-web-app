import type { BotRequest } from './bots'
import { abortError, UciEngine, type EngineTransport } from './engine'
import type { Level } from './levels'

async function connectStockfish(): Promise<EngineTransport> {
  // Resolved against the page, so it works in any folder. The script finds its .wasm next to itself.
  const script = new URL('engine/stockfish-19-lite-single.js', document.baseURI)
  // A failed .wasm download inside the worker goes unreported, so fetch it here first. The worker then gets the cached copy.
  const wasm = await fetch(new URL('stockfish-19-lite-single.wasm', script))
  if (!wasm.ok) throw new Error(`The chess engine could not load (${wasm.status})`)
  await wasm.arrayBuffer()
  const worker = new Worker(script)
  return {
    post: (command) => worker.postMessage(command),
    onLine: (listener) => {
      worker.onmessage = (event) => {
        if (typeof event.data === 'string') event.data.split('\n').forEach(listener)
      }
    },
    onError: (listener) => {
      worker.onerror = (event) => {
        event.preventDefault()
        listener(new Error(event.message || 'The chess engine could not load'))
      }
    },
    terminate: () => worker.terminate(),
  }
}

/** One engine serves the opponent, the evaluation bar, hints and reviews. */
export const stockfish = new UciEngine(connectStockfish)

function askBot(request: BotRequest, signal: AbortSignal): Promise<string> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(abortError())
    // Each move gets its own short-lived worker, so cancelling is just stopping it.
    const worker = new Worker(new URL('./bots.worker.ts', import.meta.url), { type: 'module' })
    const finish = () => {
      worker.terminate()
      signal.removeEventListener('abort', cancel)
    }
    const cancel = () => {
      finish()
      reject(abortError())
    }
    signal.addEventListener('abort', cancel, { once: true })
    worker.onmessage = (event: MessageEvent<string>) => {
      finish()
      resolve(event.data)
    }
    worker.onerror = (event) => {
      finish()
      reject(new Error(event.message || 'The bot stopped'))
    }
    worker.postMessage(request)
  })
}

export async function chooseMove(level: Level, moves: string[], signal: AbortSignal): Promise<string> {
  const { play } = level
  if (play.type === 'bot') return askBot({ kind: play.kind, depth: play.depth, moves }, signal)
  const { bestMove } = await stockfish.search({ moves, limits: play.limits, elo: play.elo, signal })
  if (!bestMove) throw new Error('The chess engine found no move')
  return bestMove
}
