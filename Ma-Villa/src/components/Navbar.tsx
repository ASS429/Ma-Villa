import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { BedDouble, Car, ChevronRight, LayoutDashboard, Package, Palette, ShoppingBag, UtensilsCrossed } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useTheme } from '../context/ThemeContext'
import { useConfig } from '../context/ConfigContext'
import { useLiensServices } from '../prestations/useLiensServices'
import { usePanier } from '../lib/panier'
import { cheminSansLangue, useLangue } from '../i18n/langue'
import { COMMUN } from '../i18n/commun'
import ChoixLangue from '../i18n/ChoixLangue'
import Marque from './Marque'
import { ButtonLink } from './ui/Button'
import villaMatin from '../assets/journee/villa-matin-720.webp'
import villaMidi from '../assets/journee/villa-midi-720.webp'
import villaSoir from '../assets/journee/villa-soir-720.webp'
import villaNuit from '../assets/journee/villa-nuit-720.webp'

function IconMenu() {
  return (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
    </svg>
  )
}
function IconX() {
  return (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
    </svg>
  )
}
function IconSun() {
  return (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
      <circle cx="12" cy="12" r="5" />
      <path strokeLinecap="round" d="M12 2v2M12 20v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M2 12h2M20 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42" />
    </svg>
  )
}
function IconMoon() {
  return (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
    </svg>
  )
}

