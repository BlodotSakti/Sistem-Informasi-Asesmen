<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('sesi_asesmen', function (Blueprint $table) {
            if (!Schema::hasColumn('sesi_asesmen', 'acak_opsi')) {
                $table->boolean('acak_opsi')->default(false)->after('acak_soal');
            }
        });
    }

    public function down(): void
    {
        Schema::table('sesi_asesmen', function (Blueprint $table) {
            if (Schema::hasColumn('sesi_asesmen', 'acak_opsi')) {
                $table->dropColumn('acak_opsi');
            }
        });
    }
};
