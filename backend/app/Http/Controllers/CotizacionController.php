<?php

namespace App\Http\Controllers;

use App\Models\Cotizacion;
use App\Models\Usuario;
use App\Services\Cobros;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class CotizacionController extends Controller
{
    public function __construct(private Cobros $cobros) {}

    public function index(Request $request)
    {
        return $this->soloPropios(Cotizacion::with('cliente:id,nombres,apellidos'))
            ->when($request->query('estado'), fn ($q, $e) => $q->where('estado', $e))
            // Cotizaciones = pendiente,rechazada · Contratos (cotización aprobada) = aprobada,pagada
            ->when($request->query('estados'), fn ($q, $e) => $q->whereIn('estado', explode(',', $e)))
            ->when($request->boolean('habilitadas'), fn ($q) => $q->habilitadas())   // ya pagaron: pueden subir material
            ->latest('id')->paginate(15);
    }

    public function show(Cotizacion $cotizacion)
    {
        $this->exigirPropia($cotizacion);
        Cobros::marcarVencidas();

        return $cotizacion->load(['cliente:id,nombres,apellidos,email', 'detalles.servicio:id,nombre', 'cuotas.pagos' => fn ($q) => $q->latest('id'), 'materiales'])
            ->append('habilitada')->setAttribute('bloqueo_publicar', $cotizacion->bloqueoPublicar());
    }

    public function store(Request $request)
    {
        $u = $request->user();
        $datos = $this->validar($request, ! $u->soloPropios());
        $cliente = $u->soloPropios() ? $u : Usuario::findOrFail($datos['cliente_id']);

        $cot = $this->cobros->crearCotizacion($cliente, $u, $datos['tipo_pago'], $datos['nro_cuotas'] ?? 1, $datos['detalles']);

        return response()->json($cot->load('detalles.servicio:id,nombre'), 201);
    }

    public function update(Request $request, Cotizacion $cotizacion)
    {
        $this->exigirPropia($cotizacion);
        if (! in_array($cotizacion->estado, ['pendiente', 'rechazada'], true)) {
            throw ValidationException::withMessages(['estado' => 'Una cotización aprobada ya es un contrato y no se puede modificar.']);
        }
        $datos = $this->validar($request, false);
        // Una rechazada que se corrige vuelve a quedar pendiente de aprobación
        $cotizacion->update(['tipo_pago' => $datos['tipo_pago'], 'nro_cuotas' => $datos['tipo_pago'] === 'contado' ? 1 : $datos['nro_cuotas'], 'estado' => 'pendiente']);
        $this->cobros->reemplazarDetalles($cotizacion, $datos['detalles']);

        return $cotizacion->load('detalles.servicio:id,nombre');
    }

    /**
     * Elimina en cascada: detalle, cuotas, pagos, material (y sus archivos subidos), pautas y métricas.
     * Las llaves foráneas ya tienen ON DELETE CASCADE; acá solo se borran los archivos del disco.
     */
    public function destroy(Cotizacion $cotizacion)
    {
        $this->exigirPropia($cotizacion);
        if (request()->user()->soloPropios() && in_array($cotizacion->estado, ['aprobada', 'pagada'], true)) {
            throw ValidationException::withMessages(['estado' => 'Un contrato solo lo puede eliminar el canal.']);
        }
        $archivos = $cotizacion->materiales()->pluck('archivo')
            ->filter(fn ($a) => str_starts_with((string) $a, '/storage/'))
            ->map(fn ($a) => substr($a, strlen('/storage/')));
        $cotizacion->delete();
        \Illuminate\Support\Facades\Storage::disk('public')->delete($archivos->all());

        return response()->noContent();
    }

    /** Aprobar o rechazar lo decide el canal: un cliente no se aprueba solo aunque alguien le dé el permiso por error. */
    private function exigirCanal(): void
    {
        abort_if(request()->user()->soloPropios(), 403, 'La cotización la aprueba el canal. Espere la respuesta del Director o del Encargado.');
    }

    public function aprobar(Cotizacion $cotizacion)
    {
        $this->exigirCanal();

        return $this->cobros->aprobar($cotizacion);
    }

    public function rechazar(Cotizacion $cotizacion)
    {
        $this->exigirCanal();

        return $this->cobros->rechazar($cotizacion);
    }

    private function validar(Request $request, bool $conCliente): array
    {
        return $request->validate([
            'cliente_id' => [Rule::requiredIf($conCliente), 'exists:usuarios,id'],
            'tipo_pago' => ['required', Rule::in(['contado', 'cuotas'])],
            'nro_cuotas' => ['required_if:tipo_pago,cuotas', 'nullable', 'integer', 'min:2', 'max:12'],
            'detalles' => ['required', 'array', 'min:1'],
            'detalles.*.servicio_id' => ['required', 'distinct', Rule::exists('servicios', 'id')->where('estado', true)],
            'detalles.*.cantidad' => ['required', 'integer', 'min:1', 'max:100'],
        ]);
    }
}
