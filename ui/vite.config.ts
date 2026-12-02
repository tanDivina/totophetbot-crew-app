import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// The page is a single ES module that the Kiro Crew host loads (ui.entry in app.json: dist/index.mjs).
// React and the app SDK are provided by the host, so they stay out of the bundle.
export default defineConfig({
  plugins: [react()],
  build: {
    lib: {
      entry: 'src/App.tsx',
      formats: ['es'],
      fileName: () => 'index.mjs',
    },
    outDir: 'dist',
    rollupOptions: {
      external: [
        'react',
        'react-dom',
        'react/jsx-runtime',
        '@kirocrew/app-sdk',
        '@kirocrew/app-sdk/ui',
      ],
    },
  },
})
