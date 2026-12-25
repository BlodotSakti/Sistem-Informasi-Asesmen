<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\AksesSusulanCbt;
use App\Models\AnalisisDiagnostik;
use App\Models\Apresiasi;
use App\Models\BankSoal;
use App\Models\BeritaAcara;
use App\Models\CatatanPrivat;
use App\Models\JawabanSiswa;
use App\Models\KelasSiswa;
use App\Models\Kelas;
use App\Models\PenugasanPembelajaran;
use App\Models\PercobaanCbt;
use App\Models\SesiAsesmen;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Barryvdh\DomPDF\Facade\Pdf;

/**
 * Controller API Ruang Kerja Guru & Wali Kelas.
 * Menangani Bank Soal (termasuk paket soal, gambar/audio, import Excel), Jadwal CBT & distribusi paket,
 * otorisasi Mode Pantau (Read-Only) Wali Kelas, koreksi skor esai + validasi nilai (trigger ulang Gemini AI),
 * ekspor Soal PDF, Analitik Tren Nilai (Kelas Ini & Longitudinal X-XII), Berita Acara, dan Apresiasi.
 */
class GuruController extends Controller
{
    /**
     * Mengambil data awal workspace guru: daftar kelas (termasuk kelas wali), mapel ampuan,
     * penugasan mengajar, daftar siswa per kelas, dan koleksi bank soal milik guru.
     */
    public function workspaceData(Request $request): JsonResponse
    {
        $guruId = $request->user()->guru->id_guru;

        $assignments = PenugasanPembelajaran::query()
            ->with(['kelas', 'mataPelajaran'])
            ->where('id_guru', $guruId)
            ->where('is_aktif', true)
            ->orderByDesc('id_penugasan_pembelajaran')
            ->get();

        $waliKelas = Kelas::query()
            ->where('id_guru_wali', $guruId)
            ->get();

        $kelasOptions = collect();
        foreach ($waliKelas as $kelas) {
            $kelasOptions->push([
                'id_kelas' => $kelas->id_kelas,
                'nama_kelas' => $kelas->nama_kelas,
                'tahun_ajaran' => $kelas->tahun_ajaran,
                'is_wali_kelas' => true,
            ]);
        }
        foreach ($assignments as $item) {
            $kelasOptions->push([
                'id_kelas' => $item->id_kelas,
                'nama_kelas' => $item->kelas?->nama_kelas,
                'tahun_ajaran' => $item->tahun_ajaran,
                'is_wali_kelas' => false,
            ]);
        }

        $kelasOptions = $kelasOptions->unique('id_kelas')->values();
        $kelasIds = $kelasOptions->pluck('id_kelas');

        $activeClassStudents = KelasSiswa::query()
            ->with('siswa')
            ->whereIn('id_kelas', $kelasIds)
            ->where('is_aktif', true)
            ->orderBy('id_kelas')
            ->get();

        $studentsByClass = $activeClassStudents
            ->groupBy('id_kelas')
            ->map(fn(Collection $items): array => $items
                ->map(fn(KelasSiswa $item): array => [
                    'id_siswa' => $item->id_siswa,
                    'nama_lengkap' => $item->siswa?->nama_lengkap,
                    'nisn' => $item->siswa?->nisn,
                ])
                ->values()
                ->all())
            ->all();

        $bankSoal = BankSoal::query()
            ->with('mataPelajaran')
            ->where('created_by', $request->user()->id_pengguna)
            ->latest('id_soal')
            ->get();

        $beritaAcara = BeritaAcara::query()
            ->with(['kelas', 'mataPelajaran'])
            ->where('id_guru', $guruId)
            ->latest('tanggal')
            ->latest('id_berita_acara')
            ->limit(30)
            ->get();

        $tipeSoalOptions = SesiAsesmen::query()
            ->whereIn('id_kelas', $kelasIds)
            ->whereIn('id_mapel', $assignments->pluck('id_mapel'))
            ->whereNotNull('tipe_soal')
            ->distinct()
            ->pluck('tipe_soal');

        return response()->json([
            'teaching_assignments' => $assignments,
            'kelas_options' => $kelasOptions,
            'tipe_soal_options' => $tipeSoalOptions,
            'mapel_options' => $assignments
                ->map(fn(PenugasanPembelajaran $item): array => [
                    'id_mapel' => $item->id_mapel,
                    'nama_mapel' => $item->mataPelajaran?->nama_mapel,
                    'nama_lengkap' => $item->mataPelajaran?->nama_lengkap,
                    'tingkat' => $item->mataPelajaran?->tingkat,
                ])
                ->unique('id_mapel')
                ->values(),
            'students_by_class' => $studentsByClass,
            'bank_soal' => $bankSoal,
            'berita_acara' => $beritaAcara,
        ]);
    }

    /**
     * Mengambil daftar bank soal yang dibuat oleh guru yang sedang login.
     */
    public function bankSoalIndex(Request $request): JsonResponse
    {
        $penggunaId = $request->user()->id_pengguna;

        return response()->json(
            BankSoal::query()
                ->with('mataPelajaran')
                ->where('created_by', $penggunaId)
                ->latest('id_soal')
                ->paginate(15)
        );
    }

    /**
     * Menyimpan butir soal baru ke bank_soal (PG, PG Kompleks, Esai + konfigurasi AI,
     * paket soal, serta media gambar/audio Base64).
     */
    public function bankSoalStore(Request $request): JsonResponse
    {
        $validator = validator($request->all(), array_merge([
            'id_mapel' => ['required', 'integer', 'exists:mata_pelajaran,id_mapel'],
            'isi_soal' => ['required', 'string'],
            'jenis_soal' => ['required', 'in:pilihan_ganda,esai,pilihan_ganda_kompleks,benar_salah,menjodohkan'],
            'kunci_jawaban' => ['nullable'],
            'use_ai_grading' => ['nullable'],
            'use_lemmatization' => ['nullable'],
            'topik_materi' => ['required', 'string', 'max:255'],
            'paket_soal' => ['nullable', 'string', 'max:100'],
            'level_kognitif' => ['required', 'in:C1,C2,C3,C4,C5,C6'],
            'opsi_jawaban' => ['nullable'],
            'gambar_soal' => ['nullable', 'image', 'mimes:jpeg,png,jpg,webp', 'max:2048'],
            'audio_soal' => ['nullable', 'file', 'mimes:mp3,wav,m4a,ogg,aac,webm,mp4,mpeg', 'max:10240'],
            'batas_putar_audio' => ['nullable', 'integer', 'min:0', 'max:20'],
            'keywords' => ['nullable', 'array'],
            'keywords.*' => ['string'],
            'rule_weight' => ['nullable', 'numeric', 'min:0', 'max:1'],
            'lsa_weight' => ['nullable', 'numeric', 'min:0', 'max:1'],
            'math_steps' => ['nullable', 'array'],
            'math_steps.*' => ['string'],
            'math_weight' => ['nullable', 'numeric', 'min:0', 'max:1'],
            'tgate' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'required_keywords_count' => ['nullable', 'integer', 'min:1'],
        ], BankSoal::optionImageValidationRules()), array_merge([
            'gambar_soal.max' => 'Ukuran berkas gambar pendukung tidak boleh melebihi 2 MB.',
            'gambar_soal.mimes' => 'Format berkas gambar harus berupa JPG, JPEG, PNG, atau WEBP.',
            'gambar_soal.image' => 'Berkas gambar pendukung harus berupa gambar yang valid.',
            'audio_soal.max' => 'Ukuran berkas audio pendukung tidak boleh melebihi 10 MB.',
            'audio_soal.mimes' => 'Format berkas audio harus berupa MP3, WAV, M4A, OGG, atau AAC.',
        ], BankSoal::optionImageValidationMessages()));

        $validator->after(function ($validator) use ($request): void {
            $jenisSoal = $request->input('jenis_soal');

            if ($jenisSoal === 'pilihan_ganda') {
                $opsi = collect((array) $request->input('opsi_jawaban', []))
                    ->map(fn($item) => trim((string) $item))
                    ->filter()
                    ->values();
                if ($opsi->count() < 2) {
                    $validator->errors()->add('opsi_jawaban', 'Minimal dua opsi jawaban diperlukan untuk soal pilihan ganda.');
                }

                if ($opsi->count() > 0 && !$opsi->contains(trim((string) $request->input('kunci_jawaban')))) {
                    $validator->errors()->add('kunci_jawaban', 'Kunci jawaban harus sesuai salah satu opsi pilihan ganda.');
                }
            } elseif ($jenisSoal === 'pilihan_ganda_kompleks') {
                $opsi = collect((array) $request->input('opsi_jawaban', []))
                    ->map(fn($item) => trim((string) $item))
                    ->filter()
                    ->values();
                if ($opsi->count() < 2) {
                    $validator->errors()->add('opsi_jawaban', 'Minimal dua opsi jawaban diperlukan untuk soal pilihan ganda kompleks.');
                }

                $kunciArr = $request->input('kunci_jawaban');
                if (!is_array($kunciArr) || count($kunciArr) === 0) {
                    $validator->errors()->add('kunci_jawaban', 'Minimal satu kunci jawaban diperlukan.');
                } else {
                    foreach ($kunciArr as $k) {
                        if (!$opsi->contains(trim((string) $k))) {
                            $validator->errors()->add('kunci_jawaban', 'Semua kunci jawaban harus terdapat pada opsi jawaban.');
                            break;
                        }
                    }
                }
            } elseif ($jenisSoal === 'benar_salah') {
                if (BankSoal::normalizeBenarSalahValue($request->input('kunci_jawaban')) === null) {
                    $validator->errors()->add('kunci_jawaban', 'Kunci jawaban soal Benar/Salah harus bernilai Benar atau Salah.');
                }
            } elseif ($jenisSoal === 'menjodohkan') {
                $parsed = BankSoal::normalizeMenjodohkanPayload($request->input('opsi_jawaban'), $request->input('kunci_jawaban'));
                foreach ($parsed['errors'] as $err) {
                    $validator->errors()->add('opsi_jawaban', $err);
                }
            } elseif ($jenisSoal === 'esai') {
                $useAiGrading = BankSoal::parseUseAiGrading($request->input('use_ai_grading', true));
                if ($useAiGrading && trim((string) $request->input('kunci_jawaban', '')) === '') {
                    $validator->errors()->add('kunci_jawaban', 'Kunci jawaban wajib diisi ketika penilaian AI aktif.');
                }
            }
        });

        $data = $validator->validate();

        if ($request->hasFile('gambar_soal')) {
            $data['gambar_soal'] = BankSoal::fileToDataUri($request->file('gambar_soal'));
        }

        if ($request->hasFile('audio_soal')) {
            $data['audio_soal'] = BankSoal::fileToDataUri($request->file('audio_soal'));
        }
        $data['batas_putar_audio'] = !empty($data['batas_putar_audio']) && (int) $data['batas_putar_audio'] > 0 ? (int) $data['batas_putar_audio'] : null;

        $guruId = $request->user()->guru->id_guru;
        $this->ensureGuruMengampuMapel($guruId, (int) $data['id_mapel']);

        if ($data['jenis_soal'] === 'esai') {
            $cleanOptions = [];
            $data['use_ai_grading'] = BankSoal::parseUseAiGrading($request->input('use_ai_grading', true));
            $data['use_lemmatization'] = BankSoal::parseUseLemmatization($request->input('use_lemmatization', true));
            $data['kunci_jawaban'] = trim((string) ($data['kunci_jawaban'] ?? ''));
            $data['keywords'] = array_values(array_filter(array_map('trim', $data['keywords'] ?? [])));
            $data['rule_weight'] = $data['rule_weight'] ?? 0.50;
            $data['lsa_weight'] = $data['lsa_weight'] ?? 0.50;
            $data['math_steps'] = array_values(array_filter(array_map('trim', $data['math_steps'] ?? [])));
            $data['math_weight'] = $data['math_weight'] ?? 0.00;
            $data['tgate'] = $data['tgate'] ?? 0.00;
            $data['required_keywords_count'] = !empty($data['required_keywords_count']) ? (int) $data['required_keywords_count'] : null;
        } elseif ($data['jenis_soal'] === 'pilihan_ganda_kompleks') {
            $data['use_ai_grading'] = true;
            $data['use_lemmatization'] = true;
            $cleanOptions = collect((array) ($data['opsi_jawaban'] ?? []))
                ->map(fn($item) => trim((string) $item))
                ->filter()
                ->values()
                ->all();
            $data['kunci_jawaban'] = json_encode(array_values(array_filter(array_map('trim', (array) $data['kunci_jawaban']))));
        } elseif ($data['jenis_soal'] === 'benar_salah') {
            $data['use_ai_grading'] = true;
            $data['use_lemmatization'] = true;
            $cleanOptions = ['Benar', 'Salah'];
            $data['kunci_jawaban'] = BankSoal::normalizeBenarSalahValue($data['kunci_jawaban']);
        } elseif ($data['jenis_soal'] === 'menjodohkan') {
            $data['use_ai_grading'] = true;
            $data['use_lemmatization'] = true;
            $parsed = BankSoal::normalizeMenjodohkanPayload($data['opsi_jawaban'] ?? [], $data['kunci_jawaban'] ?? []);
            $cleanOptions = $parsed['opsi'];
            $data['kunci_jawaban'] = json_encode($parsed['kunci'], JSON_UNESCAPED_UNICODE);
        } else {
            $data['use_ai_grading'] = true;
            $data['use_lemmatization'] = true;
            $cleanOptions = collect((array) ($data['opsi_jawaban'] ?? []))
                ->map(fn($item) => trim((string) $item))
                ->filter()
                ->values()
                ->all();
            $data['kunci_jawaban'] = trim((string) $data['kunci_jawaban']);
        }

        $data['created_by'] = $request->user()->id_pengguna;
        $data['opsi_jawaban'] = $cleanOptions;
        $data['gambar_opsi'] = BankSoal::resolveGambarOpsiFromRequest($request, $data['jenis_soal'], $cleanOptions, null);
        $data['paket_soal'] = isset($data['paket_soal']) && trim((string) $data['paket_soal']) !== '' ? trim((string) $data['paket_soal']) : null;

        return response()->json(BankSoal::create($data), 201);
    }

