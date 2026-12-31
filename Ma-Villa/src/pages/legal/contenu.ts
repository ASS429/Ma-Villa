/**
 * Textes légaux de PasseTemps — version publiée le 3 septembre 2026.
 *
 * Historique, parce qu'il explique la forme de ce fichier :
 *
 *   — jusqu'au 20 août, ce module portait des clauses rédigées le 10 août. Elles
 *     affirmaient que la plateforme n'encaisse aucun paiement, ce qui est devenu
 *     faux le 18 août, jour du premier encaissement réel ;
 *   — du 20 août au 3 septembre, il ne portait plus de clauses du tout, mais une
 *     note d'attente : une description factuelle du service, et l'annonce que la
 *     rédaction était confiée à un juriste ;
 *   — le 3 septembre, le juriste a retourné des textes eux aussi partis de la
 *     version du 10 août, avec les mêmes affirmations fausses. L'exploitant a
 *     décidé de les reprendre ici, à partir de ce que le logiciel fait vraiment.
 *
 * ⚠️ **Chaque affirmation de ce fichier doit être vérifiable dans le code.** Le
 * barème d'annulation vient de `backend/config/reservations.php`, la commission
 * de `backend/config/paiement.php`, les frais de livraison de
 * `backend/config/boutique.php`. Si l'un de ces réglages change, ce fichier est
 * à relire dans le même mouvement : ce n'est pas de la documentation, c'est du
 * texte opposable.
 *
 * Trois fois déjà une page légale est devenue fausse toute seule — l'encaissement
 * le 18 août, la commission par tranches le 21, le barème d'annulation le
 * 1er septembre. C'est le piège de ce fichier, et il n'a pas d'autre parade que
 * la relecture.
 */

import COORDONNEES from '../../coordonnees.json'

export interface Section {
  titre: string
  paragraphes: string[]
  liste?: string[]
}

export interface DocumentLegal {
  cle: 'cgu' | 'confidentialite' | 'annulation' | 'mentions' | 'vente'
  titre: string
  description: string
  miseAJour: string
  chapeau: string
  sections: Section[]
}

/*
 * Le taux élevé est passé de 20 à 14 % le 10 septembre 2026, pour que le taux
 * réel reste sous la moyenne de Booking (15 %) à tout montant. Les deux textes
 * qui citent un chiffre de commission avaient alors pris cette date ; ils
 * portent depuis celle de la réouverture, ci-dessous.
 *
 * Seuls les textes réellement modifiés changent de date. Redater les autres
 * annoncerait une modification qui n'a pas eu lieu.
 */

/**
 * Réouverture de la réservation en ligne, 31 octobre 2026 — sur autorisation
 * de l'exploitant (« Oui je te l'autorise »), les textes étant gelés depuis
 * le 14 septembre. Les CGU et la politique d'annulation, qui en fait partie,
 * changent ; les trois autres textes gardent leur date.
 *
 * Ce qui a changé, chaque point adossé au code :
 *   — le règlement **confirme** la demande sans attendre le propriétaire
 *     (`PaiementController`, statut `confirmee`) : l'ancien texte disait
 *     « confirmation, puis règlement » ;
 *   — le calcul du prix (`PrixSejour`), les limites d'une demande
 *     (`ReservationRequest`, `DEMANDES_OUVERTES_MAX`), le changement
 *     d'adresse ou de numéro (`AuthController::update`) ;
 *   — les annonces des associés, réservées auprès de l'équipe
 *     (`reservations.associes_ouvertes`) ;
 *   — les services (transport, repas), simples demandes sans paiement ;
 *   — une annulation est définitive, même si un paiement arrive après.
 */
const MAJ_RESERVATION = '31 octobre 2026'

/**
 * La politique de confidentialité, reprise le même jour sur une seconde
 * autorisation de l'exploitant (« je t'autorise ») : les demandes de service
 * (transport, repas), ouvertes le 20 octobre, n'y figuraient pas. La durée de
 * douze mois est tenue par `passetemps:effacer-demandes-de-service`.
 */
const MAJ_CONFIDENTIALITE = '31 décembre 2026'

/**
 * Reprises du 4 novembre 2026, sur autorisation de l'exploitant (« tu as mon
 * accord pour les textes juridiques ») : les devis établis en ligne, devenus le
 * moyen de nous joindre depuis une fiche fermée à la réservation, et les demandes
 * particulières. Les durées de la confidentialité sont tenues par
 * `passetemps:effacer-devis-et-demandes`. La politique d'annulation et les
 * conditions de vente gardent leur date.
 *
 * Reprises du 5 novembre 2026, sur la même autorisation : le règlement auprès de
 * l'équipe contre un reçu (`App\\Services\\Encaissement`), le solde dû avant l'arrivée,
 * et ce que le barème laisse au propriétaire quand un client renonce.
 *
 * Reprise du 7 novembre 2026, sur accord de l'exploitant (« Oui ») : le transport se
 * règle auprès de PasseTemps, qui reverse sa part au transporteur (article 7).
 */
const MAJ_CGU = '7 novembre 2026'
const MAJ_MENTIONS = '5 novembre 2026'

/**
 * La boutique suivait la date de la réouverture des réservations. Le vendeur y est
 * identifié depuis l'immatriculation du 3 novembre 2026 : seul ce texte change de date.
 */
const MAJ_VENTE = '31 décembre 2026'

const EXPLOITANT = 'PasseTemps'
const CONTACT = 'contactptemps@gmail.com'
const DIRECTEUR = 'Abdou Ndour'

