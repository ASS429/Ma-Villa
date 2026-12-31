<?php

namespace App\Services;

use App\Models\Villa;

/**
 * Une annonce déjà en ligne change sans repasser par la validation : la remettre en attente
 * pour une virgule la ferait disparaître de la recherche. On la laisse, et la console propose
 * de la relire — d'abord celles qui invitent à réserver sans nous.
 */
final class Relecture
{
    /**
     * Un numéro (d'ici, ou avec indicatif), une adresse, un lien, « WhatsApp », « appelez-moi ».
     * Les prix écrits en chiffres espacés n'en sont pas : « 150 000 F » ne commence pas ainsi.
     */
    private const COORDONNEES = '~(?<!\d)(?:7[05678]|33|30)(?:[\s.\-]*\d){7}(?!\d)|(?:\+|\b00)\d(?:[\s.\-]*\d){7,}'
        .'|[\w.+-]+@[\w-]+\.\w|https?://|www\.|wa\.me|whats\s*app|\b(?:appelez|contactez|joignez|écrivez)[-\s](?:moi|nous)\b~iu';

    /** Le propriétaire vient de changer le texte ou les photos. */
    public static function signaler(Villa $villa): void
    {
        if ($villa->statut === 'validee') {
            $villa->forceFill(['modifiee_apres_validation_le' => now()])->save();
        }
    }

    public static function invitentAReserverSansNous(?string ...$textes): bool
    {
        // Notre propre adresse n'est pas une fuite.
        $texte = preg_replace('~(?:https?://)?(?:www\.)?passetemps\.sn\S*~iu', '', implode("\n", array_filter($textes)));

        return preg_match(self::COORDONNEES, (string) $texte) === 1;
    }

    /** Le texte de l'annonce et celui de ses logements : le numéro se glisse où on ne le cherche pas. */
    public static function aDesCoordonnees(Villa $villa): bool
    {
        return self::invitentAReserverSansNous(
            $villa->nom, $villa->description, $villa->adresse,
            ...$villa->logements->flatMap(fn ($l) => [$l->nom, $l->description])->all(),
        );
    }
}
