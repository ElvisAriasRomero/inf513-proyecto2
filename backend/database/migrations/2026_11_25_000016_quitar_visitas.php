<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Se quitó el contador de visitas del pie de página: su tabla ya no se usa. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::dropIfExists('visitas');
    }

    public function down(): void
    {
        Schema::create('visitas', function (Blueprint $t) {
            $t->string('pagina', 120)->primary();
            $t->unsignedBigInteger('total')->default(0);
        });
    }
};
