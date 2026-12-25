<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * @property int $id_soal
 * @property int $id_guru
 * @property int $id_mapel
 * @property string $isi_soal
 * @property string $jenis_soal
 * @property string $kunci_jawaban
 * @property string $topik_materi
 * @property string $level_kognitif
 * @property \Illuminate\Support\Carbon|null $created_at
 * @property \Illuminate\Support\Carbon|null $updated_at
 * @property-read \Illuminate\Database\Eloquent\Collection<int, \App\Models\DetailSesiSoal> $detailSesiSoal
 * @property-read int|null $detail_sesi_soal_count
 * @property-read \App\Models\Guru $guru
 * @property-read \App\Models\MataPelajaran $mataPelajaran
 * @property-read \Illuminate\Database\Eloquent\Collection<int, \App\Models\SesiAsesmen> $sesiAsesmen
 * @property-read int|null $sesi_asesmen_count
 * @method static \Illuminate\Database\Eloquent\Builder<static>|BankSoal newModelQuery()
 * @method static \Illuminate\Database\Eloquent\Builder<static>|BankSoal newQuery()
 * @method static \Illuminate\Database\Eloquent\Builder<static>|BankSoal query()
 * @method static \Illuminate\Database\Eloquent\Builder<static>|BankSoal whereCreatedAt($value)
 * @method static \Illuminate\Database\Eloquent\Builder<static>|BankSoal whereIdGuru($value)
 * @method static \Illuminate\Database\Eloquent\Builder<static>|BankSoal whereIdMapel($value)
 * @method static \Illuminate\Database\Eloquent\Builder<static>|BankSoal whereIdSoal($value)
 * @method static \Illuminate\Database\Eloquent\Builder<static>|BankSoal whereIsiSoal($value)
 * @method static \Illuminate\Database\Eloquent\Builder<static>|BankSoal whereJenisSoal($value)
 * @method static \Illuminate\Database\Eloquent\Builder<static>|BankSoal whereKunciJawaban($value)
 * @method static \Illuminate\Database\Eloquent\Builder<static>|BankSoal whereLevelKognitif($value)
 * @method static \Illuminate\Database\Eloquent\Builder<static>|BankSoal whereTopikMateri($value)
 * @method static \Illuminate\Database\Eloquent\Builder<static>|BankSoal whereUpdatedAt($value)
 * @mixin \Eloquent
 */
class BankSoal extends Model
{
    use HasFactory;

    protected $table = 'bank_soal';

    protected $primaryKey = 'id_soal';

    protected $fillable = [
        'created_by',
        'id_mapel',
        'isi_soal',
        'jenis_soal',
        'opsi_jawaban',
        'gambar_opsi',
        'kunci_jawaban',
        'use_ai_grading',
        'use_lemmatization',
        'topik_materi',
        'paket_soal',
        'level_kognitif',
        'gambar_soal',
        'audio_soal',
        'batas_putar_audio',
        'keywords',
        'rule_weight',
        'lsa_weight',
        'math_steps',
        'math_weight',
        'tgate',
        'required_keywords_count',
    ];

    protected $casts = [
        'opsi_jawaban' => 'array',
        'gambar_opsi' => 'array',
        'use_ai_grading' => 'boolean',
        'use_lemmatization' => 'boolean',
        'keywords' => 'array',
        'math_steps' => 'array',
        'math_weight' => 'float',
        'tgate' => 'float',
        'required_keywords_count' => 'integer',
        'batas_putar_audio' => 'integer',
    ];

    protected $appends = [
        'gambar_soal_url',
        'audio_soal_url',
    ];

    public const JENIS_SOAL_ALLOWED = [
        'pilihan_ganda',
        'esai',
        'pilihan_ganda_kompleks',
        'benar_salah',
        'menjodohkan',
    ];

    public static function parseUseAiGrading(mixed $raw, bool $default = true): bool
    {
        if ($raw === null || $raw === '') {
            return $default;
        }
        if (is_bool($raw)) {
            return $raw;
        }
        if (is_int($raw) || is_float($raw)) {
            return ((int) $raw) !== 0;
        }

        $val = strtolower(trim((string) $raw));
        if (in_array($val, ['0', 'false', 'tidak', 'no', 'off', 'manual', 'nonaktif', 'n'], true)) {
            return false;
        }
        if (in_array($val, ['1', 'true', 'ya', 'yes', 'on', 'ai', 'aktif', 'y'], true)) {
            return true;
        }

        return $default;
    }

