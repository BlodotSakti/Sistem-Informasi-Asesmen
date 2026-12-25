<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('bank_soal', function (Blueprint $table) {
            if (!Schema::hasColumn('bank_soal', 'use_lemmatization')) {
                $table->boolean('use_lemmatization')->default(true)->after('use_ai_grading');
            }
        });
    }

    public function down(): void
    {
        Schema::table('bank_soal', function (Blueprint $table) {
            if (Schema::hasColumn('bank_soal', 'use_lemmatization')) {
                $table->dropColumn('use_lemmatization');
            }
        });
    }
};
