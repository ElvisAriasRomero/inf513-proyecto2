<?php

namespace App\Http\Controllers;

use App\Http\Middleware\Bitacora;
use App\Models\Cotizacion;
use App\Models\CuentaRedSocial;
use App\Models\Pauta;
use App\Models\Servicio;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/** Búsqueda, bitácora, estadísticas y reportes. */
class ReporteController extends Controller
{
    /** Buscador del encabezado. Público: servicios, cuentas y pautas publicadas; con sesión también cotizaciones. */
    public function buscar(Request $request)
    {
        $request->validate(['q' => ['required', 'string', 'min:2', 'max:60']]);
        $q = '%'.addcslashes($request->query('q'), '%_\\').'%';
        $u = auth('sanctum')->user();

        $res = [
            'servicios' => Servicio::where('estado', true)->where(fn ($w) => $w->where('nombre', 'ilike', $q)->orWhere('descripcion', 'ilike', $q))
                ->limit(10)->get(['id', 'nombre', 'descripcion', 'precio']),
            'cuentas' => CuentaRedSocial::where('estado', true)->where(fn ($w) => $w->where('nombre_cuenta', 'ilike', $q)->orWhere('red_social', 'ilike', $q))
                ->limit(10)->get(['id', 'red_social', 'nombre_cuenta', 'url']),
            'publicaciones' => Pauta::where('estado', 'publicada')->whereHas('material', fn ($m) => $m->where('titulo', 'ilike', $q))
                ->with('material:id,titulo', 'cuenta:id,red_social,nombre_cuenta')->limit(10)->get(['id', 'material_id', 'cuenta_red_social_id', 'tipo', 'url_publicacion']),
        ];

        if ($u?->puede('cotizaciones.ver')) {
            $request->setUserResolver(fn () => $u);
            $res['cotizaciones'] = $this->soloPropios(Cotizacion::with('cliente:id,nombres,apellidos'))
                ->where(fn ($w) => $w->whereHas('cliente', fn ($c) => $c->where(DB::raw("nombres || ' ' || apellidos"), 'ilike', $q))
                    ->orWhere(DB::raw('id::text'), 'like', trim($q, '%'))
                    ->orWhereHas('detalles.servicio', fn ($s) => $s->where('nombre', 'ilike', $q)))
                ->limit(10)->get(['id', 'cliente_id', 'fecha', 'total', 'estado']);
        }

        return $res;
    }

    public function bitacora(Request $request)
    {
        $request->validate([
            'evento' => ['nullable', 'in:login_ok,login_fallido,logout,acceso'],
            'desde' => ['nullable', 'date'],
            'hasta' => ['nullable', 'date', 'after_or_equal:desde'],
        ]);

        return DB::table('bitacora')->leftJoin('usuarios', 'usuarios.id', '=', 'bitacora.usuario_id')
            ->select('bitacora.*', DB::raw("usuarios.nombres || ' ' || usuarios.apellidos as usuario"))
            ->when($request->query('evento'), fn ($q, $e) => $q->where('evento', $e))
            ->when($request->query('desde'), fn ($q, $d) => $q->whereDate('fecha', '>=', $d))
            ->when($request->query('hasta'), fn ($q, $h) => $q->whereDate('fecha', '<=', $h))
            ->when($request->query('q'), fn ($q, $t) => $q->where(fn ($w) => $w->where('bitacora.email', 'ilike', "%$t%")->orWhere('recurso', 'ilike', "%$t%")))
            ->orderByDesc('bitacora.id')->paginate(20)
            ->through(fn ($r) => (array) $r + ['accion' => Bitacora::accion($r->metodo, $r->recurso), 'navegador' => Bitacora::navegador($r->agente)]);
    }

