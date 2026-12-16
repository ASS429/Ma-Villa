import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useConfig } from '../context/ConfigContext'
import { estVisible, useOuverture } from '../lib/ouverture'
import { useLiensServices } from '../prestations/useLiensServices'
import { CHEMIN_JOJ } from '../joj'
import { useLangue } from '../i18n/langue'
import { COMMUN } from '../i18n/commun'
import Marque from './Marque'
import IconeReseau from './IconeReseau'
import RESEAUX from '../reseaux.json'
import COORDONNEES from '../coordonnees.json'
import { lienWhatsApp } from '../lib/contact'

/**
 * Pied de page — 16 décembre 2026, d'après « CSS Footers #16 » (frontendjoe).
 *
 * La nuit de « Une journée au Sénégal » descend en vagues sur le bas de
 * chaque page ; les quatre réseaux sont des boutons ronds en verre posés sur
 * la crête, leur nom en bulle au survol et dans `aria-label`. Les deux liens
 * WhatsApp restent écrits en toutes lettres dans leur colonne : ils
 * auraient la même icône. Survoler un lien estompe ses voisins (index.css).
 */
export default function Footer() {
  const { user } = useAuth()
  const { joj } = useConfig()
  const dashLink = user?.role === 'admin' ? '/admin' : '/dashboard'
  const { langue, lien } = useLangue()
  const t = COMMUN[langue].pied
  const nav = COMMUN[langue].nav
  // Un lien n'apparaît que si sa page existe pour la personne qui regarde.
  const services = useLiensServices()
  const vitrineJoj = estVisible(useOuverture(joj.actif))
  const marques = RESEAUX.filter((r) => r.icone !== 'whatsapp')

  return (
    <footer className="pied">
      <div className="pied-vagues" aria-hidden="true">
        <span className="pied-vague pied-vague-1" />
        <span className="pied-vague pied-vague-2" />
        <span className="pied-vague pied-vague-3" />
      </div>
      <div className="pied-corps px-6 md:px-12 lg:px-16 pb-12">
      <ul className="pied-reseaux" aria-label={t.suivre}>
        {marques.map((r) => {
          const nom = langue === 'en' ? r.nom_en : r.nom
          return (
            <li key={r.cle}>
              <a
                href={r.url}
                target="_blank"
                rel={r.profil ? 'me noopener noreferrer' : 'noopener noreferrer'}
                className="pied-reseau"
                aria-label={nom}
                data-bulle={nom}
              >
                <IconeReseau icone={r.icone} />
              </a>
            </li>
          )
        })}
      </ul>
      <div className="max-w-6xl mx-auto">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-10">
          <div>
            <Marque taille="md" sombre />
            <p className="text-sm th-text-2 mt-2 max-w-xs leading-relaxed">
              {t.accroche}
            </p>
          </div>

          <nav className="pied-nav flex flex-wrap gap-x-12 gap-y-8 text-sm" aria-label={t.region}>
            <div className="flex flex-col gap-2.5">
              <p className="font-semibold th-text-1">{t.explorer}</p>
              <Link to={lien('/hebergements/')} className="th-text-2 hover:th-text-1 transition-colors">{t.tousLesHebergements}</Link>
              {services.map((l) => (
                <Link key={l.cle} to={l.to} className="th-text-2 hover:th-text-1 transition-colors">{l.label}</Link>
              ))}
              {vitrineJoj && <Link to={lien(CHEMIN_JOJ)} className="th-text-2 hover:th-text-1 transition-colors">JOJ Dakar 2026</Link>}
              {user ? (
                <Link to={dashLink} className="th-text-2 hover:th-text-1 transition-colors">{nav.monEspace}</Link>
              ) : (
                <>
                  <Link to={lien('/login')} className="th-text-2 hover:th-text-1 transition-colors">{nav.connexion}</Link>
                  <Link to={lien('/register')} className="th-text-2 hover:th-text-1 transition-colors">{nav.inscrire}</Link>
                </>
              )}
            </div>

            <div className="flex flex-col gap-2.5">
              <p className="font-semibold th-text-1">{t.informations}</p>
              <Link to={lien('/conditions-generales/')} className="th-text-2 hover:th-text-1 transition-colors">{t.cgu}</Link>
              <Link to={lien('/confidentialite/')} className="th-text-2 hover:th-text-1 transition-colors">{t.confidentialite}</Link>
              <Link to={lien('/annulation/')} className="th-text-2 hover:th-text-1 transition-colors">{t.annulation}</Link>
              <Link to={lien('/conditions-vente/')} className="th-text-2 hover:th-text-1 transition-colors">{t.vente}</Link>
              <Link to={lien('/mentions-legales/')} className="th-text-2 hover:th-text-1 transition-colors">{t.mentions}</Link>
            </div>

            {/* Le numéro d'abord : écrire à PasseTemps n'est pas suivre ses
                comptes. Icône et nom, pas l'icône seule : les deux liens
                WhatsApp (chaîne et groupe) auraient le même pictogramme.
                `rel="me"` sur les profils : il relie le site à ses comptes. */}
            <div className="flex flex-col gap-2.5">
              <p className="font-semibold th-text-1">{t.ecrire}</p>
              <a
                href={lienWhatsApp(COORDONNEES.whatsapp)}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`WhatsApp ${COORDONNEES.whatsapp}`}
                className="lien-reseau th-text-2 hover:th-text-1 transition-colors"
              >
                <IconeReseau icone="whatsapp" />
                <span className="whitespace-nowrap">{COORDONNEES.whatsapp}</span>
              </a>

              {RESEAUX.filter((r) => r.icone === 'whatsapp').map((r) => (
                <a
                  key={r.cle}
                  href={r.url}
                  target="_blank"
                  rel={r.profil ? 'me noopener noreferrer' : 'noopener noreferrer'}
                  className="lien-reseau th-text-2 hover:th-text-1 transition-colors"
                >
                  <IconeReseau icone={r.icone} />
                  <span>{langue === 'en' ? r.nom_en : r.nom}</span>
                </a>
              ))}
            </div>
          </nav>
        </div>

        <p className="pied-legal pied-filet text-sm mt-10 pt-6">
          © {new Date().getFullYear()} PasseTemps · {t.pays}
        </p>
        <p className="pied-legal text-xs mt-1">
          RCCM {COORDONNEES.entreprise.rccm} · NINEA {COORDONNEES.entreprise.ninea}
        </p>
      </div>
      </div>
    </footer>
  )
}
