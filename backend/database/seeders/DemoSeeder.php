<?php

namespace Database\Seeders;

use App\Models\Rol;
use App\Models\Usuario;
use App\Services\Cobros;
use Illuminate\Database\Seeder;

/** Datos de prueba (los usan los tests): 4 usuarios *@tvu.test con clave123 y dos cotizaciones.
 *  Para cargarlos a mano: php artisan db:seed --class=DemoSeeder */
class DemoSeeder extends Seeder
{
    public function run(): void
    {
        if (! Rol::exists()) {
            $this->call(DatabaseSeeder::class);
        }
        [$director, $encargado, $cliente] = array_map(fn ($n) => Rol::where('nombre', $n)->firstOrFail(), ['Director', 'Encargado', 'Cliente']);

        $u = fn (Rol $rol, string $nombres, string $apellidos, string $email) => Usuario::create([
            'rol_id' => $rol->id, 'nombres' => $nombres, 'apellidos' => $apellidos, 'email' => $email,
            'ci_nit' => (string) random_int(1000000, 9999999), 'telefono' => '7'.random_int(1000000, 9999999), 'password' => 'clave123',
        ]);
        $dir = $u($director, 'Elvis', 'Arias', 'director@tvu.test');
        $u($encargado, 'Ana', 'Rojas', 'encargado@tvu.test');
        $cli = $u($cliente, 'Juan', 'Pérez', 'cliente@tvu.test');
        $cli2 = $u($cliente, 'Carla', 'Méndez', 'carla@tvu.test');

        // Una cotización al contado y otra en 3 cuotas, para que las estadísticas no salgan vacías.
        $cobros = app(Cobros::class);
        $c1 = $cobros->crearCotizacion($cli, $dir, 'contado', 1, [['servicio_id' => 1, 'cantidad' => 2]]);
        $cobros->aprobar($c1);
        $cobros->registrarEfectivo($c1->cuotas()->first(), $dir);
        $c2 = $cobros->crearCotizacion($cli2, $dir, 'cuotas', 3, [['servicio_id' => 7, 'cantidad' => 1], ['servicio_id' => 3, 'cantidad' => 3]]);
        $cobros->aprobar($c2);
    }
}
