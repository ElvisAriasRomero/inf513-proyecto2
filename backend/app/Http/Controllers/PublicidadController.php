<?php

namespace App\Http\Controllers;

use App\Models\Cotizacion;
use App\Models\CuentaRedSocial;
use App\Models\Material;
use App\Models\Pauta;
use App\Services\Publicaciones;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/** Material publicitario, pautas (programación en redes) y métricas. */
class PublicidadController extends Controller
{
    // ---------- Material ----------

    public function materiales(Request $request)
    {
        return $this->soloPropios(Material::with('cotizacion:id,cliente_id'), 'cotizacion')
            ->when($request->query('cotizacion_id'), fn ($q, $id) => $q->where('cotizacion_id', $id))
            ->when($request->query('estado'), fn ($q, $e) => $q->where('estado', $e))
            ->latest('id')->paginate(15);
    }

    public function subirMaterial(Request $request)
    {
        return response()->json(Material::create($this->datosMaterial($request, null)), 201);
    }

    /** Editar: si ya estaba revisado, vuelve a "pendiente" para que el canal lo revise otra vez (cambió el contenido). */
    public function editarMaterial(Request $request, Material $material)
    {
        $this->exigirPropia($material->cotizacion);
        $this->exigirSinPautas($material, 'editar');
        $anterior = $material->archivo;
        $material->update($this->datosMaterial($request, $material) + ['estado' => 'pendiente', 'observacion' => null, 'validado_por' => null]);
        if ($anterior !== $material->archivo) {
            $this->borrarArchivo($anterior);
        }

        return $material;
    }

    public function eliminarMaterial(Material $material)
    {
        $this->exigirPropia($material->cotizacion);
        $this->exigirSinPautas($material, 'eliminar');
        $material->delete();
        $this->borrarArchivo($material->archivo);

        return response()->noContent();
    }

    /** El material llega como archivo desde el dispositivo o como enlace (Drive, Dropbox...). Al editar, sin ninguno se conserva el actual. */
    private function datosMaterial(Request $request, ?Material $material): array
    {
        $actual = $material?->archivo;
        $datos = $request->validate([
            'cotizacion_id' => ['required', 'exists:cotizaciones,id'],
            'titulo' => ['required', 'string', 'min:3', 'max:120'],
            'tipo' => ['required', Rule::in(['imagen', 'video'])],
            'subir' => ['nullable', $material ? 'nullable' : 'required_without:archivo', 'file', 'max:51200',   // 50 MB
                'mimetypes:image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime'],
            // el enlace que ya tenía (aunque sea un archivo subido, /storage/...) se acepta tal cual
            'archivo' => ['nullable', $material ? 'nullable' : 'required_without:subir', 'max:500',
                fn ($attr, $v, $falla) => $v && $v !== $actual && ! preg_match('#^https://\S+$#', $v) ? $falla('El enlace del archivo debe ser un enlace válido (https://...).') : null],
        ], [
            'subir.required_without' => 'Suba el archivo o pegue un enlace.',
            'archivo.required_without' => 'Suba el archivo o pegue un enlace.',
            'subir.mimetypes' => 'El archivo debe ser una imagen (JPG, PNG, WEBP) o un video (MP4, WEBM, MOV).',
        ]);
        $cot = Cotizacion::findOrFail($datos['cotizacion_id']);
        $this->exigirPropia($cot);
        if ($motivo = $cot->bloqueoPublicar()) {
            throw ValidationException::withMessages(['cotizacion_id' => "No se puede subir material: $motivo"]);
        }
        if ($request->hasFile('subir')) {
            // Se guarda en storage/app/public/materiales y se sirve en /storage/... (php artisan storage:link)
            $datos['archivo'] = '/storage/'.$request->file('subir')->store('materiales', 'public');
        } elseif (empty($datos['archivo'])) {
            $datos['archivo'] = $actual;
        }
        unset($datos['subir']);

        return $datos;
    }

    private function exigirSinPautas(Material $material, string $accion): void
    {
        if ($material->pautas()->where('estado', '<>', 'cancelada')->exists()) {
            throw ValidationException::withMessages(['material' => "No se puede $accion: el material ya tiene pautas programadas o publicadas. Cancélelas primero."]);
        }
    }

    /** Borra el archivo subido al servidor (los enlaces externos no se tocan). */
    private function borrarArchivo(?string $archivo): void
    {
        if ($archivo && str_starts_with($archivo, '/storage/')) {
            \Illuminate\Support\Facades\Storage::disk('public')->delete(substr($archivo, strlen('/storage/')));
        }
    }

    public function validarMaterial(Request $request, Material $material)
    {
        $datos = $request->validate([
            'estado' => ['required', Rule::in(['aprobado', 'rechazado'])],
            'observacion' => ['required_if:estado,rechazado', 'nullable', 'string', 'max:500'],
        ], ['observacion.required_if' => 'Indique el motivo del rechazo.']);
        $material->update($datos + ['validado_por' => $request->user()->id]);

        return $material;
    }

    // ---------- Pautas ----------

    public function pautas(Request $request)
    {
        return $this->soloPropios(Pauta::with('cuenta:id,red_social,nombre_cuenta', 'material:id,titulo,cotizacion_id', 'detalle.servicio:id,nombre'), 'material.cotizacion')
            ->when($request->query('estado'), fn ($q, $e) => $q->where('estado', $e))
            ->when($request->query('cuenta_id'), fn ($q, $c) => $q->where('cuenta_red_social_id', $c))
            ->when($request->query('cotizacion_id'), fn ($q, $c) => $q->whereHas('material', fn ($m) => $m->where('cotizacion_id', $c)))
            ->orderByDesc('inicio')->paginate(15);
    }

