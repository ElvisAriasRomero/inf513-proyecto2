<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Pauta extends Model
{
    protected $table = 'pautas';
    protected $guarded = ['id'];
    protected $attributes = ['estado' => 'programada'];

    protected $casts = ['inicio' => 'datetime', 'fin' => 'datetime'];

    public function material() { return $this->belongsTo(Material::class); }
    public function detalle() { return $this->belongsTo(DetalleCotizacion::class, 'detalle_cotizacion_id'); }
    public function cuenta() { return $this->belongsTo(CuentaRedSocial::class, 'cuenta_red_social_id'); }
    public function metricas() { return $this->hasMany(Metrica::class)->latest('fecha_captura'); }
}
