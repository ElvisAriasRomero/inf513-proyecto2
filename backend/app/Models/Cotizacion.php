<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Cotizacion extends Model
{
    protected $table = 'cotizaciones';
    protected $guarded = ['id'];
    protected $attributes = ['estado' => 'pendiente', 'total' => 0];

    protected $casts = ['fecha' => 'date:Y-m-d', 'total' => 'decimal:3'];

    public function cliente() { return $this->belongsTo(Usuario::class, 'cliente_id'); }
    public function detalles() { return $this->hasMany(DetalleCotizacion::class); }
    public function cuotas() { return $this->hasMany(Cuota::class)->orderBy('nro'); }
    public function materiales() { return $this->hasMany(Material::class); }

    /**
     * Material y pautas se habilitan cuando el contrato ya pagó: el pago único o, en un plan, la primera cuota.
     * (El pago único es la cuota 1, así que en los dos casos basta con mirar la cuota 1.)
     */
    public function scopeHabilitadas($q)
    {
        return $q->whereIn('estado', ['aprobada', 'pagada'])
            ->whereHas('cuotas', fn ($c) => $c->where('nro', 1)->where('estado', 'pagada'));
    }

    public function getHabilitadaAttribute(): bool
    {
        return in_array($this->estado, ['aprobada', 'pagada'], true)
            && $this->cuotas()->where('nro', 1)->where('estado', 'pagada')->exists();
    }

    /** Por qué todavía no se puede subir material ni programar (null = ya se puede) */
    public function bloqueoPublicar(): ?string
    {
        if (! in_array($this->estado, ['aprobada', 'pagada'], true)) {
            return 'La cotización debe estar aprobada.';
        }

        return $this->habilitada ? null
            : ($this->tipo_pago === 'contado' ? 'Primero debe pagarse el pago único del contrato.' : 'Primero debe pagarse la primera cuota del contrato.');
    }
}
