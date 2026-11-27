<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

// Las estadísticas del negocio se muestran en el Dashboard: se quita su opción propia del menú.
return new class extends Migration
{
    public function up(): void
    {
        DB::table('menus')->where('ruta', '/estadisticas/negocio')->delete();
        DB::table('permisos')->where('nombre', 'estadisticas.negocio')->update(['descripcion' => 'Ver las estadísticas del negocio en el Dashboard']);
    }

    public function down(): void {}
};
