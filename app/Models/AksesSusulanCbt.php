<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * @property int $id_akses
 * @property int $id_sesi
 * @property int $id_siswa
 * @property \Illuminate\Support\Carbon $waktu_mulai_susulan
 * @property \Illuminate\Support\Carbon $waktu_selesai_susulan
 * @property string $mode_kuota
 * @property int|null $kuota_percobaan_susulan
 * @property int $percobaan_awal
 * @property bool $is_aktif
 * @property \Illuminate\Support\Carbon|null $diikuti_pada
 * @property string|null $catatan
 * @property int|null $dibuka_oleh
 * @property \Illuminate\Support\Carbon|null $created_at
 * @property \Illuminate\Support\Carbon|null $updated_at
 */
class AksesSusulanCbt extends Model
{
    use HasFactory;

    protected $table = 'akses_susulan_cbt';

    protected $primaryKey = 'id_akses';

    protected $fillable = [
        'id_sesi',
        'id_siswa',
        'waktu_mulai_susulan',
        'waktu_selesai_susulan',
        'mode_kuota',
        'kuota_percobaan_susulan',
        'percobaan_awal',
        'is_aktif',
        'diikuti_pada',
        'catatan',
        'dibuka_oleh',
    ];

    protected $casts = [
        'waktu_mulai_susulan' => 'datetime',
        'waktu_selesai_susulan' => 'datetime',
        'kuota_percobaan_susulan' => 'integer',
        'percobaan_awal' => 'integer',
        'is_aktif' => 'boolean',
        'diikuti_pada' => 'datetime',
    ];

    public function sesiAsesmen(): BelongsTo
    {
        return $this->belongsTo(SesiAsesmen::class, 'id_sesi', 'id_sesi');
    }

    public function siswa(): BelongsTo
    {
        return $this->belongsTo(Siswa::class, 'id_siswa', 'id_siswa');
    }

    public function pembuka(): BelongsTo
    {
        return $this->belongsTo(Pengguna::class, 'dibuka_oleh', 'id_pengguna');
    }
}
