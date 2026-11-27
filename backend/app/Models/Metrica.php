<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Metrica extends Model
{
    protected $table = 'metricas';
    protected $guarded = ['id'];
    public $timestamps = false;
    protected $casts = ['fecha_captura' => 'datetime'];
}
