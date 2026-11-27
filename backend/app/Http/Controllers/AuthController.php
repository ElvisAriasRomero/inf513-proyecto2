<?php

namespace App\Http\Controllers;

use App\Http\Middleware\Bitacora;
use App\Models\Rol;
use App\Models\Usuario;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rules\Password;
use Illuminate\Validation\ValidationException;

class AuthController extends Controller
{
    /** Auto-registro: siempre queda como Cliente. */
    public function registro(Request $request)
    {
        $datos = $request->validate([
            'nombres' => ['required', 'string', 'max:80', 'regex:/^[\pL\s]+$/u'],
            'apellidos' => ['required', 'string', 'max:80', 'regex:/^[\pL\s]+$/u'],
            'ci_nit' => ['required', 'digits_between:5,15'],
            'email' => ['required', 'email', 'max:120', 'unique:usuarios,email'],
            'telefono' => ['required', 'digits:8'],
            'password' => ['required', 'confirmed', Password::min(8)->letters()->numbers()],
        ]);
        $usuario = Usuario::create($datos + ['rol_id' => Rol::where('nombre', 'Cliente')->value('id')]);
        Bitacora::registrar($request, 'login_ok', $usuario, 'registro');

        return response()->json($this->sesion($usuario), 201);
    }

    public function login(Request $request)
    {
        $datos = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required', 'string'],
        ]);
        $usuario = Usuario::where('email', $datos['email'])->first();

        if (! $usuario || ! Hash::check($datos['password'], $usuario->password)) {
            Bitacora::registrar($request, 'login_fallido', $usuario, null, $datos['email']);
            throw ValidationException::withMessages(['email' => 'El correo o la contraseña no son correctos.']);
        }
        if (! $usuario->estado) {
            Bitacora::registrar($request, 'login_fallido', $usuario, 'cuenta inactiva');
            throw ValidationException::withMessages(['email' => 'Su cuenta está desactivada. Comuníquese con la agencia.']);
        }

        Bitacora::registrar($request, 'login_ok', $usuario);

        return $this->sesion($usuario);
    }

    public function logout(Request $request)
    {
        Bitacora::registrar($request, 'logout', $request->user());
        $request->user()->currentAccessToken()->delete();

        return response()->json(['message' => 'Sesión cerrada.']);
    }

    public function yo(Request $request)
    {
        $u = $request->user()->load('rol:id,nombre');

        return ['usuario' => $u, 'permisos' => $u->permisos()];
    }

    public function perfil(Request $request)
    {
        $u = $request->user();
        $datos = $request->validate([
            'nombres' => ['required', 'string', 'max:80', 'regex:/^[\pL\s]+$/u'],
            'apellidos' => ['required', 'string', 'max:80', 'regex:/^[\pL\s]+$/u'],
            'ci_nit' => ['required', 'digits_between:5,15'],
            'email' => ['required', 'email', 'max:120', 'unique:usuarios,email,'.$u->id],
            'telefono' => ['required', 'digits:8'],
            'password_actual' => ['required_with:password', 'current_password:sanctum'],
            'password' => ['nullable', 'confirmed', Password::min(8)->letters()->numbers()],
        ]);
        unset($datos['password_actual']);
        if (empty($datos['password'])) {
            unset($datos['password']);
        }
        $u->update($datos);

        return $u->load('rol:id,nombre');
    }

    private function sesion(Usuario $u): array
    {
        return [
            'token' => $u->createToken('web')->plainTextToken,
            'usuario' => $u->load('rol:id,nombre'),
            'permisos' => $u->permisos(),
        ];
    }
}
