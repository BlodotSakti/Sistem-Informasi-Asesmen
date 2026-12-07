import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import GuruAnalitikPage from '../GuruAnalitikPage';
import { apiFetch } from '../../lib/api';

const mockSession = { token: 'mock-token', user: { nama_lengkap: 'Guru XII', role: 'guru' } };

const mockWorkspace = {
    kelas_options: [
        { id_kelas: 12, nama_kelas: 'XII IPA 1', tahun_ajaran: '2026/2027', is_wali_kelas: true },
    ],
    students_by_class: {
        12: [
            { id_siswa: 99, nama_lengkap: 'Budi Longitudinal', nisn: '0061234567' },
        ],
    },
    teaching_assignments: [
        {
            id_penugasan_pembelajaran: 5,
            id_kelas: 12,
            nilai_kkm: 75,
            mataPelajaran: { nama_mapel: 'Matematika' },
        },
    ],
};

const mockAnalyticsKelas = {
    scope: 'kelas',
    tren_nilai: [
        { point_key: 'analisis_3', name: '10/10/26 - Matematika', value: 91, full_name: 'Ujian', tipe_soal: 'UAS', nama_kelas: 'XII IPA 1', tahun_ajaran: '2026/2027', nama_mapel: 'Matematika', tanggal: '10/10/26' },
    ],
    riwayat_kelas_siswa: [
        { id_kelas: 10, nama_kelas: 'X IPA 1', tahun_ajaran: '2024/2025', is_aktif: false },
        { id_kelas: 11, nama_kelas: 'XI IPA 1', tahun_ajaran: '2025/2026', is_aktif: false },
        { id_kelas: 12, nama_kelas: 'XII IPA 1', tahun_ajaran: '2026/2027', is_aktif: true },
    ],
    diagnostik_siswa: null,
    ketuntasan: [{ name: 'Matematika', Tuntas: 1, Remedial: 0, 'Belum Mengerjakan': 0, KKM: 75 }],
};

const mockAnalyticsSemua = {
    scope: 'semua',
    tren_nilai: [
        { point_key: 'analisis_1', name: '[X IPA 1] 10/10/24 - Matematika', value: 70, full_name: 'Ujian', tipe_soal: 'UH', nama_kelas: 'X IPA 1', tahun_ajaran: '2024/2025', nama_mapel: 'Matematika', tanggal: '10/10/24' },
        { point_key: 'analisis_2', name: '[XI IPA 1] 10/10/25 - Matematika', value: 82, full_name: 'Ujian', tipe_soal: 'UTS', nama_kelas: 'XI IPA 1', tahun_ajaran: '2025/2026', nama_mapel: 'Matematika', tanggal: '10/10/25' },
        { point_key: 'analisis_3', name: '[XII IPA 1] 10/10/26 - Matematika', value: 91, full_name: 'Ujian', tipe_soal: 'UAS', nama_kelas: 'XII IPA 1', tahun_ajaran: '2026/2027', nama_mapel: 'Matematika', tanggal: '10/10/26' },
    ],
    riwayat_kelas_siswa: mockAnalyticsKelas.riwayat_kelas_siswa,
    diagnostik_siswa: [
        {
            id_analisis: 101,
            id_siswa: 99,
            skor_total: 70,
            narasi_kelemahan: 'Kelemahan di trigonometri kelas X.',
            tanggal_generate: '2024-10-10T09:05:00Z',
            siswa: { nama_lengkap: 'Budi Longitudinal' },
            sesi_asesmen: {
                id_kelas: 10,
                kelas: { nama_kelas: 'X IPA 1' },
                mata_pelajaran: { nama_mapel: 'Matematika' },
            },
        },
    ],
    ketuntasan: mockAnalyticsKelas.ketuntasan,
};

vi.mock('../../hooks/useGuruWorkspace', () => ({
    default: () => ({
        workspace: mockWorkspace,
        diagnostics: { data: [] },
        loading: false,
        error: '',
    }),
}));

vi.mock('../../lib/api', () => ({
    apiFetch: vi.fn((url) => {
        if (url.includes('scope=semua')) {
            return Promise.resolve(mockAnalyticsSemua);
        }
        return Promise.resolve(mockAnalyticsKelas);
    }),
}));

vi.mock('../../components/layout/DashboardLayout', () => ({
    default: ({ children, title }) => <div data-testid="layout"><h1>{title}</h1>{children}</div>,
}));

vi.mock('recharts', () => ({
    ResponsiveContainer: ({ children }) => <div data-testid="responsive-chart">{children}</div>,
    AreaChart: ({ data }) => (
        <div data-testid="tren-chart" data-count={data?.length || 0} data-keys={data?.map(d => d.pointKey).join(',')}>
            {data?.map(d => d.name).join('|')}
        </div>
    ),
    BarChart: ({ data }) => <div data-testid="bar-chart" data-count={data?.length || 0} />,
    Area: () => null,
    Bar: () => null,
    XAxis: () => null,
    YAxis: () => null,
    CartesianGrid: () => null,
    Tooltip: () => null,
    Legend: () => null,
}));

describe('GuruAnalitikPage', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('switches individual trend scope to Semua Kelas / Riwayat X-XII and shows class timeline, summary stats, & historical diagnostics', async () => {
        render(<GuruAnalitikPage session={mockSession} onLogout={() => {}} />);

        // Select Kelas XII IPA 1
        fireEvent.click(screen.getByRole('button', { name: /-- Pilih Kelas --/i }));
        fireEvent.click(screen.getByRole('button', { name: 'XII IPA 1' }));

        // Select Siswa Budi Longitudinal
        fireEvent.click(screen.getByRole('button', { name: /-- Semua Siswa --/i }));
        fireEvent.click(screen.getByRole('button', { name: 'Budi Longitudinal' }));

        await waitFor(() => {
            expect(apiFetch).toHaveBeenCalledWith('/api/guru/analitik?id_kelas=12&id_siswa=99&scope=kelas', mockSession);
            expect(screen.getByTestId('tren-chart')).toHaveAttribute('data-count', '1');
        });

        // Verify class journey timeline is shown
        expect(screen.getByText('X IPA 1')).toBeInTheDocument();
        expect(screen.getByText('XI IPA 1')).toBeInTheDocument();

        // Click "Semua Kelas / Riwayat X–XII"
        fireEvent.click(screen.getByRole('button', { name: /Semua Kelas \/ Riwayat X–XII/i }));

        await waitFor(() => {
            expect(apiFetch).toHaveBeenCalledWith('/api/guru/analitik?id_kelas=12&id_siswa=99&scope=semua', mockSession);
            expect(screen.getByTestId('tren-chart')).toHaveAttribute('data-count', '3');
        });

        expect(screen.getByTestId('tren-chart')).toHaveAttribute('data-keys', 'analisis_1,analisis_2,analisis_3');
        expect(screen.getByText('Total Asesmen')).toBeInTheDocument();
        expect(screen.getByText('81')).toBeInTheDocument(); // rata-rata (70 + 82 + 91) / 3 = 81
        expect(screen.getByText(/Rekam jejak nilai longitudinal lintas kelas \(X–XII\)/i)).toBeInTheDocument();
        expect(screen.getByText('Kelemahan di trigonometri kelas X.')).toBeInTheDocument();
    });
});
