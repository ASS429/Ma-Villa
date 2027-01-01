import { useRef } from 'react'
import { Link, useParams } from 'react-router-dom'
import api from '../../services/api'
import PageHeader from '../../components/PageHeader'
import Footer from '../../components/Footer'
import Seo from '../../components/Seo'
import VillaCard from '../../components/VillaCard'
import { VillaCardSkeleton } from '../../components/Skeleton'
import Button, { ButtonLink } from '../../components/ui/Button'
import { useRequete } from '../../lib/useRequete'
import { useProgression, recouverte, arriveeVersLeMilieu } from '../../lib/useProgression'
import { chargerDestinations, TYPE_MINIMUM } from '../../lib/destinations'
import ScrollReveal from '../../components/ScrollReveal'
import { TitreBascule } from '../../components/Effets'
import { TEXTES_ACCUEIL } from '../../i18n/accueil'
import { useConfig } from '../../context/ConfigContext'
import { enSlug, titreDuType } from '../../lib/villes'
import { fcfa } from '../../lib/format'
import { petitesTailles } from '../../lib/photo'
import type { PageResult, VillaResume } from '../../types'
import { useLangue } from '../../i18n/langue'
import { TEXTES_RECHERCHE } from '../../i18n/recherche'
import { nomCategorie } from '../../i18n/metier'

/**
 * Une page par destination : « Hébergements à Saly ».
 *
 * ── Pourquoi une page, et pas un filtre ──────────────────────────
 * La liste sait déjà afficher « Hébergements à Saly » à l'adresse
 * `/hebergements?ville=Saly`. Mais un paramètre de requête ne se pré-rend pas —
 * l'hébergement est statique, un fichier par chemin — donc il n'entre pas au
 * plan de site et Google n'en voit que le gabarit. Or « location villa Saly »
 * est exactement ce que les gens tapent.
 *
 * `/destinations/saly/` est un chemin : il a son fichier, son titre, son texte,
 * ses liens, et il figure au plan de site.
 *
 * ── Pourquoi un écran à part, plus simple que la liste ───────────
 * Réemployer l'écran de liste aurait mêlé deux sources de vérité pour un même
 * critère — la ville viendrait du chemin *et* des paramètres, et retirer le
 * filtre aurait laissé la page se contredire. Une page d'entrée n'a pas besoin
 * des filtres : elle montre, et renvoie vers la liste pour affiner.
 *
 * `/destinations/thies/studios/` est la même page réduite à un type : les gens
 * tapent « studio meublé thiès ». Un type n'y a droit qu'à partir de trois
 * annonces (`TYPE_MINIMUM`) ; en dessous, la page se lit mais ne s'indexe pas.
 */
