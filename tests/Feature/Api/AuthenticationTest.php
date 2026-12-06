<?php

namespace Tests\Feature\Api;

use App\Models\Admin;
use App\Models\BankSoal;
use App\Models\DetailSesiSoal;
use App\Models\Guru;
use App\Models\Kelas;
use App\Models\KelasSiswa;
use App\Models\LogAktivitas;
use App\Models\MataPelajaran;
use App\Models\Pengguna;
use App\Models\SesiAsesmen;
use App\Models\Siswa;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\RateLimiter;
use Laravel\Sanctum\PersonalAccessToken;
use Tests\TestCase;

class AuthenticationTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        RateLimiter::clear('login:operator01|127.0.0.1');
        RateLimiter::clear('login:siswa01|127.0.0.1');
        RateLimiter::clear('login:guru01|127.0.0.1');
    }

    public function test_login_returns_token_httponly_cookie_and_profile_payload(): void
    {
        $this->createUserWithProfile('admin', 'operator01', 'Operator Sekolah');

        $response = $this->postJson('/api/auth/login', [
            'username' => 'operator01',
            'password' => 'secret123',
        ]);

        $response->assertOk();
        $response->assertJsonPath('user.role', 'admin');
        $response->assertJsonPath('user.nama_lengkap', 'Operator Sekolah');
        $response->assertJsonStructure([
            'message',
            'token_type',
            'token',
            'expires_at',
            'user' => [
                'id_pengguna',
                'username',
                'role',
                'nama_lengkap',
                'profile',
            ],
        ]);

        $cookieName = (string) config('sanctum.cookie_name', 'sia_auth_token');
        $authCookie = collect($response->headers->getCookies())
            ->first(fn ($c) => $c->getName() === $cookieName);

        $this->assertNotNull($authCookie, 'Cookie HttpOnly sia_auth_token harus terpasang saat login.');
        $this->assertTrue($authCookie->isHttpOnly());
        $this->assertSame('lax', strtolower((string) $authCookie->getSameSite()));

        // Pastikan log aktivitas login tercatat
        $this->assertDatabaseHas('log_aktivitas', [
            'tipe_aksi' => 'login',
        ]);
    }

    public function test_admin_route_rejects_guru_token(): void
    {
        $this->createUserWithProfile('guru', 'guru01', 'Guru Pengajar');

        $login = $this->postJson('/api/auth/login', [
            'username' => 'guru01',
            'password' => 'secret123',
        ]);

        $token = $login->json('token');

        $response = $this->withToken($token)->getJson('/api/admin/kelas');

        $response->assertForbidden();
    }

    public function test_admin_route_allows_admin_token(): void
    {
        $this->createUserWithProfile('admin', 'admin01', 'Operator Sekolah');

        $login = $this->postJson('/api/auth/login', [
            'username' => 'admin01',
            'password' => 'secret123',
        ]);

        $token = $login->json('token');

        $response = $this->withToken($token)->getJson('/api/admin/kelas');

        $response->assertOk();
    }

    public function test_archived_account_cannot_login_or_access_api(): void
    {
        $pengguna = $this->createUserWithProfile('siswa', 'siswa99', 'Siswa Arsip');

        $pengguna->update(['is_aktif' => false]);

        $login = $this->postJson('/api/auth/login', [
            'username' => 'siswa99',
            'password' => 'secret123',
        ]);

        $login->assertStatus(403);

        $activeTokenLogin = $this->createUserWithProfile('guru', 'guru99', 'Guru Aktif');
        $token = $this->postJson('/api/auth/login', [
            'username' => 'guru99',
            'password' => 'secret123',
        ])->json('token');

        $activeTokenLogin->update(['is_aktif' => false]);

        $response = $this->withToken($token)->getJson('/api/guru/dashboard-summary');

        $response->assertForbidden();
    }

    public function test_login_rate_limits_after_five_failed_attempts_per_username_and_ip(): void
    {
        $this->createUserWithProfile('siswa', 'siswa01', 'Siswa Satu');
        $this->createUserWithProfile('guru', 'guru01', 'Guru Satu');

        // 5 percobaan gagal pertama menghasilkan 422
        for ($i = 1; $i <= 5; $i++) {
            $res = $this->postJson('/api/auth/login', [
                'username' => 'siswa01',
                'password' => 'salah-password',
            ]);
            $res->assertStatus(422);
        }

        // Percobaan ke-6 dalam 1 menit diblokir 429 dengan pesan jeda waktu
        $blocked = $this->postJson('/api/auth/login', [
            'username' => 'siswa01',
            'password' => 'secret123',
        ]);
        $blocked->assertStatus(429);
        $blocked->assertJsonStructure(['message', 'retry_after']);
        $this->assertStringContainsString('detik', (string) $blocked->json('message'));
        $this->assertGreaterThan(0, (int) $blocked->json('retry_after'));
        $this->assertNotNull($blocked->headers->get('Retry-After'));

        // Akun berbeda (guru01) dari IP yang sama tetap bisa login (aman untuk Wi-Fi sekolah bersama)
        $otherUserLogin = $this->postJson('/api/auth/login', [
            'username' => 'guru01',
            'password' => 'secret123',
        ]);
        $otherUserLogin->assertOk();

        // Log login_gagal dan login_diblokir tercatat
        $this->assertTrue(LogAktivitas::where('tipe_aksi', 'login_gagal')->exists());
        $this->assertTrue(LogAktivitas::where('tipe_aksi', 'login_diblokir')->exists());
    }

    public function test_single_session_login_revokes_previous_token_for_all_roles_and_allows_different_users(): void
    {
        $this->createUserWithProfile('admin', 'adm_single', 'Admin Single');
        $this->createUserWithProfile('guru', 'guru_single', 'Guru Single');
        $this->createUserWithProfile('siswa', 'siswa_single', 'Siswa Single');

        // Login bersamaan 3 akun berbeda (Admin, Guru, Siswa) semuanya aktif bersamaan
        $adminToken1 = $this->postJson('/api/auth/login', ['username' => 'adm_single', 'password' => 'secret123'])->json('token');
        $guruToken1 = $this->postJson('/api/auth/login', ['username' => 'guru_single', 'password' => 'secret123'])->json('token');
        $siswaToken1 = $this->postJson('/api/auth/login', ['username' => 'siswa_single', 'password' => 'secret123'])->json('token');

        $this->withToken($adminToken1)->getJson('/api/auth/me')->assertOk();
        app('auth')->forgetGuards();
        $this->withToken($guruToken1)->getJson('/api/auth/me')->assertOk();
        app('auth')->forgetGuards();
        $this->withToken($siswaToken1)->getJson('/api/auth/me')->assertOk();

        // Login ulang akun yang sama untuk tiap role -> token lama langsung tercabut
        foreach (['adm_single' => $adminToken1, 'guru_single' => $guruToken1, 'siswa_single' => $siswaToken1] as $username => $oldToken) {
            app('auth')->forgetGuards();
            $newToken = $this->postJson('/api/auth/login', ['username' => $username, 'password' => 'secret123'])->json('token');

            app('auth')->forgetGuards();
            $this->withToken($oldToken)->getJson('/api/auth/me')->assertStatus(401);

            app('auth')->forgetGuards();
            $this->withToken($newToken)->getJson('/api/auth/me')->assertOk();
        }
    }

    public function test_sanctum_token_expires_after_four_hours(): void
    {
        $pengguna = $this->createUserWithProfile('guru', 'guru_exp', 'Guru Expiry');

        $token = $this->postJson('/api/auth/login', [
            'username' => 'guru_exp',
            'password' => 'secret123',
        ])->json('token');

        $tokenRecord = PersonalAccessToken::where('tokenable_id', $pengguna->id_pengguna)->first();
        $this->assertNotNull($tokenRecord?->expires_at);

        // 3 jam 50 menit kemudian: masih valid
        $this->travel(230)->minutes();
        app('auth')->forgetGuards();
        $this->withToken($token)->getJson('/api/auth/me')->assertOk();

        // Lewat 4 jam (total 245 menit): otomatis ditolak 401
        $this->travel(15)->minutes();
        app('auth')->forgetGuards();
        $this->withToken($token)->getJson('/api/auth/me')->assertStatus(401);
    }

    public function test_cbt_data_automatically_extends_student_token_expiry(): void
    {
        $guruUser = $this->createUserWithProfile('guru', 'guru_cbt', 'Guru CBT');
        $siswaUser = $this->createUserWithProfile('siswa', 'siswa_cbt', 'Siswa CBT');

        $kelas = Kelas::create([
            'nama_kelas' => 'XI IPA 1',
            'tahun_ajaran' => '2026/2027 - Semester Ganjil',
            'id_guru_wali' => $guruUser->guru->id_guru,
        ]);

        KelasSiswa::create([
            'id_kelas' => $kelas->id_kelas,
            'id_siswa' => $siswaUser->siswa->id_siswa,
            'tahun_ajaran' => $kelas->tahun_ajaran,
            'is_aktif' => true,
            'tanggal_masuk' => now()->subMonth(),
        ]);

        $mapel = MataPelajaran::create([
            'nama_mapel' => 'Informatika',
            'tingkat' => 'XI',
        ]);

        $bankSoal = BankSoal::create([
            'created_by' => $guruUser->id_pengguna,
            'id_mapel' => $mapel->id_mapel,
            'isi_soal' => 'Apa arti CPU?',
            'jenis_soal' => 'pilihan_ganda',
            'opsi_jawaban' => ['Central Processing Unit', 'Control Power Unit'],
            'kunci_jawaban' => 'Central Processing Unit',
            'topik_materi' => 'Hardware',
            'level_kognitif' => 'C1',
        ]);

        // Siswa login pukul T0 (token expires_at = T0 + 240 menit)
        $token = $this->postJson('/api/auth/login', [
            'username' => 'siswa_cbt',
            'password' => 'secret123',
        ])->json('token');

        // Maju 3 jam 45 menit (sisa umur token tinggal 15 menit!)
        $this->travel(225)->minutes();

        // Sesi CBT aktif selama 2 jam dengan durasi 90 menit
        $sesi = SesiAsesmen::create([
            'id_kelas' => $kelas->id_kelas,
            'id_mapel' => $mapel->id_mapel,
            'jenis_asesmen' => 'ujian',
            'tipe_soal' => 'UTS',
            'waktu_mulai' => now()->subMinutes(5),
            'waktu_selesai' => now()->addMinutes(120),
            'durasi_menit' => 90,
            'boleh_ulang' => false,
            'tampilkan_kunci' => true,
        ]);

        $detail = DetailSesiSoal::create([
            'id_sesi' => $sesi->id_sesi,
            'id_soal' => $bankSoal->id_soal,
            'bobot_nilai' => 100,
        ]);

        // Siswa membuka CBT -> token otomatis diperpanjang sampai >= waktu_selesai + 15 menit (135 menit dari sekarang)
        app('auth')->forgetGuards();
        $cbtResponse = $this->withToken($token)->getJson("/api/siswa/cbt/{$sesi->id_sesi}");
        $cbtResponse->assertOk();

        $tokenRecord = PersonalAccessToken::where('tokenable_id', $siswaUser->id_pengguna)->first();
        $this->assertNotNull($tokenRecord?->expires_at);
        $this->assertTrue(
            $tokenRecord->expires_at->gte(now()->addMinutes(134)),
            'expires_at token siswa seharusnya diperpanjang minimal hingga waktu_selesai + 15 menit.'
        );

        // Maju 60 menit (sudah lewat batas awal 4 jam sejak login!) -> siswa tetap bisa auto-save tanpa logout
        $this->travel(60)->minutes();
        app('auth')->forgetGuards();
        $saveRes = $this->withToken($token)->postJson("/api/siswa/cbt/{$sesi->id_sesi}/save-answer", [
            'id_detail' => $detail->id_detail,
            'teks_jawaban' => 'Central Processing Unit',
        ]);
        $saveRes->assertOk();
    }

    public function test_password_change_revokes_other_device_tokens_and_logs_activity(): void
    {
        $pengguna = $this->createUserWithProfile('guru', 'guru_pwd', 'Guru Password');

        $currentToken = $this->postJson('/api/auth/login', [
            'username' => 'guru_pwd',
            'password' => 'secret123',
        ])->json('token');

        // Simulasikan ada token perangkat lain yang masih tersimpan di DB
        $otherToken = $pengguna->createToken('other-device', ['*'], now()->addHours(4))->plainTextToken;

        app('auth')->forgetGuards();
        $res = $this->withToken($currentToken)->postJson('/api/auth/profile', [
            'current_password' => 'secret123',
            'password' => 'newsecret456',
            'password_confirmation' => 'newsecret456',
        ]);
        $res->assertOk();

        // Token saat ini tetap aktif
        app('auth')->forgetGuards();
        $this->withToken($currentToken)->getJson('/api/auth/me')->assertOk();

        // Token perangkat lain sudah dicabut
        app('auth')->forgetGuards();
        $this->withToken($otherToken)->getJson('/api/auth/me')->assertStatus(401);

        // Tercatat di log aktivitas
        $this->assertDatabaseHas('log_aktivitas', [
            'id_pengguna_aktor' => $pengguna->id_pengguna,
            'tipe_aksi' => 'keamanan',
        ]);
    }

    public function test_httponly_cookie_authenticates_api_blocks_cross_origin_csrf_and_clears_on_logout(): void
    {
        $this->createUserWithProfile('siswa', 'siswa_cookie', 'Siswa Cookie');

        $login = $this->postJson('/api/auth/login', [
            'username' => 'siswa_cookie',
            'password' => 'secret123',
        ]);
        $login->assertOk();

        $cookieName = (string) config('sanctum.cookie_name', 'sia_auth_token');
        $authCookie = collect($login->headers->getCookies())
            ->first(fn ($c) => $c->getName() === $cookieName);
        $this->assertNotNull($authCookie);
        $encryptedCookieValue = $authCookie->getValue();

        // Akses endpoint terproteksi HANYA dengan HttpOnly cookie (tanpa Authorization header)
        app('auth')->forgetGuards();
        $meRes = $this->withCredentials()
            ->withUnencryptedCookie($cookieName, $encryptedCookieValue)
            ->getJson('/api/auth/me');
        $meRes->assertOk();
        $meRes->assertJsonPath('data.username', 'siswa_cookie');

        // Request mutating lintas-origin (CSRF) dengan cookie harus ditolak 403
        app('auth')->forgetGuards();
        $csrfBlocked = $this->withCredentials()
            ->withUnencryptedCookie($cookieName, $encryptedCookieValue)
            ->postJson('/api/auth/logout', [], ['Origin' => 'https://evil.example.com']);
        $csrfBlocked->assertStatus(403);

        // Logout normal dengan cookie same-origin berhasil, menghapus token dan cookie
        app('auth')->forgetGuards();
        $logoutRes = $this->withCredentials()
            ->withUnencryptedCookie($cookieName, $encryptedCookieValue)
            ->postJson('/api/auth/logout', [], ['X-Requested-With' => 'XMLHttpRequest']);
        $logoutRes->assertOk();

        $this->assertDatabaseHas('log_aktivitas', [
            'tipe_aksi' => 'logout',
        ]);

        // Setelah logout, cookie lama tidak lagi valid (token sudah dihapus dari DB)
        app('auth')->forgetGuards();
        $afterLogout = $this->withCredentials()
            ->withUnencryptedCookie($cookieName, $encryptedCookieValue)
            ->getJson('/api/auth/me');
        $afterLogout->assertStatus(401);
    }

    public function test_admin_can_view_filter_search_and_paginate_activity_logs(): void
    {
        $admin = $this->createUserWithProfile('admin', 'adm_logs', 'Admin Logs');
        $guru = $this->createUserWithProfile('guru', 'guru_logs', 'Guru Logs');
        $siswa = $this->createUserWithProfile('siswa', 'siswa_logs', 'Siswa Logs');

        // Buat berbagai tipe log (autentikasi & CRUD)
        LogAktivitas::create(['id_pengguna_aktor' => $admin->id_pengguna, 'tipe_aksi' => 'tambah', 'deskripsi' => 'Menambah kelas baru XI IPA 1']);
        LogAktivitas::create(['id_pengguna_aktor' => $guru->id_pengguna, 'tipe_aksi' => 'login', 'deskripsi' => 'Login berhasil (guru) dari IP 10.0.0.2 (Edge/Windows)']);
        LogAktivitas::create(['id_pengguna_aktor' => $siswa->id_pengguna, 'tipe_aksi' => 'login_gagal', 'deskripsi' => 'Percobaan login gagal untuk username "siswa_logs" dari IP 10.0.0.5']);
        LogAktivitas::create(['id_pengguna_aktor' => null, 'tipe_aksi' => 'login_diblokir', 'deskripsi' => 'Login diblokir sementara (rate limit) untuk username "unknown99" dari IP 10.0.0.9']);

        $adminToken = $this->postJson('/api/auth/login', ['username' => 'adm_logs', 'password' => 'secret123'])->json('token');
        $guruToken = $this->postJson('/api/auth/login', ['username' => 'guru_logs', 'password' => 'secret123'])->json('token');

        // Guru tidak boleh mengakses log admin
        app('auth')->forgetGuards();
        $this->withToken($guruToken)->getJson('/api/admin/log-aktivitas')->assertForbidden();

        // Dashboard admin menyertakan log autentikasi beserta tipe_aksi
        app('auth')->forgetGuards();
        $dashRes = $this->withToken($adminToken)->getJson('/api/admin/dashboard');
        $dashRes->assertOk();
        $dashLogs = collect($dashRes->json('logs'));
        $this->assertTrue($dashLogs->contains(fn ($l) => ($l['tipe_aksi'] ?? null) === 'login'));

        // Filter kategori=autentikasi hanya mengembalikan log auth (tidak termasuk tipe 'tambah')
        app('auth')->forgetGuards();
        $authOnly = $this->withToken($adminToken)->getJson('/api/admin/log-aktivitas?kategori=autentikasi');
        $authOnly->assertOk();
        $authTypes = collect($authOnly->json('data'))->pluck('tipe_aksi')->all();
        $this->assertNotContains('tambah', $authTypes);
        $this->assertContains('login', $authTypes);
        $this->assertContains('login_gagal', $authTypes);
        $this->assertContains('login_diblokir', $authTypes);
        $this->assertGreaterThanOrEqual(1, (int) $authOnly->json('summary.login_diblokir'));

        // Filter role=sistem mengembalikan log tanpa aktor (username tidak dikenal)
        app('auth')->forgetGuards();
        $sistemOnly = $this->withToken($adminToken)->getJson('/api/admin/log-aktivitas?role=sistem');
        $sistemOnly->assertOk();
        $this->assertCount(1, $sistemOnly->json('data'));
        $this->assertSame('login_diblokir', $sistemOnly->json('data.0.tipe_aksi'));

        // Pencarian berdasarkan IP / kata kunci & pagination per_page=5
        app('auth')->forgetGuards();
        $searchRes = $this->withToken($adminToken)->getJson('/api/admin/log-aktivitas?search=10.0.0.5&per_page=5');
        $searchRes->assertOk();
        $this->assertSame(1, $searchRes->json('meta.total'));
        $this->assertSame('Siswa Logs', $searchRes->json('data.0.nama_lengkap'));
    }

    protected function createUserWithProfile(string $role, string $username, string $namaLengkap): Pengguna
    {
        $pengguna = Pengguna::create([
            'username' => $username,
            'password' => 'secret123',
            'role' => $role,
        ]);

        match ($role) {
            'admin' => Admin::create([
                'id_pengguna' => $pengguna->id_pengguna,
                'nama_lengkap' => $namaLengkap,
            ]),
            'guru' => Guru::create([
                'id_pengguna' => $pengguna->id_pengguna,
                'nama_lengkap' => $namaLengkap,
                'nip' => '19880101202601' . str_pad((string) $pengguna->id_pengguna, 4, '0', STR_PAD_LEFT),
            ]),
            'siswa' => Siswa::create([
                'id_pengguna' => $pengguna->id_pengguna,
                'nama_lengkap' => $namaLengkap,
                'nisn' => '123456' . str_pad((string) $pengguna->id_pengguna, 4, '0', STR_PAD_LEFT),
            ]),
            default => null,
        };

        return $pengguna->fresh(['admin', 'guru', 'siswa']);
    }
}
