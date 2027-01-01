import { describe, expect, test } from 'vitest'
import dates from '../../backend/tests/cas/dates-prises.json'
import prix from '../../backend/tests/cas/prix-sejour.json'
import telephones from '../../backend/tests/cas/telephone.json'
import { enSlug as slugDuPrerendu, lieuCourt, titreDuType as titreDuPrerendu, TYPES_EN } from '../scripts/villes.mjs'
import { METIER } from '../src/i18n/metier'
import { lieu } from '../src/lib/lieu'
import { chevauche } from '../src/lib/occupation'
import { prixSejour } from '../src/lib/prix'
import { chiffresDuNumero, numeroLocal } from '../src/lib/telephone'
import { enSlug, titreDuType } from '../src/lib/villes'
import type { Tarif } from '../src/types'

// Les mêmes cas que `backend/tests/Feature/CasPartagesTest.php`.
describe('le site calcule comme le serveur', () => {
  test.each(prix)('prix : $cas', (c) => {
    const tarif = { type_tarif: c.type, prix: c.prix, prix_semaine: c.prix_semaine, prix_mois: c.prix_mois } as unknown as Tarif
    expect(prixSejour(tarif, c.du, c.au)).toEqual({
      unites: c.unites, montant: c.montant, sansReduction: c.sans_reduction, prixApplique: c.prix_applique,
    })
  })

  test.each(telephones)('numéro : $saisie', (c) => {
    expect(chiffresDuNumero(c.saisie)).toBe(c.chiffres)
    expect(numeroLocal(c.saisie)).toBe(c.local)
  })

  test.each(dates)('dates : $cas', (c) => {
    const plage = { date_debut: '2026-08-10', date_fin: '2026-08-12', bords_libres: c.pris === 'nuitee' && !c.battement }
    const jour = (n: number) => `2026-08-${String(n).padStart(2, '0')}`
    expect(!chevauche(jour(c.du), jour(c.au), [plage], c.demande === 'nuitee')).toBe(c.libre)
  })
})

// Deux adresses ou deux titres pour une même page : Google n'en retiendrait qu'un.
describe('le pré-rendu nomme les pages comme l’application', () => {
  test.each(['Saint-Louis', 'Thiès', 'Saly', 'La Somone', 'Cap Skirring', 'Île de Gorée', ' Mbour '])('adresse : %s', (ville) => {
    expect(slugDuPrerendu(ville)).toBe(enSlug(ville))
  })

  test.each([
    ['Thies', 'Thiès', 'Thiès'],
    ['Saly Carrefour', 'Saly', 'Saly Carrefour'],
    ['Malika plage', 'Dakar', 'Malika plage, Dakar'],
    [null, 'Dakar', 'Dakar'],
    ['Yoff', null, 'Yoff'],
    ['  ', 'Dakar', 'Dakar'],
    [null, null, ''],
  ])('lieu : %s, %s', (quartier, ville, attendu) => {
    expect(lieuCourt(quartier, ville)).toBe(attendu)
    expect(lieu(quartier, ville)).toBe(attendu)
  })

  test.each([
    ['studio', 'Studios', 'fr', 'Studios meublés à louer à Thiès'],
    ['chambre', 'Chambres', 'fr', 'Chambres meublées à louer à Thiès'],
    ['hotel', 'Hôtels', 'fr', 'Hôtels à louer à Thiès'],
    ['studio', 'Studios', 'en', 'Furnished studios to rent in Thiès'],
    ['hotel', 'Hotels', 'en', 'Hotels to rent in Thiès'],
  ] as const)('type : %s (%s, %s)', (cle, pluriel, langue, attendu) => {
    expect(titreDuType(cle, pluriel, 'Thiès', langue)).toBe(attendu)
    expect(titreDuPrerendu(cle, pluriel, 'Thiès', langue)).toBe(attendu)
  })

  test('les types portent le même nom anglais', () => {
    for (const [cle, { pluriel }] of Object.entries(METIER.en.categorie)) expect(TYPES_EN[cle as keyof typeof TYPES_EN]).toBe(pluriel)
  })
})
