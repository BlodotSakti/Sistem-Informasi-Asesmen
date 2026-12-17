import React from 'react';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import AdminMataPelajaranPage from '../AdminMataPelajaranPage';
import { apiFetch } from '../../lib/api';

const mockReloadWorkspace = vi.fn();

const mockAdminWorkspace = {
    masterData: {
        mata_pelajaran: [
            { id_mapel: 1, nama_mapel: 'Matematika', tingkat: 'X', nama_lengkap: 'Matematika (X)' },
            { id_mapel: 2, nama_mapel: 'Informatika', tingkat: 'XI', nama_lengkap: 'Informatika (XI)' },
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

describe('AdminMataPelajaranPage', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        apiFetch.mockResolvedValue({ message: 'OK' });
    });

    it('renders custom Tingkat FormSelect dropdown, validates input, and submits new mapel', async () => {
        render(<AdminMataPelajaranPage session={mockSession} onLogout={() => {}} />);

        // Input nama mapel
        fireEvent.change(screen.getByPlaceholderText(/Contoh: Matematika atau Informatika/i), {
            target: { value: 'Fisika' },
        });

        // Pilih Tingkat via custom FormSelect
        const tingkatSelect = screen.getByRole('combobox', { name: /Tingkat/i });
        await userEvent.click(tingkatSelect);
        expect(screen.getByText(/Mata pelajaran untuk siswa tingkat XII/i)).toBeInTheDocument();
        await userEvent.click(screen.getByRole('option', { name: /Kelas XII/i }));
        expect(tingkatSelect).toHaveTextContent('Kelas XII');

        // Submit form
        await userEvent.click(screen.getByRole('button', { name: /Simpan Mapel/i }));

        await waitFor(() => {
            expect(apiFetch).toHaveBeenCalledWith(
                '/api/admin/mata-pelajaran',
                mockSession,
                expect.objectContaining({
                    method: 'POST',
                    body: JSON.stringify({ nama_mapel: 'Fisika', tingkat: 'XII' }),
                })
            );
        });
    });
});
