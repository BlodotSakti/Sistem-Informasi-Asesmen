<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * @property int $id_sesi
 * @property int $id_kelas
 * @property int $id_mapel
 * @property string $tipe_soal
 * @property string $jenis_asesmen
 * @property \Illuminate\Support\Carbon $waktu_mulai
 * @property int $durasi_menit
 * @property float $target_bobot_total
 * @property bool $boleh_ulang
 * @property int|null $maks_percobaan
 * @property bool $tampilkan_kunci
 * @property bool $distribusi_paket
 * @property bool $acak_soal
 * @property \Illuminate\Support\Carbon|null $created_at
 * @property \Illuminate\Support\Carbon|null $updated_at
 * @property-read \Illuminate\Database\Eloquent\Collection<int, \App\Models\AnalisisDiagnostik> $analisisDiagnostik
 * @property-read int|null $analisis_diagnostik_count
 * @property-read \Illuminate\Database\Eloquent\Collection<int, \App\Models\BankSoal> $bankSoal
 * @property-read int|null $bank_soal_count
 * @property-read \Illuminate\Database\Eloquent\Collection<int, \App\Models\DetailSesiSoal> $detailSesiSoal
 * @property-read int|null $detail_sesi_soal_count
 * @property-read \App\Models\Kelas $kelas
 * @property-read \App\Models\MataPelajaran $mataPelajaran
 * @method static \Illuminate\Database\Eloquent\Builder<static>|SesiAsesmen newModelQuery()
 * @method static \Illuminate\Database\Eloquent\Builder<static>|SesiAsesmen newQuery()
 * @method static \Illuminate\Database\Eloquent\Builder<static>|SesiAsesmen query()
 * @method static \Illuminate\Database\Eloquent\Builder<static>|SesiAsesmen whereCreatedAt($value)
 * @method static \Illuminate\Database\Eloquent\Builder<static>|SesiAsesmen whereDurasiMenit($value)
 * @method static \Illuminate\Database\Eloquent\Builder<static>|SesiAsesmen whereIdKelas($value)
 * @method static \Illuminate\Database\Eloquent\Builder<static>|SesiAsesmen whereIdMapel($value)
 * @method static \Illuminate\Database\Eloquent\Builder<static>|SesiAsesmen whereIdSesi($value)
 * @method static \Illuminate\Database\Eloquent\Builder<static>|SesiAsesmen whereJenisAsesmen($value)
 * @method static \Illuminate\Database\Eloquent\Builder<static>|SesiAsesmen whereTipeSoal($value)
 * @method static \Illuminate\Database\Eloquent\Builder<static>|SesiAsesmen whereUpdatedAt($value)
 * @method static \Illuminate\Database\Eloquent\Builder<static>|SesiAsesmen whereWaktuMulai($value)
 * @mixin \Eloquent
 */
class SesiAsesmen extends Model
{
    use HasFactory;

    protected $table = 'sesi_asesmen';

    protected $primaryKey = 'id_sesi';

    protected $fillable = [
        'id_kelas',
        'id_mapel',
        'tipe_soal',
        'jenis_asesmen',
        'waktu_mulai',
        'waktu_selesai',
        'durasi_menit',
        'target_bobot_total',
        'boleh_ulang',
        'maks_percobaan',
        'metode_penilaian',
        'tampilkan_kunci',
        'distribusi_paket',
        'acak_soal',
        'acak_opsi',
        'jumlah_soal_tampil',
        'token',
    ];

    protected $casts = [
        'waktu_mulai' => 'datetime',
        'waktu_selesai' => 'datetime',
        'durasi_menit' => 'integer',
        'target_bobot_total' => 'float',
        'boleh_ulang' => 'boolean',
        'maks_percobaan' => 'integer',
        'tampilkan_kunci' => 'boolean',
        'distribusi_paket' => 'boolean',
        'acak_soal' => 'boolean',
        'acak_opsi' => 'boolean',
        'jumlah_soal_tampil' => 'integer',
    ];

    public function kelas(): BelongsTo
    {
        return $this->belongsTo(Kelas::class, 'id_kelas', 'id_kelas');
    }

    public function mataPelajaran(): BelongsTo
    {
        return $this->belongsTo(MataPelajaran::class, 'id_mapel', 'id_mapel');
    }

