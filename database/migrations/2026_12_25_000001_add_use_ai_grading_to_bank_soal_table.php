<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('bank_soal', function (Blueprint $table) {
            if (!Schema::hasColumn('bank_soal', 'use_ai_grading')) {
                $table->boolean('use_ai_grading')->default(true)->after('kunci_jawaban');
            }
        });
    }

    public function down(): void
    {
        Schema::table('bank_soal', function (Blueprint $table) {
            if (Schema::hasColumn('bank_soal', 'use_ai_grading')) {
                $table->dropColumn('use_ai_grading');
            }
        });
    }
};
