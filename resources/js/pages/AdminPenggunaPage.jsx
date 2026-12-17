import React, { useEffect, useRef, useState } from 'react';
import DashboardLayout from '../components/layout/DashboardLayout';
import { apiFetch } from '../lib/api';
import { hasActiveSession } from '../lib/session';
import { adminNavigation } from './adminNavigation';
import useAdminWorkspace from '../hooks/useAdminWorkspace';
import * as XLSX from 'xlsx';
import FilterSelect from '../components/ui/FilterSelect';
import FormSelect from '../components/ui/FormSelect';
import { ConfirmModal } from '../components/ui/ConfirmModal';

const USER_ROLE_OPTIONS = [
    {
        value: 'admin',
        label: 'Admin',
        description: 'Akses penuh pengelolaan master data & konfigurasi sistem',
        badge: 'Admin',
        badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    },
    {
        value: 'guru',
        label: 'Guru',
        description: 'Mengelola bank soal, jadwal CBT, penilaian, & berita acara',
        badge: 'Guru',
        badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
    },
    {
        value: 'siswa',
        label: 'Siswa',
        description: 'Mengerjakan ujian CBT & memantau hasil asesmen',
        badge: 'Siswa',
        badgeClass: 'bg-orange-50 text-orange-800 border-orange-200',
    },
];

const IMPORT_DEFAULT_ROLE_OPTIONS = USER_ROLE_OPTIONS.filter((opt) => opt.value !== 'admin');

const TABLE_HEAD_CLASS = 'border-b border-border bg-slate-50 text-xs uppercase tracking-[0.2em] text-slate-500';
const TABLE_BODY_ROW_CLASS = 'align-top hover:bg-slate-50/70';
const TABLE_TITLE_CELL_CLASS = 'px-5 py-4 font-semibold text-slate-900';
const TABLE_CELL_CLASS = 'px-5 py-4 text-slate-600';
const TABLE_NUMBER_CELL_CLASS = 'px-5 py-4 font-semibold text-slate-500';
const TABLE_ACTION_HEAD_CLASS = 'px-5 py-4 font-semibold text-center';
const TABLE_ACTION_CELL_CLASS = 'px-5 py-4 text-center';
const TABLE_ACTION_WRAP_CLASS = 'flex flex-wrap gap-2 justify-center';
const TABLE_ACTION_PRIMARY_CLASS = 'rounded-full border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100';

