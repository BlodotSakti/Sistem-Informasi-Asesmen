<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\AksesSusulanCbt;
use App\Models\AnalisisDiagnostik;
use App\Models\Apresiasi;
use App\Models\BeritaAcara;
use App\Models\CatatanPrivat;
use App\Models\KelasSiswa;
use App\Models\JawabanSiswa;
use App\Models\PenugasanPembelajaran;
use App\Models\PercobaanCbt;
use App\Models\SesiAsesmen;
use App\Jobs\GenerateAnalisisDiagnostikJob;
use App\Services\GeminiService;
use App\Support\MathNormalizer;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/**
 * Controller API Ruang Kerja Siswa.
 * Menangani dashboard siswa, daftar sesi CBT aktif, pengerjaan ujian CBT (distribusi paket,
 * perpanjangan token otomatis, auto-save, anti-cheat), penilaian otomatis PG/PGK/Esai AI,
 * pemicu analisis diagnostik Gemini AI, serta riwayat CBT & pembelajaran lintas tahun ajaran.
 */
class SiswaController extends Controller
{
    /**
     * Mengambil daftar sesi asesmen CBT yang aktif/tersedia untuk kelas aktif siswa.
     */
    public function activeSessions(Request $request): JsonResponse
    {
        $siswa = $request->user()->siswa;
        $idKelas = $siswa?->kelasAktifAssignment?->id_kelas;
        $idSiswa = $siswa?->id_siswa;

        $query = SesiAsesmen::query()
            ->with(['kelas', 'mataPelajaran', 'detailSesiSoal.bankSoal'])
            ->latest('waktu_mulai');

        if ($idKelas) {
            $query->where('id_kelas', $idKelas);
        } else {
            $query->whereRaw('1 = 0');
        }

        $paginated = $query->paginate(15);

        // Add sudah_dikerjakan flag per session
        if ($idSiswa) {
            $sessionIds = $paginated->getCollection()->pluck('id_sesi')->unique()->values();

            $percobaanBySesi = PercobaanCbt::where('id_siswa', $idSiswa)
                ->whereIn('id_sesi', $sessionIds)
                ->get()
                ->groupBy('id_sesi');

            $analisisSesiIds = AnalisisDiagnostik::where('id_siswa', $idSiswa)
                ->whereIn('id_sesi', $sessionIds)
                ->pluck('id_sesi')
                ->toArray();

            $activeLocks = \App\Models\LogPelanggaranCbt::where('id_siswa', $idSiswa)
                ->whereIn('id_sesi', $sessionIds)
                ->where('is_resolved', false)
                ->pluck('id_sesi')
                ->toArray();

            $aksesSusulanBySesi = AksesSusulanCbt::where('id_siswa', $idSiswa)
                ->whereIn('id_sesi', $sessionIds)
                ->get()
                ->keyBy('id_sesi');

            $allDetailIds = $paginated->getCollection()->flatMap(function ($sesi) {
                return $sesi->detailSesiSoal->pluck('id_detail');
            })->unique()->values();

            $answeredDetailIds = JawabanSiswa::where('id_siswa', $idSiswa)
                ->whereIn('id_detail', $allDetailIds)
                ->pluck('id_detail')
                ->toArray();

            $paginated->getCollection()->transform(function ($sesi) use ($idSiswa, $percobaanBySesi, $analisisSesiIds, $answeredDetailIds, $activeLocks, $aksesSusulanBySesi) {
                $attemptCount = $percobaanBySesi->get($sesi->id_sesi)?->count() ?? 0;
                $resolved = $sesi->resolveSoalForSiswa($idSiswa, max(0, $attemptCount - 1));
                $sesiDetailIds = $resolved['details']->pluck('id_detail')->toArray();
                $answeredCount = count(array_intersect($sesiDetailIds, $answeredDetailIds));

                $isLocked = in_array($sesi->id_sesi, $activeLocks);
                // Siswa hanya dianggap "sudah dikerjakan" jika memang sudah pernah submit ujian ini
                // dan saat ini TIDAK sedang terkunci karena pelanggaran.
                // Jawaban draft auto-save tidak boleh membuat status menjadi 'Selesai' sebelum siswa menekan kumpul ujian.
                $hasSubmitted = ($attemptCount > 0 || in_array($sesi->id_sesi, $analisisSesiIds)) && !$isLocked;
                $effectiveAttempts = $isLocked ? $attemptCount : max($attemptCount, $hasSubmitted ? 1 : 0);

                $aksesSusulan = $aksesSusulanBySesi->get($sesi->id_sesi);
                $access = $sesi->resolveAccessForSiswa($attemptCount, $hasSubmitted, $aksesSusulan);
                $batasTercapai = !$isLocked && $access['batas_percobaan_tercapai'];

                $sesi->sudah_dikerjakan = $hasSubmitted;
                $sesi->is_locked = $isLocked;
                $sesi->jumlah_percobaan = $effectiveAttempts;
                $sesi->batas_percobaan_tercapai = $batasTercapai;
                $sesi->maks_percobaan_efektif = $access['effective_maks_percobaan'];
                $sesi->sisa_percobaan = $access['sisa_percobaan'];
                $sesi->is_susulan = $access['is_susulan'];
                $sesi->has_riwayat_susulan = $access['has_riwayat_susulan'];
                $sesi->waktu_mulai_efektif = $access['effective_waktu_mulai'];
                $sesi->waktu_selesai_efektif = $access['effective_waktu_selesai'];
                $sesi->akses_susulan = $aksesSusulan ? [
                    'waktu_mulai_susulan' => $aksesSusulan->waktu_mulai_susulan,
                    'waktu_selesai_susulan' => $aksesSusulan->waktu_selesai_susulan,
                    'mode_kuota' => $aksesSusulan->mode_kuota,
                    'kuota_percobaan_susulan' => $aksesSusulan->kuota_percobaan_susulan,
                    'percobaan_awal' => $aksesSusulan->percobaan_awal,
                    'is_aktif' => (bool) $aksesSusulan->is_aktif,
                    'diikuti_pada' => $aksesSusulan->diikuti_pada,
                    'catatan' => $aksesSusulan->catatan,
                ] : null;
                $sesi->ada_soal_baru = $hasSubmitted && !$batasTercapai && $answeredCount < count($sesiDetailIds);
                $sesi->jumlah_soal_siswa = count($sesiDetailIds);
                $sesi->paket_aktif = $resolved['paket_aktif'];
                $sesi->has_token = !empty($sesi->token);
                return $sesi;
            });
        }

        return response()->json($paginated);
    }

    /**
     * Menyimpan satu jawaban siswa secara langsung (endpoint dasar submit jawaban).
     */
    public function submitJawaban(Request $request): JsonResponse
    {
        $data = $request->validate([
            'id_detail' => ['required', 'integer', 'exists:detail_sesi_soal,id_detail'],
            'teks_jawaban' => ['required', 'string'],
            'is_correct' => ['required', 'boolean'],
            'skor_diperoleh' => ['required', 'numeric', 'min:0'],
        ]);

        $data['id_siswa'] = $request->user()->siswa->id_siswa;

        return response()->json(JawabanSiswa::create($data), 201);
    }

    /**
     * Mengambil daftar histori skor hasil analisis diagnostik siswa untuk grafik tren nilai.
     */
    public function trendNilai(Request $request): JsonResponse
    {
        $idSiswa = $request->user()->siswa->id_siswa;

        $trend = DB::table('analisis_diagnostik')
            ->select('tanggal_generate', 'skor_total')
            ->where('id_siswa', $idSiswa)
            ->orderBy('tanggal_generate')
            ->get();

        return response()->json(['data' => $trend]);
    }

    /**
     * Mengambil daftar catatan privat bimbingan dari guru untuk siswa yang sedang login.
     */
    public function catatanPrivat(Request $request): JsonResponse
    {
        return response()->json(
            CatatanPrivat::query()
                ->where('id_siswa', $request->user()->siswa->id_siswa)
                ->with('guru')
                ->latest('tanggal')
                ->paginate(15)
        );
    }

    /**
     * Mengambil daftar lencana apresiasi (gamifikasi) yang diperoleh siswa.
     */
    public function apresiasi(Request $request): JsonResponse
    {
        return response()->json(
            Apresiasi::query()
                ->where('id_siswa', $request->user()->siswa->id_siswa)
                ->with('guru')
                ->latest('tanggal')
                ->paginate(15)
        );
    }

