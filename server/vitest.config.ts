import { defineConfig } from 'vitest/config'

const url = (login: string) => `postgres://${login}:${login}@localhost/church_cards_test`

export default defineConfig({
  test: {
    globalSetup: './test/database.ts',
    fileParallelism: false,
    coverage: {
      enabled: true,
      reporter: ['text-summary'],
      include: ['src/**'],
      thresholds: { lines: 95, branches: 75, functions: 90 },
    },
    env: {
      DATABASE_APP: url('app'),
      DATABASE_AI: url('ai'),
      DATABASE_AUTH: url('auth'),
      GOOGLE_CLIENT_ID: 'id',
      GOOGLE_CLIENT_SECRET: 'secret',
    },
  },
})
