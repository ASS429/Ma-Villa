# PasseTemps — application web

> Point d'entrée pour Claude Code sur le dossier `Ma-Villa/`.
> Le contexte produit complet est dans `../docs/` et `../Ma_Villa_Document_Reference_v2.docx`.

---

## Le produit

**PasseTemps** est une marketplace de location de villas et logements de vacances au Sénégal
(Saly, Mbour, Dakar), en préparation de lancement commercial.

Le modèle métier est la chose à comprendre avant de toucher au code :

```
Villa  →  Logements  →  Formules tarifaires
          (unités réservables      (journée / demi-journée / nuitée / pass
           indépendamment)          × avec ou sans clim
                                    × avec ou sans buffet)
```

Types de logement proposés : `villa_entiere`, `appartement`, `residence`, `studio`,
`chambre`, `hotel`, `auberge` (`TYPES_LOGEMENT_PROPOSES`). La **piscine seule** a été
retirée du catalogue le 28 août 2026 : `piscine` reste dans l'énumération pour les
logements anciens, mais ne se propose plus et ne se promet plus à l'écran.

**C'est l'avantage concurrentiel sur Airbnb, qui ne sait pas représenter ça.** Toute
évolution d'interface doit garder ce modèle lisible.

Trois rôles : `client`, `proprietaire`, `admin`. Chaque villa passe par une validation
admin (`en_attente` → `validee` / `rejetee`) avant d'être publique.

---

## Stack

| | |
|---|---|
| React 19 + TypeScript 6 | Le compilateur React est installé mais **non branché** dans `vite.config.ts` |
| Vite 8 | `npm run dev` · `npm run build` · `npm run preview` |
| **Tailwind CSS v4** | ⚠️ Pas de `tailwind.config.js`. Toute la config passe par `@theme` dans `src/index.css` |
| React Router 7 | Routes publiques en direct, `/dashboard` et `/admin` en `lazy()` |
| axios | Instance unique dans `src/services/api.ts`, jeton Bearer depuis `localStorage` |
| lucide-react | Icônes |

API Laravel dans `../backend/`. `VITE_API_URL` pointe vers `.../api`.

---

## Conventions

- **Écrire en français** : interface, libellés, commentaires, messages d'erreur.
- **FCFA sans décimales**, via `fcfa()` de `src/lib/format.ts`. Jamais de `toLocaleString` en direct.
- **Passer par les tokens CSS** (`var(--accent)`, `var(--text-1)`…), pas de couleur en dur.
- **Ne jamais avaler une erreur.** Utiliser `useRequete` ou `messageErreur` + un toast.
- **Mobile d'abord, réseau lent.** Data mobile payée au volume sur ce marché : pas d'asset
  décoratif lourd, images en `loading="lazy"`, cibles tactiles ≥ 44 px.

## Briques transverses à réutiliser

| Fichier | Rôle |
|---|---|
| `src/types.ts` | Toutes les formes de données de l'API + libellés métier |
| `src/lib/format.ts` | `fcfa`, `dateCourte`, `noteLisible`, `nuits`, `aujourdhui` |
| `src/lib/erreurs.ts` | `messageErreur(err)` — traduit une erreur axios en message français |
| `src/lib/useRequete.ts` | Chargement de données : état unique, annulation, `reessayer()` |
| `src/context/ToastContext.tsx` | `useToast().succes/erreur/info` |
| `src/components/Seo.tsx` | Métadonnées par route (titre, description, Open Graph, JSON-LD) |
| `src/components/BarreRecherche.tsx` | Destination + dates + voyageurs |
| `src/components/Footer.tsx` | Pied de page commun, avec les liens légaux |
| `src/components/CoquilleAuth.tsx` | Cadre des écrans d'authentification |

---

## Design

**Avant de toucher à ce que voit un utilisateur** — écran, parcours, texte, message,
état vide ou fermé — charger le skill **`design-produit`**
(`../.claude/skills/design-produit/`, à la racine du dépôt). Il range les décisions
déjà prises et leur raison, sur le modèle de Vercel (« teaching agents product
design »). Ce qu'une machine sait vérifier est dans les règles ESLint
`eslint-regles/passetemps.js` (vocabulaire, blanc sur fond de couleur) et dans
`eslint.config.js` (WebGL et Chart.js interdits, montants par `fcfa()`).

