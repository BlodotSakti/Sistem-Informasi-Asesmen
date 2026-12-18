<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('sesi_asesmen', function (Blueprint $table) {
            if (!Schema::hasColumn('sesi_asesmen', 'jumlah_soal_tampil')) {
                $table->unsignedInteger('jumlah_soal_tampil')
                    ->nullable()
                    ->after('acak_opsi');
            }
        });
    }

    public function down(): void
    {
        Schema::table('sesi_asesmen', function (Blueprint $table) {
            if (Schema::hasColumn('sesi_asesmen', 'jumlah_soal_tampil')) {
                $table->dropColumn('jumlah_soal_tampil');
            }
        });
    }
};
