import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { Sparkles, X } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { sansChassis } from '../../lib/chassis'
import { retenirVoeu, voeuAFaire } from '../../lib/voeu'
import { cheminSansLangue, useLangue } from '../../i18n/langue'
import { TEXTES_DIVERS } from '../../i18n/divers'

/**
 * « Bonne année 2027 », une fois par appareil, sur la première page ouverte.
 *
 * Non modale et sans voile : on arrive pour voir un logement, pas pour fermer
 * une fenêtre. Elle repart seule à la fin de son animation. Absente du paiement,
 * de la commande et de la console (`sansChassis`).
 */
export default function VoeuNouvelAn() {
  const { pathname } = useLocation()
  const { user } = useAuth()
  const t = TEXTES_DIVERS[useLangue().langue].voeu
  const [du, setDu] = useState(voeuAFaire)
  const visible = du && !sansChassis(cheminSansLangue(pathname))

  useEffect(() => { if (visible) retenirVoeu() }, [visible])

  if (!visible) return null

  return (
    <aside
      className="voeu"
      aria-labelledby="voeu-titre"
      // Les étincelles finissent avant la carte, et leur fin remonte jusqu'ici.
      onAnimationEnd={(e) => { if (e.animationName === 'voeu-passe') setDu(false) }}
    >
      <Sparkles className="voeu-icone" size={24} aria-hidden="true" />
      <div className="voeu-texte">
        <p id="voeu-titre" className="voeu-titre">{t.titre(user?.name?.split(' ')[0])}</p>
        <p className="voeu-detail">{t.texte}</p>
      </div>
      <button type="button" className="voeu-fermer" onClick={() => setDu(false)} aria-label={t.fermer}>
        <X size={18} aria-hidden="true" />
      </button>
    </aside>
  )
}
