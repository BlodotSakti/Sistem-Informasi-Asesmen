import React, { useCallback, useEffect, useState, useMemo, useRef } from 'react';
import DashboardLayout from '../components/layout/DashboardLayout';
import StatCard from '../components/ui/StatCard';
import ActivityLogModal, { getLogActionBadge, LogRoleIcon } from '../components/admin/ActivityLogModal';
import { apiFetch } from '../lib/api';
import { hasActiveSession } from '../lib/session';
import { adminNavigation } from './adminNavigation';
import { BarChart, Bar, AreaChart, Area, Cell, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LabelList } from 'recharts';

const CHART_COLORS = [
    '#1E3A5F', '#D9A441', '#8A2332', '#2D9C6F', '#7C3AED',
    '#E76F51', '#3B82F6', '#F59E0B', '#10B981', '#EC4899',
    '#6366F1', '#14B8A6', '#F97316', '#06B6D4', '#8B5CF6',
];

const DATA_TYPE_META = {
    siswa_per_kelas: { label: 'Siswa per Kelas', unit: 'Siswa', itemUnit: 'Kelas' },
    siswa_per_tingkat: { label: 'Siswa per Tingkat', unit: 'Siswa', itemUnit: 'Tingkat' },
    soal_per_mapel: { label: 'Soal per Mapel', unit: 'Soal', itemUnit: 'Mapel' },
    soal_per_tingkat_kelas: { label: 'Soal per Tingkat', unit: 'Soal', itemUnit: 'Tingkat' },
    soal_per_level_kognitif: { label: 'Soal per Level Kognitif', unit: 'Soal', itemUnit: 'Level' },
    kelas_per_semester: { label: 'Kelas per Semester', unit: 'Kelas', itemUnit: 'Semester' },
};

function truncateLabel(text, maxLen = 14) {
    if (!text) return '';
    const str = String(text).trim();
    if (str.length <= maxLen) return str;
    return `${str.slice(0, maxLen - 1)}…`;
}

function getTingkatRank(name = '') {
    const token = String(name).trim().replace(/^Kelas\s+/i, '').replace(/^Tingkat\s+/i, '').split(/\s+/)[0]?.toUpperCase();
    if (token === 'X') return 1;
    if (token === 'XI') return 2;
    if (token === 'XII') return 3;
    return 99;
}

function splitAdminTickLines(item, dataType) {
    const rawName = String(item?.name || '');

    if (dataType === 'kelas_per_semester' && rawName.includes(' - ')) {
        const [tahun, semester] = rawName.split(' - ');
        return {
            line1: truncateLabel(tahun, 13),
            line2: truncateLabel(semester.replace(/^Semester\s+/i, 'Sem. '), 14),
        };
    }

    if (dataType === 'soal_per_mapel') {
        const primary = item?.nama_mapel || rawName.replace(/\s*\([^)]*\)$/, '');
        const sub = item?.tingkat ? `Kelas ${item.tingkat}` : '';
        return {
            line1: truncateLabel(primary, 13),
            line2: sub,
        };
    }

    if (dataType === 'soal_per_level_kognitif') {
        return {
            line1: truncateLabel(rawName, 10),
            line2: item?.description ? truncateLabel(item.description, 12) : '',
        };
    }

    if (dataType === 'siswa_per_kelas') {
        const parts = rawName.trim().split(/\s+/);
        if (parts.length >= 2 && /^(X|XI|XII)$/i.test(parts[0])) {
            const tingkatPrefix = parts.length >= 3 && /^\d+$/.test(parts[1]) ? `${parts[0]} ${parts[1]}` : parts[0];
            const rest = parts.slice(tingkatPrefix.split(' ').length).join(' ');
            if (rest) {
                return {
                    line1: truncateLabel(tingkatPrefix, 10),
                    line2: truncateLabel(rest, 13),
                };
            }
        }
    }

    return {
        line1: truncateLabel(rawName, 14),
        line2: '',
    };
}