Le design system est en place : tokens dans `src/index.css`, primitifs
`Button` / `Champ` / `Badge` dans `src/components/ui/`. Il n'existe plus de relevé
séparé — les tokens font foi, et un document parallèle finissait par les contredire.

**Couche de profondeur** (`src/styles/profondeur.css`, 18 août 2026) : perspective
commune, `Inclinable` pour les cartes, élévations, entrée en scène, transition
d'écran. Trois règles à tenir :

1. **Aucun effet ne porte d'information** — retirer toutes les animations doit
   laisser un produit complet.
2. **Trois couches composées simultanées au maximum** par écran.
3. **Le tunnel de paiement reste nu** — chaque milliseconde entre un montant et sa
   validation est un abandon.

**Pas de WebGL.** Une scène 3D coûte 300 à 600 Ko avant la première image, sur un
marché où la data est payée au volume. Toute la 3D est du CSS composé (`transform`
et `opacity` seulement).

**Console** (`src/styles/console.css`) : châssis partagé par l'administration
**et** l'espace personnel — barre latérale, tiroir mobile, cartes de chiffres,
panneaux, tableaux, pagination. Les deux espaces avaient chacun leur copie du
même agencement, stylée en ligne.

- Graphiques : `src/components/console/Graphe.tsx`, **SVG dessiné à la main**.
  Pas de Chart.js (~70 Ko gzip pour trois courbes).
- Pagination : `src/components/console/Pagination.tsx`, sur la forme paginée de
  Laravel (`{ data, current_page, last_page, total }`).
- ⚠️ **Cormorant Garamond dessine des chiffres elzéviriens par défaut** : sans
  `font-variant-numeric: lining-nums`, « 17 » se lit « I7 » et « 10 » se lit
  « IO ». Obligatoire sur toute valeur chiffrée en fonte display.
- ⚠️ **`position` dans une feuille du projet doit aller en `@layer components`**,
  sinon elle écrase les utilitaires Tailwind (`.absolute` notamment).

**Aucune couleur Tailwind en dur** ne subsiste dans `src/pages` ni dans les
composants : tout passe par les tokens, et le thème sombre suit partout. Les
`style={{ }}` restants ne portent que de la mise en page (`flex`, `gap`,
`minWidth`) et référencent des variables — les ajouts doivent faire de même.

`Login` et `Register` passent désormais par `CoquilleAuth`.

---

## SEO — pré-rendu au build

`scripts/prerendu.mjs` s'exécute après `vite build` : une page HTML par route,
avec titre, description, Open Graph, canonique et JSON-LD. Huit pages fixes,
une par hébergement publié et une par article de la boutique. Le plan de site
et `robots.txt` sont générés là aussi — ne pas les recréer dans `public/`.

**Le corps est pré-rendu aussi, depuis le 23 septembre 2026.** Le HTML livré
n'avait aucun contenu ni aucun lien : Google avait détecté quinze adresses et
n'en avait exploré **aucune** en trois semaines. Chaque page porte maintenant,
dans `#root`, un titre, un texte, une image, un prix et surtout **des liens vers
les autres pages** — `createRoot().render()` remplace tout cela au montage, donc
il ne vit que pour les robots et pour le visiteur qui attend.

⚠️ Deux marques `<!--corps-->` le bornent, et l'injection **vide avant
d'écrire** : le gabarit est `dist/index.html`, que ce script produit aussi, et
`npm run prerendu` relancé seul y retrouverait le corps de l'accueil. Même
piège que le JSON-LD, même remède.

⚠️ **Barre oblique finale obligatoire** sur les URL de fiche. Render applique
sa réécriture avant de résoudre l'index d'un dossier : `/villas/10` sert le
gabarit générique, `/villas/10/` sert la page pré-rendue. Liens de
l'application, canonique, `og:url` et plan de site emploient tous cette forme.

`VITE_SITE_URL` bascule tout le pré-rendu le jour du nom de domaine ; sans
elle, c'est l'URL Render. Détail et pièges dans `../docs/`.

## Avant de déclarer une tâche terminée

