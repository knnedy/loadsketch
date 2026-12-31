import { defineConfig, devices } from "@playwright/test";

const PORT = 3113;
const MAIL_PORT = 3114;
// Never the database in .env: these tests create accounts and projects.
const database = process.env.E2E_DATABASE_URL;
if (!database) throw new Error("Set E2E_DATABASE_URL to an empty database made for tests.");

export default defineConfig({
  testDir: "e2e",
  // GitHub's computers are slower.
  timeout: process.env.CI ? 120_000 : 45_000,
  expect: { timeout: 10_000 },
  // More browsers at once would slow each other down.
  workers: 2,
  retries: process.env.CI ? 1 : 0,
  forbidOnly: !!process.env.CI,
  use: { baseURL: `http://localhost:${PORT}`, trace: "retain-on-failure" },
  projects: [
    { name: "chromium", use: devices["Desktop Chrome"] },
    { name: "firefox", use: devices["Desktop Firefox"], grep: /@everywhere/ },
    { name: "webkit", use: devices["Desktop Safari"], grep: /@everywhere/ },
    { name: "phone", use: devices["iPhone 15"], testMatch: "phone.spec.ts" },
  ].map((project) =>
    project.name === "phone" ? project : { ...project, testIgnore: "phone.spec.ts" },
  ),
  webServer: [{
    command: "node e2e/mailbox.mjs",
    url: `http://localhost:${MAIL_PORT}/`,
    env: { PORT: String(MAIL_PORT) },
  }, {
    command: `pnpm exec drizzle-kit migrate && pnpm start --port ${PORT}`,
    url: `http://localhost:${PORT}/sign-in`,
    env: {
      DATABASE_URL: database,
      BASE_URL: `http://localhost:${PORT}`,
      BETTER_AUTH_SECRET: "only-for-browser-tests-0123456789abcdef",
      // The mailbox stands in for Resend. Google is only asked, never reached.
      RESEND_API_KEY: "for-tests",
      RESEND_URL: `http://localhost:${MAIL_PORT}/`,
      EMAIL_FROM: "Surgescape <surgescape@example.test>",
      GOOGLE_CLIENT_ID: "for-tests",
      GOOGLE_CLIENT_SECRET: "for-tests",
    },
  }],
});
