/**
 * Pré-rendu des métadonnées, après `vite build`.
 *
 * ── Le problème ──────────────────────────────────────────────────
 * L'application est une SPA : les métadonnées sont posées en JavaScript par
 * `components/Seo.tsx`. Un robot qui n'exécute pas de script ne voit donc que
 * le gabarit — et `/villas/27` servait, mot pour mot, le titre de l'accueil.
 * Toutes les fiches se ressemblaient.
 *
 * Ce n'est pas d'abord un problème Google : depuis 2019 Googlebot exécute le
 * JavaScript, avec retard et sans garantie. C'est un problème de **partage**.
 * WhatsApp, Facebook et LinkedIn ne lancent aucun script : ils lisent le HTML
 * livré, point. Sur ce marché où un lien se partage par WhatsApp, une villa
 * envoyée à un ami s'affichait sans nom, sans photo, sans prix.
 *
 * ── Pourquoi au build, et pas un rendu serveur ───────────────────
 * Le front est un site statique sur Render : aucun serveur ne tourne pour
 * intercepter une requête. Un rendu serveur imposerait de déplacer
 * l'hébergement. Le pré-rendu écrit un fichier par route, que l'hébergeur sert
 * avant d'appliquer sa règle de réécriture.
 *
 * Le coût de ce choix, assumé : une villa publiée après le build n'a ses
 * métadonnées qu'au déploiement suivant. Ce n'est **pas** un problème de
 * données — l'application charge toujours l'API au démarrage, et le visiteur
 * voit la villa. Seul l'aperçu de partage attend.
 *
 * ── Ce qui ne doit jamais arriver ────────────────────────────────
 * Que l'API endormie fasse échouer un déploiement. Railway s'endort entre deux
 * visites : si elle ne répond pas, on écrit les pages fixes, on prévient
 * bruyamment, et on laisse le plan de site précédent en place plutôt que de le
 * remplacer par un plan vide.
 */

import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { enSlug, lieuCourt, titreDuType, TYPES_EN } from './villes.mjs'

const RACINE = join(dirname(fileURLToPath(import.meta.url)), '..')

// Les comptes de PasseTemps (Instagram, TikTok…) : même fichier que le pied de page.
const RESEAUX = JSON.parse(readFileSync(join(RACINE, 'src', 'reseaux.json'), 'utf8'))
const COORDONNEES = JSON.parse(readFileSync(join(RACINE, 'src', 'coordonnees.json'), 'utf8'))
// `PRERENDU_DIST` : un dossier jetable, pour `tests/prerendu.test.ts`.
const DIST = process.env.PRERENDU_DIST || join(RACINE, 'dist')

/**
 * Ce script tourne dans node, pas dans Vite : `.env.production` ne lui
 * arrive pas tout seul. Sur Render les variables sont dans l'environnement
 * du processus et tout allait bien ; en local elles manquaient, et une même
 * commande produisait deux sites différents — canoniques, plan de site et
 * image de partage compris. Un pré-rendu qu'on ne peut pas reproduire hors
 * du serveur ne se vérifie jamais avant d'être en ligne. D'où cette lecture
 * du fichier, faite une fois pour toutes.
 */
const ENV_PRODUCTION = (() => {
  try {
    return readFileSync(join(RACINE, '.env.production'), 'utf8')
  } catch {
    return '' // Pas de fichier : chaque lecture retombera sur son défaut.
  }
})()

/**
 * L'environnement du processus d'abord, le fichier ensuite, la chaîne vide
 * en dernier ressort.
 *
 * Découpage ligne à ligne, et non une expression régulière assemblée autour
 * du nom : dans un littéral gabarit, une classe comme `\\s` réclame
 * **deux** antislashs, et l'écrire avec un seul la réduit à la lettre « s »
 * sans que rien ne proteste. Le repli sur le fichier aurait cessé de
 * fonctionner en silence, et le site se serait pré-rendu sur le mauvais
 * domaine.
 */
function variable(nom) {
  if (process.env[nom]) return process.env[nom]

  for (const ligne of ENV_PRODUCTION.split(/\r?\n/)) {
    const separateur = ligne.indexOf('=')
    if (separateur === -1) continue
    // Les lignes de commentaire ne peuvent pas passer : « # VITE_x » n'est
    // pas « VITE_x », la comparaison porte sur le nom entier.
    if (ligne.slice(0, separateur).trim() !== nom) continue

    return ligne.slice(separateur + 1).trim().replace(/^["']|["']$/g, '')
  }

  return ''
}

/**
 * Le domaine qui fait autorité. Le repli en dur reste l'hôte Render : il
 * sert toujours, et il vaut mieux qu'une adresse vide.
 */
function domaine() {
  return variable('VITE_SITE_URL') || 'https://mavilla-web.onrender.com'
}

const SITE = domaine().replace(/\/$/, '')

/**
 * Jeton de propriété Google Search Console, optionnel.
 *
 * La méthode recommandée reste l'enregistrement DNS TXT : elle couvre l'apex,
 * `www` et tout futur sous-domaine d'un coup, et ne demande aucun déploiement.
 * Cette balise est le repli quand la main sur le DNS manque — elle n'est posée
 * que si le jeton existe, sinon rien n'est écrit.
 */
const VERIFICATION_GOOGLE = variable('VITE_GOOGLE_VERIFICATION')

const API = (process.env.VITE_API_URL || 'https://ma-villa-production.up.railway.app/api').replace(/\/$/, '')

/** Le prix est en FCFA, sans décimales — convention du projet. */
const fcfa = (n) => `${Math.round(Number(n)).toLocaleString('fr-FR').replace(/\u202f|\u00a0/g, ' ')} FCFA`

const UNITE = {
  nuitee: 'nuitée', journee: 'journée', demi_journee: 'demi-journée', pass: 'pass',
}

const UNITE_EN = {
  nuitee: 'night', journee: 'day', demi_journee: 'half-day', pass: 'pass',
}

/**
 * Les noms et descriptions viennent des propriétaires : sans échappement, un
 * guillemet dans « Villa "Les Palmiers" » fermerait l'attribut et tout ce qui
 * suit passerait en HTML.
 *
 * Deux échappements distincts, parce que les contextes le sont. Dans un
 * attribut, guillemets et apostrophes doivent partir. Dans le contenu d'un
 * élément — un `<title>` — ils sont inoffensifs, et les échapper produit un
 * titre où les moteurs qui lisent la balise sans décoder affichent
 * « Conditions générales d&#39;utilisation ».
 */
const echapperAttribut = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;')

const echapperTexte = (s) =>
  String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** Coupe sur un mot entier : une description tronquée en plein mot se voit. */
function resumer(texte, max = 155) {
  const plat = String(texte ?? '').replace(/\s+/g, ' ').trim()
  if (plat.length <= max) return plat

  const coupe = plat.slice(0, max)
  return coupe.slice(0, coupe.lastIndexOf(' ')).replace(/[,;:.]$/, '') + '…'
}


/* ── Récupération des villas ──────────────────────────────────── */

async function toutesLesVillas(filtre = '') {
  const villas = []

  for (let page = 1; page <= 50; page++) {
    const reponse = await fetch(`${API}/villas?page=${page}${filtre}`, {
      headers: { Accept: 'application/json' },
      // Railway démarre à froid : mieux vaut attendre que renoncer trop tôt.
      signal: AbortSignal.timeout(30_000),
    })
    if (!reponse.ok) throw new Error(`HTTP ${reponse.status} sur /villas?page=${page}`)

    const corps = await reponse.json()
    const lot = Array.isArray(corps) ? corps : (corps.data ?? [])
    villas.push(...lot)

    const derniere = Array.isArray(corps) ? 1 : (corps.last_page ?? 1)
    if (page >= derniere) break
  }

  return villas
}

/**
 * Le catalogue de la boutique, ou `null` si la boutique est fermée.
 *
 * La distinction n'est pas cosmétique. `OeuvreController` répond **404** quand
 * `boutique.actif` vaut false, et son commentaire dit pourquoi : tant que le
 * métier n'est pas ouvert, ces adresses ne doivent pas exister du tout — un
 * 503 inviterait les moteurs à garder l'URL sous le coude.
 *
 * On respecte cette décision : boutique fermée, ni `/boutique` ni aucune fiche
 * n'entrent au plan de site. Toute autre erreur reste une panne d'API, et
 * remonte pour que le plan de site précédent soit conservé.
 */
/**
 * Ce qui est ouvert : les services aux voyageurs.
 *
 * Une page fermée n'est ni pré-rendue ni annoncée au plan de site : Google
 * garderait sinon une adresse qui renvoie à l'accueil. ⚠️ Le pré-rendu se
 * fait au déploiement du front : ouvrir un module sur Railway ne l'ajoute au
 * plan de site qu'au déploiement suivant — relancer Render après une ouverture.
 */
async function ouvertures() {
  const reponse = await fetch(`${API}/configuration`, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(30_000),
  })
  if (!reponse.ok) throw new Error(`HTTP ${reponse.status} sur /configuration`)

  const corps = await reponse.json()
  return {
    transport: Boolean(corps.services?.transport),
    restauration: Boolean(corps.services?.restauration),
    types: corps.categories ?? [],
  }
}

async function toutesLesOeuvres() {
  const oeuvres = []

  for (let page = 1; page <= 50; page++) {
    const reponse = await fetch(`${API}/oeuvres?page=${page}`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(30_000),
    })

    if (reponse.status === 404) return null
    if (!reponse.ok) throw new Error(`HTTP ${reponse.status} sur /oeuvres?page=${page}`)

    const corps = await reponse.json()
    const lot = Array.isArray(corps) ? corps : (corps.data ?? [])
    oeuvres.push(...lot)

    const derniere = Array.isArray(corps) ? 1 : (corps.last_page ?? 1)
    if (page >= derniere) break
  }

  return oeuvres
}

