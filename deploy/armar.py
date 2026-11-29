"""Arma el paquete para subir a www.tecnoweb.org.bo/inf513/grupo13sc/proyecto2.

  python deploy/armar.py

Pide la contraseña de la base (db.tecnoweb.org.bo) para ponerla en el .env del servidor (no se muestra ni se guarda en git).
Deja en deploy/salida/:
  proyecto2.zip  -> todo el sistema (frontend compilado + Laravel sin paquetes de desarrollo)
  extraer.php    -> se sube junto al zip y se abre en el navegador: descomprime en el servidor y se borra solo

Estructura en el servidor (proyecto2/):
  index.html, assets/, img/  -> React
  index.php                  -> entrada de Laravel (solo /api/...)
  storage/                   -> archivos subidos (material publicitario)
  laravel/                   -> el backend (bloqueado desde la web)
"""
import getpass
import os
import re
import secrets
import shutil
import subprocess
import zipfile

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SALIDA = os.path.join(RAIZ, 'deploy', 'salida')
APP = os.path.join(SALIDA, 'proyecto2')
LARAVEL = os.path.join(APP, 'laravel')
URL = 'https://www.tecnoweb.org.bo/inf513/grupo13sc/proyecto2'

INDEX_PHP = r"""<?php
// Entrada de Laravel: el backend está en laravel/ y esta carpeta es la pública
use Illuminate\Http\Request;

define('LARAVEL_START', microtime(true));
if (file_exists($m = __DIR__.'/laravel/storage/framework/maintenance.php')) {
    require $m;
}
require __DIR__.'/laravel/vendor/autoload.php';
$app = require_once __DIR__.'/laravel/bootstrap/app.php';
$app->usePublicPath(__DIR__);
$app->handleRequest(Request::capture());
"""

HTACCESS = r"""Options -Indexes
DirectoryIndex index.html
RewriteEngine On
RewriteBase /inf513/grupo13sc/proyecto2/

# El token de sesión (Authorization: Bearer ...) tiene que llegar a Laravel
RewriteCond %{HTTP:Authorization} .
RewriteRule .* - [E=HTTP_AUTHORIZATION:%{HTTP:Authorization}]

# El backend no se ve desde la web
RewriteRule ^laravel(/|$) - [F,L]

# La API va a Laravel
RewriteRule ^api(/.*)?$ index.php [L]

# Lo demás es React: si no es un archivo real, se muestra la app (rutas como /panel/...)
RewriteCond %{REQUEST_FILENAME} !-f
RewriteCond %{REQUEST_FILENAME} !-d
RewriteRule ^ index.html [L]
"""

EXTRAER_PHP = r"""<?php
// Descomprime proyecto2.zip aquí mismo y se borra. Abrir: .../proyecto2/extraer.php?t=TOKEN
header('Content-Type: text/plain; charset=utf-8');
if (($_GET['t'] ?? '') !== '__TOKEN__') { http_response_code(404); exit; }
set_time_limit(600);
echo 'PHP '.PHP_VERSION.' · usuario del proceso: '.(function_exists('posix_geteuid') ? posix_getpwuid(posix_geteuid())['name'] : get_current_user())."\n";
foreach (['pdo_pgsql', 'zip', 'mbstring', 'openssl', 'curl', 'fileinfo'] as $e) echo str_pad($e, 10).(extension_loaded($e) ? 'si' : 'NO')."\n";
if (! is_writable(__DIR__)) exit("\nNO SE PUEDE ESCRIBIR en esta carpeta. En FileZilla: clic derecho en proyecto2 > Permisos de archivo > 777 y vuelva a abrir esta página.\n");
$zip = new ZipArchive();
if ($zip->open(__DIR__.'/proyecto2.zip') !== true) exit("\nNo se encontró proyecto2.zip junto a este archivo.\n");
// Archivo por archivo: así también reemplaza los que ya estaban (aunque se hayan subido por FTP) y avisa si alguno falla
$n = 0; $fallas = [];
for ($i = 0; $i < $zip->numFiles; $i++) {
    $nombre = $zip->getNameIndex($i);
    $destino = __DIR__.'/'.$nombre;
    if (str_ends_with($nombre, '/')) { @mkdir($destino, 0777, true); continue; }
    @mkdir(dirname($destino), 0777, true);
    @unlink($destino);
    if (file_put_contents($destino, $zip->getFromIndex($i)) === false) $fallas[] = $nombre; else $n++;
}
$zip->close();
if ($fallas) echo "\nNO se pudieron escribir ".count($fallas)." archivos:\n  ".implode("\n  ", array_slice($fallas, 0, 20))."\n";
// Permisos amplios para poder reemplazar o borrar luego por FTP (los archivos quedan a nombre del servidor web)
$it = new RecursiveIteratorIterator(new RecursiveDirectoryIterator(__DIR__, FilesystemIterator::SKIP_DOTS), RecursiveIteratorIterator::SELF_FIRST);
foreach ($it as $f) @chmod($f->getPathname(), $f->isDir() ? 0777 : 0666);
unlink(__DIR__.'/proyecto2.zip');
unlink(__FILE__);
echo "\nListo: $n archivos descomprimidos. Se borraron el zip y este script.\nAbra: __URL__/\n";
"""


