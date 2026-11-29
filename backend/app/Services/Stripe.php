<?php

namespace App\Services;

use App\Models\Pago;
use Illuminate\Http\Client\PendingRequest;
use Illuminate\Support\Facades\Http;
use Illuminate\Validation\ValidationException;

/**
 * Pago con tarjeta por Stripe (API REST, sin SDK).
 * Los datos de la tarjeta nunca pasan por nuestro servidor: el navegador los manda a Stripe (Stripe Elements)
 * y aquí solo se crea el cobro (PaymentIntent) y se consulta si quedó pagado.
 */
class Stripe
{
    public const MONEDA = 'bob';

    public function clavePublica(): ?string
    {
        return config('services.stripe.key');
    }

    /** Crea el cobro por el monto del pago (en centavos). Devuelve el PaymentIntent (id y client_secret). */
    public function crearIntento(Pago $pago, string $descripcion): array
    {
        return $this->llamar(fn ($http) => $http->asForm()->post('payment_intents', [
            'amount' => (int) round($pago->monto * 100),
            'currency' => self::MONEDA,
            // Métodos que maneja Stripe (aquí se usa la tarjeta); sin los que llevan a otra página
            'automatic_payment_methods' => ['enabled' => 'true', 'allow_redirects' => 'never'],
            'description' => $descripcion,
            'metadata' => ['pedido' => $pago->pedido],
        ]));
    }

    public function consultar(string $id): array
    {
        return $this->llamar(fn ($http) => $http->get('payment_intents/'.$id));
    }

    private function llamar(callable $peticion): array
    {
        if (! config('services.stripe.secret')) {
            throw ValidationException::withMessages(['pago' => 'El pago con tarjeta no está configurado (falta STRIPE_SECRET en el .env).']);
        }
        /** @var PendingRequest $http */
        $http = Http::baseUrl('https://api.stripe.com/v1/')->withToken(config('services.stripe.secret'))
            ->acceptJson()->connectTimeout(5)->timeout(20);
        try {
            $r = $peticion($http);
        } catch (\Illuminate\Http\Client\ConnectionException) {
            throw ValidationException::withMessages(['pago' => 'No se pudo conectar con Stripe. Intente de nuevo.']);
        }
        if ($r->failed()) {
            // Mensaje de Stripe (ej. monto menor al mínimo) para mostrarlo tal cual
            throw ValidationException::withMessages(['pago' => 'Stripe: '.($r->json('error.message') ?? 'no respondió ('.$r->status().').')]);
        }

        return $r->json();
    }
}