    /**
     * Menyediakan ringkasan lengkap Dashboard Siswa: kartu KPI, grafik statistik nilai per mapel,
     * tren performa, timeline aktivitas pembelajaran, dan filter periode/semester.
     */
    public function dashboardSummary(Request $request): JsonResponse
    {
        $pengguna = $request->user()->loadMissing([
            'siswa.kelasAktifAssignment.kelas.guruWali',
            'siswa.kelasRiwayat.kelas.guruWali',
        ]);

        $siswa = $pengguna->siswa;
        $idSiswa = $siswa->id_siswa;
        $kelasAktifAssignment = $siswa->kelasAktifAssignment?->loadMissing('kelas.guruWali');
        $kelasAktif = $kelasAktifAssignment?->kelas;

        $penugasan = $kelasAktif
            ? PenugasanPembelajaran::query()
                ->with(['mataPelajaran', 'guru'])
                ->where('id_kelas', $kelasAktif->id_kelas)
                ->where('is_aktif', true)
                ->orderBy('id_mapel')
                ->get()
            : collect();

        $riwayatKelas = $siswa->kelasRiwayat()
            ->with('kelas.guruWali')
            ->where('is_aktif', false)
            ->latest('tanggal_masuk')
            ->limit(5)
            ->get();

        $analisis = AnalisisDiagnostik::query()
            ->where('id_siswa', $idSiswa)
            ->with(['sesiAsesmen.mataPelajaran', 'sesiAsesmen.kelas'])
            ->latest('tanggal_generate')
            ->get();

        $allKelasIds = $siswa->kelasRiwayat()->pluck('id_kelas');
        $activeKelasId = $kelasAktif ? $kelasAktif->id_kelas : null;

        // Untuk mencocokkan dengan semester aktif: ambil asesmen yang SUDAH SELESAI (ada di AnalisisDiagnostik) untuk kelas ini
        $analisisAktif = $analisis->filter(function($a) use ($activeKelasId) {
            return $a->sesiAsesmen && $a->sesiAsesmen->id_kelas == $activeKelasId;
        });

        $pastSessionCountActive = $analisisAktif->count();
        $averageScore = $pastSessionCountActive > 0 ? round((float) $analisisAktif->avg('skor_total'), 2) : 0;
        
        $latestScore = $analisis->first() ? round((float) $analisis->first()->skor_total, 2) : 0;
        
        $pendingSessionCount = $kelasAktif
            ? SesiAsesmen::query()
                ->where('id_kelas', $kelasAktif->id_kelas)
                ->where(function ($q) use ($idSiswa) {
                    $q->where('waktu_mulai', '>=', now())
                        ->orWhereHas('aksesSusulan', function ($sub) use ($idSiswa) {
                            $sub->where('id_siswa', $idSiswa)
                                ->where('is_aktif', true)
                                ->where('waktu_selesai_susulan', '>=', now())
                                ->whereNull('diikuti_pada');
                        });
                })
                ->count()
            : 0;

        // --- Timeline Aggregation ---
        $timeline = collect();

        // 1. Dari Analisis / Ujian Selesai
        foreach ($analisis as $item) {
            $sesi = $item->sesiAsesmen;
            $mapelName = $sesi?->mataPelajaran?->nama_mapel ?? 'Mapel';
            
            $guruName = null;
            if ($sesi) {
                $tugas = \App\Models\PenugasanPembelajaran::query()
                    ->where('id_kelas', $sesi->id_kelas)
                    ->where('id_mapel', $sesi->id_mapel)
                    ->with('guru')
                    ->first();
                $guruName = $tugas?->guru?->nama_lengkap;
            }
            $guruInfo = $guruName ? ' (dari ' . $guruName . ')' : '';

            $timeline->push([
                'id' => 'exam_' . $item->id_analisis,
                'title' => 'Menyelesaikan Ujian ' . $mapelName . $guruInfo,
                'date_raw' => clone $item->tanggal_generate,
                'date' => \Carbon\Carbon::parse($item->tanggal_generate)->diffForHumans(),
                'type' => 'exam',
                'icon' => '📝',
            ]);
        }

        // 2. Dari Apresiasi (Lencana)
        $allBadges = Apresiasi::query()->where('id_siswa', $idSiswa)->with(['guru', 'beritaAcara.mataPelajaran'])->latest('created_at')->get();
        foreach ($allBadges as $badge) {
            $mapelName = $badge->beritaAcara?->mataPelajaran?->nama_mapel;
            $mapelInfo = $mapelName ? ' pada mapel ' . $mapelName : '';
            $guruName = $badge->guru?->nama_lengkap ?? 'Guru';

            $timeline->push([
                'id' => 'badge_' . $badge->id_apresiasi,
                'title' => 'Mendapat Lencana: ' . $badge->jenis_badge . $mapelInfo . ' (dari ' . $guruName . ')',
                'date_raw' => clone $badge->created_at,
                'date' => \Carbon\Carbon::parse($badge->created_at)->diffForHumans(),
                'type' => 'badge',
                'icon' => '🎖️',
            ]);
        }

        // 3. Dari Catatan Privat
        $allNotes = CatatanPrivat::query()->where('id_siswa', $idSiswa)->with(['guru', 'beritaAcara.mataPelajaran'])->latest('created_at')->get();
        foreach ($allNotes as $note) {
            $mapelName = $note->beritaAcara?->mataPelajaran?->nama_mapel;
            $mapelInfo = $mapelName ? ' pada mapel ' . $mapelName : '';
            $guruName = $note->guru?->nama_lengkap ?? 'Guru';

            $timeline->push([
                'id' => 'note_' . $note->id_catatan,
                'title' => 'Mendapat Catatan dari ' . $guruName . $mapelInfo,
                'date_raw' => clone $note->created_at,
                'date' => \Carbon\Carbon::parse($note->created_at)->diffForHumans(),
                'type' => 'note',
                'icon' => '💬',
            ]);
        }

        $timeline = $timeline->sortByDesc('date_raw')->take(10)->values();

        // --- Bar Chart Aggregation (Rata-rata per Mapel) ---
        $barChartData = collect();
        if ($analisis->isNotEmpty()) {
            $barChartData = $analisis->groupBy('sesiAsesmen.id_mapel')->map(function ($group) {
                $firstSesi = $group->first()->sesiAsesmen;
                $mapel = $firstSesi?->mataPelajaran;
                $namaMapel = $mapel?->nama_mapel ?? 'Umum';
                $tingkat = $mapel?->tingkat;
                $namaLengkap = $mapel?->nama_lengkap ?? $namaMapel;

                return [
                    'id_mapel' => $firstSesi?->id_mapel,
                    'subject' => $namaLengkap,
                    'nama_mapel' => $namaMapel,
                    'nama_lengkap' => $namaLengkap,
                    'tingkat' => $tingkat,
                    'A' => round((float) $group->avg('skor_total'), 2),
                    'jumlah_ujian' => $group->count(),
                    'fullMark' => 100,
                ];
            })->sortByDesc('A')->values();
        }

        $periodeOptions = collect([$kelasAktif?->tahun_ajaran])
            ->merge($riwayatKelas->pluck('tahun_ajaran'))
            ->merge($analisis->pluck('sesiAsesmen.kelas.tahun_ajaran'))
            ->filter()
            ->unique()
            ->sortDesc()
            ->values();

        return response()->json([
            'profile' => [
                'nama_lengkap' => $siswa->nama_lengkap,
                'nisn' => $siswa->nisn,
                'kelas_aktif' => $kelasAktif ? [
                    'id_kelas' => $kelasAktif->id_kelas,
                    'nama_kelas' => $kelasAktif->nama_kelas,
                    'tahun_ajaran' => $kelasAktif->tahun_ajaran,
                    'guru_wali' => $kelasAktif->guruWali?->nama_lengkap,
                ] : null,
                'riwayat_kelas' => $riwayatKelas->map(fn ($item): array => [
                    'id_kelas_siswa' => $item->id_kelas_siswa,
                    'nama_kelas' => $item->kelas?->nama_kelas,
                    'tahun_ajaran' => $item->tahun_ajaran,
                    'is_aktif' => $item->is_aktif,
                ])->values(),
                'mata_pelajaran' => $penugasan->map(fn (PenugasanPembelajaran $item): array => [
                    'id_penugasan_pembelajaran' => $item->id_penugasan_pembelajaran,
                    'id_mapel' => $item->id_mapel,
                    'nama_mapel' => $item->mataPelajaran?->nama_mapel,
                    'nama_lengkap' => $item->mataPelajaran?->nama_lengkap,
                    'guru' => $item->guru?->nama_lengkap,
                    'tahun_ajaran' => $item->tahun_ajaran,
                ])->values(),
            ],
            'cards' => [
                'rata_rata' => $averageScore,
                'ujian_menunggu' => $pendingSessionCount,
                'tugas_aktif' => $pastSessionCountActive, // Asumsi "Asesmen Selesai" juga dihitung untuk semester aktif
                'apresiasi' => Apresiasi::query()->where('id_siswa', $idSiswa)->count(),
            ],
            'trend_data' => $analisis
                ->sortBy(function (AnalisisDiagnostik $item): array {
                    $waktu = $item->sesiAsesmen?->waktu_mulai ?? $item->tanggal_generate;
                    $ts = $waktu ? $waktu->getTimestamp() : 0;
                    $genTs = $item->tanggal_generate ? $item->tanggal_generate->getTimestamp() : 0;
                    return [$ts, $genTs, (int) $item->id_analisis];
                })
                ->values()
                ->map(function (AnalisisDiagnostik $item): array {
                    $mapel = $item->sesiAsesmen?->mataPelajaran;
                    $waktu = $item->sesiAsesmen?->waktu_mulai ?? $item->tanggal_generate;
                    return [
                        'id_analisis' => $item->id_analisis,
                        'value' => round((float) $item->skor_total, 2),
                        'tanggal_raw' => $waktu ?? $item->tanggal_generate,
                        'tanggal' => optional($waktu)?->format('d/m/y'),
                        'label' => optional($waktu)?->format('d/m'),
                        'tipe_soal' => $item->sesiAsesmen?->tipe_soal,
                        'jenis_asesmen' => $item->sesiAsesmen?->jenis_asesmen,
                        'id_mapel' => $item->sesiAsesmen?->id_mapel,
                        'nama_mapel' => $mapel?->nama_mapel,
                        'nama_lengkap' => $mapel?->nama_lengkap ?? $mapel?->nama_mapel,
                        'tingkat' => $mapel?->tingkat,
                        'nama_kelas' => $item->sesiAsesmen?->kelas?->nama_kelas,
                        'periode' => $item->sesiAsesmen?->kelas?->tahun_ajaran,
                    ];
                }),
            'periode_options' => $periodeOptions,
            'highlight' => [
                'latest_score' => $latestScore,
                'badge' => $allBadges->first(),
                'notes' => $allNotes->take(3),
            ],
            'badges' => $allBadges,
            'timeline' => $timeline,
            'bar_chart' => $barChartData,
            'available_subjects' => $penugasan->map(fn (PenugasanPembelajaran $item): array => [
                'id_penugasan_pembelajaran' => $item->id_penugasan_pembelajaran,
                'id_mapel' => $item->id_mapel,
                'nama_mapel' => $item->mataPelajaran?->nama_mapel,
                'nama_lengkap' => $item->mataPelajaran?->nama_lengkap,
                'guru' => $item->guru?->nama_lengkap,
            ])->values(),
        ]);
    }

