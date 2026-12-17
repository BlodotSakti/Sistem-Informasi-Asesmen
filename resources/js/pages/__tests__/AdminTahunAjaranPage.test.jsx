import React from 'react';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import AdminTahunAjaranPage from '../AdminTahunAjaranPage';
import { apiFetch } from '../../lib/api';

const mockReloadWorkspace = vi.fn();

const mockAdminWorkspace = {
    masterData: {
        tahun_ajaran: [
            {
                id_tahun_ajaran: 1,
                nama_tahun_ajaran: '2025/2026',
                semester: 'genap',
                tanggal_mulai: '2026-01-09',
                tanggal_selesai: '2026-06-17',
                is_aktif: false,
                keterangan: 'Periode genap 2025/2026',
                periode_label: '2025/2026 - Semester Genap',
            },
            {
                id_tahun_ajaran: 2,
                nama_tahun_ajaran: '2026/2027',
                semester: 'ganjil',
                tanggal_mulai: '2026-07-13',
                tanggal_selesai: '2026-12-18',
                is_aktif: true,
                keterangan: 'Periode aktif ganjil',
                periode_label: '2026/2027 - Semester Ganjil',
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

describe('AdminTahunAjaranPage', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        apiFetch.mockResolvedValue({ message: 'OK' });
    });

    it('renders custom Semester FormSelect dropdown, active toggle, and submits new tahun ajaran', async () => {
        render(<AdminTahunAjaranPage session={mockSession} onLogout={() => {}} />);

        // Isi nama tahun ajaran & tanggal
        fireEvent.change(screen.getByPlaceholderText(/Contoh: 2026\/2027/i), {
            target: { value: '2027/2028' },
        });
        fireEvent.change(screen.getByLabelText(/Tanggal Mulai/i), {
            target: { value: '2028-01-10' },
        });
        fireEvent.change(screen.getByLabelText(/Tanggal Selesai/i), {
            target: { value: '2028-06-20' },
        });
        fireEvent.change(screen.getByPlaceholderText(/Contoh: Periode aktif semester ganjil/i), {
            target: { value: 'Periode genap baru' },
        });

        // Pilih Semester Genap via FormSelect
        const semesterSelect = screen.getByRole('combobox', { name: /Semester/i });
        await userEvent.click(semesterSelect);
        expect(screen.getByText(/Periode semester kedua tahun ajaran/i)).toBeInTheDocument();
        await userEvent.click(screen.getByRole('option', { name: /Semester Genap/i }));
        expect(semesterSelect).toHaveTextContent('Semester Genap');

        // Ubah toggle Jadikan periode aktif menjadi nonaktif
        const activeSwitch = screen.getByRole('switch', { name: /Jadikan periode aktif/i });
        expect(activeSwitch).toHaveAttribute('aria-checked', 'true');
        await userEvent.click(activeSwitch);
        expect(activeSwitch).toHaveAttribute('aria-checked', 'false');

        // Submit form
        await userEvent.click(screen.getByRole('button', { name: /Simpan Tahun Ajaran/i }));

        await waitFor(() => {
            expect(apiFetch).toHaveBeenCalledWith(
                '/api/admin/tahun-ajaran',
                mockSession,
                expect.objectContaining({
                    method: 'POST',
                    body: JSON.stringify({
                        nama_tahun_ajaran: '2027/2028',
                        semester: 'genap',
                        tanggal_mulai: '2028-01-10',
                        tanggal_selesai: '2028-06-20',
                        is_aktif: false,
                        keterangan: 'Periode genap baru',
                    }),
                })
            );
        });
    });
});
