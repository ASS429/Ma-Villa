<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\VillaRequest;
use App\Models\Categorie;
use App\Models\Logement;
use App\Models\Reservation;
use App\Models\Tarif;
use App\Models\Villa;
use App\Services\Commission;
use App\Services\Relecture;
use App\Services\Suppression;
use App\Services\Ville;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

class VillaController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $request->validate([
            'ville'          => 'nullable|string|max:100',
            'prix_min'       => 'nullable|numeric|min:0',
            'prix_max'       => 'nullable|numeric|min:0',
            // `type_logement` reste accepté le temps que les liens partagés
            // avec l'ancien paramètre cessent de circuler.
            'type_logement'  => 'nullable|in:villa_entiere,appartement,residence,studio,chambre,hotel,auberge,piscine',
            'categorie'      => 'nullable|string|exists:categories,cle',
            'meuble'         => 'nullable|boolean',
            'note_min'       => 'nullable|numeric|between:1,5',
            'date_debut'     => 'nullable|date',
            'date_fin'       => 'nullable|date|after_or_equal:date_debut',
            'capacite'       => 'nullable|integer|min:1',
            'tri'            => 'nullable|in:recent,prix_asc,prix_desc,note',
        ]);

        $query = Villa::query()
            ->where('statut', 'validee')
            ->with('photos')
            // La liste ne porte pas le numéro de la villa : publié, il permet
            // d'appeler et de convenir d'un séjour hors plateforme. Il n'a de
            // toute façon aucun usage sur une carte de résultat.
            ->withoutTelephone()
            // Ce qu'affiche la carte : prix, note, capacité, équipements.
            ->pourCarte();

        if ($request->ville) {
            // On filtre sur la ville **reconnue**, pas sur la saisie : un
            // visiteur qui arrive par un lien « Saly Velingara » cherche Saly.
            // Sans cela, la recherche ne rendrait rien alors que l'annonce
            // existe, et l'orthographe du lien déciderait du résultat.
            $ville = Ville::normaliser($request->ville)['ville'];
            $query->where('ville', 'like', "%{$ville}%");
        }

        if ($request->filled('prix_min') || $request->filled('prix_max')) {
            $query->whereHas('logements.tarifs', function ($q) use ($request) {
                if ($request->filled('prix_min')) $q->where('prix', '>=', $request->prix_min);
                if ($request->filled('prix_max')) $q->where('prix', '<=', $request->prix_max);
            });
        }

        if ($request->type_logement) {
            $query->whereHas('logements', fn ($q) => $q->where('type', $request->type_logement));
        }

        if ($request->categorie) {
            $query->whereHas('logements.categorie', fn ($q) => $q->where('cle', $request->categorie));
        }

        if ($request->filled('meuble')) {
            $query->whereHas('logements', fn ($q) => $q->where('meuble', $request->boolean('meuble')));
        }

        if ($request->filled('capacite')) {
            $query->whereHas('logements', fn ($q) => $q->where('capacite', '>=', $request->capacite));
        }

        if ($request->filled('note_min')) {
            // PostgreSQL (la base de production) n'autorise pas un alias de
            // SELECT dans HAVING : on rejoue la sous-requête dans le WHERE.
            // Une villa sans avis ne remonte pas quand on filtre sur la note.
            // La valeur est écrite en littéral plutôt que liée : PDO transmet
            // toute liaison en chaîne, et comparée à une expression (donc sans
            // affinité de colonne) elle serait traitée comme du texte — en
            // SQLite tout nombre est alors inférieur à toute chaîne, et le
            // filtre ne renverrait jamais rien.
            // Aucune injection possible : la valeur est validée `numeric` et
            // reformatée avec %F, insensible à la locale (« 4,5 » sinon).
            $note = sprintf('%F', (float) $request->note_min);

            $query->whereRaw(
                "(select coalesce(avg(avis.note), 0) from avis where avis.villa_id = villas.id) >= {$note}"
            );
        }

        if ($request->boolean('vedette')) {
            $query->where('vedette', true);
        }

        // Recherche par dates : ne garder que les villas ayant au moins un
        // logement réellement libre sur toute la période.
        if ($request->filled('date_debut') && $request->filled('date_fin')) {
            $query->whereHas(
                'logements',
                fn ($q) => $this->scopeLogementsLibres($q, $request->date_debut, $request->date_fin)
            );
        }

        // Les alias de SELECT (prix_min, note_moyenne) ne sont pas réutilisables
        // dans une expression ORDER BY sur PostgreSQL : on trie sur des
        // sous-requêtes corrélées. Le COALESCE renvoie systématiquement les
        // villas sans tarif ni avis en fin de liste, quel que soit le moteur.
        match ($request->tri) {
            'prix_asc'  => $query->orderBy($this->sousRequetePrix('999999999'), 'asc'),
            'prix_desc' => $query->orderBy($this->sousRequetePrix('-1'), 'desc'),
            'note'      => $query->orderBy($this->sousRequeteNote(), 'desc'),
            default     => $query->latest('villas.created_at'),
        };

        // Le départage, pour tous les tris. Un import crée ses annonces à la
        // même seconde, et sans ordre écrit Postgres range ces égalités à son
        // idée d'une page à l'autre : des annonces sortaient deux fois, d'autres
        // jamais, ni de la liste ni du plan du site.
        $query->orderByDesc('villas.id');

        return response()->json($query->paginate(12)->withQueryString());
    }

    /**
     * Destinations proposées sur l'accueil : les villes où des villas sont
     * réellement publiées, avec leur nombre d'annonces, le prix d'entrée et une
     * photo représentative. Éviter d'annoncer une ville sans offre derrière.
     */
    public function destinations(): JsonResponse
    {
        $villes = Villa::query()
            ->where('statut', 'validee')
            ->selectRaw('ville, count(*) as nb')
            ->groupBy('ville')
            ->orderByDesc('nb')
            ->orderBy('ville')
            // Six coupait la septième ville (Ziguinchor, 16 déc. 2026), et
            // l'accueil comptait 62 annonces au lieu de 63. Une borne reste.
            ->limit(24)
            ->get();

        /*
         | « À partir de » porte sur **toute la ville**, et se calcule donc à part.
         |
         | Il était lu sur la villa retenue pour la photo. Tant qu'une ville n'avait
         | qu'une annonce, c'était juste par hasard ; le 23 septembre 2026, Saly en
         | comptait cinq et l'accueil annonçait « à partir de 160 000 FCFA » quand la
         | moins chère était à 17 000. Une vitrine qui se trompe de prix dans ce
         | sens-là fait partir le visiteur avant le premier clic.
         */
        $planchers = DB::table('tarifs')
            ->join('logements', 'logements.id', '=', 'tarifs.logement_id')
            ->join('villas', 'villas.id', '=', 'logements.villa_id')
            ->where('villas.statut', 'validee')
            ->whereIn('villas.ville', $villes->pluck('ville'))
            ->groupBy('villas.ville')
            ->selectRaw('villas.ville as ville, min(tarifs.prix) as prix_min')
            ->pluck('prix_min', 'ville');

        // Combien d'annonces de chaque type dans chaque ville : ce qui décide des
        // pages « Studios à louer à Thiès ».
        $types = DB::table('logements')
            ->join('villas', 'villas.id', '=', 'logements.villa_id')
            ->join('categories', 'categories.id', '=', 'logements.categorie_id')
            ->where('villas.statut', 'validee')
            ->whereIn('categories.cle', Categorie::actives()->pluck('cle'))
            ->groupBy('villas.ville', 'categories.cle')
            ->selectRaw('villas.ville as ville, categories.cle as cle, count(distinct villas.id) as nb')
            ->orderByDesc('nb')
            ->orderBy('cle')
            ->get()
            ->groupBy('ville');

        $destinations = $villes->map(function ($ligne) use ($planchers, $types) {
            // La vitrine ne sert plus qu'à la photo : une annonce sans photo ne
            // peut pas illustrer une destination.
            $vitrine = Villa::where('statut', 'validee')
                ->where('ville', $ligne->ville)
                ->with('photos')
                ->has('photos')
                ->first()
                ?? Villa::where('statut', 'validee')->where('ville', $ligne->ville)->with('photos')->first();

            return [
                'ville'    => $ligne->ville,
                'nb'       => (int) $ligne->nb,
                'prix_min' => $planchers[$ligne->ville] ?? null,
                'photo'    => $vitrine?->photos->first()?->url,
                'photo_tailles' => (bool) $vitrine?->photos->first()?->tailles,
                'types'    => ($types[$ligne->ville] ?? collect())
                    ->map(fn ($t) => ['cle' => $t->cle, 'nb' => (int) $t->nb])->values(),
            ];
        });

        return response()->json($destinations);
    }

    /**
     * Les types de logement de l'accueil, en cartes (15 décembre 2026) : pour
     * chacun, le nombre d'annonces publiées et la photo de la plus récente.
     *
     * Une catégorie sans annonce publiée n'est pas renvoyée : une carte qui
     * mène à une liste vide use la confiance, comme une ville sans offre.
     */
    public function categoriesVitrine(): JsonResponse
    {
        $cartes = Categorie::actives()->get(['id', 'cle'])->map(function (Categorie $categorie) {
            $annonces = Villa::where('statut', 'validee')
                ->whereHas('logements', fn ($q) => $q->where('categorie_id', $categorie->id));

            $nb = (clone $annonces)->count();
            if ($nb === 0) {
                return null;
            }

            $vitrine = (clone $annonces)->has('photos')->with('photos')
                ->latest('villas.created_at')->orderByDesc('villas.id')->first();

            return [
                'cle'   => $categorie->cle,
                'nb'    => $nb,
                'photo' => $vitrine?->photos->first()?->url,
                'photo_tailles' => (bool) $vitrine?->photos->first()?->tailles,
            ];
        })->filter()->values();

        return response()->json($cartes);
    }

    /** Prix le plus bas de la villa ; $defaut place les villas sans tarif en fin de tri. */
    private function sousRequetePrix(string $defaut)
    {
        return DB::table('tarifs')
            ->selectRaw("coalesce(min(tarifs.prix), {$defaut})")
            ->join('logements', 'logements.id', '=', 'tarifs.logement_id')
            ->whereColumn('logements.villa_id', 'villas.id');
    }

    /** Note moyenne ; les villas sans avis passent derrière les villas notées. */
    private function sousRequeteNote()
    {
        return DB::table('avis')
            ->selectRaw('coalesce(avg(avis.note), -1)')
            ->whereColumn('avis.villa_id', 'villas.id');
    }

    /**
     * Restreint aux logements disponibles et libres sur la période :
     * ni réservation bloquante, ni plage marquée indisponible.
     */
    private function scopeLogementsLibres(Builder $query, string $debut, string $fin): Builder
    {
        return $query
            ->where('disponible', true)
            ->whereDoesntHave(
                'reservations',
                // Une recherche sur deux dates cherche des nuits.
                fn ($r) => $r->bloquante()->chevauchant($debut, $fin, $debut !== $fin)
            )
            ->whereDoesntHave('disponibilites', fn ($d) => $d
                ->where('disponible', false)
                ->where('date_debut', '<=', $fin)
                ->where('date_fin', '>=', $debut));
    }

    public function mesVillas(Request $request): JsonResponse
    {
        $villas = $request->user()->villas()
            ->with('photos')
            ->withMin('tarifs as prix_min', 'prix')
            ->withAvg('avis as note_moyenne', 'note')
            ->withCount('avis')
            ->latest()
            ->get();

        return response()->json($villas);
    }

    /**
     * Ouvre un brouillon.
     *
     * Un nom et une ville suffisent. Le reste s'ajoute étape par étape, et
     * chaque étape est enregistrée : l'abandon devient réversible au lieu
     * d'être empêché. Tant que l'annonce est un brouillon, elle n'existe ni
     * pour le public ni pour la modération.
     */
    public function store(VillaRequest $request): JsonResponse
    {
        $villa = $request->user()->villas()->create(
            $request->validated() + ['statut' => 'brouillon']
        );

        return response()->json($villa, 201);
    }

    /**
     * Soumet un brouillon à la modération.
     *
     * C'est **ici** que la complétude se vérifie, et nulle part ailleurs.
     * L'ancien formulaire l'exigeait à la création, ce qui revenait à refuser
     * de commencer tant qu'on n'avait pas fini.
     *
     * Ce qui est exigé est le minimum vendable : de quoi savoir ce qu'on loue
     * (un logement), à quel prix (une formule), et comment joindre le
     * propriétaire. Les photos n'en font pas partie — le plafond de cinq est
     * une limite de stockage, pas un seuil de qualité, et l'utilisateur a
     * explicitement écarté tout plancher.
     */
    public function publier(Request $request, Villa $villa): JsonResponse
    {
        if ($villa->user_id !== $request->user()->id) {
            return response()->json(['message' => "Cette annonce n'est pas la vôtre."], 403);
        }

        if ($villa->statut !== 'brouillon' && $villa->statut !== 'rejetee') {
            return response()->json([
                'message' => $villa->statut === 'validee'
                    ? 'Cette annonce est déjà en ligne.'
                    : 'Cette annonce est déjà soumise à validation.',
            ], 422);
        }

        $manques = $villa->ceQuiManque();

        if ($manques !== []) {
            // 422 avec le détail : l'écran affiche l'étape à reprendre plutôt
            // qu'un refus qui laisse chercher.
            return response()->json([
                'message' => 'Il manque encore quelque chose pour publier.',
                'manques' => $manques,
            ], 422);
        }

        $villa->update(['statut' => 'en_attente']);

        return response()->json($villa->fresh());
    }

    /**
     * Ce que gagne le propriétaire, et ce qui se pratique autour.
     *
     * Deux chiffres, à l'étape où il hésite le plus. Le **net** d'abord :
     * sans lui, il découvre la commission après la première réservation, ce
     * qui est le meilleur moyen de le perdre. La **fourchette locale**
     * ensuite, et seulement si elle veut dire quelque chose.
     *
     * ⚠️ Le seuil est le point à ne pas perdre. À Ziguinchor avec neuf
     * villas, une fourchette est une invention : un propriétaire qui fixe son
     * prix dessus le regrettera, et c'est nous qui le lui aurons soufflé. En
     * dessous du seuil, on ne renvoie rien — pas une médiane nationale, qui
     * serait fausse dans les deux sens entre Saly et la Casamance.
     */
    public function reperesDePrix(Request $request): JsonResponse
    {
        $donnees = $request->validate([
            'ville'          => 'required|string|max:100',
            'prix'           => 'sometimes|nullable|numeric|min:0',
            // Sans ces deux-là, la fourchette compare une piscine à la
            // journée avec une villa entière à la semaine. Le chiffre serait
            // exact et la comparaison absurde — c'est précisément le défaut
            // que le designer signalait.
            'type_tarif'     => 'sometimes|nullable|in:journee,nuitee,demi_journee,pass',
            'type_logement'  => 'sometimes|nullable|in:villa_entiere,appartement,residence,studio,chambre,hotel,auberge,piscine',
        ]);

        $seuil = (int) config('annonces.reperes_prix_minimum', 10);

        // La comparaison porte sur la ville reconnue : un propriétaire qui
        // écrit « Saly Velingara » doit voir ce qui se pratique à Saly, et non
        // une fourchette bâtie sur sa seule annonce.
        $ville = Ville::normaliser($donnees['ville'])['ville'];

        $prix = Tarif::query()
            ->when(filled($donnees['type_tarif'] ?? null),
                fn (Builder $q) => $q->where('type_tarif', $donnees['type_tarif']))
            ->whereHas('logement', fn (Builder $q) => $q
                ->when(filled($donnees['type_logement'] ?? null),
                    fn (Builder $l) => $l->where('type', $donnees['type_logement'])))
            ->whereHas('logement.villa', fn (Builder $q) => $q
                ->where('statut', 'validee')
                ->where('ville', 'like', $ville))
            ->orderBy('prix')
            ->pluck('prix')
            ->map(fn ($p) => (int) $p)
            ->values();

        $net = null;
        if (! blank($donnees['prix'] ?? null) && (int) $donnees['prix'] > 0) {
            $repartition = Commission::pour((int) $donnees['prix']);
            $net = [
                'proprietaire' => $repartition->montantProprietaire,
                'commission'   => $repartition->commission,
                'taux'         => round($repartition->taux * 100, 1),
            ];
        }

        if ($prix->count() < $seuil) {
            return response()->json([
                'ville'      => $ville,
                'comparable' => false,
                'annonces'   => $prix->count(),
                'seuil'      => $seuil,
                'net'        => $net,
            ]);
        }

        // Les extrêmes d'une petite population sont du bruit : une villa de
        // standing et un studio bradé écraseraient la fourchette. Les quartiles
        // décrivent ce qui se pratique vraiment.
        $quartile = function (float $position) use ($prix) {
            $rang = ($prix->count() - 1) * $position;
            $bas = (int) floor($rang);
            $haut = (int) ceil($rang);

            return $bas === $haut
                ? $prix[$bas]
                : (int) round($prix[$bas] + ($prix[$haut] - $prix[$bas]) * ($rang - $bas));
        };

        return response()->json([
            'ville'      => $ville,
            'comparable' => true,
            'annonces'   => $prix->count(),
            'bas'        => $quartile(0.25),
            'haut'       => $quartile(0.75),
            'median'     => $quartile(0.5),
            'net'        => $net,
        ]);
    }

    public function show(Request $request, Villa $villa): JsonResponse
    {
        // Une villa en attente ou rejetée ne doit pas être publiquement
        // consultable : sinon la modération admin ne protège rien. Le
        // propriétaire et l'admin y accèdent pour la prévisualisation.
        if ($villa->statut !== 'validee' && ! $this->peutPrevisualiser($request, $villa)) {
            throw new NotFoundHttpException();
        }

        $villa->load([
                  'logements.tarifs', 'photos',
                  // Par colonnes : la relation entière servait au public
                  // l'adresse et le numéro de chaque auteur d'avis.
                  'avis.client:id,name,avatar',
                  // Le propriétaire est réduit à ce qu'un visiteur a besoin de
                  // savoir : qui loue. Sans cette restriction, la relation
                  // partait entière — email et téléphone personnel compris,
                  // sur une route publique et sans authentification.
                  'proprietaire:id,name,avatar',
              ])
              ->loadMin('tarifs as prix_min', 'prix')
              ->loadAvg('avis as note_moyenne', 'note')
              ->loadCount('avis');

        // Le numéro de la villa ne s'affiche qu'à ceux qu'il concerne. Publié,
        // il permet d'appeler et de convenir d'un séjour hors plateforme : la
        // commission s'évapore, et la réservation n'est plus tracée — donc ni
        // avis vérifié, ni recours en cas de litige.
        //
        // Le client le reçoit une fois sa réservation confirmée, par email et
        // sur sa fiche de réservation ; d'ici là, la messagerie sert à poser
        // ses questions.
        $villa->avis->each->masquerLeNomComplet();

        if (! $this->peutPrevisualiser($request, $villa)) {
            $villa->makeHidden('telephone');
        }

        return response()->json($villa->append('encaisse_par_la_plateforme'));
    }

    /**
     * Dates déjà occupées pour chaque logement de la villa, afin que le client
     * choisisse ses dates en connaissance de cause plutôt que de découvrir le
     * conflit après soumission.
     */
    public function occupation(Villa $villa): JsonResponse
    {
        abort_if($villa->statut !== 'validee', 404);

        $logementIds = $villa->logements()->pluck('id');

        $reservations = Reservation::whereIn('logement_id', $logementIds)
            ->bloquante()
            ->where('date_fin', '>=', now()->toDateString())
            ->with('tarif:id,type_tarif', 'logement:id,jour_de_battement')
            ->get(['logement_id', 'tarif_id', 'date_debut', 'date_fin']);

        $blocages = \App\Models\Disponibilite::whereIn('logement_id', $logementIds)
            ->where('disponible', false)
            ->where('date_fin', '>=', now()->toDateString())
            ->get(['logement_id', 'date_debut', 'date_fin']);

        return response()->json(
            $reservations->concat($blocages)
                ->groupBy('logement_id')
                ->map(fn ($plages) => $plages->map(fn ($p) => [
                    'date_debut' => $p->date_debut instanceof \DateTimeInterface
                        ? $p->date_debut->format('Y-m-d') : $p->date_debut,
                    'date_fin'   => $p->date_fin instanceof \DateTimeInterface
                        ? $p->date_fin->format('Y-m-d') : $p->date_fin,
                    // Des nuitées : on peut arriver le jour du départ, et partir le jour de l'arrivée.
                    'bords_libres' => $p instanceof Reservation
                        && $p->tarif?->type_tarif === 'nuitee' && ! $p->logement?->jour_de_battement,
                ])->values())
        );
    }

    public function update(VillaRequest $request, Villa $villa): JsonResponse
    {
        $this->authorize('update', $villa);
        $villa->fill($request->validated());

        // Une position saisie à la main est celle du logement : elle remplace
        // le centre du quartier posé par `PositionApprochee`.
        if ($villa->isDirty(['latitude', 'longitude']) && $villa->latitude !== null && $villa->longitude !== null) {
            $villa->position_approximative = false;
        }
        $villa->save();

        if ($villa->wasChanged(['nom', 'description', 'adresse'])) {
            Relecture::signaler($villa);
        }

        return response()->json($villa);
    }

    public function destroy(Villa $villa): JsonResponse
    {
        $this->authorize('delete', $villa);

        // Ce qu'on doit au propriétaire ou au client se lit sur les réservations
        // de cette annonce : elles ne disparaissent pas avec elle.
        if ($obstacle = Suppression::obstacle(Suppression::deLAnnonce($villa))) {
            return response()->json([
                'message' => $obstacle === Suppression::ARGENT
                    ? 'Cette annonce a des réservations payées : elle ne se supprime pas. Retirez-la plutôt de la vente.'
                    : 'Un séjour est prévu ou demandé sur cette annonce : répondez-y avant de la supprimer.',
            ], 409);
        }

        Suppression::annonce($villa);

        return response()->json(['message' => 'Villa supprimée.']);
    }

    /**
     * La route est publique : le jeton éventuel doit être résolu explicitement
     * sur le garde sanctum, sinon $request->user() renverrait toujours null.
     */
    private function peutPrevisualiser(Request $request, Villa $villa): bool
    {
        $user = $request->user() ?? auth('sanctum')->user();

        return $user !== null
            && ($user->id === $villa->user_id || $user->role === 'admin');
    }
}