    /**
     * Memperbarui butir soal yang sudah ada di bank_soal milik guru.
     */
    public function bankSoalUpdate(Request $request, int $id_soal): JsonResponse
    {
        $penggunaId = $request->user()->id_pengguna;
        $guruId = $request->user()->guru->id_guru;
        $bankSoal = BankSoal::query()->where('created_by', $penggunaId)->findOrFail($id_soal);

        $validator = validator($request->all(), array_merge([
            'id_mapel' => ['required', 'integer', 'exists:mata_pelajaran,id_mapel'],
            'isi_soal' => ['required', 'string'],
            'jenis_soal' => ['required', 'in:pilihan_ganda,esai,pilihan_ganda_kompleks,benar_salah,menjodohkan'],
            'kunci_jawaban' => ['nullable'],
            'use_ai_grading' => ['nullable'],
            'use_lemmatization' => ['nullable'],
            'topik_materi' => ['required', 'string', 'max:255'],
            'paket_soal' => ['nullable', 'string', 'max:100'],
            'level_kognitif' => ['required', 'in:C1,C2,C3,C4,C5,C6'],
            'opsi_jawaban' => ['nullable'],
            'gambar_soal' => ['nullable', 'image', 'mimes:jpeg,png,jpg,webp', 'max:2048'],
            'audio_soal' => ['nullable', 'file', 'mimes:mp3,wav,m4a,ogg,aac,webm,mp4,mpeg', 'max:10240'],
            'batas_putar_audio' => ['nullable', 'integer', 'min:0', 'max:20'],
            'keywords' => ['nullable', 'array'],
            'keywords.*' => ['string'],
            'rule_weight' => ['nullable', 'numeric', 'min:0', 'max:1'],
            'lsa_weight' => ['nullable', 'numeric', 'min:0', 'max:1'],
            'math_steps' => ['nullable', 'array'],
            'math_steps.*' => ['string'],
            'math_weight' => ['nullable', 'numeric', 'min:0', 'max:1'],
            'tgate' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'required_keywords_count' => ['nullable', 'integer', 'min:1'],
        ], BankSoal::optionImageValidationRules()), array_merge([
            'gambar_soal.max' => 'Ukuran berkas gambar pendukung tidak boleh melebihi 2 MB.',
            'gambar_soal.mimes' => 'Format berkas gambar harus berupa JPG, JPEG, PNG, atau WEBP.',
            'gambar_soal.image' => 'Berkas gambar pendukung harus berupa gambar yang valid.',
            'audio_soal.max' => 'Ukuran berkas audio pendukung tidak boleh melebihi 10 MB.',
            'audio_soal.mimes' => 'Format berkas audio harus berupa MP3, WAV, M4A, OGG, atau AAC.',
        ], BankSoal::optionImageValidationMessages()));

        $validator->after(function ($validator) use ($request): void {
            $jenisSoal = $request->input('jenis_soal');

            if ($jenisSoal === 'pilihan_ganda') {
                $opsi = collect((array) $request->input('opsi_jawaban', []))
                    ->map(fn($item) => trim((string) $item))
                    ->filter()
                    ->values();
                if ($opsi->count() < 2) {
                    $validator->errors()->add('opsi_jawaban', 'Minimal dua opsi jawaban diperlukan untuk soal pilihan ganda.');
                }
                if ($opsi->count() > 0 && !$opsi->contains(trim((string) $request->input('kunci_jawaban')))) {
                    $validator->errors()->add('kunci_jawaban', 'Kunci jawaban harus sesuai salah satu opsi pilihan ganda.');
                }
            } elseif ($jenisSoal === 'pilihan_ganda_kompleks') {
                $opsi = collect((array) $request->input('opsi_jawaban', []))
                    ->map(fn($item) => trim((string) $item))
                    ->filter()
                    ->values();
                if ($opsi->count() < 2) {
                    $validator->errors()->add('opsi_jawaban', 'Minimal dua opsi jawaban diperlukan untuk soal pilihan ganda kompleks.');
                }

                $kunciArr = $request->input('kunci_jawaban');
                if (!is_array($kunciArr) || count($kunciArr) === 0) {
                    $validator->errors()->add('kunci_jawaban', 'Minimal satu kunci jawaban diperlukan.');
                } else {
                    foreach ($kunciArr as $k) {
                        if (!$opsi->contains(trim((string) $k))) {
                            $validator->errors()->add('kunci_jawaban', 'Semua kunci jawaban harus terdapat pada opsi jawaban.');
                            break;
                        }
                    }
                }
            } elseif ($jenisSoal === 'benar_salah') {
                if (BankSoal::normalizeBenarSalahValue($request->input('kunci_jawaban')) === null) {
                    $validator->errors()->add('kunci_jawaban', 'Kunci jawaban soal Benar/Salah harus bernilai Benar atau Salah.');
                }
            } elseif ($jenisSoal === 'menjodohkan') {
                $parsed = BankSoal::normalizeMenjodohkanPayload($request->input('opsi_jawaban'), $request->input('kunci_jawaban'));
                foreach ($parsed['errors'] as $err) {
                    $validator->errors()->add('opsi_jawaban', $err);
                }
            } elseif ($jenisSoal === 'esai') {
                $useAiGrading = BankSoal::parseUseAiGrading($request->input('use_ai_grading', true));
                if ($useAiGrading && trim((string) $request->input('kunci_jawaban', '')) === '') {
                    $validator->errors()->add('kunci_jawaban', 'Kunci jawaban wajib diisi ketika penilaian AI aktif.');
                }
            }
        });

        $data = $validator->validate();

        if ($request->hasFile('gambar_soal')) {
            if ($bankSoal->gambar_soal && !str_starts_with($bankSoal->gambar_soal, 'data:')) {
                \Illuminate\Support\Facades\Storage::disk('public')->delete($bankSoal->gambar_soal);
            }
            $data['gambar_soal'] = BankSoal::fileToDataUri($request->file('gambar_soal'));
        } elseif ($request->input('hapus_gambar') === 'true') {
            if ($bankSoal->gambar_soal && !str_starts_with($bankSoal->gambar_soal, 'data:')) {
                \Illuminate\Support\Facades\Storage::disk('public')->delete($bankSoal->gambar_soal);
            }
            $data['gambar_soal'] = null;
        } else {
            unset($data['gambar_soal']);
        }

        if ($request->hasFile('audio_soal')) {
            if ($bankSoal->audio_soal && !str_starts_with($bankSoal->audio_soal, 'data:')) {
                \Illuminate\Support\Facades\Storage::disk('public')->delete($bankSoal->audio_soal);
            }
            $data['audio_soal'] = BankSoal::fileToDataUri($request->file('audio_soal'));
        } elseif ($request->input('hapus_audio') === 'true') {
            if ($bankSoal->audio_soal && !str_starts_with($bankSoal->audio_soal, 'data:')) {
                \Illuminate\Support\Facades\Storage::disk('public')->delete($bankSoal->audio_soal);
            }
            $data['audio_soal'] = null;
            $data['batas_putar_audio'] = null;
        } else {
            unset($data['audio_soal']);
        }

        if (array_key_exists('batas_putar_audio', $data) && ($data['audio_soal'] ?? $bankSoal->audio_soal)) {
            $data['batas_putar_audio'] = !empty($data['batas_putar_audio']) && (int) $data['batas_putar_audio'] > 0 ? (int) $data['batas_putar_audio'] : null;
        }
        $this->ensureGuruMengampuMapel($guruId, (int) $data['id_mapel']);

        if ($data['jenis_soal'] === 'esai') {
            $cleanOptions = [];
            $data['use_ai_grading'] = BankSoal::parseUseAiGrading($request->input('use_ai_grading', true));
            $data['use_lemmatization'] = $request->has('use_lemmatization')
                ? BankSoal::parseUseLemmatization($request->input('use_lemmatization'))
                : (bool) ($bankSoal->use_lemmatization ?? true);
            $data['kunci_jawaban'] = trim((string) ($data['kunci_jawaban'] ?? ''));
            $data['keywords'] = array_values(array_filter(array_map('trim', $data['keywords'] ?? [])));
            $data['rule_weight'] = $data['rule_weight'] ?? 0.50;
            $data['lsa_weight'] = $data['lsa_weight'] ?? 0.50;
            $data['math_steps'] = array_values(array_filter(array_map('trim', $data['math_steps'] ?? [])));
            $data['math_weight'] = $data['math_weight'] ?? 0.00;
            $data['tgate'] = $data['tgate'] ?? 0.00;
            $data['required_keywords_count'] = !empty($data['required_keywords_count']) ? (int) $data['required_keywords_count'] : null;
        } elseif ($data['jenis_soal'] === 'pilihan_ganda_kompleks') {
            $data['use_ai_grading'] = true;
            $data['use_lemmatization'] = true;
            $cleanOptions = collect((array) ($data['opsi_jawaban'] ?? []))
                ->map(fn($item) => trim((string) $item))
                ->filter()
                ->values()
                ->all();
            $data['kunci_jawaban'] = json_encode(array_values(array_filter(array_map('trim', (array) $data['kunci_jawaban']))));
        } elseif ($data['jenis_soal'] === 'benar_salah') {
            $data['use_ai_grading'] = true;
            $data['use_lemmatization'] = true;
            $cleanOptions = ['Benar', 'Salah'];
            $data['kunci_jawaban'] = BankSoal::normalizeBenarSalahValue($data['kunci_jawaban']);
        } elseif ($data['jenis_soal'] === 'menjodohkan') {
            $data['use_ai_grading'] = true;
            $data['use_lemmatization'] = true;
            $parsed = BankSoal::normalizeMenjodohkanPayload($data['opsi_jawaban'] ?? [], $data['kunci_jawaban'] ?? []);
            $cleanOptions = $parsed['opsi'];
            $data['kunci_jawaban'] = json_encode($parsed['kunci'], JSON_UNESCAPED_UNICODE);
        } else {
            $data['use_ai_grading'] = true;
            $data['use_lemmatization'] = true;
            $cleanOptions = collect((array) ($data['opsi_jawaban'] ?? []))
                ->map(fn($item) => trim((string) $item))
                ->filter()
                ->values()
                ->all();
            $data['kunci_jawaban'] = trim((string) $data['kunci_jawaban']);
        }

        $data['opsi_jawaban'] = $cleanOptions;
        $data['gambar_opsi'] = BankSoal::resolveGambarOpsiFromRequest(
            $request,
            $data['jenis_soal'],
            $cleanOptions,
            is_array($bankSoal->gambar_opsi) ? $bankSoal->gambar_opsi : null
        );
        $data['paket_soal'] = isset($data['paket_soal']) && trim((string) $data['paket_soal']) !== '' ? trim((string) $data['paket_soal']) : null;
        $bankSoal->update($data);

        return response()->json($bankSoal->fresh());
    }

    /**
     * Menghapus butir soal dari bank_soal milik guru.
     */
    public function bankSoalDestroy(Request $request, int $id_soal): JsonResponse
    {
        $penggunaId = $request->user()->id_pengguna;
        $bankSoal = BankSoal::query()->where('created_by', $penggunaId)->findOrFail($id_soal);

        try {
            $gambar_soal = $bankSoal->gambar_soal;
            $audio_soal = $bankSoal->audio_soal;
            $bankSoal->delete();
            if ($gambar_soal && !str_starts_with($gambar_soal, 'data:')) {
                \Illuminate\Support\Facades\Storage::disk('public')->delete($gambar_soal);
            }
            if ($audio_soal && !str_starts_with($audio_soal, 'data:')) {
                \Illuminate\Support\Facades\Storage::disk('public')->delete($audio_soal);
            }
            return response()->json(['message' => 'Soal berhasil dihapus.']);
        } catch (\Illuminate\Database\QueryException $e) {
            if ($e->getCode() === '23000') {
                return response()->json(['message' => 'Soal tidak dapat dihapus karena sudah digunakan dalam Jadwal CBT aktif/riwayat ujian siswa.'], 400);
            }
            throw $e;
        }
    }

    /**
     * Mengambil seluruh soal bersama (shared pool: buatan Admin & Guru) untuk 1 mata pelajaran
     * saat guru memilih soal pada modal Buat/Edit Jadwal CBT.
     */
    public function bankSoalShared(Request $request, int $id_mapel): JsonResponse
    {
        $guruId = $request->user()->guru->id_guru;
        $this->ensureGuruMengampuMapel($guruId, $id_mapel);

        return response()->json(
            BankSoal::query()
                ->with(['mataPelajaran', 'pembuat'])
                ->where('id_mapel', $id_mapel)
                ->latest('id_soal')
                ->get()
        );
    }

    /**
     * Mengimpor banyak soal sekaligus dari hasil baca file Excel di frontend ke bank_soal.
     */
    public function bankSoalBulkStore(Request $request): JsonResponse
    {
        $data = $request->validate([
            'id_mapel' => ['required', 'integer', 'exists:mata_pelajaran,id_mapel'],
            'soal' => ['required', 'array'],
            'soal.*.isi_soal' => ['required', 'string'],
            'soal.*.jenis_soal' => ['required', 'in:pilihan_ganda,esai,pilihan_ganda_kompleks,benar_salah,menjodohkan'],
            'soal.*.kunci_jawaban' => ['nullable'],
            'soal.*.use_ai_grading' => ['nullable'],
            'soal.*.use_lemmatization' => ['nullable'],
            'soal.*.topik_materi' => ['required', 'string', 'max:255'],
            'soal.*.paket_soal' => ['nullable', 'string', 'max:100'],
            'soal.*.level_kognitif' => ['required', 'in:C1,C2,C3,C4,C5,C6'],
            'soal.*.opsi_jawaban' => ['nullable'],
            'soal.*.gambar_opsi' => ['nullable', 'array'],
            'soal.*.keywords' => ['nullable', 'array'],
            'soal.*.rule_weight' => ['nullable', 'numeric'],
            'soal.*.lsa_weight' => ['nullable', 'numeric'],
            'soal.*.math_steps' => ['nullable', 'array'],
            'soal.*.math_weight' => ['nullable', 'numeric'],
            'soal.*.tgate' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'soal.*.required_keywords_count' => ['nullable', 'integer', 'min:1'],
            'soal.*.gambar_soal_base64' => ['nullable', 'string'],
        ]);

        $guruId = $request->user()->guru->id_guru;
        $this->ensureGuruMengampuMapel($guruId, (int) $data['id_mapel']);
        $penggunaId = $request->user()->id_pengguna;

        $created = [];
        $errors = [];

        foreach ($data['soal'] as $index => $soal) {
            $soal['created_by'] = $penggunaId;
            $soal['id_mapel'] = $data['id_mapel'];

            if (!empty($soal['gambar_soal_base64'])) {
                if (preg_match('/^data:image\/(png|jpe?g|webp);base64,(.+)$/i', $soal['gambar_soal_base64'], $matches)) {
                    $binary = base64_decode($matches[2], true);
                    if ($binary === false) {
                        $errors[] = "Baris " . ($index + 2) . ": Data gambar pendukung tidak valid.";
                    } elseif (strlen($binary) > 2 * 1024 * 1024) {
                        $errors[] = "Baris " . ($index + 2) . ": Ukuran gambar pendukung melebihi 2 MB.";
                    } else {
                        $soal['gambar_soal'] = $soal['gambar_soal_base64'];
                    }
                } else {
                    $errors[] = "Baris " . ($index + 2) . ": Format gambar pendukung harus JPG, JPEG, PNG, atau WEBP.";
                }
            }
            unset($soal['gambar_soal_base64']);

            $rawGambarOpsi = $soal['gambar_opsi'] ?? null;
            $soal['gambar_opsi'] = null;

            if ($soal['jenis_soal'] === 'esai') {
                $soal['opsi_jawaban'] = [];
                $soal['use_ai_grading'] = BankSoal::parseUseAiGrading($soal['use_ai_grading'] ?? true);
                $soal['use_lemmatization'] = BankSoal::parseUseLemmatization($soal['use_lemmatization'] ?? true);
                $soal['kunci_jawaban'] = trim((string) ($soal['kunci_jawaban'] ?? ''));
                if ($soal['use_ai_grading'] && $soal['kunci_jawaban'] === '') {
                    $errors[] = "Baris " . ($index + 2) . ": Kunci jawaban wajib diisi untuk soal Esai dengan penilaian AI aktif.";
                }
            } elseif ($soal['jenis_soal'] === 'benar_salah') {
                $soal['use_ai_grading'] = true;
                $soal['use_lemmatization'] = true;
                $normalizedBs = BankSoal::normalizeBenarSalahValue($soal['kunci_jawaban']);
                if ($normalizedBs === null) {
                    $errors[] = "Baris " . ($index + 2) . ": Kunci soal Benar/Salah harus 'Benar' atau 'Salah'.";
                } else {
                    $soal['opsi_jawaban'] = ['Benar', 'Salah'];
                    $soal['kunci_jawaban'] = $normalizedBs;
                }
            } elseif ($soal['jenis_soal'] === 'menjodohkan') {
                $soal['use_ai_grading'] = true;
                $soal['use_lemmatization'] = true;
                $parsed = BankSoal::normalizeMenjodohkanPayload($soal['opsi_jawaban'] ?? [], $soal['kunci_jawaban'] ?? []);
                if (!empty($parsed['errors'])) {
                    foreach ($parsed['errors'] as $err) {
                        $errors[] = "Baris " . ($index + 2) . ": " . $err;
                    }
                } else {
                    $soal['opsi_jawaban'] = $parsed['opsi'];
                    $soal['kunci_jawaban'] = json_encode($parsed['kunci'], JSON_UNESCAPED_UNICODE);
                    $validatedImg = BankSoal::validateAndCleanBulkGambarOpsi($rawGambarOpsi, 'menjodohkan', $parsed['opsi'], $index + 2);
                    $soal['gambar_opsi'] = $validatedImg['gambar_opsi'];
                    $errors = array_merge($errors, $validatedImg['errors']);
                }
            } else {
                $soal['use_ai_grading'] = true;
                $soal['use_lemmatization'] = true;
                $opsiJawaban = collect((array) ($soal['opsi_jawaban'] ?? []))->map(fn($val) => trim((string) $val));

                if ($soal['jenis_soal'] === 'pilihan_ganda_kompleks') {
                    $kunciArr = is_string($soal['kunci_jawaban'])
                        ? array_values(array_filter(array_map('trim', explode(',', $soal['kunci_jawaban']))))
                        : (array) $soal['kunci_jawaban'];

                    // Validate each kunci exists in opsi
                    foreach ($kunciArr as $k) {
                        if (!$opsiJawaban->contains(trim((string) $k))) {
                            $errors[] = "Baris " . ($index + 2) . ": Kunci '" . $k . "' tak ada di opsi.";
                        }
                    }
                    $soal['kunci_jawaban'] = json_encode($kunciArr);
                } else {
                    $kunci = trim((string) $soal['kunci_jawaban']);
                    if (!$opsiJawaban->contains($kunci)) {
                        $errors[] = "Baris " . ($index + 2) . ": Kunci '" . $kunci . "' tak ada di opsi.";
                    }
                    $soal['kunci_jawaban'] = $kunci;
                }

                $validatedImg = BankSoal::validateAndCleanBulkGambarOpsi($rawGambarOpsi, $soal['jenis_soal'], $opsiJawaban->all(), $index + 2);
                $soal['gambar_opsi'] = $validatedImg['gambar_opsi'];
                $errors = array_merge($errors, $validatedImg['errors']);
            }
            
            $isEsaiWithoutWeights = ($soal['jenis_soal'] ?? '') === 'esai'
                && !isset($soal['rule_weight'])
                && !isset($soal['lsa_weight'])
                && !isset($soal['math_weight']);
            $soal['rule_weight'] = $soal['rule_weight'] ?? ($isEsaiWithoutWeights ? 0.50 : 0);
            $soal['lsa_weight'] = $soal['lsa_weight'] ?? ($isEsaiWithoutWeights ? 0.50 : 0);
            $soal['math_steps'] = $soal['math_steps'] ?? null;
            $soal['math_weight'] = $soal['math_weight'] ?? 0;
            $soal['tgate'] = $soal['tgate'] ?? 0;
            $soal['required_keywords_count'] = !empty($soal['required_keywords_count']) ? (int) $soal['required_keywords_count'] : null;
            $soal['paket_soal'] = isset($soal['paket_soal']) && trim((string) $soal['paket_soal']) !== '' ? trim((string) $soal['paket_soal']) : null;

            $created[] = $soal;
        }

        if (!empty($errors)) {
            $errorMsg = "Gagal Import! Kunci jawaban tidak cocok dengan opsi:\n" . implode("\n", array_slice($errors, 0, 5));
            if (count($errors) > 5) {
                $errorMsg .= "\n... dan " . (count($errors) - 5) . " baris lainnya.";
            }
            return response()->json([
                'message' => $errorMsg,
                'errors' => $errors
            ], 422);
        }

        $inserted = [];
        foreach ($created as $soal) {
            $inserted[] = BankSoal::create($soal);
        }

        return response()->json(['message' => count($inserted) . ' soal berhasil diimport.', 'data' => $inserted], 201);
    }