    public function detailSesiSoal(): HasMany
    {
        return $this->hasMany(DetailSesiSoal::class, 'id_sesi', 'id_sesi');
    }

    public function bankSoal(): BelongsToMany
    {
        return $this->belongsToMany(
            BankSoal::class,
            'detail_sesi_soal',
            'id_sesi',
            'id_soal',
            'id_sesi',
            'id_soal'
        )->withPivot(['id_detail', 'bobot_nilai']);
    }

    public function analisisDiagnostik(): HasMany
    {
        return $this->hasMany(AnalisisDiagnostik::class, 'id_sesi', 'id_sesi');
    }

    public function percobaanCbt(): HasMany
    {
        return $this->hasMany(PercobaanCbt::class, 'id_sesi', 'id_sesi');
    }

    public function aksesSusulan(): HasMany
    {
        return $this->hasMany(AksesSusulanCbt::class, 'id_sesi', 'id_sesi');
    }

    /**
     * Mengembalikan mode pengambilan nilai yang valid ('tertinggi' | 'terbaru').
     */
    public function normalizedMetodePenilaian(): string
    {
        return $this->metode_penilaian === 'terbaru' ? 'terbaru' : 'tertinggi';
    }

    /**
     * Menentukan apakah siswa sudah mencapai batas maksimal pengerjaan pada sesi ini.
     * - Jika boleh_ulang = false -> maksimal 1x pengerjaan.
     * - Jika boleh_ulang = true dan maks_percobaan bernilai >= 1 -> maksimal sesuai maks_percobaan.
     * - Jika boleh_ulang = true dan maks_percobaan = null -> tanpa batas.
     */
    public function hasReachedAttemptLimit(int $attemptCount, bool $hasSubmittedAttempt = false): bool
    {
        $effectiveAttempts = max($attemptCount, $hasSubmittedAttempt ? 1 : 0);

        if (!$this->boleh_ulang) {
            return $effectiveAttempts >= 1;
        }

        if ($this->maks_percobaan !== null && $this->maks_percobaan > 0) {
            return $effectiveAttempts >= $this->maks_percobaan;
        }

        return false;
    }

