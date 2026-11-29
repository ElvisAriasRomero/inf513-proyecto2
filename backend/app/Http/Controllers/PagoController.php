<?php

namespace App\Http\Controllers;

use App\Models\Cuota;
use App\Models\Pago;
use App\Services\Cobros;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/** Plan de cuotas y pagos (tarjeta con Stripe o efectivo en caja). */
class PagoController extends Controller
{
    public function __construct(private Cobros $cobros) {}

    // ---------- Plan de pagos ----------

    /** Solo contratos en cuotas que aún deben algo; al pagarse la última cuota pasan al historial de pagos.
     *  ?q= cliente o nro de contrato · ?desde=&hasta= contratos con alguna cuota que vence en ese rango. */
    public function plan(Request $request)
    {
        Cobros::marcarVencidas();
        $q = trim((string) $request->query('q'));

        return $this->soloPropios(\App\Models\Cotizacion::query())
            ->where('estado', 'aprobada')->where('tipo_pago', 'cuotas')
            ->with(['cliente:id,nombres,apellidos', 'cuotas.pagos' => fn ($w) => $w->latest('id')])
            ->when($request->query('cliente_id'), fn ($w, $c) => $w->where('cliente_id', $c))
            ->when($q !== '', fn ($w) => $w->where(fn ($x) => $x
                ->whereHas('cliente', fn ($c) => $c->where(DB::raw("nombres || ' ' || apellidos"), 'ilike', "%$q%"))
                ->orWhere(DB::raw('id::text'), ltrim($q, '#'))))
            ->when($request->query('desde'), fn ($w, $d) => $w->whereHas('cuotas', fn ($c) => $c->whereDate('vencimiento', '>=', $d)))
            ->when($request->query('hasta'), fn ($w, $h) => $w->whereHas('cuotas', fn ($c) => $c->whereDate('vencimiento', '<=', $h)))
            ->latest('id')->paginate(10);
    }

    // ---------- Pagos ----------

    public function index(Request $request)
    {
        $u = $request->user();
        $t = trim((string) $request->query('q'));
        $fecha = DB::raw('coalesce(pagado_en, created_at)');

        return Pago::with('cuota:id,nro,cotizacion_id', 'cuota.cotizacion:id,total,nro_cuotas', 'usuario:id,nombres,apellidos')
            ->when($u->soloPropios(), fn ($q) => $q->where('usuario_id', $u->id))
            ->when($request->query('estado'), fn ($q, $e) => $q->where('estado', $e))
            ->when($request->query('metodo'), fn ($q, $m) => $q->where('metodo', $m))
            ->when($t !== '', fn ($q) => $q->where(fn ($w) => $w->where('pedido', 'ilike', "%$t%")->orWhere('nro_transaccion', 'ilike', "%$t%")
                ->orWhereHas('usuario', fn ($c) => $c->where(DB::raw("nombres || ' ' || apellidos"), 'ilike', "%$t%"))
                ->orWhereHas('cuota', fn ($c) => $c->where(DB::raw('cotizacion_id::text'), ltrim($t, '#')))))
            ->when($request->query('desde'), fn ($q, $d) => $q->whereDate($fecha, '>=', $d))
            ->when($request->query('hasta'), fn ($q, $h) => $q->whereDate($fecha, '<=', $h))
            ->latest('id')->paginate(15);
    }

    /** Cobro con tarjeta de la cuota: el cliente paga lo suyo; el Encargado puede cobrarlo en caja a cualquier cliente. */
    public function pagar(Cuota $cuota)
    {
        $this->exigirPropia($cuota->cotizacion);

        return response()->json($this->cobros->pagarConTarjeta($cuota), 201);
    }

    public function ver(Request $request, Pago $pago)
    {
        $this->exigirPago($request, $pago);

        return $pago->load('cuota.cotizacion:id,nro_cuotas');
    }

    /** Después de pagar en el navegador: se confirma consultando a Stripe (no se le cree al navegador). */
    public function verificar(Request $request, Pago $pago)
    {
        $this->exigirPago($request, $pago);

        return $this->cobros->verificarTarjeta($pago);
    }

    public function anular(Request $request, Pago $pago)
    {
        $this->exigirPago($request, $pago);

        return $this->cobros->anular($pago);
    }

    public function efectivo(Request $request, Cuota $cuota)
    {
        return response()->json($this->cobros->registrarEfectivo($cuota, $request->user()), 201);
    }

    private function exigirPago(Request $request, Pago $pago): void
    {
        $u = $request->user();
        abort_if($u->soloPropios() && $pago->usuario_id !== $u->id, 404);
    }
}