    /**
     * Mengambil detail lengkap satu sesi CBT (statistik kelas, progres & rincian jawaban siswa,
     * pengelompokan paket soal, serta flag otorisasi can_manage vs is_wali_readonly).
     */
    public function sesiAsesmenDetail(Request $request, int $id_sesi): JsonResponse
    {
        $guruId = $request->user()->guru->id_guru;

        $sesi = SesiAsesmen::query()
            ->with(['kelas', 'mataPelajaran', 'detailSesiSoal.bankSoal'])
            ->findOrFail($id_sesi);

        // Pastikan guru adalah pengampu kelas+mapel ATAU wali kelas dari sesi ini
        $canView = SesiAsesmen::query()
            ->where('id_sesi', $id_sesi)
            ->where(function ($q) use ($guruId) {
                $this->scopeGuruSesiAsesmen($q, $guruId);
            })
            ->exists();

        if (!$canView) {
            return response()->json([
                'message' => 'Anda tidak memiliki akses untuk melihat detail sesi asesmen ini.',
            ], 403);
        }

        $canManage = $this->isGuruMengampuKelasDanMapel($guruId, (int) $sesi->id_kelas, (int) $sesi->id_mapel);

        // Get all students in this class
        $siswaAssignments = KelasSiswa::query()
            ->where('id_kelas', $sesi->id_kelas)
            ->where('is_aktif', true)
            ->with('siswa')
            ->get();

        $detailIds = $sesi->detailSesiSoal->pluck('id_detail');

        // Get all answers for this session from all students
        $allJawaban = JawabanSiswa::whereIn('id_detail', $detailIds)
            ->get()
            ->groupBy('id_siswa');

        $allAnalisis = AnalisisDiagnostik::where('id_sesi', $id_sesi)
            ->get()
            ->keyBy('id_siswa');

        // Urutkan di PHP (bukan ORDER BY MySQL) agar tidak memicu "Out of sort memory"
        // pada server DB dengan sort_buffer kecil (mis. Aiven) karena kolom JSON data_jawaban besar.
        $allPercobaan = PercobaanCbt::where('id_sesi', $id_sesi)
            ->get()
            ->sortBy('percobaan_ke')
            ->values()
            ->groupBy('id_siswa');

        $allAksesSusulan = AksesSusulanCbt::where('id_sesi', $id_sesi)
            ->get()
            ->keyBy('id_siswa');

        // Build soal list with correct answers
        $soalList = $sesi->detailSesiSoal->map(function ($detail) {
            $bs = $detail->bankSoal;
            return [
                'id_detail' => $detail->id_detail,
                'id_soal' => $detail->id_soal,
                'isi_soal' => $bs->isi_soal,
                'jenis_soal' => $bs->jenis_soal,
                'opsi_jawaban' => $bs->opsi_jawaban,
                'gambar_opsi' => $bs->gambar_opsi,
                'kunci_jawaban' => $bs->kunci_jawaban,
                'use_ai_grading' => $bs->jenis_soal === 'esai' ? !$bs->isManualEssayGrading() : true,
                'use_lemmatization' => (bool) ($bs->use_lemmatization ?? true),
                'keywords' => $bs->keywords,
                'level_kognitif' => $bs->level_kognitif,
                'paket_soal' => $bs->paket_soal,
                'bobot_nilai' => $detail->bobot_nilai,
                'gambar_soal' => $bs->gambar_soal,
                'gambar_soal_url' => $bs->gambar_soal_url,
                'audio_soal' => $bs->audio_soal,
                'audio_soal_url' => $bs->audio_soal_url,
                'batas_putar_audio' => $bs->batas_putar_audio,
            ];
        })->values();

        // Build student results
        $totalBobot = $sesi->effectiveTotalBobot();
        $siswaResults = [];
        $skorSemua = [];
        $lockedStudentIds = \App\Models\LogPelanggaranCbt::where('id_sesi', $id_sesi)
            ->where('is_resolved', false)
            ->pluck('id_siswa')
            ->toArray();

        foreach ($siswaAssignments as $assignment) {
            $siswa = $assignment->siswa;
            if (!$siswa)
                continue;

            $jawabanSiswa = $allJawaban->get($siswa->id_siswa, collect());
            $sudahMengerjakan = $jawabanSiswa->isNotEmpty();
            $totalSkor = $jawabanSiswa->sum('skor_diperoleh');
            $jumlahBenar = $jawabanSiswa->where('is_correct', true)->count();

            $percobaanList = $allPercobaan->get($siswa->id_siswa, collect());
            $highestPercobaan = null;
            if ($percobaanList->isNotEmpty()) {
                $sudahMengerjakan = true;
                $highestPercobaan = PercobaanCbt::selectEffectiveAttempt($percobaanList, $sesi->normalizedMetodePenilaian());

                $totalSkor = (float) $highestPercobaan->total_skor;
                $jumlahBenar = $highestPercobaan->jumlah_benar;
            }

            $resolvedSiswa = $sesi->resolveSoalForSiswa(
                $siswa->id_siswa,
                $highestPercobaan ? max(0, ((int) $highestPercobaan->percobaan_ke) - 1) : 0
            );
            $jumlahSoalSiswa = $highestPercobaan ? (int) $highestPercobaan->jumlah_soal : $resolvedSiswa['details']->count();
            $totalBobotSiswa = $highestPercobaan ? (float) $highestPercobaan->total_bobot : $resolvedSiswa['total_bobot'];
            $paketAktifSiswa = $resolvedSiswa['paket_aktif'];

            $riwayatPercobaan = $percobaanList->map(function ($p) {
                return [
                    'id_percobaan' => $p->id_percobaan,
                    'percobaan_ke' => $p->percobaan_ke,
                    'total_skor' => (float) $p->total_skor,
                    'total_bobot' => (float) $p->total_bobot,
                    'jumlah_soal' => $p->jumlah_soal,
                    'jumlah_benar' => $p->jumlah_benar,
                    'jumlah_salah' => $p->jumlah_salah,
                    'data_jawaban' => $p->data_jawaban,
                    'tanggal' => $p->created_at?->format('Y-m-d H:i:s'),
                ];
            })->values();

            $jumlahPercobaan = $riwayatPercobaan->count();
            if ($jumlahPercobaan === 0 && $sudahMengerjakan) {
                $jumlahPercobaan = 1;
            }

            $detailJawaban = null;
            $jawabanTerpakai = null;
            if ($sudahMengerjakan) {
                $skorSemua[] = (float) $totalSkor;
                $jawabanByDetail = $jawabanSiswa->keyBy('id_detail');
                $detailJawaban = $sesi->detailSesiSoal->map(function ($detail) use ($jawabanByDetail) {
                    $jawab = $jawabanByDetail->get($detail->id_detail);
                    return [
                        'id_detail' => $detail->id_detail,
                        'jawaban_siswa' => $jawab?->teks_jawaban,
                        'is_correct' => $jawab?->is_correct ?? false,
                        'skor_diperoleh' => $jawab ? (float) $jawab->skor_diperoleh : 0,
                    ];
                })->values();

                // Jawaban yang konsisten dengan nilai yang dipakai (percobaan tertinggi).
                // Jika percobaan tertinggi = percobaan terakhir, pakai tabel jawaban (memuat koreksi manual guru).
                $latestPercobaan = $percobaanList->sortByDesc('percobaan_ke')->first();
                $pakaiDataPercobaan = $highestPercobaan
                    && $latestPercobaan
                    && (int) $highestPercobaan->percobaan_ke !== (int) $latestPercobaan->percobaan_ke
                    && is_array($highestPercobaan->data_jawaban);

                if ($pakaiDataPercobaan) {
                    $jawabanTerpakai = collect($highestPercobaan->data_jawaban)->map(fn ($dj) => [
                        'id_detail' => (int) ($dj['id_detail'] ?? 0),
                        'jawaban_siswa' => $dj['jawaban_siswa'] ?? null,
                        'is_correct' => (bool) ($dj['is_correct'] ?? false),
                        'skor_diperoleh' => (float) ($dj['skor_diperoleh'] ?? 0),
                    ])->values();
                } else {
                    $jawabanTerpakai = $detailJawaban;
                }
            }

            $menungguKoreksiCount = $highestPercobaan && is_array($highestPercobaan->data_jawaban)
                ? collect($highestPercobaan->data_jawaban)->filter(fn ($dj) => !empty($dj['menunggu_koreksi_manual']))->count()
                : 0;

            $analisisRecord = $sudahMengerjakan ? $allAnalisis->get($siswa->id_siswa) : null;
            $perluValidasi = $sudahMengerjakan
                ? ($menungguKoreksiCount > 0 || $this->isAnalisisDiagnostikPerluValidasi(
                    $id_sesi,
                    $siswa->id_siswa,
                    (float) $jawabanSiswa->sum('skor_diperoleh'),
                    $jawabanSiswa->max('updated_at'),
                    $analisisRecord
                ))
                : false;

            $aksesSusulanModel = $allAksesSusulan->get($siswa->id_siswa);
            $aksesSusulanPayload = null;
            if ($aksesSusulanModel) {
                $accessEval = $sesi->resolveAccessForSiswa(
                    $percobaanList->count(),
                    $sudahMengerjakan,
                    $aksesSusulanModel
                );

                if (!$aksesSusulanModel->is_aktif) {
                    $statusSusulan = $aksesSusulanModel->diikuti_pada ? 'selesai' : 'dicabut';
                } elseif ($accessEval['batas_percobaan_tercapai'] && $aksesSusulanModel->diikuti_pada !== null) {
                    $statusSusulan = 'selesai';
                } elseif ($accessEval['status_waktu'] === 'belum_mulai') {
                    $statusSusulan = 'terjadwal';
                } elseif ($accessEval['status_waktu'] === 'berakhir') {
                    $statusSusulan = $aksesSusulanModel->diikuti_pada !== null ? 'selesai' : 'berakhir';
                } else {
                    $statusSusulan = 'aktif';
                }

                $aksesSusulanPayload = [
                    'id_akses' => $aksesSusulanModel->id_akses,
                    'waktu_mulai_susulan' => $aksesSusulanModel->waktu_mulai_susulan,
                    'waktu_selesai_susulan' => $aksesSusulanModel->waktu_selesai_susulan,
                    'mode_kuota' => $aksesSusulanModel->mode_kuota,
                    'kuota_percobaan_susulan' => $aksesSusulanModel->kuota_percobaan_susulan,
                    'percobaan_awal' => $aksesSusulanModel->percobaan_awal,
                    'maks_percobaan_efektif' => $accessEval['effective_maks_percobaan'],
                    'is_aktif' => (bool) $aksesSusulanModel->is_aktif,
                    'diikuti_pada' => $aksesSusulanModel->diikuti_pada,
                    'pernah_ikut_susulan' => $aksesSusulanModel->diikuti_pada !== null,
                    'status_susulan' => $statusSusulan,
                    'catatan' => $aksesSusulanModel->catatan,
                ];
            }

            $siswaResults[] = [
                'id_siswa' => $siswa->id_siswa,
                'nama_lengkap' => $siswa->nama_lengkap,
                'nisn' => $siswa->nisn,
                'status' => $sudahMengerjakan ? 'sudah' : 'belum',
                'is_locked' => in_array($siswa->id_siswa, $lockedStudentIds),
                'perlu_validasi' => $perluValidasi,
                'menunggu_koreksi_count' => $menungguKoreksiCount,
                'akses_susulan' => $aksesSusulanPayload,
                'total_skor' => round($totalSkor, 2),
                'total_bobot_siswa' => round($totalBobotSiswa, 2),
                'jumlah_soal_siswa' => $jumlahSoalSiswa,
                'paket_aktif' => $paketAktifSiswa,
                // Urutan id_detail sebagaimana tampil di layar siswa (sudah diacak bila acak_soal aktif)
                'urutan_soal' => $resolvedSiswa['details']->pluck('id_detail')->values(),
                'jawaban_terpakai' => $jawabanTerpakai,
                'jumlah_benar' => $jumlahBenar,
                'jumlah_dijawab' => $jawabanSiswa->count(),
                'jumlah_percobaan' => $jumlahPercobaan,
                'percobaan_tertinggi' => $highestPercobaan?->percobaan_ke ?? 1,
                'percobaan_dipakai' => $highestPercobaan?->percobaan_ke ?? 1,
                'riwayat_percobaan' => $riwayatPercobaan,
                'detail_jawaban' => $detailJawaban,
                'analisis_diagnostik' => $analisisRecord ? [
                    'narasi_kekuatan' => $analisisRecord->narasi_kekuatan,
                    'narasi_kelemahan' => $analisisRecord->narasi_kelemahan,
                    'skor_total' => $analisisRecord->skor_total,
                    'tanggal_generate' => $analisisRecord->tanggal_generate,
                ] : null,
            ];
        }

        $sudahCount = count(array_filter($siswaResults, fn($s) => $s['status'] === 'sudah'));
        $belumCount = count($siswaResults) - $sudahCount;
        $rataRata = count($skorSemua) > 0 ? round(array_sum($skorSemua) / count($skorSemua), 2) : 0;
        $susulanAktifCount = count(array_filter(
            $siswaResults,
            fn ($s) => in_array($s['akses_susulan']['status_susulan'] ?? null, ['aktif', 'terjadwal'], true)
        ));
        $susulanDiikutiCount = count(array_filter(
            $siswaResults,
            fn ($s) => (bool) ($s['akses_susulan']['pernah_ikut_susulan'] ?? false)
        ));

        return response()->json([
            'sesi' => [
                'id_sesi' => $sesi->id_sesi,
                'mata_pelajaran' => $sesi->mataPelajaran?->nama_mapel,
                'kelas' => $sesi->kelas?->nama_kelas,
                'jenis_asesmen' => $sesi->jenis_asesmen,
                'tipe_soal' => $sesi->tipe_soal,
                'waktu_mulai' => $sesi->waktu_mulai,
                'waktu_selesai' => $sesi->waktu_selesai,
                'durasi_menit' => $sesi->durasi_menit,
                'target_bobot_total' => (float) ($sesi->target_bobot_total ?: 100),
                'boleh_ulang' => (bool) $sesi->boleh_ulang,
                'maks_percobaan' => $sesi->boleh_ulang ? $sesi->maks_percobaan : null,
                'metode_penilaian' => $sesi->normalizedMetodePenilaian(),
                'distribusi_paket' => (bool) $sesi->distribusi_paket,
                'acak_soal' => (bool) $sesi->acak_soal,
                'acak_opsi' => (bool) $sesi->acak_opsi,
                'jumlah_soal_tampil' => $sesi->jumlah_soal_tampil,
                'multi_paket_aktif' => $sesi->isMultiPaketAktif(),
                'can_manage' => $canManage,
                'is_wali_readonly' => !$canManage,
                'susulan_aktif_count' => $susulanAktifCount,
                'susulan_diikuti_count' => $susulanDiikutiCount,
                // Komposisi soal per paket (urutan master) untuk dokumen unduhan
                'paket_groups' => collect($sesi->paketGroups())->map(fn ($g) => [
                    'nama' => $g['nama'],
                    'id_details' => $g['details']->pluck('id_detail')->values(),
                ])->values(),
            ],
            'soal' => $soalList,
            'total_bobot' => round($totalBobot, 2),
            'statistik' => [
                'total_siswa' => count($siswaResults),
                'sudah_mengerjakan' => $sudahCount,
                'belum_mengerjakan' => $belumCount,
                'rata_rata_skor' => $rataRata,
                'skor_tertinggi' => count($skorSemua) > 0 ? round(max($skorSemua), 2) : 0,
                'skor_terendah' => count($skorSemua) > 0 ? round(min($skorSemua), 2) : 0,
            ],
            'siswa' => $siswaResults,
        ]);
    }

