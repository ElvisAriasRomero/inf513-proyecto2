<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Material extends Model
{
    protected $table = 'materiales';
    protected $guarded = ['id'];
    protected $attributes = ['estado' => 'pendiente'];

    public function cotizacion() { return $this->belongsTo(Cotizacion::class); }
    public function pautas() { return $this->hasMany(Pauta::class); }
}
