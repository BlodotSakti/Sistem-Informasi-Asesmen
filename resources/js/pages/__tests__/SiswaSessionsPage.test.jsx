import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import SiswaSessionsPage from '../SiswaSessionsPage';
import { useSiswaData } from '../siswa/useSiswaData';

vi.mock('../siswa/useSiswaData', () => ({
    useSiswaData: vi.fn(),
}));

vi.mock('../../components/layout/DashboardLayout', () => ({
    default: ({ children, title }) => (
        <div data-testid="layout">
            <h1>{title}</h1>
            {children}
        </div>
    ),
}));

const now = Date.now();
const hoursAgo = (h) => new Date(now - h * 3600 * 1000).toISOString();
const hoursFromNow = (h) => new Date(now + h * 3600 * 1000).toISOString();

const sampleSessions = [
    {
        id_sesi: 1,
        mata_pelajaran: { nama_mapel: 'Informatika', nama_lengkap: 'Informatika (XI)' },
        kelas: { nama_kelas: 'XI 3 Chaniago' },
        tipe_soal: 'UH Jaringan Aktif',
        jenis_asesmen: 'ujian',
        durasi_menit: 60,
        waktu_mulai: hoursAgo(1),
        waktu_selesai: hoursFromNow(3),
        sudah_dikerjakan: false,
        boleh_ulang: false,
    },
    {
        id_sesi: 2,
        mata_pelajaran: { nama_mapel: 'Informatika', nama_lengkap: 'Informatika (XI)' },
        kelas: { nama_kelas: 'XI 3 Chaniago' },
        tipe_soal: 'Pretest Retake Terbuka',
        jenis_asesmen: 'pretest',
        durasi_menit: 30,
        waktu_mulai: hoursAgo(2),
        waktu_selesai: hoursFromNow(4),
        sudah_dikerjakan: true,
        boleh_ulang: true,
        maks_percobaan: 2,
        jumlah_percobaan: 1,
        sisa_percobaan: 1,
        batas_percobaan_tercapai: false,
    },
    {
        id_sesi: 3,
        mata_pelajaran: { nama_mapel: 'Biologi', nama_lengkap: 'Biologi (XI)' },
        kelas: { nama_kelas: 'XI 3 Chaniago' },
        tipe_soal: 'Susulan Sel Hewan',
        jenis_asesmen: 'ujian',
        durasi_menit: 45,
        waktu_mulai: hoursAgo(48),
        waktu_selesai: hoursAgo(46),
        waktu_mulai_efektif: hoursAgo(1),
        waktu_selesai_efektif: hoursFromNow(2),
        is_susulan: true,
        sudah_dikerjakan: false,
        akses_susulan: { catatan: 'Izin sakit' },
    },
    {
        id_sesi: 4,
        mata_pelajaran: { nama_mapel: 'Biologi', nama_lengkap: 'Biologi (XI)' },
        kelas: { nama_kelas: 'XI 3 Chaniago' },
        tipe_soal: 'Posttest Besok',
        jenis_asesmen: 'posttest',
        durasi_menit: 40,
        waktu_mulai: hoursFromNow(10),
        waktu_selesai: hoursFromNow(12),
        sudah_dikerjakan: false,
    },
    {
        id_sesi: 5,
        mata_pelajaran: { nama_mapel: 'Matematika', nama_lengkap: 'Matematika (XI)' },
        kelas: { nama_kelas: 'XI 3 Chaniago' },
        tipe_soal: 'UH Lama Ditutup',
        jenis_asesmen: 'ujian',
        durasi_menit: 60,
        waktu_mulai: hoursAgo(72),
        waktu_selesai: hoursAgo(70),
        sudah_dikerjakan: true,
        boleh_ulang: false,
        batas_percobaan_tercapai: true,
    },
];

