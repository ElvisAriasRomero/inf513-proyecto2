<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Registra lo que cada usuario hace en el sistema: solo las acciones que cambian algo (crear, editar, eliminar, aprobar,
 * pagar...). Las consultas (GET) no se registran: abrir una pantalla, paginar o filtrar llenaba la bitácora de "Vio ...".
 * El inicio y cierre de sesión se registran en AuthController.
 */
class Bitacora
{
    public function handle(Request $request, Closure $next)
    {
        $respuesta = $next($request);

        $uri = $request->route()?->uri();
        if ($uri && ! $request->isMethodSafe() && ! in_array($uri, ['api/login', 'api/logout'], true)) {
            self::registrar($request, 'acceso', auth('sanctum')->user(), $uri);
        }

        return $respuesta;
    }

    /** Qué hizo el usuario, en palabras simples (el recurso guardado es la ruta técnica de la API). */
    private const ACCIONES = [
        'GET menu' => 'Abrió el panel', 'GET yo' => 'Abrió el panel',
        'GET buscar' => 'Usó el buscador', 'PUT perfil' => 'Actualizó su perfil', 'POST registro' => 'Creó su cuenta',
        'GET servicios' => 'Vio los servicios', 'GET servicios/{servicio}' => 'Vio un servicio', 'POST servicios' => 'Registró un servicio',
        'PUT servicios/{servicio}' => 'Editó un servicio', 'DELETE servicios/{servicio}' => 'Eliminó un servicio',
        'GET cuentas' => 'Vio las cuentas de redes', 'POST cuentas' => 'Registró una cuenta de red',
        'PUT cuentas/{cuenta}' => 'Editó una cuenta de red', 'DELETE cuentas/{cuenta}' => 'Eliminó una cuenta de red',
        'GET cotizaciones' => 'Vio las cotizaciones', 'GET cotizaciones/{cotizacion}' => 'Vio una cotización',
        'POST cotizaciones' => 'Creó una cotización', 'PUT cotizaciones/{cotizacion}' => 'Editó una cotización',
        'DELETE cotizaciones/{cotizacion}' => 'Eliminó una cotización', 'POST cotizaciones/{cotizacion}/aprobar' => 'Aprobó una cotización',
        'POST cotizaciones/{cotizacion}/rechazar' => 'Rechazó una cotización', 'GET cotizaciones/{cotizacion}/publicaciones' => 'Vio las publicaciones de un contrato',
        'GET materiales' => 'Vio el material', 'POST materiales' => 'Subió material', 'PUT materiales/{material}' => 'Editó material',
        'DELETE materiales/{material}' => 'Eliminó material', 'POST materiales/{material}/validar' => 'Revisó material',
        'GET materiales/{material}/publicaciones' => 'Vio las publicaciones de un material',
        'GET pautas' => 'Vio las pautas', 'POST pautas' => 'Programó una pauta', 'POST pautas/{pauta}/publicar' => 'Marcó una pauta como publicada',
        'POST pautas/{pauta}/cancelar' => 'Canceló una pauta', 'GET pautas/{pauta}/metricas' => 'Vio las métricas de una pauta',
        'POST pautas/{pauta}/metricas' => 'Registró métricas', 'POST pautas/{pauta}/capturar' => 'Capturó métricas (scraping)',
        'GET paginas' => 'Vio las páginas sospechosas', 'POST paginas' => 'Registró una página sospechosa',
        'POST paginas/buscar' => 'Buscó páginas sospechosas', 'POST paginas/{pagina}/{estado}' => 'Revisó una página sospechosa',
        'GET plan-pagos' => 'Vio el plan de pagos', 'GET pagos' => 'Vio el historial de pagos', 'GET pagos/{pago}' => 'Vio un pago',
        'POST cuotas/{cuota}/pagar' => 'Inició un pago con tarjeta', 'POST cuotas/{cuota}/efectivo' => 'Registró un pago en efectivo',
        'POST pagos/{pago}/verificar' => 'Verificó un pago con tarjeta',
        'POST pagos/{pago}/anular' => 'Anuló un pago',
        'GET estadisticas/negocio' => 'Vio el dashboard', 'GET reportes/{tipo}' => 'Generó un reporte', 'GET bitacora' => 'Vio la bitácora',
        'GET usuarios' => 'Vio los usuarios', 'POST usuarios' => 'Registró un usuario', 'PUT usuarios/{usuario}' => 'Editó un usuario',
        'DELETE usuarios/{usuario}' => 'Eliminó un usuario', 'GET roles' => 'Vio los roles', 'POST roles' => 'Registró un rol',
        'PUT roles/{rol}' => 'Editó un rol', 'DELETE roles/{rol}' => 'Eliminó un rol',
    ];

    public static function accion(?string $metodo, ?string $recurso): string
    {
        $ruta = preg_replace('#^api/#', '', (string) $recurso);

        return self::ACCIONES["$metodo $ruta"] ?? (ucfirst(trim(str_replace(['/', '-'], ' ', preg_replace('#\{[^}]+\}#', '', $ruta)))) ?: '—');
    }

    /** "Mozilla/5.0 (Windows NT 10.0...) ... Edg/157" -> "Edge en Windows" */
    public static function navegador(?string $agente): string
    {
        $a = (string) $agente;
        if ($a === '') {
            return '—';
        }
        $nav = match (true) {
            str_contains($a, 'Edg/') => 'Edge', str_contains($a, 'OPR/') => 'Opera', str_contains($a, 'Firefox/') => 'Firefox',
            str_contains($a, 'Chrome/') => 'Chrome', str_contains($a, 'Safari/') => 'Safari', default => 'Otro navegador',
        };
        $so = match (true) {
            str_contains($a, 'Android') => 'Android', str_contains($a, 'iPhone') || str_contains($a, 'iPad') => 'iPhone',
            str_contains($a, 'Windows') => 'Windows', str_contains($a, 'Mac OS') => 'Mac', str_contains($a, 'Linux') => 'Linux', default => null,
        };

        return $so ? "$nav en $so" : $nav;
    }

    public static function registrar(Request $request, string $evento, $usuario = null, ?string $recurso = null, ?string $email = null): void
    {
        DB::table('bitacora')->insert([
            'usuario_id' => $usuario?->id,
            'email' => $email ?? $usuario?->email,
            'evento' => $evento,
            'recurso' => $recurso ? substr($recurso, 0, 150) : null,
            'metodo' => $request->method(),
            'ip' => $request->ip(),
            'agente' => substr((string) $request->userAgent(), 0, 255),
            'fecha' => now(),
        ]);
    }
}
