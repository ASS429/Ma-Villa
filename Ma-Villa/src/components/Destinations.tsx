import { useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { enSlug } from '../lib/villes'
import { useRequete } from '../lib/useRequete'
import { chargerDestinations } from '../lib/destinations'
import { fcfa } from '../lib/format'
import { petitesTailles } from '../lib/photo'
import ScrollReveal from './ScrollReveal'
import { TitreBascule } from './Effets'
import { useLangue } from '../i18n/langue'
import { TEXTES_ACCUEIL } from '../i18n/accueil'

/**
 * Accès par destination — planche 03, en accordéon depuis le 16 décembre 2026
 * (d'après frontendjoe, « JavaScript Accordions #01 »). Une ville ouverte, les
 * autres en volets ; à l'ordinateur la souris ouvre celle qu'elle survole, au
 * doigt un premier appui ouvre et un second y mène. Chaque volet reste un lien
 * vers la page de la destination, celle que Google indexe : le clavier et les
 * lecteurs d'écran y vont directement, nom et nombre compris.
 *
 * Les villes viennent de l'API, pas d'une liste écrite en dur : annoncer
 * « Ziguinchor » alors qu'aucune villa n'y est publiée mènerait le visiteur
 * vers une page vide dès son premier clic.
 */
export default function Destinations() {
  const { donnees, chargement } = useRequete(chargerDestinations, 'destinations')
  const [ouverte, setOuverte] = useState(0)

  const destinations = donnees ?? []
  const { langue, lien } = useLangue()
  const t = TEXTES_ACCUEIL[langue].destinations

  if (!chargement && destinations.length === 0) return null

  return (
    <section className="px-6 md:px-12 lg:px-16 py-20" style={{ borderTop: '1px solid var(--border)' }}>
      <div className="max-w-6xl mx-auto">
        <ScrollReveal className="mb-10">
          <p
            className="mb-2"
            style={{ font: 'var(--t-eyebrow)', letterSpacing: 'var(--t-eyebrow-ls)', textTransform: 'uppercase', color: 'var(--accent)' }}
          >
            {t.eyebrow}
          </p>
          <TitreBascule avant={t.titre} className="th-text-1" style={{ font: 'var(--t-h2)', letterSpacing: 'var(--t-h2-ls)' }} />
        </ScrollReveal>

        {chargement ? (
          <div className="skeleton volets-squelette" />
        ) : (
          // Les photos se découvrent l'une après l'autre (`--i`, index.css « volets »).
          <ScrollReveal className="volets-scene">
            <ul className="volets" data-evite-flottant>
              {destinations.map((d, i) => {
                const actif = i === ouverte
                const detail = `${t.nb(d.nb)}${d.prix_min != null ? t.des(fcfa(d.prix_min)) : ''}`
                return (
                  <li
                    key={d.ville}
                    className={`volet${actif ? ' est-ouvert' : ''}`}
                    style={{ '--i': i } as CSSProperties}
                    onPointerEnter={(e) => { if (e.pointerType === 'mouse') setOuverte(i) }}
                  >
                    <Link
                      to={lien(`/destinations/${enSlug(d.ville)}/`)}
                      className="volet-lien"
                      aria-label={`${d.ville}, ${detail}`}
                      onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) setOuverte(i) }}
                      onClick={(e) => {
                        // Un appui sur un volet fermé l'ouvre ; `detail` vaut 0 au clavier, qui y va tout droit.
                        if (!actif && e.detail > 0) { e.preventDefault(); setOuverte(i) }
                      }}
                    >
                      {d.photo ? (
                        <img src={d.photo} {...petitesTailles({ url: d.photo, tailles: d.photo_tailles }, '(min-width: 1024px) 720px, 100vw')} alt="" loading="lazy" decoding="async" />
                      ) : (
                        <span className="volet-sans-photo" />
                      )}
                      <span className="volet-nom" aria-hidden="true">{d.ville}</span>
                      <span className="volet-contenu" aria-hidden="true">
                        <span>
                          <span className="volet-ville">{d.ville}</span>
                          <span className="volet-detail">{detail}</span>
                        </span>
                        <span className="volet-fleche"><ArrowRight size={18} /></span>
                      </span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          </ScrollReveal>
        )}
      </div>
    </section>
  )
}
