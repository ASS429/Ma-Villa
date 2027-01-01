// Chaque page s'ouvre, tient dans l'écran et se lit. Une page ajoutée au site
// s'ajoute ici.
import { test, controler } from './base.mjs'

const PAGES = {
  visiteur: [
    '/', '/hebergements', '/hebergements/1/', '/destinations/saly', '/destinations/saly/villas', '/transport', '/restauration',
    '/login', '/register', '/mot-de-passe-oublie',
    '/conditions-generales', '/confidentialite', '/annulation', '/mentions-legales', '/conditions-vente',
    '/boutique', '/boutique/1', '/boutique/panier', '/boutique/1/commander', '/cette-page-n-existe-pas',
    '/en', '/en/hebergements', '/en/hebergements/1/', '/en/login',
  ],
  client: ['/dashboard', '/dashboard/reservations', '/dashboard/favoris', '/dashboard/profil', '/boutique/commandes'],
  proprietaire: ['/dashboard', '/dashboard/villas', '/dashboard/villas/nouvelle', '/dashboard/villas/1', '/dashboard/reservations', '/dashboard/revenus'],
  admin: [
    '/admin', '/admin/tableau-de-bord', '/admin/villas', '/admin/utilisateurs', '/admin/utilisateurs/2', '/admin/avis',
    '/admin/paiement', '/admin/notifications', '/admin/courriel', '/admin/journal', '/admin/reversements',
    '/admin/remboursements', '/admin/reservations', '/admin/deboursement', '/admin/oeuvres', '/admin/commandes',
    '/admin/demandes', '/admin/demandes-particulieres', '/admin/clients', '/admin/pilotage', '/admin/reglements',
    '/admin/devis', '/admin/devis/nouveau',
  ],
}

/** En ligne, l'annonce et l'article n° 1 n'existent pas : on prend les premiers de la liste. */
async function existante(page, chemin) {
  if (!process.env.E2E_SITE) return chemin
  const liste = chemin.includes('hebergements') ? '/hebergements/' : '/boutique/'
  await page.goto(liste)
  // La navigation mène aussi à la liste : on attend un lien qui porte un numéro.
  const numero = await page.waitForFunction((debut) => [...document.querySelectorAll(`a[href^="${debut}"]`)]
    .map((a) => a.getAttribute('href').match(/\/(\d+)\/?$/)?.[1]).find(Boolean), liste)
  const id = await numero.jsonValue()
  return chemin.replace('/1', `/${id}`)
}

for (const [role, pages] of Object.entries(PAGES)) {
  test.describe(role, () => {
    if (role !== 'visiteur') test.use({ storageState: `e2e/.sessions/${role}.json` })
    for (const chemin of pages) {
      test(chemin, async ({ page }) => {
        await page.goto(chemin.includes('/1') ? await existante(page, chemin) : chemin)
        await controler(page, `${role}${chemin.replaceAll('/', '_')}`)
      })
    }
  })
}

test('visiteur, thème sombre', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  for (const chemin of ['/', '/hebergements', '/hebergements/1/']) {
    await page.goto(chemin.includes('/1') ? await existante(page, chemin) : chemin)
    await controler(page, `sombre${chemin.replaceAll('/', '_')}`)
  }
})
