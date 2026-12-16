import type { CSSProperties } from 'react'
import FadeIn from './FadeIn'
import BarreRecherche from './BarreRecherche'
import { useConfig } from '../context/ConfigContext'
import { useLangue } from '../i18n/langue'
import { TEXTES_ACCUEIL } from '../i18n/accueil'
import { useRequete } from '../lib/useRequete'
import { chargerDestinations } from '../lib/destinations'
import { fcfa } from '../lib/format'

/**
 * Hero — planche 03. La recherche en est l'objet central : l'accueil n'en
 * proposait aucune, et le visiteur devait atteindre /villas puis découvrir un
 * panneau de filtres.
 *
 * Villes et chiffres viennent de l'API (16 déc. 2026) : le sur-titre écrit en
 * dur annonçait Mbour et Ziguinchor, où aucune annonce n'était publiée.
 */
export default function Hero() {
  const { paiement, reservations } = useConfig()
  const t = TEXTES_ACCUEIL[useLangue().langue].hero
  const moyens = paiement.moyens.map((m) => m.nom).join(t.ou)

  const destinations = useRequete(chargerDestinations, 'destinations').donnees ?? []
  const villes = destinations.map((d) => d.ville)
  const total = destinations.reduce((n, d) => n + d.nb, 0)
  const prix = destinations.map((d) => Number(d.prix_min)).filter((n) => n > 0)
  const prixMin = prix.length ? Math.min(...prix) : null

  // Les mots du titre se relèvent un à un au chargement (`.titre-bascule`,
  // profondeur.css) ; le texte lu reste le même.
  let i = 0
  const mots = (texte: string) =>
    texte.split(/(\s+)/).map((m, k) =>
      /^\s+$/.test(m) || !m ? m : <span key={k} className="mot" style={{ '--i': i++ } as CSSProperties}>{m}</span>
    )

  return (
    <div className="flex-1 flex flex-col justify-end px-6 md:px-12 lg:px-16 pb-14 lg:pb-20">
      <div className="max-w-3xl">
        <p
          className="mb-4 text-white/80"
          style={{ font: 'var(--t-eyebrow)', letterSpacing: 'var(--t-eyebrow-ls)', textTransform: 'uppercase' }}
        >
          {/* La ligne garde sa hauteur avant la réponse : le titre ne saute pas. */}
          {villes.length === 0 ? ' ' : (
            <span className="hero-apparait">
              <span className="md:hidden">{villes.slice(0, 3).join(' · ')}</span>
              <span className="hidden md:inline">{villes.slice(0, 4).join(' · ')}</span>
            </span>
          )}
        </p>

        {/* Le titre se raccourcit en mobile : « réservé en trois gestes »
            occupe deux lignes de plus sur 375 px, au détriment de la recherche
            qui doit rester visible sans défiler. */}
        <h1
          className="titre-bascule est-pret est-vu mb-5 text-white"
          aria-label={reservations.ouvertes ? `${t.titre}, ${t.suite}` : t.titre}
          style={{ font: 'var(--t-display)', letterSpacing: 'var(--t-display-ls)' }}
        >
          {mots(t.titre)}
          {/* « Réservé en trois gestes » serait une promesse fausse tant que la
              réservation en ligne est suspendue : le titre s'arrête alors là. */}
          {reservations.ouvertes && (
            <>
              <span className="hidden md:inline">,</span>
              <span className="hidden md:block">{mots(t.suite)}</span>
            </>
          )}
        </h1>

        <FadeIn delay={200} duration={700}>
          <p className="mb-8 text-white/85 max-w-2xl" style={{ font: 'var(--t-body-lg)' }}>
            <span className="hidden md:inline">
              {t.accroche}
            </span>
            <span className="md:hidden">
              {t.accrocheCourte}
            </span>
            {/* Le paiement est annoncé mais inactif : le dire au futur tant que
                c'est le cas, plutôt que de laisser croire qu'on peut régler ici. */}
            {reservations.ouvertes && (paiement.actif ? t.paiement(moyens) : t.paiementBientot(moyens))}
          </p>
        </FadeIn>
      </div>

      <FadeIn delay={350} duration={700}>
        <BarreRecherche variante="hero" />
      </FadeIn>

      {/* L'offre en trois chiffres, tels que l'API les compte. Pas sur
          téléphone : la recherche y doit tenir au-dessus de la navigation. */}
      {total > 0 && (
        <ul className="hero-chiffres hero-apparait">
          <li><strong>{total}</strong> {t.chiffres.hebergements(total)}</li>
          <li><strong>{villes.length}</strong> {t.chiffres.villes(villes.length)}</li>
          {prixMin !== null && <li>{t.chiffres.des} <strong>{fcfa(prixMin)}</strong></li>}
        </ul>
      )}

      {/* Invitation à descendre, à l'ordinateur seulement ; décorative. */}
      <span className="hero-defiler" aria-hidden="true" />
    </div>
  )
}
