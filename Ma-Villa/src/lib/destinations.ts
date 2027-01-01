import api from '../services/api'

export interface Destination {
  ville: string
  nb: number
  prix_min: number | string | null
  photo: string | null
  photo_tailles?: boolean
  /** Combien d'annonces de chaque type. Absent tant que l'API n'est pas à jour. */
  types?: { cle: string; nb: number }[]
}

/** En dessous, un type n'a pas sa page dans une ville. Jumeau de `prerendu.mjs`. */
export const TYPE_MINIMUM = 3

let enCours: Promise<Destination[]> | null = null

/**
 * Les villes publiées, triées par nombre d'annonces (l'API les rend ainsi).
 *
 * Le héros et l'accordéon « Où allez-vous ? » les lisent sur la même page :
 * une seule requête pour les deux. Sans signal d'annulation, puisque partagée ;
 * `useRequete` ignore déjà une réponse arrivée après le démontage. Un échec
 * libère la place, pour que la visite suivante réessaie.
 * shortcut: gardée pour toute la session, une annonce publiée entre-temps
 * n'apparaît qu'au rechargement — suffisant tant que l'offre bouge à la journée.
 */
export function chargerDestinations(): Promise<Destination[]> {
  enCours ??= api.get<Destination[]>('/destinations')
    .then((r) => (Array.isArray(r.data) ? r.data : []))
    .catch((e) => { enCours = null; throw e })
  return enCours
}
