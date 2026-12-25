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

        // Uji pemilihan Kelas & Jenis Asesmen menggunakan dropdown kustom FormSelect
        const kelasSelect = screen.getByRole('combobox', { name: /Kelas/i });
        await userEvent.click(kelasSelect);
        await userEvent.click(screen.getByRole('option', { name: /Kelas 10A/i }));
        expect(kelasSelect).toHaveTextContent('Kelas 10A');

        const jenisAsesmenSelect = screen.getByRole('combobox', { name: /Jenis Asesmen/i });
        await userEvent.click(jenisAsesmenSelect);
        expect(screen.getByText(/Pemetaan kemampuan awal siswa sebelum materi dimulai/i)).toBeInTheDocument();
        await userEvent.click(screen.getByRole('option', { name: /Pretest/i }));
        expect(jenisAsesmenSelect).toHaveTextContent('Pretest');

        // Pilih Mata Pelajaran dan pastikan bank soal bersama dimuat
        const mapelSelect = screen.getByRole('combobox', { name: /Mata Pelajaran/i });
        await userEvent.click(mapelSelect);
        await userEvent.click(screen.getByRole('option', { name: /Matematika \(X\)/i }));

        await waitFor(() => {
            expect(apiFetch).toHaveBeenCalledWith('/api/guru/bank-soal-shared/1', mockSession);
            expect(screen.getByText('Soal dari Guru')).toBeInTheDocument();
            expect(screen.getByText('Soal dari Admin')).toBeInTheDocument();
            expect(screen.getByText('Soal Anda')).toBeInTheDocument();
            expect(screen.getByText('Soal Admin')).toBeInTheDocument();
        });

        // Toggle Acak Urutan Nomor Soal & Acak Urutan Opsi Jawaban tersedia terpisah dan berfungsi
        const acakSoalSwitch = screen.getByRole('switch', { name: /Acak Urutan Nomor Soal/i });
        const acakOpsiSwitch = screen.getByRole('switch', { name: /Acak Urutan Opsi Jawaban/i });
        expect(acakSoalSwitch).toHaveAttribute('aria-checked', 'false');
        expect(acakOpsiSwitch).toHaveAttribute('aria-checked', 'false');

        await userEvent.click(acakOpsiSwitch);
        expect(acakOpsiSwitch).toHaveAttribute('aria-checked', 'true');
        expect(acakSoalSwitch).toHaveAttribute('aria-checked', 'false');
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

    it('validates essay max score and updates question score display immediately after saving', async () => {
        const mockDetailResponse = {
            sesi: {
                id_sesi: 1,
                mata_pelajaran: 'Informatika',
                kelas: 'XI TKJ 1',
                jenis_asesmen: 'ujian',
                tipe_soal: 'UTS Informatika',
                durasi_menit: 60,
                boleh_ulang: false,
                can_manage: true,
                is_wali_readonly: false,
            },
            soal: [
                {
                    id_detail: 101,
                    id_soal: 1,
                    isi_soal: 'Apa yang dimaksud dengan Hardware?',
                    jenis_soal: 'esai',
                    kunci_jawaban: 'Semua komponen fisik pada komputer',
                    keywords: 'komponen, fisik, komputer',
                    level_kognitif: 'C2',
                    bobot_nilai: '20.00',
                },
                {
                    id_detail: 102,
                    id_soal: 2,
                    isi_soal: 'Apa yang dimaksud dari perangkat lunak?',
                    jenis_soal: 'pilihan_ganda',
                    kunci_jawaban: 'Software',
                    level_kognitif: 'C2',
                    bobot_nilai: '80.00',
                },
            ],
            total_bobot: 100,
            statistik: {
                total_siswa: 1,
                sudah_mengerjakan: 1,
                belum_mengerjakan: 0,
                rata_rata_skor: 80,
                skor_tertinggi: 80,
                skor_terendah: 80,
            },
            siswa: [
                {
                    id_siswa: 10,
                    nama_lengkap: 'Rafi Ahmad',
                    nisn: '0012345718',
                    status: 'sudah',
                    is_locked: false,
                    total_skor: 80,
                    total_bobot_siswa: 100,
                    jumlah_soal_siswa: 2,
                    jumlah_benar: 1,
                    jumlah_dijawab: 2,
                    jumlah_percobaan: 1,
                    percobaan_tertinggi: 1,
                    riwayat_percobaan: [
                        {
                            id_percobaan: 50,
                            percobaan_ke: 1,
                            total_skor: 80,
                            total_bobot: 100,
                            jumlah_soal: 2,
                            jumlah_benar: 1,
                            jumlah_salah: 1,
                            data_jawaban: [
                                {
                                    id_detail: 101,
                                    jawaban_siswa: 'Sebuah komponen fisik pada komputer',
                                    is_correct: false,
                                    skor_diperoleh: 0,
                                },
                                {
                                    id_detail: 102,
                                    jawaban_siswa: 'Software',
                                    is_correct: true,
                                    skor_diperoleh: 80,
                                },
                            ],
                        },
                    ],
                    detail_jawaban: [
                        {
                            id_detail: 101,
                            jawaban_siswa: 'Sebuah komponen fisik pada komputer',
                            is_correct: false,
                            skor_diperoleh: 0,
                        },
                        {
                            id_detail: 102,
                            jawaban_siswa: 'Software',
                            is_correct: true,
                            skor_diperoleh: 80,
                        },
                    ],
                },
            ],
        };

        apiFetch.mockImplementation(async (url, _session, options) => {
            if (String(url) === '/api/guru/sesi-asesmen/1/detail') {
                return mockDetailResponse;
            }
            if (String(url) === '/api/guru/sesi-asesmen/1/log-pelanggaran') {
                return [];
            }
            if (String(url) === '/api/guru/sesi-asesmen/1/jawaban/101/siswa/10/score' && options?.method === 'PUT') {
                return {
                    message: 'Skor berhasil diperbarui',
                    skor_diperoleh: 18,
                    is_correct: true,
                    total_skor_baru: 98,
                    jumlah_benar_baru: 2,
                    percobaan_tertinggi: 1,
                    percobaan_diperbarui: {
                        id_percobaan: 50,
                        percobaan_ke: 1,
                        total_skor: 98,
                        total_bobot: 100,
                        jumlah_soal: 2,
                        jumlah_benar: 2,
                        jumlah_salah: 0,
                    },
                };
            }
            return {};
        });

        render(<GuruJadwalCbtPage session={mockSession} onLogout={() => {}} />);

        await userEvent.click(screen.getByTitle('Detail'));
        await waitFor(() => {
            expect(screen.getByText('Rafi Ahmad')).toBeInTheDocument();
        });

        await userEvent.click(screen.getByRole('button', { name: /Lihat Jawaban/i }));
        expect(screen.getByText('✗ Salah (0/20.00)')).toBeInTheDocument();
        expect(screen.getByText('Kemiripan: 0%')).toBeInTheDocument();

        await userEvent.click(screen.getByRole('button', { name: /Edit Skor/i }));

        const scoreInput = screen.getByRole('spinbutton');
        const saveBtn = screen.getByRole('button', { name: /Simpan Penilaian/i });

        // Input melebihi bobot maksimal (25 > 20.00) -> tampilkan peringatan & nonaktifkan tombol simpan
        await userEvent.clear(scoreInput);
        await userEvent.type(scoreInput, '25');
        expect(screen.getByText(/Skor tidak boleh melebihi bobot maksimal \(20\.00\)/i)).toBeInTheDocument();
        expect(saveBtn).toBeDisabled();

        // Input valid (18 <= 20.00) -> simpan & pastikan tampilan soal serta total skor langsung berubah
        await userEvent.clear(scoreInput);
        await userEvent.type(scoreInput, '18');
        expect(saveBtn).toBeEnabled();
        await userEvent.click(saveBtn);

        await waitFor(() => {
            expect(apiFetch).toHaveBeenCalledWith(
                '/api/guru/sesi-asesmen/1/jawaban/101/siswa/10/score',
                mockSession,
                expect.objectContaining({
                    method: 'PUT',
                    body: JSON.stringify({ skor: 18, percobaan_ke: 1 }),
                })
            );
            expect(screen.getByText('✓ Benar (18/20.00)')).toBeInTheDocument();
            expect(screen.getByText('Kemiripan: 90%')).toBeInTheDocument();
            expect(screen.getByText('98/100')).toBeInTheDocument();
            expect(screen.getByText('2/2')).toBeInTheDocument();
        });
    });

    it('warns immediately before leaving detail modal/tab when score is unsaved or unvalidated', async () => {
        const mockDetailResponse = {
            sesi: {
                id_sesi: 1,
                mata_pelajaran: 'Informatika',
                kelas: 'XI TKJ 1',
                jenis_asesmen: 'ujian',
                tipe_soal: 'UTS Informatika',
                durasi_menit: 60,
                boleh_ulang: false,
                can_manage: true,
                is_wali_readonly: false,
            },
            soal: [
                {
                    id_detail: 101,
                    id_soal: 1,
                    isi_soal: 'Apa yang dimaksud dengan Hardware?',
                    jenis_soal: 'esai',
                    kunci_jawaban: 'Semua komponen fisik pada komputer',
                    level_kognitif: 'C2',
                    bobot_nilai: '20.00',
                },
            ],
            total_bobot: 20,
            statistik: {
                total_siswa: 1,
                sudah_mengerjakan: 1,
                belum_mengerjakan: 0,
                rata_rata_skor: 0,
                skor_tertinggi: 0,
                skor_terendah: 0,
            },
            siswa: [
                {
                    id_siswa: 10,
                    nama_lengkap: 'Rafi Ahmad',
                    nisn: '0012345718',
                    status: 'sudah',
                    is_locked: false,
                    total_skor: 0,
                    total_bobot_siswa: 20,
                    jumlah_soal_siswa: 1,
                    jumlah_benar: 0,
                    jumlah_dijawab: 1,
                    jumlah_percobaan: 1,
                    percobaan_tertinggi: 1,
                    riwayat_percobaan: [
                        {
                            id_percobaan: 50,
                            percobaan_ke: 1,
                            total_skor: 0,
                            total_bobot: 20,
                            jumlah_soal: 1,
                            jumlah_benar: 0,
                            jumlah_salah: 1,
                            data_jawaban: [
                                {
                                    id_detail: 101,
                                    jawaban_siswa: 'Komponen fisik komputer',
                                    is_correct: false,
                                    skor_diperoleh: 0,
                                },
                            ],
                        },
                    ],
                    detail_jawaban: [
                        {
                            id_detail: 101,
                            jawaban_siswa: 'Komponen fisik komputer',
                            is_correct: false,
                            skor_diperoleh: 0,
                        },
                    ],
                    perlu_validasi: false,
                    analisis_diagnostik: {
                        narasi_kekuatan: 'Narasi lama',
                        narasi_kelemahan: 'Area lama',
                        skor_total: '0.00',
                    },
                },
            ],
        };

        let backendPerluValidasi = false;

        apiFetch.mockImplementation(async (url, _session, options) => {
            if (String(url) === '/api/guru/sesi-asesmen/1/detail') {
                return {
                    ...mockDetailResponse,
                    siswa: mockDetailResponse.siswa.map((s) => ({
                        ...s,
                        perlu_validasi: backendPerluValidasi,
                    })),
                };
            }
            if (String(url) === '/api/guru/sesi-asesmen/1/log-pelanggaran') {
                return [];
            }
            if (String(url) === '/api/guru/sesi-asesmen/1/jawaban/101/siswa/10/score' && options?.method === 'PUT') {
                backendPerluValidasi = true;
                return {
                    message: 'Skor berhasil diperbarui',
                    skor_diperoleh: 15,
                    is_correct: true,
                    total_skor_baru: 15,
                    jumlah_benar_baru: 1,
                    percobaan_tertinggi: 1,
                    perlu_validasi: true,
                    percobaan_diperbarui: {
                        id_percobaan: 50,
                        percobaan_ke: 1,
                        total_skor: 15,
                        total_bobot: 20,
                        jumlah_soal: 1,
                        jumlah_benar: 1,
                        jumlah_salah: 0,
                    },
                };
            }
            if (String(url) === '/api/guru/sesi-asesmen/1/validasi-nilai/10' && options?.method === 'POST') {
                backendPerluValidasi = false;
                return {
                    status: 'updated',
                    perlu_validasi: false,
                    message: 'Validasi berhasil',
                    analisis_diagnostik: {
                        narasi_kekuatan: 'Bagus',
                        narasi_kelemahan: 'Pertahankan',
                        skor_total: '15.00',
                    },
                };
            }
            return {};
        });

        render(<GuruJadwalCbtPage session={mockSession} onLogout={() => {}} />);

        await userEvent.click(screen.getByTitle('Detail'));
        await waitFor(() => expect(screen.getByText('Rafi Ahmad')).toBeInTheDocument());

        await userEvent.click(screen.getByRole('button', { name: /Lihat Jawaban/i }));
        await userEvent.click(screen.getByRole('button', { name: /Edit Skor/i }));

        const scoreInput = screen.getByRole('spinbutton');
        await userEvent.clear(scoreInput);
        await userEvent.type(scoreInput, '15');

        // 1. Coba tutup modal detail saat skor belum disimpan -> popup muncul SEGERA & modal tetap terbuka
        await userEvent.click(screen.getByRole('button', { name: 'Tutup detail sesi' }));
        expect(screen.getByText('Perubahan Belum Disimpan')).toBeInTheDocument();
        expect(screen.getByText('Rafi Ahmad')).toBeInTheDocument();

        // Klik "Lanjutkan Penilaian" -> kembali ke input dengan nilai tetap terjaga
        await userEvent.click(screen.getByRole('button', { name: 'Lanjutkan Penilaian' }));
        expect(screen.queryByText('Perubahan Belum Disimpan')).not.toBeInTheDocument();
        expect(screen.getByRole('spinbutton')).toHaveValue(15);

        // 2. Simpan penilaian, tapi BELUM klik Validasi Nilai
        await userEvent.click(screen.getByRole('button', { name: /Simpan Penilaian/i }));
        await waitFor(() => expect(screen.getByText('Sukses')).toBeInTheDocument());
        // Tutup popup sukses
        await userEvent.click(screen.getAllByRole('button', { name: 'Tutup' }).pop());

        // Badge "Belum Diperbarui" tampil di kartu Analisis Diagnostik AI
        expect(screen.getByText(/Belum Diperbarui — Perlu Validasi Nilai/i)).toBeInTheDocument();

        // Coba pindah ke tab Log Pelanggaran sebelum validasi -> popup "Nilai Belum Divalidasi" muncul
        await userEvent.click(screen.getByRole('button', { name: /Log Pelanggaran CBT/i }));
        expect(screen.getByText('Nilai Belum Divalidasi')).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Kembali untuk Validasi' }));

        // 3. Coba tutup modal detail sebelum validasi dan pilih "Tetap Keluar"
        await userEvent.click(screen.getByRole('button', { name: 'Tutup detail sesi' }));
        expect(screen.getByText('Nilai Belum Divalidasi')).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Tetap Keluar' }));

        // Setelah klik "Tetap Keluar", badge "1 Belum Divalidasi" tetap terlihat di tabel Daftar Jadwal CBT!
        expect(screen.getByText(/1 Belum Divalidasi/i)).toBeInTheDocument();

        // Buka Detail Sesi lagi -> badge "Belum Divalidasi" & status AI belum diperbarui tetap muncul!
        await userEvent.click(screen.getByTitle('Detail'));
        await waitFor(() => expect(screen.getByText('Rafi Ahmad')).toBeInTheDocument());
        expect(screen.getByText(/⚠️ Belum Divalidasi/i)).toBeInTheDocument();

        await userEvent.click(screen.getByRole('button', { name: /Lihat Jawaban/i }));
        expect(screen.getByText(/Belum Diperbarui — Perlu Validasi Nilai/i)).toBeInTheDocument();

        // 4. Klik Validasi Nilai -> konfirmasi -> badge hilang & status AI berubah menjadi "Sesuai Nilai Terbaru"
        await userEvent.click(screen.getByRole('button', { name: /Validasi Nilai/i }));
        await userEvent.click(screen.getByRole('button', { name: /Ya, Validasi/i }));
        await waitFor(() => expect(screen.getByText('Validasi Berhasil')).toBeInTheDocument());
        await userEvent.click(screen.getAllByRole('button', { name: 'Tutup' }).pop());

        expect(screen.getByText(/Sesuai Nilai Terbaru/i)).toBeInTheDocument();
        expect(screen.queryByText(/⚠️ Belum Divalidasi/i)).not.toBeInTheDocument();

        await userEvent.click(screen.getByRole('button', { name: 'Tutup detail sesi' }));
        expect(screen.queryByText('Nilai Belum Divalidasi')).not.toBeInTheDocument();
        expect(screen.queryByText(/1 Belum Divalidasi/i)).not.toBeInTheDocument();
        expect(screen.queryByText('Rafi Ahmad')).not.toBeInTheDocument();
    });

    it('shows maks_percobaan input when Boleh Dikerjakan Ulang is enabled', async () => {
        render(<GuruJadwalCbtPage session={mockSession} onLogout={() => {}} />);

        const btnModal = screen.getAllByRole('button', { name: /\+ Buat Jadwal CBT/i })[0];
        await userEvent.click(btnModal);

        // Awalnya boleh_ulang = false, input batas maksimal tidak muncul
        expect(screen.queryByLabelText(/Batas Maksimal Pengerjaan/i)).not.toBeInTheDocument();

        // Aktifkan toggle Boleh Dikerjakan Ulang
        const toggleRetake = screen.getByRole('switch', { name: /Boleh Dikerjakan Ulang/i });
        await userEvent.click(toggleRetake);

        const maxInput = screen.getByLabelText(/Batas Maksimal Pengerjaan/i);
        expect(maxInput).toBeInTheDocument();
        await userEvent.type(maxInput, '3');
        expect(maxInput).toHaveValue(3);

        // Matikan toggle -> input hilang & nilai ter-reset jika dibuka kembali
        await userEvent.click(toggleRetake);
        expect(screen.queryByLabelText(/Batas Maksimal Pengerjaan/i)).not.toBeInTheDocument();

        await userEvent.click(toggleRetake);
        expect(screen.getByLabelText(/Batas Maksimal Pengerjaan/i)).toHaveValue(null);
    });

    it('shows metode_penilaian selector when Boleh Dikerjakan Ulang is enabled and renders Terbaru badge in Detail Sesi', async () => {
        apiFetch.mockImplementation((url) => {
            if (url === '/api/guru/sesi-asesmen/1/detail') {
                return Promise.resolve({
                    sesi: {
                        id_sesi: 1,
                        mata_pelajaran: 'Matematika',
                        kelas: 'Kelas 10A',
                        jenis_asesmen: 'ujian',
                        tipe_soal: 'Ujian Tengah Semester',
                        waktu_mulai: '2026-06-10T08:00:00Z',
                        durasi_menit: 60,
                        boleh_ulang: true,
                        maks_percobaan: 3,
                        metode_penilaian: 'terbaru',
                        can_manage: true,
                    },
                    soal: [
                        {
                            id_detail: 101,
                            id_soal: 1,
                            isi_soal: 'Berapa 1+1?',
                            jenis_soal: 'pilihan_ganda',
                            opsi_jawaban: ['1', '2'],
                            kunci_jawaban: '2',
                            bobot_nilai: 100,
                        },
                    ],
                    total_bobot: 100,
                    statistik: {
                        total_siswa: 1,
                        sudah_mengerjakan: 1,
                        belum_mengerjakan: 0,
                        rata_rata_skor: 40,
                        skor_tertinggi: 40,
                        skor_terendah: 40,
                    },
                    siswa: [
                        {
                            id_siswa: 5,
                            nama_lengkap: 'Siti Retake',
                            nisn: '0099',
                            status: 'sudah',
                            is_locked: false,
                            perlu_validasi: false,
                            total_skor: 40,
                            total_bobot_siswa: 100,
                            jumlah_soal_siswa: 1,
                            jumlah_benar: 0,
                            jumlah_percobaan: 2,
                            percobaan_tertinggi: 2,
                            percobaan_dipakai: 2,
                            riwayat_percobaan: [
                                { percobaan_ke: 1, total_skor: 90, total_bobot: 100, jumlah_soal: 1, jumlah_benar: 1, jumlah_salah: 0 },
                                { percobaan_ke: 2, total_skor: 40, total_bobot: 100, jumlah_soal: 1, jumlah_benar: 0, jumlah_salah: 1 },
                            ],
                            detail_jawaban: [
                                { id_detail: 101, jawaban_siswa: '1', is_correct: false, skor_diperoleh: 40 },
                            ],
                        },
                    ],
                });
            }
            if (url === '/api/guru/sesi-asesmen/1/log-pelanggaran') {
                return Promise.resolve([]);
            }
            return Promise.resolve({});
        });

        render(<GuruJadwalCbtPage session={mockSession} onLogout={() => {}} />);

        // 1. Cek radio Pengambilan Nilai Akhir di modal Buat Jadwal CBT
        await userEvent.click(screen.getAllByRole('button', { name: /\+ Buat Jadwal CBT/i })[0]);
        expect(screen.queryByRole('radiogroup', { name: /Pengambilan Nilai Akhir/i })).not.toBeInTheDocument();

        const toggleRetake = screen.getByRole('switch', { name: /Boleh Dikerjakan Ulang/i });
        await userEvent.click(toggleRetake);

        const radioTertinggi = screen.getByRole('radio', { name: /Nilai Tertinggi/i });
        const radioTerbaru = screen.getByRole('radio', { name: /Nilai Terbaru/i });
        expect(radioTertinggi).toHaveAttribute('aria-checked', 'true');
        expect(radioTerbaru).toHaveAttribute('aria-checked', 'false');

        await userEvent.click(radioTerbaru);
        expect(radioTerbaru).toHaveAttribute('aria-checked', 'true');
        expect(radioTertinggi).toHaveAttribute('aria-checked', 'false');

        // Tutup modal form lalu buka Detail Sesi
        await userEvent.click(screen.getByRole('button', { name: /Batal/i }));
        await userEvent.click(screen.getAllByTitle('Detail')[0]);

        await waitFor(() => {
            expect(screen.getByText('Siti Retake')).toBeInTheDocument();
        });

        // Badge di kolom skor menunjukkan "Terbaru" dan P2 mendapat bintang (★)
        expect(screen.getByText('Terbaru')).toBeInTheDocument();
        expect(screen.getByText('P2: 40 ★')).toBeInTheDocument();
        expect(screen.getByText('P1: 90')).toBeInTheDocument();

        // Buka rincian jawaban -> kartu percobaan menampilkan "🕒 Terbaru (Digunakan)"
        await userEvent.click(screen.getByRole('button', { name: /Lihat Jawaban/i }));
        expect(screen.getByText(/🕒 Terbaru \(Digunakan\)/i)).toBeInTheDocument();
        expect(screen.getByText(/Nilai Terbaru \(Digunakan\)/i)).toBeInTheDocument();
    });

    it('calculates per-student subset weights automatically when jumlah_soal_tampil is set', async () => {
        const fourQuestions = [1, 2, 3, 4].map((num) => ({
            id_soal: num,
            id_mapel: 1,
            isi_soal: `Soal Pool ${num}`,
            topik_materi: 'Aljabar',
            level_kognitif: 'C2',
            jenis_soal: 'pilihan_ganda',
            kunci_jawaban: 'A',
            opsi_jawaban: ['A', 'B'],
            mata_pelajaran: { nama_mapel: 'Matematika', nama_lengkap: 'Matematika (X)' },
        }));

        apiFetch.mockImplementation((url) => {
            if (url === '/api/guru/bank-soal-shared/1') {
                return Promise.resolve(fourQuestions);
            }
            return Promise.resolve({});
        });

        render(<GuruJadwalCbtPage session={mockSession} onLogout={() => {}} />);

        await userEvent.click(screen.getAllByRole('button', { name: /\+ Buat Jadwal CBT/i })[0]);

        // Pilih Mata Pelajaran untuk memuat 4 soal dari shared bank soal
        const mapelSelect = screen.getByRole('combobox', { name: /Mata Pelajaran/i });
        await userEvent.click(mapelSelect);
        await userEvent.click(screen.getByRole('option', { name: /Matematika \(X\)/i }));

        await waitFor(() => {
            expect(screen.getByText('Soal Pool 4')).toBeInTheDocument();
        });

        // Pilih semua 4 soal
        await userEvent.click(screen.getByRole('button', { name: /Pilih Semua Tampilan Ini \(4\)/i }));

        // Atur jumlah soal tampil acak = 2 dari 4 soal -> bobot tiap soal otomatis menjadi 50 (100 / 2)
        const subsetInput = screen.getByLabelText(/Penarikan Acak Subset Soal/i);
        await userEvent.type(subsetInput, '2');

        await waitFor(() => {
            expect(screen.getByTestId('bobot-subset-summary')).toHaveTextContent('Bobot Per Siswa (2 dari 4 soal): 100 / 100');
        });
        expect(screen.getByText(/Tiap siswa akan menerima/i)).toBeInTheDocument();

        // Jika diisi > 4 soal terpilih -> tampil peringatan melebihi pool
        await userEvent.clear(subsetInput);
        await userEvent.type(subsetInput, '6');
        expect(screen.getByText(/melebihi total soal yang dipilih \(4\)/i)).toBeInTheDocument();
    });

    it('supports select-all checkboxes in table header and toolbar with indeterminate state and filter awareness', async () => {
        const fourQuestions = [1, 2, 3, 4].map((num) => ({
            id_soal: num,
            id_mapel: 1,
            isi_soal: num <= 2 ? `Soal Aljabar ${num}` : `Soal Geometri ${num}`,
            topik_materi: num <= 2 ? 'Aljabar' : 'Geometri',
            level_kognitif: 'C2',
            jenis_soal: 'pilihan_ganda',
            kunci_jawaban: 'A',
            opsi_jawaban: ['A', 'B'],
            mata_pelajaran: { nama_mapel: 'Matematika', nama_lengkap: 'Matematika (X)' },
        }));

        apiFetch.mockImplementation((url) => {
            if (url === '/api/guru/bank-soal-shared/1') {
                return Promise.resolve(fourQuestions);
            }
            return Promise.resolve({});
        });

        render(<GuruJadwalCbtPage session={mockSession} onLogout={() => {}} />);

        await userEvent.click(screen.getAllByRole('button', { name: /\+ Buat Jadwal CBT/i })[0]);

        const mapelSelect = screen.getByRole('combobox', { name: /Mata Pelajaran/i });
        await userEvent.click(mapelSelect);
        await userEvent.click(screen.getByRole('option', { name: /Matematika \(X\)/i }));

        await waitFor(() => {
            expect(screen.getByText('Soal Geometri 4')).toBeInTheDocument();
        });

        // 1. Ceklis kotak "Pilih semua soal di tabel" di header kolom Pilih -> 4 Terpilih
        const headerCheckbox = screen.getByRole('checkbox', { name: /Pilih semua soal di tabel/i });
        const allBankCheckbox = screen.getByRole('checkbox', { name: /Semua Soal \(4\)/i });

        expect(headerCheckbox).not.toBeChecked();
        expect(allBankCheckbox).not.toBeChecked();

        await userEvent.click(headerCheckbox);
        expect(screen.getByText(/Pilih Soal dari Bank Soal \(4 Terpilih\)/i)).toBeInTheDocument();
        expect(headerCheckbox).toBeChecked();
        expect(allBankCheckbox).toBeChecked();

        // 2. Uncheck header checkbox -> 0 Terpilih
        await userEvent.click(headerCheckbox);
        expect(screen.getByText(/Pilih Soal dari Bank Soal \(0 Terpilih\)/i)).toBeInTheDocument();
        expect(headerCheckbox).not.toBeChecked();

        // 3. Filter "Aljabar" (2 soal tampil), ceklis header checkbox -> hanya 2 soal terpilih & allBankCheckbox indeterminate
        const searchInput = screen.getByPlaceholderText(/Cari isi soal.../i);
        await userEvent.type(searchInput, 'Aljabar');
        await userEvent.click(headerCheckbox);

        expect(screen.getByText(/Pilih Soal dari Bank Soal \(2 Terpilih\)/i)).toBeInTheDocument();
        expect(headerCheckbox).toBeChecked();
        expect(allBankCheckbox).not.toBeChecked();
        expect(allBankCheckbox.indeterminate).toBe(true);

        // 4. Ceklis "Semua Soal (4)" walau sedang difilter -> semua 4 soal terpilih
        await userEvent.click(allBankCheckbox);
        expect(screen.getByText(/Pilih Soal dari Bank Soal \(4 Terpilih\)/i)).toBeInTheDocument();
        expect(allBankCheckbox).toBeChecked();
    });

    it('renders Koreksi Manual and Tanpa Lematisasi badges in the CBT modal question picker', async () => {
        apiFetch.mockImplementation((url) => {
            if (url === '/api/guru/bank-soal-shared/1') {
                return Promise.resolve([
                    {
                        id_soal: 501,
                        id_mapel: 1,
                        isi_soal: 'Soal esai tenses tanpa lematisasi',
                        topik_materi: 'Tenses',
                        level_kognitif: 'C3',
                        jenis_soal: 'esai',
                        use_ai_grading: true,
                        use_lemmatization: false,
                        kunci_jawaban: 'She went to school.',
                        mata_pelajaran: { nama_mapel: 'Matematika', nama_lengkap: 'Matematika (X)' },
                    },
                    {
                        id_soal: 502,
                        id_mapel: 1,
                        isi_soal: 'Soal esai opini koreksi manual',
                        topik_materi: 'Opini',
                        level_kognitif: 'C5',
                        jenis_soal: 'esai',
                        use_ai_grading: false,
                        use_lemmatization: true,
                        kunci_jawaban: '',
                        mata_pelajaran: { nama_mapel: 'Matematika', nama_lengkap: 'Matematika (X)' },
                    },
                    {
                        id_soal: 503,
                        id_mapel: 1,
                        isi_soal: 'Soal esai AI standar',
                        topik_materi: 'Konsep',
                        level_kognitif: 'C2',
                        jenis_soal: 'esai',
                        use_ai_grading: true,
                        use_lemmatization: true,
                        kunci_jawaban: 'Konsep dasar.',
                        mata_pelajaran: { nama_mapel: 'Matematika', nama_lengkap: 'Matematika (X)' },
                    },
                ]);
            }
            return Promise.resolve({});
        });

        render(<GuruJadwalCbtPage session={mockSession} onLogout={() => {}} />);

        await userEvent.click(screen.getAllByRole('button', { name: /\+ Buat Jadwal CBT/i })[0]);

        const mapelSelect = screen.getByRole('combobox', { name: /Mata Pelajaran/i });
        await userEvent.click(mapelSelect);
        await userEvent.click(screen.getByRole('option', { name: /Matematika \(X\)/i }));

        await waitFor(() => {
            expect(screen.getByText('Soal esai tenses tanpa lematisasi')).toBeInTheDocument();
        });

        expect(screen.getAllByText(/🔤 Tanpa Lematisasi/i)).toHaveLength(1);
        expect(screen.getAllByText(/✍️ Koreksi Manual/i)).toHaveLength(1);
    });

    it('warns before closing Buat Jadwal CBT modal when form has unsaved input and allows continuing or exiting', async () => {
        render(<GuruJadwalCbtPage session={mockSession} onLogout={() => {}} />);

        // 1. Buka modal tanpa mengubah apa pun -> klik silang langsung menutup tanpa popup
        await userEvent.click(screen.getAllByRole('button', { name: /\+ Buat Jadwal CBT/i })[0]);
        expect(screen.getByText('Buat Jadwal Asesmen (CBT)')).toBeInTheDocument();

        await userEvent.click(screen.getByRole('button', { name: /Tutup modal jadwal CBT/i }));
        expect(screen.queryByTestId('modal-konfirmasi-keluar-jadwal')).not.toBeInTheDocument();
        expect(screen.queryByText('Buat Jadwal Asesmen (CBT)')).not.toBeInTheDocument();

        // 2. Buka lagi lalu isi Label Ujian -> klik silang memunculkan popup peringatan
        await userEvent.click(screen.getAllByRole('button', { name: /\+ Buat Jadwal CBT/i })[0]);
        const labelInput = screen.getByPlaceholderText(/Contoh: Soal UTS Genap/i);
        await userEvent.type(labelInput, 'UH Jaringan Kelas XI');

        await userEvent.click(screen.getByRole('button', { name: /Tutup modal jadwal CBT/i }));
        expect(screen.getByTestId('modal-konfirmasi-keluar-jadwal')).toBeInTheDocument();
        expect(screen.getByText('Pembuatan Jadwal CBT Belum Selesai')).toBeInTheDocument();

        // 3. Pilih "Lanjutkan Membuat Jadwal" -> popup hilang, modal & isian tetap terjaga
        await userEvent.click(screen.getByTestId('btn-lanjutkan-jadwal'));
        expect(screen.queryByTestId('modal-konfirmasi-keluar-jadwal')).not.toBeInTheDocument();
        expect(screen.getByText('Buat Jadwal Asesmen (CBT)')).toBeInTheDocument();
        expect(labelInput).toHaveValue('UH Jaringan Kelas XI');

        // 4. Klik Batal -> popup muncul lagi -> pilih "Tetap Keluar" -> modal benar-benar tertutup
        await userEvent.click(screen.getByRole('button', { name: /^Batal$/i }));
        expect(screen.getByTestId('modal-konfirmasi-keluar-jadwal')).toBeInTheDocument();

        await userEvent.click(screen.getByTestId('btn-tetap-keluar-jadwal'));
        expect(screen.queryByTestId('modal-konfirmasi-keluar-jadwal')).not.toBeInTheDocument();
        expect(screen.queryByText('Buat Jadwal Asesmen (CBT)')).not.toBeInTheDocument();
    });
});