    public static function parseUseLemmatization(mixed $raw, bool $default = true): bool
    {
        if ($raw === null || $raw === '') {
            return $default;
        }
        if (is_bool($raw)) {
            return $raw;
        }
        if (is_int($raw) || is_float($raw)) {
            return ((int) $raw) !== 0;
        }

        $val = strtolower(trim((string) $raw));
        if (in_array($val, ['0', 'false', 'tidak', 'no', 'off', 'nonaktif', 'n', 'mati', 'tanpa'], true)) {
            return false;
        }
        if (in_array($val, ['1', 'true', 'ya', 'yes', 'on', 'aktif', 'y'], true)) {
            return true;
        }

        return $default;
    }

    public function isManualEssayGrading(): bool
    {
        if ($this->jenis_soal !== 'esai') {
            return false;
        }
        if ($this->use_ai_grading === false) {
            return true;
        }

        $keywords = is_array($this->keywords) ? $this->keywords : [];
        return in_array('MANUAL_REVIEW', $keywords, true);
    }

    public static function normalizeBenarSalahValue(mixed $raw): ?string
    {
        $val = strtolower(trim((string) $raw));
        if (in_array($val, ['benar', 'b', 'true', 't', 'ya', 'yes', '1'], true)) {
            return 'Benar';
        }
        if (in_array($val, ['salah', 's', 'false', 'f', 'tidak', 'no', '0'], true)) {
            return 'Salah';
        }

        return null;
    }

    /**
     * Memvalidasi & menormalisasi struktur opsi_jawaban + kunci_jawaban untuk soal mencocokkan (menjodohkan).
     * Mengembalikan ['opsi' => ['kiri' => [...], 'kanan' => [...]], 'kunci' => [kiri => kanan], 'errors' => [...]].
     */
    public static function normalizeMenjodohkanPayload(mixed $rawOpsi, mixed $rawKunci): array
    {
        $errors = [];

        if (is_string($rawOpsi)) {
            $decodedOpsi = json_decode($rawOpsi, true);
            $rawOpsi = is_array($decodedOpsi) ? $decodedOpsi : [];
        }
        if (!is_array($rawOpsi)) {
            $rawOpsi = [];
        }

        if (is_string($rawKunci)) {
            $decodedKunci = json_decode($rawKunci, true);
            $rawKunci = is_array($decodedKunci) ? $decodedKunci : [];
        }
        if (!is_array($rawKunci)) {
            $rawKunci = [];
        }

        $kiri = [];
        $kanan = [];
        $kunci = [];

        // Format 1: objek { kiri: [...], kanan: [...] } + kunci { kiri: kanan }
        if (array_key_exists('kiri', $rawOpsi) || array_key_exists('kanan', $rawOpsi)) {
            $kiri = array_values(array_filter(array_map(fn ($v) => trim((string) $v), (array) ($rawOpsi['kiri'] ?? [])), fn ($v) => $v !== ''));
            $kanan = array_values(array_filter(array_map(fn ($v) => trim((string) $v), (array) ($rawOpsi['kanan'] ?? [])), fn ($v) => $v !== ''));

            foreach ($rawKunci as $k => $v) {
                $kTrim = trim((string) $k);
                $vTrim = trim((string) $v);
                if ($kTrim !== '' && $vTrim !== '') {
                    $kunci[$kTrim] = $vTrim;
                }
            }
        } else {
            // Format 2 (fallback dari Excel / array string "Kiri => Kanan")
            foreach ($rawOpsi as $entry) {
                $str = trim((string) $entry);
                if ($str === '') {
                    continue;
                }
                if (preg_match('/^(.+?)\s*(?:=>|->|\|)\s*(.+)$/', $str, $m)) {
                    $l = trim($m[1]);
                    $r = trim($m[2]);
                    if ($l !== '' && $r !== '') {
                        $kiri[] = $l;
                        $kanan[] = $r;
                        $kunci[$l] = $r;
                    }
                } elseif (preg_match('/^(?:=>|->|\|)\s*(.+)$/', $str, $m)) {
                    // Pengecoh kanan tanpa kiri
                    $r = trim($m[1]);
                    if ($r !== '') {
                        $kanan[] = $r;
                    }
                }
            }
        }

        $uniqueKiri = array_values(array_unique($kiri));
        $uniqueKanan = array_values(array_unique($kanan));

        if (count($kiri) !== count($uniqueKiri)) {
            $errors[] = 'Daftar pernyataan kiri pada soal mencocokkan tidak boleh duplikat.';
        }

        if (count($uniqueKiri) < 2) {
            $errors[] = 'Minimal dua pasangan (pernyataan kiri & kanan) diperlukan untuk soal mencocokkan.';
        }

        if (count($uniqueKanan) < 2) {
            $errors[] = 'Minimal dua pilihan pasangan kanan diperlukan untuk soal mencocokkan.';
        }

        foreach ($uniqueKiri as $leftItem) {
            if (!isset($kunci[$leftItem]) || trim((string) $kunci[$leftItem]) === '') {
                $errors[] = "Pasangan kunci jawaban untuk '{$leftItem}' belum diisi.";
                break;
            }
            if (!in_array($kunci[$leftItem], $uniqueKanan, true)) {
                $uniqueKanan[] = $kunci[$leftItem];
            }
        }

        // Pastikan hanya key yang ada di kiri tersimpan pada kunci
        $cleanKunci = [];
        foreach ($uniqueKiri as $leftItem) {
            if (isset($kunci[$leftItem])) {
                $cleanKunci[$leftItem] = $kunci[$leftItem];
            }
        }

        return [
            'opsi' => [
                'kiri' => $uniqueKiri,
                'kanan' => $uniqueKanan,
            ],
            'kunci' => $cleanKunci,
            'errors' => $errors,
        ];
    }

