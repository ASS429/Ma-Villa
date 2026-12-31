<?php

namespace App\Models;

use App\Notifications\ReinitialiserMotDePasse;
use App\Notifications\VerifierAdresseEmail;
use App\Services\Telephone;
use Database\Factories\UserFactory;
use Illuminate\Contracts\Auth\MustVerifyEmail;
use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;
use Laravel\Sanctum\HasApiTokens;
use Laravel\Sanctum\PersonalAccessToken;

class User extends Authenticatable implements MustVerifyEmail
{
    /** @use HasFactory<UserFactory> */
    use HasApiTokens, HasFactory, Notifiable;

    protected $fillable = ['name', 'email', 'password', 'role', 'phone', 'avatar'];

    /**
     * `preferences_notification` reste hors de `$fillable` : elle ne se pose
     * que par le service qui l'assainit, jamais par une requête de profil.
     * Sinon un compte pourrait couper une notification verrouillée en passant
     * par la mise à jour de son nom.
     */
    /**
     * `phone_normalise` est une colonne de travail : elle ne sert qu'à
     * comparer un numéro à la connexion. La servir donnerait deux formes du
     * même champ à toute interface, qui finirait par afficher la mauvaise.
     */
    protected $hidden = ['password', 'remember_token', 'phone_normalise'];

    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'preferences_notification' => 'array',
        ];
    }

    /**
     * L'adresse s'enregistre en minuscules, d'où qu'elle vienne. PostgreSQL
     * compare à la casse près : « Awa@gmail.com » inscrite ne se connectait
     * pas en tapant « awa@gmail.com », et les deux pouvaient ouvrir deux comptes.
     */
    protected function email(): Attribute
    {
        return Attribute::make(set: fn (?string $adresse) => $adresse === null ? null : Str::lower(trim($adresse)));
    }

    /* ══ Le numéro comme identifiant ══════════════════════════════ */

    /**
     * Forme canonique d'un numéro : chiffres seulement, indicatif local retiré.
     *
     * « +221 77 123 45 67 », « 00221 77 123 45 67 », « 77 123 45 67 » et
     * « 221771234567 » désignent la même ligne. Sans cette réduction, se
     * connecter demanderait de retaper le numéro exactement comme il a été
     * saisi des mois plus tôt — espaces compris. La lecture elle-même vit dans
     * `Telephone`, que partagent le paiement et les reversements.
     *
     * Renvoie `null` quand il ne reste pas de quoi identifier quoi que ce
     * soit — un champ vide, ou trois chiffres tapés par erreur.
     */
    public static function normaliserNumero(?string $numero): ?string
    {
        $chiffres = Telephone::local($numero, (string) config('auth.indicatif_local', '221'));

        return strlen($chiffres) >= 6 ? $chiffres : null;
    }

    /**
     * La forme canonique suit le numéro, toujours.
     *
     * Passer par un mutateur plutôt que par les contrôleurs : le numéro se
     * pose à l'inscription, au profil, par un peuplement et par la console.
     * Quatre chemins, dont un seul oublié suffirait à laisser un compte
     * inaccessible par son numéro sans que rien ne le signale.
     */
    public function setPhoneAttribute(?string $valeur): void
    {
        // Nettoyé, pas reformaté : un numéro collé depuis WhatsApp porte des
        // marques invisibles qui s'afficheraient en carrés dans la console.
        $valeur = Telephone::nettoyer($valeur);

        $this->attributes['phone'] = $valeur === '' ? null : $valeur;
        $this->attributes['phone_normalise'] = self::normaliserNumero($valeur);
    }

    /* ══ La session ════════════════════════════════════════════════ */

    /**
     * Une session s'éteint quand on ne s'en sert plus : un appareil prêté ou
     * perdu n'ouvre pas le compte indéfiniment. Celle d'un administrateur,
     * qui voit tous les clients et l'argent, dure moins.
     */
    private function finDeSession(): Carbon
    {
        return now()->addDays($this->role === 'admin' ? 7 : 60);
    }

    public function ouvrirUneSession(): string
    {
        return $this->createToken('auth_token', ['*'], $this->finDeSession())->plainTextToken;
    }

    /** À chaque visite, au plus une écriture par jour : qui revient n'est jamais déconnecté. */
    public function prolongerLaSession(): void
    {
        $jeton = $this->currentAccessToken();
        $fin = $this->finDeSession();

        if ($jeton instanceof PersonalAccessToken && ($jeton->expires_at === null || $jeton->expires_at->lt($fin->copy()->subDay()))) {
            $jeton->forceFill(['expires_at' => $fin])->save();
        }
    }

    /** Emails transactionnels en français, pointant vers le front. */
    public function sendPasswordResetNotification($token): void
    {
        $this->notify(new ReinitialiserMotDePasse($token));
    }

    public function sendEmailVerificationNotification(): void
    {
        $this->notify(new VerifierAdresseEmail());
    }

    /** @return HasMany<Villa, $this> */
    public function villas(): HasMany
    {
        return $this->hasMany(Villa::class);
    }

    /** @return HasMany<Reservation, $this> */
    public function reservations(): HasMany
    {
        return $this->hasMany(Reservation::class);
    }

    /** @return HasMany<Avis, $this> */
    public function avis(): HasMany
    {
        return $this->hasMany(Avis::class);
    }

    /** @return HasMany<Favori, $this> */
    public function favoris(): HasMany
    {
        return $this->hasMany(Favori::class);
    }
}
