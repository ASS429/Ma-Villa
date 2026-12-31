import type { Commande, LigneCommande } from '../types'

/** Le même plafond que le serveur (`CommandeController::QUANTITE_MAX`), qui fait foi. */
export const QUANTITE_MAX = 10

/** Une réponse d'avant le panier n'a pas de lignes : son résumé en tient lieu. */
export function lignesDe(c: Commande): LigneCommande[] {
  return c.lignes?.length
    ? c.lignes
    : [{ titre: c.oeuvre_titre, artiste: c.oeuvre_artiste, taille: c.taille, quantite: c.quantite, montant: c.montant_oeuvre }]
}

/** « T-shirt · M × 2 » */
export function libelleLigne(l: Pick<LigneCommande, 'titre' | 'taille' | 'quantite'>): string {
  return `${l.titre}${l.taille ? ` · ${l.taille}` : ''}${l.quantite > 1 ? ` × ${l.quantite}` : ''}`
}

/** « T-shirt · M × 2, Panier » : tout ce qui a été commandé, d'un seul tenant. */
export function articleCommande(c: Commande): string {
  return lignesDe(c).map(libelleLigne).join(', ')
}
