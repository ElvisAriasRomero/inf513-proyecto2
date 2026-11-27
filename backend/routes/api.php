<?php

use App\Http\Controllers\AuthController;
use App\Http\Controllers\CatalogoController as Cat;
use App\Http\Controllers\CotizacionController as Cot;
use App\Http\Controllers\PagoController as Pag;
use App\Http\Controllers\PublicidadController as Pub;
use App\Http\Controllers\ReporteController as Rep;
use App\Http\Controllers\ScrapingController as Scr;
use App\Http\Controllers\SeguridadController as Seg;
use Illuminate\Support\Facades\Route;

// ---------- Público ----------
Route::post('registro', [AuthController::class, 'registro'])->middleware('throttle:10,1');
Route::post('login', [AuthController::class, 'login'])->middleware('throttle:5,1');
Route::get('menu', [Seg::class, 'menu']);
Route::get('buscar', [Rep::class, 'buscar']);
Route::get('servicios', [Cat::class, 'servicios']);
Route::get('servicios/{servicio}', [Cat::class, 'servicio']);
Route::post('pagofacil/callback', [Pag::class, 'callback']);

// ---------- Con sesión (los permisos salen de la matriz rol_permiso) ----------
Route::middleware('auth:sanctum')->group(function () {
    Route::post('logout', [AuthController::class, 'logout']);
    Route::get('yo', [AuthController::class, 'yo']);
    Route::get('notificaciones', [\App\Http\Controllers\NotificacionController::class, 'index']);   // según los permisos de cada uno
    Route::put('perfil', [AuthController::class, 'perfil']);

    // Usuarios
    Route::get('usuarios', [Seg::class, 'usuarios'])->middleware('permiso:usuarios.ver');
    Route::post('usuarios', [Seg::class, 'guardarUsuario'])->middleware('permiso:usuarios.crear');
    Route::put('usuarios/{usuario}', [Seg::class, 'guardarUsuario'])->middleware('permiso:usuarios.editar');
    Route::delete('usuarios/{usuario}', [Seg::class, 'eliminarUsuario'])->middleware('permiso:usuarios.eliminar');

    // Roles
    Route::get('roles', [Seg::class, 'roles'])->middleware('permiso:roles.ver,usuarios.ver');
    Route::post('roles', [Seg::class, 'guardarRol'])->middleware('permiso:roles.crear');
    Route::put('roles/{rol}', [Seg::class, 'guardarRol'])->middleware('permiso:roles.editar');
    Route::delete('roles/{rol}', [Seg::class, 'eliminarRol'])->middleware('permiso:roles.eliminar');

    // Servicios y cuentas de redes
    Route::post('servicios', [Cat::class, 'guardarServicio'])->middleware('permiso:servicios.crear');
    Route::put('servicios/{servicio}', [Cat::class, 'guardarServicio'])->middleware('permiso:servicios.editar');
    Route::delete('servicios/{servicio}', [Cat::class, 'eliminarServicio'])->middleware('permiso:servicios.eliminar');
    Route::get('cuentas', [Cat::class, 'cuentas'])->middleware('permiso:cuentas.ver,pautas.crear');
    Route::post('cuentas', [Cat::class, 'guardarCuenta'])->middleware('permiso:cuentas.crear');
    Route::put('cuentas/{cuenta}', [Cat::class, 'guardarCuenta'])->middleware('permiso:cuentas.editar');
    Route::delete('cuentas/{cuenta}', [Cat::class, 'eliminarCuenta'])->middleware('permiso:cuentas.eliminar');

    // Cotizaciones
    Route::get('cotizaciones', [Cot::class, 'index'])->middleware('permiso:cotizaciones.ver');
    Route::get('cotizaciones/{cotizacion}', [Cot::class, 'show'])->middleware('permiso:cotizaciones.ver');
    Route::post('cotizaciones', [Cot::class, 'store'])->middleware('permiso:cotizaciones.crear');
    Route::put('cotizaciones/{cotizacion}', [Cot::class, 'update'])->middleware('permiso:cotizaciones.editar');
    Route::delete('cotizaciones/{cotizacion}', [Cot::class, 'destroy'])->middleware('permiso:cotizaciones.eliminar');
    Route::post('cotizaciones/{cotizacion}/aprobar', [Cot::class, 'aprobar'])->middleware('permiso:cotizaciones.aprobar');
    Route::post('cotizaciones/{cotizacion}/rechazar', [Cot::class, 'rechazar'])->middleware('permiso:cotizaciones.aprobar');

    // Material, pautas y métricas
    Route::get('materiales', [Pub::class, 'materiales'])->middleware('permiso:materiales.ver');
    Route::post('materiales', [Pub::class, 'subirMaterial'])->middleware('permiso:materiales.crear');
    Route::put('materiales/{material}', [Pub::class, 'editarMaterial'])->middleware('permiso:materiales.crear');
    Route::delete('materiales/{material}', [Pub::class, 'eliminarMaterial'])->middleware('permiso:materiales.crear');
    Route::post('materiales/{material}/validar', [Pub::class, 'validarMaterial'])->middleware('permiso:materiales.validar');
    Route::get('pautas', [Pub::class, 'pautas'])->middleware('permiso:pautas.ver');
    Route::post('pautas', [Pub::class, 'programarPauta'])->middleware('permiso:pautas.crear');
    Route::get('materiales/{material}/publicaciones', [Pub::class, 'publicaciones'])->middleware('permiso:pautas.crear');
    Route::get('cotizaciones/{cotizacion}/publicaciones', [Pub::class, 'publicacionesCotizacion'])->middleware('permiso:cotizaciones.ver');
    Route::post('pautas/{pauta}/publicar', [Pub::class, 'publicarPauta'])->middleware('permiso:pautas.editar');
    Route::post('pautas/{pauta}/cancelar', [Pub::class, 'cancelarPauta'])->middleware('permiso:pautas.editar');
    Route::get('pautas/{pauta}/metricas', [Pub::class, 'metricas'])->middleware('permiso:metricas.ver');
    Route::post('pautas/{pauta}/metricas', [Pub::class, 'registrarMetrica'])->middleware('permiso:metricas.crear');
    Route::post('pautas/{pauta}/capturar', [Scr::class, 'capturar'])->middleware('permiso:metricas.crear');   // scraping

    // Páginas sospechosas (scraping en DuckDuckGo)
    Route::get('paginas', [Scr::class, 'paginas'])->middleware('permiso:paginas.ver');
    Route::post('paginas', [Scr::class, 'guardar'])->middleware('permiso:paginas.buscar');
    Route::post('paginas/buscar', [Scr::class, 'buscar'])->middleware('permiso:paginas.buscar');
    Route::post('paginas/{pagina}/{estado}', [Scr::class, 'revisar'])->whereNumber('pagina')->whereIn('estado', ['denunciada', 'descartada'])
        ->middleware('permiso:paginas.revisar');

    // Pagos electrónicos
    Route::get('plan-pagos', [Pag::class, 'plan'])->middleware('permiso:pagos.ver');
    Route::get('pagos', [Pag::class, 'index'])->middleware('permiso:pagos.ver');
    Route::get('pagos/{pago}', [Pag::class, 'ver'])->middleware('permiso:pagos.ver');
    Route::post('cuotas/{cuota}/pagar', [Pag::class, 'pagar'])->middleware('permiso:pagos.pagar,pagos.confirmar');   // QR
    Route::post('pagos/{pago}/verificar', [Pag::class, 'verificar'])->middleware('permiso:pagos.ver');
    Route::post('pagos/{pago}/anular', [Pag::class, 'anular'])->middleware('permiso:pagos.pagar,pagos.confirmar');
    Route::post('pagos/{pago}/confirmar', [Pag::class, 'confirmar'])->middleware('permiso:pagos.confirmar');
    Route::post('cuotas/{cuota}/efectivo', [Pag::class, 'efectivo'])->middleware('permiso:pagos.confirmar');

    // Bitácora y estadísticas
    Route::get('bitacora', [Rep::class, 'bitacora'])->middleware('permiso:bitacora.ver');
    Route::get('estadisticas/negocio', [Rep::class, 'negocio'])->middleware('permiso:estadisticas.negocio');
    Route::get('reportes/{tipo}', [Rep::class, 'reporte'])->middleware('permiso:reportes.ver');
});
