<?php

use App\Http\Controllers\ScrapingController;
use App\Models\Pauta;
use App\Models\Rol;
use App\Services\Scraper;
use Illuminate\Support\Facades\Schedule;
use App\Models\Usuario;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rules\Password;

/** Crea el primer usuario con rol Director (acceso total por la matriz). Uso: php artisan crear:director */
Artisan::command('crear:director', function () {
    $rol = Rol::where('nombre', 'Director')->first();
    if (! $rol) {
        $this->error('No existe el rol Director. Primero ejecute: php artisan migrate:fresh --seed');

        return 1;
    }

    $datos = [
        'nombres' => $this->ask('Nombres'),
        'apellidos' => $this->ask('Apellidos'),
        'email' => $this->ask('Correo'),
        'ci_nit' => $this->ask('CI/NIT'),
        'telefono' => $this->ask('Teléfono (8 dígitos)'),
        'password' => $this->secret('Contraseña (mín. 8, con letras y números)'),
        'password_confirmation' => $this->secret('Repita la contraseña'),
    ];

    // Las mismas reglas (y mensajes en español) que el registro de la web
    $v = Validator::make($datos, [
        'nombres' => ['required', 'string', 'max:80', 'regex:/^[\pL\s]+$/u'],
        'apellidos' => ['required', 'string', 'max:80', 'regex:/^[\pL\s]+$/u'],
        'email' => ['required', 'email', 'max:120', 'unique:usuarios,email'],
        'ci_nit' => ['required', 'digits_between:5,15'],
        'telefono' => ['required', 'digits:8'],
        'password' => ['required', 'confirmed', Password::min(8)->letters()->numbers()],
    ]);
    if ($v->fails()) {
        foreach ($v->errors()->all() as $error) {
            $this->error($error);
        }

        return 1;
    }

    $datos = $v->validated();
    $u = Usuario::create($datos + ['rol_id' => $rol->id]);
    $this->info("Director creado: {$u->email}. Ya puede ingresar en la web.");

    return 0;
})->purpose('Crear el usuario Director (superadmin del sistema)');

/** Scraping programado: captura las métricas de todas las pautas publicadas. Uso: php artisan scraping:metricas */
Artisan::command('scraping:metricas', function (Scraper $scraper) {
    $ok = $sin = 0;
    foreach (Pauta::where('estado', 'publicada')->whereNotNull('url_publicacion')->get() as $pauta) {
        ScrapingController::capturarPauta($scraper, $pauta) ? $ok++ : $sin++;
    }
    $this->info("Métricas capturadas: $ok. Sin cifras públicas: $sin.");
})->purpose('Capturar por scraping las métricas de las pautas publicadas');

// Cada hora (requiere "php artisan schedule:work" corriendo, o el cron del servidor con "schedule:run")
Schedule::command('scraping:metricas')->hourly();

/** Consulta a PagoFácil los QR pendientes (últimos 7 días): confirma los pagados aunque el callback no llegue. */
Artisan::command('pagos:verificar', function (\App\Services\Cobros $cobros) {
    $this->info('Pagos QR confirmados: '.$cobros->verificarPendientes().'.');
})->purpose('Confirmar los pagos QR que PagoFácil ya registra como pagados');

// PagoFácil pide consultar cada 10 s (requiere "php artisan schedule:work" corriendo)
Schedule::command('pagos:verificar')->everyTenSeconds()->withoutOverlapping();
