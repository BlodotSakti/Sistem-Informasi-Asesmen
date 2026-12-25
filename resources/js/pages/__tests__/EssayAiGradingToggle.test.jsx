import React, { useState } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import BankSoalForm from '../../components/ui/BankSoalForm';
import { parseBankSoalExcelRows } from '../../lib/bankSoalExcel';
import { classifySoalStatus, summarizeSoalStatuses } from '../../lib/soalHelpers';
import SiswaCbtHistoryPage from '../SiswaCbtHistoryPage';

vi.mock('../../lib/api', () => ({
    apiFetch: vi.fn(),
    getMediaUrl: vi.fn((val) => val || null),
}));

vi.mock('../../components/layout/DashboardLayout', () => ({
    default: ({ children, title }) => <div data-testid="layout"><h1>{title}</h1>{children}</div>,
}));

vi.mock('../../components/ui/StatCard', () => ({
    default: ({ label, value }) => <div data-testid={`stat-${label}`}>{label}: {value}</div>,
}));

describe('Essay AI Grading Toggle in BankSoalForm (Admin & Shared)', () => {
    function ControlledBankSoalForm({ initialJenis = 'esai', initialUseAi = true, initialUseLemmatization = true }) {
        const [bankForm, setBankForm] = useState({
            id_mapel: '1',
            isi_soal: 'Tuliskan opini Anda mengenai literasi digital.',
            jenis_soal: initialJenis,
            opsi_jawaban: ['', '', '', ''],
            gambar_opsi: [null, null, null, null],
            kunci_jawaban: '',
            kunci_jawaban_kompleks: [],
            pasangan_menjodohkan: [],
            pengecoh_menjodohkan: [],
            topik_materi: 'Argumentasi',
            paket_soal: '',
            level_kognitif: 'C5',
            gambar_soal: null,
            hapus_gambar: false,
            gambar_soal_url: null,
            audio_soal: null,
            hapus_audio: false,
            audio_soal_url: null,
            batas_putar_audio: '',
            use_ai_grading: initialUseAi,
            use_lemmatization: initialUseLemmatization,
            keywords: '',
            rule_weight: 0.5,
            lsa_weight: 0.5,
            use_math: false,
            math_steps: '',
            math_weight: 0,
            tgate: 0,
            required_keywords_count: '',
        });

        return (
            <BankSoalForm
                bankForm={bankForm}
                setBankForm={setBankForm}
                mapelOptions={[{ id_mapel: 1, nama_mapel: 'Bahasa Indonesia', tingkat: 'XI' }]}
                onSubmit={(e) => e.preventDefault()}
                onCancel={() => {}}
                isEditing={false}
            />
        );
    }

    it('shows AI grading toggle below Kunci Jawaban only for essay and hides AI fields when turned OFF', () => {
        render(<ControlledBankSoalForm initialJenis="esai" initialUseAi={true} />);

        const toggleBtn = screen.getByTestId('toggle-essay-ai-grading');
        expect(toggleBtn).toHaveAttribute('aria-checked', 'true');
        expect(screen.getByText(/Kata Kunci Penilaian AI/i)).toBeInTheDocument();
        expect(screen.getByText(/Gunakan Penilaian Matematis/i)).toBeInTheDocument();

        const kunciInput = screen.getByLabelText(/^Kunci Jawaban$/i);
        expect(kunciInput).toBeRequired();

        // Nonaktifkan penilaian AI Esai
        fireEvent.click(toggleBtn);

        expect(toggleBtn).toHaveAttribute('aria-checked', 'false');
        expect(screen.getByText(/✍️ Koreksi Manual Guru/i)).toBeInTheDocument();
        expect(screen.getByText(/Nonaktif \(Koreksi Manual\):/i)).toBeInTheDocument();
        expect(screen.queryByText(/Kata Kunci Penilaian AI/i)).not.toBeInTheDocument();
        expect(screen.queryByText(/Gunakan Penilaian Matematis/i)).not.toBeInTheDocument();

        // Kunci Jawaban berubah menjadi opsional (rubrik panduan guru)
        const kunciOptional = screen.getByLabelText(/Kunci \/ Rubrik Panduan Penilaian Guru/i);
        expect(kunciOptional).not.toBeRequired();
        expect(screen.queryByTestId('checkbox-essay-lemmatization')).not.toBeInTheDocument();
    });

    it('renders lemmatization checkbox below AI grading panel with grammar/tenses note and toggles cleanly', () => {
        render(<ControlledBankSoalForm initialJenis="esai" initialUseAi={true} initialUseLemmatization={true} />);

        const lemmaCheckbox = screen.getByTestId('checkbox-essay-lemmatization');
        expect(lemmaCheckbox).toBeChecked();
        expect(screen.getByText(/Aktifkan Lematisasi \(Tahap Preprocessing AI\)/i)).toBeInTheDocument();
        expect(
            screen.getByText(/Jika soal bertipe pengecekan tata bahasa \(misalnya: tenses\), silahkan dinonaktifkan\./i)
        ).toBeInTheDocument();
        expect(screen.getByText(/✓ Lematisasi Aktif/i)).toBeInTheDocument();

        // Matikan lematisasi
        fireEvent.click(lemmaCheckbox);
        expect(lemmaCheckbox).not.toBeChecked();
        expect(screen.getByText(/🔤 Tanpa Lematisasi/i)).toBeInTheDocument();

        // Nonaktifkan AI Grading -> checkbox lematisasi ikut disembunyikan
        fireEvent.click(screen.getByTestId('toggle-essay-ai-grading'));
        expect(screen.queryByTestId('checkbox-essay-lemmatization')).not.toBeInTheDocument();

        // Aktifkan kembali AI Grading -> checkbox lematisasi muncul lagi dengan state sebelumnya
        fireEvent.click(screen.getByTestId('toggle-essay-ai-grading'));
        expect(screen.getByTestId('checkbox-essay-lemmatization')).not.toBeChecked();
    });

    it('does not render AI grading toggle for non-essay question types', () => {
        render(<ControlledBankSoalForm initialJenis="pilihan_ganda" initialUseAi={true} />);
        expect(screen.queryByTestId('toggle-essay-ai-grading')).not.toBeInTheDocument();
        expect(screen.queryByTestId('checkbox-essay-lemmatization')).not.toBeInTheDocument();
    });
});

