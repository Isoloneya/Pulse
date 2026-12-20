import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  testMatch: "**/*.spec.ts",
  workers: 1,
  timeout: 75000,
  use: {
    baseURL: "http://127.0.0.1:4200",
    locale: "uk-UA",
    trace: "retain-on-failure",
  },
  webServer: {
    command: "npm start",
    url: "http://127.0.0.1:4200",
    reuseExistingServer: !process.env.CI,
    env: { PULSE_TEST: "1" },
    timeout: 120000,
  },
});
