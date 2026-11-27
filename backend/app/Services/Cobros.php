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
    public function __construct(private PagoFacil $pagoFacil) {}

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
     * Pago en línea: genera el QR de PagoFácil de la cuota a nombre del cliente de la cotización.
     * Lo pide el propio cliente ("Pagar con QR") o el Encargado en caja. El otro medio es el efectivo (registrarEfectivo).
     */
    public function pagarConQr(Cuota $cuota): Pago
    {
        $usuario = $cuota->cotizacion->cliente;
        $this->exigirCuotaPendiente($cuota);
        if ($cuota->pagos()->where('estado', 'pendiente')->exists()) {
            throw ValidationException::withMessages(['cuota' => 'Esta cuota ya tiene un pago en proceso.']);
        }

        $pago = Pago::create([
            'cuota_id' => $cuota->id, 'usuario_id' => $usuario->id, 'metodo' => 'qr',
            'monto' => $cuota->monto, 'pedido' => 'CUOTA-'.$cuota->id.'-'.Str::upper(Str::random(6)),
        ]);

        try {
            $qr = $this->pagoFacil->generarQr($pago, $usuario, 'Cuota '.$cuota->nro.' de la cotización '.$cuota->cotizacion_id);
        } catch (\Throwable $e) {
            $pago->delete();
            // Queda en storage/logs/laravel.log qué respondió PagoFácil, para poder revisarlo después
            \Illuminate\Support\Facades\Log::warning("PagoFácil no generó el QR del pedido {$pago->pedido}: {$e->getMessage()}");
            throw ValidationException::withMessages(['pago' => $e->getMessage()]);
        }
        $pago->update(['qr_base64' => $qr['qrBase64'] ?? null, 'nro_transaccion' => $qr['transactionId'] ?? null]);

        return $pago->load('cuota.cotizacion:id,nro_cuotas')->setAttribute('monto_cobrado', $this->pagoFacil->montoCobrado($pago));
    }

    /**
     * Consulta a PagoFácil: si está Pagado confirma la cuota (con el n° de transacción de PagoFácil), si lo anularon
     * anula el pago. Se usa desde el callback, el botón "Ya pagué", el QR abierto y la consulta de cada 10 s.
     * Devuelve el pago con "aviso": lo que dijo PagoFácil, para mostrarlo.
     */
    public function verificarQr(Pago $pago): Pago
    {
        if ($pago->estado !== 'pendiente' || $pago->metodo !== 'qr') {
            return $pago;
        }
        $r = $this->pagoFacil->consultar($pago->pedido);
        $estado = (int) ($r['paymentStatus'] ?? 0);
        if ($estado === PagoFacil::PAGADO) {
            $cuando = isset($r['paymentDate'], $r['paymentTime'])
                ? \Illuminate\Support\Carbon::parse("{$r['paymentDate']} {$r['paymentTime']}", 'America/La_Paz') : null;
            $this->confirmar($pago, null, (string) ($r['pagofacilTransactionId'] ?? $pago->nro_transaccion), $cuando);
        } elseif ($estado === PagoFacil::ANULADO) {
            $pago->update(['estado' => 'anulado']);
        }
        $texto = $r['paymentStatusDescription'] ?? PagoFacil::ESTADOS[$estado] ?? null;

        return $pago->refresh()->setAttribute('aviso', match (true) {
            $estado === PagoFacil::PAGADO => 'Pago recibido. La cuota quedó pagada.',
            $estado === PagoFacil::ANULADO => 'PagoFácil anuló este QR. Genere uno nuevo.',
            $estado === 5 => 'El banco ya cobró y PagoFácil lo tiene en revisión. Se confirmará solo cuando lo apruebe.',
            $texto !== null => "PagoFácil todavía no registra el pago (estado: $texto).",
            default => 'PagoFácil todavía no registra el pago.',
        });
    }

    /** Consulta automática (cada 10 s): QR pendientes de los últimos 7 días, por si el callback no llega. */
    public function verificarPendientes(): int
    {
        $confirmados = 0;
        Pago::where('metodo', 'qr')->where('estado', 'pendiente')->where('created_at', '>=', now()->subDays(7))->get()
            ->each(function (Pago $p) use (&$confirmados) {
                try {
                    $confirmados += $this->verificarQr($p)->estado === 'pagado' ? 1 : 0;
                } catch (\Throwable $e) {
                    report($e);
                }
            });

        return $confirmados;
    }

    /** $cuando: la hora real del pago (la que informa PagoFácil); por defecto, ahora. */
    public function confirmar(Pago $pago, ?Usuario $verificador, ?string $nroTransaccion, ?\DateTimeInterface $cuando = null): Pago
    {
        if ($pago->estado !== 'pendiente') {
            throw ValidationException::withMessages(['pago' => 'El pago ya fue procesado.']);
        }

        return DB::transaction(function () use ($pago, $verificador, $nroTransaccion, $cuando) {
            $pago->update([
                'estado' => 'pagado', 'pagado_en' => $cuando ?? now(), 'verificado_por' => $verificador?->id,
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
