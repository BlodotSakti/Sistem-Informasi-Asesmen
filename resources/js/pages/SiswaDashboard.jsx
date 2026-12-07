import { useMemo, useState, useEffect } from 'react';
import DashboardLayout from '../components/layout/DashboardLayout';
import StatCard from '../components/ui/StatCard';
import { siswaNavigation } from './siswa/siswaNavigation';
import { useSiswaData } from './siswa/useSiswaData';
import BadgeIcon from '../components/ui/BadgeIcon';
import {
    AreaChart,
    Area,
    BarChart,
    Bar,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    ResponsiveContainer,
    Cell,
    Legend,
    LabelList
} from 'recharts';

function truncateSubjectLabel(text, maxLength = 15) {
    if (!text) return '';
    const str = String(text).trim();
    if (str.length <= maxLength) return str;
    return `${str.slice(0, maxLength - 1)}…`;
}

const CustomBarYAxisTick = ({ x, y, payload, itemMap, maxChars = 15 }) => {
    const item = itemMap?.get(payload?.value);
    const primaryLabel = truncateSubjectLabel(item?.nama_mapel || item?.subject || payload?.value || '', maxChars);
    const tingkatLabel = item?.tingkat ? `Kelas ${item.tingkat}` : '';

    return (
        <g transform={`translate(${x},${y})`}>
            {tingkatLabel ? (
                <text x={-6} y={0} textAnchor="end">
                    <tspan x={-6} dy={-2} fill="#334155" fontSize={11} fontWeight={700}>
                        {primaryLabel}
                    </tspan>
                    <tspan x={-6} dy={13} fill="#8A2332" fontSize={9.5} fontWeight={600}>
                        {tingkatLabel}
                    </tspan>
                </text>
            ) : (
                <text x={-6} y={0} dy={4} textAnchor="end" fill="#334155" fontSize={11} fontWeight={700}>
                    {primaryLabel}
                </text>
            )}
        </g>
    );
};

const CustomBarTooltip = ({ active, payload }) => {
    if (!active || !payload || payload.length === 0) return null;
    const item = payload[0]?.payload || {};
    const score = Number(item.A ?? payload[0]?.value ?? 0);
    const badgeClass =
        score >= 80
            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
            : score >= 60
                ? 'bg-amber-50 text-amber-700 border-amber-200'
                : 'bg-rose-50 text-rose-700 border-rose-200';

    return (
        <div className="max-w-[230px] rounded-2xl border border-slate-200/80 bg-white/95 p-3.5 shadow-xl backdrop-blur-md">
            <p className="text-xs font-extrabold text-slate-900 leading-snug">
                {item.nama_lengkap || item.subject || 'Mata Pelajaran'}
            </p>
            <div className="mt-2 flex items-center gap-2">
                <span className={`inline-flex items-center rounded-lg border px-2 py-0.5 text-xs font-black ${badgeClass}`}>
                    {score} Pts
                </span>
                <span className="text-[11px] font-medium text-slate-500">Rata-rata</span>
            </div>
            {item.jumlah_ujian > 0 && (
                <p className="mt-1.5 border-t border-slate-100 pt-1.5 text-[10px] font-semibold text-slate-400">
                    Dari {item.jumlah_ujian} asesmen CBT
                </p>
            )}
        </div>
    );
};

const MAPEL_COLORS = [
    '#1E3A5F', '#D9A441', '#8A2332', '#2D9C6F', '#7C3AED',
    '#E76F51', '#3B82F6', '#F59E0B', '#10B981', '#EC4899',
    '#6366F1', '#14B8A6', '#F97316', '#06B6D4', '#8B5CF6',
];

const CustomTooltip = ({ active, payload }) => {
    if (active && payload && payload.length) {
        const point = payload[0]?.payload || {};
        const score = Number(point.Nilai ?? payload[0]?.value ?? 0);
        const badgeClass =
            score >= 80
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : score >= 60
                    ? 'bg-amber-50 text-amber-700 border-amber-200'
                    : 'bg-rose-50 text-rose-700 border-rose-200';
        const classMeta = [point.namaKelas, point.periode].filter(Boolean).join(' • ');

        return (
            <div className="max-w-[240px] rounded-2xl border border-slate-200/80 bg-white/95 backdrop-blur-md p-3.5 shadow-xl">
                <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                        {point.tanggalLabel || '-'}
                    </span>
                    <span className={`rounded-lg border px-2 py-0.5 text-xs font-extrabold ${badgeClass}`}>
                        {score} Pts
                    </span>
                </div>
                <p className="mt-1.5 text-sm font-extrabold text-slate-900 leading-snug">
                    {point.mapelLengkap || point.mapelName || 'Asesmen CBT'}
                </p>
                {point.tipeSoal && (
                    <p className="mt-0.5 text-xs font-semibold text-slate-600">{point.tipeSoal}</p>
                )}
                {classMeta && (
                    <p className="mt-1.5 border-t border-slate-100 pt-1.5 text-[11px] font-medium text-slate-500">
                        {classMeta}
                    </p>
                )}
            </div>
        );
    }
    return null;
};

