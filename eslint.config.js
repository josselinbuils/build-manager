// @ts-check

// Oxlint runs first and handles most rules (see .oxlintrc.json). ESLint only
// covers what Oxlint cannot: type-aware TypeScript rules and import sorting.

import js from '@eslint/js';
import prettier from 'eslint-config-prettier/flat';
import oxlint from 'eslint-plugin-oxlint';
import { configs as perfectionist } from 'eslint-plugin-perfectionist';
import { defineConfig } from 'eslint/config';
import globals from 'globals';
import { configs as typescript } from 'typescript-eslint';

export default defineConfig([
  {
    extends: [
      js.configs.recommended,
      typescript.strictTypeChecked,
      perfectionist['recommended-natural'],
      prettier,
    ],
    files: ['**/*.js', '**/*.ts'],
    languageOptions: {
      globals: globals.node,
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/consistent-type-imports': [
        'error',
        { fixStyle: 'inline-type-imports' },
      ],
      '@typescript-eslint/method-signature-style': ['error', 'property'],
      '@typescript-eslint/no-confusing-void-expression': [
        'error',
        { ignoreArrowShorthand: true },
      ],
      '@typescript-eslint/no-invalid-void-type': 'off',
      '@typescript-eslint/restrict-template-expressions': [
        'error',
        { allowNumber: true },
      ],
      curly: 'error',
      'no-shadow': 'error',
    },
  },
  // Must stay last: turns off the rules Oxlint already checks.
  ...oxlint.buildFromOxlintConfigFile('./.oxlintrc.json'),
]);
