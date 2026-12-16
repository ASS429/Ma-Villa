// Visite du site dans le WebKit de macOS — celui d'Apple, que le WebKit de
// Windows ne remplace pas : le port Windows plante sur une transition d'écran
// que Safari n'a jamais montrée (16 décembre 2026).
//
// Lecture seule. Toute requête autre que GET est coupée, et le service worker
// bloqué : dans WebKit, une page qu'il contrôle échappe à l'interception, et un
// test a ainsi envoyé deux vraies demandes en production.
//
//   node visite.mjs https://passetemps.sn/ captures
import { webkit } from 'playwright'
import { mkdirSync, writeFileSync, appendFileSync } from 'node:fs'

const base = (process.argv[2] || 'https://passetemps.sn/').replace(/\/?$/, '/')
const sortie = process.argv[3] || 'captures'
mkdirSync(sortie, { recursive: true })

const pages = [
  ['', 'accueil'],
  ['hebergements/', 'liste'],
  ['hebergements/92/', 'fiche'],
  ['destinations/saly/', 'destination'],
  ['login/', 'connexion'],
  ['register/', 'inscription'],
]
// Du plus petit téléphone encore vendu au grand écran.
const ecrans = [
  [320, 568, true], [375, 667, true], [390, 844, true],
  [768, 1024, true], [1280, 800, false], [1920, 1080, false],
]

const lignes = []
let defauts = 0
const note = (texte, defaut = false) => { lignes.push(`${defaut ? '❌' : '✅'} ${texte}`); if (defaut) defauts++ }

const nav = await webkit.launch()
for (const [w, h, mobile] of ecrans) {
  const ctx = await nav.newContext({
    viewport: { width: w, height: h }, isMobile: mobile, hasTouch: mobile,
    locale: 'fr-FR', timezoneId: 'Africa/Dakar', serviceWorkers: 'block',
  })
  await ctx.route('**/*', (r) => (r.request().method() === 'GET' ? r.continue() : r.abort()))

  for (const [chemin, nom] of pages) {
    const p = await ctx.newPage()
    const erreurs = []
    let plantee = false
    p.on('pageerror', (e) => erreurs.push(e.message))
    p.on('crash', () => { plantee = true })
    try {
      await p.goto(base + chemin, { waitUntil: 'domcontentloaded', timeout: 60000 })
      await p.waitForTimeout(4000)
      await p.screenshot({ path: `${sortie}/${w}-${nom}.png` })
      await p.evaluate(() => scrollTo(0, document.documentElement.scrollHeight / 2))
      await p.waitForTimeout(1200)
      await p.screenshot({ path: `${sortie}/${w}-${nom}-milieu.png` })
      const deborde = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)
      if (deborde > 1) note(`${w} px · ${nom} : déborde de ${deborde} px`, true)
      else if (erreurs.length) note(`${w} px · ${nom} : ${erreurs.join(' | ')}`, true)
      else note(`${w} px · ${nom}`)
    } catch (e) {
      note(`${w} px · ${nom} : ${plantee ? 'page plantée' : e.message.split('\n')[0]}`, true)
    }
    await p.close()
  }

  // La bascule connexion → inscription, avec la transition d'écran : c'est
  // elle qui fait planter le WebKit de Windows. Ici, celui d'Apple.
  const p = await ctx.newPage()
  let plantee = false
  p.on('crash', () => { plantee = true })
  try {
    await p.goto(base + 'login/', { waitUntil: 'domcontentloaded', timeout: 60000 })
    await p.waitForTimeout(3000)
    await p.locator('.auth-onglet-inscription').first().click()
    await p.waitForTimeout(2000)
    const titre = await p.locator('h1').first().innerText()
    note(`${w} px · bascule vers l'inscription : ${new URL(p.url()).pathname} « ${titre} »`, !p.url().includes('register'))
  } catch (e) {
    note(`${w} px · bascule vers l'inscription : ${plantee ? 'page plantée' : e.message.split('\n')[0]}`, true)
  }
  await p.close()
  await ctx.close()
}
await nav.close()

const rapport = `## WebKit de macOS — ${base}\n\n${lignes.join('\n')}\n\n${defauts} défaut(s).\n`
writeFileSync(`${sortie}/rapport.md`, rapport)
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, rapport)
console.log(rapport)
process.exit(defauts ? 1 : 0)