describe('Excel Parser for Penilaian AI Esai', () => {
    const mapelList = [{ id_mapel: 10, nama_mapel: 'Bahasa Indonesia', tingkat: 'X' }];

    it('accepts manual essay with empty Kunci Jawaban when Penilaian AI Esai is Tidak/Manual', () => {
        const rows = [
            {
                'Mata Pelajaran': 'Bahasa Indonesia (X)',
                'Isi Soal': 'Bagaimana pendapat Anda tentang buku cetak vs e-book?',
                'Jenis Soal': 'Esai',
                'Kunci Jawaban': '',
                'Topik Materi': 'Opini',
                'Level Kognitif Bloom': 'C5',
                'Penilaian AI Esai (Ya/Tidak)': 'Tidak',
            },
            {
                'Mata Pelajaran': 'Bahasa Indonesia (X)',
                'Isi Soal': 'Jelaskan definisi puisi!',
                'Jenis Soal': 'Esai',
                'Kunci Jawaban': 'Karya sastra yang terikat irama dan rima.',
                'Topik Materi': 'Puisi',
                'Level Kognitif Bloom': 'C2',
                'Penilaian AI Esai (Ya/Tidak)': 'Ya',
            },
            {
                'Mata Pelajaran': 'Bahasa Indonesia (X)',
                'Isi Soal': 'Soal AI tanpa kunci (harus ditolak)',
                'Jenis Soal': 'Esai',
                'Kunci Jawaban': '',
                'Topik Materi': 'Puisi',
                'Level Kognitif Bloom': 'C2',
                'Penilaian AI Esai (Ya/Tidak)': 'Ya',
            },
        ];

        const { mapelGroup, skippedRows } = parseBankSoalExcelRows(rows, mapelList);
        expect(mapelGroup[10]).toHaveLength(2);
        expect(mapelGroup[10][0].use_ai_grading).toBe(false);
        expect(mapelGroup[10][0].kunci_jawaban).toBe('');
        expect(mapelGroup[10][1].use_ai_grading).toBe(true);
        expect(skippedRows).toHaveLength(1);
        expect(skippedRows[0]).toMatch(/Kunci Jawaban.*kosong/i);
    });

    it('parses Lematisasi (Ya/Tidak) column from Excel with default true', () => {
        const rows = [
            {
                'Mata Pelajaran': 'Bahasa Indonesia (X)',
                'Isi Soal': 'Ubah ke Past Tense: She goes to school.',
                'Jenis Soal': 'Esai',
                'Kunci Jawaban': 'She went to school.',
                'Topik Materi': 'Tenses',
                'Level Kognitif Bloom': 'C3',
                'Penilaian AI Esai (Ya/Tidak)': 'Ya',
                'Lematisasi (Ya/Tidak)': 'Tidak',
            },
            {
                'Mata Pelajaran': 'Bahasa Indonesia (X)',
                'Isi Soal': 'Jelaskan gagasan utama paragraf tersebut!',
                'Jenis Soal': 'Esai',
                'Kunci Jawaban': 'Gagasan utama adalah ide pokok paragraf.',
                'Topik Materi': 'Paragraf',
                'Level Kognitif Bloom': 'C2',
                'Penilaian AI Esai (Ya/Tidak)': 'Ya',
            },
        ];

        const { mapelGroup, skippedRows } = parseBankSoalExcelRows(rows, mapelList);
        expect(skippedRows).toHaveLength(0);
        expect(mapelGroup[10]).toHaveLength(2);
        expect(mapelGroup[10][0].use_lemmatization).toBe(false);
        expect(mapelGroup[10][1].use_lemmatization).toBe(true);
    });
});

