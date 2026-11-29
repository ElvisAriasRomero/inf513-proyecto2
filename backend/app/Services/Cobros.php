<?php

namespace App\Services;

use App\Models\Cotizacion;
use App\Models\Cuota;
use App\Models\Pago;
use App\Models\Servicio;
use App\Models\Usuario;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/** Reglas del negocio para cotizaciones, plan de cuotas y pagos. */
class Cobros
{
    public function __construct(private Stripe $stripe) {}

    /** @param array<array{servicio_id:int,cantidad:int}> $items */
    public function crearCotizacion(Usuario $cliente, ?Usuario $autor, string $tipoPago, int $nroCuotas, array $items): Cotizacion
    {
        return DB::transaction(function () use ($cliente, $autor, $tipoPago, $nroCuotas, $items) {
            $cot = Cotizacion::create([
                'cliente_id' => $cliente->id, 'usuario_id' => $autor?->id, 'fecha' => now()->toDateString(),
                'tipo_pago' => $tipoPago, 'nro_cuotas' => $tipoPago === 'contado' ? 1 : $nroCuotas,
            ]);
            $this->reemplazarDetalles($cot, $items);

            return $cot;
        });
    }

    public function reemplazarDetalles(Cotizacion $cot, array $items): void
    {
        $cot->detalles()->delete();
        $precios = Servicio::whereIn('id', array_column($items, 'servicio_id'))->pluck('precio', 'id');
        foreach ($items as $i) {
            $cot->detalles()->create([
                'servicio_id' => $i['servicio_id'], 'cantidad' => $i['cantidad'],
                'precio_unitario' => $precios[$i['servicio_id']], 'subtotal' => $precios[$i['servicio_id']] * $i['cantidad'],
            ]);
        }
        $cot->update(['total' => $cot->detalles()->sum('subtotal')]);
    }

    /** Aprueba y genera el plan: 1 cuota (pago único) o N cuotas mensuales; la última absorbe el redondeo. */
    public function aprobar(Cotizacion $cot): Cotizacion
    {
        $this->exigirEstado($cot, 'pendiente', 'Solo se puede aprobar una cotización pendiente.');

        return DB::transaction(function () use ($cot) {
            $n = $cot->nro_cuotas;
            $base = floor($cot->total / $n * 1000) / 1000;   // milésimos (montos con 3 decimales)
            for ($i = 1; $i <= $n; $i++) {
                $cot->cuotas()->create([
                    'nro' => $i,
                    'monto' => $i < $n ? $base : round($cot->total - $base * ($n - 1), 3),
                    'vencimiento' => now()->addMonthsNoOverflow($i - 1)->addDays(7)->toDateString(),
                ]);
            }
            $cot->update(['estado' => 'aprobada']);

            return $cot->load('cuotas');
        });
    }

    public function rechazar(Cotizacion $cot): Cotizacion
    {
        $this->exigirEstado($cot, 'pendiente', 'Solo se puede rechazar una cotización pendiente.');
        $cot->update(['estado' => 'rechazada']);

        return $cot;
    }

    /**
     * Pago con tarjeta: crea el cobro en Stripe por el monto de la cuota, a nombre del cliente de la cotización.
     * Lo hace el propio cliente ("Pagar con tarjeta") o el Encargado en caja. El otro medio es el efectivo (registrarEfectivo).
     * Devuelve el pago con el client_secret, que el navegador usa para mandar la tarjeta directo a Stripe.
     */
    public function pagarConTarjeta(Cuota $cuota): Pago
    {
        $this->exigirCuotaPendiente($cuota);
        // Un intento anterior sin terminar (cerraron la ventana): si en Stripe ya se pagó se confirma; si no, se anula
        foreach ($cuota->pagos()->where('estado', 'pendiente')->where('metodo', 'tarjeta')->get() as $previo) {
            if ($this->verificarTarjeta($previo)->estado === 'pagado') {
                throw ValidationException::withMessages(['cuota' => 'Esta cuota ya se pagó con tarjeta.']);
            }
            $previo->update(['estado' => 'anulado']);
        }

        $pago = Pago::create([
            'cuota_id' => $cuota->id, 'usuario_id' => $cuota->cotizacion->cliente_id, 'metodo' => 'tarjeta',
            'monto' => $cuota->monto, 'pedido' => 'CUOTA-'.$cuota->id.'-'.Str::upper(Str::random(6)),
        ]);
        try {
            $intento = $this->stripe->crearIntento($pago, 'Cuota '.$cuota->nro.' del contrato #'.$cuota->cotizacion_id);
        } catch (\Throwable $e) {
            $pago->delete();
            throw $e;
        }
        $pago->update(['nro_transaccion' => $intento['id']]);

        return $pago->load('cuota.cotizacion:id,nro_cuotas')
            ->setAttribute('client_secret', $intento['client_secret'])
            ->setAttribute('clave_publica', $this->stripe->clavePublica());
    }

