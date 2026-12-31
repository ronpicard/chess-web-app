import { defineConfig } from '@playwright/test'

const port = Number(process.env.PLAYWRIGHT_PORT ?? 4319)

/** Runs against the built site, so run `npm run build` first. */
export default defineConfig({
  testDir: 'e2e',
  timeout: 40_000,
  workers: 2,
  reporter: 'list',
  use: { baseURL: `http://localhost:${port}/` },
  webServer: { command: `npx vite preview --port ${port} --strictPort`, port },
})
