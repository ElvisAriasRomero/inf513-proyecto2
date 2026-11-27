<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** Rol con su lista de permisos ("modulo.accion"): es la matriz de acceso. */
class Rol extends Model
{
    protected $table = 'roles';
    protected $guarded = ['id'];

    protected $casts = ['solo_propios' => 'boolean', 'permisos' => 'array'];

    /** Todos los permisos que existen: módulo => [acción => descripción] */
    public const PERMISOS = [
        'usuarios' => ['ver' => 'Ver usuarios', 'crear' => 'Registrar usuarios', 'editar' => 'Editar usuarios y asignar roles', 'eliminar' => 'Eliminar usuarios'],
        'roles' => ['ver' => 'Ver roles', 'crear' => 'Crear roles', 'editar' => 'Editar roles', 'eliminar' => 'Eliminar roles'],
        'bitacora' => ['ver' => 'Ver la bitácora'],
        'servicios' => ['crear' => 'Crear servicios', 'editar' => 'Editar servicios', 'eliminar' => 'Eliminar servicios'],
        'cuentas' => ['ver' => 'Ver cuentas de redes', 'crear' => 'Registrar cuentas', 'editar' => 'Editar cuentas', 'eliminar' => 'Eliminar cuentas'],
        'cotizaciones' => ['ver' => 'Ver cotizaciones', 'crear' => 'Crear cotizaciones', 'editar' => 'Editar cotizaciones', 'eliminar' => 'Eliminar cotizaciones', 'aprobar' => 'Aprobar o rechazar cotizaciones'],
        'materiales' => ['ver' => 'Ver material publicitario', 'crear' => 'Subir material', 'validar' => 'Aprobar o rechazar material'],
        'pautas' => ['ver' => 'Ver pautas', 'crear' => 'Programar pautas', 'editar' => 'Publicar o cancelar pautas'],
        'metricas' => ['ver' => 'Ver métricas', 'crear' => 'Registrar métricas'],
        'pagos' => ['ver' => 'Ver pagos y plan de cuotas', 'pagar' => 'Pagar sus cuotas con QR', 'confirmar' => 'Cobrar en caja (QR o efectivo) y confirmar pagos'],
        'estadisticas' => ['negocio' => 'Ver las estadísticas del negocio en el Dashboard'],
        'reportes' => ['ver' => 'Ver, imprimir y exportar reportes'],
        'paginas' => ['ver' => 'Ver páginas sospechosas', 'buscar' => 'Buscar páginas sospechosas en las redes', 'revisar' => 'Denunciar o descartar páginas'],
    ];

    /** ["usuarios.ver", "usuarios.crear", ...] */
    public static function todosLosPermisos(): array
    {
        return collect(self::PERMISOS)->flatMap(fn ($acciones, $modulo) => array_map(fn ($a) => "$modulo.$a", array_keys($acciones)))->all();
    }

    public function usuarios() { return $this->hasMany(Usuario::class); }
}