    /**
     * Download soal-soal dalam satu Sesi CBT sebagai PDF (untuk dicetak / dibahas di kelas).
     * Query param ?kunci=1 untuk menyertakan kunci jawaban (versi pembahasan guru).
     */
    /**
     * Menghasilkan & mengunduh dokumen PDF Naskah Soal atau Soal + Kunci Jawaban (DomPDF),
     * dikelompokkan per Paket Soal beserta bobot per soal (khusus guru pengampu mapel).
     */
    public function exportSoalPdf(Request $request, int $id_sesi)
    {
        $guruId = $request->user()->guru->id_guru;

        $sesi = SesiAsesmen::query()
            ->with(['kelas', 'mataPelajaran', 'detailSesiSoal.bankSoal'])
            ->findOrFail($id_sesi);

        $this->ensureGuruBolehKelolaSesi(
            $guruId,
            $sesi,
            'Dokumen soal PDF hanya dapat diunduh oleh guru pengampu mata pelajaran terkait.'
        );

        $withKunci = $request->boolean('kunci');

        $mapDetail = function ($detail) {
                $bs = $detail->bankSoal;

                // Gambar di-embed sebagai base64 agar dompdf tidak perlu akses file/URL eksternal
                $gambar = null;
                if ($bs->gambar_soal) {
                    if (str_starts_with($bs->gambar_soal, 'data:')) {
                        $gambar = $bs->gambar_soal;
                    } elseif (Storage::disk('public')->exists($bs->gambar_soal)) {
                        $mime = Storage::disk('public')->mimeType($bs->gambar_soal) ?: 'image/png';
                        $gambar = 'data:' . $mime . ';base64,' . base64_encode(Storage::disk('public')->get($bs->gambar_soal));
                    }
                }

                $kunci = $bs->kunci_jawaban;
                if ($bs->jenis_soal === 'pilihan_ganda_kompleks') {
                    $decoded = json_decode((string) $kunci, true);
                    $kunci = is_array($decoded) ? $decoded : [$kunci];
                } elseif ($bs->jenis_soal === 'menjodohkan') {
                    $decoded = json_decode((string) $kunci, true);
                    $kunci = is_array($decoded) ? $decoded : [];
                }

                // Normalisasi keywords untuk soal esai
                $rawKeywords = $bs->keywords;
                if (is_string($rawKeywords)) {
                    $decodedKw = json_decode($rawKeywords, true);
                    $rawKeywords = is_array($decodedKw) ? $decodedKw : preg_split('/\r\n|\r|\n/', $rawKeywords);
                } elseif (!is_array($rawKeywords)) {
                    $rawKeywords = [];
                }

                $keywords = [];
                foreach ((array) $rawKeywords as $kw) {
                    if (is_string($kw)) {
                        foreach (preg_split('/\r\n|\r|\n/', $kw) as $line) {
                            $trimmed = trim($line);
                            if ($trimmed !== '') {
                                $keywords[] = $trimmed;
                            }
                        }
                    }
                }

                return [
                    'isi_soal' => $bs->isi_soal,
                    'jenis_soal' => $bs->jenis_soal,
                    'opsi_jawaban' => is_array($bs->opsi_jawaban) ? $bs->opsi_jawaban : [],
                    'gambar_opsi' => is_array($bs->gambar_opsi) ? $bs->gambar_opsi : [],
                    'kunci_jawaban' => $kunci,
                    'keywords' => $keywords,
                    'rule_weight' => $bs->rule_weight,
                    'lsa_weight' => $bs->lsa_weight,
                    'gambar' => $gambar,
                    'bobot_nilai' => $detail->bobot_nilai,
                    'paket_soal' => trim((string) ($bs->paket_soal ?? '')) ?: null,
                ];
        };

        $isMultiPaket = $sesi->isMultiPaketAktif();
        $paketGroups = collect($sesi->paketGroups())->map(function ($group) use ($mapDetail) {
            $soal = $group['details']->map($mapDetail)->values();
            return [
                'nama' => $group['nama'],
                'soal' => $soal,
                'total_bobot' => round((float) $soal->sum('bobot_nilai'), 2),
                'jumlah_umum' => $soal->filter(fn ($s) => $s['paket_soal'] === null)->count(),
            ];
        })->values();

        $mapel = $sesi->mataPelajaran?->nama_mapel ?? 'Mapel';
        $kelas = $sesi->kelas?->nama_kelas ?? 'Kelas';

        $pdf = Pdf::loadView('pdf.soal-sesi-cbt', [
            'sesi' => $sesi,
            'mapel' => $mapel,
            'kelas' => $kelas,
            'paketGroups' => $paketGroups,
            'isMultiPaket' => $isMultiPaket,
            'acakSoal' => (bool) $sesi->acak_soal,
            'withKunci' => $withKunci,
        ])->setPaper('a4', 'portrait');

        $filename = sprintf(
            'Soal_%s_%s_%s%s%s.pdf',
            $mapel,
            $kelas,
            optional($sesi->waktu_mulai)->format('Y-m-d') ?? $sesi->id_sesi,
            $isMultiPaket ? '_' . $paketGroups->count() . 'Paket' : '',
            $withKunci ? '_Kunci' : ''
        );
        $filename = preg_replace('/[^A-Za-z0-9_\-\.]+/', '_', $filename);

        return $pdf->download($filename);
    }

    /**
     * Memungkinkan guru pengampu mengubah/override skor jawaban siswa (misal koreksi manual esai),
     * lalu menyinkronkan ulang total skor pada percobaan_cbt dan analisis_diagnostik.
     */
    public function updateSkorJawaban(Request $request, int $id_sesi, int $id_detail, int $id_siswa): JsonResponse
    {
        $guruId = $request->user()->guru->id_guru;
        $sesi = SesiAsesmen::findOrFail($id_sesi);
        $this->ensureGuruBolehKelolaSesi(
            $guruId,
            $sesi,
            'Anda tidak memiliki izin untuk mengubah skor jawaban pada mata pelajaran guru lain (Mode Pantau Wali Kelas).'
        );

        $detailSoal = \App\Models\DetailSesiSoal::where('id_sesi', $id_sesi)
            ->where('id_detail', $id_detail)
            ->firstOrFail();

        $maxBobot = (float) $detailSoal->bobot_nilai;
        $maxBobotLabel = rtrim(rtrim(number_format($maxBobot, 2, '.', ''), '0'), '.');

        $validated = $request->validate([
            'skor' => ['required', 'numeric', 'min:0', 'max:' . $maxBobot],
            'percobaan_ke' => ['nullable', 'integer', 'min:1'],
        ], [
            'skor.required' => 'Skor wajib diisi.',
            'skor.numeric' => 'Skor harus berupa angka.',
            'skor.min' => 'Skor tidak boleh kurang dari 0.',
            'skor.max' => "Skor tidak boleh melebihi bobot maksimal soal ({$maxBobotLabel}).",
        ]);

        $newSkor = round((float) $validated['skor'], 2);
        $isCorrect = $newSkor > 0;
        $detailIds = \App\Models\DetailSesiSoal::where('id_sesi', $id_sesi)->pluck('id_detail');
        $metodePenilaian = $sesi->normalizedMetodePenilaian();

        $result = DB::transaction(function () use ($request, $validated, $id_sesi, $id_detail, $id_siswa, $newSkor, $isCorrect, $detailIds, $metodePenilaian) {
            $percobaanList = PercobaanCbt::where('id_siswa', $id_siswa)
                ->where('id_sesi', $id_sesi)
                ->get()
                ->sortBy('percobaan_ke')
                ->values();

            $targetPercobaan = null;
            $highestPercobaan = null;
            $highestChanged = false;

            if ($percobaanList->isNotEmpty()) {
                $previousHighest = PercobaanCbt::selectEffectiveAttempt($percobaanList, $metodePenilaian);
                $previousHighestId = $previousHighest?->id_percobaan;
                $previousHighestTotal = $previousHighest ? round((float) $previousHighest->total_skor, 2) : null;

                if ($request->filled('percobaan_ke')) {
                    $targetPercobaan = $percobaanList->firstWhere('percobaan_ke', (int) $validated['percobaan_ke']);
                    if (!$targetPercobaan) {
                        abort(404, 'Data percobaan CBT tidak ditemukan.');
                    }
                } else {
                    $targetPercobaan = $previousHighest;
                }

                $dataJawaban = is_array($targetPercobaan->data_jawaban) ? $targetPercobaan->data_jawaban : [];
                $updatedInDataJawaban = false;
                $itemChanged = false;

                foreach ($dataJawaban as &$item) {
                    if (isset($item['id_detail']) && (int) $item['id_detail'] === $id_detail) {
                        $oldItemSkor = round((float) ($item['skor_diperoleh'] ?? 0), 2);
                        $oldItemCorrect = (bool) ($item['is_correct'] ?? false);
                        $wasPendingManual = !empty($item['menunggu_koreksi_manual']);
                        $itemChanged = ($oldItemSkor !== $newSkor) || ($oldItemCorrect !== $isCorrect) || $wasPendingManual;
                        $item['skor_diperoleh'] = $newSkor;
                        $item['is_correct'] = $isCorrect;
                        $item['menunggu_koreksi_manual'] = false;
                        $item['sudah_dikoreksi_manual'] = true;
                        $updatedInDataJawaban = true;
                        break;
                    }
                }
                unset($item);

                if ($updatedInDataJawaban) {
                    $attemptTotalSkor = round(
                        collect($dataJawaban)->sum(fn ($dj) => (float) ($dj['skor_diperoleh'] ?? 0)),
                        2
                    );
                    $attemptJumlahBenar = collect($dataJawaban)
                        ->filter(fn ($dj) => !empty($dj['is_correct']))
                        ->count();
                    $attemptMenungguManual = collect($dataJawaban)
                        ->filter(fn ($dj) => !empty($dj['menunggu_koreksi_manual']))
                        ->count();
                    $attemptJumlahSoal = $targetPercobaan->jumlah_soal ?: count($dataJawaban);

                    $targetPercobaan->update([
                        'data_jawaban' => $dataJawaban,
                        'total_skor' => $attemptTotalSkor,
                        'jumlah_benar' => $attemptJumlahBenar,
                        'jumlah_salah' => max(0, $attemptJumlahSoal - $attemptJumlahBenar - $attemptMenungguManual),
                    ]);
                } else {
                    $jawaban = JawabanSiswa::where('id_siswa', $id_siswa)
                        ->where('id_detail', $id_detail)
                        ->whereHas('detailSesiSoal', function ($q) use ($id_sesi) {
                            $q->where('id_sesi', $id_sesi);
                        })->firstOrFail();

                    $itemChanged = (round((float) $jawaban->skor_diperoleh, 2) !== $newSkor)
                        || ((bool) $jawaban->is_correct !== $isCorrect);

                    $jawaban->update([
                        'skor_diperoleh' => $newSkor,
                        'is_correct' => $isCorrect,
                    ]);

                    $attemptTotalSkor = round((float) JawabanSiswa::where('id_siswa', $id_siswa)
                        ->whereIn('id_detail', $detailIds)
                        ->sum('skor_diperoleh'), 2);
                    $attemptJumlahBenar = (int) JawabanSiswa::where('id_siswa', $id_siswa)
                        ->whereIn('id_detail', $detailIds)
                        ->where('is_correct', true)
                        ->count();

                    $targetPercobaan->update([
                        'total_skor' => $attemptTotalSkor,
                        'jumlah_benar' => $attemptJumlahBenar,
                        'jumlah_salah' => max(0, $targetPercobaan->jumlah_soal - $attemptJumlahBenar),
                    ]);
                }

                $highestPercobaan = PercobaanCbt::selectEffectiveAttempt($percobaanList, $metodePenilaian);

                $highestChanged = ($highestPercobaan?->id_percobaan !== $previousHighestId)
                    || ($highestPercobaan?->id_percobaan === $targetPercobaan->id_percobaan && $itemChanged)
                    || ($previousHighestTotal !== null && round((float) $highestPercobaan->total_skor, 2) !== $previousHighestTotal);

                if ($highestPercobaan && !empty($highestPercobaan->data_jawaban) && is_array($highestPercobaan->data_jawaban)) {
                    $syncedDetailIds = [];
                    foreach ($highestPercobaan->data_jawaban as $dj) {
                        $djDetailId = isset($dj['id_detail']) ? (int) $dj['id_detail'] : 0;
                        if ($djDetailId === 0 || !$detailIds->contains($djDetailId)) {
                            continue;
                        }
                        $teks = $dj['jawaban_siswa'] ?? null;
                        if (is_array($teks)) {
                            $teks = json_encode($teks);
                        }
                        JawabanSiswa::updateOrCreate(
                            [
                                'id_siswa' => $id_siswa,
                                'id_detail' => $djDetailId,
                            ],
                            [
                                'teks_jawaban' => $teks ?? '',
                                'is_correct' => (bool) ($dj['is_correct'] ?? false),
                                'skor_diperoleh' => round((float) ($dj['skor_diperoleh'] ?? 0), 2),
                            ]
                        );
                        $syncedDetailIds[] = $djDetailId;
                    }

                    $staleDetailIds = $detailIds->diff($syncedDetailIds);
                    if ($staleDetailIds->isNotEmpty()) {
                        JawabanSiswa::where('id_siswa', $id_siswa)
                            ->whereIn('id_detail', $staleDetailIds)
                            ->delete();
                    }
                }

                $totalSkor = round((float) $highestPercobaan->total_skor, 2);
                $jumlahBenar = (int) $highestPercobaan->jumlah_benar;
            } else {
                $jawaban = JawabanSiswa::where('id_siswa', $id_siswa)
                    ->where('id_detail', $id_detail)
                    ->whereHas('detailSesiSoal', function ($q) use ($id_sesi) {
                        $q->where('id_sesi', $id_sesi);
                    })->firstOrFail();

                $highestChanged = (round((float) $jawaban->skor_diperoleh, 2) !== $newSkor)
                    || ((bool) $jawaban->is_correct !== $isCorrect);

                $jawaban->update([
                    'skor_diperoleh' => $newSkor,
                    'is_correct' => $isCorrect,
                ]);

                $totalSkor = round((float) JawabanSiswa::where('id_siswa', $id_siswa)
                    ->whereIn('id_detail', $detailIds)
                    ->sum('skor_diperoleh'), 2);
                $jumlahBenar = (int) JawabanSiswa::where('id_siswa', $id_siswa)
                    ->whereIn('id_detail', $detailIds)
                    ->where('is_correct', true)
                    ->count();
            }

            \App\Models\AnalisisDiagnostik::where('id_siswa', $id_siswa)
                ->where('id_sesi', $id_sesi)
                ->update(['skor_total' => $totalSkor]);

            return [
                'total_skor' => $totalSkor,
                'jumlah_benar' => $jumlahBenar,
                'highest_percobaan' => $highestPercobaan,
                'target_percobaan' => $targetPercobaan,
                'highest_changed' => $highestChanged,
            ];
        });

        if ($result['highest_changed']) {
            \Illuminate\Support\Facades\Cache::put(
                "analisis_diagnostik_stale:{$id_sesi}:{$id_siswa}",
                true,
                now()->addDays(30)
            );
        }

        $targetPercobaan = $result['target_percobaan'];
        $highestPercobaan = $result['highest_percobaan'];

        return response()->json([
            'message' => 'Skor berhasil diperbarui',
            'skor_diperoleh' => $newSkor,
            'is_correct' => $isCorrect,
            'menunggu_koreksi_manual' => false,
            'total_skor_baru' => $result['total_skor'],
            'jumlah_benar_baru' => $result['jumlah_benar'],
            'percobaan_tertinggi' => $highestPercobaan?->percobaan_ke ?? 1,
            'percobaan_dipakai' => $highestPercobaan?->percobaan_ke ?? 1,
            'metode_penilaian' => $metodePenilaian,
            'perlu_validasi' => $result['highest_changed']
                ? true
                : (bool) \Illuminate\Support\Facades\Cache::get("analisis_diagnostik_stale:{$id_sesi}:{$id_siswa}", false),
            'percobaan_diperbarui' => $targetPercobaan ? [
                'id_percobaan' => $targetPercobaan->id_percobaan,
                'percobaan_ke' => $targetPercobaan->percobaan_ke,
                'total_skor' => round((float) $targetPercobaan->total_skor, 2),
                'total_bobot' => round((float) $targetPercobaan->total_bobot, 2),
                'jumlah_soal' => $targetPercobaan->jumlah_soal,
                'jumlah_benar' => $targetPercobaan->jumlah_benar,
                'jumlah_salah' => $targetPercobaan->jumlah_salah,
            ] : null,
        ]);
    }