/* ── Fabrique d'une page ──────────────────────────────────────── */

function pageVilla(villa) {
  const ville = villa.ville ?? ''
  // Le quartier d'abord : c'est ce que le visiteur tape (« chambre à louer
  // malika plage »), et c'est ce qui manquait aux titres jusqu'au 11 décembre
  // 2026. Le titre rendu par l'application doit dire la même chose — voir
  // `VillaDetail.tsx`, qui emploie `lieu()` de `src/lib/lieu.ts`.
  const ou = lieuCourt(villa.quartier, villa.ville)
  const titre = `${villa.nom}${ou ? ` — ${ou}` : ''} — PasseTemps`

  const prix = villa.prix_min != null
    ? `À partir de ${fcfa(villa.prix_min)}${villa.prix_min_unite ? ` / ${UNITE[villa.prix_min_unite] ?? villa.prix_min_unite}` : ''}. `
    : ''

  const description = resumer((ou ? `${ou}. ` : '') + prix + (villa.description || `Location à ${ville}, au Sénégal.`))
  const photo = villa.photos?.[0]?.url

  // schema.org : `Product` avec une offre, parce que c'est le type que les
  // moteurs exploitent réellement pour afficher un prix et une note. La note
  // n'est jointe que s'il existe de vrais avis — inventer un `aggregateRating`
  // sur zéro avis est exactement ce que les moteurs sanctionnent.
  const note = Number(villa.note_moyenne)
  const nbAvis = Number(villa.avis_count ?? 0)

  const donnees = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: villa.nom,
    description: resumer(villa.description || titre, 300),
    ...(photo ? { image: photo } : {}),
    ...(ville ? { areaServed: { '@type': 'Place', name: ville } } : {}),
    ...(villa.prix_min != null ? {
      offers: {
        '@type': 'Offer',
        price: String(Math.round(Number(villa.prix_min))),
        priceCurrency: 'XOF',
        availability: 'https://schema.org/InStock',
        url: `${SITE}/hebergements/${villa.id}/`,
      },
    } : {}),
    ...(nbAvis > 0 && note > 0 ? {
      aggregateRating: {
        '@type': 'AggregateRating',
        ratingValue: note.toFixed(1),
        reviewCount: nbAvis,
        bestRating: '5',
      },
    } : {}),
  }

  return {
    chemin: `hebergements/${villa.id}`,
    titre,
    description,
    image: photo,
    donnees,
    // Pour le corps lisible sans JavaScript et pour `lastmod`.
    nom: villa.nom,
    // Le quartier aussi dans le corps et dans le texte des liens : c'est le
    // seul endroit où un moteur le lit avant d'exécuter le JavaScript.
    libelle: ou ? `${villa.nom} — ${ou}` : villa.nom,
    lieu: ou || ville,
    // Le point final appartient à la description, pas à un élément de liste.
    prix: prix.trim().replace(/\.$/, ''),
    prixNombre: villa.prix_min != null ? Number(villa.prix_min) : null,
    texte: villa.description,
    maj: villa.updated_at ?? villa.created_at,
  }
}

/**
 * Une fiche d'œuvre. Même défaut que les villas avant le 19 août : `/boutique/12`
 * partagé sur WhatsApp s'affichait sans titre, sans photo et sans prix.
 */
function pageOeuvre(oeuvre) {
  const titre = `${oeuvre.titre}${oeuvre.artiste ? ` — ${oeuvre.artiste}` : ''} — PasseTemps`

  // Un article vendu reste visible — c'est la preuve que la galerie vend — mais
  // il ne doit pas être annoncé disponible.
  const achetable = oeuvre.statut === 'publiee' && Number(oeuvre.stock ?? 0) > 0

  const detail = [oeuvre.technique, oeuvre.dimensions, oeuvre.annee].filter(Boolean).join(', ')
  const description = resumer(
    `${fcfa(oeuvre.prix)}. ${detail ? detail + '. ' : ''}${oeuvre.description || ''}`.trim()
  )

  const photo = oeuvre.photos?.[0]?.url

  const donnees = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: oeuvre.titre,
    description: resumer(oeuvre.description || titre, 300),
    ...(photo ? { image: photo } : {}),
    /*
     | ⚠️ `Brand`, et non `Person`.
     |
     | L'artisan **est** une personne, et c'est ce que disait ce champ. Mais
     | `brand` ne l'accepte pas : Google n'y documente que `Brand`, et a signalé
     | le 23 octobre 2026 « Type d'objet non valide pour le champ brand » sur
     | les fiches de la boutique. Non bloquant — la page restait affichable —
     | mais la fiche de marchand perdait sa marque.
     |
     | Vérifié dans la documentation Google (extrait produit et fiche de
     | marchand) : les deux exemples écrivent `{"@type": "Brand"}`, et ni
     | `Person` ni `Organization` n'y figurent pour cette propriété.
     */
    ...(oeuvre.artiste ? { brand: { '@type': 'Brand', name: oeuvre.artiste } } : {}),
    ...(oeuvre.categorie ? { category: oeuvre.categorie } : {}),
    offers: {
      '@type': 'Offer',
      price: String(Math.round(Number(oeuvre.prix))),
      priceCurrency: 'XOF',
      availability: achetable
        ? 'https://schema.org/InStock'
        : 'https://schema.org/OutOfStock',
      url: `${SITE}/boutique/${oeuvre.id}/`,
    },
  }

  return {
    chemin: `boutique/${oeuvre.id}`,
    titre,
    description,
    image: photo,
    donnees,
    nom: oeuvre.titre,
    lieu: oeuvre.artiste ?? '',
    prix: `${fcfa(oeuvre.prix)}${achetable ? '' : ' — vendu'}`,
    texte: oeuvre.description,
    maj: oeuvre.updated_at ?? oeuvre.created_at,
  }
}

