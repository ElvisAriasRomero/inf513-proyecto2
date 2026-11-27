<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class CuentaRedSocial extends Model
{
    protected $table = 'cuentas_red_social';
    protected $guarded = ['id'];

    protected $casts = ['estado' => 'boolean'];
}
