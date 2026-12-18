import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import SiswaCbtPage from '../SiswaCbtPage';

const mockSession = {
    token: 'mock-token',
    user: {
        id_pengguna: 10,
        role: 'siswa',
        profile: { id_siswa: 77 },
    },
};

const STORAGE_KEY = 'cbt-jawaban-77-1';

const mockFetchData = {
    sesi: {
        id_sesi: 1,
        waktu_mulai: new Date().toISOString(),
        waktu_selesai: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
        durasi_menit: 60,
        mata_pelajaran: 'Matematika',
        jenis_asesmen: 'Ujian Akhir Semester',
        tipe_soal: 'Campuran',
    },
    soal: [
        {
            id_detail: 101,
            jenis_soal: 'pilihan_ganda',
            isi_soal: 'Berapa 1 + 1?',
            opsi_jawaban: ['1', '2', '3', '4'],
            bobot_nilai: 10,
        },
        {
            id_detail: 102,
            jenis_soal: 'esai',
            isi_soal: 'Jelaskan teori relativitas',
            bobot_nilai: 20,
        },
    ],
    jawaban_tersimpan: [],
};

const mockSubmitResponse = {
    message: 'Ujian berhasil disubmit',
    total_skor: 10,
    total_bobot: 30,
    jumlah_soal: 2,
    jumlah_benar: 1,
    jumlah_salah: 1,
    mata_pelajaran: 'Matematika',
    jenis_asesmen: 'Ujian Akhir Semester',
    detail_hasil: [
        {
            id_detail: 101,
            isi_soal: 'Berapa 1 + 1?',
            jenis_soal: 'pilihan_ganda',
            jawaban_siswa: '2',
            kunci_jawaban: '2',
            is_correct: true,
            bobot_nilai: 10,
            skor_diperoleh: 10,
        },
        {
            id_detail: 102,
            isi_soal: 'Jelaskan teori relativitas',
            jenis_soal: 'esai',
            jawaban_siswa: 'E=mc^2',
            kunci_jawaban: '',
            is_correct: false,
            bobot_nilai: 20,
            skor_diperoleh: 0,
        },
    ],
    analisis_diagnostik: {
        id_analisis: 1,
        skor_total: 10,
        narasi_kekuatan: 'Siswa menunjukkan pemahaman yang baik pada soal pilihan ganda.',
        narasi_kelemahan: 'Siswa perlu meningkatkan kemampuan di soal essay.',
        tanggal_generate: '2025-06-01T10:00:00Z',
        rekap_kognitif: {
            C1: { jumlah_soal: 1, jumlah_benar: 1, skor_diperoleh: 10, bobot_total: 10, persentase: 100 },
            C2: { jumlah_soal: 1, jumlah_benar: 0, skor_diperoleh: 0, bobot_total: 20, persentase: 0 },
            C3: { jumlah_soal: 0, jumlah_benar: 0, skor_diperoleh: 0, bobot_total: 0, persentase: 0 },
            C4: { jumlah_soal: 0, jumlah_benar: 0, skor_diperoleh: 0, bobot_total: 0, persentase: 0 },
            C5: { jumlah_soal: 0, jumlah_benar: 0, skor_diperoleh: 0, bobot_total: 0, persentase: 0 },
            C6: { jumlah_soal: 0, jumlah_benar: 0, skor_diperoleh: 0, bobot_total: 0, persentase: 0 },
        },
    },
};

async function enterExamMode() {
    await waitFor(() => {
        expect(screen.getByText('Mode Keamanan Ujian')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /Saya Mengerti, Mulai Ujian/i }));
    await waitFor(() => {
        expect(screen.getByText('Berapa 1 + 1?')).toBeInTheDocument();
    });
}

async function submitExamViaUi() {
    fireEvent.click(screen.getByRole('button', { name: /Kumpulkan Jawaban/i }));
    await waitFor(() => {
        expect(screen.getByRole('button', { name: /Selesai Ujian/i })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /Selesai Ujian/i }));
    await waitFor(() => {
        expect(screen.getByText('Akhiri Ujian?')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /Ya, Kumpulkan/i }));
    await waitFor(() => {
        expect(screen.getByText('Ujian Selesai!')).toBeInTheDocument();
    });
}

