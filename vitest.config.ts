import { defineConfig } from "vitest/config";
import path from "node:path";

const resolveAlias = {
  "@": path.resolve(__dirname, "./src"),
};

export default defineConfig({
  resolve: {
    alias: resolveAlias,
  },
  test: {
    globals: true,
    projects: [
      {
        resolve: { alias: resolveAlias },
        test: {
          name: "unit",
          include: ["tests/unit/**/*.test.ts"],
          environment: "node",
        },
      },
      {
        resolve: { alias: resolveAlias },
        test: {
          name: "integration",
          include: ["tests/integration/**/*.test.ts"],
          environment: "node",
          sequence: { concurrent: false },
          pool: "forks",
          poolOptions: { forks: { singleFork: true } },
          testTimeout: 30000,
          hookTimeout: 30000,
        },
      },
      {
        resolve: { alias: resolveAlias },
        test: {
          name: "security",
          include: ["tests/security/**/*.test.ts"],
          environment: "node",
          sequence: { concurrent: false },
          pool: "forks",
          poolOptions: { forks: { singleFork: true } },
          testTimeout: 30000,
        },
      },
    ],
  },
});
