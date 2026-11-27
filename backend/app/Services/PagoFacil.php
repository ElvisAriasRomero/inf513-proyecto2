<?php

namespace App\Services;

use App\Models\Pago;
use App\Models\Usuario;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use RuntimeException;

/**
 * Cliente de PagoFácil QR Master v2 (mismo flujo que el Proyecto 1):
 * /login → accessToken, /list-enabled-services → paymentMethodId, /generate-qr, /query-transaction.
 */
class PagoFacil
{
    /** paymentStatus de /query-transaction (2 = Pagado, confirmado con un pago real del Proyecto 1). */
    public const PAGADO = 2;
    public const ANULADO = 4;
    public const ESTADOS = [1 => 'En proceso', 2 => 'Pagado', 4 => 'Anulado', 5 => 'En revisión'];

    /** Lo que se le cobra al banco. En modo prueba siempre 0.01 Bs; la cuota igual se marca pagada por su monto real. */
    public function montoCobrado(Pago $pago): float
    {
        return config('services.pagofacil.modo_prueba') ? 0.01 : round((float) $pago->monto, 2);
    }

    public function configurado(): bool
    {
        return config('services.pagofacil.token_service') && config('services.pagofacil.token_secret');
    }

    /** @return array{qrBase64:?string, transactionId:?string, expirationDate:?string} */
    public function generarQr(Pago $pago, Usuario $u, string $detalle): array
    {
        if (! $this->configurado()) {
            throw new RuntimeException('El pago con QR no está disponible: falta configurar PagoFácil.');
        }
        $monto = $this->montoCobrado($pago);
        $res = $this->post('/generate-qr', [
            'paymentMethod' => (int) $this->metodoQr(),
            'clientName' => trim("$u->nombres $u->apellidos"),
            'documentType' => 1, // CI
            'documentId' => $u->ci_nit ?: '0000000',
            'phoneNumber' => $u->telefono ?: '00000000',
            'email' => $u->email,
            'paymentNumber' => $pago->pedido,
            'amount' => $monto,
            'currency' => 2, // BOB
            'clientCode' => (string) $u->id,
            'callbackUrl' => config('services.pagofacil.callback_url'),
            'orderDetail' => [['serial' => 1, 'product' => $detalle, 'quantity' => 1, 'price' => $monto, 'discount' => 0, 'total' => $monto]],
        ]);
        if (empty($res['qrBase64'])) {
            throw new RuntimeException('PagoFácil no devolvió el QR.');
        }

        return $res;
    }

    /** Estado del pedido en PagoFácil: paymentStatus, paymentStatusDescription, pagofacilTransactionId... ([] sin credenciales). */
    public function consultar(string $pedido): array
    {
        return $this->configurado() ? $this->post('/query-transaction', ['companyTransactionId' => $pedido]) : [];
    }

    private function metodoQr(): string
    {
        if ($m = config('services.pagofacil.metodo')) {
            return $m;
        }
        $servicios = $this->post('/list-enabled-services', []);
        $id = $servicios[0]['paymentMethodId'] ?? $servicios['paymentMethodId'] ?? null;
        if (! $id) {
            throw new RuntimeException('El comercio no tiene métodos QR habilitados en PagoFácil.');
        }

        return (string) $id;
    }

    private function token(): string
    {
        return Cache::remember('pagofacil.token', now()->addMinutes(25), function () {
            $res = $this->http()->withHeaders([
                'tcTokenService' => config('services.pagofacil.token_service'),
                'tcTokenSecret' => config('services.pagofacil.token_secret'),
            ])->post(config('services.pagofacil.url').'/login')->json();

            return $res['values']['accessToken'] ?? $res['accessToken'] ?? throw new RuntimeException('PagoFácil rechazó las credenciales: '.($res['message'] ?? 'sin respuesta'));
        });
    }

    /**
     * Cliente HTTP con tiempo límite y "fusible": si PagoFácil no respondió, durante 30 s no se lo vuelve a llamar
     * (falla al instante). ponytail: "php artisan serve" atiende una petición a la vez; una espera larga traba toda la web.
     */
    private function http(): \Illuminate\Http\Client\PendingRequest
    {
        if (Cache::has('pagofacil.sin_respuesta')) {
            throw new RuntimeException('PagoFácil no responde en este momento. Intente de nuevo en unos segundos.');
        }

        // PagoFácil suele tardar 2-3 s y a veces bastante más: 15 s antes de darlo por caído
        return Http::connectTimeout(5)->timeout(15)->withHeaders(['Response-Language' => 'es']);
    }

    /** POST autenticado; devuelve "values" de la respuesta. Si el token venció, pide otro y reintenta una vez. */
    private function post(string $ruta, array $body, bool $reintento = true): array
    {
        try {
            $res = $this->http()->withToken($this->token())->post(config('services.pagofacil.url').$ruta, $body);
        } catch (\Illuminate\Http\Client\ConnectionException $e) {
            Cache::put('pagofacil.sin_respuesta', true, now()->addSeconds(30));
            throw new RuntimeException('PagoFácil no responde en este momento. Intente de nuevo en unos segundos.', 0, $e);
        }
        if ($res->status() === 401 && $reintento) {
            Cache::forget('pagofacil.token');

            return $this->post($ruta, $body, false);
        }
        if ($res->failed() || ($res['error'] ?? 0) != 0) {
            throw new RuntimeException('PagoFácil: '.($res['message'] ?? 'HTTP '.$res->status()));
        }

        return (array) ($res['values'] ?? $res->json() ?? []);
    }
}
