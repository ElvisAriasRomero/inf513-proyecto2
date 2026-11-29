# Aplica en la base del servidor (esquema "proyecto2") las migraciones nuevas. Se corre cuando cambia la estructura de la base:
#   .\deploy\migrar_servidor.ps1
$ErrorActionPreference = 'Stop'
$clave = Read-Host 'Contraseña de la base db_grupo13sc' -AsSecureString
$env:DB_PASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($clave))
$env:DB_HOST = 'db.tecnoweb.org.bo'; $env:DB_DATABASE = 'db_grupo13sc'; $env:DB_USERNAME = 'grupo13sc'
$env:DB_SEARCH_PATH = 'proyecto2'; $env:CACHE_STORE = 'array'
Push-Location "$PSScriptRoot\..\backend"
try { php artisan migrate --force }
finally {
    Pop-Location
    Remove-Item Env:DB_PASSWORD, Env:DB_HOST, Env:DB_DATABASE, Env:DB_USERNAME, Env:DB_SEARCH_PATH, Env:CACHE_STORE
}
