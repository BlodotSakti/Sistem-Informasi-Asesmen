import React, { useMemo, useRef, useState, useEffect } from 'react';
import DashboardLayout from '../components/layout/DashboardLayout';
import { apiFetch } from '../lib/api';
import { adminNavigation } from './adminNavigation';
import useAdminWorkspace from '../hooks/useAdminWorkspace';
import FilterSelect from '../components/ui/FilterSelect';
import FormSelect from '../components/ui/FormSelect';
import { ConfirmModal } from '../components/ui/ConfirmModal';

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

export default function AdminKelasPage({ session, onLogout }) {
    const { masterData, loading, reloadWorkspace } = useAdminWorkspace(session, { loadMasterData: true, loadSummary: false });
    
    const [toast, setToast] = useState(null);
    const toastTimer = useRef(null);
    const formRef = useRef(null);

    const [classForm, setClassForm] = useState({
        id_guru_wali: '',
        nama_kelas: '',
        tahun_ajaran: '',
    });
    const [classId, setClassId] = useState(null);
    const [classSearch, setClassSearch] = useState('');
    const [classFilterLevel, setClassFilterLevel] = useState('');
    const [classFilterTahun, setClassFilterTahun] = useState('');

    useEffect(() => {
        // Initialize form with defaults once masterData is loaded
        if (!loading && !classId && classForm.id_guru_wali === '' && classForm.tahun_ajaran === '') {
            setClassForm(current => ({
                ...current,
                id_guru_wali: current.id_guru_wali || masterData.guru_options?.[0]?.id_guru || '',
                tahun_ajaran: current.tahun_ajaran || masterData.tahun_ajaran?.[0]?.periode_label || masterData.tahun_ajaran?.[0]?.nama_tahun_ajaran || '',
            }));
        }
    }, [masterData, loading, classId, classForm.id_guru_wali, classForm.tahun_ajaran]);

    const showToast = (message, type = 'success') => {
        setToast({ message, type });
        if (toastTimer.current) window.clearTimeout(toastTimer.current);
        toastTimer.current = window.setTimeout(() => setToast(null), 3600);
    };

    useEffect(() => () => {
        if (toastTimer.current) window.clearTimeout(toastTimer.current);
    }, []);

    const uniqueTahunAjaran = useMemo(() => {
        const years = new Set();
        (masterData.kelas || []).forEach((item) => {
            if (item.tahun_ajaran) years.add(item.tahun_ajaran);
        });
        return Array.from(years).sort().reverse();
    }, [masterData.kelas]);

    const guruWaliSelectOptions = useMemo(
        () =>
            (masterData.guru_options || []).map((guru) => ({
                value: String(guru.id_guru),
                label: guru.nama_lengkap,
                description: guru.nip ? `NIP: ${guru.nip}` : undefined,
                icon: '👨‍🏫',
            })),
        [masterData.guru_options]
    );

    const tahunAjaranSelectOptions = useMemo(
        () =>
            (masterData.tahun_ajaran || []).map((item) => {
                const label = item.periode_label || item.nama_tahun_ajaran;
                return {
                    value: label,
                    label,
                    icon: '📅',
                };
            }),
        [masterData.tahun_ajaran]
    );

    const filteredClasses = useMemo(() => {
        const search = classSearch.trim().toLowerCase();
        return (masterData.kelas || []).filter((item) => {
            if (classFilterLevel) {
                const nameUpper = (item.nama_kelas || '').toUpperCase();
                // Filter matches exactly the level or starts with "Level " (e.g., "X IPA 1")
                if (nameUpper !== classFilterLevel && !nameUpper.startsWith(classFilterLevel + ' ')) {
                    return false;
                }
            }

            if (classFilterTahun && item.tahun_ajaran !== classFilterTahun) {
                return false;
            }

            if (search === '') return true;
            return [item.nama_kelas, item.guru_wali?.nama_lengkap, item.tahun_ajaran]
                .filter(Boolean)
                .some((value) => String(value).toLowerCase().includes(search));
        });
    }, [masterData.kelas, classSearch, classFilterLevel, classFilterTahun]);

    const resetClassForm = () => {
        setClassForm({
            id_guru_wali: masterData.guru_options?.[0]?.id_guru || '',
            nama_kelas: '',
            tahun_ajaran: masterData.tahun_ajaran?.[0]?.periode_label || masterData.tahun_ajaran?.[0]?.nama_tahun_ajaran || '',
        });
        setClassId(null);
    };

    const submitClass = async (event) => {
        event.preventDefault();
        const trimmedNama = String(classForm.nama_kelas || '').trim();
        const selectedGuruWali = String(classForm.id_guru_wali || '').trim();
        const selectedTahunAjaran = String(classForm.tahun_ajaran || '').trim();

        if (!trimmedNama) {
            showToast('Nama kelas wajib diisi.', 'error');
            return;
        }
        if (!selectedGuruWali) {
            showToast('Guru wali wajib dipilih.', 'error');
            return;
        }
        if (!selectedTahunAjaran) {
            showToast('Tahun ajaran wajib dipilih.', 'error');
            return;
        }

        const isDuplicate = (masterData.kelas || []).some((item) => {
            if (classId && Number(item.id_kelas) === Number(classId)) return false;
            return (
                String(item.nama_kelas || '').trim().toLowerCase() === trimmedNama.toLowerCase() &&
                Number(item.id_guru_wali) === Number(selectedGuruWali) &&
                String(item.tahun_ajaran || '').trim() === selectedTahunAjaran
            );
        });

        if (isDuplicate) {
            showToast(
                classId
                    ? 'Gagal memperbarui: Kelas dengan Nama Kelas, Guru Wali, dan Tahun Ajaran tersebut sudah terdaftar.'
                    : 'Gagal menyimpan: Kelas dengan Nama Kelas, Guru Wali, dan Tahun Ajaran tersebut sudah terdaftar.',
                'error'
            );
            return;
        }

        const payload = {
            ...classForm,
            nama_kelas: trimmedNama,
            tahun_ajaran: selectedTahunAjaran,
        };

        try {
            if (classId) {
                await apiFetch(`/api/admin/kelas/${classId}`, session, {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload),
                });
                showToast('Kelas berhasil diperbarui.');
            } else {
                await apiFetch('/api/admin/kelas', session, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload),
                });
                showToast('Kelas berhasil ditambahkan.');
            }
            resetClassForm();
            await reloadWorkspace();
        } catch (exception) {
            showToast(exception.message || 'Gagal menyimpan kelas.', 'error');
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

    const title = 'Kelas';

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
                                    Kelola daftar kelas dan tentukan wali kelas untuk masing-masing kelas.
                                </p>
                            </div>
                            <div className="grid grid-cols-2 gap-3 w-full xl:w-auto sm:gap-4">
                                <div className="flex flex-col items-start justify-center rounded-2xl sm:rounded-[1.5rem] bg-[#EEDCC8] p-4 sm:p-5 shadow-sm border border-white/20 transition-transform hover:-translate-y-1 min-w-0">
                                    <div className="flex h-10 w-10 sm:h-12 sm:w-12 items-center justify-center rounded-full bg-[#1e2a3a]/10 text-[#1e2a3a] mb-2.5 sm:mb-3">
                                        <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 sm:h-6 sm:w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                                        </svg>
                                    </div>
                                    <div className="text-2xl sm:text-3xl font-extrabold text-[#CA8A04]">{loading ? '...' : (masterData.kelas || []).length}</div>
                                    <div className="text-xs sm:text-sm font-semibold text-[#CA8A04] mt-0.5">Total Kelas</div>
                                </div>
                                <div className="flex flex-col items-start justify-center rounded-2xl sm:rounded-[1.5rem] bg-[#EEDCC8] p-4 sm:p-5 shadow-sm border border-white/20 transition-transform hover:-translate-y-1 min-w-0">
                                    <div className="flex h-10 w-10 sm:h-12 sm:w-12 items-center justify-center rounded-full bg-[#8A2332]/10 text-[#8A2332] mb-2.5 sm:mb-3">
                                        <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 sm:h-6 sm:w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                                        </svg>
                                    </div>
                                    <div className="text-2xl sm:text-3xl font-extrabold text-[#8A2332]">{loading ? '...' : uniqueTahunAjaran.length}</div>
                                    <div className="text-xs sm:text-sm font-semibold text-[#8A2332] mt-0.5">Periode Ajaran</div>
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
                        <form ref={formRef} onSubmit={submitClass} className="rounded-2xl sm:rounded-3xl border border-border bg-white p-4 sm:p-6 shadow-sm overflow-visible scroll-mt-24">
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-4">
                                <div className="min-w-0">
                                    <p className="text-xs font-medium uppercase tracking-[0.3em] text-slate-500">Master Data</p>
                                    <h3 className="mt-1 text-lg sm:text-xl font-semibold text-slate-900">
                                        {classId ? 'Edit Data Kelas' : 'Input Kelas Baru'}
                                    </h3>
                                </div>
                                {classId && (
                                    <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800 ring-1 ring-inset ring-amber-600/20">
                                        ✏️ Mode Edit Kelas
                                    </span>
                                )}
                            </div>

                            <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                                <label className="min-w-0 space-y-2 text-sm font-medium text-slate-700 block">
                                    <span>Nama Kelas <span className="text-rose-500" aria-hidden="true">*</span></span>
                                    <input
                                        required
                                        value={classForm.nama_kelas}
                                        onChange={(event) => setClassForm((current) => ({ ...current, nama_kelas: event.target.value }))}
                                        className="w-full min-w-0 rounded-2xl border border-slate-300 bg-white px-4 py-3 text-sm outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10"
                                        placeholder="Contoh: XI IPA 1"
                                    />
                                </label>

                                <FormSelect
                                    label="Guru Wali"
                                    required
                                    value={classForm.id_guru_wali}
                                    onChange={(nextVal) => setClassForm((current) => ({ ...current, id_guru_wali: nextVal }))}
                                    options={guruWaliSelectOptions}
                                    placeholder="Pilih guru wali..."
                                    searchPlaceholder="Cari nama atau NIP guru..."
                                    emptyMessage="Guru wali tidak ditemukan."
                                />

                                <FormSelect
                                    label="Tahun Ajaran"
                                    required
                                    value={classForm.tahun_ajaran}
                                    onChange={(nextVal) => setClassForm((current) => ({ ...current, tahun_ajaran: nextVal }))}
                                    options={tahunAjaranSelectOptions}
                                    placeholder="Pilih tahun ajaran..."
                                    searchPlaceholder="Cari tahun ajaran..."
                                    emptyMessage="Tahun ajaran tidak ditemukan."
                                    className="md:col-span-2 lg:col-span-1"
                                />
                            </div>

                            <div className="mt-5 flex flex-col-reverse sm:flex-row sm:flex-wrap gap-2.5 sm:gap-3">
                                {classId ? (
                                    <button type="button" onClick={resetClassForm} className="w-full sm:w-auto rounded-full border border-slate-300 px-5 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-100">
                                        Batal Edit
                                    </button>
                                ) : null}
                                <button type="submit" className="w-full sm:w-auto rounded-full bg-primary px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-primary/85">
                                    {classId ? 'Perbarui Kelas' : 'Simpan Kelas'}
                                </button>
                            </div>
                        </form>

                        <div className="overflow-visible rounded-2xl sm:rounded-3xl border border-border bg-white shadow-sm">
                            <div className="border-b border-border px-4 py-4 sm:px-5">
                                <h4 className="text-lg font-semibold text-slate-900">Daftar Kelas</h4>
                                <p className="text-xs sm:text-sm text-slate-500">Gunakan daftar ini untuk melihat relasi guru wali dan periode kelas.</p>
                            </div>
                            <div className="border-b border-border px-4 py-4 sm:px-5">
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 lg:items-end">
                                    <div className="rounded-2xl bg-slate-50 px-4 py-2.5 text-sm text-slate-600 lg:col-span-2 flex items-center justify-between lg:block">
                                        <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Total Data</p>
                                        <p className="lg:mt-1 font-semibold text-slate-900">{loading ? 'Memuat...' : `${filteredClasses.length} data`}</p>
                                    </div>
                                    <label className="min-w-0 space-y-1.5 text-sm font-medium text-slate-700 sm:col-span-2 lg:col-span-5 block">
                                        <span>Cari kelas</span>
                                        <input
                                            value={classSearch}
                                            onChange={(event) => setClassSearch(event.target.value)}
                                            className="w-full min-w-0 rounded-2xl border border-slate-300 bg-white px-4 py-2.5 text-sm outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10"
                                            placeholder="Nama kelas, guru wali, atau tahun ajaran"
                                        />
                                    </label>
                                    <div className="flex flex-col gap-1.5 lg:col-span-3">
                                        <span className="text-sm font-medium text-slate-700">Tahun Ajaran</span>
                                        <FilterSelect
                                            value={classFilterTahun}
                                            onChange={setClassFilterTahun}
                                            options={[
                                                { value: '', label: 'Semua Tahun' },
                                                ...uniqueTahunAjaran.map((year) => ({ value: year, label: year })),
                                            ]}
                                            placeholder="Semua Tahun"
                                            icon="📅"
                                            align="left"
                                            className="w-full"
                                            accentClass="bg-secondary border-secondary text-white shadow-md shadow-red-900"
                                            dropdownAccentClass="bg-secondary border-secondary text-white shadow-md shadow-red-900"
                                        />
                                    </div>
                                    <div className="flex flex-col gap-1.5 lg:col-span-2">
                                        <span className="text-sm font-medium text-slate-700">Tingkat Kelas</span>
                                        <FilterSelect
                                            value={classFilterLevel}
                                            onChange={setClassFilterLevel}
                                            options={[
                                                { value: '', label: 'Semua Tingkat' },
                                                { value: 'X', label: 'Kelas X' },
                                                { value: 'XI', label: 'Kelas XI' },
                                                { value: 'XII', label: 'Kelas XII' },
                                            ]}
                                            placeholder="Semua Tingkat"
                                            icon="🏫"
                                            align="right"
                                            className="w-full"
                                            accentClass="bg-primary border-primary text-white shadow-md shadow-blue-900"
                                            dropdownAccentClass="bg-primary border-primary text-white shadow-md shadow-blue-900"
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
                                            <th className="px-5 py-4 font-semibold">Kelas</th>
                                            <th className="px-5 py-4 font-semibold">Guru Wali</th>
                                            <th className="px-5 py-4 font-semibold">Tahun Ajaran</th>
                                            <th className={TABLE_ACTION_HEAD_CLASS}>Aksi</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 bg-white">
                                        {filteredClasses.map((item, index) => (
                                            <tr key={item.id_kelas} className={TABLE_BODY_ROW_CLASS}>
                                                <td className={TABLE_NUMBER_CELL_CLASS}>{index + 1}</td>
                                                <td className={TABLE_TITLE_CELL_CLASS}>{item.nama_kelas}</td>
                                                <td className={TABLE_CELL_CLASS}>{item.guru_wali?.nama_lengkap || 'Belum ditentukan'}</td>
                                                <td className={TABLE_CELL_CLASS}>{item.tahun_ajaran}</td>
                                                <td className={TABLE_ACTION_CELL_CLASS}>
                                                    <div className={TABLE_ACTION_WRAP_CLASS}>
                                                        <button type="button" onClick={() => {
                                                            setClassId(item.id_kelas);
                                                            setClassForm({ id_guru_wali: item.id_guru_wali || '', nama_kelas: item.nama_kelas || '', tahun_ajaran: item.tahun_ajaran || '' });
                                                            setTimeout(() => {
                                                                formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                                                            }, 50);
                                                        }} className={TABLE_ACTION_PRIMARY_CLASS}>Edit</button>
                                                        <button type="button" onClick={() => deleteMaster(`/api/admin/kelas/${item.id_kelas}`, 'Kelas')} className={TABLE_ACTION_DANGER_CLASS}>Hapus</button>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                        {!loading && filteredClasses.length === 0 ? (
                                            <tr>
                                                <td colSpan="5" className="px-5 py-6 text-sm text-slate-500">Tidak ada kelas yang cocok dengan pencarian.</td>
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