    /**
     * Evaluasi jawaban Soal Benar/Salah (model tunggal).
     */
    public static function evaluateBenarSalah(?string $kunciJawaban, ?string $teksJawaban, float $bobotNilai): array
    {
        $expected = self::normalizeBenarSalahValue($kunciJawaban);
        $actual = self::normalizeBenarSalahValue($teksJawaban);

        $isCorrect = ($expected !== null && $actual !== null && $expected === $actual);

        return [
            'is_correct' => $isCorrect,
            'skor_diperoleh' => $isCorrect ? round($bobotNilai, 2) : 0.0,
        ];
    }

    /**
     * Evaluasi jawaban Soal Mencocokkan (skor parsial/proporsional per pasangan benar).
     */
    public static function evaluateMenjodohkan(?string $kunciJawaban, ?string $teksJawaban, float $bobotNilai): array
    {
        $kunciRaw = json_decode((string) $kunciJawaban, true);
        if (!is_array($kunciRaw) || empty($kunciRaw)) {
            return [
                'is_correct' => false,
                'skor_diperoleh' => 0.0,
                'correct_pairs' => 0,
                'total_pairs' => 0,
            ];
        }

        $jawabRaw = json_decode((string) $teksJawaban, true);
        if (!is_array($jawabRaw)) {
            $jawabRaw = [];
        }

        // Normalisasi key & value jawaban siswa
        $normalizedJawab = [];
        foreach ($jawabRaw as $k => $v) {
            $kTrim = trim((string) $k);
            if ($kTrim !== '') {
                $normalizedJawab[$kTrim] = trim((string) $v);
            }
        }

        $totalPairs = 0;
        $correctPairs = 0;

        foreach ($kunciRaw as $left => $expectedRight) {
            $leftTrim = trim((string) $left);
            $expectedTrim = trim((string) $expectedRight);
            if ($leftTrim === '') {
                continue;
            }
            $totalPairs++;
            if (isset($normalizedJawab[$leftTrim]) && $normalizedJawab[$leftTrim] === $expectedTrim) {
                $correctPairs++;
            }
        }

        if ($totalPairs === 0) {
            return [
                'is_correct' => false,
                'skor_diperoleh' => 0.0,
                'correct_pairs' => 0,
                'total_pairs' => 0,
            ];
        }

        $skorDiperoleh = round(($correctPairs / $totalPairs) * $bobotNilai, 2);
        $isCorrect = ($correctPairs === $totalPairs);

        return [
            'is_correct' => $isCorrect,
            'skor_diperoleh' => $skorDiperoleh,
            'correct_pairs' => $correctPairs,
            'total_pairs' => $totalPairs,
        ];
    }

