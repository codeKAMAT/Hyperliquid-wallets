// Shared ESLint config for every workspace: https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['**/dist/*', '**/.expo/*', '**/android/*', '**/ios/*', '**/.turbo/*', '**/node_modules/*'],
  },
]);
