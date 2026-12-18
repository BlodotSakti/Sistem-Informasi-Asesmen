import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import GuruJadwalCbtPage from '../GuruJadwalCbtPage';
import SiswaSessionsPage from '../SiswaSessionsPage';
import { apiFetch } from '../../lib/api';
import { useSiswaData } from '../siswa/useSiswaData';

const mockReloadWorkspace = vi.fn();

const mockGuruWorkspace = {
    summary: { cards: { total_bank_soal: 1, ujian_aktif: 1 } },
    workspace: {
        kelas_options: [{ id_kelas: 1, nama_kelas: 'XI IPA 1' }],
        mapel_options: [{ id_mapel: 1, nama_mapel: 'Fisika', nama_lengkap: 'Fisika (XI)' }],
        bank_soal: [],
        teaching_assignments: [{ id_kelas: 1, id_mapel: 1 }],
    },
    sesiAsesmenHistory: [
        {
            id_sesi: 1,
            id_kelas: 1,
            id_mapel: 1,
            tipe_soal: 'UH Dinamika',
            kelas: { nama_kelas: 'XI IPA 1' },
            mata_pelajaran: { nama_mapel: 'Fisika', nama_lengkap: 'Fisika (XI)' },
            jenis_asesmen: 'ujian',
            waktu_mulai: '2026-06-09T08:00:00Z',
            waktu_selesai: '2026-06-09T10:00:00Z',
            durasi_menit: 60,
            boleh_ulang: true,
            maks_percobaan: 3,
            can_manage: true,
            is_wali_readonly: false,
            susulan_aktif_count: 1,
            susulan_diikuti_count: 1,
            detail_sesi_soal: [{ id_detail: 101 }],
        },
    ],
    loading: false,
    reloadWorkspace: mockReloadWorkspace,
};

vi.mock('../../hooks/useGuruWorkspace', () => ({
    default: () => mockGuruWorkspace,
}));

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

vi.mock('../../lib/api', () => ({
    apiFetch: vi.fn(),
    apiBase: () => '',
    getMediaUrl: (url) => url,
}));