    /**
     * Sumber kebenaran terpusat untuk menentukan hak akses, jendela waktu efektif,
     * serta batas percobaan efektif seorang siswa pada sesi CBT ini (termasuk akses susulan).
     *
     * @return array{
     *   is_susulan: bool,
     *   has_riwayat_susulan: bool,
     *   effective_waktu_mulai: \Illuminate\Support\Carbon|null,
     *   effective_waktu_selesai: \Illuminate\Support\Carbon|null,
     *   status_waktu: string,
     *   effective_maks_percobaan: int|null,
     *   effective_attempts: int,
     *   batas_percobaan_tercapai: bool,
     *   sisa_percobaan: int|null,
     *   can_access: bool,
     *   deny_code: string|null,
     *   deny_reason: string|null
     * }
     */
    public function resolveAccessForSiswa(
        int $attemptCount,
        bool $hasSubmittedAttempt = false,
        ?AksesSusulanCbt $aksesSusulan = null,
        ?\Illuminate\Support\Carbon $now = null,
        int $graceMinutes = 0
    ): array {
        $now = $now ?? now();
        $effectiveAttempts = max($attemptCount, $hasSubmittedAttempt ? 1 : 0);
        $hasActiveSusulan = $aksesSusulan !== null && (bool) $aksesSusulan->is_aktif;
        $hasRiwayatSusulan = $aksesSusulan !== null && $aksesSusulan->diikuti_pada !== null;

        if ($hasActiveSusulan) {
            $effectiveMulai = $aksesSusulan->waktu_mulai_susulan;
            $effectiveSelesai = $aksesSusulan->waktu_selesai_susulan;

            $percobaanAwal = max(0, (int) $aksesSusulan->percobaan_awal);
            $modeKuota = (string) ($aksesSusulan->mode_kuota ?: 'batasi');
            $kuotaSusulan = max(1, (int) ($aksesSusulan->kuota_percobaan_susulan ?: 1));

            if ($modeKuota === 'ikuti_sesi') {
                if ($percobaanAwal === 0) {
                    if (!$this->boleh_ulang) {
                        $effectiveMaks = 1;
                    } elseif ($this->maks_percobaan !== null && $this->maks_percobaan > 0) {
                        $effectiveMaks = (int) $this->maks_percobaan;
                    } else {
                        $effectiveMaks = null;
                    }
                } else {
                    if ($this->boleh_ulang && ($this->maks_percobaan === null || $this->maks_percobaan <= 0)) {
                        $effectiveMaks = null;
                    } elseif ($this->boleh_ulang && $this->maks_percobaan > $percobaanAwal) {
                        $effectiveMaks = (int) $this->maks_percobaan;
                    } else {
                        $effectiveMaks = $percobaanAwal + $kuotaSusulan;
                    }
                }
            } else {
                $effectiveMaks = $percobaanAwal + $kuotaSusulan;
            }
        } else {
            $effectiveMulai = $this->waktu_mulai;
            $effectiveSelesai = $this->waktu_selesai;

            if (!$this->boleh_ulang) {
                $effectiveMaks = 1;
            } elseif ($this->maks_percobaan !== null && $this->maks_percobaan > 0) {
                $effectiveMaks = (int) $this->maks_percobaan;
            } else {
                $effectiveMaks = null;
            }
        }

        $batasTercapai = $effectiveMaks !== null && $effectiveAttempts >= $effectiveMaks;
        $sisaPercobaan = $effectiveMaks === null ? null : max(0, $effectiveMaks - $effectiveAttempts);

        $isBeforeStart = $effectiveMulai !== null && $now->lt($effectiveMulai);
        $endWithGrace = $effectiveSelesai?->copy()->addMinutes(max(0, $graceMinutes));
        $isAfterEnd = $endWithGrace !== null && $now->gt($endWithGrace);

        $statusWaktu = $isBeforeStart ? 'belum_mulai' : ($isAfterEnd ? 'berakhir' : 'aktif');

        $denyCode = null;
        $denyReason = null;

        if ($batasTercapai) {
            $denyCode = 'sudah_dikerjakan';
            if ($hasActiveSusulan) {
                $denyReason = "Batas pengerjaan ujian susulan ({$effectiveMaks}x percobaan) telah tercapai.";
            } elseif ($this->boleh_ulang && $this->maks_percobaan !== null && $this->maks_percobaan > 0) {
                $denyReason = "Batas maksimal pengerjaan ulang ({$this->maks_percobaan}x percobaan) telah tercapai.";
            } else {
                $denyReason = 'Anda sudah menyelesaikan CBT ini dan sesi ini tidak mengizinkan pengerjaan ulang.';
            }
        } elseif ($isBeforeStart) {
            $denyCode = 'belum_mulai';
            $denyReason = $hasActiveSusulan
                ? 'Ujian susulan belum dimulai.'
                : 'Ujian belum dimulai.';
        } elseif ($isAfterEnd) {
            $denyCode = 'waktu_habis';
            $denyReason = $hasActiveSusulan
                ? 'Waktu ujian susulan telah berakhir.'
                : 'Waktu ujian telah berakhir.';
        }

        return [
            'is_susulan' => $hasActiveSusulan,
            'has_riwayat_susulan' => $hasRiwayatSusulan,
            'effective_waktu_mulai' => $effectiveMulai,
            'effective_waktu_selesai' => $effectiveSelesai,
            'status_waktu' => $statusWaktu,
            'effective_maks_percobaan' => $effectiveMaks,
            'effective_attempts' => $effectiveAttempts,
            'batas_percobaan_tercapai' => $batasTercapai,
            'sisa_percobaan' => $sisaPercobaan,
            'can_access' => $denyCode === null,
            'deny_code' => $denyCode,
            'deny_reason' => $denyReason,
        ];
    }

