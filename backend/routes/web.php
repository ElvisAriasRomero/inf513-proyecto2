<?php

use Illuminate\Support\Facades\Route;

// Solo API: la web es el frontend en React. La raíz responde qué es este servidor.
Route::get('/', fn () => ['api' => 'Publicidad Canal 11 TVU - UAGRM', 'rutas' => '/api/...']);
