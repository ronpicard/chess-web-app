import { spawn } from 'node:child_process'
import { copyFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { UciEngine } from '../src/lib/engine'

/** Runs the engine file the site ships, as a separate process instead of a Web Worker. */
export function nodeStockfish() {
  // This package is all ES modules, and the engine script is not, so run a renamed copy.
  const folder = mkdtempSync(join(tmpdir(), 'ai-chess-'))
  copyFileSync('public/engine/stockfish-19-lite-single.js', join(folder, 'engine.cjs'))
  copyFileSync('public/engine/stockfish-19-lite-single.wasm', join(folder, 'engine.wasm'))
  const engine = new UciEngine(async () => {
    const child = spawn(process.execPath, [join(folder, 'engine.cjs')])
    return {
      post: (command) => child.stdin.write(`${command}\n`),
      onLine: (listener) => {
        let rest = ''
        child.stdout.on('data', (chunk: Buffer) => {
          const lines = (rest + chunk).split('\n')
          rest = lines.pop()!
          lines.forEach((line) => listener(line.trim()))
        })
      },
      onError: (listener) => child.on('error', listener),
      terminate: () => child.kill(),
    }
  })
  return {
    engine,
    close: () => {
      engine.dispose()
      rmSync(folder, { recursive: true, force: true })
    },
  }
}
