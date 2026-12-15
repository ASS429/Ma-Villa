import { useEffect, type MouseEvent } from 'react'
import { flushSync } from 'react-dom'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { Home, Search, CalendarDays, User, Palette } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useConfig } from '../../context/ConfigContext'
import { useMessages } from '../../context/MessagesContext'
import { cheminSansLangue, useLangue } from '../../i18n/langue'
import { COMMUN } from '../../i18n/commun'
import { sansChassis } from '../../lib/chassis'

/**
 * Navigation basse — planche 09, « châssis d'application ».
 *
 * C'est le levier qui fait le plus pour qu'une interface web soit perçue
 * comme une application : la destination est atteinte au pouce, sans
 * remonter chercher un menu en haut d'écran. Elle ne s'affiche qu'en mobile,
 * où le pouce est le seul dispositif de pointage.
 *
 * Les onglets d'un espace privé mènent à la connexion tant qu'on n'y est pas :
 * masquer l'onglet ferait disparaître la carte du produit pour un visiteur.
 */
export default function NavigationBasse() {
  const { user } = useAuth()
  const { boutique } = useConfig()
  const { total: nonLus } = useMessages()
  const { pathname: brut } = useLocation()
  const { langue, lien } = useLangue()
  const t = COMMUN[langue].basse
  // Les règles se lisent sur le chemin sans sa langue : `/en/boutique/…`
  // obéit aux mêmes que `/boutique/…`.
  const pathname = cheminSansLangue(brut)
  const masquee = sansChassis(pathname)
  const naviguer = useNavigate()

  // En descendant, on lit : la barre s'efface (et la barre d'une fiche
  // descend à sa place) ; en remontant, en haut ou au bout de la page, elle
  // revient. Sur une fiche, trois barres prenaient le quart bas de l'écran.
  // Le style lit `data-chrome` (index.css) ; sans téléphone, il ne fait rien.
  useEffect(() => {
    if (masquee) return
    const racine = document.documentElement
    let dernier = window.scrollY
    let image = 0
    const lire = () => {
      image = 0
      const y = window.scrollY
      const ecart = y - dernier
      if (Math.abs(ecart) < 8) return
      dernier = y
      const auBout = y + window.innerHeight >= racine.scrollHeight - 4
      if (ecart > 0 && y > 120 && !auBout) racine.dataset.chrome = 'replie'
      else delete racine.dataset.chrome
    }
    const demander = () => { if (!image) image = requestAnimationFrame(lire) }
    window.addEventListener('scroll', demander, { passive: true })
    return () => {
      window.removeEventListener('scroll', demander)
      cancelAnimationFrame(image)
      delete racine.dataset.chrome
    }
  }, [brut, masquee])

  // Le tunnel de paiement et les feuilles occupent l'écran : y superposer une
  // barre de navigation invite à abandonner au moment de payer.
  //
  // La commande d'un article suit la même règle : elle se termine par un
  // paiement, et proposer trois autres destinations juste sous le bouton de
  // validation est exactement ce qu'il ne faut pas faire.
  // La confirmation fait exception : c'est le dernier écran du tunnel, et on
  // veut justement que le client reparte dans l'application — voir sa
  // réservation, écrire au propriétaire. Le masquer l'y enfermerait.
  // La console d'administration a son propre menu : « Explorer » ou
  // « Réservations » du voyageur y menaient hors de la console, et son
  // « Réservations » à elle se confondait avec celui-ci.
  if (masquee) return null

  // Retoucher l'onglet où l'on est remonte en haut, comme dans une
  // application ; changer d'onglet passe par un fondu natif (View
  // Transitions, styles dans profondeur.css), là où le navigateur le sait.
  const toucher = (e: MouseEvent<HTMLAnchorElement>, to: string) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    // La page même de l'onglet, pas son préfixe : sur une fiche, « Recherche »
    // est allumé, et le retoucher doit ramener à la liste, pas en haut.
    const sansBarre = (c: string) => c.split('?')[0].replace(/\/$/, '')
    const actif = sansBarre(to) === sansBarre(brut)
    const reduit = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (actif && window.scrollY > 0) {
      e.preventDefault()
      window.scrollTo({ top: 0, behavior: reduit ? 'auto' : 'smooth' })
      return
    }
    if (actif || reduit || !document.startViewTransition) return
    e.preventDefault()
    document.startViewTransition(() => flushSync(() => naviguer(to)))
  }

  const espace = user ? '/dashboard' : lien('/login')

  const onglets = [
    { to: lien('/'), libelle: t.explorer, Icone: Home, exact: true },
    { to: lien('/hebergements'), libelle: t.recherche, Icone: Search },
    // La boutique n'apparaît que si elle est ouverte : un onglet qui renvoie
    // à l'accueil est pire que pas d'onglet du tout. C'est aussi la seule
    // façon d'y accéder au pouce — sinon il faut remonter au menu du haut.
    ...(boutique.actif
      ? [{ to: lien('/boutique'), libelle: COMMUN[langue].nav.boutique, Icone: Palette, exact: false }]
      : []),
    // La pastille ne se met que sur ce qui attend une réponse d'un humain.
    { to: user ? '/dashboard/reservations' : espace, libelle: t.reservations, Icone: CalendarDays, pastille: nonLus },
    { to: user ? '/dashboard/profil' : espace, libelle: t.compte, Icone: User },
  ]

  return (
    <nav
      className="nav-basse"
      aria-label={t.navigation}
      // Le nombre d'onglets varie avec l'ouverture de la boutique : la
      // répartition doit suivre, sinon le cinquième déborde.
      style={{ gridTemplateColumns: `repeat(${onglets.length}, 1fr)` }}
    >
      {onglets.map(({ to, libelle, Icone, exact, pastille }) => (
        <NavLink
          key={to + libelle}
          to={to}
          end={exact}
          onClick={(e) => toucher(e, to)}
          className={({ isActive }) => `nav-basse-onglet${isActive ? ' est-actif' : ''}`}
        >
          <Icone size={22} strokeWidth={1.9} aria-hidden="true" />
          <span>{libelle}</span>
          {/* Un nombre, jamais un point : « 3 » dit s'il faut ouvrir
              maintenant, un point dit seulement « quelque chose ». */}
          {Boolean(pastille) && (
            <span
              className="nav-basse-pastille"
              aria-label={langue === 'en'
                ? `${pastille} message${pastille! > 1 ? 's' : ''} waiting`
                : `${pastille} message${pastille! > 1 ? 's' : ''} en attente`}
            >
              {pastille! > 9 ? '9+' : pastille}
            </span>
          )}
        </NavLink>
      ))}
    </nav>
  )
}
