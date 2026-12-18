<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use App\Models\JawabanSiswa;
use App\Models\AnalisisDiagnostik;

class PercobaanCbt extends Model
{
    use HasFactory;

    protected $table = 'percobaan_cbt';
    protected $primaryKey = 'id_percobaan';

    protected $fillable = [
        'id_sesi',
        'id_siswa',
        'percobaan_ke',
        'total_skor',
        'total_bobot',
        'jumlah_soal',
        'jumlah_benar',
        'jumlah_salah',
        'data_jawaban',
    ];

    protected $casts = [
        'percobaan_ke' => 'integer',
        'total_skor' => 'decimal:2',
        'total_bobot' => 'decimal:2',
        'jumlah_soal' => 'integer',
        'jumlah_benar' => 'integer',
        'jumlah_salah' => 'integer',
        'data_jawaban' => 'array',
        'created_at' => 'datetime',
        'updated_at' => 'datetime',
    ];

    public function sesiAsesmen(): BelongsTo
    {
        return $this->belongsTo(SesiAsesmen::class, 'id_sesi', 'id_sesi');
    }

    public function siswa(): BelongsTo
    {
        return $this->belongsTo(Siswa::class, 'id_siswa', 'id_siswa');
    }

    /**
     * Memilih percobaan efektif berdasarkan metode pengambilan nilai sesi:
     * - 'tertinggi': skor terbesar (jika seri, percobaan_ke terbaru).
     * - 'terbaru': percobaan terakhir yang disubmit (percobaan_ke terbesar).
     */
    public static function selectEffectiveAttempt(\Illuminate\Support\Collection $attempts, string $metode = 'tertinggi'): ?self
    {
        if ($attempts->isEmpty()) {
            return null;
        }

        if ($metode === 'terbaru') {
            return $attempts->sortByDesc('percobaan_ke')->first();
        }

        return $attempts->sort(function ($a, $b) {
            $skorA = (float) $a->total_skor;
            $skorB = (float) $b->total_skor;
            if ($skorA == $skorB) {
                return $b->percobaan_ke <=> $a->percobaan_ke;
            }
            return $skorB <=> $skorA;
        })->first();
    }

    /**
     * Sinkronisasi nilai efektif (tertinggi atau terbaru sesuai pengaturan sesi)
     * dari seluruh percobaan ke JawabanSiswa & AnalisisDiagnostik.
     */
    public static function syncEffectiveAttempt(int $id_siswa, int $id_sesi, ?string $metode = null): ?self
    {
        $attempts = self::where('id_siswa', $id_siswa)
            ->where('id_sesi', $id_sesi)
            ->get();

        if ($attempts->isEmpty()) {
            return null;
        }

        if ($metode === null) {
            $rawMetode = SesiAsesmen::where('id_sesi', $id_sesi)->value('metode_penilaian');
            $metode = $rawMetode === 'terbaru' ? 'terbaru' : 'tertinggi';
        }

        $selected = self::selectEffectiveAttempt($attempts, $metode);

        if (!$selected) {
            return null;
        }

        // 1. Sinkronkan JawabanSiswa agar mencerminkan jawaban percobaan terpilih
        if (!empty($selected->data_jawaban) && is_array($selected->data_jawaban)) {
            $sessionDetailIds = DetailSesiSoal::where('id_sesi', $id_sesi)->pluck('id_detail');
            if ($sessionDetailIds->isNotEmpty()) {
                JawabanSiswa::where('id_siswa', $id_siswa)
                    ->whereIn('id_detail', $sessionDetailIds)
                    ->delete();

                foreach ($selected->data_jawaban as $dj) {
                    if (empty($dj['id_detail']) || !$sessionDetailIds->contains((int) $dj['id_detail'])) {
                        continue;
                    }
                    $teks = $dj['jawaban_siswa'] ?? null;
                    if (is_array($teks)) {
                        $teks = json_encode($teks);
                    }
                    JawabanSiswa::create([
                        'id_siswa' => $id_siswa,
                        'id_detail' => $dj['id_detail'],
                        'teks_jawaban' => $teks ?? '',
                        'is_correct' => (bool) ($dj['is_correct'] ?? false),
                        'skor_diperoleh' => (float) ($dj['skor_diperoleh'] ?? 0),
                    ]);
                }
            }
        }

        // 2. Sinkronkan skor_total di AnalisisDiagnostik
        $analisis = AnalisisDiagnostik::where('id_siswa', $id_siswa)
            ->where('id_sesi', $id_sesi)
            ->first();

        if ($analisis) {
            $analisis->update([
                'skor_total' => $selected->total_skor,
            ]);
        } else {
            AnalisisDiagnostik::create([
                'id_siswa' => $id_siswa,
                'id_sesi' => $id_sesi,
                'skor_total' => $selected->total_skor,
                'narasi_kekuatan' => 'Sedang diproses oleh AI...',
                'narasi_kelemahan' => 'Sedang diproses oleh AI...',
                'tanggal_generate' => now(),
            ]);
        }

        return $selected;
    }

    /**
     * Sinkronisasi ulang seluruh siswa yang memiliki percobaan pada satu sesi
     * (dipanggil saat guru mengubah metode_penilaian di Edit Jadwal CBT).
     */
    public static function syncAllStudentsForSession(int $id_sesi, ?string $metode = null): int
    {
        $siswaIds = self::where('id_sesi', $id_sesi)
            ->distinct()
            ->pluck('id_siswa');

        foreach ($siswaIds as $idSiswa) {
            self::syncEffectiveAttempt((int) $idSiswa, $id_sesi, $metode);
        }

        return $siswaIds->count();
    }

    /**
     * Alias kompatibilitas mundur: otomatis mengikuti metode_penilaian pada sesi terkait.
     */
    public static function syncHighestAttempt(int $id_siswa, int $id_sesi): ?self
    {
        return self::syncEffectiveAttempt($id_siswa, $id_sesi);
    }
}
