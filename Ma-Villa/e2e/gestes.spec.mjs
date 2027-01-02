// Les gestes qui comptent, d'un bout à l'autre : se connecter, demander un devis.
import { test, expect } from './base.mjs'

const dansNJours = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10)

test('se connecter', async ({ page }) => {
  await page.goto('/login')
  await page.getByLabel('Téléphone ou e-mail').fill('fatou.ndiaye@mavilla.sn')
  await page.getByLabel('Mot de passe', { exact: true }).fill('password')
  await page.getByLabel('Mot de passe', { exact: true }).press('Enter')
  await expect(page).toHaveURL(/\/dashboard/)
})

test('demander un devis depuis une annonce', async ({ page }, info) => {
  await page.goto('/hebergements/1/')
  await page.locator('.parcours-option:visible').first().click()
  await page.locator('.parcours-formule:visible:not(.est-impossible)').first().click()
  // Deux projets, mêmes données : chacun ses dates.
  const debut = info.project.name === 'telephone' ? 60 : 90
  await page.locator('#r-debut').fill(dansNJours(debut))
  await page.locator('#r-fin').fill(dansNJours(debut + 3))
  await page.getByLabel('Votre nom (ou celui de la société)').fill('Awa Essai')
  await page.getByLabel('Téléphone (WhatsApp de préférence)').fill('77 000 00 00')
  await page.getByRole('button', { name: 'Établir mon devis' }).click()
  await expect(page.getByText(/^Devis .+ prêt · [\d\s]+FCFA$/)).toBeVisible()
  const pdf = await page.request.get(await page.locator('.devis-pret a').getAttribute('href'))
  expect(pdf.headers()['content-type']).toContain('application/pdf')
})

// À retirer avec le vœu, après le 15 janvier 2027 (src/lib/voeu.ts).
test('la bonne année : une fois, jamais devant une commande', async ({ page }) => {
  await page.clock.setFixedTime('2027-01-05T10:00:00Z')
  const voeu = page.locator('.voeu')
  await page.goto('/boutique/1/commander')
  await expect(page.locator('h1:visible').first()).toBeVisible()
  await expect(voeu).toHaveCount(0)
  await page.goto('/hebergements')
  await expect(voeu).toContainText('Bonne année 2027')
  await voeu.getByRole('button').click()
  await expect(voeu).toHaveCount(0)
  await page.goto('/')
  await expect(page.locator('h1:visible').first()).toBeVisible()
  await expect(voeu).toHaveCount(0)
})