    /**
     * Menentukan daftar DetailSesiSoal untuk seorang siswa pada percobaan tertentu
     * berdasarkan pengaturan distribusi_paket (Multi-Paket) dan acak_soal.
     *
     * @return array{paket_aktif: string|null, details: \Illuminate\Support\Collection<int, \App\Models\DetailSesiSoal>, total_bobot: float}
     */
    public function resolveSoalForSiswa(int $idSiswa, int $attemptIndex = 0): array
    {
        if (! $this->relationLoaded('detailSesiSoal')) {
            $this->loadMissing('detailSesiSoal.bankSoal');
        }

        $allDetails = $this->detailSesiSoal
            ->filter(fn ($d) => $d->bankSoal !== null)
            ->values();

        $assignedPackage = null;
        $selectedDetails = $allDetails;

        if ($this->distribusi_paket) {
            $grouped = $allDetails->groupBy(function ($d) {
                return trim((string) ($d->bankSoal?->paket_soal ?? ''));
            });

            $namedGroups = $grouped->filter(fn ($items, $key) => $key !== '');
            $umumItems = $grouped->get('', collect());

            if ($namedGroups->count() > 1) {
                $keys = $namedGroups->keys()->sort(SORT_NATURAL | SORT_FLAG_CASE)->values();
                $pkgIndex = abs($idSiswa + max(0, $attemptIndex)) % $keys->count();
                $assignedPackage = (string) $keys->get($pkgIndex);
                $selectedIds = $namedGroups->get($assignedPackage, collect())
                    ->concat($umumItems)
                    ->pluck('id_detail')
                    ->all();
                // Pertahankan urutan master agar nomor soal konsisten dengan dokumen PDF/Excel
                $selectedDetails = $allDetails
                    ->filter(fn ($d) => in_array($d->id_detail, $selectedIds, true))
                    ->values();
            } elseif ($namedGroups->count() === 1) {
                $assignedPackage = (string) $namedGroups->keys()->first();
            }
        }

        $subsetCount = ($this->jumlah_soal_tampil !== null && $this->jumlah_soal_tampil > 0 && $this->jumlah_soal_tampil < $selectedDetails->count())
            ? (int) $this->jumlah_soal_tampil
            : null;

        if (($this->acak_soal || $subsetCount !== null) && $selectedDetails->count() > 1) {
            // Gunakan SHA-256 (non-linear) bukan CRC32 agar siswa dengan ID berurutan
            // tidak menghasilkan pola XOR konstan yang membuat urutan soal identik.
            $selectedDetails = $selectedDetails->sortBy(function ($detail) use ($idSiswa, $attemptIndex) {
                return hash('sha256', "sesi:{$this->id_sesi}:siswa:{$idSiswa}:att:{$attemptIndex}:detail:{$detail->id_detail}");
            }, SORT_STRING)->values();
        }

        if ($subsetCount !== null) {
            $selectedDetails = $selectedDetails->take($subsetCount)->values();
        }

        return [
            'paket_aktif' => $assignedPackage,
            'details' => $selectedDetails,
            'total_bobot' => round((float) $selectedDetails->sum('bobot_nilai'), 2),
        ];
    }

    /**
     * Mengacak opsi jawaban secara deterministik per siswa & percobaan menggunakan SHA-256
     * bila `acak_opsi` diaktifkan pada sesi ini (untuk Pilihan Ganda, PG Kompleks, dan sisi kiri Mencocokkan).
     * Sisi kanan Mencocokkan selalu diacak per siswa agar tidak sejajar 1-1 dengan sisi kiri.
     */
    public function resolveOpsiForSiswa(
        BankSoal $bankSoal,
        int $idDetail,
        int $idSiswa,
        int $attemptIndex = 0
    ): mixed {
        $opsiJawaban = $bankSoal->opsi_jawaban;

        if ($bankSoal->jenis_soal === 'benar_salah') {
            return ['Benar', 'Salah'];
        }

        if ($bankSoal->jenis_soal === 'menjodohkan' && is_array($opsiJawaban)) {
            $kiri = array_values((array) ($opsiJawaban['kiri'] ?? []));
            $kanan = array_values((array) ($opsiJawaban['kanan'] ?? []));

            if ($this->acak_opsi && count($kiri) > 1) {
                $kiri = collect($kiri)
                    ->values()
                    ->sortBy(function ($item, $idx) use ($idSiswa, $attemptIndex, $idDetail) {
                        return hash('sha256', "menjodohkan_kiri:{$this->id_sesi}:{$idSiswa}:{$attemptIndex}:{$idDetail}:{$idx}:{$item}");
                    }, SORT_STRING)
                    ->values()
                    ->all();
            }

            if (count($kanan) > 1) {
                $kanan = collect($kanan)
                    ->values()
                    ->sortBy(function ($item, $idx) use ($idSiswa, $attemptIndex, $idDetail) {
                        return hash('sha256', "menjodohkan:{$this->id_sesi}:{$idSiswa}:{$attemptIndex}:{$idDetail}:{$idx}:{$item}");
                    }, SORT_STRING)
                    ->values()
                    ->all();
            }

            return [
                'kiri' => $kiri,
                'kanan' => $kanan,
            ];
        }

        if (
            $this->acak_opsi &&
            in_array($bankSoal->jenis_soal, ['pilihan_ganda', 'pilihan_ganda_kompleks'], true) &&
            is_array($opsiJawaban) &&
            count($opsiJawaban) > 1
        ) {
            return collect($opsiJawaban)
                ->values()
                ->sortBy(function ($item, $idx) use ($idSiswa, $attemptIndex, $idDetail) {
                    return hash('sha256', "opsi:{$this->id_sesi}:{$idSiswa}:{$attemptIndex}:{$idDetail}:{$idx}:{$item}");
                }, SORT_STRING)
                ->values()
                ->all();
        }

        return $opsiJawaban;
    }