/**
 * Qui se trouve derrière le nom commercial. RCCM et NINEA reçus le 3 novembre 2026 : ils sont
 * publics par nature. L'adresse du siège est aussi un domicile : elle n'est pas ici, voir
 * `ENTREPRISE_ADRESSE` côté API, et le choix qui reste à l'exploitant.
 */
const { titulaire: TITULAIRE, rccm: RCCM, ninea: NINEA } = COORDONNEES.entreprise
const IDENTITE = `l'entreprise individuelle d'${TITULAIRE} (RCCM ${RCCM}, NINEA ${NINEA})`

/**
 * Les textes ne sont plus provisoires depuis le 3 septembre 2026.
 *
 * Le bandeau qu'il commandait disait « ceci n'est pas un contrat ». Le garder
 * au-dessus de conditions complètes les aurait vidées de leur effet : un client
 * pouvait s'en servir pour écarter le barème qu'elles annoncent.
 *
 * Il reste exporté parce que `PageLegale` le lit, et qu'un jour de refonte on
 * peut vouloir le relever.
 */
export const TEXTES_PROVISOIRES = false

/* ══ Fragments partagés ═══════════════════════════════════════════ */

/** L'argent. Numéroté pour les CGU, seul document qui l'emploie. */
const ARGENT: Section = {
  titre: '5. Ce que devient votre paiement',
  paragraphes: [
    `Le règlement d'une réservation s'effectue en ligne, par Wave, Orange Money ou, lorsqu'elle est proposée, par carte bancaire, via le prestataire de paiement PayDunya. La carte se saisit sur la page sécurisée de PayDunya : ${EXPLOITANT} n'en connaît jamais le numéro.`,
    `Lorsque le paiement en ligne n'est pas ouvert, ou pour un hébergement réservé auprès de notre équipe, le règlement se fait auprès de l'équipe ${EXPLOITANT} — Wave, Orange Money, espèces, virement ou chèque — contre un reçu numéroté.`,
    `Un premier règlement, même partiel, confirme la réservation et bloque les dates. Le solde se règle avant l'arrivée. S'il ne l'est pas après un rappel de notre part, ${EXPLOITANT} peut annuler la réservation : la somme déjà reçue suit alors la politique d'annulation.`,
    `Le montant est encaissé par ${EXPLOITANT}, et non par le propriétaire. ${EXPLOITANT} en retient une commission, puis reverse le reste au propriétaire après la fin du séjour, une fois le séjour entièrement réglé. Entre l'encaissement et ce reversement, les fonds sont détenus par ${EXPLOITANT}.`,
    `Si le client renonce à son séjour, ce que le barème de la politique d'annulation ne lui rend pas de la part du propriétaire revient au propriétaire, et lui est reversé après la date de fin prévue.`,
    `La commission est prélevée sur le montant affiché : le prix indiqué sur l'annonce est celui que vous réglez, et aucun supplément ne s'y ajoute.`,
  ],
  liste: [
    'Commission de 10 % sur les 50 000 premiers francs de la réservation.',
    'Commission de 14 % sur la part qui dépasse 50 000 francs.',
    'Exemple : sur une réservation de 100 000 FCFA, la commission est de 12 000 FCFA — 5 000 sur la première tranche, 7 000 sur la seconde — et le propriétaire perçoit 88 000 FCFA.',
    'Aucun autre frais n’est prélevé au client.',
  ],
}

const CONTACT_SECTION: Section = {
  titre: '8. Nous écrire',
  paragraphes: [
    `Pour toute question relative à ce document, écrivez à ${CONTACT}. Une réponse écrite vous est adressée.`,
  ],
}

/* ══ Les documents ════════════════════════════════════════════════ */

