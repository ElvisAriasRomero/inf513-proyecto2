<?php

namespace App\Http\Controllers;

use App\Models\Cotizacion;
use App\Models\Material;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;

/**
 * Notificaciones sin tabla propia: se calculan de lo que ya está en la base (últimos 30 días).
 * Lo "no leído" lo guarda cada navegador (la fecha de la última vez que abrió la campanita).
 *  - Director / Encargado: cotizaciones nuevas por aprobar y material nuevo por revisar.
 *  - Cliente: su cotización fue aprobada, su material fue aprobado o rechazado y su publicación salió.
 */
class NotificacionController extends Controller
{
    public function index(Request $request): Collection
    {
        $u = $request->user();
        $desde = now()->subDays(30);
        $lista = collect();

        if ($u->puede('cotizaciones.aprobar')) {
            Cotizacion::with('cliente:id,nombres,apellidos')->where('estado', 'pendiente')->where('created_at', '>=', $desde)
                ->latest()->limit(20)->get()
                ->each(fn (Cotizacion $c) => $lista->push($this->item("cotizacion-$c->id", 'cotizacion', "Nueva cotización #$c->id",
                    trim("{$c->cliente?->nombres} {$c->cliente?->apellidos}").' · '.$this->bs($c->total).' Bs', "/panel/cotizaciones/$c->id", $c->created_at)));
        }

        if ($u->puede('materiales.validar')) {
            Material::where('estado', 'pendiente')->where('created_at', '>=', $desde)->latest()->limit(20)->get()
                ->each(fn (Material $m) => $lista->push($this->item("material-$m->id", 'material', 'Material por revisar',
                    "«{$m->titulo}» del Contrato #{$m->cotizacion_id}", '/panel/materiales', $m->created_at)));
        }

        if ($u->soloPropios()) {
            // Aprobada: se actualizó al aprobarla (pasa a "pagada" recién al pagar todo, y ahí ya no hace falta el aviso)
            Cotizacion::where('cliente_id', $u->id)->where('estado', 'aprobada')->where('updated_at', '>=', $desde)->get()
                ->each(fn (Cotizacion $c) => $lista->push($this->item("aprobada-$c->id", 'aprobada', "Tu cotización #$c->id fue aprobada",
                    "Ya es el Contrato #$c->id: puedes pagarlo y subir tu material.", "/panel/contratos/$c->id", $c->updated_at)));

            Material::whereIn('estado', ['aprobado', 'rechazado'])->where('updated_at', '>=', $desde)
                ->whereHas('cotizacion', fn ($q) => $q->where('cliente_id', $u->id))->latest('updated_at')->limit(20)->get()
                ->each(fn (Material $m) => $lista->push($m->estado === 'aprobado'
                    ? $this->item("material-$m->id", 'material_aprobado', 'Tu material fue aprobado',
                        "«{$m->titulo}» del Contrato #{$m->cotizacion_id} ya se puede publicar.", "/panel/contratos/$m->cotizacion_id", $m->updated_at)
                    : $this->item("material-$m->id", 'material_rechazado', 'Tu material fue rechazado',
                        "«{$m->titulo}»: ".($m->observacion ?: 'suba una nueva versión.'), '/panel/materiales', $m->updated_at)));
        }

        if ($u->soloPropios()) {
            // Su publicación ya salió: el canal marcó la pauta como publicada (o emitida en TV)
            \App\Models\Pauta::with('cuenta:id,red_social', 'material:id,titulo,cotizacion_id')->where('estado', 'publicada')->where('updated_at', '>=', $desde)
                ->whereHas('material.cotizacion', fn ($q) => $q->where('cliente_id', $u->id))->latest('updated_at')->limit(20)->get()
                ->each(fn ($p) => $lista->push($this->item("pauta-$p->id", 'publicada',
                    $p->cuenta?->red_social === 'TV' ? 'Tu publicidad salió en TV' : "Tu publicación salió en {$p->cuenta?->red_social}",
                    "«{$p->material?->titulo}» del Contrato #{$p->material?->cotizacion_id}".($p->url_publicacion ? ': ábrela para verla.' : '.'),
                    "/panel/contratos/{$p->material?->cotizacion_id}", $p->updated_at)));
        }

        return $lista->sortByDesc('fecha')->take(20)->values();
    }

    private function item(string $id, string $tipo, string $titulo, string $mensaje, string $enlace, $fecha): array
    {
        return ['id' => $id, 'tipo' => $tipo, 'titulo' => $titulo, 'mensaje' => $mensaje, 'enlace' => $enlace,
            'fecha' => \Illuminate\Support\Carbon::parse($fecha)->toIso8601String()];
    }

    private function bs($monto): string
    {
        return rtrim(rtrim(number_format((float) $monto, 3, ',', '.'), '0'), ',');
    }
}
