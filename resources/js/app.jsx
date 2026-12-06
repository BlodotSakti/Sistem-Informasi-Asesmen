import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../css/app.css';
import LoginPage from './pages/LoginPage';
import AdminAcademicMappingPage from './pages/AdminAcademicMappingPage';
import AdminDashboard from './pages/AdminDashboard';
import AdminBankSoalPage from './pages/AdminBankSoalPage';
import AdminBackupPage from './pages/AdminBackupPage';
import AdminPenggunaPage from './pages/AdminPenggunaPage';
import AdminTahunAjaranPage from './pages/AdminTahunAjaranPage';
import AdminKelasPage from './pages/AdminKelasPage';
import AdminMataPelajaranPage from './pages/AdminMataPelajaranPage';
import AdminPenempatanSiswaPage from './pages/AdminPenempatanSiswaPage';
import AdminPenugasanGuruPage from './pages/AdminPenugasanGuruPage';
import GuruDashboard from './pages/GuruDashboard';
import GuruJadwalCbtPage from './pages/GuruJadwalCbtPage';
import GuruBankSoalPage from './pages/GuruBankSoalPage';
import GuruBeritaAcaraPage from './pages/GuruBeritaAcaraPage';
import SiswaDashboard from './pages/SiswaDashboard';
import SiswaProfilePage from './pages/SiswaProfilePage';
import SiswaSessionsPage from './pages/SiswaSessionsPage';
import SiswaLearningHistoryPage from './pages/SiswaLearningHistoryPage';
import SiswaAppreciationPage from './pages/SiswaAppreciationPage';
import SiswaCbtPage from './pages/SiswaCbtPage';
import SiswaCbtHistoryPage from './pages/SiswaCbtHistoryPage';
import GuruSiswaPage from './pages/GuruSiswaPage';
import GuruProfilePage from './pages/GuruProfilePage';
import GuruLaporanDiagnostikPage from './pages/GuruLaporanDiagnostikPage';
import GuruArsipDiagnostikPage from './pages/GuruArsipDiagnostikPage';

import GuruAnalitikPage from './pages/GuruAnalitikPage';
import { getSession, setSession as persistSession, clearSession, hasActiveSession } from './lib/session';

function apiBase(path) {
    return `${window.location.origin}${path}`;
}

