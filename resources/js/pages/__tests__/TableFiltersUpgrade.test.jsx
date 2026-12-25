import React from 'react';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import GuruJadwalCbtPage from '../GuruJadwalCbtPage';
import SiswaCbtHistoryPage from '../SiswaCbtHistoryPage';
import GuruBeritaAcaraPage from '../GuruBeritaAcaraPage';
import GuruSiswaPage from '../GuruSiswaPage';
import AdminBankSoalPage from '../AdminBankSoalPage';
import GuruArsipDiagnostikPage from '../GuruArsipDiagnostikPage';
import AdminPenugasanGuruPage from '../AdminPenugasanGuruPage';
import useGuruWorkspace from '../../hooks/useGuruWorkspace';
import useAdminWorkspace from '../../hooks/useAdminWorkspace';
import { apiFetch } from '../../lib/api';

vi.mock('../../hooks/useGuruWorkspace', () => ({
    default: vi.fn(),
}));

vi.mock('../../hooks/useAdminWorkspace', () => ({
    default: vi.fn(),
}));

vi.mock('../../lib/api', () => ({
    apiFetch: vi.fn(),
    getMediaUrl: vi.fn((val) => val || null),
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

const guruSession = { token: 'tok-guru', user: { id_pengguna: 9, nama_lengkap: 'Guru Test', role: 'guru' } };
const siswaSession = { token: 'tok-siswa', user: { id_pengguna: 20, nama_lengkap: 'Siswa Test', role: 'siswa' } };
const adminSession = { token: 'tok-admin', user: { id_pengguna: 1, nama_lengkap: 'Admin Test', role: 'admin' } };

describe('Table Filters Upgrade (7 Halaman Admin, Guru, Siswa)', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        global.fetch = vi.fn();
    });

    it('1. GuruJadwalCbtPage: filters by Quick Status, Mapel, Jenis Asesmen, and resets all filters', async () => {
        const sessions = [
            {
                id_sesi: 1,
                id_kelas: 10,
                id_mapel: 100,
                tipe_soal: 'UH Jaringan Aktif',
                jenis_asesmen: 'ujian',
                waktu_mulai: hoursAgo(1),
                waktu_selesai: hoursFromNow(2),
                durasi_menit: 60,
                belum_validasi_count: 2,
                kelas: { id_kelas: 10, nama_kelas: 'XI 3 Chaniago' },
                mata_pelajaran: { id_mapel: 100, nama_mapel: 'Informatika', nama_lengkap: 'Informatika (XI)' },
            },
            {
                id_sesi: 2,
                id_kelas: 10,
                id_mapel: 101,
                tipe_soal: 'Pretest Aljabar Besok',
                jenis_asesmen: 'pretest',
                waktu_mulai: hoursFromNow(5),
                waktu_selesai: hoursFromNow(7),
                durasi_menit: 30,
                belum_validasi_count: 0,
                kelas: { id_kelas: 10, nama_kelas: 'XI 3 Chaniago' },
                mata_pelajaran: { id_mapel: 101, nama_mapel: 'Matematika', nama_lengkap: 'Matematika (XI)' },
            },
            {
                id_sesi: 3,
                id_kelas: 10,
                id_mapel: 100,
                tipe_soal: 'Posttest Lama Selesai',
                jenis_asesmen: 'posttest',
                waktu_mulai: hoursAgo(48),
                waktu_selesai: hoursAgo(46),
                durasi_menit: 45,
                belum_validasi_count: 0,
                kelas: { id_kelas: 10, nama_kelas: 'XI 3 Chaniago' },
                mata_pelajaran: { id_mapel: 100, nama_mapel: 'Informatika', nama_lengkap: 'Informatika (XI)' },
            },
        ];

        useGuruWorkspace.mockReturnValue({
            summary: {},
            workspace: {
                kelas_options: [{ id_kelas: 10, nama_kelas: 'XI 3 Chaniago' }],
                teaching_assignments: [
                    { id_kelas: 10, id_mapel: 100, mata_pelajaran: { nama_mapel: 'Informatika', nama_lengkap: 'Informatika (XI)' } },
                    { id_kelas: 10, id_mapel: 101, mata_pelajaran: { nama_mapel: 'Matematika', nama_lengkap: 'Matematika (XI)' } },
                ],
            },
            sesiAsesmenHistory: sessions,
            loading: false,
            reloadWorkspace: vi.fn(),
        });

        render(<GuruJadwalCbtPage session={guruSession} onLogout={() => {}} />);

        expect(screen.getByTestId('guru-cbt-filter-semua')).toHaveTextContent('3');
        expect(screen.getByTestId('guru-cbt-filter-aktif')).toHaveTextContent('1');
        expect(screen.getByTestId('guru-cbt-filter-akan_datang')).toHaveTextContent('1');
        expect(screen.getByTestId('guru-cbt-filter-selesai')).toHaveTextContent('1');
        expect(screen.getByTestId('guru-cbt-filter-perlu_validasi')).toHaveTextContent('1');

        // Klik Perlu Validasi
        fireEvent.click(screen.getByTestId('guru-cbt-filter-perlu_validasi'));
        expect(screen.getByTestId('guru-cbt-filter-count')).toHaveTextContent('Menampilkan 1 dari 3 jadwal');
        expect(screen.getByText('UH Jaringan Aktif')).toBeInTheDocument();
        expect(screen.queryByText('Pretest Aljabar Besok')).not.toBeInTheDocument();

        // Reset filter
        fireEvent.click(screen.getByTestId('btn-reset-guru-cbt-filters'));
        expect(screen.getByTestId('guru-cbt-filter-count')).toHaveTextContent('Menampilkan 3 dari 3 jadwal');

        // Pilih Mata Pelajaran Matematika (XI)
        fireEvent.click(screen.getByRole('button', { name: /Semua Mata Pelajaran/i }));
        fireEvent.click(screen.getByRole('button', { name: 'Matematika (XI)' }));
        expect(screen.getByTestId('guru-cbt-filter-count')).toHaveTextContent('Menampilkan 1 dari 3 jadwal');
        expect(screen.getByText('Pretest Aljabar Besok')).toBeInTheDocument();

        // Reset lalu filter Jenis Asesmen -> Posttest
        fireEvent.click(screen.getByTestId('btn-reset-guru-cbt-filters'));
        fireEvent.click(screen.getByRole('button', { name: /Semua Jenis Asesmen/i }));
        fireEvent.click(screen.getByRole('button', { name: 'Posttest' }));
        expect(screen.getByTestId('guru-cbt-filter-count')).toHaveTextContent('Menampilkan 1 dari 3 jadwal');
        expect(screen.getByText('Posttest Lama Selesai')).toBeInTheDocument();
    });

    it('2. SiswaCbtHistoryPage: filters by Quick Status, Mapel, Jenis Asesmen, and resets', async () => {
        apiFetch.mockResolvedValue({
            tahun_ajaran_options: ['2026/2027'],
            data: [
                {
                    id_sesi: 1,
                    mata_pelajaran: 'Informatika (XI)',
                    kelas: 'XI 3 Chaniago',
                    tahun_ajaran: '2026/2027',
                    tipe_soal: 'UH Jaringan',
                    jenis_asesmen: 'ujian',
                    jumlah_soal: 5,
                    jumlah_dijawab: 5,
                    jumlah_benar: 5,
                    total_skor: 100,
                    total_bobot: 100,
                    submitted_at: '2026-12-10T09:00:00Z',
                    has_analisis: true,
                },
                {
                    id_sesi: 2,
                    mata_pelajaran: 'Biologi (XI)',
                    kelas: 'XI 3 Chaniago',
                    tahun_ajaran: '2026/2027',
                    tipe_soal: 'Pretest Sel',
                    jenis_asesmen: 'pretest',
                    jumlah_soal: 5,
                    jumlah_dijawab: 5,
                    jumlah_benar: 4,
                    total_skor: 80,
                    total_bobot: 100,
                    submitted_at: '2026-12-11T09:00:00Z',
                    has_analisis: false,
                },
                {
                    id_sesi: 3,
                    mata_pelajaran: 'Matematika (XI)',
                    kelas: 'XI 3 Chaniago',
                    tahun_ajaran: '2026/2027',
                    tipe_soal: 'Ujian Terlewat',
                    jenis_asesmen: 'ujian',
                    waktu_mulai: hoursAgo(48),
                    durasi_menit: 60,
                    status_pengerjaan: 'tidak_mengerjakan',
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

        render(<SiswaCbtHistoryPage session={siswaSession} onLogout={() => {}} />);

        await waitFor(() => {
            expect(screen.getByTestId('history-filter-semua')).toHaveTextContent('3');
        });
        expect(screen.getByTestId('history-filter-dikerjakan')).toHaveTextContent('2');
        expect(screen.getByTestId('history-filter-terlewat')).toHaveTextContent('1');
        expect(screen.getByTestId('history-filter-ai')).toHaveTextContent('1');

        // Filter Ada Analisis AI
        fireEvent.click(screen.getByTestId('history-filter-ai'));
        expect(screen.getByTestId('history-filter-count')).toHaveTextContent('Menampilkan 1 dari 3 riwayat');
        expect(screen.getByText('UH Jaringan')).toBeInTheDocument();
        expect(screen.queryByText('Pretest Sel')).not.toBeInTheDocument();

        // Filter Terlewat
        fireEvent.click(screen.getByTestId('history-filter-terlewat'));
        expect(screen.getByText('Ujian Terlewat')).toBeInTheDocument();
        expect(screen.queryByText('UH Jaringan')).not.toBeInTheDocument();

        // Reset -> Filter Mapel Biologi (XI)
        fireEvent.click(screen.getByTestId('btn-reset-history-filters'));
        expect(screen.getByTestId('history-filter-count')).toHaveTextContent('Menampilkan 3 dari 3 riwayat');
        fireEvent.click(screen.getByRole('button', { name: /Semua Mata Pelajaran/i }));
        fireEvent.click(screen.getByRole('button', { name: 'Biologi (XI)' }));
        expect(screen.getByText('Pretest Sel')).toBeInTheDocument();
        expect(screen.queryByText('UH Jaringan')).not.toBeInTheDocument();
    });

    it('3. GuruBeritaAcaraPage: filters by Mapel and Bulan dropdowns and resets', () => {
        useGuruWorkspace.mockReturnValue({
            summary: {},
            workspace: {
                kelas_options: [{ id_kelas: 5, nama_kelas: 'XI 3 Chaniago', tahun_ajaran: '2026/2027' }],
                teaching_assignments: [
                    { id_kelas: 5, id_mapel: 10, mata_pelajaran: { nama_mapel: 'Informatika' } },
                    { id_kelas: 5, id_mapel: 11, mata_pelajaran: { nama_mapel: 'Matematika' } },
                ],
                students_by_class: { 5: [] },
                berita_acara: [
                    {
                        id_berita_acara: 1,
                        id_kelas: 5,
                        id_mapel: 10,
                        pertemuan_ke: 1,
                        tanggal: '2026-12-10',
                        tanggal_raw: '2026-12-10',
                        materi_bahasan: 'Algoritma Desember',
                        kelas: { nama_kelas: 'XI 3 Chaniago' },
                        mata_pelajaran: { nama_mapel: 'Informatika' },
                        kehadiran_siswa: [],
                    },
                    {
                        id_berita_acara: 2,
                        id_kelas: 5,
                        id_mapel: 11,
                        pertemuan_ke: 2,
                        tanggal: '2026-11-05',
                        tanggal_raw: '2026-11-05',
                        materi_bahasan: 'Matriks November',
                        kelas: { nama_kelas: 'XI 3 Chaniago' },
                        mata_pelajaran: { nama_mapel: 'Matematika' },
                        kehadiran_siswa: [],
                    },
                ],
            },
            loading: false,
            reloadWorkspace: vi.fn(),
        });

        render(<GuruBeritaAcaraPage session={guruSession} onLogout={() => {}} />);

        expect(screen.getByTestId('berita-filter-count')).toHaveTextContent('2 data');
        expect(screen.getByText('Algoritma Desember')).toBeInTheDocument();
        expect(screen.getByText('Matriks November')).toBeInTheDocument();

        // Filter Mapel -> Matematika
        fireEvent.click(screen.getByRole('button', { name: /Semua Mata Pelajaran/i }));
        fireEvent.click(screen.getByRole('button', { name: 'Matematika' }));
        expect(screen.getByTestId('berita-filter-count')).toHaveTextContent('1 data');
        expect(screen.getByText('Matriks November')).toBeInTheDocument();
        expect(screen.queryByText('Algoritma Desember')).not.toBeInTheDocument();

        // Reset -> Filter Bulan -> Desember 2026
        fireEvent.click(screen.getByTestId('btn-reset-berita-filters'));
        expect(screen.getByTestId('berita-filter-count')).toHaveTextContent('2 data');
        fireEvent.click(screen.getByRole('button', { name: /Semua Bulan/i }));
        fireEvent.click(screen.getByRole('button', { name: /Desember 2026/i }));
        expect(screen.getByTestId('berita-filter-count')).toHaveTextContent('1 data');
        expect(screen.getByText('Algoritma Desember')).toBeInTheDocument();
    });

    it('4. GuruSiswaPage: searches by Nama/NISN, sorts students, and resets', async () => {
        global.fetch.mockResolvedValue({
            ok: true,
            json: async () => ({
                kelas_options: [{ id_kelas: 1, nama_kelas: 'X IPA 1', tahun_ajaran: '2026/2027' }],
                teaching_assignments: [{ id_kelas: 1, id_mapel: 10, mata_pelajaran: { nama_mapel: 'Informatika' } }],
                students_by_class: {
                    1: [
                        { id_siswa: 1, nama_lengkap: 'Andi Santoso', nisn: '002000' },
                        { id_siswa: 2, nama_lengkap: 'Zara Putri', nisn: '001000' },
                    ],
                },
            }),
        });

        render(<GuruSiswaPage session={guruSession} onLogout={() => {}} />);

        await waitFor(() => {
            expect(screen.getByText('Andi Santoso')).toBeInTheDocument();
        });

        // Search by NISN
        const searchInput = screen.getByPlaceholderText('Cari nama siswa atau NISN...');
        fireEvent.change(searchInput, { target: { value: '001000' } });
        expect(screen.getByTestId('guru-siswa-count')).toHaveTextContent('Menampilkan 1 dari 2');
        expect(screen.getByText('Zara Putri')).toBeInTheDocument();
        expect(screen.queryByText('Andi Santoso')).not.toBeInTheDocument();

        // Reset
        fireEvent.click(screen.getByTestId('btn-reset-guru-siswa-filters'));
        expect(screen.getByTestId('guru-siswa-count')).toHaveTextContent('Total: 2');
        expect(screen.getByText('Andi Santoso')).toBeInTheDocument();

        // Sort Nama Z-A -> Zara Putri muncul sebelum Andi Santoso
        fireEvent.click(screen.getByRole('button', { name: /Nama A–Z/i }));
        fireEvent.click(screen.getByRole('button', { name: 'Nama Z–A' }));
        const rows = screen.getAllByRole('row');
        // Row 0 is thead, row 1 should be Zara Putri
        expect(rows[1]).toHaveTextContent('Zara Putri');
        expect(rows[2]).toHaveTextContent('Andi Santoso');
    });

    it('5. AdminBankSoalPage: filters by search, Level Bloom, Pembuat, and resets', async () => {
        apiFetch.mockImplementation((url) => {
            if (url.includes('/api/admin/bank-soal')) {
                return Promise.resolve([
                    {
                        id_soal: 1,
                        id_mapel: 10,
                        isi_soal: 'Soal Analisis Jaringan C4',
                        jenis_soal: 'pilihan_ganda',
                        topik_materi: 'Topologi',
                        level_kognitif: 'C4',
                        paket_soal: 'Paket A',
                        kunci_jawaban: 'Star',
                        mata_pelajaran: { id_mapel: 10, nama_mapel: 'Informatika', nama_lengkap: 'Informatika (XI)' },
                        pembuat: { nama_lengkap: 'Admin Utama', role: 'admin' },
                    },
                    {
                        id_soal: 2,
                        id_mapel: 10,
                        isi_soal: 'Soal Ingatan Dasar C1',
                        jenis_soal: 'esai',
                        topik_materi: 'CPU',
                        level_kognitif: 'C1',
                        paket_soal: '',
                        kunci_jawaban: 'Central Processing Unit',
                        mata_pelajaran: { id_mapel: 10, nama_mapel: 'Informatika', nama_lengkap: 'Informatika (XI)' },
                        pembuat: { nama_lengkap: 'Guru Budi', role: 'guru' },
                    },
                ]);
            }
            if (url.includes('/api/admin/master-data')) {
                return Promise.resolve({
                    mata_pelajaran: [{ id_mapel: 10, nama_mapel: 'Informatika', nama_lengkap: 'Informatika (XI)' }],
                });
            }
            return Promise.resolve({});
        });

        render(<AdminBankSoalPage session={adminSession} onLogout={() => {}} />);

        await waitFor(() => {
            expect(screen.getByTestId('admin-bank-filter-count')).toHaveTextContent('Menampilkan 2 dari 2 Soal');
        });

        // Filter Pembuat -> Guru
        fireEvent.click(screen.getByTestId('admin-bank-pembuat-guru'));
        expect(screen.getByTestId('admin-bank-filter-count')).toHaveTextContent('Menampilkan 1 dari 2 Soal');

        // Reset -> Filter Level Bloom C4
        fireEvent.click(screen.getByTestId('btn-reset-admin-bank-filters'));
        expect(screen.getByTestId('admin-bank-filter-count')).toHaveTextContent('Menampilkan 2 dari 2 Soal');

        fireEvent.click(screen.getByRole('button', { name: /Semua Level Bloom/i }));
        fireEvent.click(screen.getByRole('button', { name: /C4/i }));
        expect(screen.getByTestId('admin-bank-filter-count')).toHaveTextContent('Menampilkan 1 dari 2 Soal');

        // Search keyword yang tidak cocok dengan C4 -> 0
        const searchInput = screen.getByPlaceholderText('Cari isi soal, topik, atau pembuat...');
        fireEvent.change(searchInput, { target: { value: 'CPU' } });
        expect(screen.getByTestId('admin-bank-filter-count')).toHaveTextContent('Menampilkan 0 dari 2 Soal');

        // Reset -> kembali 2
        fireEvent.click(screen.getByTestId('btn-reset-admin-bank-filters'));
        expect(screen.getByTestId('admin-bank-filter-count')).toHaveTextContent('Menampilkan 2 dari 2 Soal');
    });

    it('6. GuruArsipDiagnostikPage: passes id_mapel query parameter when Mata Pelajaran is selected and resets', async () => {
        apiFetch.mockImplementation((url) => {
            if (url.includes('/api/guru/workspace-data')) {
                return Promise.resolve({
                    kelas_options: [{ id_kelas: 5, nama_kelas: 'XI 3 Chaniago' }],
                    mapel_options: [
                        { id_mapel: 10, nama_mapel: 'Informatika', nama_lengkap: 'Informatika (XI)' },
                        { id_mapel: 11, nama_mapel: 'Biologi', nama_lengkap: 'Biologi (XI)' },
                    ],
                    tipe_soal_options: ['UH 1'],
                });
            }
            return Promise.resolve({ data: [], current_page: 1, last_page: 1, total: 0 });
        });

        render(<GuruArsipDiagnostikPage session={guruSession} onLogout={() => {}} />);

        await waitFor(() => {
            expect(apiFetch).toHaveBeenCalledWith(expect.stringContaining('/api/guru/workspace-data'), guruSession);
        });

        // Pilih Mata Pelajaran Biologi (XI)
        fireEvent.click(screen.getByRole('button', { name: /Semua Mata Pelajaran/i }));
        fireEvent.click(screen.getByRole('button', { name: 'Biologi (XI)' }));

        await waitFor(() => {
            expect(apiFetch).toHaveBeenCalledWith(
                expect.stringMatching(/\/api\/guru\/analisis-diagnostik\?.*id_mapel=11/),
                guruSession
            );
        });

        // Reset filter
        fireEvent.click(screen.getByTestId('btn-reset-arsip-filters'));
        await waitFor(() => {
            const lastDiagCall = [...apiFetch.mock.calls]
                .reverse()
                .find(([u]) => u.includes('/api/guru/analisis-diagnostik'));
            expect(lastDiagCall[0]).not.toContain('id_mapel=');
        });
    });

    it('7. AdminPenugasanGuruPage: filters by Mata Pelajaran dropdown and resets', () => {
        useAdminWorkspace.mockReturnValue({
            masterData: {
                kelas: [{ id_kelas: 1, nama_kelas: 'XI 4 Kartini', tahun_ajaran: '2026/2027 - Semester Ganjil' }],
                mata_pelajaran: [
                    { id_mapel: 10, nama_mapel: 'Informatika', nama_lengkap: 'Informatika (XI)' },
                    { id_mapel: 11, nama_mapel: 'Biologi', nama_lengkap: 'Biologi (XI)' },
                ],
                guru_options: [
                    { id_guru: 20, nama_lengkap: 'Agus Setiawan', nip: '19800101' },
                    { id_guru: 21, nama_lengkap: 'Rina Wijaya', nip: '19850202' },
                ],
                tahun_ajaran: [{ id_tahun_ajaran: 1, periode_label: '2026/2027 - Semester Ganjil' }],
                penugasan_pembelajaran: [
                    {
                        id_penugasan_pembelajaran: 100,
                        id_kelas: 1,
                        id_mapel: 10,
                        id_guru: 20,
                        tahun_ajaran: '2026/2027 - Semester Ganjil',
                        is_aktif: true,
                        kelas: { nama_kelas: 'XI 4 Kartini' },
                        mata_pelajaran: { nama_mapel: 'Informatika', nama_lengkap: 'Informatika (XI)' },
                        guru: { nama_lengkap: 'Agus Setiawan' },
                    },
                    {
                        id_penugasan_pembelajaran: 101,
                        id_kelas: 1,
                        id_mapel: 11,
                        id_guru: 21,
                        tahun_ajaran: '2026/2027 - Semester Ganjil',
                        is_aktif: true,
                        kelas: { nama_kelas: 'XI 4 Kartini' },
                        mata_pelajaran: { nama_mapel: 'Biologi', nama_lengkap: 'Biologi (XI)' },
                        guru: { nama_lengkap: 'Rina Wijaya' },
                    },
                ],
            },
            loading: false,
            reloadWorkspace: vi.fn(),
        });

        render(<AdminPenugasanGuruPage session={adminSession} onLogout={() => {}} />);

        const dataTable = screen.getAllByRole('table').pop();
        expect(screen.getByTestId('penugasan-filter-count')).toHaveTextContent('2 data');
        expect(within(dataTable).getByText('Agus Setiawan')).toBeInTheDocument();
        expect(within(dataTable).getByText('Rina Wijaya')).toBeInTheDocument();

        // Filter Mata Pelajaran -> Biologi (XI)
        fireEvent.click(screen.getByRole('button', { name: /Semua Mapel/i }));
        fireEvent.click(screen.getByRole('button', { name: 'Biologi (XI)' }));
        expect(screen.getByTestId('penugasan-filter-count')).toHaveTextContent('1 data');
        expect(within(dataTable).getByText('Rina Wijaya')).toBeInTheDocument();
        expect(within(dataTable).queryByText('Agus Setiawan')).not.toBeInTheDocument();

        // Reset filter
        fireEvent.click(screen.getByTestId('btn-reset-penugasan-filters'));
        expect(screen.getByTestId('penugasan-filter-count')).toHaveTextContent('2 data');
        expect(within(dataTable).getByText('Agus Setiawan')).toBeInTheDocument();
    });
});
