import type { Config } from "jest";
import nextJest from "next/jest.js";

const createJestConfig = nextJest({
  // Pointez vers le dossier Next.js (racine du projet)
  dir: "./",
});

const config: Config = {
  // Environnement simulant le navigateur (DOM)
  testEnvironment: "jest-environment-jsdom",

  // Fichier de setup global (jest-dom matchers, mocks globaux)
  setupFilesAfterEnv: ["<rootDir>/jest.setup.ts"],

  // Résolution des alias TypeScript (@/...)
  moduleNameMapper: {
    "^@/(.*)$": "<rootDir>/$1",
  },

  // Couverture de code
  collectCoverageFrom: [
    "stores/**/*.ts",
    "components/**/*.{ts,tsx}",
    "!**/*.test.{ts,tsx}",
    "!**/__tests__/**",
  ],

  // Fichiers de test reconnus
  testMatch: [
    "**/__tests__/**/*.[jt]s?(x)",
    "**/?(*.)+(spec|test).[jt]s?(x)",
  ],

  // Exclure node_modules
  testPathIgnorePatterns: ["/node_modules/", "/.next/"],

  // Pointer Jest vers le tsconfig dédié aux tests pour les types jest-dom
  globals: {
    "ts-jest": {
      tsconfig: "<rootDir>/tsconfig.test.json",
    },
  },
};

export default createJestConfig(config);
