import { defineConfig } from '@playwright/test'

// E2E_BASE_URL points the tests at a running stack (see README); without it, they use the Vite server and a mocked API.
const baseURL = process.env.E2E_BASE_URL

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: 'list',
  use: {
    baseURL: baseURL ?? 'http://localhost:5199',
    browserName: 'chromium',
    locale: 'pt-PT',
    hasTouch: true
  },
  webServer: baseURL ? undefined : {
    command: 'npm run dev -- --port 5199 --strictPort',
    url: 'http://localhost:5199'
  }
})