    public function negocio()
    {
        return [
            'resumen' => [
                'clientes' => DB::table('usuarios')->join('roles', 'roles.id', '=', 'usuarios.rol_id')->where('roles.solo_propios', true)->count(),
                'cotizaciones' => DB::table('cotizaciones')->count(),
                'ingresos' => (float) DB::table('pagos')->where('estado', 'pagado')->sum('monto'),
                'por_cobrar' => (float) DB::table('cuotas')->where('estado', '<>', 'pagada')->sum('monto'),
                'cuotas_vencidas' => DB::table('cuotas')->where('estado', 'vencida')->count(),
                'pautas_publicadas' => DB::table('pautas')->where('estado', 'publicada')->count(),
            ],
            // Ingresos para la curva del Dashboard: últimos 14 días, 12 meses, 8 trimestres y 5 años (con 0 donde no hubo cobros)
            'ingresos' => [
                'dia' => $this->serieIngresos('day', '1 day', 14),
                'mes' => $this->serieIngresos('month', '1 month', 12),
                'trimestre' => $this->serieIngresos('quarter', '3 months', 8),
                'anio' => $this->serieIngresos('year', '1 year', 5),
            ],
            'ingresos_por_metodo' => DB::table('pagos')->where('estado', 'pagado')
                ->selectRaw('metodo, count(*) as cantidad, sum(monto)::float as total')->groupBy('metodo')->get(),
            'servicios_mas_vendidos' => DB::table('detalle_cotizacion as d')->join('servicios as s', 's.id', '=', 'd.servicio_id')
                ->selectRaw('s.nombre, sum(d.cantidad)::int as cantidad, sum(d.subtotal)::float as total')
                ->groupBy('s.nombre')->orderByDesc('cantidad')->limit(10)->get(),
            'pautas_por_red' => DB::table('pautas as p')->join('cuentas_red_social as c', 'c.id', '=', 'p.cuenta_red_social_id')
                ->selectRaw('c.red_social, count(*) as cantidad')->groupBy('c.red_social')->get(),
            'alcance_por_red' => DB::table('metricas as m')->join('pautas as p', 'p.id', '=', 'm.pauta_id')
                ->join('cuentas_red_social as c', 'c.id', '=', 'p.cuenta_red_social_id')
                ->whereRaw('m.id = (SELECT id FROM metricas WHERE pauta_id = m.pauta_id ORDER BY fecha_captura DESC LIMIT 1)')
                ->selectRaw('c.red_social, sum(m.vistas)::int as vistas, sum(m.reacciones + m.comentarios + m.compartidos)::int as interacciones')
                ->groupBy('c.red_social')->get(),
        ];
    }