/* ── Les jumelles anglaises ───────────────────────────────────── */

/**
 * Chaque page publique a une jumelle à `/en/…`, dans la même structure.
 *
 * Ce qu'ont écrit les propriétaires — nom, description — reste dans leur
 * langue : seuls changent les mots de l'interface autour, le titre de la
 * collection et la description générée. Les pages légales n'en ont pas : leur
 * texte n'existe qu'en français, et une jumelle annoncerait une traduction
 * qui n'existe pas.
 */
const enAnglais = (chemin) => (chemin ? `en/${chemin}` : 'en')

function jumelleVilla(villa, fr) {
  const ville = villa.ville ?? ''
  const ou = lieuCourt(villa.quartier, villa.ville)
  const prix = villa.prix_min != null
    ? `From ${fcfa(villa.prix_min)}${villa.prix_min_unite ? ` / ${UNITE_EN[villa.prix_min_unite] ?? villa.prix_min_unite}` : ''}. `
    : ''

  return {
    ...fr,
    langue: 'en',
    chemin: enAnglais(fr.chemin),
    jumelle: fr.chemin,
    description: resumer((ou ? `${ou}. ` : '') + prix + (villa.description || `To rent in ${ville}, Senegal.`)),
    prix: prix.trim().replace(/\.$/, ''),
    donnees: fr.donnees.offers
      ? { ...fr.donnees, offers: { ...fr.donnees.offers, url: `${SITE}/${enAnglais(fr.chemin)}/` } }
      : fr.donnees,
  }
}

function jumelleOeuvre(oeuvre, fr) {
  const achetable = oeuvre.statut === 'publiee' && Number(oeuvre.stock ?? 0) > 0
  return {
    ...fr,
    langue: 'en',
    chemin: enAnglais(fr.chemin),
    jumelle: fr.chemin,
    prix: `${fcfa(oeuvre.prix)}${achetable ? '' : ' — sold'}`,
    donnees: { ...fr.donnees, offers: { ...fr.donnees.offers, url: `${SITE}/${enAnglais(fr.chemin)}/` } },
  }
}

function jumelleDestination(ville, fichesEn, fr) {
  const plancher = fichesEn.map((f) => f.prixNombre).filter((x) => x != null).sort((a, b) => a - b)[0]
  const n = fichesEn.length
  const description = resumer(
    `${n} place${n > 1 ? 's' : ''} to rent in ${ville}`
    + `${plancher != null ? `, from ${fcfa(plancher)}` : ''}`
    + ' — villas, residences, apartments and rooms, prices shown in FCFA.',
  )
  return {
    ...fr,
    langue: 'en',
    chemin: enAnglais(fr.chemin),
    jumelle: fr.chemin,
    // Jumeau de `destination.titre` de `src/i18n/recherche.ts`.
    titre: `Furnished places to rent in ${ville} — PasseTemps`,
    description,
    nom: `Places to stay in ${ville}`,
    libelle: `${ville} — ${n} place${n > 1 ? 's' : ''}`,
    fiches: fichesEn,
    donnees: { ...fr.donnees, name: `Places to stay in ${ville}`, description, inLanguage: 'en' },
  }
}

/** Les pages fixes en anglais, par chemin français. Les légales n'y sont pas. */
const FIXES_EN = {
  '': {
    titre: 'Furnished rooms and studios to rent in Senegal — PasseTemps',
    description: 'Furnished rooms, studios, apartments and villas to rent in Senegal — Dakar, Thiès, Saly, '
      + 'Ngaparou. Prices shown in FCFA, by the night or by the day.',
  },
  hebergements: {
    titre: 'Furnished places to rent in Dakar, Thiès and Saly — PasseTemps',
    description: 'Furnished rooms, studios, apartments and villas to rent in Senegal — Dakar, Thiès, Saly, '
      + 'Ngaparou. Filter by town, dates, budget and type of place.',
  },
  boutique: {
    titre: 'Shop — Senegalese crafts and makers — PasseTemps',
    description: 'Clothing, basketry and crafts by Senegalese makers. Delivery in Dakar and every region.',
  },
  transport: {
    titre: 'Transport in Senegal: AIBD airport transfer and private driver — PasseTemps',
    description: 'AIBD airport transfers, city-to-city rides and car hire in Dakar, Thiès, Saly and on the Petite Côte. '
      + 'Price confirmed on WhatsApp.',
  },
  restauration: {
    titre: 'Meals in Senegal: breakfast, packed meals and restaurants — PasseTemps',
    description: 'Breakfast served at your accommodation, packed meals and tables at partner restaurants in Dakar '
      + 'and on the Petite Côte. Price confirmed on WhatsApp.',
  },
}

function jumelleFixe(fr) {
  const en = FIXES_EN[fr.chemin]
  if (!en) return null
  return {
    ...fr,
    ...en,
    texte: en.texte,
    langue: 'en',
    chemin: enAnglais(fr.chemin),
    jumelle: fr.chemin,
    donnees: fr.donnees ? { ...fr.donnees, inLanguage: 'en' } : undefined,
  }
}

/* ── Une page par destination ─────────────────────────────────── */

/**
 * « location villa Saly » est ce que les gens tapent, et `?ville=Saly` ne se
 * pré-rend pas : l'hébergement est statique, un fichier par chemin. Chaque
 * ville qui a au moins une annonce reçoit donc son adresse à elle.
 *
 * Les villes sont prises **sur les annonces publiées**, jamais sur la liste de
 * référence : une page de destination vide n'a rien à faire dans Google.
 */
function pageDestination(ville, fiches) {
  const plancher = fiches
    .map((f) => f.prixNombre)
    .filter((p) => p != null)
    .sort((a, b) => a - b)[0]

  // Jumeau de `destination.titre` de `src/i18n/recherche.ts` : les mots de la
  // demande, pas ceux du catalogue.
  const titre = `Hébergements meublés à louer à ${ville} — PasseTemps`
  const description = resumer(
    `${fiches.length} hébergement${fiches.length > 1 ? 's' : ''} à louer à ${ville}`
    + `${plancher != null ? `, à partir de ${fcfa(plancher)}` : ''}`
    + ' — villas, résidences, appartements et chambres, tarifs affichés en FCFA.',
  )

  return {
    chemin: `destinations/${enSlug(ville)}`,
    titre,
    description,
    image: fiches.find((f) => f.image)?.image,
    nom: `Hébergements à ${ville}`,
    // Dans une liste, le titre de la page se répéterait quatre fois : ce qui
    // distingue une destination d'une autre, c'est la ville et son volume.
    libelle: `${ville} — ${fiches.length} hébergement${fiches.length > 1 ? 's' : ''}`,
    fiches,
    donnees: {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: `Hébergements à ${ville}`,
      description,
      about: {
        '@type': 'Place',
        name: ville,
        address: { '@type': 'PostalAddress', addressLocality: ville, addressCountry: 'SN' },
      },
    },
  }
}