describe('SiswaSessionsPage Filters (Quick Status, Mapel, Jenis Asesmen)', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        useSiswaData.mockReturnValue({
            summary: {
                profile: {
                    kelas_aktif: { nama_kelas: 'XI 3 Chaniago' },
                    mata_pelajaran: [{ id_mapel: 1 }, { id_mapel: 2 }, { id_mapel: 3 }],
                },
                cards: { ujian_menunggu: 1 },
            },
            activeSessions: { data: sampleSessions },
            loading: false,
            error: '',
        });
    });

    it('renders quick filter status pills with accurate counts and filters rows on click', () => {
        render(<SiswaSessionsPage session={{ token: 't', user: { role: 'siswa' } }} onLogout={() => {}} />);

        expect(screen.getByTestId('quick-filter-semua')).toHaveTextContent('5');
        expect(screen.getByTestId('quick-filter-bisa_dikerjakan')).toHaveTextContent('3'); // id 1, 2, 3
        expect(screen.getByTestId('quick-filter-belum_dikerjakan')).toHaveTextContent('2'); // id 1, 3
        expect(screen.getByTestId('quick-filter-susulan')).toHaveTextContent('1'); // id 3
        expect(screen.getByTestId('quick-filter-akan_datang')).toHaveTextContent('1'); // id 4
        expect(screen.getByTestId('quick-filter-ditutup')).toHaveTextContent('1'); // id 5

        // Klik Bisa Dikerjakan -> hanya id 1, 2, 3
        fireEvent.click(screen.getByTestId('quick-filter-bisa_dikerjakan'));
        expect(screen.getByText(/UH Jaringan Aktif/)).toBeInTheDocument();
        expect(screen.getByText(/Pretest Retake Terbuka/)).toBeInTheDocument();
        expect(screen.getByText(/Susulan Sel Hewan/)).toBeInTheDocument();
        expect(screen.queryByText(/Posttest Besok/)).not.toBeInTheDocument();
        expect(screen.queryByText(/UH Lama Ditutup/)).not.toBeInTheDocument();

        // Klik Susulan -> hanya id 3
        fireEvent.click(screen.getByTestId('quick-filter-susulan'));
        expect(screen.getByText(/Susulan Sel Hewan/)).toBeInTheDocument();
        expect(screen.queryByText(/UH Jaringan Aktif/)).not.toBeInTheDocument();

        // Reset filter mengembalikan semua 5 sesi
        fireEvent.click(screen.getByTestId('btn-reset-session-filters'));
        expect(screen.getByTestId('session-filter-count')).toHaveTextContent('Menampilkan 5 dari 5 sesi');
    });

    it('combines Mata Pelajaran dropdown, Jenis Asesmen dropdown, and status filter cleanly', () => {
        render(<SiswaSessionsPage session={{ token: 't', user: { role: 'siswa' } }} onLogout={() => {}} />);

        // Pilih Mata Pelajaran: Informatika (XI)
        fireEvent.click(screen.getByRole('button', { name: /Semua Mata Pelajaran/i }));
        fireEvent.click(screen.getByRole('button', { name: 'Informatika (XI)' }));

        expect(screen.getByTestId('session-filter-count')).toHaveTextContent('Menampilkan 2 dari 5 sesi');
        expect(screen.getByText(/UH Jaringan Aktif/)).toBeInTheDocument();
        expect(screen.getByText(/Pretest Retake Terbuka/)).toBeInTheDocument();
        expect(screen.queryByText(/Susulan Sel Hewan/)).not.toBeInTheDocument();

        // Pilih Jenis Asesmen: Pretest
        fireEvent.click(screen.getByRole('button', { name: /Semua Jenis Asesmen/i }));
        fireEvent.click(screen.getByRole('button', { name: 'Pretest' }));

        expect(screen.getByTestId('session-filter-count')).toHaveTextContent('Menampilkan 1 dari 5 sesi');
        expect(screen.getByText(/Pretest Retake Terbuka/)).toBeInTheDocument();
        expect(screen.queryByText(/UH Jaringan Aktif/)).not.toBeInTheDocument();

        // Kombinasi yang menghasilkan 0 sesi menampilkan empty state + tombol tampilkan semua
        fireEvent.click(screen.getByTestId('quick-filter-akan_datang'));
        expect(screen.getByText(/Tidak ada sesi CBT yang cocok dengan filter yang dipilih/i)).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: /Tampilkan Semua Sesi/i }));
        expect(screen.getByTestId('session-filter-count')).toHaveTextContent('Menampilkan 5 dari 5 sesi');
    });
});
