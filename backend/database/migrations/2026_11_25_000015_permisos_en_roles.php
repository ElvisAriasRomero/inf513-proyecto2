<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Los permisos de cada rol pasan a una lista dentro de "roles" (["cotizaciones.ver", ...]) y el menú queda en el código.
 * Se copian los permisos actuales de la matriz y se borran las tablas permisos, rol_permiso y menus.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('roles', fn (Blueprint $t) => $t->json('permisos')->default('[]'));

        foreach (DB::table('roles')->pluck('id') as $rol) {
            $permisos = DB::table('rol_permiso')->join('permisos', 'permisos.id', '=', 'rol_permiso.permiso_id')
                ->where('rol_permiso.rol_id', $rol)->orderBy('permisos.id')->pluck('permisos.nombre')->all();
            DB::table('roles')->where('id', $rol)->update(['permisos' => json_encode($permisos)]);
        }

        Schema::dropIfExists('menus');
        Schema::dropIfExists('rol_permiso');
        Schema::dropIfExists('permisos');
    }

    public function down(): void
    {
        // ponytail: no se recrean las tablas viejas; para volver atrás, restaurar un respaldo de la base
        Schema::table('roles', fn (Blueprint $t) => $t->dropColumn('permisos'));
    }
};
