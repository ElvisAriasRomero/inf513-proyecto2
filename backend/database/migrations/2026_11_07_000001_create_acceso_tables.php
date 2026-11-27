<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Usuarios, roles, matriz de acceso, menú dinámico, bitácora y contador de visitas.
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('roles', function (Blueprint $t) {
            $t->id();
            $t->string('nombre', 30)->unique();
            $t->string('descripcion', 150)->nullable();
            $t->boolean('solo_propios')->default(false); // true: solo ve sus cotizaciones, pagos, etc. (Cliente)
            $t->timestamps();
        });

        Schema::create('usuarios', function (Blueprint $t) {
            $t->id();
            $t->foreignId('rol_id')->constrained('roles');
            $t->string('nombres', 80);
            $t->string('apellidos', 80);
            $t->string('ci_nit', 20)->nullable();
            $t->string('email', 120)->unique();
            $t->string('telefono', 20)->nullable();
            $t->string('password');
            $t->boolean('estado')->default(true);
            $t->timestamps();
        });

        // Cada fila es una acción sobre un recurso, p. ej. "cotizaciones.aprobar".
        Schema::create('permisos', function (Blueprint $t) {
            $t->id();
            $t->string('nombre', 60)->unique();
            $t->string('modulo', 40);
            $t->string('descripcion', 150);
        });

        // Matriz de acceso: rol × permiso.
        Schema::create('rol_permiso', function (Blueprint $t) {
            $t->foreignId('rol_id')->constrained('roles')->cascadeOnDelete();
            $t->foreignId('permiso_id')->constrained('permisos')->cascadeOnDelete();
            $t->primary(['rol_id', 'permiso_id']);
        });

        Schema::create('menus', function (Blueprint $t) {
            $t->id();
            $t->foreignId('padre_id')->nullable()->constrained('menus')->cascadeOnDelete();
            $t->string('titulo', 60);
            $t->string('ruta', 120)->nullable();
            $t->string('icono', 40)->nullable();
            $t->integer('orden')->default(0);
            $t->foreignId('permiso_id')->nullable()->constrained('permisos')->nullOnDelete(); // null = visible para todos
            $t->timestamps();
        });

        Schema::create('bitacora', function (Blueprint $t) {
            $t->id();
            $t->foreignId('usuario_id')->nullable()->constrained('usuarios')->nullOnDelete();
            $t->string('email', 120)->nullable();
            $t->string('evento', 20); // login_ok | login_fallido | logout | acceso
            $t->string('recurso', 150)->nullable();
            $t->string('metodo', 10)->nullable();
            $t->string('ip', 45)->nullable();
            $t->string('agente', 255)->nullable();
            $t->timestamp('fecha')->useCurrent();
            $t->index(['evento', 'fecha']);
        });

        Schema::create('visitas', function (Blueprint $t) {
            $t->string('pagina', 120)->primary();
            $t->unsignedBigInteger('total')->default(0);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('visitas');
        Schema::dropIfExists('bitacora');
        Schema::dropIfExists('menus');
        Schema::dropIfExists('rol_permiso');
        Schema::dropIfExists('permisos');
        Schema::dropIfExists('usuarios');
        Schema::dropIfExists('roles');
    }
};