def correr(cmd, cwd):
    print('>', ' '.join(cmd))
    subprocess.run(cmd, cwd=cwd, check=True, shell=os.name == 'nt')


def env_local(clave):
    texto = open(os.path.join(RAIZ, 'backend', '.env'), encoding='utf-8').read()
    m = re.search(rf'^{clave}=(.*)$', texto, re.M)
    return m.group(1).strip() if m else ''


def main():
    # --sin-clave: arma el paquete con la contraseña vacía (solo para probar que arma bien)
    clave_bd = '' if '--sin-clave' in os.sys.argv else getpass.getpass('Contraseña de la base db_grupo13sc (no se ve al escribir): ')

    shutil.rmtree(SALIDA, ignore_errors=True)
    correr(['npm', 'run', 'build'], os.path.join(RAIZ, 'frontend'))
    shutil.copytree(os.path.join(RAIZ, 'frontend', 'dist'), APP)

    back = os.path.join(RAIZ, 'backend')
    for d in ('app', 'bootstrap', 'config', 'lang', 'routes'):
        shutil.copytree(os.path.join(back, d), os.path.join(LARAVEL, d))
    for f in ('artisan', 'composer.json', 'composer.lock'):
        shutil.copy(os.path.join(back, f), LARAVEL)
    for f in os.listdir(os.path.join(LARAVEL, 'bootstrap', 'cache')):
        if f.endswith('.php'):
            os.remove(os.path.join(LARAVEL, 'bootstrap', 'cache', f))   # se regeneran sin los paquetes de desarrollo
    for d in ('app/private', 'framework/cache/data', 'framework/sessions', 'framework/views', 'logs'):
        os.makedirs(os.path.join(LARAVEL, 'storage', d))
    os.makedirs(os.path.join(APP, 'storage', 'materiales'))

    open(os.path.join(LARAVEL, '.env'), 'w', encoding='utf-8').write(f"""APP_NAME="Publicidad Universitaria"
APP_ENV=production
APP_KEY={env_local('APP_KEY')}
APP_DEBUG=false
APP_URL={URL}
APP_TIMEZONE=America/La_Paz
APP_LOCALE=es
APP_FALLBACK_LOCALE=en

LOG_CHANNEL=single
LOG_LEVEL=error

DB_CONNECTION=pgsql
DB_HOST=127.0.0.1   # dentro del servidor la base se alcanza por localhost (db.tecnoweb.org.bo rechaza desde ahí)
DB_PORT=5432
DB_DATABASE=db_grupo13sc
DB_USERNAME=grupo13sc
DB_PASSWORD="{clave_bd}"
DB_SEARCH_PATH=proyecto2

SESSION_DRIVER=file
CACHE_STORE=file
QUEUE_CONNECTION=sync
FILESYSTEM_DISK=local
STORAGE_EN_PUBLIC=true
MAIL_MAILER=log

STRIPE_KEY={env_local('STRIPE_KEY')}
STRIPE_SECRET={env_local('STRIPE_SECRET')}
BRAVE_SEARCH_KEY={env_local('BRAVE_SEARCH_KEY')}
""")
    open(os.path.join(LARAVEL, '.htaccess'), 'w').write('Require all denied\n')
    open(os.path.join(APP, '.htaccess'), 'w', encoding='utf-8').write(HTACCESS)
    open(os.path.join(APP, 'index.php'), 'w', encoding='utf-8').write(INDEX_PHP)

    correr(['composer', 'install', '--no-dev', '--optimize-autoloader', '--no-interaction', '--no-scripts', '--quiet'], LARAVEL)
    correr(['php', 'artisan', 'package:discover', '--quiet'], LARAVEL)

    zip_ruta = os.path.join(SALIDA, 'proyecto2.zip')
    with zipfile.ZipFile(zip_ruta, 'w', zipfile.ZIP_DEFLATED) as z:
        for carpeta, _, archivos in os.walk(APP):
            rel = os.path.relpath(carpeta, APP).replace('\\', '/')
            if not archivos:
                z.writestr(f'{rel}/', '')   # carpetas vacías (storage/...)
            for a in archivos:
                z.write(os.path.join(carpeta, a), a if rel == '.' else f'{rel}/{a}')

    token = secrets.token_hex(12)
    open(os.path.join(SALIDA, 'extraer.php'), 'w', encoding='utf-8').write(
        EXTRAER_PHP.replace('__TOKEN__', token).replace('__URL__', URL))
    print(f'\nListo: {zip_ruta} ({os.path.getsize(zip_ruta) / 1e6:.1f} MB) y extraer.php')
    print('1) Suba proyecto2.zip y extraer.php a /proyecto2 con FileZilla')
    print(f'2) Abra {URL}/extraer.php?t={token}')


if __name__ == '__main__':
    main()
