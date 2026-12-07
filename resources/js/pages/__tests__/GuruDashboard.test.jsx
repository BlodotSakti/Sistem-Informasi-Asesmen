import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import GuruDashboard from '../GuruDashboard';

const mockSession = { token: 'mock-token', user: { nama_lengkap: 'Guru Hebat', role: 'guru' } };

const mockSummary = {
    cards: { total_kelas: 2, total_bank_soal: 15, total_penugasan: 3, ujian_aktif: 1 },
    chart: {
        ujian_per_bulan: [
            { point_key: 'bulan_1', name: 'Januari', short_name: 'Jan', tahun: 2026, value: 0 },
            { point_key: 'bulan_2', name: 'Februari', short_name: 'Feb', tahun: 2026, value: 2 },
            { point_key: 'bulan_3', name: 'Maret', short_name: 'Mar', tahun: 2026, value: 4 },
        ],
        rata_rata_per_kelas: [
            { point_key: 'kelas_1', id_kelas: 1, name: 'XI IPA 1', tahun_ajaran: '2026/2027', jumlah_data: 5, value: 88.5 },
            { point_key: 'kelas_2', id_kelas: 2, name: 'XI IPA 1', tahun_ajaran: '2025/2026', jumlah_data: 4, value: 76.2 },
        ],
        kognitif_soal: [
            { name: 'C1', label: 'C1 — Mengingat', value: 6 },
            { name: 'C3', label: 'C3 — Menerapkan', value: 9 },
        ],
        siswa_per_kelas: [
            { point_key: 'kelas_1', id_kelas: 1, name: 'XI IPA 1', tahun_ajaran: '2026/2027', value: 32 },
            { point_key: 'kelas_2', id_kelas: 2, name: 'XI IPA 1', tahun_ajaran: '2025/2026', value: 30 },
        ],
        apresiasi: [
            { name: 'Lencana / Apresiasi', value: 0 },
            { name: 'Catatan Pribadi', value: 0 },
        ],
    },
    upcoming_schedules: [],
};

vi.mock('../../hooks/useGuruWorkspace', () => ({
    default: () => ({
        summary: mockSummary,
        diagnostics: { data: [] },
        loading: false,
        error: '',
    }),
}));

vi.mock('../../components/layout/DashboardLayout', () => ({
    default: ({ children, title }) => <div data-testid="layout"><h1>{title}</h1>{children}</div>,
}));

vi.mock('../../components/ui/StatCard', () => ({
    default: ({ label, value }) => <div data-testid={`stat-${label}`}>{label}: {value}</div>,
}));

vi.mock('recharts', () => ({
    ResponsiveContainer: ({ children }) => <div data-testid="responsive-container">{children}</div>,
    AreaChart: ({ data }) => (
        <div data-testid="guru-area-chart" data-count={data?.length || 0} data-labels={data?.map((d) => d.shortLabel).join(',')} />
    ),
    BarChart: ({ data }) => (
        <div data-testid="guru-bar-chart" data-count={data?.length || 0} data-keys={data?.map((d) => d.pointKey).join(',')} />
    ),
    PieChart: ({ children }) => <div data-testid="guru-pie-chart">{children}</div>,
    Area: () => null,
    Bar: () => null,
    Pie: () => null,
    Cell: () => null,
    XAxis: () => null,
    YAxis: () => null,
    CartesianGrid: () => null,
    Tooltip: () => null,
    LabelList: () => null,
}));

describe('GuruDashboard Statistik Perkembangan & Aktivitas', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('renders all 5 dropdown chart options cleanly including empty all-zero apresiasi handling', () => {
        render(<GuruDashboard session={mockSession} onLogout={() => {}} />);

        // 1. Default: Aktivitas Ujian per Bulan
        expect(screen.getByTestId('guru-area-chart')).toHaveAttribute('data-labels', 'Jan,Feb,Mar');
        expect(screen.getByText('Tahun 2026 • 6 Ujian')).toBeInTheDocument();

        // 2. Rata-rata Nilai Kelas (preserves distinct pointKeys for same-name classes)
        fireEvent.click(screen.getByRole('button', { name: /Aktivitas Ujian per Bulan/i }));
        fireEvent.click(screen.getByRole('button', { name: /Rata-rata Nilai Kelas/i }));
        expect(screen.getByTestId('guru-bar-chart')).toHaveAttribute('data-keys', 'kelas_1,kelas_2');
        expect(screen.getByText('2 Kelas')).toBeInTheDocument();

        // 3. Distribusi Level Kognitif Soal (donut + breakdown list with Bloom labels & percentages)
        fireEvent.click(screen.getByRole('button', { name: /Rata-rata Nilai Kelas/i }));
        fireEvent.click(screen.getByRole('button', { name: /Distribusi Level Kognitif Soal/i }));
        expect(screen.getByTestId('guru-pie-chart')).toBeInTheDocument();
        expect(screen.getByText('C1 — Mengingat')).toBeInTheDocument();
        expect(screen.getByText('C3 — Menerapkan')).toBeInTheDocument();
        expect(screen.getByText('40%')).toBeInTheDocument();
        expect(screen.getByText('60%')).toBeInTheDocument();

        // 4. Jumlah Siswa per Kelas
        fireEvent.click(screen.getByRole('button', { name: /Distribusi Level Kognitif Soal/i }));
        fireEvent.click(screen.getByRole('button', { name: /Jumlah Siswa per Kelas/i }));
        expect(screen.getByTestId('guru-bar-chart')).toHaveAttribute('data-keys', 'kelas_1,kelas_2');
        expect(screen.getByText('2 Kelas • 62 Siswa')).toBeInTheDocument();

        // 5. Lencana & Catatan Pribadi (all-zero should display friendly empty state instead of blank pie)
        fireEvent.click(screen.getByRole('button', { name: /Jumlah Siswa per Kelas/i }));
        fireEvent.click(screen.getByRole('button', { name: /Lencana & Catatan Pribadi/i }));
        expect(screen.queryByTestId('guru-pie-chart')).not.toBeInTheDocument();
        expect(screen.getByText(/Belum ada lencana atau catatan pribadi yang diberikan/i)).toBeInTheDocument();
    });
});