    /** Consulta a Stripe: si el cobro salió, confirma la cuota; si se canceló, anula el pago. */
    public function verificarTarjeta(Pago $pago): Pago
    {
        if ($pago->estado !== 'pendiente' || $pago->metodo !== 'tarjeta' || ! $pago->nro_transaccion) {
            return $pago;
        }
        $intento = $this->stripe->consultar($pago->nro_transaccion);
        match ($intento['status'] ?? '') {
            'succeeded' => $this->confirmar($pago, null, $intento['id']),
            'canceled' => $pago->update(['estado' => 'anulado']),
            default => null,
        };

        return $pago->refresh()->setAttribute('aviso', match ($pago->estado) {
            'pagado' => 'Pago recibido. La cuota quedó pagada.',
            'anulado' => 'El pago con tarjeta se canceló.',
            default => 'Stripe todavía no registra el pago.',
        });
    }

    public function confirmar(Pago $pago, ?Usuario $verificador, ?string $nroTransaccion): Pago
    {
        if ($pago->estado !== 'pendiente') {
            throw ValidationException::withMessages(['pago' => 'El pago ya fue procesado.']);
        }

        return DB::transaction(function () use ($pago, $verificador, $nroTransaccion) {
            $pago->update([
                'estado' => 'pagado', 'pagado_en' => now(), 'verificado_por' => $verificador?->id,
                'nro_transaccion' => $nroTransaccion ?? $pago->nro_transaccion,
            ]);
            $cuota = $pago->cuota;
            $cuota->update(['estado' => 'pagada']);
            if (! $cuota->cotizacion->cuotas()->where('estado', '<>', 'pagada')->exists()) {
                $cuota->cotizacion->update(['estado' => 'pagada']);
            }

            return $pago;
        });
    }

    public function anular(Pago $pago): Pago
    {
        if ($pago->estado !== 'pendiente') {
            throw ValidationException::withMessages(['pago' => 'Solo se puede anular un pago pendiente.']);
        }
        $pago->update(['estado' => 'anulado']);

        return $pago;
    }

    /** Cobro en caja: el Encargado registra que el cliente pagó en efectivo. */
    public function registrarEfectivo(Cuota $cuota, Usuario $encargado): Pago
    {
        $this->exigirCuotaPendiente($cuota);
        $cuota->pagos()->where('estado', 'pendiente')->update(['estado' => 'anulado']);
        $pago = Pago::create([
            'cuota_id' => $cuota->id, 'usuario_id' => $cuota->cotizacion->cliente_id, 'metodo' => 'efectivo',
            'monto' => $cuota->monto, 'pedido' => 'EFECTIVO-'.$cuota->id.'-'.Str::upper(Str::random(6)),
        ]);

        return $this->confirmar($pago, $encargado, null);
    }

    /** Las cuotas sin pagar con fecha pasada pasan a "vencida". */
    public static function marcarVencidas(): void
    {
        Cuota::where('estado', 'pendiente')->whereDate('vencimiento', '<', now()->toDateString())->update(['estado' => 'vencida']);
    }

    private function exigirCuotaPendiente(Cuota $cuota): void
    {
        if ($cuota->estado === 'pagada') {
            throw ValidationException::withMessages(['cuota' => 'La cuota ya está pagada.']);
        }
        if ($cuota->cotizacion->estado !== 'aprobada') {
            throw ValidationException::withMessages(['cuota' => 'La cotización no está aprobada.']);
        }
    }

    private function exigirEstado(Cotizacion $cot, string $estado, string $mensaje): void
    {
        if ($cot->estado !== $estado) {
            throw ValidationException::withMessages(['estado' => $mensaje]);
        }
    }
}