    /**
     * Mengambil riwayat pembelajaran (Berita Acara, status kehadiran, catatan privat, apresiasi)
     * lintas tahun ajaran untuk kelas yang pernah ditempati siswa.
     */
    public function riwayatPembelajaran(Request $request): JsonResponse
    {
        $pengguna = $request->user()->loadMissing([
            'siswa.kelasRiwayat.kelas.guruWali',
            'siswa.kelasAktifAssignment.kelas.guruWali',
        ]);

        $siswa = $pengguna->siswa;
        $idSiswa = $siswa->id_siswa;

        $kelasAssignments = $siswa->kelasRiwayat()
            ->with('kelas.guruWali')
            ->orderByDesc('tanggal_masuk')
            ->get();

        $kelasIds = $kelasAssignments->pluck('id_kelas')->unique()->values();

        $beritaAcara = BeritaAcara::query()
            ->with(['kelas', 'mataPelajaran', 'catatanPrivat.guru', 'apresiasi.guru'])
            ->when($kelasIds->isNotEmpty(), fn ($query) => $query->whereIn('id_kelas', $kelasIds))
            ->orderByDesc('tanggal')
            ->orderByDesc('pertemuan_ke')
            ->get()
            ->filter(function (BeritaAcara $item) use ($kelasAssignments, $idSiswa): bool {
                $matchingAssignments = $kelasAssignments->where('id_kelas', $item->id_kelas);
                $attendance = collect($item->kehadiran_siswa ?? [])->first(fn ($row): bool => (string) ($row['id_siswa'] ?? '') === (string) $idSiswa);

                if ($matchingAssignments->isEmpty()) {
                    return (bool) $attendance;
                }

                $tanggal = $item->tanggal?->toDateString();

                foreach ($matchingAssignments as $assignment) {
                    $masuk = $assignment->tanggal_masuk?->toDateString();
                    $keluar = $assignment->tanggal_keluar?->toDateString();

                    if ($masuk && $tanggal < $masuk) {
                        continue;
                    }

                    if ($keluar && $tanggal > $keluar) {
                        continue;
                    }

                    return true;
                }

                return (bool) $attendance;
            })
            ->map(function (BeritaAcara $item) use ($idSiswa): array {
                $attendance = collect($item->kehadiran_siswa ?? [])->first(fn ($row): bool => (string) ($row['id_siswa'] ?? '') === (string) $idSiswa);
                $catatanPribadi = $item->catatanPrivat->first(fn ($note): bool => (int) $note->id_siswa === (int) $idSiswa);
                $apresiasi = $item->apresiasi->first(fn ($badge): bool => (int) $badge->id_siswa === (int) $idSiswa);

                return [
                    'id_berita_acara' => $item->id_berita_acara,
                    'id_kelas' => $item->id_kelas,
                    'nama_kelas' => $item->kelas?->nama_kelas,
                    'tahun_ajaran' => $item->kelas?->tahun_ajaran,
                    'id_mapel' => $item->id_mapel,
                    'nama_mapel' => $item->mataPelajaran?->nama_mapel,
                    'nama_lengkap' => $item->mataPelajaran?->nama_lengkap,
                    'pertemuan_ke' => $item->pertemuan_ke,
                    'pertemuan_label' => 'Pertemuan ke-' . $item->pertemuan_ke,
                    'tanggal' => $item->tanggal?->format('d/m/Y'),
                    'tanggal_raw' => $item->tanggal?->toDateString(),
                    'materi_bahasan' => $item->materi_bahasan,
                    'evaluasi_kendala' => $item->evaluasi_kendala,
                    'catatan_kelas' => $item->catatan_kelas,
                    'status_kehadiran' => $attendance['status_kehadiran'] ?? 'belum_dicatat',
                    'catatan_pribadi' => $catatanPribadi ? [
                        'id_catatan' => $catatanPribadi->id_catatan,
                        'isi_pesan' => $catatanPribadi->isi_pesan,
                        'guru' => [
                            'nama_lengkap' => $catatanPribadi->guru?->nama_lengkap,
                        ],
                        'tanggal' => $catatanPribadi->tanggal?->format('d/m/Y'),
                    ] : null,
                    'apresiasi' => $apresiasi ? [
                        'id_apresiasi' => $apresiasi->id_apresiasi,
                        'jenis_badge' => $apresiasi->jenis_badge,
                        'topik_materi' => $apresiasi->topik_materi,
                        'guru' => [
                            'nama_lengkap' => $apresiasi->guru?->nama_lengkap,
                        ],
                        'tanggal' => $apresiasi->tanggal?->format('d/m/Y'),
                    ] : null,
                ];
            })
            ->values();

        $subjectSummary = $beritaAcara
            ->groupBy('id_mapel')
            ->map(function ($items) {
                $first = $items->first();

                return [
                    'id_mapel' => $first['id_mapel'],
                    'nama_mapel' => $first['nama_mapel'],
                    'nama_lengkap' => $first['nama_lengkap'] ?? null,
                    'total_pertemuan' => $items->count(),
                    'pertemuan_terakhir' => $first['tanggal'],
                    'topik_terakhir' => $first['materi_bahasan'],
                    'hadir' => $items->where('status_kehadiran', 'hadir')->count(),
                    'izin' => $items->where('status_kehadiran', 'izin')->count(),
                    'sakit' => $items->where('status_kehadiran', 'sakit')->count(),
                    'alpa' => $items->where('status_kehadiran', 'alpa')->count(),
                    'catatan_pribadi' => $items->filter(fn (array $item): bool => filled($item['catatan_pribadi'] ?? null))->count(),
                    'apresiasi' => $items->filter(fn (array $item): bool => filled($item['apresiasi'] ?? null))->count(),
                ];
            })
            ->values();

        $tahunAjaranOptions = $kelasAssignments
            ->map(fn ($assignment) => $assignment->tahun_ajaran ?: $assignment->kelas?->tahun_ajaran)
            ->merge($beritaAcara->pluck('tahun_ajaran'))
            ->filter()
            ->unique()
            ->sortDesc()
            ->values();

        return response()->json([
            'total_pertemuan' => $beritaAcara->count(),
            'summary_kehadiran' => [
                'hadir' => $beritaAcara->where('status_kehadiran', 'hadir')->count(),
                'izin' => $beritaAcara->where('status_kehadiran', 'izin')->count(),
                'sakit' => $beritaAcara->where('status_kehadiran', 'sakit')->count(),
                'alpa' => $beritaAcara->where('status_kehadiran', 'alpa')->count(),
            ],
            'tahun_ajaran_options' => $tahunAjaranOptions,
            'mata_pelajaran' => $subjectSummary,
            'data' => $beritaAcara,
        ]);
    }


    /**
     * Memuat paket soal & data ujian CBT saat siswa mulai mengerjakan:
     * memvalidasi jadwal & token ujian, cek status kunci pelanggaran, memperpanjang otomatis
     * expires_at token Sanctum agar tidak logout saat ujian, serta membagi paket/acak urutan soal.
     */
    public function cbtData(Request $request, int $id_sesi): JsonResponse
    {
        $siswa = $request->user()->siswa;
        
        $sesi = SesiAsesmen::query()
            ->with(['mataPelajaran', 'detailSesiSoal.bankSoal'])
            ->where('id_sesi', $id_sesi)
            ->firstOrFail();

        // Check if student has access to this class session
        if ($sesi->id_kelas !== $siswa->kelasAktifAssignment?->id_kelas) {
            return response()->json(['message' => 'Unauthorized access to this session'], 403);
        }

        // Cek Token Ujian (jika sesi mewajibkan token)
        if (!empty($sesi->token)) {
            $token = $request->query('token');
            if (empty($token) || strtoupper($token) !== strtoupper($sesi->token)) {
                return response()->json(['message' => 'Token ujian tidak valid. Pastikan Anda memasukkan token yang benar.'], 403);
            }
        }

        // Cek Lockout Pelanggaran
        $isLocked = \App\Models\LogPelanggaranCbt::where('id_siswa', $siswa->id_siswa)
            ->where('id_sesi', $id_sesi)
            ->where('is_resolved', false)
            ->exists();
            
        if ($isLocked) {
            \Illuminate\Support\Facades\Log::info("cbtData 403: Siswa {$siswa->id_siswa} is locked in sesi {$id_sesi}");
            return response()->json([
                'message' => 'Ujian Terkunci! Anda terdeteksi melakukan pelanggaran. Hubungi Guru pengawas untuk membuka kunci.',
                'locked' => true
            ], 403);
        }

        $attemptCount = PercobaanCbt::where('id_siswa', $siswa->id_siswa)
            ->where('id_sesi', $id_sesi)
            ->count();

        $hasSubmittedAttempt = $attemptCount > 0
            || AnalisisDiagnostik::where('id_siswa', $siswa->id_siswa)
                ->where('id_sesi', $id_sesi)
                ->exists();

        $aksesSusulan = AksesSusulanCbt::where('id_sesi', $id_sesi)
            ->where('id_siswa', $siswa->id_siswa)
            ->first();

        $access = $sesi->resolveAccessForSiswa($attemptCount, $hasSubmittedAttempt, $aksesSusulan, now(), 0);

        if (!$access['can_access']) {
            if ($access['deny_code'] === 'waktu_habis') {
                return response()->json([
                    'message' => $access['deny_reason'],
                    'waktu_habis' => true,
                    'is_susulan' => $access['is_susulan'],
                ], 403);
            }

            if ($access['deny_code'] === 'belum_mulai') {
                return response()->json([
                    'message' => $access['deny_reason'],
                    'belum_mulai' => true,
                    'is_susulan' => $access['is_susulan'],
                ], 403);
            }

            return response()->json([
                'message' => $access['deny_reason'],
                'sudah_dikerjakan' => true,
                'batas_percobaan_tercapai' => $access['batas_percobaan_tercapai'],
                'jumlah_percobaan' => $access['effective_attempts'],
                'maks_percobaan' => $access['effective_maks_percobaan'],
                'is_susulan' => $access['is_susulan'],
            ], 403);
        }

        $resolved = $sesi->resolveSoalForSiswa($siswa->id_siswa, $attemptCount);
        $studentDetails = $resolved['details'];

        $soal = $studentDetails->map(function ($detail) use ($sesi, $siswa, $attemptCount) {
            $bankSoal = $detail->bankSoal;
            $opsiJawaban = $sesi->resolveOpsiForSiswa(
                $bankSoal,
                (int) $detail->id_detail,
                (int) $siswa->id_siswa,
                (int) $attemptCount
            );

            return [
                'id_detail' => $detail->id_detail,
                'jenis_soal' => $bankSoal->jenis_soal,
                'isi_soal' => $bankSoal->isi_soal,
                'gambar_soal' => $bankSoal->gambar_soal,
                'gambar_soal_url' => $bankSoal->gambar_soal_url,
                'audio_soal' => $bankSoal->audio_soal,
                'audio_soal_url' => $bankSoal->audio_soal_url,
                'batas_putar_audio' => $bankSoal->batas_putar_audio,
                'opsi_jawaban' => $opsiJawaban,
                'gambar_opsi' => $bankSoal->gambar_opsi,
                'bobot_nilai' => $detail->bobot_nilai,
                'has_math_steps' => $bankSoal->jenis_soal === 'esai' && (!empty($bankSoal->math_steps) || (float) ($bankSoal->math_weight ?? 0) > 0),
            ];
        })->values();

        // Get existing answers
        $jawaban = JawabanSiswa::query()
            ->where('id_siswa', $siswa->id_siswa)
            ->whereIn('id_detail', $soal->pluck('id_detail'))
            ->get()
            ->keyBy('id_detail');

        // SAFE RETAKE LOGIC:
        // Jika sudah pernah submit ujian ini, jangan kembalikan jawaban lama ke frontend agar tampilan bersih.
        if ($hasSubmittedAttempt && ($sesi->boleh_ulang || $access['is_susulan'])) {
            $jawaban = collect(); // Kosongkan riwayat yang dikirim ke frontend
        }

        // Aturan Pintar CBT: perpanjang otomatis expires_at token aktif siswa
        // agar token tidak pernah habis di tengah pengerjaan ujian CBT.
        $extendedCookie = null;
        $currentToken = $request->user()?->currentAccessToken();
        if ($currentToken instanceof \Laravel\Sanctum\PersonalAccessToken) {
            $durasiMenit = max(1, (int) ($sesi->durasi_menit ?? 60));
            $targetExpiry = now()->addMinutes($durasiMenit + 30);

            if ($access['effective_waktu_selesai']) {
                $bySessionEnd = \Carbon\Carbon::parse($access['effective_waktu_selesai'])->addMinutes(15);
                $maxReasonableExpiry = now()->addHours(12);
                if ($bySessionEnd->gt($maxReasonableExpiry)) {
                    $bySessionEnd = $maxReasonableExpiry;
                }
                if ($bySessionEnd->gt($targetExpiry)) {
                    $targetExpiry = $bySessionEnd;
                }
            }

            if (! $currentToken->expires_at || $targetExpiry->gt($currentToken->expires_at)) {
                $currentToken->forceFill(['expires_at' => $targetExpiry])->save();

                $cookieName = (string) config('sanctum.cookie_name', 'sia_auth_token');
                $existingCookieVal = $request->cookie($cookieName);
                if (is_string($existingCookieVal) && $existingCookieVal !== '') {
                    $ttlMinutes = max(1, (int) ceil(now()->diffInSeconds($targetExpiry, false) / 60));
                    $extendedCookie = AuthController::makeAuthCookie(
                        $existingCookieVal,
                        $ttlMinutes,
                        $request,
                        alreadyEncrypted: true
                    );
                }
            }
        }

        $response = response()->json([
            'sesi' => [
                'id_sesi' => $sesi->id_sesi,
                'tipe_soal' => $sesi->tipe_soal,
                'jenis_asesmen' => $sesi->jenis_asesmen,
                'durasi_menit' => $sesi->durasi_menit,
                'waktu_mulai' => $access['effective_waktu_mulai'],
                'waktu_selesai' => $access['effective_waktu_selesai'],
                'mata_pelajaran' => $sesi->mataPelajaran?->nama_mapel,
                'boleh_ulang' => (bool) $sesi->boleh_ulang,
                'maks_percobaan' => $access['effective_maks_percobaan'],
                'metode_penilaian' => $sesi->normalizedMetodePenilaian(),
                'percobaan_ke' => $attemptCount + 1,
                'paket_aktif' => $resolved['paket_aktif'],
                'distribusi_paket' => (bool) $sesi->distribusi_paket,
                'acak_soal' => (bool) $sesi->acak_soal,
                'acak_opsi' => (bool) $sesi->acak_opsi,
                'jumlah_soal_tampil' => $sesi->jumlah_soal_tampil,
                'is_susulan' => $access['is_susulan'],
                'catatan_susulan' => $access['is_susulan'] ? $aksesSusulan?->catatan : null,
            ],
            'soal' => $soal,
            'jawaban_tersimpan' => $jawaban->values()->map(function ($item) {
                return [
                    'id_detail' => $item->id_detail,
                    'teks_jawaban' => $item->teks_jawaban,
                ];
            }),
        ]);

        return $extendedCookie ? $response->withCookie($extendedCookie) : $response;
    }

