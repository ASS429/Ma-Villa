import { test as base, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

export { expect }

/** Une page qui fait échouer le parcours si elle lève une erreur, même sans le montrer. */
export const test = base.extend({
  page: async ({ page }, use) => {
    const erreurs = []
    // Sur un site en ligne, on regarde et on n'écrit jamais.
    if (process.env.E2E_SITE) {
      await page.route('**/*', (r) => (['GET', 'HEAD', 'OPTIONS'].includes(r.request().method()) ? r.continue() : r.abort()))
    }
    page.on('pageerror', (e) => erreurs.push(e.message))
    // « Failed to load resource » double la réponse du serveur, contrôlée juste après.
    page.on('console', (m) => { if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) erreurs.push(m.text()) })
    // 503 est une réponse voulue : paiement ou réservation fermés.
    page.on('response', (r) => { if (r.status() >= 500 && r.status() !== 503) erreurs.push(`${r.status()} ${r.url()}`) })
    await use(page)
    expect(erreurs, 'erreurs de la page').toEqual([])
  },
})

const capture = (nom) => ({ path: `e2e/.captures/${test.info().project.name}/${nom}.png` })

/** Les défauts d'accessibilité sérieux : règle, puis les éléments en cause. */
export async function defauts(page, dans) {
  const axe = new AxeBuilder({ page }).exclude('.leaflet-container')
  if (dans) axe.include(dans)
  const { violations } = await axe.analyze()
  // Une carte entière est un lien : son libellé commence par le nom écrit, puis s'arrête à la ville.
  for (const v of violations) if (v.id === 'label-content-name-mismatch') v.nodes = v.nodes.filter((n) => !n.html.includes('class="carte-villa"'))
  return violations
    .filter((v) => v.nodes.length && (v.impact === 'serious' || v.impact === 'critical'))
    .map((v) => `${v.id} (${v.nodes.length}) : ${v.nodes.slice(0, 4).map((n) => n.target.join(' ')).join(' | ')}`)
}

/** Ce que toute page doit : un titre, rien qui dépasse, rien d'illisible. */
export async function controler(page, nom) {
  await page.waitForLoadState('networkidle')
  await expect(page.locator('h1:visible').first()).toBeVisible()
  // La largeur demandée, pas `innerWidth` : au téléphone, une page qui dépasse l'élargit.
  const depasse = await page.evaluate((largeur) => document.documentElement.scrollWidth - largeur, page.viewportSize().width)
  expect.soft(depasse, 'pixels qui dépassent à droite').toBeLessThanOrEqual(0)
  await page.screenshot({ ...capture(nom), fullPage: true })
  expect.soft(await defauts(page), 'accessibilité').toEqual([])
}

/**
 * Ce que toute fenêtre doit au clavier : s'ouvrir avec Entrée, prendre le foyer, le
 * garder, se fermer avec Échap et le rendre au bouton qui l'a ouverte.
 */
export async function conduireAuClavier(page, bouton, nom) {
  await bouton.scrollIntoViewIfNeeded()
  await bouton.focus()
  await page.keyboard.press('Enter')
  const fenetre = page.getByRole('dialog')
  await expect(fenetre).toBeVisible()
  const dedans = () => fenetre.evaluate((f) => f.contains(document.activeElement))
  expect(await dedans(), 'le foyer entre dans la fenêtre').toBe(true)
  await page.waitForTimeout(400) // la fin de l'entrée en scène
  await page.screenshot(capture(nom))
  expect.soft(await defauts(page, '[role="dialog"]'), 'accessibilité').toEqual([])

  for (const touche of [...Array(30).fill('Tab'), ...Array(5).fill('Shift+Tab')]) {
    await page.keyboard.press(touche)
    expect(await dedans(), `${touche} garde le foyer dans la fenêtre`).toBe(true)
  }
  await page.keyboard.press('Escape')
  await expect(fenetre).toBeHidden()
  await expect(bouton).toBeFocused()
}
