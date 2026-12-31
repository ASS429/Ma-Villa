import { Link, Navigate, useNavigate } from 'react-router-dom'
import { ArrowLeft, ImageOff, Trash2 } from 'lucide-react'
import { useConfig } from '../../context/ConfigContext'
import { changerQuantite, retirerDuPanier, useLignes, usePanier } from '../../lib/panier'
import { fcfa } from '../../lib/format'
import { petitesTailles } from '../../lib/photo'
import ChargementPage from '../../components/ChargementPage'
import Seo from '../../components/Seo'
import Navbar from '../../components/Navbar'
import Button, { ButtonLink } from '../../components/ui/Button'
import { useLangue } from '../../i18n/langue'
import { TEXTES_BOUTIQUE } from '../../i18n/boutique'

/** Ce qu'on a réuni avant de commander. Une seule livraison pour le tout. */
export default function Panier() {
  const { boutique, chargee } = useConfig()
  const { langue, lien } = useLangue()
  const t = TEXTES_BOUTIQUE[langue].panier
  const a = TEXTES_BOUTIQUE[langue].article
  const navigate = useNavigate()
  const panier = usePanier()
  const { lignes, chargement, erreur, reessayer, sousTotal } = useLignes(panier)

  if (!chargee) return <ChargementPage />
  if (!boutique.actif) return <Navigate to={lien('/')} replace />

  return (
    <>
      <Seo titre={t.titre} description={t.seoDescription} indexable={false} />
      <Navbar />

      <div className="achat">
        <Link to={lien('/boutique/')} className="oeuvre-retour">
          <ArrowLeft size={16} aria-hidden="true" />
          {t.continuer}
        </Link>

        {panier.length === 0 ? (
          <div className="console-vide">
            <h1 className="panneau-titre">{t.vide}</h1>
            <ButtonLink to={lien('/boutique/')} variante="primaire" taille="sm">{t.voir}</ButtonLink>
          </div>
        ) : erreur ? (
          <div className="console-erreur" role="alert">
            {erreur}
            <Button variante="secondaire" taille="sm" onClick={reessayer}>{a.reessayer}</Button>
          </div>
        ) : chargement ? (
          <div className="skeleton" style={{ height: 260, borderRadius: 'var(--r-lg)' }} />
        ) : (
          <div className="achat-corps">
            <section className="panneau">
              <h1 className="panneau-titre">{t.titre}</h1>
              <ul className="panier-lignes">
                {lignes.map((l) => {
                  const nom = l.oeuvre?.titre ?? t.retire
                  return (
                    <li key={`${l.id}-${l.taille}`} className="panier-ligne">
                      {l.oeuvre?.photos?.[0] ? (
                        <img src={l.oeuvre.photos[0].url} {...petitesTailles(l.oeuvre.photos[0], '56px')} alt="" className="commande-vignette" loading="lazy" />
                      ) : (
                        <span className="commande-vignette carte-oeuvre-vide" aria-hidden="true"><ImageOff size={18} /></span>
                      )}
                      <div style={{ minWidth: 0 }}>
                        <Link to={lien(`/boutique/${l.id}/`)} className="tableau-fort">{nom}</Link>
                        {l.taille && <p className="tableau-second">{t.taille(l.taille)}</p>}
                        {l.oeuvre && <p className="tableau-second">{fcfa(l.oeuvre.prix)}</p>}
                      </div>
                      <button type="button" className="panier-retirer" onClick={() => retirerDuPanier(l.id, l.taille)} aria-label={t.retirer(nom)}>
                        <Trash2 size={18} aria-hidden="true" />
                      </button>

                      {l.disponible ? (
                        <div className="panier-ligne-bas">
                          <div className="compteur">
                            <button type="button" onClick={() => changerQuantite(l.id, l.taille, l.quantite - 1)} disabled={l.quantite <= 1} aria-label={a.unDeMoins}>−</button>
                            <span aria-live="polite">{l.quantite}</span>
                            <button type="button" onClick={() => changerQuantite(l.id, l.taille, l.quantite + 1)} disabled={l.quantite >= l.maximum} aria-label={a.unDePlus}>+</button>
                          </div>
                          <p className="commande-montant">{fcfa((l.oeuvre?.prix ?? 0) * l.quantite)}</p>
                        </div>
                      ) : (
                        <p className="champ-erreur panier-ligne-bas" role="alert">{t.indisponible}</p>
                      )}
                    </li>
                  )
                })}
              </ul>
            </section>

            <div className="achat-total">
              <dl>
                <div className="achat-total-ligne"><dt>{t.sousTotal}</dt><dd>{fcfa(sousTotal)}</dd></div>
              </dl>
              <Button variante="primaire" bloc disabled={lignes.some((l) => !l.disponible)} onClick={() => navigate(lien('/boutique/commander'))}>
                {t.commander}
              </Button>
              <p className="achat-note">{t.livraisonApres}</p>
            </div>
          </div>
        )}
      </div>
    </>
  )
}
