<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Guru;
use App\Models\Siswa;
use App\Models\Kelas;
use App\Models\LogAktivitas;
use App\Models\TahunAjaran;
use App\Models\Pengguna;
use App\Models\MataPelajaran;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Carbon\Carbon;

class AdminDashboardController extends Controller
{
    private const AUTH_LOG_TYPES = ['login', 'login_gagal', 'login_diblokir', 'logout', 'keamanan'];

    public function index(): JsonResponse
    {
        $totalGuru = Guru::count();
        $totalSiswa = Siswa::count();
        $totalPenggunaAktif = Pengguna::where('is_aktif', true)->count();
        $totalPenggunaArsip = Pengguna::where('is_aktif', false)->count();

        
        $tahunAjaranAktif = TahunAjaran::where('is_aktif', true)->first();
        
        // Fallback to all classes if no active academic year is set
        if ($tahunAjaranAktif) {
            $periodeLabel = sprintf('%s - Semester %s', $tahunAjaranAktif->nama_tahun_ajaran, ucfirst($tahunAjaranAktif->semester));
            $totalKelas = Kelas::where('tahun_ajaran', $periodeLabel)->count();
        } else {
            $totalKelas = Kelas::count();
        }
            
        $totalMapel = MataPelajaran::count();

        // System Logs: Fetch from LogAktivitas table (termasuk log autentikasi terbaru)
        $recentLogs = LogAktivitas::with(['aktor.admin', 'aktor.guru', 'aktor.siswa'])
            ->latest('created_at')
            ->latest('id_log')
            ->limit(10)
            ->get()
            ->map(fn (LogAktivitas $log): array => $this->formatLogItem($log));

        // Chart Data Aggregations
        $chartData = [
            'siswa_per_kelas' => [],
            'siswa_per_tingkat' => [],
            'soal_per_mapel' => [],
            'soal_per_tingkat_kelas' => [],
            'soal_per_level_kognitif' => [],
            'kelas_per_semester' => [],
        ];

        // Helper ordering untuk tingkat SMA (X -> XI -> XII -> Lainnya)
        $tingkatRank = static function (?string $tingkat): int {
            return match (strtoupper(trim((string) $tingkat))) {
                'X' => 1,
                'XI' => 2,
                'XII' => 3,
                default => 99,
            };
        };

        $sortClassesNaturally = static function ($classes) use ($tingkatRank) {
            return $classes->sort(function ($a, $b) use ($tingkatRank) {
                $partsA = explode(' ', trim((string) $a->nama_kelas));
                $partsB = explode(' ', trim((string) $b->nama_kelas));
                $rankCmp = $tingkatRank($partsA[0] ?? '') <=> $tingkatRank($partsB[0] ?? '');
                if ($rankCmp !== 0) {
                    return $rankCmp;
                }
                return strnatcasecmp((string) $a->nama_kelas, (string) $b->nama_kelas);
            })->values();
        };

        // 1. & 2. Siswa per Kelas & Siswa per Tingkat (grouped by tahun_ajaran)
        $kelas = Kelas::withCount('kelasSiswa')->get();
        $chartData['siswa_per_kelas'] = $kelas->groupBy('tahun_ajaran')->map(function ($classes) use ($sortClassesNaturally) {
            return $sortClassesNaturally($classes)->map(function ($c) {
                return [
                    'point_key' => 'kelas_' . $c->id_kelas,
                    'id_kelas' => (int) $c->id_kelas,
                    'name' => $c->nama_kelas,
                    'tahun_ajaran' => $c->tahun_ajaran,
                    'value' => (int) $c->kelas_siswa_count,
                ];
            })->values();
        })->toArray();

        $chartData['siswa_per_tingkat'] = $kelas->groupBy('tahun_ajaran')->map(function ($classes) use ($tingkatRank) {
            $tingkatMap = [];
            foreach ($classes as $c) {
                // Asumsi: Tingkat adalah kata pertama dari nama kelas (misal: "X IPA 1" -> "X")
                $parts = explode(' ', trim((string) $c->nama_kelas));
                $tingkat = !empty($parts[0]) ? strtoupper($parts[0]) : 'Lainnya';
                if (!isset($tingkatMap[$tingkat])) {
                    $tingkatMap[$tingkat] = 0;
                }
                $tingkatMap[$tingkat] += (int) $c->kelas_siswa_count;
            }
            $result = [];
            foreach ($tingkatMap as $tingkat => $count) {
                $result[] = [
                    'point_key' => 'tingkat_' . $tingkat,
                    'tingkat' => $tingkat,
                    'name' => "Kelas {$tingkat}",
                    'value' => (int) $count,
                ];
            }
            return collect($result)
                ->sort(fn ($a, $b) => ($tingkatRank($a['tingkat']) <=> $tingkatRank($b['tingkat'])) ?: strcmp($a['name'], $b['name']))
                ->values()
                ->toArray();
        })->toArray();

        // 3. Soal per Mapel (Global, not bound to tahun_ajaran)
        $chartData['soal_per_mapel'] = \App\Models\BankSoal::with('mataPelajaran')
            ->select('id_mapel', DB::raw('count(*) as total'))
            ->groupBy('id_mapel')
            ->get()
            ->map(function ($s) {
                $namaMapel = $s->mataPelajaran?->nama_mapel ?? 'Tanpa Mapel';
                $tingkat = $s->mataPelajaran?->tingkat;
                $name = $s->mataPelajaran
                    ? ($tingkat ? "{$namaMapel} ({$tingkat})" : $namaMapel)
                    : 'Tanpa Mapel';

                return [
                    'point_key' => 'mapel_' . ($s->id_mapel ?? 'none'),
                    'name' => $name,
                    'nama_mapel' => $namaMapel,
                    'tingkat' => $tingkat,
                    'value' => (int) $s->total,
                ];
            })
            ->sort(fn ($a, $b) => strnatcasecmp($a['name'], $b['name']))
            ->values()
            ->toArray();

        // 4. Soal per Tingkat Kelas (Global)
        $chartData['soal_per_tingkat_kelas'] = DB::table('bank_soal')
            ->join('mata_pelajaran', 'bank_soal.id_mapel', '=', 'mata_pelajaran.id_mapel')
            ->select('mata_pelajaran.tingkat', DB::raw('count(*) as total'))
            ->groupBy('mata_pelajaran.tingkat')
            ->get()
            ->map(function ($item) {
                return [
                    'point_key' => 'soal_tingkat_' . ($item->tingkat ?? 'other'),
                    'tingkat' => $item->tingkat,
                    'name' => 'Tingkat ' . $item->tingkat,
                    'value' => (int) $item->total,
                ];
            })
            ->sort(fn ($a, $b) => ($tingkatRank($a['tingkat']) <=> $tingkatRank($b['tingkat'])) ?: strcmp($a['name'], $b['name']))
            ->values()
            ->toArray();

        // 5. Soal per Level Kognitif (Global, urutan C1..C6 lalu lainnya)
        $bloomOrder = ['C1' => 1, 'C2' => 2, 'C3' => 3, 'C4' => 4, 'C5' => 5, 'C6' => 6];
        $bloomDescriptions = [
            'C1' => 'Mengingat',
            'C2' => 'Memahami',
            'C3' => 'Menerapkan',
            'C4' => 'Menganalisis',
            'C5' => 'Mengevaluasi',
            'C6' => 'Mencipta',
        ];
        $chartData['soal_per_level_kognitif'] = \App\Models\BankSoal::select('level_kognitif', DB::raw('count(*) as total'))
            ->groupBy('level_kognitif')
            ->get()
            ->map(function ($item) use ($bloomDescriptions) {
                $code = $item->level_kognitif ?: 'N/A';
                $desc = $bloomDescriptions[$code] ?? null;
                return [
                    'point_key' => 'kognitif_' . $code,
                    'name' => $code,
                    'label' => $desc ? "{$code} — {$desc}" : $code,
                    'description' => $desc,
                    'value' => (int) $item->total,
                ];
            })
            ->sort(fn ($a, $b) => (($bloomOrder[$a['name']] ?? 99) <=> ($bloomOrder[$b['name']] ?? 99)) ?: strcmp($a['name'], $b['name']))
            ->values()
            ->toArray();

        // 6. Kelas per Semester (Global history)
        $chartData['kelas_per_semester'] = Kelas::select('tahun_ajaran', DB::raw('count(*) as total'))
            ->groupBy('tahun_ajaran')
            ->get()
            ->map(function ($item) {
                $ta = $item->tahun_ajaran ?: 'N/A';
                return [
                    'point_key' => 'sem_' . md5($ta),
                    'name' => $ta,
                    'value' => (int) $item->total,
                ];
            })
            ->sort(fn ($a, $b) => strnatcasecmp($a['name'], $b['name']))
            ->values()
            ->toArray();

        // Options for filter (gabungkan TahunAjaran master + periode yang ada di tabel kelas)
        $tahunAjaranOptions = TahunAjaran::orderBy('created_at', 'desc')
            ->get()
            ->toBase()
            ->map(fn ($t) => $t->nama_tahun_ajaran . ' - Semester ' . ucfirst($t->semester))
            ->merge($kelas->pluck('tahun_ajaran'))
            ->filter()
            ->unique()
            ->values()
            ->toArray();

        return response()->json([
            'summary' => [
                'total_guru' => $totalGuru,
                'total_siswa' => $totalSiswa,
                'total_pengguna_aktif' => $totalPenggunaAktif,
                'total_pengguna_arsip' => $totalPenggunaArsip,
                'total_kelas' => $totalKelas,
                'total_mapel' => $totalMapel,
            ],
            'chart' => $chartData,
            'tahun_ajaran_options' => $tahunAjaranOptions,
            'logs' => $recentLogs,
        ]);
    }