    /**
     * Memproses pengumpulan akhir ujian CBT:
     * 1) Mengirim soal esai ke Essay Grader API (/grade-batch dengan fallback /grade & try/catch),
     * 2) Menilai PG & PG Kompleks lalu menyimpan ke jawaban_siswa & percobaan_cbt dalam DB::transaction,
     * 3) Menyinkronkan skor tertinggi (multi-attempt) dan memicu GenerateAnalisisDiagnostikJob (Gemini AI).
     */
    public function cbtSubmit(Request $request, int $id_sesi): JsonResponse
    {
        $siswa = $request->user()->siswa;
        $data = $request->validate([
            'jawaban' => ['present', 'array'],
            'jawaban.*.id_detail' => ['required', 'integer', 'exists:detail_sesi_soal,id_detail'],
            'jawaban.*.teks_jawaban' => ['nullable', 'string'],
        ]);

        $sesi = SesiAsesmen::query()
            ->with(['detailSesiSoal.bankSoal.mataPelajaran', 'mataPelajaran'])
            ->findOrFail($id_sesi);

        // Cek Lockout Pelanggaran
        $isLocked = \App\Models\LogPelanggaranCbt::where('id_siswa', $siswa->id_siswa)
            ->where('id_sesi', $id_sesi)
            ->where('is_resolved', false)
            ->exists();
            
        if ($isLocked) {
            return response()->json([
                'message' => 'Gagal mengumpulkan jawaban! Ujian Terkunci karena terdeteksi pelanggaran.',
                'locked' => true
            ], 403);
        }

        $attemptCount = PercobaanCbt::where('id_siswa', $siswa->id_siswa)
            ->where('id_sesi', $id_sesi)
            ->count();

        $hasSubmittedAttempt = $attemptCount > 0
            || AnalisisDiagnostik::where('id_siswa', $siswa->id_siswa)
                ->where('id_sesi', $id_sesi)
                ->exists();

        $aksesSusulan = AksesSusulanCbt::where('id_sesi', $id_sesi)
            ->where('id_siswa', $siswa->id_siswa)
            ->first();

        $access = $sesi->resolveAccessForSiswa($attemptCount, $hasSubmittedAttempt, $aksesSusulan, now(), 5);

        if (!$access['can_access']) {
            if ($access['deny_code'] === 'sudah_dikerjakan') {
                return response()->json([
                    'message' => $access['deny_reason'],
                    'sudah_dikerjakan' => true,
                    'batas_percobaan_tercapai' => $access['batas_percobaan_tercapai'],
                    'is_susulan' => $access['is_susulan'],
                ], 403);
            }

            return response()->json([
                'message' => $access['deny_reason'],
                'waktu_habis' => $access['deny_code'] === 'waktu_habis',
                'belum_mulai' => $access['deny_code'] === 'belum_mulai',
                'is_susulan' => $access['is_susulan'],
            ], 403);
        }

        $resolved = $sesi->resolveSoalForSiswa($siswa->id_siswa, $attemptCount);
        $studentDetails = $resolved['details'];

        $details = $sesi->detailSesiSoal->keyBy('id_detail');
        $totalSkor = 0;
        $totalBobot = (float) $studentDetails->sum('bobot_nilai');
        $resultPerSoal = [];

        // Pastikan seluruh soal yang ditugaskan ke siswa pada saat submit dievaluasi dan tercatat
        $submittedMap = collect($data['jawaban'] ?? [])->keyBy('id_detail');
        $jawabanByDetail = $studentDetails->map(function ($detail) use ($submittedMap) {
            $item = $submittedMap->get($detail->id_detail);
            return [
                'id_detail' => $detail->id_detail,
                'teks_jawaban' => is_array($item) ? ($item['teks_jawaban'] ?? '') : '',
            ];
        })->values()->all();

        // --- Auto-Grading Essay API Calls (Batch Grading: 1 HTTP Request per Siswa) ---
        $essayGrades = [];
        $batchItems = [];
        $batchBobotByDetail = [];
        $batchMathExactFallback = [];
        $hasPendingManualEssay = false;
        $apiUrl = config('services.essay_grader.url');
        $apiToken = config('services.essay_grader.token');
        $apiTimeout = (int) config('services.essay_grader.timeout', 30);
        
        foreach ($jawabanByDetail as $jawab) {
            $detail = $details->get($jawab['id_detail']);
            if (!$detail || !$detail->bankSoal) continue;
            
            $bankSoal = $detail->bankSoal;
            $teksJawaban = $jawab['teks_jawaban'] ?? null;
            
            if ($bankSoal->jenis_soal === 'esai' && $teksJawaban !== null && trim((string) $teksJawaban) !== '') {
                $keywords = $bankSoal->keywords ?? [];
                $isManualEssay = $bankSoal->isManualEssayGrading();
                $essayGrades[$detail->id_detail] = [
                    'score' => 0,
                    'is_correct' => false,
                    'menunggu_koreksi_manual' => $isManualEssay,
                ];
                
                // Lewati pengiriman ke API Scoring AI bila soal esai disetel Koreksi Manual Guru (use_ai_grading = false atau MANUAL_REVIEW)
                if ($isManualEssay) {
                    $hasPendingManualEssay = true;
                    continue;
                }

                if ($apiUrl) {
                    $subjectName = $bankSoal->mataPelajaran?->nama_lengkap
                        ?? $bankSoal->mataPelajaran?->nama_mapel
                        ?? $sesi->mataPelajaran?->nama_lengkap
                        ?? $sesi->mataPelajaran?->nama_mapel;

                    $refAnswers = array_values(array_filter(array_map(
                        static fn ($ref) => MathNormalizer::normalizeForGrader(trim($ref)),
                        explode('|', $bankSoal->kunci_jawaban ?? '')
                    )));
                    if (empty($refAnswers)) {
                        $refAnswers = [''];
                    }

                    $normalizedStudentAnswer = MathNormalizer::normalizeForGrader($teksJawaban);

                    $batchBobotByDetail[$detail->id_detail] = (float) $detail->bobot_nilai;
                    $batchMathExactFallback[$detail->id_detail] = MathNormalizer::hasMathNotation($bankSoal->kunci_jawaban)
                        && in_array(
                            preg_replace('/\s+/', '', $normalizedStudentAnswer),
                            array_map(static fn ($r) => preg_replace('/\s+/', '', $r), $refAnswers),
                            true
                        );
                    $batchItems[] = [
                        'id' => $detail->id_detail,
                        'subject' => $subjectName,
                        'student_answer' => $normalizedStudentAnswer,
                        'reference_answers' => $refAnswers,
                        'keywords' => array_map(function($kw) {
                            $kw = trim($kw);
                            $weight = 1.0;
                            if (str_contains($kw, ':')) {
                                $lastColon = strrpos($kw, ':');
                                $possibleWeight = trim(substr($kw, $lastColon + 1));
                                if (is_numeric($possibleWeight)) {
                                    $weight = (float) $possibleWeight;
                                    $kw = trim(substr($kw, 0, $lastColon));
                                }
                            }
                            $strict = false;
                            if (!str_contains($kw, '/') && str_starts_with($kw, '**')) {
                                $strict = true;
                                $kw = trim(substr($kw, 2));
                                if (str_ends_with($kw, '**')) {
                                    $kw = trim(substr($kw, 0, -2));
                                }
                            }
                            return [
                                'keyword' => $kw,
                                'weight' => $weight,
                                'strict' => $strict
                            ];
                        }, $keywords),
                        'rule_weight' => (float) ($bankSoal->rule_weight ?? 0.5),
                        'lsa_weight' => (float) ($bankSoal->lsa_weight ?? 0.5),
                        'math_steps' => array_map(function($eq) {
                            $eq = trim($eq);
                            $weight = 1.0;
                            if (str_contains($eq, ':')) {
                                $lastColon = strrpos($eq, ':');
                                $possibleWeight = trim(substr($eq, $lastColon + 1));
                                if (is_numeric($possibleWeight)) {
                                    $weight = (float) $possibleWeight;
                                    $eq = trim(substr($eq, 0, $lastColon));
                                }
                            }
                            return [
                                'equation' => MathNormalizer::normalizeForGrader($eq),
                                'weight' => $weight
                            ];
                        }, $bankSoal->math_steps ?? []),
                        'math_weight' => (float) ($bankSoal->math_weight ?? 0.0),
                        'tgate' => (float) ($bankSoal->tgate ?? 0.0),
                        'required_keywords_count' => !empty($bankSoal->required_keywords_count) ? (int) $bankSoal->required_keywords_count : null,
                        'use_lemmatization' => (bool) ($bankSoal->use_lemmatization ?? true),
                        'max_score' => (float) $detail->bobot_nilai,
                    ];
                }
            }
        }

        if ($apiUrl && !empty($batchItems)) {
            $baseApiUrl = rtrim($apiUrl, '/');
            $http = \Illuminate\Support\Facades\Http::timeout($apiTimeout);
            if (!empty($apiToken)) {
                $http = $http->withToken($apiToken);
            }

            try {
                $response = $http->post($baseApiUrl . '/grade-batch', [
                    'items' => $batchItems,
                ]);

                if ($response->successful()) {
                    $results = $response->json('results') ?? [];
                    foreach ($results as $idx => $gradeData) {
                        $detailId = $gradeData['id'] ?? ($batchItems[$idx]['id'] ?? null);
                        if ($detailId !== null && isset($batchBobotByDetail[$detailId])) {
                            $scoreRatio = (float) ($gradeData['final_score'] ?? 0);
                            if ($scoreRatio <= 0 && !empty($batchMathExactFallback[$detailId])) {
                                $scoreRatio = 100.0;
                            }
                            $essayGrades[$detailId] = [
                                'score' => round(($scoreRatio / 100) * $batchBobotByDetail[$detailId], 4),
                                'is_correct' => $scoreRatio >= 50,
                            ];
                        }
                    }
                } elseif ($response->status() === 404) {
                    // Fallback ke endpoint tunggal /grade jika server API belum di-update ke versi batch
                    foreach ($batchItems as $item) {
                        $detailId = $item['id'];
                        try {
                            $singleRes = $http->post($baseApiUrl . '/grade', $item);
                            if ($singleRes->successful()) {
                                $gradeData = $singleRes->json();
                                $scoreRatio = (float) ($gradeData['final_score'] ?? 0);
                                if ($scoreRatio <= 0 && !empty($batchMathExactFallback[$detailId])) {
                                    $scoreRatio = 100.0;
                                }
                                $essayGrades[$detailId] = [
                                    'score' => round(($scoreRatio / 100) * $batchBobotByDetail[$detailId], 4),
                                    'is_correct' => $scoreRatio >= 50,
                                ];
                            }
                        } catch (\Exception $e) {
                            \Illuminate\Support\Facades\Log::error('Essay Grading Single Fallback Error: ' . $e->getMessage());
                        }
                    }
                }
            } catch (\Exception $e) {
                \Illuminate\Support\Facades\Log::error('Essay Grading Batch API Error: ' . $e->getMessage());
            }
        }

        $lastAttempt = (int) (PercobaanCbt::where('id_siswa', $siswa->id_siswa)
            ->where('id_sesi', $id_sesi)
            ->max('percobaan_ke') ?? 0);

        DB::transaction(function () use ($jawabanByDetail, $sesi, $siswa, $details, $lastAttempt, &$totalSkor, &$resultPerSoal, $essayGrades) {
            // SAFE RETAKE LOGIC: Hapus semua jawaban lama untuk sesi ini
            // Agar pertanyaan yang tadinya dijawab lalu sekarang dikosongkan benar-benar terhapus
            JawabanSiswa::where('id_siswa', $siswa->id_siswa)
                ->whereIn('id_detail', $details->pluck('id_detail'))
                ->delete();

            foreach ($jawabanByDetail as $jawab) {
                $detail = $details->get($jawab['id_detail']);
                if (!$detail || !$detail->bankSoal) continue;

                $bankSoal = $detail->bankSoal;
                $teksJawaban = $jawab['teks_jawaban'] ?? null;

                $isCorrect = false;
                $skorDiperoleh = 0;
                $menungguKoreksiManual = false;

                if ($teksJawaban !== null && $teksJawaban !== '') {
                    if ($bankSoal->jenis_soal === 'pilihan_ganda') {
                        $isCorrect = $teksJawaban === $bankSoal->kunci_jawaban;
                        $skorDiperoleh = $isCorrect ? $detail->bobot_nilai : 0;
                    } elseif ($bankSoal->jenis_soal === 'pilihan_ganda_kompleks') {
                        $eval = $this->evaluatePgKompleks($bankSoal->kunci_jawaban, $teksJawaban, (float) $detail->bobot_nilai);
                        $isCorrect = $eval['is_correct'];
                        $skorDiperoleh = $eval['skor_diperoleh'];
                    } elseif ($bankSoal->jenis_soal === 'benar_salah') {
                        $eval = \App\Models\BankSoal::evaluateBenarSalah($bankSoal->kunci_jawaban, $teksJawaban, (float) $detail->bobot_nilai);
                        $isCorrect = $eval['is_correct'];
                        $skorDiperoleh = $eval['skor_diperoleh'];
                    } elseif ($bankSoal->jenis_soal === 'menjodohkan') {
                        $eval = \App\Models\BankSoal::evaluateMenjodohkan($bankSoal->kunci_jawaban, $teksJawaban, (float) $detail->bobot_nilai);
                        $isCorrect = $eval['is_correct'];
                        $skorDiperoleh = $eval['skor_diperoleh'];
                    } elseif ($bankSoal->jenis_soal === 'esai') {
                        if (isset($essayGrades[$detail->id_detail])) {
                            $skorDiperoleh = $essayGrades[$detail->id_detail]['score'];
                            $isCorrect = $essayGrades[$detail->id_detail]['is_correct'];
                            $menungguKoreksiManual = (bool) ($essayGrades[$detail->id_detail]['menunggu_koreksi_manual'] ?? false);
                        }
                    }
                }

                $totalSkor += $skorDiperoleh;

                JawabanSiswa::create([
                    'id_siswa' => $siswa->id_siswa,
                    'id_detail' => $jawab['id_detail'],
                    'teks_jawaban' => $teksJawaban ?? '',
                    'is_correct' => $isCorrect,
                    'skor_diperoleh' => $skorDiperoleh,
                ]);

                $resultPerSoal[] = [
                    'id_detail' => $detail->id_detail,
                    'isi_soal' => $bankSoal->isi_soal,
                    'gambar_soal' => str_starts_with((string)$bankSoal->gambar_soal, 'data:') ? null : $bankSoal->gambar_soal,
                    'audio_soal' => str_starts_with((string)$bankSoal->audio_soal, 'data:') ? null : $bankSoal->audio_soal,
                    'batas_putar_audio' => $bankSoal->batas_putar_audio,
                    'jenis_soal' => $bankSoal->jenis_soal,
                    'use_ai_grading' => $bankSoal->jenis_soal === 'esai' ? !$bankSoal->isManualEssayGrading() : true,
                    'menunggu_koreksi_manual' => $menungguKoreksiManual,
                    'opsi_jawaban' => $sesi->resolveOpsiForSiswa(
                        $bankSoal,
                        (int) $detail->id_detail,
                        (int) $siswa->id_siswa,
                        $lastAttempt
                    ),
                    'jawaban_siswa' => $teksJawaban,
                    'kunci_jawaban' => $bankSoal->kunci_jawaban,
                    'is_correct' => $isCorrect,
                    'bobot_nilai' => $detail->bobot_nilai,
                    'skor_diperoleh' => $skorDiperoleh,
                ];
            }
        });

        $jumlahBenar = collect($resultPerSoal)->where('is_correct', true)->count();
        $jumlahMenungguKoreksi = collect($resultPerSoal)->where('menunggu_koreksi_manual', true)->count();
        $jumlahSalah = max(0, count($resultPerSoal) - $jumlahBenar - $jumlahMenungguKoreksi);

        // --- Catat Riwayat Percobaan CBT (Multi-attempt Tracking) ---
        $percobaanKe = $lastAttempt + 1;

        $newPercobaan = PercobaanCbt::create([
            'id_siswa' => $siswa->id_siswa,
            'id_sesi' => $id_sesi,
            'percobaan_ke' => $percobaanKe,
            'total_skor' => round($totalSkor, 2),
            'total_bobot' => round($totalBobot, 2),
            'jumlah_soal' => count($resultPerSoal),
            'jumlah_benar' => $jumlahBenar,
            'jumlah_salah' => $jumlahSalah,
            'data_jawaban' => $resultPerSoal,
        ]);

        // --- Logic Pengambilan Nilai Efektif (Tertinggi atau Terbaru sesuai pengaturan sesi) ---
        $metodePenilaian = $sesi->normalizedMetodePenilaian();
        $highestAttempt = PercobaanCbt::syncEffectiveAttempt($siswa->id_siswa, $id_sesi, $metodePenilaian);

        // --- Tandai Permanen Jika Siswa Mengerjakan Melalui Akses Susulan ---
        if ($aksesSusulan && $aksesSusulan->is_aktif) {
            $aksesSusulan->forceFill(['diikuti_pada' => now()])->save();
        }

        // Jika ada esai mode Koreksi Manual Guru, tandai siswa perlu divalidasi di Detail Sesi Guru
        if ($hasPendingManualEssay) {
            \Illuminate\Support\Facades\Cache::put(
                "analisis_diagnostik_stale:{$id_sesi}:{$siswa->id_siswa}",
                true,
                now()->addDays(30)
            );
        }

        // --- Trigger Gemini AI Analisis Diagnostik (Asinkron) ---
        $analisisDiagnostik = null;
        try {
            $effectiveScore = $highestAttempt ? (float)$highestAttempt->total_skor : $totalSkor;
            // 1. Simpan AnalisisDiagnostik awal (instan)
            $analisis = AnalisisDiagnostik::updateOrCreate(
                [
                    'id_siswa' => $siswa->id_siswa,
                    'id_sesi' => $id_sesi,
                ],
                [
                    'skor_total' => $effectiveScore,
                    'tanggal_generate' => now(),
                    'narasi_kekuatan' => 'Sedang diproses oleh AI...',
                    'narasi_kelemahan' => 'Sedang diproses oleh AI...',
                ]
            );

            // 2. Dispatch Job secara asinkron (background queue)
            GenerateAnalisisDiagnostikJob::dispatch($siswa->id_siswa, $id_sesi);

            // 3. Siapkan response instan untuk frontend
            $geminiService = new GeminiService();
            $analisisDiagnostik = [
                'id_analisis' => $analisis->id_analisis,
                'skor_total' => $analisis->skor_total,
                'narasi_kekuatan' => $analisis->narasi_kekuatan,
                'narasi_kelemahan' => $analisis->narasi_kelemahan,
                'tanggal_generate' => $analisis->tanggal_generate,
                'rekap_kognitif' => $geminiService->buildRekapCognitive($siswa->id_siswa, $id_sesi)['rekap_level_kognitif'] ?? null,
            ];
        } catch (\Throwable $e) {
            \Illuminate\Support\Facades\Log::warning('Failed to dispatch Gemini AI analysis job.', [
                'id_siswa' => $siswa->id_siswa,
                'id_sesi' => $id_sesi,
                'error' => $e->getMessage(),
            ]);
        }

        $detailHasilWithMedia = array_map(function (array $item) use ($details) {
            $detail = isset($item['id_detail']) ? $details->get((int) $item['id_detail']) : null;
            $bs = $detail?->bankSoal;
            return array_merge($item, [
                'gambar_soal' => $item['gambar_soal'] ?? $bs?->gambar_soal,
                'gambar_soal_url' => $item['gambar_soal_url'] ?? $bs?->gambar_soal_url,
                'gambar_opsi' => $item['gambar_opsi'] ?? $bs?->gambar_opsi,
                'audio_soal' => $item['audio_soal'] ?? $bs?->audio_soal,
                'audio_soal_url' => $item['audio_soal_url'] ?? $bs?->audio_soal_url,
                'batas_putar_audio' => $item['batas_putar_audio'] ?? $bs?->batas_putar_audio,
                'taksonomi_bloom' => $item['taksonomi_bloom'] ?? $bs?->taksonomi_bloom ?? $bs?->level_kognitif,
                'use_ai_grading' => array_key_exists('use_ai_grading', $item)
                    ? (bool) $item['use_ai_grading']
                    : ($bs ? !$bs->isManualEssayGrading() : true),
                'menunggu_koreksi_manual' => (bool) ($item['menunggu_koreksi_manual'] ?? false),
            ]);
        }, $resultPerSoal);

        return response()->json([
            'message' => 'Ujian berhasil disubmit',
            'total_skor' => round($highestAttempt ? (float)$highestAttempt->total_skor : $totalSkor, 4),
            'skor_percobaan_ini' => round($totalSkor, 4),
            'total_bobot' => round($totalBobot, 4),
            'jumlah_soal' => count($resultPerSoal),
            'jumlah_benar' => $highestAttempt ? $highestAttempt->jumlah_benar : $jumlahBenar,
            'jumlah_salah' => $highestAttempt ? $highestAttempt->jumlah_salah : $jumlahSalah,
            'jumlah_benar_percobaan_ini' => $jumlahBenar,
            'jumlah_salah_percobaan_ini' => $jumlahSalah,
            'jumlah_menunggu_koreksi' => $jumlahMenungguKoreksi,
            'ada_koreksi_manual' => $hasPendingManualEssay,
            'percobaan_ke' => $percobaanKe,
            'percobaan_tertinggi' => $highestAttempt ? $highestAttempt->percobaan_ke : $percobaanKe,
            'percobaan_dipakai' => $highestAttempt ? $highestAttempt->percobaan_ke : $percobaanKe,
            'sesi' => [
                'tampilkan_kunci' => $sesi->tampilkan_kunci,
                'acak_opsi' => (bool) $sesi->acak_opsi,
                'is_susulan' => $access['is_susulan'],
                'metode_penilaian' => $metodePenilaian,
            ],
            'mata_pelajaran' => $sesi->mataPelajaran?->nama_mapel,
            'jenis_asesmen' => $sesi->jenis_asesmen,
            'tipe_soal' => $sesi->tipe_soal,
            'detail_hasil' => $detailHasilWithMedia,
            'analisis_diagnostik' => $analisisDiagnostik,
        ], 200);
    }

