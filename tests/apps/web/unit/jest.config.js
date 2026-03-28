/** @type {import('jest').Config} */
const config = {
  verbose: true,
  testEnvironment: 'jsdom',
  testMatch: ['<rootDir>/tests/apps/web/unit/**/*.spec.ts', '<rootDir>/tests/apps/web/unit/**/*.spec.tsx'],
  transform: {
    '^.+\\.(ts|tsx)$': ['ts-jest', { useESM: true, diagnostics: false }],
  },
  extensionsToTreatAsEsm: ['.ts', '.tsx'],
  moduleDirectories: ['node_modules'],
  setupFilesAfterEnv: ['<rootDir>/tests/apps/web/unit/setup.ts'],
  testTimeout: 20000,
  forceExit: true,
  detectOpenHandles: true,
};

export default config;