describe('SiswaCbtPage Component', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        localStorage.clear();
        sessionStorage.clear();
        document.documentElement.requestFullscreen = vi.fn().mockResolvedValue(undefined);

        global.fetch = vi.fn((url) => {
            const urlStr = String(url);
            if (urlStr.includes('/save-answer')) {
                return Promise.resolve({
                    ok: true,
                    json: () => Promise.resolve({ message: 'Jawaban tersimpan' }),
                });
            }
            if (urlStr.includes('/submit')) {
                return Promise.resolve({
                    ok: true,
                    json: () => Promise.resolve(mockSubmitResponse),
                });
            }
            if (urlStr.includes('/log-pelanggaran')) {
                return Promise.resolve({
                    ok: true,
                    json: () => Promise.resolve({ message: 'Logged' }),
                });
            }
            return Promise.resolve({
                ok: true,
                json: () => Promise.resolve(mockFetchData),
            });
        });

        global.alert = vi.fn();
    });

    afterEach(() => {
        localStorage.clear();
        sessionStorage.clear();
    });

    it('renders loading state initially', () => {
        render(<SiswaCbtPage session={mockSession} idSesi={1} onLogout={() => {}} />);
        expect(screen.getByText(/Memuat Soal Ujian.../i)).toBeInTheDocument();
    });

    it('renders questions and allows answering after accepting exam security mode', async () => {
        render(<SiswaCbtPage session={mockSession} idSesi={1} onLogout={() => {}} />);

        await enterExamMode();

        const option2 = screen.getByDisplayValue('2');
        fireEvent.click(option2);
        expect(option2).toBeChecked();

        const nextButton = screen.getByText(/Selanjutnya/i);
        fireEvent.click(nextButton);

        await waitFor(() => {
            expect(screen.getByText('Jelaskan teori relativitas')).toBeInTheDocument();
        });

        const textarea = screen.getByPlaceholderText(/Ketikkan jawaban essay Anda di sini.../i);
        fireEvent.change(textarea, { target: { value: 'E=mc^2' } });
        expect(textarea.value).toBe('E=mc^2');
    });

    it('saves answers to student-scoped localStorage when answering', async () => {
        render(<SiswaCbtPage session={mockSession} idSesi={1} onLogout={() => {}} />);

        await enterExamMode();

        const option2 = screen.getByDisplayValue('2');
        fireEvent.click(option2);

        await waitFor(() => {
            const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
            expect(stored['101']).toBe('2');
        });
    });

    it('restores answers from student-scoped localStorage on mount', async () => {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ '101': '3' }));

        render(<SiswaCbtPage session={mockSession} idSesi={1} onLogout={() => {}} />);

        await enterExamMode();

        const option3 = screen.getByDisplayValue('3');
        expect(option3).toBeChecked();
    });

    it('shows result screen after submit via confirmation modal', async () => {
        render(<SiswaCbtPage session={mockSession} idSesi={1} onLogout={() => {}} />);

        await enterExamMode();
        await submitExamViaUi();

        expect(screen.getByTestId('cbt-result-hero-score')).toHaveTextContent('10');
        expect(screen.queryByText('33.33%')).not.toBeInTheDocument();
        expect(screen.getByText('10.00')).toBeInTheDocument();
        expect(screen.getByText('Kembali ke Dashboard')).toBeInTheDocument();
    });

    it('shows current attempt score without percent sign in blue circle even when highest score from attempt 1 is kept', async () => {
        global.fetch = vi.fn((url) => {
            const urlStr = String(url);
            if (urlStr.includes('/submit')) {
                return Promise.resolve({
                    ok: true,
                    json: () => Promise.resolve({
                        ...mockSubmitResponse,
                        total_skor: 93.75,
                        skor_percobaan_ini: 58.33,
                        total_bobot: 100,
                        jumlah_soal: 4,
                        jumlah_benar: 3,
                        jumlah_salah: 1,
                        jumlah_benar_percobaan_ini: 2,
                        jumlah_salah_percobaan_ini: 2,
                        percobaan_ke: 2,
                        percobaan_tertinggi: 1,
                        percobaan_dipakai: 1,
                        sesi: {
                            tampilkan_kunci: true,
                            acak_opsi: false,
                            is_susulan: false,
                            metode_penilaian: 'tertinggi',
                        },
                    }),
                });
            }
            return Promise.resolve({
                ok: true,
                json: () => Promise.resolve(mockFetchData),
            });
        });

        render(<SiswaCbtPage session={mockSession} idSesi={1} onLogout={() => {}} />);

        await enterExamMode();
        await submitExamViaUi();

        expect(screen.getByTestId('cbt-result-hero-score')).toHaveTextContent('58.33');
        expect(screen.getByTestId('cbt-result-hero-score').textContent).not.toContain('%');
        expect(screen.getByText(/Nilai Tertinggi Digunakan \(Percobaan ke-1\)/i)).toBeInTheDocument();
        expect(screen.getByText('93.75')).toBeInTheDocument();
        expect(screen.queryByTestId('summary-card-sebagian')).not.toBeInTheDocument();
    });

    it('shows adaptive Sebagian Benar summary card when partial scores exist so Benar + Sebagian + Salah equals Total', async () => {
        global.fetch = vi.fn((url) => {
            const urlStr = String(url);
            if (urlStr.includes('/submit')) {
                return Promise.resolve({
                    ok: true,
                    json: () => Promise.resolve({
                        ...mockSubmitResponse,
                        total_skor: 85.42,
                        skor_percobaan_ini: 85.42,
                        total_bobot: 100,
                        jumlah_soal: 4,
                        jumlah_benar: 2,
                        jumlah_salah: 2,
                        jumlah_benar_percobaan_ini: 2,
                        jumlah_salah_percobaan_ini: 2,
                        percobaan_ke: 1,
                        detail_hasil: [
                            { id_detail: 101, isi_soal: 'Soal 1', jenis_soal: 'pilihan_ganda', bobot_nilai: 25, skor_diperoleh: 25, is_correct: true },
                            { id_detail: 102, isi_soal: 'Soal 2', jenis_soal: 'menjodohkan', bobot_nilai: 25, skor_diperoleh: 18.75, is_correct: false },
                            { id_detail: 103, isi_soal: 'Soal 3', jenis_soal: 'benar_salah', bobot_nilai: 25, skor_diperoleh: 25, is_correct: true },
                            { id_detail: 104, isi_soal: 'Soal 4', jenis_soal: 'menjodohkan', bobot_nilai: 25, skor_diperoleh: 16.67, is_correct: false },
                        ],
                    }),
                });
            }
            return Promise.resolve({
                ok: true,
                json: () => Promise.resolve(mockFetchData),
            });
        });

        render(<SiswaCbtPage session={mockSession} idSesi={1} onLogout={() => {}} />);

        await enterExamMode();
        await submitExamViaUi();

        expect(screen.getByTestId('cbt-result-hero-score')).toHaveTextContent('85.42');
        expect(screen.getByTestId('summary-card-benar')).toHaveTextContent('2');
        expect(screen.getByTestId('summary-card-sebagian')).toHaveTextContent('2');
        expect(screen.getByTestId('summary-card-sebagian')).toHaveTextContent('Sebagian Benar');
        expect(screen.getByTestId('summary-card-salah')).toHaveTextContent('0');
        expect(screen.getByTestId('summary-card-total')).toHaveTextContent('4');
    });

    it('clears localStorage after successful submit', async () => {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ '101': '2' }));

        render(<SiswaCbtPage session={mockSession} idSesi={1} onLogout={() => {}} />);

        await enterExamMode();
        await submitExamViaUi();

        expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
    });

    it('displays AI diagnostic analysis on result screen', async () => {
        render(<SiswaCbtPage session={mockSession} idSesi={1} onLogout={() => {}} />);

        await enterExamMode();
        await submitExamViaUi();

        expect(screen.getByText('Laporan Analisis Diagnostik AI')).toBeInTheDocument();
        expect(screen.getByText('Siswa menunjukkan pemahaman yang baik pada soal pilihan ganda.')).toBeInTheDocument();
        expect(screen.getByText('Siswa perlu meningkatkan kemampuan di soal essay.')).toBeInTheDocument();
        expect(screen.getByText('Kekuatan')).toBeInTheDocument();
        expect(screen.getByText('Area Peningkatan')).toBeInTheDocument();
    });
});
