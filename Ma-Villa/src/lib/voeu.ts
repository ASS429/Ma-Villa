import { aujourdhui } from './format'

// À retirer après le 15 janvier 2027, avec VoeuNouvelAn.tsx, `voeu` dans i18n/divers.ts
// et « 8 bis » dans profondeur.css : passé cette date, plus rien ne s'affiche.
const DERNIER_JOUR = '2027-01-15'
const CLE = 'voeu-2027'

/** Le vœu n'est dû qu'une fois par appareil, jusqu'au 15 janvier inclus. */
export function voeuAFaire(): boolean {
  try {
    return aujourdhui() <= DERNIER_JOUR && localStorage.getItem(CLE) === null
  } catch {
    return false // Sans mémoire, il reviendrait à chaque page : mieux vaut s'en passer.
  }
}

export function retenirVoeu(): void {
  try {
    localStorage.setItem(CLE, '1')
  } catch {
    /* Mémoire pleine : le vœu se représentera, sans conséquence. */
  }
}
