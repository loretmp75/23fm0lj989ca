/** @type {import('jest').Config} */
module.exports = {
  rootDir: '.',
  projects: ['<rootDir>/jest.unit.config.js', '<rootDir>/jest.e2e.config.js'],
  collectCoverage: true,
  coverageDirectory: './coverage/full',
};
