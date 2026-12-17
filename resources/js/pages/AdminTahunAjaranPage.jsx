import React, { useMemo, useRef, useState, useEffect } from 'react';
import DashboardLayout from '../components/layout/DashboardLayout';
import { apiFetch } from '../lib/api';
import { adminNavigation } from './adminNavigation';
import useAdminWorkspace from '../hooks/useAdminWorkspace';
import FilterSelect from '../components/ui/FilterSelect';
import FormSelect from '../components/ui/FormSelect';
import { ConfirmModal } from '../components/ui/ConfirmModal';

const SEMESTER_OPTIONS = [
    {
        value: 'ganjil',
        label: 'Semester Ganjil',
        description: 'Periode semester pertama tahun ajaran (Juli – Desember)',
        badge: 'Ganjil',
        badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
    },
    {
        value: 'genap',
        label: 'Semester Genap',
        description: 'Periode semester kedua tahun ajaran (Januari – Juni)',
        badge: 'Genap',
        badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    },
];

const TABLE_HEAD_CLASS = 'border-b border-border bg-slate-50 text-xs uppercase tracking-[0.2em] text-slate-500';
const TABLE_BODY_ROW_CLASS = 'align-top hover:bg-slate-50/70';
const TABLE_TITLE_CELL_CLASS = 'px-5 py-4 font-semibold text-slate-900';
const TABLE_CELL_CLASS = 'px-5 py-4 text-slate-600';
const TABLE_NUMBER_CELL_CLASS = 'px-5 py-4 font-semibold text-slate-500';
const TABLE_ACTION_HEAD_CLASS = 'px-5 py-4 font-semibold text-center';
const TABLE_ACTION_CELL_CLASS = 'px-5 py-4 text-center';
const TABLE_ACTION_WRAP_CLASS = 'flex flex-wrap gap-2 justify-center';
const TABLE_ACTION_PRIMARY_CLASS = 'rounded-full border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100';
const TABLE_ACTION_DANGER_CLASS = 'rounded-full border border-rose-200 px-4 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-50';

function toInputDate(value) {
    if (!value) return '';
    return String(value).split('T')[0];
}

