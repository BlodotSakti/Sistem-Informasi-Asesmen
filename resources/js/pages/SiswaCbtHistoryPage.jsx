import { useEffect, useMemo, useState } from 'react';
import DashboardLayout from '../components/layout/DashboardLayout';
import StatCard from '../components/ui/StatCard';
import FilterSelect from '../components/ui/FilterSelect';
import AnalisisDiagnostikCard from '../components/ui/AnalisisDiagnostikCard';
import ImageLightboxModal from '../components/ui/ImageLightboxModal';
import CbtAudioPlayer from '../components/ui/CbtAudioPlayer';
import { MenjodohkanReviewList } from '../components/ui/SoalJenisEditor';
import MathText, { MathEssayAnswerDisplay } from '../components/ui/MathText';
import { getPgOptionImage, shouldHidePgOptionText, classifySoalStatus, summarizeSoalStatuses } from '../lib/soalHelpers';
import { siswaNavigation } from './siswa/siswaNavigation';
import { apiFetch, getMediaUrl } from '../lib/api';
import { hasActiveSession } from '../lib/session';
import { PopupModal } from '../components/ui/ConfirmModal';

const isMissedHistoryItem = (item) => (Number(item?.jumlah_dijawab) || 0) === 0 && !item?.submitted_at;

export default function SiswaCbtHistoryPage({ session, onLogout }) {
    const [history, setHistory] = useState([]);
    const [tahunAjaranOptions, setTahunAjaranOptions] = useState([]);
    const [tahunAjaranFilter, setTahunAjaranFilter] = useState('');
    const [mapelFilter, setMapelFilter] = useState('');
    const [jenisFilter, setJenisFilter] = useState('');
    const [statusFilter, setStatusFilter] = useState('semua');
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [reviewData, setReviewData] = useState(null);
    const [reviewLoading, setReviewLoading] = useState(false);
    const [selectedAttemptNumber, setSelectedAttemptNumber] = useState(null);
    const [searchTerm, setSearchTerm] = useState('');
    const [popup, setPopup] = useState(null);
    const [zoomedImageUrl, setZoomedImageUrl] = useState(null);
    const [zoomedImageCaption, setZoomedImageCaption] = useState('');

    const openZoomModal = (url, caption = '') => {
        setZoomedImageUrl(url || null);
        setZoomedImageCaption(caption || '');
    };

    useEffect(() => {
        if (!hasActiveSession(session)) return;
        let mounted = true;

        (async () => {
            try {
                setLoading(true);
                const data = await apiFetch('/api/siswa/cbt/riwayat', session);
                if (mounted) {
                    setHistory(data?.data || []);
                    setTahunAjaranOptions(data?.tahun_ajaran_options || []);
                }
            } catch (err) {
                if (mounted) setError(err.message || 'Gagal memuat riwayat CBT.');
            } finally {
                if (mounted) setLoading(false);
            }
        })();

        return () => { mounted = false; };
    }, [session]);

    const validHistory = useMemo(() => {
        const now = new Date();
        return history.filter(item => {
            if (item.jumlah_dijawab > 0 || item.submitted_at) return true;
            if (item.waktu_mulai && item.durasi_menit) {
                const endTime = new Date(new Date(item.waktu_mulai).getTime() + item.durasi_menit * 60000);
                if (now > endTime) return true;
            }
            return false;
        });
    }, [history]);

    const availableTahunAjaran = useMemo(() => {
        const years = new Set(tahunAjaranOptions.filter(Boolean));
        validHistory.forEach((item) => {
            if (item.tahun_ajaran) years.add(item.tahun_ajaran);
        });
        return Array.from(years).sort((a, b) => String(b).localeCompare(String(a)));
    }, [tahunAjaranOptions, validHistory]);

    const yearFilteredHistory = useMemo(() => {
        if (!tahunAjaranFilter) return validHistory;
        return validHistory.filter((item) => item.tahun_ajaran === tahunAjaranFilter);
    }, [validHistory, tahunAjaranFilter]);

    const availableMapel = useMemo(() => {
        const set = new Set();
        yearFilteredHistory.forEach((item) => {
            const label = String(item.mata_pelajaran || '').trim();
            if (label) set.add(label);
        });
        return Array.from(set).sort((a, b) => a.localeCompare(b, 'id'));
    }, [yearFilteredHistory]);

    const availableJenis = useMemo(() => {
        const base = ['ujian', 'pretest', 'posttest'];
        const extra = new Set();
        yearFilteredHistory.forEach((item) => {
            const j = String(item.jenis_asesmen || '').trim().toLowerCase();
            if (j && !base.includes(j)) extra.add(j);
        });
        const labelOf = (v) => (v === 'ujian' ? 'Ujian' : v === 'pretest' ? 'Pretest' : v === 'posttest' ? 'Posttest' : v.charAt(0).toUpperCase() + v.slice(1));
        return [...base, ...Array.from(extra).sort()].map((value) => ({ value, label: labelOf(value) }));
    }, [yearFilteredHistory]);

    const baseFilteredHistory = useMemo(() => {
        const search = searchTerm.trim().toLowerCase();
        return yearFilteredHistory.filter((item) => {
            if (mapelFilter && String(item.mata_pelajaran || '').trim() !== mapelFilter) return false;
            if (jenisFilter && String(item.jenis_asesmen || '').trim().toLowerCase() !== jenisFilter) return false;
            if (!search) return true;
            return [item.mata_pelajaran, item.kelas, item.tahun_ajaran, item.jenis_asesmen, item.tipe_soal]
                .filter(Boolean)
                .some((v) => String(v).toLowerCase().includes(search));
        });
    }, [searchTerm, yearFilteredHistory, mapelFilter, jenisFilter]);

    const statusCounts = useMemo(() => {
        const counts = { semua: baseFilteredHistory.length, dikerjakan: 0, terlewat: 0, ai: 0 };
        baseFilteredHistory.forEach((item) => {
            const missed = isMissedHistoryItem(item);
            if (missed) {
                counts.terlewat += 1;
            } else {
                counts.dikerjakan += 1;
                if (item.has_analisis) counts.ai += 1;
            }
        });
        return counts;
    }, [baseFilteredHistory]);

    const filteredHistory = useMemo(() => {
        if (statusFilter === 'semua') return baseFilteredHistory;
        return baseFilteredHistory.filter((item) => {
            const missed = isMissedHistoryItem(item);
            if (statusFilter === 'dikerjakan') return !missed;
            if (statusFilter === 'terlewat') return missed;
            if (statusFilter === 'ai') return !missed && Boolean(item.has_analisis);
            return true;
        });
    }, [baseFilteredHistory, statusFilter]);

    const hasActiveHistoryFilters = Boolean(
        searchTerm.trim() !== '' ||
        tahunAjaranFilter !== '' ||
        mapelFilter !== '' ||
        jenisFilter !== '' ||
        statusFilter !== 'semua'
    );

    const resetHistoryFilters = () => {
        setSearchTerm('');
        setTahunAjaranFilter('');
        setMapelFilter('');
        setJenisFilter('');
        setStatusFilter('semua');
    };

    const stats = useMemo(() => {
        const completedItems = yearFilteredHistory.filter((h) => !isMissedHistoryItem(h));
        const missedCount = yearFilteredHistory.length - completedItems.length;

        if (completedItems.length === 0) {
            return { total: 0, rataRata: 0, tertinggi: 0, terlewat: missedCount };
        }

        const scores = completedItems.map((h) => (h.total_bobot > 0 ? (h.total_skor / h.total_bobot) * 100 : 0));
        return {
            total: completedItems.length,
            rataRata: Number((scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(2)),
            tertinggi: Number(Math.max(...scores).toFixed(2)),
            terlewat: missedCount,
        };
    }, [yearFilteredHistory]);

    const openReview = async (idSesi) => {
        try {
            setReviewLoading(true);
            setReviewData(null);
            setSelectedAttemptNumber(null);
            const data = await apiFetch(`/api/siswa/cbt/${idSesi}/review`, session);
            setReviewData(data);
        } catch (err) {
            setPopup({
                title: 'Gagal Memuat Review',
                message: err.message || 'Gagal memuat review pengerjaan CBT.',
                isError: true,
            });
        } finally {
            setReviewLoading(false);
        }
    };

    const formatJawaban = (value, jenisSoal) => {
        if (!value) return '-';
        if (jenisSoal === 'pilihan_ganda_kompleks') {
            try {
                const arr = JSON.parse(value);
                if (Array.isArray(arr)) return arr.join(', ');
            } catch { /* fallback */ }
        }
        return value;
    };

    return (
        <DashboardLayout title="Riwayat CBT" user={session?.user} navigation={siswaNavigation} onLogout={onLogout} profileHref="/siswa/profil">
            <div className="space-y-6">
                {/* Stats */}
                <section className="overflow-hidden rounded-2xl sm:rounded-[2.5rem] border border-[#8A2332]/30 bg-gradient-to-br from-[#8A2332] via-primary to-secondary px-4 py-6 sm:px-8 sm:py-10 shadow-lg backdrop-blur-xl relative">
                    <p className="text-xs uppercase tracking-[0.4em] text-accent font-bold">Riwayat Ujian CBT</p>
                    <h3 className="mt-2 text-2xl sm:text-3xl font-semibold text-[#EEDCC8]">Nilai CBT yang pernah dikerjakan</h3>
                    <div className={`mt-6 grid gap-3 sm:gap-4 ${!loading && stats.terlewat > 0 ? 'grid-cols-2 lg:grid-cols-4' : 'grid-cols-1 sm:grid-cols-3'}`}>
                        <StatCard 
                            label="Total CBT" 
                            value={loading ? '...' : stats.total} 
                            description="Ujian yang telah dikerjakan" 
                            tone="blue" 
                            className="!bg-[#EEDCC8] !border-transparent" 
                            icon={
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
                                </svg>
                            }
                        />
                        <StatCard 
                            label="Rata-Rata" 
                            value={loading ? '...' : stats.rataRata} 
                            description="Rata-rata ujian yang dikerjakan" 
                            tone="amber" 
                            className="!bg-[#EEDCC8] !border-transparent" 
                            icon={
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path d="M12 14l9-5-9-5-9 5 9 5z" />
                                    <path d="M12 14l6.16-3.422a12.083 12.083 0 01.665 6.479A11.952 11.952 0 0012 20.055a11.952 11.952 0 00-6.824-2.998 12.078 12.078 0 01.665-6.479L12 14z" />
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 14l9-5-9-5-9 5 9 5zm0 0l6.16-3.422a12.083 12.083 0 01.665 6.479A11.952 11.952 0 0012 20.055a11.952 11.952 0 00-6.824-2.998 12.078 12.078 0 01.665-6.479L12 14zm-4 6v-7.5l4-2.222" />
                                </svg>
                            }
                        />
                        <StatCard 
                            label="Tertinggi" 
                            value={loading ? '...' : stats.tertinggi} 
                            description="Nilai skor tertinggi yang diraih" 
                            tone="slate" 
                            className="!bg-[#EEDCC8] !border-transparent" 
                            icon={
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z" />
                                </svg>
                            }
                        />
                        {!loading && stats.terlewat > 0 && (
                            <StatCard
                                label="Terlewat"
                                value={stats.terlewat}
                                description="Ujian tidak dikerjakan (di luar rata-rata)"
                                tone="error"
                                className="!bg-[#EEDCC8] !border-transparent"
                                icon={
                                    <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                                    </svg>
                                }
                            />
                        )}
                    </div>
                </section>

                {error && <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>}

                {/* Table */}
                <section className="rounded-3xl border border-border bg-white p-4 sm:p-6 shadow-sm space-y-4">
                    {/* Quick Filter Status */}
                    <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Filter status riwayat CBT">
                            {[
                                { key: 'semua', label: 'Semua', count: statusCounts.semua, activeClass: 'bg-primary text-white border-primary shadow-sm', badgeActive: 'bg-white/20 text-white', badgeIdle: 'bg-slate-100 text-slate-600' },
                                { key: 'dikerjakan', label: 'Dikerjakan', count: statusCounts.dikerjakan, activeClass: 'bg-emerald-600 text-white border-emerald-600 shadow-sm', badgeActive: 'bg-white/20 text-white', badgeIdle: 'bg-emerald-50 text-emerald-700' },
                                { key: 'terlewat', label: 'Terlewat', count: statusCounts.terlewat, activeClass: 'bg-rose-600 text-white border-rose-600 shadow-sm', badgeActive: 'bg-white/20 text-white', badgeIdle: 'bg-rose-50 text-rose-700' },
                                { key: 'ai', label: '🤖 Ada Analisis AI', count: statusCounts.ai, activeClass: 'bg-indigo-600 text-white border-indigo-600 shadow-sm', badgeActive: 'bg-white/20 text-white', badgeIdle: 'bg-indigo-50 text-indigo-700' },
                            ].map((tab) => {
                                const isSelected = statusFilter === tab.key;
                                return (
                                    <button
                                        key={tab.key}
                                        type="button"
                                        role="tab"
                                        aria-selected={isSelected}
                                        data-testid={`history-filter-${tab.key}`}
                                        onClick={() => setStatusFilter(tab.key)}
                                        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                                            isSelected
                                                ? tab.activeClass
                                                : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                                        }`}
                                    >
                                        <span>{tab.label}</span>
                                        <span className={`inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-bold ${isSelected ? tab.badgeActive : tab.badgeIdle}`}>
                                            {tab.count}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                        {hasActiveHistoryFilters && (
                            <button
                                type="button"
                                onClick={resetHistoryFilters}
                                data-testid="btn-reset-history-filters"
                                className="inline-flex items-center gap-1 self-start sm:self-auto rounded-full border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 cursor-pointer whitespace-nowrap"
                            >
                                <span>✕ Reset Filter</span>
                            </button>
                        )}
                    </div>

                    {/* Pencarian + Tahun Ajaran + Mapel + Jenis Asesmen */}
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12 lg:items-end">
                        <label className="block space-y-1.5 text-sm font-medium text-slate-700 sm:col-span-2 lg:col-span-5">
                            <span>Cari riwayat</span>
                            <input value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-2.5 text-sm outline-none transition focus:border-slate-900" placeholder="Mapel, kelas, jenis..." />
                        </label>
                        <div className="space-y-1.5 lg:col-span-2">
                            <span className="block text-sm font-medium text-slate-700">Tahun Ajaran</span>
                            <FilterSelect
                                id="filter-tahun-ajaran-cbt"
                                value={tahunAjaranFilter}
                                onChange={setTahunAjaranFilter}
                                options={[
                                    { value: '', label: 'Semua Tahun Ajaran' },
                                    ...availableTahunAjaran.map((ta) => ({ value: ta, label: ta })),
                                ]}
                                placeholder="Semua Tahun Ajaran"
                                icon="📅"
                                align="left"
                                className="w-full"
                            />
                        </div>
                        <div className="space-y-1.5 lg:col-span-3">
                            <span className="block text-sm font-medium text-slate-700">Mata Pelajaran</span>
                            <FilterSelect
                                id="filter-mapel-riwayat-cbt"
                                value={mapelFilter}
                                onChange={setMapelFilter}
                                options={[
                                    { value: '', label: 'Semua Mata Pelajaran' },
                                    ...availableMapel.map((m) => ({ value: m, label: m })),
                                ]}
                                placeholder="Semua Mata Pelajaran"
                                icon="📚"
                                align="left"
                                className="w-full"
                            />
                        </div>
                        <div className="space-y-1.5 sm:col-span-2 lg:col-span-2">
                            <span className="block text-sm font-medium text-slate-700">Jenis Asesmen</span>
                            <FilterSelect
                                id="filter-jenis-riwayat-cbt"
                                value={jenisFilter}
                                onChange={setJenisFilter}
                                options={[
                                    { value: '', label: 'Semua Jenis Asesmen' },
                                    ...availableJenis,
                                ]}
                                placeholder="Semua Jenis Asesmen"
                                icon="📝"
                                align="right"
                                className="w-full"
                            />
                        </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-[11px] sm:text-xs text-slate-500 italic flex items-center">
                            <svg className="w-3 h-3 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4"></path></svg>
                            Geser tabel ke kanan/kiri untuk melihat detail selengkapnya
                        </p>
                        {!loading && validHistory.length > 0 && (
                            <p className="text-xs font-medium text-slate-500" data-testid="history-filter-count">
                                Menampilkan <strong className="text-slate-800">{filteredHistory.length}</strong> dari <strong className="text-slate-800">{validHistory.length}</strong> riwayat
                            </p>
                        )}
                    </div>
                    <div className="overflow-x-auto">
                        <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                            <thead className="border-b border-border bg-slate-50 text-xs uppercase tracking-[0.2em] text-slate-500">
                                <tr>
                                    <th className="px-4 py-3 font-semibold text-center w-12">No.</th>
                                    <th className="px-4 py-3 font-semibold">Mata Pelajaran</th>
                                    <th className="px-4 py-3 font-semibold">Kelas</th>
                                    <th className="px-4 py-3 font-semibold">Tipe Soal</th>
                                    <th className="px-4 py-3 font-semibold">Jenis</th>
                                    <th className="px-4 py-3 font-semibold">Soal</th>
                                    <th className="px-4 py-3 font-semibold">Benar</th>
                                    <th className="px-4 py-3 font-semibold text-center">Skor</th>
                                    <th className="px-4 py-3 font-semibold text-center">Aksi</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 bg-white">
                                {filteredHistory.map((item, index) => {
                                    const persen = item.total_bobot > 0 ? Number(((item.total_skor / item.total_bobot) * 100).toFixed(2)) : 0;
                                    const isMissed = isMissedHistoryItem(item);
                                    
                                    return (
                                        <tr key={item.id_sesi} className="align-top hover:bg-slate-50/70">
                                            <td className="px-4 py-3 font-semibold text-slate-500 text-center">{index + 1}</td>
                                            <td className="px-4 py-3 font-semibold text-slate-900">
                                                <div>{item.mata_pelajaran || '-'}</div>
                                                <div className="flex flex-wrap items-center gap-1 mt-1">
                                                    {item.jumlah_percobaan > 1 && (
                                                        <span className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-700 border border-blue-200">
                                                            <svg className="w-3 h-3 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                                                            </svg>
                                                            {item.jumlah_percobaan}x Dikerjakan
                                                        </span>
                                                    )}
                                                    {item.diikuti_susulan && (
                                                        <span
                                                            className="inline-flex items-center gap-1 rounded-md bg-violet-100 px-2 py-0.5 text-[10px] font-bold text-violet-800 border border-violet-300"
                                                            title={item.catatan_susulan ? `Ujian Susulan • ${item.catatan_susulan}` : 'Dikerjakan melalui akses ujian susulan'}
                                                        >
                                                            📌 Ikut Susulan
                                                        </span>
                                                    )}
                                                </div>
                                            </td>
                                            <td className="px-4 py-3 text-slate-600">
                                                <div>{item.kelas || '-'}</div>
                                                {item.tahun_ajaran && (
                                                    <div className="mt-0.5 text-[11px] font-medium text-slate-400">{item.tahun_ajaran}</div>
                                                )}
                                            </td>
                                            <td className="px-4 py-3 text-slate-600">{item.tipe_soal || '-'}</td>
                                            <td className="px-4 py-3 text-slate-600 capitalize">{item.jenis_asesmen}</td>
                                            <td className="px-4 py-3 text-slate-600">{item.jumlah_dijawab}/{item.jumlah_soal}</td>
                                            <td className="px-4 py-3 text-slate-600">{item.jumlah_benar}</td>
                                            <td className="px-4 py-3 text-center">
                                                {isMissed ? (
                                                    <span className="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold bg-rose-100 text-rose-700">
                                                        Terlewat
                                                    </span>
                                                ) : (
                                                    <div className="flex flex-col items-center gap-1">
                                                        <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold ${persen >= 70 ? 'bg-emerald-100 text-emerald-700' : persen >= 50 ? 'bg-amber-100 text-amber-700' : 'bg-rose-100 text-rose-700'}`}>
                                                            {Number(item.total_skor).toFixed(2)}/{item.total_bobot} ({persen}%)
                                                        </span>
                                                        {item.riwayat_percobaan && item.riwayat_percobaan.length > 1 && (() => {
                                                            const isTerbaruMode = item.metode_penilaian === 'terbaru';
                                                            const usedAttemptNum = item.percobaan_dipakai ?? item.percobaan_tertinggi ?? (
                                                                isTerbaruMode
                                                                    ? item.riwayat_percobaan[item.riwayat_percobaan.length - 1]?.percobaan_ke
                                                                    : item.riwayat_percobaan.reduce((prev, curr) => (Number(curr.total_skor) >= Number(prev.total_skor) ? curr : prev), item.riwayat_percobaan[0])?.percobaan_ke
                                                            );
                                                            return (
                                                                <div className="flex flex-wrap justify-center gap-1 mt-0.5" title="Nilai setiap percobaan">
                                                                    {item.riwayat_percobaan.map((p) => {
                                                                        const isUsed = usedAttemptNum !== undefined && usedAttemptNum !== null
                                                                            ? p.percobaan_ke === usedAttemptNum
                                                                            : Number(p.total_skor) === Number(item.total_skor);
                                                                        return (
                                                                            <span 
                                                                                key={p.percobaan_ke} 
                                                                                className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                                                                    isUsed 
                                                                                        ? (isTerbaruMode
                                                                                            ? 'bg-sky-100 text-sky-800 border border-sky-300 font-bold'
                                                                                            : 'bg-emerald-100 text-emerald-800 border border-emerald-300 font-bold')
                                                                                        : 'bg-slate-100 text-slate-600 border border-slate-200'
                                                                                }`}
                                                                                title={`Percobaan ke-${p.percobaan_ke}: ${p.total_skor} (${isUsed ? (isTerbaruMode ? 'Nilai Terbaru Digunakan' : 'Nilai Tertinggi Digunakan') : 'Riwayat'})`}
                                                                            >
                                                                                P{p.percobaan_ke}: {p.total_skor}{isUsed ? ' ★' : ''}
                                                                            </span>
                                                                        );
                                                                    })}
                                                                </div>
                                                            );
                                                        })()}
                                                    </div>
                                                )}
                                            </td>
                                            <td className="px-4 py-3 text-center">
                                                <div className="flex items-center justify-end gap-2">
                                                    {item.has_analisis && !isMissed && <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary">🤖 AI</span>}
                                                    {isMissed ? (
                                                        <span className="text-xs font-medium text-slate-400 italic">Tidak ada review</span>
                                                    ) : (
                                                        <button onClick={() => openReview(item.id_sesi)} className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-white transition hover:bg-primary/85">
                                                            Review
                                                        </button>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                                {!loading && filteredHistory.length === 0 && (
                                    <tr>
                                        <td colSpan="9" className="px-4 py-8 text-center text-sm text-slate-500">Belum ada riwayat CBT.</td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </section>

                {/* Review Modal */}
                {(reviewData || reviewLoading) && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4" onClick={() => !reviewLoading && setReviewData(null)}>
                        <div className="w-full max-w-4xl max-h-[85vh] overflow-y-auto rounded-3xl bg-white shadow-xl" onClick={(e) => e.stopPropagation()}>
                            {reviewLoading ? (
                                <div className="flex items-center justify-center py-20">
                                    <div className="h-10 w-10 animate-spin rounded-full border-b-2 border-t-2 border-primary"></div>
                                </div>
                            ) : reviewData ? (
                                <>
                                    <div className="sticky top-0 z-20 bg-white border-b border-border px-6 py-5 flex justify-between items-center">
                                        <div>
                                            <h3 className="text-xl font-bold text-slate-900">Review: {reviewData.sesi.mata_pelajaran}</h3>
                                            <p className="text-sm text-slate-500 capitalize">{reviewData.sesi.jenis_asesmen} — {reviewData.sesi.kelas}</p>
                                        </div>
                                        <button onClick={() => setReviewData(null)} className="text-2xl text-slate-400 hover:text-slate-600">&times;</button>
                                    </div>
                                    <div className="px-6 py-4">
                                        {(() => {
                                            const isTerbaruMode = reviewData.sesi?.metode_penilaian === 'terbaru';
                                            const highestAttemptNum = reviewData.percobaan_dipakai ?? reviewData.percobaan_tertinggi ?? (
                                                isTerbaruMode
                                                    ? reviewData.riwayat_percobaan?.[reviewData.riwayat_percobaan.length - 1]?.percobaan_ke
                                                    : reviewData.riwayat_percobaan?.reduce((prev, curr) => (Number(curr.total_skor) > Number(prev.total_skor) ? curr : prev), reviewData.riwayat_percobaan[0])?.percobaan_ke
                                            );
                                            const currentAttemptNum = selectedAttemptNumber ?? (highestAttemptNum || reviewData.riwayat_percobaan?.length || 1);
                                            const activeAttempt = reviewData.riwayat_percobaan?.find(p => p.percobaan_ke === currentAttemptNum) || reviewData.riwayat_percobaan?.[reviewData.riwayat_percobaan.length - 1];
                                            const isViewingLatest = activeAttempt && activeAttempt.percobaan_ke === reviewData.riwayat_percobaan?.length;
                                            const isViewingHighest = activeAttempt && activeAttempt.percobaan_ke === highestAttemptNum;

                                            const soalMap = new Map((reviewData.soal || []).map((s) => [Number(s.id_detail), s]));
                                            const questionsToRender = (activeAttempt?.data_jawaban && Array.isArray(activeAttempt.data_jawaban) && activeAttempt.data_jawaban.length > 0)
                                                ? activeAttempt.data_jawaban.map((dj) => {
                                                    const base = soalMap.get(Number(dj.id_detail)) || {};
                                                    return {
                                                        ...base,
                                                        ...dj,
                                                        gambar_soal: dj.gambar_soal ?? base.gambar_soal,
                                                        gambar_soal_url: dj.gambar_soal_url ?? base.gambar_soal_url,
                                                        gambar_opsi: dj.gambar_opsi ?? base.gambar_opsi,
                                                        audio_soal: dj.audio_soal ?? base.audio_soal,
                                                        audio_soal_url: dj.audio_soal_url ?? base.audio_soal_url,
                                                        batas_putar_audio: dj.batas_putar_audio ?? base.batas_putar_audio,
                                                        taksonomi_bloom: dj.taksonomi_bloom ?? base.taksonomi_bloom,
                                                        bobot_nilai: dj.bobot_nilai ?? base.bobot_nilai,
                                                    };
                                                })
                                                : (reviewData.soal || []);

                                            const statusSummary = summarizeSoalStatuses(questionsToRender);
                                            const expectedTotalSoal = Number(activeAttempt?.jumlah_soal ?? reviewData.jumlah_soal ?? questionsToRender.length);
                                            const hasCompleteItems = questionsToRender.length > 0 && questionsToRender.length >= expectedTotalSoal;

                                            const displaySkor = activeAttempt ? activeAttempt.total_skor : reviewData.total_skor;
                                            const displayBobot = activeAttempt ? activeAttempt.total_bobot : reviewData.total_bobot;
                                            const displayBenar = hasCompleteItems
                                                ? statusSummary.benar
                                                : (activeAttempt ? activeAttempt.jumlah_benar : reviewData.jumlah_benar);
                                            const displaySebagian = statusSummary.sebagian;
                                            const displayMenunggu = statusSummary.menunggu;
                                            const displaySalah = hasCompleteItems
                                                ? statusSummary.salah
                                                : Math.max(0, (activeAttempt ? activeAttempt.jumlah_salah : (reviewData.jumlah_soal - reviewData.jumlah_benar)) - displaySebagian);
                                            const hasSebagianBenar = displaySebagian > 0;
                                            const hasMenungguKoreksi = displayMenunggu > 0;
                                            const reviewCardCount = 4 + (hasSebagianBenar ? 1 : 0) + (hasMenungguKoreksi ? 1 : 0);
                                            const reviewGridClass = reviewCardCount >= 6
                                                ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-6'
                                                : reviewCardCount === 5
                                                    ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5'
                                                    : 'grid-cols-2 sm:grid-cols-4';
                                            const displayPersen = displayBobot > 0 ? Number(((displaySkor / displayBobot) * 100).toFixed(2)) : 0;

                                            return (
                                                <>
                                                    {hasMenungguKoreksi && (
                                                        <div className="mb-4 rounded-2xl border border-sky-200 bg-sky-50/80 px-4 py-3 text-xs sm:text-sm text-sky-900" data-testid="review-banner-menunggu-koreksi">
                                                            <span className="font-bold">⏳ Menunggu Koreksi Guru:</span> Terdapat <strong>{displayMenunggu} soal esai</strong> pada percobaan ini yang sedang menunggu koreksi manual Guru. Skor akhir akan diperbarui setelah Guru memvalidasi nilai.
                                                        </div>
                                                    )}

                                                    {/* Score summary */}
                                                    <div className={`mb-6 grid gap-3 sm:gap-4 ${reviewGridClass}`}>
                                                        <div className="rounded-2xl bg-primary/5 px-4 py-4 text-center">
                                                            <p className="text-2xl font-bold text-primary">{Number(displaySkor).toFixed(2)}/{displayBobot}</p>
                                                            <p className="text-xs text-primary">Total Skor</p>
                                                        </div>
                                                        <div className="rounded-2xl bg-emerald-50 px-4 py-4 text-center" data-testid="review-summary-benar">
                                                            <p className="text-2xl font-bold text-emerald-700">{displayBenar}</p>
                                                            <p className="text-xs text-emerald-600">Benar</p>
                                                        </div>
                                                        {hasSebagianBenar && (
                                                            <div className="rounded-2xl border border-amber-200/70 bg-amber-50 px-4 py-4 text-center" data-testid="review-summary-sebagian">
                                                                <p className="text-2xl font-bold text-amber-700">{displaySebagian}</p>
                                                                <p className="text-xs text-amber-700">Sebagian Benar</p>
                                                            </div>
                                                        )}
                                                        {hasMenungguKoreksi && (
                                                            <div className="rounded-2xl border border-sky-200/80 bg-sky-50 px-4 py-4 text-center" data-testid="review-summary-menunggu">
                                                                <p className="text-2xl font-bold text-sky-700">{displayMenunggu}</p>
                                                                <p className="text-xs text-sky-700">Menunggu Koreksi</p>
                                                            </div>
                                                        )}
                                                        <div className="rounded-2xl bg-rose-50 px-4 py-4 text-center" data-testid="review-summary-salah">
                                                            <p className="text-2xl font-bold text-rose-700">{displaySalah}</p>
                                                            <p className="text-xs text-error">Salah</p>
                                                        </div>
                                                        <div className={`rounded-2xl px-4 py-4 text-center ${reviewCardCount === 5 ? 'col-span-2 sm:col-span-1 bg-slate-100/80' : reviewCardCount >= 6 ? 'bg-slate-100/80' : 'bg-amber-50'}`}>
                                                            <p className={`text-2xl font-bold ${reviewCardCount > 4 ? 'text-slate-700' : 'text-amber-700'}`}>
                                                                {displayPersen}%
                                                            </p>
                                                            <p className={`text-xs ${reviewCardCount > 4 ? 'text-slate-500' : 'text-accent'}`}>Persentase</p>
                                                        </div>
                                                    </div>

                                                    {/* Riwayat Nilai Setiap Percobaan */}
                                                    {reviewData.riwayat_percobaan && reviewData.riwayat_percobaan.length > 1 && (
                                                        <div className="mb-6 rounded-2xl border border-blue-200 bg-blue-50/70 p-4">
                                                            <div className="flex items-center justify-between mb-3">
                                                                <h4 className="text-xs font-bold uppercase tracking-wider text-blue-900 flex items-center gap-1.5">
                                                                    <svg className="w-4 h-4 text-blue-700" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                                                                    </svg>
                                                                    Riwayat Nilai Setiap Percobaan Anda ({reviewData.riwayat_percobaan.length}x Pengerjaan)
                                                                </h4>
                                                                <span className="text-[11px] text-blue-700 font-semibold bg-blue-100 px-2.5 py-0.5 rounded-full">
                                                                    Klik kartu untuk melihat jawaban percobaan
                                                                </span>
                                                            </div>
                                                            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                                                                {reviewData.riwayat_percobaan.map((p) => {
                                                                    const isHighest = p.percobaan_ke === highestAttemptNum;
                                                                    const isLatest = p.percobaan_ke === reviewData.riwayat_percobaan.length;
                                                                    const isSelected = p.percobaan_ke === currentAttemptNum;
                                                                    const persentase = p.total_bobot > 0 ? ((p.total_skor / p.total_bobot) * 100).toFixed(1) : 0;
                                                                    return (
                                                                        <button
                                                                            key={p.percobaan_ke}
                                                                            type="button"
                                                                            onClick={() => setSelectedAttemptNumber(p.percobaan_ke)}
                                                                            className={`text-left rounded-xl border p-3 transition-all cursor-pointer ${
                                                                                isSelected
                                                                                    ? 'bg-white border-primary shadow-sm ring-2 ring-primary/60'
                                                                                    : 'bg-white/80 border-slate-200 hover:bg-white hover:border-slate-300'
                                                                            }`}
                                                                        >
                                                                            <div className="flex items-center justify-between">
                                                                                <span className="text-xs font-bold text-slate-800">
                                                                                    Percobaan ke-{p.percobaan_ke}
                                                                                    {isHighest && (
                                                                                        <span className={`ml-1 text-[10px] font-extrabold px-1.5 py-0.5 rounded-full ${
                                                                                            isTerbaruMode
                                                                                                ? 'text-sky-700 bg-sky-100'
                                                                                                : 'text-emerald-700 bg-emerald-100'
                                                                                        }`}>
                                                                                            {isTerbaruMode ? '🕒 Terbaru (Digunakan)' : '🏆 Tertinggi'}
                                                                                        </span>
                                                                                    )}
                                                                                    {isLatest && !isHighest && <span className="ml-1 text-[10px] text-blue-700 font-semibold bg-blue-100 px-1.5 py-0.5 rounded-full">Terbaru</span>}
                                                                                    {isSelected && <span className="ml-1 text-[10px] text-primary font-bold bg-primary/10 px-1.5 py-0.5 rounded-full">Sedang Dilihat</span>}
                                                                                </span>
                                                                                <span className="text-xs font-extrabold text-primary">{p.total_skor} / {p.total_bobot} ({persentase}%)</span>
                                                                            </div>
                                                                            <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
                                                                                <span>Benar: <strong className="text-emerald-700">{p.jumlah_benar}</strong> / {p.jumlah_soal}</span>
                                                                                <span>{p.submitted_at ? new Date(p.submitted_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '-'}</span>
                                                                            </div>
                                                                        </button>
                                                                    );
                                                                })}
                                                            </div>
                                                        </div>
                                                    )}

                                                    {reviewData.riwayat_percobaan && reviewData.riwayat_percobaan.length > 1 && (
                                                        <div className="mb-4 flex items-center justify-between rounded-xl border border-slate-200 bg-slate-100/80 px-4 py-2.5">
                                                            <span className="text-xs font-bold text-slate-700 flex items-center gap-2">
                                                                <span>📝 Menampilkan Jawaban:</span>
                                                                <strong className="text-primary font-extrabold">Percobaan ke-{currentAttemptNum}</strong>
                                                                {isViewingHighest && (
                                                                    <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                                                                        isTerbaruMode
                                                                            ? 'text-sky-700 bg-sky-100'
                                                                            : 'text-emerald-700 bg-emerald-100'
                                                                    }`}>
                                                                        {isTerbaruMode ? 'Nilai Terbaru (Digunakan)' : 'Nilai Tertinggi (Digunakan)'}
                                                                    </span>
                                                                )}
                                                                {isViewingLatest && !isViewingHighest && (
                                                                    <span className="text-[10px] font-semibold text-blue-700 bg-blue-100 px-2 py-0.5 rounded-full">Pengerjaan Terbaru</span>
                                                                )}
                                                            </span>
                                                            <span className="text-xs font-semibold text-slate-600">
                                                                Skor: <strong className="text-primary">{displaySkor}</strong> / {displayBobot} ({displayBenar} Benar{displaySebagian > 0 ? `, ${displaySebagian} Sebagian` : ''})
                                                            </span>
                                                        </div>
                                                    )}

                                                    {/* Questions */}
                                                    <div className="space-y-4">
                                                        {questionsToRender.map((item, idx) => {
                                                            const jawabanSiswa = item.jawaban_siswa;
                                                            const soalStatus = classifySoalStatus(item);
                                                            const isCorrect = soalStatus === 'benar';
                                                            const isPartial = soalStatus === 'sebagian';
                                                            const isPendingManual = soalStatus === 'menunggu';
                                                            const skorDiperoleh = item.skor_diperoleh;
                                                            const bobotSoal = item.bobot_nilai;
                                                            const imgSrc = getMediaUrl(item.gambar_soal_url || item.gambar_soal);
                                                            const audioSrc = getMediaUrl(item.audio_soal_url || item.audio_soal);

                                                            return (
                                                                <div key={item.id_detail || idx} className={`rounded-2xl border p-4 ${isCorrect ? 'border-emerald-200 bg-emerald-50/30' : isPartial ? 'border-amber-200 bg-amber-50/30' : isPendingManual ? 'border-sky-200 bg-sky-50/30' : 'border-rose-200 bg-rose-50/30'}`}>
                                                                        <div className="flex flex-wrap items-start justify-between gap-2 mb-2">
                                                                            <div className="flex items-center gap-2">
                                                                                <h4 className="font-semibold text-slate-800">Soal {idx + 1}</h4>
                                                                                {item.taksonomi_bloom && (
                                                                                    <span className="rounded bg-indigo-50 border border-indigo-200 px-2 py-0.5 text-xs font-bold text-indigo-700">
                                                                                        {item.taksonomi_bloom.toUpperCase()}
                                                                                    </span>
                                                                                )}
                                                                            </div>
                                                                            <span className={`rounded-full px-3 py-1 text-xs font-bold ${isCorrect ? 'bg-emerald-100 text-emerald-700' : isPartial ? 'bg-amber-100 text-amber-800' : isPendingManual ? 'bg-sky-100 text-sky-800' : 'bg-rose-100 text-rose-700'}`}>
                                                                                {isPendingManual
                                                                                    ? `⏳ Menunggu Koreksi Guru (Bobot ${Number(bobotSoal).toFixed(2).replace(/\.00$/, '')})`
                                                                                    : `${isCorrect ? '✓ Benar' : isPartial ? '◐ Sebagian Benar' : '✗ Salah'} — ${Number(skorDiperoleh).toFixed(2).replace(/\.00$/, '')}/${Number(bobotSoal).toFixed(2).replace(/\.00$/, '')}`}
                                                                            </span>
                                                                        </div>
                                                                        <p className="text-sm text-slate-600 mb-3 whitespace-pre-wrap">
                                                                            <MathText text={item.isi_soal} />
                                                                        </p>
                                                                        {imgSrc && (
                                                                            <div className="mb-3">
                                                                                <div className="inline-block max-w-full">
                                                                                    <img
                                                                                        src={imgSrc}
                                                                                        alt="Gambar Soal"
                                                                                        onClick={() => setZoomedImageUrl(imgSrc)}
                                                                                        title="Klik untuk memperbesar gambar"
                                                                                        className="max-h-48 max-w-full cursor-zoom-in rounded-lg border border-border object-contain shadow-sm transition hover:opacity-95"
                                                                                    />
                                                                                    <button
                                                                                        type="button"
                                                                                        onClick={() => setZoomedImageUrl(imgSrc)}
                                                                                        className="mt-1.5 flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                                                                                    >
                                                                                        🔍 Klik gambar untuk memperbesar
                                                                                    </button>
                                                                                </div>
                                                                            </div>
                                                                        )}
                                                                        {audioSrc && (
                                                                            <div className="mb-3">
                                                                                <CbtAudioPlayer
                                                                                    src={audioSrc}
                                                                                    idSesi={reviewData.sesi?.id_sesi}
                                                                                    idDetail={item.id_detail}
                                                                                    batasPutar={item.batas_putar_audio}
                                                                                    isReview={true}
                                                                                />
                                                                            </div>
                                                                        )}

                                                                        {/* Options with highlights / Matching review */}
                                                                        {item.jenis_soal === 'menjodohkan' ? (
                                                                            <div className="mb-3">
                                                                                <MenjodohkanReviewList
                                                                                    opsiJawaban={item.opsi_jawaban}
                                                                                    jawabanSiswa={jawabanSiswa}
                                                                                    kunciJawaban={item.kunci_jawaban}
                                                                                    gambarOpsi={item.gambar_opsi}
                                                                                    onZoomImage={(url, caption) => openZoomModal(url, caption)}
                                                                                    showKunci={reviewData.sesi?.tampilkan_kunci !== false}
                                                                                />
                                                                            </div>
                                                                        ) : Array.isArray(item.opsi_jawaban) && item.opsi_jawaban.length > 0 && (
                                                                            <div className="grid gap-2 mb-3">
                                                                                {item.opsi_jawaban.map((opsi, oIdx) => {
                                                                                    let kunciArr = [item.kunci_jawaban];
                                                                                    try { const p = JSON.parse(item.kunci_jawaban); if (Array.isArray(p)) kunciArr = p; } catch {}
                                                                                    let jawabanArr = [jawabanSiswa];
                                                                                    try { const p = JSON.parse(jawabanSiswa); if (Array.isArray(p)) jawabanArr = p; } catch {}

                                                                                    const isCorrectOption = kunciArr.includes(opsi);
                                                                                    const isChosenOption = jawabanArr.includes(opsi);
                                                                                    const optImgRaw = getPgOptionImage(item.gambar_opsi, opsi);
                                                                                    const optImgSrc = optImgRaw ? getMediaUrl(optImgRaw) : null;
                                                                                    const letter = String.fromCharCode(65 + oIdx);
                                                                                    const isReviewAcakOpsi = Boolean(reviewData.sesi?.acak_opsi);
                                                                                    const hideOptionText = shouldHidePgOptionText(opsi, Boolean(optImgSrc), isReviewAcakOpsi);
                                                                                    const zoomCaption = hideOptionText ? `Opsi ${letter}` : `Opsi ${letter} — ${opsi}`;

                                                                                    let style = 'border-border bg-white text-slate-600';
                                                                                    let label = '';
                                                                                    let icon = '○';

                                                                                    if (isChosenOption && isCorrectOption) {
                                                                                        style = 'border-emerald-300 bg-emerald-50 text-emerald-800 shadow-sm';
                                                                                        icon = '✓';
                                                                                        label = reviewData.sesi?.tampilkan_kunci !== false ? 'Pilihan Anda (Kunci Jawaban)' : 'Pilihan Anda (Benar)';
                                                                                    } else if (isChosenOption && !isCorrectOption) {
                                                                                        style = 'border-rose-300 bg-rose-50 text-rose-800 shadow-sm';
                                                                                        icon = '✗';
                                                                                        label = 'Pilihan Anda (Salah)';
                                                                                    } else if (!isChosenOption && isCorrectOption) {
                                                                                        if (reviewData.sesi?.tampilkan_kunci !== false) {
                                                                                            style = 'border-emerald-300 bg-emerald-50/40 text-emerald-700 border-dashed';
                                                                                            icon = '✓';
                                                                                            label = 'Kunci Jawaban';
                                                                                        } else {
                                                                                            style = 'border-border bg-white text-slate-600';
                                                                                            icon = '○';
                                                                                            label = '';
                                                                                        }
                                                                                    } else {
                                                                                        icon = '○';
                                                                                    }

                                                                                    return (
                                                                                        <div key={oIdx} className={`rounded-xl border px-3.5 sm:px-4 py-3 text-sm flex flex-col gap-2 transition-all ${style}`}>
                                                                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                                                                                <div className="flex items-center gap-2.5 min-w-0">
                                                                                                    <span className={`text-lg font-bold shrink-0 ${icon === '○' ? 'text-slate-300' : ''}`}>{icon}</span>
                                                                                                    <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-current/20 bg-white/70 text-xs font-bold">
                                                                                                        {letter}
                                                                                                    </span>
                                                                                                    {!hideOptionText && (
                                                                                                        <span className="font-medium break-words">
                                                                                                            <MathText text={opsi} />
                                                                                                        </span>
                                                                                                    )}
                                                                                                </div>
                                                                                                {label && <span className="text-[11px] sm:text-xs font-bold uppercase tracking-wider opacity-80">{label}</span>}
                                                                                            </div>
                                                                                            {optImgSrc && (
                                                                                                <div className="pl-7 inline-flex flex-wrap items-center gap-2">
                                                                                                    <img
                                                                                                        src={optImgSrc}
                                                                                                        alt={hideOptionText ? `Gambar Opsi ${letter}` : `Gambar opsi ${opsi}`}
                                                                                                        onClick={() => openZoomModal(optImgSrc, zoomCaption)}
                                                                                                        title="Klik untuk memperbesar gambar"
                                                                                                        className="max-h-28 sm:max-h-32 max-w-full cursor-zoom-in rounded-lg border border-slate-200 bg-white object-contain p-1 shadow-2xs transition hover:opacity-95"
                                                                                                    />
                                                                                                    <button
                                                                                                        type="button"
                                                                                                        onClick={() => openZoomModal(optImgSrc, zoomCaption)}
                                                                                                        className="rounded-lg border border-primary/25 bg-white px-2.5 py-1 text-xs font-semibold text-primary hover:bg-primary/5"
                                                                                                    >
                                                                                                        🔍 Perbesar
                                                                                                    </button>
                                                                                                </div>
                                                                                            )}
                                                                                        </div>
                                                                                    );
                                                                                })}
                                                                            </div>
                                                                        )}

                                                                        {/* Essay answers */}
                                                                        {(item.jenis_soal === 'essay' || item.jenis_soal === 'esai') && (
                                                                            <div className={`grid gap-2 text-sm ${reviewData.sesi?.tampilkan_kunci !== false ? 'sm:grid-cols-2' : ''}`}>
                                                                                <div className="rounded-xl bg-white/80 border border-border px-4 py-2.5">
                                                                                    <span className="font-medium text-slate-500">Jawaban Anda:</span>
                                                                                    <div className="mt-1.5 text-slate-700">
                                                                                        <MathEssayAnswerDisplay text={jawabanSiswa} />
                                                                                    </div>
                                                                                </div>
                                                                                {reviewData.sesi?.tampilkan_kunci !== false && (
                                                                                    <div className="rounded-xl bg-white/80 border border-border px-4 py-2.5">
                                                                                        <span className="font-medium text-slate-500">
                                                                                            {item.use_ai_grading === false ? 'Panduan Penilaian Guru:' : 'Kunci Jawaban:'}
                                                                                        </span>
                                                                                        <div className="mt-1.5 text-slate-700">
                                                                                            {item.use_ai_grading === false && !String(item.kunci_jawaban || '').trim() ? (
                                                                                                <span className="text-xs italic text-slate-500">Dinilai langsung oleh Guru berdasarkan jawaban uraian Anda.</span>
                                                                                            ) : (
                                                                                                <MathEssayAnswerDisplay text={formatJawaban(item.kunci_jawaban, item.jenis_soal)} />
                                                                                            )}
                                                                                        </div>
                                                                                    </div>
                                                                                )}
                                                                            </div>
                                                                        )}
                                                                    </div>
                                                                );
                                                            })}
                                                    </div>

                                                    {/* Analisis Diagnostik AI */}
                                                    {reviewData.analisis_diagnostik && (
                                                        <div className="mt-8">
                                                            <div className="flex items-center justify-end px-1 mb-1">
                                                                <span className="text-[11px] text-slate-400 italic">
                                                                    *Laporan Analisis Diagnostik AI didasarkan pada hasil pengerjaan {isTerbaruMode ? 'terbaru' : 'terbaik'} (Percobaan ke-{highestAttemptNum || reviewData.riwayat_percobaan?.length || 1})
                                                                </span>
                                                            </div>
                                                            <AnalisisDiagnostikCard analisis={reviewData.analisis_diagnostik} />
                                                        </div>
                                                    )}
                                                </>
                                            );
                                        })()}
                                    </div>
                                    <div className="border-t border-border px-6 py-4 text-right">
                                        <button onClick={() => setReviewData(null)} className="rounded-xl bg-slate-900 px-5 py-2 text-sm font-semibold text-white transition hover:bg-primary/85">Tutup</button>
                                    </div>
                                </>
                            ) : null}
                        </div>
                    </div>
                )}
            </div>
            <PopupModal popup={popup} onClose={() => setPopup(null)} />
            <ImageLightboxModal
                imageUrl={zoomedImageUrl}
                alt={zoomedImageCaption || 'Pratinjau Gambar Soal Diperbesar'}
                caption={zoomedImageCaption}
                onClose={() => {
                    setZoomedImageUrl(null);
                    setZoomedImageCaption('');
                }}
            />
        </DashboardLayout>
    );
}
