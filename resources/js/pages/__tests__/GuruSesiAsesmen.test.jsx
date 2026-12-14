import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import GuruBankSoalPage from '../GuruBankSoalPage';
import GuruJadwalCbtPage from '../GuruJadwalCbtPage';
import { apiFetch } from '../../lib/api';

const mockReloadWorkspace = vi.fn();

const mockWorkspaceState = {
    summary: { cards: { total_bank_soal: 1, ujian_aktif: 0 } },
    workspace: {
        kelas_options: [{ id_kelas: 1, nama_kelas: 'Kelas 10A' }],
        mapel_options: [{ id_mapel: 1, nama_mapel: 'Matematika', nama_lengkap: 'Matematika (X)' }],
        bank_soal: [
            {
                id_soal: 1,
                id_mapel: 1,
                isi_soal: 'Berapa 1+1?',
                topik_materi: 'Aritmatika Dasar',
                level_kognitif: 'C1',
                jenis_soal: 'pilihan_ganda_kompleks',
                kunci_jawaban: '["2","Dua"]',
                opsi_jawaban: ['2', 'Dua', '3', '4'],
                mata_pelajaran: { nama_mapel: 'Matematika', nama_lengkap: 'Matematika (X)' },
            },
        ],
        teaching_assignments: [{ id_kelas: 1, id_mapel: 1 }],
    },
    sesiAsesmenHistory: [
        {
            id_sesi: 1,
            id_kelas: 1,
            id_mapel: 1,
            tipe_soal: 'Ujian Tengah Semester',
            kelas: { nama_kelas: 'Kelas 10A' },
            mata_pelajaran: { nama_mapel: 'Matematika', nama_lengkap: 'Matematika (X)' },
            jenis_asesmen: 'ujian',
            waktu_mulai: '2026-06-10T08:00:00Z',
            waktu_selesai: '2026-06-10T10:00:00Z',
            durasi_menit: 60,
            boleh_ulang: false,
            can_manage: true,
            is_wali_readonly: false,
            detail_sesi_soal: [{ id_detail: 1 }],
        },
        {
            id_sesi: 2,
            id_kelas: 1,
            id_mapel: 2,
            tipe_soal: 'Quiz Biologi',
            kelas: { nama_kelas: 'Kelas 10A' },
            mata_pelajaran: { nama_mapel: 'Biologi', nama_lengkap: 'Biologi (X)' },
            jenis_asesmen: 'ujian',
            waktu_mulai: '2026-06-12T08:00:00Z',
            waktu_selesai: '2026-06-12T10:00:00Z',
            durasi_menit: 45,
            boleh_ulang: true,
            can_manage: false,
            is_wali_readonly: true,
            detail_sesi_soal: [{ id_detail: 2 }],
        },
    ],
    loading: false,
    reloadWorkspace: mockReloadWorkspace,
};

vi.mock('../../hooks/useGuruWorkspace', () => ({
    default: () => mockWorkspaceState,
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
    apiBase: (p) => `http://localhost${p}`,
    getMediaUrl: (u) => u,
}));

const mockSession = {
    token: 'mock-token',
    user: { id_pengguna: 99, nama_lengkap: 'Guru Pengampu', role: 'guru' },
};

describe('Guru Bank Soal & Jadwal CBT Pages', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        apiFetch.mockImplementation(async (url) => {
            if (String(url).includes('bank-soal-shared')) {
                return [
                    {
                        id_soal: 1,
                        id_mapel: 1,
                        isi_soal: 'Soal dari Guru',
                        topik_materi: 'Aljabar',
                        level_kognitif: 'C2',
                        jenis_soal: 'pilihan_ganda',
                        created_by: 99,
                        pembuat: { role: 'guru' },
                        mata_pelajaran: { nama_mapel: 'Matematika', nama_lengkap: 'Matematika (X)' },
                    },
                    {
                        id_soal: 2,
                        id_mapel: 1,
                        isi_soal: 'Soal dari Admin',
                        topik_materi: 'Geometri',
                        level_kognitif: 'C3',
                        jenis_soal: 'esai',
                        created_by: 1,
                        pembuat: { role: 'admin' },
                        mata_pelajaran: { nama_mapel: 'Matematika', nama_lengkap: 'Matematika (X)' },
                    },
                ];
            }
            return {};
        });
    });

    it('renders bank soal table with grouped subject, formatted jenis soal, and kompleks answer key', () => {
        render(<GuruBankSoalPage session={mockSession} onLogout={() => {}} />);

        expect(screen.getByRole('heading', { name: 'Matematika (X)' })).toBeInTheDocument();
        expect(screen.getByText('Berapa 1+1?')).toBeInTheDocument();
        expect(screen.getByRole('cell', { name: /pilihan ganda kompleks/i })).toBeInTheDocument();
        expect(screen.getByText('2, Dua')).toBeInTheDocument();
    });

    it('shows edit and delete action buttons for bank soal items', () => {
        render(<GuruBankSoalPage session={mockSession} onLogout={() => {}} />);

        expect(screen.getByTitle('Edit')).toBeInTheDocument();
        expect(screen.getByTitle('Hapus')).toBeInTheDocument();
    });

    it('opens jadwal CBT modal and fetches shared bank soal with owner badges', async () => {
        render(<GuruJadwalCbtPage session={mockSession} onLogout={() => {}} />);

        expect(screen.getByText('Daftar Jadwal CBT')).toBeInTheDocument();

        const btnModal = screen.getAllByRole('button', { name: /\+ Buat Jadwal CBT/i })[0];
        await userEvent.click(btnModal);

        expect(screen.getByText('Buat Jadwal Asesmen (CBT)')).toBeInTheDocument();

        const mapelSelect = screen.getByRole('combobox', { name: /Mata Pelajaran/i });
        await userEvent.selectOptions(mapelSelect, '1');

        await waitFor(() => {
            expect(apiFetch).toHaveBeenCalledWith('/api/guru/bank-soal-shared/1', mockSession);
            expect(screen.getByText('Soal dari Guru')).toBeInTheDocument();
            expect(screen.getByText('Soal dari Admin')).toBeInTheDocument();
            expect(screen.getByText('Soal Anda')).toBeInTheDocument();
            expect(screen.getByText('Soal Admin')).toBeInTheDocument();
        });
    });

    it('shows full actions for managed jadwal CBT and read-only badge for Wali Kelas session', () => {
        render(<GuruJadwalCbtPage session={mockSession} onLogout={() => {}} />);

        // Managed session (id_sesi 1) shows Detail, Edit, Hapus
        expect(screen.getByTitle('Detail')).toBeInTheDocument();
        expect(screen.getByTitle('Edit')).toBeInTheDocument();
        expect(screen.getByTitle('Hapus')).toBeInTheDocument();

        // Wali Kelas read-only session (id_sesi 2) shows monitoring badge & monitor detail button only
        expect(screen.getByText(/Mode Pantau \(Wali Kelas\)/i)).toBeInTheDocument();
        expect(screen.getByTitle('Pantau Detail (Mode Wali Kelas)')).toBeInTheDocument();
        expect(screen.getAllByTitle('Edit')).toHaveLength(1);
        expect(screen.getAllByTitle('Hapus')).toHaveLength(1);
    });
});