export default function AdminTahunAjaranPage({ session, onLogout }) {
    const { masterData, loading, reloadWorkspace } = useAdminWorkspace(session, { loadMasterData: true, loadSummary: false });
    
    const [toast, setToast] = useState(null);
    const toastTimer = useRef(null);
    const formRef = useRef(null);

    const [yearForm, setYearForm] = useState({
        nama_tahun_ajaran: '',
        semester: 'ganjil',
        tanggal_mulai: '',
        tanggal_selesai: '',
        is_aktif: true,
        keterangan: '',
    });
    const [yearId, setYearId] = useState(null);
    const [yearSearch, setYearSearch] = useState('');
    const [yearFilterSemester, setYearFilterSemester] = useState('');
    const [yearFilterStatus, setYearFilterStatus] = useState('all');

    const showToast = (message, type = 'success') => {
        setToast({ message, type });
        if (toastTimer.current) window.clearTimeout(toastTimer.current);
        toastTimer.current = window.setTimeout(() => setToast(null), 3600);
    };

    useEffect(() => () => {
        if (toastTimer.current) window.clearTimeout(toastTimer.current);
    }, []);

    const activePeriod = useMemo(
        () => (masterData.tahun_ajaran || []).find((item) => Boolean(item.is_aktif)) || null,
        [masterData.tahun_ajaran]
    );

    const filteredYears = useMemo(() => {
        const search = yearSearch.trim().toLowerCase();
        return (masterData.tahun_ajaran || []).filter((item) => {
            if (yearFilterSemester && String(item.semester || '').toLowerCase() !== yearFilterSemester) {
                return false;
            }
            if (yearFilterStatus === 'active' && !item.is_aktif) return false;
            if (yearFilterStatus === 'inactive' && item.is_aktif) return false;
            if (search === '') return true;
            return [item.nama_tahun_ajaran, item.semester, item.keterangan, item.periode_label]
                .filter(Boolean)
                .some((value) => String(value).toLowerCase().includes(search));
        });
    }, [masterData.tahun_ajaran, yearSearch, yearFilterSemester, yearFilterStatus]);

    const resetYearForm = () => {
        setYearForm({
            nama_tahun_ajaran: '',
            semester: 'ganjil',
            tanggal_mulai: '',
            tanggal_selesai: '',
            is_aktif: true,
            keterangan: '',
        });
        setYearId(null);
    };

    const submitYear = async (event) => {
        event.preventDefault();
        if (!String(yearForm.nama_tahun_ajaran || '').trim()) {
            showToast('Nama tahun ajaran wajib diisi (contoh: 2025/2026).', 'error');
            return;
        }
        if (!yearForm.semester) {
            showToast('Semester wajib dipilih.', 'error');
            return;
        }
        if (yearForm.tanggal_mulai && yearForm.tanggal_selesai && yearForm.tanggal_selesai < yearForm.tanggal_mulai) {
            showToast('Tanggal selesai tidak boleh lebih awal dari tanggal mulai.', 'error');
            return;
        }

        const payload = {
            ...yearForm,
            nama_tahun_ajaran: String(yearForm.nama_tahun_ajaran || '').trim(),
            is_aktif: Boolean(yearForm.is_aktif),
        };

        try {
            if (yearId) {
                await apiFetch(`/api/admin/tahun-ajaran/${yearId}`, session, {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload),
                });
                showToast('Tahun ajaran berhasil diperbarui.');
            } else {
                await apiFetch('/api/admin/tahun-ajaran', session, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload),
                });
                showToast('Tahun ajaran berhasil ditambahkan.');
            }
            resetYearForm();
            await reloadWorkspace();
        } catch (exception) {
            showToast(exception.message || 'Gagal menyimpan tahun ajaran.', 'error');
        }
    };

    const [confirmDelete, setConfirmDelete] = useState({ isOpen: false, path: '', label: '', loading: false });

    const deleteMaster = (path, label) => {
        setConfirmDelete({ isOpen: true, path, label, loading: false });
    };

    const handleConfirmDelete = async () => {
        const { path, label } = confirmDelete;
        if (!path) return;
        setConfirmDelete((prev) => ({ ...prev, loading: true }));
        try {
            await apiFetch(path, session, { method: 'DELETE' });
            showToast(`${label} berhasil dihapus.`);
            setConfirmDelete({ isOpen: false, path: '', label: '', loading: false });
            await reloadWorkspace();
        } catch (exception) {
            setConfirmDelete({ isOpen: false, path: '', label: '', loading: false });
            showToast(exception.message || `Gagal menghapus ${label}.`, 'error');
        }
    };

    const title = 'Tahun Ajaran';

    return (
        <DashboardLayout title={title} user={session?.user} navigation={adminNavigation} onLogout={onLogout}>
            <div className="font-sans text-slate-900 selection:bg-primary/10 flex flex-col">
                <main className="flex-1 max-w-7xl mx-auto w-full">
                    <section className="mb-8 overflow-hidden rounded-2xl sm:rounded-[2.5rem] border border-[#8A2332]/30 bg-gradient-to-br from-[#8A2332] via-primary to-secondary px-4 py-6 sm:px-8 sm:py-10 shadow-lg backdrop-blur-xl relative">
                        <div className="relative z-10 flex flex-col xl:flex-row justify-between items-start xl:items-center gap-4 sm:gap-8">
                            <div className="flex-1">
                                <p className="text-xs font-bold uppercase tracking-[0.4em] text-accent">{title}</p>
                                <h3 className="mt-3 text-xl sm:text-3xl font-semibold leading-tight text-[#EEDCC8] md:text-4xl">{title}</h3>
                                <p className="mt-4 max-w-xl text-sm leading-7 text-accent md:text-base">
                                    Kelola tahun ajaran akademik yang aktif untuk referensi seluruh sistem ujian dan penjadwalan.
                                </p>
                            </div>
                            <div className="grid grid-cols-2 gap-3 w-full xl:w-auto sm:gap-4">
                                <div className="flex flex-col items-start justify-center rounded-2xl sm:rounded-[1.5rem] bg-[#EEDCC8] p-4 sm:p-5 shadow-sm border border-white/20 transition-transform hover:-translate-y-1 min-w-0">
                                    <div className="flex h-10 w-10 sm:h-12 sm:w-12 items-center justify-center rounded-full bg-[#1e2a3a]/10 text-[#1e2a3a] mb-2.5 sm:mb-3">
                                        <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 sm:h-6 sm:w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                                        </svg>
                                    </div>
                                    <div className="text-2xl sm:text-3xl font-extrabold text-[#CA8A04]">{loading ? '...' : (masterData.tahun_ajaran || []).length}</div>
                                    <div className="text-xs sm:text-sm font-semibold text-[#CA8A04] mt-0.5">Total Periode</div>
                                </div>
                                <div className="flex flex-col items-start justify-center rounded-2xl sm:rounded-[1.5rem] bg-[#EEDCC8] p-4 sm:p-5 shadow-sm border border-white/20 transition-transform hover:-translate-y-1 min-w-0">
                                    <div className="flex h-10 w-10 sm:h-12 sm:w-12 items-center justify-center rounded-full bg-emerald-700/10 text-emerald-800 mb-2.5 sm:mb-3">
                                        <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 sm:h-6 sm:w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                                        </svg>
                                    </div>
                                    <div className="text-base sm:text-lg font-extrabold text-emerald-800 leading-snug break-words">
                                        {loading ? '...' : (activePeriod ? activePeriod.nama_tahun_ajaran : 'Belum ada')}
                                    </div>
                                    <div className="text-xs font-semibold text-emerald-800/80 mt-0.5">
                                        {activePeriod ? `Aktif • Smt ${String(activePeriod.semester || '').toUpperCase()}` : 'Periode Aktif'}
                                    </div>
                                </div>
                            </div>
                        </div>
                    </section>

                    {toast && (
                        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 pointer-events-none bg-slate-900/25 backdrop-blur-sm animate-fade-in">
                            <div className={`pointer-events-auto flex w-full max-w-md sm:max-w-lg items-start sm:items-center gap-3.5 sm:gap-4 rounded-2xl sm:rounded-3xl px-4 py-4 sm:px-6 sm:py-5 shadow-2xl border bg-white ${toast.type === 'error' ? 'border-rose-200' : 'border-emerald-200'}`}>
                                <div className={`flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-full ${toast.type === 'error' ? 'bg-rose-100 text-rose-600' : 'bg-emerald-100 text-emerald-600'}`}>
                                    {toast.type === 'error' ? (
                                        <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 sm:h-6 sm:w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                                    ) : (
                                        <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 sm:h-6 sm:w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M5 13l4 4L19 7" /></svg>
                                    )}
                                </div>
                                <div className="min-w-0 flex-1">
                                    <p className={`text-xs font-bold uppercase tracking-wider mb-0.5 ${toast.type === 'error' ? 'text-rose-600' : 'text-emerald-600'}`}>
                                        {toast.type === 'error' ? 'Peringatan' : 'Berhasil'}
                                    </p>
                                    <p className="text-sm sm:text-base font-semibold leading-snug text-slate-800 break-words">
                                        {toast.message}
                                    </p>
                                </div>
                                <button type="button" onClick={() => setToast(null)} className="shrink-0 rounded-full p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700">
                                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                                </button>
                            </div>
                        </div>
                    )}

                    <div className="space-y-6">
                        <form ref={formRef} onSubmit={submitYear} className="rounded-2xl sm:rounded-3xl border border-border bg-white p-4 sm:p-6 shadow-sm overflow-visible scroll-mt-24">
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-4">
                                <div className="min-w-0">
                                    <p className="text-xs font-medium uppercase tracking-[0.3em] text-slate-500">Master Data</p>
                                    <h3 className="mt-1 text-lg sm:text-xl font-semibold text-slate-900">
                                        {yearId ? 'Edit Tahun Ajaran' : 'Input Tahun Ajaran'}
                                    </h3>
                                </div>
                                {yearId && (
                                    <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800 ring-1 ring-inset ring-amber-600/20">
                                        ✏️ Mode Edit Periode
                                    </span>
                                )}
                            </div>

                            <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
                                <label className="min-w-0 space-y-2 text-sm font-medium text-slate-700 block">
                                    <span>Nama Tahun Ajaran <span className="text-rose-500" aria-hidden="true">*</span></span>
                                    <input
                                        required
                                        value={yearForm.nama_tahun_ajaran}
                                        onChange={(event) => setYearForm((current) => ({ ...current, nama_tahun_ajaran: event.target.value }))}
                                        className="w-full min-w-0 rounded-2xl border border-slate-300 bg-white px-4 py-3 text-sm outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10"
                                        placeholder="Contoh: 2026/2027"
                                    />
                                </label>

                                <FormSelect
                                    label="Semester"
                                    required
                                    searchable={false}
                                    value={yearForm.semester}
                                    onChange={(nextSemester) => setYearForm((current) => ({ ...current, semester: nextSemester }))}
                                    options={SEMESTER_OPTIONS}
                                    placeholder="Pilih semester..."
                                />

                                <label className="min-w-0 space-y-2 text-sm font-medium text-slate-700 block">
                                    <span>Tanggal Mulai</span>
                                    <input
                                        type="date"
                                        value={yearForm.tanggal_mulai}
                                        onChange={(event) => setYearForm((current) => ({ ...current, tanggal_mulai: event.target.value }))}
                                        className="w-full min-w-0 max-w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-sm outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10"
                                    />
                                </label>

                                <label className="min-w-0 space-y-2 text-sm font-medium text-slate-700 block">
                                    <span>Tanggal Selesai</span>
                                    <input
                                        type="date"
                                        value={yearForm.tanggal_selesai}
                                        onChange={(event) => setYearForm((current) => ({ ...current, tanggal_selesai: event.target.value }))}
                                        className="w-full min-w-0 max-w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-sm outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10"
                                    />
                                </label>

                                <div className="md:col-span-2 flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 px-4 py-3.5">
                                    <div className="min-w-0">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <p className="text-sm font-semibold text-slate-900">Jadikan Periode Aktif</p>
                                            <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                                                yearForm.is_aktif
                                                    ? 'bg-emerald-100 text-emerald-700'
                                                    : 'bg-slate-200 text-slate-600'
                                            }`}>
                                                {yearForm.is_aktif ? 'Aktif' : 'Nonaktif'}
                                            </span>
                                        </div>
                                        <p className="text-xs text-slate-500 mt-0.5">
                                            Periode aktif menjadi acuan default untuk kelas, penugasan guru, jadwal CBT, dan laporan akademik.
                                        </p>
                                    </div>
                                    <button
                                        type="button"
                                        role="switch"
                                        aria-label="Jadikan periode aktif"
                                        aria-checked={Boolean(yearForm.is_aktif)}
                                        onClick={() => setYearForm((current) => ({ ...current, is_aktif: !current.is_aktif }))}
                                        className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                                            yearForm.is_aktif ? 'bg-primary' : 'bg-slate-300'
                                        }`}
                                    >
                                        <span className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                                            yearForm.is_aktif ? 'translate-x-5' : 'translate-x-0.5'
                                        }`} />
                                    </button>
                                </div>

                                <label className="min-w-0 space-y-2 text-sm font-medium text-slate-700 md:col-span-2 block">
                                    <span>Keterangan <span className="text-xs font-normal text-slate-400">(Opsional)</span></span>
                                    <textarea
                                        value={yearForm.keterangan}
                                        onChange={(event) => setYearForm((current) => ({ ...current, keterangan: event.target.value }))}
                                        rows="3"
                                        className="w-full min-w-0 rounded-2xl border border-slate-300 bg-white px-4 py-3 text-sm outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10"
                                        placeholder="Contoh: Periode aktif semester ganjil"
                                    />
                                </label>
                            </div>

                            <div className="mt-5 flex flex-col-reverse sm:flex-row sm:flex-wrap gap-2.5 sm:gap-3">
                                {yearId ? (
                                    <button type="button" onClick={resetYearForm} className="w-full sm:w-auto rounded-full border border-slate-300 px-5 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-100">
                                        Batal Edit
                                    </button>
                                ) : null}
                                <button type="submit" className="w-full sm:w-auto rounded-full bg-primary px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-primary/85">
                                    {yearId ? 'Perbarui Tahun Ajaran' : 'Simpan Tahun Ajaran'}
                                </button>
                            </div>
                        </form>

                        <div className="overflow-visible rounded-2xl sm:rounded-3xl border border-border bg-white shadow-sm">
                            <div className="border-b border-border px-4 py-4 sm:px-5">
                                <h4 className="text-lg font-semibold text-slate-900">Daftar Tahun Ajaran</h4>
                                <p className="text-xs sm:text-sm text-slate-500">Gunakan satu data aktif untuk membantu filter kelas dan laporan.</p>
                            </div>
                            <div className="border-b border-border px-4 py-4 sm:px-5">
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 lg:items-end">
                                    <div className="rounded-2xl bg-slate-50 px-4 py-2.5 text-sm text-slate-600 lg:col-span-2 flex items-center justify-between lg:block">
                                        <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Total Data</p>
                                        <p className="lg:mt-1 font-semibold text-slate-900">{loading ? 'Memuat...' : `${filteredYears.length} data`}</p>
                                    </div>
                                    <label className="min-w-0 space-y-1.5 text-sm font-medium text-slate-700 sm:col-span-2 lg:col-span-5 block">
                                        <span>Cari tahun ajaran</span>
                                        <input
                                            value={yearSearch}
                                            onChange={(event) => setYearSearch(event.target.value)}
                                            className="w-full min-w-0 rounded-2xl border border-slate-300 bg-white px-4 py-2.5 text-sm outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10"
                                            placeholder="Nama tahun ajaran, semester, atau keterangan"
                                        />
                                    </label>
                                    <div className="flex flex-col gap-1.5 lg:col-span-3">
                                        <span className="text-sm font-medium text-slate-700">Semester</span>
                                        <FilterSelect
                                            value={yearFilterSemester}
                                            onChange={setYearFilterSemester}
                                            options={[
                                                { value: '', label: 'Semua Semester' },
                                                { value: 'ganjil', label: 'Semester Ganjil' },
                                                { value: 'genap', label: 'Semester Genap' },
                                            ]}
                                            placeholder="Semua Semester"
                                            icon="📅"
                                            align="left"
                                            className="w-full"
                                            accentClass="bg-primary border-primary text-white shadow-md shadow-blue-900"
                                            dropdownAccentClass="bg-primary border-primary text-white shadow-md shadow-blue-900"
                                        />
                                    </div>
                                    <div className="flex flex-col gap-1.5 lg:col-span-2">
                                        <span className="text-sm font-medium text-slate-700">Status</span>
                                        <FilterSelect
                                            value={yearFilterStatus}
                                            onChange={setYearFilterStatus}
                                            options={[
                                                { value: 'all', label: 'Semua Status' },
                                                { value: 'active', label: 'Aktif' },
                                                { value: 'inactive', label: 'Nonaktif' },
                                            ]}
                                            placeholder="Semua Status"
                                            icon="📋"
                                            align="right"
                                            className="w-full"
                                            accentClass="bg-accent border-accent text-white shadow-md shadow-gold-900"
                                            dropdownAccentClass="bg-accent border-accent text-white shadow-md shadow-gold-900"
                                        />
                                    </div>
                                </div>
                            </div>
                            <p className="px-4 pt-3 pb-1 sm:px-5 text-[11px] sm:text-xs text-slate-500 italic flex items-center lg:hidden">
                                <svg className="w-3 h-3 mr-1 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4"></path></svg>
                                Geser tabel ke kanan/kiri untuk melihat detail selengkapnya
                            </p>
                            <div className="overflow-x-auto">
                                <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                                    <thead className={TABLE_HEAD_CLASS}>
                                        <tr>
                                            <th className="px-5 py-4 font-semibold">No</th>
                                            <th className="px-5 py-4 font-semibold">Tahun Ajaran</th>
                                            <th className="px-5 py-4 font-semibold">Semester</th>
                                            <th className="px-5 py-4 font-semibold">Periode</th>
                                            <th className="px-5 py-4 font-semibold">Status</th>
                                            <th className="px-5 py-4 font-semibold">Keterangan</th>
                                            <th className={TABLE_ACTION_HEAD_CLASS}>Aksi</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 bg-white">
                                        {filteredYears.map((item, index) => (
                                            <tr key={item.id_tahun_ajaran} className={TABLE_BODY_ROW_CLASS}>
                                                <td className={TABLE_NUMBER_CELL_CLASS}>{index + 1}</td>
                                                <td className={TABLE_TITLE_CELL_CLASS}>{item.nama_tahun_ajaran}</td>
                                                <td className="px-5 py-4 whitespace-nowrap">
                                                    <span className={`inline-flex items-center rounded-lg border px-2.5 py-0.5 text-xs font-bold ${
                                                        String(item.semester || 'ganjil').toLowerCase() === 'genap'
                                                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                                            : 'bg-sky-50 text-sky-700 border-sky-200'
                                                    }`}>
                                                        Semester {String(item.semester || 'ganjil').toUpperCase()}
                                                    </span>
                                                </td>
                                                <td className={TABLE_CELL_CLASS}>{toInputDate(item.tanggal_mulai)} sampai {toInputDate(item.tanggal_selesai)}</td>
                                                <td className="px-5 py-4">
                                                    {item.is_aktif ? <span className="inline-flex rounded-full bg-emerald-100 px-2 py-1 text-xs font-semibold text-emerald-700">Aktif</span> : <span className="inline-flex rounded-full bg-slate-100 px-2 py-1 text-xs font-semibold text-slate-700">Nonaktif</span>}
                                                </td>
                                                <td className={TABLE_CELL_CLASS}>{item.keterangan || '-'}</td>
                                                <td className={TABLE_ACTION_CELL_CLASS}>
                                                    <div className={TABLE_ACTION_WRAP_CLASS}>
                                                        <button type="button" onClick={() => {
                                                            setYearId(item.id_tahun_ajaran);
                                                            setYearForm({
                                                                nama_tahun_ajaran: item.nama_tahun_ajaran || '',
                                                                semester: item.semester || 'ganjil',
                                                                tanggal_mulai: toInputDate(item.tanggal_mulai),
                                                                tanggal_selesai: toInputDate(item.tanggal_selesai),
                                                                is_aktif: Boolean(item.is_aktif),
                                                                keterangan: item.keterangan || '',
                                                            });
                                                            setTimeout(() => {
                                                                formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                                                            }, 50);
                                                        }} className={TABLE_ACTION_PRIMARY_CLASS}>Edit</button>
                                                        <button type="button" onClick={() => deleteMaster(`/api/admin/tahun-ajaran/${item.id_tahun_ajaran}`, 'Tahun ajaran')} className={TABLE_ACTION_DANGER_CLASS}>Hapus</button>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                        {!loading && filteredYears.length === 0 ? (
                                            <tr>
                                                <td colSpan="7" className="px-5 py-6 text-sm text-slate-500">Tidak ada tahun ajaran yang cocok dengan pencarian.</td>
                                            </tr>
                                        ) : null}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                </main>
            </div>

            <ConfirmModal
                isOpen={confirmDelete.isOpen}
                title={`Hapus ${confirmDelete.label}?`}
                message={`Apakah Anda yakin ingin menghapus data ${confirmDelete.label.toLowerCase()} ini? Data yang dihapus tidak dapat dikembalikan.`}
                loading={confirmDelete.loading}
                onConfirm={handleConfirmDelete}
                onCancel={() => setConfirmDelete({ isOpen: false, path: '', label: '', loading: false })}
            />
        </DashboardLayout>
    );
}
