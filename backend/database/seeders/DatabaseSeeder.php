<?php

namespace Database\Seeders;

use App\Models\CuentaRedSocial;
use App\Models\Rol;
use App\Models\Servicio;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    /** Lo que el sistema necesita para funcionar: roles con sus permisos (la matriz), servicios y cuentas del canal. Sin usuarios. */
    public function run(): void
    {
        $todos = Rol::todosLosPermisos();
        $modulo = fn (string $p) => explode('.', $p)[0];
        Rol::create(['nombre' => 'Director', 'descripcion' => 'Dirige el canal: acceso total', 'permisos' => $todos]);
        Rol::create(['nombre' => 'Encargado', 'descripcion' => 'Ventas: atiende anunciantes, programa pautas y cobra',
            'permisos' => array_values(array_filter($todos, fn ($p) => in_array($modulo($p), ['servicios', 'cuentas', 'cotizaciones', 'materiales', 'pautas', 'metricas', 'pagos', 'paginas'], true)
                || in_array($p, ['usuarios.ver', 'usuarios.crear', 'estadisticas.negocio', 'reportes.ver'], true)))]);
        Rol::create(['nombre' => 'Cliente', 'descripcion' => 'Anunciante: contrata publicidad y paga en línea', 'solo_propios' => true,
            'permisos' => ['cotizaciones.ver', 'cotizaciones.crear', 'cotizaciones.editar', 'cotizaciones.eliminar',   // aprobar: solo el canal
                'materiales.ver', 'materiales.crear',
                'pautas.ver', 'metricas.ver', 'pagos.ver', 'pagos.pagar']]);

        foreach ([
            ['Spot de TV 30 s', 'Spot en la tanda publicitaria de Canal 11, señal abierta', 350],
            ['Mención en vivo', 'El conductor presenta su marca durante un programa en vivo', 250],
            ['Post en Facebook', 'Publicación con imagen en la página del canal (27 mil seguidores)', 120],
            ['Reel / TikTok', 'Video corto vertical en Instagram, TikTok y Facebook', 220],
            ['Historia', 'Historia de 24 horas en Instagram y Facebook', 70],
            ['Transmisión patrocinada', 'Su marca en pantalla durante una transmisión en vivo de hasta 1 hora', 800],
            ['Paquete TV + Redes', 'Spot de TV + Reel + Post en todas las redes del canal', 1200],
        ] as [$nombre, $descripcion, $precio]) {
            $piezas = \App\Services\Publicaciones::piezasDe($nombre);
            Servicio::create(compact('nombre', 'descripcion', 'precio', 'piezas'));
        }

        foreach ([
            ['TV', 'Canal 11 TVU (señal abierta)', 'https://tvu.uagrm.edu.bo', 0],
            ['Facebook', 'Canal 11 TVU - UAGRM', 'https://www.facebook.com/canal11tvuuagrm', 27000],
            ['Instagram', 'canal11tvuuagrm', 'https://www.instagram.com/canal11tvuuagrm', 0],
            ['TikTok', 'canal11tvuuagrm', 'https://www.tiktok.com/@canal11tvuuagrm', 0],
            ['YouTube', 'Canal 11 TVU', 'https://youtube.com/@canal11tvuuagrm', 0],
        ] as [$red_social, $nombre_cuenta, $url, $seguidores]) {
            CuentaRedSocial::create(compact('red_social', 'nombre_cuenta', 'url', 'seguidores'));
        }
    }
}
