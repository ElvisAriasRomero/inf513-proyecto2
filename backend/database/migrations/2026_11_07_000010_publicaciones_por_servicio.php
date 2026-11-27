<?php

use App\Services\Publicaciones;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/*
 * Cada servicio dice qué publicaciones incluye por unidad (tipo + dónde): "piezas", ej. [{"tipo":"reel","red":"TikTok"}, ...].
 * Cada pauta cumple una de esas publicaciones de un renglón de la cotización (detalle_cotizacion_id): así no se programa
 * más de lo comprado y el tipo y el lugar salen del servicio.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('servicios', function (Blueprint $t) {
            $t->json('piezas')->nullable();   // [{tipo, red}]
        });
        Schema::table('pautas', function (Blueprint $t) {
            $t->foreignId('detalle_cotizacion_id')->nullable()->after('material_id')->constrained('detalle_cotizacion')->nullOnDelete();
        });
        foreach (DB::table('servicios')->get(['id', 'nombre']) as $s) {
            DB::table('servicios')->where('id', $s->id)->update(['piezas' => json_encode(Publicaciones::piezasDe($s->nombre))]);
        }
    }

    public function down(): void
    {
        Schema::table('pautas', fn (Blueprint $t) => $t->dropConstrainedForeignId('detalle_cotizacion_id'));
        Schema::table('servicios', fn (Blueprint $t) => $t->dropColumn('piezas'));
    }
};
