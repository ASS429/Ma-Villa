import { useState } from 'react'
import { Navigate, useNavigate, useParams, useSearchParams, Link } from 'react-router-dom'
import { ArrowLeft, CheckCircle2, Truck, CreditCard, HandCoins } from 'lucide-react'
import api from '../../services/api'
import { useAuth } from '../../context/AuthContext'
import { useConfig } from '../../context/ConfigContext'
import { useToast } from '../../context/ToastContext'
import { erreursParChamp, messageErreur } from '../../lib/erreurs'
import { fcfa } from '../../lib/format'
import { petitesTailles } from '../../lib/photo'
import { articleCommande, libelleLigne } from '../../lib/commande'
import { useLignes, usePanier, viderLePanier, type ArticlePanier } from '../../lib/panier'
import { lienWhatsApp } from '../../lib/contact'
import COORDONNEES from '../../coordonnees.json'
import type { Commande } from '../../types'
import BoutonWhatsApp from '../../components/BoutonWhatsApp'
import ChargementPage from '../../components/ChargementPage'
import Seo from '../../components/Seo'
import Navbar from '../../components/Navbar'
import Button from '../../components/ui/Button'
import { Champ, ChampZoneTexte } from '../../components/ui/Champ'
import { useLangue } from '../../i18n/langue'
import { TEXTES_BOUTIQUE } from '../../i18n/boutique'

/**
 * Tunnel de commande.
 *
 * Nu, comme le achat de paiement des réservations, et pour la même raison :
 * chaque milliseconde entre un montant et sa validation est un abandon. Pas de
 * pied de page, pas d'animation, un seul chemin.
 *
 * Le total est recalculé à l'écran à chaque changement de zone, mais **ce n'est
 * qu'un affichage** : le serveur refait le calcul, et c'est le sien qui compte.
 *
 * Deux entrées : `/boutique/12/commander?taille=M&quantite=2`, depuis une fiche
 * — le chemin d'une publicité, qui ne passe pas par le panier —, et
 * `/boutique/commander`, qui commande le panier. Sans compte, la confirmation
 * s'affiche ici : le suivi, lui, demande d'être connecté.
 */