const CustomXAxisTick = ({ x, y, payload, pointMap, showMapel }) => {
    const point = pointMap?.get(payload?.value);
    const primaryLine = point?.tanggalLabel || truncateSubjectLabel(payload?.value, 12);
    const secondaryLine = point?.tipeSoal ? truncateSubjectLabel(point.tipeSoal, 14) : '';
    const mapelLine = showMapel && point?.mapelName ? truncateSubjectLabel(point.mapelName, 14) : '';

    return (
        <g transform={`translate(${x},${y})`}>
            <text x={0} y={0} textAnchor="middle" fill="#334155" fontSize={11} fontWeight={700}>
                <tspan x={0} dy={14}>{primaryLine}</tspan>
                {secondaryLine && (
                    <tspan x={0} dy={14} fill="#64748b" fontSize={10} fontWeight={600}>
                        {secondaryLine}
                    </tspan>
                )}
                {mapelLine && (
                    <tspan x={0} dy={13} fill="#1E3A5F" fontSize={9.5} fontWeight={700}>
                        {mapelLine}
                    </tspan>
                )}
            </text>
        </g>
    );
};

export default function SiswaDashboard({ session, onLogout }) {
    const { summary, loading, error } = useSiswaData(session);
    const cards = summary?.cards || {};
    
    const [selectedSemester, setSelectedSemester] = useState('all');
    const [selectedMapel, setSelectedMapel] = useState('all');
    const [semesterOpen, setSemesterOpen] = useState(false);
    const [mapelOpen, setMapelOpen] = useState(false);
    const [chartType, setChartType] = useState('area');
    const [chartTypeOpen, setChartTypeOpen] = useState(false);
    const [syncBarWithSemester, setSyncBarWithSemester] = useState(false);

    const rawTrendPoints = summary?.trend_data || [];
    const periodeOptions = summary?.periode_options || [];
    const activeClassMapelOptions = summary?.profile?.mata_pelajaran || [];

    // Gabungkan mapel kelas aktif + seluruh mapel historis yang ada di trend_data agar filter lintas semester (X-XII) lengkap
    const mapelOptions = useMemo(() => {
        const map = new Map();
        activeClassMapelOptions.forEach((m) => {
            if (m.id_mapel && !map.has(String(m.id_mapel))) {
                map.set(String(m.id_mapel), {
                    id_mapel: m.id_mapel,
                    nama_mapel: m.nama_mapel,
                    nama_lengkap: m.nama_lengkap || m.nama_mapel,
                });
            }
        });
        rawTrendPoints.forEach((p) => {
            if (p.id_mapel && !map.has(String(p.id_mapel))) {
                map.set(String(p.id_mapel), {
                    id_mapel: p.id_mapel,
                    nama_mapel: p.nama_mapel || 'Mapel',
                    nama_lengkap: p.nama_lengkap || p.nama_mapel || 'Mapel',
                });
            }
        });
        return Array.from(map.values());
    }, [activeClassMapelOptions, rawTrendPoints]);

    // Build color map for all mapel (aktif + historis)
    const mapelColorMap = useMemo(() => {
        const map = {};
        mapelOptions.forEach((m, i) => {
            map[String(m.id_mapel)] = MAPEL_COLORS[i % MAPEL_COLORS.length];
        });
        return map;
    }, [mapelOptions]);

    // Close dropdowns on outside click
    useEffect(() => {
        const handler = (e) => {
            if (!e.target.closest('#filter-semester')) setSemesterOpen(false);
            if (!e.target.closest('#filter-mapel')) setMapelOpen(false);
            if (!e.target.closest('#filter-charttype')) setChartTypeOpen(false);
        };
        document.addEventListener('mousedown', handler);
        return () => document.removeEventListener('mousedown', handler);
    }, []);

    const chartData = useMemo(() => {
        let filtered = rawTrendPoints;
        
        if (selectedSemester && selectedSemester !== 'all') {
            filtered = filtered.filter(p => p.periode === selectedSemester);
        }
        
        if (selectedMapel && selectedMapel !== 'all') {
            filtered = filtered.filter(p => String(p.id_mapel) === String(selectedMapel));
        }

        return filtered.map((point, index) => {
            const mapelObj = point.id_mapel
                ? mapelOptions.find(m => String(m.id_mapel) === String(point.id_mapel))
                : null;
            const mapelName = point.nama_mapel || mapelObj?.nama_mapel || '';
            const mapelLengkap = point.nama_lengkap || mapelObj?.nama_lengkap || mapelName || 'Asesmen CBT';
            const tanggalLabel = point.tanggal || point.label || `M${index + 1}`;
            const tipeSoal = point.tipe_soal || 'CBT';
            const pointKey = point.id_analisis ? `analisis_${point.id_analisis}` : `pt_${index}`;

            return {
                id: index,
                pointKey,
                name: `${tanggalLabel} (${tipeSoal})${mapelName ? ` | ${mapelName}` : ''}`,
                tanggalLabel,
                tipeSoal,
                mapelName,
                mapelLengkap,
                namaKelas: point.nama_kelas || null,
                periode: point.periode || null,
                fill: point.id_mapel ? (mapelColorMap[String(point.id_mapel)] || '#1E3A5F') : '#1E3A5F',
                Nilai: Number(point.value || 0),
            };
        });
    }, [rawTrendPoints, selectedSemester, selectedMapel, mapelOptions, mapelColorMap]);

    const trendPointMap = useMemo(() => {
        const map = new Map();
        chartData.forEach((item) => {
            map.set(item.pointKey, item);
        });
        return map;
    }, [chartData]);

    const trendChartMinWidth = Math.max(chartData.length * 116, 320);

    const timelineData = summary?.timeline || [];
    const rawBarChartData = summary?.bar_chart || [];
    const badgeData = summary?.badges || [];

    const displayedBarChartData = useMemo(() => {
        if (syncBarWithSemester && selectedSemester !== 'all') {
            const grouped = new Map();
            rawTrendPoints
                .filter((p) => p.periode === selectedSemester)
                .forEach((p) => {
                    const key = p.id_mapel ? `mapel_${p.id_mapel}` : `subj_${p.nama_lengkap || p.nama_mapel || 'Umum'}`;
                    if (!grouped.has(key)) {
                        const namaMapel = p.nama_mapel || 'Umum';
                        const tingkat = p.tingkat || null;
                        const namaLengkap = p.nama_lengkap || (tingkat ? `${namaMapel} (${tingkat})` : namaMapel);
                        grouped.set(key, {
                            barKey: key,
                            id_mapel: p.id_mapel,
                            subject: namaLengkap,
                            nama_mapel: namaMapel,
                            nama_lengkap: namaLengkap,
                            tingkat,
                            total: 0,
                            jumlah_ujian: 0,
                            fullMark: 100,
                        });
                    }
                    const entry = grouped.get(key);
                    entry.total += Number(p.value || 0);
                    entry.jumlah_ujian += 1;
                });

            return Array.from(grouped.values())
                .map(({ total, ...rest }) => ({
                    ...rest,
                    A: rest.jumlah_ujian > 0 ? Number((total / rest.jumlah_ujian).toFixed(2)) : 0,
                }))
                .sort((a, b) => b.A - a.A);
        }

        return rawBarChartData.map((item, idx) => {
            const namaMapel = item.nama_mapel || item.subject || 'Umum';
            const tingkat = item.tingkat || null;
            const namaLengkap = item.nama_lengkap || item.subject || (tingkat ? `${namaMapel} (${tingkat})` : namaMapel);
            return {
                ...item,
                barKey: item.id_mapel ? `mapel_${item.id_mapel}` : `bar_${idx}`,
                subject: namaLengkap,
                nama_mapel: namaMapel,
                nama_lengkap: namaLengkap,
                tingkat,
                A: Number(item.A ?? 0),
            };
        });
    }, [syncBarWithSemester, selectedSemester, rawTrendPoints, rawBarChartData]);

    const barItemMap = useMemo(() => {
        const map = new Map();
        displayedBarChartData.forEach((item) => {
            map.set(item.barKey, item);
        });
        return map;
    }, [displayedBarChartData]);

    const barChartHeight = Math.max(displayedBarChartData.length * 46, 130);

    const chartTypeOptions = [
        { value: 'area', label: 'Grafik Area', icon: '📈' },
        { value: 'bar', label: 'Grafik Batang', icon: '📊' },
    ];
    const activeChartType = chartTypeOptions.find(o => o.value === chartType) || chartTypeOptions[0];

    const selectedSemesterLabel = selectedSemester === 'all' ? 'Semua Semester' : selectedSemester;
    const selectedMapelObj = mapelOptions.find(m => String(m.id_mapel) === String(selectedMapel));
    const selectedMapelLabel = selectedMapel === 'all' ? 'Semua Mapel' : (selectedMapelObj?.nama_lengkap || selectedMapelObj?.nama_mapel || 'Mata Pelajaran');
    const hasActiveFilters = selectedSemester !== 'all' || selectedMapel !== 'all';

    // Detect mobile for chart responsiveness
    const [isMobile, setIsMobile] = useState(false);
    useEffect(() => {
        const check = () => setIsMobile(window.innerWidth < 640);
        check();
        window.addEventListener('resize', check);
        return () => window.removeEventListener('resize', check);
    }, []);

    return (
        <DashboardLayout title="Dashboard Siswa" user={session?.user} navigation={siswaNavigation} onLogout={onLogout} profileHref="/siswa/profil">
            <div className="space-y-6 lg:space-y-8">
                {/* Hero Section */}
                <section className="overflow-hidden rounded-2xl sm:rounded-[2.5rem] border border-[#8A2332]/30 bg-gradient-to-br from-[#8A2332] via-primary to-secondary px-4 py-6 sm:px-8 sm:py-10 shadow-lg backdrop-blur-xl relative">
                    <div className="absolute inset-0 bg-[url('https://www.transparenttextures.com/patterns/cubes.png')] opacity-10 pointer-events-none" />
                    <div className="absolute -top-24 -right-24 w-64 h-64 bg-accent/20 blur-[80px] rounded-full pointer-events-none" />
                    <div className="flex flex-col gap-2 relative z-10">
                        <p className="text-[10px] sm:text-xs font-bold uppercase tracking-[0.4em] text-accent">Ringkasan Akademik</p>
                        <h3 className="text-xl sm:text-3xl lg:text-4xl font-extrabold text-[#EEDCC8] tracking-tight leading-tight">Halo, {session?.user?.nama_lengkap || 'Siswa'}! 👋</h3>
                        <p className="text-sm sm:text-base text-accent/90 font-medium max-w-2xl">Jelajahi perkembangan nilai, raih lebih banyak lencana, dan jadilah yang terbaik di setiap tantangan asesmen.</p>
                    </div>

                    <div className="mt-5 sm:mt-8 grid grid-cols-2 gap-3 lg:grid-cols-4 relative z-10">
                        <StatCard 
                            label="Rata-rata Nilai" 
                            value={loading ? '...' : cards.rata_rata ?? 0} 
                            description="Skor CBT semester ini" 
                            tone="blue" 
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
                            label="Ujian Menunggu" 
                            value={loading ? '...' : cards.ujian_menunggu ?? 0} 
                            description="Misi CBT yang siap dikerjakan" 
                            tone="amber" 
                            className="!bg-[#EEDCC8] !border-transparent" 
                            icon={
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                                </svg>
                            }
                        />
                        <StatCard 
                            label="Asesmen Selesai" 
                            value={loading ? '...' : cards.tugas_aktif ?? 0} 
                            description="CBT yang telah ditaklukkan" 
                            tone="emerald" 
                            className="!bg-[#EEDCC8] !border-transparent" 
                            icon={
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                                </svg>
                            }
                        />
                        <StatCard 
                            label="Total Lencana" 
                            value={loading ? '...' : cards.apresiasi ?? 0} 
                            description="Penghargaan apresiasi guru" 
                            tone="indigo" 
                            className="!bg-[#EEDCC8] !border-transparent" 
                            icon={
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4M7.835 4.697a3.42 3.42 0 001.946-.806 3.42 3.42 0 014.438 0 3.42 3.42 0 001.946.806 3.42 3.42 0 013.138 3.138 3.42 3.42 0 00.806 1.946 3.42 3.42 0 010 4.438 3.42 3.42 0 00-.806 1.946 3.42 3.42 0 01-3.138 3.138 3.42 3.42 0 00-1.946.806 3.42 3.42 0 01-4.438 0 3.42 3.42 0 00-1.946-.806 3.42 3.42 0 01-3.138-3.138 3.42 3.42 0 00-.806-1.946 3.42 3.42 0 010-4.438 3.42 3.42 0 00.806-1.946 3.42 3.42 0 013.138-3.138z" />
                                </svg>
                            }
                        />
                    </div>
                </section>

                {error ? <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div> : null}

                {/* Main Grid */}
                <section className="grid grid-cols-1 gap-6 xl:grid-cols-3">
                    {/* Left: Chart + Timeline */}
                    <div className="xl:col-span-2 flex flex-col gap-6">

                        {/* Grafik Area */}
                        <div className="rounded-2xl sm:rounded-[2.5rem] border border-border bg-white/70 p-4 sm:p-6 backdrop-blur-xl shadow-sm flex flex-col">
                            {/* Header + Filters */}
                            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between mb-5">
                                <div className="flex-1 min-w-0">
                                    <p className="text-[10px] sm:text-xs font-bold uppercase tracking-[0.3em] text-secondary">Grafik Performa</p>
                                    <h3 className="mt-1 text-lg sm:text-xl lg:text-2xl font-extrabold text-primary tracking-tight">Tren Perkembangan Nilai</h3>
                                </div>
                                <div className="flex items-center gap-2 flex-wrap">
                                    {/* Chart Type Toggle */}
                                    <div id="filter-charttype" className="relative">
                                        <button
                                            onClick={() => { setChartTypeOpen(v => !v); setSemesterOpen(false); setMapelOpen(false); }}
                                            className="flex items-center gap-2 rounded-2xl px-3.5 py-2 text-sm font-semibold border transition-all duration-200 outline-none whitespace-nowrap bg-slate-900 text-white border-slate-700 shadow-md shadow-slate-900/25 hover:bg-slate-800"
                                        >
                                            <span>{activeChartType?.icon}</span>
                                            <span className="max-w-[100px] truncate hidden sm:inline">{activeChartType?.label}</span>
                                            <svg className={`w-3.5 h-3.5 flex-shrink-0 transition-transform duration-200 ${chartTypeOpen ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 9l-7 7-7-7" />
                                            </svg>
                                        </button>
                                        {chartTypeOpen && (
                                            <div className="absolute left-0 sm:right-0 sm:left-auto top-full mt-2 z-50 min-w-[180px] rounded-2xl border border-slate-100 bg-white shadow-2xl overflow-hidden">
                                                <div className="p-1.5">
                                                    {chartTypeOptions.map((opt) => {
                                                        const isSelected = opt.value === chartType;
                                                        return (
                                                            <button key={opt.value} onClick={() => { setChartType(opt.value); setChartTypeOpen(false); }}
                                                                className={`w-full flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-left transition-colors ${isSelected ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-50'}`}>
                                                                <span className="text-base">{opt.icon}</span>
                                                                <span>{opt.label}</span>
                                                                {isSelected && <svg className="w-4 h-4 flex-shrink-0 ml-auto" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7"/></svg>}
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                            </div>
                                        )}
                                    </div>

                                    {/* Divider */}
                                    <div className="hidden sm:block w-px h-6 bg-slate-200" />

                                    {/* Semester Filter */}
                                    <div id="filter-semester" className="relative">
                                        <button
                                            type="button"
                                            onClick={() => { setSemesterOpen(v => !v); setMapelOpen(false); setChartTypeOpen(false); }}
                                            className={`flex items-center gap-2 rounded-2xl px-3.5 py-2 text-xs sm:text-sm font-semibold border transition-all duration-200 outline-none whitespace-nowrap
                                                ${selectedSemester !== 'all'
                                                    ? 'bg-primary text-white border-primary shadow-md shadow-primary/25'
                                                    : 'bg-white text-slate-700 border-slate-200 hover:border-primary/40 hover:bg-slate-50 shadow-sm'
                                                }`}
                                        >
                                            <span>📅</span>
                                            <span className="max-w-[160px] truncate">{selectedSemesterLabel}</span>
                                            <svg className={`w-3.5 h-3.5 flex-shrink-0 transition-transform duration-200 ${semesterOpen ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 9l-7 7-7-7" />
                                            </svg>
                                        </button>
                                        {semesterOpen && (
                                            <div className="absolute left-0 sm:right-0 sm:left-auto top-full mt-2 z-50 min-w-[210px] max-w-[260px] rounded-2xl border border-slate-100 bg-white shadow-2xl overflow-hidden">
                                                <div className="p-1.5 max-h-64 overflow-y-auto">
                                                    {[{ value: 'all', label: 'Semua Semester' }, ...periodeOptions.map(p => ({ value: p, label: p }))].map((opt) => {
                                                        const isSelected = String(opt.value) === String(selectedSemester);
                                                        return (
                                                            <button type="button" key={opt.value} onClick={() => { setSelectedSemester(opt.value); setSemesterOpen(false); }}
                                                                className={`w-full flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium text-left transition-colors ${isSelected ? 'bg-primary text-white' : 'text-slate-700 hover:bg-slate-50'}`}>
                                                                {isSelected ? <svg className="w-4 h-4 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7"/></svg> : <span className="w-4" />}
                                                                <span className="truncate">{opt.label}</span>
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                    {/* Mapel Filter */}
                                    <div id="filter-mapel" className="relative">
                                        <button
                                            type="button"
                                            onClick={() => { setMapelOpen(v => !v); setSemesterOpen(false); setChartTypeOpen(false); }}
                                            className={`flex items-center gap-2 rounded-2xl px-3.5 py-2 text-xs sm:text-sm font-semibold border transition-all duration-200 outline-none whitespace-nowrap
                                                ${selectedMapel !== 'all'
                                                    ? 'bg-secondary text-white border-secondary shadow-md shadow-secondary/25'
                                                    : 'bg-white text-slate-700 border-slate-200 hover:border-secondary/40 hover:bg-slate-50 shadow-sm'
                                                }`}
                                        >
                                            <span>📚</span>
                                            <span className="max-w-[160px] truncate">{selectedMapelLabel}</span>
                                            <svg className={`w-3.5 h-3.5 flex-shrink-0 transition-transform duration-200 ${mapelOpen ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 9l-7 7-7-7" />
                                            </svg>
                                        </button>
                                        {mapelOpen && (
                                            <div className="absolute left-0 sm:right-0 sm:left-auto top-full mt-2 z-50 min-w-[210px] max-w-[260px] rounded-2xl border border-slate-100 bg-white shadow-2xl overflow-hidden">
                                                <div className="p-1.5 max-h-64 overflow-y-auto">
                                                    {[{ value: 'all', label: 'Semua Mata Pelajaran' }, ...mapelOptions.map(m => ({ value: m.id_mapel, label: m.nama_lengkap || m.nama_mapel }))].map((opt) => {
                                                        const isSelected = String(opt.value) === String(selectedMapel);
                                                        return (
                                                            <button type="button" key={opt.value} onClick={() => { setSelectedMapel(opt.value); setMapelOpen(false); }}
                                                                className={`w-full flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium text-left transition-colors ${isSelected ? 'bg-secondary text-white' : 'text-slate-700 hover:bg-slate-50'}`}>
                                                                {isSelected ? <svg className="w-4 h-4 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7"/></svg> : <span className="w-4" />}
                                                                <span className="truncate">{opt.label}</span>
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                    {hasActiveFilters && (
                                        <button type="button" onClick={() => { setSelectedSemester('all'); setSelectedMapel('all'); }}
                                            className="rounded-2xl px-3 py-2 text-xs font-bold text-slate-500 hover:text-rose-600 hover:bg-rose-50 border border-slate-200 hover:border-rose-200 transition-colors">
                                            ✕
                                        </button>
                                    )}
                                </div>
                            </div>

                            {chartData.length > 3 && (
                                <p className={`mb-2 text-[11px] text-slate-400 italic flex items-center gap-1 ${chartData.length <= 6 ? 'md:hidden' : ''}`}>
                                    <svg className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" /></svg>
                                    Geser grafik ke kanan/kiri untuk melihat seluruh riwayat nilai
                                </p>
                            )}

                            {/* Chart */}
                            <div className="w-full flex-grow rounded-2xl border border-border/50 bg-white shadow-inner flex flex-col min-h-0 min-w-0 h-[340px] sm:h-[360px] overflow-hidden">
                                {chartData.length > 0 ? (
                                    <div className="flex-1 w-full overflow-x-auto overflow-y-hidden custom-scrollbar p-2 sm:p-4">
                                        <div className="h-full w-full relative" style={{ minWidth: `${trendChartMinWidth}px` }}>
                                            <ResponsiveContainer width="100%" height="100%">
                                                {chartType === 'area' ? (
                                                    <AreaChart data={chartData} margin={{ top: 16, right: 24, left: 4, bottom: 8 }}>
                                                        <defs>
                                                            <linearGradient id="colorNilai" x1="0" y1="0" x2="0" y2="1">
                                                                <stop offset="5%" stopColor="#1E3A5F" stopOpacity={0.35} />
                                                                <stop offset="95%" stopColor="#1E3A5F" stopOpacity={0.02} />
                                                            </linearGradient>
                                                        </defs>
                                                        <CartesianGrid strokeDasharray="4 4" vertical={false} stroke="#e2e8f0" />
                                                        <XAxis
                                                            dataKey="pointKey"
                                                            axisLine={false}
                                                            tickLine={false}
                                                            interval={0}
                                                            padding={{ left: 50, right: 50 }}
                                                            height={selectedMapel === 'all' ? 66 : 50}
                                                            tick={<CustomXAxisTick pointMap={trendPointMap} showMapel={selectedMapel === 'all'} />}
                                                        />
                                                        <YAxis
                                                            width={36}
                                                            axisLine={false}
                                                            tickLine={false}
                                                            tick={{ fill: '#64748b', fontSize: 11, fontWeight: 600 }}
                                                            domain={[0, 100]}
                                                            ticks={[0, 25, 50, 75, 100]}
                                                            interval={0}
                                                        />
                                                        <Tooltip content={<CustomTooltip />} cursor={{ stroke: '#94a3b8', strokeWidth: 1.5, strokeDasharray: '4 4' }} />
                                                        <Area
                                                            type="monotone"
                                                            dataKey="Nilai"
                                                            stroke="#1E3A5F"
                                                            strokeWidth={3}
                                                            fillOpacity={1}
                                                            fill="url(#colorNilai)"
                                                            dot={{ r: 5, fill: '#1E3A5F', stroke: '#fff', strokeWidth: 2.5 }}
                                                            activeDot={{ r: 7.5, fill: '#8A2332', stroke: '#fff', strokeWidth: 3 }}
                                                        />
                                                    </AreaChart>
                                                ) : (
                                                    <BarChart data={chartData} margin={{ top: 16, right: 24, left: 4, bottom: 8 }}>
                                                        <CartesianGrid strokeDasharray="4 4" vertical={false} stroke="#e2e8f0" />
                                                        <XAxis
                                                            dataKey="pointKey"
                                                            axisLine={false}
                                                            tickLine={false}
                                                            interval={0}
                                                            padding={{ left: 32, right: 32 }}
                                                            height={50}
                                                            tick={<CustomXAxisTick pointMap={trendPointMap} showMapel={false} />}
                                                        />
                                                        <YAxis
                                                            width={36}
                                                            axisLine={false}
                                                            tickLine={false}
                                                            tick={{ fill: '#64748b', fontSize: 11, fontWeight: 600 }}
                                                            domain={[0, 100]}
                                                            ticks={[0, 25, 50, 75, 100]}
                                                            interval={0}
                                                        />
                                                        <Tooltip content={<CustomTooltip />} cursor={{ fill: '#f8fafc' }} />
                                                        <Bar dataKey="Nilai" radius={[6, 6, 0, 0]} barSize={32} animationDuration={600}>
                                                            {chartData.map((entry, index) => (
                                                                <Cell key={`cell-${entry.pointKey || index}`} fill={entry.fill} />
                                                            ))}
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
                                {chartType === 'bar' && chartData.length > 0 && selectedMapel === 'all' && (
                                    <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-t border-slate-100 px-4 py-2.5 mt-auto">
                                        {[...new Map(chartData.filter(d => d.mapelLengkap || d.mapelName).map(d => [d.mapelLengkap || d.mapelName, d.fill])).entries()].map(([name, color]) => (
                                            <div key={name} className="flex items-center gap-1.5">
                                                <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: color }} />
                                                <span className="text-[10px] font-semibold text-slate-500">{name}</span>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Timeline Pembelajaran */}
                        <div className="rounded-2xl sm:rounded-[2.5rem] border border-border bg-white/70 p-4 sm:p-6 backdrop-blur-xl shadow-sm flex flex-col">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                                <div>
                                    <p className="text-[10px] sm:text-xs font-bold uppercase tracking-[0.3em] text-slate-500">Aktivitas</p>
                                    <h3 className="mt-1 text-lg sm:text-xl lg:text-2xl font-extrabold text-slate-900 tracking-tight">Timeline Pembelajaran</h3>
                                </div>
                                {timelineData.length > 0 && (
                                    <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-600">
                                        {timelineData.length} Aktivitas
                                    </span>
                                )}
                            </div>
                            <div className="mt-4 max-h-[395px] overflow-y-auto custom-scrollbar pr-1.5 sm:pr-2">
                                <div className="relative space-y-3 py-0.5 before:absolute before:inset-y-0 before:left-5 before:-translate-x-px before:w-0.5 before:bg-gradient-to-b before:from-transparent before:via-slate-200 before:to-transparent">
                                    {timelineData.length > 0 ? timelineData.map((item) => (
                                        <div key={item.id} className="relative flex items-start gap-3 sm:gap-4">
                                            <div className="flex-shrink-0 w-10 h-10 rounded-full border-4 border-white bg-primary/10 text-primary shadow flex items-center justify-center text-base sm:text-lg z-10 transition-transform hover:scale-110">{item.icon}</div>
                                            <div className="flex-1 min-w-0 px-3 py-2.5 sm:px-4 sm:py-3 rounded-2xl border border-slate-100 bg-white shadow-sm transition-all hover:shadow-md hover:border-primary/20">
                                                <div className="font-bold text-slate-900 text-sm leading-snug break-words">{item.title}</div>
                                                <div className="text-xs font-medium text-slate-500 mt-1">{item.date}</div>
                                            </div>
                                        </div>
                                    )) : (
                                        <div className="ml-14 text-sm text-slate-400 italic py-4">Belum ada aktivitas belajar yang terekam.</div>
                                    )}
                                </div>
                            </div>
                            {timelineData.length > 5 && (
                                <p className="mt-3 text-[11px] font-medium text-slate-400 text-center">
                                    Gulir ke bawah untuk melihat aktivitas lainnya
                                </p>
                            )}
                        </div>
                    </div>

                    {/* Right Column */}
                    <div className="flex flex-col gap-6">
                        {/* Bar Chart */}
                        <div className="rounded-2xl sm:rounded-[2.5rem] border border-border bg-white/70 p-4 sm:p-6 backdrop-blur-xl shadow-sm flex flex-col min-w-0">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                                <div className="min-w-0">
                                    <p className="text-[10px] sm:text-xs font-bold uppercase tracking-[0.3em] text-secondary">Statistik Nilai</p>
                                    <h3 className="mt-1 text-base sm:text-xl font-extrabold text-accent leading-snug">Rata-rata per Mata Pelajaran</h3>
                                </div>
                                {displayedBarChartData.length > 0 && (
                                    <span className="inline-flex shrink-0 items-center rounded-full border border-amber-200/80 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                                        {displayedBarChartData.length} Mapel
                                    </span>
                                )}
                            </div>

                            {/* Optional Semester Sync Toggle */}
                            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                                <div className="flex w-full sm:w-auto sm:inline-flex rounded-xl border border-slate-200 bg-slate-100/80 p-0.5" role="group" aria-label="Cakupan statistik nilai">
                                    <button
                                        type="button"
                                        onClick={() => setSyncBarWithSemester(false)}
                                        className={`flex-1 sm:flex-none rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition-all ${
                                            !syncBarWithSemester
                                                ? 'bg-primary text-white shadow-xs'
                                                : 'text-slate-600 hover:text-slate-900'
                                        }`}
                                    >
                                        Semua Periode
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setSyncBarWithSemester(true)}
                                        className={`flex-1 sm:flex-none rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition-all ${
                                            syncBarWithSemester
                                                ? 'bg-primary text-white shadow-xs'
                                                : 'text-slate-600 hover:text-slate-900'
                                        }`}
                                    >
                                        Ikuti Semester
                                    </button>
                                </div>
                                {syncBarWithSemester && (
                                    <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 text-[10px] font-semibold text-primary max-w-full truncate">
                                        <span>📅</span>
                                        <span className="truncate">
                                            {selectedSemester === 'all' ? 'Semua Semester' : selectedSemester}
                                        </span>
                                    </span>
                                )}
                            </div>

                            <div className="mt-4 w-full min-w-0">
                                {displayedBarChartData.length > 0 ? (
                                    <div className="max-h-[300px] sm:max-h-[340px] overflow-y-auto overflow-x-hidden custom-scrollbar pr-1">
                                        <div className="w-full" style={{ height: `${barChartHeight}px` }}>
                                            <ResponsiveContainer width="100%" height="100%">
                                                <BarChart
                                                    data={displayedBarChartData}
                                                    margin={{ top: 6, right: 42, left: 4, bottom: 6 }}
                                                    layout="vertical"
                                                >
                                                    <CartesianGrid strokeDasharray="3 3" horizontal={true} vertical={false} stroke="#f1f5f9" />
                                                    <XAxis type="number" domain={[0, 100]} hide />
                                                    <YAxis
                                                        dataKey="barKey"
                                                        type="category"
                                                        interval={0}
                                                        axisLine={false}
                                                        tickLine={false}
                                                        width={isMobile ? 104 : 122}
                                                        tick={<CustomBarYAxisTick itemMap={barItemMap} maxChars={isMobile ? 13 : 15} />}
                                                    />
                                                    <Tooltip content={<CustomBarTooltip />} cursor={{ fill: '#f8fafc' }} />
                                                    <Bar
                                                        dataKey="A"
                                                        fill="#D9A441"
                                                        radius={[0, 6, 6, 0]}
                                                        barSize={20}
                                                        background={{ fill: '#f1f5f9', radius: [0, 6, 6, 0] }}
                                                    >
                                                        <LabelList
                                                            dataKey="A"
                                                            position="right"
                                                            offset={6}
                                                            style={{ fill: '#334155', fontSize: 11, fontWeight: 700 }}
                                                        />
                                                    </Bar>
                                                </BarChart>
                                            </ResponsiveContainer>
                                        </div>
                                    </div>
                                ) : (
                                    <div className="flex h-36 items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 px-4 text-center text-sm text-slate-400 italic">
                                        {syncBarWithSemester && selectedSemester !== 'all'
                                            ? `Belum ada data asesmen CBT pada periode ${selectedSemester}.`
                                            : 'Data asesmen belum memadai.'}
                                    </div>
                                )}
                            </div>
                            {displayedBarChartData.length > 6 && (
                                <p className="mt-2.5 text-[11px] font-medium text-slate-400 text-center">
                                    Gulir ke bawah untuk melihat seluruh mata pelajaran
                                </p>
                            )}
                            <p className="mt-2 text-[10px] text-center font-medium text-slate-400">
                                {syncBarWithSemester && selectedSemester !== 'all'
                                    ? `Rata-rata CBT periode ${selectedSemester}.`
                                    : 'Berdasarkan seluruh hasil analisis CBT (X–XII).'}
                            </p>
                        </div>

                        {/* Galeri Lencana */}
                        <div className="rounded-2xl sm:rounded-[2.5rem] border border-border bg-gradient-to-b from-slate-950 to-slate-900 p-4 sm:p-6 shadow-xl flex flex-col relative overflow-hidden">
                            <div className="absolute top-0 right-0 w-32 h-32 bg-amber-500/20 blur-[50px] rounded-full pointer-events-none" />
                            <div className="relative z-10 mb-4 flex items-start justify-between gap-2">
                                <div>
                                    <p className="text-[10px] sm:text-xs font-bold uppercase tracking-[0.3em] text-amber-400">Gamifikasi</p>
                                    <h3 className="mt-1 text-base sm:text-xl font-extrabold text-white">Galeri Lencana</h3>
                                    <p className="text-xs text-slate-400 mt-1">Koleksi apresiasi spesial dari gurumu!</p>
                                </div>
                                {badgeData.length > 0 && (
                                    <span className="inline-flex shrink-0 items-center rounded-full bg-amber-400/15 border border-amber-400/30 px-2.5 py-0.5 text-[11px] font-bold text-amber-300">
                                        {badgeData.length} Lencana
                                    </span>
                                )}
                            </div>
                            <div className="relative z-10 max-h-[290px] overflow-y-auto custom-scrollbar pr-1">
                                <div className="grid grid-cols-3 gap-2 sm:gap-3 pt-1 pb-8">
                                    {badgeData.length > 0 ? badgeData.map((badge) => (
                                        <div key={badge.id_apresiasi} className="group relative flex flex-col items-center">
                                            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl flex items-center justify-center shadow-lg shadow-amber-500/10 transition-transform group-hover:scale-110 group-hover:rotate-3 cursor-pointer">
                                                <BadgeIcon name={badge.jenis_badge} className="w-12 h-12 sm:w-16 sm:h-16" />
                                            </div>
                                            <div className="mt-2 text-center opacity-0 group-hover:opacity-100 transition-opacity absolute -bottom-8 w-max max-w-[140px] truncate px-3 bg-slate-800 text-white text-[10px] font-bold py-1.5 rounded-lg z-20 pointer-events-none shadow-xl">
                                                {badge.jenis_badge}
                                                <div className="absolute left-1/2 -top-1 -translate-x-1/2 border-4 border-transparent border-b-slate-800"></div>
                                            </div>
                                        </div>
                                    )) : (
                                        <div className="col-span-3 text-center text-xs text-slate-400 italic py-4">Belum ada lencana yang diraih.</div>
                                    )}
                                    <div className="flex flex-col items-center justify-center">
                                        <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl border-2 border-dashed border-slate-700 bg-slate-800/50 flex items-center justify-center text-slate-600 text-xl font-black">?</div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </section>
            </div>
        </DashboardLayout>
    );
}