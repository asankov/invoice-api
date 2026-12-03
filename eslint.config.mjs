import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';

export default defineConfig(
  {
    files: ['src/**/*.ts', 'frontend/**/*.ts', 'frontend/**/*.tsx'],
    extends: [js.configs.recommended, tseslint.configs.recommended],
    rules: { curly: ['error', 'all'], 'one-var': ['error', 'never'] },
  },
  {
    files: ['frontend/**/*.tsx'],
    plugins: { 'react-hooks': reactHooks },
    rules: { 'react-hooks/rules-of-hooks': 'error', 'react-hooks/exhaustive-deps': 'error' },
  },
);
