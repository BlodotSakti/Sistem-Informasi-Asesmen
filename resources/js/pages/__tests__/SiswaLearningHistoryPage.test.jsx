import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import SiswaLearningHistoryPage from '../SiswaLearningHistoryPage';

const mockSession = { token: 'mock-token', user: { nama_lengkap: 'Test Siswa', role: 'siswa' } };

const mockLearningHistory = {
    total_pertemuan: 3,
    summary_kehadiran: { hadir: 2, izin: 1, sakit: 0, alpa: 0 },
    tahun_ajaran_options: ['2026/2027', '2024/2025'],
    mata_pelajaran: [
        {
            id_mapel: 1,
            nama_mapel: 'Matematika',
            nama_lengkap: 'Matematika Wajib',
            total_pertemuan: 2,
            pertemuan_terakhir: '12/08/2026',
            topik_terakhir: 'Integral Lanjut',
            hadir: 1,
            izin: 1,
            sakit: 0,
            alpa: 0,
            catatan_pribadi: 0,
            apresiasi: 0,
        },
        {
            id_mapel: 2,
            nama_mapel: 'Biologi',
            nama_lengkap: 'Biologi Dasar',
            total_pertemuan: 1,
            pertemuan_terakhir: '10/08/2024',
            topik_terakhir: 'Struktur Sel',
            hadir: 1,
            izin: 0,
            sakit: 0,
            alpa: 0,
            catatan_pribadi: 0,
            apresiasi: 0,
        },
    ],
    data: [
        {
            id_berita_acara: 10,
            id_kelas: 12,
            nama_kelas: 'XII IPA 1',
            tahun_ajaran: '2026/2027',
            id_mapel: 1,
            nama_mapel: 'Matematika',
            nama_lengkap: 'Matematika Wajib',
            pertemuan_ke: 2,
            pertemuan_label: 'Pertemuan ke-2',
            tanggal: '12/08/2026',
            tanggal_raw: '2026-08-12',
            materi_bahasan: 'Integral Lanjut',
            evaluasi_kendala: '-',
            status_kehadiran: 'izin',
            catatan_pribadi: null,
            apresiasi: null,
        },
        {
            id_berita_acara: 11,
            id_kelas: 12,
            nama_kelas: 'XII IPA 1',
            tahun_ajaran: '2026/2027',
            id_mapel: 1,
            nama_mapel: 'Matematika',
            nama_lengkap: 'Matematika Wajib',
            pertemuan_ke: 1,
            pertemuan_label: 'Pertemuan ke-1',
            tanggal: '05/08/2026',
            tanggal_raw: '2026-08-05',
            materi_bahasan: 'Turunan Fungsi',
            evaluasi_kendala: '-',
            status_kehadiran: 'hadir',
            catatan_pribadi: null,
            apresiasi: null,
        },
        {
            id_berita_acara: 12,
            id_kelas: 10,
            nama_kelas: 'X IPA 1',
            tahun_ajaran: '2024/2025',
            id_mapel: 2,
            nama_mapel: 'Biologi',
            nama_lengkap: 'Biologi Dasar',
            pertemuan_ke: 1,
            pertemuan_label: 'Pertemuan ke-1',
            tanggal: '10/08/2024',
            tanggal_raw: '2024-08-10',
            materi_bahasan: 'Struktur Sel',
            evaluasi_kendala: '-',
            status_kehadiran: 'hadir',
            catatan_pribadi: null,
            apresiasi: null,
        },
    ],
};

vi.mock('../../lib/api', () => ({
    apiFetch: vi.fn(() => Promise.resolve(mockLearningHistory)),
}));

vi.mock('../../components/layout/DashboardLayout', () => ({
    default: ({ children, title }) => <div data-testid="layout"><h1>{title}</h1>{children}</div>,
}));

vi.mock('../../components/ui/StatCard', () => ({
    default: ({ label, value }) => <div data-testid={`stat-${label}`}>{label}: {value}</div>,
}));

describe('SiswaLearningHistoryPage', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('filters learning history, summary cards, and subjects by Tahun Ajaran', async () => {
        render(<SiswaLearningHistoryPage session={mockSession} onLogout={() => {}} />);

        await waitFor(() => {
            expect(screen.getByText('Integral Lanjut')).toBeInTheDocument();
            expect(screen.getByText('Struktur Sel')).toBeInTheDocument();
        });

        expect(screen.getByTestId('stat-Total Pertemuan')).toHaveTextContent('Total Pertemuan: 3');
        expect(screen.getByTestId('stat-Hadir')).toHaveTextContent('Hadir: 2');
        expect(screen.getByTestId('stat-Izin/Sakit')).toHaveTextContent('Izin/Sakit: 1');

        // Select Tahun Ajaran 2024/2025
        fireEvent.click(screen.getByRole('button', { name: /Semua Tahun Ajaran/i }));
        fireEvent.click(screen.getByRole('button', { name: '2024/2025' }));

        expect(screen.queryByText('Integral Lanjut')).not.toBeInTheDocument();
        expect(screen.getByText('Struktur Sel')).toBeInTheDocument();
        expect(screen.getByTestId('stat-Total Pertemuan')).toHaveTextContent('Total Pertemuan: 1');
        expect(screen.getByTestId('stat-Hadir')).toHaveTextContent('Hadir: 1');
        expect(screen.getByTestId('stat-Izin/Sakit')).toHaveTextContent('Izin/Sakit: 0');
    });

    it('filters rows accurately when statusFilter changes', async () => {
        render(<SiswaLearningHistoryPage session={mockSession} onLogout={() => {}} />);

        await waitFor(() => {
            expect(screen.getByText('Integral Lanjut')).toBeInTheDocument();
            expect(screen.getByText('Turunan Fungsi')).toBeInTheDocument();
        });

        fireEvent.click(screen.getByRole('button', { name: /Semua Status/i }));
        fireEvent.click(screen.getByRole('button', { name: 'Izin' }));

        expect(screen.getByText('Integral Lanjut')).toBeInTheDocument();
        expect(screen.queryByText('Turunan Fungsi')).not.toBeInTheDocument();
        expect(screen.queryByText('Struktur Sel')).not.toBeInTheDocument();
    });
});
