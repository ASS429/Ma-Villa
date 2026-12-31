import { defineConfig } from 'vitest/config'

// Une partie des visiteurs vit en Amérique : une date juste seulement à l'heure
// de Dakar doit tomber ici.
process.env.TZ = 'America/New_York'

export default defineConfig({
  test: { include: ['tests/**/*.test.ts'] },
})