    public static function fileToDataUri(\Illuminate\Http\UploadedFile $file): string
    {
        $mime = $file->getMimeType() ?: $file->getClientMimeType() ?: 'application/octet-stream';
        $contents = file_get_contents($file->getRealPath());
        return 'data:' . $mime . ';base64,' . base64_encode($contents);
    }

    /**
     * Aturan validasi berkas gambar opsi jawaban (PG, PG Kompleks, dan Mencocokkan).
     */
    public static function optionImageValidationRules(): array
    {
        return [
            'gambar_opsi_files' => ['nullable', 'array'],
            'gambar_opsi_files.*' => ['nullable', 'image', 'mimes:jpeg,png,jpg,webp', 'max:2048'],
            'gambar_opsi_keep' => ['nullable', 'array'],
            'gambar_opsi_keep.*' => ['nullable', 'string'],
            'gambar_opsi_kiri_files' => ['nullable', 'array'],
            'gambar_opsi_kiri_files.*' => ['nullable', 'image', 'mimes:jpeg,png,jpg,webp', 'max:2048'],
            'gambar_opsi_kiri_keep' => ['nullable', 'array'],
            'gambar_opsi_kiri_keep.*' => ['nullable', 'string'],
            'gambar_opsi_kanan_files' => ['nullable', 'array'],
            'gambar_opsi_kanan_files.*' => ['nullable', 'image', 'mimes:jpeg,png,jpg,webp', 'max:2048'],
            'gambar_opsi_kanan_keep' => ['nullable', 'array'],
            'gambar_opsi_kanan_keep.*' => ['nullable', 'string'],
            'gambar_opsi_synced' => ['nullable'],
        ];
    }

    public static function optionImageValidationMessages(): array
    {
        return [
            'gambar_opsi_files.*.max' => 'Ukuran berkas gambar opsi jawaban tidak boleh melebihi 2 MB.',
            'gambar_opsi_files.*.mimes' => 'Format gambar opsi jawaban harus berupa JPG, JPEG, PNG, atau WEBP.',
            'gambar_opsi_files.*.image' => 'Berkas gambar opsi jawaban harus berupa gambar yang valid.',
            'gambar_opsi_kiri_files.*.max' => 'Ukuran gambar pernyataan kiri tidak boleh melebihi 2 MB.',
            'gambar_opsi_kiri_files.*.mimes' => 'Format gambar pernyataan kiri harus berupa JPG, JPEG, PNG, atau WEBP.',
            'gambar_opsi_kiri_files.*.image' => 'Berkas gambar pernyataan kiri harus berupa gambar yang valid.',
            'gambar_opsi_kanan_files.*.max' => 'Ukuran gambar pilihan kanan tidak boleh melebihi 2 MB.',
            'gambar_opsi_kanan_files.*.mimes' => 'Format gambar pilihan kanan harus berupa JPG, JPEG, PNG, atau WEBP.',
            'gambar_opsi_kanan_files.*.image' => 'Berkas gambar pilihan kanan harus berupa gambar yang valid.',
        ];
    }