/* ── Une page par type dans une ville ─────────────────────────── */

/** Jumeau de `TYPE_MINIMUM` de `src/lib/destinations.ts` : en dessous, la page serait trop maigre. */
const TYPE_MINIMUM = 3

/** « Studios meublés à louer à Thiès », à `/destinations/thies/studios/`. */
function pageType(type, ville, fiches, langue) {
  const en = langue === 'en'
  const pluriel = en ? (TYPES_EN[type.cle] ?? type.nom_pluriel) : type.nom_pluriel
  const titre = titreDuType(type.cle, pluriel, ville, langue)
  const plancher = fiches.map((f) => f.prixNombre).filter((p) => p != null).sort((a, b) => a - b)[0]
  const n = fiches.length
  // Jumeau de `destination.descriptionType` de `src/i18n/recherche.ts`.
  const description = en
    ? `${titre}: ${n} listings${plancher != null ? `, from ${fcfa(plancher)}` : ''}. Photos, prices in FCFA and a free quote.`
    : `${titre} : ${n} annonces${plancher != null ? `, à partir de ${fcfa(plancher)}` : ''}. Photos, tarifs en FCFA et devis gratuit.`
  const chemin = `destinations/${enSlug(ville)}/${enSlug(type.nom_pluriel)}`

  return {
    langue,
    chemin: en ? enAnglais(chemin) : chemin,
    jumelle: en ? chemin : enAnglais(chemin),
    titre: `${titre} — PasseTemps`,
    description,
    image: fiches.find((f) => f.image)?.image,
    nom: titre,
    libelle: en ? `${pluriel} in ${ville} — ${n}` : `${pluriel} à ${ville} — ${n}`,
    fiches,
    donnees: {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: titre,
      description,
      ...(en ? { inLanguage: 'en' } : {}),
      about: { '@type': 'Place', name: ville, address: { '@type': 'PostalAddress', addressLocality: ville, addressCountry: 'SN' } },
    },
  }
}

const PAGES_FIXES = [
  {
    chemin: '',
    // ⚠️ Jumeau de `seo.titre` et `seo.description` de `src/i18n/accueil.ts` :
    // l'application réécrit ces deux balises au rendu, et c'est sa version que
    // Google retient. Mbour n'a plus d'annonce ; Thiès est notre première page.
    titre: 'Chambres et studios meublés à louer au Sénégal — PasseTemps',
    description: 'Chambres, studios, appartements et villas meublés à louer au Sénégal — Dakar, Thiès, '
      + 'Saly, Ngaparou. Tarifs affichés en FCFA, à la nuitée comme à la journée.',
    donnees: {
      '@context': 'https://schema.org',
      '@graph': [
        // Pas de `potentialAction` : Google a retiré la boîte de recherche de
        // liens de site le 21 novembre 2024 et archivé la documentation. Le
        // balisage ne rapportait plus rien, et il laissait une trace — Google
        // avait indexé `/hebergements?ville={search_term_string}`, le gabarit
        // littéral, vu une fois dans les résultats en novembre 2026. Le
        // `WebSite` reste : c'est lui qui porte le nom du site.
        {
          '@type': 'WebSite',
          name: 'PasseTemps',
          url: SITE,
          inLanguage: 'fr',
        },
        // Les comptes de PasseTemps : c'est par `sameAs` que Google relie le
        // site à ses profils. Le groupe WhatsApp n'est pas un profil.
        {
          '@type': 'Organization',
          name: 'PasseTemps',
          url: SITE,
          logo: `${SITE}/logo.png`,
          legalName: COORDONNEES.entreprise.titulaire,
          taxID: COORDONNEES.entreprise.ninea,
          identifier: [
            { '@type': 'PropertyValue', propertyID: 'RCCM', value: COORDONNEES.entreprise.rccm },
            { '@type': 'PropertyValue', propertyID: 'NINEA', value: COORDONNEES.entreprise.ninea },
          ],
          sameAs: RESEAUX.filter((r) => r.profil).map((r) => r.url),
          contactPoint: {
            '@type': 'ContactPoint',
            telephone: COORDONNEES.whatsapp.replace(/\s/g, ''),
            contactType: 'customer service',
          },
        },
      ],
    },
  },
  {
    chemin: 'hebergements',
    // Jumeau de `liste.titreTout` et `liste.seoTout` de `src/i18n/recherche.ts`.
    titre: 'Hébergements meublés à louer à Dakar, Thiès et Saly — PasseTemps',
    description: 'Chambres, studios, appartements et villas meublés à louer au Sénégal — Dakar, Thiès, '
      + 'Saly, Ngaparou. Filtrez par ville, dates, budget et type de logement.',
  },
  {
    // Retirée du plan de site quand la boutique est fermée : voir toutesLesOeuvres().
    siBoutiqueOuverte: true,
    chemin: 'boutique',
    // « Boutique d'art » promettait des peintures et des sculptures ; le
    // catalogue réel est fait de vêtements et de vannerie, et les CGV parlent
    // déjà d'artisanat. Un visiteur venu par Google pour une toile repartait.
    titre: 'Boutique — artisanat et créateurs sénégalais — PasseTemps',
    // Ni Wave ni Orange Money : le pré-rendu est figé au build, et un moyen de
    // paiement fermé y resterait promis jusqu'au déploiement suivant.
    description: "Vêtements, vannerie et pièces d'artisanat de créateurs sénégalais. "
      + 'Livraison à Dakar et dans toutes les régions.',
  },
  // Les cinq pages légales sont en vigueur depuis le 3 septembre 2026 : elles
  // portaient jusque-là une note d'attente, et les descriptions le disaient.
  // Elles décrivent maintenant des règles opposables — à tenir à jour avec
  // `src/pages/legal/contenu.ts`, dont elles sont le résumé pour les moteurs.
  { chemin: 'conditions-generales', titre: "Conditions générales d'utilisation — PasseTemps",
    description: "Conditions générales de PasseTemps : rôle de la plateforme, réservation, paiement, commission de 10 puis 14 %, services et responsabilités de chacun." },
  { chemin: 'confidentialite', titre: 'Politique de confidentialité — PasseTemps',
    description: "Quelles données PasseTemps conserve, à quoi elles servent, combien de temps elles sont gardées, qui les reçoit, et comment exercer vos droits." },
  { chemin: 'annulation', titre: "Conditions d'annulation — PasseTemps",
    description: "Ce qui vous est remboursé quand un séjour n'a pas lieu : remboursement intégral si l'annulation ne vient pas de vous, barème selon le délai sinon, sous 15 jours ouvrés." },
  { chemin: 'conditions-vente', titre: 'Conditions générales de vente — PasseTemps',
    description: "Conditions de vente de la boutique d'artisanat PasseTemps : commande, prix, zones de livraison, paiement en ligne ou à la livraison, retours et garanties." },
  { chemin: 'mentions-legales', titre: 'Mentions légales — PasseTemps',
    description: 'Éditeur, directeur de la publication, hébergement et prestataires techniques de PasseTemps.' },
  // Les services aux voyageurs, chacun sa page, chacun sa variable.
  {
    si: 'transport',
    chemin: 'transport',
    titre: 'Transport au Sénégal : transfert aéroport AIBD et chauffeur — PasseTemps',
    description: 'Transfert depuis l’aéroport AIBD, trajets d’une ville à l’autre et location de voiture à Dakar, '
      + 'Thiès, Saly et sur la Petite Côte. Prix confirmé sur WhatsApp.',
  },
  {
    si: 'restauration',
    chemin: 'restauration',
    titre: 'Repas au Sénégal : petit-déjeuner, panier repas et restaurants — PasseTemps',
    description: 'Petit-déjeuner servi au logement, panier repas et tables dans des restaurants partenaires à Dakar '
      + 'et sur la Petite Côte. Prix confirmé sur WhatsApp.',
  },
]

