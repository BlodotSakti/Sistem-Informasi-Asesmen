import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import AdminDashboard from '../AdminDashboard';

const mockSession = { token: 'mock-token', user: { username: 'admin', role: 'admin', admin: { nama_lengkap: 'Admin Utama' } } };

const mockAdminPayload = {
    summary: {
        total_guru: 10,
        total_siswa: 56,
        total_pengguna_aktif: 67,
        total_pengguna_arsip: 2,
        total_kelas: 7,
        total_mapel: 9,
    },
    tahun_ajaran_options: ['2026/2027 - Semester Ganjil'],
    chart: {
        siswa_per_kelas: {
            '2026/2027 - Semester Ganjil': [
                { point_key: 'kelas_1', name: 'X 1 Raden Intan', value: 9 },
                { point_key: 'kelas_2', name: 'XI 4 Kartini', value: 11 },
                { point_key: 'kelas_3', name: 'XII 1 Moivre', value: 12 },
            ],
        },
        siswa_per_tingkat: {
            '2026/2027 - Semester Ganjil': [
                { point_key: 'tingkat_X', name: 'Kelas X', value: 9 },
                { point_key: 'tingkat_XI', name: 'Kelas XI', value: 11 },
                { point_key: 'tingkat_XII', name: 'Kelas XII', value: 12 },
            ],
        },
        soal_per_mapel: [
            { point_key: 'mapel_1', name: 'Informatika (XI)', nama_mapel: 'Informatika', tingkat: 'XI', value: 20 },
        ],
        soal_per_tingkat_kelas: [
            { point_key: 'soal_tingkat_XI', name: 'Tingkat XI', value: 20 },
        ],
        soal_per_level_kognitif: [
            { point_key: 'kognitif_C1', name: 'C1', label: 'C1 — Mengingat', description: 'Mengingat', value: 8 },
            { point_key: 'kognitif_C3', name: 'C3', label: 'C3 — Menerapkan', description: 'Menerapkan', value: 12 },
        ],
        kelas_per_semester: [
            { point_key: 'sem_1', name: '2026/2027 - Semester Ganjil', value: 7 },
        ],
    },
    logs: [],
};

vi.mock('../../lib/api', () => ({
    apiFetch: vi.fn(() => Promise.resolve(mockAdminPayload)),
}));

vi.mock('../../components/layout/DashboardLayout', () => ({
    default: ({ children, title }) => <div data-testid="layout"><h1>{title}</h1>{children}</div>,
}));

vi.mock('../../components/ui/StatCard', () => ({
    default: ({ label, value }) => <div data-testid={`stat-${label}`}>{label}: {value}</div>,
}));

vi.mock('../../components/admin/ActivityLogModal', () => ({
    default: () => null,
    getLogActionBadge: () => ({ label: 'Aksi', className: '' }),
    LogRoleIcon: () => null,
}));

vi.mock('recharts', () => ({
    ResponsiveContainer: ({ children }) => <div data-testid="responsive-container">{children}</div>,
    BarChart: ({ data }) => (
        <div data-testid="admin-bar-chart" data-count={data?.length || 0} data-keys={data?.map((d) => d.pointKey).join(',')} />
    ),
    AreaChart: ({ data }) => (
        <div data-testid="admin-area-chart" data-count={data?.length || 0} data-keys={data?.map((d) => d.pointKey).join(',')} />
    ),
    Bar: () => null,
    Area: () => null,
    Cell: () => null,
    XAxis: () => null,
    YAxis: () => null,
    CartesianGrid: () => null,
    Tooltip: () => null,
    LabelList: () => null,
}));

describe('AdminDashboard Grafik Analitik Statistik Data', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        localStorage.clear();
    });

    it('auto-resets stale selectedSemester from localStorage and switches all chart & data types cleanly', async () => {
        localStorage.setItem('adminSelectedSemester', '2020/2021 - Semester Lama');

        render(<AdminDashboard session={mockSession} onLogout={() => {}} />);

        await waitFor(() => {
            expect(screen.getByTestId('admin-bar-chart')).toHaveAttribute('data-count', '3');
        });

        expect(screen.getByText('3 Kelas • 32 Siswa')).toBeInTheDocument();

        // Switch data type to Kelas per Semester
        fireEvent.click(screen.getByRole('button', { name: /Siswa per Kelas/i }));
        fireEvent.click(screen.getByRole('button', { name: /Kelas per Semester/i }));

        expect(screen.getByTestId('admin-bar-chart')).toHaveAttribute('data-count', '1');
        expect(screen.getByText('1 Semester • 7 Kelas')).toBeInTheDocument();

        // Switch data type to Soal per Level Kognitif & chart type to Grafik Area
        fireEvent.click(screen.getByRole('button', { name: /Kelas per Semester/i }));
        fireEvent.click(screen.getByRole('button', { name: /Soal per Level Kognitif/i }));
        fireEvent.click(screen.getByRole('button', { name: /Grafik Batang/i }));
        fireEvent.click(screen.getByRole('button', { name: /Grafik Area/i }));

        expect(screen.getByTestId('admin-area-chart')).toHaveAttribute('data-count', '2');
        expect(screen.getByText('2 Level • 20 Soal')).toBeInTheDocument();
    });
});
