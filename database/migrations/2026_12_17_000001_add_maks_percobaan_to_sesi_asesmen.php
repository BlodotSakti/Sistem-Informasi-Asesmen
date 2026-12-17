<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('sesi_asesmen', function (Blueprint $table) {
            if (!Schema::hasColumn('sesi_asesmen', 'maks_percobaan')) {
                $table->unsignedSmallInteger('maks_percobaan')->nullable()->after('boleh_ulang');
            }
        });
    }

    public function down(): void
    {
        Schema::table('sesi_asesmen', function (Blueprint $table) {
            if (Schema::hasColumn('sesi_asesmen', 'maks_percobaan')) {
                $table->dropColumn('maks_percobaan');
            }
        });
    }
};