/* ── Corps lisible sans JavaScript ────────────────────────────── */

/**
 * Le HTML livré n'avait **aucun contenu et aucun lien**.
 *
 * Mesuré le 9 puis le 23 septembre 2026 : le corps d'une fiche faisait
 * 151 caractères — `<div id="root">` vide et un `<noscript>` — et comptait
 * **zéro `<a href>`**. Google n'avait donc découvert nos adresses que par le
 * plan de site, sans qu'aucune page n'en désigne une autre. Son rapport le
 * disait : « Détectée, actuellement non indexée », six pages sur sept, c'est-
 * à-dire connues mais jamais explorées. C'est l'état normal d'un site dont
 * rien n'indique qu'il vaut le déplacement.
 *
 * Googlebot exécute le JavaScript, mais dans une seconde file d'attente, et
 * les sites sans autre signal y passent en dernier. On lui donne donc, dès le
 * premier octet, ce que l'application affiche ensuite : un titre, un texte,
 * une image, un prix, et **les liens vers les autres pages**.
 *
 * ── Pourquoi dans `#root`, et pas dans `<noscript>` ──────────────
 * `main.tsx` monte l'application avec `createRoot(...).render()`, qui
 * **remplace** le contenu du conteneur : ce corps disparaît au montage, sans
 * rien casser. Le mettre dans `<noscript>` l'aurait réservé aux robots — or il
 * sert aussi le visiteur, qui voit le nom, la photo et le prix pendant que
 * l'application se charge, plutôt qu'un écran blanc. Sur une connexion mobile
 * sénégalaise, c'est la différence entre attendre et partir.
 *
 * Ce n'est pas du camouflage : le contenu servi est celui que l'application
 * rend une seconde plus tard.
 */

/** Six suffit à tisser le maillage sans transformer chaque fiche en annuaire. */
const VOISINS = 6

const STYLE = {
  page: 'max-width:44rem;margin:0 auto;padding:2rem 1.25rem;color:var(--text-1)',
  entete: 'font-weight:600;letter-spacing:.02em;color:var(--accent);text-decoration:none',
  titre: 'font-size:1.6rem;line-height:1.2;margin:1.5rem 0 .5rem',
  lieu: 'color:var(--text-2);margin:0 0 1rem',
  prix: 'font-weight:600;margin:1rem 0',
  texte: 'line-height:1.6;color:var(--text-2)',
  image: 'width:100%;max-width:32rem;height:auto;border-radius:.75rem;margin:1rem 0',
  sousTitre: 'font-size:1.1rem;margin:2rem 0 .5rem',
  liste: 'line-height:1.9;padding-left:1.1rem',
  lien: 'color:var(--accent)',
  pied: 'margin-top:2.5rem;padding-top:1rem;border-top:1px solid var(--border);color:var(--text-2);line-height:1.9',
}

const lien = (href, texte) =>
  `<a href="${echapperAttribut(href)}" style="${STYLE.lien}">${echapperTexte(texte)}</a>`

/** Une page se désigne par son chemin, toujours avec la barre oblique finale. */
const adresse = (chemin) => (chemin ? `/${chemin}/` : '/')

function listeDeLiens(pages) {
  if (!pages.length) return ''

  const items = pages
    .map((p) => `<li>${lien(adresse(p.chemin), p.libelle ?? p.nom ?? p.titre)}${p.prix ? ` — ${echapperTexte(p.prix)}` : ''}</li>`)
    .join('')

  return `<ul style="${STYLE.liste}">${items}</ul>`
}

/** Les mots du corps pré-rendu, dans chaque langue. */
const MOTS = {
  fr: {
    destinations: 'Nos destinations', hebergements: 'Nos hébergements', boutique: 'La boutique',
    parDestination: 'Par destination', toutes: 'Toutes les annonces', voirTous: 'Voir tous les hébergements',
    autresHebergements: 'Autres hébergements', autresArticles: 'Autres articles', voirBoutique: 'Voir toute la boutique',
    autreLangue: ['In English', 'en'],
  },
  en: {
    destinations: 'Our destinations', hebergements: 'Our places to stay', boutique: 'The shop',
    parDestination: 'By destination', toutes: 'All listings', voirTous: 'See all places to stay',
    autresHebergements: 'Other places to stay', autresArticles: 'Other items', voirBoutique: 'See the whole shop',
    autreLangue: ['Version française', 'fr'],
  },
}

/**
 * Le pied en anglais pointe vers les pages légales **françaises** : leur seule
 * version, et la seule pré-rendue.
 */
const PIED_EN = [
  ['/en/hebergements/', 'Places to stay'],
  ['/en/boutique/', 'Shop'],
  ['/conditions-generales/', 'Terms of use'],
  ['/conditions-vente/', 'Terms of sale'],
  ['/annulation/', 'Cancellation policy'],
  ['/confidentialite/', 'Privacy'],
  ['/mentions-legales/', 'Legal notice'],
]

const PIED = [
  ['/hebergements/', 'Hébergements'],
  ['/boutique/', 'Boutique'],
  ['/conditions-generales/', "Conditions générales d'utilisation"],
  ['/conditions-vente/', 'Conditions générales de vente'],
  ['/annulation/', "Conditions d'annulation"],
  ['/confidentialite/', 'Politique de confidentialité'],
  ['/mentions-legales/', 'Mentions légales'],
]

