// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const prettierConfig = require('eslint-config-prettier');

module.exports = defineConfig([
  expoConfig,
  prettierConfig,
  {
    files: ['**/*.ts', '**/*.tsx'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
    },
  },
  {
    ignores: [
      'public/sw.js',
      'dist/*',
      'data-pipeline/cache/*',
      'data-pipeline/out/*',
      'public/data/*',
      'public/scene/*',
      'scene/*',
      'src/db/journal/migrations/*',
    ],
  },
]);