describe('Akses Susulan CBT (Guru & Siswa UI)', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('menampilkan penanda permanen Ikut Susulan & mengirim POST susulan dari modal Guru', async () => {
        const user = userEvent.setup();
        const detailPayload = {
            sesi: {
                id_sesi: 1,
                mata_pelajaran: 'Fisika',
                kelas: 'XI IPA 1',
                jenis_asesmen: 'ujian',
                tipe_soal: 'UH Dinamika',
                waktu_mulai: '2026-06-09T08:00:00Z',
                waktu_selesai: '2026-06-09T10:00:00Z',
                durasi_menit: 60,
                boleh_ulang: true,
                maks_percobaan: 3,
                can_manage: true,
                is_wali_readonly: false,
                susulan_aktif_count: 0,
                susulan_diikuti_count: 1,
            },
            soal: [
                {
                    id_detail: 101,
                    id_soal: 1,
                    isi_soal: 'Satuan SI gaya?',
                    jenis_soal: 'pilihan_ganda',
                    opsi_jawaban: ['Newton', 'Joule'],
                    kunci_jawaban: 'Newton',
                    bobot_nilai: 100,
                },
            ],
            total_bobot: 100,
            statistik: {
                total_siswa: 2,
                sudah_mengerjakan: 1,
                belum_mengerjakan: 1,
                rata_rata_skor: 100,
                skor_tertinggi: 100,
                skor_terendah: 100,
            },
            siswa: [
                {
                    id_siswa: 11,
                    nama_lengkap: 'Andi Susulan',
                    nisn: '8001',
                    status: 'sudah',
                    is_locked: false,
                    perlu_validasi: false,
                    total_skor: 100,
                    total_bobot_siswa: 100,
                    jumlah_soal_siswa: 1,
                    jumlah_benar: 1,
                    jumlah_percobaan: 1,
                    akses_susulan: {
                        id_akses: 5,
                        waktu_mulai_susulan: '2026-06-10T08:00:00Z',
                        waktu_selesai_susulan: '2026-06-10T10:00:00Z',
                        mode_kuota: 'batasi',
                        kuota_percobaan_susulan: 1,
                        percobaan_awal: 0,
                        is_aktif: false,
                        diikuti_pada: '2026-06-10T08:30:00Z',
                        pernah_ikut_susulan: true,
                        status_susulan: 'selesai',
                        catatan: 'Sakit hari Selasa',
                    },
                },
                {
                    id_siswa: 12,
                    nama_lengkap: 'Budi Belum',
                    nisn: '8002',
                    status: 'belum',
                    is_locked: false,
                    perlu_validasi: false,
                    total_skor: 0,
                    total_bobot_siswa: 100,
                    jumlah_soal_siswa: 1,
                    jumlah_benar: 0,
                    jumlah_percobaan: 0,
                    akses_susulan: null,
                },
            ],
        };

        apiFetch.mockImplementation((url, _session, options) => {
            if (url === '/api/guru/sesi-asesmen/1/detail') {
                return Promise.resolve(detailPayload);
            }
            if (url === '/api/guru/sesi-asesmen/1/log-pelanggaran') {
                return Promise.resolve([]);
            }
            if (url === '/api/guru/sesi-asesmen/1/susulan' && options?.method === 'POST') {
                return Promise.resolve({ message: 'Akses ujian susulan berhasil disimpan.' });
            }
            return Promise.resolve({});
        });

        render(
            <GuruJadwalCbtPage
                session={{ user: { role: 'guru', nama_lengkap: 'Pak Fisika' } }}
                onLogout={vi.fn()}
            />
        );

        // Badge susulan muncul di daftar jadwal
        expect(screen.getByText(/1 Susulan Aktif/i)).toBeInTheDocument();

        // Buka Detail Sesi
        await user.click(screen.getByTitle('Detail'));
        await waitFor(() => {
            expect(screen.getByText('Andi Susulan')).toBeInTheDocument();
        });

        // Penanda permanen "📌 Ikut Susulan" tampil walau is_aktif sudah false
        expect(screen.getByText(/📌 Ikut Susulan/i)).toBeInTheDocument();

        // Buka modal Kelola Akses Susulan (batch)
        await user.click(screen.getByRole('button', { name: /Kelola Akses Susulan/i }));
        expect(screen.getByText('Kelola Akses Ujian Susulan')).toBeInTheDocument();

        // Pilih Budi Belum lalu isi catatan dan simpan
        const budiCheckbox = screen.getByRole('checkbox');
        await user.click(budiCheckbox);

        const catatanInput = screen.getByPlaceholderText(/Sakit hari Selasa/i);
        await user.type(catatanInput, 'Izin keluarga');

        await user.click(screen.getByRole('button', { name: /Simpan Akses Susulan/i }));

        await waitFor(() => {
            expect(apiFetch).toHaveBeenCalledWith(
                '/api/guru/sesi-asesmen/1/susulan',
                expect.anything(),
                expect.objectContaining({
                    method: 'POST',
                })
            );
        });

        const postCall = apiFetch.mock.calls.find(
            ([url, , opts]) => url === '/api/guru/sesi-asesmen/1/susulan' && opts?.method === 'POST'
        );
        const body = JSON.parse(postCall[2].body);
        expect(body.siswa_ids).toEqual([12]);
        expect(body.mode_kuota).toBe('batasi');
        expect(body.kuota_percobaan_susulan).toBe(1);
        expect(body.catatan).toBe('Izin keluarga');
    });

    it('menampilkan badge Akses Susulan dan tombol Kerjakan Susulan di SiswaSessionsPage saat jadwal utama sudah tutup', () => {
        const pastStart = new Date(Date.now() - 26 * 3600 * 1000).toISOString();
        const pastEnd = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
        const activeStart = new Date(Date.now() - 15 * 60 * 1000).toISOString();
        const activeEnd = new Date(Date.now() + 90 * 60 * 1000).toISOString();

        useSiswaData.mockReturnValue({
            summary: { profile: { kelas_aktif: { nama_kelas: 'XI IPA 1' }, mata_pelajaran: [] }, cards: { ujian_menunggu: 1 } },
            activeSessions: {
                data: [
                    {
                        id_sesi: 10,
                        mata_pelajaran: { nama_lengkap: 'Fisika (XI)' },
                        kelas: { nama_kelas: 'XI IPA 1' },
                        tipe_soal: 'UH Dinamika',
                        jenis_asesmen: 'ujian',
                        durasi_menit: 60,
                        waktu_mulai: pastStart,
                        waktu_selesai: pastEnd,
                        waktu_mulai_efektif: activeStart,
                        waktu_selesai_efektif: activeEnd,
                        is_susulan: true,
                        sudah_dikerjakan: false,
                        boleh_ulang: true,
                        maks_percobaan: 3,
                        maks_percobaan_efektif: 1,
                        batas_percobaan_tercapai: false,
                        sisa_percobaan: 1,
                        akses_susulan: {
                            is_aktif: true,
                            catatan: 'Susulan sakit Selasa',
                        },
                    },
                    {
                        id_sesi: 11,
                        mata_pelajaran: { nama_lengkap: 'Kimia (XI)' },
                        kelas: { nama_kelas: 'XI IPA 1' },
                        tipe_soal: 'UH Kimia',
                        jenis_asesmen: 'ujian',
                        durasi_menit: 60,
                        waktu_mulai: pastStart,
                        waktu_selesai: pastEnd,
                        waktu_mulai_efektif: pastStart,
                        waktu_selesai_efektif: pastEnd,
                        is_susulan: false,
                        sudah_dikerjakan: false,
                        boleh_ulang: true,
                        maks_percobaan: 3,
                        maks_percobaan_efektif: 3,
                        batas_percobaan_tercapai: false,
                        sisa_percobaan: 3,
                        akses_susulan: null,
                    },
                ],
            },
            loading: false,
            error: null,
        });

        render(
            <SiswaSessionsPage
                session={{ user: { role: 'siswa', nama_lengkap: 'Budi' } }}
                onLogout={vi.fn()}
            />
        );

        expect(screen.getByText(/📌 Akses Susulan/i)).toBeInTheDocument();
        expect(screen.getByText('Susulan sakit Selasa')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /Kerjakan Susulan/i })).toBeEnabled();
        expect(screen.getByText('CBT Sudah Ditutup')).toBeInTheDocument();
    });
});
