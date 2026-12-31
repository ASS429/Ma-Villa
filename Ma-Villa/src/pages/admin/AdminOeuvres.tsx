import { useState } from 'react'
import { Palette, Plus, X, Trash2, ImageOff } from 'lucide-react'
import api from '../../services/api'
import { useToast } from '../../context/ToastContext'
import { useRequete } from '../../lib/useRequete'
import { messageErreur } from '../../lib/erreurs'
import { useFenetre } from '../../lib/useFenetre'
import { fcfa } from '../../lib/format'
import { versPage, type Page } from '../../lib/page'
import { LIBELLES_STATUT_OEUVRE, type Oeuvre, type StatutOeuvre, type TailleOeuvre } from '../../types'
import Button from '../../components/ui/Button'
import Badge from '../../components/ui/Badge'
import { Champ, ChampSelection, ChampZoneTexte } from '../../components/ui/Champ'
import Pagination from '../../components/console/Pagination'
import ListeConsole from '../../components/console/ListeConsole'
import TeleverseurPhotos from '../../components/console/TeleverseurPhotos'

const TON: Record<StatutOeuvre, 'success' | 'warning' | 'neutre'> = {
  brouillon: 'warning',
  publiee: 'success',
  vendue: 'neutre',
}

const FILTRES = [
  { valeur: '', label: 'Tous' },
  { valeur: 'publiee', label: 'En vente' },
  { valeur: 'brouillon', label: 'Brouillons' },
  // La valeur reste `vendue` — c'est l'énumération en base, elle ne se
  // traduit pas. Seul le libellé suit le genre du mot « article ».
  { valeur: 'vendue', label: 'Vendus' },
]

/** Le formulaire vide, à l'ouverture. */
const VIERGE = {
  titre: '', artiste: '', categorie: '', prix: '', stock: '1', description: '',
  technique: '', dimensions: '', annee: '', statut: 'brouillon' as StatutOeuvre,
  vedette: false, tailles: [] as TailleOeuvre[],
}

/** Proposées dans l'ordre par « Ajouter une taille » ; le nom reste libre (« 42 », « Noir · M »). */
const TAILLES_USUELLES = ['S', 'M', 'L', 'XL', '2XL', '3XL', '4XL']

/* Les catégories viennent du serveur, mais l'écran d'administration doit aussi
   proposer celles qui sont encore vides — c'est par lui qu'on les remplit.
   L'endpoint public les masque ; cette liste est donc la référence. */
const CATEGORIES: { cle: string; nom: string }[] = [
  { cle: 'tableaux', nom: 'Tableaux et peintures' },
  { cle: 'sculptures', nom: 'Sculptures et instruments' },
  { cle: 'bijoux', nom: 'Bijoux et montres' },
  { cle: 'vetements', nom: 'Vêtements' },
  { cle: 'coiffes', nom: 'Coiffes et chapeaux' },
  { cle: 'maroquinerie', nom: 'Sacs et chaussures' },
  { cle: 'textiles', nom: 'Tissus et décoration' },
]

