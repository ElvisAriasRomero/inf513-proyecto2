<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;

/** Matriz de acceso: Route::...->middleware('permiso:cotizaciones.ver'). Con varios permisos basta uno. */
class Permiso
{
    public function handle(Request $request, Closure $next, string ...$permisos)
    {
        $u = $request->user();
        foreach ($permisos as $p) {
            if ($u?->puede($p)) {
                return $next($request);
            }
        }

        return response()->json(['message' => 'No tiene permiso para realizar esta acción.'], 403);
    }
}