export default function Navbar() {
  const { user, logout } = useAuth()
  const { boutique } = useConfig()
  const services = useLiensServices()
  const { isDark, toggleTheme } = useTheme()
  const location = useLocation()
  const [open, setOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const close = () => setOpen(false)
  const boutonMenu = useRef<HTMLButtonElement>(null)
  // Stable : le tiroir s'en sert dans un effet, qui sinon rendrait le focus à la croix à chaque rendu.
  const fermerTiroir = useCallback(() => { setOpen(false); boutonMenu.current?.focus() }, [])

  const { langue, lien } = useLangue()
  const t = COMMUN[langue].nav
  const isHome = cheminSansLangue(location.pathname) === '/'

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 60)
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  // Transparent on home hero, solid elsewhere
  const transparent = isHome && !scrolled
  const dashLink = user?.role === 'admin' ? '/admin' : '/dashboard'
  const dashLabel = user?.role === 'admin' ? t.admin : t.monEspace

  // Hors photo, la couleur suit les tokens : les deux branches Tailwind
  // qu'il y avait ici redisaient `--text-2` en la figeant, et ne suivaient
  // donc plus le thème si celui-ci évoluait.
  const navTextClass = `nav-lien${transparent ? ' sur-photo' : ''}`

  return (
    <>
      <div className="px-3 sm:px-6 md:px-12 lg:px-16 barre-haute relative z-40">
        <nav
          className="rounded-2xl px-4 sm:px-5 py-3 flex items-center justify-between transition-all duration-300"
          style={{
            background: transparent
              ? 'rgba(0,0,0,0.2)'
              : isDark
                ? 'rgba(0,0,0,0.85)'
                : 'rgba(255,255,255,0.85)',
            backdropFilter: 'blur(12px)',
            WebkitBackdropFilter: 'blur(12px)',
            border: transparent
              ? '1px solid rgba(255,255,255,0.15)'
              : `1px solid var(--border)`,
            boxShadow: transparent ? 'none' : 'var(--shadow-sm)',
          }}
        >
          <Marque taille="md" sombre={transparent} onClick={close} />

          {/* Desktop links — à partir de 1 024 px seulement : à 768, liens et
              boutons faisaient 860 px, et « S'inscrire » sortait de l'écran
              (mesuré le 15 décembre 2026). En dessous, le menu à tiroir. */}
          <div className="hidden lg:flex items-center gap-7">
            <NavLink to={lien('/hebergements/')} className={`text-sm transition-colors ${navTextClass}`}>
              {t.hebergements}
            </NavLink>
            {services.map((l) => (
              <NavLink key={l.cle} to={l.to} className={`text-sm transition-colors ${navTextClass}`}>
                {l.label}
              </NavLink>
            ))}
            {boutique.actif && (
              <NavLink to={lien('/boutique/')} className={`text-sm transition-colors ${navTextClass}`}>
                {t.boutique}
              </NavLink>
            )}
            {user && (
              <NavLink to={dashLink} className={`text-sm transition-colors ${navTextClass}`}>
                {dashLabel}
              </NavLink>
            )}
          </div>

          {/* Desktop right */}
          <div className="hidden lg:flex items-center gap-3">
            <ChoixLangue compact style={{ color: transparent ? 'rgba(255,255,255,0.85)' : 'var(--text-2)' }} />
            <LienPanier couleur={transparent ? 'rgba(255,255,255,0.85)' : 'var(--text-2)'} />
            {/* Theme toggle */}
            <button
              onClick={toggleTheme}
              // `title` seul ne suffit pas : il ne s'affiche pas au doigt, et
              // certains lecteurs d'écran le rétrogradent derrière tout le reste.
              aria-label={isDark ? t.themeClair : t.themeSombre}
              className="commande-entete transition-all hover:scale-110"
              style={{ color: transparent ? 'rgba(255,255,255,0.8)' : 'var(--text-2)' }}
            >
              {isDark ? <IconSun /> : <IconMoon />}
            </button>

            {user ? (
              <>
                <span className="text-sm" style={{ color: transparent ? 'rgba(255,255,255,0.7)' : 'var(--text-2)' }}>
                  {user.name}
                </span>
                <button
                  onClick={logout}
                  className="text-sm px-4 py-1.5 rounded-xl border transition-all hover:scale-[1.02]"
                  style={{
                    color: transparent ? '#fff' : 'var(--text-1)',
                    borderColor: transparent ? 'rgba(255,255,255,0.3)' : 'var(--border-2)',
                    background: transparent ? 'rgba(255,255,255,0.1)' : 'var(--bg-input)',
                  }}
                >
                  {t.deconnexion}
                </button>
              </>
            ) : (
              <>
                <Link
                  to={lien('/login')}
                  className="text-sm px-3 py-1.5 transition-colors"
                  style={{ color: transparent ? 'rgba(255,255,255,0.85)' : 'var(--text-2)' }}
                >
                  {t.connexion}
                </Link>
                <Link
                  to={lien('/register')}
                  className="text-sm px-5 py-2 rounded-xl font-medium transition-all hover:scale-[1.03] hover:shadow-md"
                  style={{
                    background: transparent ? '#fff' : 'var(--text-1)',
                    color: transparent ? '#1C1917' : 'var(--bg)',
                  }}
                >
                  {t.inscrire}
                </Link>
              </>
            )}
          </div>

          {/* Téléphone et tablette : la langue reste visible (un touriste arrive
              souvent par Google) ; le thème est dans le tiroir — à 320 px, le
              bouton du menu sortait de la barre. */}
          <div className="lg:hidden flex items-center gap-1">
            <ChoixLangue compact style={{ color: transparent ? 'rgba(255,255,255,0.85)' : 'var(--text-2)' }} />
            <LienPanier couleur={transparent ? '#fff' : 'var(--text-1)'} />
            <button
              ref={boutonMenu}
              className="commande-entete transition-colors"
              style={{ color: transparent ? '#fff' : 'var(--text-1)' }}
              onClick={() => setOpen(true)}
              aria-label={t.menu}
              aria-expanded={open}
              aria-haspopup="dialog"
            >
              <IconMenu />
            </button>
          </div>
        </nav>
      </div>

      {open && <TiroirMobile fermer={fermerTiroir} />}
    </>
  )
}

/** N'apparaît que s'il contient quelque chose : la plupart des visiteurs viennent pour un logement. */
function LienPanier({ couleur }: { couleur: string }) {
  const { boutique } = useConfig()
  const { langue, lien } = useLangue()
  const nombre = usePanier().reduce((n, a) => n + a.quantite, 0)
  if (!boutique.actif || nombre === 0) return null

  return (
    <Link to={lien('/boutique/panier')} className="commande-entete panier-lien" style={{ color: couleur }} aria-label={COMMUN[langue].nav.panier(nombre)}>
      <ShoppingBag size={20} aria-hidden="true" />
      <span className="panier-nombre" aria-hidden="true">{nombre}</span>
    </Link>
  )
}

const VILLAS = { matin: villaMatin, midi: villaMidi, soir: villaSoir, nuit: villaNuit }

/** L'heure qu'il est au Sénégal, quel que soit le fuseau du visiteur. */
function heureAuSenegal() {
  const h = new Intl.DateTimeFormat('fr-FR', { hour: 'numeric', hourCycle: 'h23', timeZone: 'Africa/Dakar' })
    .formatToParts(new Date()).find((x) => x.type === 'hour')?.value
  return Number(h ?? 12)
}
const momentDe = (h: number): keyof typeof VILLAS =>
  h >= 6 && h < 11 ? 'matin' : h >= 11 && h < 17 ? 'midi' : h >= 17 && h < 20 ? 'soir' : 'nuit'