    /**
     * Menyimpan jawaban per butir soal secara berkala (auto-save dari browser) ke jawaban_siswa.
     */
    public function cbtSaveAnswer(Request $request, int $id_sesi): JsonResponse
    {
        $siswa = $request->user()->siswa;
        $data = $request->validate([
            'id_detail' => ['required', 'integer', 'exists:detail_sesi_soal,id_detail'],
            'teks_jawaban' => ['nullable', 'string'],
        ]);

        $sesi = SesiAsesmen::findOrFail($id_sesi);

        if ($sesi->id_kelas !== $siswa->kelasAktifAssignment?->id_kelas) {
            return response()->json(['message' => 'Unauthorized'], 403);
        }

        $hasPelanggaran = \App\Models\LogPelanggaranCbt::where('id_siswa', $siswa->id_siswa)
            ->where('id_sesi', $id_sesi)
            ->where('is_resolved', false)
            ->exists();

        if ($hasPelanggaran) {
            return response()->json(['message' => 'Akun terkunci karena pelanggaran. Auto-save diblokir.'], 403);
        }

        $attemptCount = PercobaanCbt::where('id_siswa', $siswa->id_siswa)
            ->where('id_sesi', $id_sesi)
            ->count();

        $hasAnalisis = AnalisisDiagnostik::where('id_siswa', $siswa->id_siswa)
            ->where('id_sesi', $id_sesi)
            ->exists();

        $hasSubmittedAttempt = $attemptCount > 0 || $hasAnalisis;

        $aksesSusulan = AksesSusulanCbt::where('id_sesi', $id_sesi)
            ->where('id_siswa', $siswa->id_siswa)
            ->first();

        $access = $sesi->resolveAccessForSiswa($attemptCount, $hasSubmittedAttempt, $aksesSusulan, now(), 5);

        if (!$access['can_access']) {
            return response()->json(['message' => $access['deny_reason']], 403);
        }

        // SAFE RETAKE LOGIC:
        // Jika sudah ada AnalisisDiagnostik (artinya sudah pernah submit ujian ini),
        // matikan auto-save agar tidak merusak data lama jika siswa batal mengerjakan (menutup browser).
        if ($hasAnalisis && ($sesi->boleh_ulang || $access['is_susulan'])) {
            return response()->json(['message' => 'Auto-save ditangguhkan selama retake untuk melindungi data lama.'], 200);
        }

        $detail = \App\Models\DetailSesiSoal::with('bankSoal')->where('id_detail', $data['id_detail'])->first();
        $isCorrect = false;
        $skorDiperoleh = 0;

        if ($detail && $detail->bankSoal) {
            $bankSoal = $detail->bankSoal;
            $teksJawaban = $data['teks_jawaban'] ?? null;

            if ($teksJawaban !== null && $teksJawaban !== '') {
                if ($bankSoal->jenis_soal === 'pilihan_ganda') {
                    $isCorrect = $teksJawaban === $bankSoal->kunci_jawaban;
                    $skorDiperoleh = $isCorrect ? $detail->bobot_nilai : 0;
                } elseif ($bankSoal->jenis_soal === 'pilihan_ganda_kompleks') {
                    $eval = $this->evaluatePgKompleks($bankSoal->kunci_jawaban, $teksJawaban, (float) $detail->bobot_nilai);
                    $isCorrect = $eval['is_correct'];
                    $skorDiperoleh = $eval['skor_diperoleh'];
                } elseif ($bankSoal->jenis_soal === 'benar_salah') {
                    $eval = \App\Models\BankSoal::evaluateBenarSalah($bankSoal->kunci_jawaban, $teksJawaban, (float) $detail->bobot_nilai);
                    $isCorrect = $eval['is_correct'];
                    $skorDiperoleh = $eval['skor_diperoleh'];
                } elseif ($bankSoal->jenis_soal === 'menjodohkan') {
                    $eval = \App\Models\BankSoal::evaluateMenjodohkan($bankSoal->kunci_jawaban, $teksJawaban, (float) $detail->bobot_nilai);
                    $isCorrect = $eval['is_correct'];
                    $skorDiperoleh = $eval['skor_diperoleh'];
                }
            }
        }

        JawabanSiswa::updateOrCreate(
            [
                'id_siswa' => $siswa->id_siswa,
                'id_detail' => $data['id_detail'],
            ],
            [
                'teks_jawaban' => $data['teks_jawaban'] ?? '',
                'is_correct' => $isCorrect,
                'skor_diperoleh' => $skorDiperoleh,
            ]
        );

        return response()->json(['message' => 'Jawaban tersimpan'], 200);
    }

