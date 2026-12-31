<?php

namespace App\Notifications;

use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

/** Le contrôle de la nuit a trouvé une écriture qui ne tombe pas juste. */
class ComptesAVerifier extends Notification implements ShouldQueue
{
    use Queueable;

    /** @param list<string> $ecarts */
    public function __construct(public array $ecarts) {}

    public function via(object $notifiable): array
    {
        return ['mail'];
    }

    public function toMail(object $notifiable): MailMessage
    {
        $mail = (new MailMessage)
            ->subject('Les comptes de PasseTemps ne tombent pas juste')
            ->greeting('Bonjour '.$notifiable->name.',')
            ->line('Le contrôle automatique des comptes a trouvé ceci :');

        foreach (array_slice($this->ecarts, 0, 10) as $ecart) {
            $mail->line('— '.$ecart);
        }

        return $mail
            ->line('Rien n’a été modifié. Regardez ces dossiers avant tout versement.')
            ->action('Ouvrir la console', rtrim(config('app.frontend_url'), '/').'/admin');
    }
}
