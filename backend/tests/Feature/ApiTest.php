<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/** Recorre los requisitos del proyecto contra la API (esquema "pruebas" de publicidad_web, con el DemoSeeder). */
class ApiTest extends TestCase
{
    use RefreshDatabase;

    protected $seed = true;

    protected $seeder = \Database\Seeders\DemoSeeder::class;

    private function login(string $email): array
    {
        $token = $this->postJson('/api/login', ['email' => $email, 'password' => 'clave123'])->assertOk()->json('token');
        $this->app['auth']->forgetGuards(); // cada usuario con su propio token

        return ['Authorization' => "Bearer $token"];
    }

    public function test_login_bitacora_y_mensajes_en_espanol(): void
    {
        $this->postJson('/api/login', ['email' => 'cliente@tvu.test', 'password' => 'mala'])
            ->assertStatus(422)->assertJsonPath('errors.email.0', 'El correo o la contraseña no son correctos.');
        $this->postJson('/api/registro', ['nombres' => 'Ana1', 'email' => 'x'])
            ->assertStatus(422)
            ->assertJsonPath('errors.nombres.0', 'Los nombres solo pueden tener letras.')
            ->assertJsonPath('errors.email.0', 'Escriba un correo válido, por ejemplo nombre@gmail.com.')
            ->assertJsonPath('errors.telefono.0', 'El campo teléfono es obligatorio.');

        $this->login('cliente@tvu.test');
        $this->assertDatabaseHas('bitacora', ['evento' => 'login_fallido', 'email' => 'cliente@tvu.test']);
        $this->assertDatabaseHas('bitacora', ['evento' => 'login_ok', 'email' => 'cliente@tvu.test']);
    }

    public function test_menu_dinamico_y_matriz_de_acceso(): void
    {
        $publico = collect($this->getJson('/api/menu')->assertOk()->json())->pluck('titulo');
        $this->assertEquals(['Inicio', 'Servicios'], $publico->all());

        $cli = $this->login('cliente@tvu.test');
        // /api/yo devuelve los permisos del rol (la lista guardada en roles.permisos)
        $this->assertContains('pagos.pagar', $this->getJson('/api/yo', $cli)->assertOk()->json('permisos'));
        $this->assertNotContains('cotizaciones.aprobar', $this->getJson('/api/yo', $cli)->json('permisos'));
        $menu = collect($this->getJson('/api/menu', $cli)->json())->pluck('titulo')->all();
        $this->assertContains('Pagos', $menu);
        $this->assertNotContains('Seguridad', $menu);

        $this->getJson('/api/usuarios', $cli)->assertForbidden()->assertJsonPath('message', 'No tiene permiso para realizar esta acción.');
        $this->getJson('/api/reportes/ingresos', $cli)->assertForbidden();

        $dir = $this->login('director@tvu.test');
        // Reportes: los 7 tipos responden con columnas y filas; el rango de fechas filtra
        foreach (['cotizaciones', 'ingresos', 'por_cobrar', 'servicios', 'pautas', 'accesos', 'recursos'] as $tipo) {
            $this->getJson("/api/reportes/$tipo", $dir)->assertOk()->assertJsonStructure(['titulo', 'columnas' => [['clave', 'titulo']], 'filas']);
        }
        $this->assertEquals(700, collect($this->getJson('/api/reportes/ingresos', $dir)->json('filas'))->sum('monto'));
        $this->assertCount(0, $this->getJson('/api/reportes/ingresos?desde=2000-01-01&hasta=2000-12-31', $dir)->json('filas'));
        $this->assertCount(3, $this->getJson('/api/reportes/por_cobrar', $dir)->json('filas'));   // las 3 cuotas de Carla
        $this->getJson('/api/reportes/inventado', $dir)->assertNotFound();

        // Servicios: qué publica cada unidad (de ahí salen las pautas de la cotización)
        $servicio = ['nombre' => 'Spot de TV 30 s', 'precio' => 350, 'estado' => true];
        $this->putJson('/api/servicios/1', $servicio, $dir)->assertStatus(422)->assertJsonPath('errors.piezas.0', 'Elija qué publicaciones incluye el servicio.');
        $this->putJson('/api/servicios/1', $servicio + ['piezas' => ['spot@TV', 'reel@Marte']], $dir)->assertStatus(422);
        $this->putJson('/api/servicios/1', $servicio + ['piezas' => ['spot@TV', 'reel@TikTok']], $dir)->assertOk()
            ->assertJsonPath('piezas', [['tipo' => 'spot', 'red' => 'TV'], ['tipo' => 'reel', 'red' => 'TikTok']]);
        $this->getJson('/api/reportes/ingresos?desde=2026-12-01&hasta=2026-01-01', $dir)->assertStatus(422);
        $negocio = $this->getJson('/api/estadisticas/negocio', $dir)->assertOk()->assertJsonPath('resumen.ingresos', 700)
            ->assertJsonCount(14, 'ingresos.dia')->assertJsonCount(12, 'ingresos.mes')->assertJsonCount(8, 'ingresos.trimestre')->assertJsonCount(5, 'ingresos.anio');
        $this->assertEquals(700, collect($negocio->json('ingresos.dia'))->sum('total'));   // el cobro en efectivo del seeder es de hoy
    }

