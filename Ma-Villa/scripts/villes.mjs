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
 * `tests/partages.test.ts` compare les deux.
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

/**
 * Le titre d'une page « type dans une ville » : « Studios meublés à louer à Thiès ».
 * Jumeau de celui de `src/lib/villes.ts`, comparé par `tests/partages.test.ts`.
 */
const MEUBLES = {
  villa: 'meublées', residence: 'meublées', chambre: 'meublées', studio: 'meublés', appartement: 'meublés',
}

export function titreDuType(cle, pluriel, ville, langue) {
  const meuble = MEUBLES[cle]
  if (langue === 'en') return `${meuble ? `Furnished ${pluriel.toLowerCase()}` : pluriel} to rent in ${ville}`
  return `${pluriel}${meuble ? ` ${meuble}` : ''} à louer à ${ville}`
}

/** Les types en anglais, comme `METIER.en.categorie` de `src/i18n/metier.ts`. */
export const TYPES_EN = {
  villa: 'Villas', appartement: 'Apartments', residence: 'Residences', studio: 'Studios',
  chambre: 'Rooms', hotel: 'Hotels', auberge: 'Guesthouses',
}
