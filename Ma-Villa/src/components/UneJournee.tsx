import { useEffect, useRef } from 'react'
import { useLangue } from '../i18n/langue'
import { TEXTES_ACCUEIL } from '../i18n/accueil'
import { ButtonLink } from './ui/Button'
import matin720 from '../assets/journee/villa-matin-720.webp'
import matin1080 from '../assets/journee/villa-matin-1080.webp'
import midi720 from '../assets/journee/villa-midi-720.webp'
import midi1080 from '../assets/journee/villa-midi-1080.webp'
import soir720 from '../assets/journee/villa-soir-720.webp'
import soir1080 from '../assets/journee/villa-soir-1080.webp'
import nuit720 from '../assets/journee/villa-nuit-720.webp'
import nuit1080 from '../assets/journee/villa-nuit-1080.webp'

const SCENES = [
  ['matin', matin720, matin1080],
  ['midi', midi720, midi1080],
  ['soir', soir720, soir1080],
  ['nuit', nuit720, nuit1080],
] as const

/**
 * « Une journée au Sénégal » — 16 décembre 2026.
 *
 * Le nom dit le temps qui passe, et c'est ce que PasseTemps loue : la
 * demi-journée, la journée, la nuit. La section le raconte au défilement :
 * une villa modélisée dans Blender (`illustrations/villa.py`), rendue à quatre
 * heures du jour, se fond d'une heure dans l'autre pendant que le ciel tourne
 * et que le soleil suit son arc (`profondeur.css` § 11).
 *
 * La progression est mesurée ici et non par `animation-timeline` : Safari
 * d'iOS 18 et d'avant, Firefox et les vieux Samsung ne le connaissent pas,
 * et la scène y restait figée au matin (signalé au téléphone le 16 déc.).
 * Une variable `--p` (0 → 1) suffit : le CSS en tire le moment de chaque
 * animation, mêmes images clés pour tous les navigateurs.
 *
 * Aucun effet ne porte d'information : en mouvement réduit, la scène reste
 * au matin et les quatre moments se lisent tels quels.
 */
export default function UneJournee() {
  const { langue, lien } = useLangue()
  const t = TEXTES_ACCUEIL[langue].journee
  const recit = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = recit.current
    if (!el) return
    let image = 0
    let avant = ''
    const mesurer = () => {
      image = 0
      const r = el.getBoundingClientRect()
      // 0 quand le haut du récit touche le haut de l'écran, 1 quand son bas touche le bas
      const p = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - innerHeight))).toFixed(4)
      if (p !== avant) el.style.setProperty('--p', (avant = p))
    }
    const demander = () => { if (!image) image = requestAnimationFrame(mesurer) }
    mesurer()
    addEventListener('scroll', demander, { passive: true })
    addEventListener('resize', demander)
    return () => {
      removeEventListener('scroll', demander)
      removeEventListener('resize', demander)
      cancelAnimationFrame(image)
    }
  }, [])

  return (
    <section className="journee" aria-labelledby="journee-titre">
      <div className="journee-tete px-6 md:px-12 lg:px-16">
        <p className="journee-eyebrow">{t.eyebrow}</p>
        <h2 id="journee-titre" className="journee-titre">
          {t.titreAvant}<em>{t.titreAccent}</em>{t.titreApres}
        </h2>
        <p className="journee-intro">{t.intro}</p>
      </div>

      <div ref={recit} className="journee-recit">
        <div className="journee-scene" aria-hidden="true">
          <div className="journee-ciel" />
          <div className="journee-astre"><span /></div>
          {SCENES.map(([moment, petite, grande]) => (
            <img
              key={moment}
              className={`journee-image journee-${moment}`}
              src={petite}
              srcSet={`${petite} 720w, ${grande} 1080w`}
              sizes="(min-width: 1024px) 36rem, 92vw"
              width={1080}
              height={831}
              alt=""
              loading="lazy"
              decoding="async"
            />
          ))}
        </div>

        <ol className="journee-moments">
          {t.moments.map((m, i) => (
            <li key={m.heure} className="journee-moment">
              <div className="journee-carte">
                <p className="journee-heure">{m.heure}</p>
                {m.formule && <p className="journee-formule">{m.formule}</p>}
                <h3 className="journee-moment-titre">{m.titre}</h3>
                <p className="journee-moment-texte">{m.texte}</p>
                {i === t.moments.length - 1 && (
                  <ButtonLink to={lien('/hebergements')} variante="primaire" taille="md" className="mt-6">{t.voir}</ButtonLink>
                )}
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}
