import { useRef, type CSSProperties, type FocusEvent } from 'react'
import { Link } from 'react-router-dom'
import api from '../../services/api'
import { useRequete } from '../../lib/useRequete'
import { petitesTailles } from '../../lib/photo'
import { useProgression, dansLaSection } from '../../lib/useProgression'
import { useConfig } from '../../context/ConfigContext'
import { useLangue } from '../../i18n/langue'
import { nomCategorie } from '../../i18n/metier'
import { TEXTES_RECHERCHE } from '../../i18n/recherche'
import { TEXTES_ACCUEIL } from '../../i18n/accueil'
import ScrollReveal from '../ScrollReveal'
import { TitreBascule } from '../Effets'
import ChoixCategorie from './ChoixCategorie'

/** Piste figée : une carte atteinte au clavier peut être hors du cadre, à
    droite. On défile la page jusqu'au point où elle passe au milieu. */
function amenerAuMilieu(e: FocusEvent<HTMLUListElement>) {
  const piste = e.currentTarget
  const cadre = piste.closest<HTMLElement>('.categories-cadre')
  const section = cadre?.parentElement
  const carte = (e.target as HTMLElement).closest('li')
  if (!cadre || !section || !carte || getComputedStyle(cadre).position !== 'sticky') return
  const course = piste.offsetWidth - cadre.clientWidth
  const hauteur = section.offsetHeight - innerHeight
  if (course <= 0 || hauteur <= 0) return
  const p = Math.min(1, Math.max(0, (carte.offsetLeft + carte.offsetWidth / 2 - cadre.clientWidth / 2) / course))
  scrollTo({ top: section.getBoundingClientRect().top + scrollY + p * hauteur })
}

interface Vitrine {
  cle: string
  nb: number
  photo: string | null
  photo_tailles?: boolean
}

/**
 * « Que cherchez-vous ? » en photos — 15 décembre 2026, d'après l'appli de
 * voyage de la vidéo 4 ; agrandie le 16 (« les cartes sont trop petites »).
 *
 * Une photo d'une vraie annonce publiée par catégorie, et le nombre d'annonces :
 * on voit ce qu'on va trouver avant de cliquer. Seules les catégories qui ont
 * au moins une annonce publiée ont une carte (l'API ne renvoie pas les autres) :
 * une carte qui mène à une liste vide use la confiance dès le premier geste.
 *
 * Au téléphone et à la tablette, une rangée de grandes cartes en portrait
 * qu'on fait glisser, la suivante dépassant pour le dire. Sur ordinateur, la
 * piste du portfolio : la section se fige et les cartes défilent de côté au
 * fil du défilement (`useProgression`, index.css). Si la vitrine ne répond
 * pas, la liste d'avant reprend sa place : choisir une catégorie ne dépend
 * pas des photos.
 */
export default function CartesCategories() {
  const { categories } = useConfig()
  const { langue, lien } = useLangue()
  const promesses = TEXTES_RECHERCHE[langue].categories
  const t = TEXTES_ACCUEIL[langue]
  const section = useRef<HTMLElement>(null)
  useProgression(section, dansLaSection)
  const { donnees, chargement, erreur } = useRequete<Vitrine[]>(
    async (signal) => (await api.get('/categories/vitrine', { signal })).data,
    'categories-vitrine'
  )

  // L'ordre est celui de la configuration, le même que partout ailleurs.
  const parCle = new Map((donnees ?? []).map((v) => [v.cle, v]))
  const cartes = categories.filter((c) => parCle.has(c.cle))
  const piste = !chargement && !erreur && cartes.length > 0

  let contenu
  if (chargement) {
    contenu = (
      <ul className="cartes-categories" aria-hidden="true">
        {[1, 2, 3].map((n) => (
          <li key={n}><div className="skeleton carte-categorie-photo" /></li>
        ))}
      </ul>
    )
  } else if (!piste) {
    // La liste garde la largeur qu'elle avait avant les cartes.
    contenu = <div className="max-w-3xl mx-auto"><ChoixCategorie /></div>
  } else {
    contenu = (
      <ul className="cartes-categories" onFocus={amenerAuMilieu}>
        {cartes.map((c, i) => {
          const { nb: n, photo, photo_tailles: tailles } = parCle.get(c.cle)!
          const promesse = promesses[c.cle]
          return (
            <li key={c.cle}>
              <Link
                to={{ pathname: lien('/hebergements'), search: `?categorie=${encodeURIComponent(c.cle)}` }}
                className="carte-categorie"
              >
                <div className="carte-categorie-photo" data-projecteur="photo">
                  {photo && <img src={photo} {...petitesTailles({ url: photo, tailles }, '(min-width: 1024px) 400px, 80vw')} alt="" loading="lazy" decoding="async" />}
                </div>
                <p className="carte-categorie-nom">
                  {nomCategorie(c, langue, true)}
                  <span className="carte-categorie-rang" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
                </p>
                <p className="carte-categorie-detail">
                  {t.destinations.nb(n)}
                  {promesse && ` · ${promesse}`}
                </p>
              </Link>
            </li>
          )
        })}
      </ul>
    )
  }

  return (
    <section
      ref={section}
      // L'espace avant ${ compte : Tailwind ne reconnaît pas « py-16${ » comme une classe.
      className={`categories-section px-6 md:px-12 lg:px-16 py-16 ${piste ? 'est-piste' : ''}`}
      style={{ borderTop: '1px solid var(--border)', '--n': cartes.length } as CSSProperties}
    >
      <div className="categories-cadre">
        <ScrollReveal className="categories-tete max-w-6xl mx-auto mb-8">
          <p
            className="mb-2"
            style={{ font: 'var(--t-eyebrow)', letterSpacing: 'var(--t-eyebrow-ls)', textTransform: 'uppercase', color: 'var(--accent)' }}
          >
            {t.categories.eyebrow}
          </p>
          <TitreBascule avant={t.categories.titre} className="th-text-1" style={{ font: 'var(--t-h2)', letterSpacing: 'var(--t-h2-ls)' }} />
        </ScrollReveal>
        <div className="max-w-6xl mx-auto categories-piste">{contenu}</div>
        {piste && <div className="categories-avance" aria-hidden="true"><span /></div>}
      </div>
    </section>
  )
}
