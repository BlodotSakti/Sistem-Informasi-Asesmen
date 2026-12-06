import React, { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '../../lib/api';

const KATEGORI_OPTIONS = [
    { value: 'all', label: 'Semua Aktivitas' },
    { value: 'autentikasi', label: 'Semua Autentikasi & Keamanan' },
    { value: 'login', label: 'Login Berhasil' },
    { value: 'login_gagal', label: 'Login Gagal' },
    { value: 'login_diblokir', label: 'Diblokir (Rate Limit)' },
    { value: 'logout', label: 'Logout' },
    { value: 'keamanan', label: 'Keamanan (Ubah Password)' },
    { value: 'sistem', label: 'Aktivitas Sistem (Data CRUD)' },
];

const ROLE_OPTIONS = [
    { value: 'all', label: 'Semua Role' },
    { value: 'admin', label: 'Admin' },
    { value: 'guru', label: 'Guru' },
    { value: 'siswa', label: 'Siswa' },
    { value: 'sistem', label: 'Tamu / Sistem' },
];

export function getLogActionBadge(tipeAksi) {
    const key = String(tipeAksi || '').toLowerCase();
    if (key === 'login') {
        return { label: 'Login', className: 'bg-emerald-100 text-emerald-700 border-emerald-200' };
    }
    if (key === 'login_gagal') {
        return { label: 'Login Gagal', className: 'bg-amber-100 text-amber-800 border-amber-200' };
    }
    if (key === 'login_diblokir') {
        return { label: 'Diblokir', className: 'bg-rose-100 text-rose-700 border-rose-200' };
    }
    if (key === 'logout') {
        return { label: 'Logout', className: 'bg-slate-100 text-slate-600 border-slate-200' };
    }
    if (key === 'keamanan') {
        return { label: 'Keamanan', className: 'bg-indigo-100 text-indigo-700 border-indigo-200' };
    }
    if (key === 'hapus') {
        return { label: 'Hapus', className: 'bg-rose-50 text-rose-700 border-rose-200' };
    }
    if (key === 'arsip') {
        return { label: 'Arsip', className: 'bg-amber-50 text-amber-700 border-amber-200' };
    }
    if (key === 'aktifkan') {
        return { label: 'Aktifkan', className: 'bg-teal-50 text-teal-700 border-teal-200' };
    }
    if (key === 'edit') {
        return { label: 'Edit', className: 'bg-sky-50 text-sky-700 border-sky-200' };
    }
    if (key === 'tambah') {
        return { label: 'Tambah', className: 'bg-blue-50 text-blue-700 border-blue-200' };
    }
    return {
        label: tipeAksi || 'Sistem',
        className: 'bg-slate-100 text-slate-700 border-slate-200',
    };
}

export function LogRoleIcon({ role, tipeAksi }) {
    const tipe = String(tipeAksi || '').toLowerCase();

    if (tipe === 'login_diblokir') {
        return (
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-rose-100 text-rose-600">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M10 1.944A11.954 11.954 0 012.166 5C2.056 5.649 2 6.319 2 7c0 5.225 3.34 9.67 8 11.317C14.66 16.67 18 12.225 18 7c0-.682-.057-1.35-.166-2.001A11.954 11.954 0 0110 1.944zM11 14a1 1 0 11-2 0 1 1 0 012 0zm0-7a1 1 0 10-2 0v3a1 1 0 102 0V7z" clipRule="evenodd" />
                </svg>
            </div>
        );
    }

    if (tipe === 'login_gagal') {
        return (
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-700">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                </svg>
            </div>
        );
    }

    if (tipe === 'login') {
        return (
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M11 16l-4-4m0 0l4-4m-4 4h14m-5 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h7a3 3 0 013 3v1" />
                </svg>
            </div>
        );
    }

    if (tipe === 'logout') {
        return (
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                </svg>
            </div>
        );
    }

    if (tipe === 'keamanan') {
        return (
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-indigo-700">
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M5 9V7a5 5 0 0110 0v2a2 2 0 012 2v5a2 2 0 01-2 2H5a2 2 0 01-2-2v-5a2 2 0 012-2zm8-2v2H7V7a3 3 0 016 0z" clipRule="evenodd" />
                </svg>
            </div>
        );
    }

    return (
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/5 text-primary">
            {role === 'admin' && (
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z" clipRule="evenodd" />
                </svg>
            )}
            {role === 'guru' && (
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                    <path d="M10.394 2.08a1 1 0 00-.788 0l-7 3a1 1 0 000 1.84L5.25 8.051a.999.999 0 01.356-.257l4-1.714a1 1 0 11.788 1.838L7.667 9.088l1.94.831a1 1 0 00.787 0l7-3a1 1 0 000-1.838l-7-3zM3.31 9.397L5 10.12v4.102a8.969 8.969 0 00-1.05-.174 1 1 0 01-.89-.89 11.115 11.115 0 01.25-3.762zM9.3 16.573A9.026 9.026 0 007 14.935v-3.957l1.818.78a3 3 0 002.364 0l5.508-2.361a11.026 11.026 0 01.25 3.762 1 1 0 01-.89.89 8.968 8.968 0 00-5.35 2.524 1 1 0 01-1.4 0zM6 18a1 1 0 001-1v-2.065a8.935 8.935 0 00-2-.712V17a1 1 0 001 1z" />
                </svg>
            )}
            {role === 'siswa' && (
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                    <path d="M9 4.804A7.968 7.968 0 005.5 4c-1.255 0-2.443.29-3.5.804v10A7.969 7.969 0 015.5 14c1.669 0 3.218.51 4.5 1.385A7.962 7.962 0 0114.5 14c1.255 0 2.443.29 3.5.804v-10A7.968 7.968 0 0014.5 4c-1.255 0-2.443.29-3.5.804V12a1 1 0 11-2 0V4.804z" />
                </svg>
            )}
            {role !== 'admin' && role !== 'guru' && role !== 'siswa' && (
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
                </svg>
            )}
        </div>
    );
}

export default function ActivityLogModal({ isOpen, onClose, session, initialKategori = 'all' }) {
    const [kategori, setKategori] = useState(initialKategori);
    const [role, setRole] = useState('all');
    const [searchInput, setSearchInput] = useState('');
    const [debouncedSearch, setDebouncedSearch] = useState('');
    const [page, setPage] = useState(1);

    const [logs, setLogs] = useState([]);
    const [meta, setMeta] = useState({ current_page: 1, last_page: 1, per_page: 15, total: 0, from: 0, to: 0 });
    const [summary, setSummary] = useState({ total: 0, login: 0, login_gagal: 0, login_diblokir: 0, logout: 0, keamanan: 0 });
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        if (isOpen) {
            setKategori(initialKategori || 'all');
            setPage(1);
        }
    }, [isOpen, initialKategori]);

    useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedSearch(searchInput.trim());
            setPage(1);
        }, 350);
        return () => clearTimeout(timer);
    }, [searchInput]);

    useEffect(() => {
        if (!isOpen) return;
        const onKeyDown = (event) => {
            if (event.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [isOpen, onClose]);

    const fetchLogs = useCallback(async () => {
        if (!isOpen) return;
        setLoading(true);
        setError('');
        try {
            const params = new URLSearchParams();
            params.set('kategori', kategori);
            params.set('role', role);
            if (debouncedSearch) params.set('search', debouncedSearch);
            params.set('page', String(page));
            params.set('per_page', '15');

            const payload = await apiFetch(`/api/admin/log-aktivitas?${params.toString()}`, session);
            if (!payload) return;

            setLogs(Array.isArray(payload.data) ? payload.data : []);
            setMeta(payload.meta || { current_page: 1, last_page: 1, per_page: 15, total: 0, from: 0, to: 0 });
            setSummary(payload.summary || { total: 0, login: 0, login_gagal: 0, login_diblokir: 0, logout: 0, keamanan: 0 });
        } catch (err) {
            setError(err.message || 'Gagal memuat riwayat log aktivitas.');
        } finally {
            setLoading(false);
        }
    }, [isOpen, kategori, role, debouncedSearch, page, session]);

    useEffect(() => {
        fetchLogs();
    }, [fetchLogs]);

    if (!isOpen) return null;

    const hasActiveFilters = kategori !== 'all' || role !== 'all' || searchInput.trim() !== '';

    const handleResetFilters = () => {
        setKategori('all');
        setRole('all');
        setSearchInput('');
        setDebouncedSearch('');
        setPage(1);
    };

    const handleQuickKategori = (nextKategori) => {
        setKategori(nextKategori);
        setPage(1);
    };

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-3 sm:p-6 backdrop-blur-xs"
            onClick={(e) => {
                if (e.target === e.currentTarget) onClose();
            }}
        >
            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="activity-log-modal-title"
                className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl sm:rounded-3xl border border-slate-200 bg-white shadow-2xl"
            >
                {/* Header */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/70 px-4 py-4 sm:px-6">
                    <div>
                        <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-primary">Audit & Pemantauan Keamanan</p>
                        <h3 id="activity-log-modal-title" className="mt-0.5 text-lg sm:text-xl font-bold text-slate-900">
                            Semua Log Aktivitas Sistem & Autentikasi
                        </h3>
                    </div>
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={fetchLogs}
                            disabled={loading}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
                        >
                            <svg xmlns="http://www.w3.org/2000/svg" className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                            </svg>
                            Segarkan
                        </button>
                        <button
                            type="button"
                            onClick={onClose}
                            aria-label="Tutup modal log aktivitas"
                            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
                        >
                            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                            </svg>
                        </button>
                    </div>
                </div>

                {/* Body */}
                <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-6 space-y-4">
                    {/* Ringkasan Cepat (Clickable Filter Cards) */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
                        <button
                            type="button"
                            onClick={() => handleQuickKategori('all')}
                            className={`rounded-2xl border p-3 text-left transition ${kategori === 'all' ? 'border-slate-900 bg-slate-900 text-white shadow-sm' : 'border-slate-200 bg-slate-50/70 text-slate-800 hover:bg-slate-100'}`}
                        >
                            <p className={`text-[11px] font-semibold uppercase tracking-wider ${kategori === 'all' ? 'text-slate-300' : 'text-slate-500'}`}>Total Log</p>
                            <p className="mt-1 text-xl font-extrabold">{summary.total}</p>
                        </button>
                        <button
                            type="button"
                            onClick={() => handleQuickKategori('login')}
                            className={`rounded-2xl border p-3 text-left transition ${kategori === 'login' ? 'border-emerald-600 bg-emerald-600 text-white shadow-sm' : 'border-emerald-200 bg-emerald-50/60 text-emerald-900 hover:bg-emerald-50'}`}
                        >
                            <p className={`text-[11px] font-semibold uppercase tracking-wider ${kategori === 'login' ? 'text-emerald-100' : 'text-emerald-700'}`}>Login Berhasil</p>
                            <p className="mt-1 text-xl font-extrabold">{summary.login}</p>
                        </button>
                        <button
                            type="button"
                            onClick={() => handleQuickKategori('login_gagal')}
                            className={`rounded-2xl border p-3 text-left transition ${kategori === 'login_gagal' ? 'border-amber-600 bg-amber-600 text-white shadow-sm' : 'border-amber-200 bg-amber-50/60 text-amber-900 hover:bg-amber-50'}`}
                        >
                            <p className={`text-[11px] font-semibold uppercase tracking-wider ${kategori === 'login_gagal' ? 'text-amber-100' : 'text-amber-700'}`}>Login Gagal</p>
                            <p className="mt-1 text-xl font-extrabold">{summary.login_gagal}</p>
                        </button>
                        <button
                            type="button"
                            onClick={() => handleQuickKategori('login_diblokir')}
                            className={`rounded-2xl border p-3 text-left transition ${kategori === 'login_diblokir' ? 'border-rose-600 bg-rose-600 text-white shadow-sm' : 'border-rose-200 bg-rose-50/60 text-rose-900 hover:bg-rose-50'}`}
                        >
                            <p className={`text-[11px] font-semibold uppercase tracking-wider ${kategori === 'login_diblokir' ? 'text-rose-100' : 'text-rose-700'}`}>Diblokir (Limit)</p>
                            <p className="mt-1 text-xl font-extrabold">{summary.login_diblokir}</p>
                        </button>
                    </div>

                    {/* Toolbar Filter & Pencarian */}
                    <div className="grid grid-cols-1 md:grid-cols-[1.4fr_1fr_0.8fr_auto] gap-2.5">
                        <div className="relative">
                            <input
                                type="text"
                                value={searchInput}
                                onChange={(e) => setSearchInput(e.target.value)}
                                placeholder="Cari nama, username, IP, atau deskripsi..."
                                className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-primary focus:ring-2 focus:ring-primary/15"
                            />
                            <svg xmlns="http://www.w3.org/2000/svg" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                            </svg>
                        </div>

                        <select
                            aria-label="Filter jenis aktivitas"
                            value={kategori}
                            onChange={(e) => {
                                setKategori(e.target.value);
                                setPage(1);
                            }}
                            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15"
                        >
                            {KATEGORI_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>{opt.label}</option>
                            ))}
                        </select>

                        <select
                            aria-label="Filter role pengguna"
                            value={role}
                            onChange={(e) => {
                                setRole(e.target.value);
                                setPage(1);
                            }}
                            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15"
                        >
                            {ROLE_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>{opt.label}</option>
                            ))}
                        </select>

                        {hasActiveFilters && (
                            <button
                                type="button"
                                onClick={handleResetFilters}
                                className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
                            >
                                Reset
                            </button>
                        )}
                    </div>

                    {error && (
                        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                            {error}
                        </div>
                    )}

                    {/* Daftar Log */}
                    {loading ? (
                        <div className="space-y-3 py-2">
                            {[1, 2, 3, 4, 5].map((i) => (
                                <div key={i} className="flex animate-pulse items-center gap-3 rounded-2xl border border-slate-100 p-3">
                                    <div className="h-10 w-10 shrink-0 rounded-full bg-slate-200" />
                                    <div className="flex-1 space-y-2">
                                        <div className="h-3 w-1/3 rounded bg-slate-200" />
                                        <div className="h-2.5 w-3/4 rounded bg-slate-200" />
                                    </div>
                                </div>
                            ))}
                        </div>
                    ) : logs.length === 0 ? (
                        <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/50 px-6 py-10 text-center">
                            <p className="text-sm font-semibold text-slate-700">Tidak ada log aktivitas yang sesuai filter.</p>
                            <p className="mt-1 text-xs text-slate-500">Coba ubah kata kunci pencarian atau pilih kategori aktivitas lainnya.</p>
                        </div>
                    ) : (
                        <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200/80 bg-white">
                            {logs.map((log) => {
                                const badge = getLogActionBadge(log.tipe_aksi);
                                return (
                                    <div key={log.id} className="flex flex-col sm:flex-row sm:items-start gap-3 p-3.5 sm:p-4 transition hover:bg-slate-50/70">
                                        <div className="flex items-start gap-3 flex-1 min-w-0">
                                            <LogRoleIcon role={log.role} tipeAksi={log.tipe_aksi} />
                                            <div className="flex-1 min-w-0">
                                                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                                                    <span className="text-sm font-semibold text-slate-900 break-words">{log.nama_lengkap}</span>
                                                    {log.username && (
                                                        <span className="text-xs text-slate-400 font-mono">({log.username})</span>
                                                    )}
                                                    <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold ${badge.className}`}>
                                                        {badge.label}
                                                    </span>
                                                    <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-600">
                                                        {log.role}
                                                    </span>
                                                </div>
                                                <p className="mt-1 text-xs sm:text-sm text-slate-600 leading-relaxed break-words">
                                                    {log.deskripsi}
                                                </p>
                                            </div>
                                        </div>
                                        <div className="sm:shrink-0 sm:text-right pl-13 sm:pl-0">
                                            <span className="text-xs font-medium text-slate-400 whitespace-nowrap">{log.tanggal}</span>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>

                {/* Footer Pagination */}
                <div className="flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/70 px-4 py-3 sm:px-6">
                    <p className="text-xs text-slate-500">
                        {meta.total > 0
                            ? `Menampilkan ${meta.from ?? 0}–${meta.to ?? 0} dari ${meta.total} log aktivitas`
                            : 'Menampilkan 0 log aktivitas'}
                    </p>
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            disabled={loading || meta.current_page <= 1}
                            onClick={() => setPage((p) => Math.max(1, p - 1))}
                            className="rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            ← Sebelumnya
                        </button>
                        <span className="text-xs font-semibold text-slate-600 px-2">
                            Hal. {meta.current_page} / {meta.last_page}
                        </span>
                        <button
                            type="button"
                            disabled={loading || meta.current_page >= meta.last_page}
                            onClick={() => setPage((p) => Math.min(meta.last_page, p + 1))}
                            className="rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            Berikutnya →
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
