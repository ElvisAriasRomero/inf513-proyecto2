"""Herramienta FTP para la carpeta proyecto2 del servidor de la materia (www.tecnoweb.org.bo).

La contraseña se pide al ejecutar (no se muestra ni se guarda).

  python ftp_proyecto2.py ver                 -> entra y muestra dónde está proyecto2 y qué contiene
  python ftp_proyecto2.py limpiar RUTA        -> respalda RUTA en tu PC y, si confirmas con SI, vacía RUTA en el servidor
  python ftp_proyecto2.py limpiar RUTA --sin-respaldo   -> igual, pero sin descargar el respaldo
"""
import ftplib
import getpass
import os
import sys
from datetime import datetime

SERVIDOR = 'www.tecnoweb.org.bo'
USUARIO = 'grupo13sc'


def conectar() -> ftplib.FTP:
    ftp = ftplib.FTP(SERVIDOR, timeout=30)
    clave = getpass.getpass(f'Contraseña FTP de {USUARIO} (no se ve al escribir): ')
    try:
        ftp.login(USUARIO, clave)
    except ftplib.error_perm as e:
        sys.exit(f'No se pudo entrar: {e}. Revise la contraseña (mayúsculas, símbolos) o pida los datos de FTP del grupo.')
    ftp.set_pasv(True)
    print(f'Conectado a {SERVIDOR} como {USUARIO}. Carpeta inicial: {ftp.pwd()}')
    return ftp


def es_carpeta(ftp: ftplib.FTP, nombre: str) -> bool:
    actual = ftp.pwd()
    try:
        ftp.cwd(nombre)
        ftp.cwd(actual)
        return True
    except ftplib.error_perm:
        return False


def listar(ftp: ftplib.FTP, ruta: str) -> list[str]:
    try:
        return [n for n in ftp.nlst(ruta) if os.path.basename(n.rstrip('/')) not in ('.', '..')]
    except ftplib.error_perm:
        return []


def buscar_proyecto2(ftp: ftplib.FTP, ruta: str, nivel: int = 0) -> list[str]:
    if nivel > 4:
        return []
    halladas = []
    for n in listar(ftp, ruta):
        completo = n if n.startswith('/') else f"{ruta.rstrip('/')}/{os.path.basename(n)}"
        if es_carpeta(ftp, completo):
            if os.path.basename(completo) == 'proyecto2':
                halladas.append(completo)
            elif os.path.basename(completo) not in ('node_modules', 'vendor', '.git', 'storage'):
                halladas += buscar_proyecto2(ftp, completo, nivel + 1)
    return halladas


def descargar(ftp: ftplib.FTP, remoto: str, local: str, contador: list) -> None:
    os.makedirs(local, exist_ok=True)
    for n in listar(ftp, remoto):
        nombre = os.path.basename(n.rstrip('/'))
        r, l = f'{remoto}/{nombre}', os.path.join(local, nombre)
        if es_carpeta(ftp, r):
            descargar(ftp, r, l, contador)
        else:
            with open(l, 'wb') as f:
                ftp.retrbinary(f'RETR {r}', f.write)
            contador[0] += 1
            if contador[0] % 200 == 0:
                print(f'  ... {contador[0]} archivos respaldados')


def borrar_contenido(ftp: ftplib.FTP, remoto: str, contador: list) -> None:
    for n in listar(ftp, remoto):
        r = f'{remoto}/{os.path.basename(n.rstrip("/"))}'
        if es_carpeta(ftp, r):
            borrar_contenido(ftp, r, contador)
            ftp.rmd(r)
        else:
            ftp.delete(r)
            contador[0] += 1
            if contador[0] % 200 == 0:
                print(f'  ... {contador[0]} archivos borrados')


def main() -> None:
    if len(sys.argv) < 2 or sys.argv[1] not in ('ver', 'limpiar'):
        sys.exit(__doc__)
    ftp = conectar()
    if sys.argv[1] == 'ver':
        print('\nCarpetas "proyecto2" encontradas:')
        for r in buscar_proyecto2(ftp, ftp.pwd()) or ['(ninguna)']:
            print('  ', r)
            for n in sorted(listar(ftp, r))[:25]:
                print('       -', os.path.basename(n.rstrip('/')))
        print('\nSiguiente paso: python ftp_proyecto2.py limpiar RUTA   (la ruta de arriba)')
        return

    if len(sys.argv) < 3:
        sys.exit('Falta la ruta: python ftp_proyecto2.py limpiar /ruta/a/proyecto2')
    ruta = sys.argv[2].rstrip('/')
    if os.path.basename(ruta) != 'proyecto2':
        sys.exit('Por seguridad solo se limpia una carpeta llamada proyecto2.')
    contenido = listar(ftp, ruta)
    print(f'\n{ruta} tiene {len(contenido)} elementos en su primer nivel:')
    for n in sorted(contenido)[:25]:
        print('   -', os.path.basename(n.rstrip('/')))

    if '--sin-respaldo' in sys.argv:
        print('\nSin respaldo: lo que hay en la carpeta se perderá.')
    else:
        respaldo = os.path.join(os.path.expanduser('~'), 'Documents', f'respaldo_proyecto2_{datetime.now():%Y%m%d_%H%M}')
        print(f'\nRespaldando en {respaldo} (puede tardar unos minutos)...')
        n = [0]
        descargar(ftp, ruta, respaldo, n)
        print(f'    Respaldo listo: {n[0]} archivos.')

    if input(f'\n¿Vaciar {ruta} en el servidor? No se puede deshacer. Escriba SI para confirmar: ').strip() != 'SI':
        sys.exit('Cancelado: no se borró nada en el servidor.')
    b = [0]
    borrar_contenido(ftp, ruta, b)
    quedan = listar(ftp, ruta)
    print(f'\nListo: {b[0]} archivos borrados. Quedan {len(quedan)} elementos en {ruta}.')
    print('Compruebe: https://www.tecnoweb.org.bo/inf513/grupo13sc/proyecto2/')
    ftp.quit()


if __name__ == '__main__':
    main()
