import { Suspense, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import api from '../../services/api'
import { ecran } from '../../lib/ecran'
import VillaCard from '../../components/VillaCard'
import PageHeader from '../../components/PageHeader'
import ScrollReveal from '../../components/ScrollReveal'
import { TitreBascule } from '../../components/Effets'
import BarreRecherche from '../../components/BarreRecherche'
import Button from '../../components/ui/Button'
import FiltresActifs from '../../components/recherche/FiltresActifs'
import type { CleFiltre } from '../../lib/filtres'
import FeuilleFiltres, { type Brouillon } from '../../components/recherche/FeuilleFiltres'
import EtatVide from '../../components/recherche/EtatVide'
import { useSuggestionsFiltres } from '../../components/recherche/useSuggestionsFiltres'
import { useProgression, arriveeVersLeMilieu } from '../../lib/useProgression'

// Leaflet ne concerne que cette page : le sortir du paquet initial évite de
// le faire télécharger à tous les visiteurs de l'accueil.
const CarteVillas = ecran(() => import('../../components/CarteVillas'))
import Footer from '../../components/Footer'
import Seo from '../../components/Seo'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { VillaCardSkeleton } from '../../components/Skeleton'
import { messageErreur } from '../../lib/erreurs'
import { useRequete } from '../../lib/useRequete'
import { useConfig } from '../../context/ConfigContext'
import ChoixCategorie from '../../components/recherche/ChoixCategorie'
import type { PageResult, VillaResume } from '../../types'
import { useLangue } from '../../i18n/langue'
import { METIER, nomCategorie } from '../../i18n/metier'
import { TEXTES_RECHERCHE } from '../../i18n/recherche'

/** Pour accorder « trouvées » : une villa, mais un studio. */
const CATEGORIES_FEMININES = new Set(['villa', 'residence', 'chambre', 'auberge', 'piscine'])

const TRIS = [
  { value: '', cle: 'recentes' },
  { value: 'prix_asc', cle: 'prixAsc' },
  { value: 'prix_desc', cle: 'prixDesc' },
  { value: 'note', cle: 'note' },
] as const

/** Critères pilotés par l'URL : une recherche reste partageable et rechargeable. */
const CLES_FILTRES = [
  'categorie', 'ville', 'date_debut', 'date_fin', 'capacite',
  'prix_min', 'prix_max', 'type_logement', 'note_min', 'meuble', 'tri',
] as const

type Filtres = Record<(typeof CLES_FILTRES)[number], string>

const FILTRES_VIDES = Object.fromEntries(CLES_FILTRES.map((k) => [k, ''])) as Filtres

function plageDePages(courante: number, derniere: number): (number | '…')[] {
  if (derniere <= 7) return Array.from({ length: derniere }, (_, i) => i + 1)
  if (courante <= 4) return [1, 2, 3, 4, 5, '…', derniere]
  if (courante >= derniere - 3) return [1, '…', derniere - 4, derniere - 3, derniere - 2, derniere - 1, derniere]
  return [1, '…', courante - 1, courante, courante + 1, '…', derniere]
}

function IconFilter() {
  return (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
        d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2a1 1 0 01-.293.707L13 13.414V19a1 1 0 01-.553.894l-4 2A1 1 0 017 21v-7.586L3.293 6.707A1 1 0 013 6V4z" />
    </svg>
  )
}

export default function Villas() {
  const { user } = useAuth()
  const toast = useToast()
  const { categories } = useConfig()
  const [params, setParams] = useSearchParams()
  const { langue, lien } = useLangue()
  const t = TEXTES_RECHERCHE[langue].liste

  const [panneauOuvert, setPanneauOuvert] = useState(false)
  const [vueCarte, setVueCarte] = useState(false)
  const [villaSurvolee, setVillaSurvolee] = useState<number | null>(null)
  const [favorisIds, setFavorisIds] = useState<Set<number>>(new Set())
  // Les cartes se redressent en montant vers le milieu de l'écran (profondeur.css § 13).
  // Mesurées depuis le conteneur, toujours là : la grille n'existe qu'une fois chargée.
  const contenu = useRef<HTMLDivElement>(null)
  useProgression(contenu, arriveeVersLeMilieu, '.cartes-redressees > .carte-villa')

  // Les filtres sont dérivés de l'URL, pas dupliqués dans un état parallèle :
  // une recherche reste ainsi partageable, rechargeable et navigable au retour.
  const filtres: Filtres = { ...FILTRES_VIDES }
  for (const cle of CLES_FILTRES) filtres[cle] = params.get(cle) ?? ''
  const page = Number(params.get('page') ?? 1)
  const requete = params.toString()

  // Paires [clé, valeur] des filtres réellement posés : sert aux pastilles
  // retirables et au diagnostic de l'état vide.
  const filtresActifs = CLES_FILTRES
    .filter((k) => k !== 'tri' && filtres[k])
    .map((k) => [k as CleFiltre, filtres[k]] as [CleFiltre, string])
  const nbFiltresActifs = filtresActifs.length

  // La catégorie choisie détermine ce qui est affiché sous le prix et quels
  // filtres ont un sens : « nombre de chambres » sur une piscine seule n'en a
  // aucun. Le reste de l'écran — carte, grille, tri — ne bouge pas.
  const categorieActive = categories.find((c) => c.cle === filtres.categorie) ?? null
  const nomsCategories = Object.fromEntries(categories.map((c) => [c.cle, nomCategorie(c, langue)]))
  const pluriel = categorieActive ? nomCategorie(categorieActive, langue, true) : null

  const { donnees, chargement, erreur, reessayer } = useRequete<PageResult<VillaResume>>(
    async (signal) => {
      const { data } = await api.get('/villas', {
        params: Object.fromEntries(new URLSearchParams(requete)),
        signal,
      })
      return data
    },
    requete,
    { messageErreurParDefaut: t.chargementImpossible }
  )

  const villas = donnees?.data ?? []
  const pagination = {
    page: donnees?.current_page ?? page,
    dernierePage: donnees?.last_page ?? 1,
    total: donnees?.total ?? villas.length,
  }

  useEffect(() => {
    if (user?.role !== 'client') return
    api.get('/favoris')
      .then((res) => setFavorisIds(new Set(res.data.map((f: { villa_id: number }) => f.villa_id))))
      .catch(() => { /* sans favoris, la page reste pleinement utilisable */ })
  }, [user])

  const appliquer = (nouveaux: Partial<Filtres>, resetPage = true) => {
    const fusion = { ...filtres, ...nouveaux }
    const suivants = new URLSearchParams()
    for (const cle of CLES_FILTRES) if (fusion[cle]) suivants.set(cle, fusion[cle])
    if (!resetPage && page > 1) suivants.set('page', String(page))
    setParams(suivants)
  }

  const reinitialiser = () => setParams(new URLSearchParams())

  /** Retire un seul critère, en gardant les autres. */
  const retirerFiltre = (cle: CleFiltre) => {
    const suivants = new URLSearchParams(params)
    suivants.delete(cle)
    suivants.delete('page')
    // Une borne de dates seule n'a pas de sens.
    if (cle === 'date_debut') suivants.delete('date_fin')
    if (cle === 'date_fin') suivants.delete('date_debut')
    setParams(suivants)
  }

  const { suggestions, recherche: chercheSuggestions } = useSuggestionsFiltres(
    filtresActifs,
    !chargement && !erreur && villas.length === 0,
    requete
  )

  const allerPage = (p: number) => {
    const suivants = new URLSearchParams(params)
    suivants.set('page', String(p))
    setParams(suivants)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const toggleFavori = async (e: React.MouseEvent, villaId: number) => {
    e.preventDefault()
    if (!user || user.role !== 'client') return

    const etait = favorisIds.has(villaId)

    const basculer = (present: boolean) => setFavorisIds((p) => {
      const n = new Set(p)
      if (present) n.add(villaId)
      else n.delete(villaId)
      return n
    })

    basculer(!etait) // bascule optimiste : le cœur réagit immédiatement
    try {
      if (etait) await api.delete(`/villas/${villaId}/favoris`)
      else await api.post(`/villas/${villaId}/favoris`, {})
    } catch (err) {
      basculer(etait) // l'appel a échoué : on revient à l'état réel
      toast.erreur(messageErreur(err, t.favorisImpossible))
    }
  }

  const descriptionSeo = filtres.ville ? t.seoVille(filtres.ville) : t.seoTout

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg)', color: 'var(--text-1)' }}>
      {/* `chemin` déclarait `/villas`, l'ancienne route, qui redirige :
          l'application annonçait donc à Google une adresse de référence menant
          ailleurs, et contredisait le HTML pré-rendu — c'est la version rendue
          qui fait foi. Barre oblique finale comprise, voici la forme que
          servent Render et le plan de site. */}
      <Seo
        titre={filtres.ville ? t.titreVille(filtres.ville) : t.titreTout}
        description={descriptionSeo}
        chemin={lien('/hebergements/')}
      />
      <PageHeader />

      {/* Au téléphone, tout est resserré : la première annonce commençait à
          547 px sur 568, sous la navigation (16 déc. 2026). */}
      <div ref={contenu} className="max-w-6xl mx-auto px-6 py-8 md:py-14">
        <div className="mb-4 md:mb-6">
          <p className="text-xs uppercase tracking-widest font-semibold mb-1" style={{ color: 'var(--accent)' }}>
            {pluriel ?? t.toutesAnnonces}
          </p>
          {/* Même voix que les autres pages de tête : la fonte d'affichage, à la
              taille d'un h2 pour ne pas repousser la première annonce au téléphone. */}
          <TitreBascule
            as="h1"
            immediat
            avant={pluriel
              ? (filtres.ville ? t.categorieA(pluriel, filtres.ville) : t.categorieSenegal(pluriel))
              : t.disponibles}
            className="th-text-1"
            style={{ font: 'var(--t-h2)', letterSpacing: 'var(--t-h2-ls)' }}
          />
        </div>

        {/* Changer de catégorie sans repasser par l'accueil : c'est la
            décision la plus structurante, elle doit rester à un geste. */}
        <div className="mb-4 md:mb-6">
          <ChoixCategorie compact />
        </div>

        {/* Destination + dates + voyageurs, cohérente avec l'accueil */}
        <div className="mb-4">
          <BarreRecherche
            variante="page"
            valeursInitiales={filtres}
            onRecherche={(criteres) => appliquer({ ...FILTRES_VIDES, ...criteres, tri: filtres.tri })}
          />
        </div>

        {/* Filtres secondaires */}
        <div className="flex items-center justify-between gap-3 mb-4 md:mb-6 flex-wrap">
          <button
            className="flex items-center gap-2 text-sm px-4 py-2 rounded-xl transition-colors th-text-1"
            style={{ border: '1px solid var(--border)', background: 'var(--bg-surface)', minHeight: 44 }}
            onClick={() => setPanneauOuvert((v) => !v)}
            aria-expanded={panneauOuvert}
          >
            <IconFilter />
            {t.filtres}
            {nbFiltresActifs > 0 && (
              <span
                className="text-xs font-bold rounded-full w-5 h-5 flex items-center justify-center"
                style={{ background: 'var(--accent)', color: 'var(--on-accent)' }}
              >
                {nbFiltresActifs}
              </span>
            )}
          </button>

          <div className="flex items-center gap-3">
            {/* Bascule liste / carte : la carte n'est pas décorative — à Saly,
                « à 300 m de la plage » et « à 3 km » sont deux produits
                différents au même prix. */}
            <div className="bascule-vue" role="group" aria-label={t.affichage}>
              <button
                type="button"
                onClick={() => setVueCarte(false)}
                aria-pressed={!vueCarte}
                className={vueCarte ? undefined : 'est-actif'}
              >
                {t.liste}
              </button>
              <button
                type="button"
                onClick={() => setVueCarte(true)}
                aria-pressed={vueCarte}
                className={vueCarte ? 'est-actif' : undefined}
              >
                {t.carte}
              </button>
            </div>

            {/* Masqué au téléphone pour tenir sur la rangée des filtres ; lu quand même. */}
            <label htmlFor="tri" className="sr-only md:not-sr-only text-sm th-text-2">{t.trierPar}</label>
            <select
              id="tri"
              value={filtres.tri}
              onChange={(e) => appliquer({ tri: e.target.value })}
              className="rounded-xl px-3 text-sm th-input-field"
              style={{ minHeight: 44 }}
            >
              {TRIS.map((tri) => <option key={tri.value} value={tri.value}>{t.tris[tri.cle]}</option>)}
            </select>
          </div>
        </div>

        {/* Pastilles des filtres posés : sans elles, les critères devenaient
            invisibles une fois la feuille refermée, et « aucun résultat »
            s'affichait sans qu'on comprenne pourquoi. */}
        <FiltresActifs
          actifs={filtresActifs}
          nomsCategories={nomsCategories}
          onRetirer={retirerFiltre}
          onToutEffacer={reinitialiser}
        />

        {panneauOuvert && (
          <FeuilleFiltres
            initiaux={{
              prix_min: filtres.prix_min,
              prix_max: filtres.prix_max,
              type_logement: filtres.type_logement,
              note_min: filtres.note_min,
            } as Brouillon}
            nbResultats={pagination.total}
            onAppliquer={(b) => { appliquer(b); setPanneauOuvert(false) }}
            onEffacer={() => { reinitialiser(); setPanneauOuvert(false) }}
            onFermer={() => setPanneauOuvert(false)}
          />
        )}

        {/* Résultats */}
        {chargement ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3, 4, 5, 6].map((n) => <VillaCardSkeleton key={n} />)}
          </div>
        ) : erreur ? (
          <div className="text-center py-24">
            <p className="text-lg font-medium th-text-1 mb-2">{t.chargementImpossibleTitre}</p>
            <p className="text-sm th-text-2 mb-6">{erreur}</p>
            <Button onClick={reessayer} variante="primaire" taille="sm">{t.reessayer}</Button>
          </div>
        ) : villas.length === 0 ? (
          <EtatVide
            actifs={filtresActifs}
            nomsCategories={nomsCategories}
            suggestions={suggestions}
            recherche={chercheSuggestions}
            avecDates={Boolean(filtres.date_debut)}
            onRetirer={retirerFiltre}
            onToutEffacer={reinitialiser}
          />
        ) : (
          <>
            <p className="text-sm mb-4 md:mb-6 th-text-2">
              {t.trouves(
                pagination.total,
                categorieActive
                  ? nomCategorie(categorieActive, langue, pagination.total > 1).toLowerCase()
                  : null,
                CATEGORIES_FEMININES.has(categorieActive?.cle ?? ''),
              )}
              {categorieActive && METIER[langue].unite[categorieActive.unite_prix] && (
                <span className="th-text-3">{t.prixPar(METIER[langue].unite[categorieActive.unite_prix])}</span>
              )}
              {pagination.dernierePage > 1 && (
                <span className="th-text-3">{t.page(pagination.page, pagination.dernierePage)}</span>
              )}
            </p>

            {vueCarte ? (
              <div className={`vue-carte${vueCarte ? ' vue-carte-mobile' : ''}`}>
                {/* Liste et carte côte à côte : survoler une carte de villa
                    met en avant son marqueur, et inversement. */}
                <div className="vue-carte-liste">
                  {villas.map((villa) => (
                    <div
                      key={villa.id}
                      onMouseEnter={() => setVillaSurvolee(villa.id)}
                      onMouseLeave={() => setVillaSurvolee(null)}
                    >
                      <VillaCard
                        villa={villa}
                        isFavori={favorisIds.has(villa.id)}
                        onToggleFavori={user?.role === 'client' ? (e) => toggleFavori(e, villa.id) : undefined}
                      />
                    </div>
                  ))}
                </div>
                <div className="vue-carte-plan">
                  <Suspense fallback={<div className="carte-villas-vide"><p className="th-text-3 text-sm">{t.chargementCarte}</p></div>}>
                    <CarteVillas villas={villas} villaSurvolee={villaSurvolee} />
                  </Suspense>
                </div>
              </div>
            ) : (
              <ScrollReveal className="sr-stagger cartes-redressees liste-grille grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {villas.map((villa, i) => (
                  <VillaCard
                    key={villa.id}
                    villa={villa}
                    prioritaire={i < 3}
                    isFavori={favorisIds.has(villa.id)}
                    onToggleFavori={user?.role === 'client' ? (e) => toggleFavori(e, villa.id) : undefined}
                  />
                ))}
              </ScrollReveal>
            )}

            {pagination.dernierePage > 1 && (
              <nav className="flex items-center justify-center gap-1.5 mt-10 flex-wrap" aria-label={t.pagination}>
                <button
                  onClick={() => allerPage(pagination.page - 1)}
                  disabled={pagination.page === 1}
                  className="px-3.5 py-2 rounded-xl text-sm transition-all disabled:opacity-30 th-text-1"
                  style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', minHeight: 44 }}
                  aria-label={t.precedente}
                >
                  ←
                </button>
                {plageDePages(pagination.page, pagination.dernierePage).map((p, i) =>
                  p === '…' ? (
                    <span key={`e-${i}`} className="px-1 text-sm th-text-3 select-none">…</span>
                  ) : (
                    <button
                      key={p}
                      onClick={() => allerPage(p as number)}
                      className="w-11 h-11 rounded-xl text-sm font-medium transition-all"
                      aria-current={p === pagination.page ? 'page' : undefined}
                      style={
                        p === pagination.page
                          ? { background: 'var(--accent)', color: 'var(--on-accent)' }
                          : { background: 'var(--bg-surface)', border: '1px solid var(--border)', color: 'var(--text-2)' }
                      }
                    >
                      {p}
                    </button>
                  )
                )}
                <button
                  onClick={() => allerPage(pagination.page + 1)}
                  disabled={pagination.page === pagination.dernierePage}
                  className="px-3.5 py-2 rounded-xl text-sm transition-all disabled:opacity-30 th-text-1"
                  style={{ background: 'var(--bg-surface)', border: '1px solid var(--border)', minHeight: 44 }}
                  aria-label={t.suivante}
                >
                  →
                </button>
              </nav>
            )}
          </>
        )}
      </div>

      {/* En mobile, la carte se prend en bascule flottante — afficher liste et
          plan simultanément sur 375 px ne laisse de place ni à l'un ni à l'autre. */}
      {!chargement && !erreur && villas.length > 0 && (
        <button
          type="button"
          className="bascule-carte-flottante"
          onClick={() => setVueCarte((v) => !v)}
          aria-pressed={vueCarte}
        >
          {vueCarte ? t.voirListe : t.voirCarte}
        </button>
      )}

      <Footer />
    </div>
  )
}