export default function AdminOeuvres() {
  const toast = useToast()
  const [filtre, setFiltre] = useState('')
  const [page, setPage] = useState(1)
  const [edition, setEdition] = useState<Oeuvre | null>(null)
  const [creation, setCreation] = useState(false)
  const [formulaire, setFormulaire] = useState({ ...VIERGE })
  const [envoi, setEnvoi] = useState(false)

  const query = `${filtre ? `statut=${filtre}&` : ''}page=${page}`

  const { donnees, chargement, erreur, reessayer } = useRequete<Page<Oeuvre> | Oeuvre[]>(
    async (signal) => (await api.get(`/admin/oeuvres?${query}`, { signal })).data,
    `admin-oeuvres-${query}`,
    { messageErreurParDefaut: 'Impossible de charger les articles.' }
  )

  const resultat = versPage<Oeuvre>(donnees)
  const liste = resultat?.data ?? []
  const ouvert = creation || edition !== null

  const ouvrirCreation = () => {
    setFormulaire({ ...VIERGE })
    setEdition(null)
    setCreation(true)
  }

  const ouvrirEdition = (oeuvre: Oeuvre) => {
    setFormulaire({
      titre: oeuvre.titre,
      artiste: oeuvre.artiste,
      categorie: oeuvre.categorie,
      prix: String(oeuvre.prix),
      stock: String(oeuvre.stock),
      description: oeuvre.description ?? '',
      technique: oeuvre.technique ?? '',
      dimensions: oeuvre.dimensions ?? '',
      annee: oeuvre.annee ? String(oeuvre.annee) : '',
      statut: oeuvre.statut,
      vedette: oeuvre.vedette,
      tailles: oeuvre.tailles ?? [],
    })
    setCreation(false)
    setEdition(oeuvre)
  }

  const { tailles } = formulaire
  const stockTotal = tailles.length ? tailles.reduce((s, x) => s + x.stock, 0) : Number(formulaire.stock || 1)
  const majTaille = (i: number, champ: Partial<TailleOeuvre>) =>
    setFormulaire({ ...formulaire, tailles: tailles.map((x, j) => (j === i ? { ...x, ...champ } : x)) })

  const fermer = () => { setCreation(false); setEdition(null) }

  // Un formulaire est « commencé » dès qu'il diffère de son état d'ouverture :
  // à la création, dès qu'un champ porte quelque chose ; à l'édition, dès
  // qu'une valeur a bougé.
  const formulaireCommence = edition
    ? formulaire.titre !== edition.titre
      || formulaire.artiste !== edition.artiste
      || formulaire.prix !== String(edition.prix)
      || formulaire.stock !== String(edition.stock)
      || formulaire.description !== (edition.description ?? '')
      || JSON.stringify(tailles) !== JSON.stringify(edition.tailles ?? [])
    : Boolean(formulaire.titre.trim() || formulaire.artiste.trim() || formulaire.prix)

  const enregistrer = async (e: React.FormEvent) => {
    e.preventDefault()
    if (envoi) return

    setEnvoi(true)
    try {
      const charge = {
        titre: formulaire.titre.trim(),
        artiste: formulaire.artiste.trim(),
        categorie: formulaire.categorie,
        prix: Number(formulaire.prix),
        stock: stockTotal,
        tailles: tailles.map((x) => ({ ...x, nom: x.nom.trim() })),
        description: formulaire.description.trim() || null,
        technique: formulaire.technique.trim() || null,
        dimensions: formulaire.dimensions.trim() || null,
        annee: formulaire.annee ? Number(formulaire.annee) : null,
        statut: formulaire.statut,
        vedette: formulaire.vedette,
      }

      if (edition) {
        await api.patch(`/admin/oeuvres/${edition.id}`, charge)
        toast.succes('Article mis à jour.')
      } else {
        const { data } = await api.post('/admin/oeuvres', charge)
        toast.succes('Article créé. Ajoutez-lui des photos.')
        // On enchaîne sur l'édition : un article sans photo ne se vend pas, et
        // refermer ici obligerait à la rouvrir aussitôt.
        setCreation(false)
        setEdition(data)
        reessayer()
        return
      }

      fermer()
      reessayer()
    } catch (err) {
      toast.erreur(messageErreur(err, "L'article n'a pas pu être enregistrée."))
    } finally {
      setEnvoi(false)
    }
  }

  const supprimer = async (oeuvre: Oeuvre) => {
    try {
      await api.delete(`/admin/oeuvres/${oeuvre.id}`)
      toast.succes('Article supprimé.')
      fermer()
      reessayer()
    } catch (err) {
      toast.erreur(messageErreur(err, "L'article n'a pas pu être supprimée."))
    }
  }

  // Un clic à côté ou Échap ne perd jamais une saisie commencée.
  const fermerSansPerdre = () => { if (!envoi && !formulaireCommence) fermer() }
  const fenetre = useFenetre(fermerSansPerdre)

  return (
    <div>
      <ListeConsole
        titre="Articles"
        sousTitre={<>
          PasseTemps est le seul vendeur : un article publié part en vitrine sans
          validation. Une pièce se vend une fois — commander la retire aussitôt.
        </>}
        chargement={chargement}
        erreur={erreur}
        reessayer={reessayer}
        vide={liste.length === 0}
        videIcone={Palette}
        videTexte={"Aucun article pour l'instant. Créez le premier : il restera en brouillon tant que vous ne l'aurez pas publié."}
        outils={<div className="console-filtres">
        <div className="console-onglets" role="tablist">
          {FILTRES.map((f) => (
            <button
              key={f.valeur}
              role="tab"
              aria-selected={filtre === f.valeur}
              className={`console-onglet${filtre === f.valeur ? ' est-actif' : ''}`}
              onClick={() => { setFiltre(f.valeur); setPage(1) }}
            >
              {f.label}
            </button>
          ))}
        </div>

        <Button variante="primaire" taille="sm" onClick={ouvrirCreation} iconeAvant={<Plus size={15} />}>
          Nouvel article
        </Button>
      </div>}
      >
          <div className="admin-oeuvres">
            {liste.map((o) => (
              <button key={o.id} className="admin-oeuvre" onClick={() => ouvrirEdition(o)}>
                {o.photos?.[0] ? (
                  <img src={o.photos[0].url} alt="" loading="lazy" />
                ) : (
                  <span className="carte-oeuvre-vide" aria-hidden="true"><ImageOff size={18} /></span>
                )}
                <span className="admin-oeuvre-texte">
                  <span className="tableau-fort">{o.titre}</span>
                  <span className="tableau-second">{o.artiste}</span>
                  <span className="commande-montant">
                    {fcfa(o.prix)}
                    <span className="admin-oeuvre-stock">
                      {o.stock > 0 ? ` · ${o.stock} en stock` : ' · épuisé'}
                    </span>
                  </span>
                </span>
                <Badge ton={TON[o.statut]}>{LIBELLES_STATUT_OEUVRE[o.statut]}</Badge>
              </button>
            ))}
          </div>

          <Pagination page={resultat} onChange={setPage} unite="articles" />
      </ListeConsole>

      {ouvert && (
        <>
          {/* Voir AdminReversements : on ne referme pas sur un formulaire
              commencé. Ici la saisie peut représenter dix minutes de travail. */}
          <div
            className="console-voile"
            onClick={fermerSansPerdre}
            aria-hidden="true"
          />
          <div ref={fenetre} className="modale modale-large" role="dialog" aria-modal="true" aria-labelledby="titre-oeuvre">
            <div className="modale-entete">
              <h2 id="titre-oeuvre" className="panneau-titre" style={{ margin: 0 }}>
                {edition ? edition.titre : 'Nouvel article'}
              </h2>
              <Button variante="discret" taille="sm" onClick={fermer} iconeAvant={<X size={18} />} aria-label="Fermer" />
            </div>

            <form onSubmit={enregistrer} className="modale-formulaire">
              <Champ
                label="Titre"
                value={formulaire.titre}
                onChange={(e) => setFormulaire({ ...formulaire, titre: e.target.value })}
                maxLength={160}
                required
              />
              <Champ
                label="Artiste"
                value={formulaire.artiste}
                onChange={(e) => setFormulaire({ ...formulaire, artiste: e.target.value })}
                maxLength={120}
                required
              />
              <ChampSelection
                label="Catégorie"
                value={formulaire.categorie}
                onChange={(e) => setFormulaire({ ...formulaire, categorie: e.target.value })}
                required
              >
                <option value="">Choisir…</option>
                {CATEGORIES.map((c) => <option key={c.cle} value={c.cle}>{c.nom}</option>)}
              </ChampSelection>

              <Champ
                label="Prix en FCFA"
                type="number"
                min={1}
                value={formulaire.prix}
                onChange={(e) => setFormulaire({ ...formulaire, prix: e.target.value })}
                required
              />

              <Champ
                label="Stock"
                type="number"
                min={0}
                aide={tailles.length ? 'La somme des tailles ci-dessous.' : '1 pour une pièce unique. Commander en retire un exemplaire.'}
                value={tailles.length ? String(stockTotal) : formulaire.stock}
                readOnly={tailles.length > 0}
                onChange={(e) => setFormulaire({ ...formulaire, stock: e.target.value })}
                required
              />
              <fieldset className="tailles">
                <legend className="champ-label">Tailles (facultatif)</legend>
                {tailles.map((x, i) => (
                  // La position fait la clé : le nom change pendant la saisie.
                  <div key={i} className="taille-ligne">
                    <Champ label="Taille" value={x.nom} onChange={(e) => majTaille(i, { nom: e.target.value })} maxLength={40} required />
                    <Champ label="En stock" type="number" min={0} value={x.stock} onChange={(e) => majTaille(i, { stock: Number(e.target.value) })} required />
                    <Button
                      type="button"
                      variante="discret"
                      taille="sm"
                      onClick={() => setFormulaire({ ...formulaire, tailles: tailles.filter((_, j) => j !== i) })}
                      iconeAvant={<Trash2 size={16} />}
                      aria-label={`Retirer la taille ${x.nom}`}
                    />
                  </div>
                ))}
                <Button
                  type="button"
                  variante="secondaire"
                  taille="sm"
                  iconeAvant={<Plus size={15} />}
                  onClick={() => setFormulaire({
                    ...formulaire,
                    tailles: [...tailles, { nom: TAILLES_USUELLES.find((n) => !tailles.some((x) => x.nom === n)) ?? '', stock: 1 }],
                  })}
                >
                  Ajouter une taille
                </Button>
              </fieldset>

              <Champ
                label="Technique"
                aide="Acrylique sur toile, bogolan, photographie…"
                value={formulaire.technique}
                onChange={(e) => setFormulaire({ ...formulaire, technique: e.target.value })}
                maxLength={120}
              />
              <Champ
                label="Dimensions"
                aide="80 × 120 cm"
                value={formulaire.dimensions}
                onChange={(e) => setFormulaire({ ...formulaire, dimensions: e.target.value })}
                maxLength={80}
              />
              <Champ
                label="Année"
                type="number"
                min={1800}
                value={formulaire.annee}
                onChange={(e) => setFormulaire({ ...formulaire, annee: e.target.value })}
              />
              <ChampZoneTexte
                label="Description"
                rows={4}
                value={formulaire.description}
                onChange={(e) => setFormulaire({ ...formulaire, description: e.target.value })}
                maxLength={4000}
              />
              <ChampSelection
                label="Statut"
                aide={
                  edition?.statut === 'vendue'
                    ? 'Vendue : pour la remettre en vente, annulez la commande concernée.'
                    : 'Un brouillon n\'apparaît nulle part.'
                }
                value={formulaire.statut}
                onChange={(e) => setFormulaire({ ...formulaire, statut: e.target.value as StatutOeuvre })}
              >
                <option value="brouillon">Brouillon</option>
                <option value="publiee">En vente</option>
                {edition?.statut === 'vendue' && <option value="vendue">Vendu</option>}
              </ChampSelection>

              <label className={`choix${formulaire.vedette ? ' est-actif' : ''}`}>
                <input
                  type="checkbox"
                  checked={formulaire.vedette}
                  onChange={(e) => setFormulaire({ ...formulaire, vedette: e.target.checked })}
                />
                <span>
                  <span className="choix-titre">Coup de cœur</span>
                  <span className="choix-aide">Remonte l'article en tête de la vitrine.</span>
                </span>
              </label>

              <div className="modale-actions">
                {edition && (
                  <Button
                    variante="discret"
                    onClick={() => supprimer(edition)}
                    iconeAvant={<Trash2 size={15} />}
                    disabled={envoi}
                  >
                    Supprimer
                  </Button>
                )}
                <Button variante="secondaire" onClick={fermer} disabled={envoi}>Fermer</Button>
                <Button type="submit" variante="primaire" chargement={envoi}>
                  {edition ? 'Enregistrer' : 'Créer'}
                </Button>
              </div>
            </form>

            {/* Les photos ne s'attachent qu'à un article existante : il faut un
                identifiant pour les téléverser. */}
            {edition && (
              <div className="modale-photos">
                <h3 className="panneau-titre">Photos</h3>
                <TeleverseurPhotos
                  photos={edition.photos ?? []}
                  cheminAjout={`/admin/oeuvres/${edition.id}/photos`}
                  cheminSuppression={(photoId) => `/admin/oeuvres/${edition.id}/photos/${photoId}`}
                  onChange={reessayer}
                />
              </div>
            )}
          </div>
        </>
      )}
    </div>
  )
}
