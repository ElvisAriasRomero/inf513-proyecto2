<?php

namespace App\Http\Controllers;

use App\Models\CuentaRedSocial;
use App\Models\Servicio;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/** Servicios (oferta pública) y cuentas de redes sociales de la agencia. */
class CatalogoController extends Controller
{
    /** Publicaciones posibles: tipo@red */
    public const PIEZAS = ['spot@TV', 'mencion@TV', 'en_vivo@TV', 'en_vivo@Facebook', 'en_vivo@YouTube', 'post@Facebook', 'post@Instagram',
        'historia@Instagram', 'historia@Facebook', 'reel@Instagram', 'reel@TikTok', 'reel@Facebook', 'reel@YouTube'];

    public function servicios(Request $request)
    {
        // El público solo ve los activos; con servicios.editar se ven todos.
        $todos = auth('sanctum')->user()?->puede('servicios.editar') && $request->boolean('todos');

        return Servicio::when(! $todos, fn ($q) => $q->where('estado', true))->orderBy('precio')->get();
    }

    public function servicio(Servicio $servicio)
    {
        return $servicio;
    }

    public function guardarServicio(Request $request, ?Servicio $servicio = null)
    {
        $datos = $request->validate([
            'nombre' => ['required', 'string', 'min:3', 'max:80'],
            'descripcion' => ['nullable', 'string', 'max:500'],
            'precio' => ['required', 'numeric', 'min:0', 'max:99999999'],
            'estado' => ['required', 'boolean'],
            'piezas' => ['required', 'array', 'min:1'],
            'piezas.*' => ['string', Rule::in(self::PIEZAS)],
        ], ['piezas.required' => 'Elija qué publicaciones incluye el servicio.', 'piezas.min' => 'Elija qué publicaciones incluye el servicio.']);
        // del formulario llegan como "reel@TikTok"; se guardan como {tipo, red}
        $datos['piezas'] = array_map(fn ($p) => array_combine(['tipo', 'red'], explode('@', $p)), $datos['piezas']);

        return $servicio ? tap($servicio)->update($datos) : response()->json(Servicio::create($datos), 201);
    }

    public function eliminarServicio(Servicio $servicio)
    {
        // Si ya se cotizó, se desactiva para no romper el historial.
        try {
            $servicio->delete();
        } catch (\Illuminate\Database\QueryException) {
            $servicio->update(['estado' => false]);

            return ['message' => 'El servicio ya fue cotizado; se desactivó en lugar de eliminarse.'];
        }

        return response()->noContent();
    }

    public function cuentas()
    {
        return CuentaRedSocial::orderBy('red_social')->get();
    }

    public function guardarCuenta(Request $request, ?CuentaRedSocial $cuenta = null)
    {
        $datos = $request->validate([
            'red_social' => ['required', Rule::in(['TV', 'Facebook', 'Instagram', 'TikTok', 'YouTube'])],
            'nombre_cuenta' => ['required', 'string', 'max:100'],
            'url' => ['required', 'url:https', 'max:255', Rule::unique('cuentas_red_social')->ignore($cuenta)],
            'seguidores' => ['required', 'integer', 'min:0'],
            'estado' => ['required', 'boolean'],
        ]);

        return $cuenta ? tap($cuenta)->update($datos) : response()->json(CuentaRedSocial::create($datos), 201);
    }

    public function eliminarCuenta(CuentaRedSocial $cuenta)
    {
        try {
            $cuenta->delete();
        } catch (\Illuminate\Database\QueryException) {
            $cuenta->update(['estado' => false]);

            return ['message' => 'La cuenta tiene pautas; se desactivó en lugar de eliminarse.'];
        }

        return response()->noContent();
    }
}
