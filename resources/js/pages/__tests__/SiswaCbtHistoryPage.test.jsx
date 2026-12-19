import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import SiswaCbtHistoryPage from '../SiswaCbtHistoryPage';

const mockSession = { token: 'mock-token', user: { nama_lengkap: 'Test Siswa', role: 'siswa' } };

const mockHistoryData = {
    tahun_ajaran_options: ['2026/2027', '2024/2025'],
    data: [
        {
            id_sesi: 1,
            mata_pelajaran: 'Matematika',
            kelas: 'XII IPA 1',
            tahun_ajaran: '2026/2027',
            tipe_soal: 'PG',
            jenis_asesmen: 'ujian',
            waktu_mulai: '2025-06-01T08:00:00Z',
            durasi_menit: 60,
            jumlah_soal: 5,
            jumlah_dijawab: 5,
            jumlah_benar: 3,
            total_skor: 60,
            total_bobot: 100,
            submitted_at: '2025-06-01T09:00:00Z',
            has_analisis: true,
        },
        {
            id_sesi: 2,
            mata_pelajaran: 'Fisika',
            kelas: 'X IPA 1',
            tahun_ajaran: '2024/2025',
            tipe_soal: 'Essay',
            jenis_asesmen: 'pretest',
            waktu_mulai: '2025-06-02T08:00:00Z',
            durasi_menit: 45,
            jumlah_soal: 3,
            jumlah_dijawab: 3,
            jumlah_benar: 1,
            total_skor: 30,
            total_bobot: 100,
            submitted_at: '2025-06-02T08:45:00Z',
            has_analisis: false,
        }
    ]
};

const mockReviewData = {
    sesi: {
        id_sesi: 1,
        mata_pelajaran: 'Matematika',
        kelas: 'XII IPA 1',
        jenis_asesmen: 'ujian',
        tipe_soal: 'PG',
        waktu_mulai: '2025-06-01T08:00:00Z',
        durasi_menit: 60,
    },
    total_skor: 60,
    total_bobot: 100,
    jumlah_benar: 3,
    jumlah_soal: 5,
    soal: [
        {
            id_detail: 101,
            isi_soal: 'Berapa 1 + 1?',
            jenis_soal: 'pilihan_ganda',
            opsi_jawaban: ['1', '2', '3', '4'],
            kunci_jawaban: '2',
            bobot_nilai: 20,
            jawaban_siswa: '2',
            is_correct: true,
            skor_diperoleh: 20,
        },
    ],
    analisis_diagnostik: {
        id_analisis: 1,
        skor_total: 60,
        narasi_kekuatan: 'Pemahaman dasar aritmatika siswa sangat baik.',
        narasi_kelemahan: 'Perlu latihan soal cerita yang lebih kompleks.',
        tanggal_generate: '2025-06-01T09:05:00Z',
        rekap_kognitif: {
            C1: { jumlah_soal: 1, jumlah_benar: 1, skor_diperoleh: 20, bobot_total: 20, persentase: 100 },
        },
    },
};

// Mock apiFetch
vi.mock('../../lib/api', () => ({
    apiFetch: vi.fn((url) => {
        if (url.includes('/review')) {
            return Promise.resolve(mockReviewData);
        }
        return Promise.resolve(mockHistoryData);
    }),
    getMediaUrl: vi.fn((val) => val || null),
}));

// Mock DashboardLayout
vi.mock('../../components/layout/DashboardLayout', () => ({
    default: ({ children, title }) => <div data-testid="layout"><h1>{title}</h1>{children}</div>,
}));

// Mock StatCard
vi.mock('../../components/ui/StatCard', () => ({
    default: ({ label, value }) => <div data-testid={`stat-${label}`}>{label}: {value}</div>,
}));

