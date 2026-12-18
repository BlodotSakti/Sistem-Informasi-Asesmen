<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('bank_soal', function (Blueprint $table) {
            if (!Schema::hasColumn('bank_soal', 'gambar_opsi')) {
                $table->longText('gambar_opsi')->nullable()->after('opsi_jawaban');
            }
        });
    }

    public function down(): void
    {
        Schema::table('bank_soal', function (Blueprint $table) {
            if (Schema::hasColumn('bank_soal', 'gambar_opsi')) {
                $table->dropColumn('gambar_opsi');
            }
        });
    }
};
