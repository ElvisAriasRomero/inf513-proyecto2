<?php

namespace App\Models;

use Illuminate\Foundation\Auth\User as Authenticatable;
use Laravel\Sanctum\HasApiTokens;

class Usuario extends Authenticatable
{
    use HasApiTokens;

    protected $table = 'usuarios';
    protected $guarded = ['id'];
    protected $hidden = ['password'];
    protected $casts = ['password' => 'hashed', 'estado' => 'boolean'];

    private ?array $permisosCache = null;

    public function rol() { return $this->belongsTo(Rol::class); }

    /** Permisos del rol ("cotizaciones.ver", ...): la lista guardada en roles.permisos. */
    public function permisos(): array
    {
        // Si el rol se cargó sin esa columna (ej. load('rol:id,nombre')), se lee completo
        $rol = array_key_exists('permisos', $this->rol?->getAttributes() ?? []) ? $this->rol : Rol::find($this->rol_id);

        return $this->permisosCache ??= $rol?->permisos ?? [];
    }

    public function puede(string $permiso): bool
    {
        return in_array($permiso, $this->permisos(), true);
    }

    /** Cliente: solo ve lo suyo. */
    public function soloPropios(): bool
    {
        return (bool) $this->rol->solo_propios;
    }
}
