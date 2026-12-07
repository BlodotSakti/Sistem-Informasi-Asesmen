import React, { useState, useEffect, useMemo, useRef } from 'react';
import DashboardLayout from '../components/layout/DashboardLayout';
import StatCard from '../components/ui/StatCard';
import useGuruWorkspace from '../hooks/useGuruWorkspace';
import { guruNavigation } from './guru/guruNavigation';
import {
    BarChart,
    Bar,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip as RechartsTooltip,
    ResponsiveContainer,
    AreaChart,
    Area,
    PieChart,
    Pie,
    Cell,
    LabelList,
} from 'recharts';

const CHART_COLORS = ['#8A2332', '#1E3A5F', '#D9A441', '#2D9C6F', '#3368A0', '#7C3AED'];

const CHART_OPTIONS = [
    { value: 'aktivitas', icon: '📈', label: 'Aktivitas Ujian per Bulan' },
    { value: 'rata_rata', icon: '📊', label: 'Rata-rata Nilai Kelas' },
    { value: 'kognitif', icon: '🍩', label: 'Distribusi Level Kognitif Soal' },
    { value: 'siswa', icon: '👥', label: 'Jumlah Siswa per Kelas' },
    { value: 'apresiasi', icon: '🏅', label: 'Lencana & Catatan Pribadi' },
];

function truncateText(text, maxLength = 14) {
    if (!text) return '';
    const str = String(text).trim();
    if (str.length <= maxLength) return str;
    return `${str.slice(0, maxLength - 1)}…`;
}

function CustomClassXAxisTick({ x, y, payload, itemMap, showYear }) {
    const item = itemMap?.get(payload?.value);
    const primaryLine = truncateText(item?.name || payload?.value || '', 14);
    const yearShort = showYear && item?.tahun_ajaran ? truncateText(item.tahun_ajaran, 15) : '';

    return (
        <g transform={`translate(${x},${y})`}>
            <text x={0} y={0} textAnchor="middle" fill="#334155" fontSize={11} fontWeight={700}>
                <tspan x={0} dy={14}>{primaryLine}</tspan>
                {yearShort && (
                    <tspan x={0} dy={14} fill="#64748b" fontSize={9.5} fontWeight={600}>
                        {yearShort}
                    </tspan>
                )}
            </text>
        </g>
    );
}

function CustomGuruChartTooltip({ active, payload, chartType }) {
    if (!active || !payload || payload.length === 0) return null;

    const item = payload[0]?.payload || {};
    const rawValue = Number(item.value ?? payload[0]?.value ?? 0);

    let title = item.label || item.name || '-';
    let subtitle = '';
    let unit = '';
    let extra = '';

    if (chartType === 'aktivitas') {
        title = item.tahun ? `${item.name} ${item.tahun}` : (item.name || '-');
        unit = 'Ujian';
        subtitle = 'Total sesi asesmen CBT';
    } else if (chartType === 'rata_rata') {
        title = item.name || '-';
        unit = 'Pts';
        subtitle = item.tahun_ajaran || 'Rata-rata nilai kelas';
        if (item.jumlah_data > 0) {
            extra = `Dari ${item.jumlah_data} hasil analisis`;
        }
    } else if (chartType === 'kognitif') {
        title = item.label || item.name || '-';
        unit = 'Soal';
        subtitle = 'Distribusi Taksonomi Bloom';
    } else if (chartType === 'siswa') {
        title = item.name || '-';
        unit = 'Siswa';
        subtitle = item.tahun_ajaran || 'Siswa aktif terdaftar';
    } else {
        title = item.name || '-';
        unit = 'Item';
        subtitle = 'Total penguatan diberikan';
    }

    return (
        <div className="max-w-[230px] rounded-2xl border border-slate-200/80 bg-white/95 p-3.5 shadow-xl backdrop-blur-md">
            <p className="text-xs font-extrabold text-slate-900 leading-snug">{title}</p>
            {subtitle && (
                <p className="mt-0.5 text-[11px] font-medium text-slate-500">{subtitle}</p>
            )}
            <div className="mt-2 flex items-baseline gap-1.5">
                <span className="text-lg font-black text-primary">{rawValue}</span>
                <span className="text-xs font-semibold text-slate-500">{unit}</span>
            </div>
            {extra && (
                <p className="mt-1.5 border-t border-slate-100 pt-1.5 text-[10px] font-semibold text-slate-400">
                    {extra}
                </p>
            )}
        </div>
    );
}