```bash
npx tsc -b          # doit passer
npx eslint src      # doit être à zéro — c'est l'état actuel, ne pas le dégrader
npm run test:regles # les règles ESLint de PasseTemps elles-mêmes
npm run verifier:css                     # utilitaire de position battu par une classe
python scripts/audit-collisions-css.py   # même classe dans deux feuilles
npm run build
cd ../backend && php artisan test    # 421 tests
```

---

## État et suite

`../docs/11-CE-QUI-RESTE.md` dit où en est le produit et ce qui reste.
`../docs/08-AUDIT-COMPLET-ET-REFONTE.md` garde la trace de l'audit du 18 août —
sécurité, accessibilité, PWA — utile comme historique, pas comme état courant.
`../docs/05-INFRASTRUCTURE.md` liste ce qui tourne et les variables qui le règlent.

**Fait :** paiement Wave / Orange Money (encaissement réel validé) · PWA
installable avec notifications poussées · 30 vulnérabilités Composer corrigées.

**En production depuis le 19 août 2026**, front et API sur le même commit :
faille de tarif colmatée, 30 CVE Composer corrigées, PWA installable,
notifications poussées actives (clés VAPID posées et **signature vérifiée**),
console refondue et paginée, journal d'audit, limitation de débit.

Deux sondes dans la console, à utiliser **depuis l'interface** — une adresse
d'API ouverte dans un onglet répond toujours 401, le jeton vivant dans
`localStorage` : `/admin/paiement` (PayDunya) et `/admin/notifications` (VAPID).

**Reste bloquant pour le lancement :**

1. **Le statut de l'exploitant.** L'activité est exercée sans société déclarée
   alors que la plateforme encaisse et détient les fonds de tiers. Aucune
   rédaction ne corrige cela — c'est la question restée sans réponse chez le
   juriste depuis le 22 août, et la seule qui expose vraiment.

### Réservation en ligne — suspendue depuis le 14 septembre 2026

Le compte PayDunya est bloqué par une vérification d'identité (KYC). Encaisser
dessus prendrait l'argent d'un client sans savoir quand on pourrait le lui
rendre : l'exploitant a **fermé la réservation en ligne**, et un contact humain
la remplace — l'équipe PasseTemps, sur le numéro WhatsApp Business.

| Où | Ce qui se passe quand elle est fermée |
|---|---|
| `POST /reservations` | **503**, message portant le contact en toutes lettres |
| `POST /reservations/{id}/paiement` | **503** aussi — sinon une demande antérieure se réglerait sur le compte bloqué |
| `GET /configuration` | `reservations.ouvertes` et `reservations.contact` |
| fiche, accueil, mes réservations, tunnel | `components/ContactReservation.tsx` à la place du formulaire et de « Régler » |

⚠️ **Le refus est d'abord côté serveur.** L'application mobile déjà distribuée
appelle la même API avec un code qu'on ne peut plus mettre à jour, et affiche
`response.data.message` : c'est pour elle que le contact est dans le message.

Reste ouvert, volontairement : consulter, annuler, demander un remboursement,
écrire au propriétaire, et **vérifier un paiement déjà lancé**
(`GET /reservations/{id}/paiement`) — le fermer laisserait un client débité
sans confirmation.

**Rouvrir** : `RESERVATIONS_OUVERTES=true` sur Railway, rien à redéployer. Fermée
par défaut dans le code, comme la boutique et le paiement. Passer d'abord par la
sonde `/admin/paiement`.

**Sauf les annonces des associés** (31 octobre 2026) : même rouverte, la
réservation en ligne ne vaut pas pour le circuit des associés
(`encaisse_par_la_plateforme`) tant que `RESERVATIONS_ASSOCIES_OUVERTES` est
fausse — fermée par défaut. Ces fiches gardent le contact (« Réservation auprès
de notre équipe », sans « bientôt »), et le serveur refuse demande et règlement
en 503 avec `aupres_de_l_equipe`. Côté écran, un seul calcul :
`modeReservation()` de `src/lib/ouverture.ts` (`en_ligne | equipe | suspendue`).
CGU article 6. `tests/Feature/AnnoncesDeLEquipeTest.php`. Le contact se change par `RESERVATIONS_CONTACT_NOM`,
`_TELEPHONE` et `_EMAIL`. `App\Services\ReservationsSuspendues`,
`tests/Feature/ReservationsSuspenduesTest.php`.

