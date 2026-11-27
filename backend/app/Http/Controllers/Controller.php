<?php

namespace App\Http\Controllers;

use App\Models\Cotizacion;
use Illuminate\Database\Eloquent\Builder;

abstract class Controller
{
    /** Filtra por cliente cuando el rol solo ve lo suyo. $columna: ruta hasta cliente_id ("cotizacion" para materiales, etc.). */
    protected function soloPropios(Builder $q, ?string $relacion = null): Builder
    {
        $u = request()->user();
        if (! $u?->soloPropios()) {
            return $q;
        }

        return $relacion
            ? $q->whereHas($relacion, fn ($r) => $r->where('cliente_id', $u->id))
            : $q->where('cliente_id', $u->id);
    }

    /** 404 si un Cliente intenta ver una cotización ajena (no revela que existe). */
    protected function exigirPropia(Cotizacion $cot): void
    {
        $u = request()->user();
        abort_if($u->soloPropios() && $cot->cliente_id !== $u->id, 404);
    }
}