function corps(page, repertoire) {
  const { titre, description, image, nom, lieu, prix, texte } = page
  const langue = page.langue ?? 'fr'
  const m = MOTS[langue]
  // Les branches se lisent sur le chemin sans sa langue : `en/boutique` est
  // une boutique comme `boutique`.
  const chemin = langue === 'en' ? page.chemin.replace(/^en\/?/, '') : page.chemin

  // Le titre du document porte la marque, en tête ou en queue selon la page ;
  // le titre visible, non — elle est déjà juste au-dessus, en lien vers l'accueil.
  const enTete = nom || titre.replace(/\s+—\s+PasseTemps$/, '').replace(/^PasseTemps\s+—\s+/, '')

  const morceaux = [
    `<a href="/" style="${STYLE.entete}">PasseTemps</a>`,
    `<h1 style="${STYLE.titre}">${echapperTexte(enTete)}</h1>`,
  ]

  if (lieu) morceaux.push(`<p style="${STYLE.lieu}">${echapperTexte(lieu)}</p>`)

  if (image) {
    const src = image.startsWith('http') ? image : SITE + image
    // `lazy` : l'application remplace ce corps presque aussitôt, et une image
    // téléchargée pour rien se paie en données sur un forfait mobile.
    morceaux.push(`<img src="${echapperAttribut(src)}" alt="${echapperAttribut(enTete)}"`
      + ` loading="lazy" style="${STYLE.image}" />`)
  }

  if (prix) morceaux.push(`<p style="${STYLE.prix}">${echapperTexte(prix)}</p>`)

  morceaux.push(`<p style="${STYLE.texte}">${echapperTexte(texte || description)}</p>`)

  // Les liens, la vraie raison d'être de ce corps.
  const { hebergements = [], oeuvres = [], destinations = [] } = repertoire

  if (chemin === '') {
    if (destinations.length) {
      morceaux.push(`<h2 style="${STYLE.sousTitre}">${m.destinations}</h2>`, listeDeLiens(destinations))
    }
    morceaux.push(`<h2 style="${STYLE.sousTitre}">${m.hebergements}</h2>`, listeDeLiens(hebergements))
    if (oeuvres.length) {
      morceaux.push(`<h2 style="${STYLE.sousTitre}">${m.boutique}</h2>`, listeDeLiens(oeuvres))
    }
  } else if (chemin === 'hebergements') {
    if (destinations.length) {
      morceaux.push(`<h2 style="${STYLE.sousTitre}">${m.parDestination}</h2>`, listeDeLiens(destinations))
    }
    morceaux.push(`<h2 style="${STYLE.sousTitre}">${m.toutes}</h2>`, listeDeLiens(hebergements))
  } else if (chemin === 'boutique') {
    morceaux.push(listeDeLiens(oeuvres))
  } else if (chemin.startsWith('destinations/')) {
    morceaux.push(listeDeLiens(page.fiches ?? []))
    // Les autres pages de la même ville : ses types, et la ville elle-même.
    const racine = page.chemin.replace(/(destinations\/[^/]+).*/, '$1')
    const soeurs = destinations.filter((p) => p.chemin !== page.chemin && `${p.chemin}/`.startsWith(`${racine}/`))
    if (soeurs.length) morceaux.push(listeDeLiens(soeurs))
    morceaux.push(`<p>${lien(langue === 'en' ? '/en/hebergements/' : '/hebergements/', m.voirTous)}</p>`)
  } else if (chemin.startsWith('hebergements/') || chemin.startsWith('boutique/')) {
    const fiche = chemin.startsWith('hebergements/')
    const famille = (fiche ? hebergements : oeuvres).filter((p) => p.chemin !== page.chemin)
    const prefixe = langue === 'en' ? '/en' : ''

    morceaux.push(
      `<h2 style="${STYLE.sousTitre}">${fiche ? m.autresHebergements : m.autresArticles}</h2>`,
      listeDeLiens(famille.slice(0, VOISINS)),
      `<p>${lien(fiche ? `${prefixe}/hebergements/` : `${prefixe}/boutique/`, fiche ? m.voirTous : m.voirBoutique)}</p>`,
    )
  }

  // L'autre langue de la même page, quand elle existe.
  if (page.jumelle !== undefined) {
    const [texteLien, code] = m.autreLangue
    morceaux.push(`<p lang="${code}">${lien(adresse(page.jumelle), texteLien)}</p>`)
  }

  const pied = (langue === 'en' ? PIED_EN : PIED).filter(([href]) => href !== adresse(page.chemin))
    .map(([href, texte]) => lien(href, texte))
    .join(' · ')

  morceaux.push(`<footer style="${STYLE.pied}">${pied}</footer>`)

  return `<div style="${STYLE.page}">${morceaux.join('')}</div>`
}

/* ── Injection dans le gabarit ────────────────────────────────── */

/**
 * L'URL canonique porte une **barre oblique finale**, et ce n'est pas un choix
 * esthétique.
 *
 * Render applique sa règle de réécriture avant de résoudre l'index d'un
 * dossier : `/villas/10` part vers `index.html` et sert le gabarit générique,
 * alors que `/villas/10/` sert bien la page pré-rendue. Mesuré sur la
 * production, cache contourné.
 *
 * On aurait pu ajouter des règles explicites dans `render.yaml`, mais une
 * réécriture `/villas/:id` vers un fichier absent renverrait 404 : toute villa
 * publiée après le dernier build deviendrait introuvable. La barre oblique n'a
 * pas ce défaut — une villa non pré-rendue retombe simplement sur
 * l'application, vérifié aussi.
 */
const canonique = (chemin) => (chemin ? `${SITE}/${chemin}/` : `${SITE}/`)

/**
 * L'écran de chaque page est un fichier à part (src/App.tsx). L'annoncer dans
 * l'en-tête le fait partir en même temps que le paquet d'entrée : sinon une
 * arrivée depuis Google ou WhatsApp attend un aller-retour de plus.
 */
function sourceDeLecran(chemin) {
  const [genre, suite] = chemin.replace(/^en(\/|$)/, '').split('/')
  if (genre === 'hebergements') return suite ? 'src/pages/public/VillaDetail.tsx' : 'src/pages/public/Villas.tsx'
  if (genre === 'destinations') return 'src/pages/public/Destination.tsx'
  return null
}

function prechargements(manifeste, chemin) {
  const source = sourceDeLecran(chemin)
  if (!source) return ''

  const reunir = (cle, vus = new Set()) => {
    if (vus.has(cle) || !manifeste[cle]) return vus
    vus.add(cle)
    for (const i of manifeste[cle].imports ?? []) reunir(i, vus)
    return vus
  }
  const deja = reunir('index.html')
  return [...reunir(source)]
    .filter((cle) => !deja.has(cle))
    .map((cle) => `\n    <link rel="modulepreload" crossorigin href="/${manifeste[cle].file}">`)
    .join('')
}

