<?php

use Illuminate\Support\Facades\Route;

// L'API n'a pas de page d'accueil : qui l'ouvre dans un navigateur cherche le site.
Route::redirect('/', rtrim((string) config('app.frontend_url'), '/') ?: 'https://passetemps.sn');
