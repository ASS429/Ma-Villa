import { execFile } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { afterEach, beforeEach, expect, test } from 'vitest'

/*
 | Le pré-rendu lancé pour de vrai, contre une API factice. Ce qu'il écrit part chez
 | Google et dans chaque aperçu WhatsApp : une page en trop ou un plan de site amputé
 | ne se voient pas à l'écran.
 */

const ANNONCES = [1, 2, 3, 4].map((id) => ({
  id,
  nom: id === 1 ? 'Villa "Les Palmiers" <b>' : `Villa ${id}`,
  ville: id === 4 ? 'Thiès' : 'Saly',
  quartier: null,
  description: 'Au calme, </script> à deux pas de la plage.',
  prix_min: 50000,
  prix_min_unite: 'nuitee',
  photos: [],
  updated_at: '2027-01-01T10:00:00Z',
}))
const OEUVRE = { id: 7, titre: 'Bracelet', description: 'Perles', prix: 5000, photos: [] }

let serveur: Server
let dist: string
let adresse: string
// Ce que l'API et le site en ligne répondent, réglé par chaque test.
let boutique: 'ouverte' | 'fermee'
let apiEnPanne: boolean
let planEnLigne: string | null

beforeEach(async () => {
  boutique = 'ouverte'
  apiEnPanne = false
  planEnLigne = null
  serveur = createServer((requete, reponse) => {
    const url = new URL(requete.url ?? '/', 'http://factice')
    const json = (corps: unknown) => reponse.end(JSON.stringify(corps))

    if (url.pathname === '/sitemap.xml') {
      reponse.statusCode = planEnLigne ? 200 : 404
      return reponse.end(planEnLigne ?? '')
    }
    if (apiEnPanne) {
      reponse.statusCode = 503
      return reponse.end()
    }
    if (url.pathname === '/api/villas') return json({ data: ANNONCES, last_page: 1 })
    if (url.pathname === '/api/configuration') {
      return json({ services: { transport: true, restauration: false }, categories: [{ cle: 'villa', nom_pluriel: 'Villas' }] })
    }
    if (url.pathname === '/api/oeuvres' && boutique === 'ouverte') return json({ data: [OEUVRE], last_page: 1 })
    reponse.statusCode = 404
    reponse.end()
  })
  await new Promise<void>((pret) => serveur.listen(0, '127.0.0.1', pret))
  adresse = `http://127.0.0.1:${(serveur.address() as AddressInfo).port}`

  dist = mkdtempSync(join(tmpdir(), 'prerendu-'))
  copyFileSync('index.html', join(dist, 'index.html'))
  mkdirSync(join(dist, '.vite'))
  writeFileSync(join(dist, '.vite', 'manifest.json'), '{}')
})

afterEach(async () => {
  await new Promise((fini) => serveur.close(fini))
  rmSync(dist, { recursive: true, force: true })
})

const prerendre = () => promisify(execFile)(process.execPath, ['scripts/prerendu.mjs'], {
  env: { ...process.env, PRERENDU_DIST: dist, VITE_API_URL: `${adresse}/api`, VITE_SITE_URL: adresse },
})
const lire = (chemin: string) => readFileSync(join(dist, chemin), 'utf8')
const existe = (chemin: string) => existsSync(join(dist, chemin, 'index.html'))

test('chaque annonce a sa page, son adresse et son texte, sans casser le HTML', async () => {
  await prerendre()
  const fiche = lire('hebergements/1/index.html')

  expect(fiche).toContain(`<link rel="canonical" href="${adresse}/hebergements/1/" />`)
  expect(fiche).toContain('<title>Villa "Les Palmiers" &lt;b&gt; — Saly — PasseTemps</title>')
  expect(fiche).not.toContain('</script> à deux pas')
  expect(fiche.match(/application\/ld\+json/g)).toHaveLength(1)
  expect(lire('en/hebergements/1/index.html')).toContain('<html lang="en">')
  expect(lire('sitemap.xml')).toContain(`<loc>${adresse}/hebergements/4/</loc>\n    <lastmod>2027-01-01</lastmod>`)
})

test('relancé sur son propre résultat, il n’ajoute ni ne perd rien', async () => {
  // L'ordre des balises de l'en-tête peut changer, pas leur contenu.
  const balises = () => lire('hebergements/2/index.html').split('\n').map((l) => l.trim()).filter(Boolean).sort()
  await prerendre()
  const premier = balises()
  await prerendre()
  expect(balises()).toEqual(premier)
})

test('une page type et ville demande trois annonces', async () => {
  await prerendre()
  expect(existe('destinations/saly/villas')).toBe(true)
  expect(existe('destinations/thies')).toBe(true)
  expect(existe('destinations/thies/villas')).toBe(false)
})

test('un service fermé et une boutique fermée n’ont aucune adresse', async () => {
  boutique = 'fermee'
  await prerendre()
  const plan = lire('sitemap.xml')
  expect(existe('boutique')).toBe(false)
  expect(plan).not.toContain('/boutique/')
  expect(plan).not.toContain('/restauration/')
  expect(plan).toContain('/transport/')
})

test('API muette : le plan de site déjà en ligne est gardé tel quel', async () => {
  apiEnPanne = true
  planEnLigne = '<urlset><url><loc>https://exemple.test/hebergements/99/</loc></url></urlset>'
  await prerendre()
  expect(lire('sitemap.xml')).toBe(planEnLigne)
  expect(existe('boutique')).toBe(true)
  expect(existe('hebergements/1')).toBe(false)
})

test('API muette et aucun plan en ligne : les pages fixes suffisent', async () => {
  apiEnPanne = true
  await prerendre()
  expect(lire('sitemap.xml')).toContain(`<loc>${adresse}/hebergements/</loc>`)
})