function injecter(gabarit, page, repertoire = {}, manifeste = {}) {
  const { chemin, titre, description, image, donnees } = page
  const url = canonique(chemin)
  const imageAbsolue = image
    ? (image.startsWith('http') ? image : SITE + image)
    : `${SITE}/og-image.jpg`

  let html = gabarit.replace('</head>', `${prechargements(manifeste, chemin)}\n  </head>`)

  // Le titre du gabarit est remplacé, pas doublé : deux <title> et les robots
  // retiennent le premier, c'est-à-dire le générique.
  html = html.replace(/<title>[\s\S]*?<\/title>/, `<title>${echapperTexte(titre)}</title>`)

  const remplacerMeta = (attribut, cle, valeur) => {
    const motif = new RegExp(`<meta\\s+${attribut}="${cle}"\\s+content="[^"]*"\\s*/?>`)
    const balise = `<meta ${attribut}="${cle}" content="${echapperAttribut(valeur)}" />`
    html = motif.test(html) ? html.replace(motif, balise) : html.replace('</head>', `    ${balise}\n  </head>`)
  }

  remplacerMeta('name', 'description', description)
  remplacerMeta('property', 'og:title', titre)
  remplacerMeta('property', 'og:description', description)
  remplacerMeta('property', 'og:image', imageAbsolue)
  remplacerMeta('property', 'og:url', url)
  remplacerMeta('name', 'twitter:title', titre)
  remplacerMeta('name', 'twitter:description', description)
  remplacerMeta('name', 'twitter:image', imageAbsolue)

  // La langue du document, et la locale de l'aperçu de partage.
  const langue = page.langue ?? 'fr'
  html = html.replace(/<html lang="[^"]*">/, `<html lang="${langue}">`)
  remplacerMeta('property', 'og:locale', langue === 'en' ? 'en_GB' : 'fr_SN')

  // Les versions dans chaque langue. Vidées d'abord : le gabarit est la page
  // d'accueil, que ce script réécrit aussi.
  html = html.replace(/\s*<link rel="alternate" hreflang="[^"]*" href="[^"]*" \/>/g, '')
  if (page.jumelle !== undefined) {
    const fr = langue === 'fr' ? page.chemin : page.jumelle
    const en = langue === 'en' ? page.chemin : page.jumelle
    const alternatives = [['fr', fr], ['en', en], ['x-default', fr]]
      .map(([code, c]) => `<link rel="alternate" hreflang="${code}" href="${canonique(c)}" />`)
      .join('\n    ')
    html = html.replace('</head>', `    ${alternatives}\n  </head>`)
  }

  // Canonique : sans elle, une même fiche atteinte avec des paramètres de
  // suivi (`?source=whatsapp`) compte comme autant de pages distinctes.
  // Nommée `baliseCanonique` et non `canonique` : la seconde est la fonction
  // déclarée plus haut, et une locale du même nom la masquerait sur toute la
  // portée de `injecter` — `canonique(chemin)`, appelé dès la première ligne,
  // tomberait alors dans la zone morte temporelle. Le build a échoué là-dessus.
  const baliseCanonique = `<link rel="canonical" href="${url}" />`
  html = /rel="canonical"/.test(html)
    ? html.replace(/<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/, baliseCanonique)
    : html.replace('</head>', `    ${baliseCanonique}\n  </head>`)

  // Search Console : Google ne lit la balise que sur l'URL de la propriété,
  // mais la poser partout ne coûte rien et survit à une propriété déclarée sur
  // une autre page que l'accueil.
  if (VERIFICATION_GOOGLE) remplacerMeta('name', 'google-site-verification', VERIFICATION_GOOGLE)

  // Le gabarit est `dist/index.html`, que ce script réécrit aussi — c'est la
  // page d'accueil. Relancé sans `vite build` avant lui (`npm run prerendu`),
  // il relisait donc un gabarit déjà porteur du bloc de l'accueil, et chaque
  // fiche héritait du `WebSite` de la page d'accueil **en plus** du sien.
  // Constaté sur une fiche d'œuvre de test : deux blocs, le mauvais en premier.
  // On repart donc toujours d’un en-tête sans données structurées.
  html = html.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>\s*/g, '')

  if (donnees) {
    // `</` échappé : une description contenant « </script> » interromprait le
    // bloc et injecterait du balisage dans la page.
    const json = JSON.stringify(donnees).replace(/</g, '\\u003c')
    html = html.replace('</head>', `    <script type="application/ld+json">${json}</script>\n  </head>`)
  }

  // Le conteneur est vidé par `createRoot().render()` : ce corps ne vit que le
  // temps du chargement, et pour les robots qui n'exécutent rien.
  //
  // Borné par deux marques, et vidé avant d'être réécrit. Le gabarit est
  // `dist/index.html`, que ce script produit aussi : relancé sans `vite build`
  // (`npm run prerendu`), il relisait un conteneur **déjà rempli** — la
  // substitution ne trouvait plus rien, et chaque fiche héritait du corps de
  // l'accueil. Même piège que le JSON-LD plus haut, même remède.
  html = html.replace(/<!--corps-->[\s\S]*?<!--\/corps-->/g, '')
  html = html.replace(
    '<div id="root"></div>',
    `<div id="root"><!--corps-->${corps(page, repertoire)}<!--/corps--></div>`,
  )

  return html
}

/* ── Plan de site ─────────────────────────────────────────────── */

/**
 * Le plan de site déjà publié, ou `null`.
 *
 * ⚠️ Le repli « on garde le plan précédent » ne gardait rien. `vite build`
 * **vide `dist/`** avant que ce script ne tourne — vérifié le 2 septembre 2026
 * avec un témoin déposé dans le dossier, qui n'a pas survécu. Le fichier
 * cherché sur le disque n'existait donc jamais lors d'un vrai déploiement, et
 * le plan amputé partait quand même : **un seul déploiement lancé pendant que
 * Railway dormait suffisait à sortir toutes les fiches du plan de site.**
 *
 * On va donc le chercher là où il est : en ligne. Le déploiement précédent
 * sert encore pendant la construction du suivant.
 */
async function planDeSitePublie() {
  try {
    const reponse = await fetch(`${SITE}/sitemap.xml`, {
      headers: { Accept: 'application/xml' },
      signal: AbortSignal.timeout(15_000),
    })
    if (!reponse.ok) return null

    const corps = await reponse.text()

    // Un hébergeur qui répond 200 avec la page d'accueil sur une adresse
    // inconnue est la règle, pas l’exception : on exige la balise racine.
    return corps.includes('<urlset') ? corps : null
  } catch {
    return null
  }
}

/**
 * `lastmod` n'est porté que par les fiches, et il est **vrai** : c'est la date
 * de dernière modification rendue par l'API. Les pages fixes n'en ont pas — on
 * ne connaît pas la leur, et Google ignore un `lastmod` qu'il prend en défaut,
 * pour tout le plan. Mieux vaut n'en donner aucun que d'en inventer un.
 */
const dateSeule = (maj) => {
  const d = new Date(maj)
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10)
}

function planDeSite(pages) {
  const entrees = pages.map(({ chemin, priorite = '0.7', frequence = 'weekly', maj }) => {
    const url = canonique(chemin)
    const jour = maj ? dateSeule(maj) : null

    return `  <url>\n    <loc>${url}</loc>\n`
      + (jour ? `    <lastmod>${jour}</lastmod>\n` : '')
      + `    <changefreq>${frequence}</changefreq>\n`
      + `    <priority>${priorite}</priority>\n  </url>`
  })

  return `<?xml version="1.0" encoding="UTF-8"?>\n`
    + `<!-- Généré au build par scripts/prerendu.mjs — ne pas modifier à la main. -->\n`
    + `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entrees.join('\n')}\n</urlset>\n`
}

const ROBOTS = `User-agent: *
Allow: /

# Espaces privés : rien à indexer, et les URL contiennent des identifiants.
Disallow: /dashboard
Disallow: /admin
Disallow: /reinitialiser-mot-de-passe
Disallow: /email-verifie

# Formulaires d'accès : aucun contenu, et ils coûtaient de l'exploration sur un
# site qui en manque — Google avait déjà crawlé /login pour le ranger en
# doublon de l'accueil, pendant que quatorze vraies pages attendaient.
Disallow: /login
Disallow: /register
Disallow: /mot-de-passe-oublie

# Le tunnel de paiement n'a aucune raison d'être exploré.
Disallow: /reservation

Sitemap: ${SITE}/sitemap.xml
`

/* ── Exécution ────────────────────────────────────────────────── */

