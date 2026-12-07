import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import SiswaDashboard from '../SiswaDashboard';

const mockSession = { token: 'mock-token', user: { nama_lengkap: 'Raden Mas Bagus', role: 'siswa' } };

const tenSubjectsBarChart = Array.from({ length: 10 }, (_, idx) => ({
    id_mapel: idx + 1,
    subject: `Mapel ${idx + 1} (${idx < 5 ? 'XI' : 'X'})`,
    nama_mapel: `Mapel ${idx + 1}`,
    nama_lengkap: `Mapel ${idx + 1} (${idx < 5 ? 'XI' : 'X'})`,
    tingkat: idx < 5 ? 'XI' : 'X',
    A: 95 - idx * 3,
    jumlah_ujian: 2,
    fullMark: 100,
}));

const mockSummary = {
    cards: { rata_rata: 85, ujian_menunggu: 1, tugas_aktif: 5, apresiasi: 2 },
    profile: {
        mata_pelajaran: [
            { id_mapel: 1, nama_mapel: 'Matematika', nama_lengkap: 'Matematika (XI)' },
        ],
    },
    periode_options: ['2026/2027', '2024/2025'],
    trend_data: [
        {
            id_analisis: 1,
            value: 90,
            label: '10/10',
            tipe_soal: 'UH',
            id_mapel: 1,
            nama_mapel: 'Matematika',
            nama_lengkap: 'Matematika (XI)',
            tingkat: 'XI',
            periode: '2026/2027',
        },
        {
            id_analisis: 2,
            value: 80,
            label: '15/10',
            tipe_soal: 'UTS',
            id_mapel: 1,
            nama_mapel: 'Matematika',
            nama_lengkap: 'Matematika (XI)',
            tingkat: 'XI',
            periode: '2026/2027',
        },
        {
            id_analisis: 3,
            value: 74,
            label: '10/08',
            tipe_soal: 'UH',
            id_mapel: 6,
            nama_mapel: 'Matematika',
            nama_lengkap: 'Matematika (X)',
            tingkat: 'X',
            periode: '2024/2025',
        },
    ],
    bar_chart: tenSubjectsBarChart,
    timeline: [],
    badges: [],
};

vi.mock('../siswa/useSiswaData', () => ({
    useSiswaData: () => ({
        summary: mockSummary,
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

vi.mock('../../components/ui/BadgeIcon', () => ({
    default: ({ name }) => <span>{name}</span>,
}));

vi.mock('recharts', () => ({
    ResponsiveContainer: ({ children }) => <div data-testid="responsive-container">{children}</div>,
    AreaChart: ({ data }) => (
        <div data-testid="area-chart" data-count={data?.length || 0} data-keys={data?.map((d) => d.pointKey).join(',')} />
    ),
    BarChart: ({ data, layout }) => (
        <div
            data-testid={layout === 'vertical' ? 'stats-bar-chart' : 'trend-bar-chart'}
            data-count={data?.length || 0}
            data-subjects={data?.map((d) => `${d.subject}:${d.A}`).join('|')}
        />
    ),
    Area: () => null,
    Bar: () => null,
    Cell: () => null,
    XAxis: () => null,
    YAxis: () => null,
    CartesianGrid: () => null,
    Tooltip: () => null,
    Legend: () => null,
    LabelList: () => null,
}));

describe('SiswaDashboard Statistik Nilai', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('renders 10+ subjects with dynamic height, scroll hint, and subject grade labels', () => {
        render(<SiswaDashboard session={mockSession} onLogout={() => {}} />);

        const statsChart = screen.getByTestId('stats-bar-chart');
        expect(statsChart).toHaveAttribute('data-count', '10');
        expect(screen.getByText('10 Mapel')).toBeInTheDocument();
        expect(screen.getByText(/Gulir ke bawah untuk melihat seluruh mata pelajaran/i)).toBeInTheDocument();
        expect(statsChart.getAttribute('data-subjects')).toContain('Mapel 1 (XI):95');
        expect(statsChart.getAttribute('data-subjects')).toContain('Mapel 10 (X):68');
    });

    it('optionally syncs Statistik Nilai bar chart with selected Semester filter', () => {
        render(<SiswaDashboard session={mockSession} onLogout={() => {}} />);

        // Select semester 2026/2027 in Grafik Performa
        fireEvent.click(screen.getByRole('button', { name: /Semua Semester/i }));
        fireEvent.click(screen.getByRole('button', { name: '2026/2027' }));

        // Default is Semua Periode (still 10 subjects)
        expect(screen.getByTestId('stats-bar-chart')).toHaveAttribute('data-count', '10');

        // Switch Statistik Nilai to Ikuti Semester
        fireEvent.click(screen.getByRole('button', { name: /Ikuti Semester/i }));

        // Now only 2026/2027 Matematika (XI) with avg (90 + 80) / 2 = 85
        const statsChart = screen.getByTestId('stats-bar-chart');
        expect(statsChart).toHaveAttribute('data-count', '1');
        expect(statsChart).toHaveAttribute('data-subjects', 'Matematika (XI):85');
        expect(screen.getByText('1 Mapel')).toBeInTheDocument();
    });

    it('includes historical subjects in Grafik Performa Mapel filter and uses unique point keys', () => {
        render(<SiswaDashboard session={mockSession} onLogout={() => {}} />);

        const areaChart = screen.getByTestId('area-chart');
        expect(areaChart).toHaveAttribute('data-count', '3');
        expect(areaChart).toHaveAttribute('data-keys', 'analisis_1,analisis_2,analisis_3');

        // Open Mapel dropdown and filter by historical Kelas X subject Matematika (X)
        fireEvent.click(screen.getByRole('button', { name: /Semua Mapel/i }));
        fireEvent.click(screen.getByRole('button', { name: 'Matematika (X)' }));

        expect(screen.getByTestId('area-chart')).toHaveAttribute('data-count', '1');
        expect(screen.getByTestId('area-chart')).toHaveAttribute('data-keys', 'analisis_3');
    });
});