    public function test_cotizacion_en_cuotas_y_pagos(): void
    {
        $cli = $this->login('cliente@tvu.test');

        $cot = $this->postJson('/api/cotizaciones', ['tipo_pago' => 'cuotas', 'nro_cuotas' => 3, 'detalles' => [
            ['servicio_id' => 3, 'cantidad' => 1], ['servicio_id' => 5, 'cantidad' => 1],
        ]], $cli)->assertCreated()->assertJsonPath('total', '190.000')->json('id');

        // El cliente no se aprueba solo: lo hace el canal
        $this->postJson("/api/cotizaciones/$cot/aprobar", [], $cli)->assertForbidden();
        $cuotas = $this->postJson("/api/cotizaciones/$cot/aprobar", [], $this->login('encargado@tvu.test'))->assertOk()->json('cuotas');
        $this->app['auth']->forgetGuards();   // las siguientes peticiones vuelven a ser del cliente
        $this->assertSame(['63.333', '63.333', '63.334'], array_column($cuotas, 'monto'));

        // Solo QR (PagoFácil) o efectivo. Sin credenciales de PagoFácil el QR avisa y no deja pagos colgados.
        $sinQr = 'El pago con QR no está disponible: falta configurar PagoFácil.';
        $this->postJson("/api/cuotas/{$cuotas[0]['id']}/pagar", [], $cli)->assertStatus(422)->assertJsonPath('errors.pago.0', $sinQr);
        $this->postJson("/api/cuotas/{$cuotas[0]['id']}/efectivo", [], $cli)->assertForbidden();   // el efectivo lo registra el canal

        $enc = $this->login('encargado@tvu.test');
        $this->postJson("/api/cuotas/{$cuotas[0]['id']}/pagar", [], $enc)->assertStatus(422)->assertJsonPath('errors.pago.0', $sinQr);   // QR en caja
        $this->assertDatabaseMissing('pagos', ['cuota_id' => $cuotas[0]['id']]);
        foreach ($cuotas as $c) {
            $this->postJson("/api/cuotas/{$c['id']}/efectivo", [], $enc)->assertCreated()->assertJsonPath('estado', 'pagado');
        }
        $this->getJson("/api/cotizaciones/$cot", $enc)->assertJsonPath('estado', 'pagada');
        // Plan terminado: sale del plan de pagos y queda en el historial (con buscador y fechas)
        $this->assertNotContains($cot, array_column($this->getJson('/api/plan-pagos', $enc)->json('data'), 'id'));
        $this->assertCount(1, $this->getJson('/api/plan-pagos?q=carla', $enc)->json('data'));
        $this->assertCount(0, $this->getJson('/api/plan-pagos?hasta=2000-01-01', $enc)->json('data'));
        $this->assertCount(3, $this->getJson("/api/pagos?q=%23$cot&desde=".now()->toDateString(), $enc)->json('data'));

        // Otro cliente no ve la cotización ajena.
        $carla = $this->login('carla@tvu.test');
        $this->getJson("/api/cotizaciones/$cot", $carla)->assertNotFound()->assertJsonPath('message', 'El registro no existe.');
        $this->assertCount(1, $this->getJson('/api/plan-pagos', $carla)->json('data'));
    }