describe('Manual Essay Status Classification & Siswa Review Display', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('classifies pending manual essay as menunggu rather than salah', () => {
        const items = [
            { skor_diperoleh: 20, bobot_nilai: 20, is_correct: true, menunggu_koreksi_manual: false },
            { skor_diperoleh: 0, bobot_nilai: 40, is_correct: false, menunggu_koreksi_manual: true },
            { skor_diperoleh: 0, bobot_nilai: 40, is_correct: false, menunggu_koreksi_manual: false },
        ];

        expect(classifySoalStatus(items[0])).toBe('benar');
        expect(classifySoalStatus(items[1])).toBe('menunggu');
        expect(classifySoalStatus(items[2])).toBe('salah');

        const summary = summarizeSoalStatuses(items);
        expect(summary).toEqual({ benar: 1, sebagian: 0, salah: 1, menunggu: 1, total: 3 });
    });

    it('renders Menunggu Koreksi Guru card and banner in SiswaCbtHistoryPage review modal', async () => {
        const { apiFetch } = await import('../../lib/api');
        apiFetch.mockImplementation((url) => {
            if (url.includes('/review')) {
                return Promise.resolve({
                    sesi: {
                        id_sesi: 5,
                        mata_pelajaran: 'Bahasa Indonesia',
                        kelas: 'XI IPS 1',
                        jenis_asesmen: 'ujian',
                        tipe_soal: 'Esai Opini',
                        waktu_mulai: '2026-06-01T08:00:00Z',
                        durasi_menit: 60,
                        tampilkan_kunci: true,
                    },
                    total_skor: 50,
                    total_bobot: 100,
                    jumlah_benar: 1,
                    jumlah_soal: 2,
                    soal: [
                        { id_detail: 1, isi_soal: 'PG 1', jenis_soal: 'pilihan_ganda', opsi_jawaban: ['A', 'B'], kunci_jawaban: 'A', jawaban_siswa: 'A', bobot_nilai: 50, skor_diperoleh: 50, is_correct: true },
                        { id_detail: 2, isi_soal: 'Opini Anda?', jenis_soal: 'esai', kunci_jawaban: '', use_ai_grading: false, menunggu_koreksi_manual: true, jawaban_siswa: 'Pendapat saya sangat positif.', bobot_nilai: 50, skor_diperoleh: 0, is_correct: false },
                    ],
                });
            }
            return Promise.resolve({
                tahun_ajaran_options: ['2026/2027'],
                data: [
                    {
                        id_sesi: 5,
                        mata_pelajaran: 'Bahasa Indonesia',
                        kelas: 'XI IPS 1',
                        tahun_ajaran: '2026/2027',
                        tipe_soal: 'Esai Opini',
                        jenis_asesmen: 'ujian',
                        waktu_mulai: '2026-06-01T08:00:00Z',
                        durasi_menit: 60,
                        jumlah_soal: 2,
                        jumlah_dijawab: 2,
                        jumlah_benar: 1,
                        total_skor: 50,
                        total_bobot: 100,
                        submitted_at: '2026-06-01T09:00:00Z',
                        has_analisis: false,
                    },
                ],
            });
        });

        render(<SiswaCbtHistoryPage session={{ token: 't', user: { role: 'siswa' } }} onLogout={() => {}} />);

        await waitFor(() => {
            expect(screen.getByText('Review')).toBeInTheDocument();
        });

        fireEvent.click(screen.getByText('Review'));

        await waitFor(() => {
            expect(screen.getByTestId('review-banner-menunggu-koreksi')).toBeInTheDocument();
        });

        expect(screen.getByTestId('review-summary-benar')).toHaveTextContent('1');
        expect(screen.getByTestId('review-summary-menunggu')).toHaveTextContent('1');
        expect(screen.getByTestId('review-summary-salah')).toHaveTextContent('0');
        expect(screen.getAllByText(/⏳ Menunggu Koreksi Guru/i).length).toBeGreaterThanOrEqual(2);
    });
});