    /**
     * Memproses upload & mempertahankan gambar opsi jawaban pada store/update BankSoal.
     * Struktur tersimpan:
     * - PG / PG Kompleks: [ "Teks Opsi" => "data:image/...;base64,..." ]
     * - Mencocokkan: [ "kiri" => [ "Teks Kiri" => "data:..." ], "kanan" => [ "Teks Kanan" => "data:..." ] ]
     * - Esai / Benar-Salah: null
     */
    public static function resolveGambarOpsiFromRequest(
        \Illuminate\Http\Request $request,
        string $jenisSoal,
        array $cleanOptions,
        ?array $existingGambarOpsi = null
    ): ?array {
        if (!in_array($jenisSoal, ['pilihan_ganda', 'pilihan_ganda_kompleks', 'menjodohkan'], true)) {
            return null;
        }

        $hasSyncPayload = $request->boolean('gambar_opsi_synced')
            || $request->has('gambar_opsi_files')
            || $request->has('gambar_opsi_keep')
            || $request->has('gambar_opsi_kiri_files')
            || $request->has('gambar_opsi_kiri_keep')
            || $request->has('gambar_opsi_kanan_files')
            || $request->has('gambar_opsi_kanan_keep');

        // Backwards-compatible: jika request update lama tidak mengirim field gambar_opsi sama sekali,
        // pertahankan gambar_opsi lama yang masih cocok dengan opsi saat ini.
        if (!$hasSyncPayload && $existingGambarOpsi !== null) {
            return $existingGambarOpsi;
        }

        if ($jenisSoal === 'menjodohkan') {
            $kiriList = array_values((array) ($cleanOptions['kiri'] ?? []));
            $kananList = array_values((array) ($cleanOptions['kanan'] ?? []));
            $existingKiri = is_array($existingGambarOpsi['kiri'] ?? null) ? $existingGambarOpsi['kiri'] : [];
            $existingKanan = is_array($existingGambarOpsi['kanan'] ?? null) ? $existingGambarOpsi['kanan'] : [];

            $kiriKeep = (array) $request->input('gambar_opsi_kiri_keep', []);
            $kananKeep = (array) $request->input('gambar_opsi_kanan_keep', []);

            $kiriMap = [];
            foreach ($kiriList as $idx => $label) {
                $file = $request->file("gambar_opsi_kiri_files.{$idx}");
                if ($file instanceof \Illuminate\Http\UploadedFile && $file->isValid()) {
                    $kiriMap[$label] = self::fileToDataUri($file);
                } else {
                    $keepKey = trim((string) ($kiriKeep[$idx] ?? ''));
                    if ($keepKey !== '' && !empty($existingKiri[$keepKey])) {
                        $kiriMap[$label] = $existingKiri[$keepKey];
                    }
                }
            }

            $kananMap = [];
            foreach ($kananList as $idx => $label) {
                $file = $request->file("gambar_opsi_kanan_files.{$idx}");
                if ($file instanceof \Illuminate\Http\UploadedFile && $file->isValid()) {
                    $kananMap[$label] = self::fileToDataUri($file);
                } else {
                    $keepKey = trim((string) ($kananKeep[$idx] ?? ''));
                    if ($keepKey !== '' && !empty($existingKanan[$keepKey])) {
                        $kananMap[$label] = $existingKanan[$keepKey];
                    }
                }
            }

            if (empty($kiriMap) && empty($kananMap)) {
                return null;
            }

            return [
                'kiri' => $kiriMap,
                'kanan' => $kananMap,
            ];
        }

        // Pilihan Ganda & Pilihan Ganda Kompleks
        $existingFlat = is_array($existingGambarOpsi) && !array_key_exists('kiri', $existingGambarOpsi)
            ? $existingGambarOpsi
            : [];
        $keepKeys = (array) $request->input('gambar_opsi_keep', []);
        $result = [];

        foreach (array_values($cleanOptions) as $idx => $label) {
            $file = $request->file("gambar_opsi_files.{$idx}");
            if ($file instanceof \Illuminate\Http\UploadedFile && $file->isValid()) {
                $result[$label] = self::fileToDataUri($file);
            } else {
                $keepKey = trim((string) ($keepKeys[$idx] ?? ''));
                if ($keepKey !== '' && !empty($existingFlat[$keepKey])) {
                    $result[$label] = $existingFlat[$keepKey];
                }
            }
        }

        return empty($result) ? null : $result;
    }