### Textes légaux — publiés depuis le 3 septembre 2026

`src/pages/legal/contenu.ts` porte **cinq documents en vigueur** : conditions
générales, confidentialité, annulation, **conditions de vente** (boutique) et
mentions légales. `TEXTES_PROVISOIRES` est à `false` et le bandeau « ceci n'est
pas un contrat » a disparu : le garder au-dessus de clauses complètes les aurait
vidées de leur effet.

Le juriste avait retourné le 3 septembre des textes repartis de la trame du
10 août, portant encore « la plateforme n'encaisse aucun paiement ». L'exploitant
a décidé de les reprendre à partir du comportement réel. Le relevé des écarts est
dans `docs/juridique/v5-textes-a-reprendre/`.

⚠️ **Ces textes sont opposables, et ils se démentent tout seuls.** Trois fois une
page légale est devenue fausse sans que personne n'y touche : l'encaissement le
18 août, la commission par tranches le 21, le barème d'annulation le
1er septembre. Chaque affirmation du module est adossée à un réglage :

| Ce que le texte annonce | D'où vient le chiffre |
|---|---|
| commission 10 % puis 14 % | `backend/config/paiement.php` |
| barème 7 j / 2 j / 48 h | `backend/config/reservations.php` |
| frais de livraison par zone | `backend/config/boutique.php` |
| remboursement sous 15 jours ouvrés | engagement de l'exploitant, tenu à la main |

**Toute modification de l'un de ces réglages oblige à relire `contenu.ts` dans le
même mouvement.** Les descriptions du pré-rendu vivent dans `scripts/prerendu.mjs`
et les résument — les tenir à jour aussi.

**Chantiers restants, par valeur :**

2. **Faire ouvrir l'option PER chez PayDunya** (demande envoyée le 20 août
   2026). Tout le code du déboursement est écrit et testé ; il ne manque que
   l'autorisation du prestataire, et `REVERSEMENT_AUTOMATIQUE=true`.
3. **Ouvrir la boutique** — elle est construite et déployée, mais invisible
   tant que `BOUTIQUE_ACTIVE` n'est pas levée. Ses conditions de vente sont
   publiées depuis le 3 septembre ; il ne manque plus que de vrais articles,
   à saisir depuis `/admin/oeuvres`.

**Fait le 19 août 2026 :** journal d'audit lisible (`/admin/journal`) ·
messagerie client ↔ propriétaire · coordonnées retirées des écrans publics ·
suivi des reversements.

---

## Coordonnées et messagerie

Le numéro du propriétaire **ne sort plus** avant qu'un séjour soit engagé.
Publié sur la fiche, il permettait de conclure hors plateforme : la commission
s'évaporait et le client perdait avis vérifié, preuve de paiement et recours.

Trois verrous, et il faut les trois :

| Où | Règle |
|---|---|
| `GET /villas` | `scopeWithoutTelephone()` — la colonne ne part pas |
| `GET /villas/{id}` | `makeHidden('telephone')` sauf propriétaire ou admin ; `proprietaire:id,name,avatar` seulement |
| `GET /reservations[/{id}]` | `revelerLesCoordonnees()` — numéro révélé si la réservation est **confirmée** ou payée |

⚠️ **Le troisième est le moins évident et le plus important.** Ouvrir une
demande de réservation ne coûte rien et ne se paie pas : sans lui, il suffisait
d'en créer une, de lire `logement.villa.telephone`, puis d'annuler. Verrouillé
par `tests/Feature/CoordonneesTest.php` (11 tests).

La messagerie prend le relais : **la réservation est la conversation** — pas de
table de fil séparée, l'autorisation réutilise `ReservationPolicy::view`.
Écran `pages/dashboard/Conversation.tsx`, compteur de non-lus partagé par
`context/MessagesContext.tsx` (une requête pour la navigation *et* les cartes).
Notification poussée à chaque message, groupée par fil ; **pas d'email** — un
message est un échange, pas un jalon.

---

## Reversements

La plateforme encaisse **tout** sur son compte PayDunya, puis reverse. La part
du propriétaire était calculée et enregistrée depuis le premier encaissement
(`Commission::pour()` → `paiements.montant_proprietaire`) mais n'apparaissait
sur aucun écran : ni lui ni l'administrateur ne pouvaient dire ce qui restait
à verser.

