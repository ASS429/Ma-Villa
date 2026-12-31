import type { Commande } from '../types'

/** Le même plafond que le serveur (`CommandeController::QUANTITE_MAX`), qui fait foi. */
export const QUANTITE_MAX = 10

/** « T-shirt · M × 2 » : ce qui a été commandé, en une ligne. */
export function articleCommande(c: Pick<Commande, 'oeuvre_titre' | 'taille' | 'quantite'>): string {
  return `${c.oeuvre_titre}${c.taille ? ` · ${c.taille}` : ''}${c.quantite > 1 ? ` × ${c.quantite}` : ''}`
}
