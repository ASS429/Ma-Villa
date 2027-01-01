---
name: argent-passetemps
description: Les règles d'argent de PasseTemps (API backend/). À charger avant toute tâche qui touche un montant, un prix, un taux, un délai, une commission, un paiement, un règlement, un reçu, un reversement, un remboursement, une commande de la boutique, PayDunya, ou la suppression de données qui portent de l'argent.
---

# L'argent — PasseTemps

PasseTemps encaisse pour des tiers : une erreur ici se paie avec l'argent d'un client ou
d'un propriétaire. Ce skill dit **où sont les règles et quel test garde chacune**. Il ne les
recopie pas : l'en-tête de chaque service les explique.

## Ce qui fait foi, dans l'ordre

1. Le code de `backend/app/Services/` et ses tests.
2. Les textes publiés, `Ma-Villa/src/pages/legal/contenu.ts` : ils engagent. S'ils ne disent
   pas la même chose que le code, le signaler avant de changer l'un des deux.
3. Les notes et la mémoire.

## Demander avant

Tout mouvement d'argent réel, toute modification d'un texte juridique, et l'ouverture de
`PAIEMENT_ACTIF`, `RESERVATIONS_OUVERTES` ou `REVERSEMENT_AUTOMATIQUE` : l'accord de
l'exploitant, le jour même. Lire la base de production est permis, y écrire non.

## Les règles et leurs gardiens

| Règle | Service | Test |
|---|---|---|
| Aucun montant ne vient du navigateur, sauf un remboursement, borné par l'encaissement | tous | `le_montant_envoye_dans_la_requete_est_ignore`, `on_ne_peut_pas_rendre_plus_que_ce_qui_a_ete_encaisse` |
| Le prix d'un séjour : le moins cher des calculs nuit, semaine, mois | `PrixSejour` | cas partagés `tests/cas/`, lus aussi par le site |
| Commission par tranches, toujours sous 15 % | `Commission` | `la_commission_reste_sous_booking_a_tout_montant`, `le_proprietaire_ne_perd_jamais_en_augmentant_son_prix` |
| Les parts sont figées au paiement : un nouveau taux ne réécrit pas le passé | `Paiement::appliquerRepartition` | `un_changement_de_bareme_ne_reecrit_pas_un_paiement_passe` |
| Circuit des associés : prix du propriétaire majoré, puis retrouvé au franc près | `Majoration` | `le_circuit_des_associes_se_fige_et_retrouve_le_prix_du_proprietaire` |
| Un règlement en ligne n'est reçu que si **nous** relisons la facture chez PayDunya, au bon montant | `ReglementEnLigne` | `une_notification_qui_ment_ne_confirme_rien`, `un_montant_absent_ne_confirme_rien_et_se_signale` |
| Un acompte bloque les dates mais ne rend rien exigible | `Encaissement` | `un_acompte_ne_rend_rien_exigible_mais_le_solde_oui` |
| On ne verse qu'après la fin du séjour, une seule fois | `Paiement::exigible` | `un_sejour_a_venir_n_est_pas_exigible`, `un_second_versement_immediat_est_refuse` |
| Un échec de versement rend la part à la file ; un **doute** ne rend rien | `Deboursement` | `un_echec_rend_les_paiements_a_la_file`, `un_statut_inconnu_ne_libere_rien` |
| Annulation : notre faute ou celle du propriétaire, tout est rendu ; celle du client, le barème | `Remboursement` | `une_faute_de_la_plateforme_rend_tout_commission_comprise` |
| Ce que le barème ne rend pas revient au propriétaire | `Remboursement` | `ce_que_le_bareme_ne_rend_pas_revient_au_proprietaire_apres_la_date_prevue` |
| Ce qui porte de l'argent ne s'efface pas | `Suppression`, clés `restrict` | `la_base_refuse_d_effacer_l_argent_en_cascade` |
| Une pièce de la boutique ne se vend qu'une fois | `CommandeController` | `une_oeuvre_deja_vendue_ne_peut_plus_etre_commandee` |

Chaque nuit, `passetemps:verifier-les-comptes` relit ces règles sur les vraies données
(`ControleDesComptes`). Une règle nouvelle s'y ajoute, avec son test.

## Écrire du code d'argent

- Montants entiers, en FCFA. Jamais de décimale envoyée à PayDunya.
- Lire sous verrou (`lockForUpdate`) avant de sommer ou de vendre.
- Un montant reste hors de `$fillable` et se pose explicitement, après contrôle.
- Aucune reprise automatique sur un appel qui **envoie** de l'argent.
- Test rouge d'abord, puis les deux moteurs : `composer test` et `composer test:pg`.
- `Http::assertSent(fn ($r) => ! str_contains($r->url(), 'x') || …)` ne vérifie rien : une autre
  requête suffit à le satisfaire. Écrire `str_contains(…) && …`, et voir le test échouer avec
  une valeur fausse.

## Quand on change un taux, un seuil ou un délai

1. `backend/config/paiement.php` ou `config/reservations.php`.
2. La variable Railway du même nom, qui l'emporte si elle existe.
3. `contenu.ts` : chaque texte qui le cite, et sa date. **Avec accord.**
4. `Ma-Villa/scripts/prerendu.mjs` : les descriptions des pages légales.
5. Les tests qui en dérivent des montants.

Publier le serveur d'abord, lire le barème servi par `GET /api/configuration`
(`paiement.commission`), puis le texte. Annoncer moins que ce qu'on prélève est la seule
erreur qui lèse quelqu'un.

## PayDunya, ce qui a été mesuré

- Encaissement en v1, déboursement en v2. Clés de test : `sandbox-api`, et SoftPay n'y existe
  pas ; le repli est la page de paiement.
- Hors code `00`, la réponse d'un versement n'est **pas** une preuve : relire son statut.
- Les sondes `/admin/paiement` et `/admin/deboursement` disent l'état réel sans rien envoyer.
- La carte passe par la page de PayDunya, jamais par un formulaire à nous.
