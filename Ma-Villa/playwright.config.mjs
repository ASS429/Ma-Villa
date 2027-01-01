// Les parcours au navigateur : chaque page, chaque fenêtre, sur téléphone et sur
// ordinateur. Joués par la CI à chaque poussée, avec leurs captures (artefact
// « parcours »).
//
// Sur son poste, une fois :
//   npm install --no-save --no-package-lock @playwright/test@1.66.0 @axe-core/playwright@4
//   npx playwright install chromium
// puis : npx vite build && npm run e2e
//
// Ces deux paquets ne sont pas dans package.json : Render les installerait à chaque
// publication du site sans jamais s'en servir.
import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: 'e2e',
  outputDir: 'e2e/.resultats',
  globalSetup: './e2e/sessions.mjs',
  fullyParallel: true,
  workers: 4,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL: 'http://localhost:4173',
    locale: 'fr-FR',
    timezoneId: 'Africa/Dakar',
    // Un service worker répondrait à la place du site qu'on vient de construire.
    serviceWorkers: 'block',
    contextOptions: { reducedMotion: 'reduce' },
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'telephone', use: { ...devices['Desktop Chrome'], viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true } },
    { name: 'ordinateur', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } },
  ],
  webServer: [
    { command: 'node e2e/api.mjs', url: 'http://localhost:8000/up', timeout: 120_000 },
    { command: 'npx vite preview --port 4173 --strictPort', url: 'http://localhost:4173', timeout: 60_000 },
  ],
})
