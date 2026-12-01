import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    chunkSizeWarningLimit: 800,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'three',
              test: /node_modules[\\/]three/,
            },
            {
              name: 'vendor',
              test: /node_modules/,
            },
            {
              name: 'render',
              test: /src[\\/]render/,
            },
            {
              name: 'audio',
              test: /src[\\/]audio/,
            },
            {
              name: 'ui',
              test: /src[\\/]ui/,
            },
            {
              name: 'i18n',
              test: /src[\\/]i18n/,
            },
          ],
        },
      },
    },
  },
});
