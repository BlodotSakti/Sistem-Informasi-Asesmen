<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\LogAktivitas;
use App\Models\Pengguna;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\Cookie;

/**
 * Controller Autentikasi Pengguna (Login, Cek Sesi, Logout).
 * Menerapkan Rate Limit (anti brute-force), Single-Session Login, Cookie HttpOnly terenkripsi,
 * masa berlaku token Sanctum (4 jam), serta pencatatan audit ke tabel log_aktivitas.
 */
class AuthController extends Controller
{
    private const MAX_LOGIN_ATTEMPTS = 5; // Maksimal percobaan login gagal sebelum diblokir sementara
    private const DECAY_SECONDS = 60;     // Durasi jendela waktu & jeda blokir rate limit (detik)

    /**
     * Memproses login pengguna (Admin, Guru, Siswa), verifikasi kredensial,
     * menerapkan rate limit + single-session, lalu menerbitkan Cookie HttpOnly Sanctum.
     */
    public function login(Request $request): JsonResponse
    {
        $credentials = $request->validate([
            'username' => ['required', 'string'],
            'password' => ['required', 'string'],
        ]);

        $username = $credentials['username'];
        $throttleKey = $this->loginThrottleKey($username, (string) $request->ip());

        if (RateLimiter::tooManyAttempts($throttleKey, self::MAX_LOGIN_ATTEMPTS)) {
            $seconds = max(1, RateLimiter::availableIn($throttleKey));
            $existingUser = Pengguna::query()->where('username', $username)->first();

            $this->recordAuthLog(
                $existingUser?->id_pengguna,
                'login_diblokir',
                sprintf(
                    'Login diblokir sementara (rate limit) untuk username "%s" dari IP %s',
                    Str::limit($username, 50),
                    $request->ip() ?: '-'
                )
            );

            return response()->json([
                'message' => "Terlalu banyak percobaan login gagal. Silakan coba lagi dalam {$seconds} detik.",
                'retry_after' => $seconds,
            ], 429)->header('Retry-After', (string) $seconds);
        }

        $pengguna = Pengguna::query()
            ->with(['admin', 'guru', 'siswa'])
            ->where('username', $username)
            ->first();

        if (! $pengguna || $pengguna->username !== $username || ! Hash::check($credentials['password'], $pengguna->password)) {
            RateLimiter::hit($throttleKey, self::DECAY_SECONDS);

            $this->recordAuthLog(
                $pengguna?->id_pengguna,
                'login_gagal',
                sprintf(
                    'Percobaan login gagal untuk username "%s" dari IP %s (%s)',
                    Str::limit($username, 50),
                    $request->ip() ?: '-',
                    $this->shortUserAgent($request->userAgent())
                )
            );

            return response()->json([
                'message' => 'Username atau password tidak valid.',
            ], 422);
        }

        if (! $pengguna->is_aktif) {
            RateLimiter::hit($throttleKey, self::DECAY_SECONDS);

            $this->recordAuthLog(
                $pengguna->id_pengguna,
                'login_gagal',
                sprintf(
                    'Percobaan login ditolak (akun arsip) untuk %s dari IP %s',
                    $pengguna->username,
                    $request->ip() ?: '-'
                )
            );

            return response()->json([
                'message' => 'Akun Anda sudah diarsipkan dan tidak dapat login.',
            ], 403);
        }

        RateLimiter::clear($throttleKey);

        // Single-Session Login untuk semua role: cabut semua sesi/token perangkat sebelumnya
        $pengguna->tokens()->delete();

        $tokenTtlMinutes = max(1, (int) config('sanctum.token_ttl', 240));
        $expiresAt = now()->addMinutes($tokenTtlMinutes);
        $plainTextToken = $pengguna->createToken('react-app', ['*'], $expiresAt)->plainTextToken;

        $this->loadRoleRelations($pengguna);

        $this->recordAuthLog(
            $pengguna->id_pengguna,
            'login',
            sprintf(
                'Login berhasil (%s) dari IP %s (%s)',
                $pengguna->role,
                $request->ip() ?: '-',
                $this->shortUserAgent($request->userAgent())
            )
        );

        return response()->json([
            'message' => 'Login berhasil.',
            'token_type' => 'Bearer',
            'token' => $plainTextToken,
            'expires_at' => $expiresAt->toIso8601String(),
            'user' => $this->payload($pengguna),
        ])->withCookie(self::makeAuthCookie($plainTextToken, $tokenTtlMinutes, $request));
    }

    /**
     * Mengembalikan data profil pengguna yang sedang login beserta relasi rolenya
     * (dipakai oleh React saat reload halaman untuk memverifikasi sesi masih aktif).
     */
    public function me(Request $request): JsonResponse
    {
        $pengguna = $request->user()->load(['admin', 'guru', 'siswa']);

        $this->loadRoleRelations($pengguna);

        return response()->json([
            'data' => $this->payload($pengguna),
        ]);
    }

    /**
     * Menghapus token Sanctum aktif di server, mencatat aktivitas logout ke log_aktivitas,
     * dan menghapus Cookie autentikasi HttpOnly dari browser pengguna.
     */
    public function logout(Request $request): JsonResponse
    {
        $user = $request->user();
        $user?->currentAccessToken()?->delete();

        if ($user) {
            $this->recordAuthLog(
                $user->id_pengguna,
                'logout',
                sprintf(
                    'Logout (%s) dari IP %s',
                    $user->role,
                    $request->ip() ?: '-'
                )
            );
        }

        return response()->json([
            'message' => 'Logout berhasil.',
        ])->withCookie(self::forgetAuthCookie($request));
    }

