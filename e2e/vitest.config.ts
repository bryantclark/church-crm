import { defineConfig } from 'vitest/config'

export default defineConfig({ test: { testTimeout: 40_000, hookTimeout: 60_000, maxConcurrency: 4 } })
