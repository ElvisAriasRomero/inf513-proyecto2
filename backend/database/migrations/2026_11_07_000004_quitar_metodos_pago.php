<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

// Solo se paga con QR (PagoFácil) o en efectivo: ya no hay métodos de pago registrados por usuario.
// Para bases creadas antes de este cambio (en una instalación nueva no hay nada que quitar).
return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasColumn('pagos', 'metodo_pago_id')) {
            Schema::table('pagos', function (Blueprint $t) {
                $t->dropConstrainedForeignId('metodo_pago_id');
            });
        }
        Schema::dropIfExists('metodos_pago');

        DB::table('menus')->where('ruta', '/metodos-pago')->delete();
        DB::table('permisos')->where('nombre', 'pagos.metodos')->delete();   // rol_permiso se borra en cascada
        DB::table('permisos')->where('nombre', 'pagos.confirmar')->update(['descripcion' => 'Cobrar en caja (QR o efectivo) y confirmar pagos']);
        DB::table('permisos')->where('nombre', 'pagos.pagar')->update(['descripcion' => 'Pagar sus cuotas con QR']);
    }

    public function down(): void {}
};
