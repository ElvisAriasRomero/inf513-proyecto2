<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

// Se deja PagoFácil (QR) y se paga con tarjeta por Stripe: ya no se guarda la imagen del QR.
// nro_transaccion pasa a guardar el id del cobro en Stripe (pi_...). Los pagos QR anteriores quedan como tarjeta.
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('pagos', function (Blueprint $t) {
            $t->dropColumn('qr_base64');
        });
        DB::table('pagos')->where('metodo', 'qr')->update(['metodo' => 'tarjeta']);
    }

    public function down(): void
    {
        Schema::table('pagos', function (Blueprint $t) {
            $t->text('qr_base64')->nullable();
        });
    }
};
