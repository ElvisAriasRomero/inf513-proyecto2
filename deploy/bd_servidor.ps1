# Crea la base del sistema en db.tecnoweb.org.bo (esquema "proyecto2" dentro de db_grupo13sc, aparte de las tablas del Proyecto 1)
# y crea el Director. Se ejecuta UNA vez desde la carpeta del proyecto:   .\deploy\bd_servidor.ps1
$ErrorActionPreference = 'Stop'
$clave = Read-Host 'Contraseña de la base db_grupo13sc' -AsSecureString
$env:PGPASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($clave))

& 'C:\Program Files\PostgreSQL\17\bin\psql.exe' -h db.tecnoweb.org.bo -U grupo13sc -d db_grupo13sc -c 'CREATE SCHEMA IF NOT EXISTS proyecto2;'
if ($LASTEXITCODE) { throw 'No se pudo entrar a la base: revise la contraseña.' }

# Las variables de aquí tienen prioridad sobre backend\.env (solo mientras dura este script)
$env:DB_HOST = 'db.tecnoweb.org.bo'; $env:DB_DATABASE = 'db_grupo13sc'; $env:DB_USERNAME = 'grupo13sc'
$env:DB_PASSWORD = $env:PGPASSWORD; $env:DB_SEARCH_PATH = 'proyecto2'; $env:CACHE_STORE = 'array'
Push-Location "$PSScriptRoot\..\backend"
try {
    php artisan migrate --seed --force
    Write-Host "`nAhora los datos del Director del servidor:" -ForegroundColor Cyan
    php artisan crear:director
} finally {
    Pop-Location
    Remove-Item Env:PGPASSWORD, Env:DB_PASSWORD, Env:DB_HOST, Env:DB_DATABASE, Env:DB_USERNAME, Env:DB_SEARCH_PATH, Env:CACHE_STORE
}