describe('SiswaCbtHistoryPage', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        global.alert = vi.fn();
    });

    it('renders history page with title', async () => {
        render(<SiswaCbtHistoryPage session={mockSession} onLogout={() => {}} />);

        await waitFor(() => {
            expect(screen.getByText('Riwayat CBT')).toBeInTheDocument();
        });
    });

    it('displays CBT history items', async () => {
        render(<SiswaCbtHistoryPage session={mockSession} onLogout={() => {}} />);

        await waitFor(() => {
            expect(screen.getByText('Matematika')).toBeInTheDocument();
            expect(screen.getByText('Fisika')).toBeInTheDocument();
        });
    });

    it('shows score with percentage badges', async () => {
        render(<SiswaCbtHistoryPage session={mockSession} onLogout={() => {}} />);

        await waitFor(() => {
            expect(screen.getByText('60.00/100 (60%)')).toBeInTheDocument();
            expect(screen.getByText('30.00/100 (30%)')).toBeInTheDocument();
        });
    });

    it('opens review modal when Review button is clicked', async () => {
        render(<SiswaCbtHistoryPage session={mockSession} onLogout={() => {}} />);

        await waitFor(() => {
            expect(screen.getAllByText('Review').length).toBeGreaterThan(0);
        });

        const reviewButtons = screen.getAllByText('Review');
        fireEvent.click(reviewButtons[0]);

        await waitFor(() => {
            expect(screen.getByText(/Review: Matematika/i)).toBeInTheDocument();
        });

        // Check soal is shown
        expect(screen.getByText('Berapa 1 + 1?')).toBeInTheDocument();
        expect(screen.getByText(/✓ Benar/)).toBeInTheDocument();
    });

    it('filters history by search term', async () => {
        render(<SiswaCbtHistoryPage session={mockSession} onLogout={() => {}} />);

        await waitFor(() => {
            expect(screen.getByText('Matematika')).toBeInTheDocument();
        });

        const searchInput = screen.getByPlaceholderText(/Mapel, kelas, jenis.../i);
        fireEvent.change(searchInput, { target: { value: 'Fisika' } });

        expect(screen.queryByText('Matematika')).not.toBeInTheDocument();
        expect(screen.getByText('Fisika')).toBeInTheDocument();
    });

    it('shows AI badge on history items with analisis and renders AI card in review', async () => {
        render(<SiswaCbtHistoryPage session={mockSession} onLogout={() => {}} />);

        await waitFor(() => {
            expect(screen.getByText('Matematika')).toBeInTheDocument();
        });

        // Check AI badge exists for Matematika (has_analisis: true)
        expect(screen.getByText('🤖 AI')).toBeInTheDocument();

        // Open review
        const reviewButtons = screen.getAllByText('Review');
        fireEvent.click(reviewButtons[0]);

        await waitFor(() => {
            expect(screen.getByText(/Review: Matematika/i)).toBeInTheDocument();
        });

        // Check AI diagnostik card is rendered in review
        expect(screen.getByText('Laporan Analisis Diagnostik AI')).toBeInTheDocument();
        expect(screen.getByText('Pemahaman dasar aritmatika siswa sangat baik.')).toBeInTheDocument();
        expect(screen.getByText('Perlu latihan soal cerita yang lebih kompleks.')).toBeInTheDocument();
    });

    it('filters CBT history and updates stats by Tahun Ajaran', async () => {
        render(<SiswaCbtHistoryPage session={mockSession} onLogout={() => {}} />);

        await waitFor(() => {
            expect(screen.getByText('Matematika')).toBeInTheDocument();
            expect(screen.getByText('Fisika')).toBeInTheDocument();
        });

        expect(screen.getByTestId('stat-Total CBT')).toHaveTextContent('Total CBT: 2');
        expect(screen.getByTestId('stat-Rata-Rata')).toHaveTextContent('Rata-Rata: 45');

        // Open Tahun Ajaran filter dropdown
        fireEvent.click(screen.getByRole('button', { name: /Semua Tahun Ajaran/i }));
        fireEvent.click(screen.getByRole('button', { name: '2024/2025' }));

        expect(screen.queryByText('Matematika')).not.toBeInTheDocument();
        expect(screen.getByText('Fisika')).toBeInTheDocument();
        expect(screen.getByTestId('stat-Total CBT')).toHaveTextContent('Total CBT: 1');
        expect(screen.getByTestId('stat-Rata-Rata')).toHaveTextContent('Rata-Rata: 30');
        expect(screen.getByTestId('stat-Tertinggi')).toHaveTextContent('Tertinggi: 30');
    });

    it('displays adaptive Sebagian Benar card in Review modal when partial-score items exist', async () => {
        const { apiFetch } = await import('../../lib/api');
        apiFetch.mockImplementation((url) => {
            if (url.includes('/review')) {
                return Promise.resolve({
                    sesi: {
                        id_sesi: 1,
                        mata_pelajaran: 'Informatika',
                        kelas: 'XI IPA 1',
                        jenis_asesmen: 'ujian',
                        tipe_soal: 'Tipe Soal Baru',
                        waktu_mulai: '2026-06-01T08:00:00Z',
                        durasi_menit: 60,
                        tampilkan_kunci: true,
                    },
                    total_skor: 85.42,
                    total_bobot: 100,
                    jumlah_benar: 2,
                    jumlah_soal: 4,
                    soal: [
                        { id_detail: 1, isi_soal: 'S1', jenis_soal: 'pilihan_ganda', opsi_jawaban: ['A', 'B'], kunci_jawaban: 'A', jawaban_siswa: 'A', bobot_nilai: 25, skor_diperoleh: 25, is_correct: true },
                        { id_detail: 2, isi_soal: 'S2', jenis_soal: 'esai', kunci_jawaban: 'K', jawaban_siswa: 'J', bobot_nilai: 25, skor_diperoleh: 18.75, is_correct: true },
                        { id_detail: 3, isi_soal: 'S3', jenis_soal: 'benar_salah', opsi_jawaban: ['Benar', 'Salah'], kunci_jawaban: 'Benar', jawaban_siswa: 'Benar', bobot_nilai: 25, skor_diperoleh: 25, is_correct: true },
                        { id_detail: 4, isi_soal: 'S4', jenis_soal: 'esai', kunci_jawaban: 'K', jawaban_siswa: 'J', bobot_nilai: 25, skor_diperoleh: 16.67, is_correct: false },
                    ],
                });
            }
            return Promise.resolve(mockHistoryData);
        });

        render(<SiswaCbtHistoryPage session={mockSession} onLogout={() => {}} />);

        await waitFor(() => {
            expect(screen.getAllByText('Review').length).toBeGreaterThan(0);
        });

        fireEvent.click(screen.getAllByText('Review')[0]);

        await waitFor(() => {
            expect(screen.getByText(/Review: Informatika/i)).toBeInTheDocument();
        });

        expect(screen.getByTestId('review-summary-benar')).toHaveTextContent('2');
        expect(screen.getByTestId('review-summary-sebagian')).toHaveTextContent('2');
        expect(screen.getByTestId('review-summary-sebagian')).toHaveTextContent('Sebagian Benar');
        expect(screen.getByTestId('review-summary-salah')).toHaveTextContent('0');
    });

    it('excludes Terlewat sessions from Total CBT and Rata-Rata while displaying Terlewat card and table row', async () => {
        const { apiFetch } = await import('../../lib/api');
        apiFetch.mockResolvedValueOnce({
            tahun_ajaran_options: ['2026/2027'],
            data: [
                {
                    id_sesi: 10,
                    mata_pelajaran: 'Informatika',
                    kelas: 'XI 3',
                    tahun_ajaran: '2026/2027',
                    tipe_soal: 'UH 1',
                    jenis_asesmen: 'ujian',
                    waktu_mulai: '2025-06-01T08:00:00Z',
                    durasi_menit: 60,
                    jumlah_soal: 10,
                    jumlah_dijawab: 10,
                    jumlah_benar: 9,
                    total_skor: 90,
                    total_bobot: 100,
                    submitted_at: '2025-06-01T09:00:00Z',
                    has_analisis: true,
                },
                {
                    id_sesi: 11,
                    mata_pelajaran: 'Biologi',
                    kelas: 'XI 3',
                    tahun_ajaran: '2026/2027',
                    tipe_soal: 'UH 2',
                    jenis_asesmen: 'ujian',
                    waktu_mulai: '2025-06-02T08:00:00Z',
                    durasi_menit: 60,
                    jumlah_soal: 10,
                    jumlah_dijawab: 10,
                    jumlah_benar: 8,
                    total_skor: 80,
                    total_bobot: 100,
                    submitted_at: '2025-06-02T09:00:00Z',
                    has_analisis: true,
                },
                {
                    id_sesi: 12,
                    mata_pelajaran: 'Kimia',
                    kelas: 'XI 3',
                    tahun_ajaran: '2026/2027',
                    tipe_soal: 'UH Terlewat',
                    jenis_asesmen: 'ujian',
                    waktu_mulai: '2025-06-03T08:00:00Z',
                    durasi_menit: 60,
                    jumlah_soal: 10,
                    jumlah_dijawab: 0,
                    jumlah_benar: 0,
                    total_skor: 0,
                    total_bobot: 100,
                    submitted_at: null,
                    has_analisis: false,
                },
            ],
        });

        render(<SiswaCbtHistoryPage session={mockSession} onLogout={() => {}} />);

        await waitFor(() => {
            expect(screen.getByText('Informatika')).toBeInTheDocument();
            expect(screen.getByText('Kimia')).toBeInTheDocument();
        });

        // Total CBT & Rata-Rata hanya dari 2 sesi dikerjakan: (90 + 80) / 2 = 85 (bukan 170 / 3 = 56.67)
        expect(screen.getByTestId('stat-Total CBT')).toHaveTextContent('Total CBT: 2');
        expect(screen.getByTestId('stat-Rata-Rata')).toHaveTextContent('Rata-Rata: 85');
        expect(screen.getByTestId('stat-Tertinggi')).toHaveTextContent('Tertinggi: 90');
        // Card Terlewat muncul adaptif dengan jumlah 1, dan baris tabel tetap menampilkan badge Terlewat
        expect(screen.getByTestId('stat-Terlewat')).toHaveTextContent('Terlewat: 1');
        expect(screen.getByText('Tidak ada review')).toBeInTheDocument();
    });

    it('handles all-missed history safely without NaN or Infinity', async () => {
        const { apiFetch } = await import('../../lib/api');
        apiFetch.mockResolvedValueOnce({
            tahun_ajaran_options: ['2026/2027'],
            data: [
                {
                    id_sesi: 20,
                    mata_pelajaran: 'Sejarah',
                    kelas: 'XI 3',
                    tahun_ajaran: '2026/2027',
                    tipe_soal: 'UH 1',
                    jenis_asesmen: 'ujian',
                    waktu_mulai: '2025-06-01T08:00:00Z',
                    durasi_menit: 60,
                    jumlah_soal: 5,
                    jumlah_dijawab: 0,
                    jumlah_benar: 0,
                    total_skor: 0,
                    total_bobot: 100,
                    submitted_at: null,
                    has_analisis: false,
                },
            ],
        });

        render(<SiswaCbtHistoryPage session={mockSession} onLogout={() => {}} />);

        await waitFor(() => {
            expect(screen.getByText('Sejarah')).toBeInTheDocument();
        });

        expect(screen.getByTestId('stat-Total CBT')).toHaveTextContent('Total CBT: 0');
        expect(screen.getByTestId('stat-Rata-Rata')).toHaveTextContent('Rata-Rata: 0');
        expect(screen.getByTestId('stat-Tertinggi')).toHaveTextContent('Tertinggi: 0');
        expect(screen.getByTestId('stat-Terlewat')).toHaveTextContent('Terlewat: 1');
    });
});
