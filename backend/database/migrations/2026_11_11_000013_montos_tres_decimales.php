<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/** Montos con 3 decimales (como el Proyecto 1) para poder probar PagoFácil con precios de 0.002 Bs. */
return new class extends Migration
{
    private const COLUMNAS = [
        'servicios' => ['precio'], 'detalle_cotizacion' => ['precio_unitario', 'subtotal'],
        'cotizaciones' => ['total'], 'cuotas' => ['monto'], 'pagos' => ['monto'],
    ];

    private function cambiar(int $decimales): void
    {
        foreach (self::COLUMNAS as $tabla => $columnas) {
            foreach ($columnas as $c) {
                DB::statement("ALTER TABLE $tabla ALTER COLUMN $c TYPE numeric(10, $decimales)");
            }
        }
    }

    public function up(): void { $this->cambiar(3); }

    public function down(): void { $this->cambiar(2); }
};
