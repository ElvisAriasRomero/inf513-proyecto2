<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class DetalleCotizacion extends Model
{
    protected $table = 'detalle_cotizacion';
    protected $guarded = ['id'];
    public $timestamps = false;
    public function servicio() { return $this->belongsTo(Servicio::class); }
}
