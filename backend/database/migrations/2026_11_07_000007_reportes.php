<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

// Página de Reportes (cotizaciones, ingresos, por cobrar, servicios, pautas, accesos y recursos) y la Bitácora vuelve a su nombre.
return new class extends Migration
{
    public function up(): void
    {
        if (! DB::table('roles')->exists()) {
            return;   // instalación nueva: el DatabaseSeeder ya crea el permiso y el menú
        }
        $permiso = DB::table('permisos')->where('nombre', 'reportes.ver')->value('id')
            ?? DB::table('permisos')->insertGetId(['nombre' => 'reportes.ver', 'modulo' => 'reportes', 'descripcion' => 'Ver, imprimir y exportar reportes']);
        foreach (DB::table('roles')->whereIn('nombre', ['Director', 'Encargado'])->pluck('id') as $rol) {
            DB::table('rol_permiso')->insertOrIgnore(['rol_id' => $rol, 'permiso_id' => $permiso]);
        }

        DB::table('menus')->where('ruta', '/bitacora')->update(['titulo' => 'Bitácora', 'orden' => 2]);
        $grupo = DB::table('menus')->where('ruta', '/bitacora')->value('padre_id');
        if ($grupo && ! DB::table('menus')->where('ruta', '/reportes')->exists()) {
            DB::table('menus')->insert(['padre_id' => $grupo, 'titulo' => 'Reportes', 'ruta' => '/reportes', 'orden' => 1, 'permiso_id' => $permiso, 'created_at' => now(), 'updated_at' => now()]);
        }
    }

    public function down(): void {}
};
