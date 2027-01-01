// Les fenêtres se conduisent au clavier (src/lib/useFenetre.ts).
import { test, expect, conduireAuClavier } from './base.mjs'

test('menu et recherche au téléphone', async ({ page }, info) => {
  test.skip(info.project.name !== 'telephone', 'remplacés par la barre à l’ordinateur')
  await page.goto('/')
  await conduireAuClavier(page, page.locator('.commande-entete[aria-haspopup="dialog"]:visible'), 'menu')
  await conduireAuClavier(page, page.locator('.recherche-compacte:visible').first(), 'recherche')
})

test('filtres', async ({ page }) => {
  await page.goto('/hebergements')
  await conduireAuClavier(page, page.getByRole('button', { name: 'Filtres' }), 'filtres')
})

test('photos d’une annonce', async ({ page }) => {
  await page.goto('/hebergements/1/')
  await conduireAuClavier(page, page.locator('.galerie-diapo button').first(), 'photos')
})

test.describe('console', () => {
  test.use({ storageState: 'e2e/.sessions/admin.json' })

  test('menu au téléphone', async ({ page }, info) => {
    test.skip(info.project.name !== 'telephone')
    await page.goto('/admin')
    await conduireAuClavier(page, page.getByRole('button', { name: 'Ouvrir le menu' }), 'console-menu')
  })

  test('retirer une annonce', async ({ page }) => {
    await page.goto('/admin/villas?statut=validee')
    await page.getByRole('button', { name: /validée|en ligne/i }).first().click({ timeout: 5000 }).catch(() => {})
    await conduireAuClavier(page, page.getByRole('button', { name: 'Retirer', exact: true }).first(), 'console-retirer')
  })

  test('modifier un article', async ({ page }) => {
    await page.goto('/admin/oeuvres')
    await conduireAuClavier(page, page.locator('.admin-oeuvre').first(), 'console-article')
  })

  test('supprimer : Entrée ne supprime pas', async ({ page }) => {
    await page.goto('/admin/avis')
    const boutons = page.getByRole('button', { name: 'Supprimer cet avis' })
    await boutons.first().waitFor()
    const avant = await boutons.count()
    await conduireAuClavier(page, boutons.first(), 'console-supprimer')
    // Le foyer est sur « Annuler » : valider sans lire ne détruit rien.
    await boutons.first().press('Enter')
    await expect(page.getByRole('button', { name: 'Annuler' })).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('dialog')).toBeHidden()
    await expect(boutons).toHaveCount(avant)
  })
})
