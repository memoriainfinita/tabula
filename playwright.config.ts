import { defineConfig, devices } from '@playwright/test';

// End-to-end tests against the production build: `pnpm build` first. Browsers are muted.
const firefox = { ...devices['Desktop Firefox'], launchOptions: { firefoxUserPrefs: { 'media.volume_scale': '0.0' } } };
const muted = { channel: 'chrome', launchOptions: { args: ['--mute-audio'] } };

export default defineConfig({
  testDir: 'e2e',
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: { baseURL: 'http://127.0.0.1:4180/', locale: 'es-ES', trace: 'on-first-retry' },
  projects: [
    { name: 'firefox', testIgnore: /touch/, use: firefox },
    { name: 'chrome', testIgnore: /touch/, use: { ...devices['Desktop Chrome'], ...muted } },
    // Fingers: only Chrome lets a test put down two of them.
    { name: 'touch', testMatch: /touch/, use: { ...devices['Pixel 7'], ...muted } },
  ],
  webServer: { command: 'pnpm preview --host 127.0.0.1', url: 'http://127.0.0.1:4180/', reuseExistingServer: !process.env.CI },
});
