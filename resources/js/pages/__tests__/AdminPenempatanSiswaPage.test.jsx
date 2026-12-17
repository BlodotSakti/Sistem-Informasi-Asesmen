import React from 'react';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import AdminPenempatanSiswaPage from '../AdminPenempatanSiswaPage';
import { apiFetch } from '../../lib/api';

const mockReloadWorkspace = vi.fn();

const mockAdminWorkspace = {
    masterData: {
        kelas: [
            { id_kelas: 1, nama_kelas: 'XI 4 Kartini', tahun_ajaran: '2026/2027 - Semester Ganjil' },
            { id_kelas: 2, nama_kelas: 'XII IPA 1', tahun_ajaran: '2025/2026 - Semester Genap' },
        ],
        siswa_options: [
            { id_siswa: 30, nama_lengkap: 'Aditya Pratama', nisn: '0012345679' },
            { id_siswa: 31, nama_lengkap: 'Rani Putri', nisn: '0012345680' },
        ],
        tahun_ajaran: [
            { id_tahun_ajaran: 1, periode_label: '2026/2027 - Semester Ganjil' },
            { id_tahun_ajaran: 2, periode_label: '2025/2026 - Semester Genap' },
        ],
        kelas_siswa: [
            {
                id_kelas_siswa: 500,
                id_kelas: 1,
                id_siswa: 30,
                tahun_ajaran: '2026/2027 - Semester Ganjil',
                is_aktif: true,
                tanggal_masuk: '2026-07-10',
                tanggal_keluar: null,
                kelas: { nama_kelas: 'XI 4 Kartini' },
                siswa: { nama_lengkap: 'Aditya Pratama', nisn: '0012345679' },
            },
        ],
    },
    loading: false,
    reloadWorkspace: mockReloadWorkspace,
};

vi.mock('../../hooks/useAdminWorkspace', () => ({
    default: () => mockAdminWorkspace,
}));

vi.mock('../../components/layout/DashboardLayout', () => ({
    default: ({ children, title }) => (
        <div data-testid="layout">
            <h1>{title}</h1>
            {children}
        </div>
    ),
}));

vi.mock('../../lib/api', () => ({
    apiFetch: vi.fn(),
}));

const mockSession = {
    token: 'tok-admin',
    user: { id_pengguna: 1, nama_lengkap: 'Admin Sekolah', role: 'admin' },
};

describe('AdminPenempatanSiswaPage', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        apiFetch.mockResolvedValue({ message: 'OK' });
    });

    it('renders custom FormSelect dropdowns, Excel import guide, and submits relasi siswa-kelas', async () => {
        render(<AdminPenempatanSiswaPage session={mockSession} onLogout={() => {}} />);

        // Pastikan panduan tata cara import Excel tampil lengkap
        expect(screen.getByText(/Tata Cara & Ketentuan Import Excel Penempatan Siswa/i)).toBeInTheDocument();
        expect(screen.getByText('Contoh Format Isi File Excel:')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /Unduh Template XLSX/i })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /Unduh Template CSV/i })).toBeInTheDocument();

        // Ganti Kelas -> otomatis sinkron Tahun Ajaran
        const kelasSelect = screen.getByRole('combobox', { name: /Kelas/i });
        await userEvent.click(kelasSelect);
        await userEvent.click(screen.getByRole('option', { name: /XII IPA 1/i }));
        expect(kelasSelect).toHaveTextContent('XII IPA 1');

        const tahunSelect = screen.getByRole('combobox', { name: /Tahun Ajaran/i });
        expect(tahunSelect).toHaveTextContent('2025/2026 - Semester Genap');

        // Pilih Siswa via FormSelect
        const siswaSelect = screen.getByRole('combobox', { name: /^Siswa/i });
        await userEvent.click(siswaSelect);
        await userEvent.click(screen.getByRole('option', { name: /Rani Putri/i }));

        // Isi tanggal masuk
        fireEvent.change(screen.getByLabelText(/Tanggal Masuk/i), { target: { value: '2026-07-10' } });

        // Ubah status relasi aktif ke Riwayat (false)
        const statusSwitch = screen.getByRole('switch', { name: /Status relasi aktif/i });
        expect(statusSwitch).toHaveAttribute('aria-checked', 'true');
        await userEvent.click(statusSwitch);
        expect(statusSwitch).toHaveAttribute('aria-checked', 'false');

        // Submit form
        await userEvent.click(screen.getByRole('button', { name: /Simpan Relasi/i }));

        await waitFor(() => {
            expect(apiFetch).toHaveBeenCalledWith(
                '/api/admin/kelas-siswa',
                mockSession,
                expect.objectContaining({
                    method: 'POST',
                })
            );
            const payload = JSON.parse(apiFetch.mock.calls[0][2].body);
            expect(payload).toEqual({
                id_kelas: 2,
                id_siswa: 31,
                tahun_ajaran: '2025/2026 - Semester Genap',
                is_aktif: false,
                tanggal_masuk: '2026-07-10',
                tanggal_keluar: '',
            });
        });
    });
});
