import { defineConfig } from 'eslint/config';
import { createRequire } from 'node:module';

const require = createRequire(
  new URL('../../apps/frontend/package.json', import.meta.url),
);
const reactHooks = require('eslint-plugin-react-hooks');
const reactRefresh = require('eslint-plugin-react-refresh').default;
import globals from 'globals';
import base from './base.mjs';

export default defineConfig(
  base,
  {
    files: ['src/**/*.{ts,tsx}'],
    extends: [reactHooks.configs.flat.recommended, reactRefresh.configs.vite],
    languageOptions: { globals: globals.browser },
  },
  {
    files: ['vite.config.ts', 'eslint.config.mjs'],
    languageOptions: { globals: globals.node },
  },
);