    /**
     * Memeriksa apakah skor/jawaban siswa telah berubah sejak analisis diagnostik AI terakhir dibuat.
     */
    private function isAnalisisDiagnostikPerluValidasi(
        int $idSesi,
        int $idSiswa,
        float $totalSkorJawaban,
        mixed $latestJawabanUpdatedAtRaw,
        ?AnalisisDiagnostik $analisis
    ): bool {
        if ((bool) \Illuminate\Support\Facades\Cache::get("analisis_diagnostik_stale:{$idSesi}:{$idSiswa}", false)) {
            return true;
        }

        if (!$analisis) {
            return false;
        }

        if (round((float) $analisis->skor_total, 2) !== round($totalSkorJawaban, 2)) {
            return true;
        }

        if ($latestJawabanUpdatedAtRaw) {
            $latestJawabanUpdatedAt = \Illuminate\Support\Carbon::parse($latestJawabanUpdatedAtRaw);
            if (!$analisis->tanggal_generate || $latestJawabanUpdatedAt->gt($analisis->tanggal_generate)) {
                return true;
            }
        }

        return false;
    }

    /**
     * Memvalidasi nilai akhir siswa pada sesi CBT dan otomatis memicu ulang
     * GenerateAnalisisDiagnostikJob agar narasi Gemini AI sinkron dengan skor terbaru.
     */
    public function validasiNilai(Request $request, int $id_sesi, int $id_siswa): JsonResponse
    {
        $guruId = $request->user()->guru->id_guru;
        $sesi = SesiAsesmen::findOrFail($id_sesi);
        $this->ensureGuruBolehKelolaSesi(
            $guruId,
            $sesi,
            'Anda tidak memiliki izin untuk memvalidasi nilai pada mata pelajaran guru lain (Mode Pantau Wali Kelas).'
        );
        \App\Models\Siswa::findOrFail($id_siswa);

        $detailIds = $sesi->detailSesiSoal->pluck('id_detail');
        $jawabanQuery = JawabanSiswa::where('id_siswa', $id_siswa)
            ->whereIn('id_detail', $detailIds);

        $totalSkor = round((float) (clone $jawabanQuery)->sum('skor_diperoleh'), 2);
        $latestJawabanUpdatedAtRaw = (clone $jawabanQuery)->max('updated_at');

        $existing = \App\Models\AnalisisDiagnostik::where('id_siswa', $id_siswa)
            ->where('id_sesi', $id_sesi)
            ->first();

        $staleCacheKey = "analisis_diagnostik_stale:{$id_sesi}:{$id_siswa}";
        $placeholderText = 'Sedang diproses oleh AI...';
        $hasValidNarrative = $existing
            && !empty(trim((string) $existing->narasi_kekuatan))
            && trim((string) $existing->narasi_kekuatan) !== $placeholderText
            && !empty(trim((string) $existing->narasi_kelemahan))
            && trim((string) $existing->narasi_kelemahan) !== $placeholderText;

        $percobaanSiswa = PercobaanCbt::where('id_siswa', $id_siswa)
            ->where('id_sesi', $id_sesi)
            ->get()
            ->sortBy('percobaan_ke')
            ->values();
        $activePercobaan = $percobaanSiswa->isNotEmpty()
            ? PercobaanCbt::selectEffectiveAttempt($percobaanSiswa, $sesi->normalizedMetodePenilaian())
            : null;
        $hasPendingManual = $activePercobaan && is_array($activePercobaan->data_jawaban)
            && collect($activePercobaan->data_jawaban)->contains(fn ($dj) => !empty($dj['menunggu_koreksi_manual']));

        $perluValidasi = !$existing
            || $hasPendingManual
            || $this->isAnalisisDiagnostikPerluValidasi(
                $id_sesi,
                $id_siswa,
                $totalSkor,
                $latestJawabanUpdatedAtRaw,
                $existing
            );

        // Pengecekan cerdas: batalkan trigger jika tidak ada perubahan skor/jawaban sejak narasi terakhir dibuat
        if ($hasValidNarrative && !$perluValidasi) {
            return response()->json([
                'status' => 'unchanged',
                'perlu_validasi' => false,
                'message' => 'Nilai tidak mengalami perubahan. Analisis Diagnostik sebelumnya masih relevan sehingga tidak diperbarui ulang untuk menghemat kuota AI.',
            ]);
        }

        // Bila ada esai manual yang divalidasi langsung oleh guru (termasuk yang bernilai 0), tandai sudah tervalidasi
        if ($hasPendingManual && $activePercobaan) {
            $cleanedData = collect($activePercobaan->data_jawaban)->map(function ($dj) {
                if (!empty($dj['menunggu_koreksi_manual'])) {
                    $dj['menunggu_koreksi_manual'] = false;
                    $dj['sudah_dikoreksi_manual'] = true;
                }
                return $dj;
            })->values()->all();
            $jumlahBenarAct = collect($cleanedData)->filter(fn ($dj) => !empty($dj['is_correct']))->count();
            $jumlahSoalAct = $activePercobaan->jumlah_soal ?: count($cleanedData);
            $activePercobaan->update([
                'data_jawaban' => $cleanedData,
                'jumlah_benar' => $jumlahBenarAct,
                'jumlah_salah' => max(0, $jumlahSoalAct - $jumlahBenarAct),
            ]);
        }

        \Illuminate\Support\Facades\Cache::forget($staleCacheKey);

        $analisis = \App\Models\AnalisisDiagnostik::updateOrCreate(
            ['id_siswa' => $id_siswa, 'id_sesi' => $id_sesi],
            [
                'skor_total' => $totalSkor,
                'narasi_kekuatan' => $placeholderText,
                'narasi_kelemahan' => $placeholderText,
                'tanggal_generate' => now(),
            ]
        );

        \App\Jobs\GenerateAnalisisDiagnostikJob::dispatch($id_siswa, $id_sesi);

        $analisis->refresh();

        return response()->json([
            'status' => 'updated',
            'perlu_validasi' => false,
            'message' => 'Validasi berhasil, analisis diagnostik AI sedang diperbarui berdasarkan nilai terbaru.',
            'analisis_diagnostik' => [
                'narasi_kekuatan' => $analisis->narasi_kekuatan,
                'narasi_kelemahan' => $analisis->narasi_kelemahan,
                'skor_total' => $analisis->skor_total,
                'tanggal_generate' => $analisis->tanggal_generate,
            ],
        ]);
    }

    /**
     * Mengambil daftar jadwal CBT yang dapat diakses guru (mapel ampuan + pantauan wali kelas),
     * lengkap dengan flag can_manage & is_wali_readonly untuk mengontrol tombol aksi di UI.
     */
    public function sesiAsesmenIndex(Request $request): JsonResponse
    {
        $guruId = $request->user()->guru->id_guru;

        $managedPairs = PenugasanPembelajaran::query()
            ->where('id_guru', $guruId)
            ->where('is_aktif', true)
            ->get(['id_kelas', 'id_mapel'])
            ->mapWithKeys(fn ($p) => ["{$p->id_kelas}:{$p->id_mapel}" => true])
            ->all();

        $query = SesiAsesmen::query()->with(['kelas', 'mataPelajaran', 'detailSesiSoal']);
        $this->scopeGuruSesiAsesmen($query, $guruId);

        $paginator = $query->latest('waktu_mulai')
            ->latest('id_sesi')
            ->paginate(15);

        $sesiIds = $paginator->getCollection()->pluck('id_sesi');
        $belumValidasiBySesi = [];
        $susulanAktifBySesi = [];
        $susulanDiikutiBySesi = [];

        if ($sesiIds->isNotEmpty()) {
            $analisisBySesiSiswa = AnalisisDiagnostik::whereIn('id_sesi', $sesiIds)
                ->get()
                ->keyBy(fn ($a) => "{$a->id_sesi}:{$a->id_siswa}");

            $jawabanStats = JawabanSiswa::query()
                ->join('detail_sesi_soal', 'jawaban_siswa.id_detail', '=', 'detail_sesi_soal.id_detail')
                ->whereIn('detail_sesi_soal.id_sesi', $sesiIds)
                ->groupBy('detail_sesi_soal.id_sesi', 'jawaban_siswa.id_siswa')
                ->selectRaw('detail_sesi_soal.id_sesi as id_sesi, jawaban_siswa.id_siswa as id_siswa, SUM(jawaban_siswa.skor_diperoleh) as total_skor, MAX(jawaban_siswa.updated_at) as latest_updated_at')
                ->get();

            foreach ($jawabanStats as $row) {
                $sid = (int) $row->id_sesi;
                $swId = (int) $row->id_siswa;
                $analisis = $analisisBySesiSiswa->get("{$sid}:{$swId}");
                if ($this->isAnalisisDiagnostikPerluValidasi($sid, $swId, (float) $row->total_skor, $row->latest_updated_at, $analisis)) {
                    $belumValidasiBySesi[$sid] = ($belumValidasiBySesi[$sid] ?? 0) + 1;
                }
            }

            $allSusulanRows = AksesSusulanCbt::whereIn('id_sesi', $sesiIds)->get();
            foreach ($allSusulanRows as $sr) {
                $sid = (int) $sr->id_sesi;
                if ($sr->diikuti_pada !== null) {
                    $susulanDiikutiBySesi[$sid] = ($susulanDiikutiBySesi[$sid] ?? 0) + 1;
                }
                if ($sr->is_aktif && $sr->waktu_selesai_susulan && now()->lte($sr->waktu_selesai_susulan)) {
                    $susulanAktifBySesi[$sid] = ($susulanAktifBySesi[$sid] ?? 0) + 1;
                }
            }
        }

        $paginator->getCollection()->transform(function (SesiAsesmen $sesi) use ($managedPairs, $belumValidasiBySesi, $susulanAktifBySesi, $susulanDiikutiBySesi) {
            $canManage = isset($managedPairs["{$sesi->id_kelas}:{$sesi->id_mapel}"]);
            $sesi->setAttribute('can_manage', $canManage);
            $sesi->setAttribute('is_wali_readonly', !$canManage);
            $sesi->setAttribute('belum_validasi_count', $belumValidasiBySesi[$sesi->id_sesi] ?? 0);
            $sesi->setAttribute('susulan_aktif_count', $susulanAktifBySesi[$sesi->id_sesi] ?? 0);
            $sesi->setAttribute('susulan_diikuti_count', $susulanDiikutiBySesi[$sesi->id_sesi] ?? 0);
            return $sesi;
        });

        return response()->json($paginator);
    }

    /**
     * Membuat jadwal sesi CBT baru beserta daftar butir soal & bobotnya di detail_sesi_soal.
     */
    public function sesiAsesmenStore(Request $request): JsonResponse
    {
        $data = $request->validate([
            'id_kelas' => ['required', 'integer', 'exists:kelas,id_kelas'],
            'id_mapel' => ['required', 'integer', 'exists:mata_pelajaran,id_mapel'],
            'tipe_soal' => ['required', 'string', 'max:255'],
            'jenis_asesmen' => ['required', 'in:pretest,posttest,ujian'],
            'waktu_mulai' => ['required', 'date'],
            'waktu_selesai' => ['required', 'date', 'after:waktu_mulai'],
            'durasi_menit' => ['required', 'integer', 'min:1'],
            'target_bobot_total' => ['nullable', 'numeric', 'min:1'],
            'boleh_ulang' => ['sometimes', 'boolean'],
            'maks_percobaan' => ['nullable', 'integer', 'min:2', 'max:100'],
            'metode_penilaian' => ['nullable', 'in:tertinggi,terbaru'],
            'tampilkan_kunci' => ['sometimes', 'boolean'],
            'distribusi_paket' => ['sometimes', 'boolean'],
            'acak_soal' => ['sometimes', 'boolean'],
            'acak_opsi' => ['sometimes', 'boolean'],
            'jumlah_soal_tampil' => ['nullable', 'integer', 'min:1'],
            'soal' => ['required', 'array', 'min:1'],
            'soal.*.id_soal' => ['required', 'integer', 'exists:bank_soal,id_soal'],
            'soal.*.bobot_nilai' => ['required', 'numeric', 'min:0'],
            'token' => ['nullable', 'string', 'max:10'],
        ], [
            'id_kelas.required' => 'Kelas wajib dipilih.',
            'id_kelas.exists' => 'Kelas yang dipilih tidak valid.',
            'id_mapel.required' => 'Mata pelajaran wajib dipilih.',
            'id_mapel.exists' => 'Mata pelajaran yang dipilih tidak valid.',
            'tipe_soal.required' => 'Judul atau tipe asesmen wajib diisi.',
            'jenis_asesmen.required' => 'Jenis asesmen wajib dipilih.',
            'jenis_asesmen.in' => 'Jenis asesmen harus berupa Pretest, Posttest, atau Ujian.',
            'waktu_mulai.required' => 'Waktu mulai wajib diisi.',
            'waktu_mulai.date' => 'Format waktu mulai tidak valid.',
            'waktu_selesai.required' => 'Waktu selesai wajib diisi.',
            'waktu_selesai.date' => 'Format waktu selesai tidak valid.',
            'waktu_selesai.after' => 'Waktu selesai harus setelah waktu mulai.',
            'durasi_menit.required' => 'Durasi ujian wajib diisi.',
            'durasi_menit.min' => 'Durasi ujian minimal 1 menit.',
            'maks_percobaan.integer' => 'Batas maksimal pengerjaan harus berupa angka bulat.',
            'maks_percobaan.min' => 'Batas maksimal pengerjaan ulang minimal 2 kali (1x awal + 1x ulang).',
            'maks_percobaan.max' => 'Batas maksimal pengerjaan tidak boleh lebih dari 100 kali.',
            'soal.required' => 'Pilih minimal satu soal untuk jadwal CBT ini.',
            'soal.min' => 'Pilih minimal satu soal untuk jadwal CBT ini.',
        ]);

        $guruId = $request->user()->guru->id_guru;
        $this->ensureGuruMengampuKelasDanMapel($guruId, (int) $data['id_kelas'], (int) $data['id_mapel']);

        $totalSoalDipilih = count($data['soal']);
        $jumlahSoalTampilRaw = !empty($data['jumlah_soal_tampil']) ? (int) $data['jumlah_soal_tampil'] : null;
        if ($jumlahSoalTampilRaw !== null && $jumlahSoalTampilRaw > $totalSoalDipilih) {
            return response()->json([
                'message' => "Jumlah soal tampil acak ({$jumlahSoalTampilRaw}) tidak boleh melebihi total soal yang dipilih ({$totalSoalDipilih}).",
                'errors' => [
                    'jumlah_soal_tampil' => ["Jumlah soal tampil acak tidak boleh melebihi total soal yang dipilih ({$totalSoalDipilih})."],
                ],
            ], 422);
        }
        $jumlahSoalTampil = ($jumlahSoalTampilRaw !== null && $jumlahSoalTampilRaw < $totalSoalDipilih)
            ? $jumlahSoalTampilRaw
            : null;

        $sesiAsesmen = \Illuminate\Support\Facades\DB::transaction(function () use ($data, $jumlahSoalTampil) {
            $bolehUlang = (bool) ($data['boleh_ulang'] ?? false);
            $metodePenilaian = $bolehUlang && (($data['metode_penilaian'] ?? 'tertinggi') === 'terbaru')
                ? 'terbaru'
                : 'tertinggi';
            $sesi = SesiAsesmen::create([
                'id_kelas' => $data['id_kelas'],
                'id_mapel' => $data['id_mapel'],
                'tipe_soal' => $data['tipe_soal'],
                'jenis_asesmen' => $data['jenis_asesmen'],
                'waktu_mulai' => $data['waktu_mulai'],
                'waktu_selesai' => $data['waktu_selesai'],
                'durasi_menit' => $data['durasi_menit'],
                'target_bobot_total' => $data['target_bobot_total'] ?? 100,
                'boleh_ulang' => $bolehUlang,
                'maks_percobaan' => $bolehUlang && !empty($data['maks_percobaan']) ? (int) $data['maks_percobaan'] : null,
                'metode_penilaian' => $metodePenilaian,
                'tampilkan_kunci' => $data['tampilkan_kunci'] ?? true,
                'distribusi_paket' => $data['distribusi_paket'] ?? false,
                'acak_soal' => $data['acak_soal'] ?? false,
                'acak_opsi' => $data['acak_opsi'] ?? false,
                'jumlah_soal_tampil' => $jumlahSoalTampil,
                'token' => $data['token'] ?? strtoupper(\Illuminate\Support\Str::random(6)),
            ]);

            foreach ($data['soal'] as $soal) {
                \App\Models\DetailSesiSoal::create([
                    'id_sesi' => $sesi->id_sesi,
                    'id_soal' => $soal['id_soal'],
                    'bobot_nilai' => $soal['bobot_nilai'],
                ]);
            }

            return $sesi->load('bankSoal');
        });

        return response()->json($sesiAsesmen, 201);
    }

