/** Les textes de la page d'accueil, dans les deux langues. */

const fr = {
  seo: {
    /**
     * Le titre de l'onglet et du résultat Google.
     *
     * ⚠️ Il doit rester le jumeau de la page d'accueil de `scripts/prerendu.mjs` :
     * c'est le titre **rendu** qui fait foi pour Google, et jusqu'au 11 décembre
     * 2026 l'accueil passait `titre="PasseTemps"` — le composant `Seo` n'ajoute
     * pas le suffixe quand le titre est déjà la marque, si bien que notre page
     * la plus vue (690 impressions en novembre) n'annonçait qu'un seul mot.
     *
     * L'ordre des mots suit la demande mesurée : « chambre » et « studio
     * meublé » avant « villa » — cf. l'export Search Console de novembre.
     */
    titre: 'Chambres et studios meublés à louer au Sénégal',
    description: 'Chambres, studios, appartements et villas meublés à louer au Sénégal — Dakar, Thiès, Saly, Ngaparou. Tarifs affichés en FCFA, à la nuitée comme à la journée.',
    site: 'Villas, résidences, appartements et chambres à louer au Sénégal',
  },
  hero: {
    titre: 'Votre séjour au Sénégal',
    suite: 'réservé en trois gestes',
    accroche: 'Villas, résidences, appartements, chambres — à la nuitée comme à la journée.',
    accrocheCourte: 'Villas, résidences, appartements ou chambres.',
    paiement: (moyens: string) => ` Paiement ${moyens}.`,
    paiementBientot: (moyens: string) => ` Paiement ${moyens} bientôt disponible.`,
    ou: ' ou ',
    chiffres: {
      hebergements: (n: number): string => (n > 1 ? 'hébergements' : 'hébergement'),
      villes: (n: number): string => (n > 1 ? 'villes' : 'ville'),
      des: 'dès',
    },
  },
  categories: { eyebrow: 'Par catégorie', titre: 'Que cherchez-vous ?' },
  /* La journée racontée : les formules au temps, ce qu'Airbnb ne sait pas
     représenter. Aucune formule promise ici n'est garantie partout : chaque
     annonce dit les siennes, et le texte le dit aussi. */
  journee: {
    eyebrow: 'Une journée au Sénégal',
    titreAvant: 'Louez ',
    titreAccent: 'le temps',
    titreApres: ' qu’il vous faut',
    intro: 'À la demi-journée, à la journée ou à la nuit : chaque annonce dit ce qu’elle propose.',
    moments: [
      { heure: '9 h', formule: 'Demi-journée', titre: 'Une matinée au bord de l’eau', texte: 'Quelques heures pour la piscine, l’ombre et le calme, sans dormir sur place.' },
      { heure: '13 h', formule: 'Journée', titre: 'La maison pour la journée', texte: 'Un anniversaire, un déjeuner en famille, une sortie entre amis : on arrive le matin, on repart le soir.' },
      { heure: '19 h', formule: 'Nuitée', titre: 'Le soleil se couche, vous restez', texte: 'À la nuitée, pour un week-end, une semaine ou plus longtemps.' },
      { heure: '23 h', formule: null, titre: 'Les lumières restent allumées', texte: 'Chaque annonce est relue par notre équipe avant d’être publiée, et seuls ceux qui ont séjourné laissent un avis.' },
    ] as { heure: string; formule: string | null; titre: string; texte: string }[],
    voir: 'Voir les hébergements',
  },
  destinations: {
    eyebrow: 'Destinations',
    titre: 'Où allez-vous ?',
    nb: (n: number) => `${n} hébergement${n > 1 ? 's' : ''}`,
    des: (prix: string) => ` · dès ${prix}`,
  },
  vedette: { eyebrow: 'Sélection', titre: 'Hébergements en vedette', voirTout: 'Voir toutes →', favorisImpossible: 'Impossible de mettre à jour vos favoris.' },
  etapes: {
    eyebrow: 'Comment ça marche',
    titre: 'Réserver en trois étapes',
    cherchez: { titre: 'Cherchez', texte: 'Filtrez par ville, dates et budget. Les prix sont affichés, sans surprise.' },
    reservez: { titre: 'Réservez', texte: 'Choisissez un logement et une formule : à la nuitée, à la journée ou à la demi-journée.' },
    // Un paiement confirme la réservation sans attendre le propriétaire.
    profitezOuvert: { titre: 'Profitez', texte: 'Réservation confirmée, vous recevez les coordonnées du propriétaire.' },
    contactez: (tel: string) => ({ titre: 'Contactez-nous', texte: `Réservation auprès de notre équipe, sur WhatsApp au ${tel}.` }),
    profitezFerme: { titre: 'Profitez', texte: 'Votre séjour est confirmé : il ne reste plus qu’à partir.' },
  },
  arguments: [
    { label: 'Partout au Sénégal', sub: 'Saly, Dakar, Thiès, Ngaparou et plus encore' },
    { label: 'Annonces relues', sub: 'Chaque annonce est relue par notre équipe avant publication' },
    { label: 'Avis de vrais séjours', sub: 'Seuls les clients ayant séjourné peuvent laisser une note' },
  ],
  proprietaires: {
    eyebrow: 'Propriétaires',
    titre: 'Publiez votre hébergement gratuitement',
    texte: 'Créez votre annonce, fixez vos tarifs par formule — nuitée, journée, résidence — et gérez vos disponibilités depuis un tableau de bord simple.',
    bouton: 'Publier mon hébergement',
  },
}