`reversements` **enregistre** un versement, elle ne le déclenche pas. Un
paiement porte `reversement_id` : nul tant que la part n'est pas versée — c'est
ce seul champ qui distingue « dû » de « réglé », sans table de liaison.

Trois états, et le deuxième est celui à ne pas perdre :

| État | Règle | Portée |
|---|---|---|
| **À venir** | encaissé, séjour pas terminé | `Paiement::aVenir()` |
| **Dû** | encaissé, séjour **terminé**, non reversé | `Paiement::exigible()` |
| **Versé** | rattaché à un reversement | `reversement_id` non nul |

⚠️ **On ne verse pas avant la fin du séjour.** Verser d'avance, c'est devoir
réclamer un remboursement à un propriétaire qui a déjà dépensé l'argent. C'est
aussi la lecture retenue par les textes juridiques.

Deux autres règles tenues par les tests (`tests/Feature/ReversementTest.php`,
19 tests) :

- **Le montant n'est jamais lu dans la requête.** Il est sommé côté serveur à
  partir de ce qui est exigible. Un champ de somme envoyé par le navigateur,
  c'est une écriture comptable dictée par le navigateur. `reversement_id` est
  volontairement hors de `$fillable`.
- **Les paiements sont verrouillés (`lockForUpdate`) avant d'être sommés** :
  deux administrateurs qui enregistrent en même temps solderaient sinon les
  mêmes paiements, et la plateforme paierait deux fois.

