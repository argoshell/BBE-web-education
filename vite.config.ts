import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// https://vite.dev/config/
export default defineConfig({
  // Relative base so the build works on GitHub Pages under /<repo>/ (routing uses the URL hash)
  base: './',
  plugins: [react()],
  worker: { format: 'es' },
  // The time limit is for a small CI machine: the slowest tests replay recorded experiments and take several seconds
  // each on a fast one
  test: { include: ['tests/**/*.test.ts'], testTimeout: 60000 },
})
