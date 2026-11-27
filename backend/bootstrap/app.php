<?php

use App\Http\Middleware\Bitacora;
use App\Http\Middleware\Permiso;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Exceptions\ThrottleRequestsException;
use Illuminate\Http\Request;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->alias(['permiso' => Permiso::class]);
        $middleware->appendToGroup('api', Bitacora::class);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api/*') || $request->expectsJson(),
        );
        // Mensajes en español para los errores comunes de la API.
        $exceptions->render(fn (AuthenticationException $e) => response()->json(['message' => 'Debe iniciar sesión.'], 401));
        $exceptions->render(fn (ThrottleRequestsException $e) => response()->json(['message' => 'Demasiados intentos. Espere un minuto e intente de nuevo.'], 429));
        $exceptions->render(fn (NotFoundHttpException $e, Request $r) => $r->is('api/*')
            ? response()->json(['message' => $e->getPrevious() instanceof ModelNotFoundException || $r->route() ?'El registro no existe.' : 'Recurso no encontrado.'], 404)
            : null);
    })->create();