    public function test_pago_qr_con_pagofacil(): void
    {
        config(['services.pagofacil.token_service' => 'srv', 'services.pagofacil.token_secret' => 'sec',
            'services.pagofacil.metodo' => '4', 'services.pagofacil.modo_prueba' => true]);
        $estado = 1;
        $enviado = null;
        Http::fake(function ($req) use (&$estado, &$enviado) {
            $ruta = parse_url($req->url(), PHP_URL_PATH);
            if (str_ends_with($ruta, '/login')) {
                return Http::response(['error' => 0, 'values' => ['accessToken' => 'tok']]);
            }
            if (str_ends_with($ruta, '/generate-qr')) {
                $enviado = $req->data();

                return Http::response(['error' => 0, 'values' => ['qrBase64' => 'QUJD', 'transactionId' => 777]]);
            }

            return Http::response(['error' => 0, 'values' => ['paymentStatus' => $estado, 'pagofacilTransactionId' => 13253740,
                'paymentDate' => '2026-11-11', 'paymentTime' => '21:47:36',
                'paymentStatusDescription' => [1 => 'En Proceso', 2 => 'Pagado', 5 => 'Revisión'][$estado]]]);
        });

        // Carla paga su cuota 1 (cotización 2 del DemoSeeder). Modo prueba: al banco se le cobran 0.01 Bs.
        $carla = $this->login('carla@tvu.test');
        $cuota = \App\Models\Cuota::where('cotizacion_id', 2)->where('nro', 1)->first();
        $pago = $this->postJson("/api/cuotas/{$cuota->id}/pagar", [], $carla)->assertCreated()
            ->assertJsonPath('qr_base64', 'QUJD')->assertJsonPath('monto_cobrado', 0.01)->json();
        $this->assertSame([0.01, 4], [$enviado['amount'], $enviado['paymentMethod']]);

        $this->postJson("/api/pagos/{$pago['id']}/verificar", [], $carla)->assertOk()
            ->assertJsonPath('estado', 'pendiente')->assertJsonPath('aviso', 'PagoFácil todavía no registra el pago (estado: En Proceso).');
        $estado = 5;
        $this->postJson("/api/pagos/{$pago['id']}/verificar", [], $carla)->assertJsonPath('estado', 'pendiente')
            ->assertJsonPath('aviso', 'El banco ya cobró y PagoFácil lo tiene en revisión. Se confirmará solo cuando lo apruebe.');

        // Un aviso falso al callback no confirma nada: se consulta a PagoFácil, que sigue en revisión
        $ok = ['error' => 0, 'status' => 1, 'message' => 'Notificacion recibida correctamente', 'values' => true];
        $this->postJson('/api/pagofacil/callback', ['companyTransactionId' => $pago['pedido'], 'paymentStatus' => 2])->assertOk()->assertExactJson($ok);
        $this->assertDatabaseHas('pagos', ['id' => $pago['id'], 'estado' => 'pendiente']);

        // Pagado: lo confirma el aviso de PagoFácil (callback), con su n° de transacción y el monto real de la cuota
        $estado = 2;
        $this->postJson('/api/pagofacil/callback', ['companyTransactionId' => $pago['pedido']])->assertOk()->assertExactJson($ok);
        $this->assertDatabaseHas('pagos', ['id' => $pago['id'], 'estado' => 'pagado', 'nro_transaccion' => '13253740', 'monto' => $cuota->monto]);
        $this->assertSame('pagada', $cuota->fresh()->estado);
        $this->assertSame('2026-11-11 21:47:36', \App\Models\Pago::find($pago['id'])->pagado_en->format('Y-m-d H:i:s'));   // hora real del pago
    }

    public function test_pagofacil_sin_respuesta_no_traba_el_sistema(): void
    {
        config(['services.pagofacil.token_service' => 'srv', 'services.pagofacil.token_secret' => 'sec', 'services.pagofacil.metodo' => '4']);
        $llamadas = 0;
        Http::fake(function () use (&$llamadas) {
            $llamadas++;
            throw new \Illuminate\Http\Client\ConnectionException('cURL error 28: Operation timed out');
        });
        $carla = $this->login('carla@tvu.test');
        $cuota = \App\Models\Cuota::where('cotizacion_id', 2)->where('nro', 1)->first();
        $aviso = 'PagoFácil no responde en este momento. Intente de nuevo en unos segundos.';
        $this->postJson("/api/cuotas/{$cuota->id}/pagar", [], $carla)->assertStatus(422)->assertJsonPath('errors.pago.0', $aviso);
        // Durante el minuto siguiente ni siquiera se intenta: falla al instante
        $this->postJson("/api/cuotas/{$cuota->id}/pagar", [], $carla)->assertStatus(422)->assertJsonPath('errors.pago.0', $aviso);
        $this->assertSame(1, $llamadas);
    }