export default function Destination() {
  const { ville: slug, type: slugType } = useParams()
  const { annonces, categories, chargee } = useConfig()
  const { langue, lien } = useLangue()
  const t = TEXTES_RECHERCHE[langue].destination
  const chiffres = TEXTES_ACCUEIL[langue].hero.chiffres
  const nb = TEXTES_ACCUEIL[langue].destinations.nb

  // La photo de tête s'enfonce sous le contenu ; les cartes se redressent en
  // montant (mêmes réglages que la liste). Les refs sont posées sur des blocs
  // toujours rendus, sinon `useProgression` ne s'accroche pas.
  const bandeau = useRef<HTMLElement>(null)
  useProgression(bandeau, recouverte)
  const contenu = useRef<HTMLDivElement>(null)
  useProgression(contenu, arriveeVersLeMilieu, '.cartes-redressees > .carte-villa')

  // La même liste que l'accordéon de l'accueil, déjà en mémoire quand on en vient.
  const destinations = useRequete(chargerDestinations, 'destinations').donnees ?? []

  // La ville canonique, retrouvée depuis l'adresse. On ne fait jamais confiance
  // au slug pour l'affichage : « saly » doit redevenir « Saly ».
  const categorie = slugType ? categories.find((c) => enSlug(c.nom_pluriel) === slugType) : undefined
  const ville = slugType && !categorie ? undefined : annonces.villes.find((v) => enSlug(v) === slug)

  const { donnees, chargement, erreur, reessayer } = useRequete<PageResult<VillaResume>>(
    (signal) => (ville
      ? api.get('/villas', { params: { ville, categorie: categorie?.cle }, signal })
        .then((r) => r.data)
      : Promise.resolve(null as unknown as PageResult<VillaResume>)),
    `${ville ?? ''}/${categorie?.cle ?? ''}`,
  )

  const villas = donnees?.data ?? []
  const nom = ville ?? ''

  /*
   | Tant que la ville n'est pas connue, on ne rend **ni titre ni canonique**.
   |
   | Deux raisons. La page pré-rendue porte déjà les bonnes métadonnées : les
   | écraser par un titre provisoire, c'est risquer qu'un robot les lise
   | pendant ce battement. Et l'écran affichait « Hébergements à » sans ville,
   | en se déclarant indexable — constaté au navigateur.
   |
   | `chargee` distingue « pas encore su » de « inconnue » : même leçon que les
   | écrans de la boutique, qui redirigeaient avant d'avoir la réponse.
   */
  if (!ville && !chargee) {
    return (
      <div style={{ minHeight: '100vh', background: 'var(--bg)', color: 'var(--text-1)' }}>
        <PageHeader />
        <div className="max-w-6xl mx-auto px-6 py-10 md:py-14">
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 3 }, (_, i) => <VillaCardSkeleton key={i} />)}
          </div>
        </div>
      </div>
    )
  }

  if (!ville) {
    return (
      <div style={{ minHeight: '100vh', background: 'var(--bg)', color: 'var(--text-1)' }}>
        <Seo
          titre={t.inconnueSeo}
          description={t.inconnueSeoDescription}
          indexable={false}
        />
        <PageHeader />
        <div className="max-w-2xl mx-auto px-6 py-20 text-center">
          <h1 className="text-2xl font-normal mb-3 th-text-1">{t.inconnue}</h1>
          <p className="mb-6" style={{ color: 'var(--text-2)' }}>
            {t.pasEncore}
          </p>
          <Link to={lien('/hebergements/')}><Button>{t.voirTous}</Button></Link>
        </div>
        <Footer />
      </div>
    )
  }

  // L'API sert douze annonces par page : compte et plancher se lisent sur la
  // ville entière, comme le pré-rendu — Dakar s'annonçait à 12 au lieu de 22.
  const ici = destinations.find((d) => d.ville === ville)
  const total = donnees?.total ?? villas.length
  const plancher = !categorie && ici?.prix_min != null ? Number(ici.prix_min) : villas.reduce<number | null>((min, v) => {
    const p = v.prix_min == null ? null : Number(v.prix_min)
    return p == null ? min : (min == null || p < min ? p : min)
  }, null)

  const photo = ici?.photo ? { url: ici.photo, tailles: ici.photo_tailles } : villas[0]?.photos?.[0]
  const autres = destinations.filter((d) => d.ville !== ville)

  const pluriel = categorie ? nomCategorie(categorie, langue, true) : null
  const titre = categorie && pluriel ? titreDuType(categorie.cle, pluriel, nom, langue) : t.titre(nom)
  const aPartirDe = plancher != null ? fcfa(plancher) : null
  const description = pluriel
    ? t.descriptionType(titre, total, aPartirDe)
    : villas.length ? t.description(total, nom, aPartirDe) : t.descriptionVide(nom)

  // Les types qui ont leur page ici ; sur l'une d'elles, le retour à la ville.
  const types = (ici?.types ?? []).filter((x) => x.nb >= TYPE_MINIMUM && x.cle !== categorie?.cle)
    .flatMap((x) => {
      const c = categories.find((y) => y.cle === x.cle)
      return c ? [{ ...x, nom: nomCategorie(c, langue, true), slug: enSlug(c.nom_pluriel) }] : []
    })

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg)', color: 'var(--text-1)' }}>
      <Seo
        titre={titre}
        description={description}
        chemin={lien(`/destinations/${slug}/${slugType ? `${slugType}/` : ''}`)}
        indexable={!categorie || !donnees || total >= TYPE_MINIMUM}
        image={villas[0]?.photos?.[0]?.url}
        donneesStructurees={{
          '@context': 'https://schema.org',
          '@type': 'CollectionPage',
          name: titre,
          description,
          about: { '@type': 'Place', name: nom, address: { '@type': 'PostalAddress', addressLocality: nom, addressCountry: 'SN' } },
        }}
      />
      <PageHeader />

      {/* La ville en grand, avec la photo de son volet sur l'accueil : on entre
          dans le lieu qu'on vient de choisir. Décorative — le titre dit tout. */}
      <section ref={bandeau} className="destination-bandeau">
        {photo && <img src={photo.url} {...petitesTailles(photo, '100vw', { entiere: true })} alt="" aria-hidden="true" fetchPriority="high" decoding="async" className="destination-bandeau-photo" />}
        <div className="max-w-6xl w-full mx-auto px-6">
          <p className="mb-2" style={{ font: 'var(--t-eyebrow)', letterSpacing: 'var(--t-eyebrow-ls)', textTransform: 'uppercase' }}>
            {t.eyebrow}
          </p>
          <TitreBascule
            as="h1"
            immediat
            avant={titre}
            className="max-w-3xl"
            style={{ font: 'var(--t-h1)', letterSpacing: 'var(--t-h1-ls)' }}
          />
          {villas.length > 0 && (
            <ul className="destination-chiffres hero-apparait">
              <li><strong>{total}</strong> {chiffres.hebergements(total)}</li>
              {plancher != null && <li>{chiffres.des} <strong>{fcfa(plancher)}</strong></li>}
            </ul>
          )}
        </div>
      </section>

      <div ref={contenu} className="destination-contenu max-w-6xl mx-auto px-6 py-8 md:py-12">
        {/* Au téléphone, les chiffres de la photo disent déjà l'essentiel : la phrase
            entière y repoussait la première annonce de cinq lignes. */}
        <p className={`${villas.length ? 'hidden md:block ' : ''}mb-8 max-w-3xl`} style={{ color: 'var(--text-2)' }}>{description}</p>

        {(categorie || types.length > 0) && (
          <nav aria-label={t.parType(nom)} className="mb-8">
            <ul className="feuille-pastilles">
              {categorie && (
                <li><Link to={lien(`/destinations/${slug}/`)} className="pastille-choix inline-flex items-center">{t.tousTypes}</Link></li>
              )}
              {types.map((x) => (
                <li key={x.cle}>
                  <Link to={lien(`/destinations/${slug}/${x.slug}/`)} className="pastille-choix inline-flex items-center">
                    {x.nom} ({x.nb})
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}

        {erreur && (
          <div className="mb-8">
            <p className="mb-3" style={{ color: 'var(--danger)' }}>{erreur}</p>
            <Button variante="secondaire" onClick={reessayer}>{t.reessayer}</Button>
          </div>
        )}

        {chargement ? (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 3 }, (_, i) => <VillaCardSkeleton key={i} />)}
          </div>
        ) : villas.length ? (
          <ScrollReveal className="sr-stagger cartes-redressees liste-grille grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {villas.map((villa, i) => (
              <VillaCard key={villa.id} villa={villa} prioritaire={i < 3} />
            ))}
          </ScrollReveal>
        ) : (
          !erreur && (
            <p style={{ color: 'var(--text-2)' }}>
              {t.aucune(nom)}
            </p>
          )
        )}

        <div className="mt-10 flex flex-wrap gap-3">
          {/* Douze annonces par page : s'il en reste, le dire, et y mener en premier. */}
          <ButtonLink
            to={`${lien('/hebergements')}?ville=${encodeURIComponent(nom)}${categorie ? `&categorie=${categorie.cle}` : ''}`}
            variante={total > villas.length ? 'primaire' : 'secondaire'}
          >
            {total > villas.length ? t.voirToutes(total, nom) : t.affiner(nom)}
          </ButtonLink>
          <ButtonLink to={lien('/hebergements/')}>{t.toutes}</ButtonLink>
        </div>

        {/* La visite continue : les autres villes, chacune avec sa photo. */}
        {autres.length > 0 && (
          <nav aria-labelledby="autres-villes" className="mt-14">
            <TitreBascule id="autres-villes" avant={t.autres} className="th-text-1 mb-4" style={{ font: 'var(--t-h3)' }} />
            <ul className="autres-villes">
              {autres.map((d) => (
                <li key={d.ville}>
                  <Link to={lien(`/destinations/${enSlug(d.ville)}/`)} className="autre-ville">
                    {d.photo ? <img src={d.photo} {...petitesTailles({ url: d.photo, tailles: d.photo_tailles }, '120px')} alt="" loading="lazy" decoding="async" /> : <span className="autre-ville-sans-photo" />}
                    <span>
                      <span className="autre-ville-nom">{d.ville}</span>
                      <span className="autre-ville-nb">{nb(d.nb)}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </div>

      <Footer />
    </div>
  )
}
