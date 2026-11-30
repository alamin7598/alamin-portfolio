import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: ['dist/**/*', 'server/**/*', 'node_modules/**/*', '.local-store/**/*'],
  },
  firebaseRulesPlugin.configs['flat/recommended'],
];
