<?php

namespace App\Http\Requests;

use App\Models\Villa;
use App\Services\Ville;
use Illuminate\Foundation\Http\FormRequest;

class VillaRequest extends FormRequest
{
    public function authorize(): bool
    {
        if ($this->user()?->role !== 'proprietaire') {
            return false;
        }

        $villa = $this->route('villa');
        if ($villa instanceof Villa) {
            return $this->user()->id === $villa->user_id;
        }

        return true;
    }

    /**
     * Seuls le nom et la ville sont exigés ici.
     *
     * Ce n'est pas un relâchement : la vérification n'a pas disparu, elle
     * s'est **déplacée à la publication** (`VillaController::publier`). Une
     * annonce incomplète existe désormais comme brouillon — invisible du
     * public et absente de la file de modération — et rien d'incomplet ne
     * peut être soumis.
     *
     * L'ancien formulaire exigeait tout d'un coup. Un propriétaire qui
     * s'arrêtait au milieu perdait sa saisie, et on ne le revoyait pas : la
     * perte ne se mesure nulle part, puisque personne ne vient se plaindre
     * d'une annonce qu'il n'a pas créée.
     */
    public function rules(): array
    {
        return [
            'nom'         => 'required|string|max:255',
            'ville'       => 'required|string|max:100',
            'quartier'    => 'sometimes|nullable|string|max:100',
            'description' => 'sometimes|nullable|string|max:5000',
            'adresse'     => 'sometimes|nullable|string|max:255',
            'latitude'    => 'nullable|numeric|between:-90,90',
            'longitude'   => 'nullable|numeric|between:-180,180',
            'telephone'   => 'sometimes|nullable|string|max:50',
        ];
    }

    /**
     * La ville se range **ici**, à l'entrée.
     *
     * Elle était saisie librement, et six annonces ont suffi à produire six
     * destinations pour deux lieux : « Saly », « Saly bambara », « Saly
     * velingara », « Saly derrière rdc », « Mbour Saly », « Dakar ».
     *
     * Normaliser dans le formulaire n'aurait protégé que ce formulaire —
     * l'application mobile écrit par la même API, et un futur client aussi.
     *
     * Ce qui dépasse la ville devient le quartier, et **un quartier déjà
     * renseigné n'est jamais écrasé** : sans cette précaution, chaque
     * enregistrement d'étape de la publication (qui renvoie le nom et la ville,
     * jamais le quartier) effacerait la précision du propriétaire.
     */
    protected function prepareForValidation(): void
    {
        if ($this->has('ville')) {
            ['ville' => $ville, 'quartier' => $quartier] = Ville::normaliser($this->input('ville'));

            $this->merge(['ville' => $ville]);

            if ($quartier !== null && blank($this->input('quartier'))) {
                $this->merge(['quartier' => $quartier]);
            }
        }

        // Le quartier saisi à part passait tel quel : « Malika plage », « Thies » à Thiès.
        if ($this->filled('quartier')) {
            $this->merge(['quartier' => Ville::quartierPropre($this->input('quartier'), $this->input('ville'))]);
        }
    }
}