/**
 * Le menu du téléphone et de la tablette (16 décembre 2026). En haut, la villa
 * de « Une journée au Sénégal » à l'heure qu'il est là-bas, sur son ciel ;
 * puis les rubriques, le thème et la langue, et la connexion, toujours au-dessus
 * de la navigation basse. Rendu dans `body` : sous l'en-tête, il restait pris
 * dans son empilement, et la navigation basse recouvrait « S'inscrire ».
 */
export function TiroirMobile({ fermer }: { fermer: () => void }) {
  const { user, logout } = useAuth()
  const { boutique } = useConfig()
  const services = useLiensServices()
  const { isDark, toggleTheme } = useTheme()
  const { langue, lien } = useLangue()
  const t = COMMUN[langue].nav
  const dashLink = user?.role === 'admin' ? '/admin' : '/dashboard'
  const liens = [
    { to: lien('/hebergements/'), label: t.hebergements, Icone: BedDouble },
    ...services.map((l) => ({ to: l.to, label: l.label, Icone: l.cle === 'transport' ? Car : UtensilsCrossed })),
    ...(boutique.actif ? [{ to: lien('/boutique/'), label: t.boutique, Icone: Palette }] : []),
    ...(boutique.actif && user ? [{ to: lien('/boutique/commandes'), label: t.mesCommandes, Icone: Package }] : []),
    ...(user ? [{ to: dashLink, label: user.role === 'admin' ? t.admin : t.monEspace, Icone: LayoutDashboard }] : []),
  ]
  const bouton = useRef<HTMLButtonElement>(null)
  const [heure] = useState(heureAuSenegal)
  const moment = momentDe(heure)

  useEffect(() => {
    bouton.current?.focus()
    const racine = document.documentElement
    const avant = racine.style.overflow
    racine.style.overflow = 'hidden'
    const clavier = (e: KeyboardEvent) => { if (e.key === 'Escape') fermer() }
    addEventListener('keydown', clavier)
    return () => { racine.style.overflow = avant; removeEventListener('keydown', clavier) }
  }, [fermer])

  return createPortal(
    <div className="tiroir lg:hidden" role="dialog" aria-modal="true" aria-label={t.menu} onClick={fermer}>
      <div className="tiroir-voile" aria-hidden="true" />
      <div className="tiroir-panneau" onClick={(e) => e.stopPropagation()}>
        <div className={`tiroir-scene ciel-${moment}`}>
          <img src={VILLAS[moment]} alt="" decoding="async" />
          <div className="tiroir-scene-haut">
            <Marque taille="sm" sombre={moment === 'soir' || moment === 'nuit'} onClick={fermer} />
            <button ref={bouton} onClick={fermer} className="commande-entete" aria-label={t.fermerMenu}>
              <IconX />
            </button>
          </div>
          <p className="tiroir-heure">{t.heureAuSenegal(heure)}</p>
        </div>

        <nav className="tiroir-liens" aria-label={t.menu}>
          {liens.map(({ to, label, Icone }, i) => (
            <NavLink key={to} to={to} onClick={fermer} className="tiroir-lien" style={{ '--i': i } as CSSProperties}>
              <span className="tiroir-lien-icone"><Icone size={20} aria-hidden="true" /></span>
              <span>{label}</span>
              <ChevronRight size={18} className="tiroir-lien-fleche" aria-hidden="true" />
            </NavLink>
          ))}
        </nav>

        <div className="tiroir-reglages">
          <button type="button" onClick={toggleTheme} className="btn btn-secondaire btn-sm">
            {isDark ? <IconSun /> : <IconMoon />}
            <span>{isDark ? t.themeClairCourt : t.themeSombreCourt}</span>
          </button>
          <ChoixLangue />
        </div>

        <div className="tiroir-pied">
          {user ? (
            <>
              <p className="tiroir-nom">{user.name}</p>
              <button type="button" onClick={() => { logout(); fermer() }} className="btn btn-secondaire btn-md">
                <span>{t.deconnexion}</span>
              </button>
            </>
          ) : (
            <>
              <ButtonLink to={lien('/login')} onClick={fermer}>{t.connexion}</ButtonLink>
              <ButtonLink to={lien('/register')} onClick={fermer} variante="primaire">{t.inscrire}</ButtonLink>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
}
