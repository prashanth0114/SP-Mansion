const { defineConfig } = require('eslint/config');
const expo = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expo,
  // TypeScript already checks imports, and this rule misses re-exported enums.
  { rules: { 'import/namespace': 'off' } },
  { ignores: ['dist/*', '.expo/*'] }]);
