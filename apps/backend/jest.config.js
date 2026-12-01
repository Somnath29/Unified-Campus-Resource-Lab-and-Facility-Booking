/** @type {import('ts-jest').JestConfigWithTsJest} */
module.exports = {
  preset: "ts-jest",
  testEnvironment: "node",
  roots: ["<rootDir>/src", "<rootDir>/tests"],
  testMatch: ["**/*.test.ts"],
  moduleFileExtensions: ["ts", "js", "json"],
  setupFiles: ["<rootDir>/tests/setup.ts"],
  moduleNameMapper: {
    // Route every @prisma/client import to the in-memory mock so the suite
    // never needs a live database. __mocks__/prisma exports the shared
    // singleton that tests configure.
    "^@prisma/client$": "<rootDir>/tests/__mocks__/prisma.ts",
  },
  testPathIgnorePatterns: ["/node_modules/"],
};
