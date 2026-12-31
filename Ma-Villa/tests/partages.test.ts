import { describe, expect, test } from 'vitest'
import dates from '../../backend/tests/cas/dates-prises.json'
import prix from '../../backend/tests/cas/prix-sejour.json'
import telephones from '../../backend/tests/cas/telephone.json'
import { enSlug as slugDuPrerendu, lieuCourt } from '../scripts/villes.mjs'
import { lieu } from '../src/lib/lieu'
import { chevauche } from '../src/lib/occupation'
import { prixSejour } from '../src/lib/prix'
import { chiffresDuNumero, numeroLocal } from '../src/lib/telephone'
import { enSlug } from '../src/lib/villes'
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
})