    /**
     * Membuat Cookie HttpOnly terenkripsi untuk menyimpan token Sanctum dengan aman
     * (tidak dapat dibaca oleh JavaScript/XSS, SameSite=Lax).
     */
    public static function makeAuthCookie(string $token, int $minutes, Request $request, bool $alreadyEncrypted = false): Cookie
    {
        $cookieName = (string) config('sanctum.cookie_name', 'sia_auth_token');
        $value = $alreadyEncrypted ? $token : Crypt::encryptString($token);
        $secure = self::shouldUseSecureCookie($request);

        return cookie(
            name: $cookieName,
            value: $value,
            minutes: max(1, $minutes),
            path: '/',
            domain: config('session.domain'),
            secure: $secure,
            httpOnly: true,
            raw: false,
            sameSite: 'lax'
        );
    }

    /**
     * Membuat Cookie kedaluwarsa untuk menghapus Cookie autentikasi saat logout.
     */
    public static function forgetAuthCookie(Request $request): Cookie
    {
        $cookieName = (string) config('sanctum.cookie_name', 'sia_auth_token');

        return cookie(
            name: $cookieName,
            value: '',
            minutes: -2628000,
            path: '/',
            domain: config('session.domain'),
            secure: self::shouldUseSecureCookie($request),
            httpOnly: true,
            raw: false,
            sameSite: 'lax'
        );
    }

    /**
     * Menentukan apakah Cookie harus diberi flag Secure (HTTPS) di produksi.
     */
    protected static function shouldUseSecureCookie(Request $request): bool
    {
        $configured = config('session.secure');
        if (is_bool($configured)) {
            return $configured;
        }

        return $request->isSecure()
            || app()->environment('production')
            || str_starts_with((string) config('app.url'), 'https://');
    }

    /**
     * Membentuk kunci unik Rate Limit berbasis kombinasi username (ternormalisasi) + IP
     * agar pemblokiran tidak berdampak pada pengguna lain di jaringan WiFi sekolah yang sama.
     */
    protected function loginThrottleKey(string $username, string $ip): string
    {
        return 'login:' . Str::lower(trim($username)) . '|' . $ip;
    }

    /**
     * Mencatat kejadian autentikasi (login, login_gagal, login_diblokir, logout) ke tabel log_aktivitas.
     */
    protected function recordAuthLog(?int $aktorId, string $tipeAksi, string $deskripsi): void
    {
        try {
            LogAktivitas::create([
                'id_pengguna_aktor' => $aktorId,
                'tipe_aksi' => Str::limit($tipeAksi, 50, ''),
                'deskripsi' => Str::limit($deskripsi, 255, '...'),
            ]);
        } catch (\Throwable) {
            // Jangan gagalkan alur login/logout jika pencatatan log terkendala
        }
    }

    /**
     * Meringkas informasi User-Agent browser menjadi label singkat seperti "Chrome/Windows".
     */
    protected function shortUserAgent(?string $ua): string
    {
        if (! $ua) {
            return 'Perangkat tidak diketahui';
        }

        $browser = match (true) {
            str_contains($ua, 'Edg/') => 'Edge',
            str_contains($ua, 'OPR/') || str_contains($ua, 'Opera') => 'Opera',
            str_contains($ua, 'Firefox/') => 'Firefox',
            str_contains($ua, 'Chrome/') => 'Chrome',
            str_contains($ua, 'Safari/') => 'Safari',
            default => 'Browser',
        };

        $os = match (true) {
            str_contains($ua, 'Android') => 'Android',
            str_contains($ua, 'iPhone') || str_contains($ua, 'iPad') => 'iOS',
            str_contains($ua, 'Windows') => 'Windows',
            str_contains($ua, 'Macintosh') || str_contains($ua, 'Mac OS') => 'macOS',
            str_contains($ua, 'Linux') => 'Linux',
            default => 'OS lain',
        };

        return "{$browser}/{$os}";
    }

    /**
     * Menyusun struktur payload JSON profil pengguna yang dikirim ke frontend React.
     */
    protected function payload(Pengguna $pengguna): array
    {
        $profile = match ($pengguna->role) {
            'admin' => $pengguna->admin,
            'guru' => $pengguna->guru,
            'siswa' => $pengguna->siswa,
            default => null,
        };

        return [
            'id_pengguna' => $pengguna->id_pengguna,
            'username' => $pengguna->username,
            'role' => $pengguna->role,
            'nama_lengkap' => $profile?->nama_lengkap,
            'profile' => $profile,
        ];
    }

    /**
     * Memuat relasi akademik tambahan sesuai peran (kelas aktif/riwayat untuk Siswa,
     * atau kelas perwalian & penugasan mengajar untuk Guru).
     */
    protected function loadRoleRelations(Pengguna $pengguna): void
    {
        if ($pengguna->role === 'siswa') {
            $pengguna->loadMissing([
                'siswa.kelasAktifAssignment.kelas.guruWali',
                'siswa.kelasRiwayat.kelas.guruWali',
            ]);

            return;
        }

        if ($pengguna->role === 'guru') {
            $pengguna->loadMissing([
                'guru.kelasWali',
                'guru.penugasanPembelajaran.kelas',
                'guru.penugasanPembelajaran.mataPelajaran',
            ]);
        }
    }
}