Écrans : `pages/dashboard/Revenus.tsx` (propriétaire) et
`pages/admin/AdminReversements.tsx` (file d'attente + enregistrement).
Chaque versement part au journal d'audit et déclenche une notification poussée.

### Remboursements — le sens inverse

Écrit le 1er septembre 2026. Même principe que les reversements : la table
`remboursements` **constate** un virement de retour fait chez PayDunya, elle ne
le déclenche pas. Ce qu'elle apporte, c'est que le remboursement cesse d'être
invisible — retranché du chiffre d'affaires, motivé, imputé.

Une seule question décide du montant : **à qui l'annulation est-elle imputable ?**

| Cause | Ce qui est rendu |
|---|---|
| **plateforme** ou **propriétaire** | tout, **commission comprise** |
| **client** | barème sur sa part ; la commission reste acquise |

Barème (`config/reservations.php`) : 7 jours ou plus → tout · 2 à 6 jours → la
moitié · moins de 48 h → rien. `App\Services\Remboursement::proposer()` le lit
du palier le plus lointain au plus proche, premier seuil atteint gagnant.

⚠️ **Le service propose, il ne décide pas.** Le montant reste modifiable dans
l'écran — une règle qu'on ne peut pas contourner se contourne hors du logiciel,
donc sans trace. Il est en revanche **borné par l'encaissement**, cumul des
remboursements partiels compris.

Trois différences avec les reversements, toutes assumées :

- **`montant` vient de la requête.** Un reversement est la somme de ce qui est dû,
  calculable ; un remboursement est une décision. Il reste hors de `$fillable` et
  posé explicitement après contrôle.
- **Un propriétaire déjà payé ne bloque rien.** L'écran prévient et laisse passer :
  l'argent est sorti dans la réalité. `a_recuperer_proprietaire` inscrit ce qu'il
  doit — sans ce chiffre, personne ne le réclamerait.
- **Le client demande, il n'impose plus.** Une réservation **payée** qu'un client
  annule enregistre `annulation_demandee_le` et **reste `confirmee`** : la date
  reste bloquée jusqu'à la décision. Ce n'est volontairement **pas** un statut —
  en ajouter un aurait changé le comportement de tout ce qui filtre sur `statut`.
  Sans paiement, l'annulation reste immédiate.

La demande remonte dans « Ce qui attend » et l'écran est
`pages/admin/AdminRemboursements.tsx`. `tests/Feature/RemboursementTest.php`
(15 tests). Mode d'emploi : `../docs/14-REMBOURSEMENTS.md`.

### Déboursement automatique (PayDunya PER)

Deux façons de verser coexistent, et c'est volontaire :

- **manuel** — un virement fait hors de l'application, simplement constaté.
  Réussi par construction ;
- **automatique** — `App\Services\Deboursement` envoie l'argent sur le Wave ou
  l'Orange Money du propriétaire.

⚠️ **L'option « Paiement Et Redistribution » (PER) est désactivée sur le compte
marchand au 20 août 2026.** Le code est complet et testé ; `REVERSEMENT_AUTOMATIQUE`
reste donc à `false`. Le jour de l'activation, la variable suffit — rien à
redéployer. La sonde `/admin/deboursement` dit ce que PayDunya répond
réellement : un code `401` signifie que l'option n'est toujours pas ouverte.

L'API vit en **v2** (`/api/v2/disburse/…`) quand l'encaissement est en v1, et se
déroule en trois temps :

| Appel | Effet |
|---|---|
| `get-invoice` | réserve un jeton. Statut « created » — **rien ne bouge** |
| `submit-invoice` | exécute. **L'argent part ici** |
| `check-status` | l'état réel, à toute heure |

C'est parce que `get-invoice` est inoffensif que la sonde peut exister sans
risque : elle initie et s'arrête là.

Les règles qui coûtent de l'argent si on les enfreint :

1. **La réponse de `submit-invoice` n'est pas une preuve.** Hors code `00`,
   PayDunya demande de relire `check-status` avec le même jeton. Un « échec »
   supposé sur un virement réellement parti se solderait par un second virement.
   Même principe que l'IPN d'encaissement, qui n'a jamais fait foi.
2. **Un échec rend les paiements à la file** (`reversement_id` → `null`), sinon
   le propriétaire attend un argent que plus rien ne réclame.
3. **Un doute ne rend rien.** `created` et `inconnu` restent « en cours » : les
   libérer autoriserait un second envoi. C'est le suivi qui tranche.
4. **`disburse_id` est notre garde-fou** (`MV-REV-{id}`) : PayDunya refuse de le
   rejouer, ce qui interdit le doublon.
5. **Aucune reprise automatique sur les appels HTTP.** Rejouer une requête qui
   envoie de l'argent est précisément ce qu'il ne faut pas faire.
6. Le numéro part **sans indicatif ni espaces** (`771234567`), le montant en
   **entier** — une décimale fait refuser la requête.

Le rappel `POST /api/reversements/rappel` est public (PayDunya refuse
l'initiation si l'URL ne répond pas), signé par le SHA-512 de la clé maîtresse,
et son corps n'est jamais cru : le statut est relu chez PayDunya.

`passetemps:suivre-reversements` tranche les versements restés en cours, toutes les
cinq minutes via `schedule:work` lancé par `start.sh`. Sans lui, un rappel perdu
laisserait un montant invisible des deux consoles à la fois.

Verrouillé par `tests/Feature/DeboursementTest.php` (18 tests, réponses
PayDunya simulées).

---

## Boutique d'œuvres d'art

Second métier, décidé le 12 août 2026 et construit le 20. Trois arbitrages de
l'utilisateur décident de toute l'architecture :

| Décision | Conséquence |
|---|---|
| **PasseTemps est le seul vendeur** | pas de rôle « artiste », pas de modération, pas de commission ni de reversement. L'artiste est une **colonne de l'œuvre**, pas un compte |
| **Un panier, ou un achat direct** (31 décembre 2026 ; un seul article par commande auparavant) | `commande_lignes` dit ce que contient une commande ; `commandes.oeuvre_*`, `taille` et `quantite` n'en sont que le résumé, gardé pour l'application mobile distribuée. Une seule livraison par commande. Une publicité mène à la fiche, et « Commander cet article » ne passe pas par le panier |
| **Frais de livraison par zone** | le client connaît son total **avant** de payer |

⚠️ **`BOUTIQUE_ACTIVE` est à `false`.** Les routes publiques répondent **404**,
pas 503 : un 503 dirait « ça existe, revenez plus tard » et inviterait les
moteurs à garder l'adresse. Les écrans redirigent vers l'accueil.

### La commande porte son propre paiement

Elle ne réutilise **pas** la table `paiements`, qui charrie `commission`,
`montant_proprietaire` et `reversement_id` — sans objet quand la plateforme est
le vendeur. Les y greffer aurait rendu nullable ce qui doit rester obligatoire
pour une réservation. Le client `PayDunya` est en revanche réutilisé tel quel :
il est générique.

### Les deux règles qui coûtent de l'argent

1. **Aucun montant ne vient de la requête.** Le prix est lu sur l'œuvre, les
   frais dans `config/boutique.php`, et les deux sont **figés à la commande** —
   relever un prix ne réécrit pas une vente passée. Même leçon que la faille du
   tarif. Vérifié en conditions réelles : une requête portant `montant_total: 1`
   produit bien une commande à 155 000.
2. **Une œuvre ne se vend qu'une fois.** `lockForUpdate` avant de vendre, et
   l'œuvre quitte la vitrine **dès la commande**, sans attendre le règlement —
   attendre laisserait une fenêtre pour un second acheteur. Une annulation la
   remet en vente, sinon une commande abandonnée l'immobiliserait pour toujours.

Une œuvre **vendue reste visible**, en fin de liste et en retrait : une galerie
qui efface ce qu'elle a vendu perd la preuve qu'elle vend.

### Catégories et stock

Le catalogue réel a corrigé une hypothèse du premier jet : ce ne sont pas des
toiles uniques mais surtout des bracelets, sandales, chemises — **reproductibles**.

- **`stock`**, par défaut à 1. Commander décrémente ; à zéro l'article passe
  « vendu », reste visible, ne s'achète plus. Annuler rend l'exemplaire ;
  réapprovisionner remet en vente **sans second geste**. Une pièce unique
  (stock 1) garde exactement le comportement d'origine.
- **`tailles`** (31 décembre 2026), facultatives : `[{nom, stock}]` sur l’article,
  saisies dans `/admin/oeuvres`. Le `stock` devient leur somme, posée par le modèle
  (`Oeuvre::booted`) — ne jamais l’écrire à part. Chaque ligne de commande
  porte `taille` et `quantite` (dix au plus) ; `montant_oeuvre` est le total des lignes.
- **Le panier vit dans le navigateur** (`src/lib/panier.ts`) : article, taille, nombre,
  jamais un prix. Il ne réserve rien ; le stock ne bouge qu’à la commande, tout ou rien.
- **Commander sans compte** : `POST /commandes` est public, réglé à la livraison
  seulement. Payer en ligne et suivre sa commande demandent un compte.
- **Sept catégories**, dans `config/boutique.php` et **non en base** — à la
  différence des catégories de logement, qui portent unité de prix, formules et
  filtres. Celle-ci ne sert qu'à ranger : une table serait une jointure pour un
  libellé. `GET /oeuvres/categories` ne rend que les catégories **non vides** —
  un filtre qui ne rend rien use la confiance.

### Catalogue de démonstration

`php artisan db:seed --class=BoutiqueSeeder` — dix-neuf articles, idempotent
(le titre sert de clé). **Prix et artisans fictifs**, à remplacer avant
l'ouverture.

Les photographies vivent dans `Ma-Villa/public/oeuvres/` et sont référencées en
**chemin relatif** (`/oeuvres/x.jpg`) : une URL absolue serait à réécrire le jour
du nom de domaine. Les originaux étaient des `.jfif` — des JPEG, mais le
téléverseur valide sur l'extension et les refusait.

`tests/Feature/BoutiqueTest.php` — 36 tests.

### Ce que la vérification au navigateur a trouvé

Deux défauts que ni `tsc` ni les tests ne pouvaient voir, et qui auraient rendu
la boutique inaccessible :

- **Les écrans redirigeaient vers l'accueil au premier rendu**, lisant
  « fermée » alors que la configuration n'était pas encore arrivée. D'où le
  drapeau `chargee` dans `ConfigContext` : *ne pas encore savoir* n'est pas
  *fermé*. Il passe à vrai même quand toutes les reprises échouent — un
  chargement infini est pire qu'un repli.
- **Les boutons pointaient vers `/connexion`**, qui n'existe pas : la route est
  `/login`, et elle gère déjà `?retour=`.

**Leçon à retenir : pour tout écran gardé par une configuration distante,
vérifier au navigateur.** Le typage ne voit pas un garde qui se déclenche une
milliseconde trop tôt.
