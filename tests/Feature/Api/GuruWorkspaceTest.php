<?php

namespace Tests\Feature\Api;

use App\Models\Kelas;
use App\Models\KelasSiswa;
use App\Models\MataPelajaran;
use App\Models\Pengguna;
use App\Models\PenugasanPembelajaran;
use App\Models\BeritaAcara;
use App\Models\Apresiasi;
use App\Models\CatatanPrivat;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class GuruWorkspaceTest extends TestCase
{
    use RefreshDatabase;

    public function test_guru_can_create_pilihan_ganda_bank_soal_with_bloom_mapping(): void
    {
        $guru = $this->makeUser('guru', 'guru11', 'Guru Sebelas', ['nip' => '198801012026010111']);

        $mapel = MataPelajaran::create([
            'nama_mapel' => 'Matematika',
            'tingkat' => 'XI',
        ]);

        $kelas = Kelas::create([
            'id_guru_wali' => $guru->guru->id_guru,
            'nama_kelas' => 'XI IPA 1',
            'tahun_ajaran' => '2026/2027',
        ]);

        PenugasanPembelajaran::create([
            'id_kelas' => $kelas->id_kelas,
            'id_mapel' => $mapel->id_mapel,
            'id_guru' => $guru->guru->id_guru,
            'tahun_ajaran' => '2026/2027',
            'is_aktif' => true,
        ]);

        $response = $this->withToken($this->loginToken('guru11'))->postJson('/api/guru/bank-soal', [
            'id_mapel' => $mapel->id_mapel,
            'isi_soal' => 'Hasil dari 2x + 3 = 11 adalah ...',
            'jenis_soal' => 'pilihan_ganda',
            'opsi_jawaban' => ['x = 2', 'x = 3', 'x = 4', 'x = 5'],
            'kunci_jawaban' => 'x = 4',
            'topik_materi' => 'Persamaan Linear',
            'level_kognitif' => 'C2',
        ]);

        $response->assertCreated();
        $response->assertJsonPath('topik_materi', 'Persamaan Linear');
        $response->assertJsonPath('level_kognitif', 'C2');
        $response->assertJsonPath('opsi_jawaban.2', 'x = 4');

        $this->assertDatabaseHas('bank_soal', [
            'created_by' => $guru->id_pengguna,
            'id_mapel' => $mapel->id_mapel,
            'jenis_soal' => 'pilihan_ganda',
            'kunci_jawaban' => 'x = 4',
            'topik_materi' => 'Persamaan Linear',
            'level_kognitif' => 'C2',
        ]);
    }

    public function test_bank_soal_requires_topik_and_bloom_before_save(): void
    {
        $guru = $this->makeUser('guru', 'guru12', 'Guru Dua Belas', ['nip' => '198801012026010112']);

        $mapel = MataPelajaran::create([
            'nama_mapel' => 'Biologi',
            'tingkat' => 'XI',
        ]);

        $kelas = Kelas::create([
            'id_guru_wali' => $guru->guru->id_guru,
            'nama_kelas' => 'XI IPA 2',
            'tahun_ajaran' => '2026/2027',
        ]);

        PenugasanPembelajaran::create([
            'id_kelas' => $kelas->id_kelas,
            'id_mapel' => $mapel->id_mapel,
            'id_guru' => $guru->guru->id_guru,
            'tahun_ajaran' => '2026/2027',
            'is_aktif' => true,
        ]);

        $response = $this->withToken($this->loginToken('guru12'))->postJson('/api/guru/bank-soal', [
            'id_mapel' => $mapel->id_mapel,
            'isi_soal' => 'Jelaskan fungsi klorofil.',
            'jenis_soal' => 'esai',
            'kunci_jawaban' => 'Berperan dalam fotosintesis',
            'topik_materi' => '',
            'level_kognitif' => '',
        ]);

        $response->assertStatus(422);
        $response->assertJsonValidationErrors(['topik_materi', 'level_kognitif']);
    }

    public function test_berita_acara_requires_complete_attendance_for_all_active_students(): void
    {
        $guru = $this->makeUser('guru', 'guru13', 'Guru Tiga Belas', ['nip' => '198801012026010113']);
        $siswaA = $this->makeUser('siswa', 'siswa13a', 'Siswa Tiga Belas A', ['nisn' => '1300000001']);
        $siswaB = $this->makeUser('siswa', 'siswa13b', 'Siswa Tiga Belas B', ['nisn' => '1300000002']);

        $mapel = MataPelajaran::create([
            'nama_mapel' => 'Fisika',
            'tingkat' => 'XI',
        ]);

        $kelas = Kelas::create([
            'id_guru_wali' => $guru->guru->id_guru,
            'nama_kelas' => 'XI IPA 3',
            'tahun_ajaran' => '2026/2027',
        ]);

        PenugasanPembelajaran::create([
            'id_kelas' => $kelas->id_kelas,
            'id_mapel' => $mapel->id_mapel,
            'id_guru' => $guru->guru->id_guru,
            'tahun_ajaran' => '2026/2027',
            'is_aktif' => true,
        ]);

        KelasSiswa::create([
            'id_kelas' => $kelas->id_kelas,
            'id_siswa' => $siswaA->siswa->id_siswa,
            'tahun_ajaran' => '2026/2027',
            'is_aktif' => true,
        ]);

        KelasSiswa::create([
            'id_kelas' => $kelas->id_kelas,
            'id_siswa' => $siswaB->siswa->id_siswa,
            'tahun_ajaran' => '2026/2027',
            'is_aktif' => true,
        ]);

        $response = $this->withToken($this->loginToken('guru13'))->postJson('/api/guru/berita-acara', [
            'id_kelas' => $kelas->id_kelas,
            'id_mapel' => $mapel->id_mapel,
            'pertemuan_ke' => 4,
            'tanggal' => '2026-08-20',
            'materi_bahasan' => 'Gerak parabola',
            'evaluasi_kendala' => 'Sebagian siswa masih bingung pada vektor kecepatan.',
            'catatan_kelas' => 'Perlu latihan tambahan minggu depan.',
            'kehadiran_siswa' => [
                [
                    'id_siswa' => $siswaA->siswa->id_siswa,
                    'status_kehadiran' => 'hadir',
                ],
            ],
        ]);

        $response->assertStatus(422);
        $response->assertJsonPath('message', 'Presensi tidak lengkap. Semua siswa aktif di kelas harus dicatat kehadirannya.');
    }

    public function test_guru_can_create_berita_acara_with_attendance_and_evaluation(): void
    {
        $guru = $this->makeUser('guru', 'guru14', 'Guru Empat Belas', ['nip' => '198801012026010114']);
        $siswaA = $this->makeUser('siswa', 'siswa14a', 'Siswa Empat Belas A', ['nisn' => '1400000001']);
        $siswaB = $this->makeUser('siswa', 'siswa14b', 'Siswa Empat Belas B', ['nisn' => '1400000002']);

        $mapel = MataPelajaran::create([
            'nama_mapel' => 'Kimia',
            'tingkat' => 'XI',
        ]);

        $kelas = Kelas::create([
            'id_guru_wali' => $guru->guru->id_guru,
            'nama_kelas' => 'XI IPA 4',
            'tahun_ajaran' => '2026/2027',
        ]);

        PenugasanPembelajaran::create([
            'id_kelas' => $kelas->id_kelas,
            'id_mapel' => $mapel->id_mapel,
            'id_guru' => $guru->guru->id_guru,
            'tahun_ajaran' => '2026/2027',
            'is_aktif' => true,
        ]);

        KelasSiswa::create([
            'id_kelas' => $kelas->id_kelas,
            'id_siswa' => $siswaA->siswa->id_siswa,
            'tahun_ajaran' => '2026/2027',
            'is_aktif' => true,
        ]);

        KelasSiswa::create([
            'id_kelas' => $kelas->id_kelas,
            'id_siswa' => $siswaB->siswa->id_siswa,
            'tahun_ajaran' => '2026/2027',
            'is_aktif' => true,
        ]);

        $response = $this->withToken($this->loginToken('guru14'))->postJson('/api/guru/berita-acara', [
            'id_kelas' => $kelas->id_kelas,
            'id_mapel' => $mapel->id_mapel,
            'pertemuan_ke' => 5,
            'tanggal' => '2026-08-27',
            'materi_bahasan' => 'Laju reaksi',
            'evaluasi_kendala' => 'Siswa perlu penguatan pada konsep energi aktivasi.',
            'catatan_kelas' => 'Kelas kondusif dan diskusi berjalan aktif.',
            'kehadiran_siswa' => [
                ['id_siswa' => $siswaA->siswa->id_siswa, 'status_kehadiran' => 'hadir'],
                ['id_siswa' => $siswaB->siswa->id_siswa, 'status_kehadiran' => 'izin'],
            ],
        ]);

        $response->assertCreated();
        $response->assertJsonPath('id_mapel', $mapel->id_mapel);
        $response->assertJsonPath('kehadiran_siswa.1.status_kehadiran', 'izin');

        $this->assertDatabaseHas('berita_acara', [
            'id_kelas' => $kelas->id_kelas,
            'id_mapel' => $mapel->id_mapel,
            'id_guru' => $guru->guru->id_guru,
            'pertemuan_ke' => 5,
            'materi_bahasan' => 'Laju reaksi',
        ]);
    }

    public function test_guru_can_add_optional_private_notes_and_badges_from_berita_acara(): void
    {
        $guru = $this->makeUser('guru', 'guru15', 'Guru Lima Belas', ['nip' => '198801012026010115']);
        $siswaA = $this->makeUser('siswa', 'siswa15a', 'Siswa Lima Belas A', ['nisn' => '1500000001']);
        $siswaB = $this->makeUser('siswa', 'siswa15b', 'Siswa Lima Belas B', ['nisn' => '1500000002']);

        $mapel = MataPelajaran::create([
            'nama_mapel' => 'Sejarah',
            'tingkat' => 'XI',
        ]);

        $kelas = Kelas::create([
            'id_guru_wali' => $guru->guru->id_guru,
            'nama_kelas' => 'XI IPS 1',
            'tahun_ajaran' => '2026/2027',
        ]);

        PenugasanPembelajaran::create([
            'id_kelas' => $kelas->id_kelas,
            'id_mapel' => $mapel->id_mapel,
            'id_guru' => $guru->guru->id_guru,
            'tahun_ajaran' => '2026/2027',
            'is_aktif' => true,
        ]);

        KelasSiswa::create([
            'id_kelas' => $kelas->id_kelas,
            'id_siswa' => $siswaA->siswa->id_siswa,
            'tahun_ajaran' => '2026/2027',
            'is_aktif' => true,
        ]);

        KelasSiswa::create([
            'id_kelas' => $kelas->id_kelas,
            'id_siswa' => $siswaB->siswa->id_siswa,
            'tahun_ajaran' => '2026/2027',
            'is_aktif' => true,
        ]);

        $response = $this->withToken($this->loginToken('guru15'))->postJson('/api/guru/berita-acara', [
            'id_kelas' => $kelas->id_kelas,
            'id_mapel' => $mapel->id_mapel,
            'pertemuan_ke' => 2,
            'tanggal' => '2026-09-01',
            'materi_bahasan' => 'Revolusi Industri',
            'evaluasi_kendala' => 'Diskusi aktif namun perlu penguatan istilah.',
            'catatan_kelas' => 'Pertemuan berjalan lancar.',
            'kehadiran_siswa' => [
                ['id_siswa' => $siswaA->siswa->id_siswa, 'status_kehadiran' => 'hadir', 'catatan_pribadi' => 'Bagus dalam diskusi kelas.'],
                ['id_siswa' => $siswaB->siswa->id_siswa, 'status_kehadiran' => 'hadir', 'jenis_badge' => 'emas'],
            ],
        ]);

        $response->assertCreated();

        $this->assertDatabaseHas('catatan_privat', [
            'id_guru' => $guru->guru->id_guru,
            'id_siswa' => $siswaA->siswa->id_siswa,
            'isi_pesan' => 'Bagus dalam diskusi kelas.',
        ]);

        $this->assertDatabaseHas('apresiasi', [
            'id_guru' => $guru->guru->id_guru,
            'id_siswa' => $siswaB->siswa->id_siswa,
            'jenis_badge' => 'emas',
            'topik_materi' => 'Revolusi Industri',
        ]);
    }

    public function test_guru_can_update_berita_acara(): void
    {
        $guru = $this->makeUser('guru', 'guru16', 'Guru Enam Belas', ['nip' => '198801012026010116']);
        $siswaA = $this->makeUser('siswa', 'siswa16a', 'Siswa Enam Belas A', ['nisn' => '1600000001']);
        $siswaB = $this->makeUser('siswa', 'siswa16b', 'Siswa Enam Belas B', ['nisn' => '1600000002']);

        $mapel = MataPelajaran::create([
            'nama_mapel' => 'Bahasa Indonesia',
            'tingkat' => 'XI',
        ]);

        $kelas = Kelas::create([
            'id_guru_wali' => $guru->guru->id_guru,
            'nama_kelas' => 'XI IPS 2',
            'tahun_ajaran' => '2026/2027',
        ]);

        PenugasanPembelajaran::create([
            'id_kelas' => $kelas->id_kelas,
            'id_mapel' => $mapel->id_mapel,
            'id_guru' => $guru->guru->id_guru,
            'tahun_ajaran' => '2026/2027',
            'is_aktif' => true,
        ]);

        KelasSiswa::create([
            'id_kelas' => $kelas->id_kelas,
            'id_siswa' => $siswaA->siswa->id_siswa,
            'tahun_ajaran' => '2026/2027',
            'is_aktif' => true,
        ]);

        KelasSiswa::create([
            'id_kelas' => $kelas->id_kelas,
            'id_siswa' => $siswaB->siswa->id_siswa,
            'tahun_ajaran' => '2026/2027',
            'is_aktif' => true,
        ]);

        $beritaAcara = BeritaAcara::create([
            'id_kelas' => $kelas->id_kelas,
            'id_mapel' => $mapel->id_mapel,
            'id_guru' => $guru->guru->id_guru,
            'pertemuan_ke' => 1,
            'tanggal' => '2026-09-15',
            'materi_bahasan' => 'Teks laporan hasil observasi',
            'evaluasi_kendala' => 'Perlu penguatan struktur teks.',
            'catatan_kelas' => 'Pertemuan awal semester.',
            'kehadiran_siswa' => [
                ['id_siswa' => $siswaA->siswa->id_siswa, 'status_kehadiran' => 'hadir'],
                ['id_siswa' => $siswaB->siswa->id_siswa, 'status_kehadiran' => 'alpa'],
            ],
        ]);

        $response = $this->withToken($this->loginToken('guru16'))->patchJson('/api/guru/berita-acara/'.$beritaAcara->id_berita_acara, [
            'id_kelas' => $kelas->id_kelas,
            'id_mapel' => $mapel->id_mapel,
            'pertemuan_ke' => 2,
            'tanggal' => '2026-09-16',
            'materi_bahasan' => 'Teks eksposisi',
            'evaluasi_kendala' => 'Lebih banyak latihan soal.',
            'catatan_kelas' => 'Revisi materi berjalan baik.',
            'kehadiran_siswa' => [
                ['id_siswa' => $siswaA->siswa->id_siswa, 'status_kehadiran' => 'hadir'],
                ['id_siswa' => $siswaB->siswa->id_siswa, 'status_kehadiran' => 'izin'],
            ],
        ]);

        $response->assertOk();
        $response->assertJsonPath('pertemuan_ke', 2);
        $response->assertJsonPath('kehadiran_siswa.1.status_kehadiran', 'izin');

        $this->assertDatabaseHas('berita_acara', [
            'id_berita_acara' => $beritaAcara->id_berita_acara,
            'pertemuan_ke' => 2,
            'materi_bahasan' => 'Teks eksposisi',
        ]);
    }

    public function test_wali_kelas_is_readonly_for_other_teacher_cbt_session_but_can_monitor_and_unlock(): void
    {
        $waliUser = $this->makeUser('guru', 'guru_wali_ro', 'Wali Kelas Biologi', ['nip' => '198801012026010901']);
        $mapelUser = $this->makeUser('guru', 'guru_inf_ro', 'Guru Informatika', ['nip' => '198801012026010902']);
        $outsiderUser = $this->makeUser('guru', 'guru_luar_ro', 'Guru Kelas Lain', ['nip' => '198801012026010903']);
        $siswaUser = $this->makeUser('siswa', 'siswa_ro', 'Siswa Kelas XI 3', ['nisn' => '9988776655']);

        $mapelBiologi = MataPelajaran::create(['nama_mapel' => 'Biologi', 'tingkat' => 'XI']);
        $mapelInformatika = MataPelajaran::create(['nama_mapel' => 'Informatika', 'tingkat' => 'XI']);

        $kelas = Kelas::create([
            'id_guru_wali' => $waliUser->guru->id_guru,
            'nama_kelas' => 'XI 3 Chaniago',
            'tahun_ajaran' => '2026/2027',
        ]);

        KelasSiswa::create([
            'id_kelas' => $kelas->id_kelas,
            'id_siswa' => $siswaUser->siswa->id_siswa,
            'tahun_ajaran' => '2026/2027',
            'is_aktif' => true,
            'tanggal_masuk' => now()->subMonth(),
        ]);

        PenugasanPembelajaran::create([
            'id_kelas' => $kelas->id_kelas,
            'id_mapel' => $mapelBiologi->id_mapel,
            'id_guru' => $waliUser->guru->id_guru,
            'tahun_ajaran' => '2026/2027',
            'is_aktif' => true,
        ]);

        PenugasanPembelajaran::create([
            'id_kelas' => $kelas->id_kelas,
            'id_mapel' => $mapelInformatika->id_mapel,
            'id_guru' => $mapelUser->guru->id_guru,
            'tahun_ajaran' => '2026/2027',
            'is_aktif' => true,
        ]);

        $soalInf = \App\Models\BankSoal::create([
            'created_by' => $mapelUser->id_pengguna,
            'id_mapel' => $mapelInformatika->id_mapel,
            'isi_soal' => 'Jelaskan apa itu CPU?',
            'jenis_soal' => 'esai',
            'opsi_jawaban' => [],
            'kunci_jawaban' => 'Unit pemrosesan pusat komputer',
            'topik_materi' => 'Hardware',
            'level_kognitif' => 'C2',
        ]);

        $sesiInf = \App\Models\SesiAsesmen::create([
            'id_kelas' => $kelas->id_kelas,
            'id_mapel' => $mapelInformatika->id_mapel,
            'jenis_asesmen' => 'ujian',
            'tipe_soal' => 'Ujian Informatika',
            'waktu_mulai' => now()->subHour(),
            'waktu_selesai' => now()->addHour(),
            'durasi_menit' => 60,
        ]);

        $detailInf = \App\Models\DetailSesiSoal::create([
            'id_sesi' => $sesiInf->id_sesi,
            'id_soal' => $soalInf->id_soal,
            'bobot_nilai' => 100,
        ]);

        \App\Models\JawabanSiswa::create([
            'id_siswa' => $siswaUser->siswa->id_siswa,
            'id_detail' => $detailInf->id_detail,
            'teks_jawaban' => 'Otak komputer',
            'is_correct' => true,
            'skor_diperoleh' => 80,
        ]);

        \App\Models\LogPelanggaranCbt::create([
            'id_sesi' => $sesiInf->id_sesi,
            'id_siswa' => $siswaUser->siswa->id_siswa,
            'jenis_pelanggaran' => 'tab_switch',
            'keterangan' => 'Berpindah tab',
            'is_resolved' => false,
        ]);

        $waliToken = $this->loginToken('guru_wali_ro');
        $mapelToken = $this->loginToken('guru_inf_ro');
        $outsiderToken = $this->loginToken('guru_luar_ro');

        // 1. Wali kelas melihat sesi di daftar & detail dalam mode pantau (can_manage = false)
        app('auth')->forgetGuards();
        $listRes = $this->withToken($waliToken)->getJson('/api/guru/sesi-asesmen');
        $listRes->assertOk();
        $listRes->assertJsonPath('data.0.id_sesi', $sesiInf->id_sesi);
        $listRes->assertJsonPath('data.0.can_manage', false);
        $listRes->assertJsonPath('data.0.is_wali_readonly', true);

        app('auth')->forgetGuards();
        $detailWali = $this->withToken($waliToken)->getJson("/api/guru/sesi-asesmen/{$sesiInf->id_sesi}/detail");
        $detailWali->assertOk();
        $detailWali->assertJsonPath('sesi.can_manage', false);

        // 2. Wali kelas tetap bisa memantau log pelanggaran & membuka kunci siswa
        app('auth')->forgetGuards();
        $this->withToken($waliToken)->getJson("/api/guru/sesi-asesmen/{$sesiInf->id_sesi}/log-pelanggaran")->assertOk();
        app('auth')->forgetGuards();
        $this->withToken($waliToken)->postJson("/api/guru/sesi-asesmen/{$sesiInf->id_sesi}/unlock/{$siswaUser->siswa->id_siswa}")->assertOk();

        // 3. Wali kelas DITOLAK (403) untuk edit (termasuk mencoba alihkan ke mapel Biologi), hapus, ubah skor, validasi, & unduh PDF
        app('auth')->forgetGuards();
        $this->withToken($waliToken)->patchJson("/api/guru/sesi-asesmen/{$sesiInf->id_sesi}", [
            'id_kelas' => $kelas->id_kelas,
            'id_mapel' => $mapelBiologi->id_mapel,
            'tipe_soal' => 'Dibajak',
            'jenis_asesmen' => 'ujian',
            'waktu_mulai' => now()->addHour()->toIso8601String(),
            'waktu_selesai' => now()->addHours(2)->toIso8601String(),
            'durasi_menit' => 60,
            'soal' => [['id_soal' => $soalInf->id_soal, 'bobot_nilai' => 100]],
        ])->assertForbidden();

        app('auth')->forgetGuards();
        $this->withToken($waliToken)->deleteJson("/api/guru/sesi-asesmen/{$sesiInf->id_sesi}")->assertForbidden();
        $this->assertDatabaseHas('sesi_asesmen', ['id_sesi' => $sesiInf->id_sesi]);

        app('auth')->forgetGuards();
        $this->withToken($waliToken)->putJson("/api/guru/sesi-asesmen/{$sesiInf->id_sesi}/jawaban/{$detailInf->id_detail}/siswa/{$siswaUser->siswa->id_siswa}/score", [
            'skor' => 50,
        ])->assertForbidden();

        app('auth')->forgetGuards();
        $this->withToken($waliToken)->postJson("/api/guru/sesi-asesmen/{$sesiInf->id_sesi}/validasi-nilai/{$siswaUser->siswa->id_siswa}")->assertForbidden();

        app('auth')->forgetGuards();
        $this->withToken($waliToken)->get("/api/guru/sesi-asesmen/{$sesiInf->id_sesi}/export-soal-pdf")->assertForbidden();

        // 4. Guru luar yang bukan wali & bukan pengampu DITOLAK (403) melihat detail
        app('auth')->forgetGuards();
        $this->withToken($outsiderToken)->getJson("/api/guru/sesi-asesmen/{$sesiInf->id_sesi}/detail")->assertForbidden();

        // 5. Guru pengampu Informatika tetap memiliki akses penuh (can_manage = true, ubah skor & edit berhasil)
        app('auth')->forgetGuards();
        $detailPengampu = $this->withToken($mapelToken)->getJson("/api/guru/sesi-asesmen/{$sesiInf->id_sesi}/detail");
        $detailPengampu->assertOk();
        $detailPengampu->assertJsonPath('sesi.can_manage', true);

        app('auth')->forgetGuards();
        $this->withToken($mapelToken)->putJson("/api/guru/sesi-asesmen/{$sesiInf->id_sesi}/jawaban/{$detailInf->id_detail}/siswa/{$siswaUser->siswa->id_siswa}/score", [
            'skor' => 95,
        ])->assertOk();

        app('auth')->forgetGuards();
        $this->withToken($mapelToken)->patchJson("/api/guru/sesi-asesmen/{$sesiInf->id_sesi}", [
            'id_kelas' => $kelas->id_kelas,
            'id_mapel' => $mapelInformatika->id_mapel,
            'tipe_soal' => 'Ujian Informatika Revisi',
            'jenis_asesmen' => 'ujian',
            'waktu_mulai' => now()->addHour()->toIso8601String(),
            'waktu_selesai' => now()->addHours(2)->toIso8601String(),
            'durasi_menit' => 60,
            'soal' => [['id_soal' => $soalInf->id_soal, 'bobot_nilai' => 100]],
        ])->assertOk();
    }

    public function test_update_skor_esai_validates_max_bobot_and_syncs_percobaan_data_jawaban(): void
    {
        $guruUser = $this->makeUser('guru', 'guru_esai_val', 'Guru Esai');
        $siswaUser = $this->makeUser('siswa', 'siswa_esai_val', 'Rafi Ahmad');

        $kelas = Kelas::create([
            'nama_kelas' => 'XI TKJ 1',
            'tingkat_kelas' => 'XI',
            'tahun_ajaran' => '2026/2027',
            'id_guru_wali' => $guruUser->guru->id_guru,
        ]);
        $mapel = MataPelajaran::create([
            'nama_mapel' => 'Informatika',
            'tingkat' => 'XI',
        ]);

        KelasSiswa::create([
            'id_siswa' => $siswaUser->siswa->id_siswa,
            'id_kelas' => $kelas->id_kelas,
            'tahun_ajaran' => '2026/2027',
            'tanggal_masuk' => now()->toDateString(),
            'is_aktif' => true,
        ]);

        PenugasanPembelajaran::create([
            'id_kelas' => $kelas->id_kelas,
            'id_mapel' => $mapel->id_mapel,
            'id_guru' => $guruUser->guru->id_guru,
            'tahun_ajaran' => '2026/2027',
            'is_aktif' => true,
        ]);

        $soalEsai = \App\Models\BankSoal::create([
            'created_by' => $guruUser->id_pengguna,
            'id_mapel' => $mapel->id_mapel,
            'isi_soal' => 'Apa yang dimaksud dengan Hardware?',
            'jenis_soal' => 'esai',
            'opsi_jawaban' => [],
            'kunci_jawaban' => 'Semua komponen fisik pada komputer',
            'topik_materi' => 'Hardware',
            'level_kognitif' => 'C2',
        ]);

        $soalPg = \App\Models\BankSoal::create([
            'created_by' => $guruUser->id_pengguna,
            'id_mapel' => $mapel->id_mapel,
            'isi_soal' => 'Perangkat lunak disebut?',
            'jenis_soal' => 'pilihan_ganda',
            'opsi_jawaban' => ['Hardware', 'Software'],
            'kunci_jawaban' => 'Software',
            'topik_materi' => 'Software',
            'level_kognitif' => 'C1',
        ]);

        $sesi = \App\Models\SesiAsesmen::create([
            'id_kelas' => $kelas->id_kelas,
            'id_mapel' => $mapel->id_mapel,
            'jenis_asesmen' => 'ujian',
            'tipe_soal' => 'UTS Informatika',
            'waktu_mulai' => now()->subHour(),
            'waktu_selesai' => now()->addHour(),
            'durasi_menit' => 60,
            'boleh_ulang' => true,
        ]);

        $detailEsai = \App\Models\DetailSesiSoal::create([
            'id_sesi' => $sesi->id_sesi,
            'id_soal' => $soalEsai->id_soal,
            'bobot_nilai' => 20,
        ]);

        $detailPg = \App\Models\DetailSesiSoal::create([
            'id_sesi' => $sesi->id_sesi,
            'id_soal' => $soalPg->id_soal,
            'bobot_nilai' => 80,
        ]);

        $siswaId = $siswaUser->siswa->id_siswa;

        \App\Models\JawabanSiswa::create([
            'id_siswa' => $siswaId,
            'id_detail' => $detailEsai->id_detail,
            'teks_jawaban' => 'Sebuah komponen fisik pada komputer',
            'is_correct' => false,
            'skor_diperoleh' => 0,
        ]);

        \App\Models\JawabanSiswa::create([
            'id_siswa' => $siswaId,
            'id_detail' => $detailPg->id_detail,
            'teks_jawaban' => 'Software',
            'is_correct' => true,
            'skor_diperoleh' => 80,
        ]);

        $percobaan1 = \App\Models\PercobaanCbt::create([
            'id_sesi' => $sesi->id_sesi,
            'id_siswa' => $siswaId,
            'percobaan_ke' => 1,
            'total_skor' => 80,
            'total_bobot' => 100,
            'jumlah_soal' => 2,
            'jumlah_benar' => 1,
            'jumlah_salah' => 1,
            'data_jawaban' => [
                [
                    'id_detail' => $detailEsai->id_detail,
                    'jawaban_siswa' => 'Sebuah komponen fisik pada komputer',
                    'is_correct' => false,
                    'bobot_nilai' => 20,
                    'skor_diperoleh' => 0,
                ],
                [
                    'id_detail' => $detailPg->id_detail,
                    'jawaban_siswa' => 'Software',
                    'is_correct' => true,
                    'bobot_nilai' => 80,
                    'skor_diperoleh' => 80,
                ],
            ],
        ]);

        $token = $this->loginToken('guru_esai_val');
        $scoreUrl = "/api/guru/sesi-asesmen/{$sesi->id_sesi}/jawaban/{$detailEsai->id_detail}/siswa/{$siswaId}/score";

        // 1. Skor melebihi bobot maksimal (25 > 20) harus ditolak dengan 422
        app('auth')->forgetGuards();
        $overRes = $this->withToken($token)->putJson($scoreUrl, [
            'skor' => 25,
            'percobaan_ke' => 1,
        ]);
        $overRes->assertStatus(422);
        $overRes->assertJsonValidationErrors(['skor']);

        // Pastikan DB tidak berubah
        $this->assertEquals(80.0, (float) $percobaan1->fresh()->total_skor);
        $this->assertEquals(0.0, (float) $percobaan1->fresh()->data_jawaban[0]['skor_diperoleh']);

        // 2. Skor negatif (-5) harus ditolak dengan 422
        app('auth')->forgetGuards();
        $this->withToken($token)->putJson($scoreUrl, [
            'skor' => -5,
        ])->assertStatus(422)->assertJsonValidationErrors(['skor']);

        // 3. Skor valid (18 <= 20) harus memperbarui jawaban_siswa DAN percobaan_cbt.data_jawaban + total_skor + jumlah_benar
        app('auth')->forgetGuards();
        $okRes = $this->withToken($token)->putJson($scoreUrl, [
            'skor' => 18,
            'percobaan_ke' => 1,
        ]);
        $okRes->assertOk();
        $okRes->assertJson([
            'skor_diperoleh' => 18,
            'is_correct' => true,
            'total_skor_baru' => 98,
            'jumlah_benar_baru' => 2,
            'percobaan_tertinggi' => 1,
        ]);

        $freshPercobaan = $percobaan1->fresh();
        $this->assertEquals(98.0, (float) $freshPercobaan->total_skor);
        $this->assertEquals(2, $freshPercobaan->jumlah_benar);
        $this->assertEquals(0, $freshPercobaan->jumlah_salah);
        $this->assertEquals(18.0, (float) $freshPercobaan->data_jawaban[0]['skor_diperoleh']);
        $this->assertTrue((bool) $freshPercobaan->data_jawaban[0]['is_correct']);

        // 4. Endpoint sesiAsesmenDetail juga menampilkan skor per soal yang sudah terbarui di riwayat_percobaan & detail_jawaban
        app('auth')->forgetGuards();
        $detailRes = $this->withToken($token)->getJson("/api/guru/sesi-asesmen/{$sesi->id_sesi}/detail");
        $detailRes->assertOk();
        $detailRes->assertJsonPath('siswa.0.total_skor', 98);
        $detailRes->assertJsonPath('siswa.0.jumlah_benar', 2);
        $detailRes->assertJsonPath('siswa.0.riwayat_percobaan.0.data_jawaban.0.skor_diperoleh', 18);
        $detailRes->assertJsonPath('siswa.0.riwayat_percobaan.0.data_jawaban.0.is_correct', true);
        $detailRes->assertJsonPath('siswa.0.detail_jawaban.0.skor_diperoleh', 18);
        $detailRes->assertJsonPath('siswa.0.detail_jawaban.0.is_correct', true);

        // 5. Multi-attempt: percobaan ke-2 (skor awal 60) diubah esainya menjadi 20 -> total 80 (tetap di bawah percobaan 1 = 98)
        $percobaan2 = \App\Models\PercobaanCbt::create([
            'id_sesi' => $sesi->id_sesi,
            'id_siswa' => $siswaId,
            'percobaan_ke' => 2,
            'total_skor' => 60,
            'total_bobot' => 100,
            'jumlah_soal' => 2,
            'jumlah_benar' => 1,
            'jumlah_salah' => 1,
            'data_jawaban' => [
                [
                    'id_detail' => $detailEsai->id_detail,
                    'jawaban_siswa' => 'Jawaban percobaan 2',
                    'is_correct' => false,
                    'bobot_nilai' => 20,
                    'skor_diperoleh' => 0,
                ],
                [
                    'id_detail' => $detailPg->id_detail,
                    'jawaban_siswa' => 'Software',
                    'is_correct' => true,
                    'bobot_nilai' => 80,
                    'skor_diperoleh' => 60,
                ],
            ],
        ]);

        app('auth')->forgetGuards();
        $att2Res = $this->withToken($token)->putJson($scoreUrl, [
            'skor' => 20,
            'percobaan_ke' => 2,
        ]);
        $att2Res->assertOk();
        $att2Res->assertJsonPath('total_skor_baru', 98);
        $att2Res->assertJsonPath('percobaan_tertinggi', 1);
        $att2Res->assertJsonPath('percobaan_diperbarui.percobaan_ke', 2);
        $att2Res->assertJsonPath('percobaan_diperbarui.total_skor', 80);

        $this->assertEquals(80.0, (float) $percobaan2->fresh()->total_skor);
        $this->assertEquals(20.0, (float) $percobaan2->fresh()->data_jawaban[0]['skor_diperoleh']);
        $this->assertTrue((bool) $percobaan2->fresh()->data_jawaban[0]['is_correct']);
        // Percobaan 1 tidak terganggu
        $this->assertEquals(98.0, (float) $percobaan1->fresh()->total_skor);
    }

    public function test_validasi_nilai_triggers_ai_regeneration_after_essay_score_edit(): void
    {
        \Illuminate\Support\Facades\Queue::fake();

        $guruUser = $this->makeUser('guru', 'guru_validasi_ai', 'Guru Validasi');
        $siswaUser = $this->makeUser('siswa', 'siswa_validasi_ai', 'Rafi Validasi');

        $kelas = Kelas::create([
            'nama_kelas' => 'XI TKJ 2',
            'tahun_ajaran' => '2026/2027',
            'id_guru_wali' => $guruUser->guru->id_guru,
        ]);
        $mapel = MataPelajaran::create([
            'nama_mapel' => 'Informatika',
            'tingkat' => 'XI',
        ]);

        KelasSiswa::create([
            'id_siswa' => $siswaUser->siswa->id_siswa,
            'id_kelas' => $kelas->id_kelas,
            'tahun_ajaran' => '2026/2027',
            'tanggal_masuk' => now()->toDateString(),
            'is_aktif' => true,
        ]);

        PenugasanPembelajaran::create([
            'id_kelas' => $kelas->id_kelas,
            'id_mapel' => $mapel->id_mapel,
            'id_guru' => $guruUser->guru->id_guru,
            'tahun_ajaran' => '2026/2027',
            'is_aktif' => true,
        ]);

        $soalEsai = \App\Models\BankSoal::create([
            'created_by' => $guruUser->id_pengguna,
            'id_mapel' => $mapel->id_mapel,
            'isi_soal' => 'Jelaskan Hardware!',
            'jenis_soal' => 'esai',
            'opsi_jawaban' => [],
            'kunci_jawaban' => 'Komponen fisik komputer',
            'topik_materi' => 'Hardware',
            'level_kognitif' => 'C2',
        ]);

        $sesi = \App\Models\SesiAsesmen::create([
            'id_kelas' => $kelas->id_kelas,
            'id_mapel' => $mapel->id_mapel,
            'jenis_asesmen' => 'ujian',
            'tipe_soal' => 'UTS Validasi AI',
            'waktu_mulai' => now()->subHour(),
            'waktu_selesai' => now()->addHour(),
            'durasi_menit' => 60,
        ]);

        $detailEsai = \App\Models\DetailSesiSoal::create([
            'id_sesi' => $sesi->id_sesi,
            'id_soal' => $soalEsai->id_soal,
            'bobot_nilai' => 20,
        ]);

        $siswaId = $siswaUser->siswa->id_siswa;

        \App\Models\JawabanSiswa::create([
            'id_siswa' => $siswaId,
            'id_detail' => $detailEsai->id_detail,
            'teks_jawaban' => 'Komponen fisik pada komputer',
            'is_correct' => false,
            'skor_diperoleh' => 0,
        ]);

        \App\Models\PercobaanCbt::create([
            'id_sesi' => $sesi->id_sesi,
            'id_siswa' => $siswaId,
            'percobaan_ke' => 1,
            'total_skor' => 0,
            'total_bobot' => 20,
            'jumlah_soal' => 1,
            'jumlah_benar' => 0,
            'jumlah_salah' => 1,
            'data_jawaban' => [
                [
                    'id_detail' => $detailEsai->id_detail,
                    'jawaban_siswa' => 'Komponen fisik pada komputer',
                    'is_correct' => false,
                    'bobot_nilai' => 20,
                    'skor_diperoleh' => 0,
                ],
            ],
        ]);

        $analisis = \App\Models\AnalisisDiagnostik::create([
            'id_siswa' => $siswaId,
            'id_sesi' => $sesi->id_sesi,
            'skor_total' => 0,
            'narasi_kekuatan' => 'Narasi kekuatan lama',
            'narasi_kelemahan' => 'Narasi kelemahan lama',
            'tanggal_generate' => now()->addSecond(),
        ]);

        $token = $this->loginToken('guru_validasi_ai');
        $scoreUrl = "/api/guru/sesi-asesmen/{$sesi->id_sesi}/jawaban/{$detailEsai->id_detail}/siswa/{$siswaId}/score";
        $validasiUrl = "/api/guru/sesi-asesmen/{$sesi->id_sesi}/validasi-nilai/{$siswaId}";

        // 1. Validasi sebelum ada perubahan nilai -> unchanged, job tidak di-dispatch
        app('auth')->forgetGuards();
        $this->withToken($token)->postJson($validasiUrl)
            ->assertOk()
            ->assertJsonPath('status', 'unchanged');
        \Illuminate\Support\Facades\Queue::assertNotPushed(\App\Jobs\GenerateAnalisisDiagnostikJob::class);

        // 2. Guru mengubah skor esai dari 0 -> 10 lalu simpan
        app('auth')->forgetGuards();
        $this->withToken($token)->putJson($scoreUrl, [
            'skor' => 10,
            'percobaan_ke' => 1,
        ])->assertOk()->assertJsonPath('perlu_validasi', true);

        // 2b. Sebelum validasi, detail sesi dan daftar sesi harus menandai perlu_validasi = true & belum_validasi_count = 1
        app('auth')->forgetGuards();
        $this->withToken($token)->getJson("/api/guru/sesi-asesmen/{$sesi->id_sesi}/detail")
            ->assertOk()
            ->assertJsonPath('siswa.0.perlu_validasi', true);

        app('auth')->forgetGuards();
        $listBeforeVal = $this->withToken($token)->getJson('/api/guru/sesi-asesmen')->assertOk();
        $sesiRowBefore = collect($listBeforeVal->json('data'))->firstWhere('id_sesi', $sesi->id_sesi);
        $this->assertEquals(1, $sesiRowBefore['belum_validasi_count']);

        // 3. Guru klik Validasi Nilai -> HARUS memicu ulang GenerateAnalisisDiagnostikJob
        app('auth')->forgetGuards();
        $res = $this->withToken($token)->postJson($validasiUrl);
        $res->assertOk();
        $res->assertJsonPath('status', 'updated');
        $res->assertJsonPath('perlu_validasi', false);
        $res->assertJsonPath('analisis_diagnostik.skor_total', '10.00');
        \Illuminate\Support\Facades\Queue::assertPushed(\App\Jobs\GenerateAnalisisDiagnostikJob::class, 1);

        // 4. Setelah AI selesai mengisi narasi baru, perlu_validasi = false, belum_validasi_count = 0, dan validasi ulang -> unchanged
        $analisis->refresh();
        $analisis->update([
            'narasi_kekuatan' => 'Narasi kekuatan baru sesuai skor 10',
            'narasi_kelemahan' => 'Narasi kelemahan baru sesuai skor 10',
            'tanggal_generate' => now()->addSeconds(5),
        ]);

        app('auth')->forgetGuards();
        $this->withToken($token)->getJson("/api/guru/sesi-asesmen/{$sesi->id_sesi}/detail")
            ->assertOk()
            ->assertJsonPath('siswa.0.perlu_validasi', false);

        app('auth')->forgetGuards();
        $listAfterVal = $this->withToken($token)->getJson('/api/guru/sesi-asesmen')->assertOk();
        $sesiRowAfter = collect($listAfterVal->json('data'))->firstWhere('id_sesi', $sesi->id_sesi);
        $this->assertEquals(0, $sesiRowAfter['belum_validasi_count']);

        app('auth')->forgetGuards();
        $this->withToken($token)->postJson($validasiUrl)
            ->assertOk()
            ->assertJsonPath('status', 'unchanged');
        \Illuminate\Support\Facades\Queue::assertPushed(\App\Jobs\GenerateAnalisisDiagnostikJob::class, 1);
    }

    public function test_maks_percobaan_enforces_retake_limit_for_guru_and_siswa(): void
    {
        \Illuminate\Support\Facades\Queue::fake();

        $guruUser = $this->makeUser('guru', 'guru_limit_cbt', 'Guru Limit');
        $siswaUser = $this->makeUser('siswa', 'siswa_limit_cbt', 'Siswa Limit');

        $kelas = Kelas::create([
            'nama_kelas' => 'XI RPL 1',
            'tahun_ajaran' => '2026/2027',
            'id_guru_wali' => $guruUser->guru->id_guru,
        ]);
        $mapel = MataPelajaran::create([
            'nama_mapel' => 'Pemrograman Web',
            'tingkat' => 'XI',
        ]);

        KelasSiswa::create([
            'id_siswa' => $siswaUser->siswa->id_siswa,
            'id_kelas' => $kelas->id_kelas,
            'tahun_ajaran' => '2026/2027',
            'tanggal_masuk' => now()->toDateString(),
            'is_aktif' => true,
        ]);

        PenugasanPembelajaran::create([
            'id_kelas' => $kelas->id_kelas,
            'id_mapel' => $mapel->id_mapel,
            'id_guru' => $guruUser->guru->id_guru,
            'tahun_ajaran' => '2026/2027',
            'is_aktif' => true,
        ]);

        $soal = \App\Models\BankSoal::create([
            'created_by' => $guruUser->id_pengguna,
            'id_mapel' => $mapel->id_mapel,
            'isi_soal' => 'Tag HTML untuk paragraf adalah?',
            'jenis_soal' => 'pilihan_ganda',
            'opsi_jawaban' => ['<p>', '<div>'],
            'kunci_jawaban' => '<p>',
            'topik_materi' => 'HTML',
            'level_kognitif' => 'C1',
        ]);

        $guruToken = $this->loginToken('guru_limit_cbt');
        $siswaToken = $this->loginToken('siswa_limit_cbt');

        $basePayload = [
            'id_kelas' => $kelas->id_kelas,
            'id_mapel' => $mapel->id_mapel,
            'tipe_soal' => 'Quiz HTML Terbatas',
            'jenis_asesmen' => 'ujian',
            'waktu_mulai' => now()->subMinutes(10)->toIso8601String(),
            'waktu_selesai' => now()->addHours(2)->toIso8601String(),
            'durasi_menit' => 30,
            'boleh_ulang' => true,
            'token' => '',
            'soal' => [['id_soal' => $soal->id_soal, 'bobot_nilai' => 100]],
        ];

        // 1. maks_percobaan < 2 harus ditolak 422
        app('auth')->forgetGuards();
        $this->withToken($guruToken)->postJson('/api/guru/sesi-asesmen', array_merge($basePayload, [
            'maks_percobaan' => 1,
        ]))->assertStatus(422)->assertJsonValidationErrors(['maks_percobaan']);

        // 2. Guru membuat sesi dengan maks_percobaan = 2
        app('auth')->forgetGuards();
        $createRes = $this->withToken($guruToken)->postJson('/api/guru/sesi-asesmen', array_merge($basePayload, [
            'maks_percobaan' => 2,
        ]));
        $createRes->assertCreated();
        $createRes->assertJsonPath('boleh_ulang', true);
        $createRes->assertJsonPath('maks_percobaan', 2);

        $idSesi = $createRes->json('id_sesi');
        $sesi = \App\Models\SesiAsesmen::findOrFail($idSesi);
        $sesi->update(['token' => null]);
        $idDetail = $sesi->detailSesiSoal()->first()->id_detail;

        // 3. Percobaan 1 berhasil
        app('auth')->forgetGuards();
        $this->withToken($siswaToken)->getJson("/api/siswa/cbt/{$idSesi}")
            ->assertOk()
            ->assertJsonPath('sesi.maks_percobaan', 2)
            ->assertJsonPath('sesi.percobaan_ke', 1);

        app('auth')->forgetGuards();
        $this->withToken($siswaToken)->postJson("/api/siswa/cbt/{$idSesi}/submit", [
            'jawaban' => [['id_detail' => $idDetail, 'teks_jawaban' => '<div>']],
        ])->assertOk();

        // Cek activeSessions: 1/2 percobaan, sisa 1, batas belum tercapai
        app('auth')->forgetGuards();
        $activeAfter1 = $this->withToken($siswaToken)->getJson('/api/siswa/sesi-asesmen/aktif')->assertOk();
        $row1 = collect($activeAfter1->json('data'))->firstWhere('id_sesi', $idSesi);
        $this->assertEquals(1, $row1['jumlah_percobaan']);
        $this->assertEquals(1, $row1['sisa_percobaan']);
        $this->assertFalse($row1['batas_percobaan_tercapai']);

        // 4. Percobaan 2 berhasil
        app('auth')->forgetGuards();
        $this->withToken($siswaToken)->getJson("/api/siswa/cbt/{$idSesi}")
            ->assertOk()
            ->assertJsonPath('sesi.percobaan_ke', 2);

        app('auth')->forgetGuards();
        $this->withToken($siswaToken)->postJson("/api/siswa/cbt/{$idSesi}/submit", [
            'jawaban' => [['id_detail' => $idDetail, 'teks_jawaban' => '<p>']],
        ])->assertOk();

        // Cek activeSessions: 2/2 percobaan, sisa 0, batas tercapai
        app('auth')->forgetGuards();
        $activeAfter2 = $this->withToken($siswaToken)->getJson('/api/siswa/sesi-asesmen/aktif')->assertOk();
        $row2 = collect($activeAfter2->json('data'))->firstWhere('id_sesi', $idSesi);
        $this->assertEquals(2, $row2['jumlah_percobaan']);
        $this->assertEquals(0, $row2['sisa_percobaan']);
        $this->assertTrue($row2['batas_percobaan_tercapai']);

        // 5. Percobaan 3 HARUS ditolak 403 di cbtData maupun cbtSubmit
        app('auth')->forgetGuards();
        $this->withToken($siswaToken)->getJson("/api/siswa/cbt/{$idSesi}")
            ->assertForbidden()
            ->assertJsonPath('sudah_dikerjakan', true)
            ->assertJsonPath('batas_percobaan_tercapai', true);

        app('auth')->forgetGuards();
        $this->withToken($siswaToken)->postJson("/api/siswa/cbt/{$idSesi}/submit", [
            'jawaban' => [['id_detail' => $idDetail, 'teks_jawaban' => '<p>']],
        ])->assertForbidden()->assertJsonPath('batas_percobaan_tercapai', true);

        // 6. Jika guru mematikan boleh_ulang, maks_percobaan otomatis direset ke null
        app('auth')->forgetGuards();
        $updateRes = $this->withToken($guruToken)->patchJson("/api/guru/sesi-asesmen/{$idSesi}", array_merge($basePayload, [
            'boleh_ulang' => false,
            'maks_percobaan' => 3,
        ]));
        $updateRes->assertOk();
        $this->assertNull($updateRes->json('maks_percobaan'));
    }

    public function test_benar_salah_and_menjodohkan_crud_bulk_import_and_partial_cbt_scoring(): void
    {
        \Illuminate\Support\Facades\Queue::fake();

        $adminUser = $this->makeUser('admin', 'admin_jenis_baru', 'Admin Jenis Baru');
        $guruUser = $this->makeUser('guru', 'guru_jenis_baru', 'Guru Jenis Baru');
        $siswaUser = $this->makeUser('siswa', 'siswa_jenis_baru', 'Siswa Jenis Baru');

        $kelas = Kelas::create([
            'nama_kelas' => 'X IPA 1',
            'tahun_ajaran' => '2026/2027',
            'id_guru_wali' => $guruUser->guru->id_guru,
        ]);
        $mapel = MataPelajaran::create([
            'nama_mapel' => 'Informatika',
            'tingkat' => 'X',
        ]);

        KelasSiswa::create([
            'id_siswa' => $siswaUser->siswa->id_siswa,
            'id_kelas' => $kelas->id_kelas,
            'tahun_ajaran' => '2026/2027',
            'tanggal_masuk' => now()->toDateString(),
            'is_aktif' => true,
        ]);

        PenugasanPembelajaran::create([
            'id_kelas' => $kelas->id_kelas,
            'id_mapel' => $mapel->id_mapel,
            'id_guru' => $guruUser->guru->id_guru,
            'tahun_ajaran' => '2026/2027',
            'is_aktif' => true,
        ]);

        $adminToken = $this->loginToken('admin_jenis_baru');
        $guruToken = $this->loginToken('guru_jenis_baru');
        $siswaToken = $this->loginToken('siswa_jenis_baru');

        // 1. Admin membuat soal Benar/Salah (model tunggal) & Mencocokkan via bulk import (Excel payload)
        app('auth')->forgetGuards();
        $bulkAdminRes = $this->withToken($adminToken)->postJson('/api/admin/bank-soal/bulk', [
            'id_mapel' => $mapel->id_mapel,
            'soal' => [
                [
                    'isi_soal' => 'RAM bersifat volatile (data hilang saat listrik mati).',
                    'jenis_soal' => 'benar_salah',
                    'kunci_jawaban' => 'Benar',
                    'topik_materi' => 'Memori',
                    'level_kognitif' => 'C1',
                    'opsi_jawaban' => ['Benar', 'Salah'],
                ],
                [
                    'isi_soal' => 'Pasangkan perangkat keras dengan fungsinya!',
                    'jenis_soal' => 'menjodohkan',
                    'opsi_jawaban' => [
                        'kiri' => ['CPU', 'RAM', 'SSD', 'GPU'],
                        'kanan' => ['Pemroses data', 'Memori sementara', 'Penyimpanan permanen', 'Pengolah grafis', 'Pengecoh Printer'],
                    ],
                    'kunci_jawaban' => json_encode([
                        'CPU' => 'Pemroses data',
                        'RAM' => 'Memori sementara',
                        'SSD' => 'Penyimpanan permanen',
                        'GPU' => 'Pengolah grafis',
                    ]),
                    'topik_materi' => 'Hardware',
                    'level_kognitif' => 'C2',
                ],
            ],
        ]);
        $bulkAdminRes->assertCreated();
        $createdAdminSoal = $bulkAdminRes->json('data');
        $this->assertCount(2, $createdAdminSoal);
        $this->assertEquals(['Benar', 'Salah'], $createdAdminSoal[0]['opsi_jawaban']);
        $this->assertEquals('Benar', $createdAdminSoal[0]['kunci_jawaban']);

        // 2. Guru membuat soal Benar/Salah & Mencocokkan manual + validasi error
        app('auth')->forgetGuards();
        $this->withToken($guruToken)->postJson('/api/guru/bank-soal', [
            'id_mapel' => $mapel->id_mapel,
            'isi_soal' => 'Pernyataan invalid',
            'jenis_soal' => 'benar_salah',
            'kunci_jawaban' => 'Mungkin',
            'topik_materi' => 'Test',
            'level_kognitif' => 'C1',
        ])->assertStatus(422);

        app('auth')->forgetGuards();
        $guruBsRes = $this->withToken($guruToken)->postJson('/api/guru/bank-soal', [
            'id_mapel' => $mapel->id_mapel,
            'isi_soal' => 'HTML adalah bahasa pemrograman tingkat rendah.',
            'jenis_soal' => 'benar_salah',
            'kunci_jawaban' => 'Salah',
            'topik_materi' => 'Web',
            'level_kognitif' => 'C2',
        ]);
        $guruBsRes->assertCreated();
        $guruBsRes->assertJsonPath('kunci_jawaban', 'Salah');
        $guruBsRes->assertJsonPath('opsi_jawaban', ['Benar', 'Salah']);

        app('auth')->forgetGuards();
        $guruMatchRes = $this->withToken($guruToken)->postJson('/api/guru/bank-soal', [
            'id_mapel' => $mapel->id_mapel,
            'isi_soal' => 'Cocokkan komponen komputer berikut:',
            'jenis_soal' => 'menjodohkan',
            'opsi_jawaban' => json_encode([
                'kiri' => ['CPU', 'RAM', 'SSD', 'GPU'],
                'kanan' => ['Pemroses data', 'Memori sementara', 'Penyimpanan permanen', 'Pengolah grafis'],
            ]),
            'kunci_jawaban' => json_encode([
                'CPU' => 'Pemroses data',
                'RAM' => 'Memori sementara',
                'SSD' => 'Penyimpanan permanen',
                'GPU' => 'Pengolah grafis',
            ]),
            'topik_materi' => 'Hardware',
            'level_kognitif' => 'C2',
        ]);
        $guruMatchRes->assertCreated();

        $idSoalBs = $guruBsRes->json('id_soal');
        $idSoalMatch = $guruMatchRes->json('id_soal');

        // 3. Guru membuat Sesi CBT dengan soal Benar/Salah (bobot 20) & Mencocokkan (bobot 80)
        app('auth')->forgetGuards();
        $sesiRes = $this->withToken($guruToken)->postJson('/api/guru/sesi-asesmen', [
            'id_kelas' => $kelas->id_kelas,
            'id_mapel' => $mapel->id_mapel,
            'tipe_soal' => 'Ujian Jenis Baru',
            'jenis_asesmen' => 'ujian',
            'waktu_mulai' => now()->subMinutes(10)->toIso8601String(),
            'waktu_selesai' => now()->addHours(2)->toIso8601String(),
            'durasi_menit' => 60,
            'boleh_ulang' => true,
            'maks_percobaan' => 2,
            'soal' => [
                ['id_soal' => $idSoalBs, 'bobot_nilai' => 20],
                ['id_soal' => $idSoalMatch, 'bobot_nilai' => 80],
            ],
        ]);
        $sesiRes->assertCreated();
        $idSesi = $sesiRes->json('id_sesi');
        $sesi = \App\Models\SesiAsesmen::findOrFail($idSesi);
        $sesi->update(['token' => null]);

        $detailBs = $sesi->detailSesiSoal()->where('id_soal', $idSoalBs)->firstOrFail();
        $detailMatch = $sesi->detailSesiSoal()->where('id_soal', $idSoalMatch)->firstOrFail();

        // 4. Siswa membuka CBT -> mendapatkan opsi Benar/Salah dan Mencocokkan {kiri, kanan}
        app('auth')->forgetGuards();
        $cbtDataRes = $this->withToken($siswaToken)->getJson("/api/siswa/cbt/{$idSesi}")->assertOk();
        $soalPayload = collect($cbtDataRes->json('soal'))->keyBy('id_detail');
        $this->assertEquals(['Benar', 'Salah'], $soalPayload[$detailBs->id_detail]['opsi_jawaban']);
        $this->assertCount(4, $soalPayload[$detailMatch->id_detail]['opsi_jawaban']['kiri']);
        $this->assertCount(4, $soalPayload[$detailMatch->id_detail]['opsi_jawaban']['kanan']);

        // 5. Percobaan 1: Benar/Salah tepat (20/20) + Mencocokkan benar 3 dari 4 pasangan (skor parsial = 3/4 * 80 = 60) -> total = 80
        app('auth')->forgetGuards();
        $submit1 = $this->withToken($siswaToken)->postJson("/api/siswa/cbt/{$idSesi}/submit", [
            'jawaban' => [
                ['id_detail' => $detailBs->id_detail, 'teks_jawaban' => 'Salah'],
                [
                    'id_detail' => $detailMatch->id_detail,
                    'teks_jawaban' => json_encode([
                        'CPU' => 'Pemroses data',
                        'RAM' => 'Memori sementara',
                        'SSD' => 'Penyimpanan permanen',
                        'GPU' => 'Memori sementara', // salah 1
                    ]),
                ],
            ],
        ])->assertOk();

        $this->assertEquals(80.0, (float) $submit1->json('total_skor'));
        $detailHasil1 = collect($submit1->json('detail_hasil'))->keyBy('id_detail');
        $this->assertEquals(20.0, (float) $detailHasil1[$detailBs->id_detail]['skor_diperoleh']);
        $this->assertTrue((bool) $detailHasil1[$detailBs->id_detail]['is_correct']);
        $this->assertEquals(60.0, (float) $detailHasil1[$detailMatch->id_detail]['skor_diperoleh']);
        $this->assertFalse((bool) $detailHasil1[$detailMatch->id_detail]['is_correct']);

        // 6. Percobaan 2: semua 4 pasangan benar (80/80) + Benar/Salah tepat (20/20) -> total = 100
        app('auth')->forgetGuards();
        $submit2 = $this->withToken($siswaToken)->postJson("/api/siswa/cbt/{$idSesi}/submit", [
            'jawaban' => [
                ['id_detail' => $detailBs->id_detail, 'teks_jawaban' => 'Salah'],
                [
                    'id_detail' => $detailMatch->id_detail,
                    'teks_jawaban' => json_encode([
                        'CPU' => 'Pemroses data',
                        'RAM' => 'Memori sementara',
                        'SSD' => 'Penyimpanan permanen',
                        'GPU' => 'Pengolah grafis',
                    ]),
                ],
            ],
        ])->assertOk();

        $this->assertEquals(100.0, (float) $submit2->json('total_skor'));
        $detailHasil2 = collect($submit2->json('detail_hasil'))->keyBy('id_detail');
        $this->assertEquals(80.0, (float) $detailHasil2[$detailMatch->id_detail]['skor_diperoleh']);
        $this->assertTrue((bool) $detailHasil2[$detailMatch->id_detail]['is_correct']);
    }

    public function test_acak_soal_produces_distinct_deterministic_orders_across_consecutive_students(): void
    {
        $guruUser = $this->makeUser('guru', 'guru_acak', 'Guru Acak');
        $kelas = Kelas::create([
            'nama_kelas' => 'XI IPA Acak',
            'tahun_ajaran' => '2026/2027',
            'id_guru_wali' => $guruUser->guru->id_guru,
        ]);
        $mapel = MataPelajaran::create([
            'nama_mapel' => 'Informatika',
            'tingkat' => 'XI',
        ]);

        $sesi = \App\Models\SesiAsesmen::create([
            'id_kelas' => $kelas->id_kelas,
            'id_mapel' => $mapel->id_mapel,
            'tipe_soal' => 'Tes Acak Urutan',
            'jenis_asesmen' => 'ujian',
            'waktu_mulai' => now()->subMinutes(10),
            'waktu_selesai' => now()->addHours(2),
            'durasi_menit' => 60,
            'acak_soal' => true,
            'token' => 'ACAK01',
        ]);

        for ($i = 1; $i <= 4; $i++) {
            $soal = \App\Models\BankSoal::create([
                'id_mapel' => $mapel->id_mapel,
                'created_by' => $guruUser->id_pengguna,
                'isi_soal' => "Pertanyaan ke-{$i}",
                'jenis_soal' => 'pilihan_ganda',
                'opsi_jawaban' => ['A', 'B', 'C', 'D'],
                'kunci_jawaban' => 'A',
                'topik_materi' => 'Jaringan',
                'level_kognitif' => 'C2',
            ]);
            \App\Models\DetailSesiSoal::create([
                'id_sesi' => $sesi->id_sesi,
                'id_soal' => $soal->id_soal,
                'bobot_nilai' => 25,
            ]);
        }

        $sesi->load('detailSesiSoal.bankSoal');

        // 1. Deterministik untuk siswa & percobaan yang sama (reload halaman tidak mengubah urutan)
        $orderSiswa1First = $sesi->resolveSoalForSiswa(1, 0)['details']->pluck('id_detail')->all();
        $orderSiswa1Second = $sesi->resolveSoalForSiswa(1, 0)['details']->pluck('id_detail')->all();
        $this->assertSame($orderSiswa1First, $orderSiswa1Second);

        // 2. Variasi merata across 15 siswa berurutan (tidak terjebak 4 permutasi identik seperti CRC32)
        $uniqueOrders = [];
        for ($studentId = 1; $studentId <= 15; $studentId++) {
            $order = implode(',', $sesi->resolveSoalForSiswa($studentId, 0)['details']->pluck('id_detail')->all());
            $uniqueOrders[$order] = true;
        }

        $this->assertGreaterThanOrEqual(8, count($uniqueOrders));
    }

    public function test_guru_and_admin_can_upload_keep_and_serve_option_images_in_cbt(): void
    {
        $adminUser = $this->makeUser('admin', 'admin_img_opt', 'Admin Gambar Opsi');
        $guruUser = $this->makeUser('guru', 'guru_img_opt', 'Guru Gambar Opsi');
        $siswaUser = $this->makeUser('siswa', 'siswa_img_opt', 'Siswa Gambar Opsi');

        $kelas = Kelas::create([
            'nama_kelas' => 'XI IPA Gambar',
            'tahun_ajaran' => '2026/2027',
            'id_guru_wali' => $guruUser->guru->id_guru,
        ]);
        $mapel = MataPelajaran::create([
            'nama_mapel' => 'Fisika',
            'tingkat' => 'XI',
        ]);

        PenugasanPembelajaran::create([
            'id_kelas' => $kelas->id_kelas,
            'id_mapel' => $mapel->id_mapel,
            'id_guru' => $guruUser->guru->id_guru,
            'tahun_ajaran' => '2026/2027',
            'is_aktif' => true,
        ]);

        KelasSiswa::create([
            'id_siswa' => $siswaUser->siswa->id_siswa,
            'id_kelas' => $kelas->id_kelas,
            'tahun_ajaran' => '2026/2027',
            'tanggal_masuk' => now()->toDateString(),
            'is_aktif' => true,
        ]);

        $pngBytes = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==');
        $fileA = \Illuminate\Http\UploadedFile::fake()->createWithContent('opsi_a.png', $pngBytes);
        $fileB = \Illuminate\Http\UploadedFile::fake()->createWithContent('opsi_b.png', $pngBytes);

        // 1. Guru membuat soal Pilihan Ganda dengan gambar pada Opsi A
        $guruToken = $this->loginToken('guru_img_opt');
        app('auth')->forgetGuards();
        $pgRes = $this->withToken($guruToken)->post('/api/guru/bank-soal', [
            'id_mapel' => $mapel->id_mapel,
            'isi_soal' => 'Manakah rangkaian seri?',
            'jenis_soal' => 'pilihan_ganda',
            'opsi_jawaban' => ['Rangkaian A', 'Rangkaian B'],
            'kunci_jawaban' => 'Rangkaian A',
            'topik_materi' => 'Listrik',
            'level_kognitif' => 'C2',
            'gambar_opsi_synced' => '1',
            'gambar_opsi_files' => [0 => $fileA],
        ], ['Accept' => 'application/json']);

        $pgRes->assertCreated();
        $pgId = $pgRes->json('id_soal');
        $pgModel = \App\Models\BankSoal::findOrFail($pgId);
        $this->assertIsArray($pgModel->gambar_opsi);
        $this->assertStringStartsWith('data:image/png;base64,', $pgModel->gambar_opsi['Rangkaian A']);
        $this->assertArrayNotHasKey('Rangkaian B', $pgModel->gambar_opsi);

        // 2. Guru memperbarui soal PG: rename opsi "Rangkaian A" -> "Rangkaian Seri", keep gambar lama + tambah gambar B
        app('auth')->forgetGuards();
        $pgUpdateRes = $this->withToken($guruToken)->post("/api/guru/bank-soal/{$pgId}", [
            '_method' => 'PATCH',
            'id_mapel' => $mapel->id_mapel,
            'isi_soal' => 'Manakah rangkaian seri?',
            'jenis_soal' => 'pilihan_ganda',
            'opsi_jawaban' => ['Rangkaian Seri', 'Rangkaian Paralel'],
            'kunci_jawaban' => 'Rangkaian Seri',
            'topik_materi' => 'Listrik',
            'level_kognitif' => 'C2',
            'gambar_opsi_synced' => '1',
            'gambar_opsi_keep' => [0 => 'Rangkaian A'],
            'gambar_opsi_files' => [1 => $fileB],
        ], ['Accept' => 'application/json']);

        $pgUpdateRes->assertOk();
        $pgModel->refresh();
        $this->assertStringStartsWith('data:image/png;base64,', $pgModel->gambar_opsi['Rangkaian Seri']);
        $this->assertStringStartsWith('data:image/png;base64,', $pgModel->gambar_opsi['Rangkaian Paralel']);
        $this->assertArrayNotHasKey('Rangkaian A', $pgModel->gambar_opsi);

        // 3. Admin membuat soal Mencocokkan dengan gambar pada sisi kiri & kanan
        $adminToken = $this->loginToken('admin_img_opt');
        $kiriFile = \Illuminate\Http\UploadedFile::fake()->createWithContent('kiri.png', $pngBytes);
        $kananFile = \Illuminate\Http\UploadedFile::fake()->createWithContent('kanan.png', $pngBytes);

        app('auth')->forgetGuards();
        $matchRes = $this->withToken($adminToken)->post('/api/admin/bank-soal', [
            'id_mapel' => $mapel->id_mapel,
            'isi_soal' => 'Cocokkan komponen listrik:',
            'jenis_soal' => 'menjodohkan',
            'opsi_jawaban' => json_encode([
                'kiri' => ['Komponen 1', 'Komponen 2'],
                'kanan' => ['Resistor', 'Kapasitor'],
            ]),
            'kunci_jawaban' => json_encode([
                'Komponen 1' => 'Resistor',
                'Komponen 2' => 'Kapasitor',
            ]),
            'topik_materi' => 'Elektronika',
            'level_kognitif' => 'C3',
            'gambar_opsi_synced' => '1',
            'gambar_opsi_kiri_files' => [0 => $kiriFile],
            'gambar_opsi_kanan_files' => [0 => $kananFile],
        ], ['Accept' => 'application/json']);

        $matchRes->assertCreated();
        $matchModel = \App\Models\BankSoal::findOrFail($matchRes->json('id_soal'));
        $this->assertStringStartsWith('data:image/png;base64,', $matchModel->gambar_opsi['kiri']['Komponen 1']);
        $this->assertStringStartsWith('data:image/png;base64,', $matchModel->gambar_opsi['kanan']['Resistor']);

        // 4. Siswa membuka sesi CBT berisi kedua soal -> gambar_opsi dikirim lengkap
        $sesi = \App\Models\SesiAsesmen::create([
            'id_kelas' => $kelas->id_kelas,
            'id_mapel' => $mapel->id_mapel,
            'jenis_asesmen' => 'ujian',
            'tipe_soal' => 'CBT Gambar Opsi',
            'waktu_mulai' => now()->subMinutes(10),
            'waktu_selesai' => now()->addHour(),
            'durasi_menit' => 60,
        ]);
        \App\Models\DetailSesiSoal::create(['id_sesi' => $sesi->id_sesi, 'id_soal' => $pgModel->id_soal, 'bobot_nilai' => 50]);
        \App\Models\DetailSesiSoal::create(['id_sesi' => $sesi->id_sesi, 'id_soal' => $matchModel->id_soal, 'bobot_nilai' => 50]);

        $siswaToken = $this->loginToken('siswa_img_opt');
        app('auth')->forgetGuards();
        $cbtRes = $this->withToken($siswaToken)->getJson("/api/siswa/cbt/{$sesi->id_sesi}");
        $cbtRes->assertOk();

        $soalItems = collect($cbtRes->json('soal'));
        $pgItem = $soalItems->firstWhere('jenis_soal', 'pilihan_ganda');
        $matchItem = $soalItems->firstWhere('jenis_soal', 'menjodohkan');

        $this->assertStringStartsWith('data:image/png;base64,', $pgItem['gambar_opsi']['Rangkaian Seri']);
        $this->assertStringStartsWith('data:image/png;base64,', $matchItem['gambar_opsi']['kiri']['Komponen 1']);
        $this->assertStringStartsWith('data:image/png;base64,', $matchItem['gambar_opsi']['kanan']['Resistor']);

        // 5. Bulk import Excel (Guru & Admin) mendukung gambar_opsi untuk PG, PG Kompleks, & Mencocokkan
        $sampleDataUri = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==';
        app('auth')->forgetGuards();
        $bulkGuruRes = $this->withToken($guruToken)->postJson('/api/guru/bank-soal/bulk', [
            'id_mapel' => $mapel->id_mapel,
            'soal' => [
                [
                    'isi_soal' => 'Bulk PG dengan gambar opsi',
                    'jenis_soal' => 'pilihan_ganda',
                    'opsi_jawaban' => ['Opsi A', 'Opsi B'],
                    'gambar_opsi' => ['Opsi A' => $sampleDataUri, 'Opsi B' => $sampleDataUri],
                    'kunci_jawaban' => 'Opsi B',
                    'topik_materi' => 'Optik',
                    'level_kognitif' => 'C2',
                ],
                [
                    'isi_soal' => 'Bulk Mencocokkan dengan gambar kiri & kanan',
                    'jenis_soal' => 'menjodohkan',
                    'opsi_jawaban' => [
                        'kiri' => ['Lensa 1', 'Lensa 2'],
                        'kanan' => ['Cembung', 'Cekung'],
                    ],
                    'gambar_opsi' => [
                        'kiri' => ['Lensa 1' => $sampleDataUri],
                        'kanan' => ['Cembung' => $sampleDataUri],
                    ],
                    'kunci_jawaban' => json_encode(['Lensa 1' => 'Cembung', 'Lensa 2' => 'Cekung']),
                    'topik_materi' => 'Optik',
                    'level_kognitif' => 'C3',
                ],
            ],
        ]);
        $bulkGuruRes->assertCreated();
        $insertedGuru = $bulkGuruRes->json('data');
        $this->assertSame($sampleDataUri, $insertedGuru[0]['gambar_opsi']['Opsi A']);
        $this->assertSame($sampleDataUri, $insertedGuru[1]['gambar_opsi']['kiri']['Lensa 1']);
        $this->assertSame($sampleDataUri, $insertedGuru[1]['gambar_opsi']['kanan']['Cembung']);

        // 6. Bulk import Admin menolak format gambar_opsi tidak valid (422)
        app('auth')->forgetGuards();
        $invalidAdminBulk = $this->withToken($adminToken)->postJson('/api/admin/bank-soal/bulk', [
            'id_mapel' => $mapel->id_mapel,
            'soal' => [
                [
                    'isi_soal' => 'Bulk format salah',
                    'jenis_soal' => 'pilihan_ganda',
                    'opsi_jawaban' => ['Opsi A', 'Opsi B'],
                    'gambar_opsi' => ['Opsi A' => 'data:application/pdf;base64,AAAA'],
                    'kunci_jawaban' => 'Opsi A',
                    'topik_materi' => 'Optik',
                    'level_kognitif' => 'C1',
                ],
            ],
        ]);
        $invalidAdminBulk->assertStatus(422);
    }

    public function test_acak_opsi_shuffles_options_deterministically_per_student_and_preserves_grading_and_review(): void
    {
        \Illuminate\Support\Facades\Queue::fake();

        $guruUser = $this->makeUser('guru', 'guru_acak_opsi', 'Guru Acak Opsi');
        $siswa1 = $this->makeUser('siswa', 'siswa_acak_opsi_1', 'Siswa Opsi 1', ['nisn' => '1000000091']);
        $siswa2 = $this->makeUser('siswa', 'siswa_acak_opsi_2', 'Siswa Opsi 2', ['nisn' => '1000000092']);

        $kelas = Kelas::create([
            'nama_kelas' => 'XI IPA Acak Opsi',
            'tahun_ajaran' => '2026/2027',
            'id_guru_wali' => $guruUser->guru->id_guru,
        ]);
        $mapel = MataPelajaran::create([
            'nama_mapel' => 'Biologi',
            'tingkat' => 'XI',
        ]);

        PenugasanPembelajaran::create([
            'id_kelas' => $kelas->id_kelas,
            'id_mapel' => $mapel->id_mapel,
            'id_guru' => $guruUser->guru->id_guru,
            'tahun_ajaran' => '2026/2027',
            'is_aktif' => true,
        ]);

        foreach ([$siswa1, $siswa2] as $s) {
            KelasSiswa::create([
                'id_siswa' => $s->siswa->id_siswa,
                'id_kelas' => $kelas->id_kelas,
                'tahun_ajaran' => '2026/2027',
                'tanggal_masuk' => now()->toDateString(),
                'is_aktif' => true,
            ]);
        }

        $masterOptions = ['Mitokondria', 'Ribosom', 'Lisosom', 'Badan Golgi', 'Kloroplas'];
        $soal = \App\Models\BankSoal::create([
            'created_by' => $guruUser->id_pengguna,
            'id_mapel' => $mapel->id_mapel,
            'isi_soal' => 'Organel penghasil energi ATP adalah?',
            'jenis_soal' => 'pilihan_ganda',
            'opsi_jawaban' => $masterOptions,
            'kunci_jawaban' => 'Mitokondria',
            'topik_materi' => 'Sel',
            'level_kognitif' => 'C1',
        ]);

        // 1. Guru membuat jadwal CBT via API dengan acak_opsi = true
        $guruToken = $this->loginToken('guru_acak_opsi');
        app('auth')->forgetGuards();
        $createRes = $this->withToken($guruToken)->postJson('/api/guru/sesi-asesmen', [
            'id_kelas' => $kelas->id_kelas,
            'id_mapel' => $mapel->id_mapel,
            'tipe_soal' => 'UH Sel Acak Opsi',
            'jenis_asesmen' => 'ujian',
            'waktu_mulai' => now()->subMinutes(5)->toDateTimeString(),
            'waktu_selesai' => now()->addHour()->toDateTimeString(),
            'durasi_menit' => 45,
            'acak_soal' => false,
            'acak_opsi' => true,
            'tampilkan_kunci' => true,
            'soal' => [
                ['id_soal' => $soal->id_soal, 'bobot_nilai' => 100],
            ],
        ]);
        $createRes->assertCreated();
        $sesiId = $createRes->json('id_sesi');
        $sesi = \App\Models\SesiAsesmen::with('detailSesiSoal.bankSoal')->findOrFail($sesiId);
        $this->assertTrue($sesi->acak_opsi);
        $idDetail = (int) $sesi->detailSesiSoal->first()->id_detail;

        // 2. Variasi merata across 12 siswa (tidak semua urutan sama)
        $uniqueOptionOrders = [];
        for ($studentId = 1; $studentId <= 12; $studentId++) {
            $resolvedOpts = $sesi->resolveOpsiForSiswa($soal, $idDetail, $studentId, 0);
            $this->assertEqualsCanonicalizing($masterOptions, $resolvedOpts);
            $uniqueOptionOrders[implode('|', $resolvedOpts)] = true;
        }
        $this->assertGreaterThanOrEqual(6, count($uniqueOptionOrders));

        // 3. Jika acak_opsi dimatikan, urutan kembali persis urutan master
        $sesiUnshuffled = clone $sesi;
        $sesiUnshuffled->acak_opsi = false;
        $this->assertSame($masterOptions, $sesiUnshuffled->resolveOpsiForSiswa($soal, $idDetail, 1, 0));

        // 4. Siswa 1 membuka CBT 2 kali (refresh) -> urutan opsi deterministik sama persis
        $siswa1Token = $this->loginToken('siswa_acak_opsi_1');
        $examUrl = "/api/siswa/cbt/{$sesiId}?token=" . urlencode((string) $sesi->token);
        app('auth')->forgetGuards();
        $cbtFirst = $this->withToken($siswa1Token)->getJson($examUrl)->assertOk();
        $cbtFirst->assertJsonPath('sesi.acak_opsi', true);
        $seenOptions = $cbtFirst->json('soal.0.opsi_jawaban');

        app('auth')->forgetGuards();
        $cbtReload = $this->withToken($siswa1Token)->getJson($examUrl)->assertOk();
        $this->assertSame($seenOptions, $cbtReload->json('soal.0.opsi_jawaban'));

        // 5. Siswa 1 memilih jawaban benar ("Mitokondria") walaupun urutannya teracak -> skor tetap 100 & urutan di hasil/review tetap konsisten
        app('auth')->forgetGuards();
        $submitRes = $this->withToken($siswa1Token)->postJson("/api/siswa/cbt/{$sesiId}/submit", [
            'jawaban' => [
                ['id_detail' => $idDetail, 'teks_jawaban' => 'Mitokondria'],
            ],
        ])->assertOk();

        $submitRes->assertJsonPath('jumlah_benar', 1);
        $this->assertEquals(100.0, (float) $submitRes->json('total_skor'));
        $this->assertSame($seenOptions, $submitRes->json('detail_hasil.0.opsi_jawaban'));
        $submitRes->assertJsonPath('sesi.acak_opsi', true);

        app('auth')->forgetGuards();
        $reviewRes = $this->withToken($siswa1Token)->getJson("/api/siswa/cbt/{$sesiId}/review")->assertOk();
        $reviewRes->assertJsonPath('sesi.acak_opsi', true);
        $this->assertSame($seenOptions, $reviewRes->json('riwayat_percobaan.0.data_jawaban.0.opsi_jawaban'));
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

        match ($role) {
            'admin' => $pengguna->admin()->create([
                'nama_lengkap' => $namaLengkap,
            ]),
            'guru' => $pengguna->guru()->create([
                'nama_lengkap' => $namaLengkap,
                'nip' => $profileData['nip'] ?? '198801012026010000',
            ]),
            'siswa' => $pengguna->siswa()->create([
                'nama_lengkap' => $namaLengkap,
                'nisn' => $profileData['nisn'] ?? '1000000000',
            ]),
            default => null,
        };

        return $pengguna->fresh(['admin', 'guru', 'siswa']);
    }
}
