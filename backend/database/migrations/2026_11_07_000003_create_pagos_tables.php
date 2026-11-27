<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Pagos electrónicos: plan de cuotas (pago único o en cuotas) y pagos por QR (PagoFácil) o efectivo.
return new class extends Migration
{
    public function up(): void
    {
        // Contado = una sola cuota (pago único); cuotas = plan de pagos mensual.
        Schema::create('cuotas', function (Blueprint $t) {
            $t->id();
            $t->foreignId('cotizacion_id')->constrained('cotizaciones')->cascadeOnDelete();
            $t->unsignedSmallInteger('nro');
            $t->decimal('monto', 10, 2);
            $t->date('vencimiento');
            $t->string('estado', 10)->default('pendiente'); // pendiente | pagada | vencida
            $t->unique(['cotizacion_id', 'nro']);
        });

        Schema::create('pagos', function (Blueprint $t) {
            $t->id();
            $t->foreignId('cuota_id')->constrained('cuotas')->cascadeOnDelete();
            $t->foreignId('usuario_id')->constrained('usuarios');
            $t->string('metodo', 15); // qr | efectivo
            $t->decimal('monto', 10, 2);
            $t->string('pedido', 60)->unique(); // número que se envía a PagoFácil
            $t->string('estado', 10)->default('pendiente'); // pendiente | pagado | anulado
            $t->string('nro_transaccion', 60)->nullable();
            $t->text('qr_base64')->nullable();
            $t->foreignId('verificado_por')->nullable()->constrained('usuarios')->nullOnDelete();
            $t->timestamp('pagado_en')->nullable();
            $t->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('pagos');
        Schema::dropIfExists('cuotas');
    }
};
