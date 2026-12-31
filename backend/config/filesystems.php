<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Default Filesystem Disk
    |--------------------------------------------------------------------------
    |
    | Here you may specify the default filesystem disk that should be used
    | by the framework. The "local" disk, as well as a variety of cloud
    | based disks are available to your application for file storage.
    |
    */

    'default' => env('FILESYSTEM_DISK', 'local'),

    /*
    |--------------------------------------------------------------------------
    | Disque des médias
    |--------------------------------------------------------------------------
    |
    | Photos et vidéos des annonces. En production ce disque doit être un
    | stockage objet : le système de fichiers d'un conteneur est réinitialisé à
    | chaque déploiement, ce qui ferait disparaître toutes les photos mises en
    | ligne par les propriétaires (les lignes en base survivraient, les images
    | renverraient 404).
    |
    | Cloudflare R2, Backblaze B2 et AWS S3 utilisent tous le pilote « s3 ».
    |
    */

    'media' => env('MEDIA_DISK', env('FILESYSTEM_DISK', 'public')),

    /*
    |--------------------------------------------------------------------------
    | Filesystem Disks
    |--------------------------------------------------------------------------
    |
    | Below you may configure as many filesystem disks as necessary, and you
    | may even configure multiple disks for the same driver. Examples for
    | most supported storage drivers are configured here for reference.
    |
    | Supported drivers: "local", "ftp", "sftp", "s3"
    |
    */

    'disks' => [

        'local' => [
            'driver' => 'local',
            'root' => storage_path('app/private'),
            'serve' => true,
            'throw' => false,
            'report' => false,
        ],

        'public' => [
            'driver' => 'local',
            'root' => storage_path('app/public'),
            'url' => rtrim(env('APP_URL', 'http://localhost'), '/').'/storage',
            'visibility' => 'public',
            'throw' => false,
            'report' => false,
        ],

        's3' => [
            'driver' => 's3',
            'key' => env('AWS_ACCESS_KEY_ID'),
            'secret' => env('AWS_SECRET_ACCESS_KEY'),
            'region' => env('AWS_DEFAULT_REGION'),
            'bucket' => env('AWS_BUCKET'),
            'url' => env('AWS_URL'),
            'endpoint' => env('AWS_ENDPOINT'),
            'use_path_style_endpoint' => env('AWS_USE_PATH_STYLE_ENDPOINT', false),
            'throw' => false,
            'report' => false,
        ],

        // Les copies de la base (config/sauvegarde.php) : un compartiment privé et des clés
        // à elles, jamais celles des photos. `throw` : une copie qui n'arrive pas est une panne.
        'sauvegardes' => [
            'driver' => 's3',
            'key' => env('SAUVEGARDE_CLE_ACCES'),
            'secret' => env('SAUVEGARDE_CLE_SECRETE'),
            'region' => 'auto',
            'bucket' => env('SAUVEGARDE_COMPARTIMENT'),
            'endpoint' => env('SAUVEGARDE_ADRESSE'),
            'use_path_style_endpoint' => true,
            'throw' => true,
            'report' => false,
        ],

    ],

    /*
    |--------------------------------------------------------------------------
    | Symbolic Links
    |--------------------------------------------------------------------------
    |
    | Here you may configure the symbolic links that will be created when the
    | `storage:link` Artisan command is executed. The array keys should be
    | the locations of the links and the values should be their targets.
    |
    */

    'links' => [
        public_path('storage') => storage_path('app/public'),
    ],

];