    public function beritaAcaraStore(Request $request): JsonResponse
    {
        $guruId = $request->user()->guru->id_guru;

        $data = $request->validate([
            'id_kelas' => ['required', 'integer', 'exists:kelas,id_kelas'],
            'id_mapel' => ['required', 'integer', 'exists:mata_pelajaran,id_mapel'],
            'pertemuan_ke' => ['required', 'integer', 'min:1'],
            'tanggal' => ['required', 'date'],
            'materi_bahasan' => ['required', 'string', 'max:255'],
            'evaluasi_kendala' => ['required', 'string'],
            'catatan_kelas' => ['required', 'string'],
            'kehadiran_siswa' => ['required', 'array', 'min:1'],
            'kehadiran_siswa.*.id_siswa' => ['required', 'integer', 'exists:siswa,id_siswa'],
            'kehadiran_siswa.*.status_kehadiran' => ['required', Rule::in(['hadir', 'izin', 'sakit', 'alpa'])],
            'kehadiran_siswa.*.catatan_pribadi' => ['nullable', 'string', 'max:1000'],
            'kehadiran_siswa.*.jenis_badge' => ['nullable', 'string', 'max:255'],
        ]);

        $this->ensureGuruMengampuKelasDanMapel($guruId, (int) $data['id_kelas'], (int) $data['id_mapel']);
        $this->validateKehadiranLengkap((int) $data['id_kelas'], $data['kehadiran_siswa']);

        $data['id_guru'] = $guruId;

        $beritaAcara = DB::transaction(function () use ($data, $guruId): BeritaAcara {
            $kehadiranSiswa = collect($data['kehadiran_siswa'])
                ->map(function (array $row): array {
                    $catatanPribadi = trim((string) ($row['catatan_pribadi'] ?? ''));
                    $jenisBadge = trim((string) ($row['jenis_badge'] ?? ''));

                    return [
                        'id_siswa' => (int) $row['id_siswa'],
                        'status_kehadiran' => $row['status_kehadiran'],
                        'catatan_pribadi' => $catatanPribadi !== '' ? $catatanPribadi : null,
                        'jenis_badge' => $jenisBadge !== '' ? $jenisBadge : null,
                    ];
                })
                ->values()
                ->all();

            $beritaAcara = BeritaAcara::create([
                ...$data,
                'kehadiran_siswa' => $kehadiranSiswa,
            ]);

            foreach ($kehadiranSiswa as $row) {
                if (!empty($row['catatan_pribadi'])) {
                    CatatanPrivat::create([
                        'id_guru' => $guruId,
                        'id_siswa' => $row['id_siswa'],
                        'id_berita_acara' => $beritaAcara->id_berita_acara,
                        'tanggal' => $data['tanggal'],
                        'isi_pesan' => $row['catatan_pribadi'],
                    ]);
                }

                if (!empty($row['jenis_badge'])) {
                    Apresiasi::create([
                        'id_guru' => $guruId,
                        'id_siswa' => $row['id_siswa'],
                        'id_berita_acara' => $beritaAcara->id_berita_acara,
                        'tanggal' => $data['tanggal'],
                        'jenis_badge' => $row['jenis_badge'],
                        'topik_materi' => $data['materi_bahasan'],
                    ]);
                }
            }

            return $beritaAcara->load(['kelas', 'mataPelajaran', 'catatanPrivat.guru', 'apresiasi.guru']);
        });

        return response()->json($beritaAcara, 201);
    }

    public function beritaAcaraUpdate(Request $request, int $id_berita_acara): JsonResponse
    {
        $guruId = $request->user()->guru->id_guru;
        $beritaAcara = BeritaAcara::query()->where('id_guru', $guruId)->findOrFail($id_berita_acara);

        $data = $request->validate([
            'id_kelas' => ['required', 'integer', 'exists:kelas,id_kelas'],
            'id_mapel' => ['required', 'integer', 'exists:mata_pelajaran,id_mapel'],
            'pertemuan_ke' => ['required', 'integer', 'min:1'],
            'tanggal' => ['required', 'date'],
            'materi_bahasan' => ['required', 'string', 'max:255'],
            'evaluasi_kendala' => ['required', 'string'],
            'catatan_kelas' => ['required', 'string'],
            'kehadiran_siswa' => ['required', 'array', 'min:1'],
            'kehadiran_siswa.*.id_siswa' => ['required', 'integer', 'exists:siswa,id_siswa'],
            'kehadiran_siswa.*.status_kehadiran' => ['required', Rule::in(['hadir', 'izin', 'sakit', 'alpa'])],
            'kehadiran_siswa.*.catatan_pribadi' => ['nullable', 'string', 'max:1000'],
            'kehadiran_siswa.*.jenis_badge' => ['nullable', 'string', 'max:255'],
        ]);

        $this->ensureGuruMengampuKelasDanMapel($guruId, (int) $data['id_kelas'], (int) $data['id_mapel']);
        $this->validateKehadiranLengkap((int) $data['id_kelas'], $data['kehadiran_siswa']);

        $updatedBeritaAcara = DB::transaction(function () use ($beritaAcara, $data, $guruId): BeritaAcara {
            $kehadiranSiswa = collect($data['kehadiran_siswa'])
                ->map(function (array $row): array {
                    $catatanPribadi = trim((string) ($row['catatan_pribadi'] ?? ''));
                    $jenisBadge = trim((string) ($row['jenis_badge'] ?? ''));

                    return [
                        'id_siswa' => (int) $row['id_siswa'],
                        'status_kehadiran' => $row['status_kehadiran'],
                        'catatan_pribadi' => $catatanPribadi !== '' ? $catatanPribadi : null,
                        'jenis_badge' => $jenisBadge !== '' ? $jenisBadge : null,
                    ];
                })
                ->values()
                ->all();

            $beritaAcara->update([
                ...$data,
                'kehadiran_siswa' => $kehadiranSiswa,
            ]);

            $beritaAcara->catatanPrivat()->delete();
            $beritaAcara->apresiasi()->delete();

            foreach ($kehadiranSiswa as $row) {
                if (!empty($row['catatan_pribadi'])) {
                    CatatanPrivat::create([
                        'id_guru' => $guruId,
                        'id_siswa' => $row['id_siswa'],
                        'id_berita_acara' => $beritaAcara->id_berita_acara,
                        'tanggal' => $data['tanggal'],
                        'isi_pesan' => $row['catatan_pribadi'],
                    ]);
                }

                if (!empty($row['jenis_badge'])) {
                    Apresiasi::create([
                        'id_guru' => $guruId,
                        'id_siswa' => $row['id_siswa'],
                        'id_berita_acara' => $beritaAcara->id_berita_acara,
                        'tanggal' => $data['tanggal'],
                        'jenis_badge' => $row['jenis_badge'],
                        'topik_materi' => $data['materi_bahasan'],
                    ]);
                }
            }

            return $beritaAcara->fresh()->load(['kelas', 'mataPelajaran', 'catatanPrivat.guru', 'apresiasi.guru']);
        });

        return response()->json($updatedBeritaAcara);
    }

    /**
     * Memperbarui jadwal sesi CBT, konfigurasi paket/acak, dan daftar soal (khusus guru pengampu).
     */
    public function sesiAsesmenUpdate(Request $request, int $id_sesi): JsonResponse
    {
        $guruId = $request->user()->guru->id_guru;
        $sesi = SesiAsesmen::findOrFail($id_sesi);

        // Pastikan guru memang pengampu kelas & mapel asli sesi sebelum mengizinkan edit
        $this->ensureGuruBolehKelolaSesi(
            $guruId,
            $sesi,
            'Anda tidak memiliki izin untuk mengubah jadwal CBT mata pelajaran guru lain (Mode Pantau Wali Kelas).'
        );

        $data = $request->validate([
            'id_kelas' => ['required', 'integer', 'exists:kelas,id_kelas'],
            'id_mapel' => ['required', 'integer', 'exists:mata_pelajaran,id_mapel'],
            'tipe_soal' => ['required', 'string', 'max:255'],
            'jenis_asesmen' => ['required', 'in:pretest,posttest,ujian'],
            'waktu_mulai' => ['required', 'date'],
            'waktu_selesai' => ['required', 'date', 'after:waktu_mulai'],
            'durasi_menit' => ['required', 'integer', 'min:1'],
            'target_bobot_total' => ['nullable', 'numeric', 'min:1'],
            'boleh_ulang' => ['sometimes', 'boolean'],
            'maks_percobaan' => ['nullable', 'integer', 'min:2', 'max:100'],
            'metode_penilaian' => ['nullable', 'in:tertinggi,terbaru'],
            'tampilkan_kunci' => ['sometimes', 'boolean'],
            'distribusi_paket' => ['sometimes', 'boolean'],
            'acak_soal' => ['sometimes', 'boolean'],
            'acak_opsi' => ['sometimes', 'boolean'],
            'jumlah_soal_tampil' => ['nullable', 'integer', 'min:1'],
            'soal' => ['required', 'array', 'min:1'],
            'soal.*.id_soal' => ['required', 'integer', 'exists:bank_soal,id_soal'],
            'soal.*.bobot_nilai' => ['required', 'numeric', 'min:0'],
            'token' => ['nullable', 'string', 'max:10'],
        ], [
            'id_kelas.required' => 'Kelas wajib dipilih.',
            'id_kelas.exists' => 'Kelas yang dipilih tidak valid.',
            'id_mapel.required' => 'Mata pelajaran wajib dipilih.',
            'id_mapel.exists' => 'Mata pelajaran yang dipilih tidak valid.',
            'tipe_soal.required' => 'Judul atau tipe asesmen wajib diisi.',
            'jenis_asesmen.required' => 'Jenis asesmen wajib dipilih.',
            'jenis_asesmen.in' => 'Jenis asesmen harus berupa Pretest, Posttest, atau Ujian.',
            'waktu_mulai.required' => 'Waktu mulai wajib diisi.',
            'waktu_mulai.date' => 'Format waktu mulai tidak valid.',
            'waktu_selesai.required' => 'Waktu selesai wajib diisi.',
            'waktu_selesai.date' => 'Format waktu selesai tidak valid.',
            'waktu_selesai.after' => 'Waktu selesai harus setelah waktu mulai.',
            'durasi_menit.required' => 'Durasi ujian wajib diisi.',
            'durasi_menit.min' => 'Durasi ujian minimal 1 menit.',
            'maks_percobaan.integer' => 'Batas maksimal pengerjaan harus berupa angka bulat.',
            'maks_percobaan.min' => 'Batas maksimal pengerjaan ulang minimal 2 kali (1x awal + 1x ulang).',
            'maks_percobaan.max' => 'Batas maksimal pengerjaan tidak boleh lebih dari 100 kali.',
            'soal.required' => 'Pilih minimal satu soal untuk jadwal CBT ini.',
            'soal.min' => 'Pilih minimal satu soal untuk jadwal CBT ini.',
        ]);

        $guruId = $request->user()->guru->id_guru;
        $this->ensureGuruMengampuKelasDanMapel($guruId, (int) $data['id_kelas'], (int) $data['id_mapel']);

        $totalSoalDipilih = count($data['soal']);
        $jumlahSoalTampilRaw = array_key_exists('jumlah_soal_tampil', $data)
            ? (!empty($data['jumlah_soal_tampil']) ? (int) $data['jumlah_soal_tampil'] : null)
            : $sesi->jumlah_soal_tampil;
        if ($jumlahSoalTampilRaw !== null && $jumlahSoalTampilRaw > $totalSoalDipilih) {
            return response()->json([
                'message' => "Jumlah soal tampil acak ({$jumlahSoalTampilRaw}) tidak boleh melebihi total soal yang dipilih ({$totalSoalDipilih}).",
                'errors' => [
                    'jumlah_soal_tampil' => ["Jumlah soal tampil acak tidak boleh melebihi total soal yang dipilih ({$totalSoalDipilih})."],
                ],
            ], 422);
        }
        $jumlahSoalTampil = ($jumlahSoalTampilRaw !== null && $jumlahSoalTampilRaw < $totalSoalDipilih)
            ? $jumlahSoalTampilRaw
            : null;

        $sesiAsesmen = \Illuminate\Support\Facades\DB::transaction(function () use ($sesi, $data, $jumlahSoalTampil) {
            $previousMetode = $sesi->normalizedMetodePenilaian();
            $bolehUlang = (bool) ($data['boleh_ulang'] ?? $sesi->boleh_ulang);
            $maksPercobaan = $bolehUlang
                ? (array_key_exists('maks_percobaan', $data)
                    ? (!empty($data['maks_percobaan']) ? (int) $data['maks_percobaan'] : null)
                    : $sesi->maks_percobaan)
                : null;
            $metodePenilaian = $bolehUlang
                ? (array_key_exists('metode_penilaian', $data)
                    ? (($data['metode_penilaian'] === 'terbaru') ? 'terbaru' : 'tertinggi')
                    : $previousMetode)
                : 'tertinggi';
            $sesi->update([
                'id_kelas' => $data['id_kelas'],
                'id_mapel' => $data['id_mapel'],
                'tipe_soal' => $data['tipe_soal'],
                'jenis_asesmen' => $data['jenis_asesmen'],
                'waktu_mulai' => $data['waktu_mulai'],
                'waktu_selesai' => $data['waktu_selesai'],
                'durasi_menit' => $data['durasi_menit'],
                'target_bobot_total' => $data['target_bobot_total'] ?? $sesi->target_bobot_total ?? 100,
                'boleh_ulang' => $bolehUlang,
                'maks_percobaan' => $maksPercobaan,
                'metode_penilaian' => $metodePenilaian,
                'tampilkan_kunci' => $data['tampilkan_kunci'] ?? $sesi->tampilkan_kunci,
                'distribusi_paket' => $data['distribusi_paket'] ?? $sesi->distribusi_paket ?? false,
                'acak_soal' => $data['acak_soal'] ?? $sesi->acak_soal ?? false,
                'acak_opsi' => $data['acak_opsi'] ?? $sesi->acak_opsi ?? false,
                'jumlah_soal_tampil' => $jumlahSoalTampil,
                'token' => $data['token'] ?? $sesi->token,
            ]);

            $newSoalIds = collect($data['soal'])->pluck('id_soal')->toArray();
            
            // Hapus soal yang tidak dipilih lagi (jika ada)
            \App\Models\DetailSesiSoal::where('id_sesi', $sesi->id_sesi)
                ->whereNotIn('id_soal', $newSoalIds)
                ->delete();

            // Update bobot jika soal sudah ada, buat baru jika belum ada
            foreach ($data['soal'] as $soal) {
                \App\Models\DetailSesiSoal::updateOrCreate(
                    ['id_sesi' => $sesi->id_sesi, 'id_soal' => $soal['id_soal']],
                    ['bobot_nilai' => $soal['bobot_nilai']]
                );
            }

            // Sinkronisasi ulang skor seluruh siswa jika metode pengambilan nilai berubah
            if ($previousMetode !== $metodePenilaian) {
                PercobaanCbt::syncAllStudentsForSession($sesi->id_sesi, $metodePenilaian);
            }

            return $sesi->load('bankSoal');
        });

        return response()->json($sesiAsesmen);
    }

    /**
     * Menghapus jadwal sesi CBT beserta relasi terkait (khusus guru pengampu).
     */
    public function sesiAsesmenDestroy(Request $request, int $id_sesi): JsonResponse
    {
        $guruId = $request->user()->guru->id_guru;
        $sesi = SesiAsesmen::findOrFail($id_sesi);

        $this->ensureGuruBolehKelolaSesi(
            $guruId,
            $sesi,
            'Anda tidak memiliki izin untuk menghapus jadwal CBT mata pelajaran guru lain (Mode Pantau Wali Kelas).'
        );

        try {
            $sesi->delete();
            return response()->json(null, 204);
        } catch (\Illuminate\Database\QueryException $e) {
            if ($e->getCode() == 23000) {
                return response()->json(['message' => 'Sesi Asesmen tidak bisa dihapus karena sudah memiliki data riwayat pengerjaan siswa.'], 400);
            }
            throw $e;
        }
    }

    public function beritaAcaraIndex(Request $request): JsonResponse
    {
        $guruId = $request->user()->guru->id_guru;

        return response()->json(
            BeritaAcara::query()
                ->with(['kelas', 'mataPelajaran'])
                ->where('id_guru', $guruId)
                ->latest('tanggal')
                ->latest('id_berita_acara')
                ->paginate(15)
        );
    }

    public function catatanPrivatStore(Request $request): JsonResponse
    {
        $data = $request->validate([
            'id_siswa' => ['required', 'integer', 'exists:siswa,id_siswa'],
            'tanggal' => ['required', 'date'],
            'isi_pesan' => ['required', 'string'],
        ]);

        $data['id_guru'] = $request->user()->guru->id_guru;

        return response()->json(CatatanPrivat::create($data), 201);
    }

