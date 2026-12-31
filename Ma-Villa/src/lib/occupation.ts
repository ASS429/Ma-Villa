import type { PlagePrise } from '../types'

/**
 * Le séjour touche-t-il une plage déjà prise ? Même règle que
 * `Reservation::scopeChevauchant` : deux nuitées peuvent se toucher au jour du départ.
 */
export function chevauche(debut: string, fin: string, plages: PlagePrise[], nuitee: boolean): boolean {
  return plages.some((p) => nuitee && p.bords_libres
    ? p.date_debut < fin && p.date_fin > debut
    : p.date_debut <= fin && p.date_fin >= debut)
}