export const DOCUMENTS: Record<DocumentLegal['cle'], DocumentLegal> = {
  cgu: {
    cle: 'cgu',
    titre: 'Conditions générales d\'utilisation',
    description: `Conditions générales d'utilisation de ${EXPLOITANT} : rôle de la plateforme, réservation, paiement, commission, services et responsabilités.`,
    miseAJour: MAJ_CGU,
    chapeau:
      `Les présentes conditions régissent l'utilisation de la plateforme ${EXPLOITANT}. En créant un compte, vous les acceptez.`,
    sections: [
      {
        titre: '1. Ce qu’est PasseTemps',
        paragraphes: [
          `${EXPLOITANT} est le nom commercial de ${IDENTITE}, dont le siège est à Dakar, Sénégal.`,
          `${EXPLOITANT} met en relation des propriétaires de villas, résidences, appartements et chambres situés au Sénégal avec des clients souhaitant les louer pour un séjour. Elle transmet aussi des demandes de services aux voyageurs — transport, repas — à des prestataires partenaires (article 7).`,
          `Le séjour lui-même est fourni par le propriétaire, qui reste responsable de l'état du bien, de sa conformité à l'annonce et du déroulement du séjour. ${EXPLOITANT} n'est ni propriétaire, ni gestionnaire, ni loueur des biens présentés. De même, un service est exécuté par le prestataire qui l'accepte, et qui en répond.`,
          `${EXPLOITANT} exerce en revanche deux activités qui lui sont propres : elle encaisse le prix des séjours réservés en ligne et en détient les fonds jusqu'au reversement (article 5), et elle vend pour son propre compte les articles d'artisanat de sa boutique, régis par des conditions de vente distinctes.`,
        ],
      },
      {
        titre: '2. Compte',
        paragraphes: [
          `L'inscription est gratuite et ouverte à toute personne majeure. Trois rôles existent : client, propriétaire et administrateur.`,
          `Vous vous engagez à fournir des informations exactes et à les tenir à jour, notamment votre numéro de téléphone : c'est par lui que vous vous connectez, et c'est par lui qu'un remboursement vous parviendrait.`,
          `Vous êtes responsable de la confidentialité de votre mot de passe. Prévenez-nous sans délai si vous soupçonnez que votre compte est utilisé par un tiers.`,
          `Changer votre mot de passe, votre adresse électronique ou votre numéro de téléphone exige votre mot de passe actuel, et ferme les sessions ouvertes sur vos autres appareils : une personne entrée sur l'un d'eux ne peut pas s'approprier le compte.`,
        ],
      },
      {
        titre: '3. Annonces',
        paragraphes: [
          `Le propriétaire garantit qu'il détient les droits nécessaires pour louer le bien publié, et que les informations diffusées — description, photographies, tarifs, capacité, localisation — sont exactes et à jour.`,
          `Chaque annonce est examinée par ${EXPLOITANT} avant d'être publiée. Une annonce peut être refusée ou retirée ; le motif est alors écrit, communiqué au propriétaire et conservé.`,
          `Le propriétaire est seul responsable du respect de ses obligations légales et fiscales liées à son activité de location.`,
          `En publiant des photographies, le propriétaire concède à ${EXPLOITANT} une licence gratuite et non exclusive d'utilisation, aux seules fins de promouvoir son annonce et la plateforme.`,
        ],
      },
      {
        titre: '4. Réserver',
        paragraphes: [
          `Une demande de réservation précise le logement, la formule tarifaire, les dates et le nombre de personnes. Vous pouvez la régler dès son envoi : le règlement confirme la réservation sans attendre le propriétaire, et les dates vous sont acquises. Vous pouvez aussi attendre sa confirmation, puis régler.`,
          `Tant qu'elle n'est ni réglée ni confirmée, le propriétaire dispose de 24 heures pour répondre. Passé ce délai, la demande est annulée automatiquement et les dates sont libérées. Aucune somme n'ayant été versée à ce stade, il n'y a rien à rembourser.`,
          `Le propriétaire s'engage à tenir son calendrier à jour. Il peut y fermer les dates où son logement n'est pas disponible ; ces dates ne se réservent pas.`,
          `Le prix se calcule en nuits pour une nuitée, et en jours — jour d'arrivée et jour de départ compris — pour une formule à la journée, à la demi-journée ou au pass. Lorsqu'un logement affiche un prix à la semaine ou au mois, ce prix s'applique à tout le séjour, au prorata, dès 7 nuits pour la semaine et dès 30 nuits pour le mois, chaque fois qu'il est plus avantageux que le prix à la nuit. Le propriétaire peut fixer une durée minimale de séjour, indiquée sur l'annonce.`,
          `Une demande porte sur un séjour de six mois au plus, qui commence dans les dix-huit mois. Un client ne peut avoir plus de cinq demandes en attente de réponse à la fois.`,
          `Le nombre de personnes déclaré ne peut excéder la capacité du logement. Tout dépassement autorise le propriétaire à refuser l'accès, sans remboursement.`,
          `Les coordonnées du propriétaire vous sont communiquées une fois la réservation confirmée ou réglée. Avant cela, toutes vos questions passent par la messagerie rattachée à votre réservation, qui en conserve la trace.`,
          `Depuis une fiche, vous pouvez établir un devis en PDF, sans compte. Il reprend le logement, la formule, les dates et le prix affichés. Un devis n'est pas une réservation : il vaut jusqu'à la date de validité qu'il indique, sous réserve de disponibilité, et la réservation n'est confirmée qu'après accord de l'équipe ${EXPLOITANT} et règlement selon les modalités convenues.`,
          `Lorsqu'une annonce ne se réserve pas en ligne, ce devis est le moyen de nous joindre à son sujet : votre nom et un numéro de téléphone y sont demandés.`,
          `Les hébergements réservés auprès de notre équipe suivent l'article 6.`,
        ],
      },
      ARGENT,
      {
        titre: '6. Les hébergements réservés auprès de notre équipe',
        paragraphes: [
          `Certains hébergements sont présentés par ${EXPLOITANT} avec des partenaires qui les gèrent. Leur fiche l'indique : ils ne se réservent pas en ligne, mais auprès de l'équipe ${EXPLOITANT}, que vous joignez depuis la fiche en établissant un devis.`,
          `Le prix affiché sur ces annonces comprend la rémunération de ${EXPLOITANT} : aucun frais ne s'y ajoute.`,
          `Les disponibilités, le mode de règlement et les conditions d'annulation vous sont confirmés par écrit — message ou courriel — par l'équipe, avant tout paiement. Pour ces hébergements, ce qui est ainsi convenu remplace les articles 4 et 5 et la politique d'annulation.`,
        ],
      },
      {
        titre: '7. Les services',
        paragraphes: [
          `Les services proposés aux voyageurs — transport, repas — se demandent sur la plateforme, sans compte. Une demande de service n'est pas une réservation : l'équipe ${EXPLOITANT} la reçoit, la transmet au prestataire et la confirme avec vous, notamment par WhatsApp.`,
          `Les prix affichés pour les services sont indicatifs (« à partir de ») ; le prix définitif vous est donné à la confirmation. Aucun service ne se règle en ligne sur la plateforme.`,
          `Le service est exécuté par le prestataire, qui en répond. Ses conditions d'annulation vous sont indiquées à la confirmation.`,
          `Le transport se règle auprès de ${EXPLOITANT}, une fois le trajet confirmé ; ${EXPLOITANT} reverse sa part au transporteur, qui exécute le trajet et en répond.`,
        ],
      },
      {
        titre: '8. Annulation et remboursement',
        paragraphes: [
          `Les règles d'annulation, le barème de remboursement et le délai dans lequel les sommes sont rendues font l'objet d'un document distinct : la politique d'annulation, qui fait partie intégrante des présentes conditions.`,
        ],
      },
      {
        titre: '9. Avis',
        paragraphes: [
          `Seul un client ayant effectivement séjourné dans un logement peut en publier un avis. Les avis engagent leur auteur.`,
          `${EXPLOITANT} peut retirer un avis manifestement injurieux, diffamatoire ou étranger au séjour. Elle ne retire pas un avis au seul motif qu'il est défavorable.`,
        ],
      },
      {
        titre: '10. Responsabilité',
        paragraphes: [
          `${EXPLOITANT} met en œuvre les moyens raisonnables pour assurer la disponibilité et la sécurité de la plateforme, sans garantir une continuité de service ininterrompue.`,
          `La responsabilité de ${EXPLOITANT} ne peut être engagée en cas de litige entre un client et un propriétaire ou un prestataire, de dommage survenu pendant un séjour ou un service, ou d'inexécution imputable à l'une de ces parties.`,
          `Elle demeure en revanche responsable des sommes qu'elle encaisse et détient, jusqu'à leur reversement au propriétaire ou leur remboursement au client.`,
        ],
      },
      {
        titre: '11. Propriété intellectuelle',
        paragraphes: [
          `La marque, les textes, l'interface et le code de la plateforme sont protégés. Toute reproduction sans autorisation est interdite.`,
          `Les photographies des annonces demeurent la propriété de leurs auteurs.`,
        ],
      },
      {
        titre: '12. Modification des conditions',
        paragraphes: [
          `Ces conditions peuvent être modifiées pour suivre l'évolution du service ou de la réglementation. La date de dernière mise à jour figure en tête de page.`,
          `Une modification touchant le prix, la commission ou les règles de remboursement est annoncée aux utilisateurs avant son entrée en vigueur, et ne s'applique jamais à une réservation déjà réglée.`,
        ],
      },
      {
        titre: '13. Droit applicable',
        paragraphes: [
          `Les présentes conditions sont régies par le droit sénégalais. En cas de différend, les parties recherchent d'abord une solution amiable en nous écrivant à ${CONTACT}. À défaut, les tribunaux compétents de Dakar sont saisis.`,
        ],
      },
    ],
  },

  confidentialite: {
    cle: 'confidentialite',
    titre: 'Politique de confidentialité',
    description: `Données personnelles collectées par ${EXPLOITANT}, à quoi elles servent, combien de temps elles sont conservées et quels sont vos droits.`,
    miseAJour: MAJ_CONFIDENTIALITE,
    chapeau:
      `Cette page décrit les données que nous conservons, ce que nous en faisons, et les droits dont vous disposez sur elles.`,
    sections: [
      {
        titre: '1. Qui traite vos données',
        paragraphes: [
          `Les données collectées sur cette plateforme sont traitées par ${EXPLOITANT}, nom commercial de ${IDENTITE}, dont le siège est à Dakar, Sénégal. Le directeur de la publication est ${DIRECTEUR}.`,
          `Pour toute question relative à vos données, écrivez à ${CONTACT}.`,
        ],
      },
      {
        titre: '2. Ce que nous conservons',
        paragraphes: [
          `Les données ci-dessous sont celles que le service enregistre pour fonctionner. Nous n'en collectons pas d'autres.`,
        ],
        liste: [
          'Votre compte : nom, adresse électronique, numéro de téléphone, mot de passe chiffré, photographie de profil si vous en ajoutez une.',
          'Vos réservations : dates, logement, nombre de personnes, montant, statut du paiement.',
          'Le numéro de téléphone que vous indiquez pour payer, qui n’est pas nécessairement celui de votre compte. Il est conservé afin de pouvoir vous rembourser sur le numéro réellement débité — ou, pour un paiement par carte, sur ce numéro.',
          'Si vous réglez auprès de notre équipe : votre nom, le numéro qui a payé, la référence de la transaction, la somme, le moyen et la date, sur un reçu numéroté. Les coordonnées de votre devis sont alors reprises sur votre réservation, même sans compte.',
          'Vos messages échangés avec un propriétaire au sujet d’une réservation, et le motif que vous indiquez en demandant une annulation.',
          'Vos avis, vos favoris, et les annonces que vous publiez si vous êtes propriétaire — y compris la position sur la carte, si vous choisissez de la renseigner.',
          'Si vous demandez un service (transport, repas) : la prestation, la date et l’heure, le nombre de personnes, le lieu, le numéro de vol et la délégation le cas échéant, vos nom, téléphone et adresse électronique, vos précisions, et la langue de la page. Un compte n’est pas nécessaire.',
          'Si vous touchez « Utiliser ma position actuelle » sur une demande de service : votre position (latitude, longitude et sa précision). Elle n’est demandée qu’à ce geste, jamais en arrière-plan.',
          'Si vous établissez un devis depuis une annonce : au nom de qui il est établi, le nom de l’occupant le cas échéant, votre téléphone, votre adresse électronique si vous la donnez, le logement, la formule, les dates, le nombre de personnes, le prix et la langue de la page. Un compte n’est pas nécessaire.',
          'Si vous faites une demande particulière (événement, séminaire, groupe, long séjour) : son type, les dates, le nombre de personnes et d’invités, vos besoins, votre budget si vous l’indiquez, votre message, vos nom, téléphone et adresse électronique, et la langue de la page. Un compte n’est pas nécessaire.',
          'Si les dates que vous demandez sont prises et que vous nous demandez de vous rappeler : vos nom, téléphone et adresse électronique si vous la donnez, l’hébergement et les dates. Sans cette demande de votre part, nous ne gardons rien de ce que vous avez saisi.',
          'Si vous commandez un article de la boutique : l’article, la taille et le nombre d’exemplaires, vos nom, téléphone, adresse et ville de livraison, vos précisions, le montant et le moyen de règlement. Un compte n’est pas nécessaire pour régler à la livraison.',
          'Si vous arrivez par le lien d’une de nos publicités ou publications : le nom de campagne inscrit dans ce lien (par exemple « facebook / promo14 »), joint au devis ou à la demande que vous envoyez pendant cette visite. Rien n’est enregistré dans votre navigateur : fermer la page suffit à l’oublier.',
          'Si vous acceptez les notifications, l’identifiant technique de votre navigateur ou de votre téléphone, un par appareil.',
          'Un journal des décisions d’administration : qui a validé, refusé ou retiré une annonce, enregistré un versement ou un remboursement, et quand.',
        ],
      },
      {
        titre: '3. À quoi elles servent',
        paragraphes: [
          `Vos données servent à fournir le service et à rien d'autre : créer et sécuriser votre compte, traiter vos réservations, vos commandes et vos paiements, vous permettre d'échanger avec l'autre partie, vous informer de l'avancement de votre séjour, transmettre une demande de service au prestataire qui l'exécutera et vous rappeler pour la confirmer, établir un devis et y donner suite, répondre à une demande particulière, et répondre à nos obligations comptables.`,
          `Pour reconnaître un client qui revient, l'équipe dispose d'un fichier interne qui rassemble ce que vous nous avez laissé — devis, demandes, compte, réservations, commandes — lorsque le numéro ou l'adresse sont les mêmes. Elle peut aussi éditer la fiche d'un compte, avec ses coordonnées et son activité. Ces documents ne sont accessibles qu'à l'équipe, et chaque export ou téléchargement est noté au journal.`,
          `Nous en tirons des statistiques d'ensemble (nombre de demandes, délais de réponse, villes demandées, publicités qui amènent des demandes) pour améliorer le service et choisir nos publicités. Elles ne désignent aucun client.`,
          `Le journal des décisions d'administration a une finalité propre : conserver la preuve de ce qui a été décidé, en cas de contestation.`,
        ],
      },
      {
        titre: '4. Qui les reçoit',
        paragraphes: [
          `Lorsqu'une réservation est confirmée ou réglée, le propriétaire et le client reçoivent réciproquement le nom et les coordonnées de l'autre. Cet échange est nécessaire à la réalisation du séjour, et il n'a pas lieu avant.`,
          `Si vous réglez auprès de notre équipe sans avoir de compte, le propriétaire reçoit votre nom et vos coordonnées dès le premier règlement, pour préparer votre venue.`,
          `Une demande de service est reçue par l'équipe ${EXPLOITANT}, puis transmise au partenaire qui l'exécute ou la coordonne (transporteur, restaurant), avec ce qu'il lui faut pour la réaliser : nom, téléphone, lieu, date, et position si vous l'avez jointe. De même, pour un hébergement réservé auprès de notre équipe, vos coordonnées sont transmises au partenaire qui le gère.`,
          `Un devis ou une demande particulière est reçu par l'équipe ${EXPLOITANT}, qui peut communiquer au propriétaire ou au partenaire concerné ce qu'il faut pour vérifier la disponibilité : les dates et le nombre de personnes.`,
          `Lorsque vous écrivez à l'équipe par WhatsApp, le message part de votre propre application ; WhatsApp, service de Meta, en assure l'acheminement.`,
          `Vos données sont par ailleurs confiées aux prestataires techniques ci-dessous, dans la stricte limite de leur mission. Nous ne vendons, ne cédons et ne louons vos coordonnées à personne, et nous ne les transmettons à aucun tiers à des fins de démarchage.`,
        ],
        liste: [
          'Render Services, Inc. (États-Unis) — hébergement du site et de l’application.',
          'Railway Corporation (États-Unis) — hébergement de l’interface applicative et de la base de données.',
          'Cloudflare, Inc. (États-Unis) — stockage des photographies des annonces.',
          'Plus Five Five, Inc., qui exploite le service Resend (États-Unis) — acheminement des courriels du service.',
          'PayDunya (Sénégal) — traitement des paiements par Wave, Orange Money et carte bancaire.',
        ],
      },
      {
        titre: '5. Transfert hors du Sénégal',
        paragraphes: [
          `Quatre de ces cinq prestataires sont établis aux États-Unis. Vos données y sont donc hébergées et traitées, hors du territoire sénégalais. WhatsApp, si vous l'employez, est lui aussi exploité hors du Sénégal.`,
          `Nous n'avons retenu que des prestataires proposant un engagement contractuel de protection des données. Si vous ne souhaitez pas que vos données soient traitées hors du Sénégal, vous ne pouvez pas utiliser la plateforme : ce transfert est inhérent à son fonctionnement.`,
        ],
      },
      {
        titre: '6. Combien de temps nous les gardons',
        paragraphes: [
          `Les durées ci-dessous courent à compter du dernier événement concerné.`,
        ],
        liste: [
          'Compte : tant qu’il est ouvert. Vous pouvez demander sa suppression à tout moment.',
          'Réservations, commandes de la boutique, paiements, reçus, remboursements et numéro du payeur : dix ans, durée de conservation des pièces comptables. Ces données survivent à la suppression du compte, sous une forme réduite à ce qui est comptablement nécessaire.',
          'Messages échangés au sujet d’une réservation : trois ans après la fin du séjour.',
          'Demandes de service : douze mois après la date du service, puis effacées.',
          'Devis acceptés : dix ans après leur date, comme les autres pièces commerciales, puis effacés.',
          'Devis sans suite, demandes particulières et demandes de rappel : trois ans après leur date, puis effacés.',
          'Fichier interne des clients : il n’a pas de durée propre, il ne fait que rassembler les données ci-dessus et disparaît avec elles.',
          'Journal des décisions d’administration : cinq ans, parce que c’est la seule pièce produisible en cas de litige.',
          'Abonnement aux notifications : jusqu’à ce que vous les désactiviez ou désinstalliez l’application.',
          'Avis publiés : tant que l’annonce concernée existe.',
        ],
      },
      {
        titre: '7. Ce que nous ne faisons pas',
        paragraphes: [
          `Nous ne conservons aucune donnée de carte bancaire ni aucun code de paiement : le règlement est traité par PayDunya, qui ne nous transmet pas ces informations.`,
          `Votre numéro de téléphone n'apparaît jamais publiquement. Il n'est communiqué à l'autre partie qu'une fois une réservation confirmée ou réglée entre vous. Une demande de service fait exception : votre numéro est transmis tout de suite au prestataire, pour qu'il puisse vous joindre.`,
          `Nous n'utilisons aucun traceur publicitaire et ne mesurons pas votre navigation à des fins commerciales. Votre navigateur conserve seulement ce qui est nécessaire à votre connexion, à vos préférences d'affichage et à votre panier.`,
        ],
      },
      {
        titre: '8. Vos droits',
        paragraphes: [
          `Vous disposez d'un droit d'accès, de rectification et de suppression de vos données, ainsi que du droit de vous opposer à leur traitement. La plupart de ces opérations se font directement depuis votre espace personnel.`,
          `Pour les autres, et si vous n'avez pas de compte, écrivez à ${CONTACT} en indiquant votre numéro de téléphone ou le numéro de votre devis. Nous répondons dans un délai d'un mois. Une demande de suppression est honorée sous réserve des données que nous devons conserver au titre de l'article 6.`,
          `Si notre réponse ne vous satisfait pas, vous pouvez saisir la Commission de protection des données personnelles (CDP) du Sénégal.`,
        ],
      },
      {
        titre: '9. Sécurité',
        paragraphes: [
          `Les mots de passe sont conservés sous forme chiffrée et ne sont lisibles par personne, pas même par nous. Les échanges avec la plateforme sont chiffrés.`,
          `Votre devis s'ouvre par un lien personnel, difficile à deviner : quiconque reçoit ce lien peut l'ouvrir. Ne le transmettez qu'aux personnes concernées.`,
          `Si un incident de sécurité venait à concerner vos données, vous en seriez informé.`,
        ],
      },
    ],
  },

  annulation: {
    cle: 'annulation',
    titre: 'Politique d\'annulation',
    description: `Conditions d'annulation et barème de remboursement de ${EXPLOITANT} : ce qui vous est rendu, selon la cause et le délai.`,
    miseAJour: MAJ_RESERVATION,
    chapeau:
      `Cette page dit ce qui vous est remboursé quand un séjour n'a pas lieu, et sous quel délai. Elle fait partie intégrante des conditions générales.`,
    sections: [
      {
        titre: '1. Le principe',
        paragraphes: [
          `${EXPLOITANT} encaisse le prix du séjour et détient les fonds jusqu'au reversement au propriétaire. C'est donc ${EXPLOITANT} qui rembourse, et non le propriétaire.`,
          `Ce qui vous est rendu dépend de deux choses, et de deux seulement : qui est à l'origine de l'annulation, et combien de temps sépare la demande de la date d'arrivée.`,
          `Cette politique s'applique aux séjours réservés en ligne. Pour un hébergement réservé auprès de notre équipe, les conditions d'annulation vous sont confirmées par écrit avant tout paiement (article 6 des conditions générales).`,
        ],
      },
      {
        titre: '2. Quand l’annulation ne vient pas de vous',
        paragraphes: [
          `Lorsque l'annulation est imputable à ${EXPLOITANT} ou au propriétaire — logement indisponible, non conforme au point de rendre le séjour impossible, propriétaire injoignable, défaillance de notre service — la totalité des sommes réglées vous est rendue, commission comprise.`,
          `Vous n'avez pas à supporter une défaillance qui n'est pas la vôtre. Aucune retenue n'est appliquée dans ce cas, quel que soit le délai avant l'arrivée.`,
          `Les annulations répétées à l'initiative d'un propriétaire entraînent le retrait de ses annonces.`,
        ],
      },
      {
        titre: '3. Quand vous renoncez — le barème',
        paragraphes: [
          `Si vous renoncez à un séjour déjà réglé, le barème ci-dessous s'applique. Il porte sur la part revenant au propriétaire ; la commission de ${EXPLOITANT} reste acquise, la mise en relation ayant eu lieu et l'encaissement ayant occasionné des frais qui ne nous sont pas restitués.`,
        ],
        liste: [
          'Sept jours ou plus avant l’arrivée : la totalité de la part propriétaire vous est rendue.',
          'Entre deux et six jours avant l’arrivée : la moitié de cette part vous est rendue.',
          'Moins de 48 heures avant l’arrivée, ou absence le jour dit : aucun remboursement. Les dates étaient bloquées à votre nom et le propriétaire a refusé d’autres clients.',
          'Exemple : pour une réservation de 100 000 FCFA — dont 12 000 de commission et 88 000 pour le propriétaire — annulée par vos soins trois jours avant l’arrivée, la somme rendue est de 44 000 FCFA.',
        ],
      },
      {
        titre: '4. Tant que rien n’est réglé',
        paragraphes: [
          `Une demande de réservation qui n'a pas encore été réglée s'annule librement depuis votre espace, à tout moment et sans frais. Aucune somme n'ayant été versée, il n'y a rien à rembourser.`,
          `Il en va de même d'une demande restée sans réponse du propriétaire pendant 24 heures : elle s'annule d'elle-même.`,
          `Une annulation est définitive. Si un paiement aboutit malgré tout après elle — lancé juste avant, par exemple —, il ne rouvre pas la réservation, dont les dates ont pu être reprises : la somme vous est rendue, dans le délai prévu à l'article 7.`,
        ],
      },
      {
        titre: '5. Comment demander l’annulation d’un séjour réglé',
        paragraphes: [
          `Une fois la réservation réglée, elle ne s'annule plus d'un clic. Depuis votre espace, le bouton « Demander l'annulation » enregistre votre demande, et vous êtes invité à en indiquer le motif.`,
          `Le motif n'est pas une formalité : c'est lui qui détermine la cause retenue, donc la somme rendue. Décrivez précisément ce qui empêche le séjour.`,
          `Jusqu'à notre décision, la réservation reste confirmée et les dates restent bloquées à votre nom. Nous ne les libérons pas avant d'avoir tranché, afin qu'un autre client ne réserve pas un séjour dont le sort n'est pas fixé.`,
        ],
      },
      {
        titre: '6. Circonstances exceptionnelles',
        paragraphes: [
          `En cas d'événement grave et imprévisible empêchant le séjour — catastrophe naturelle, décision administrative, urgence médicale justifiée — un remboursement intégral peut être accordé sur présentation d'un justificatif, sans application du barème de l'article 3.`,
        ],
      },
      {
        titre: '7. Comment et quand vous êtes remboursé',
        paragraphes: [
          `Le remboursement est effectué par ${EXPLOITANT} sur le numéro de téléphone qui a servi au paiement, par le même moyen — Wave ou Orange Money. Pour un paiement par carte, il est fait par Wave ou Orange Money sur le numéro que vous avez indiqué en payant, sauf autre moyen convenu avec vous.`,
          `Il intervient au plus tard sous 15 jours ouvrés à compter de la décision. Si le numéro ayant servi au paiement n'est plus utilisable, prévenez-nous : nous conviendrons d'un autre moyen avant tout virement.`,
          `Une réservation annulée reste consultable dans votre espace, et sa messagerie reste ouverte : la conversation en garde la trace.`,
        ],
      },
      {
        titre: '8. Désaccord',
        paragraphes: [
          `Si notre décision ne vous paraît pas fondée, écrivez à ${CONTACT} en précisant le numéro de votre réservation. Nous réexaminons le dossier avec les deux parties et vous adressons une réponse motivée.`,
        ],
      },
    ],
  },

  vente: {
    cle: 'vente',
    titre: 'Conditions générales de vente',
    description: `Conditions de vente de la boutique ${EXPLOITANT} : commande, prix, livraison, paiement et retours des articles d'artisanat.`,
    miseAJour: MAJ_VENTE,
    chapeau:
      `Ces conditions régissent les achats effectués dans la boutique d'artisanat. Elles sont distinctes des conditions générales d'utilisation, qui régissent la location de logements.`,
    sections: [
      {
        titre: '1. Le vendeur',
        paragraphes: [
          `Le vendeur est ${EXPLOITANT}, nom commercial de ${IDENTITE}, dont le siège est à Dakar, Sénégal.`,
          `Contrairement à la location, où ${EXPLOITANT} se borne à mettre en relation, la boutique est une activité de vente : ${EXPLOITANT} est le vendeur des articles proposés, et le contrat de vente est conclu directement entre vous et elle.`,
          `Les artisans dont le nom accompagne un article en sont les auteurs. Ils ne sont pas parties au contrat de vente et ne disposent pas de compte sur la plateforme.`,
        ],
      },
      {
        titre: '2. Les articles',
        paragraphes: [
          `Les articles sont fabriqués à la main. D'un exemplaire à l'autre, la teinte, la finition et les dimensions peuvent varier légèrement : c'est le propre du fait main, et non un défaut.`,
          `Les photographies rendent l'article aussi fidèlement que possible ; l'affichage d'un écran à l'autre peut faire varier les couleurs.`,
          `Certaines pièces sont uniques. Une fois vendues, elles ne sont pas réapprovisionnées.`,
        ],
      },
      {
        titre: '3. Commander',
        paragraphes: [
          `Vous pouvez commander un article directement depuis sa fiche, en un ou plusieurs exemplaires, ou réunir plusieurs articles dans votre panier et les commander ensemble : les frais de livraison ne sont alors comptés qu'une fois.`,
          `Mettre un article dans le panier ne le réserve pas : seule la validation de la commande le retire de la vente.`,
          `Un compte n'est pas nécessaire pour une commande réglée à la livraison. Il l'est pour payer en ligne et pour suivre votre commande sur le site.`,
          `L'exemplaire commandé quitte la vitrine dès la validation de votre commande, avant même le règlement, afin qu'un autre acheteur ne puisse pas le prendre pendant que vous payez.`,
          `Le prix, les frais de livraison et le total sont figés au moment de la commande. Une modification ultérieure de nos tarifs ne réécrit jamais une commande passée.`,
          `Pour les vêtements et chaussures, choisissez votre taille sur la fiche de l'article. Si aucune taille n'y est proposée, indiquez la vôtre dans la note libre.`,
        ],
      },
      {
        titre: '4. Prix et livraison',
        paragraphes: [
          `Les prix sont affichés en francs CFA. Les frais de livraison dépendent de la zone et vous sont indiqués avant le paiement : votre total est connu avant que vous ne régliez quoi que ce soit.`,
        ],
        liste: [
          'Dakar et banlieue : 2 000 FCFA, sous 24 à 48 heures.',
          'Autres régions du Sénégal : 5 000 FCFA, sous 3 à 5 jours.',
          'Retrait sur place : gratuit, sur rendez-vous.',
          'Les délais annoncés courent à compter de la confirmation de la commande, et ne sont pas garantis : ils dépendent de l’acheminement.',
        ],
      },
      {
        titre: '5. Payer',
        paragraphes: [
          `Deux moyens sont possibles : le paiement en ligne par Wave, Orange Money ou, lorsqu'elle est proposée, par carte bancaire, via PayDunya ; ou le paiement à la livraison, en main propre au moment de la remise.`,
          `Une commande à régler à la livraison est valable dès sa validation, sans qu'aucune somme n'ait transité. Le refus répété de retirer une commande réglée à la livraison peut entraîner la suspension de cette facilité.`,
        ],
      },
      {
        titre: '6. Annuler, retourner',
        paragraphes: [
          `Tant que la commande n'a pas été expédiée, vous pouvez l'annuler en nous écrivant à ${CONTACT}. Si elle avait été réglée en ligne, la somme vous est rendue intégralement sous 15 jours ouvrés, sur le numéro ayant servi au paiement.`,
          `Après réception, vous disposez de sept jours pour nous informer que l'article ne vous convient pas, et de sept jours de plus pour nous le retourner. L'article doit revenir dans son état d'origine, non porté et non utilisé. Les frais de retour sont à votre charge, sauf lorsque l'article est non conforme à sa description ou abîmé, auquel cas nous les prenons en charge.`,
          `Le prix de l'article vous est alors rendu sous 15 jours ouvrés à compter de sa réception. Les frais de livraison initiaux restent acquis, sauf en cas de non-conformité.`,
        ],
      },
      {
        titre: '7. Article abîmé ou non conforme',
        paragraphes: [
          `Si l'article reçu est endommagé, ou ne correspond pas à sa description, écrivez-nous sous sept jours à ${CONTACT} en joignant une photographie. Nous procédons au remplacement lorsque c'est possible, ou au remboursement intégral, frais de livraison et de retour compris.`,
          `Les variations de teinte, de finition et de dimensions propres au fait main, mentionnées à l'article 2, ne constituent pas une non-conformité.`,
        ],
      },
      CONTACT_SECTION,
    ],
  },

  mentions: {
    cle: 'mentions',
    titre: 'Mentions légales',
    description: `Éditeur, directeur de la publication, hébergement et contact de la plateforme ${EXPLOITANT}.`,
    miseAJour: MAJ_MENTIONS,
    chapeau: `Informations relatives à l'éditeur et à l'hébergement de la plateforme.`,
    sections: [
      {
        titre: 'Éditeur',
        paragraphes: [],
        liste: [
          `Exploitant : ${TITULAIRE}`,
          'Forme juridique : entreprise individuelle',
          `Nom commercial : ${EXPLOITANT} (« PASSE TEMPS » au registre)`,
          `Registre du commerce (RCCM) : ${RCCM}, immatriculée le 3 novembre 2026`,
          `NINEA : ${NINEA}`,
          'Siège : Dakar, Sénégal',
          `Directeur de la publication : ${DIRECTEUR}`,
          `Contact : ${CONTACT}`,
          `WhatsApp : ${COORDONNEES.whatsapp}`,
        ],
      },
      {
        titre: 'Hébergement et prestataires techniques',
        paragraphes: [
          `La plateforme s'appuie sur les prestataires suivants. Quatre d'entre eux sont établis aux États-Unis ; les conséquences de ce point pour vos données sont exposées dans la politique de confidentialité.`,
        ],
        liste: [
          'Application web : Render Services, Inc., 525 Brannan Street, Suite 300, San Francisco, CA 94107, États-Unis — render.com',
          'Interface applicative et base de données : Railway Corporation, 548 Market Street PMB 68956, San Francisco, CA 94104, États-Unis — railway.com',
          'Photographies des annonces : Cloudflare, Inc., 101 Townsend Street, San Francisco, CA 94107, États-Unis — cloudflare.com',
          'Acheminement des courriels : Plus Five Five, Inc., 2261 Market Street #5039, San Francisco, CA 94114, États-Unis — resend.com',
          'Traitement des paiements : PayDunya, Dakar, Sénégal — paydunya.com',
        ],
      },
      {
        titre: 'Propriété intellectuelle',
        paragraphes: [
          `L'ensemble des éléments de la plateforme — marque, textes, interface, code — est protégé. Toute reproduction sans autorisation est interdite.`,
          `Les photographies des annonces demeurent la propriété de leurs auteurs, qui en autorisent la diffusion sur la plateforme.`,
        ],
      },
      {
        titre: 'Signalement',
        paragraphes: [
          `Pour signaler un contenu illicite, une annonce frauduleuse ou un abus, écrivez à ${CONTACT} en indiquant l'adresse de la page concernée. Chaque signalement est examiné et reçoit une réponse.`,
        ],
      },
    ],
  },
}
