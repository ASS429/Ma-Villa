/**
 * Après `vite build` : le poids de ce que chaque visiteur télécharge, et les
 * textes qu'ESLint ne lit pas (page d'entrée, manifeste).
 *
 * Un seuil dépassé n'est pas une panne : c'est une question. Alléger, ou
 * relever le seuil en disant pourquoi dans le commit.
 */
import { readFile, readdir, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'

const Ko = 1024
const page = await readFile('dist/index.html', 'utf8')
const fichiers = [...new Set(page.match(/\/assets\/[\w.-]+\.(?:js|css)/g))]
const poids = async (motif) => {
  let total = 0
  for (const f of fichiers.filter((f) => motif.test(f))) total += gzipSync(await readFile(join('dist', f))).length
  return total
}

const defauts = []
// Relevé le 31 décembre 2026 : 142 Ko de scripts (dont 91 de React, du routeur
// et d'axios) et 38 Ko de styles. Avant le découpage par écran : 185 Ko.
for (const [nom, motif, plafond] of [['scripts', /\.js$/, 155], ['styles', /\.css$/, 40]]) {
  const p = await poids(motif)
  console.log(`  ${nom} de la première visite : ${Math.round(p / Ko)} Ko compressés (plafond ${plafond})`)
  if (p > plafond * Ko) defauts.push(`Les ${nom} de la première visite dépassent ${plafond} Ko.`)
}

for (const f of await readdir('public', { recursive: true })) {
  if (!/\.(png|jpe?g|webp|gif|avif)$/i.test(f)) continue
  const { size } = await stat(join('public', f))
  if (size > 200 * Ko) defauts.push(`public/${f} pèse ${Math.round(size / Ko)} Ko : convertir en WebP, 1 080 px au plus.`)
}

// Ce que le site ne promet plus (skill design-produit, « dire vrai aujourd'hui »).
const PROMESSES = [
  [/\bMbour\b/, 'aucune annonce à Mbour'],
  [/temps réel/, 'les disponibilités sont confirmées par l’équipe'],
  [/Wave|Orange Money/, 'le paiement en ligne peut être fermé'],
  [/directe(ment)? auprès des propriétaires/, 'c’est l’équipe qui répond'],
  [/fonts\.(googleapis|gstatic)/, 'les polices sont servies par nous'],
]
for (const f of ['index.html', 'public/manifest.webmanifest', 'public/hors-ligne.html']) {
  const texte = await readFile(f, 'utf8')
  for (const [motif, pourquoi] of PROMESSES) {
    const m = motif.exec(texte)
    if (m) defauts.push(`${f} : « ${m[0]} » — ${pourquoi}.`)
  }
}

if (defauts.length) {
  console.error('\n' + defauts.map((d) => `  ✗ ${d}`).join('\n'))
  process.exit(1)
}
console.log('  Poids et textes : conformes.')