function DonutBreakdownView({ data, unitLabel, centerLabel, chartType }) {
    const total = data.reduce((sum, item) => sum + Number(item.value || 0), 0);

    return (
        <div className="flex flex-1 flex-col sm:flex-row items-center justify-center gap-4 sm:gap-6 h-full w-full p-3 sm:p-5 overflow-y-auto custom-scrollbar">
            <div className="relative h-[190px] w-[190px] sm:h-[230px] sm:w-[230px] shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                        <Pie
                            data={data}
                            cx="50%"
                            cy="50%"
                            innerRadius="56%"
                            outerRadius="86%"
                            paddingAngle={data.filter((d) => Number(d.value) > 0).length > 1 ? 4 : 0}
                            dataKey="value"
                            nameKey="name"
                            stroke="none"
                        >
                            {data.map((entry, index) => (
                                <Cell key={`cell-${entry.name || index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                            ))}
                        </Pie>
                        <RechartsTooltip content={<CustomGuruChartTooltip chartType={chartType} />} />
                    </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span className="text-2xl sm:text-3xl font-black text-slate-900 leading-none">{total}</span>
                    <span className="mt-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">{centerLabel}</span>
                </div>
            </div>

            <div className="w-full sm:flex-1 max-h-[210px] overflow-y-auto custom-scrollbar space-y-2 pr-1">
                {data.map((entry, index) => {
                    const val = Number(entry.value || 0);
                    const pct = total > 0 ? Math.round((val / total) * 100) : 0;
                    const color = CHART_COLORS[index % CHART_COLORS.length];

                    return (
                        <div
                            key={entry.name || index}
                            className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2"
                        >
                            <div className="flex items-center gap-2.5 min-w-0">
                                <span
                                    className="h-3 w-3 rounded-full shrink-0"
                                    style={{ backgroundColor: color }}
                                />
                                <span className="text-xs font-bold text-slate-700 truncate">
                                    {entry.label || entry.name}
                                </span>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                                <span className="text-xs font-extrabold text-slate-900">
                                    {val} <span className="font-semibold text-slate-400">{unitLabel}</span>
                                </span>
                                <span className="rounded-md bg-white border border-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-600 min-w-[36px] text-center">
                                    {pct}%
                                </span>
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}

export default function GuruDashboard({ session, onLogout }) {
    const { summary, loading, error } = useGuruWorkspace(session);
    const [chartType, setChartType] = useState('aktivitas');
    const [chartTypeOpen, setChartTypeOpen] = useState(false);
    const dropdownRef = useRef(null);

    useEffect(() => {
        const handleClickOutside = (event) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
                setChartTypeOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const activeOption = CHART_OPTIONS.find((opt) => opt.value === chartType) || CHART_OPTIONS[0];

    const normalizedData = useMemo(() => {
        const chart = summary?.chart || {};
        if (chartType === 'aktivitas') {
            return (chart.ujian_per_bulan || []).map((item, idx) => ({
                ...item,
                pointKey: item.point_key || `bulan_${idx + 1}`,
                shortLabel: item.short_name || truncateText(item.name, 3),
                value: Number(item.value || 0),
            }));
        }
        if (chartType === 'rata_rata') {
            return (chart.rata_rata_per_kelas || []).map((item, idx) => ({
                ...item,
                pointKey: item.point_key || (item.id_kelas ? `kelas_${item.id_kelas}` : `rata_${idx}`),
                value: Number(item.value || 0),
            }));
        }
        if (chartType === 'kognitif') {
            return (chart.kognitif_soal || []).map((item) => ({
                ...item,
                value: Number(item.value || 0),
            }));
        }
        if (chartType === 'siswa') {
            return (chart.siswa_per_kelas || []).map((item, idx) => ({
                ...item,
                pointKey: item.point_key || (item.id_kelas ? `kelas_${item.id_kelas}` : `siswa_${idx}`),
                value: Number(item.value || 0),
            }));
        }
        return (chart.apresiasi || []).map((item) => ({
            ...item,
            value: Number(item.value || 0),
        }));
    }, [summary?.chart, chartType]);

    const itemMap = useMemo(() => {
        const map = new Map();
        normalizedData.forEach((item) => {
            if (item.pointKey) {
                map.set(item.pointKey, item);
            }
        });
        return map;
    }, [normalizedData]);

    const hasMultipleYearsInClassChart = useMemo(() => {
        const years = new Set(normalizedData.map((d) => d.tahun_ajaran).filter(Boolean));
        return years.size > 1;
    }, [normalizedData]);

    const isChartDataEmpty = useMemo(() => {
        if (!normalizedData || normalizedData.length === 0) return true;
        if (chartType === 'apresiasi' || chartType === 'kognitif') {
            return normalizedData.every((item) => Number(item.value || 0) === 0);
        }
        return false;
    }, [normalizedData, chartType]);

    const chartSummaryBadge = useMemo(() => {
        if (loading || normalizedData.length === 0) return null;
        if (chartType === 'aktivitas') {
            const total = normalizedData.reduce((acc, item) => acc + item.value, 0);
            const tahun = normalizedData[0]?.tahun || new Date().getFullYear();
            return `Tahun ${tahun} • ${total} Ujian`;
        }
        if (chartType === 'rata_rata') {
            return `${normalizedData.length} Kelas`;
        }
        if (chartType === 'kognitif') {
            const total = normalizedData.reduce((acc, item) => acc + item.value, 0);
            return `${total} Soal`;
        }
        if (chartType === 'siswa') {
            const total = normalizedData.reduce((acc, item) => acc + item.value, 0);
            return `${normalizedData.length} Kelas • ${total} Siswa`;
        }
        const total = normalizedData.reduce((acc, item) => acc + item.value, 0);
        return `${total} Penguatan`;
    }, [loading, normalizedData, chartType]);

    const barChartMinWidth = Math.max(normalizedData.length * 108, 320);

    return (
        <DashboardLayout
            navigation={guruNavigation}
            user={session?.user}
            profileHref="/guru/profil"
            onLogout={onLogout}
            title="Dashboard Guru"
            subtitle="Ringkasan Aktivitas Harian"
        >
            <div className="mx-auto max-w-7xl space-y-6">
                {error && (
                    <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm font-medium text-rose-700">
                        {error}
                    </div>
                )}

                <div className="space-y-8">
                    <section className="overflow-hidden rounded-2xl sm:rounded-[2.5rem] border border-[#8A2332]/30 bg-gradient-to-br from-[#8A2332] via-primary to-secondary p-4 sm:p-8 shadow-lg backdrop-blur-xl relative">
                        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 relative z-10">
                            <div>
                                <p className="text-xs font-bold uppercase tracking-[0.4em] text-accent">Ringkasan Aktivitas Harian</p>
                                <h3 className="mt-3 text-2xl sm:text-3xl font-extrabold tracking-tight text-[#EEDCC8]">Halo, {session?.user?.nama_lengkap || 'Guru'}! 👋</h3>
                                <p className="mt-2 max-w-2xl text-base text-accent">Fokus pada apa yang paling penting hari ini. Kelola penilaian, buat soal, atau persiapkan asesmen CBT selanjutnya.</p>
                            </div>
                            <div className="flex gap-3 mt-4 sm:mt-0">
                                <button onClick={() => window.location.href='/guru/bank-soal'} className="rounded-full border border-[#EEDCC8]/20 bg-white/10 px-6 py-3 text-sm font-semibold text-[#EEDCC8] shadow-md transition-all hover:bg-white/20 hover:scale-105 backdrop-blur-md">
                                    + Buat Soal
                                </button>
                            </div>
                        </div>
                    </section>

                    <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
                        <StatCard 
                            label="Kelas Diampu" 
                            value={loading ? '...' : summary?.cards?.total_kelas ?? 0} 
                            description="Total kelas aktif" 
                            tone="slate" 
                            className="bg-white border-slate-200 shadow-sm hover:shadow-md transition-shadow" 
                            icon={<svg className="h-5 w-5 sm:h-6 sm:w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" /></svg>}
                        />
                        <StatCard 
                            label="Bank Soal" 
                            value={loading ? '...' : summary?.cards?.total_bank_soal ?? 0} 
                            description="Soal yang Anda buat" 
                            tone="blue" 
                            className="bg-white border-slate-200 shadow-sm hover:shadow-md transition-shadow" 
                            icon={<svg className="h-5 w-5 sm:h-6 sm:w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" /></svg>}
                        />
                        <StatCard 
                            label="Penugasan" 
                            value={loading ? '...' : summary?.cards?.total_penugasan ?? 0} 
                            description="Relasi mapel & kelas" 
                            tone="emerald" 
                            className="bg-white border-slate-200 shadow-sm hover:shadow-md transition-shadow" 
                            icon={<svg className="h-5 w-5 sm:h-6 sm:w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" /></svg>}
                        />
                        <StatCard 
                            label="Ujian Aktif" 
                            value={loading ? '...' : summary?.cards?.ujian_aktif ?? 0} 
                            description="Jadwal CBT aktif" 
                            tone="amber" 
                            className="bg-white border-slate-200 shadow-sm hover:shadow-md transition-shadow" 
                            icon={<svg className="h-5 w-5 sm:h-6 sm:w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>}
                        />
                    </div>

                    {/* STATISTIK & TO-DO SECTION */}
                    <div className="grid gap-6 xl:grid-cols-3">
                        {/* CHART SECTION */}
                        <section className="rounded-2xl sm:rounded-[2.5rem] border border-border bg-white/60 backdrop-blur-xl p-4 sm:p-8 shadow-sm flex flex-col min-w-0 xl:col-span-2">
                            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 mb-4">
                                <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <p className="text-[10px] sm:text-xs font-bold uppercase tracking-[0.3em] text-slate-500">Statistik</p>
                                        {chartSummaryBadge && (
                                            <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100/90 px-2.5 py-0.5 text-[10px] font-bold text-slate-600">
                                                {chartSummaryBadge}
                                            </span>
                                        )}
                                    </div>
                                    <h3 className="mt-1 text-lg sm:text-xl lg:text-2xl font-extrabold text-slate-900 tracking-tight">Perkembangan & Aktivitas</h3>
                                </div>
                                <div className="relative shrink-0" ref={dropdownRef}>
                                    <button
                                        type="button"
                                        onClick={() => setChartTypeOpen((v) => !v)}
                                        className="flex w-full sm:w-auto items-center justify-between gap-2 rounded-2xl px-4 py-2.5 text-xs sm:text-sm font-semibold bg-white text-slate-700 border border-slate-200 shadow-sm transition-all duration-200 hover:bg-slate-50 hover:border-primary/40"
                                    >
                                        <div className="flex items-center gap-2 min-w-0">
                                            <span>{activeOption.icon}</span>
                                            <span className="truncate">{activeOption.label}</span>
                                        </div>
                                        <svg className={`w-4 h-4 shrink-0 text-slate-400 transition-transform duration-200 ${chartTypeOpen ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
                                    </button>
                                    {chartTypeOpen && (
                                        <div className="absolute left-0 sm:right-0 sm:left-auto top-full mt-2 w-full sm:w-68 z-50 rounded-2xl border border-slate-100 bg-white shadow-2xl overflow-hidden">
                                            <div className="p-1.5 max-h-72 overflow-y-auto custom-scrollbar">
                                                {CHART_OPTIONS.map((opt) => (
                                                    <button
                                                        type="button"
                                                        key={opt.value}
                                                        onClick={() => { setChartType(opt.value); setChartTypeOpen(false); }}
                                                        className={`w-full flex items-center gap-2.5 text-left rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${chartType === opt.value ? 'bg-primary text-white' : 'text-slate-700 hover:bg-slate-50'}`}
                                                    >
                                                        <span>{opt.icon}</span>
                                                        <span className="truncate">{opt.label}</span>
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Horizontal scroll hint for wide charts on small screens */}
                            {!loading && !isChartDataEmpty && (
                                (chartType === 'aktivitas') ||
                                ((chartType === 'rata_rata' || chartType === 'siswa') && normalizedData.length > 3)
                            ) && (
                                <p className={`mb-2 text-[11px] text-slate-400 italic flex items-center gap-1 ${chartType === 'aktivitas' || normalizedData.length <= 6 ? 'md:hidden' : ''}`}>
                                    <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" /></svg>
                                    Geser grafik ke kanan/kiri untuk melihat seluruh data
                                </p>
                            )}

                            <div className="w-full flex-grow rounded-2xl border border-border/50 bg-white shadow-inner flex flex-col min-h-0 min-w-0 h-[340px] sm:h-[360px] overflow-hidden">
                                {loading ? (
                                    <div className="flex flex-1 items-center justify-center text-sm font-medium text-slate-400">
                                        Memuat statistik...
                                    </div>
                                ) : isChartDataEmpty ? (
                                    <div className="flex-1 flex flex-col items-center justify-center text-sm text-slate-400 font-medium gap-3 p-6 text-center">
                                        <svg className="w-12 h-12 text-slate-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M7 12l3-3 3 3 4-4M8 21l4-4 4 4M3 4h18M4 4h16v12a1 1 0 01-1 1H5a1 1 0 01-1-1V4z" />
                                        </svg>
                                        <span>
                                            {chartType === 'apresiasi'
                                                ? 'Belum ada lencana atau catatan pribadi yang diberikan.'
                                                : chartType === 'kognitif'
                                                    ? 'Belum ada bank soal dengan distribusi level kognitif.'
                                                    : 'Tidak ada data untuk ditampilkan'}
                                        </span>
                                    </div>
                                ) : chartType === 'aktivitas' ? (
                                    <div className="flex-1 w-full overflow-x-auto overflow-y-hidden custom-scrollbar p-2 sm:p-4">
                                        <div className="h-full w-full" style={{ minWidth: '560px' }}>
                                            <ResponsiveContainer width="100%" height="100%">
                                                <AreaChart data={normalizedData} margin={{ top: 16, right: 24, left: 4, bottom: 8 }}>
                                                    <defs>
                                                        <linearGradient id="colorUjian" x1="0" y1="0" x2="0" y2="1">
                                                            <stop offset="5%" stopColor="#8A2332" stopOpacity={0.35} />
                                                            <stop offset="95%" stopColor="#8A2332" stopOpacity={0.02} />
                                                        </linearGradient>
                                                    </defs>
                                                    <CartesianGrid strokeDasharray="4 4" vertical={false} stroke="#e2e8f0" />
                                                    <XAxis
                                                        dataKey="shortLabel"
                                                        axisLine={false}
                                                        tickLine={false}
                                                        interval={0}
                                                        padding={{ left: 18, right: 18 }}
                                                        height={34}
                                                        tick={{ fill: '#475569', fontSize: 11, fontWeight: 700 }}
                                                    />
                                                    <YAxis
                                                        width={34}
                                                        allowDecimals={false}
                                                        axisLine={false}
                                                        tickLine={false}
                                                        tick={{ fill: '#64748b', fontSize: 11, fontWeight: 600 }}
                                                    />
                                                    <RechartsTooltip
                                                        content={<CustomGuruChartTooltip chartType="aktivitas" />}
                                                        cursor={{ stroke: '#94a3b8', strokeWidth: 1.5, strokeDasharray: '4 4' }}
                                                    />
                                                    <Area
                                                        type="monotone"
                                                        dataKey="value"
                                                        stroke="#8A2332"
                                                        strokeWidth={3}
                                                        fillOpacity={1}
                                                        fill="url(#colorUjian)"
                                                        name="Jumlah Ujian"
                                                        dot={{ r: 5, fill: '#8A2332', stroke: '#fff', strokeWidth: 2.5 }}
                                                        activeDot={{ r: 7.5, fill: '#1E3A5F', stroke: '#fff', strokeWidth: 3 }}
                                                    />
                                                </AreaChart>
                                            </ResponsiveContainer>
                                        </div>
                                    </div>
                                ) : chartType === 'rata_rata' ? (
                                    <div className="flex-1 w-full overflow-x-auto overflow-y-hidden custom-scrollbar p-2 sm:p-4">
                                        <div className="h-full w-full" style={{ minWidth: `${barChartMinWidth}px` }}>
                                            <ResponsiveContainer width="100%" height="100%">
                                                <BarChart data={normalizedData} margin={{ top: 24, right: 20, left: 4, bottom: 8 }}>
                                                    <CartesianGrid strokeDasharray="4 4" vertical={false} stroke="#e2e8f0" />
                                                    <XAxis
                                                        dataKey="pointKey"
                                                        axisLine={false}
                                                        tickLine={false}
                                                        interval={0}
                                                        height={hasMultipleYearsInClassChart ? 48 : 34}
                                                        tick={<CustomClassXAxisTick itemMap={itemMap} showYear={hasMultipleYearsInClassChart} />}
                                                    />
                                                    <YAxis
                                                        width={36}
                                                        domain={[0, 100]}
                                                        ticks={[0, 25, 50, 75, 100]}
                                                        allowDecimals={false}
                                                        axisLine={false}
                                                        tickLine={false}
                                                        tick={{ fill: '#64748b', fontSize: 11, fontWeight: 600 }}
                                                    />
                                                    <RechartsTooltip
                                                        cursor={{ fill: '#f8fafc' }}
                                                        content={<CustomGuruChartTooltip chartType="rata_rata" />}
                                                    />
                                                    <Bar dataKey="value" radius={[8, 8, 0, 0]} maxBarSize={44} animationDuration={600} name="Rata-rata Nilai">
                                                        {normalizedData.map((entry, index) => (
                                                            <Cell key={`cell-${entry.pointKey || index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                                                        ))}
                                                        <LabelList
                                                            dataKey="value"
                                                            position="top"
                                                            offset={6}
                                                            style={{ fill: '#334155', fontSize: 11, fontWeight: 700 }}
                                                        />
                                                    </Bar>
                                                </BarChart>
                                            </ResponsiveContainer>
                                        </div>
                                    </div>
                                ) : chartType === 'kognitif' ? (
                                    <DonutBreakdownView
                                        data={normalizedData}
                                        unitLabel="Soal"
                                        centerLabel="Total Soal"
                                        chartType="kognitif"
                                    />
                                ) : chartType === 'siswa' ? (
                                    <div className="flex-1 w-full overflow-x-auto overflow-y-hidden custom-scrollbar p-2 sm:p-4">
                                        <div className="h-full w-full" style={{ minWidth: `${barChartMinWidth}px` }}>
                                            <ResponsiveContainer width="100%" height="100%">
                                                <BarChart data={normalizedData} margin={{ top: 24, right: 20, left: 4, bottom: 8 }}>
                                                    <CartesianGrid strokeDasharray="4 4" vertical={false} stroke="#e2e8f0" />
                                                    <XAxis
                                                        dataKey="pointKey"
                                                        axisLine={false}
                                                        tickLine={false}
                                                        interval={0}
                                                        height={hasMultipleYearsInClassChart ? 48 : 34}
                                                        tick={<CustomClassXAxisTick itemMap={itemMap} showYear={hasMultipleYearsInClassChart} />}
                                                    />
                                                    <YAxis
                                                        width={36}
                                                        allowDecimals={false}
                                                        axisLine={false}
                                                        tickLine={false}
                                                        tick={{ fill: '#64748b', fontSize: 11, fontWeight: 600 }}
                                                    />
                                                    <RechartsTooltip
                                                        cursor={{ fill: '#f8fafc' }}
                                                        content={<CustomGuruChartTooltip chartType="siswa" />}
                                                    />
                                                    <Bar dataKey="value" radius={[8, 8, 0, 0]} maxBarSize={44} animationDuration={600} name="Jumlah Siswa">
                                                        {normalizedData.map((entry, index) => (
                                                            <Cell key={`cell-${entry.pointKey || index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                                                        ))}
                                                        <LabelList
                                                            dataKey="value"
                                                            position="top"
                                                            offset={6}
                                                            style={{ fill: '#334155', fontSize: 11, fontWeight: 700 }}
                                                        />
                                                    </Bar>
                                                </BarChart>
                                            </ResponsiveContainer>
                                        </div>
                                    </div>
                                ) : (
                                    <DonutBreakdownView
                                        data={normalizedData}
                                        unitLabel="Item"
                                        centerLabel="Total"
                                        chartType="apresiasi"
                                    />
                                )}
                            </div>
                        </section>
                        
                        <section className="rounded-2xl sm:rounded-[2.5rem] border border-border bg-white/60 p-4 sm:p-6 backdrop-blur-xl shadow-sm flex flex-col min-w-0">
                            <div className="flex items-start justify-between gap-2">
                                <div>
                                    <p className="text-[10px] sm:text-xs font-bold uppercase tracking-[0.3em] text-slate-500">To-Do Prioritas</p>
                                    <h3 className="mt-1 text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight">Jadwal Asesmen</h3>
                                    <p className="mt-1 text-xs sm:text-sm text-slate-500">Daftar agenda CBT terdekat yang butuh perhatian.</p>
                                </div>
                                {(summary?.upcoming_schedules || []).length > 0 && (
                                    <span className="inline-flex shrink-0 items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700">
                                        {summary.upcoming_schedules.length} Agenda
                                    </span>
                                )}
                            </div>
                            <div className="mt-5 max-h-[360px] overflow-y-auto custom-scrollbar pr-1.5 space-y-3">
                                {(summary?.upcoming_schedules || []).map((item) => (
                                    <div key={item.title + item.meta} className="rounded-2xl border border-border bg-white p-4 transition-all hover:bg-slate-50 hover:shadow-md cursor-default shadow-sm group">
                                        <p className="font-semibold text-sm text-slate-900 group-hover:text-primary transition-colors break-words">{item.title}</p>
                                        <p className="mt-1 text-xs sm:text-sm text-slate-500 flex items-center gap-2">
                                            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                                            </svg>
                                            <span className="truncate">{item.meta}</span>
                                        </p>
                                        <p className="mt-2.5 inline-block rounded-lg bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700 border border-amber-200/50">{item.note}</p>
                                    </div>
                                ))}
                                {!loading && (summary?.upcoming_schedules || []).length === 0 ? (
                                    <div className="flex h-36 flex-col items-center justify-center rounded-2xl bg-slate-50 px-4 py-3 text-sm text-slate-500 text-center border border-dashed border-slate-300">
                                        <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8 text-slate-400 mb-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                                        </svg>
                                        Tidak ada jadwal mendesak.
                                    </div>
                                ) : null}
                            </div>
                            {(summary?.upcoming_schedules || []).length > 3 && (
                                <p className="mt-3 text-[11px] font-medium text-slate-400 text-center">
                                    Gulir ke bawah untuk melihat jadwal lainnya
                                </p>
                            )}
                        </section>
                    </div>
                </div>
            </div>
        </DashboardLayout>
    );
}
