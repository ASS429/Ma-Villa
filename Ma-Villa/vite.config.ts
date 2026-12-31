import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

/**
 * Donne son numéro au service worker. Sans lui, `sw.js` est identique d'une
 * publication à l'autre : le navigateur ne le réinstalle jamais et garde hors
 * ligne une page d'accueil dont les fichiers n'existent plus.
 */
function versionDuServiceWorker(): Plugin {
  return {
    name: 'version-du-service-worker',
    apply: 'build',
    async closeBundle() {
      const version = (process.env.RENDER_GIT_COMMIT ?? Date.now().toString(36)).slice(0, 12)
      const sw = await readFile('dist/sw.js', 'utf8')
      await writeFile('dist/sw.js', sw.replace('__VERSION__', version))
    },
  }
}

/**
 * Ce que la page a le droit de charger, et d'où. Un script étranger injecté
 * dans une annonce ou un message ne s'exécute pas, et ne peut rien envoyer
 * ailleurs que chez nous.
 *
 * Écrit dans la page plutôt que dans un en-tête : l'empreinte du script de
 * thème se calcule ici, et l'adresse de l'API n'est connue qu'à la
 * construction. Ajouter un service tiers, c'est l'ajouter ici — et à la
 * politique de confidentialité.
 */
function politiqueDeContenu(): Plugin {
  let api = ''
  return {
    name: 'politique-de-contenu',
    apply: 'build',
    configResolved(config) {
      // Même repli que src/services/api.ts.
      api = new URL(config.env.VITE_API_URL || 'http://localhost:8000/api').origin
    },
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        const enLigne = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)]
          // Le navigateur ramène les fins de ligne Windows à « \n » avant de comparer.
          .map(([, code]) => `'sha256-${createHash('sha256').update(code.replace(/\r\n/g, '\n')).digest('base64')}'`)
        const regles = [
          "default-src 'self'",
          `script-src 'self' ${enLigne.join(' ')}`,
          // React et Leaflet posent des styles en ligne.
          "style-src 'self' 'unsafe-inline'",
          `img-src 'self' data: blob: ${api} https://*.r2.dev https://*.passetemps.sn https://*.tile.openstreetmap.org`,
          `media-src 'self' blob: ${api} https://*.r2.dev https://*.passetemps.sn`,
          `connect-src 'self' ${api}`,
          'frame-src https://www.openstreetmap.org',
          "object-src 'none'",
          "base-uri 'self'",
          "form-action 'self'",
        ]
        return html.replace(
          '<meta charset="UTF-8" />',
          `$&\n    <meta http-equiv="Content-Security-Policy" content="${regles.join('; ')}" />`,
        )
      },
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), politiqueDeContenu(), versionDuServiceWorker()],
  build: {
    // Lu par scripts/prerendu.mjs, pour annoncer l'écran de chaque page.
    manifest: true,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            // Ce qui ne change presque jamais : une publication ne le fait pas
            // retélécharger.
            { name: 'socle', test: /node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler|axios|cookie|set-cookie-parser)[\\/]/ },
          ],
        },
      },
    },
  },
})
