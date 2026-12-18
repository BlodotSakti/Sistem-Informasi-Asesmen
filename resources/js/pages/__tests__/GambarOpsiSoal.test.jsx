import React, { useState } from 'react';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import BankSoalForm from '../../components/ui/BankSoalForm';
import SiswaCbtPage from '../SiswaCbtPage';
import { BANK_SOAL_EXCEL_HEADERS, parseBankSoalExcelRows } from '../../lib/bankSoalExcel';

const SAMPLE_DATA_URI = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==';

function BankSoalFormHarness({ initialJenis = 'pilihan_ganda' }) {
    const [bankForm, setBankForm] = useState({
        id_mapel: '1',
        isi_soal: 'Perhatikan gambar pada opsi berikut.',
        jenis_soal: initialJenis,
        opsi_jawaban: ['Segitiga', 'Lingkaran'],
        gambar_opsi: [null, null],
        kunci_jawaban: 'Segitiga',
        kunci_jawaban_kompleks: ['Segitiga'],
        pasangan_menjodohkan: [
            { kiri: 'Alat Input', kanan: 'Keyboard', kiri_gambar: null, kanan_gambar: null },
            { kiri: 'Alat Output', kanan: 'Monitor', kiri_gambar: null, kanan_gambar: null },
        ],
        pengecoh_menjodohkan: [],
        topik_materi: 'Geometri',
        paket_soal: '',
        level_kognitif: 'C2',
        gambar_soal: null,
        gambar_soal_url: null,
        hapus_gambar: false,
        audio_soal: null,
        audio_soal_url: null,
        hapus_audio: false,
        batas_putar_audio: '',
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
            mapelOptions={[{ id_mapel: 1, nama_mapel: 'Matematika', tingkat: 'X' }]}
            onSubmit={(e) => e.preventDefault()}
            isEditing={false}
        />
    );
}

describe('Gambar Opsi Jawaban (Bank Soal & CBT Siswa)', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        localStorage.clear();
        sessionStorage.clear();
        if (!URL.createObjectURL) {
            URL.createObjectURL = vi.fn(() => 'blob:mock-option-image');
        } else {
            vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-option-image');
        }
    });

    it('allows uploading, zooming, and removing option images on Pilihan Ganda & Mencocokkan in BankSoalForm', async () => {
        render(<BankSoalFormHarness initialJenis="pilihan_ganda" />);

        const file = new File(['fake-png-content'], 'segitiga.png', { type: 'image/png' });
        const inputOpsiA = screen.getByLabelText('Unggah gambar Opsi A');
        fireEvent.change(inputOpsiA, { target: { files: [file] } });

        // Thumbnail dan tombol Perbesar muncul dengan URL blob utuh (tidak boleh diprefix /storage/)
        const thumbA = screen.getByAltText('Gambar Opsi A');
        expect(thumbA).toBeInTheDocument();
        expect(thumbA).toHaveAttribute('src', 'blob:mock-option-image');
        expect(screen.getByText('segitiga.png')).toBeInTheDocument();

        // Klik gambar membuka ImageLightboxModal dengan src blob utuh dan kontrol zoom 100%
        await userEvent.click(thumbA);
        expect(screen.getByText('100%')).toBeInTheDocument();
        const lightboxImgs = screen.getAllByAltText('Gambar Opsi A');
        expect(lightboxImgs.every((img) => img.getAttribute('src') === 'blob:mock-option-image')).toBe(true);
        await userEvent.click(screen.getByTitle('Perbesar (Zoom In)'));
        expect(screen.getByText('125%')).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: /Tutup/i }));

        // Hapus gambar opsi A
        await userEvent.click(screen.getByLabelText('Hapus Gambar Opsi A'));
        expect(screen.queryByAltText('Gambar Opsi A')).not.toBeInTheDocument();

        // Pindah ke jenis soal Mencocokkan dan unggah gambar sisi kiri & kanan
        const jenisSelect = screen.getByRole('combobox', { name: /Jenis Soal/i });
        await userEvent.click(jenisSelect);
        await userEvent.click(screen.getByRole('option', { name: /Mencocokkan/i }));

        const kiriFile = new File(['kiri'], 'kiri1.png', { type: 'image/png' });
        const kananFile = new File(['kanan'], 'kanan1.png', { type: 'image/png' });
        fireEvent.change(screen.getByLabelText('Unggah gambar Pernyataan Kiri 1'), { target: { files: [kiriFile] } });
        fireEvent.change(screen.getByLabelText('Unggah gambar Pasangan Kanan 1'), { target: { files: [kananFile] } });

        expect(screen.getByAltText('Gambar Pernyataan Kiri 1')).toBeInTheDocument();
        expect(screen.getByAltText('Gambar Pasangan Kanan 1')).toBeInTheDocument();
    });

    it('displays zoomable option images on SiswaCbtPage for PG and Mencocokkan without breaking answer selection', async () => {
        const mockSession = {
            token: 'tok-siswa',
            user: { id_pengguna: 20, role: 'siswa', profile: { id_siswa: 55 } },
        };

        global.fetch = vi.fn((url) => {
            if (String(url).includes('/api/siswa/cbt/77') && !String(url).includes('/jawaban')) {
                return Promise.resolve({
                    ok: true,
                    json: () => Promise.resolve({
                        sesi: {
                            id_sesi: 77,
                            mata_pelajaran: 'Informatika',
                            jenis_asesmen: 'ujian',
                            durasi_menit: 60,
                            waktu_selesai: new Date(Date.now() + 3600000).toISOString(),
                        },
                        soal: [
                            {
                                id_detail: 901,
                                jenis_soal: 'pilihan_ganda',
                                isi_soal: 'Pilih bangun ruang kubus:',
                                opsi_jawaban: ['Kubus', 'Bola'],
                                gambar_opsi: {
                                    Kubus: SAMPLE_DATA_URI,
                                    Bola: SAMPLE_DATA_URI,
                                },
                                bobot_nilai: 10,
                            },
                            {
                                id_detail: 902,
                                jenis_soal: 'menjodohkan',
                                isi_soal: 'Pasangkan gambar perangkat dengan fungsinya:',
                                opsi_jawaban: {
                                    kiri: ['Ikon 1', 'Ikon 2'],
                                    kanan: ['Keyboard', 'Monitor'],
                                },
                                gambar_opsi: {
                                    kiri: { 'Ikon 1': SAMPLE_DATA_URI },
                                    kanan: { Keyboard: SAMPLE_DATA_URI },
                                },
                                bobot_nilai: 20,
                            },
                        ],
                        jawaban: {},
                    }),
                });
            }
            return Promise.resolve({ ok: true, json: () => Promise.resolve({ ok: true }) });
        });

        render(<SiswaCbtPage session={mockSession} onLogout={() => {}} idSesi={77} />);

        const startBtn = await screen.findByRole('button', { name: /Saya Mengerti, Mulai Ujian/i });
        await userEvent.click(startBtn);

        // Soal 1 (Pilihan Ganda dengan gambar opsi)
        const kubusImg = await screen.findByAltText('Gambar Opsi A: Kubus');
        expect(kubusImg).toBeInTheDocument();
        expect(kubusImg).toHaveAttribute('src', SAMPLE_DATA_URI);

        // Zoom gambar opsi Kubus tidak memilih radio Kubus secara tidak sengaja
        const kubusRadio = screen.getByDisplayValue('Kubus');
        expect(kubusRadio).not.toBeChecked();

        await userEvent.click(kubusImg);
        expect(screen.getByText('100%')).toBeInTheDocument();
        const zoomedKubusImg = screen.getByAltText('Opsi A — Kubus');
        expect(zoomedKubusImg).toHaveAttribute('src', SAMPLE_DATA_URI);
        await userEvent.click(screen.getByTitle('Perbesar (Zoom In)'));
        expect(screen.getByText('125%')).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: /Tutup/i }));
        expect(kubusRadio).not.toBeChecked();

        // Sekarang pilih jawaban Kubus secara normal
        await userEvent.click(kubusRadio);
        expect(kubusRadio).toBeChecked();

        // Lanjut ke Soal 2 (Mencocokkan dengan gambar kiri & galeri gambar kanan)
        await userEvent.click(screen.getByRole('button', { name: /Selanjutnya/i }));
        await waitFor(() => {
            expect(screen.getByText(/Daftar Pilihan Kanan/i)).toBeInTheDocument();
        });
        expect(screen.getByAltText('Gambar pernyataan 1: Ikon 1')).toBeInTheDocument();
        const rightGalleryImg = screen.getByAltText('Pilihan A: Keyboard');
        expect(rightGalleryImg).toBeInTheDocument();

        // Zoom gambar pilihan kanan dari galeri
        await userEvent.click(rightGalleryImg);
        expect(screen.getByText('100%')).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: /Tutup/i }));

        // Pilih pasangan untuk Ikon 1 lewat FormSelect (thumbnail juga tampil di opsi)
        const combo = screen.getByRole('combobox', { name: /Pasangan untuk Ikon 1/i });
        await userEvent.click(combo);
        await userEvent.click(screen.getByRole('option', { name: /Keyboard/i }));
        expect(screen.getByAltText('Gambar pasangan terpilih: Keyboard')).toBeInTheDocument();
    });

    it('parses Excel rows with cellImages for PG (image-only & shortcut key), PG Kompleks, and Mencocokkan', () => {
        expect(BANK_SOAL_EXCEL_HEADERS).toContain('Gambar Opsi A (Opsional)');
        expect(BANK_SOAL_EXCEL_HEADERS).toContain('Gambar Pasangan A (Mencocokkan)');

        const mapelList = [{ id_mapel: 7, nama_mapel: 'Fisika', tingkat: 'XI' }];
        const rows = [
            {
                __rowNum__: 1, // Excel baris 2: PG gambar saja + shortcut kunci "B"
                'Mata Pelajaran': 'Fisika (XI)',
                'Isi Soal': 'Pilih gambar rangkaian paralel:',
                'Opsi A': '',
                'Opsi B': '',
                'Kunci Jawaban': 'B',
                'Jenis Soal': 'Pilihan Ganda',
                'Topik Materi': 'Listrik',
                'Level Kognitif Bloom': 'C2',
            },
            {
                __rowNum__: 2, // Excel baris 3: PG Kompleks teks + gambar + shortcut kunci "A, C"
                'Mata Pelajaran': 'Fisika (XI)',
                'Isi Soal': 'Pilih komponen pasif:',
                'Opsi A': 'Resistor',
                'Opsi B': 'Transistor',
                'Opsi C': 'Kapasitor',
                'Kunci Jawaban': 'A, C',
                'Jenis Soal': 'Pilihan Ganda Kompleks',
                'Topik Materi': 'Elektronika',
                'Level Kognitif Bloom': 'C3',
            },
            {
                __rowNum__: 3, // Excel baris 4: Mencocokkan dengan gambar kiri, kanan, & pengecoh
                'Mata Pelajaran': 'Fisika (XI)',
                'Isi Soal': 'Pasangkan simbol berikut:',
                'Opsi A': 'Simbol 1 => Resistor',
                'Opsi B': 'Simbol 2 => Kapasitor',
                'Opsi C': '=> Induktor',
                'Kunci Jawaban': '',
                'Jenis Soal': 'Mencocokkan',
                'Topik Materi': 'Elektronika',
                'Level Kognitif Bloom': 'C2',
            },
        ];

        const cellImages = {
            2: {
                soal: { dataUrl: SAMPLE_DATA_URI },
                opsi: { 0: { dataUrl: SAMPLE_DATA_URI }, 1: { dataUrl: SAMPLE_DATA_URI } },
                pasangan: {},
                errors: [],
            },
            3: {
                soal: null,
                opsi: { 0: { dataUrl: SAMPLE_DATA_URI }, 2: { dataUrl: SAMPLE_DATA_URI } },
                pasangan: {},
                errors: [],
            },
            4: {
                soal: null,
                opsi: { 0: { dataUrl: SAMPLE_DATA_URI } },
                pasangan: { 0: { dataUrl: SAMPLE_DATA_URI }, 2: { dataUrl: SAMPLE_DATA_URI } },
                errors: [],
            },
        };

        const { mapelGroup, skippedRows } = parseBankSoalExcelRows(rows, mapelList, { cellImages });
        expect(skippedRows).toEqual([]);
        expect(mapelGroup[7]).toHaveLength(3);

        const [pg, pgk, match] = mapelGroup[7];
        expect(pg.gambar_soal_base64).toBe(SAMPLE_DATA_URI);
        expect(pg.opsi_jawaban).toEqual(['Opsi A', 'Opsi B']);
        expect(pg.kunci_jawaban).toBe('Opsi B');
        expect(pg.gambar_opsi).toEqual({ 'Opsi A': SAMPLE_DATA_URI, 'Opsi B': SAMPLE_DATA_URI });

        expect(pgk.kunci_jawaban).toBe('Resistor, Kapasitor');
        expect(pgk.gambar_opsi).toEqual({ Resistor: SAMPLE_DATA_URI, Kapasitor: SAMPLE_DATA_URI });

        expect(match.opsi_jawaban).toEqual({
            kiri: ['Simbol 1', 'Simbol 2'],
            kanan: ['Resistor', 'Kapasitor', 'Induktor'],
        });
        expect(match.gambar_opsi).toEqual({
            kiri: { 'Simbol 1': SAMPLE_DATA_URI },
            kanan: { Resistor: SAMPLE_DATA_URI, Induktor: SAMPLE_DATA_URI },
        });
    });

    it('dynamically parses extra Excel columns beyond E (e.g. Opsi F, Opsi G, Gambar Opsi G, Gambar Pasangan G)', () => {
        const mapelList = [{ id_mapel: 7, nama_mapel: 'Fisika', tingkat: 'XI' }];
        const rows = [
            {
                __rowNum__: 1,
                'Mata Pelajaran': 'Fisika (XI)',
                'Isi Soal': 'Pilih opsi ketujuh (G):',
                'Opsi A': 'Pilihan 1',
                'Opsi B': 'Pilihan 2',
                'Opsi C': 'Pilihan 3',
                'Opsi D': 'Pilihan 4',
                'Opsi E': 'Pilihan 5',
                'Opsi F': 'Pilihan 6',
                'Opsi G': '',
                'Kunci Jawaban': 'G',
                'Jenis Soal': 'Pilihan Ganda',
                'Topik Materi': 'Dinamis',
                'Level Kognitif Bloom': 'C2',
            },
            {
                __rowNum__: 2,
                'Mata Pelajaran': 'Fisika (XI)',
                'Isi Soal': 'Pasangkan hingga 7 item:',
                'Opsi A': 'K1 => R1',
                'Opsi B': 'K2 => R2',
                'Opsi F': 'K6 => R6',
                'Opsi G': 'K7 => R7',
                'Kunci Jawaban': '',
                'Jenis Soal': 'Mencocokkan',
                'Topik Materi': 'Dinamis',
                'Level Kognitif Bloom': 'C2',
            },
        ];

        const cellImages = {
            2: {
                soal: null,
                opsi: { 5: { dataUrl: SAMPLE_DATA_URI }, 6: { dataUrl: SAMPLE_DATA_URI } },
                pasangan: {},
                errors: [],
            },
            3: {
                soal: null,
                opsi: { 6: { dataUrl: SAMPLE_DATA_URI } },
                pasangan: { 6: { dataUrl: SAMPLE_DATA_URI } },
                errors: [],
            },
        };

        const { mapelGroup, skippedRows } = parseBankSoalExcelRows(rows, mapelList, { cellImages });
        expect(skippedRows).toEqual([]);
        const [pg, match] = mapelGroup[7];

        expect(pg.opsi_jawaban).toHaveLength(7);
        expect(pg.opsi_jawaban[5]).toBe('Pilihan 6');
        expect(pg.opsi_jawaban[6]).toBe('Opsi G');
        expect(pg.kunci_jawaban).toBe('Opsi G');
        expect(pg.gambar_opsi).toEqual({
            'Pilihan 6': SAMPLE_DATA_URI,
            'Opsi G': SAMPLE_DATA_URI,
        });

        expect(match.opsi_jawaban.kiri).toEqual(['K1', 'K2', 'K6', 'K7']);
        expect(match.gambar_opsi).toEqual({
            kiri: { K7: SAMPLE_DATA_URI },
            kanan: { R7: SAMPLE_DATA_URI },
        });
    });

    it('hides internal Opsi A/B/C auto-labels on image-only options when acak_opsi is enabled while keeping underlying answer value intact', async () => {
        const mockSession = {
            token: 'tok-siswa',
            user: { id_pengguna: 21, role: 'siswa', profile: { id_siswa: 56 } },
        };

        global.fetch = vi.fn((url) => {
            if (String(url).includes('/api/siswa/cbt/88') && !String(url).includes('/jawaban')) {
                return Promise.resolve({
                    ok: true,
                    json: () => Promise.resolve({
                        sesi: {
                            id_sesi: 88,
                            mata_pelajaran: 'Matematika',
                            jenis_asesmen: 'ujian',
                            durasi_menit: 60,
                            acak_opsi: true,
                            waktu_selesai: new Date(Date.now() + 3600000).toISOString(),
                        },
                        soal: [
                            {
                                id_detail: 950,
                                jenis_soal: 'pilihan_ganda',
                                isi_soal: 'Pilih grafik fungsi kuadrat:',
                                // Urutan sudah teracak oleh server: Opsi C tampil di posisi pertama (badge A), Opsi A di posisi kedua (badge B)
                                opsi_jawaban: ['Opsi C', 'Opsi A'],
                                gambar_opsi: {
                                    'Opsi C': SAMPLE_DATA_URI,
                                    'Opsi A': SAMPLE_DATA_URI,
                                },
                                bobot_nilai: 10,
                            },
                        ],
                        jawaban: {},
                    }),
                });
            }
            return Promise.resolve({ ok: true, json: () => Promise.resolve({ ok: true }) });
        });

        render(<SiswaCbtPage session={mockSession} onLogout={() => {}} idSesi={88} />);

        const startBtn = await screen.findByRole('button', { name: /Saya Mengerti, Mulai Ujian/i });
        await userEvent.click(startBtn);

        // Gambar tampil dengan alt posisi "Gambar Opsi A" & "Gambar Opsi B"
        const firstPosImg = await screen.findByAltText('Gambar Opsi A');
        const secondPosImg = screen.getByAltText('Gambar Opsi B');
        expect(firstPosImg).toBeInTheDocument();
        expect(secondPosImg).toBeInTheDocument();

        // Teks internal "Opsi C" TIDAK boleh muncul di layar agar siswa tidak bingung melihat badge A bertuliskan "Opsi C"
        expect(screen.queryByText('Opsi C')).not.toBeInTheDocument();
        expect(screen.queryByText('Opsi A')).not.toBeInTheDocument();

        // Namun nilai radio di balik layar tetap "Opsi C" & "Opsi A" sehingga kunci jawaban tetap cocok 100%
        const radioOpsiC = screen.getByDisplayValue('Opsi C');
        await userEvent.click(radioOpsiC);
        expect(radioOpsiC).toBeChecked();
    });
});
