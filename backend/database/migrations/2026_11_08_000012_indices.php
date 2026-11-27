<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/** PostgreSQL no indexa solas las claves foráneas: índices para los filtros y joins que usan los listados y estadísticas. */
return new class extends Migration
{
    private const INDICES = [
        'cotizaciones' => ['cliente_id, estado', 'estado, tipo_pago'],
        'detalle_cotizacion' => ['cotizacion_id', 'servicio_id'],
        'materiales' => ['cotizacion_id'],
        'pautas' => ['material_id', 'cuenta_red_social_id', 'detalle_cotizacion_id', 'estado, inicio'],
        'metricas' => ['pauta_id, fecha_captura'],
        'cuotas' => ['estado, vencimiento'],
        'pagos' => ['cuota_id', 'usuario_id', 'estado, pagado_en'],
        'bitacora' => ['usuario_id', 'fecha'],
        'usuarios' => ['rol_id'],
        'rol_permiso' => ['permiso_id'],
    ];

    private function nombre(string $tabla, string $cols): string
    {
        return "idx_{$tabla}_".str_replace([', ', ','], '_', $cols);
    }

    public function up(): void
    {
        foreach (self::INDICES as $tabla => $lista) {
            foreach ($lista as $cols) {
                DB::statement("CREATE INDEX IF NOT EXISTS {$this->nombre($tabla, $cols)} ON $tabla ($cols)");
            }
        }
    }

    public function down(): void
    {
        foreach (self::INDICES as $tabla => $lista) {
            foreach ($lista as $cols) {
                DB::statement("DROP INDEX IF EXISTS {$this->nombre($tabla, $cols)}");
            }
        }
    }
};
