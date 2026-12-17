import React from 'react';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import GuruBeritaAcaraPage from '../GuruBeritaAcaraPage';
import BadgeIcon from '../../components/ui/BadgeIcon';
import { apiFetch } from '../../lib/api';

const mockReloadWorkspace = vi.fn();

const mockWorkspaceData = {
    summary: {},
    workspace: {
        kelas_options: [
            { id_kelas: 5, nama_kelas: 'XI 3 Chaniago', tahun_ajaran: '2026/2027 - Semester Ganjil' },
            { id_kelas: 6, nama_kelas: 'XI 2 Habibie', tahun_ajaran: '2026/2027 - Semester Ganjil' },
        ],
        teaching_assignments: [
            { id_kelas: 5, id_mapel: 10, mata_pelajaran: { nama_mapel: 'Informatika' } },
            { id_kelas: 5, id_mapel: 11, mata_pelajaran: { nama_mapel: 'Matematika' } },
        ],
        students_by_class: {
            5: [
                { id_siswa: 101, nama_lengkap: 'Rafi Ahmad', nisn: '0012345718' },
                { id_siswa: 102, nama_lengkap: 'Siti Aminah', nisn: '0012345719' },
            ],
        },
        berita_acara: [
            {
                id_berita_acara: 88,
                id_kelas: 5,
                id_mapel: 10,
                pertemuan_ke: 1,
                tanggal: '2026-12-10',
                tanggal_raw: '2026-12-10',
                materi_bahasan: 'Algoritma Dasar',
                evaluasi_kendala: 'Lancar',
                catatan_kelas: 'Bagus',
                kelas: { nama_kelas: 'XI 3 Chaniago' },
                mata_pelajaran: { nama_mapel: 'Informatika' },
                kehadiran_siswa: [
                    {
                        id_siswa: 101,
                        status_kehadiran: 'hadir',
                        catatan_pribadi: null,
                        jenis_badge: 'Jago Presentasi',
                    },
                    {
                        id_siswa: 102,
                        status_kehadiran: 'hadir',
                        catatan_pribadi: null,
                        jenis_badge: 'Bintang Sains',
                    },
                ],
            },
        ],
    },
    loading: false,
    reloadWorkspace: mockReloadWorkspace,
};

vi.mock('../../hooks/useGuruWorkspace', () => ({
    default: () => mockWorkspaceData,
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
}));

const mockSession = {
    token: 'tok-guru',
    user: { id_pengguna: 9, nama_lengkap: 'Guru Informatika', role: 'guru' },
};

