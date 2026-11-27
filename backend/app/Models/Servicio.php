<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Servicio extends Model
{
    protected $table = 'servicios';
    protected $guarded = ['id'];

    protected $casts = ['precio' => 'decimal:3', 'estado' => 'boolean', 'piezas' => 'array'];
}
