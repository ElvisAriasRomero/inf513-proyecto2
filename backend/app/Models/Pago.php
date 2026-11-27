<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Pago extends Model
{
    protected $table = 'pagos';
    protected $guarded = ['id'];
    protected $attributes = ['estado' => 'pendiente'];

    protected $casts = ['monto' => 'decimal:3', 'pagado_en' => 'datetime'];
    protected $hidden = ['qr_base64'];

    public function cuota() { return $this->belongsTo(Cuota::class); }
    public function usuario() { return $this->belongsTo(Usuario::class); }
}
