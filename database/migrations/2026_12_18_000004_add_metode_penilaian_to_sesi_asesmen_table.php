<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('sesi_asesmen', function (Blueprint $table) {
            if (!Schema::hasColumn('sesi_asesmen', 'metode_penilaian')) {
                $table->string('metode_penilaian', 20)
                    ->default('tertinggi')
                    ->after('maks_percobaan');
            }
        });
    }

    public function down(): void
    {
        Schema::table('sesi_asesmen', function (Blueprint $table) {
            if (Schema::hasColumn('sesi_asesmen', 'metode_penilaian')) {
                $table->dropColumn('metode_penilaian');
            }
        });
    }
};