    public function test_notificaciones_segun_el_rol(): void
    {
        $carla = $this->login('carla@tvu.test');
        // Cliente: su cotización 2 (DemoSeeder) ya fue aprobada
        $this->getJson('/api/notificaciones', $carla)->assertOk()->assertJsonFragment(['titulo' => 'Tu cotización #2 fue aprobada', 'enlace' => '/panel/contratos/2']);

        // Le llega una cotización y un material al Director
        $nueva = $this->postJson('/api/cotizaciones', ['tipo_pago' => 'contado', 'detalles' => [['servicio_id' => 1, 'cantidad' => 1]]], $carla)->assertCreated()->json('id');
        $material = ['cotizacion_id' => 2, 'titulo' => 'Afiche feria', 'archivo' => 'https://drive.google.com/a', 'tipo' => 'imagen'];
        $this->postJson('/api/materiales', $material, $carla)->assertStatus(422)
            ->assertJsonPath('errors.cotizacion_id.0', 'No se puede subir material: Primero debe pagarse la primera cuota del contrato.');
        $this->assertFalse($this->getJson('/api/cotizaciones/2', $carla)->json('habilitada'));
        $cuota1 = \App\Models\Cuota::where('cotizacion_id', 2)->where('nro', 1)->value('id');
        $this->postJson("/api/cuotas/$cuota1/efectivo", [], $this->login('encargado@tvu.test'))->assertCreated();   // paga la 1.ª cuota en caja
        $this->app['auth']->forgetGuards();
        $this->assertTrue($this->getJson('/api/cotizaciones/2', $carla)->json('habilitada'));
        $mat = $this->postJson('/api/materiales', $material, $carla)->assertCreated()->json('id');
        $dir = $this->login('director@tvu.test');
        $titulos = array_column($this->getJson('/api/notificaciones', $dir)->assertOk()->json(), 'titulo');
        $this->assertContains("Nueva cotización #$nueva", $titulos);
        $this->assertContains('Material por revisar', $titulos);
        $this->assertNotContains('Tu cotización #2 fue aprobada', $titulos);   // eso es solo para el cliente

        // El Director aprueba el material: le llega al cliente
        $this->postJson("/api/materiales/$mat/validar", ['estado' => 'aprobado'], $dir)->assertOk();
        $carla = $this->login('carla@tvu.test');
        $this->getJson('/api/notificaciones', $carla)->assertJsonFragment(['titulo' => 'Tu material fue aprobado']);

        // El canal programa y publica la pauta en TV: al cliente le llega que salió
        $dir = $this->login('director@tvu.test');
        $clave = $this->getJson("/api/materiales/$mat/publicaciones", $dir)->json('0.clave');
        $pauta = $this->postJson('/api/pautas', ['material_id' => $mat, 'publicacion' => $clave, 'inicio' => now()->addDay()->format('Y-m-d H:i')], $dir)->assertCreated()->json('id');
        $this->postJson("/api/pautas/$pauta/publicar", [], $dir)->assertOk();
        $carla = $this->login('carla@tvu.test');
        $this->getJson('/api/notificaciones', $carla)->assertJsonFragment(['titulo' => 'Tu publicidad salió en TV', 'enlace' => '/panel/contratos/2']);
    }

    public function test_editar_y_eliminar_cotizacion(): void
    {
        $enc = $this->login('encargado@tvu.test');
        $cli = $this->getJson('/api/usuarios?q=carla', $enc)->json('data.0.id');
        $cot = $this->postJson('/api/cotizaciones', ['cliente_id' => $cli, 'tipo_pago' => 'contado', 'detalles' => [['servicio_id' => 1, 'cantidad' => 1]]], $enc)->json('id');

        // Rechazada se puede corregir y vuelve a quedar pendiente
        $this->postJson("/api/cotizaciones/$cot/rechazar", [], $enc)->assertOk();
        $this->putJson("/api/cotizaciones/$cot", ['tipo_pago' => 'cuotas', 'nro_cuotas' => 2, 'detalles' => [['servicio_id' => 1, 'cantidad' => 2]]], $enc)->assertOk();
        $this->assertDatabaseHas('cotizaciones', ['id' => $cot, 'estado' => 'pendiente', 'tipo_pago' => 'cuotas', 'nro_cuotas' => 2]);

        // Aprobada (contrato): ya no se edita
        $this->postJson("/api/cotizaciones/$cot/aprobar", [], $enc)->assertOk();
        $this->putJson("/api/cotizaciones/$cot", ['tipo_pago' => 'contado', 'detalles' => [['servicio_id' => 1, 'cantidad' => 1]]], $enc)
            ->assertStatus(422)->assertJsonPath('errors.estado.0', 'Una cotización aprobada ya es un contrato y no se puede modificar.');

        // El cliente edita y borra sus cotizaciones sin aprobar, pero un contrato solo lo borra el canal
        $carla = $this->login('carla@tvu.test');
        $propia = $this->postJson('/api/cotizaciones', ['tipo_pago' => 'contado', 'detalles' => [['servicio_id' => 2, 'cantidad' => 1]]], $carla)->json('id');
        $this->putJson("/api/cotizaciones/$propia", ['tipo_pago' => 'contado', 'detalles' => [['servicio_id' => 2, 'cantidad' => 3]]], $carla)->assertOk();
        $this->deleteJson("/api/cotizaciones/$propia", [], $carla)->assertNoContent();
        $this->deleteJson("/api/cotizaciones/$cot", [], $carla)->assertStatus(422)->assertJsonPath('errors.estado.0', 'Un contrato solo lo puede eliminar el canal.');
        $this->app['auth']->forgetGuards();

        // Eliminar un contrato borra en cascada cuotas, pagos, material y pautas
        $cuota = \App\Models\Cuota::where('cotizacion_id', $cot)->value('id');
        $this->postJson("/api/cuotas/$cuota/efectivo", [], $enc)->assertCreated();
        $mat = $this->postJson('/api/materiales', ['cotizacion_id' => $cot, 'titulo' => 'Afiche', 'archivo' => 'https://drive.google.com/x', 'tipo' => 'imagen'], $enc)->json('id');
        $this->deleteJson("/api/cotizaciones/$cot", [], $enc)->assertNoContent();
        $this->assertDatabaseMissing('cotizaciones', ['id' => $cot]);
        $this->assertDatabaseMissing('cuotas', ['cotizacion_id' => $cot]);
        $this->assertDatabaseMissing('pagos', ['cuota_id' => $cuota]);
        $this->assertDatabaseMissing('materiales', ['id' => $mat]);
    }