async function principal() {
  const gabarit = await readFile(join(DIST, 'index.html'), 'utf8')
  const manifeste = JSON.parse(await readFile(join(DIST, '.vite', 'manifest.json'), 'utf8'))

  let villas = []
  let oeuvres = []
  // Optimiste à dessein : seul un 404 franc ferme la boutique. Une API
  // endormie ne doit pas retirer une page fixe — c'est exactement ce que le
  // repli promet de ne pas faire.
  let boutiqueOuverte = true
  let apiJoignable = true
  // Prudent à dessein, à l'inverse de la boutique : ces pages sont neuves, et
  // une API muette ne doit pas en annoncer une qui serait fermée.
  let ouvert = { transport: false, restauration: false, types: [] }
  // Les annonces de chaque type, par identifiant.
  const parType = new Map()

  try {
    villas = await toutesLesVillas()
    console.log(`  ${villas.length} villa(s) publiée(s) récupérée(s)`)

    ouvert = await ouvertures()
    console.log(`  ouverts : ${['transport', 'restauration'].filter((k) => ouvert[k]).join(', ') || 'aucun service'}`)

    for (const type of ouvert.types) {
      parType.set(type, new Set((await toutesLesVillas(`&categorie=${type.cle}`)).map((v) => v.id)))
    }

    const catalogue = await toutesLesOeuvres()
    boutiqueOuverte = catalogue !== null
    oeuvres = catalogue ?? []

    console.log(boutiqueOuverte
      ? `  ${oeuvres.length} œuvre(s) en boutique récupérée(s)`
      : '  boutique fermée : ses adresses restent hors du plan de site')
  } catch (e) {
    apiJoignable = false
    // Bruyant, mais pas fatal : un déploiement ne doit pas échouer parce que
    // l'API dormait. Les pages fixes suffisent à ne pas régresser.
    console.warn(`\n  ⚠️  API injoignable (${e.message}).`)
    console.warn('      Les fiches ne seront pas pré-rendues, et le plan de site')
    console.warn('      précédent est conservé. Relancer le déploiement API réveillée.\n')
  }

  const fiches = villas.map(pageVilla)
  const fichesEn = villas.map((v, i) => jumelleVilla(v, fiches[i]))
  // Chaque fiche française connaît sa jumelle.
  for (const f of fiches) f.jumelle = enAnglais(f.chemin)

  // Une destination par ville réellement pourvue. Prises sur les annonces et
  // non sur la liste de référence : une page de destination vide n'a rien à
  // faire dans Google, et en ferait douter du reste.
  const parVille = new Map()
  for (let i = 0; i < villas.length; i++) {
    const ville = villas[i].ville
    if (!ville) continue
    if (!parVille.has(ville)) parVille.set(ville, [])
    parVille.get(ville).push(fiches[i])
  }

  const villesTriees = [...parVille.entries()].sort((a, b) => b[1].length - a[1].length)
  const destinations = villesTriees.map(([ville, liste]) => pageDestination(ville, liste))
  const destinationsEn = villesTriees.map(([ville, liste], i) =>
    jumelleDestination(ville, liste.map((f) => fichesEn[fiches.indexOf(f)]), destinations[i]))
  for (const d of destinations) d.jumelle = enAnglais(d.chemin)

  for (const ville of [...parVille.keys()]) {
    for (const [type, ids] of parType) {
      const rangs = villas.flatMap((v, i) => (v.ville === ville && ids.has(v.id) ? [i] : []))
      if (rangs.length < TYPE_MINIMUM) continue
      destinations.push(pageType(type, ville, rangs.map((i) => fiches[i]), 'fr'))
      destinationsEn.push(pageType(type, ville, rangs.map((i) => fichesEn[i]), 'en'))
    }
  }

  const fixes = PAGES_FIXES
    .filter((p) => !p.siBoutiqueOuverte || boutiqueOuverte)
    .filter((p) => !p.si || ouvert[p.si])
    .map((p) => ({ ...p, priorite: p.chemin === '' ? '1.0' : '0.8' }))
  const fixesEn = fixes.map(jumelleFixe).filter(Boolean)
  for (const f of fixes) if (FIXES_EN[f.chemin]) f.jumelle = enAnglais(f.chemin)

  const fichesOeuvres = oeuvres.map(pageOeuvre)
  const fichesOeuvresEn = oeuvres.map((o, i) => jumelleOeuvre(o, fichesOeuvres[i]))
  for (const o of fichesOeuvres) o.jumelle = enAnglais(o.chemin)

  const pages = [
    ...fixes,
    ...destinations.map((p) => ({ ...p, priorite: '0.7', frequence: 'weekly' })),
    ...fiches.map((p) => ({ ...p, priorite: '0.6', frequence: 'daily' })),
    ...fichesOeuvres.map((p) => ({ ...p, priorite: '0.6', frequence: 'weekly' })),
  ]

  // Les mêmes pages en anglais, une marche plus bas au plan de site : le
  // français reste la langue du marché.
  const pagesEn = [
    ...fixesEn.map((p) => ({ ...p, priorite: p.chemin === 'en' ? '0.9' : '0.7' })),
    ...destinationsEn.map((p) => ({ ...p, priorite: '0.6', frequence: 'weekly' })),
    ...fichesEn.map((p) => ({ ...p, priorite: '0.5', frequence: 'daily' })),
    ...fichesOeuvresEn.map((p) => ({ ...p, priorite: '0.5', frequence: 'weekly' })),
  ]

  // Le répertoire des fiches, pour que chaque page puisse pointer vers les
  // autres. C'est ce maillage qui manquait : aucune de nos adresses n'était
  // désignée par une autre page, et Google n'explorait donc presque rien.
  // Un répertoire par langue : une page anglaise désigne des pages anglaises.
  const repertoirePour = (liste, prefixe) => ({
    hebergements: liste.filter((p) => p.chemin.startsWith(`${prefixe}hebergements/`)),
    oeuvres: liste.filter((p) => p.chemin.startsWith(`${prefixe}boutique/`)),
    destinations: liste.filter((p) => p.chemin.startsWith(`${prefixe}destinations/`)),
  })
  const repertoire = repertoirePour(pages, '')
  const repertoireEn = repertoirePour(pagesEn, 'en/')

  for (const [liste, rep] of [[pages, repertoire], [pagesEn, repertoireEn]]) {
    for (const page of liste) {
      const dossier = page.chemin ? join(DIST, page.chemin) : DIST
      await mkdir(dossier, { recursive: true })
      await writeFile(join(dossier, 'index.html'), injecter(gabarit, page, rep, manifeste), 'utf8')
    }
  }

  await writeFile(join(DIST, 'robots.txt'), ROBOTS, 'utf8')

  if (apiJoignable) {
    await writeFile(join(DIST, 'sitemap.xml'), planDeSite([...pages, ...pagesEn]), 'utf8')
  } else {
    // On ne remplace pas un plan complet par un plan amputé : celui qui sert
    // déjà en ligne vaut mieux qu’un plan réduit aux pages fixes.
    const publie = await planDeSitePublie()

    await writeFile(join(DIST, 'sitemap.xml'), publie ?? planDeSite(pages), 'utf8')
    console.warn(publie
      ? '      Plan de site : celui déjà en ligne est conservé.'
      : '      Plan de site : aucun plan en ligne à reprendre, écriture du plan réduit.')
  }

  console.log(`  ${pages.length} page(s) pré-rendue(s) en français, ${pagesEn.length} en anglais · plan de site et robots.txt écrits`)
  console.log(`  site : ${SITE}`)
}

principal().catch((e) => {
  console.error('Pré-rendu échoué :', e.message)
  process.exit(1)
})
