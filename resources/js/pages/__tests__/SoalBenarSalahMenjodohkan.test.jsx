import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { parseBankSoalExcelRows } from '../../lib/bankSoalExcel';
import BankSoalForm from '../../components/ui/BankSoalForm';
import SiswaCbtPage from '../SiswaCbtPage';

describe('Soal Benar Salah & Mencocokkan (Excel Parser, Form, & CBT Siswa)', () => {
    beforeEach(() => {
        vi.restoreAllMocks();
        localStorage.clear();
        sessionStorage.clear();
    });

    it('parses Benar Salah and Mencocokkan rows cleanly from Excel data', () => {
        const mapelList = [
            { id_mapel: 7, nama_mapel: 'Informatika', tingkat: 'X', nama_lengkap: 'Informatika (X)' },
        ];

        const rows = [
            {
                __rowNum__: 1,
                'Mata Pelajaran': 'Informatika (X)',
                'Isi Soal': 'CPU adalah otak pemrosesan komputer.',
                'Jenis Soal': 'Benar Salah',
                'Kunci Jawaban': 'Benar',
                'Topik Materi': 'Hardware',
                'Level Kognitif Bloom': 'C1',
            },
            {
                __rowNum__: 2,
                'Mata Pelajaran': 'Informatika (X)',
                'Isi Soal': 'Pasangkan perangkat keras berikut!',
                'Opsi A': 'CPU => Pemroses data',
                'Opsi B': 'RAM => Memori sementara',
                'Opsi C': 'SSD => Penyimpanan permanen',
                'Opsi D': '=> Pengecoh Printer',
                'Kunci Jawaban': '',
                'Jenis Soal': 'Mencocokkan',
                'Topik Materi': 'Hardware',
                'Level Kognitif Bloom': 'C2',
            },
            {
                __rowNum__: 3,
                'Mata Pelajaran': 'Informatika (X)',
                'Isi Soal': 'Soal BS invalid',
                'Jenis Soal': 'Benar Salah',
                'Kunci Jawaban': 'Tidak Tahu',
                'Topik Materi': 'Hardware',
                'Level Kognitif Bloom': 'C1',
            },
            {
                __rowNum__: 4,
                'Mata Pelajaran': 'Informatika (X)',
                'Isi Soal': 'Soal Mencocokkan kurang dari 2 pasangan',
                'Opsi A': 'CPU => Pemroses data',
                'Jenis Soal': 'Mencocokkan',
                'Topik Materi': 'Hardware',
                'Level Kognitif Bloom': 'C2',
            },
        ];

        const { mapelGroup, skippedRows } = parseBankSoalExcelRows(rows, mapelList);

        expect(mapelGroup[7]).toHaveLength(2);
        expect(skippedRows).toHaveLength(2);

        // Benar Salah
        expect(mapelGroup[7][0].jenis_soal).toBe('benar_salah');
        expect(mapelGroup[7][0].opsi_jawaban).toEqual(['Benar', 'Salah']);
        expect(mapelGroup[7][0].kunci_jawaban).toBe('Benar');

        // Mencocokkan + pengecoh
        expect(mapelGroup[7][1].jenis_soal).toBe('menjodohkan');
        expect(mapelGroup[7][1].opsi_jawaban).toEqual({
            kiri: ['CPU', 'RAM', 'SSD'],
            kanan: ['Pemroses data', 'Memori sementara', 'Penyimpanan permanen', 'Pengecoh Printer'],
        });
        expect(JSON.parse(mapelGroup[7][1].kunci_jawaban)).toEqual({
            CPU: 'Pemroses data',
            RAM: 'Memori sementara',
            SSD: 'Penyimpanan permanen',
        });
    });

    it('renders Benar/Salah and Mencocokkan editors in BankSoalForm', async () => {
        function Wrapper() {
            const [bankForm, setBankForm] = React.useState({
                id_mapel: '1',
                isi_soal: '',
                jenis_soal: 'pilihan_ganda',
                opsi_jawaban: ['', '', '', ''],
                kunci_jawaban: '',
                kunci_jawaban_kompleks: [],
                pasangan_menjodohkan: [{ kiri: '', kanan: '' }, { kiri: '', kanan: '' }],
                pengecoh_menjodohkan: [],
                topik_materi: 'Hardware',
                paket_soal: '',
                level_kognitif: 'C1',
            });
            return (
                <BankSoalForm
                    bankForm={bankForm}
                    setBankForm={setBankForm}
                    mapelOptions={[{ id_mapel: 1, nama_mapel: 'Informatika', nama_lengkap: 'Informatika (X)' }]}
                    onSubmit={(e) => e.preventDefault()}
                    isEditing={false}
                />
            );
        }

        render(<Wrapper />);

        const jenisSelect = screen.getByRole('combobox', { name: /Jenis Soal/i });

        // Buka dropdown custom Jenis Soal dan pilih Benar / Salah
        await userEvent.click(jenisSelect);
        expect(screen.getByRole('listbox', { name: /Jenis Soal/i })).toBeInTheDocument();
        expect(screen.getByText(/Satu pernyataan tunggal bernilai Benar atau Salah/i)).toBeInTheDocument();
        await userEvent.click(screen.getByRole('option', { name: /Benar \/ Salah/i }));
        expect(screen.getByRole('button', { name: /Benar/i })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /Salah/i })).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: /Salah/i }));
        expect(screen.getByRole('button', { name: /Salah/i })).toHaveAttribute('aria-pressed', 'true');

        // Buka dropdown custom Jenis Soal dan pilih Mencocokkan
        await userEvent.click(jenisSelect);
        await userEvent.click(screen.getByRole('option', { name: /Mencocokkan/i }));
        expect(screen.getByText(/Daftar Pasangan Soal Mencocokkan/i)).toBeInTheDocument();
        expect(screen.getByPlaceholderText('Contoh: Item kiri 1')).toBeInTheDocument();
        expect(screen.getByPlaceholderText('Contoh: Jawaban kanan 1')).toBeInTheDocument();

        await userEvent.click(screen.getByRole('button', { name: /\+ Tambah Pasangan/i }));
        expect(screen.getByPlaceholderText('Contoh: Item kiri 3')).toBeInTheDocument();

        await userEvent.click(screen.getByRole('button', { name: /\+ Tambah Pengecoh Kanan/i }));
        expect(screen.getByPlaceholderText('Teks pengecoh 1')).toBeInTheDocument();

        // Uji dropdown Level Kognitif Bloom (terbuka, pilih C4, dan tutup via Escape)
        const bloomSelect = screen.getByRole('combobox', { name: /Level Kognitif Bloom/i });
        await userEvent.click(bloomSelect);
        expect(screen.getByRole('option', { name: /C4 — Menganalisis/i })).toBeInTheDocument();
        await userEvent.click(screen.getByRole('option', { name: /C4 — Menganalisis/i }));
        expect(bloomSelect).toHaveTextContent('C4 — Menganalisis');

        await userEvent.click(bloomSelect);
        expect(screen.getByRole('listbox', { name: /Level Kognitif Bloom/i })).toBeInTheDocument();
        await userEvent.keyboard('{Escape}');
        expect(screen.queryByRole('listbox', { name: /Level Kognitif Bloom/i })).not.toBeInTheDocument();
    });

    it('renders Benar/Salah and Mencocokkan questions interactively on SiswaCbtPage', async () => {
        const mockExamPayload = {
            sesi: {
                id_sesi: 99,
                tipe_soal: 'Ujian Tipe Baru',
                jenis_asesmen: 'ujian',
                durasi_menit: 60,
                mata_pelajaran: 'Informatika',
            },
            soal: [
                {
                    id_detail: 501,
                    jenis_soal: 'benar_salah',
                    isi_soal: 'RAM menyimpan data secara permanen.',
                    opsi_jawaban: ['Benar', 'Salah'],
                    bobot_nilai: 20,
                },
                {
                    id_detail: 502,
                    jenis_soal: 'menjodohkan',
                    isi_soal: 'Pasangkan komponen komputer berikut!',
                    opsi_jawaban: {
                        kiri: ['CPU', 'RAM'],
                        kanan: ['Memori sementara', 'Pemroses data'],
                    },
                    bobot_nilai: 80,
                },
            ],
            jawaban_tersimpan: [],
        };

        global.fetch = vi.fn().mockImplementation(async (url) => {
            if (String(url).includes('/save-answer')) {
                return { ok: true, json: async () => ({ message: 'Jawaban tersimpan' }) };
            }
            return { ok: true, json: async () => mockExamPayload };
        });

        render(
            <SiswaCbtPage
                session={{ token: 'tok', user: { id_pengguna: 5, nama_lengkap: 'Siswa Uji', profile: { id_siswa: 5 } } }}
                onLogout={() => {}}
                idSesi={99}
            />
        );

        // Klik tombol persetujuan Mode Keamanan Ujian terlebih dahulu
        await waitFor(() => expect(screen.getByRole('button', { name: /Saya Mengerti, Mulai Ujian/i })).toBeInTheDocument());
        await userEvent.click(screen.getByRole('button', { name: /Saya Mengerti, Mulai Ujian/i }));

        // Soal 1: Benar / Salah
        await waitFor(() => expect(screen.getByText('RAM menyimpan data secara permanen.')).toBeInTheDocument());
        const salahBtn = screen.getByRole('button', { name: /Salah/i });
        await userEvent.click(salahBtn);
        expect(salahBtn).toHaveAttribute('aria-pressed', 'true');

        // Pindah ke Soal 2: Mencocokkan
        await userEvent.click(screen.getByRole('button', { name: /Selanjutnya/i }));
        await waitFor(() => expect(screen.getByText('Pasangkan komponen komputer berikut!')).toBeInTheDocument());
        expect(screen.getByText('Terpasangkan: 0/2')).toBeInTheDocument();

        const cpuSelect = screen.getByRole('combobox', { name: 'Pasangan untuk CPU' });
        const ramSelect = screen.getByRole('combobox', { name: 'Pasangan untuk RAM' });

        await userEvent.click(cpuSelect);
        await userEvent.click(screen.getByRole('option', { name: /Pemroses data/i }));
        expect(screen.getByText('Terpasangkan: 1/2')).toBeInTheDocument();

        // Buka dropdown RAM, pastikan indikator "Dipakai #1" tampil pada opsi Pemroses data
        await userEvent.click(ramSelect);
        expect(screen.getByText('Dipakai #1')).toBeInTheDocument();
        await userEvent.click(screen.getByRole('option', { name: /Memori sementara/i }));
        expect(screen.getByText('Terpasangkan: 2/2')).toBeInTheDocument();

        // Uji hapus salah satu pasangan
        await userEvent.click(screen.getByRole('button', { name: 'Hapus pasangan untuk CPU' }));
        expect(screen.getByText('Terpasangkan: 1/2')).toBeInTheDocument();
    });
});
