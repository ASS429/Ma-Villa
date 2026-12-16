import { useEffect, type RefObject } from 'react'

/**
 * Pose `--p`, de 0 à 1, sur un élément (ou sur ceux que `selecteur` désigne
 * sous lui) à mesure qu'on défile. Le CSS en tire l'instant d'une animation
 * à l'arrêt : `animation-delay: calc(var(--p) * -1s)` (profondeur.css § 11).
 *
 * Remplace `animation-timeline`, que Safari d'iOS 18 et d'avant, Firefox et
 * les vieux Samsung ignorent : la journée, le voile du héros et les chiffres
 * des étapes y restaient immobiles (16 déc. 2026).
 *
 * `calcul` reçoit le rectangle de l'élément et la hauteur de l'écran. Le
 * déclarer hors du composant : une fonction recréée à chaque rendu
 * réabonnerait l'écouteur à chaque rendu.
 */
export function useProgression(
  racine: RefObject<HTMLElement | null>,
  calcul: (rect: DOMRect, hauteur: number) => number,
  selecteur?: string,
) {
  useEffect(() => {
    const el = racine.current
    if (!el) return
    // Relues à chaque mesure : une liste chargée après le montage (les cartes
    // en vedette) n'existe pas encore quand l'effet démarre.
    const avant = new WeakMap<HTMLElement, string>()
    let image = 0
    const mesurer = () => {
      image = 0
      const cibles = selecteur ? el.querySelectorAll<HTMLElement>(selecteur) : [el]
      cibles.forEach((c) => {
        const p = Math.min(1, Math.max(0, calcul(c.getBoundingClientRect(), innerHeight) || 0)).toFixed(4)
        if (p !== avant.get(c)) { avant.set(c, p); c.style.setProperty('--p', p) }
      })
    }
    const demander = () => { if (!image) image = requestAnimationFrame(mesurer) }
    mesurer()
    addEventListener('scroll', demander, { passive: true })
    addEventListener('resize', demander)
    // Une grille chargée après coup change la taille du conteneur : mesurée tout
    // de suite, plutôt qu'au premier défilement, où une rangée déjà visible se
    // serait couchée d'un coup (16 déc. 2026).
    const taille = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(demander)
    taille?.observe(el)
    return () => {
      removeEventListener('scroll', demander)
      removeEventListener('resize', demander)
      taille?.disconnect()
      cancelAnimationFrame(image)
    }
  }, [racine, calcul, selecteur])
}

/** 0 en haut de page, 1 quand on a défilé la hauteur du bloc : une photo de tête que le contenu recouvre. */
export const recouverte = (r: DOMRect) => scrollY / Math.max(1, r.height)

/** Plage `contain` d'un bloc plus haut que l'écran : 0 quand son haut touche le haut de
    l'écran, 1 quand son bas touche le bas. Celle d'une section épinglée. */
export const dansLaSection = (r: DOMRect, h: number) => -r.top / Math.max(1, r.height - h)

/** Plage `entry 0%` → `cover 50%` : de « son haut paraît en bas de l'écran » à « centré ». */
export const arriveeVersLeMilieu = (r: DOMRect, h: number) =>
  (h - r.top) / Math.max(1, (h + r.height) / 2)

/** Un trajet qu'on suit en lisant : 0 quand le haut du bloc passe aux 4/5 de l'écran,
    1 quand son bas atteint le milieu. Les étapes de l'accueil s'en partagent les tiers. */
export const parcourue = (r: DOMRect, h: number) => (h * .8 - r.top) / Math.max(1, r.height + h * .3)

/** Plage `entry 100%` → `cover 50%` : de « entré en entier par le bas » à « centré ». */
export const entreeVersLeMilieu = (r: DOMRect, h: number) =>
  (h - r.bottom) / Math.max(1, (h - r.height) / 2)