describe('GuruBeritaAcaraPage', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        apiFetch.mockResolvedValue({ message: 'OK' });
    });

    it('allows selecting kelas, mapel, attendance pills, badge dropdown, and submitting BAP', async () => {
        render(<GuruBeritaAcaraPage session={mockSession} onLogout={() => {}} />);

        // Sebelum memilih kelas, dropdown Mata Pelajaran dalam keadaan disabled
        const mapelSelect = screen.getByRole('combobox', { name: /Mata Pelajaran/i });
        expect(mapelSelect).toBeDisabled();

        // Pilih kelas via custom FormSelect
        const kelasSelect = screen.getByRole('combobox', { name: /Kelas/i });
        await userEvent.click(kelasSelect);
        await userEvent.click(screen.getByRole('option', { name: /XI 3 Chaniago/i }));

        // Mata pelajaran otomatis terisi Informatika & daftar siswa tampil
        expect(mapelSelect).toBeEnabled();
        expect(mapelSelect).toHaveTextContent('Informatika');
        expect(screen.getAllByText('Rafi Ahmad').length).toBeGreaterThanOrEqual(1);
        expect(screen.getAllByText('Siti Aminah').length).toBeGreaterThanOrEqual(1);
        expect(screen.getByText('H: 2')).toBeInTheDocument();

        // Ganti mata pelajaran ke Matematika via custom FormSelect
        await userEvent.click(mapelSelect);
        await userEvent.click(screen.getByRole('option', { name: /Matematika/i }));
        expect(mapelSelect).toHaveTextContent('Matematika');

        // Ubah status presensi Rafi Ahmad menjadi Izin lewat tombol 1-klik
        const rafiRadiogroup = screen.getByRole('radiogroup', { name: /Status kehadiran Rafi Ahmad/i });
        const izinBtn = rafiRadiogroup.querySelector('button[role="radio"]:nth-child(2)');
        await userEvent.click(izinBtn);
        expect(screen.getByText('H: 1')).toBeInTheDocument();
        expect(screen.getByText('I: 1')).toBeInTheDocument();

        // Pilih Lencana Apresiasi untuk siswa pertama via custom FormSelect
        const badgeDropdowns = screen.getAllByRole('combobox', { name: /Lencana Apresiasi/i });
        await userEvent.click(badgeDropdowns[0]);
        await userEvent.click(screen.getByRole('option', { name: /Bintang Sains/i }));
        expect(badgeDropdowns[0]).toHaveTextContent('Bintang Sains');

        // Isi kolom pertemuan wajib lalu submit
        fireEvent.change(screen.getByLabelText(/Tanggal/i), { target: { value: '2026-12-17' } });
        fireEvent.change(screen.getByLabelText(/Topik\/Materi yang Dibahas/i), { target: { value: 'Jaringan Komputer' } });
        fireEvent.change(screen.getByLabelText(/Evaluasi\/Kendala Pertemuan/i), { target: { value: 'Berjalan lancar' } });
        fireEvent.change(screen.getByLabelText(/Catatan Kelas/i), { target: { value: 'Siapkan praktikum pekan depan' } });

        await userEvent.click(screen.getByRole('button', { name: /Simpan Berita Acara/i }));

        // Popup konfirmasi muncul terlebih dahulu dan belum mengirim ke server
        const confirmDialog = screen.getByRole('dialog');
        expect(confirmDialog).toHaveTextContent(/Yakin ingin menyimpan Berita Acara\?/i);
        expect(confirmDialog).toHaveTextContent('XI 3 Chaniago');
        expect(confirmDialog).toHaveTextContent('Matematika');
        expect(apiFetch).not.toHaveBeenCalled();

        // Klik Batal / Cek Lagi menutup popup tanpa mengirim data
        await userEvent.click(screen.getByRole('button', { name: /Batal \/ Cek Lagi/i }));
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
        expect(apiFetch).not.toHaveBeenCalled();

        // Klik Simpan lagi lalu konfirmasi Ya, Simpan Berita Acara
        await userEvent.click(screen.getByRole('button', { name: /Simpan Berita Acara/i }));
        await userEvent.click(screen.getByRole('button', { name: /Ya, Simpan Berita Acara/i }));

        await waitFor(() => {
            expect(apiFetch).toHaveBeenCalledWith(
                '/api/guru/berita-acara',
                mockSession,
                expect.objectContaining({
                    method: 'POST',
                })
            );
            const sentBody = JSON.parse(apiFetch.mock.calls[0][2].body);
            expect(sentBody.id_kelas).toBe(5);
            expect(sentBody.id_mapel).toBe(11);
            expect(sentBody.kehadiran_siswa).toEqual([
                {
                    id_siswa: 101,
                    status_kehadiran: 'izin',
                    catatan_pribadi: null,
                    jenis_badge: 'Bintang Sains',
                },
                {
                    id_siswa: 102,
                    status_kehadiran: 'hadir',
                    catatan_pribadi: null,
                    jenis_badge: null,
                },
            ]);
        });
    });

    it('loads historical custom badges automatically, lets guru create a new custom badge, reuses it across students, and prevents duplicates', async () => {
        render(<GuruBeritaAcaraPage session={mockSession} onLogout={() => {}} />);

        // Pilih kelas terlebih dahulu
        const kelasSelect = screen.getByRole('combobox', { name: /Kelas/i });
        await userEvent.click(kelasSelect);
        await userEvent.click(screen.getByRole('option', { name: /XI 3 Chaniago/i }));

        const badgeDropdowns = screen.getAllByRole('combobox', { name: /Lencana Apresiasi/i });

        // 1. Riwayat otomatis: lencana kustom "Jago Presentasi" dari BAP sebelumnya langsung tersedia
        await userEvent.click(badgeDropdowns[0]);
        expect(screen.getByRole('option', { name: /Jago Presentasi/i })).toBeInTheDocument();

        // 2. Pencegahan duplikat (case-insensitive): mengetik "bintang sains" tidak memunculkan tombol buat baru
        const searchInput = screen.getByPlaceholderText(/Cari atau buat lencana baru/i);
        fireEvent.change(searchInput, { target: { value: 'bintang sains' } });
        expect(screen.queryByRole('button', { name: /Gunakan lencana/i })).not.toBeInTheDocument();

        // 3. Buat lencana kustom baru "Juara Praktikum" untuk siswa pertama
        fireEvent.change(searchInput, { target: { value: '  Juara   Praktikum  ' } });
        const createBtn = screen.getByRole('button', { name: /Gunakan lencana "Juara Praktikum"/i });
        await userEvent.click(createBtn);
        expect(badgeDropdowns[0]).toHaveTextContent('Juara Praktikum');

        // 4. Lencana baru langsung tersedia di dropdown siswa kedua tanpa perlu mengetik ulang
        await userEvent.click(badgeDropdowns[1]);
        const reusedOption = screen.getByRole('option', { name: /Juara Praktikum/i });
        await userEvent.click(reusedOption);
        expect(badgeDropdowns[1]).toHaveTextContent('Juara Praktikum');

        // 5. Submit BAP dan pastikan lencana kustom terkirim bersih
        fireEvent.change(screen.getByLabelText(/Tanggal/i), { target: { value: '2026-12-18' } });
        fireEvent.change(screen.getByLabelText(/Topik\/Materi yang Dibahas/i), { target: { value: 'Praktikum Web' } });
        fireEvent.change(screen.getByLabelText(/Evaluasi\/Kendala Pertemuan/i), { target: { value: 'Semua aktif' } });
        fireEvent.change(screen.getByLabelText(/Catatan Kelas/i), { target: { value: 'Pertahankan' } });

        await userEvent.click(screen.getByRole('button', { name: /Simpan Berita Acara/i }));
        await userEvent.click(screen.getByRole('button', { name: /Ya, Simpan Berita Acara/i }));

        await waitFor(() => {
            expect(apiFetch).toHaveBeenCalledTimes(1);
            const sentBody = JSON.parse(apiFetch.mock.calls[0][2].body);
            expect(sentBody.kehadiran_siswa).toEqual([
                {
                    id_siswa: 101,
                    status_kehadiran: 'hadir',
                    catatan_pribadi: null,
                    jenis_badge: 'Juara Praktikum',
                },
                {
                    id_siswa: 102,
                    status_kehadiran: 'hadir',
                    catatan_pribadi: null,
                    jenis_badge: 'Juara Praktikum',
                },
            ]);
        });
    });

    it('renders distinct custom medal SVGs with unique gradient IDs in BadgeIcon for custom badge names', () => {
        const { container } = render(
            <div>
                <BadgeIcon name="Juara Praktikum" />
                <BadgeIcon name="Jago Presentasi" />
            </div>
        );

        const gradients = Array.from(container.querySelectorAll('linearGradient'));
        expect(gradients.length).toBeGreaterThanOrEqual(4);
        const ids = gradients.map((el) => el.getAttribute('id'));
        expect(new Set(ids).size).toBe(ids.length);
    });
});
