<?php

namespace App\Notifications;

use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;
use Illuminate\Support\Carbon;

/** Prévient les administrateurs que l'un d'eux vient de se connecter. */
class ConnexionAdministrateur extends Notification implements ShouldQueue
{
    use Queueable;

    public function __construct(
        public string $nom,
        public string $appareil,
        public string $ip,
        public Carbon $quand,
    ) {}

    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        return (new MailMessage)
            ->subject('Connexion à l’administration PasseTemps')
            ->greeting('Bonjour '.$notifiable->name.',')
            ->line("{$this->nom} vient de se connecter à l’administration, le {$this->quand->format('d/m/Y à H:i')}.")
            ->line("Appareil : {$this->appareil}")
            ->line("Adresse IP : {$this->ip}")
            ->line('Si cette connexion ne vous dit rien, changez tout de suite le mot de passe de ce compte : toutes ses autres sessions se ferment.')
            ->action('Mot de passe oublié', rtrim(config('app.frontend_url'), '/').'/mot-de-passe-oublie');
    }
}