export default function AdminPenggunaPage({ session, onLogout, mode = 'pengguna' }) {
    const { reloadWorkspace } = useAdminWorkspace(session, { loadMasterData: false, loadSummary: false });
    
    const [users, setUsers] = useState({ data: [], current_page: 1, last_page: 1, total: 0, links: [] });
    const [summary, setSummary] = useState({ total: 0, active: 0 });
    const [loadingUsers, setLoadingUsers] = useState(true);
    const [error, setError] = useState('');
    const [toast, setToast] = useState(null);
    const toastTimer = useRef(null);
    const formRef = useRef(null);
    const importFileInputRef = useRef(null);

    const [userFilters, setUserFilters] = useState({
        search: '',
        role: 'all',
        status: 'all',
        page: 1,
    });

    const [userTab, setUserTab] = useState('manual');
    const [userForm, setUserForm] = useState({
        role: 'guru',
        nama_lengkap: '',
        username: '',
        password: '',
        nip: '',
        nisn: '',
        is_aktif: true,
    });
    const [userId, setUserId] = useState(null);
    const [showUserPassword, setShowUserPassword] = useState(false);

    const [importForm, setImportForm] = useState({
        default_role: 'guru',
        file: null,
    });
    const [importResult, setImportResult] = useState(null);
    const [isImporting, setIsImporting] = useState(false);

    const showToast = (message, type = 'success') => {
        setToast({ message, type });
        if (toastTimer.current) window.clearTimeout(toastTimer.current);
        toastTimer.current = window.setTimeout(() => setToast(null), 3600);
    };

    useEffect(() => () => {
        if (toastTimer.current) window.clearTimeout(toastTimer.current);
    }, []);

    const buildUserQuery = (filters) => {
        const params = new URLSearchParams();
        if (filters.search.trim() !== '') params.set('search', filters.search.trim());
        if (filters.role !== 'all') params.set('role', filters.role);
        if (filters.status !== 'all') params.set('status', filters.status);
        if (filters.page > 1) params.set('page', filters.page);
        const query = params.toString();
        return query ? `?${query}` : '';
    };

    const loadUsers = async (filters = userFilters) => {
        setLoadingUsers(true);
        try {
            const payload = await apiFetch(`/api/admin/pengguna${buildUserQuery(filters)}`, session);
            setUsers(payload.users || { data: [], links: [] });
            setSummary(payload.summary || { total: 0, active: 0 });
        } catch (exception) {
            setError(exception.message || 'Gagal memuat data pengguna.');
            showToast(exception.message || 'Gagal memuat data pengguna.', 'error');
        } finally {
            setLoadingUsers(false);
        }
    };

    useEffect(() => {
        if (!hasActiveSession(session)) return;
        
        const timer = setTimeout(() => {
            loadUsers(userFilters);
        }, 500);

        return () => clearTimeout(timer);
    }, [session, userFilters.search, userFilters.role, userFilters.status, userFilters.page]);

    const resetUserForm = () => {
        setUserForm({
            role: 'guru',
            nama_lengkap: '',
            username: '',
            password: '',
            nip: '',
            nisn: '',
            is_aktif: true,
        });
        setUserId(null);
        setUserTab('manual');
    };

    const submitUser = async (event) => {
        event.preventDefault();
        const payload = { ...userForm };
        try {
            if (userId) {
                await apiFetch(`/api/admin/pengguna/${userId}`, session, {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload),
                });
                showToast('Akun pengguna berhasil diperbarui.');
            } else {
                await apiFetch('/api/admin/pengguna', session, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload),
                });
                showToast('Akun pengguna berhasil ditambahkan.');
            }
            resetUserForm();
            await loadUsers();
        } catch (exception) {
            showToast(exception.message || 'Gagal menyimpan akun pengguna.', 'error');
        }
    };

    const resetUserFilters = () => {
        setUserFilters({ search: '', role: 'all', status: 'all', page: 1 });
    };

    const archiveUser = async (idPengguna, reason = '') => {
        try {
            await apiFetch(`/api/admin/pengguna/${idPengguna}/arsip`, session, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ alasan: reason }),
            });
            showToast('Akun berhasil diarsipkan.');
            await loadUsers();
        } catch (exception) {
            showToast(exception.message || 'Gagal mengarsipkan akun.', 'error');
        }
    };

    const restoreUser = async (idPengguna) => {
        try {
            await apiFetch(`/api/admin/pengguna/${idPengguna}/aktifkan`, session, { method: 'PATCH' });
            showToast('Akun berhasil diaktifkan kembali.');
            await loadUsers();
        } catch (exception) {
            showToast(exception.message || 'Gagal mengaktifkan akun.', 'error');
        }
    };

    const [confirmDeleteUser, setConfirmDeleteUser] = useState({ isOpen: false, idPengguna: null, loading: false });

    const deleteUser = (idPengguna) => {
        setConfirmDeleteUser({ isOpen: true, idPengguna, loading: false });
    };

    const handleConfirmDeleteUser = async () => {
        const { idPengguna } = confirmDeleteUser;
        if (!idPengguna) return;
        setConfirmDeleteUser((prev) => ({ ...prev, loading: true }));
        try {
            await apiFetch(`/api/admin/pengguna/${idPengguna}`, session, { method: 'DELETE' });
            showToast('Akun berhasil dihapus permanen.');
            setConfirmDeleteUser({ isOpen: false, idPengguna: null, loading: false });
            await loadUsers();
        } catch (exception) {
            setConfirmDeleteUser({ isOpen: false, idPengguna: null, loading: false });
            showToast(exception.message || 'Gagal menghapus akun.', 'error');
        }
    };

    const submitImport = async (event) => {
        event.preventDefault();
        setImportResult(null);

        if (!importForm.file) {
            showToast('Pilih file Excel terlebih dahulu.', 'error');
            return;
        }

        setIsImporting(true);
        try {
            const formData = new FormData();
            formData.append('file', importForm.file);
            formData.append('default_role', importForm.default_role);

            const payload = await apiFetch('/api/admin/pengguna/bulk-import', session, {
                method: 'POST',
                body: formData,
            });

            setImportResult(payload);
            setImportForm((current) => ({ ...current, file: null }));
            if (importFileInputRef.current) importFileInputRef.current.value = '';
            showToast(`${payload.message || 'Import akun selesai.'} Created: ${payload.created || 0}, Skipped: ${payload.skipped || 0}.`);
            await loadUsers();
        } catch (exception) {
            showToast(exception.message || 'Import akun gagal diproses.', 'error');
        } finally {
            setIsImporting(false);
        }
    };

    const downloadTemplate = () => {
        const headers = ["nama_lengkap", "nip", "nisn", "role"];
        const exampleData = [
            {
                "nama_lengkap": "Budi Santoso",
                "nip": "198001012010011001",
                "nisn": "",
                "role": "guru"
            },
            {
                "nama_lengkap": "Andi Darmawan",
                "nip": "",
                "nisn": "0012345678",
                "role": "siswa"
            }
        ];

        const worksheet = XLSX.utils.json_to_sheet(exampleData, { header: headers });
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, "Template Pengguna");

        const wscols = [
            {wch: 30}, {wch: 25}, {wch: 20}, {wch: 15}
        ];
        worksheet['!cols'] = wscols;

        XLSX.writeFile(workbook, "Template_Import_Pengguna.xlsx");
    };

    const title = 'Akun Pengguna';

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
                                    Kelola akun guru, siswa, dan admin, termasuk arsip akun yang sudah tidak aktif.
                                </p>
                            </div>
                            <div className="grid grid-cols-2 gap-3 w-full xl:w-auto sm:gap-4">
                                <div className="flex flex-col items-start justify-center rounded-2xl sm:rounded-[1.5rem] bg-[#EEDCC8] p-4 sm:p-5 shadow-sm border border-white/20 transition-transform hover:-translate-y-1 min-w-0">
                                    <div className="flex h-10 w-10 sm:h-12 sm:w-12 items-center justify-center rounded-full bg-emerald-700/10 text-emerald-800 mb-2.5 sm:mb-3">
                                        <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 sm:h-6 sm:w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                                        </svg>
                                    </div>
                                    <div className="text-2xl sm:text-3xl font-extrabold text-emerald-800">{loadingUsers ? '...' : summary.active}</div>
                                    <div className="text-xs sm:text-sm font-semibold text-emerald-800 mt-0.5">Akun Aktif</div>
                                </div>
                                <div className="flex flex-col items-start justify-center rounded-2xl sm:rounded-[1.5rem] bg-[#EEDCC8] p-4 sm:p-5 shadow-sm border border-white/20 transition-transform hover:-translate-y-1 min-w-0">
                                    <div className="flex h-10 w-10 sm:h-12 sm:w-12 items-center justify-center rounded-full bg-[#1e2a3a]/10 text-[#1e2a3a] mb-2.5 sm:mb-3">
                                        <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 sm:h-6 sm:w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-9 4h4" />
                                        </svg>
                                    </div>
                                    <div className="text-2xl sm:text-3xl font-extrabold text-[#CA8A04]">{loadingUsers ? '...' : Math.max(0, summary.total - summary.active)}</div>
                                    <div className="text-xs sm:text-sm font-semibold text-[#CA8A04] mt-0.5">Akun Diarsipkan</div>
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
                        <div ref={formRef} className="space-y-5 rounded-2xl sm:rounded-3xl border border-border bg-white p-4 sm:p-6 shadow-sm overflow-visible scroll-mt-24">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-4">
                                <div className="min-w-0">
                                    <p className="text-xs font-medium uppercase tracking-[0.3em] text-slate-500">Workflow CRUD</p>
                                    <h4 className="mt-1 text-lg sm:text-xl font-semibold text-slate-900">
                                        {userId ? 'Edit Akun Pengguna' : 'Tambah, Ubah, Arsip, & Impor Akun'}
                                    </h4>
                                    <p className="mt-1 text-xs sm:text-sm text-slate-500">
                                        Gunakan form manual untuk satu akun, atau pindah ke tab Import Excel untuk data massal.
                                    </p>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                    {userId && (
                                        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800 ring-1 ring-inset ring-amber-600/20">
                                            ✏️ Mode Edit Akun
                                        </span>
                                    )}
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-slate-100 p-1.5 text-xs sm:text-sm font-semibold text-slate-600">
                                <button
                                    type="button"
                                    onClick={() => setUserTab('manual')}
                                    className={`rounded-xl px-4 py-2.5 transition-all ${
                                        userTab === 'manual'
                                            ? 'bg-primary text-white shadow-sm'
                                            : 'hover:bg-white/70 hover:text-slate-900'
                                    }`}
                                >
                                    ✍️ Input Manual
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setUserTab('import')}
                                    className={`rounded-xl px-4 py-2.5 transition-all ${
                                        userTab === 'import'
                                            ? 'bg-emerald-600 text-white shadow-sm'
                                            : 'hover:bg-white/70 hover:text-slate-900'
                                    }`}
                                >
                                    📥 Import Excel
                                </button>
                            </div>

                            {userTab === 'manual' ? (
                                <form onSubmit={submitUser} className="space-y-5">
                                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                                        <FormSelect
                                            label="Role"
                                            required
                                            searchable={false}
                                            value={userForm.role}
                                            onChange={(nextRole) => setUserForm((current) => ({ ...current, role: nextRole }))}
                                            options={USER_ROLE_OPTIONS}
                                            placeholder="Pilih role pengguna..."
                                        />

                                        <label className="min-w-0 space-y-2 text-sm font-medium text-slate-700 block">
                                            <span>Nama Lengkap <span className="text-rose-500" aria-hidden="true">*</span></span>
                                            <input
                                                required
                                                value={userForm.nama_lengkap}
                                                onChange={(event) => setUserForm((current) => ({ ...current, nama_lengkap: event.target.value }))}
                                                className="w-full min-w-0 rounded-2xl border border-slate-300 bg-white px-4 py-3 text-sm outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10"
                                                placeholder="Nama lengkap pengguna"
                                            />
                                        </label>

                                        {userForm.role === 'admin' ? (
                                            <label className="min-w-0 space-y-2 text-sm font-medium text-slate-700 block">
                                                <span>Username <span className="text-rose-500" aria-hidden="true">*</span></span>
                                                <input
                                                    required
                                                    value={userForm.username}
                                                    onChange={(event) => setUserForm((current) => ({ ...current, username: event.target.value }))}
                                                    className="w-full min-w-0 rounded-2xl border border-slate-300 bg-white px-4 py-3 text-sm outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10"
                                                    placeholder="Contoh: operator01"
                                                />
                                            </label>
                                        ) : null}

                                        {userForm.role === 'guru' ? (
                                            <label className="min-w-0 space-y-2 text-sm font-medium text-slate-700 block">
                                                <span>NIP <span className="text-rose-500" aria-hidden="true">*</span></span>
                                                <input
                                                    required
                                                    value={userForm.nip}
                                                    onChange={(event) => setUserForm((current) => ({ ...current, nip: event.target.value, username: event.target.value }))}
                                                    className="w-full min-w-0 rounded-2xl border border-slate-300 bg-white px-4 py-3 text-sm outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10 font-mono"
                                                    placeholder="198801012026010001"
                                                />
                                                <span className="block text-[11px] font-normal text-slate-400">NIP otomatis digunakan sebagai username login guru.</span>
                                            </label>
                                        ) : null}

                                        {userForm.role === 'siswa' ? (
                                            <label className="min-w-0 space-y-2 text-sm font-medium text-slate-700 block">
                                                <span>NISN <span className="text-rose-500" aria-hidden="true">*</span></span>
                                                <input
                                                    required
                                                    value={userForm.nisn}
                                                    onChange={(event) => setUserForm((current) => ({ ...current, nisn: event.target.value, username: event.target.value }))}
                                                    className="w-full min-w-0 rounded-2xl border border-slate-300 bg-white px-4 py-3 text-sm outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10 font-mono"
                                                    placeholder="1234567890"
                                                />
                                                <span className="block text-[11px] font-normal text-slate-400">NISN otomatis digunakan sebagai username login siswa.</span>
                                            </label>
                                        ) : null}

                                        <label className="min-w-0 space-y-2 text-sm font-medium text-slate-700 block">
                                            <span>Password {!userId && <span className="text-rose-500" aria-hidden="true">*</span>}</span>
                                            <div className="relative">
                                                <input
                                                    value={userForm.password}
                                                    onChange={(event) => setUserForm((current) => ({ ...current, password: event.target.value }))}
                                                    className="w-full min-w-0 rounded-2xl border border-slate-300 bg-white px-4 py-3 pr-12 text-sm outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10"
                                                    placeholder={userId ? 'Kosongkan jika tidak diubah' : 'Minimal 8 karakter'}
                                                    type={showUserPassword ? 'text' : 'password'}
                                                />
                                                <button
                                                    type="button"
                                                    aria-label={showUserPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                                                    onClick={() => setShowUserPassword(!showUserPassword)}
                                                    className="absolute right-3.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 focus:outline-none transition"
                                                >
                                                    {showUserPassword ? (
                                                        <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M3.707 2.293a1 1 0 00-1.414 1.414l14 14a1 1 0 001.414-1.414l-1.473-1.473A10.014 10.014 0 0019.542 10C18.268 5.943 14.478 3 10 3a9.958 9.958 0 00-4.512 1.074l-1.78-1.781zm4.261 4.26l1.514 1.515a2.003 2.003 0 012.45 2.45l1.514 1.514a4 4 0 00-5.478-5.478z" clipRule="evenodd" /><path d="M12.454 16.697L9.75 13.992a4 4 0 01-3.742-3.741L2.335 6.578A9.98 9.98 0 00.458 10c1.274 4.057 5.065 7 9.542 7 .847 0 1.669-.105 2.454-.303z" /></svg>
                                                    ) : (
                                                        <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor"><path d="M10 12a2 2 0 100-4 2 2 0 000 4z" /><path fillRule="evenodd" d="M.458 10C1.732 5.943 5.522 3 10 3s8.268 2.943 9.542 7c-1.274 4.057-5.064 7-9.542 7S1.732 14.057.458 10zM14 10a4 4 0 11-8 0 4 4 0 018 0z" clipRule="evenodd" /></svg>
                                                    )}
                                                </button>
                                            </div>
                                        </label>
                                    </div>

                                    <div className="flex flex-col-reverse sm:flex-row sm:flex-wrap gap-2.5 sm:gap-3">
                                        {userId ? (
                                            <button type="button" onClick={resetUserForm} className="w-full sm:w-auto rounded-full border border-slate-300 px-5 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-100">
                                                Batal Edit
                                            </button>
                                        ) : null}
                                        <button type="submit" className="w-full sm:w-auto rounded-full bg-primary px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-primary/85">
                                            {userId ? 'Perbarui Akun' : 'Simpan Akun'}
                                        </button>
                                    </div>
                                </form>
                            ) : (
                                <div className="space-y-5 rounded-2xl border border-emerald-500/20 bg-gradient-to-br from-emerald-50/70 via-white to-emerald-50/50 p-4 sm:p-6">
                                    <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                                        <div className="space-y-1.5 max-w-2xl">
                                            <div className="inline-flex items-center gap-2 rounded-full bg-emerald-100/80 px-3 py-1 text-xs font-semibold text-emerald-800 ring-1 ring-inset ring-emerald-600/20">
                                                <svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>
                                                Jalur Cepat
                                            </div>
                                            <h5 className="text-base sm:text-lg font-bold text-slate-900">Import Massal Akun Guru &amp; Siswa (Excel / CSV)</h5>
                                            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                                                Buat banyak akun Guru dan Siswa sekaligus dari file <code>.xlsx</code>, <code>.xls</code>, atau <code>.csv</code> dengan password awal otomatis.
                                            </p>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={downloadTemplate}
                                            className="inline-flex w-full sm:w-auto shrink-0 items-center justify-center gap-2 rounded-xl border-2 border-emerald-200 bg-white px-4 py-2.5 text-xs sm:text-sm font-bold text-emerald-700 transition hover:border-emerald-300 hover:bg-emerald-50 shadow-xs"
                                        >
                                            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" /></svg>
                                            Unduh Template XLSX
                                        </button>
                                    </div>

                                    <div className="flex flex-col sm:flex-row sm:flex-wrap gap-3 sm:gap-5">
                                        <div className="flex items-center gap-2 text-xs font-medium text-slate-700">
                                            <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-100 font-bold text-emerald-700">1</div>
                                            Unduh template Excel (<code>.xlsx</code>)
                                        </div>
                                        <div className="flex items-center gap-2 text-xs font-medium text-slate-700">
                                            <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-100 font-bold text-emerald-700">2</div>
                                            Isi nama lengkap, NIP/NISN (angka), &amp; role
                                        </div>
                                        <div className="flex items-center gap-2 text-xs font-medium text-slate-700">
                                            <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-100 font-bold text-emerald-700">3</div>
                                            Pilih Default Role, unggah file, lalu klik <strong>Import Akun</strong>
                                        </div>
                                    </div>

                                    <div className="rounded-2xl border border-emerald-200/80 bg-white/95 p-4 text-xs text-slate-600 space-y-3 shadow-xs">
                                        <p className="font-bold text-slate-800 flex items-center gap-1.5">
                                            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-emerald-600 shrink-0" viewBox="0 0 20 20" fill="currentColor">
                                                <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
                                            </svg>
                                            Tata Cara &amp; Ketentuan Import Excel Akun Pengguna:
                                        </p>
                                        <ul className="list-disc pl-5 space-y-1.5 leading-relaxed text-slate-600">
                                            <li><strong>Format File &amp; Header:</strong> Gunakan file <code>.xlsx</code>, <code>.xls</code>, atau <code>.csv</code> dengan baris header: <code>nama_lengkap</code>, <code>nip</code>, <code>nisn</code>, dan <code>role</code>.</li>
                                            <li><strong>Nomor Identitas &amp; Username:</strong> Untuk akun <strong>Guru</strong> isi kolom <code>nip</code>, sedangkan untuk <strong>Siswa</strong> isi kolom <code>nisn</code>. Nilai NIP/NISN <strong>wajib berupa angka saja</strong> (tanpa spasi/tanda baca) dan otomatis menjadi <strong>username login</strong>.</li>
                                            <li><strong>Tips Format Excel:</strong> Ubah format sel kolom <code>nip</code> dan <code>nisn</code> menjadi <em>Text</em> di Excel agar angka nol di awal (misal <code>0012345678</code>) tidak terpotong atau berubah menjadi notasi ilmiah (<code>1.98E+17</code>).</li>
                                            <li><strong>Role &amp; Default Role:</strong> Kolom <code>role</code> hanya menerima <code>guru</code> atau <code>siswa</code> (akun Admin dibuat melalui tab Input Manual). Jika kolom <code>role</code> kosong pada suatu baris, sistem otomatis memakai pilihan <strong>Default Role</strong> di bawah.</li>
                                            <li><strong>Password Default &amp; Duplikasi:</strong> Semua akun baru hasil impor otomatis memiliki password awal <code>{importResult?.default_password || 'SIA@12345'}</code>. Baris dengan NIP/NISN yang sudah terdaftar, bukan angka, atau kolom wajib kosong akan dilewati dan ditampilkan pada <strong>Ringkasan Import</strong> beserta nomor baris Excel-nya.</li>
                                        </ul>

                                        <div className="pt-1">
                                            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">Contoh Format Isi File Excel:</p>
                                            <div className="overflow-x-auto rounded-xl border border-slate-200">
                                                <table className="min-w-full text-left text-[11px] sm:text-xs">
                                                    <thead className="bg-emerald-50/80 text-emerald-900 font-semibold border-b border-slate-200">
                                                        <tr>
                                                            <th className="px-3 py-2 whitespace-nowrap">nama_lengkap</th>
                                                            <th className="px-3 py-2 whitespace-nowrap">nip</th>
                                                            <th className="px-3 py-2 whitespace-nowrap">nisn</th>
                                                            <th className="px-3 py-2 whitespace-nowrap">role</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody className="bg-white text-slate-700 divide-y divide-slate-100">
                                                        <tr>
                                                            <td className="px-3 py-2 whitespace-nowrap">Budi Santoso</td>
                                                            <td className="px-3 py-2 whitespace-nowrap font-mono">198001012010011001</td>
                                                            <td className="px-3 py-2 whitespace-nowrap text-slate-400 italic">(kosongkan)</td>
                                                            <td className="px-3 py-2 whitespace-nowrap"><span className="rounded-full bg-sky-50 px-2 py-0.5 text-sky-700 font-semibold">guru</span></td>
                                                        </tr>
                                                        <tr>
                                                            <td className="px-3 py-2 whitespace-nowrap">Andi Darmawan</td>
                                                            <td className="px-3 py-2 whitespace-nowrap text-slate-400 italic">(kosongkan)</td>
                                                            <td className="px-3 py-2 whitespace-nowrap font-mono">0012345678</td>
                                                            <td className="px-3 py-2 whitespace-nowrap"><span className="rounded-full bg-orange-50 px-2 py-0.5 text-orange-800 font-semibold">siswa</span></td>
                                                        </tr>
                                                    </tbody>
                                                </table>
                                            </div>
                                        </div>
                                    </div>

                                    <form onSubmit={submitImport} className="space-y-4 rounded-2xl border border-emerald-200/80 bg-white p-4 shadow-xs">
                                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                                            <FormSelect
                                                label="Default Role"
                                                required
                                                searchable={false}
                                                value={importForm.default_role}
                                                onChange={(nextVal) => setImportForm((current) => ({ ...current, default_role: nextVal }))}
                                                options={IMPORT_DEFAULT_ROLE_OPTIONS}
                                                placeholder="Pilih default role..."
                                            />

                                            <label className="min-w-0 space-y-2 text-sm font-medium text-slate-700 block">
                                                <span>File Excel (.xlsx, .xls, .csv)</span>
                                                <input
                                                    ref={importFileInputRef}
                                                    type="file"
                                                    accept=".xlsx,.xls,.csv"
                                                    onChange={(event) => setImportForm((current) => ({ ...current, file: event.target.files?.[0] || null }))}
                                                    className="block w-full min-w-0 rounded-2xl border border-dashed border-emerald-300 bg-emerald-50/30 px-3 sm:px-4 py-2.5 text-xs sm:text-sm text-slate-600 outline-none transition file:mr-3 sm:file:mr-4 file:rounded-full file:border-0 file:bg-emerald-600 file:px-3.5 sm:file:px-4 file:py-2 file:text-xs sm:file:text-sm file:font-semibold file:text-white hover:file:bg-emerald-700"
                                                />
                                            </label>
                                        </div>

                                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                                            <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs sm:text-sm text-slate-600">
                                                <span>🔑 Password default impor:</span>
                                                <code className="rounded bg-white px-2 py-0.5 font-mono font-bold text-slate-900 border border-slate-200">
                                                    {importResult?.default_password || 'SIA@12345'}
                                                </code>
                                            </div>
                                            <button
                                                type="submit"
                                                disabled={isImporting}
                                                className="w-full sm:w-auto rounded-xl bg-emerald-600 px-6 py-3 text-sm font-bold text-white transition hover:bg-emerald-700 shadow-sm disabled:opacity-75 disabled:cursor-not-allowed flex items-center justify-center gap-2 min-w-[160px]"
                                            >
                                                {isImporting ? (
                                                    <>
                                                        <svg className="h-4 w-4 animate-spin text-white" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>
                                                        Mengimpor...
                                                    </>
                                                ) : (
                                                    'Import Akun'
                                                )}
                                            </button>
                                        </div>
                                    </form>
                                </div>
                            )}

                            {importResult && (
                                <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs">
                                    <h5 className="font-semibold text-slate-800 mb-3 flex items-center gap-2">
                                        <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-emerald-600" viewBox="0 0 20 20" fill="currentColor">
                                            <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                                        </svg>
                                        Ringkasan Import
                                    </h5>
                                    <div className="grid grid-cols-3 gap-2.5 sm:gap-4 mb-4">
                                        <div className="rounded-xl bg-emerald-50 p-3 text-center border border-emerald-100">
                                            <div className="text-xl sm:text-2xl font-bold text-emerald-700">{importResult.created}</div>
                                            <div className="text-[11px] sm:text-xs font-medium text-emerald-600 mt-1 uppercase tracking-wide">Baru</div>
                                        </div>
                                        <div className="rounded-xl bg-blue-50 p-3 text-center border border-blue-100">
                                            <div className="text-xl sm:text-2xl font-bold text-blue-700">{importResult.updated}</div>
                                            <div className="text-[11px] sm:text-xs font-medium text-blue-600 mt-1 uppercase tracking-wide">Diperbarui</div>
                                        </div>
                                        <div className="rounded-xl bg-rose-50 p-3 text-center border border-rose-100">
                                            <div className="text-xl sm:text-2xl font-bold text-rose-700">{importResult.skipped}</div>
                                            <div className="text-[11px] sm:text-xs font-medium text-rose-600 mt-1 uppercase tracking-wide">Dilewati</div>
                                        </div>
                                    </div>
                                    {importResult.skipped_rows && importResult.skipped_rows.length > 0 && (
                                        <div className="mt-4">
                                            <p className="text-sm font-semibold text-rose-700 mb-2 flex items-center gap-1.5">
                                                <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 shrink-0" viewBox="0 0 20 20" fill="currentColor">
                                                    <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                                                </svg>
                                                Detail Data Dilewati (Baris Excel):
                                            </p>
                                            <div className="max-h-40 overflow-y-auto rounded-lg border border-rose-100 bg-rose-50/50 p-2">
                                                <ul className="space-y-1">
                                                    {importResult.skipped_rows.map((skip, idx) => (
                                                        <li key={idx} className="text-xs text-rose-600 flex items-start gap-1">
                                                            <span className="font-mono font-medium min-w-[60px] shrink-0 inline-block">Baris {skip.row}:</span>
                                                            <span className="flex-1 break-words">{skip.reason}</span>
                                                        </li>
                                                    ))}
                                                </ul>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>

                        <div className="overflow-visible rounded-2xl sm:rounded-3xl border border-border bg-white shadow-sm">
                            <div className="border-b border-border px-4 py-4 sm:px-5">
                                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                                    <div>
                                        <h4 className="text-lg font-semibold text-slate-900">Daftar Akun</h4>
                                        <p className="text-xs sm:text-sm text-slate-500">Akun yang diarsipkan tidak bisa login ke dashboard.</p>
                                    </div>
                                    <div className="rounded-2xl bg-slate-50 px-4 py-2.5 text-sm text-slate-600 flex items-center justify-between sm:block shrink-0">
                                        <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Hasil filter</p>
                                        <p className="sm:mt-0.5 font-semibold text-slate-900">{loadingUsers ? 'Memuat...' : `${users?.data?.length || 0} akun`}</p>
                                    </div>
                                </div>

                                <form onSubmit={(e) => e.preventDefault()} className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 lg:items-end">
                                    <label className="min-w-0 space-y-1.5 text-sm font-medium text-slate-700 sm:col-span-2 lg:col-span-6 block">
                                        <span>Cari pengguna</span>
                                        <input
                                            value={userFilters.search}
                                            onChange={(event) => setUserFilters((current) => ({ ...current, search: event.target.value, page: 1 }))}
                                            className="w-full min-w-0 rounded-2xl border border-slate-300 bg-white px-4 py-2.5 text-sm outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10"
                                            placeholder="Nama, username, NIP, atau NISN"
                                        />
                                    </label>
                                    <div className="flex flex-col gap-1.5 lg:col-span-2">
                                        <span className="text-sm font-medium text-slate-700">Role</span>
                                        <FilterSelect
                                            value={userFilters.role}
                                            onChange={(val) => setUserFilters((current) => ({ ...current, role: val, page: 1 }))}
                                            options={[
                                                { value: 'all', label: 'Semua role' },
                                                { value: 'admin', label: 'Admin' },
                                                { value: 'guru', label: 'Guru' },
                                                { value: 'siswa', label: 'Siswa' }
                                            ]}
                                            placeholder="Semua role"
                                            icon="🎭"
                                            align="left"
                                            className="w-full"
                                            accentClass={
                                                userFilters.role === 'admin' ? 'bg-yellow-100 border-yellow-200 text-yellow-700 shadow-md shadow-yellow-500/25' :
                                                userFilters.role === 'guru' ? 'bg-blue-600 border-blue-600 text-white shadow-md shadow-blue-600/25' :
                                                userFilters.role === 'siswa' ? 'bg-orange-100 border-orange-200 text-orange-800 shadow-md shadow-orange-600/25' : undefined
                                            }
                                            dropdownAccentClass={
                                                userFilters.role === 'admin' ? 'bg-yellow-100 text-yellow-700' :
                                                userFilters.role === 'guru' ? 'bg-blue-600 text-white' :
                                                userFilters.role === 'siswa' ? 'bg-orange-200 text-orange-800' : undefined
                                            }
                                        />
                                    </div>
                                    <div className="flex flex-col gap-1.5 lg:col-span-2">
                                        <span className="text-sm font-medium text-slate-700">Status</span>
                                        <FilterSelect
                                            value={userFilters.status}
                                            onChange={(val) => setUserFilters((current) => ({ ...current, status: val, page: 1 }))}
                                            options={[
                                                { value: 'all', label: 'Semua status' },
                                                { value: 'active', label: 'Aktif' },
                                                { value: 'archived', label: 'Diarsipkan' }
                                            ]}
                                            placeholder="Semua status"
                                            icon={userFilters.status === 'archived' ? "🔴" : "🟢"}
                                            align="right"
                                            className="w-full"
                                        />
                                    </div>
                                    <div className="sm:col-span-2 lg:col-span-2 flex items-end">
                                        <button type="button" onClick={resetUserFilters} className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-100">
                                            Reset
                                        </button>
                                    </div>
                                </form>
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
                                            <th className="px-5 py-4 font-semibold">Nama</th>
                                            <th className="px-5 py-4 font-semibold">Username</th>
                                            <th className="px-5 py-4 font-semibold">Role</th>
                                            <th className="px-5 py-4 font-semibold">Status</th>
                                            <th className={TABLE_ACTION_HEAD_CLASS}>Aksi</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 bg-white">
                                        {loadingUsers ? (
                                            <tr>
                                                <td colSpan="6" className="px-5 py-6 text-sm text-slate-500">Memuat daftar pengguna...</td>
                                            </tr>
                                        ) : null}
                                        {(users?.data || []).map((item, index) => {
                                            const profile = item.admin || item.guru || item.siswa;

                                            return (
                                                <tr key={item.id_pengguna} className={TABLE_BODY_ROW_CLASS}>
                                                        <td className={TABLE_NUMBER_CELL_CLASS}>{(users?.from || 1) + index}</td>
                                                        <td className={TABLE_TITLE_CELL_CLASS}>{profile?.nama_lengkap || item.username}</td>
                                                        <td className={TABLE_CELL_CLASS}>{item.username}</td>
                                                        <td className={TABLE_CELL_CLASS}>
                                                            <span className={`rounded-full px-2 py-1 text-xs font-semibold capitalize ${
                                                                item.role === 'admin' ? 'bg-yellow-100 text-yellow-700' : 
                                                                item.role === 'guru' ? 'bg-blue-100 text-blue-700' : 
                                                                item.role === 'siswa' ? 'bg-orange-100 text-orange-800' : 
                                                                'bg-slate-100 text-slate-700'
                                                            }`}>
                                                                {item.role}
                                                            </span>
                                                        </td>
                                                        <td className={TABLE_CELL_CLASS}>
                                                        {item.is_aktif ? <span className="rounded-full bg-emerald-100 px-2 py-1 text-xs font-semibold text-emerald-700">Aktif</span> : <span className="rounded-full bg-rose-100 px-2 py-1 text-xs font-semibold text-rose-700">Diarsipkan</span>}
                                                    </td>
                                                        <td className={TABLE_ACTION_CELL_CLASS}>
                                                            <div className={TABLE_ACTION_WRAP_CLASS}>
                                                            <button type="button" onClick={() => {
                                                                setUserId(item.id_pengguna);
                                                                setUserTab('manual');
                                                                setUserForm({
                                                                    role: item.role,
                                                                    nama_lengkap: profile?.nama_lengkap || '',
                                                                    username: item.username || '',
                                                                    password: '',
                                                                    nip: item.guru?.nip || '',
                                                                    nisn: item.siswa?.nisn || '',
                                                                    is_aktif: Boolean(item.is_aktif),
                                                                });
                                                                setTimeout(() => {
                                                                    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                                                                }, 50);
                                                                }} className={TABLE_ACTION_PRIMARY_CLASS}>Edit</button>
                                                            {item.is_aktif ? (
                                                                    <button type="button" onClick={() => archiveUser(item.id_pengguna, 'Diarsipkan oleh admin.')} className="rounded-full border border-amber-200 px-4 py-2 text-xs font-semibold text-amber-700 transition hover:bg-amber-50">Arsipkan</button>
                                                            ) : (
                                                                    <button type="button" onClick={() => restoreUser(item.id_pengguna)} className="rounded-full border border-emerald-200 px-4 py-2 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-50">Aktifkan</button>
                                                            )}
                                                            {item.id_pengguna !== session?.user?.id_pengguna ? (
                                                                <button type="button" onClick={() => deleteUser(item.id_pengguna)} className="rounded-full border border-rose-200 px-4 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-50">Hapus</button>
                                                            ) : null}
                                                        </div>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                        {!loadingUsers && (users?.data || []).length === 0 ? (
                                            <tr>
                                                <td colSpan="6" className="px-5 py-6 text-center text-sm text-slate-500">Tidak ada pengguna yang ditemukan.</td>
                                            </tr>
                                        ) : null}
                                    </tbody>
                                </table>

                                {/* Pagination Controls */}
                                {!loadingUsers && users?.last_page > 1 && (
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-slate-200 bg-white px-4 py-4 sm:px-5 rounded-b-2xl sm:rounded-b-3xl">
                                        <p className="text-xs sm:text-sm text-slate-700">
                                            Menampilkan <span className="font-medium">{users.from}</span> hingga <span className="font-medium">{users.to}</span> dari <span className="font-medium">{users.total}</span> hasil
                                        </p>
                                        <div className="overflow-x-auto">
                                            <nav className="isolate inline-flex -space-x-px rounded-md shadow-sm" aria-label="Pagination">
                                                {(users.links || []).map((link, idx) => (
                                                    <button
                                                        type="button"
                                                        key={idx}
                                                        onClick={() => {
                                                            if (link.url) {
                                                                const url = new URL(link.url);
                                                                const page = url.searchParams.get('page');
                                                                const nextFilters = { ...userFilters, page: parseInt(page, 10) };
                                                                setUserFilters(nextFilters);
                                                                loadUsers(nextFilters);
                                                            }
                                                        }}
                                                        disabled={!link.url}
                                                        className={`relative inline-flex items-center px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-semibold whitespace-nowrap ${
                                                            link.active 
                                                                ? 'z-10 bg-primary text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'
                                                                : 'text-slate-900 ring-1 ring-inset ring-slate-300 hover:bg-slate-50 focus:z-20 focus:outline-offset-0'
                                                        } ${!link.url ? 'opacity-50 cursor-not-allowed' : ''} ${
                                                            idx === 0 ? 'rounded-l-md' : idx === (users.links.length - 1) ? 'rounded-r-md' : ''
                                                        }`}
                                                        dangerouslySetInnerHTML={{ __html: link.label }}
                                                    />
                                                ))}
                                            </nav>
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                </main>
            </div>

            <ConfirmModal
                isOpen={confirmDeleteUser.isOpen}
                title="Hapus Akun Permanen?"
                message="Apakah Anda yakin ingin menghapus akun ini secara permanen? Data yang terkait juga akan dihapus dan tidak bisa dikembalikan."
                loading={confirmDeleteUser.loading}
                onConfirm={handleConfirmDeleteUser}
                onCancel={() => setConfirmDeleteUser({ isOpen: false, idPengguna: null, loading: false })}
            />
        </DashboardLayout>
    );
}
