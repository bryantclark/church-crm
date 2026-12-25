import { defineConfig } from 'vitest/config'

// Screens are covered by the browser tests in e2e. These are the parts that work without one.
export default defineConfig({
  test: {
    coverage: {
      enabled: true,
      reporter: ['text-summary'],
      include: ['src/lib/{format,observable,place,spreadsheet}.ts', 'src/outing/{store,track}.ts'],
      thresholds: { lines: 95, branches: 85, functions: 90 },
    },
  },
})
