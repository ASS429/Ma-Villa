import { Link } from 'react-router-dom'
import api from '../../services/api'
import { useRequete } from '../../lib/useRequete'
import { useConfig } from '../../context/ConfigContext'
import { useLangue } from '../../i18n/langue'
import { nomCategorie } from '../../i18n/metier'
import { TEXTES_RECHERCHE } from '../../i18n/recherche'
import { TEXTES_ACCUEIL } from '../../i18n/accueil'
import ChoixCategorie from './ChoixCategorie'

interface Vitrine {
  cle: string
  nb: number
  photo: string | null
}

/**
 * « Que cherchez-vous ? » en photos — 15 décembre 2026, d'après l'appli de
 * voyage de la vidéo 4.
 *
 * Une photo d'une vraie annonce publiée par catégorie, et le nombre d'annonces :
 * on voit ce qu'on va trouver avant de cliquer. Seules les catégories qui ont
 * au moins une annonce publiée ont une carte (l'API ne renvoie pas les autres) :
 * une carte qui mène à une liste vide use la confiance dès le premier geste.
 *
 * Au téléphone, une rangée qu'on fait glisser, la carte suivante dépassant
 * pour le dire ; sur ordinateur, une grille. Si la vitrine ne répond pas, la
 * liste d'avant reprend sa place : choisir une catégorie ne dépend pas des photos.
 */
export default function CartesCategories() {
  const { categories } = useConfig()
  const { langue, lien } = useLangue()
  const promesses = TEXTES_RECHERCHE[langue].categories
  const nb = TEXTES_ACCUEIL[langue].destinations.nb
  const { donnees, chargement, erreur } = useRequete<Vitrine[]>(
    async (signal) => (await api.get('/categories/vitrine', { signal })).data,
    'categories-vitrine'
  )

  if (chargement) {
    return (
      <ul className="cartes-categories" aria-hidden="true">
        {[1, 2, 3].map((n) => (
          <li key={n}><div className="skeleton carte-categorie-photo" /></li>
        ))}
      </ul>
    )
  }

  // L'ordre est celui de la configuration, le même que partout ailleurs.
  const parCle = new Map((donnees ?? []).map((v) => [v.cle, v]))
  const cartes = categories.filter((c) => parCle.has(c.cle))
  // La liste garde la largeur qu'elle avait avant les cartes.
  if (erreur || cartes.length === 0) return <div className="max-w-3xl"><ChoixCategorie /></div>

  return (
    <ul className="cartes-categories">
      {cartes.map((c) => {
        const { nb: n, photo } = parCle.get(c.cle)!
        const promesse = promesses[c.cle]
        return (
          <li key={c.cle}>
            <Link
              to={{ pathname: lien('/hebergements'), search: `?categorie=${encodeURIComponent(c.cle)}` }}
              className="carte-categorie"
            >
              <div className="carte-categorie-photo">
                {photo && <img src={photo} alt="" loading="lazy" decoding="async" />}
              </div>
              <p className="carte-categorie-nom">{nomCategorie(c, langue, true)}</p>
              <p className="carte-categorie-detail">
                {nb(n)}
                {promesse && ` · ${promesse}`}
              </p>
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
