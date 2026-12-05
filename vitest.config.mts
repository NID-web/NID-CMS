import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    environment: 'node',
    include: ['src/**/*.test.{ts,tsx}'],
    // No unit tests yet; the first arrive with the session layer.
    passWithNoTests: true,
  },
})
