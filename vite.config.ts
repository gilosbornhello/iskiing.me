import { defineConfig } from 'vite'

export default defineConfig({
  build: {
    // A single JS entry lets the same WebGL player run from a portable file://
    // document. The production QA budget is enforced on gzip bytes.
    target: ['chrome90','safari15','firefox100'],
    chunkSizeWarningLimit: 860,
    modulePreload: false,
  },
})
