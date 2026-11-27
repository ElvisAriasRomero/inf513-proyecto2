<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/** El cliente no aprueba su propia cotización: espera a que la apruebe el Director o el Encargado. */
return new class extends Migration
{
    public function up(): void
    {
        DB::table('rol_permiso')
            ->whereIn('rol_id', DB::table('roles')->where('solo_propios', true)->select('id'))
            ->whereIn('permiso_id', DB::table('permisos')->where('nombre', 'cotizaciones.aprobar')->select('id'))
            ->delete();
    }

    public function down(): void
    {
        // No se devuelve el permiso: el cliente nunca debió poder aprobarse solo
    }
};
