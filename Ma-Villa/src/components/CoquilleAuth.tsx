import { flushSync } from 'react-dom'
import { Link, useNavigate } from 'react-router-dom'
import { LogIn, UserPlus } from 'lucide-react'
import { useTheme } from '../context/ThemeContext'
import Marque from './Marque'
import { TitreBascule } from './Effets'
import { useLangue } from '../i18n/langue'
import { TEXTES_COMPTES } from '../i18n/comptes'
import villaMatin from '../assets/journee/villa-matin-720.webp'
import villaSoir from '../assets/journee/villa-soir-720.webp'
import villaNuit from '../assets/journee/villa-nuit-720.webp'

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

type Carte = 'connexion' | 'inscription'

/** La villa de « Une journée au Sénégal », entière sur le ciel de son heure. */
const SCENES: Record<Carte | 'autre', [string, string]> = {
  connexion: [villaSoir, 'soir'],
  inscription: [villaMatin, 'matin'],
  autre: [villaNuit, 'nuit'],
}

/**
 * Cadre commun aux écrans d'authentification.
 *
 * 16 décembre 2026, d'après « CSS Logins #20 » (frontendjoe) : une carte en
 * trois bandes. À gauche, un rail porte le logo et les deux chemins,
 * Connexion et Inscription, avec une barre qui marque celui de l'écran. Au
 * milieu, la villa de « Une journée au Sénégal », entière sur le ciel de son
 * heure (le soir pour revenir, le matin pour commencer), dépasse de la carte
 * en haut et en bas, avec un mot d'accueil. À droite, le formulaire.
 * Au téléphone, le rail devient deux onglets et la photo un bandeau.
 *
 * Passer d'un chemin à l'autre garde ce qui faisait le paquet de cartes du
 * 15 : chaque bande porte un nom de transition, et le navigateur fait glisser
 * la barre d'un onglet à l'autre, monter le texte d'accueil et le formulaire,
 * fondre une heure du jour dans l'autre (profondeur.css § 4). Sans View
 * Transitions, ou mouvement réduit, l'écran change simplement : le lien suffit.
 */
export default function CoquilleAuth({
  titre,
  sousTitre,
  children,
  pied,
  carte,
}: {
  titre: string
  sousTitre?: string
  children: React.ReactNode
  pied?: React.ReactNode
  /** Le chemin de cet écran ; sans lui (mot de passe, adresse), aucun onglet n'est marqué. */
  carte?: Carte
}) {
  const { isDark, toggleTheme } = useTheme()
  const { langue, lien } = useLangue()
  const t = TEXTES_COMPTES[langue].coquille
  const naviguer = useNavigate()

  const basculer = (vers: string, sens: 'bas' | 'haut') => (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (!carte || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return
    const reduit = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduit || !document.startViewTransition) return
    e.preventDefault()
    // Le sens dit d'où arrive le nouvel écran : d'en bas vers l'inscription, d'en haut vers la connexion.
    document.documentElement.dataset.sensAuth = sens
    const transition = document.startViewTransition(() => flushSync(() => naviguer(vers)))
    transition.finished.finally(() => delete document.documentElement.dataset.sensAuth)
  }

  const onglets = [
    { cle: 'connexion' as const, vers: lien('/login'), Icone: LogIn, sens: 'haut' as const },
    { cle: 'inscription' as const, vers: lien('/register'), Icone: UserPlus, sens: 'bas' as const },
  ]
  const accueil = carte && t.accueil[carte]
  const [image, moment] = SCENES[carte ?? 'autre']

  return (
    <div className="coquille-auth min-h-screen flex items-center justify-center px-4 py-12 relative">
      <button
        onClick={toggleTheme}
        className="bouton-icone absolute top-6 right-6 p-2.5 rounded-xl transition-all hover:scale-110"
        style={{ border: '1px solid var(--border)', background: 'var(--bg-surface)', color: 'var(--text-2)' }}
        aria-label={isDark ? t.themeClair : t.themeSombre}
      >
        {isDark ? <IconSun /> : <IconMoon />}
      </button>

      {/* La bulle de contact s'efface tant qu'elle passerait sur la carte. */}
      <div className="auth-carte relative z-10" data-evite-flottant>
        <nav className="auth-rail" aria-label={t.compte}>
          <Marque taille="sm" className="auth-rail-marque" />
          {onglets.map(({ cle, vers, Icone, sens }) => (
            <Link
              key={cle}
              to={vers}
              onClick={cle === carte ? undefined : basculer(vers, sens)}
              className={`auth-onglet auth-onglet-${cle}`}
              aria-current={cle === carte ? 'page' : undefined}
            >
              <Icone className="w-5 h-5" aria-hidden="true" />
              <span>{t.onglets[cle]}</span>
            </Link>
          ))}
          {carte && <span className={`auth-barre auth-barre-${carte}`} aria-hidden="true" />}
        </nav>

        <div className={`auth-photo ciel-${moment}`}>
          <img src={image} alt="" decoding="async" />
          {accueil && (
            <div className="auth-photo-texte">
              <p className="auth-photo-titre">{accueil[0]}</p>
              <p className="auth-photo-sous-titre">{accueil[1]}</p>
            </div>
          )}
        </div>

        <div className="auth-formulaire">
          {/* La voix des autres têtes de page : la fonte d'affichage, et les mots qui se relèvent. */}
          <TitreBascule
            as="h1"
            immediat
            avant={titre}
            className={`th-text-1 ${sousTitre ? 'mb-1' : 'mb-6'}`}
            style={{ font: 'var(--t-h2)', letterSpacing: 'var(--t-h2-ls)' }}
          />
          {sousTitre && <p className="text-sm mb-8 th-text-2">{sousTitre}</p>}
          {children}
          {pied && <div className="text-center text-sm mt-6 th-text-2">{pied}</div>}
        </div>
      </div>
    </div>
  )
}

export function AlerteAuth({ type, children }: { type: 'erreur' | 'succes'; children: React.ReactNode }) {
  const erreur = type === 'erreur'
  return (
    <div
      className="rounded-xl px-4 py-3 text-sm mb-6 flex items-start gap-2"
      style={{
        background: erreur ? 'rgba(220,38,38,0.08)' : 'rgba(34,135,90,0.08)',
        border: `1px solid ${erreur ? 'rgba(220,38,38,0.22)' : 'rgba(34,135,90,0.22)'}`,
        color: erreur ? 'var(--danger)' : 'var(--success)',
      }}
      role={erreur ? 'alert' : 'status'}
    >
      <span aria-hidden="true">{erreur ? '⚠' : '✓'}</span>
      <span className="flex-1">{children}</span>
    </div>
  )
}
