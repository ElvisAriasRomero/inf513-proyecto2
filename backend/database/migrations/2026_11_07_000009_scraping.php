<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

// Scraping: páginas externas que usan el nombre del canal sin ser cuentas oficiales (CU6 del Proyecto 1).
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('paginas_detectadas', function (Blueprint $t) {
            $t->id();
            $t->string('red_social', 20);
            $t->string('nombre_pagina', 255);
            $t->string('url', 500)->unique();
            $t->string('palabra_clave', 80);
            $t->unsignedInteger('seguidores')->default(0);
            $t->string('estado', 12)->default('detectada'); // detectada | denunciada | descartada
            $t->foreignId('revisado_por')->nullable()->constrained('usuarios')->nullOnDelete();
            $t->timestamps();
        });

        // Base que ya tiene datos: permisos (Director y Encargado) y opción del menú. En una instalación nueva lo hace el seeder.
        if (! DB::table('roles')->exists()) {
            return;
        }
        $roles = DB::table('roles')->whereIn('nombre', ['Director', 'Encargado'])->pluck('id');
        foreach (['ver' => 'Ver páginas sospechosas', 'buscar' => 'Buscar páginas sospechosas en las redes', 'revisar' => 'Denunciar o descartar páginas'] as $accion => $desc) {
            $id = DB::table('permisos')->insertGetId(['nombre' => "paginas.$accion", 'modulo' => 'paginas', 'descripcion' => $desc]);
            foreach ($roles as $rol) {
                DB::table('rol_permiso')->insert(['rol_id' => $rol, 'permiso_id' => $id]);
            }
        }
        $grupo = DB::table('menus')->where('ruta', '/cotizaciones')->value('padre_id');
        if ($grupo) {
            DB::table('menus')->insert(['padre_id' => $grupo, 'titulo' => 'Páginas sospechosas', 'ruta' => '/paginas', 'orden' => 5,
                'permiso_id' => DB::table('permisos')->where('nombre', 'paginas.ver')->value('id'), 'created_at' => now(), 'updated_at' => now()]);
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('paginas_detectadas');
    }
};
