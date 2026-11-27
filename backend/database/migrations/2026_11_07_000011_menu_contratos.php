<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

// Una cotización aprobada pasa a llamarse Contrato: opción "Contratos" en el menú, debajo de "Cotizaciones".
return new class extends Migration
{
    public function up(): void
    {
        $cot = DB::table('menus')->where('ruta', '/cotizaciones')->first();
        if (! $cot || DB::table('menus')->where('ruta', '/contratos')->exists()) {
            return;   // instalación nueva: lo crea el seeder
        }
        DB::table('menus')->where('padre_id', $cot->padre_id)->where('orden', '>', $cot->orden)->increment('orden');
        DB::table('menus')->insert(['padre_id' => $cot->padre_id, 'titulo' => 'Contratos', 'ruta' => '/contratos', 'orden' => $cot->orden + 1,
            'permiso_id' => $cot->permiso_id, 'created_at' => now(), 'updated_at' => now()]);
    }

    public function down(): void
    {
        DB::table('menus')->where('ruta', '/contratos')->delete();
    }
};
