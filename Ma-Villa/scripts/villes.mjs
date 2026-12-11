/**
 * L'adresse lisible d'une destination : « Saint-Louis » → `saint-louis`.
 *
 * Partagée par `prerendu.mjs`, qui écrit les pages, et par
 * `fraicheur-du-plan-de-site.mjs`, qui vérifie qu'elles sont à jour. Les deux
 * doivent nommer la même adresse, sinon le contrôle nocturne réclamerait une
 * reconstruction à chaque passage.
 *
 * ⚠️ `src/lib/villes.ts` en tient la version TypeScript, pour l'application.
 * Elles doivent rendre exactement le même texte : c'est la seule chose qui
 * garantit que la page pré-rendue et la page de l'application vivent à la
 * même adresse.
 */
export const enSlug = (ville) =>
  String(ville)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')

/**
 * Le lieu d'une annonce — quartier puis ville — sans la répétition.
 *
 * ⚠️ Jumeau de `lieu()` de `src/lib/lieu.ts`, limité à deux parties : un script
 * `.mjs` ne peut pas importer le TypeScript de l'application. Les deux doivent
 * rendre **exactement** le même texte, sinon le titre livré par le pré-rendu et
 * le titre réécrit au rendu se contrediraient — et c'est le rendu que Google
 * retient.
 *
 * La règle : une partie déjà contenue dans une autre ne s'écrit pas, accents et
 * casse ignorés, la plus longue gagne ; à égalité, la ville.
 *
 * `node scripts/villes.mjs` vérifie les cas qui comptent.
 */
export function lieuCourt(quartier, ville) {
  const cle = (t) =>
    String(t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

  return [quartier, ville]
    .map((p, rang) => ({ texte: String(p ?? '').trim(), rang }))
    .filter((p) => p.texte !== '')
    .map((p) => ({ ...p, cle: cle(p.texte) }))
    .filter((p) => p.cle !== '')
    .sort((a, b) => b.cle.length - a.cle.length || b.rang - a.rang)
    .reduce((gardees, p) => (gardees.some((g) => g.cle.includes(p.cle)) ? gardees : [...gardees, p]), [])
    .sort((a, b) => a.rang - b.rang)
    .map((p) => p.texte)
    .join(', ')
}

/* ── Contrôle, à l'exécution directe : `node scripts/villes.mjs` ───── */

if (process.argv[1]?.endsWith('villes.mjs')) {
  const { strictEqual } = await import('node:assert')

  // Les cas viennent des annonces réelles : les propriétaires écrivent souvent
  // la ville dans le quartier, et « Thies » sans accent.
  strictEqual(lieuCourt('Thies', 'Thiès'), 'Thiès')
  strictEqual(lieuCourt('Saly Carrefour', 'Saly'), 'Saly Carrefour')
  strictEqual(lieuCourt('Malika plage', 'Dakar'), 'Malika plage, Dakar')
  strictEqual(lieuCourt(null, 'Dakar'), 'Dakar')
  strictEqual(lieuCourt('Yoff', null), 'Yoff')
  strictEqual(lieuCourt('  ', 'Dakar'), 'Dakar')
  strictEqual(lieuCourt(null, null), '')

  strictEqual(enSlug('Saint-Louis'), 'saint-louis')
  strictEqual(enSlug('Thiès'), 'thies')

  console.log('villes.mjs : 9 contrôles passés')
}