    /** Total cobrado por período: generate_series pone todos los períodos aunque no tengan pagos. */
    private function serieIngresos(string $unidad, string $paso, int $cantidad): array
    {
        // $unidad y $paso vienen de constantes de arriba (nunca del usuario)
        return DB::select("
            SELECT to_char(p.inicio, 'YYYY-MM-DD') AS inicio, COALESCE(SUM(g.monto), 0)::float AS total, COUNT(g.id) AS cantidad
            FROM generate_series(date_trunc('$unidad', now()) - interval '$paso' * ?, date_trunc('$unidad', now()), interval '$paso') AS p(inicio)
            LEFT JOIN pagos g ON g.estado = 'pagado' AND date_trunc('$unidad', g.pagado_en) = p.inicio
            GROUP BY p.inicio ORDER BY p.inicio", [$cantidad - 1]);
    }

    /** Reportes con rango de fechas (?desde=&hasta=). Devuelve columnas + filas: el frontend los muestra, imprime y exporta. */
    public const REPORTES = [
        'cotizaciones' => 'Cotizaciones',
        'ingresos' => 'Ingresos cobrados',
        'por_cobrar' => 'Cuotas por cobrar',
        'servicios' => 'Servicios vendidos',
        'pautas' => 'Pautas y alcance',
        'accesos' => 'Inicios de sesión por usuario',
        'recursos' => 'Acciones más realizadas',
    ];

    public function reporte(Request $request, string $tipo)
    {
        abort_unless(isset(self::REPORTES[$tipo]), 404);
        $request->validate([
            'desde' => ['nullable', 'date'],
            'hasta' => ['nullable', 'date', 'after_or_equal:desde'],
        ]);
        $desde = $request->query('desde');
        $hasta = $request->query('hasta');
        $rango = fn ($q, string $col) => $q->when($desde, fn ($w) => $w->whereDate($col, '>=', $desde))->when($hasta, fn ($w) => $w->whereDate($col, '<=', $hasta));
        $cliente = DB::raw("u.nombres || ' ' || u.apellidos as cliente");

        [$columnas, $filas] = match ($tipo) {
            'cotizaciones' => [
                ['id' => 'N°', 'fecha' => 'Fecha', 'cliente' => 'Cliente', 'pago' => 'Pago', 'estado' => 'Estado', 'total' => 'Total (Bs)'],
                $rango(DB::table('cotizaciones as c')->join('usuarios as u', 'u.id', '=', 'c.cliente_id'), 'c.fecha')
                    ->select('c.id', 'c.fecha', $cliente, DB::raw("CASE WHEN c.tipo_pago = 'contado' THEN 'Pago único' ELSE c.nro_cuotas || ' cuotas' END as pago"), 'c.estado', DB::raw('c.total::float as total'))
                    ->orderBy('c.id')->get(),
            ],
            'ingresos' => [
                ['fecha' => 'Fecha de pago', 'pedido' => 'Pedido', 'cliente' => 'Cliente', 'cuota' => 'Cuota', 'metodo' => 'Método', 'monto' => 'Monto (Bs)'],
                $rango(DB::table('pagos as p')->join('usuarios as u', 'u.id', '=', 'p.usuario_id')->join('cuotas as q', 'q.id', '=', 'p.cuota_id')->where('p.estado', 'pagado'), 'p.pagado_en')
                    ->select(DB::raw("to_char(p.pagado_en, 'YYYY-MM-DD HH24:MI') as fecha"), 'p.pedido', $cliente,
                        DB::raw("'#' || q.cotizacion_id || ' · ' || q.nro as cuota"), DB::raw("CASE WHEN p.metodo = 'qr' THEN 'QR' ELSE 'Efectivo' END as metodo"), DB::raw('p.monto::float as monto'))
                    ->orderBy('p.pagado_en')->get(),
            ],
            'por_cobrar' => [
                ['vencimiento' => 'Vence', 'cliente' => 'Cliente', 'telefono' => 'Teléfono', 'cuota' => 'Cuota', 'estado' => 'Estado', 'monto' => 'Monto (Bs)'],
                $rango(DB::table('cuotas as q')->join('cotizaciones as c', 'c.id', '=', 'q.cotizacion_id')->join('usuarios as u', 'u.id', '=', 'c.cliente_id')
                    ->where('q.estado', '<>', 'pagada')->where('c.estado', 'aprobada'), 'q.vencimiento')
                    ->select('q.vencimiento', $cliente, 'u.telefono', DB::raw("'#' || c.id || ' · ' || q.nro || ' de ' || c.nro_cuotas as cuota"), 'q.estado', DB::raw('q.monto::float as monto'))
                    ->orderBy('q.vencimiento')->get(),
            ],
            'servicios' => [
                ['servicio' => 'Servicio', 'cotizaciones' => 'Cotizaciones', 'cantidad' => 'Cantidad', 'total' => 'Total (Bs)'],
                $rango(DB::table('detalle_cotizacion as d')->join('servicios as s', 's.id', '=', 'd.servicio_id')->join('cotizaciones as c', 'c.id', '=', 'd.cotizacion_id')
                    ->whereIn('c.estado', ['aprobada', 'pagada']), 'c.fecha')
                    ->select('s.nombre as servicio', DB::raw('count(distinct c.id) as cotizaciones'), DB::raw('sum(d.cantidad)::int as cantidad'), DB::raw('sum(d.subtotal)::float as total'))
                    ->groupBy('s.nombre')->orderByDesc('total')->get(),
            ],
            'pautas' => [
                ['inicio' => 'Inicio', 'material' => 'Material', 'red' => 'Dónde', 'tipo' => 'Tipo', 'estado' => 'Estado', 'vistas' => 'Vistas', 'interacciones' => 'Interacciones'],
                $rango(DB::table('pautas as p')->join('materiales as m', 'm.id', '=', 'p.material_id')->join('cuentas_red_social as r', 'r.id', '=', 'p.cuenta_red_social_id')
                    ->leftJoin(DB::raw('(SELECT DISTINCT ON (pauta_id) * FROM metricas ORDER BY pauta_id, fecha_captura DESC) as x'), 'x.pauta_id', '=', 'p.id'), 'p.inicio')
                    ->select(DB::raw("to_char(p.inicio, 'YYYY-MM-DD HH24:MI') as inicio"), 'm.titulo as material', DB::raw("r.red_social || ' · ' || r.nombre_cuenta as red"), 'p.tipo', 'p.estado',
                        DB::raw('coalesce(x.vistas, 0) as vistas'), DB::raw('coalesce(x.reacciones + x.comentarios + x.compartidos, 0) as interacciones'))
                    ->orderBy('p.inicio')->get(),
            ],
            'accesos' => [
                ['usuario' => 'Usuario', 'email' => 'Correo', 'aceptados' => 'Logins aceptados', 'fallidos' => 'Logins fallidos', 'ultimo' => 'Último ingreso'],
                $rango(DB::table('bitacora as b')->leftJoin('usuarios as u', 'u.id', '=', 'b.usuario_id')->whereIn('b.evento', ['login_ok', 'login_fallido']), 'b.fecha')
                    ->select(DB::raw("coalesce(u.nombres || ' ' || u.apellidos, '(no registrado)') as usuario"), 'b.email',
                        DB::raw("count(*) filter (where b.evento = 'login_ok') as aceptados"), DB::raw("count(*) filter (where b.evento = 'login_fallido') as fallidos"),
                        DB::raw("to_char(max(b.fecha) filter (where b.evento = 'login_ok'), 'YYYY-MM-DD HH24:MI') as ultimo"))
                    ->groupBy('usuario', 'b.email')->orderByDesc('fallidos')->orderByDesc('aceptados')->get(),
            ],
            'recursos' => [
                ['accion' => 'Acción', 'accesos' => 'Accesos', 'usuarios' => 'Usuarios distintos'],
                $rango(DB::table('bitacora')->where('evento', 'acceso'), 'fecha')
                    ->select('metodo', 'recurso', DB::raw('count(*) as accesos'), DB::raw('count(distinct usuario_id) as usuarios'))
                    ->groupBy('metodo', 'recurso')->orderByDesc('accesos')->limit(50)->get()
                    ->map(fn ($r) => ['accion' => Bitacora::accion($r->metodo, $r->recurso), 'accesos' => $r->accesos, 'usuarios' => $r->usuarios]),
            ],
        };

        return [
            'titulo' => self::REPORTES[$tipo],
            'columnas' => collect($columnas)->map(fn ($t, $k) => ['clave' => $k, 'titulo' => $t])->values(),
            'filas' => $filas,
        ];
    }
}
