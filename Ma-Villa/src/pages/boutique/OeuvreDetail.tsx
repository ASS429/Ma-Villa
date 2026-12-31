import { useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, ImageOff, ShieldCheck, Truck, Wallet } from 'lucide-react'
import api from '../../services/api'
import { useAuth } from '../../context/AuthContext'
import { useConfig } from '../../context/ConfigContext'
import { useToast } from '../../context/ToastContext'
import { useRequete } from '../../lib/useRequete'
import { fcfa } from '../../lib/format'
import { petitesTailles } from '../../lib/photo'
import { QUANTITE_MAX } from '../../lib/commande'
import { ajouterAuPanier, nombreAuPanier, usePanier } from '../../lib/panier'
import type { Oeuvre } from '../../types'
import ChargementPage from '../../components/ChargementPage'
import Seo from '../../components/Seo'
import Navbar from '../../components/Navbar'
import { TitreBascule } from '../../components/Effets'
import Footer from '../../components/Footer'
import Button, { ButtonLink } from '../../components/ui/Button'
import Badge from '../../components/ui/Badge'
import { useLangue } from '../../i18n/langue'
import { TEXTES_BOUTIQUE } from '../../i18n/boutique'

export default function OeuvreDetail() {
  const { id } = useParams<{ id: string }>()
  const { user } = useAuth()
  const { boutique, chargee, paiement } = useConfig()
  const { langue, lien } = useLangue()
  const t = TEXTES_BOUTIQUE[langue].article
  // Même règle que la vitrine : seuls les moyens ouverts sont annoncés.
  const moyens = paiement.actif
    ? t.moyensEnLigne(boutique.livraison, paiement.moyens.some((m) => m.cle === 'carte'))
    : boutique.livraison ? t.moyensLivraison : t.moyensBientot
  const navigate = useNavigate()
  const toast = useToast()
  const panier = usePanier()
  const [imageActive, setImageActive] = useState(0)
  const [taille, setTaille] = useState('')
  const [voulus, setVoulus] = useState(1)

  const { donnees: oeuvre, chargement, erreur, reessayer } = useRequete<Oeuvre>(
    async (signal) => (await api.get(`/oeuvres/${id}`, { signal })).data,
    `oeuvre-${id}`,
    { messageErreurParDefaut: t.introuvable }
  )

  // On attend de **savoir** avant de trancher : au premier rendu la
  // configuration n'est pas encore arrivée, et rediriger à ce moment-là
  // renvoyait à l'accueil alors que la boutique était ouverte.
  if (!chargee) return <ChargementPage />
  // Fermée, elle n'existe pas : ni page, ni URL à garder en mémoire.
  if (!boutique.actif) return <Navigate to={lien('/')} replace />

  const photos = oeuvre?.photos ?? []
  const photo = photos[imageActive] ?? photos[0]
  const vendue = oeuvre?.statut === 'vendue'

  const tailles = oeuvre?.tailles ?? []
  const reste = tailles.length ? tailles.find((x) => x.nom === taille)?.stock ?? 1 : oeuvre?.stock ?? 1
  const maximum = Math.min(QUANTITE_MAX, Math.max(1, reste))
  // Changer de taille peut en laisser moins que le nombre déjà choisi.
  const quantite = Math.min(voulus, maximum)
  const toutAuPanier = nombreAuPanier(panier, Number(id), taille || null) >= maximum
  // Sans compte, on ne règle qu'à la livraison : si elle est fermée, il en faut un.
  const compteRequis = !user && !boutique.livraison

  const commander = () => {
    const choix = new URLSearchParams({ ...(taille && { taille }), quantite: String(quantite) })
    const chemin = lien(`/boutique/${id}/commander?${choix}`)
    navigate(compteRequis ? `${lien('/login')}?retour=${encodeURIComponent(chemin)}` : chemin)
  }

  // Les frais les plus bas, pour annoncer « à partir de » sans mentir.
  const fraisMini = Math.min(...Object.values(boutique.zones).map((z) => z.frais), 0)

  return (
    <>
      <Seo
        titre={oeuvre ? `${oeuvre.titre} — ${oeuvre.artiste}` : t.seoArticle}
        description={
          oeuvre
            ? `${t.seoPar(oeuvre.titre, oeuvre.artiste)} ${[oeuvre.technique, oeuvre.dimensions].filter(Boolean).join(', ')}. ${fcfa(oeuvre.prix)}.`
            : t.seoDefaut
        }
        image={photos[0]?.url}
        chemin={lien(`/boutique/${id}/`)}
      />
      <Navbar />

      <div className="oeuvre">
        <Link to={lien('/boutique/')} className="oeuvre-retour">
          <ArrowLeft size={16} aria-hidden="true" />
          {t.tous}
        </Link>

        {erreur && !chargement && (
          <div className="console-erreur" role="alert">
            {erreur}
            <Button variante="secondaire" taille="sm" onClick={reessayer}>{t.reessayer}</Button>
          </div>
        )}

        {chargement ? (
          <div className="oeuvre-corps">
            <div className="skeleton" style={{ aspectRatio: '4 / 5', borderRadius: 'var(--r-lg)' }} />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="skeleton" style={{ height: 34, width: '70%', borderRadius: 8 }} />
              <div className="skeleton" style={{ height: 18, width: '40%', borderRadius: 6 }} />
              <div className="skeleton" style={{ height: 90, borderRadius: 8 }} />
            </div>
          </div>
        ) : oeuvre ? (
          <div className="oeuvre-corps">
            <div className="oeuvre-images">
              <div className={`oeuvre-image${vendue ? ' est-vendue' : ''}`}>
                {photo ? (
                  // La clé rejoue l'entrée à chaque vignette choisie : la photo se pose.
                  <img key={photo.url} className="oeuvre-photo" src={photo.url} {...petitesTailles(photo, '(min-width: 900px) 560px, 100vw', { entiere: true })} alt={photo.alt || `${oeuvre.titre}, ${oeuvre.artiste}`} />
                ) : (
                  <div className="carte-oeuvre-vide" aria-hidden="true"><ImageOff size={28} /></div>
                )}
              </div>

              {/* Les vignettes n'apparaissent que s'il y a de quoi choisir. */}
              {photos.length > 1 && (
                <div className="oeuvre-vignettes">
                  {photos.map((p, i) => (
                    <button
                      key={p.url}
                      type="button"
                      className={`oeuvre-vignette${i === imageActive ? ' est-active' : ''}`}
                      onClick={() => setImageActive(i)}
                      aria-label={t.voirPhoto(i + 1)}
                      aria-current={i === imageActive}
                    >
                      <img src={p.url} {...petitesTailles(p, '80px')} alt="" loading="lazy" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="oeuvre-fiche">
              {vendue && <Badge ton="neutre">{t.vendue}</Badge>}
              <TitreBascule as="h1" immediat avant={oeuvre.titre} className="oeuvre-titre" />
              <p className="oeuvre-artiste">{oeuvre.artiste}</p>

              {/* Le cartel, comme en galerie : ce qu'on lit sous un article. */}
              <dl className="oeuvre-cartel">
                {oeuvre.technique && (
                  <div><dt>{t.technique}</dt><dd>{oeuvre.technique}</dd></div>
                )}
                {oeuvre.dimensions && (
                  <div><dt>{t.dimensions}</dt><dd>{oeuvre.dimensions}</dd></div>
                )}
                {oeuvre.annee && (
                  <div><dt>{t.annee}</dt><dd>{oeuvre.annee}</dd></div>
                )}
                {/* La disponibilité se lit dans le cartel, pas dans un bandeau :
                    pour un article fait main, la quantité fait partie de sa
                    description au même titre que ses dimensions. */}
                {!vendue && (
                  <div>
                    <dt>{t.disponibilite}</dt>
                    <dd>
                      {oeuvre.stock === 1
                        ? t.pieceUnique
                        : t.exemplaires(oeuvre.stock)}
                    </dd>
                  </div>
                )}
              </dl>

              {oeuvre.description && <p className="oeuvre-description">{oeuvre.description}</p>}

              <div className="oeuvre-achat">
                <p className="oeuvre-prix">{fcfa(oeuvre.prix)}</p>
                <p className="oeuvre-prix-note">
                  {fraisMini === 0
                    ? t.livraisonRetrait
                    : t.livraisonEnSus}
                </p>

                {vendue ? (
                  <p className="oeuvre-indisponible">
                    {oeuvre.stock === 0 && oeuvre.categorie === 'tableaux'
                      ? t.preneur
                      : t.epuise}
                  </p>
                ) : (
                  <div className="oeuvre-choix">
                    {tailles.length > 0 && (
                      <fieldset className="particuliere-groupe">
                        <legend className="champ-label">{t.taille}</legend>
                        <div className="particuliere-puces">
                          {tailles.map((x) => (
                            <label
                              key={x.nom}
                              className={`particuliere-puce${taille === x.nom ? ' est-choisie' : ''}${x.stock < 1 ? ' est-epuisee' : ''}`}
                            >
                              <input
                                type="radio"
                                name="taille"
                                value={x.nom}
                                checked={taille === x.nom}
                                disabled={x.stock < 1}
                                onChange={() => setTaille(x.nom)}
                              />
                              {x.nom}
                              {x.stock < 1 && <span className="sr-only"> ({t.tailleEpuisee})</span>}
                            </label>
                          ))}
                        </div>
                      </fieldset>
                    )}

                    {oeuvre.stock > 1 && (
                      <div className="compteur">
                        <button type="button" onClick={() => setVoulus(quantite - 1)} disabled={quantite <= 1} aria-label={t.unDeMoins}>−</button>
                        <span aria-live="polite">{t.quantite(quantite)}</span>
                        <button type="button" onClick={() => setVoulus(quantite + 1)} disabled={quantite >= maximum} aria-label={t.unDePlus}>+</button>
                      </div>
                    )}

                    <Button variante="primaire" bloc disabled={tailles.length > 0 && !taille} onClick={commander}>
                      {compteRequis ? t.seConnecter : t.commander}
                    </Button>
                    <Button
                      variante="secondaire"
                      bloc
                      disabled={(tailles.length > 0 && !taille) || toutAuPanier}
                      onClick={() => { ajouterAuPanier(oeuvre.id, taille || null, quantite, maximum); toast.succes(t.ajoute) }}
                    >
                      {toutAuPanier ? t.dejaAuPanier : t.ajouter}
                    </Button>
                    {panier.length > 0 && (
                      <ButtonLink to={lien('/boutique/panier')} variante="discret" bloc>{t.voirPanier}</ButtonLink>
                    )}
                    {!user && <p className="oeuvre-prix-note">{compteRequis ? t.compte : t.sansCompte}</p>}
                  </div>
                )}
              </div>

              {/* Trois réponses aux trois questions qu'on se pose avant un
                  premier achat en ligne : est-ce unique, comment ça arrive,
                  comment je paie. */}
              <ul className="oeuvre-garanties">
                <li>
                  <ShieldCheck size={16} aria-hidden="true" />
                  {oeuvre.stock === 1
                    ? t.garantieUnique
                    : t.garantieMain}
                </li>
                <li><Truck size={16} aria-hidden="true" /> {t.garantieLivraison}</li>
                <li>
                  <Wallet size={16} aria-hidden="true" />
                  {moyens}
                </li>
              </ul>
            </div>
          </div>
        ) : null}
      </div>

      <Footer />
    </>
  )
}
