import { useEffect, useRef, useState, type CSSProperties, type ElementType } from 'react'
import { useLocation } from 'react-router-dom'
import { ArrowUp } from 'lucide-react'
import { useProgression, entreeVersLeMilieu } from '../lib/useProgression'
import { sansChassis } from '../lib/chassis'
import { cheminSansLangue, useLangue } from '../i18n/langue'
import { COMMUN } from '../i18n/commun'

/**
 * La série d'effets du 16 décembre 2026, tirée des captures envoyées le 15
 * (micro-interactions) et du portfolio de l'exploitant. Aucun ne porte
 * d'information : en mouvement réduit, ou au doigt pour ceux qui suivent le
 * curseur, la page reste entière. Les styles sont dans profondeur.css § 13.
 */

const page = () => {
  const course = document.documentElement.scrollHeight - innerHeight
  return course > 0 ? scrollY / course : 0
}

/**
 * Montée une fois, près de la racine : la barre de lecture en haut de l'écran,
 * le bouton de retour en haut, et l'écoute du curseur qui fait vivre les
 * `data-aimant` (le bouton suit un peu la souris) et les `data-projecteur`
 * (un halo suit la souris). Ni barre ni bouton dans le tunnel de paiement ni
 * dans la console : mêmes écrans que le bouton de contact (`sansChassis`).
 */
export default function Effets() {
  const { pathname } = useLocation()
  const { langue } = useLangue()
  const chemin = cheminSansLangue(pathname)
  const cache = sansChassis(chemin) || chemin.startsWith('/dashboard')
  const barre = useRef<HTMLDivElement>(null)
  useProgression(barre, page)
  const [loin, setLoin] = useState(false)

  useEffect(() => {
    let image = 0
    const mesurer = () => { image = 0; setLoin(scrollY > innerHeight * 1.5) }
    const demander = () => { if (!image) image = requestAnimationFrame(mesurer) }
    mesurer()
    addEventListener('scroll', demander, { passive: true })
    return () => { removeEventListener('scroll', demander); cancelAnimationFrame(image) }
  }, [])

  useEffect(() => {
    const fin = matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)')
    if (!fin.matches) return
    let aimant: HTMLElement | null = null
    let dernier: PointerEvent | null = null
    let image = 0
    const lacher = () => {
      aimant?.style.removeProperty('--aimant-x')
      aimant?.style.removeProperty('--aimant-y')
      aimant = null
    }
    const appliquer = () => {
      image = 0
      const e = dernier
      if (!e || !(e.target instanceof Element)) return
      const a = e.target.closest<HTMLElement>('[data-aimant]')
      if (a !== aimant) lacher()
      if (a) {
        aimant = a
        const r = a.getBoundingClientRect()
        // Un tiers du décalage, borné : le bouton penche vers la souris sans la suivre.
        a.style.setProperty('--aimant-x', `${(((e.clientX - r.left) / r.width) - 0.5) * 12}px`)
        a.style.setProperty('--aimant-y', `${(((e.clientY - r.top) / r.height) - 0.5) * 10}px`)
      }
      const p = e.target.closest<HTMLElement>('[data-projecteur]')
      if (p) {
        const r = p.getBoundingClientRect()
        p.style.setProperty('--mx', `${e.clientX - r.left}px`)
        p.style.setProperty('--my', `${e.clientY - r.top}px`)
      }
    }
    const bouger = (e: PointerEvent) => { dernier = e; if (!image) image = requestAnimationFrame(appliquer) }
    addEventListener('pointermove', bouger, { passive: true })
    document.documentElement.addEventListener('pointerleave', lacher)
    return () => {
      removeEventListener('pointermove', bouger)
      document.documentElement.removeEventListener('pointerleave', lacher)
      cancelAnimationFrame(image)
      lacher()
    }
  }, [])

  const remonter = () => {
    const reduit = matchMedia('(prefers-reduced-motion: reduce)').matches
    scrollTo({ top: 0, behavior: reduit ? 'instant' : 'smooth' })
  }

  if (cache) return null
  return (
    <>
      <div ref={barre} className="barre-lecture" aria-hidden="true" />
      <button
        type="button"
        onClick={remonter}
        className={`retour-en-haut${loin ? ' est-visible' : ''}`}
        aria-label={COMMUN[langue].pied.retourEnHaut}
      >
        <ArrowUp size={20} aria-hidden="true" />
      </button>
    </>
  )
}

/**
 * Un paragraphe dont les mots s'allument un à un au défilement, du gris au
 * texte plein, à mesure qu'il monte vers le milieu de l'écran (portfolio,
 * `data-scrub-words`). Le texte est entier dans le HTML : seul l'éclat varie.
 */
export function MotsQuiSallument({ texte, className = '' }: { texte: string; className?: string }) {
  const el = useRef<HTMLParagraphElement>(null)
  useProgression(el, entreeVersLeMilieu)
  const mots = texte.split(' ')
  return (
    <p ref={el} className={`mots-scrub ${className}`} style={{ '--n': mots.length } as CSSProperties}>
      {mots.map((m, i) => (
        <span key={i} style={{ '--i': i } as CSSProperties}>{i < mots.length - 1 ? `${m} ` : m}</span>
      ))}
    </p>
  )
}

/**
 * Un titre dont les mots basculent un à un depuis l'arrière quand il entre à
 * l'écran, puis un trait souligne le mot en italique (portfolio). Le texte
 * est rendu tel quel : sans script ou en mouvement réduit, il est déjà là.
 */
export function TitreBascule({
  as: Balise = 'h2',
  avant = '',
  accent,
  apres = '',
  className = '',
  style,
  id,
  immediat = false,
}: {
  as?: ElementType
  avant?: string
  accent?: string
  apres?: string
  className?: string
  style?: CSSProperties
  id?: string
  /** Titre de tête : il se relève au chargement, comme celui du héros. */
  immediat?: boolean
}) {
  const el = useRef<HTMLElement>(null)
  const [etat, setEtat] = useState(immediat ? ' est-pret est-vu' : '')

  useEffect(() => {
    const t = el.current
    if (immediat || !t || matchMedia('(prefers-reduced-motion: reduce)').matches || typeof IntersectionObserver === 'undefined') return
    // Caché seulement une fois le script là, et seulement s'il n'est pas déjà à l'écran.
    const r = t.getBoundingClientRect()
    if (r.top < innerHeight && r.bottom > 0) return
    setEtat(' est-pret')
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return
      setEtat(' est-pret est-vu')
      io.disconnect()
    }, { rootMargin: '0px 0px -12% 0px' })
    io.observe(t)
    return () => io.disconnect()
  }, [immediat])

  let i = 0
  const mots = (texte: string) =>
    texte.split(/(\s+)/).map((m, k) =>
      /^\s+$/.test(m) || !m ? m : <span key={k} className="mot" style={{ '--i': i++ } as CSSProperties}>{m}</span>
    )

  // Safari perd l'espace entre deux mots `inline-block` en fin de ligne
  // (« auSénégal ») : le nom du titre est donné en entier.
  return (
    <Balise ref={el} id={id} aria-label={avant + (accent ?? '') + apres} className={`titre-bascule ${className}${etat}`} style={{ ...style, '--n': `${(avant + (accent ?? '') + apres).split(/\s+/).filter(Boolean).length}` } as CSSProperties}>
      {mots(avant)}
      {accent && <em>{mots(accent)}</em>}
      {mots(apres)}
    </Balise>
  )
}
