import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '^/record-stream/[a-f0-9]{24}\\.ogg(?:\\?|$)': {
        target: 'https://cdn.esg.sh',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/record-stream(?=\/)/, '/ae-codes/audio/records'),
      },
    },
  },
  build: {
    sourcemap: false,
    // three.js is its own lazily loaded chunk (~640 kB, ~160 kB gzipped), loaded behind the loading screen
    chunkSizeWarningLimit: 700,
    rollupOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'vendor',
              test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/
            },
            {
              name: 'three',
              test: /node_modules[\\/]three[\\/]/
            }
          ]
        }
      }
    }
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/test/setup.js',
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
      reportsDirectory: './coverage'
    }
  },
})