    public function apresiasiStore(Request $request): JsonResponse
    {
        $data = $request->validate([
            'id_siswa' => ['required', 'integer', 'exists:siswa,id_siswa'],
            'tanggal' => ['required', 'date'],
            'jenis_badge' => ['required', 'string', 'max:255'],
            'topik_materi' => ['required', 'string', 'max:255'],
        ]);

        $data['id_guru'] = $request->user()->guru->id_guru;

        return response()->json(Apresiasi::create($data), 201);
    }

    public function analisisDiagnostikIndex(Request $request): JsonResponse
    {
        $query = AnalisisDiagnostik::query()->with(['siswa', 'sesiAsesmen.mataPelajaran', 'sesiAsesmen.kelas']);

        // Scope to teacher's classes/mapel
        $guruId = $request->user()->guru->id_guru;
        $query->whereHas('sesiAsesmen', function ($q) use ($guruId) {
            $this->scopeGuruSesiAsesmen($q, $guruId);
        });

        if ($request->filled('id_sesi')) {
            $query->where('id_sesi', $request->integer('id_sesi'));
        }

        if ($request->filled('search')) {
            $search = $request->input('search');
            $query->whereHas('siswa', function ($q) use ($search) {
                $q->where('nama_lengkap', 'LIKE', "%{$search}%");
            });
        }

        if ($request->filled('id_kelas') && $request->input('id_kelas') !== 'all') {
            $idKelas = $request->integer('id_kelas');
            $query->whereHas('sesiAsesmen', function ($q) use ($idKelas) {
                $q->where('id_kelas', $idKelas);
            });
        }

        if ($request->filled('id_mapel') && $request->input('id_mapel') !== 'all') {
            $idMapel = $request->integer('id_mapel');
            $query->whereHas('sesiAsesmen', function ($q) use ($idMapel) {
                $q->where('id_mapel', $idMapel);
            });
        }

        if ($request->filled('tipe_soal') && $request->input('tipe_soal') !== 'all') {
            $tipeSoal = $request->input('tipe_soal');
            $query->whereHas('sesiAsesmen', function ($q) use ($tipeSoal) {
                $q->where('tipe_soal', $tipeSoal);
            });
        }

        return response()->json($query->latest('tanggal_generate')->paginate(15));
    }

    public function analisisDiagnostikShow(int $id_analisis): JsonResponse
    {
        $analisis = AnalisisDiagnostik::query()
            ->with(['siswa', 'sesiAsesmen.mataPelajaran', 'sesiAsesmen.kelas'])
            ->findOrFail($id_analisis);

        $geminiService = app(\App\Services\GeminiService::class);
        $rekapData = $geminiService->buildRekapCognitive($analisis->id_siswa, $analisis->id_sesi);

        $analisisArray = $analisis->toArray();
        $analisisArray['rekap_kognitif'] = $rekapData['rekap_level_kognitif'] ?? null;

        return response()->json(['data' => $analisisArray]);
    }

    /**
     * Menyediakan data Dashboard Guru: kartu KPI, jadwal ujian mendatang, dan 5 jenis grafik ringkasan.
     */
    public function dashboardSummary(Request $request): JsonResponse
    {
        $guruId = $request->user()->guru->id_guru;

        $penugasan = PenugasanPembelajaran::query()
            ->with(['kelas', 'mataPelajaran'])
            ->where('id_guru', $guruId)
            ->where('is_aktif', true)
            ->get();

        $waliKelas = Kelas::query()
            ->where('id_guru_wali', $guruId)
            ->get();

        $kelasIds = $penugasan
            ->pluck('id_kelas')
            ->merge($waliKelas->pluck('id_kelas'))
            ->unique()
            ->values();

        $mapelIds = $penugasan->pluck('id_mapel')->unique()->values();

        $now = now();
        $activeOrUpcomingScope = function ($q) use ($now) {
            $q->where('waktu_selesai', '>=', $now)
                ->orWhere(function ($sub) use ($now) {
                    $sub->whereNull('waktu_selesai')
                        ->where('waktu_mulai', '>=', $now);
                });
        };

        $upcomingSchedules = SesiAsesmen::query()
            ->with(['kelas', 'mataPelajaran'])
            ->where(function ($q) use ($guruId) {
                $this->scopeGuruSesiAsesmen($q, $guruId);
            })
            ->where($activeOrUpcomingScope)
            ->orderBy('waktu_mulai')
            ->limit(5)
            ->get()
            ->map(fn(SesiAsesmen $sesi): array => [
                'title' => 'Jadwal Ujian - ' . $sesi->kelas?->nama_kelas,
                'meta' => optional($sesi->waktu_mulai)?->format('d/m/Y') . ' - ' . ucfirst($sesi->jenis_asesmen) . ' (' . $sesi->tipe_soal . ') | ' . ($sesi->mataPelajaran?->nama_mapel ?? '-'),
                'note' => ($sesi->waktu_mulai && $sesi->waktu_mulai->lte($now) && $sesi->waktu_selesai)
                    ? 'Sedang berlangsung s/d ' . optional($sesi->waktu_selesai)?->format('d/m H:i') . ' WIB'
                    : 'Mulai ' . optional($sesi->waktu_mulai)?->format('H:i') . ' WIB',
            ]);

        $ujianAktifQuery = SesiAsesmen::query()
            ->where(function ($q) use ($guruId) {
                $this->scopeGuruSesiAsesmen($q, $guruId);
            })
            ->where($activeOrUpcomingScope);

        $sesiIds = SesiAsesmen::query()->where(function ($q) use ($guruId) {
            $this->scopeGuruSesiAsesmen($q, $guruId);
        })->pluck('id_sesi');

        $tahunBerjalan = (int) date('Y');
        $ujianPerBulanRaw = SesiAsesmen::query()
            ->whereIn('id_sesi', $sesiIds)
            ->whereNotNull('waktu_mulai')
            ->whereYear('waktu_mulai', $tahunBerjalan)
            ->selectRaw(DB::getDefaultConnection() === 'sqlite' || DB::connection()->getDriverName() === 'sqlite' ? "CAST(strftime('%m', waktu_mulai) AS INTEGER) as bulan, COUNT(*) as total" : 'MONTH(waktu_mulai) as bulan, COUNT(*) as total')
            ->groupBy('bulan')
            ->pluck('total', 'bulan')
            ->toArray();
        $ujianPerBulan = [];
        $months = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
        $shortMonths = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
        for ($i = 1; $i <= 12; $i++) {
            $ujianPerBulan[] = [
                'point_key' => 'bulan_' . $i,
                'name' => $months[$i - 1],
                'short_name' => $shortMonths[$i - 1],
                'tahun' => $tahunBerjalan,
                'value' => (int) ($ujianPerBulanRaw[$i] ?? 0),
            ];
        }

        $rataRataPerKelasRaw = \App\Models\AnalisisDiagnostik::query()
            ->join('sesi_asesmen', 'analisis_diagnostik.id_sesi', '=', 'sesi_asesmen.id_sesi')
            ->join('kelas', 'sesi_asesmen.id_kelas', '=', 'kelas.id_kelas')
            ->whereIn('sesi_asesmen.id_sesi', $sesiIds)
            ->selectRaw('kelas.id_kelas, kelas.nama_kelas, kelas.tahun_ajaran, AVG(analisis_diagnostik.skor_total) as rata_rata, COUNT(analisis_diagnostik.id_analisis) as total_analisis')
            ->groupBy('kelas.id_kelas', 'kelas.nama_kelas', 'kelas.tahun_ajaran')
            ->orderByDesc('kelas.tahun_ajaran')
            ->orderBy('kelas.nama_kelas')
            ->get();

        $rataRataPerKelas = $rataRataPerKelasRaw->map(function ($row): array {
            return [
                'point_key' => 'kelas_' . $row->id_kelas,
                'id_kelas' => (int) $row->id_kelas,
                'name' => $row->nama_kelas,
                'tahun_ajaran' => $row->tahun_ajaran,
                'jumlah_data' => (int) $row->total_analisis,
                'value' => round((float) $row->rata_rata, 2),
            ];
        })->values()->all();

        $kognitifSoalRaw = BankSoal::query()
            ->where('created_by', $request->user()->id_pengguna)
            ->selectRaw('level_kognitif, COUNT(*) as total')
            ->groupBy('level_kognitif')
            ->pluck('total', 'level_kognitif');

        $bloomDescriptions = [
            'C1' => 'Mengingat',
            'C2' => 'Memahami',
            'C3' => 'Menerapkan',
            'C4' => 'Menganalisis',
            'C5' => 'Mengevaluasi',
            'C6' => 'Mencipta',
        ];

        $kognitifSoal = collect(['C1', 'C2', 'C3', 'C4', 'C5', 'C6'])->map(function ($c) use ($kognitifSoalRaw, $bloomDescriptions) {
            return [
                'name' => $c,
                'label' => $c . ' — ' . ($bloomDescriptions[$c] ?? $c),
                'description' => $bloomDescriptions[$c] ?? null,
                'value' => (int) ($kognitifSoalRaw[$c] ?? 0),
            ];
        })->filter(fn ($v) => $v['value'] > 0)->values()->toArray();

        $siswaPerKelasRaw = Kelas::query()
            ->whereIn('id_kelas', $kelasIds)
            ->withCount(['kelasSiswa as total_siswa' => function ($q) {
                $q->where('kelas_siswa.is_aktif', true);
            }])
            ->orderByDesc('tahun_ajaran')
            ->orderBy('nama_kelas')
            ->get();

        $siswaPerKelas = $siswaPerKelasRaw->map(function ($k): array {
            return [
                'point_key' => 'kelas_' . $k->id_kelas,
                'id_kelas' => (int) $k->id_kelas,
                'name' => $k->nama_kelas,
                'tahun_ajaran' => $k->tahun_ajaran,
                'value' => (int) $k->total_siswa,
            ];
        })->values()->toArray();

        $apresiasiRaw = Apresiasi::query()->where('id_guru', $guruId)->count();
        $catatanRaw = CatatanPrivat::query()->where('id_guru', $guruId)->count();
        $apresiasi = [
            ['name' => 'Lencana / Apresiasi', 'value' => (int) $apresiasiRaw],
            ['name' => 'Catatan Pribadi', 'value' => (int) $catatanRaw],
        ];

        return response()->json([
            'cards' => [
                'total_kelas' => $kelasIds->count(),
                'total_bank_soal' => BankSoal::query()->where('created_by', $request->user()->id_pengguna)->count(),
                'total_penugasan' => $penugasan->count(),
                'ujian_aktif' => $ujianAktifQuery->count(),
                'total_berita_acara' => BeritaAcara::query()->where('id_guru', $guruId)->count(),
            ],
            'chart' => [
                'ujian_per_bulan' => $ujianPerBulan,
                'rata_rata_per_kelas' => $rataRataPerKelas,
                'kognitif_soal' => $kognitifSoal,
                'siswa_per_kelas' => $siswaPerKelas,
                'apresiasi' => $apresiasi,
            ],
            'upcoming_schedules' => $upcomingSchedules,
            'teaching_assignments' => $penugasan->map(fn(PenugasanPembelajaran $assignment): array => [
                'id_penugasan_pembelajaran' => $assignment->id_penugasan_pembelajaran,
                'nama_kelas' => $assignment->kelas?->nama_kelas,
                'nama_mapel' => $assignment->mataPelajaran?->nama_mapel,
                'tahun_ajaran' => $assignment->tahun_ajaran,
            ])->values(),
            'quick_tips' => [
                'Pastikan penugasan guru-mapel-kelas aktif sebelum membuat bank soal.',
                'Gunakan berita acara untuk dokumentasi kelas harian.',
                'Pantau analisis diagnostik untuk melihat kelemahan siswa.',
            ],
        ]);
    }

    /**
     * Menyediakan data halaman Analitik Guru: Tren Nilai Individu (cakupan 'kelas' atau longitudinal
     * lintas kelas 'semua' X-XII), jejak kelas siswa, diagnostik AI, dan grafik Ketuntasan KKM.
     */
    public function analyticsData(Request $request): JsonResponse
    {
        $guruId = $request->user()->guru->id_guru;
        $id_kelas = $request->query('id_kelas');
        $id_siswa = $request->query('id_siswa');
        $scope = $request->query('scope') === 'semua' ? 'semua' : 'kelas';

        // 1. Tren Nilai Individu (mendukung cakupan per kelas saat ini atau lintas kelas X-XII)
        $trenNilai = [];
        $riwayatKelasSiswa = [];
        $diagnostikSiswa = null;

        if ($id_siswa) {
            $guruKelasIds = Kelas::where('id_guru_wali', $guruId)
                ->pluck('id_kelas')
                ->merge(PenugasanPembelajaran::where('id_guru', $guruId)->pluck('id_kelas'))
                ->unique()
                ->values();

            $hasStudentAccess = $guruKelasIds->isNotEmpty()
                && KelasSiswa::where('id_siswa', $id_siswa)
                    ->whereIn('id_kelas', $guruKelasIds)
                    ->exists();

            if ($hasStudentAccess) {
                $riwayatKelasSiswa = KelasSiswa::query()
                    ->with('kelas')
                    ->where('id_siswa', $id_siswa)
                    ->orderBy('tahun_ajaran', 'asc')
                    ->orderBy('tanggal_masuk', 'asc')
                    ->orderBy('id_kelas_siswa', 'asc')
                    ->get()
                    ->map(fn (KelasSiswa $ks): array => [
                        'id_kelas' => $ks->id_kelas,
                        'nama_kelas' => $ks->kelas?->nama_kelas,
                        'tahun_ajaran' => $ks->tahun_ajaran ?: $ks->kelas?->tahun_ajaran,
                        'is_aktif' => (bool) $ks->is_aktif,
                    ])
                    ->values()
                    ->all();

                if ($scope === 'semua' || $id_kelas) {
                    $trenQuery = AnalisisDiagnostik::query()
                        ->join('sesi_asesmen', 'analisis_diagnostik.id_sesi', '=', 'sesi_asesmen.id_sesi')
                        ->join('mata_pelajaran', 'sesi_asesmen.id_mapel', '=', 'mata_pelajaran.id_mapel')
                        ->join('kelas', 'sesi_asesmen.id_kelas', '=', 'kelas.id_kelas')
                        ->where('analisis_diagnostik.id_siswa', $id_siswa);

                    if ($scope === 'kelas') {
                        $trenQuery->where('sesi_asesmen.id_kelas', $id_kelas)
                            ->where(function ($q) use ($guruId) {
                                $this->scopeGuruSesiAsesmen($q, $guruId);
                            });
                    }

                    $analisisSiswa = $trenQuery
                        ->orderBy('sesi_asesmen.waktu_mulai', 'asc')
                        ->orderBy('analisis_diagnostik.tanggal_generate', 'asc')
                        ->orderBy('analisis_diagnostik.id_analisis', 'asc')
                        ->get([
                            'analisis_diagnostik.id_analisis',
                            'analisis_diagnostik.skor_total',
                            'analisis_diagnostik.tanggal_generate',
                            'sesi_asesmen.id_sesi',
                            'sesi_asesmen.jenis_asesmen',
                            'sesi_asesmen.tipe_soal',
                            'mata_pelajaran.nama_mapel',
                            'sesi_asesmen.waktu_mulai',
                            'kelas.nama_kelas',
                            'kelas.tahun_ajaran',
                        ]);

                    foreach ($analisisSiswa as $js) {
                        $tanggalLabel = $js->waktu_mulai ? date('d/m/y', strtotime((string) $js->waktu_mulai)) : '-';
                        $tanggalPendek = $js->waktu_mulai ? date('d/m', strtotime((string) $js->waktu_mulai)) : '-';
                        $trenNilai[] = [
                            'point_key' => 'analisis_' . $js->id_analisis,
                            'id_analisis' => (int) $js->id_analisis,
                            'id_sesi' => (int) $js->id_sesi,
                            'name' => $scope === 'semua'
                                ? trim(($js->nama_kelas ? "[{$js->nama_kelas}] " : '') . $tanggalLabel . ' - ' . $js->nama_mapel)
                                : $tanggalLabel . ' - ' . $js->nama_mapel,
                            'value' => round((float) $js->skor_total, 2),
                            'full_name' => ucfirst((string) $js->jenis_asesmen),
                            'tipe_soal' => $js->tipe_soal,
                            'nama_kelas' => $js->nama_kelas,
                            'tahun_ajaran' => $js->tahun_ajaran,
                            'nama_mapel' => $js->nama_mapel,
                            'tanggal' => $tanggalLabel,
                            'tanggal_pendek' => $tanggalPendek,
                        ];
                    }
                }

                if ($scope === 'semua') {
                    $diagnostikSiswa = AnalisisDiagnostik::query()
                        ->with(['siswa', 'sesiAsesmen.mataPelajaran', 'sesiAsesmen.kelas'])
                        ->where('id_siswa', $id_siswa)
                        ->latest('tanggal_generate')
                        ->limit(4)
                        ->get()
                        ->values()
                        ->all();
                }
            }
        }

        // 2. Ketuntasan Belajar per Kelas (semua Mapel yang diampu guru di kelas tersebut)
        $ketuntasan = [];
        if ($id_kelas) {
            // Ambil daftar siswa aktif di kelas ini agar perhitungan tuntas + remedial + belum mengerjakan selalu konsisten
            $aktifSiswaIds = KelasSiswa::where('id_kelas', $id_kelas)
                ->where('is_aktif', true)
                ->pluck('id_siswa');
            $totalSiswa = $aktifSiswaIds->count();

            // Dapatkan KKM untuk tiap penugasan di kelas ini
            $penugasan = PenugasanPembelajaran::query()
                ->with('mataPelajaran')
                ->where('id_kelas', $id_kelas)
                ->where('id_guru', $guruId)
                ->where('is_aktif', true)
                ->get();
                
            foreach ($penugasan as $p) {
                $kkm = $p->nilai_kkm ?? 75; // Default 75
                
                // Ambil rata-rata nilai tiap siswa aktif untuk mapel ini di kelas ini
                $nilaiSiswa = $totalSiswa > 0
                    ? AnalisisDiagnostik::query()
                        ->join('sesi_asesmen', 'analisis_diagnostik.id_sesi', '=', 'sesi_asesmen.id_sesi')
                        ->where('sesi_asesmen.id_kelas', $id_kelas)
                        ->where('sesi_asesmen.id_mapel', $p->id_mapel)
                        ->whereIn('analisis_diagnostik.id_siswa', $aktifSiswaIds)
                        ->select('analisis_diagnostik.id_siswa')
                        ->selectRaw('AVG(analisis_diagnostik.skor_total) as rata_rata')
                        ->groupBy('analisis_diagnostik.id_siswa')
                        ->get()
                    : collect();
                    
                $lulus = 0;
                $remedial = 0;
                
                foreach ($nilaiSiswa as $n) {
                    if ($n->rata_rata >= $kkm) {
                        $lulus++;
                    } else {
                        $remedial++;
                    }
                }
                
                $belumMengerjakan = max(0, $totalSiswa - ($lulus + $remedial));
                
                if ($totalSiswa > 0) {
                    $ketuntasan[] = [
                        'name' => $p->mataPelajaran->nama_mapel,
                        'Tuntas' => $lulus,
                        'Remedial' => $remedial,
                        'Belum Mengerjakan' => $belumMengerjakan,
                        'KKM' => $kkm
                    ];
                }
            }
        }

        return response()->json([
            'scope' => $scope,
            'tren_nilai' => $trenNilai,
            'riwayat_kelas_siswa' => $riwayatKelasSiswa,
            'diagnostik_siswa' => $diagnostikSiswa,
            'ketuntasan' => $ketuntasan
        ]);
    }

