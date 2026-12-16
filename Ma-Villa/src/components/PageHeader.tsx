import { useCallback, useRef, useState } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useConfig } from '../context/ConfigContext'
import { useTheme } from '../context/ThemeContext'
import Marque from './Marque'
import { useLiensServices } from '../prestations/useLiensServices'
import { useLangue } from '../i18n/langue'
import { COMMUN } from '../i18n/commun'
import ChoixLangue from '../i18n/ChoixLangue'
import { TiroirMobile } from './Navbar'

function IconMenu() {
  return (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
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

export default function PageHeader() {
  const { user, logout } = useAuth()
  const { isDark, toggleTheme } = useTheme()
  const { boutique } = useConfig()
  const [open, setOpen] = useState(false)
  const boutonMenu = useRef<HTMLButtonElement>(null)
  const fermerTiroir = useCallback(() => { setOpen(false); boutonMenu.current?.focus() }, [])
  const services = useLiensServices()
  const dashLink = user?.role === 'admin' ? '/admin' : '/dashboard'
  const { langue, lien } = useLangue()
  const t = COMMUN[langue].nav
  const dashLabel = user?.role === 'admin' ? t.admin : t.monEspace

  return (
    <>
      <header
        className="px-4 sm:px-6 pb-4 entete-collant flex items-center justify-between sticky z-30 backdrop-blur-md transition-colors"
        style={{
          background: 'var(--header-bg)',
          borderBottom: '1px solid var(--border)',
        }}
      >
        <Marque taille="md" />

        <nav className="hidden lg:flex items-center gap-6">
          <NavLink to={lien('/hebergements/')} className={({ isActive }) =>
            `text-sm transition-colors ${isActive ? 'th-text-1 font-medium' : 'th-text-2 hover:th-text-1'}`
          }>
            {t.hebergements}
          </NavLink>
          {services.map((l) => (
            <NavLink key={l.cle} to={l.to} className={({ isActive }) =>
              `text-sm transition-colors ${isActive ? 'th-text-1 font-medium' : 'th-text-2 hover:th-text-1'}`
            }>
              {l.label}
            </NavLink>
          ))}
          {boutique.actif && (
            <NavLink to={lien('/boutique/')} className={({ isActive }) =>
              `text-sm transition-colors ${isActive ? 'th-text-1 font-medium' : 'th-text-2 hover:th-text-1'}`
            }>
              {t.boutique}
            </NavLink>
          )}
          {user && (
            <NavLink to={dashLink} className={({ isActive }) =>
              `text-sm transition-colors ${isActive ? 'th-text-1 font-medium' : 'th-text-2 hover:th-text-1'}`
            }>
              {dashLabel}
            </NavLink>
          )}
        </nav>

        <div className="hidden lg:flex items-center gap-4">
          <ChoixLangue compact className="commande-entete text-xs font-semibold th-text-2 hover:th-text-1" />
          <button
            onClick={toggleTheme}
            aria-label={isDark ? t.themeClair : t.themeSombre}
            className="commande-entete th-text-2 hover:th-text-1 transition-all hover:scale-110"
          >
            {isDark ? <IconSun /> : <IconMoon />}
          </button>
          {user ? (
            <>
              <span className="text-sm th-text-2">{user.name}</span>
              <button onClick={logout} className="text-sm th-text-3 hover:th-text-1 transition-colors">
                {t.deconnexion}
              </button>
            </>
          ) : (
            <>
              <Link to={lien('/login')} className="text-sm th-text-2 hover:th-text-1 transition-colors">{t.connexion}</Link>
              <Link
                to={lien('/register')}
                className="px-4 py-1.5 rounded-xl text-sm font-medium transition-all hover:scale-[1.03]"
                style={{ background: 'var(--text-1)', color: 'var(--bg)' }}
              >
                {t.inscrire}
              </Link>
            </>
          )}
        </div>

        {/* En dessous de 1 024 px, comme l'accueil : la langue et le menu ; le thème est dans le tiroir. */}
        <div className="lg:hidden flex items-center gap-1">
          <ChoixLangue compact className="commande-entete text-xs font-semibold th-text-2" />
          <button
            ref={boutonMenu}
            className="commande-entete th-text-1 transition-colors hover:th-elevated"
            onClick={() => setOpen(true)}
            aria-label={t.menu}
            aria-expanded={open}
            aria-haspopup="dialog"
          >
            <IconMenu />
          </button>
        </div>
      </header>

      {open && <TiroirMobile fermer={fermerTiroir} />}
    </>
  )
}
