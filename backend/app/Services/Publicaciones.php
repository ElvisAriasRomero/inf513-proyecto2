<?php

namespace App\Services;

use App\Models\Cotizacion;
use Illuminate\Support\Facades\DB;

/**
 * Publicaciones que compró una cotización: por cada renglón (servicio × cantidad) y cada pieza del servicio
 * (tipo + red), cuántas hay que programar y cuántas ya se programaron (pautas no canceladas).
 */
class Publicaciones
{
    public const TIPOS = ['spot' => 'Spot', 'mencion' => 'Mención', 'post' => 'Post', 'historia' => 'Historia', 'reel' => 'Reel', 'en_vivo' => 'En vivo'];

    /** Publicaciones por unidad de los servicios del catálogo inicial (seeder y migración). Se editan en Servicios. */
    public const CATALOGO = [
        'Spot de TV 30 s' => [['spot', 'TV']],
        'Mención en vivo' => [['mencion', 'TV']],
        'Post en Facebook' => [['post', 'Facebook']],
        'Reel / TikTok' => [['reel', 'Instagram'], ['reel', 'TikTok'], ['reel', 'Facebook']],
        'Historia' => [['historia', 'Instagram'], ['historia', 'Facebook']],
        'Transmisión patrocinada' => [['en_vivo', 'TV']],
        'Paquete TV + Redes' => [['spot', 'TV'], ['reel', 'Instagram'], ['reel', 'TikTok'], ['reel', 'Facebook'], ['post', 'Facebook'], ['post', 'Instagram']],
    ];

    public static function piezasDe(string $servicio): array
    {
        return array_map(fn ($p) => ['tipo' => $p[0], 'red' => $p[1]], self::CATALOGO[$servicio] ?? []);
    }

    /** @return array<array{clave:string, detalle_cotizacion_id:int, servicio:string, tipo:string, red:string, total:int, programadas:int, pendientes:int, texto:string}> */
    /** Pautas ya programadas (no canceladas) de esas cotizaciones, por "detalle|tipo|red". Una sola consulta para todas. */
    public static function usadas(array $cotizaciones): array
    {
        return DB::table('pautas as p')->join('cuentas_red_social as c', 'c.id', '=', 'p.cuenta_red_social_id')
            ->join('detalle_cotizacion as d', 'd.id', '=', 'p.detalle_cotizacion_id')
            ->whereIn('d.cotizacion_id', $cotizaciones)->where('p.estado', '<>', 'cancelada')
            ->selectRaw('p.detalle_cotizacion_id, p.tipo, c.red_social, count(*) as n')
            ->groupBy('p.detalle_cotizacion_id', 'p.tipo', 'c.red_social')->get()
            ->mapWithKeys(fn ($r) => ["{$r->detalle_cotizacion_id}|{$r->tipo}|{$r->red_social}" => (int) $r->n])->all();
    }

    public static function deCotizacion(Cotizacion $cot): array
    {
        $usadas = self::usadas([$cot->id]);

        $lista = [];
        foreach ($cot->loadMissing('detalles.servicio')->detalles as $d) {
            foreach ($d->servicio->piezas ?? [] as $pieza) {
                $clave = "{$d->id}|{$pieza['tipo']}|{$pieza['red']}";
                $programadas = $usadas[$clave] ?? 0;
                $lista[] = [
                    'clave' => $clave,
                    'detalle_cotizacion_id' => $d->id,
                    'servicio' => $d->servicio->nombre,
                    'tipo' => $pieza['tipo'],
                    'red' => $pieza['red'],
                    'total' => $d->cantidad,
                    'programadas' => $programadas,
                    'pendientes' => max($d->cantidad - $programadas, 0),
                    'texto' => (self::TIPOS[$pieza['tipo']] ?? $pieza['tipo']).' en '.($pieza['red'] === 'TV' ? 'TV abierta' : $pieza['red']),
                ];
            }
        }

        return $lista;
    }
}
