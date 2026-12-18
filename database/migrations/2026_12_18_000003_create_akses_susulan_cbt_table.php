<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('akses_susulan_cbt', function (Blueprint $table) {
            $table->id('id_akses');
            $table->foreignId('id_sesi')
                ->constrained('sesi_asesmen', 'id_sesi')
                ->cascadeOnDelete();
            $table->foreignId('id_siswa')
                ->constrained('siswa', 'id_siswa')
                ->cascadeOnDelete();
            $table->dateTime('waktu_mulai_susulan');
            $table->dateTime('waktu_selesai_susulan');
            $table->string('mode_kuota', 20)->default('batasi'); // 'batasi' | 'ikuti_sesi'
            $table->unsignedInteger('kuota_percobaan_susulan')->nullable()->default(1);
            $table->unsignedInteger('percobaan_awal')->default(0);
            $table->boolean('is_aktif')->default(true);
            $table->timestamp('diikuti_pada')->nullable();
            $table->string('catatan', 255)->nullable();
            $table->foreignId('dibuka_oleh')
                ->nullable()
                ->constrained('pengguna', 'id_pengguna')
                ->nullOnDelete();
            $table->timestamps();

            $table->unique(['id_sesi', 'id_siswa'], 'uq_akses_susulan_sesi_siswa');
            $table->index(['id_sesi', 'is_aktif'], 'idx_akses_susulan_sesi_aktif');
            $table->index(['id_siswa', 'is_aktif'], 'idx_akses_susulan_siswa_aktif');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('akses_susulan_cbt');
    }
};