    /** Publicaciones que compró la cotización de este material, con cuántas faltan programar. */
    public function publicaciones(Material $material)
    {
        $this->exigirPropia($material->cotizacion);

        return Publicaciones::deCotizacion($material->cotizacion);
    }

    /** Avance de la programación de una cotización (detalle de la cotización). */
    public function publicacionesCotizacion(Cotizacion $cotizacion)
    {
        $this->exigirPropia($cotizacion);

        return Publicaciones::deCotizacion($cotizacion);
    }

    /**
     * Programa UNA publicación comprada: el tipo y la red salen del servicio (pieza elegida), la cuenta es la oficial
     * de esa red y no se puede pasar de la cantidad comprada.
     */
    public function programarPauta(Request $request)
    {
        $datos = $request->validate([
            'material_id' => ['required', Rule::exists('materiales', 'id')->where('estado', 'aprobado')],
            'publicacion' => ['required', 'string', 'regex:/^\d+\|[a-z_]+\|[A-Za-z]+$/'],
            'inicio' => ['required', 'date', 'after:now'],
            'fin' => ['nullable', 'date', 'after:inicio'],
        ], [
            'material_id.exists' => 'El material no existe o todavía no fue aprobado.',
            'publicacion.required' => 'Elija qué publicación de la cotización va a programar.',
        ]);
        $material = Material::findOrFail($datos['material_id']);
        if ($motivo = $material->cotizacion->bloqueoPublicar()) {
            throw ValidationException::withMessages(['material_id' => "No se puede programar: $motivo"]);
        }
        $pieza = collect(Publicaciones::deCotizacion($material->cotizacion))->firstWhere('clave', $datos['publicacion']);
        if (! $pieza) {
            throw ValidationException::withMessages(['publicacion' => 'Esa publicación no es parte de la cotización de este material.']);
        }
        if ($pieza['pendientes'] < 1) {
            throw ValidationException::withMessages(['publicacion' => "Ya se programaron {$pieza['total']} de {$pieza['total']}: {$pieza['texto']} ({$pieza['servicio']})."]);
        }
        $cuenta = CuentaRedSocial::where('red_social', $pieza['red'])->where('estado', true)->orderBy('id')->first();
        if (! $cuenta) {
            throw ValidationException::withMessages(['publicacion' => "No hay una cuenta activa de {$pieza['red']} en Cuentas de redes."]);
        }
        if ($pieza['tipo'] === 'en_vivo' && empty($datos['fin'])) {
            throw ValidationException::withMessages(['fin' => 'Indique a qué hora termina la transmisión en vivo.']);
        }

        $datos = [
            'material_id' => $material->id, 'detalle_cotizacion_id' => $pieza['detalle_cotizacion_id'], 'cuenta_red_social_id' => $cuenta->id,
            'tipo' => $pieza['tipo'], 'inicio' => $datos['inicio'],
            // spot, mención, post, historia y reel ocupan 1 minuto; el en vivo, lo que dure.
            'fin' => $pieza['tipo'] === 'en_vivo' ? $datos['fin'] : Carbon::parse($datos['inicio'])->addMinute(),
        ];

        $choque = Pauta::where('cuenta_red_social_id', $datos['cuenta_red_social_id'])->where('estado', '<>', 'cancelada')
            ->where('inicio', '<', $datos['fin'])->where('fin', '>', $datos['inicio'])->exists();
        if ($choque) {
            throw ValidationException::withMessages(['inicio' => 'Esa cuenta ya tiene otra pauta en ese horario.']);
        }

        return response()->json(Pauta::create($datos)->load('material:id,cotizacion_id'), 201);   // el panel vuelve a ese contrato
    }

    public function publicarPauta(Request $request, Pauta $pauta)
    {
        // En la TV abierta no hay enlace: basta con marcarla como emitida. En redes el enlace es obligatorio.
        $tv = $pauta->cuenta?->red_social === 'TV';
        $datos = $request->validate(['url_publicacion' => [$tv ? 'nullable' : 'required', 'url:https', 'max:500']]);
        $this->exigirEstadoPauta($pauta);
        $pauta->update($datos + ['estado' => 'publicada']);

        return $pauta;
    }

    public function cancelarPauta(Pauta $pauta)
    {
        $this->exigirEstadoPauta($pauta);
        $pauta->update(['estado' => 'cancelada']);

        return $pauta;
    }

    // ---------- Métricas ----------

    public function metricas(Pauta $pauta)
    {
        $this->exigirPropia($pauta->material->cotizacion);

        return $pauta->metricas;
    }

    public function registrarMetrica(Request $request, Pauta $pauta)
    {
        if ($pauta->estado !== 'publicada') {
            throw ValidationException::withMessages(['pauta' => 'Solo se registran métricas de pautas publicadas.']);
        }
        $datos = $request->validate([
            'vistas' => ['required', 'integer', 'min:0'],
            'reacciones' => ['required', 'integer', 'min:0'],
            'comentarios' => ['required', 'integer', 'min:0'],
            'compartidos' => ['required', 'integer', 'min:0'],
        ]);

        return response()->json($pauta->metricas()->create($datos), 201);
    }

    private function exigirEstadoPauta(Pauta $pauta): void
    {
        if ($pauta->estado !== 'programada') {
            throw ValidationException::withMessages(['estado' => 'La pauta ya fue publicada o cancelada.']);
        }
    }
}
