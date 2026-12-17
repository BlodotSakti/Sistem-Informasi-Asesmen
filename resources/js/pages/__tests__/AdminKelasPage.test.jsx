import React from 'react';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import AdminKelasPage from '../AdminKelasPage';
import { apiFetch } from '../../lib/api';

const mockReloadWorkspace = vi.fn();

const mockAdminWorkspace = {
    masterData: {
        kelas: [
            {
                id_kelas: 1,
                id_guru_wali: 10,
                nama_kelas: 'XI 4 Kartini',
                tahun_ajaran: '2026/2027 - Semester Ganjil',
                guru_wali: { nama_lengkap: 'Dummy Guru' },
            },
        ],
        guru_options: [
            { id_guru: 10, nama_lengkap: 'Robert Lucas', nip: '198001012010011001' },
            { id_guru: 11, nama_lengkap: 'Siti Rahma', nip: '198505052012012003' },
        ],
        tahun_ajaran: [
            { id_tahun_ajaran: 1, periode_label: '2026/2027 - Semester Ganjil' },
            { id_tahun_ajaran: 2, periode_label: '2025/2026 - Semester Genap' },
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

describe('AdminKelasPage', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        apiFetch.mockResolvedValue({ message: 'OK' });
    });

    it('renders custom Guru Wali & Tahun Ajaran FormSelect dropdowns and submits new kelas', async () => {
        render(<AdminKelasPage session={mockSession} onLogout={() => {}} />);

        // Isi Nama Kelas
        fireEvent.change(screen.getByPlaceholderText(/Contoh: XI IPA 1/i), {
            target: { value: 'XII IPA 2' },
        });

        // Pilih Guru Wali via FormSelect
        const guruSelect = screen.getByRole('combobox', { name: /Guru Wali/i });
        await userEvent.click(guruSelect);
        expect(screen.getByText(/NIP: 198505052012012003/i)).toBeInTheDocument();
        await userEvent.click(screen.getByRole('option', { name: /Siti Rahma/i }));
        expect(guruSelect).toHaveTextContent('Siti Rahma');

        // Pilih Tahun Ajaran via FormSelect
        const tahunSelect = screen.getByRole('combobox', { name: /Tahun Ajaran/i });
        await userEvent.click(tahunSelect);
        await userEvent.click(screen.getByRole('option', { name: /2025\/2026 - Semester Genap/i }));
        expect(tahunSelect).toHaveTextContent('2025/2026 - Semester Genap');

        // Submit form
        await userEvent.click(screen.getByRole('button', { name: /Simpan Kelas/i }));

        await waitFor(() => {
            expect(apiFetch).toHaveBeenCalledWith(
                '/api/admin/kelas',
                mockSession,
                expect.objectContaining({
                    method: 'POST',
                    body: JSON.stringify({
                        id_guru_wali: '11',
                        nama_kelas: 'XII IPA 2',
                        tahun_ajaran: '2025/2026 - Semester Genap',
                    }),
                })
            );
        });
    });
});