function App() {
    const [session, setSession] = useState(() => getSession());
    const pathname = window.location.pathname;
    const isAuthenticated = hasActiveSession(session);

    useEffect(() => {
        const protectedRoutes = [
            '/admin/dashboard',
            '/admin/pengguna',
            '/admin/tahun-ajaran',
            '/admin/kelas',
            '/admin/mata-pelajaran',
            '/admin/kelas-siswa',
            '/admin/penugasan-pembelajaran',
            '/admin/pemetaan-akademik',
            '/admin/bank-soal',
            '/admin/backup',
            '/guru/dashboard',
            '/guru/jadwal-cbt',
            '/guru/bank-soal',
            '/guru/berita-acara',
            '/guru/siswa',
            '/guru/profil',
            '/guru/analitik',
            '/guru/arsip-diagnostik',
            '/siswa/dashboard',
            '/siswa/profil',
            '/siswa/sesi-aktif',
            '/siswa/riwayat-pembelajaran',
            '/siswa/apresiasi',
            '/siswa/riwayat-cbt',
        ];

        const isProtectedPath =
            protectedRoutes.includes(pathname) ||
            pathname.startsWith('/siswa/cbt/') ||
            pathname.startsWith('/guru/laporan-diagnostik/');

        if (isProtectedPath && !isAuthenticated) {
            window.location.replace('/login');
            return;
        }

        if (session?.role && pathname.startsWith('/admin/') && session.role !== 'admin') {
            window.location.replace(`/${session.role}/dashboard`);
            return;
        }

        if (session?.role && pathname.startsWith('/guru/') && session.role !== 'guru') {
            window.location.replace(`/${session.role}/dashboard`);
            return;
        }

        if (session?.role && pathname.startsWith('/siswa/') && session.role !== 'siswa') {
            window.location.replace(`/${session.role}/dashboard`);
            return;
        }
    }, [pathname, session, isAuthenticated]);

    // Verifikasi validitas sesi HttpOnly cookie dengan server saat halaman dimuat
    useEffect(() => {
        if (!isAuthenticated) return;

        let cancelled = false;

        (async () => {
            try {
                const response = await fetch(apiBase('/api/auth/me'), {
                    method: 'GET',
                    credentials: 'same-origin',
                    headers: {
                        Accept: 'application/json',
                        'X-Requested-With': 'XMLHttpRequest',
                    },
                });

                if (cancelled) return;

                if (response.status === 401 || response.status === 403) {
                    const errBody = await response.json().catch(() => ({}));
                    clearSession();
                    setSession(null);

                    if (pathname !== '/login') {
                        localStorage.setItem(
                            'sia-session-message',
                            response.status === 403
                                ? (errBody?.message || 'Akun Anda tidak aktif. Silakan hubungi admin.')
                                : 'Sesi login Anda telah berakhir atau akun sedang digunakan di perangkat lain. Silakan login kembali.'
                        );
                        window.location.replace('/login');
                    }
                    return;
                }

                if (response.ok) {
                    const payload = await response.json().catch(() => null);
                    if (payload?.data && !cancelled) {
                        const refreshed = {
                            authenticated: true,
                            role: payload.data.role,
                            user: payload.data,
                        };
                        persistSession(refreshed);
                        setSession(refreshed);

                        if (pathname === '/login' && refreshed.role) {
                            window.location.replace(`/${refreshed.role}/dashboard`);
                        }
                    }
                }
            } catch {
                // Abaikan error jaringan sementara agar tidak langsung logout saat offline sesaat
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [pathname]);

    const onLogin = async (credentials) => {
        const response = await fetch(apiBase('/api/auth/login'), {
            method: 'POST',
            credentials: 'same-origin',
            headers: {
                'Content-Type': 'application/json',
                Accept: 'application/json',
                'X-Requested-With': 'XMLHttpRequest',
                'X-CSRF-TOKEN': window.__APP_CSRF__,
            },
            body: JSON.stringify(credentials),
        });

        const payload = await response.json().catch(() => ({}));

        if (!response.ok) {
            const err = new Error(payload.message || 'Login gagal.');
            if (response.status === 429 && payload.retry_after) {
                err.retryAfter = Number(payload.retry_after);
            }
            throw err;
        }

        // Token disimpan aman di HttpOnly cookie oleh server, bukan di localStorage
        const nextSession = {
            authenticated: true,
            role: payload.user.role,
            user: payload.user,
        };

        persistSession(nextSession);
        setSession(nextSession);
        window.location.replace(`/${payload.user.role}/dashboard`);
    };

    const onLogout = async (reason = null) => {
        await fetch(apiBase('/api/auth/logout'), {
            method: 'POST',
            credentials: 'same-origin',
            headers: {
                Accept: 'application/json',
                'X-Requested-With': 'XMLHttpRequest',
                'X-CSRF-TOKEN': window.__APP_CSRF__,
            },
        }).catch(() => null);

        clearSession();
        setSession(null);
        try {
            sessionStorage.clear();
        } catch { /* ignore */ }
        if (reason === 'timeout') {
            localStorage.setItem('sia-session-expired', 'true');
        }
        window.location.replace('/login');
    };

    // Idle Tracking Effect
    useEffect(() => {
        if (!isAuthenticated) return;

        // Pengecualian: Jangan aktifkan auto-logout jika siswa sedang dalam ujian
        if (pathname.startsWith('/siswa/cbt/')) {
            return;
        }

        let timeoutId;
        const TIMEOUT_DURATION = 60 * 60 * 1000; // 60 menit dalam milidetik

        const handleIdle = () => {
            onLogout('timeout');
        };

        const resetTimer = () => {
            if (timeoutId) clearTimeout(timeoutId);
            timeoutId = setTimeout(handleIdle, TIMEOUT_DURATION);
        };

        // Mulai timer pertama kali
        resetTimer();

        // Daftar event yang dianggap sebagai aktivitas pengguna
        const events = ['mousemove', 'keydown', 'mousedown', 'touchstart', 'scroll'];
        
        let isThrottled = false;
        const throttleReset = () => {
            if (!isThrottled) {
                resetTimer();
                isThrottled = true;
                setTimeout(() => (isThrottled = false), 1000); // Throttling 1 detik agar tidak terlalu sering mereset
            }
        };

        // Pasang event listener ke window
        events.forEach(event => window.addEventListener(event, throttleReset));

        // Bersihkan saat unmount atau saat dependensi berubah
        return () => {
            if (timeoutId) clearTimeout(timeoutId);
            events.forEach(event => window.removeEventListener(event, throttleReset));
        };
    }, [isAuthenticated, pathname]);

    const page = useMemo(() => {
        const adminRouteMap = {
            '/admin/dashboard': 'dashboard',
            '/admin/pengguna': 'pengguna',
            '/admin/tahun-ajaran': 'tahun-ajaran',
            '/admin/kelas': 'kelas',
            '/admin/mata-pelajaran': 'mata-pelajaran',
            '/admin/kelas-siswa': 'kelas-siswa',
            '/admin/penugasan-pembelajaran': 'penugasan-pembelajaran',
            '/admin/pemetaan-akademik': 'pemetaan-akademik',
        };

        if (pathname === '/admin/pemetaan-akademik') {
            return <AdminAcademicMappingPage session={session} onLogout={onLogout} />;
        }
        if (pathname === '/admin/dashboard') {
            return <AdminDashboard session={session} onLogout={onLogout} />;
        }
        if (pathname === '/admin/pengguna') {
            return <AdminPenggunaPage session={session} onLogout={onLogout} mode="pengguna" />;
        }
        if (pathname === '/admin/tahun-ajaran') {
            return <AdminTahunAjaranPage session={session} onLogout={onLogout} />;
        }
        if (pathname === '/admin/kelas') {
            return <AdminKelasPage session={session} onLogout={onLogout} />;
        }
        if (pathname === '/admin/mata-pelajaran') {
            return <AdminMataPelajaranPage session={session} onLogout={onLogout} />;
        }
        if (pathname === '/admin/kelas-siswa') {
            return <AdminPenempatanSiswaPage session={session} onLogout={onLogout} />;
        }
        if (pathname === '/admin/penugasan-pembelajaran') {
            return <AdminPenugasanGuruPage session={session} onLogout={onLogout} />;
        }

        if (pathname === '/admin/bank-soal') {
            return <AdminBankSoalPage session={session} onLogout={onLogout} />;
        }

        if (pathname === '/admin/backup') {
            return <AdminBackupPage session={session} onLogout={onLogout} />;
        }

        if (pathname === '/guru/dashboard') {
            return <GuruDashboard session={session} onLogout={onLogout} />;
        }

        if (pathname === '/guru/jadwal-cbt') {
            return <GuruJadwalCbtPage session={session} onLogout={onLogout} />;
        }

        if (pathname === '/guru/bank-soal') {
            return <GuruBankSoalPage session={session} onLogout={onLogout} />;
        }

        if (pathname === '/guru/berita-acara') {
            return <GuruBeritaAcaraPage session={session} onLogout={onLogout} />;
        }

        if (pathname === '/guru/analitik') {
            return <GuruAnalitikPage session={session} onLogout={onLogout} />;
        }

        if (pathname === '/guru/siswa') return <GuruSiswaPage session={session} onLogout={onLogout} />;

        if (pathname === '/guru/profil') {
            return <GuruProfilePage session={session} onLogout={onLogout} />;
        }

        if (pathname === '/guru/arsip-diagnostik') {
            return <GuruArsipDiagnostikPage session={session} onLogout={onLogout} />;
        }

        if (pathname.startsWith('/guru/laporan-diagnostik/')) {
            const idAnalisis = pathname.split('/')[3];
            return <GuruLaporanDiagnostikPage session={session} onLogout={onLogout} idAnalisis={idAnalisis} />;
        }

        if (pathname === '/siswa/dashboard') return <SiswaDashboard session={session} onLogout={onLogout} />;

        if (pathname === '/siswa/profil') {
            return <SiswaProfilePage session={session} onLogout={onLogout} />;
        }

        if (pathname === '/siswa/sesi-aktif') {
            return <SiswaSessionsPage session={session} onLogout={onLogout} />;
        }


        if (pathname === '/siswa/riwayat-pembelajaran') {
            return <SiswaLearningHistoryPage session={session} onLogout={onLogout} />;
        }

        if (pathname === '/siswa/apresiasi') {
            return <SiswaAppreciationPage session={session} onLogout={onLogout} />;
        }

        if (pathname === '/siswa/riwayat-cbt') {
            return <SiswaCbtHistoryPage session={session} onLogout={onLogout} />;
        }

        if (pathname.startsWith('/siswa/cbt/')) {
            const idSesi = pathname.split('/')[3];
            return <SiswaCbtPage session={session} onLogout={onLogout} idSesi={idSesi} />;
        }

        return <LoginPage session={session} onLogin={onLogin} />;
    }, [onLogout, pathname, session]);

    return page;
}

createRoot(document.getElementById('app')).render(<App />);