import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: ['dist/**', 'coverage/**', 'node_modules/**'],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['src/**/*.{ts,tsx}'],
    languageOptions: {
      globals: {
        ...globals.browser,
        ...globals.es2022,
      },
    },
  },
  {
    files: ['src/sim/**/*.ts'],
    languageOptions: {
      globals: {
        ...globals.es2022,
      },
    },
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'three',
              message: 'src/sim must remain pure and cannot import three.',
            },
            {
              name: 'react',
              message: 'src/sim must remain pure and cannot import react.',
            },
            {
              name: 'react-dom',
              message: 'src/sim must remain pure and cannot import react-dom.',
            },
            {
              name: 'zustand',
              message: 'src/sim must remain pure and cannot import zustand.',
            },
          ],
          patterns: [
            {
              group: [
                'three/*',
                'react/*',
                'react-dom/*',
                'zustand/*',
                '../render/*',
                '../render/**',
                '**/render/*',
                '../audio/*',
                '../audio/**',
                '**/audio/*',
                '../ui/*',
                '../ui/**',
                '**/ui/*',
                '../game/*',
                '../game/**',
                '**/game/*',
              ],
              message:
                'src/sim must remain pure and cannot import render, audio, ui, game, or UI/3D packages.',
            },
          ],
        },
      ],
      'no-restricted-globals': [
        'error',
        { name: 'window', message: 'Browser global "window" is forbidden in src/sim.' },
        { name: 'document', message: 'DOM global "document" is forbidden in src/sim.' },
        { name: 'AudioContext', message: 'WebAudio global "AudioContext" is forbidden in src/sim.' },
        {
          name: 'webkitAudioContext',
          message: 'WebAudio global "webkitAudioContext" is forbidden in src/sim.',
        },
        { name: 'localStorage', message: 'Browser global "localStorage" is forbidden in src/sim.' },
        { name: 'indexedDB', message: 'Browser global "indexedDB" is forbidden in src/sim.' },
        {
          name: 'requestAnimationFrame',
          message: 'Browser global "requestAnimationFrame" is forbidden in src/sim.',
        },
        { name: 'HTMLElement', message: 'DOM global "HTMLElement" is forbidden in src/sim.' },
        {
          name: 'HTMLCanvasElement',
          message: 'DOM global "HTMLCanvasElement" is forbidden in src/sim.',
        },
      ],
    },
  },
);
