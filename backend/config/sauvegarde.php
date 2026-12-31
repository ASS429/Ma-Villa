<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Copie quotidienne de la base
    |--------------------------------------------------------------------------
    |
    | Le serveur ne connaît que la clé publique : il ferme les copies, il ne sait
    | pas les ouvrir. Qui volerait ses variables n'y lirait rien. La clé privée
    | reste chez l'exploitant, en deux endroits ; sans elle, une copie est perdue.
    |
    |   php artisan passetemps:cles-de-sauvegarde <fichier hors du dépôt>
    |
    | Le compartiment (`filesystems.disks.sauvegardes`) est privé et distinct de
    | celui des photos, qui est public. Il efface seul les copies anciennes.
    |
    */

    'cle_publique' => env('SAUVEGARDE_CLE_PUBLIQUE'),

];
