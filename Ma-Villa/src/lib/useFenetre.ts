import { useCallback, useEffect, useRef } from 'react'

const CIBLES = 'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), video[controls], [tabindex="0"]'

/** Les fenêtres ouvertes, la dernière au-dessus : elle seule répond au clavier. */
const ouvertes: HTMLElement[] = []

/**
 * Ce qu'une fenêtre doit au clavier : prendre le foyer en s'ouvrant (sur
 * l'élément `data-foyer`, sinon sur elle-même), le retenir, se fermer avec Échap,
 * et le rendre là où il était. La page derrière ne défile plus.
 *
 * À poser en `ref` sur l'élément `role="dialog"`.
 */
export function useFenetre(fermer: () => void) {
  const derniere = useRef(fermer)
  useEffect(() => { derniere.current = fermer })

  return useCallback((fenetre: HTMLElement | null) => {
    if (!fenetre) return
    const avant = document.activeElement
    const racine = document.documentElement
    const defilement = racine.style.overflow
    ouvertes.push(fenetre)
    racine.style.overflow = 'hidden'

    const accueil = fenetre.querySelector<HTMLElement>('[data-foyer]') ?? fenetre
    if (accueil === fenetre) {
      fenetre.tabIndex = -1
      fenetre.style.outline = 'none'
    }
    accueil.focus({ preventScroll: true })

    const clavier = (e: KeyboardEvent) => {
      if (ouvertes.at(-1) !== fenetre) return
      if (e.key === 'Escape') derniere.current()
      if (e.key !== 'Tab') return

      const cibles = [...fenetre.querySelectorAll<HTMLElement>(CIBLES)].filter((c) => c.getClientRects().length > 0)
      const [premiere, fin] = [cibles[0], cibles.at(-1)]
      const ici = document.activeElement
      if (!premiere || !fin) e.preventDefault()
      else if (e.shiftKey ? ici === premiere || ici === fenetre : ici === fin) {
        e.preventDefault();
        (e.shiftKey ? fin : premiere).focus()
      }
    }
    document.addEventListener('keydown', clavier)

    return () => {
      document.removeEventListener('keydown', clavier)
      ouvertes.splice(ouvertes.indexOf(fenetre), 1)
      racine.style.overflow = defilement
      if (avant instanceof HTMLElement) avant.focus({ preventScroll: true })
    }
  }, [])
}