    public function logs(Request $request): JsonResponse
    {
        $kategori = trim((string) $request->query('kategori', 'all'));
        $role = trim((string) $request->query('role', 'all'));
        $search = trim((string) $request->query('search', ''));
        $perPage = max(5, min(50, (int) $request->query('per_page', 15)));

        $query = LogAktivitas::query()
            ->with(['aktor.admin', 'aktor.guru', 'aktor.siswa'])
            ->latest('created_at')
            ->latest('id_log');

        if ($kategori !== '' && $kategori !== 'all') {
            if ($kategori === 'autentikasi') {
                $query->whereIn('tipe_aksi', self::AUTH_LOG_TYPES);
            } elseif ($kategori === 'sistem') {
                $query->whereNotIn('tipe_aksi', self::AUTH_LOG_TYPES);
            } else {
                $query->where('tipe_aksi', $kategori);
            }
        }

        if ($role !== '' && $role !== 'all') {
            if ($role === 'sistem') {
                $query->whereNull('id_pengguna_aktor');
            } else {
                $query->whereHas('aktor', fn ($q) => $q->where('role', $role));
            }
        }

        if ($search !== '') {
            $like = '%' . $search . '%';
            $query->where(function ($q) use ($like): void {
                $q->where('deskripsi', 'like', $like)
                    ->orWhere('tipe_aksi', 'like', $like)
                    ->orWhereHas('aktor', function ($aq) use ($like): void {
                        $aq->where('username', 'like', $like)
                            ->orWhereHas('admin', fn ($p) => $p->where('nama_lengkap', 'like', $like))
                            ->orWhereHas('guru', fn ($p) => $p->where('nama_lengkap', 'like', $like))
                            ->orWhereHas('siswa', fn ($p) => $p->where('nama_lengkap', 'like', $like));
                    });
            });
        }

        $paginator = $query->paginate($perPage);

        $summaryCounts = LogAktivitas::query()
            ->select('tipe_aksi', DB::raw('COUNT(*) as total'))
            ->groupBy('tipe_aksi')
            ->pluck('total', 'tipe_aksi');

        return response()->json([
            'data' => collect($paginator->items())
                ->map(fn (LogAktivitas $log): array => $this->formatLogItem($log))
                ->values(),
            'meta' => [
                'current_page' => $paginator->currentPage(),
                'last_page' => $paginator->lastPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
                'from' => $paginator->firstItem(),
                'to' => $paginator->lastItem(),
            ],
            'summary' => [
                'total' => (int) $summaryCounts->sum(),
                'login' => (int) ($summaryCounts['login'] ?? 0),
                'login_gagal' => (int) ($summaryCounts['login_gagal'] ?? 0),
                'login_diblokir' => (int) ($summaryCounts['login_diblokir'] ?? 0),
                'logout' => (int) ($summaryCounts['logout'] ?? 0),
                'keamanan' => (int) ($summaryCounts['keamanan'] ?? 0),
            ],
        ]);
    }

    protected function formatLogItem(LogAktivitas $log): array
    {
        $profile = $log->aktor?->admin ?? $log->aktor?->guru ?? $log->aktor?->siswa;

        return [
            'id' => $log->id_log,
            'tipe_aksi' => $log->tipe_aksi,
            'tanggal' => $log->created_at ? $log->created_at->format('Y-m-d H:i') : '-',
            'deskripsi' => $log->deskripsi,
            'nama_lengkap' => $profile?->nama_lengkap ?? $log->aktor?->username ?? 'Tamu / Sistem',
            'username' => $log->aktor?->username,
            'role' => $log->aktor?->role ?? 'sistem',
        ];
    }
}
