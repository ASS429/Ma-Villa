/**
 * D'où vient la visite : le nom de campagne du lien d'arrivée, joint aux devis
 * et demandes envoyés ensuite, pour savoir quelle publicité amène des demandes.
 *
 * Gardé en mémoire seulement, jamais dans le navigateur : la politique de
 * confidentialité promet qu'il ne conserve que la connexion et l'affichage.
 * shortcut: une visite rechargée ou rouverte plus tard n'a plus de provenance ;
 * passer au sessionStorage si trop de demandes arrivent sans, et le dire dans la politique.
 */
let valeur: string | undefined

/** « facebook / jeunes / promo14 » ; « meta » pour un lien Meta sans paramètres de campagne. */
export function lireProvenance(recherche: string): string | undefined {
  const p = new URLSearchParams(recherche)
  const source = p.get('utm_source') || (p.has('fbclid') ? 'meta' : '')
  if (!source) return undefined
  return [source, p.get('utm_campaign'), p.get('utm_content')]
    .map((v) => v?.trim()).filter(Boolean).join(' / ').slice(0, 120)
}

/** À l'arrivée sur le site, avant que la navigation ne change l'adresse. */
export function noterProvenance(): void {
  valeur = lireProvenance(window.location.search)
}

export const provenance = (): string | undefined => valeur
