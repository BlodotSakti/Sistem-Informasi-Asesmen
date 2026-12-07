<?php

namespace Tests\Feature\Api;

use App\Models\AnalisisDiagnostik;
use App\Models\BeritaAcara;
use App\Models\Kelas;
use App\Models\KelasSiswa;
use App\Models\MataPelajaran;
use App\Models\Pengguna;
use App\Models\PenugasanPembelajaran;
use App\Models\PercobaanCbt;
use App\Models\SesiAsesmen;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class LongitudinalHistoryTest extends TestCase
{
    use RefreshDatabase;

    public function test_guru_analytics_supports_current_class_and_longitudinal_x_to_xii_scope(): void
    {
        $guruLama = $this->makeUser('guru', 'guru_lama', 'Guru Kelas X-XI', ['nip' => '198501012020010001']);
        $guruBaru = $this->makeUser('guru', 'guru_baru', 'Guru Kelas XII', ['nip' => '198601012020010002']);
        $siswa = $this->makeUser('siswa', 'siswa_long', 'Budi Longitudinal', ['nisn' => '0061234567']);

        $mapel = MataPelajaran::create([
            'nama_mapel' => 'Matematika',
            'tingkat' => 'X',
        ]);

        $kelasX = Kelas::create([
            'id_guru_wali' => $guruLama->guru->id_guru,
            'nama_kelas' => 'X IPA 1',
            'tahun_ajaran' => '2024/2025',
        ]);
        $kelasXI = Kelas::create([
            'id_guru_wali' => $guruLama->guru->id_guru,
            'nama_kelas' => 'XI IPA 1',
            'tahun_ajaran' => '2025/2026',
        ]);
        $kelasXII = Kelas::create([
            'id_guru_wali' => $guruBaru->guru->id_guru,
            'nama_kelas' => 'XII IPA 1',
            'tahun_ajaran' => '2026/2027',
        ]);

        KelasSiswa::create([
            'id_kelas' => $kelasX->id_kelas,
            'id_siswa' => $siswa->siswa->id_siswa,
            'tahun_ajaran' => '2024/2025',
            'is_aktif' => false,
            'tanggal_masuk' => '2024-07-15',
            'tanggal_keluar' => '2025-06-20',
        ]);
        KelasSiswa::create([
            'id_kelas' => $kelasXI->id_kelas,
            'id_siswa' => $siswa->siswa->id_siswa,
            'tahun_ajaran' => '2025/2026',
            'is_aktif' => false,
            'tanggal_masuk' => '2025-07-15',
            'tanggal_keluar' => '2026-06-20',
        ]);
        KelasSiswa::create([
            'id_kelas' => $kelasXII->id_kelas,
            'id_siswa' => $siswa->siswa->id_siswa,
            'tahun_ajaran' => '2026/2027',
            'is_aktif' => true,
            'tanggal_masuk' => '2026-07-15',
        ]);

        PenugasanPembelajaran::create([
            'id_kelas' => $kelasXII->id_kelas,
            'id_mapel' => $mapel->id_mapel,
            'id_guru' => $guruBaru->guru->id_guru,
            'tahun_ajaran' => '2026/2027',
            'is_aktif' => true,
        ]);

        $sesiX = SesiAsesmen::create([
            'id_kelas' => $kelasX->id_kelas,
            'id_mapel' => $mapel->id_mapel,
            'tipe_soal' => 'UH',
            'jenis_asesmen' => 'ujian',
            'waktu_mulai' => '2024-10-10 08:00:00',
            'waktu_selesai' => '2024-10-10 09:00:00',
            'durasi_menit' => 60,
        ]);
        $sesiXI = SesiAsesmen::create([
            'id_kelas' => $kelasXI->id_kelas,
            'id_mapel' => $mapel->id_mapel,
            'tipe_soal' => 'UTS',
            'jenis_asesmen' => 'ujian',
            'waktu_mulai' => '2025-10-10 08:00:00',
            'waktu_selesai' => '2025-10-10 09:00:00',
            'durasi_menit' => 60,
        ]);
        $sesiXII = SesiAsesmen::create([
            'id_kelas' => $kelasXII->id_kelas,
            'id_mapel' => $mapel->id_mapel,
            'tipe_soal' => 'UAS',
            'jenis_asesmen' => 'ujian',
            'waktu_mulai' => '2026-10-10 08:00:00',
            'waktu_selesai' => '2026-10-10 09:00:00',
            'durasi_menit' => 60,
        ]);

        AnalisisDiagnostik::create([
            'id_siswa' => $siswa->siswa->id_siswa,
            'id_sesi' => $sesiX->id_sesi,
            'skor_total' => 70,
            'narasi_kekuatan' => 'Baik di aljabar dasar',
            'narasi_kelemahan' => 'Perlu latihan trigonometri',
            'tanggal_generate' => '2024-10-10 09:05:00',
        ]);
        AnalisisDiagnostik::create([
            'id_siswa' => $siswa->siswa->id_siswa,
            'id_sesi' => $sesiXI->id_sesi,
            'skor_total' => 82,
            'narasi_kekuatan' => 'Meningkat di turunan',
            'narasi_kelemahan' => 'Perlu latihan integral',
            'tanggal_generate' => '2025-10-10 09:05:00',
        ]);
        AnalisisDiagnostik::create([
            'id_siswa' => $siswa->siswa->id_siswa,
            'id_sesi' => $sesiXII->id_sesi,
            'skor_total' => 91,
            'narasi_kekuatan' => 'Sangat kuat di kalkulus',
            'narasi_kelemahan' => 'Teliti pada soal cerita',
            'tanggal_generate' => '2026-10-10 09:05:00',
        ]);

        $token = $this->loginToken('guru_baru');

        // 1. Default scope = kelas (hanya kelas XII yang diampu)
        $resKelas = $this->withToken($token)->getJson(
            "/api/guru/analitik?id_kelas={$kelasXII->id_kelas}&id_siswa={$siswa->siswa->id_siswa}&scope=kelas"
        );
        $resKelas->assertOk();
        $resKelas->assertJsonPath('scope', 'kelas');
        $resKelas->assertJsonCount(1, 'tren_nilai');
        $resKelas->assertJsonPath('tren_nilai.0.value', 91);
        $resKelas->assertJsonPath('tren_nilai.0.nama_kelas', 'XII IPA 1');
        $resKelas->assertJsonCount(3, 'riwayat_kelas_siswa');
        $resKelas->assertJsonPath('riwayat_kelas_siswa.0.nama_kelas', 'X IPA 1');
        $resKelas->assertJsonPath('riwayat_kelas_siswa.1.nama_kelas', 'XI IPA 1');
        $resKelas->assertJsonPath('riwayat_kelas_siswa.2.nama_kelas', 'XII IPA 1');

        // 2. Scope = semua (longitudinal X -> XI -> XII termasuk dari guru sebelumnya)
        $resSemua = $this->withToken($token)->getJson(
            "/api/guru/analitik?id_kelas={$kelasXII->id_kelas}&id_siswa={$siswa->siswa->id_siswa}&scope=semua"
        );
        $resSemua->assertOk();
        $resSemua->assertJsonPath('scope', 'semua');
        $resSemua->assertJsonCount(3, 'tren_nilai');
        $resSemua->assertJsonPath('tren_nilai.0.value', 70);
        $resSemua->assertJsonPath('tren_nilai.0.nama_kelas', 'X IPA 1');
        $resSemua->assertJsonPath('tren_nilai.0.tahun_ajaran', '2024/2025');
        $resSemua->assertJsonPath('tren_nilai.0.tipe_soal', 'UH');
        $resSemua->assertJsonPath('tren_nilai.1.value', 82);
        $resSemua->assertJsonPath('tren_nilai.1.nama_kelas', 'XI IPA 1');
        $resSemua->assertJsonPath('tren_nilai.2.value', 91);
        $resSemua->assertJsonPath('tren_nilai.2.nama_kelas', 'XII IPA 1');
        $this->assertNotSame(
            $resSemua->json('tren_nilai.0.point_key'),
            $resSemua->json('tren_nilai.1.point_key')
        );
        $resSemua->assertJsonCount(3, 'diagnostik_siswa');
    }

    public function test_guru_cannot_view_longitudinal_analytics_for_unrelated_student(): void
    {
        $guruA = $this->makeUser('guru', 'guru_a_auth', 'Guru A', ['nip' => '198701012020010003']);
        $guruLain = $this->makeUser('guru', 'guru_lain_auth', 'Guru Lain', ['nip' => '198801012020010004']);
        $siswa = $this->makeUser('siswa', 'siswa_auth', 'Siswa Terproteksi', ['nisn' => '0067654321']);

        $mapel = MataPelajaran::create(['nama_mapel' => 'Fisika', 'tingkat' => 'X']);
        $kelasX = Kelas::create([
            'id_guru_wali' => $guruA->guru->id_guru,
            'nama_kelas' => 'X IPA 2',
            'tahun_ajaran' => '2024/2025',
        ]);

        KelasSiswa::create([
            'id_kelas' => $kelasX->id_kelas,
            'id_siswa' => $siswa->siswa->id_siswa,
            'tahun_ajaran' => '2024/2025',
            'is_aktif' => true,
            'tanggal_masuk' => '2024-07-15',
        ]);

        $sesi = SesiAsesmen::create([
            'id_kelas' => $kelasX->id_kelas,
            'id_mapel' => $mapel->id_mapel,
            'tipe_soal' => 'UH',
            'jenis_asesmen' => 'ujian',
            'waktu_mulai' => '2024-09-10 08:00:00',
            'waktu_selesai' => '2024-09-10 09:00:00',
            'durasi_menit' => 60,
        ]);

        AnalisisDiagnostik::create([
            'id_siswa' => $siswa->siswa->id_siswa,
            'id_sesi' => $sesi->id_sesi,
            'skor_total' => 88,
            'narasi_kekuatan' => 'Kuat',
            'narasi_kelemahan' => 'Cukup',
            'tanggal_generate' => '2024-09-10 09:05:00',
        ]);

        $res = $this->withToken($this->loginToken('guru_lain_auth'))->getJson(
            "/api/guru/analitik?id_siswa={$siswa->siswa->id_siswa}&scope=semua"
        );

        $res->assertOk();
        $res->assertJsonCount(0, 'tren_nilai');
        $res->assertJsonCount(0, 'riwayat_kelas_siswa');
        $res->assertJsonPath('diagnostik_siswa', null);
    }

    public function test_siswa_cbt_and_learning_history_return_tahun_ajaran_options_across_grades(): void
    {
        $guru = $this->makeUser('guru', 'guru_hist', 'Guru Hist', ['nip' => '198901012020010005']);
        $siswa = $this->makeUser('siswa', 'siswa_hist', 'Siti Hist', ['nisn' => '0071112223']);

        $mapel = MataPelajaran::create(['nama_mapel' => 'Kimia', 'tingkat' => 'X']);

        $kelasX = Kelas::create([
            'id_guru_wali' => $guru->guru->id_guru,
            'nama_kelas' => 'X IPA 1',
            'tahun_ajaran' => '2024/2025',
        ]);
        $kelasXII = Kelas::create([
            'id_guru_wali' => $guru->guru->id_guru,
            'nama_kelas' => 'XII IPA 1',
            'tahun_ajaran' => '2026/2027',
        ]);

        KelasSiswa::create([
            'id_kelas' => $kelasX->id_kelas,
            'id_siswa' => $siswa->siswa->id_siswa,
            'tahun_ajaran' => '2024/2025',
            'is_aktif' => false,
            'tanggal_masuk' => '2024-07-15',
            'tanggal_keluar' => '2025-06-20',
        ]);
        KelasSiswa::create([
            'id_kelas' => $kelasXII->id_kelas,
            'id_siswa' => $siswa->siswa->id_siswa,
            'tahun_ajaran' => '2026/2027',
            'is_aktif' => true,
            'tanggal_masuk' => '2026-07-15',
        ]);

        $sesiX = SesiAsesmen::create([
            'id_kelas' => $kelasX->id_kelas,
            'id_mapel' => $mapel->id_mapel,
            'tipe_soal' => 'UH',
            'jenis_asesmen' => 'ujian',
            'waktu_mulai' => '2024-11-01 08:00:00',
            'waktu_selesai' => '2024-11-01 09:00:00',
            'durasi_menit' => 60,
        ]);
        $sesiXII = SesiAsesmen::create([
            'id_kelas' => $kelasXII->id_kelas,
            'id_mapel' => $mapel->id_mapel,
            'tipe_soal' => 'UAS',
            'jenis_asesmen' => 'ujian',
            'waktu_mulai' => '2026-11-01 08:00:00',
            'waktu_selesai' => '2026-11-01 09:00:00',
            'durasi_menit' => 60,
        ]);

        PercobaanCbt::create([
            'id_sesi' => $sesiX->id_sesi,
            'id_siswa' => $siswa->siswa->id_siswa,
            'percobaan_ke' => 1,
            'total_skor' => 75,
            'total_bobot' => 100,
            'jumlah_soal' => 10,
            'jumlah_benar' => 7,
            'jumlah_salah' => 3,
            'data_jawaban' => [],
        ]);
        PercobaanCbt::create([
            'id_sesi' => $sesiXII->id_sesi,
            'id_siswa' => $siswa->siswa->id_siswa,
            'percobaan_ke' => 1,
            'total_skor' => 92,
            'total_bobot' => 100,
            'jumlah_soal' => 10,
            'jumlah_benar' => 9,
            'jumlah_salah' => 1,
            'data_jawaban' => [],
        ]);

        BeritaAcara::create([
            'id_guru' => $guru->guru->id_guru,
            'id_kelas' => $kelasX->id_kelas,
            'id_mapel' => $mapel->id_mapel,
            'pertemuan_ke' => 1,
            'tanggal' => '2024-08-12',
            'materi_bahasan' => 'Struktur Atom',
            'evaluasi_kendala' => 'Tidak ada kendala.',
            'catatan_kelas' => 'Kelas kondusif.',
            'kehadiran_siswa' => [
                ['id_siswa' => $siswa->siswa->id_siswa, 'status_kehadiran' => 'hadir'],
            ],
        ]);
        BeritaAcara::create([
            'id_guru' => $guru->guru->id_guru,
            'id_kelas' => $kelasXII->id_kelas,
            'id_mapel' => $mapel->id_mapel,
            'pertemuan_ke' => 1,
            'tanggal' => '2026-08-12',
            'materi_bahasan' => 'Redoks & Elektrokimia',
            'evaluasi_kendala' => 'Perlu penguatan stoikiometri.',
            'catatan_kelas' => 'Siswa aktif berdiskusi.',
            'kehadiran_siswa' => [
                ['id_siswa' => $siswa->siswa->id_siswa, 'status_kehadiran' => 'hadir'],
            ],
        ]);

        $token = $this->loginToken('siswa_hist');

        $cbtRes = $this->withToken($token)->getJson('/api/siswa/cbt/riwayat');
        $cbtRes->assertOk();
        $cbtRes->assertJsonCount(2, 'data');
        $cbtRes->assertJsonPath('data.0.tahun_ajaran', '2026/2027');
        $cbtRes->assertJsonPath('data.1.tahun_ajaran', '2024/2025');
        $cbtRes->assertJsonPath('tahun_ajaran_options', ['2026/2027', '2024/2025']);

        $bapRes = $this->withToken($token)->getJson('/api/siswa/riwayat-pembelajaran');
        $bapRes->assertOk();
        $bapRes->assertJsonPath('total_pertemuan', 2);
        $bapRes->assertJsonPath('tahun_ajaran_options', ['2026/2027', '2024/2025']);
        $bapRes->assertJsonPath('data.0.tahun_ajaran', '2026/2027');
        $bapRes->assertJsonPath('data.1.tahun_ajaran', '2024/2025');
    }

    public function test_siswa_dashboard_bar_chart_includes_tingkat_and_periode_options_includes_active_class(): void
    {
        $guru = $this->makeUser('guru', 'guru_stat', 'Guru Stat', ['nip' => '199001012020010006']);
        $siswa = $this->makeUser('siswa', 'siswa_stat', 'Siswa Stat', ['nisn' => '0089998887']);

        $mapelX = MataPelajaran::create(['nama_mapel' => 'Matematika', 'tingkat' => 'X']);
        $mapelXI = MataPelajaran::create(['nama_mapel' => 'Matematika', 'tingkat' => 'XI']);

        $kelasX = Kelas::create([
            'id_guru_wali' => $guru->guru->id_guru,
            'nama_kelas' => 'X IPA 1',
            'tahun_ajaran' => '2024/2025',
        ]);
        $kelasXI = Kelas::create([
            'id_guru_wali' => $guru->guru->id_guru,
            'nama_kelas' => 'XI IPA 1',
            'tahun_ajaran' => '2025/2026',
        ]);

        KelasSiswa::create([
            'id_kelas' => $kelasX->id_kelas,
            'id_siswa' => $siswa->siswa->id_siswa,
            'tahun_ajaran' => '2024/2025',
            'is_aktif' => false,
            'tanggal_masuk' => '2024-07-15',
            'tanggal_keluar' => '2025-06-20',
        ]);
        KelasSiswa::create([
            'id_kelas' => $kelasXI->id_kelas,
            'id_siswa' => $siswa->siswa->id_siswa,
            'tahun_ajaran' => '2025/2026',
            'is_aktif' => true,
            'tanggal_masuk' => '2025-07-15',
        ]);

        $sesiX = SesiAsesmen::create([
            'id_kelas' => $kelasX->id_kelas,
            'id_mapel' => $mapelX->id_mapel,
            'tipe_soal' => 'UH',
            'jenis_asesmen' => 'ujian',
            'waktu_mulai' => '2024-10-10 08:00:00',
            'waktu_selesai' => '2024-10-10 09:00:00',
            'durasi_menit' => 60,
        ]);
        $sesiXI = SesiAsesmen::create([
            'id_kelas' => $kelasXI->id_kelas,
            'id_mapel' => $mapelXI->id_mapel,
            'tipe_soal' => 'UTS',
            'jenis_asesmen' => 'ujian',
            'waktu_mulai' => '2025-10-10 08:00:00',
            'waktu_selesai' => '2025-10-10 09:00:00',
            'durasi_menit' => 60,
        ]);

        AnalisisDiagnostik::create([
            'id_siswa' => $siswa->siswa->id_siswa,
            'id_sesi' => $sesiX->id_sesi,
            'skor_total' => 78,
            'narasi_kekuatan' => 'Kuat',
            'narasi_kelemahan' => 'Cukup',
            'tanggal_generate' => '2024-10-10 09:05:00',
        ]);
        AnalisisDiagnostik::create([
            'id_siswa' => $siswa->siswa->id_siswa,
            'id_sesi' => $sesiXI->id_sesi,
            'skor_total' => 92,
            'narasi_kekuatan' => 'Sangat kuat',
            'narasi_kelemahan' => 'Teliti',
            'tanggal_generate' => '2025-10-10 09:05:00',
        ]);

        $res = $this->withToken($this->loginToken('siswa_stat'))->getJson('/api/siswa/dashboard-summary');
        $res->assertOk();
        $res->assertJsonCount(2, 'bar_chart');
        $res->assertJsonPath('bar_chart.0.subject', 'Matematika (XI)');
        $res->assertJsonPath('bar_chart.0.tingkat', 'XI');
        $res->assertJsonPath('bar_chart.0.A', 92);
        $res->assertJsonPath('bar_chart.0.jumlah_ujian', 1);
        $res->assertJsonPath('bar_chart.1.subject', 'Matematika (X)');
        $res->assertJsonPath('bar_chart.1.tingkat', 'X');
        $res->assertJsonPath('periode_options', ['2025/2026', '2024/2025']);
        $res->assertJsonPath('trend_data.0.nama_lengkap', 'Matematika (X)');
        $res->assertJsonPath('trend_data.1.nama_lengkap', 'Matematika (XI)');
    }

    public function test_guru_dashboard_charts_separate_classes_by_id_and_include_rich_metadata(): void
    {
        $guru = $this->makeUser('guru', 'guru_dash_chart', 'Guru Chart', ['nip' => '199101012020010007']);
        $siswaA = $this->makeUser('siswa', 'siswa_dash_a', 'Siswa A', ['nisn' => '0091111111']);
        $siswaB = $this->makeUser('siswa', 'siswa_dash_b', 'Siswa B', ['nisn' => '0092222222']);

        $mapel = MataPelajaran::create(['nama_mapel' => 'Informatika', 'tingkat' => 'XI']);

        // Dua kelas dengan nama SAMA namun tahun ajaran berbeda
        $kelasLama = Kelas::create([
            'id_guru_wali' => $guru->guru->id_guru,
            'nama_kelas' => 'XI IPA 1',
            'tahun_ajaran' => '2025/2026',
        ]);
        $kelasBaru = Kelas::create([
            'id_guru_wali' => $guru->guru->id_guru,
            'nama_kelas' => 'XI IPA 1',
            'tahun_ajaran' => '2026/2027',
        ]);

        KelasSiswa::create([
            'id_kelas' => $kelasLama->id_kelas,
            'id_siswa' => $siswaA->siswa->id_siswa,
            'tahun_ajaran' => '2025/2026',
            'is_aktif' => true,
            'tanggal_masuk' => '2025-07-15',
        ]);
        KelasSiswa::create([
            'id_kelas' => $kelasBaru->id_kelas,
            'id_siswa' => $siswaB->siswa->id_siswa,
            'tahun_ajaran' => '2026/2027',
            'is_aktif' => true,
            'tanggal_masuk' => '2026-07-15',
        ]);

        $sesiLama = SesiAsesmen::create([
            'id_kelas' => $kelasLama->id_kelas,
            'id_mapel' => $mapel->id_mapel,
            'tipe_soal' => 'UH',
            'jenis_asesmen' => 'ujian',
            'waktu_mulai' => now()->setMonth(3)->setDay(10),
            'waktu_selesai' => now()->setMonth(3)->setDay(10)->addHour(),
            'durasi_menit' => 60,
        ]);
        $sesiBaru = SesiAsesmen::create([
            'id_kelas' => $kelasBaru->id_kelas,
            'id_mapel' => $mapel->id_mapel,
            'tipe_soal' => 'UTS',
            'jenis_asesmen' => 'ujian',
            'waktu_mulai' => now()->setMonth(3)->setDay(12),
            'waktu_selesai' => now()->setMonth(3)->setDay(12)->addHour(),
            'durasi_menit' => 60,
        ]);

        AnalisisDiagnostik::create([
            'id_siswa' => $siswaA->siswa->id_siswa,
            'id_sesi' => $sesiLama->id_sesi,
            'skor_total' => 70,
            'narasi_kekuatan' => 'Baik',
            'narasi_kelemahan' => 'Cukup',
            'tanggal_generate' => now(),
        ]);
        AnalisisDiagnostik::create([
            'id_siswa' => $siswaB->siswa->id_siswa,
            'id_sesi' => $sesiBaru->id_sesi,
            'skor_total' => 94,
            'narasi_kekuatan' => 'Sangat baik',
            'narasi_kelemahan' => 'Teliti',
            'tanggal_generate' => now(),
        ]);

        $res = $this->withToken($this->loginToken('guru_dash_chart'))->getJson('/api/guru/dashboard-summary');
        $res->assertOk();

        // Aktivitas per bulan: 12 bulan dengan short_name
        $res->assertJsonCount(12, 'chart.ujian_per_bulan');
        $res->assertJsonPath('chart.ujian_per_bulan.2.short_name', 'Mar');
        $res->assertJsonPath('chart.ujian_per_bulan.2.value', 2);

        // Rata-rata per kelas: tidak tergabung meski nama_kelas sama
        $res->assertJsonCount(2, 'chart.rata_rata_per_kelas');
        $res->assertJsonPath('chart.rata_rata_per_kelas.0.tahun_ajaran', '2026/2027');
        $res->assertJsonPath('chart.rata_rata_per_kelas.0.value', 94);
        $res->assertJsonPath('chart.rata_rata_per_kelas.1.tahun_ajaran', '2025/2026');
        $res->assertJsonPath('chart.rata_rata_per_kelas.1.value', 70);

        // Jumlah siswa per kelas: punya point_key unik
        $res->assertJsonCount(2, 'chart.siswa_per_kelas');
        $this->assertNotSame(
            $res->json('chart.siswa_per_kelas.0.point_key'),
            $res->json('chart.siswa_per_kelas.1.point_key')
        );
    }

    public function test_admin_dashboard_charts_sort_classes_and_bloom_levels_naturally(): void
    {
        $admin = Pengguna::create([
            'username' => 'admin_chart_test',
            'password' => 'secret123',
            'role' => 'admin',
        ]);
        $admin->admin()->create(['nama_lengkap' => 'Admin Chart']);

        $guru = $this->makeUser('guru', 'guru_adm_chart', 'Guru Adm', ['nip' => '199201012020010008']);

        $ta = '2026/2027 - Semester Ganjil';
        Kelas::create(['id_guru_wali' => $guru->guru->id_guru, 'nama_kelas' => 'XII 1 Moivre', 'tahun_ajaran' => $ta]);
        Kelas::create(['id_guru_wali' => $guru->guru->id_guru, 'nama_kelas' => 'XI 4 Kartini', 'tahun_ajaran' => $ta]);
        Kelas::create(['id_guru_wali' => $guru->guru->id_guru, 'nama_kelas' => 'X 1 Raden Intan', 'tahun_ajaran' => $ta]);
        Kelas::create(['id_guru_wali' => $guru->guru->id_guru, 'nama_kelas' => 'XI 2 Habibie', 'tahun_ajaran' => $ta]);

        $mapel = MataPelajaran::create(['nama_mapel' => 'Fisika', 'tingkat' => 'XI']);
        \App\Models\BankSoal::create([
            'id_mapel' => $mapel->id_mapel,
            'created_by' => $guru->id_pengguna,
            'isi_soal' => 'Soal C4',
            'jenis_soal' => 'pilihan_ganda',
            'opsi_jawaban' => ['A', 'B', 'C', 'D'],
            'kunci_jawaban' => 'A',
            'topik_materi' => 'Dinamika',
            'level_kognitif' => 'C4',
        ]);
        \App\Models\BankSoal::create([
            'id_mapel' => $mapel->id_mapel,
            'created_by' => $guru->id_pengguna,
            'isi_soal' => 'Soal C1',
            'jenis_soal' => 'pilihan_ganda',
            'opsi_jawaban' => ['A', 'B', 'C', 'D'],
            'kunci_jawaban' => 'A',
            'topik_materi' => 'Besaran',
            'level_kognitif' => 'C1',
        ]);

        $res = $this->withToken($this->loginToken('admin_chart_test'))->getJson('/api/admin/dashboard');
        $res->assertOk();

        // Kelas terurut alami X -> XI (2, 4) -> XII
        $classes = $res->json("chart.siswa_per_kelas.{$ta}");
        $this->assertSame(['X 1 Raden Intan', 'XI 2 Habibie', 'XI 4 Kartini', 'XII 1 Moivre'], array_column($classes, 'name'));

        // Tingkat terurut X -> XI -> XII
        $tingkat = $res->json("chart.siswa_per_tingkat.{$ta}");
        $this->assertSame(['Kelas X', 'Kelas XI', 'Kelas XII'], array_column($tingkat, 'name'));

        // Level kognitif terurut C1 -> C4 lengkap dengan label Bloom
        $res->assertJsonPath('chart.soal_per_level_kognitif.0.name', 'C1');
        $res->assertJsonPath('chart.soal_per_level_kognitif.0.label', 'C1 — Mengingat');
        $res->assertJsonPath('chart.soal_per_level_kognitif.1.name', 'C4');
        $res->assertJsonPath('chart.soal_per_level_kognitif.1.label', 'C4 — Menganalisis');

        // tahun_ajaran_options memuat periode dari kelas
        $this->assertContains($ta, $res->json('tahun_ajaran_options'));
    }

    protected function loginToken(string $username): string
    {
        return $this->postJson('/api/auth/login', [
            'username' => $username,
            'password' => 'secret123',
        ])->json('token');
    }

    protected function makeUser(string $role, string $username, string $namaLengkap, array $profileData = []): Pengguna
    {
        $pengguna = Pengguna::create([
            'username' => $username,
            'password' => 'secret123',
            'role' => $role,
        ]);

        if ($role === 'guru') {
            $pengguna->guru()->create([
                'nip' => $profileData['nip'] ?? fake()->unique()->numerify('1988##########'),
                'nama_lengkap' => $namaLengkap,
            ]);
        }

        if ($role === 'siswa') {
            $pengguna->siswa()->create([
                'nisn' => $profileData['nisn'] ?? fake()->unique()->numerify('006#######'),
                'nama_lengkap' => $namaLengkap,
            ]);
        }

        return $pengguna->load(['guru', 'siswa']);
    }
}