    /**
     * Apakah sesi ini benar-benar membagikan paket berbeda ke tiap siswa
     * (distribusi_paket aktif dan terdapat lebih dari 1 paket bernama).
     */
    public function isMultiPaketAktif(): bool
    {
        return count($this->paketGroups()) > 1;
    }

    /**
     * Mengelompokkan soal sesi per paket (urutan MASTER, sama seperti yang dilihat guru).
     * - Multi-paket aktif: satu grup per paket bernama, masing-masing ditambah soal Umum.
     * - Selain itu: satu grup berisi seluruh soal (nama = null).
     *
     * @return array<int, array{nama: string|null, details: \Illuminate\Support\Collection}>
     */
    public function paketGroups(): array
    {
        if (! $this->relationLoaded('detailSesiSoal')) {
            $this->loadMissing('detailSesiSoal.bankSoal');
        }

        $allDetails = $this->detailSesiSoal
            ->filter(fn ($d) => $d->bankSoal !== null)
            ->values();

        if ($this->distribusi_paket) {
            $grouped = $allDetails->groupBy(fn ($d) => trim((string) ($d->bankSoal?->paket_soal ?? '')));
            $namedGroups = $grouped->filter(fn ($items, $key) => $key !== '');

            if ($namedGroups->count() > 1) {
                $keys = $namedGroups->keys()->sort(SORT_NATURAL | SORT_FLAG_CASE)->values();
                $umumIds = $grouped->get('', collect())->pluck('id_detail')->all();

                return $keys->map(function ($key) use ($allDetails, $namedGroups, $umumIds) {
                    $ids = array_merge($namedGroups->get($key)->pluck('id_detail')->all(), $umumIds);

                    return [
                        'nama' => (string) $key,
                        // Pertahankan urutan master asli (paket + umum bercampur sesuai urutan input guru)
                        'details' => $allDetails->filter(fn ($d) => in_array($d->id_detail, $ids, true))->values(),
                    ];
                })->all();
            }
        }

        return [[
            'nama' => null,
            'details' => $allDetails,
        ]];
    }

    /**
     * Menghitung total bobot efektif per siswa untuk sesi ini.
     * - Jika distribusi_paket aktif (>1 paket), menghitung per paket.
     * - Jika jumlah_soal_tampil aktif (< jumlah soal pool), menghitung total bobot untuk N soal tampil.
     */
    public function effectiveTotalBobot(): float
    {
        if (! $this->relationLoaded('detailSesiSoal')) {
            $this->loadMissing('detailSesiSoal.bankSoal');
        }

        $pool = $this->detailSesiSoal->filter(fn ($d) => $d->bankSoal !== null)->values();

        if ($this->distribusi_paket) {
            $grouped = $pool->groupBy(fn ($d) => trim((string) ($d->bankSoal?->paket_soal ?? '')));
            $namedGroups = $grouped->filter(fn ($items, $key) => $key !== '');
            $umumItems = $grouped->get('', collect());

            if ($namedGroups->count() > 1) {
                $pool = $namedGroups->first()->concat($umumItems)->values();
            }
        }

        $poolCount = $pool->count();
        if ($poolCount === 0) {
            return round((float) $this->detailSesiSoal->sum('bobot_nilai'), 2);
        }

        $poolSum = (float) $pool->sum('bobot_nilai');
        if ($this->jumlah_soal_tampil !== null && $this->jumlah_soal_tampil > 0 && $this->jumlah_soal_tampil < $poolCount) {
            return round(($poolSum / $poolCount) * (int) $this->jumlah_soal_tampil, 2);
        }

        return round($poolSum, 2);
    }
}
