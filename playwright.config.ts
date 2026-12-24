import { defineConfig } from "@playwright/test";
import { makeTestSecrets } from "./tests/test-env";

// Playwright loads this file in every worker. The first one makes the secrets, and the others get them from the environment.
if (!process.env.E2E_PASSWORD) {
  const { password, env } = makeTestSecrets();
  Object.assign(process.env, env, { E2E_PASSWORD: password });
}

/** Two servers, so that the long demo run and the dashboard tests do not change each other's settings. */
const server = (port: number, demoStepMs: number) => ({
  command: `npx next start -p ${port}`,
  url: `http://localhost:${port}/login`,
  reuseExistingServer: false,
  env: {
    ADMIN_PASSWORD_HASH: process.env.ADMIN_PASSWORD_HASH!, SESSION_SECRET: process.env.SESSION_SECRET!,
    ALLOW_MEMORY_STORE: "true", DEMO_STEP_MS: String(demoStepMs), STUMPS_API_KEY: "",
  },
});

export default defineConfig({
  testDir: "tests/e2e",
  workers: 3,
  timeout: 90_000,
  reporter: "list",
  // E2E_CHANNEL=chrome or msedge uses the browser on this computer, and needs no Playwright download.
  use: { browserName: "chromium", channel: process.env.E2E_CHANNEL, trace: "retain-on-failure" },
  projects: [
    { name: "overlay", testMatch: "overlay.spec.ts", fullyParallel: true, use: { baseURL: "http://localhost:3101" } },
    { name: "admin", testMatch: "admin.spec.ts", use: { baseURL: "http://localhost:3101", viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } },
    { name: "demo", testMatch: "demo.spec.ts", use: { baseURL: "http://localhost:3102" } },
  ],
  webServer: [server(3101, 4000), server(3102, 350)],
});