    /**
     * Mengambil daftar riwayat CBT yang telah dikerjakan siswa (lintas tahun ajaran)
     * lengkap dengan riwayat multi-percobaan (percobaan_cbt) dan status analisis AI.
     */
    public function cbtHistory(Request $request): JsonResponse
    {
        try {
            $siswa = $request->user()?->siswa;
            if (!$siswa) {
                return response()->json(['data' => [], 'tahun_ajaran_options' => []]);
            }

            $kelasRiwayat = $siswa->kelasRiwayat()->with('kelas')->get();
            $kelasIds = $kelasRiwayat->pluck('id_kelas')->unique()->values();

            if ($kelasIds->isEmpty()) {
                return response()->json(['data' => [], 'tahun_ajaran_options' => []]);
            }

            // Urutkan di PHP (bukan ORDER BY MySQL) agar tidak memicu "Out of sort memory"
            // pada server DB dengan sort_buffer kecil (mis. Aiven) karena kolom JSON data_jawaban besar.
            $allPercobaan = PercobaanCbt::where('id_siswa', $siswa->id_siswa)
                ->get()
                ->sortBy('percobaan_ke')
                ->values()
                ->groupBy('id_sesi');

            $analisisSesiIds = AnalisisDiagnostik::where('id_siswa', $siswa->id_siswa)
                ->pluck('id_sesi')
                ->toArray();

            $allAksesSusulan = AksesSusulanCbt::where('id_siswa', $siswa->id_siswa)
                ->get()
                ->keyBy('id_sesi');

            $sessions = SesiAsesmen::query()
                ->with(['kelas', 'mataPelajaran', 'detailSesiSoal.bankSoal'])
                ->whereIn('id_kelas', $kelasIds)
                ->latest('waktu_mulai')
                ->get()
                ->filter(function (SesiAsesmen $sesi) use ($siswa, $allPercobaan, $analisisSesiIds, $allAksesSusulan) {
                    if ($allPercobaan->has($sesi->id_sesi) && $allPercobaan->get($sesi->id_sesi)->isNotEmpty()) {
                        return true;
                    }

                    if (in_array($sesi->id_sesi, $analisisSesiIds)) {
                        return true;
                    }

                    try {
                        $akses = $allAksesSusulan->get($sesi->id_sesi);
                        $effectiveEnd = ($akses && $akses->is_aktif)
                            ? $akses->waktu_selesai_susulan
                            : $sesi->waktu_selesai;
                        $isEnded = $effectiveEnd && \Carbon\Carbon::parse($effectiveEnd)->isPast();
                        if ($isEnded) {
                            return true;
                        }
                    } catch (\Throwable) {}

                    return false;
                })
                ->map(function (SesiAsesmen $sesi) use ($siswa, $allPercobaan, $analisisSesiIds, $allAksesSusulan) {
                    $detailIds = $sesi->detailSesiSoal->pluck('id_detail');
                    $jawaban = JawabanSiswa::where('id_siswa', $siswa->id_siswa)
                        ->whereIn('id_detail', $detailIds)
                        ->get();

                    $totalBobot = (float) $sesi->effectiveTotalBobot();
                    $percobaanList = $allPercobaan->get($sesi->id_sesi, collect());
                    $percobaanTertinggi = 1;

                    try {
                        $resolvedFallback = $sesi->resolveSoalForSiswa($siswa->id_siswa, 0);
                        $fallbackCount = $resolvedFallback['details']->count();
                    } catch (\Throwable) {
                        $fallbackCount = $sesi->detailSesiSoal->count();
                    }

                    $jumlahSoal = $jawaban->count() > 0 ? $jawaban->count() : $fallbackCount;
                    $jumlahDijawab = $jawaban->count();

                    $metodePenilaian = $sesi->normalizedMetodePenilaian();

                    if ($percobaanList->isNotEmpty()) {
                        $highest = PercobaanCbt::selectEffectiveAttempt($percobaanList, $metodePenilaian);

                        $totalSkor = (float) ($highest?->total_skor ?? 0);
                        $totalBobot = (float) ($highest?->total_bobot ?? $totalBobot);
                        $jumlahBenar = (int) ($highest?->jumlah_benar ?? 0);
                        $percobaanTertinggi = (int) ($highest?->percobaan_ke ?? 1);
                        $jumlahSoal = (int) ($highest?->jumlah_soal ?? $jumlahSoal);
                        $answeredInAttempt = collect($highest?->data_jawaban ?? [])
                            ->filter(function ($d) {
                                if (!isset($d['jawaban_siswa'])) {
                                    return false;
                                }
                                $val = $d['jawaban_siswa'];
                                if (is_array($val)) {
                                    return !empty($val);
                                }
                                return trim((string) $val) !== '';
                            })
                            ->count();
                        $jumlahDijawab = $answeredInAttempt > 0 ? $answeredInAttempt : (int) ($highest?->jumlah_soal ?? 0);
                    } else {
                        $totalSkor = (float) $jawaban->sum('skor_diperoleh');
                        $jumlahBenar = (int) $jawaban->where('is_correct', true)->count();
                    }

                    $riwayatPercobaan = $percobaanList->map(function ($p) {
                        $submittedAt = null;
                        if ($p->created_at instanceof \DateTimeInterface) {
                            $submittedAt = $p->created_at->format('Y-m-d H:i:s');
                        } elseif (is_string($p->created_at)) {
                            $submittedAt = $p->created_at;
                        }

                        return [
                            'id_percobaan' => $p->id_percobaan,
                            'percobaan_ke' => $p->percobaan_ke,
                            'total_skor' => (float) $p->total_skor,
                            'total_bobot' => (float) $p->total_bobot,
                            'jumlah_soal' => $p->jumlah_soal,
                            'jumlah_benar' => $p->jumlah_benar,
                            'jumlah_salah' => $p->jumlah_salah,
                            'submitted_at' => $submittedAt,
                        ];
                    })->values();

                    $jumlahPercobaan = $riwayatPercobaan->count();
                    if ($jumlahPercobaan === 0 && $jawaban->isNotEmpty()) {
                        $jumlahPercobaan = 1;
                    }

                    $maxUpdated = $jawaban->max('updated_at');
                    $submittedAtFinal = null;
                    if ($maxUpdated instanceof \DateTimeInterface) {
                        $submittedAtFinal = $maxUpdated->toIso8601String();
                    } elseif (is_string($maxUpdated)) {
                        $submittedAtFinal = $maxUpdated;
                    } else {
                        $lastCreatedAt = $percobaanList->last()?->created_at;
                        if ($lastCreatedAt instanceof \DateTimeInterface) {
                            $submittedAtFinal = $lastCreatedAt->toIso8601String();
                        } elseif (is_string($lastCreatedAt)) {
                            $submittedAtFinal = $lastCreatedAt;
                        }
                    }

                    $aksesSusulan = $allAksesSusulan->get($sesi->id_sesi);

                    return [
                        'id_sesi' => $sesi->id_sesi,
                        'mata_pelajaran' => $sesi->mataPelajaran?->nama_mapel,
                        'kelas' => $sesi->kelas?->nama_kelas,
                        'tahun_ajaran' => $sesi->kelas?->tahun_ajaran,
                        'tipe_soal' => $sesi->tipe_soal,
                        'jenis_asesmen' => $sesi->jenis_asesmen,
                        'waktu_mulai' => $sesi->waktu_mulai,
                        'durasi_menit' => $sesi->durasi_menit,
                        'boleh_ulang' => (bool) $sesi->boleh_ulang,
                        'maks_percobaan' => $sesi->boleh_ulang ? $sesi->maks_percobaan : null,
                        'metode_penilaian' => $metodePenilaian,
                        'jumlah_soal' => $jumlahSoal,
                        'jumlah_dijawab' => $jumlahDijawab,
                        'jumlah_benar' => $jumlahBenar,
                        'total_skor' => round($totalSkor, 2),
                        'total_bobot' => round($totalBobot, 2),
                        'jumlah_percobaan' => $jumlahPercobaan,
                        'percobaan_tertinggi' => $percobaanTertinggi,
                        'percobaan_dipakai' => $percobaanTertinggi,
                        'riwayat_percobaan' => $riwayatPercobaan,
                        'submitted_at' => $submittedAtFinal,
                        'has_analisis' => in_array($sesi->id_sesi, $analisisSesiIds),
                        'has_token' => !empty($sesi->token),
                        'diikuti_susulan' => (bool) ($aksesSusulan && $aksesSusulan->diikuti_pada !== null),
                        'diikuti_susulan_pada' => $aksesSusulan?->diikuti_pada,
                        'catatan_susulan' => $aksesSusulan?->catatan,
                    ];
                });

            $tahunAjaranOptions = $kelasRiwayat
                ->map(fn ($ks) => $ks->tahun_ajaran ?: $ks->kelas?->tahun_ajaran)
                ->merge($sessions->pluck('tahun_ajaran'))
                ->filter()
                ->unique()
                ->sortDesc()
                ->values();

            return response()->json([
                'data' => $sessions->values(),
                'tahun_ajaran_options' => $tahunAjaranOptions,
            ]);
        } catch (\Throwable $e) {
            \Illuminate\Support\Facades\Log::error('cbtHistory error: ' . $e->getMessage(), [
                'trace' => $e->getTraceAsString(),
            ]);
            return response()->json([
                'message' => config('app.debug')
                    ? 'Gagal memuat riwayat CBT: ' . $e->getMessage()
                    : 'Gagal memuat riwayat CBT. Silakan coba lagi beberapa saat.',
                'data' => [],
                'tahun_ajaran_options' => [],
            ], 500);
        }
    }

