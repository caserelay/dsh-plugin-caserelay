import js from '@eslint/js'
import { defineConfig, globalIgnores } from 'eslint/config'
import format from 'eslint-plugin-format'
import tseslint from 'typescript-eslint'

const formatting = { semi: false, singleQuote: true }

export default defineConfig(
  globalIgnores(['dist/', 'pnpm-lock.yaml']),
  { plugins: { format } },
  {
    files: ['**/*.{ts,tsx,cts,mts}'],
    extends: [js.configs.recommended, tseslint.configs.recommended],
    rules: {
      'format/prettier': ['error', { ...formatting, parser: 'typescript' }],
    },
  },
  {
    files: ['**/*.{js,mjs,cjs}'],
    extends: [js.configs.recommended],
    rules: {
      'format/prettier': ['error', { ...formatting, parser: 'babel' }],
    },
  },
  {
    files: ['**/*.scss'],
    languageOptions: { parser: format.parserPlain },
    rules: { 'format/prettier': ['error', { parser: 'scss' }] },
  },
  {
    files: ['**/*.json'],
    ignores: ['package.json'],
    languageOptions: { parser: format.parserPlain },
    rules: { 'format/prettier': ['error', { parser: 'json' }] },
  },
  {
    files: ['**/*.{yaml,yml}'],
    languageOptions: { parser: format.parserPlain },
    rules: { 'format/prettier': ['error', { parser: 'yaml' }] },
  },
)
