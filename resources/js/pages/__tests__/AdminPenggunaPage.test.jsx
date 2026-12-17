import React from 'react';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import AdminPenggunaPage from '../AdminPenggunaPage';
import { apiFetch } from '../../lib/api';

vi.mock('../../hooks/useAdminWorkspace', () => ({
    default: () => ({ reloadWorkspace: vi.fn() }),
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

describe('AdminPenggunaPage', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        apiFetch.mockImplementation(async (url) => {
            if (String(url).startsWith('/api/admin/pengguna')) {
                return {
                    users: { data: [], current_page: 1, last_page: 1, total: 0, links: [] },
                    summary: { total: 10, active: 9 },
                };
            }
            return { message: 'OK' };
        });
    });

    it('renders custom Role FormSelect in Manual tab and full Excel import guide in Import tab', async () => {
        render(<AdminPenggunaPage session={mockSession} onLogout={() => {}} />);

        // 1. Tab Manual: ubah Role dari Guru ke Siswa via FormSelect -> input NISN tampil
        const roleSelect = screen.getByRole('combobox', { name: /^Role/i });
        await userEvent.click(roleSelect);
        expect(screen.getByText(/Mengerjakan ujian CBT & memantau hasil asesmen/i)).toBeInTheDocument();
        await userEvent.click(screen.getByRole('option', { name: /Siswa/i }));
        expect(roleSelect).toHaveTextContent('Siswa');
        expect(screen.getByPlaceholderText('1234567890')).toBeInTheDocument();

        // Isi data siswa dan submit
        fireEvent.change(screen.getByPlaceholderText('Nama lengkap pengguna'), {
            target: { value: 'Andi Darmawan' },
        });
        fireEvent.change(screen.getByPlaceholderText('1234567890'), {
            target: { value: '0012345678' },
        });
        fireEvent.change(screen.getByPlaceholderText('Minimal 8 karakter'), {
            target: { value: 'Rahasia123' },
        });

        await userEvent.click(screen.getByRole('button', { name: /Simpan Akun/i }));

        await waitFor(() => {
            expect(apiFetch).toHaveBeenCalledWith(
                '/api/admin/pengguna',
                mockSession,
                expect.objectContaining({
                    method: 'POST',
                })
            );
            const postCall = apiFetch.mock.calls.find((c) => c[2]?.method === 'POST');
            const body = JSON.parse(postCall[2].body);
            expect(body.role).toBe('siswa');
            expect(body.nama_lengkap).toBe('Andi Darmawan');
            expect(body.nisn).toBe('0012345678');
            expect(body.username).toBe('0012345678');
        });

        // 2. Pindah ke tab Import Excel -> cek panduan, tabel contoh, & Default Role FormSelect
        await userEvent.click(screen.getByRole('button', { name: /Import Excel/i }));
        expect(screen.getByText(/Tata Cara & Ketentuan Import Excel Akun Pengguna/i)).toBeInTheDocument();
        expect(screen.getByText('Contoh Format Isi File Excel:')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /Unduh Template XLSX/i })).toBeInTheDocument();

        const defaultRoleSelect = screen.getByRole('combobox', { name: /Default Role/i });
        await userEvent.click(defaultRoleSelect);
        await userEvent.click(screen.getByRole('option', { name: /Siswa/i }));
        expect(defaultRoleSelect).toHaveTextContent('Siswa');
    });
});