    /**
     * Mengambil detail ulasan (review) hasil ujian CBT siswa beserta gambar/audio soal,
     * kunci jawaban (jika diizinkan guru), dan laporan analisis diagnostik Gemini AI.
     */
    public function cbtReview(Request $request, int $id_sesi): JsonResponse
    {
        $siswa = $request->user()?->siswa;
        if (!$siswa) {
            return response()->json(['message' => 'Profil siswa tidak ditemukan.'], 404);
        }

        $sesi = SesiAsesmen::query()
            ->with(['mataPelajaran', 'kelas', 'detailSesiSoal.bankSoal'])
            ->findOrFail($id_sesi);

        $detailIds = $sesi->detailSesiSoal->pluck('id_detail');
        $jawaban = JawabanSiswa::where('id_siswa', $siswa->id_siswa)
            ->whereIn('id_detail', $detailIds)
            ->get()
            ->keyBy('id_detail');

        $riwayatPercobaanRaw = PercobaanCbt::where('id_siswa', $siswa->id_siswa)
            ->where('id_sesi', $id_sesi)
            ->get()
            ->sortBy('percobaan_ke')
            ->values();

        $analisis = AnalisisDiagnostik::where('id_siswa', $siswa->id_siswa)
            ->where('id_sesi', $id_sesi)
            ->first();

        $isEnded = $sesi->waktu_selesai && \Carbon\Carbon::parse($sesi->waktu_selesai)->isPast();

        // Hanya izinkan review jika siswa sudah pernah submit ujian (ada di PercobaanCbt / AnalisisDiagnostik)
        // atau jika waktu ujian sudah berakhir dan siswa memiliki jawaban tersimpan.
        if ($riwayatPercobaanRaw->isEmpty() && !$analisis && (!$isEnded || $jawaban->isEmpty())) {
            return response()->json(['message' => 'Anda belum menyelesaikan pengerjaan ujian ini.'], 403);
        }

        // KEAMANAN: Hanya tampilkan soal yang benar-benar sudah pernah dikerjakan/disubmit oleh siswa.
        // Soal baru yang ditambahkan oleh Guru setelah siswa mengerjakan TIDAK BOLEH ditampilkan
        // sebelum siswa mengerjakan ulang dan mengumpulkan soal tersebut.
        $attemptedDetailIds = collect();
        if ($riwayatPercobaanRaw->isNotEmpty()) {
            $attemptedDetailIds = $riwayatPercobaanRaw
                ->flatMap(fn ($p) => collect($p->data_jawaban ?? [])->pluck('id_detail'))
                ->filter()
                ->map(fn ($id) => (int) $id)
                ->unique()
                ->values();
        }
        if ($attemptedDetailIds->isEmpty()) {
            $attemptedDetailIds = $jawaban->keys()->map(fn ($id) => (int) $id)->values();
        }

        $totalSkor = 0;
        $totalBobot = 0;

        $attemptedDetails = $sesi->detailSesiSoal
            ->filter(fn ($detail) => $attemptedDetailIds->contains((int) $detail->id_detail))
            ->values();

        $attemptedDetailsMap = $attemptedDetails->keyBy('id_detail');

        $metodePenilaian = $sesi->normalizedMetodePenilaian();
        $highestForReview = $riwayatPercobaanRaw->isNotEmpty()
            ? PercobaanCbt::selectEffectiveAttempt($riwayatPercobaanRaw, $metodePenilaian)
            : null;
        $highestDataByDetail = collect($highestForReview?->data_jawaban ?? [])->keyBy('id_detail');

        $soalReview = $attemptedDetails->map(function ($detail) use ($sesi, $siswa, $jawaban, $highestDataByDetail, &$totalSkor, &$totalBobot) {
            $bankSoal = $detail->bankSoal;
            $answer = $jawaban->get($detail->id_detail);
            $djAttempt = $highestDataByDetail->get($detail->id_detail);
            $totalBobot += $detail->bobot_nilai;

            $skorDiperoleh = $answer ? (float) $answer->skor_diperoleh : 0;
            $totalSkor += $skorDiperoleh;

            return [
                'id_detail' => $detail->id_detail,
                'isi_soal' => $bankSoal->isi_soal,
                'gambar_soal' => $bankSoal->gambar_soal,
                'gambar_soal_url' => $bankSoal->gambar_soal_url,
                'audio_soal' => $bankSoal->audio_soal,
                'audio_soal_url' => $bankSoal->audio_soal_url,
                'batas_putar_audio' => $bankSoal->batas_putar_audio,
                'jenis_soal' => $bankSoal->jenis_soal,
                'use_ai_grading' => $bankSoal->jenis_soal === 'esai' ? !$bankSoal->isManualEssayGrading() : true,
                'menunggu_koreksi_manual' => (bool) ($djAttempt['menunggu_koreksi_manual'] ?? false),
                'taksonomi_bloom' => $bankSoal->taksonomi_bloom ?? $bankSoal->level_kognitif,
                'opsi_jawaban' => $sesi->resolveOpsiForSiswa($bankSoal, (int) $detail->id_detail, (int) $siswa->id_siswa, 0),
                'gambar_opsi' => $bankSoal->gambar_opsi,
                'kunci_jawaban' => $bankSoal->kunci_jawaban,
                'bobot_nilai' => $detail->bobot_nilai,
                'jawaban_siswa' => $answer?->teks_jawaban,
                'is_correct' => $answer?->is_correct ?? false,
                'skor_diperoleh' => $skorDiperoleh,
            ];
        });

        $analisisDiagnostik = null;
        if ($analisis) {
            $geminiService = new GeminiService();
            $analisisDiagnostik = [
                'id_analisis' => $analisis->id_analisis,
                'skor_total' => $analisis->skor_total,
                'narasi_kekuatan' => $analisis->narasi_kekuatan,
                'narasi_kelemahan' => $analisis->narasi_kelemahan,
                'tanggal_generate' => $analisis->tanggal_generate,
                'rekap_kognitif' => $geminiService->buildRekapCognitive($siswa->id_siswa, $id_sesi)['rekap_level_kognitif'] ?? null,
            ];
        }

        $percobaanTertinggi = 1;
        if ($highestForReview) {
            $totalSkor = (float) $highestForReview->total_skor;
            $totalBobot = (float) $highestForReview->total_bobot;
            $jumlahBenar = $highestForReview->jumlah_benar;
            $percobaanTertinggi = $highestForReview->percobaan_ke;
        } else {
            $jumlahBenar = $soalReview->where('is_correct', true)->count();
        }

        $riwayatPercobaan = $riwayatPercobaanRaw->map(function ($p) use ($attemptedDetailsMap) {
            $enrichedJawaban = collect($p->data_jawaban ?? [])->map(function ($dj) use ($attemptedDetailsMap) {
                $detail = isset($dj['id_detail']) ? $attemptedDetailsMap->get((int) $dj['id_detail']) : null;
                $bs = $detail?->bankSoal;
                return array_merge($dj, [
                    'gambar_soal' => $dj['gambar_soal'] ?? $bs?->gambar_soal,
                    'gambar_soal_url' => $dj['gambar_soal_url'] ?? $bs?->gambar_soal_url,
                    'gambar_opsi' => $dj['gambar_opsi'] ?? $bs?->gambar_opsi,
                    'audio_soal' => $dj['audio_soal'] ?? $bs?->audio_soal,
                    'audio_soal_url' => $dj['audio_soal_url'] ?? $bs?->audio_soal_url,
                    'batas_putar_audio' => $dj['batas_putar_audio'] ?? $bs?->batas_putar_audio,
                    'taksonomi_bloom' => $dj['taksonomi_bloom'] ?? $bs?->taksonomi_bloom ?? $bs?->level_kognitif,
                    'use_ai_grading' => array_key_exists('use_ai_grading', $dj)
                        ? (bool) $dj['use_ai_grading']
                        : ($bs ? !$bs->isManualEssayGrading() : true),
                    'menunggu_koreksi_manual' => (bool) ($dj['menunggu_koreksi_manual'] ?? false),
                ]);
            })->values()->all();

            return [
                'id_percobaan' => $p->id_percobaan,
                'percobaan_ke' => $p->percobaan_ke,
                'total_skor' => (float) $p->total_skor,
                'total_bobot' => (float) $p->total_bobot,
                'jumlah_soal' => $p->jumlah_soal,
                'jumlah_benar' => $p->jumlah_benar,
                'jumlah_salah' => $p->jumlah_salah,
                'data_jawaban' => $enrichedJawaban,
                'submitted_at' => $p->created_at?->format('Y-m-d H:i:s'),
            ];
        })->values();

        return response()->json([
            'sesi' => [
                'id_sesi' => $sesi->id_sesi,
                'mata_pelajaran' => $sesi->mataPelajaran?->nama_mapel,
                'kelas' => $sesi->kelas?->nama_kelas,
                'jenis_asesmen' => $sesi->jenis_asesmen,
                'tipe_soal' => $sesi->tipe_soal,
                'waktu_mulai' => $sesi->waktu_mulai,
                'durasi_menit' => $sesi->durasi_menit,
                'boleh_ulang' => (bool) $sesi->boleh_ulang,
                'maks_percobaan' => $sesi->boleh_ulang ? $sesi->maks_percobaan : null,
                'metode_penilaian' => $metodePenilaian,
                'tampilkan_kunci' => $sesi->tampilkan_kunci,
                'acak_opsi' => (bool) $sesi->acak_opsi,
            ],
            'total_skor' => round($totalSkor, 2),
            'total_bobot' => round($totalBobot, 2),
            'jumlah_benar' => $jumlahBenar,
            'jumlah_soal' => $soalReview->count(),
            'percobaan_tertinggi' => $percobaanTertinggi,
            'percobaan_dipakai' => $percobaanTertinggi,
            'jumlah_percobaan' => $riwayatPercobaan->count() > 0 ? $riwayatPercobaan->count() : 1,
            'riwayat_percobaan' => $riwayatPercobaan,
            'soal' => $soalReview->values(),
            'analisis_diagnostik' => $analisisDiagnostik,
        ]);
    }