    public function test_pauta_sin_choque_de_horario(): void
    {
        $enc = $this->login('encargado@tvu.test');
        $mat = $this->postJson('/api/materiales', ['cotizacion_id' => 1, 'titulo' => 'Banner Feria', 'archivo' => 'https://drive.google.com/x', 'tipo' => 'imagen'], $enc)
            ->assertCreated()->json('id');
        $this->postJson('/api/pautas', ['material_id' => $mat, 'publicacion' => '1|spot|TV', 'inicio' => now()->addDay()->format('Y-m-d H:i')], $enc)
            ->assertStatus(422)->assertJsonPath('errors.material_id.0', 'El material no existe o todavía no fue aprobado.');
        $this->postJson("/api/materiales/$mat/validar", ['estado' => 'aprobado'], $enc)->assertOk();

        // Material subido desde el dispositivo (en vez de enlace): queda en /storage/materiales/...
        Storage::fake('public');
        $subido = $this->post('/api/materiales', ['cotizacion_id' => 1, 'titulo' => 'Afiche', 'tipo' => 'imagen',
            // PNG real de 1x1 (fake()->image() necesita la extensión GD, que no está instalada)
            'subir' => UploadedFile::fake()->createWithContent('afiche.png', base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='))], $enc + ['Accept' => 'application/json'])->assertCreated();
        $this->assertStringStartsWith('/storage/materiales/', $subido->json('archivo'));
        $this->postJson('/api/materiales', ['cotizacion_id' => 1, 'titulo' => 'Nada', 'tipo' => 'imagen'], $enc)
            ->assertStatus(422)->assertJsonPath('errors.subir.0', 'Suba el archivo o pegue un enlace.');

        $pubs = $this->getJson("/api/materiales/$mat/publicaciones", $enc)->assertOk()->assertJsonCount(1)
            ->assertJsonPath('0.texto', 'Spot en TV abierta')->assertJsonPath('0.total', 2)->assertJsonPath('0.pendientes', 2)->json();
        $hora = fn (int $h) => now()->addDay()->setTime($h, 0)->format('Y-m-d H:i');
        $datos = ['material_id' => $mat, 'publicacion' => $pubs[0]['clave'], 'inicio' => $hora(20)];
        $pauta = $this->postJson('/api/pautas', $datos, $enc)->assertCreated()->assertJsonPath('tipo', 'spot')->assertJsonPath('cuenta_red_social_id', 1)->json('id');
        $this->postJson('/api/pautas', $datos, $enc)->assertStatus(422)->assertJsonPath('errors.inicio.0', 'Esa cuenta ya tiene otra pauta en ese horario.');
        $this->postJson('/api/pautas', ['inicio' => $hora(21)] + $datos, $enc)->assertCreated();
        $this->postJson('/api/pautas', ['inicio' => $hora(22)] + $datos, $enc)->assertStatus(422)
            ->assertJsonPath('errors.publicacion.0', 'Ya se programaron 2 de 2: Spot en TV abierta (Spot de TV 30 s).');
        $this->getJson('/api/cotizaciones/1/publicaciones', $enc)->assertJsonPath('0.programadas', 2)->assertJsonPath('0.pendientes', 0);
        $this->assertSame([1], array_unique(array_column(array_column($this->getJson('/api/pautas?cotizacion_id=1', $enc)->json('data'), 'material'), 'cotizacion_id')));   // pautas del contrato
        // Cotizaciones (por aprobar) y Contratos (aprobadas o pagadas) son el mismo listado filtrado por estados
        $this->assertSame([], array_diff(array_column($this->getJson('/api/cotizaciones?estados=aprobada,pagada', $enc)->json('data'), 'estado'), ['aprobada', 'pagada']));
        $this->assertSame(0, $this->getJson('/api/cotizaciones?estados=pendiente,rechazada', $enc)->json('total'));
        $this->postJson('/api/pautas', ['publicacion' => '999|spot|TV'] + $datos, $enc)->assertStatus(422)
            ->assertJsonPath('errors.publicacion.0', 'Esa publicación no es parte de la cotización de este material.');

        // Editar / eliminar material: no si ya tiene pautas; si estaba aprobado vuelve a revisión; al eliminar se borra el archivo
        $this->putJson("/api/materiales/$mat", ['cotizacion_id' => 1, 'titulo' => 'Otro', 'tipo' => 'imagen'], $enc)
            ->assertStatus(422)->assertJsonPath('errors.material.0', 'No se puede editar: el material ya tiene pautas programadas o publicadas. Cancélelas primero.');
        $this->deleteJson("/api/materiales/$mat", [], $enc)->assertStatus(422);
        Storage::fake('public');
        $png = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==');
        $otro = $this->postJson('/api/materiales', ['cotizacion_id' => 1, 'titulo' => 'Afiche', 'archivo' => 'https://drive.google.com/a', 'tipo' => 'imagen'], $enc)->json('id');
        $this->postJson("/api/materiales/$otro/validar", ['estado' => 'aprobado'], $enc);
        $editado = $this->post("/api/materiales/$otro", ['_method' => 'PUT', 'cotizacion_id' => 1, 'titulo' => 'Afiche nuevo', 'tipo' => 'imagen',
            'subir' => UploadedFile::fake()->createWithContent('nuevo.png', $png)], $enc + ['Accept' => 'application/json'])
            ->assertOk()->assertJsonPath('titulo', 'Afiche nuevo')->assertJsonPath('estado', 'pendiente')->json('archivo');
        $this->putJson("/api/materiales/$otro", ['cotizacion_id' => 1, 'titulo' => 'Afiche 2', 'tipo' => 'imagen', 'archivo' => $editado], $enc)
            ->assertOk()->assertJsonPath('archivo', $editado);   // sin archivo nuevo se conserva el subido
        Storage::disk('public')->assertExists(substr($editado, strlen('/storage/')));
        $this->deleteJson("/api/materiales/$otro", [], $enc)->assertNoContent();
        Storage::disk('public')->assertMissing(substr($editado, strlen('/storage/')));

        // Transmisión en vivo: pide la hora de fin
        $cli = $this->getJson('/api/usuarios?q=cliente@tvu.test', $enc)->json('data.0.id');
        $vivo = $this->postJson('/api/cotizaciones', ['cliente_id' => $cli, 'tipo_pago' => 'contado', 'detalles' => [['servicio_id' => 6, 'cantidad' => 1]]], $enc)->json('id');
        $cuotaVivo = $this->postJson("/api/cotizaciones/$vivo/aprobar", [], $enc)->assertOk()->json('cuotas.0.id');
        $this->postJson('/api/materiales', ['cotizacion_id' => $vivo, 'titulo' => 'Logo', 'archivo' => 'https://drive.google.com/v', 'tipo' => 'imagen'], $enc)
            ->assertStatus(422)->assertJsonPath('errors.cotizacion_id.0', 'No se puede subir material: Primero debe pagarse el pago único del contrato.');
        $this->assertNotContains($vivo, array_column($this->getJson('/api/cotizaciones?habilitadas=1', $enc)->json('data'), 'id'));
        $this->postJson("/api/cuotas/$cuotaVivo/efectivo", [], $enc)->assertCreated();
        $this->assertContains($vivo, array_column($this->getJson('/api/cotizaciones?habilitadas=1', $enc)->json('data'), 'id'));
        $mv = $this->postJson('/api/materiales', ['cotizacion_id' => $vivo, 'titulo' => 'Logo en pantalla', 'archivo' => 'https://drive.google.com/v', 'tipo' => 'imagen'], $enc)->json('id');
        $this->postJson("/api/materiales/$mv/validar", ['estado' => 'aprobado'], $enc);
        $clave = $this->getJson("/api/materiales/$mv/publicaciones", $enc)->json('0.clave');
        $this->postJson('/api/pautas', ['material_id' => $mv, 'publicacion' => $clave, 'inicio' => $hora(8)], $enc)
            ->assertStatus(422)->assertJsonPath('errors.fin.0', 'Indique a qué hora termina la transmisión en vivo.');
        $this->postJson('/api/pautas', ['material_id' => $mv, 'publicacion' => $clave, 'inicio' => $hora(8), 'fin' => $hora(9)], $enc)
            ->assertCreated()->assertJsonPath('tipo', 'en_vivo');

        // Spot en TV abierta: se marca como emitido sin enlace
        $this->postJson("/api/pautas/$pauta/publicar", [], $enc)->assertOk()->assertJsonPath('estado', 'publicada')->assertJsonPath('url_publicacion', null);
        $this->postJson("/api/pautas/$pauta/metricas", ['vistas' => 2300, 'reacciones' => 160, 'comentarios' => 21, 'compartidos' => 14], $enc)->assertCreated();

        $this->getJson('/api/buscar?q=banner')->assertOk()->assertJsonCount(1, 'publicaciones');
    }

    public function test_busqueda(): void
    {
        $this->getJson('/api/buscar?q=reel')->assertOk()->assertJsonCount(2, 'servicios')->assertJsonMissingPath('cotizaciones'); // "Reel / TikTok" y el paquete (su descripción dice Reel)
        $this->getJson('/api/buscar?q=a')->assertStatus(422)->assertJsonPath('errors.q.0', 'Escriba al menos 2 letras para buscar.');
        $dir = $this->login('director@tvu.test');
        $this->getJson('/api/buscar?q=carla', $dir)->assertJsonCount(1, 'cotizaciones');
    }

    public function test_scraping_de_metricas_y_paginas_sospechosas(): void
    {
        // Respuestas simuladas: así la prueba no depende de internet ni del HTML real de cada red
        $ddg = fn (string $url, string $titulo, string $snippet = '') => '<a class="result__a" href="//duckduckgo.com/l/?uddg='.urlencode($url).'&amp;rut=x">'.$titulo.'</a>'
            .'<a class="result__snippet" href="#">'.$snippet.'</a>';
        $brave = fn (string $url, string $titulo, string $desc = '') => '<div class="snippet svelte-x" data-pos="0" data-type="web"><a href="'.$url.'" class="l1">'
            .'<div class="title search-snippet-title">'.$titulo.'</div></a><div class="snippet-description">'.$desc.'</div></div>';
        $yahoo = fn (string $url, string $titulo, string $desc = '', string $clase = 'dd algo') => '<div class="'.$clase.' algo-sr"><a href="https://r.search.yahoo.com/_ylt=x/RV=2/RO=10/RU='
            .urlencode($url).'/RK=2/RS=y"><h3 class="title"><span>'.$titulo.'</span></h3></a></div><div class="compText aAbs"><p>'.$desc.'</p></div>';
        // yahoo = responde Yahoo · ddg = Yahoo falla y responde DuckDuckGo · brave = solo responde Brave · nada = ninguno responde
        $modo = 'ddg';
        Http::fake(function ($req) use (&$modo, $ddg, $brave, $yahoo) {
            $url = (string) $req->url();
            if (str_contains($url, 'search.yahoo.com')) {
                return $modo === 'yahoo' ? Http::response(
                    $yahoo('https://www.facebook.com/watch/Canal11TVU/', 'Canal 11 TVU - Videos | Facebook', '', 'dd fst algo')   // primer resultado ("fst")
                    .$yahoo('https://www.instagram.com/canal_11_tvu/', 'Canal 11 TVU (@canal_11_tvu) • Instagram photos and videos', '209 Followers, 9 Following')
                    .$yahoo('https://www.tiktok.com/@canal11tvuuagrm', 'Canal 11 TVU - UAGRM', '', 'dd lst algo'))                // oficial
                    : Http::response('', 503);
            }
            if (str_contains($url, 'duckduckgo.com')) {
                return $modo === 'ddg' ? Http::response(
                    $ddg('https://www.facebook.com/canal11tvuuagrm', 'Canal 11 TVU - UAGRM')                              // oficial: no cuenta
                    .$ddg('https://m.facebook.com/canal11tvu.falso/videos/123/', 'Canal 11 TVU Oficial', '12,5 mil seguidores')  // impostora (su video)
                    .$ddg('https://www.facebook.com/canal11tvu.falso/', 'Canal 11 TVU Oficial | Facebook')               // misma página: 1 sola fila
                    .$ddg('https://www.instagram.com/tvu.uagrm.oficial/', 'TVU UAGRM (@tvu.uagrm.oficial)', '850 followers')
                    .$ddg('https://www.youtube.com/watch?v=abc', 'Un video')                                             // no es un perfil
                    .$ddg('https://facebook.com/', 'Facebook'))                                                          // portada de la red
                    : Http::response('<html>anomaly ... </html>', 202);
            }
            if (str_contains($url, 'search.brave.com')) {
                return $modo === 'brave'
                    ? Http::response($brave('https://es-la.facebook.com/otra.tvu/', 'Otra TVU | Facebook', '3K likes'))
                    : Http::response('', 429);
            }
            if (str_contains($url, 'tiktok.com/@canal11tvuuagrm/video')) {
                return Http::response('<script>{"playCount":1520,"diggCount":87,"commentCount":9}</script>');
            }

            return Http::response('<html>Inicia sesión para ver</html>');   // Facebook sin sesión: no muestra cifras
        });

        $enc = $this->login('encargado@tvu.test');
        $r = $this->postJson('/api/paginas/buscar', ['palabra' => 'Canal 11 TVU'], $enc)->assertOk()
            ->assertJsonPath('buscador', 'DuckDuckGo')->assertJsonPath('oficiales', 1)->assertJsonPath('nuevas', 2);
        $this->getJson('/api/paginas', $enc)->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.url', 'https://facebook.com/canal11tvu.falso')->assertJsonPath('data.0.seguidores', 12500)
            ->assertJsonPath('data.1.url', 'https://instagram.com/tvu.uagrm.oficial')->assertJsonPath('data.1.seguidores', 850);
        $pagina = $this->getJson('/api/paginas?red_social=Facebook', $enc)->json('data.0.id');
        $this->assertSame(0, $this->postJson('/api/paginas/buscar', ['palabra' => 'Canal 11 TVU'], $enc)->json('nuevas'));   // no repite

        $modo = 'brave';   // DuckDuckGo bloquea: se usa Brave
        $this->postJson('/api/paginas/buscar', ['palabra' => 'Canal 11 TVU'], $enc)->assertOk()
            ->assertJsonPath('buscador', 'Brave Search')->assertJsonPath('nuevas', 1);
        $this->assertDatabaseHas('paginas_detectadas', ['url' => 'https://facebook.com/otra.tvu', 'seguidores' => 3000]);

        $modo = 'yahoo';   // Yahoo responde (es el primero): la página de videos cuenta como la página Canal11TVU
        $this->postJson('/api/paginas/buscar', ['palabra' => 'Canal 11 TVU'], $enc)->assertOk()
            ->assertJsonPath('buscador', 'Yahoo')->assertJsonPath('oficiales', 1)->assertJsonPath('nuevas', 2);
        $this->assertDatabaseHas('paginas_detectadas', ['url' => 'https://facebook.com/canal11tvu', 'nombre_pagina' => 'Canal 11 TVU - Videos']);
        $this->assertDatabaseHas('paginas_detectadas', ['url' => 'https://instagram.com/canal_11_tvu', 'nombre_pagina' => 'Canal 11 TVU (@canal_11_tvu)', 'seguidores' => 209]);

        $modo = 'nada';    // ninguno responde: error claro, no "0 resultados"
        $this->postJson('/api/paginas/buscar', ['palabra' => 'Canal 11 TVU'], $enc)->assertStatus(422)
            ->assertJsonPath('errors.palabra.0', 'Los buscadores no respondieron ahora (Yahoo: no respondió (código 503) · DuckDuckGo: pidió verificar que no es un robot · Brave Search: demasiadas consultas, espere unos minutos). Intente en unos minutos.');

        $this->postJson("/api/paginas/$pagina/denunciada", [], $enc)->assertOk();
        $this->postJson("/api/paginas/$pagina/descartada", [], $enc)->assertStatus(422)->assertJsonPath('errors.pagina.0', 'La página no existe o ya fue revisada.');
        $this->postJson('/api/paginas/buscar', ['palabra' => 'ab'], $enc)->assertStatus(422);
        $manual = ['red_social' => 'TikTok', 'nombre_pagina' => 'tvu.oficial2', 'url' => 'https://www.tiktok.com/@tvu.oficial2/', 'palabra_clave' => 'Canal 11 TVU', 'seguidores' => null];
        $this->postJson('/api/paginas', $manual, $enc)->assertCreated()->assertJsonPath('url', 'https://tiktok.com/@tvu.oficial2')->assertJsonPath('seguidores', 0);
        $this->postJson('/api/paginas', $manual, $enc)->assertStatus(422)->assertJsonPath('errors.url.0', 'Esa página ya estaba registrada.');

        // Métricas por scraping: TikTok muestra las cifras; Facebook pide iniciar sesión
        $cli = $this->login('cliente@tvu.test');
        $this->getJson('/api/paginas', $cli)->assertForbidden();
        $enc = $this->login('encargado@tvu.test');
        $this->postJson('/api/cuotas/'.\App\Models\Cuota::where('cotizacion_id', 2)->where('nro', 1)->value('id').'/efectivo', [], $enc)->assertCreated();
        $mat = $this->postJson('/api/materiales', ['cotizacion_id' => 2, 'titulo' => 'Video', 'archivo' => 'https://drive.google.com/x', 'tipo' => 'video'], $enc)->json('id');
        $this->postJson("/api/materiales/$mat/validar", ['estado' => 'aprobado'], $enc);
        $pubs = collect($this->getJson("/api/materiales/$mat/publicaciones", $enc)->json());
        $nueva = fn (string $texto, string $hora) => $this->postJson('/api/pautas', ['material_id' => $mat,
            'publicacion' => $pubs->firstWhere('texto', $texto)['clave'], 'inicio' => now()->addDay()->format('Y-m-d').' '.$hora], $enc)->assertCreated()->json('id');
        [$yt, $fb] = [$nueva('Reel en TikTok', '10:00'), $nueva('Post en Facebook', '11:00')];
        $this->postJson("/api/pautas/$yt/capturar", [], $enc)->assertStatus(422);   // aún no publicada
        $this->postJson("/api/pautas/$yt/publicar", [], $enc)->assertStatus(422);   // en redes el enlace es obligatorio
        $this->postJson("/api/pautas/$yt/publicar", ['url_publicacion' => 'https://www.tiktok.com/@canal11tvuuagrm/video/1'], $enc);
        $this->postJson("/api/pautas/$fb/publicar", ['url_publicacion' => 'https://www.facebook.com/canal11tvuuagrm/videos/1'], $enc);

        $this->postJson("/api/pautas/$yt/capturar", [], $enc)->assertCreated()
            ->assertJsonPath('vistas', 1520)->assertJsonPath('reacciones', 87)->assertJsonPath('comentarios', 9)->assertJsonPath('compartidos', 0);
        $this->postJson("/api/pautas/$fb/capturar", [], $enc)->assertStatus(422);

        $this->artisan('scraping:metricas')->expectsOutput('Métricas capturadas: 1. Sin cifras públicas: 1.')->assertSuccessful();
    }
}
