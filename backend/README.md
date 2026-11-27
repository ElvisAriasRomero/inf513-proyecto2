# Backend: Publicidad Universitaria (INF513, Proyecto 2, grupo 13)

API RESTful en Laravel 13 + Sanctum + PostgreSQL. El frontend React consume `http://localhost:8011/api`.

## Levantar

```bash
composer install
cp .env.example .env        # poner DB_PASSWORD y, si hay, las credenciales de PagoFácil
php artisan key:generate
php artisan migrate:fresh --seed   # roles, matriz, menú, servicios y cuentas (sin usuarios)
php artisan crear:director         # pide los datos del primer Director
php artisan serve           # puerto 8011 (SERVER_PORT)
php artisan test            # usa el esquema "pruebas" dentro de publicidad_web (crear una vez: CREATE SCHEMA pruebas;)
```

Datos de prueba opcionales: `php artisan db:seed --class=DemoSeeder` (usuarios `*@tvu.test`, contraseña `clave123`). Los tests los cargan solos.

## Requisitos → dónde están

| Requisito | Implementación |
|---|---|
| Roles de negocio + menú dinámico | `roles` (Director, Encargado, Cliente), `menus`; `GET /api/menu` filtra por permisos |
| Matriz de acceso | `permisos` + `rol_permiso`; middleware `permiso:modulo.accion` (`app/Http/Middleware/Permiso.php`) |
| Bitácora | `bitacora`: login_ok, login_fallido y logout (AuthController); cada recurso usado (middleware `Bitacora`) |
| Validación en español | `lang/es/validation.php` + reglas en cada controlador |
| Contador de visitas | `POST /api/visitas {pagina}` devuelve el total para el pie de página |
| Estadísticas | `GET /api/estadisticas/negocio` y `/accesos` |
| Búsqueda | `GET /api/buscar?q=` (servicios, cuentas, publicaciones; con sesión, también cotizaciones) |
| Pagos electrónicos | `cuotas` (contado = pago único, cuotas = plan) y `pagos` por QR (PagoFácil, `app/Services/PagoFacil.php`) o efectivo |

## Flujo de pago

Solo hay dos medios: **QR de PagoFácil** y **efectivo en caja**.

1. El cliente arma una cotización (`POST /api/cotizaciones`) y la aprueba: se genera el pago único (contado) o el plan de cuotas.
2. Cada cuota se paga:
   - **QR**: `POST /api/cuotas/{id}/pagar` genera el QR a nombre del cliente. Lo pide el cliente desde su cuenta o el Encargado en caja. Se confirma con el callback de PagoFácil o con `POST /api/pagos/{id}/verificar`.
   - **Efectivo**: el Encargado lo registra con `POST /api/cuotas/{id}/efectivo`.

## Scraping (`app/Services/Scraper.php`, igual al del Proyecto 1)

- **Capturar métricas**: botón en cada pauta publicada (`POST /api/pautas/{id}/capturar`). Lee las cifras públicas del enlace de la publicación. Facebook e Instagram suelen pedir iniciar sesión; YouTube y TikTok muestran más datos.
- **Automático**: `php artisan scraping:metricas` captura todas las pautas publicadas; está programado cada hora (dejar corriendo `php artisan schedule:work`).
- **Páginas sospechosas**: `POST /api/paginas/buscar {palabra}` busca en DuckDuckGo dentro de Facebook, Instagram, TikTok y YouTube, y guarda lo que no es una cuenta oficial. Luego se marca como denunciada o descartada.

