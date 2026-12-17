import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import AdminPenugasanGuruPage from '../AdminPenugasanGuruPage';
import { apiFetch } from '../../lib/api';

const mockReloadWorkspace = vi.fn();

const mockAdminWorkspace = {
    masterData: {
        kelas: [
            { id_kelas: 1, nama_kelas: 'XI 4 Kartini', tahun_ajaran: '2026/2027 - Semester Ganjil' },
            { id_kelas: 2, nama_kelas: 'XII IPA 1', tahun_ajaran: '2025/2026 - Semester Genap' },
        ],
        mata_pelajaran: [
            { id_mapel: 10, nama_mapel: 'Informatika', nama_lengkap: 'Informatika (X)' },
            { id_mapel: 11, nama_mapel: 'Informatika', nama_lengkap: 'Informatika (XI)' },
        ],
        guru_options: [
            { id_guru: 20, nama_lengkap: 'Agus Setiawan', nip: '198001012010011009' },
            { id_guru: 21, nama_lengkap: 'Andi Pratama', nip: '198502022012011002' },
        ],
        tahun_ajaran: [
            { id_tahun_ajaran: 1, periode_label: '2026/2027 - Semester Ganjil' },
            { id_tahun_ajaran: 2, periode_label: '2025/2026 - Semester Genap' },
        ],
        penugasan_pembelajaran: [
            {
                id_penugasan_pembelajaran: 100,
                id_kelas: 1,
                id_mapel: 10,
                id_guru: 20,
                tahun_ajaran: '2026/2027 - Semester Ganjil',
                is_aktif: true,
                kelas: { nama_kelas: 'XI 4 Kartini' },
                mata_pelajaran: { nama_mapel: 'Informatika', nama_lengkap: 'Informatika (X)' },
                guru: { nama_lengkap: 'Agus Setiawan' },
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

describe('AdminPenugasanGuruPage', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        apiFetch.mockResolvedValue({ message: 'OK' });
    });

    it('renders custom FormSelect dropdowns, Excel import guide, and submits penugasan', async () => {
        render(<AdminPenugasanGuruPage session={mockSession} onLogout={() => {}} />);

        // Pastikan panduan tata cara import Excel tampil lengkap
        expect(screen.getByText(/Tata Cara & Ketentuan Import Excel Penugasan Guru/i)).toBeInTheDocument();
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

        // Pilih Mata Pelajaran & Guru Pengampu lewat FormSelect
        const mapelSelect = screen.getByRole('combobox', { name: /Mata Pelajaran/i });
        await userEvent.click(mapelSelect);
        await userEvent.click(screen.getByRole('option', { name: /Informatika \(XI\)/i }));

        const guruSelect = screen.getByRole('combobox', { name: /Guru Pengampu/i });
        await userEvent.click(guruSelect);
        await userEvent.click(screen.getByRole('option', { name: /Andi Pratama/i }));

        // Ubah toggle status penugasan aktif menjadi nonaktif
        const statusSwitch = screen.getByRole('switch', { name: /Status penugasan aktif/i });
        expect(statusSwitch).toHaveAttribute('aria-checked', 'true');
        await userEvent.click(statusSwitch);
        expect(statusSwitch).toHaveAttribute('aria-checked', 'false');

        // Submit form
        await userEvent.click(screen.getByRole('button', { name: /Simpan Penugasan/i }));

        await waitFor(() => {
            expect(apiFetch).toHaveBeenCalledWith(
                '/api/admin/penugasan-pembelajaran',
                mockSession,
                expect.objectContaining({
                    method: 'POST',
                })
            );
            const payload = JSON.parse(apiFetch.mock.calls[0][2].body);
            expect(payload).toEqual({
                id_kelas: 2,
                id_mapel: 11,
                id_guru: 21,
                tahun_ajaran: '2025/2026 - Semester Genap',
                is_aktif: false,
            });
        });
    });
});