const CustomAdminXAxisTick = ({ x, y, payload, itemMap, dataType }) => {
    const item = itemMap?.get(payload?.value) || { name: payload?.value || '' };
    const { line1, line2 } = splitAdminTickLines(item, dataType);

    return (
        <g transform={`translate(${x},${y})`}>
            <text x={0} y={0} textAnchor="middle" fill="#334155" fontSize={11} fontWeight={700}>
                <tspan x={0} dy={14}>{line1}</tspan>
                {line2 && (
                    <tspan x={0} dy={14} fill="#64748b" fontSize={10} fontWeight={600}>
                        {line2}
                    </tspan>
                )}
            </text>
        </g>
    );
};

const CustomAdminTooltip = ({ active, payload, dataType, selectedSemester }) => {
    if (!active || !payload || payload.length === 0) return null;

    const item = payload[0]?.payload || {};
    const val = Number(item.value ?? payload[0]?.value ?? 0);
    const meta = DATA_TYPE_META[dataType] || { label: 'Statistik', unit: 'Data' };
    const title = item.label || item.name || '-';
    const showSemester = (dataType === 'siswa_per_kelas' || dataType === 'siswa_per_tingkat');
    const subtitle = showSemester
        ? (selectedSemester === 'all' ? 'Semua Semester' : selectedSemester)
        : meta.label;

    return (
        <div className="max-w-[240px] rounded-2xl border border-slate-200/80 bg-white/95 p-3.5 shadow-xl backdrop-blur-md">
            <div className="flex items-center gap-2">
                {item.fill && (
                    <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: item.fill }} />
                )}
                <p className="text-xs font-extrabold text-slate-900 leading-snug">{title}</p>
            </div>
            {subtitle && (
                <p className="mt-1 text-[11px] font-medium text-slate-500">{subtitle}</p>
            )}
            <div className="mt-2 flex items-baseline gap-1.5">
                <span className="text-lg font-black text-primary">{val}</span>
                <span className="text-xs font-semibold text-slate-500">{meta.unit}</span>
            </div>
        </div>
    );
};

const MENU_META = {
    dashboard: {
        title: 'Dashboard Admin',
        lead: 'Ringkasan sistem, grafik aktivitas, dan log riwayat terbaru.',
    },
};

