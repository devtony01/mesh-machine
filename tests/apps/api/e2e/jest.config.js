/** @type {import('jest').Config} */
const config = {
  verbose: true,
  testEnvironment: 'node',
  testMatch: ['<rootDir>/tests/apps/api/e2e/**/*.spec.ts'],
  transform: {
    '^.+\\.(ts|tsx)$': ['ts-jest', { useESM: true, diagnostics: false, tsconfig: '<rootDir>/tests/tsconfig.json' }],
  },
  extensionsToTreatAsEsm: ['.ts', '.tsx'],
  moduleDirectories: ['node_modules'],
  modulePaths: ['<rootDir>/apps/api/src'],
  moduleNameMapper: {
    '^tests/(.*)$': '<rootDir>/tests/$1',
  },
  testTimeout: 30000,
  maxWorkers: 1,
  forceExit: true,
  detectOpenHandles: true,
  setupFiles: ['dotenv/config'],
};

export default config;