const en: typeof fr = {
  seo: {
    titre: 'Furnished rooms and studios to rent in Senegal',
    description: 'Furnished rooms, studios, apartments and villas to rent in Senegal — Dakar, Thiès, Saly, Ngaparou. Prices shown in FCFA, by the night or by the day.',
    site: 'Villas, residences, apartments and rooms to rent in Senegal',
  },
  hero: {
    titre: 'Your stay in Senegal',
    suite: 'booked in three steps',
    accroche: 'Villas, residences, apartments, rooms — by the night or by the day.',
    accrocheCourte: 'Villas, residences, apartments or rooms.',
    paiement: (moyens: string) => ` Pay with ${moyens}.`,
    paiementBientot: (moyens: string) => ` Payment with ${moyens} coming soon.`,
    ou: ' or ',
    chiffres: {
      hebergements: (n: number) => (n > 1 ? 'places' : 'place'),
      villes: (n: number) => (n > 1 ? 'towns' : 'town'),
      des: 'from',
    },
  },
  categories: { eyebrow: 'By category', titre: 'What are you looking for?' },
  journee: {
    eyebrow: 'A day in Senegal',
    titreAvant: 'Rent ',
    titreAccent: 'the time',
    titreApres: ' you need',
    intro: 'By the half-day, the day or the night: every listing says what it offers.',
    moments: [
      { heure: '9 am', formule: 'Half-day', titre: 'A morning by the water', texte: 'A few hours for the pool, the shade and the quiet, without staying the night.' },
      { heure: '1 pm', formule: 'Day', titre: 'The house for the day', texte: 'A birthday, a family lunch, a day out with friends: arrive in the morning, leave in the evening.' },
      { heure: '7 pm', formule: 'Night', titre: 'The sun sets, you stay', texte: 'By the night, for a weekend, a week or longer.' },
      { heure: '11 pm', formule: null, titre: 'The lights stay on', texte: 'Every listing is reviewed by our team before it goes live, and only guests who stayed can leave a review.' },
    ],
    voir: 'See all places',
  },
  destinations: {
    eyebrow: 'Destinations',
    titre: 'Where are you going?',
    nb: (n: number) => `${n} place${n > 1 ? 's' : ''}`,
    des: (prix: string) => ` · from ${prix}`,
  },
  vedette: { eyebrow: 'Selection', titre: 'Featured places', voirTout: 'See all →', favorisImpossible: 'Your favourites could not be updated.' },
  etapes: {
    eyebrow: 'How it works',
    titre: 'Book in three steps',
    cherchez: { titre: 'Search', texte: 'Filter by town, dates and budget. Prices are shown upfront, no surprises.' },
    reservez: { titre: 'Book', texte: 'Pick a unit and an option: by the night, by the day or by the half-day.' },
    profitezOuvert: { titre: 'Enjoy', texte: 'Booking confirmed: you get the owner’s contact details.' },
    contactez: (tel: string) => ({ titre: 'Contact us', texte: `Book through our team, on WhatsApp at ${tel}.` }),
    profitezFerme: { titre: 'Enjoy', texte: 'Your stay is confirmed: all that is left is to pack.' },
  },
  arguments: [
    { label: 'All over Senegal', sub: 'Saly, Dakar, Thiès, Ngaparou and more' },
    { label: 'Reviewed listings', sub: 'Every listing is reviewed by our team before it goes live' },
    { label: 'Reviews from real stays', sub: 'Only guests who have stayed can leave a rating' },
  ],
  proprietaires: {
    eyebrow: 'Owners',
    titre: 'List your place for free',
    texte: 'Create your listing, set your prices per option — night, day, residence — and manage availability from a simple dashboard.',
    bouton: 'List my place',
  },
}

export const TEXTES_ACCUEIL = { fr, en }