    /**
     * Memperbarui standar nilai KKM pada penugasan pembelajaran milik guru.
     */
    public function updateKkm(Request $request, int $id_penugasan): JsonResponse
    {
        $guruId = $request->user()->guru->id_guru;
        
        $penugasan = PenugasanPembelajaran::query()
            ->where('id_guru', $guruId)
            ->findOrFail($id_penugasan);
            
        $data = $request->validate([
            'nilai_kkm' => ['required', 'integer', 'min:0', 'max:100']
        ]);
        
        $penugasan->update(['nilai_kkm' => $data['nilai_kkm']]);
        
        return response()->json([
            'message' => 'Nilai KKM berhasil diperbarui.',
            'penugasan' => $penugasan
        ]);
    }

    /**
     * Mengambil log pelanggaran anti-cheat CBT untuk sesi tertentu (dapat diakses pengampu & wali kelas).
     */
    public function getLogPelanggaran(Request $request, int $id_sesi): JsonResponse
    {
        $guruId = $request->user()->guru->id_guru;
        $query = SesiAsesmen::where('id_sesi', $id_sesi);
        $this->scopeGuruSesiAsesmen($query, $guruId);
        $query->firstOrFail();

        $logs = \App\Models\LogPelanggaranCbt::with(['siswa', 'sesiAsesmen'])
            ->where('id_sesi', $id_sesi)
            ->latest()
            ->get();

        return response()->json($logs);
    }

    /**
     * Membuka kunci (unlock) siswa yang terblokir pelanggaran CBT (is_resolved = true)
     * agar siswa dapat melanjutkan ujian; diizinkan bagi guru pengampu maupun wali kelas.
     */
    public function unlockSiswaCbt(Request $request, int $id_sesi, int $id_siswa): JsonResponse
    {
        $guruId = $request->user()->guru->id_guru;
        $query = SesiAsesmen::where('id_sesi', $id_sesi);
        $this->scopeGuruSesiAsesmen($query, $guruId);
        $query->firstOrFail();

        $updated = \App\Models\LogPelanggaranCbt::where('id_sesi', $id_sesi)
            ->where('id_siswa', $id_siswa)
            ->update(['is_resolved' => true]);

        \Illuminate\Support\Facades\Log::info("Unlock Siswa CBT: sesi={$id_sesi}, siswa={$id_siswa}, rows_updated={$updated}");

        return response()->json([
            'message' => 'Status ujian siswa berhasil dibuka kuncinya. Siswa dapat melanjutkan ujian.',
            'rows_updated' => $updated
        ]);
    }

    /**
     * Membuka atau memperbarui akses ujian susulan per-siswa (single maupun batch)
     * tanpa mengubah jadwal utama sesi_asesmen.
     */
    public function upsertAksesSusulan(Request $request, int $id_sesi): JsonResponse
    {
        $guruId = $request->user()->guru->id_guru;
        $sesi = SesiAsesmen::findOrFail($id_sesi);
        $this->ensureGuruBolehKelolaSesi(
            $guruId,
            $sesi,
            'Anda hanya memiliki akses pantau (read-only) dan tidak dapat membuka akses susulan untuk sesi guru lain.'
        );

        $data = $request->validate([
            'siswa_ids' => ['required', 'array', 'min:1'],
            'siswa_ids.*' => ['required', 'integer', 'distinct'],
            'waktu_mulai_susulan' => ['required', 'date'],
            'waktu_selesai_susulan' => ['required', 'date', 'after:waktu_mulai_susulan'],
            'mode_kuota' => ['nullable', Rule::in(['batasi', 'ikuti_sesi'])],
            'kuota_percobaan_susulan' => ['nullable', 'integer', 'min:1', 'max:20'],
            'catatan' => ['nullable', 'string', 'max:255'],
        ]);

        $siswaIds = array_values(array_unique(array_map('intval', $data['siswa_ids'])));
        $validSiswaIds = KelasSiswa::query()
            ->where('id_kelas', $sesi->id_kelas)
            ->where('is_aktif', true)
            ->whereIn('id_siswa', $siswaIds)
            ->pluck('id_siswa')
            ->map(fn ($id) => (int) $id)
            ->all();

        $invalidIds = array_diff($siswaIds, $validSiswaIds);
        if (!empty($invalidIds)) {
            return response()->json([
                'message' => 'Terdapat siswa yang bukan anggota aktif kelas pada sesi ujian ini.',
            ], 422);
        }

        $modeKuota = $data['mode_kuota'] ?? 'batasi';
        $kuotaSusulan = $modeKuota === 'batasi'
            ? (int) ($data['kuota_percobaan_susulan'] ?? 1)
            : (!empty($data['kuota_percobaan_susulan']) ? (int) $data['kuota_percobaan_susulan'] : null);
        $catatan = isset($data['catatan']) && trim((string) $data['catatan']) !== ''
            ? trim((string) $data['catatan'])
            : null;
        $penggunaId = $request->user()->id_pengguna;

        $percobaanCounts = PercobaanCbt::query()
            ->where('id_sesi', $id_sesi)
            ->whereIn('id_siswa', $siswaIds)
            ->selectRaw('id_siswa, COUNT(*) as total')
            ->groupBy('id_siswa')
            ->pluck('total', 'id_siswa');

        $analisisIds = AnalisisDiagnostik::query()
            ->where('id_sesi', $id_sesi)
            ->whereIn('id_siswa', $siswaIds)
            ->pluck('id_siswa')
            ->map(fn ($id) => (int) $id)
            ->all();

        $savedRecords = [];
        DB::transaction(function () use (
            $id_sesi,
            $siswaIds,
            $data,
            $modeKuota,
            $kuotaSusulan,
            $catatan,
            $penggunaId,
            $percobaanCounts,
            $analisisIds,
            &$savedRecords
        ) {
            foreach ($siswaIds as $idSiswa) {
                $existing = AksesSusulanCbt::where('id_sesi', $id_sesi)
                    ->where('id_siswa', $idSiswa)
                    ->first();

                $countNow = (int) ($percobaanCounts[$idSiswa] ?? 0);
                if ($countNow === 0 && in_array($idSiswa, $analisisIds, true)) {
                    $countNow = 1;
                }

                // Pertahankan percobaan_awal jika sedang mengedit jadwal susulan aktif yang belum dipakai,
                // namun perbarui snapshot jika akses baru dibuka atau dibuka kembali setelah sebelumnya selesai/dicabut.
                $percobaanAwal = $countNow;
                if ($existing && $existing->is_aktif && $existing->diikuti_pada === null) {
                    $percobaanAwal = min((int) $existing->percobaan_awal, $countNow);
                }

                if ($existing) {
                    $existing->forceFill([
                        'waktu_mulai_susulan' => $data['waktu_mulai_susulan'],
                        'waktu_selesai_susulan' => $data['waktu_selesai_susulan'],
                        'mode_kuota' => $modeKuota,
                        'kuota_percobaan_susulan' => $kuotaSusulan,
                        'percobaan_awal' => $percobaanAwal,
                        'is_aktif' => true,
                        'catatan' => $catatan,
                        'dibuka_oleh' => $penggunaId,
                    ])->save();
                    $savedRecords[] = $existing;
                } else {
                    $savedRecords[] = AksesSusulanCbt::create([
                        'id_sesi' => $id_sesi,
                        'id_siswa' => $idSiswa,
                        'waktu_mulai_susulan' => $data['waktu_mulai_susulan'],
                        'waktu_selesai_susulan' => $data['waktu_selesai_susulan'],
                        'mode_kuota' => $modeKuota,
                        'kuota_percobaan_susulan' => $kuotaSusulan,
                        'percobaan_awal' => $percobaanAwal,
                        'is_aktif' => true,
                        'catatan' => $catatan,
                        'dibuka_oleh' => $penggunaId,
                    ]);
                }
            }
        });

        return response()->json([
            'message' => count($savedRecords) === 1
                ? 'Akses ujian susulan berhasil disimpan.'
                : 'Akses ujian susulan berhasil disimpan untuk ' . count($savedRecords) . ' siswa.',
            'data' => $savedRecords,
        ], 200);
    }

    /**
     * Mencabut akses ujian susulan seorang siswa.
     * Jika siswa sudah pernah mengikuti ujian susulan (diikuti_pada terisi),
     * akses dinonaktifkan (is_aktif = false) agar penanda riwayat susulan tetap tersimpan permanen.
     */
    public function revokeAksesSusulan(Request $request, int $id_sesi, int $id_siswa): JsonResponse
    {
        $guruId = $request->user()->guru->id_guru;
        $sesi = SesiAsesmen::findOrFail($id_sesi);
        $this->ensureGuruBolehKelolaSesi(
            $guruId,
            $sesi,
            'Anda hanya memiliki akses pantau (read-only) dan tidak dapat mencabut akses susulan untuk sesi guru lain.'
        );

        $akses = AksesSusulanCbt::where('id_sesi', $id_sesi)
            ->where('id_siswa', $id_siswa)
            ->first();

        if (!$akses) {
            return response()->json(['message' => 'Data akses susulan siswa tidak ditemukan.'], 404);
        }

        if ($akses->diikuti_pada !== null) {
            $akses->forceFill(['is_aktif' => false])->save();
            return response()->json([
                'message' => 'Akses susulan ditutup. Penanda riwayat bahwa siswa pernah mengikuti ujian susulan tetap dipertahankan.',
                'preserved_history' => true,
            ]);
        }

        $akses->delete();

        return response()->json([
            'message' => 'Akses ujian susulan siswa berhasil dicabut.',
            'preserved_history' => false,
        ]);
    }

    protected function ensureGuruMengampuMapel(int $guruId, int $idMapel): void
    {
        $exists = PenugasanPembelajaran::query()
            ->where('id_guru', $guruId)
            ->where('id_mapel', $idMapel)
            ->where('is_aktif', true)
            ->exists();

        if (!$exists) {
            abort(response()->json([
                'message' => 'Guru belum ditugaskan untuk mengampu mata pelajaran ini.',
            ], 422));
        }
    }

    /**
     * Memeriksa apakah guru benar-benar mengampu pasangan kelas + mapel tertentu
     * (digunakan membedakan guru pengampu penuh vs wali kelas mode pantau read-only).
     */
    protected function isGuruMengampuKelasDanMapel(int $guruId, int $idKelas, int $idMapel): bool
    {
        return PenugasanPembelajaran::query()
            ->where('id_guru', $guruId)
            ->where('id_kelas', $idKelas)
            ->where('id_mapel', $idMapel)
            ->where('is_aktif', true)
            ->exists();
    }

    /**
     * Penjaga otorisasi backend: mengembalikan 403 Forbidden jika Wali Kelas mencoba
     * mengubah/menghapus/menilai sesi CBT mata pelajaran milik guru lain.
     */
    protected function ensureGuruBolehKelolaSesi(
        int $guruId,
        SesiAsesmen $sesi,
        string $message = 'Anda hanya memiliki akses pantau (read-only) untuk jadwal CBT mata pelajaran guru lain.'
    ): void {
        if (!$this->isGuruMengampuKelasDanMapel($guruId, (int) $sesi->id_kelas, (int) $sesi->id_mapel)) {
            abort(response()->json([
                'message' => $message,
            ], 403));
        }
    }

    protected function ensureGuruMengampuKelasDanMapel(int $guruId, int $idKelas, int $idMapel): void
    {
        if (!$this->isGuruMengampuKelasDanMapel($guruId, $idKelas, $idMapel)) {
            abort(response()->json([
                'message' => 'Guru belum ditugaskan untuk kelas dan mata pelajaran tersebut.',
            ], 422));
        }
    }

    protected function validateKehadiranLengkap(int $idKelas, array $kehadiran): void
    {
        $aktifSiswaIds = KelasSiswa::query()
            ->where('id_kelas', $idKelas)
            ->where('is_aktif', true)
            ->pluck('id_siswa')
            ->map(fn($item) => (int) $item)
            ->values();

        if ($aktifSiswaIds->isEmpty()) {
            abort(response()->json([
                'message' => 'Kelas belum memiliki siswa aktif untuk dicatat pada berita acara.',
            ], 422));
        }

        $submittedIds = collect($kehadiran)
            ->pluck('id_siswa')
            ->map(fn($item) => (int) $item)
            ->values();

        if ($submittedIds->count() !== $submittedIds->unique()->count()) {
            abort(response()->json([
                'message' => 'Data kehadiran tidak boleh memiliki siswa duplikat.',
            ], 422));
        }

        $missingIds = $aktifSiswaIds->diff($submittedIds)->values();

        if ($missingIds->isNotEmpty()) {
            abort(response()->json([
                'message' => 'Presensi tidak lengkap. Semua siswa aktif di kelas harus dicatat kehadirannya.',
            ], 422));
        }

        $invalidIds = $submittedIds->diff($aktifSiswaIds)->values();

        if ($invalidIds->isNotEmpty()) {
            abort(response()->json([
                'message' => 'Terdapat siswa yang tidak termasuk kelas aktif ini pada data kehadiran.',
            ], 422));
        }
    }

    protected function scopeGuruSesiAsesmen($query, int $guruId): void
    {
        $waliKelasIds = Kelas::where('id_guru_wali', $guruId)->pluck('id_kelas')->toArray();
        $penugasan = PenugasanPembelajaran::where('id_guru', $guruId)->get(['id_kelas', 'id_mapel']);

        $query->where(function ($q) use ($waliKelasIds, $penugasan) {
            if (!empty($waliKelasIds)) {
                $q->orWhereIn('sesi_asesmen.id_kelas', $waliKelasIds);
            }

            foreach ($penugasan as $tugas) {
                $q->orWhere(function ($sq) use ($tugas) {
                    $sq->where('sesi_asesmen.id_kelas', $tugas->id_kelas)
                        ->where('sesi_asesmen.id_mapel', $tugas->id_mapel);
                });
            }

            if (empty($waliKelasIds) && $penugasan->isEmpty()) {
                $q->whereRaw('1 = 0');
            }
        });
    }
}