    /**
     * Memvalidasi & membersihkan payload `gambar_opsi` (base64 Data URI) pada import Excel bulkStore.
     * Mengembalikan ['gambar_opsi' => ?array, 'errors' => string[]].
     */
    public static function validateAndCleanBulkGambarOpsi(
        mixed $rawGambarOpsi,
        string $jenisSoal,
        array $cleanOptions,
        int $rowNumber
    ): array {
        if (!in_array($jenisSoal, ['pilihan_ganda', 'pilihan_ganda_kompleks', 'menjodohkan'], true)) {
            return ['gambar_opsi' => null, 'errors' => []];
        }

        if (is_string($rawGambarOpsi)) {
            $decoded = json_decode($rawGambarOpsi, true);
            $rawGambarOpsi = is_array($decoded) ? $decoded : null;
        }

        if (!is_array($rawGambarOpsi) || empty($rawGambarOpsi)) {
            return ['gambar_opsi' => null, 'errors' => []];
        }

        $errors = [];

        $validateDataUri = function (mixed $val, string $labelContext) use (&$errors, $rowNumber): ?string {
            if (!is_string($val) || trim($val) === '') {
                return null;
            }
            $trimmed = trim($val);
            if (!preg_match('/^data:image\/(png|jpe?g|webp);base64,(.+)$/i', $trimmed, $matches)) {
                $errors[] = "Baris {$rowNumber}: Format gambar {$labelContext} harus JPG, JPEG, PNG, atau WEBP.";
                return null;
            }
            $binary = base64_decode($matches[2], true);
            if ($binary === false) {
                $errors[] = "Baris {$rowNumber}: Data gambar {$labelContext} tidak valid.";
                return null;
            }
            if (strlen($binary) > 2 * 1024 * 1024) {
                $errors[] = "Baris {$rowNumber}: Ukuran gambar {$labelContext} melebihi 2 MB.";
                return null;
            }
            return $trimmed;
        };

        if ($jenisSoal === 'menjodohkan') {
            $allowedKiri = array_values((array) ($cleanOptions['kiri'] ?? []));
            $allowedKanan = array_values((array) ($cleanOptions['kanan'] ?? []));

            $kiriClean = [];
            foreach ((array) ($rawGambarOpsi['kiri'] ?? []) as $k => $v) {
                $kTrim = trim((string) $k);
                if ($kTrim !== '' && in_array($kTrim, $allowedKiri, true)) {
                    $validUri = $validateDataUri($v, "pernyataan kiri '{$kTrim}'");
                    if ($validUri !== null) {
                        $kiriClean[$kTrim] = $validUri;
                    }
                }
            }

            $kananClean = [];
            foreach ((array) ($rawGambarOpsi['kanan'] ?? []) as $k => $v) {
                $kTrim = trim((string) $k);
                if ($kTrim !== '' && in_array($kTrim, $allowedKanan, true)) {
                    $validUri = $validateDataUri($v, "pilihan kanan '{$kTrim}'");
                    if ($validUri !== null) {
                        $kananClean[$kTrim] = $validUri;
                    }
                }
            }

            $result = (empty($kiriClean) && empty($kananClean))
                ? null
                : ['kiri' => $kiriClean, 'kanan' => $kananClean];

            return ['gambar_opsi' => $result, 'errors' => $errors];
        }

        // Pilihan Ganda & PG Kompleks
        $allowedOpsi = array_values(array_map(fn ($v) => trim((string) $v), $cleanOptions));
        $flatClean = [];

        foreach ($rawGambarOpsi as $k => $v) {
            $kTrim = trim((string) $k);
            if ($kTrim !== '' && in_array($kTrim, $allowedOpsi, true)) {
                $validUri = $validateDataUri($v, "opsi '{$kTrim}'");
                if ($validUri !== null) {
                    $flatClean[$kTrim] = $validUri;
                }
            }
        }

        return [
            'gambar_opsi' => empty($flatClean) ? null : $flatClean,
            'errors' => $errors,
        ];
    }

    public function getGambarSoalUrlAttribute(): ?string
    {
        if (empty($this->gambar_soal)) {
            return null;
        }
        $val = (string) $this->gambar_soal;
        if (str_starts_with($val, 'data:') || str_starts_with($val, 'http://') || str_starts_with($val, 'https://')) {
            return $val;
        }
        return asset('storage/' . ltrim($val, '/'));
    }

    public function getAudioSoalUrlAttribute(): ?string
    {
        if (empty($this->audio_soal)) {
            return null;
        }
        $val = (string) $this->audio_soal;
        if (str_starts_with($val, 'data:') || str_starts_with($val, 'http://') || str_starts_with($val, 'https://')) {
            return $val;
        }
        return asset('storage/' . ltrim($val, '/'));
    }

    public function pembuat(): BelongsTo
    {
        return $this->belongsTo(Pengguna::class, 'created_by', 'id_pengguna');
    }

    public function mataPelajaran(): BelongsTo
    {
        return $this->belongsTo(MataPelajaran::class, 'id_mapel', 'id_mapel');
    }

    public function detailSesiSoal(): HasMany
    {
        return $this->hasMany(DetailSesiSoal::class, 'id_soal', 'id_soal');
    }

    public function sesiAsesmen(): BelongsToMany
    {
        return $this->belongsToMany(
            SesiAsesmen::class,
            'detail_sesi_soal',
            'id_soal',
            'id_sesi',
            'id_soal',
            'id_sesi'
        )->withPivot(['id_detail', 'bobot_nilai']);
    }
}