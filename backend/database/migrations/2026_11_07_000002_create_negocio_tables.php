<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Negocio: venta de publicidad del Canal 11 TVU - UAGRM (TV abierta y redes sociales).
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('servicios', function (Blueprint $t) {
            $t->id();
            $t->string('nombre', 80);
            $t->text('descripcion')->nullable();
            $t->decimal('precio', 10, 2);
            $t->boolean('estado')->default(true);
            $t->timestamps();
        });

        Schema::create('cuentas_red_social', function (Blueprint $t) {
            $t->id();
            $t->string('red_social', 20); // TV | Facebook | Instagram | TikTok | YouTube
            $t->string('nombre_cuenta', 100);
            $t->string('url', 255)->unique();
            $t->unsignedInteger('seguidores')->default(0);
            $t->boolean('estado')->default(true);
            $t->timestamps();
        });

        Schema::create('cotizaciones', function (Blueprint $t) {
            $t->id();
            $t->foreignId('cliente_id')->constrained('usuarios');
            $t->foreignId('usuario_id')->nullable()->constrained('usuarios')->nullOnDelete(); // quién la registró
            $t->date('fecha');
            $t->decimal('total', 10, 2)->default(0);
            $t->string('tipo_pago', 10)->default('contado'); // contado = pago único | cuotas = plan de pagos
            $t->unsignedSmallInteger('nro_cuotas')->default(1);
            $t->string('estado', 15)->default('pendiente'); // pendiente | aprobada | pagada | rechazada
            $t->timestamps();
        });

        Schema::create('detalle_cotizacion', function (Blueprint $t) {
            $t->id();
            $t->foreignId('cotizacion_id')->constrained('cotizaciones')->cascadeOnDelete();
            $t->foreignId('servicio_id')->constrained('servicios');
            $t->unsignedInteger('cantidad');
            $t->decimal('precio_unitario', 10, 2);
            $t->decimal('subtotal', 10, 2);
        });

        Schema::create('materiales', function (Blueprint $t) {
            $t->id();
            $t->foreignId('cotizacion_id')->constrained('cotizaciones')->cascadeOnDelete();
            $t->string('titulo', 120);
            $t->string('archivo', 500); // enlace (Drive, Dropbox...)
            $t->string('tipo', 10); // imagen | video
            $t->string('estado', 10)->default('pendiente'); // pendiente | aprobado | rechazado
            $t->text('observacion')->nullable();
            $t->foreignId('validado_por')->nullable()->constrained('usuarios')->nullOnDelete();
            $t->timestamps();
        });

        Schema::create('pautas', function (Blueprint $t) {
            $t->id();
            $t->foreignId('material_id')->constrained('materiales')->cascadeOnDelete();
            $t->foreignId('cuenta_red_social_id')->constrained('cuentas_red_social');
            $t->string('tipo', 10); // spot | mencion | post | historia | reel | en_vivo
            $t->timestamp('inicio');
            $t->timestamp('fin');
            $t->string('url_publicacion', 500)->nullable();
            $t->string('estado', 12)->default('programada'); // programada | publicada | cancelada
            $t->timestamps();
        });

        Schema::create('metricas', function (Blueprint $t) {
            $t->id();
            $t->foreignId('pauta_id')->constrained('pautas')->cascadeOnDelete();
            $t->unsignedInteger('vistas')->default(0);
            $t->unsignedInteger('reacciones')->default(0);
            $t->unsignedInteger('comentarios')->default(0);
            $t->unsignedInteger('compartidos')->default(0);
            $t->timestamp('fecha_captura')->useCurrent();
        });
    }

    public function down(): void
    {
        foreach (['metricas', 'pautas', 'materiales', 'detalle_cotizacion', 'cotizaciones', 'cuentas_red_social', 'servicios'] as $tabla) {
            Schema::dropIfExists($tabla);
        }
    }
};