export default function AdminDashboard({ session, onLogout }) {
    const [data, setData] = useState({
        summary: {
            total_pengguna_aktif: 0,
            total_pengguna_arsip: 0,
            total_kelas: 0,
            total_mapel: 0,
        },
        chart: {},
        tahun_ajaran_options: [],
        logs: [],
    });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const [chartType, setChartType] = useState(() => localStorage.getItem('adminChartType') || 'bar');
    const [dataType, setDataType] = useState(() => localStorage.getItem('adminDataType') || 'siswa_per_kelas');
    const [selectedSemester, setSelectedSemester] = useState(() => localStorage.getItem('adminSelectedSemester') || 'all');
    
    useEffect(() => {
        localStorage.setItem('adminChartType', chartType);
        localStorage.setItem('adminDataType', dataType);
        localStorage.setItem('adminSelectedSemester', selectedSemester);
    }, [chartType, dataType, selectedSemester]);
    
    const [chartTypeOpen, setChartTypeOpen] = useState(false);
    const [dataTypeOpen, setDataTypeOpen] = useState(false);
    const [semesterOpen, setSemesterOpen] = useState(false);
    const [isLogModalOpen, setIsLogModalOpen] = useState(false);
    const [logModalInitialKategori, setLogModalInitialKategori] = useState('all');
    const filterContainerRef = useRef(null);

    useEffect(() => {
        const handleOutside = (event) => {
            if (filterContainerRef.current && !filterContainerRef.current.contains(event.target)) {
                setChartTypeOpen(false);
                setDataTypeOpen(false);
                setSemesterOpen(false);
            }
        };
        document.addEventListener('mousedown', handleOutside);
        return () => document.removeEventListener('mousedown', handleOutside);
    }, []);

    // Pastikan selectedSemester dari localStorage selalu valid terhadap daftar tahun_ajaran_options
    useEffect(() => {
        if (
            selectedSemester !== 'all' &&
            Array.isArray(data.tahun_ajaran_options) &&
            data.tahun_ajaran_options.length > 0 &&
            !data.tahun_ajaran_options.includes(selectedSemester)
        ) {
            setSelectedSemester('all');
        }
    }, [selectedSemester, data.tahun_ajaran_options]);

    const activeChartData = useMemo(() => {
        if (!data.chart || Object.keys(data.chart).length === 0) return [];
        const ds = data.chart[dataType] || [];
        
        if (dataType === 'siswa_per_kelas' || dataType === 'siswa_per_tingkat') {
            if (selectedSemester === 'all') {
                const agg = {};
                Object.values(ds).flat().forEach((item) => {
                    if (!agg[item.name]) {
                        agg[item.name] = { ...item, value: 0 };
                    }
                    agg[item.name].value += Number(item.value || 0);
                });
                return Object.values(agg).sort((a, b) => {
                    const rankCmp = getTingkatRank(a.name) - getTingkatRank(b.name);
                    if (rankCmp !== 0) return rankCmp;
                    return String(a.name).localeCompare(String(b.name), 'id', { numeric: true });
                });
            }
            return ds[selectedSemester] || [];
        }
        return Array.isArray(ds) ? ds : [];
    }, [data.chart, dataType, selectedSemester]);

    const activeChartDataColored = useMemo(() => {
        return activeChartData.map((entry, index) => ({
            ...entry,
            pointKey: entry.point_key || `item_${index}`,
            value: Number(entry.value || 0),
            fill: CHART_COLORS[index % CHART_COLORS.length],
        }));
    }, [activeChartData]);

    const chartItemMap = useMemo(() => {
        const map = new Map();
        activeChartDataColored.forEach((item) => {
            map.set(item.pointKey, item);
        });
        return map;
    }, [activeChartDataColored]);

    const chartSummaryBadge = useMemo(() => {
        if (loading || activeChartDataColored.length === 0) return null;
        const meta = DATA_TYPE_META[dataType] || { unit: 'Data', itemUnit: 'Item' };
        const total = activeChartDataColored.reduce((acc, item) => acc + item.value, 0);
        return `${activeChartDataColored.length} ${meta.itemUnit} • ${total} ${meta.unit}`;
    }, [loading, activeChartDataColored, dataType]);

    const adminChartMinWidth = Math.max(activeChartDataColored.length * 108, 300);

    const DATA_TYPE_LABELS = Object.fromEntries(
        Object.entries(DATA_TYPE_META).map(([k, v]) => [k, v.label])
    );

    const navigation = adminNavigation;

    const loadDashboard = useCallback(async () => {
        if (!hasActiveSession(session)) return;
        setLoading(true);
        try {
            const payload = await apiFetch('/api/admin/dashboard', session);
            if (payload) setData(payload);
        } catch (err) {
            setError(err.message || 'Gagal memuat data dashboard.');
        } finally {
            setLoading(false);
        }
    }, [session]);

    useEffect(() => {
        loadDashboard();
    }, [loadDashboard]);

    const openLogModal = (kategori = 'all') => {
        setLogModalInitialKategori(kategori);
        setIsLogModalOpen(true);
    };

    const renderDashboard = () => (
        <div className="space-y-8">
            <section className="overflow-hidden rounded-2xl sm:rounded-[2.5rem] border border-[#8A2332]/30 bg-gradient-to-br from-[#8A2332] via-primary to-secondary px-4 py-6 sm:px-8 sm:py-10 shadow-lg backdrop-blur-xl">
                <div className="grid gap-6 lg:gap-8 lg:grid-cols-[1.5fr_0.5fr] lg:items-center">
                    <div>
                        <p className="text-xs uppercase tracking-[0.45em] text-accent font-bold">Sistem Informasi Asesmen</p>
                        <h3 className="mt-4 max-w-2xl text-2xl sm:text-4xl font-extrabold tracking-tight text-[#EEDCC8]">
                            Selamat Datang, {session?.user?.admin?.nama_lengkap || session?.user?.username || 'Admin'}
                        </h3>
                        <p className="mt-4 max-w-2xl text-base leading-relaxed text-accent">
                            Pusat pengendalian utama sistem. Pantau ringkasan data, grafik aktivitas pengguna, serta akses cepat ke manajemen data pokok.
                        </p>
                        <div className="mt-8 flex flex-wrap gap-4">
                            <a
                                href="/admin/pengguna"
                                className="inline-flex items-center rounded-full bg-accent px-6 py-3 text-sm font-semibold text-[#EEDCC8] shadow-md transition-all hover:bg-accent hover:scale-105 hover:shadow-primary/25"
                            >
                                Kelola Pengguna
                            </a>
                            <a
                                href="/admin/pemetaan-akademik"
                                className="inline-flex items-center rounded-full border border-border bg-accent px-6 py-3 text-sm font-semibold text-[#EEDCC8] backdrop-blur-md transition-all hover:bg-accent hover:shadow-sm hover:scale-105"
                            >
                                Lihat Pemetaan Akademik
                            </a>
                        </div>
                    </div>

                    <div className="lg:hidden grid grid-cols-2 gap-3 mt-6">
                        <div className="rounded-2xl sm:rounded-[1.5rem] bg-[#EEDCC8] p-4 sm:p-5 border border-white shadow-sm">
                            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-primary mb-2">
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
                                </svg>
                            </div>
                            <div className="text-2xl font-extrabold text-accent">{loading ? '...' : data.summary.total_guru}</div>
                            <div className="text-xs sm:text-sm font-medium text-accent mt-1">Guru Aktif</div>
                        </div>
                        <div className="rounded-2xl sm:rounded-[1.5rem] bg-[#EEDCC8] p-4 sm:p-5 border border-white shadow-sm">
                            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-info/10 text-info mb-2">
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 14l9-5-9-5-9 5 9 5zm0 0l6.16-3.422a12.083 12.083 0 01.665 6.479A11.952 11.952 0 0012 20.055a11.952 11.952 0 00-6.824-2.998 12.078 12.078 0 01.665-6.479L12 14zm-4 6v-7.5l4-2.222" />
                                </svg>
                            </div>
                            <div className="text-2xl font-extrabold text-accent">{loading ? '...' : data.summary.total_siswa}</div>
                            <div className="text-xs sm:text-sm font-medium text-accent mt-1">Siswa Terdaftar</div>
                        </div>
                    </div>

                    <div className="hidden lg:block relative">
                        <div className="absolute -inset-4 bg-gradient-to-tr from-primary/10 to-info/5 blur-2xl opacity-50 rounded-full"></div>
                        <div className="relative grid grid-cols-2 gap-4">
                            <div className="rounded-[1.5rem] bg-[#EEDCC8] p-5 backdrop-blur-xl border border-white shadow-sm transition hover:shadow-md">
                                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary mb-3">
                                    <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
                                    </svg>
                                </div>
                                <div className="text-3xl font-extrabold text-accent">{loading ? '...' : data.summary.total_guru}</div>
                                <div className="text-sm font-medium text-accent mt-1">Guru Aktif</div>
                            </div>
                            <div className="rounded-[1.5rem] bg-[#EEDCC8] p-5 backdrop-blur-xl border border-white shadow-sm transition hover:shadow-md translate-y-4">
                                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-info/10 text-info mb-3">
                                    <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                      <path d="M12 14l9-5-9-5-9 5 9 5z" />
                                      <path d="M12 14l6.16-3.422a12.083 12.083 0 01.665 6.479A11.952 11.952 0 0012 20.055a11.952 11.952 0 00-6.824-2.998 12.078 12.078 0 01.665-6.479L12 14z" />
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 14l9-5-9-5-9 5 9 5zm0 0l6.16-3.422a12.083 12.083 0 01.665 6.479A11.952 11.952 0 0012 20.055a11.952 11.952 0 00-6.824-2.998 12.078 12.078 0 01.665-6.479L12 14zm-4 6v-7.5l4-2.222" />
                                    </svg>
                                </div>
                                <div className="text-3xl font-extrabold text-accent">{loading ? '...' : data.summary.total_siswa}</div>
                                <div className="text-sm font-medium text-accent mt-1">Siswa Terdaftar</div>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {error && (
                <div className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-600">
                    {error}
                </div>
            )}

            <section className="grid gap-6 md:grid-cols-2 xl:grid-cols-4">
                <StatCard 
                    label="Total Pengguna Aktif" 
                    value={loading ? '...' : data.summary.total_pengguna_aktif} 
                    description="Total akun yang aktif dan bisa digunakan." 
                    tone="blue" 
                    icon={<svg className="h-5 w-5 sm:h-6 sm:w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" /></svg>}
                />
                <StatCard 
                    label="Total Pengguna Diarsipkan" 
                    value={loading ? '...' : data.summary.total_pengguna_arsip} 
                    description="Total akun yang telah dinonaktifkan." 
                    tone="indigo" 
                    icon={<svg className="h-5 w-5 sm:h-6 sm:w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-9 4h4" /></svg>}
                />
                <StatCard 
                    label="Kelas Aktif" 
                    value={loading ? '...' : data.summary.total_kelas} 
                    description="Jumlah rombongan belajar saat ini." 
                    tone="cyan" 
                    icon={<svg className="h-5 w-5 sm:h-6 sm:w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" /></svg>}
                />
                <StatCard 
                    label="Total Mata Pelajaran" 
                    value={loading ? '...' : data.summary.total_mapel} 
                    description="Mata pelajaran yang terdaftar." 
                    tone="emerald" 
                    icon={<svg className="h-5 w-5 sm:h-6 sm:w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" /></svg>}
                />
            </section>

            <div className="grid gap-6 lg:grid-cols-[2fr_1fr] w-full min-w-0">
                <section className="rounded-2xl sm:rounded-[2.5rem] border border-border bg-white/60 backdrop-blur-xl p-4 sm:p-8 shadow-sm flex flex-col min-w-0">
                    <div className="mb-4 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                        <div className="shrink-0">
                            <div className="flex flex-wrap items-center gap-2">
                                <h4 className="text-[10px] sm:text-xs font-bold uppercase tracking-[0.3em] text-slate-500 whitespace-nowrap">GRAFIK ANALITIK</h4>
                                {chartSummaryBadge && (
                                    <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100/90 px-2.5 py-0.5 text-[10px] font-bold text-slate-600 whitespace-nowrap">
                                        {chartSummaryBadge}
                                    </span>
                                )}
                            </div>
                            <h3 className="mt-1 text-lg sm:text-xl lg:text-2xl font-extrabold text-slate-900 tracking-tight whitespace-nowrap">Statistik Data</h3>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 sm:justify-end" ref={filterContainerRef}>
                            {/* Chart Type Dropdown */}
                            <div className="relative">
                                <button
                                    type="button"
                                    onClick={() => { setChartTypeOpen(v => !v); setDataTypeOpen(false); setSemesterOpen(false); }}
                                    className="flex items-center gap-2 rounded-2xl px-3.5 py-2 text-xs sm:text-sm font-semibold bg-[#111827] text-white border border-[#111827] shadow-md shadow-slate-900/15 transition-all duration-200 hover:bg-slate-800"
                                >
                                    <span>{chartType === 'area' ? '📈' : '📊'}</span>
                                    <span>{chartType === 'area' ? 'Grafik Area' : 'Grafik Batang'}</span>
                                    <svg className={`w-3.5 h-3.5 flex-shrink-0 transition-transform duration-200 ${chartTypeOpen ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 9l-7 7-7-7" /></svg>
                                </button>
                                {chartTypeOpen && (
                                    <div className="absolute left-0 sm:left-auto sm:right-0 top-full mt-2 w-48 z-50 rounded-2xl border border-slate-100 bg-white shadow-2xl overflow-hidden">
                                        <div className="p-1.5">
                                            {[
                                                { value: 'area', label: 'Grafik Area', icon: '📈' },
                                                { value: 'bar', label: 'Grafik Batang', icon: '📊' }
                                            ].map((opt) => (
                                                <button type="button" key={opt.value} onClick={() => { setChartType(opt.value); setChartTypeOpen(false); }} className={`w-full flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium transition-colors ${chartType === opt.value ? 'bg-[#111827] text-white' : 'text-slate-700 hover:bg-slate-50'}`}>
                                                    <span>{opt.icon}</span>
                                                    <span>{opt.label}</span>
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* Data Type Dropdown */}
                            <div className="relative">
                                <button
                                    type="button"
                                    onClick={() => { setDataTypeOpen(v => !v); setChartTypeOpen(false); setSemesterOpen(false); }}
                                    className="flex items-center gap-2 rounded-2xl px-3.5 py-2 text-xs sm:text-sm font-semibold border transition-all duration-200 bg-white text-slate-700 border-slate-200 hover:border-primary/40 hover:bg-slate-50 shadow-sm"
                                >
                                    <span>📑</span>
                                    <span className="max-w-[165px] truncate">{DATA_TYPE_LABELS[dataType] || 'Siswa per Kelas'}</span>
                                    <svg className={`w-3.5 h-3.5 flex-shrink-0 transition-transform duration-200 ${dataTypeOpen ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 9l-7 7-7-7" /></svg>
                                </button>
                                {dataTypeOpen && (
                                    <div className="absolute left-0 sm:left-auto sm:right-0 top-full mt-2 w-56 z-50 rounded-2xl border border-slate-100 bg-white shadow-2xl overflow-hidden">
                                        <div className="p-1.5">
                                            {Object.entries(DATA_TYPE_LABELS).map(([key, label]) => (
                                                <button type="button" key={key} onClick={() => { setDataType(key); setDataTypeOpen(false); }} className={`w-full text-left rounded-xl px-3 py-2 text-sm font-medium transition-colors ${dataType === key ? 'bg-primary text-white' : 'text-slate-700 hover:bg-slate-50'}`}>
                                                    {label}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* Semester Dropdown (only for class/siswa) */}
                            {(dataType === 'siswa_per_kelas' || dataType === 'siswa_per_tingkat') && (
                                <div className="relative">
                                    <button
                                        type="button"
                                        onClick={() => { setSemesterOpen(v => !v); setChartTypeOpen(false); setDataTypeOpen(false); }}
                                        className={`flex items-center gap-2 rounded-2xl px-3.5 py-2 text-xs sm:text-sm font-semibold border transition-all duration-200 ${selectedSemester !== 'all' ? 'bg-primary text-white border-primary shadow-md shadow-primary/25' : 'bg-white text-slate-700 border-slate-200 hover:border-primary/40 hover:bg-slate-50 shadow-sm'}`}
                                    >
                                        <span>📅</span>
                                        <span className="max-w-[175px] truncate">{selectedSemester === 'all' ? 'Semua Semester' : selectedSemester}</span>
                                        <svg className={`w-3.5 h-3.5 flex-shrink-0 transition-transform duration-200 ${semesterOpen ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 9l-7 7-7-7" /></svg>
                                    </button>
                                    {semesterOpen && (
                                        <div className="absolute left-0 sm:left-auto sm:right-0 top-full mt-2 w-64 z-50 rounded-2xl border border-slate-100 bg-white shadow-2xl overflow-hidden">
                                            <div className="p-1.5 max-h-60 overflow-y-auto custom-scrollbar">
                                                {[{ value: 'all', label: 'Semua Semester' }, ...(data.tahun_ajaran_options || []).map(p => ({ value: p, label: p }))].map((opt) => (
                                                    <button type="button" key={opt.value} onClick={() => { setSelectedSemester(opt.value); setSemesterOpen(false); }} className={`w-full text-left rounded-xl px-3 py-2 text-sm font-medium transition-colors ${selectedSemester === opt.value ? 'bg-primary text-white' : 'text-slate-700 hover:bg-slate-50'}`}>
                                                        {opt.label}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>

                    {!loading && activeChartDataColored.length > 3 && (
                        <p className={`mb-2 text-[11px] text-slate-400 italic flex items-center gap-1 ${activeChartDataColored.length <= 7 ? 'md:hidden' : ''}`}>
                            <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" /></svg>
                            Geser grafik ke kanan/kiri untuk melihat seluruh data
                        </p>
                    )}
                    
                    <div className="w-full flex-grow rounded-2xl border border-border/50 bg-white shadow-inner flex flex-col min-h-0 min-w-0 h-[360px] sm:h-[380px] overflow-hidden">
                        {loading ? (
                            <div className="flex-1 flex items-center justify-center rounded-xl bg-slate-50 text-sm text-slate-400">
                                Memuat grafik...
                            </div>
                        ) : activeChartDataColored.length > 0 ? (
                            <div className="flex-1 w-full overflow-x-auto overflow-y-hidden custom-scrollbar p-2 sm:p-4">
                                <div className="h-full w-full relative" style={{ minWidth: `${adminChartMinWidth}px` }}>
                                    <ResponsiveContainer width="100%" height="100%">
                                        {chartType === 'area' ? (
                                            <AreaChart data={activeChartDataColored} margin={{ top: 20, right: 24, left: 4, bottom: 8 }}>
                                                <defs>
                                                    <linearGradient id="colorArea" x1="0" y1="0" x2="0" y2="1">
                                                        <stop offset="5%" stopColor="#8A2332" stopOpacity={0.35} />
                                                        <stop offset="95%" stopColor="#8A2332" stopOpacity={0.02} />
                                                    </linearGradient>
                                                </defs>
                                                <CartesianGrid strokeDasharray="4 4" vertical={false} stroke="#e2e8f0" />
                                                <XAxis
                                                    dataKey="pointKey"
                                                    axisLine={false}
                                                    tickLine={false}
                                                    interval={0}
                                                    padding={{ left: 42, right: 42 }}
                                                    height={52}
                                                    tick={<CustomAdminXAxisTick itemMap={chartItemMap} dataType={dataType} />}
                                                />
                                                <YAxis
                                                    width={36}
                                                    allowDecimals={false}
                                                    axisLine={false}
                                                    tickLine={false}
                                                    tick={{ fill: '#64748b', fontSize: 11, fontWeight: 600 }}
                                                />
                                                <Tooltip
                                                    content={<CustomAdminTooltip dataType={dataType} selectedSemester={selectedSemester} />}
                                                    cursor={{ stroke: '#94a3b8', strokeWidth: 1.5, strokeDasharray: '4 4' }}
                                                />
                                                <Area
                                                    type="monotone"
                                                    dataKey="value"
                                                    stroke="#8A2332"
                                                    strokeWidth={3}
                                                    fillOpacity={1}
                                                    fill="url(#colorArea)"
                                                    dot={{ r: 5, fill: '#8A2332', stroke: '#fff', strokeWidth: 2.5 }}
                                                    activeDot={{ r: 7.5, fill: '#1E3A5F', stroke: '#fff', strokeWidth: 3 }}
                                                />
                                            </AreaChart>
                                        ) : (
                                            <BarChart data={activeChartDataColored} margin={{ top: 24, right: 20, left: 4, bottom: 8 }}>
                                                <CartesianGrid strokeDasharray="4 4" vertical={false} stroke="#e2e8f0" />
                                                <XAxis
                                                    dataKey="pointKey"
                                                    axisLine={false}
                                                    tickLine={false}
                                                    interval={0}
                                                    padding={{ left: 20, right: 20 }}
                                                    height={52}
                                                    tick={<CustomAdminXAxisTick itemMap={chartItemMap} dataType={dataType} />}
                                                />
                                                <YAxis
                                                    width={36}
                                                    allowDecimals={false}
                                                    axisLine={false}
                                                    tickLine={false}
                                                    tick={{ fill: '#64748b', fontSize: 11, fontWeight: 600 }}
                                                />
                                                <Tooltip
                                                    content={<CustomAdminTooltip dataType={dataType} selectedSemester={selectedSemester} />}
                                                    cursor={{ fill: '#f8fafc' }}
                                                />
                                                <Bar dataKey="value" radius={[8, 8, 0, 0]} maxBarSize={44} animationDuration={600}>
                                                    {activeChartDataColored.map((entry, index) => (
                                                        <Cell key={`cell-${entry.pointKey || index}`} fill={entry.fill} />
                                                    ))}
                                                    <LabelList
                                                        dataKey="value"
                                                        position="top"
                                                        offset={6}
                                                        style={{ fill: '#334155', fontSize: 11, fontWeight: 700 }}
                                                    />
                                                </Bar>
                                            </BarChart>
                                        )}
                                    </ResponsiveContainer>
                                </div>
                            </div>
                        ) : (
                            <div className="flex-1 flex flex-col items-center justify-center text-sm text-slate-400 font-medium gap-3 p-5 text-center">
                                <svg className="w-12 h-12 text-slate-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M7 12l3-3 3 3 4-4M8 21l4-4 4 4M3 4h18M4 4h16v12a1 1 0 01-1 1H5a1 1 0 01-1-1V4z" />
                                </svg>
                                <span>Belum ada data untuk filter yang dipilih</span>
                            </div>
                        )}
                        
                        {/* Legend for bar chart */}
                        {chartType === 'bar' && activeChartDataColored.length > 0 && (
                            <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 border-t border-slate-100 px-4 py-2.5 max-h-20 overflow-y-auto custom-scrollbar">
                                {activeChartDataColored.map((item) => (
                                    <div key={item.pointKey} className="flex items-center gap-1.5">
                                        <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: item.fill }} />
                                        <span className="text-[10px] font-semibold text-slate-500">{item.label || item.name}</span>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </section>

                <section className="rounded-2xl sm:rounded-[2.5rem] border border-border bg-white/60 backdrop-blur-xl p-4 sm:p-8 shadow-sm flex flex-col min-w-0">
                    <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                        <div>
                            <h4 className="text-lg font-semibold text-slate-900">Catatan Sistem</h4>
                            <p className="text-sm text-slate-500">Log aktivitas sistem & autentikasi terbaru.</p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            <button
                                type="button"
                                onClick={loadDashboard}
                                disabled={loading}
                                title="Muat ulang catatan sistem"
                                className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white p-2 text-slate-600 shadow-xs transition hover:bg-slate-50 hover:text-slate-900 disabled:opacity-50"
                            >
                                <svg xmlns="http://www.w3.org/2000/svg" className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                                </svg>
                            </button>
                            <button
                                type="button"
                                onClick={() => openLogModal('autentikasi')}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100"
                            >
                                Log Login
                            </button>
                            <button
                                type="button"
                                onClick={() => openLogModal('all')}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-primary/90"
                            >
                                Lihat Semua Log
                            </button>
                        </div>
                    </div>
                    
                    {loading ? (
                        <div className="animate-pulse space-y-4">
                            {[1, 2, 3, 4, 5].map((i) => (
                                <div key={i} className="flex gap-4">
                                    <div className="h-10 w-10 shrink-0 rounded-full bg-slate-200"></div>
                                    <div className="w-full space-y-2 py-1">
                                        <div className="h-3 w-3/4 rounded bg-slate-200"></div>
                                        <div className="h-2 w-1/2 rounded bg-slate-200"></div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    ) : (
                        <div className="flex flex-col gap-3 max-h-[380px] overflow-y-auto custom-scrollbar pr-1">
                            {data.logs.length === 0 ? (
                                <p className="text-sm text-slate-500 py-4 text-center">Belum ada riwayat aktivitas.</p>
                            ) : (
                                data.logs.map((log) => {
                                    const badge = getLogActionBadge(log.tipe_aksi);
                                    return (
                                        <div key={log.id} className="flex items-start gap-3 rounded-xl p-2 transition hover:bg-slate-50">
                                            <LogRoleIcon role={log.role} tipeAksi={log.tipe_aksi} />
                                            <div className="flex-1 min-w-0">
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                    <p className="truncate text-sm font-medium text-slate-900">{log.nama_lengkap}</p>
                                                    <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold ${badge.className}`}>
                                                        {badge.label}
                                                    </span>
                                                </div>
                                                <p className="mt-0.5 text-xs text-slate-500 leading-relaxed break-words">{log.deskripsi}</p>
                                            </div>
                                            <div className="shrink-0 text-right">
                                                <span className="text-[11px] font-medium text-slate-400 whitespace-nowrap">{log.tanggal}</span>
                                            </div>
                                        </div>
                                    );
                                })
                            )}
                        </div>
                    )}
                    {!loading && data.logs.length > 5 && (
                        <p className="mt-3 text-[11px] font-medium text-slate-400 text-center">
                            Gulir untuk melihat lainnya atau klik Lihat Semua Log
                        </p>
                    )}
                </section>
            </div>

            <ActivityLogModal
                isOpen={isLogModalOpen}
                onClose={() => setIsLogModalOpen(false)}
                session={session}
                initialKategori={logModalInitialKategori}
            />
        </div>
    );

    return (
        <DashboardLayout user={session?.user} onLogout={onLogout} title={MENU_META.dashboard.title} navigation={navigation}>
            {renderDashboard()}
        </DashboardLayout>
    );
}