<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/** El cliente puede editar y eliminar sus cotizaciones mientras no estén aprobadas (los contratos solo los borra el canal). */
return new class extends Migration
{
    private const NUEVOS = ['cotizaciones.editar', 'cotizaciones.eliminar'];

    public function up(): void
    {
        foreach (DB::table('roles')->where('solo_propios', true)->get(['id', 'permisos']) as $rol) {
            $permisos = array_values(array_unique(array_merge(json_decode($rol->permisos ?: '[]', true), self::NUEVOS)));
            DB::table('roles')->where('id', $rol->id)->update(['permisos' => json_encode($permisos)]);
        }
    }

    public function down(): void
    {
        foreach (DB::table('roles')->where('solo_propios', true)->get(['id', 'permisos']) as $rol) {
            $permisos = array_values(array_diff(json_decode($rol->permisos ?: '[]', true), self::NUEVOS));
            DB::table('roles')->where('id', $rol->id)->update(['permisos' => json_encode($permisos)]);
        }
    }
};
