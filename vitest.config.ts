import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
      // Next's `server-only` guard throws outside the react-server condition.
      "server-only": path.resolve(__dirname, "src/test/empty.ts"),
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    setupFiles: ["src/test/setup.ts"],
    env: {
      DATABASE_URL: "postgresql://test:test@localhost:5432/test",
      BETTER_AUTH_SECRET: "test-secret",
      ENCRYPTION_KEY: "test-encryption-key",
      // Most tests call fake hosts; the network guard has its own tests that switch this off.
      ALLOW_PRIVATE_NETWORK: "true",
    },
  },
});