    /**
     * Mencatat pelanggaran integritas ujian (pindah tab, keluar fullscreen, blur, dll.)
     * ke tabel log_pelanggaran_cbt untuk sistem anti-cheat CBT.
     */
    public function logPelanggaran(Request $request, $id_sesi): JsonResponse
    {
        $siswa = $request->user()->siswa;
        if (!$siswa) {
            return response()->json(['message' => 'Unauthorized'], 401);
        }

        $validator = validator($request->all(), [
            'jenis_pelanggaran' => ['required', 'string', 'max:50'],
            'keterangan' => ['nullable', 'string'],
        ]);

        if ($validator->fails()) {
            return response()->json(['message' => 'Invalid data', 'errors' => $validator->errors()], 422);
        }

        \App\Models\LogPelanggaranCbt::create([
            'id_sesi' => $id_sesi,
            'id_siswa' => $siswa->id_siswa,
            'jenis_pelanggaran' => $request->jenis_pelanggaran,
            'keterangan' => $request->keterangan,
            'user_agent' => $request->userAgent(),
            'is_resolved' => false,
        ]);

        return response()->json(['message' => 'Pelanggaran dicatat']);
    }

    /**
     * Evaluasi jawaban pilihan ganda kompleks (exact match).
     * Siswa hanya dinilai benar (bobot penuh) jika menjawab sama persis dengan kunci jawaban:
     * tidak boleh kurang dan tidak boleh lebih.
     */
    /**
     * Menghitung skor parsial/penuh untuk soal bertipe Pilihan Ganda Kompleks
     * berdasarkan proporsi pilihan benar vs pilihan salah siswa.
     */
    public function evaluatePgKompleks(?string $kunciJawaban, ?string $teksJawaban, float $bobotNilai): array
    {
        $kunciRaw = json_decode($kunciJawaban, true);
        if (!is_array($kunciRaw)) {
            $kunciRaw = array_filter(array_map('trim', explode(',', (string) $kunciJawaban)));
        }
        $kunciArr = array_values(array_unique(array_filter(array_map('trim', (array) $kunciRaw))));

        $jawabRaw = json_decode($teksJawaban, true);
        if (!is_array($jawabRaw)) {
            $jawabRaw = ($teksJawaban !== '' && $teksJawaban !== null) ? [$teksJawaban] : [];
        }
        $jawabArr = array_values(array_unique(array_filter(array_map('trim', (array) $jawabRaw))));

        sort($kunciArr);
        sort($jawabArr);

        $isCorrect = (count($kunciArr) > 0 && $kunciArr === $jawabArr);
        $skorDiperoleh = $isCorrect ? $bobotNilai : 0.0;

        return [
            'is_correct' => $isCorrect,
            'skor_diperoleh' => $skorDiperoleh,
        ];
    }
}