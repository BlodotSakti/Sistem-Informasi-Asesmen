<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        if (DB::getDriverName() !== 'sqlite') {
            DB::statement("ALTER TABLE bank_soal MODIFY COLUMN jenis_soal VARCHAR(50) NOT NULL");
        }
    }

    public function down(): void
    {
        if (DB::getDriverName() !== 'sqlite') {
            DB::statement("ALTER TABLE bank_soal MODIFY COLUMN jenis_soal ENUM('pilihan_ganda', 'esai', 'pilihan_ganda_kompleks') NOT NULL");
        }
    }
};
