<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Cuota extends Model
{
    protected $table = 'cuotas';
    protected $guarded = ['id'];
    protected $attributes = ['estado' => 'pendiente'];
    public $timestamps = false;
    protected $casts = ['vencimiento' => 'date:Y-m-d', 'monto' => 'decimal:3'];

    public function cotizacion() { return $this->belongsTo(Cotizacion::class); }
    public function pagos() { return $this->hasMany(Pago::class); }
}
