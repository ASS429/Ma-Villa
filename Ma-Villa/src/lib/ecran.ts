import { lazy } from 'react'

const CLE = 'passetemps-rechargement'

/**
 * Un onglet resté ouvert pendant une publication demande un morceau de code
 * que le serveur n'a plus. On recharge la page, une fois par minute au plus :
 * au-delà, ou hors connexion, l'erreur remonte à l'écran prévu pour elle.
 */
function rechargerUneFois(erreur: unknown): Promise<never> {
  let dernier = 0
  try {
    dernier = Number(sessionStorage.getItem(CLE) ?? 0)
    sessionStorage.setItem(CLE, String(Date.now()))
  } catch {
    // Sans mémoire de session, rien n'empêcherait de recharger en boucle.
    return Promise.reject(erreur)
  }
  if (!navigator.onLine || Date.now() - dernier < 60_000) return Promise.reject(erreur)

  window.location.reload()
  return new Promise(() => {})
}

/** `lazy()`, qui survit à une publication faite pendant que l'onglet était ouvert. */
export const ecran: typeof lazy = (charger) => lazy(() => charger().catch(rechargerUneFois))
