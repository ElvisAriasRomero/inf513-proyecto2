<?php

namespace App\Http\Controllers;

use App\Models\Rol;
use App\Models\Usuario;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;
use Illuminate\Validation\ValidationException;

/** Menú, roles y usuarios. La matriz de acceso es la lista "permisos" de cada rol y la aplica el middleware Permiso. */
class SeguridadController extends Controller
{
    // ---------- Menú ----------

    /** [título, ruta, ícono, permiso que hace falta (null = todos), hijos] */
    private const MENU = [
        ['Inicio', '/', 'home', null, []],
        ['Servicios', '/servicios', 'megaphone', null, []],
        ['Publicidad', null, 'calendar', null, [
            ['Cotizaciones', '/cotizaciones', 'cotizaciones.ver'],
            ['Material', '/materiales', 'materiales.ver'],
            ['Pautas', '/pautas', 'pautas.ver'],
            ['Cuentas de redes', '/cuentas', 'cuentas.ver'],
            ['Páginas sospechosas', '/paginas', 'paginas.ver'],
        ]],
        ['Pagos', null, 'wallet', null, [
            ['Plan de pagos', '/plan-pagos', 'pagos.ver'],
            ['Historial de pagos', '/pagos', 'pagos.ver'],
        ]],
        ['Reportes', null, 'chart', null, [
            ['Reportes', '/reportes', 'reportes.ver'],
            ['Bitácora', '/bitacora', 'bitacora.ver'],
        ]],
        ['Seguridad', null, 'shield', null, [
            ['Usuarios', '/usuarios', 'usuarios.ver'],
            ['Roles', '/roles', 'roles.ver'],
        ]],
    ];

    /** Menú según los permisos del rol del usuario (sin sesión: solo opciones públicas). Los grupos vacíos no se muestran. */
    public function menu()
    {
        $u = auth('sanctum')->user();
        $permisos = $u ? $u->permisos() : [];
        $ve = fn (?string $permiso) => $permiso === null || in_array($permiso, $permisos, true);
        $id = 0;

        return collect(self::MENU)->map(function ($m) use ($ve, &$id) {
            [$titulo, $ruta, $icono, $permiso, $hijos] = $m;
            $padre = ++$id;
            $hijos = collect($hijos)->filter(fn ($h) => $ve($h[2]))
                ->map(function ($h) use (&$id) { return ['id' => ++$id, 'titulo' => $h[0], 'ruta' => $h[1], 'icono' => null]; })->values();

            return $ve($permiso) && ($ruta || $hijos->isNotEmpty())
                ? ['id' => $padre, 'titulo' => $titulo, 'ruta' => $ruta, 'icono' => $icono, 'hijos' => $hijos] : null;
        })->filter()->values();
    }

    // ---------- Roles ----------

    public function roles()
    {
        return Rol::withCount('usuarios')->orderBy('id')->get();
    }

    public function guardarRol(Request $request, ?Rol $rol = null)
    {
        $datos = $request->validate([
            'nombre' => ['required', 'string', 'max:30', Rule::unique('roles')->ignore($rol)],
            'descripcion' => ['nullable', 'string', 'max:150'],
            'solo_propios' => ['required', 'boolean'],
        ]);

        return $rol ? tap($rol)->update($datos) : response()->json(Rol::create($datos), 201);
    }

    public function eliminarRol(Rol $rol)
    {
        if ($rol->usuarios()->exists()) {
            throw ValidationException::withMessages(['rol' => 'No se puede eliminar un rol que tiene usuarios.']);
        }
        $rol->delete();

        return response()->noContent();
    }

    // ---------- Usuarios ----------

    public function usuarios(Request $request)
    {
        $q = $request->query('q');

        return Usuario::with('rol:id,nombre')
            ->when($q, fn ($w) => $w->where(fn ($x) => $x->where('nombres', 'ilike', "%$q%")
                ->orWhere('apellidos', 'ilike', "%$q%")->orWhere('email', 'ilike', "%$q%")->orWhere('ci_nit', 'ilike', "%$q%")))
            ->when($request->query('rol_id'), fn ($w, $r) => $w->where('rol_id', $r))
            ->orderBy('id')->paginate(15);
    }

    public function guardarUsuario(Request $request, ?Usuario $usuario = null)
    {
        $datos = $request->validate([
            'rol_id' => ['required', 'exists:roles,id'],
            'nombres' => ['required', 'string', 'max:80', 'regex:/^[\pL\s]+$/u'],
            'apellidos' => ['required', 'string', 'max:80', 'regex:/^[\pL\s]+$/u'],
            'ci_nit' => ['required', 'digits_between:5,15'],
            'email' => ['required', 'email', 'max:120', Rule::unique('usuarios')->ignore($usuario)],
            'telefono' => ['required', 'digits:8'],
            'estado' => ['required', 'boolean'],
            'password' => [$usuario ? 'nullable' : 'required', Password::min(8)->letters()->numbers()],
        ]);
        // Asignar roles requiere usuarios.editar; quien solo puede crear registra clientes.
        if (! $request->user()->puede('usuarios.editar')) {
            $datos['rol_id'] = Rol::where('nombre', 'Cliente')->value('id');
        }
        if (empty($datos['password'])) {
            unset($datos['password']);
        }

        return $usuario ? tap($usuario)->update($datos)->load('rol:id,nombre') : response()->json(Usuario::create($datos)->load('rol:id,nombre'), 201);
    }

    public function eliminarUsuario(Request $request, Usuario $usuario)
    {
        if ($usuario->id === $request->user()->id) {
            throw ValidationException::withMessages(['usuario' => 'No puede eliminar su propia cuenta.']);
        }
        // Con historial (cotizaciones, pagos) solo se desactiva.
        try {
            $usuario->delete();
        } catch (\Illuminate\Database\QueryException) {
            $usuario->update(['estado' => false]);

            return ['message' => 'El usuario tiene historial; se desactivó en lugar de eliminarse.'];
        }

        return response()->noContent();
    }
}