export default function Commander() {
  const { id } = useParams<{ id: string }>()
  const { user } = useAuth()
  const { boutique, chargee, paiement } = useConfig()
  const toast = useToast()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const taille = params.get('taille')
  const panier = usePanier()
  const articles: ArticlePanier[] = id
    ? [{ id: Number(id), taille, quantite: Math.max(1, Math.trunc(Number(params.get('quantite'))) || 1) }]
    : panier
  const { lignes, chargement, erreur, reessayer, sousTotal } = useLignes(articles)
  const oeuvre = id ? lignes[0].oeuvre : null
  const { langue, lien } = useLangue()
  const t = TEXTES_BOUTIQUE[langue].commande
  const zonesEn = TEXTES_BOUTIQUE[langue].zones

  const [zone, setZone] = useState('')
  const [mode, setMode] = useState<'en_ligne' | 'livraison'>('en_ligne')
  const [destinataire, setDestinataire] = useState(user?.name ?? '')
  const [telephone, setTelephone] = useState(user?.phone ?? '')
  const [adresse, setAdresse] = useState('')
  const [ville, setVille] = useState('')
  const [note, setNote] = useState('')
  const [siteWeb, setSiteWeb] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const [erreurs, setErreurs] = useState<Record<string, string>>({})
  const [recue, setRecue] = useState<Commande | null>(null)

  // On attend de **savoir** avant de trancher : au premier rendu la
  // configuration n'est pas encore arrivée, et rediriger à ce moment-là
  // renvoyait à l'accueil alors que la boutique était ouverte.
  if (!chargee) return <ChargementPage />
  // Fermée, elle n'existe pas : ni page, ni URL à garder en mémoire.
  if (!boutique.actif) return <Navigate to={lien('/')} replace />
  const connexion = `${lien('/login')}?retour=${encodeURIComponent(lien(id ? `/boutique/${id}/commander?${params}` : '/boutique/commander'))}`
  // Sans compte, on ne règle qu'à la livraison.
  if (!user && !boutique.livraison) return <Navigate to={connexion} replace />
  // Une taille se choisit sur la fiche : un lien sans elle, ou vers une taille épuisée, y ramène.
  if (!recue && oeuvre?.tailles?.length && oeuvre.statut === 'publiee' && !lignes[0].disponible) {
    return <Navigate to={lien(`/boutique/${id}/`)} replace />
  }

  const zones = Object.entries(boutique.zones)
  const zoneChoisie = zone ? boutique.zones[zone] : null
  const frais = zoneChoisie?.frais ?? 0
  const total = sousTotal + frais

  /*
   * Chaque moyen suit sa propre bascule.
   *
   * Paiement en ligne fermé — le cas depuis le 14 septembre 2026, compte
   * PayDunya bloqué —, proposer « Payer maintenant » créait une commande
   * impossible à régler, et l'article quittait la vitrine pour rien. Le choix
   * de l'utilisateur est gardé, mais retombe sur ce qui existe vraiment.
   */
  const enLigne = paiement.actif && user !== null
  const choix: 'en_ligne' | 'livraison' | null =
    enLigne && mode === 'en_ligne' ? 'en_ligne'
      : boutique.livraison ? 'livraison'
        : enLigne ? 'en_ligne'
          : null

  const complet = choix && zone && destinataire.trim() && telephone.trim() && adresse.trim() && ville.trim()

  const commander = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!complet || envoi) return

    setEnvoi(true)
    setErreurs({})
    try {
      const { data } = await api.post('/commandes', {
        articles: lignes.map((l) => ({ oeuvre_id: l.id, taille: l.taille, quantite: l.quantite })),
        zone_livraison: zone,
        mode_paiement: choix,
        destinataire: destinataire.trim(),
        telephone: telephone.trim(),
        adresse: adresse.trim(),
        ville: ville.trim(),
        note: note.trim() || null,
        site_web: siteWeb,
      })

      // C'est la commande qui dit à qui elle est : une session expirée la
      // laisse sans compte, et sa page de suivi serait refusée.
      if (data.user_id) {
        toast.succes(t.enregistree)
        navigate(lien(`/boutique/commandes/${data.id}`), { replace: true })
      } else {
        setRecue(data)
        window.scrollTo(0, 0)
      }
      if (!id) viderLePanier()
    } catch (err) {
      const parChamp = erreursParChamp(err)
      setErreurs(parChamp)
      if (!parChamp.telephone) toast.erreur(messageErreur(err, t.echec))
      setEnvoi(false)
    }
  }

  // Vendue entre-temps : le dire ici plutôt que de laisser remplir un
  // formulaire qui sera refusé à l'envoi.
  const indisponible = !chargement && !erreur && !lignes.every((l) => l.disponible)

  return (
    <>
      <Seo titre={t.seoTitre} description={t.seoDescription} />
      <Navbar />

      <div className="achat">
        <Link to={lien(id ? `/boutique/${id}/` : '/boutique/panier')} className="oeuvre-retour">
          <ArrowLeft size={16} aria-hidden="true" />
          {id ? t.retour : t.retourPanier}
        </Link>

        {erreur && (
          <div className="console-erreur" role="alert">
            {erreur}
            <Button variante="secondaire" taille="sm" onClick={reessayer}>{t.reessayer}</Button>
          </div>
        )}

        {indisponible && !recue && (
          <div className="console-erreur" role="alert">
            {!id ? t.panierIncomplet : oeuvre ? t.vendu : t.introuvable}
          </div>
        )}

        {recue ? (
          <section className="panneau commande-recue" role="status">
            <h1 className="panneau-titre"><CheckCircle2 size={18} className="shrink-0" aria-hidden="true" /> <span>{t.recue} <span className="whitespace-nowrap">{recue.reference}</span></span></h1>
            <p className="tableau-fort">{articleCommande(recue)}</p>
            <p>{t.recueAide} <strong>{recue.telephone}</strong></p>
            <p>{t.recueRegler(fcfa(recue.montant_total))}</p>
            <p>{t.recueContact}</p>
            <BoutonWhatsApp href={lienWhatsApp(COORDONNEES.whatsapp, t.recueMessage(recue.reference ?? '', articleCommande(recue)))} className="w-full">
              {t.recueWhatsapp}
            </BoutonWhatsApp>
          </section>
        ) : articles.length === 0 ? (
          <p className="console-vide">{t.panierVide}</p>
        ) : chargement ? (
          <div className="skeleton" style={{ height: 320, borderRadius: 'var(--r-lg)' }} />
        ) : !erreur && !indisponible ? (
          <form className="achat-corps" onSubmit={commander}>
            <section className="panneau">
              <h1 className="panneau-titre">{t.votreCommande}</h1>

              {lignes.map((l) => l.oeuvre && (
                <div key={`${l.id}-${l.taille}`} className="commande-resume">
                  {l.oeuvre.photos?.[0] && (
                    <img src={l.oeuvre.photos[0].url} {...petitesTailles(l.oeuvre.photos[0], '56px')} alt="" className="commande-vignette" />
                  )}
                  <div style={{ minWidth: 0 }}>
                    <p className="tableau-fort">{libelleLigne({ titre: l.oeuvre.titre, taille: l.taille, quantite: l.quantite })}</p>
                    <p className="tableau-second">{l.oeuvre.artiste}</p>
                  </div>
                  <p className="commande-montant">{fcfa(l.oeuvre.prix * l.quantite)}</p>
                </div>
              ))}
            </section>

            <section className="panneau">
              <h2 className="panneau-titre"><Truck size={17} aria-hidden="true" /> {t.livraison}</h2>

              <fieldset className="choix-mode">
                <legend className="champ-label">{t.ouLivrer}</legend>
                {zones.map(([cle, z]) => (
                  <label key={cle} className={`choix${zone === cle ? ' est-actif' : ''}`}>
                    <input
                      type="radio"
                      name="zone"
                      value={cle}
                      checked={zone === cle}
                      onChange={() => setZone(cle)}
                    />
                    <span>
                      <span className="choix-titre">{zonesEn[cle]?.nom ?? z.nom} · {z.frais === 0 ? t.gratuit : fcfa(z.frais)}</span>
                      <span className="choix-aide">{zonesEn[cle]?.delai ?? z.delai}</span>
                    </span>
                  </label>
                ))}
              </fieldset>

              <div className="achat-champs">
                <Champ
                  label={t.destinataire}
                  value={destinataire}
                  onChange={(e) => setDestinataire(e.target.value)}
                  maxLength={120}
                  required
                />
                <Champ
                  label={t.telephone}
                  type="tel"
                  aide={t.telephoneAide}
                  erreur={erreurs.telephone}
                  value={telephone}
                  onChange={(e) => setTelephone(e.target.value)}
                  maxLength={30}
                  required
                />
                <Champ
                  label={t.ville}
                  value={ville}
                  onChange={(e) => setVille(e.target.value)}
                  maxLength={120}
                  required
                />
                <ChampZoneTexte
                  label={t.adresse}
                  aide={t.adresseAide}
                  rows={2}
                  value={adresse}
                  onChange={(e) => setAdresse(e.target.value)}
                  maxLength={500}
                  required
                />
                <ChampZoneTexte
                  label={t.precision}
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  maxLength={500}
                />
              </div>
            </section>

            <section className="panneau">
              <h2 className="panneau-titre">{t.reglement}</h2>

              <fieldset className="choix-mode">
                <legend className="sr-only">{t.commentPayer}</legend>
                {enLigne && (
                  <label className={`choix${choix === 'en_ligne' ? ' est-actif' : ''}`}>
                    <input
                      type="radio" name="mode" value="en_ligne"
                      checked={choix === 'en_ligne'} onChange={() => setMode('en_ligne')}
                    />
                    <span>
                      <span className="choix-titre">
                        <CreditCard size={14} aria-hidden="true" /> {t.payerMaintenant}
                      </span>
                      <span className="choix-aide">{t.payerMaintenantAide(paiement.moyens.some((m) => m.cle === 'carte'))}</span>
                    </span>
                  </label>
                )}

                {boutique.livraison && (
                  <label className={`choix${choix === 'livraison' ? ' est-actif' : ''}`}>
                    <input
                      type="radio" name="mode" value="livraison"
                      checked={choix === 'livraison'} onChange={() => setMode('livraison')}
                    />
                    <span>
                      <span className="choix-titre">
                        <HandCoins size={14} aria-hidden="true" /> {t.payerLivraison}
                      </span>
                      <span className="choix-aide">{t.payerLivraisonAide}</span>
                    </span>
                  </label>
                )}
              </fieldset>

              {/* Dire pourquoi il n'y a qu'un choix, sinon on le cherche. */}
              {!paiement.actif && boutique.livraison && (
                <p className="achat-note">
                  {t.enLigneIndisponible}
                </p>
              )}
              {paiement.actif && !user && (
                <p className="achat-note">
                  <Link to={connexion}>{t.enLigneCompte}</Link>
                </p>
              )}
              {choix === null && (
                <p className="achat-note">{t.aucunMoyen}</p>
              )}
            </section>

            {/* Le total est visible au moment de valider, jamais après : des
                frais découverts ensuite sont la première cause d'abandon. */}
            <div className="achat-total">
              <dl>
                <div><dt>{lignes.length > 1 ? t.articles : t.article}</dt><dd>{fcfa(sousTotal)}</dd></div>
                <div>
                  <dt>{t.livraison}</dt>
                  <dd>{zone ? (frais === 0 ? t.gratuite : fcfa(frais)) : '—'}</dd>
                </div>
                <div className="achat-total-ligne">
                  <dt>{t.total}</dt>
                  <dd>{zone ? fcfa(total) : '—'}</dd>
                </div>
              </dl>

              <Button
                type="submit"
                variante="primaire"
                bloc
                disabled={!complet || envoi}
                chargement={envoi}
              >
                {choix === 'en_ligne' ? t.validerPayer : t.valider}
              </Button>

              {!zone && <p className="achat-note">{t.choisirZone}</p>}
              <p className="achat-note">
                {t.accepterAvant} <Link to={lien('/conditions-vente/')}>{t.accepterLien}</Link>.
              </p>

              <div aria-hidden="true" style={{ position: 'absolute', left: '-10000px', width: 1, height: 1, overflow: 'hidden' }}>
                <label>
                  Site web
                  <input type="text" tabIndex={-1} autoComplete="off" value={siteWeb} onChange={(e) => setSiteWeb(e.target.value)} />
                </label>
              </div>
            </div>
          </form>
        ) : null}
      </div>
    </>
  )
}
