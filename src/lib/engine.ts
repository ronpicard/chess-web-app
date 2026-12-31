/** A small client for any engine that speaks UCI, such as Stockfish in a Web Worker. */

export interface SearchLimits {
  movetime?: number
  depth?: number
}

/** Exactly one of these is set. Both are from the side to move. */
export type Score = { cp: number; mate?: undefined } | { mate: number; cp?: undefined }

export interface SearchInfo {
  depth: number
  score: Score
  pv: string[]
}

export interface SearchResult {
  bestMove: string | null
  info: SearchInfo | null
}

export interface SearchRequest {
  moves: string[]
  startFen?: string
  limits: SearchLimits
  /** Rating to aim for, or null for full strength. */
  elo?: number | null
  signal?: AbortSignal
  onInfo?: (info: SearchInfo) => void
}

/** What a Worker offers, reduced to what this client uses. Tests supply their own. */
export interface EngineTransport {
  post(command: string): void
  onLine(listener: (line: string) => void): void
  onError(listener: (error: Error) => void): void
  terminate(): void
}

export const abortError = () => new DOMException('Search cancelled', 'AbortError')
export const isAbort = (error: unknown) => error instanceof DOMException && error.name === 'AbortError'

export function parseInfo(line: string): SearchInfo | null {
  // Bounds are half-finished results, so they would make the evaluation jump.
  if (!line.startsWith('info ') || / (lower|upper)bound/.test(line)) return null
  const depth = / depth (\d+)/.exec(line)
  const score = / score (cp|mate) (-?\d+)/.exec(line)
  const pv = / pv (.+)$/.exec(line)
  if (!depth || !score || !pv) return null
  const value = Number(score[2])
  return {
    depth: Number(depth[1]),
    score: score[1] === 'cp' ? { cp: value } : { mate: value },
    pv: pv[1].trim().split(/\s+/),
  }
}

export class UciEngine {
  private transport: EngineTransport | null = null
  private ready: Promise<void> | null = null
  private queue: Promise<unknown> = Promise.resolve()
  private listener: ((line: string) => void) | null = null
  private failure: ((error: Error) => void) | null = null
  private elo: number | null | undefined

  constructor(private readonly connect: () => Promise<EngineTransport>) {}

  /** Starts the engine once. After a failure the next call tries again. */
  start(): Promise<void> {
    if (!this.ready) {
      this.ready = this.boot().catch((error: unknown) => {
        this.dispose()
        throw error
      })
    }
    return this.ready
  }

  private async boot() {
    const transport = await this.connect()
    this.transport = transport
    transport.onLine((line) => this.listener?.(line))
    transport.onError((error) => {
      const failure = this.failure
      this.dispose()
      failure?.(error)
    })
    await this.exchange('uci', (line) => line === 'uciok')
    transport.post('setoption name Hash value 32')
    await this.exchange('isready', (line) => line === 'readyok')
  }

  private exchange(command: string, done: (line: string) => boolean): Promise<string> {
    return new Promise((resolve, reject) => {
      const finish = () => {
        this.listener = null
        this.failure = null
      }
      this.failure = (error) => {
        finish()
        reject(error)
      }
      this.listener = (line) => {
        if (!done(line)) return
        finish()
        resolve(line)
      }
      this.transport?.post(command)
    })
  }

  /**
   * Searches run one at a time, in order. The engine has a single position, so
   * a cancelled search is stopped and drained before the next one starts.
   */
  search(request: SearchRequest): Promise<SearchResult> {
    const run = this.queue.then(() => this.run(request))
    this.queue = run.catch(() => undefined)
    return run
  }

  private async run({ moves, startFen, limits, elo = null, signal, onInfo }: SearchRequest): Promise<SearchResult> {
    if (signal?.aborted) throw abortError()
    await this.start()
    if (signal?.aborted) throw abortError()
    const transport = this.transport
    if (!transport) throw new Error('The chess engine stopped')

    if (elo !== this.elo) {
      transport.post(`setoption name UCI_LimitStrength value ${elo !== null}`)
      if (elo !== null) transport.post(`setoption name UCI_Elo value ${elo}`)
      this.elo = elo
    }
    transport.post(`position ${startFen ? `fen ${startFen}` : 'startpos'}${moves.length ? ` moves ${moves.join(' ')}` : ''}`)

    let info: SearchInfo | null = null
    const stop = () => transport.post('stop')
    signal?.addEventListener('abort', stop, { once: true })
    const go = ['go']
    if (limits.depth) go.push('depth', String(limits.depth))
    if (limits.movetime) go.push('movetime', String(limits.movetime))
    try {
      const line = await this.exchange(go.join(' '), (text) => {
        const parsed = parseInfo(text)
        if (parsed) {
          info = parsed
          if (!signal?.aborted) onInfo?.(parsed)
        }
        return text.startsWith('bestmove')
      })
      if (signal?.aborted) throw abortError()
      const best = line.split(' ')[1]
      return { bestMove: !best || best === '(none)' ? null : best, info }
    } finally {
      signal?.removeEventListener('abort', stop)
    }
  }

  dispose() {
    this.transport?.terminate()
    this.transport = null
    this.ready = null
    this.listener = null
    this.failure = null
    this.elo = undefined
  }
}
