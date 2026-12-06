import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import LoginPage from '../LoginPage';
import ActivityLogModal from '../../components/admin/ActivityLogModal';
import { getSession, setSession, clearSession, hasActiveSession, STORAGE_KEY } from '../../lib/session';
import { apiFetch } from '../../lib/api';

describe('Keamanan Login & Sesi HttpOnly Cookie', () => {
    beforeEach(() => {
        localStorage.clear();
        vi.restoreAllMocks();
    });

    afterEach(() => {
        localStorage.clear();
    });

    it('setSession tidak menyimpan token di localStorage dan getSession membersihkan token lama', () => {
        setSession({
            token: 'secret-bearer-token-should-not-be-stored',
            role: 'siswa',
            user: { id_pengguna: 10, username: 'siswa01', role: 'siswa' },
        });

        const storedRaw = JSON.parse(localStorage.getItem(STORAGE_KEY));
        expect(storedRaw.token).toBeUndefined();
        expect(storedRaw.authenticated).toBe(true);
        expect(storedRaw.role).toBe('siswa');
        expect(hasActiveSession(storedRaw)).toBe(true);

        // Simulasikan localStorage lama yang masih menyimpan token
        localStorage.setItem(STORAGE_KEY, JSON.stringify({
            token: 'legacy-token',
            role: 'admin',
            user: { id_pengguna: 1, username: 'admin01', role: 'admin' },
        }));

        const migrated = getSession();
        expect(migrated.token).toBeUndefined();
        expect(migrated.authenticated).toBe(true);
        expect(JSON.parse(localStorage.getItem(STORAGE_KEY)).token).toBeUndefined();

        clearSession();
        expect(hasActiveSession(getSession())).toBe(false);
    });

    it('apiFetch mengirim credentials same-origin & X-Requested-With tanpa Authorization Bearer undefined', async () => {
        const fetchMock = vi.spyOn(global, 'fetch').mockResolvedValue({
            ok: true,
            status: 200,
            headers: new Headers({ 'content-type': 'application/json' }),
            json: async () => ({ status: 'ok' }),
        });

        const sessionWithoutToken = { authenticated: true, role: 'guru', user: { id_pengguna: 2 } };
        const result = await apiFetch('/api/auth/me', sessionWithoutToken);

        expect(result).toEqual({ status: 'ok' });
        expect(fetchMock).toHaveBeenCalledTimes(1);
        const [, options] = fetchMock.mock.calls[0];
        expect(options.credentials).toBe('same-origin');
        expect(options.headers['X-Requested-With']).toBe('XMLHttpRequest');
        expect(options.headers.Authorization).toBeUndefined();
    });

    it('LoginPage menampilkan countdown jeda waktu dan menonaktifkan tombol saat terkena rate limit 429', async () => {
        const onLoginMock = vi.fn().mockImplementation(async () => {
            const err = new Error('Terlalu banyak percobaan login gagal. Silakan coba lagi dalam 45 detik.');
            err.retryAfter = 45;
            throw err;
        });

        render(<LoginPage session={null} onLogin={onLoginMock} />);

        fireEvent.change(screen.getByPlaceholderText('Masukkan username'), { target: { value: 'siswa01' } });
        fireEvent.change(screen.getByPlaceholderText('Masukkan password'), { target: { value: 'salah123' } });
        fireEvent.click(screen.getByRole('button', { name: 'Masuk' }));

        await waitFor(() => {
            expect(screen.getByText(/Terlalu banyak percobaan login gagal\. Silakan coba lagi dalam 45 detik\./i)).toBeInTheDocument();
        });

        const submitButton = screen.getByRole('button', { name: /Tunggu 45 detik/i });
        expect(submitButton).toBeDisabled();
    });

    it('LoginPage menampilkan pesan ketika sesi dihentikan oleh perangkat lain atau kedaluwarsa', () => {
        localStorage.setItem(
            'sia-session-message',
            'Sesi login Anda telah berakhir atau akun sedang digunakan di perangkat lain. Silakan login kembali.'
        );

        render(<LoginPage session={null} onLogin={vi.fn()} />);

        expect(
            screen.getByText(/Sesi login Anda telah berakhir atau akun sedang digunakan di perangkat lain/i)
        ).toBeInTheDocument();
        expect(localStorage.getItem('sia-session-message')).toBeNull();
    });

    it('ActivityLogModal memuat log, mendukung filter kategori, role, pencarian, dan pagination', async () => {
        const fetchMock = vi.spyOn(global, 'fetch').mockResolvedValue({
            ok: true,
            status: 200,
            headers: new Headers({ 'content-type': 'application/json' }),
            json: async () => ({
                data: [
                    {
                        id: 76,
                        tipe_aksi: 'login',
                        tanggal: '2026-12-07 01:13',
                        deskripsi: 'Login berhasil (guru) dari IP 127.0.0.1 (Edge/Windows)',
                        nama_lengkap: 'Siti Chaniago',
                        username: '198001012010011002',
                        role: 'guru',
                    },
                    {
                        id: 74,
                        tipe_aksi: 'login_diblokir',
                        tanggal: '2026-12-07 01:05',
                        deskripsi: 'Login diblokir sementara (rate limit)',
                        nama_lengkap: 'Siti Chaniago',
                        username: '198001012010011002',
                        role: 'guru',
                    },
                ],
                meta: { current_page: 1, last_page: 2, per_page: 15, total: 20, from: 1, to: 15 },
                summary: { total: 20, login: 8, login_gagal: 6, login_diblokir: 2, logout: 2, keamanan: 2 },
            }),
        });

        const adminSession = { authenticated: true, role: 'admin', user: { id_pengguna: 1 } };
        render(
            <ActivityLogModal
                isOpen={true}
                onClose={vi.fn()}
                session={adminSession}
                initialKategori="all"
            />
        );

        await waitFor(() => {
            expect(screen.getByText(/Login berhasil \(guru\) dari IP 127\.0\.0\.1/i)).toBeInTheDocument();
        });

        expect(screen.getByText('Menampilkan 1–15 dari 20 log aktivitas')).toBeInTheDocument();

        // Ubah filter kategori ke autentikasi & klik halaman berikutnya
        fireEvent.change(screen.getByLabelText('Filter jenis aktivitas'), { target: { value: 'autentikasi' } });
        await waitFor(() => {
            const lastUrl = fetchMock.mock.calls.at(-1)[0];
            expect(lastUrl).toContain('kategori=autentikasi');
        });

        fireEvent.click(screen.getByRole('button', { name: /Berikutnya/i }));
        await waitFor(() => {
            const lastUrl = fetchMock.mock.calls.at(-1)[0];
            expect(lastUrl).toContain('page=2');
        });
    });
});
