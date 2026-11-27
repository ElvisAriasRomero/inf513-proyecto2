<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

// Se quitan las pantallas "Matriz de acceso" y "Menú". La matriz (rol_permiso) y el menú (menus) siguen en la base
// y siguen funcionando: deciden qué ve y qué puede hacer cada rol.
return new class extends Migration
{
    public function up(): void
    {
        DB::table('menus')->whereIn('ruta', ['/matriz', '/menus'])->delete();
        DB::table('permisos')->where('nombre', 'like', 'matriz.%')->orWhere('nombre', 'like', 'menus.%')->delete();   // rol_permiso en cascada
    }

    public function down(): void {}
};
