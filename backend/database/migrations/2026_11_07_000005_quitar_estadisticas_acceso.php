<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

// Las estadísticas de acceso pasan a un resumen arriba de la Bitácora: se quita su opción del menú y su permiso.
return new class extends Migration
{
    public function up(): void
    {
        DB::table('menus')->where('ruta', '/estadisticas/accesos')->delete();
        DB::table('menus')->where('ruta', '/bitacora')->update(['titulo' => 'Bitácora y accesos']);
        DB::table('permisos')->where('nombre', 'estadisticas.accesos')->delete();   // rol_permiso en cascada
    }

    public function down(): void {}
};
