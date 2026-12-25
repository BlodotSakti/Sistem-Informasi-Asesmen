import React, { useState, useMemo, useRef, useEffect } from 'react';
import DashboardLayout from '../components/layout/DashboardLayout';
import StatCard from '../components/ui/StatCard';
import FilterSelect from '../components/ui/FilterSelect';
import FormSelect from '../components/ui/FormSelect';
import { apiFetch } from '../lib/api';
import { formatDateLabel } from '../lib/date';
import useGuruWorkspace from '../hooks/useGuruWorkspace';
import { guruNavigation } from './guru/guruNavigation';

const BADGE_OPTIONS = [
    { value: '', label: 'Tanpa lencana', icon: '—', description: 'Tidak memberikan lencana apresiasi' },
    { value: 'Bintang Sains', label: 'Bintang Sains', icon: '🌟', description: 'Apresiasi capaian akademik' },
    { value: 'Pemikir Kritis', label: 'Pemikir Kritis', icon: '💡', description: 'Keaktifan bertanya & bernalar' },
    { value: 'Teknolog Muda', label: 'Teknolog Muda', icon: '🚀', description: 'Inovasi & penguasaan STEM' },
    { value: 'Master Disiplin', label: 'Master Disiplin', icon: '⏱️', description: 'Ketepatan waktu & karakter' },
    { value: 'Pin Literasi', label: 'Pin Literasi', icon: '📖', description: 'Kemampuan literasi & bahasa' },
    { value: 'Seniman Budaya', label: 'Seniman Budaya', icon: '🎨', description: 'Kreativitas seni & budaya' },
    { value: 'Hati Emas', label: 'Hati Emas', icon: '❤️', description: 'Sikap spiritual & empati sosial' },
    { value: 'Atlet Tangguh', label: 'Atlet Tangguh', icon: '👟', description: 'Ketangguhan & kebugaran fisik' },
    { value: 'Pahlawan Sportivitas', label: 'Pahlawan Sportivitas', icon: '🏅', description: 'Kejujuran & sikap sportif' },
    { value: 'Katalis Tim', label: 'Katalis Tim', icon: '🙌', description: 'Kolaborasi & kerja sama tim' },
];

const ATTENDANCE_OPTIONS = [
    {
        value: 'hadir',
        label: 'Hadir',
        short: 'H',
        activeClass: 'border-emerald-500 bg-emerald-500 text-white shadow-xs',
        badgeClass: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
    },
    {
        value: 'izin',
        label: 'Izin',
        short: 'I',
        activeClass: 'border-sky-500 bg-sky-500 text-white shadow-xs',
        badgeClass: 'bg-sky-50 text-sky-700 ring-sky-600/20',
    },
    {
        value: 'sakit',
        label: 'Sakit',
        short: 'S',
        activeClass: 'border-amber-500 bg-amber-500 text-white shadow-xs',
        badgeClass: 'bg-amber-50 text-amber-700 ring-amber-600/20',
    },
    {
        value: 'alpa',
        label: 'Alpa',
        short: 'A',
        activeClass: 'border-rose-500 bg-rose-500 text-white shadow-xs',
        badgeClass: 'bg-rose-50 text-rose-700 ring-rose-600/20',
    },
];

export default function GuruBeritaAcaraPage({ session, onLogout }) {
    const { summary, workspace, loading, reloadWorkspace } = useGuruWorkspace(session);
    
    const [error, setError] = useState('');
    const [toast, setToast] = useState('');
    const [successPopup, setSuccessPopup] = useState(null);
    const [confirmSavePopup, setConfirmSavePopup] = useState(null);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const formRef = useRef(null);

    const [beritaForm, setBeritaForm] = useState({
        id_kelas: '',
        id_mapel: '',
        pertemuan_ke: 1,
        tanggal: '',
        materi_bahasan: '',
        evaluasi_kendala: '',
        catatan_kelas: '',
    });
    const [attendanceMap, setAttendanceMap] = useState({});
    const [studentNoteMap, setStudentNoteMap] = useState({});
    const [studentBadgeMap, setStudentBadgeMap] = useState({});
    const [customBadges, setCustomBadges] = useState([]);
    const [beritaSearch, setBeritaSearch] = useState('');
    const [editingBeritaId, setEditingBeritaId] = useState(null);
    const [beritaKelasFilter, setBeritaKelasFilter] = useState('');
    const [beritaMapelFilter, setBeritaMapelFilter] = useState('');
    const [beritaBulanFilter, setBeritaBulanFilter] = useState('');
    const [pageMap, setPageMap] = useState({});
    const [openBadgeSiswaId, setOpenBadgeSiswaId] = useState(null);

    const showToast = (message) => {
        setToast(message);
        window.setTimeout(() => setToast(''), 3200);
    };

    const showSuccessPopup = (title, message) => setSuccessPopup({ title, message });
    const closeSuccessPopup = () => setSuccessPopup(null);
    const closeConfirmSavePopup = () => {
        if (!isSubmitting) {
            setConfirmSavePopup(null);
        }
    };

    useEffect(() => {
        if (!confirmSavePopup) return;
        const handleKeyDown = (event) => {
            if (event.key === 'Escape' && !isSubmitting) {
                setConfirmSavePopup(null);
            }
        };
        document.addEventListener('keydown', handleKeyDown);
        return () => document.removeEventListener('keydown', handleKeyDown);
    }, [confirmSavePopup, isSubmitting]);

    const studentNameMap = useMemo(() => {
        const map = {};
        if (workspace?.students_by_class) {
            Object.values(workspace.students_by_class).forEach(students => {
                students.forEach(student => {
                    map[student.id_siswa] = student.nama_lengkap;
                });
            });
        }
        return map;
    }, [workspace?.students_by_class]);

    const beritaMapelFilterOptions = useMemo(() => {
        const map = new Map();
        (workspace.berita_acara || []).forEach((item) => {
            const label = item.mata_pelajaran?.nama_lengkap || item.mata_pelajaran?.nama_mapel;
            if (item.id_mapel && label) map.set(String(item.id_mapel), label);
        });
        (workspace.mapel_options || []).forEach((m) => {
            const label = m.nama_lengkap || m.nama_mapel;
            if (m.id_mapel && label && !map.has(String(m.id_mapel))) map.set(String(m.id_mapel), label);
        });
        return [
            { value: '', label: 'Semua Mata Pelajaran' },
            ...Array.from(map.entries())
                .sort((a, b) => a[1].localeCompare(b[1], 'id'))
                .map(([value, label]) => ({ value, label })),
        ];
    }, [workspace.berita_acara, workspace.mapel_options]);

    const beritaBulanFilterOptions = useMemo(() => {
        const monthMap = new Map();
        const formatter = new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' });
        (workspace.berita_acara || []).forEach((item) => {
            if (!item.tanggal) return;
            const raw = String(item.tanggal).slice(0, 7); // YYYY-MM
            if (/^\d{4}-\d{2}$/.test(raw) && !monthMap.has(raw)) {
                const [y, m] = raw.split('-').map(Number);
                const d = new Date(y, m - 1, 1);
                monthMap.set(raw, Number.isNaN(d.getTime()) ? raw : formatter.format(d));
            }
        });
        return [
            { value: '', label: 'Semua Bulan' },
            ...Array.from(monthMap.entries())
                .sort((a, b) => b[0].localeCompare(a[0]))
                .map(([value, label]) => ({ value, label })),
        ];
    }, [workspace.berita_acara]);

    const beritaRows = useMemo(() => {
        const search = beritaSearch.trim().toLowerCase();

        const filtered = (workspace.berita_acara || []).filter((item) => {
            if (beritaKelasFilter && String(item.id_kelas) !== String(beritaKelasFilter)) {
                return false;
            }
            if (beritaMapelFilter && String(item.id_mapel) !== String(beritaMapelFilter)) {
                return false;
            }
            if (beritaBulanFilter && String(item.tanggal || '').slice(0, 7) !== beritaBulanFilter) {
                return false;
            }
            if (!search) {
                return true;
            }

            const noteAndBadgeText = (item.kehadiran_siswa || [])
                .map((row) => [row.catatan_pribadi, row.jenis_badge].filter(Boolean).join(' '))
                .join(' ');

            return [
                item.kelas?.nama_kelas,
                item.mata_pelajaran?.nama_lengkap,
                item.mata_pelajaran?.nama_mapel,
                item.materi_bahasan,
                item.evaluasi_kendala,
                item.catatan_kelas,
                formatDateLabel(item.tanggal),
                noteAndBadgeText,
            ]
                .filter(Boolean)
                .some((value) => String(value).toLowerCase().includes(search));
        });

        return filtered;
    }, [beritaSearch, beritaKelasFilter, beritaMapelFilter, beritaBulanFilter, workspace.berita_acara]);

    const hasActiveBeritaFilters = Boolean(
        beritaSearch.trim() !== '' ||
        beritaKelasFilter !== '' ||
        beritaMapelFilter !== '' ||
        beritaBulanFilter !== ''
    );

    const resetBeritaFilters = () => {
        setBeritaSearch('');
        setBeritaKelasFilter('');
        setBeritaMapelFilter('');
        setBeritaBulanFilter('');
    };

    const groupedBeritaRows = useMemo(() => {
        const groups = {};
        beritaRows.forEach((item) => {
            const classId = item.id_kelas;
            const className = item.kelas?.nama_kelas || 'Lainnya';
            if (!groups[classId]) {
                groups[classId] = {
                    id: classId,
                    name: className,
                    items: [],
                };
            }
            groups[classId].items.push(item);
        });
        return Object.values(groups).sort((a, b) => a.name.localeCompare(b.name));
    }, [beritaRows]);

    const mapelBySelectedClass = useMemo(
        () =>
            (workspace.teaching_assignments || [])
                .filter((item) => Number(item.id_kelas) === Number(beritaForm.id_kelas))
                .map((item) => ({
                    id_mapel: item.id_mapel,
                    nama_mapel: item.mata_pelajaran?.nama_mapel || item.nama_mapel,
                })),
        [beritaForm.id_kelas, workspace.teaching_assignments],
    );

    const siswaBySelectedClass = workspace.students_by_class?.[beritaForm.id_kelas] || [];

    const kelasSelectOptions = useMemo(
        () =>
            (workspace.kelas_options || []).map((item) => ({
                value: String(item.id_kelas),
                label: item.nama_kelas,
                description: item.tahun_ajaran ? item.tahun_ajaran.replace('Semester ', '') : undefined,
                icon: '🏫',
            })),
        [workspace.kelas_options]
    );

    const mapelSelectOptions = useMemo(
        () =>
            mapelBySelectedClass.map((item) => ({
                value: String(item.id_mapel),
                label: item.nama_lengkap || item.nama_mapel,
                icon: '📚',
            })),
        [mapelBySelectedClass]
    );

    const liveAttendanceCounts = useMemo(() => {
        const counts = { hadir: 0, izin: 0, sakit: 0, alpa: 0 };
        siswaBySelectedClass.forEach((item) => {
            const status = attendanceMap[item.id_siswa] || 'hadir';
            if (counts[status] !== undefined) counts[status] += 1;
        });
        return counts;
    }, [siswaBySelectedClass, attendanceMap]);

    const allBadgeOptions = useMemo(() => {
        const seen = new Set(
            BADGE_OPTIONS.map((opt) => String(opt.value || '').trim().toLowerCase())
        );
        const discovered = [];

        const collect = (rawName) => {
            const cleaned = String(rawName || '').trim().replace(/\s+/g, ' ');
            if (!cleaned) return;
            const key = cleaned.toLowerCase();
            if (seen.has(key)) return;
            seen.add(key);
            discovered.push(cleaned);
        };

        // 1. Lencana baru yang dibuat guru pada sesi form ini
        customBadges.forEach(collect);

        // 2. Lencana yang sedang terpilih pada form saat ini (termasuk saat Edit BAP)
        Object.values(studentBadgeMap).forEach(collect);

        // 3. Riwayat otomatis dari Berita Acara yang pernah disimpan guru
        (workspace.berita_acara || []).forEach((bap) => {
            (bap.kehadiran_siswa || []).forEach((row) => {
                collect(row.jenis_badge);
            });
        });

        const customOptions = discovered.map((name) => ({
            value: name,
            label: name,
            icon: '✨',
            description: 'Lencana kustom buatan guru',
            rightTag: 'Kustom',
            rightTagClass: 'border-violet-200 bg-violet-50 text-violet-700',
        }));

        return [
            BADGE_OPTIONS[0],
            ...customOptions,
            ...BADGE_OPTIONS.slice(1),
        ];
    }, [customBadges, studentBadgeMap, workspace.berita_acara]);

    const handleCreateCustomBadge = (newBadgeName) => {
        const cleaned = String(newBadgeName || '').trim().replace(/\s+/g, ' ');
        if (!cleaned) return;
        setCustomBadges((prev) =>
            prev.some((existing) => existing.toLowerCase() === cleaned.toLowerCase())
                ? prev
                : [cleaned, ...prev]
        );
    };

    const attendanceSummary = (items) => {
        const grouped = { hadir: 0, izin: 0, sakit: 0, alpa: 0 };
        (items || []).forEach((row) => {
            if (grouped[row.status_kehadiran] !== undefined) {
                grouped[row.status_kehadiran] += 1;
            }
        });
        return (
            <div className="flex flex-wrap gap-1.5">
                <span title="Hadir" className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-600/20 shadow-sm">
                    H : {grouped.hadir}
                </span>
                <span title="Izin" className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2 py-1 text-xs font-semibold text-blue-700 ring-1 ring-inset ring-blue-700/10 shadow-sm">
                    I : {grouped.izin}
                </span>
                <span title="Sakit" className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-700 ring-1 ring-inset ring-amber-600/20 shadow-sm">
                    S : {grouped.sakit}
                </span>
                <span title="Alpa" className="inline-flex items-center gap-1 rounded-md bg-rose-50 px-2 py-1 text-xs font-semibold text-rose-700 ring-1 ring-inset ring-rose-600/10 shadow-sm">
                    A : {grouped.alpa}
                </span>
            </div>
        );
    };

    const optionalSummary = (items) => {
        const grouped = { catatan: 0, badge: 0 };
        (items || []).forEach((row) => {
            if (String(row.catatan_pribadi || '').trim()) {
                grouped.catatan += 1;
            }
            if (String(row.jenis_badge || '').trim()) {
                grouped.badge += 1;
            }
        });
        
        if (grouped.catatan === 0 && grouped.badge === 0) return null;

        return (
            <div className="flex flex-wrap gap-1.5 mt-2">
                {grouped.catatan > 0 && (
                    <span title="Total Catatan" className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-semibold text-slate-600">
                        <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
                        {grouped.catatan} Catatan
                    </span>
                )}
                {grouped.badge > 0 && (
                    <span title="Total Badge" className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-semibold text-slate-600">
                        <svg className="h-3 w-3 text-amber-500" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M10 2a1 1 0 011 1v1.323l3.954 1.582 1.599-.8a1 1 0 01.894 1.79l-1.233.616 1.738 5.42a1 1 0 01-.286 1.051l-3.111 2.924V18a1 1 0 01-2 0v-1.92L10 17.5l-2.555-1.42V18a1 1 0 01-2 0v-1.076l-3.111-2.924a1 1 0 01-.286-1.051l1.738-5.42-1.233-.617a1 1 0 01.894-1.788l1.599.799L9 4.323V3a1 1 0 011-1zm-5.165 9.113l7.98 2.98.547-1.706-7.98-2.98-.547 1.706zm4.184-2.868l-3.528 1.319.349-1.089 3.528-1.319-.349 1.089z" clipRule="evenodd" /></svg>
                        {grouped.badge} Badge
                    </span>
                )}
            </div>
        );
    };

    const resetBeritaForm = () => {
        setEditingBeritaId(null);
        setBeritaForm((current) => ({
            ...current,
            pertemuan_ke: 1,
            tanggal: '',
            materi_bahasan: '',
            evaluasi_kendala: '',
            catatan_kelas: '',
        }));
        setAttendanceMap({});
        setStudentNoteMap({});
        setStudentBadgeMap({});
    };

    const openEditBeritaAcara = (item) => {
        setEditingBeritaId(item.id_berita_acara);
        setBeritaForm({
            id_kelas: String(item.id_kelas || ''),
            id_mapel: String(item.id_mapel || ''),
            pertemuan_ke: item.pertemuan_ke || 1,
            tanggal: item.tanggal_raw || '',
            materi_bahasan: item.materi_bahasan || '',
            evaluasi_kendala: item.evaluasi_kendala || '',
            catatan_kelas: item.catatan_kelas || '',
        });

        const attendanceRows = item.kehadiran_siswa || [];
        const emptyStudentMap = (workspace.students_by_class?.[item.id_kelas] || []).reduce((accumulator, student) => {
            accumulator[student.id_siswa] = '';
            return accumulator;
        }, {});

        setAttendanceMap(attendanceRows.reduce((accumulator, row) => {
            accumulator[row.id_siswa] = row.status_kehadiran || 'hadir';
            return accumulator;
        }, {}));

        setStudentNoteMap(attendanceRows.reduce((accumulator, row) => {
            accumulator[row.id_siswa] = row.catatan_pribadi || '';
            return accumulator;
        }, { ...emptyStudentMap }));

        setStudentBadgeMap(attendanceRows.reduce((accumulator, row) => {
            accumulator[row.id_siswa] = row.jenis_badge || '';
            return accumulator;
        }, { ...emptyStudentMap }));

        setError('');
        // Smooth scroll ke arah form
        setTimeout(() => {
            formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 50);
    };

    const submitBeritaAcara = (event) => {
        event.preventDefault();
        setError('');

        if (!beritaForm.id_kelas || !beritaForm.id_mapel) {
            setError('Kelas dan mata pelajaran wajib dipilih terlebih dahulu.');
            return;
        }

        const attendancePayload = siswaBySelectedClass.map((item) => ({
            id_siswa: item.id_siswa,
            status_kehadiran: attendanceMap[item.id_siswa] || 'hadir',
            catatan_pribadi: studentNoteMap[item.id_siswa]?.trim() || null,
            jenis_badge: studentBadgeMap[item.id_siswa]?.trim() || null,
        }));

        if (attendancePayload.length === 0) {
            setError('Kelas belum memiliki siswa aktif untuk dicatat kehadiran.');
            return;
        }

        const isEditing = editingBeritaId !== null;
        const selectedKelasObj = (workspace.kelas_options || []).find(
            (item) => String(item.id_kelas) === String(beritaForm.id_kelas)
        );
        const selectedMapelObj = mapelBySelectedClass.find(
            (item) => String(item.id_mapel) === String(beritaForm.id_mapel)
        );

        const attendanceCounts = { hadir: 0, izin: 0, sakit: 0, alpa: 0 };
        let noteCount = 0;
        let badgeCount = 0;
        attendancePayload.forEach((row) => {
            if (attendanceCounts[row.status_kehadiran] !== undefined) {
                attendanceCounts[row.status_kehadiran] += 1;
            }
            if (row.catatan_pribadi) noteCount += 1;
            if (row.jenis_badge) badgeCount += 1;
        });

        setConfirmSavePopup({
            isEditing,
            endpoint: isEditing ? `/api/guru/berita-acara/${editingBeritaId}` : '/api/guru/berita-acara',
            method: isEditing ? 'PATCH' : 'POST',
            payload: {
                id_kelas: Number(beritaForm.id_kelas),
                id_mapel: Number(beritaForm.id_mapel),
                pertemuan_ke: Number(beritaForm.pertemuan_ke),
                tanggal: beritaForm.tanggal,
                materi_bahasan: beritaForm.materi_bahasan,
                evaluasi_kendala: beritaForm.evaluasi_kendala,
                catatan_kelas: beritaForm.catatan_kelas,
                kehadiran_siswa: attendancePayload,
            },
            summary: {
                kelasName: selectedKelasObj?.nama_kelas || '-',
                mapelName: selectedMapelObj?.nama_lengkap || selectedMapelObj?.nama_mapel || '-',
                pertemuanKe: Number(beritaForm.pertemuan_ke),
                tanggalLabel: beritaForm.tanggal ? formatDateLabel(beritaForm.tanggal) : '-',
                materiBahasan: beritaForm.materi_bahasan,
                attendanceCounts,
                noteCount,
                badgeCount,
                totalSiswa: attendancePayload.length,
            },
        });
    };

    const confirmSubmitBeritaAcara = async () => {
        if (!confirmSavePopup || isSubmitting) return;
        const { isEditing, endpoint, method, payload } = confirmSavePopup;
        try {
            setIsSubmitting(true);
            setError('');
            const responseMessage = isEditing ? 'Berita acara berhasil diperbarui.' : 'Berita acara berhasil disimpan.';

            await apiFetch(endpoint, session, {
                method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            });

            setConfirmSavePopup(null);
            showToast(responseMessage);
            showSuccessPopup(isEditing ? 'BAP berhasil diubah' : 'BAP berhasil dibuat', responseMessage);
            resetBeritaForm();

            await reloadWorkspace();
        } catch (exception) {
            setConfirmSavePopup(null);
            setError(exception.message || 'Gagal menyimpan berita acara.');
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <DashboardLayout
            navigation={guruNavigation}
            user={session?.user}
            profileHref="/guru/profil"
            onLogout={onLogout}
            title="Berita Acara"
            subtitle="Presensi & Evaluasi Kelas"
        >
            <div className="mx-auto max-w-7xl space-y-6">
                <section className="flex flex-col gap-6">
                    <div className="rounded-2xl sm:rounded-[2.5rem] border border-[#8A2332]/30 bg-gradient-to-br from-[#8A2332] via-primary to-secondary p-4 sm:p-8 sm:p-12 text-white shadow-xl relative overflow-hidden">
                        <div className="absolute top-0 right-0 p-8 opacity-10">
                            <svg xmlns="http://www.w3.org/2000/svg" className="h-48 w-48" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
                            </svg>
                        </div>
                        <div className="relative z-10 flex flex-col xl:flex-row justify-between items-start xl:items-center gap-8">
                            <div className="flex-1">
                                <p className="text-xs font-bold uppercase tracking-[0.4em] text-accent">Berita Acara Digital</p>
                                <h3 className="mt-3 text-2xl sm:text-3xl font-extrabold tracking-tight text-[#EEDCC8]">Presensi & Evaluasi Kelas</h3>
                                <p className="mt-2 max-w-xl text-base text-accent">Kelola data pertemuan, kehadiran, dan berikan apresiasi kepada siswa secara langsung.</p>
                            </div>
                            
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 w-full xl:w-[50%]">
                                <StatCard 
                                    label="Total Kelas" 
                                    value={loading ? '...' : (workspace?.kelas_options || []).length} 
                                    description="Kelas yang diampu" 
                                    tone="slate" 
                                    className="!bg-[#EEDCC8] !border-transparent h-full" 
                                    icon={<svg className="h-5 w-5 sm:h-6 sm:w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" /></svg>}
                                />
                                <StatCard 
                                    label="Total BAP" 
                                    value={loading ? '...' : (workspace?.berita_acara || []).length} 
                                    description="Semua Berita Acara" 
                                    tone="blue" 
                                    className="!bg-[#EEDCC8] !border-transparent h-full" 
                                    icon={<svg className="h-5 w-5 sm:h-6 sm:w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" /></svg>}
                                />
                               
                            </div>
                        </div>
                    </div>
                </section>

                <form ref={formRef} onSubmit={submitBeritaAcara} className="rounded-2xl sm:rounded-3xl border border-border bg-white p-4 sm:p-6 shadow-sm overflow-visible scroll-mt-24">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-4">
                        <div className="min-w-0">
                            <h3 className="text-lg sm:text-xl font-semibold text-slate-900">
                                {editingBeritaId ? 'Ubah Presensi dan Evaluasi Pertemuan Kelas' : 'Input Presensi dan Evaluasi (BAP)'}
                            </h3>
                            <p className="mt-1 text-xs sm:text-sm text-slate-500">
                                {editingBeritaId ? 'Mode edit aktif. Simpan perubahan untuk memperbarui BAP yang sudah ada.' : 'Isi data pertemuan, lalu tambahkan penguatan siswa jika diperlukan.'}
                            </p>
                        </div>
                        {editingBeritaId && (
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800 ring-1 ring-inset ring-amber-600/20">
                                ✏️ Mode Edit BAP
                            </span>
                        )}
                    </div>
                    
                    {error && (
                        <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm font-medium text-rose-700">
                            {error}
                        </div>
                    )}

                    <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
                        <FormSelect
                            label="Kelas"
                            required
                            value={beritaForm.id_kelas}
                            onChange={(classId) => {
                                const firstMapel = (workspace.teaching_assignments || []).find((item) => Number(item.id_kelas) === Number(classId));
                                setBeritaForm((current) => ({
                                    ...current,
                                    id_kelas: classId,
                                    id_mapel: firstMapel?.id_mapel ? String(firstMapel.id_mapel) : '',
                                }));
                            }}
                            options={kelasSelectOptions}
                            placeholder="Pilih kelas..."
                            searchPlaceholder="Cari nama kelas..."
                            emptyMessage="Kelas tidak ditemukan."
                        />

                        <FormSelect
                            label="Mata Pelajaran"
                            required
                            disabled={!beritaForm.id_kelas}
                            value={beritaForm.id_mapel}
                            onChange={(nextMapel) => setBeritaForm((current) => ({ ...current, id_mapel: nextMapel }))}
                            options={mapelSelectOptions}
                            placeholder={beritaForm.id_kelas ? 'Pilih mata pelajaran...' : 'Pilih kelas terlebih dahulu...'}
                            searchPlaceholder="Cari mata pelajaran..."
                            emptyMessage="Tidak ada mata pelajaran pada kelas ini."
                        />

                        <label className="min-w-0 space-y-2 text-sm font-medium text-slate-700 block">
                            <span>Pertemuan Ke</span>
                            <input
                                required
                                type="number"
                                min="1"
                                value={beritaForm.pertemuan_ke}
                                onChange={(event) => setBeritaForm((current) => ({ ...current, pertemuan_ke: event.target.value }))}
                                className="w-full min-w-0 rounded-2xl border border-slate-300 bg-white px-4 py-3 text-sm outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10"
                            />
                        </label>

                        <label className="min-w-0 space-y-2 text-sm font-medium text-slate-700 block">
                            <span>Tanggal</span>
                            <input
                                required
                                type="date"
                                value={beritaForm.tanggal}
                                onChange={(event) => setBeritaForm((current) => ({ ...current, tanggal: event.target.value }))}
                                className="w-full min-w-0 max-w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-sm outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10"
                            />
                        </label>

                        <label className="min-w-0 space-y-2 text-sm font-medium text-slate-700 md:col-span-2 block">
                            <span>Topik/Materi yang Dibahas</span>
                            <input
                                required
                                value={beritaForm.materi_bahasan}
                                onChange={(event) => setBeritaForm((current) => ({ ...current, materi_bahasan: event.target.value }))}
                                className="w-full min-w-0 rounded-2xl border border-slate-300 bg-white px-4 py-3 text-sm outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10"
                                placeholder="Contoh: Latihan HOTS Aljabar"
                            />
                        </label>

                        <label className="min-w-0 space-y-2 text-sm font-medium text-slate-700 md:col-span-2 block">
                            <span>Evaluasi/Kendala Pertemuan</span>
                            <textarea
                                required
                                rows="3"
                                value={beritaForm.evaluasi_kendala}
                                onChange={(event) => setBeritaForm((current) => ({ ...current, evaluasi_kendala: event.target.value }))}
                                className="w-full min-w-0 rounded-2xl border border-slate-300 bg-white px-4 py-3 text-sm outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10"
                                placeholder="Tulis evaluasi pembelajaran atau kendala yang ditemui"
                            />
                        </label>

                        <label className="min-w-0 space-y-2 text-sm font-medium text-slate-700 md:col-span-2 block">
                            <span>Catatan Kelas</span>
                            <textarea
                                required
                                rows="3"
                                value={beritaForm.catatan_kelas}
                                onChange={(event) => setBeritaForm((current) => ({ ...current, catatan_kelas: event.target.value }))}
                                className="w-full min-w-0 rounded-2xl border border-slate-300 bg-white px-4 py-3 text-sm outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10"
                                placeholder="Catatan tambahan untuk pertemuan ini"
                            />
                        </label>
                    </div>

                    <div className="mt-6 rounded-2xl border border-border bg-slate-50/80 p-3.5 sm:p-5">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="min-w-0">
                                <p className="text-sm sm:text-base font-semibold text-slate-900">Presensi Siswa</p>
                                <p className="mt-0.5 text-xs sm:text-sm text-slate-500">
                                    Semua siswa aktif di kelas harus memiliki status kehadiran. Catatan pribadi dan lencana apresiasi bersifat opsional (bisa pilih atau ketik lencana baru).
                                </p>
                            </div>
                            {siswaBySelectedClass.length > 0 && (
                                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                    <span className="inline-flex items-center rounded-lg bg-emerald-50 px-2 py-1 text-xs font-bold text-emerald-700 ring-1 ring-inset ring-emerald-600/20">H: {liveAttendanceCounts.hadir}</span>
                                    <span className="inline-flex items-center rounded-lg bg-sky-50 px-2 py-1 text-xs font-bold text-sky-700 ring-1 ring-inset ring-sky-600/20">I: {liveAttendanceCounts.izin}</span>
                                    <span className="inline-flex items-center rounded-lg bg-amber-50 px-2 py-1 text-xs font-bold text-amber-700 ring-1 ring-inset ring-amber-600/20">S: {liveAttendanceCounts.sakit}</span>
                                    <span className="inline-flex items-center rounded-lg bg-rose-50 px-2 py-1 text-xs font-bold text-rose-700 ring-1 ring-inset ring-rose-600/20">A: {liveAttendanceCounts.alpa}</span>
                                    {liveAttendanceCounts.hadir < siswaBySelectedClass.length && (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                const allPresent = {};
                                                siswaBySelectedClass.forEach((s) => {
                                                    allPresent[s.id_siswa] = 'hadir';
                                                });
                                                setAttendanceMap(allPresent);
                                            }}
                                            className="ml-1 rounded-lg border border-emerald-200 bg-white px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 transition"
                                        >
                                            ✓ Semua Hadir
                                        </button>
                                    )}
                                </div>
                            )}
                        </div>

                        <div className="mt-4 grid grid-cols-1 gap-3.5 xl:grid-cols-2">
                            {siswaBySelectedClass.map((item, idx) => {
                                const currentStatus = attendanceMap[item.id_siswa] || 'hadir';
                                const currentStatusObj = ATTENDANCE_OPTIONS.find((opt) => opt.value === currentStatus) || ATTENDANCE_OPTIONS[0];
                                const isBadgeOpen = openBadgeSiswaId === item.id_siswa;

                                return (
                                    <div
                                        key={item.id_siswa}
                                        className={`relative space-y-3 rounded-2xl border border-slate-200/90 bg-white p-3.5 sm:p-4 text-sm font-medium text-slate-700 shadow-2xs transition ${
                                            isBadgeOpen ? 'z-30' : 'z-0'
                                        }`}
                                    >
                                        <div className="flex items-start justify-between gap-2.5">
                                            <div className="flex items-start gap-2.5 min-w-0">
                                                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-[11px] font-bold text-slate-500 mt-0.5">
                                                    {idx + 1}
                                                </span>
                                                <div className="min-w-0">
                                                    <p className="font-semibold text-slate-900 leading-snug break-words">{item.nama_lengkap}</p>
                                                    {item.nisn && <p className="text-[11px] font-normal text-slate-400">NISN: {item.nisn}</p>}
                                                </div>
                                            </div>
                                            <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ring-inset ${currentStatusObj.badgeClass}`}>
                                                {currentStatusObj.label}
                                            </span>
                                        </div>

                                        <div role="radiogroup" aria-label={`Status kehadiran ${item.nama_lengkap}`} className="grid grid-cols-4 gap-1.5">
                                            {ATTENDANCE_OPTIONS.map((option) => {
                                                const isSelected = currentStatus === option.value;
                                                return (
                                                    <button
                                                        key={option.value}
                                                        type="button"
                                                        role="radio"
                                                        aria-checked={isSelected}
                                                        onClick={() => setAttendanceMap((current) => ({ ...current, [item.id_siswa]: option.value }))}
                                                        className={`rounded-xl border px-2 py-2 text-xs font-semibold transition-all cursor-pointer ${
                                                            isSelected
                                                                ? option.activeClass
                                                                : 'border-slate-200 bg-slate-50/70 text-slate-600 hover:border-slate-300 hover:bg-slate-100'
                                                        }`}
                                                    >
                                                        {option.label}
                                                    </button>
                                                );
                                            })}
                                        </div>

                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                                            <label className="min-w-0 space-y-1.5 text-xs font-semibold text-slate-600 block">
                                                <span>Catatan Pribadi (Opsional)</span>
                                                <textarea
                                                    rows="2"
                                                    value={studentNoteMap[item.id_siswa] || ''}
                                                    onChange={(event) => setStudentNoteMap((current) => ({ ...current, [item.id_siswa]: event.target.value }))}
                                                    className="w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm font-normal text-slate-700 outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15"
                                                    placeholder="Tambahkan penguatan singkat..."
                                                />
                                            </label>
                                            <div className="min-w-0">
                                                <FormSelect
                                                    label="Lencana Apresiasi (Opsional)"
                                                    size="sm"
                                                    searchable
                                                    creatable
                                                    maxCreateLength={60}
                                                    value={studentBadgeMap[item.id_siswa] || ''}
                                                    onChange={(nextBadge) => setStudentBadgeMap((current) => ({ ...current, [item.id_siswa]: nextBadge }))}
                                                    onCreateOption={handleCreateCustomBadge}
                                                    options={allBadgeOptions}
                                                    placeholder="Tanpa lencana"
                                                    searchPlaceholder="Cari atau buat lencana baru..."
                                                    createLabel={(val) => `Gunakan lencana "${val}"`}
                                                    createHint="Lencana baru akan otomatis tersimpan di riwayat Anda"
                                                    onOpenChange={(isOpen) => setOpenBadgeSiswaId(isOpen ? item.id_siswa : (prev) => (prev === item.id_siswa ? null : prev))}
                                                />
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                            {siswaBySelectedClass.length === 0 ? (
                                <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-4 py-6 text-center text-sm text-slate-500 xl:col-span-2">
                                    {beritaForm.id_kelas
                                        ? 'Belum ada siswa aktif pada kelas ini.'
                                        : 'Pilih kelas terlebih dahulu untuk menampilkan daftar presensi siswa.'}
                                </div>
                            ) : null}
                        </div>
                    </div>

                    <div className="mt-5 flex flex-col-reverse sm:flex-row sm:flex-wrap gap-2.5 sm:gap-3">
                        {editingBeritaId ? (
                            <button type="button" onClick={resetBeritaForm} className="w-full sm:w-auto rounded-full border border-slate-300 px-5 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50">
                                Batal Edit
                            </button>
                        ) : null}
                        <button type="submit" className="w-full sm:w-auto rounded-full bg-primary px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-primary/85">
                            {editingBeritaId ? 'Simpan Perubahan' : 'Simpan Berita Acara'}
                        </button>
                    </div>
                </form>

                <div className="overflow-visible rounded-2xl sm:rounded-3xl border border-border bg-white">
                    <div className="border-b border-border px-4 py-4 sm:px-5 flex flex-wrap items-center justify-between gap-2">
                        <div>
                            <h4 className="text-lg font-semibold text-slate-900">Data Berita Acara</h4>
                            <p className="text-xs sm:text-sm text-slate-500">Presensi harian dan evaluasi kelas yang sudah tersimpan.</p>
                        </div>
                        <div className="flex items-center gap-2">
                            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700" data-testid="berita-filter-count">
                                {loading ? 'Memuat...' : `${beritaRows.length} data`}
                            </span>
                            {hasActiveBeritaFilters && (
                                <button
                                    type="button"
                                    onClick={resetBeritaFilters}
                                    data-testid="btn-reset-berita-filters"
                                    className="rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 cursor-pointer"
                                >
                                    ✕ Reset Filter
                                </button>
                            )}
                        </div>
                    </div>
                    <div className="border-b border-border px-4 py-4 sm:px-5">
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12 lg:items-end">
                            <label className="min-w-0 space-y-1.5 text-sm font-medium text-slate-700 block sm:col-span-2 lg:col-span-5">
                                <span>Cari berita acara</span>
                                <input
                                    value={beritaSearch}
                                    onChange={(event) => setBeritaSearch(event.target.value)}
                                    className="w-full min-w-0 rounded-2xl border border-slate-300 bg-white px-4 py-2.5 text-sm outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10"
                                    placeholder="Kelas, mapel, topik, evaluasi, atau tanggal"
                                />
                            </label>
                            <div className="flex flex-col gap-1.5 lg:col-span-2">
                                <span className="text-sm font-medium text-slate-700">Filter Kelas</span>
                                <FilterSelect
                                    value={beritaKelasFilter}
                                    onChange={setBeritaKelasFilter}
                                    options={[
                                        { value: '', label: 'Semua Kelas' },
                                        ...(workspace.kelas_options || []).map((item) => ({
                                            value: String(item.id_kelas),
                                            label: item.nama_kelas,
                                        }))
                                    ]}
                                    placeholder="Semua Kelas"
                                    icon="🏫"
                                    align="left"
                                    className="w-full"
                                    accentClass="bg-primary border-primary text-white shadow-md shadow-blue-900"
                                    dropdownAccentClass="bg-primary border-primary text-white shadow-md shadow-blue-900"
                                />
                            </div>
                            <div className="flex flex-col gap-1.5 lg:col-span-3">
                                <span className="text-sm font-medium text-slate-700">Mata Pelajaran</span>
                                <FilterSelect
                                    value={beritaMapelFilter}
                                    onChange={setBeritaMapelFilter}
                                    options={beritaMapelFilterOptions}
                                    placeholder="Semua Mata Pelajaran"
                                    icon="📚"
                                    align="left"
                                    className="w-full"
                                />
                            </div>
                            <div className="flex flex-col gap-1.5 sm:col-span-2 lg:col-span-2">
                                <span className="text-sm font-medium text-slate-700">Bulan</span>
                                <FilterSelect
                                    value={beritaBulanFilter}
                                    onChange={setBeritaBulanFilter}
                                    options={beritaBulanFilterOptions}
                                    placeholder="Semua Bulan"
                                    icon="🗓️"
                                    align="right"
                                    className="w-full"
                                />
                            </div>
                        </div>
                    </div>
                    <div className="p-4 sm:p-5 bg-slate-50/30 rounded-b-2xl sm:rounded-b-3xl">
                        {groupedBeritaRows.length > 0 ? groupedBeritaRows.map((group) => {
                            const itemsPerPage = 15;
                            const currentPage = pageMap[group.id] || 1;
                            const totalPages = Math.ceil(group.items.length / itemsPerPage);
                            const currentItems = group.items.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);
                            
                            return (
                            <details key={group.id} open className="group mb-5 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm last:mb-0">
                                <summary className="flex cursor-pointer items-center justify-between border-b border-slate-200 bg-slate-50/80 px-5 py-4 list-none transition hover:bg-slate-100 [&::-webkit-details-marker]:hidden">
                                    <div className="flex items-center gap-4">
                                        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white text-slate-400 shadow-sm border border-slate-200 group-open:bg-primary group-open:text-white group-open:border-primary transition-colors">
                                            <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" /></svg>
                                        </div>
                                        <div>
                                            <h5 className="text-base font-bold text-slate-800">Kelas {group.name}</h5>
                                            <p className="mt-0.5 flex items-center gap-1.5 text-xs font-medium text-slate-500">
                                                <span className="flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-slate-200 px-1.5 text-[10px] text-slate-600">{group.items.length}</span>
                                                Berita Acara
                                            </p>
                                        </div>
                                    </div>
                                    <div className="text-slate-400 transition-transform group-open:-rotate-180">
                                        <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" /></svg>
                                    </div>
                                </summary>
                                <p className="px-4 pt-3 pb-1 sm:px-5 text-[11px] sm:text-xs text-slate-500 italic flex items-center lg:hidden">
                                    <svg className="w-3 h-3 mr-1 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4"></path></svg>
                                    Geser tabel ke kanan/kiri untuk melihat detail selengkapnya
                                </p>
                                <div className="overflow-x-auto">
                                    <table className="min-w-full divide-y divide-slate-100 text-left text-sm">
                                        <thead className="bg-white text-[11px] uppercase tracking-[0.2em] text-slate-400">
                                            <tr>
                                                <th className="px-5 py-4 font-semibold">No</th>
                                                <th className="px-5 py-4 font-semibold">Tanggal</th>
                                                <th className="px-5 py-4 font-semibold">Mapel</th>
                                                <th className="px-5 py-4 font-semibold">Pertemuan</th>
                                                <th className="px-5 py-4 font-semibold">Topik</th>
                                                <th className="px-5 py-4 font-semibold">Rekap Presensi</th>
                                                <th className="px-5 py-4 font-semibold min-w-[240px]">Catatan / Badge</th>
                                                <th className="px-5 py-4 font-semibold">Aksi</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-50 bg-white">
                                            {currentItems.map((item, index) => (
                                                <tr key={item.id_berita_acara} className="align-top transition-colors hover:bg-slate-50/80">
                                                    <td className="px-5 py-4 font-semibold text-slate-400">{(currentPage - 1) * itemsPerPage + index + 1}</td>
                                                    <td className="px-5 py-4 text-slate-600 whitespace-nowrap">{formatDateLabel(item.tanggal)}</td>
                                                    <td className="px-5 py-4 text-slate-600">{item.mata_pelajaran?.nama_lengkap || item.mata_pelajaran?.nama_mapel || '-'}</td>
                                                    <td className="px-5 py-4 text-slate-600 whitespace-nowrap">Pertemuan ke-{item.pertemuan_ke}</td>
                                                    <td className="px-5 py-4 text-slate-600 max-w-[200px] truncate" title={item.materi_bahasan}>{item.materi_bahasan}</td>
                                                    <td className="px-5 py-4 text-slate-600">
                                                        <div className="font-medium text-slate-900">{attendanceSummary(item.kehadiran_siswa)}</div>
                                                        <div className="mt-1 text-xs text-slate-500">{optionalSummary(item.kehadiran_siswa)}</div>
                                                    </td>
                                                    <td className="px-5 py-4 text-slate-600">
                                                        {(item.kehadiran_siswa || []).some((row) => String(row.catatan_pribadi || '').trim() || String(row.jenis_badge || '').trim()) ? (
                                                            <div className="space-y-2">
                                                                {(item.kehadiran_siswa || []).filter((row) => String(row.catatan_pribadi || '').trim() || String(row.jenis_badge || '').trim()).map((row) => (
                                                                    <div key={`${item.id_berita_acara}-${row.id_siswa}`} className="rounded-xl bg-slate-50 border border-slate-100 px-3 py-2 text-xs text-slate-600">
                                                                        <p className="font-semibold text-slate-900">{studentNameMap[row.id_siswa] || `Siswa ${row.id_siswa}`}</p>
                                                                        {row.catatan_pribadi ? <p className="mt-1 text-slate-500">{row.catatan_pribadi}</p> : null}
                                                                        {row.jenis_badge ? (
                                                                            <p className="mt-1.5 inline-flex max-w-full items-center gap-1 break-words font-medium text-amber-600 bg-amber-50 px-2 py-0.5 rounded-full ring-1 ring-amber-500/20">
                                                                                <svg className="h-3 w-3 shrink-0" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M10 2a1 1 0 011 1v1.323l3.954 1.582 1.599-.8a1 1 0 01.894 1.79l-1.233.616 1.738 5.42a1 1 0 01-.286 1.051l-3.111 2.924V18a1 1 0 01-2 0v-1.92L10 17.5l-2.555-1.42V18a1 1 0 01-2 0v-1.076l-3.111-2.924a1 1 0 01-.286-1.051l1.738-5.42-1.233-.617a1 1 0 01.894-1.788l1.599.799L9 4.323V3a1 1 0 011-1zm-5.165 9.113l7.98 2.98.547-1.706-7.98-2.98-.547 1.706zm4.184-2.868l-3.528 1.319.349-1.089 3.528-1.319-.349 1.089z" clipRule="evenodd" /></svg>
                                                                                <span className="break-words">{row.jenis_badge}</span>
                                                                            </p>
                                                                        ) : null}
                                                                    </div>
                                                                ))}
                                                            </div>
                                                        ) : (
                                                            <span className="text-slate-400 italic text-xs">Tidak ada penguatan</span>
                                                        )}
                                                    </td>
                                                    <td className="px-5 py-4 text-slate-600">
                                                        <button
                                                            type="button"
                                                            onClick={() => openEditBeritaAcara(item)}
                                                            className="rounded-full bg-accent/10 px-4 py-2 text-[11px] font-bold uppercase tracking-[0.15em] text-primary transition hover:bg-accent hover:text-white"
                                                        >
                                                            Edit
                                                        </button>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                                {totalPages > 1 && (
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t border-slate-100 bg-slate-50/50 px-5 py-4">
                                        <span className="text-xs text-slate-500 font-medium">
                                            Menampilkan {(currentPage - 1) * itemsPerPage + 1} - {Math.min(currentPage * itemsPerPage, group.items.length)} dari {group.items.length} data
                                        </span>
                                        <div className="flex flex-wrap items-center gap-1.5">
                                            <button
                                                disabled={currentPage === 1}
                                                onClick={() => setPageMap(prev => ({...prev, [group.id]: currentPage - 1}))}
                                                className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                                            >
                                                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 19l-7-7 7-7" /></svg>
                                            </button>
                                            {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
                                                <button
                                                    key={page}
                                                    onClick={() => setPageMap(prev => ({...prev, [group.id]: page}))}
                                                    className={`flex h-8 w-8 items-center justify-center rounded-lg border text-xs font-semibold transition-colors ${
                                                        currentPage === page
                                                            ? 'border-primary bg-primary text-white shadow-sm shadow-primary/30'
                                                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                                                    }`}
                                                >
                                                    {page}
                                                </button>
                                            ))}
                                            <button
                                                disabled={currentPage === totalPages}
                                                onClick={() => setPageMap(prev => ({...prev, [group.id]: currentPage + 1}))}
                                                className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                                            >
                                                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7" /></svg>
                                            </button>
                                        </div>
                                    </div>
                                )}
                            </details>
                        )}) : (
                            <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center">
                                <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-slate-50 text-slate-400">
                                    <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
                                </div>
                                <h4 className="text-sm font-semibold text-slate-900">Belum ada data</h4>
                                <p className="mt-1 text-sm text-slate-500">Tidak ada berita acara yang cocok dengan pencarian Anda.</p>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {confirmSavePopup && (
                <div
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="confirm-save-bap-title"
                    onClick={closeConfirmSavePopup}
                    className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 p-3 sm:p-4 backdrop-blur-sm"
                >
                    <div
                        onClick={(event) => event.stopPropagation()}
                        className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl sm:rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 shadow-2xl"
                    >
                        <div className="mx-auto mb-3.5 flex h-12 w-12 sm:h-14 sm:w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                            <svg className="h-6 w-6 sm:h-7 sm:w-7" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                            </svg>
                        </div>

                        <div className="text-center">
                            <h3 id="confirm-save-bap-title" className="text-lg sm:text-xl font-bold text-slate-900">
                                {confirmSavePopup.isEditing
                                    ? 'Yakin ingin menyimpan perubahan BAP?'
                                    : 'Yakin ingin menyimpan Berita Acara?'}
                            </h3>
                            <p className="mt-1.5 text-xs sm:text-sm text-slate-500 leading-relaxed">
                                Pastikan data pertemuan, presensi siswa, catatan pribadi, dan lencana apresiasi sudah benar sebelum disimpan.
                            </p>
                        </div>

                        <div className="mt-4 rounded-2xl border border-slate-200/80 bg-slate-50/80 p-3.5 sm:p-4 space-y-2.5 text-left text-xs sm:text-sm">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                <div className="min-w-0">
                                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Kelas</p>
                                    <p className="font-semibold text-slate-800 break-words">{confirmSavePopup.summary.kelasName}</p>
                                </div>
                                <div className="min-w-0">
                                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Mata Pelajaran</p>
                                    <p className="font-semibold text-slate-800 break-words">{confirmSavePopup.summary.mapelName}</p>
                                </div>
                                <div className="min-w-0">
                                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Pertemuan</p>
                                    <p className="font-semibold text-slate-800">Pertemuan ke-{confirmSavePopup.summary.pertemuanKe}</p>
                                </div>
                                <div className="min-w-0">
                                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Tanggal</p>
                                    <p className="font-semibold text-slate-800">{confirmSavePopup.summary.tanggalLabel}</p>
                                </div>
                            </div>

                            {confirmSavePopup.summary.materiBahasan && (
                                <div className="border-t border-slate-200/70 pt-2">
                                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Topik / Materi</p>
                                    <p className="font-medium text-slate-700 break-words">{confirmSavePopup.summary.materiBahasan}</p>
                                </div>
                            )}

                            <div className="border-t border-slate-200/70 pt-2.5">
                                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                                    Rekap Presensi ({confirmSavePopup.summary.totalSiswa} Siswa)
                                </p>
                                <div className="flex flex-wrap gap-1.5">
                                    <span className="inline-flex items-center rounded-lg bg-emerald-50 px-2 py-0.5 text-xs font-bold text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
                                        Hadir: {confirmSavePopup.summary.attendanceCounts.hadir}
                                    </span>
                                    <span className="inline-flex items-center rounded-lg bg-sky-50 px-2 py-0.5 text-xs font-bold text-sky-700 ring-1 ring-inset ring-sky-600/20">
                                        Izin: {confirmSavePopup.summary.attendanceCounts.izin}
                                    </span>
                                    <span className="inline-flex items-center rounded-lg bg-amber-50 px-2 py-0.5 text-xs font-bold text-amber-700 ring-1 ring-inset ring-amber-600/20">
                                        Sakit: {confirmSavePopup.summary.attendanceCounts.sakit}
                                    </span>
                                    <span className="inline-flex items-center rounded-lg bg-rose-50 px-2 py-0.5 text-xs font-bold text-rose-700 ring-1 ring-inset ring-rose-600/20">
                                        Alpa: {confirmSavePopup.summary.attendanceCounts.alpa}
                                    </span>
                                </div>
                                {(confirmSavePopup.summary.noteCount > 0 || confirmSavePopup.summary.badgeCount > 0) && (
                                    <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] font-semibold text-slate-600">
                                        {confirmSavePopup.summary.noteCount > 0 && (
                                            <span className="rounded-full bg-white border border-slate-200 px-2.5 py-0.5">
                                                📝 {confirmSavePopup.summary.noteCount} Catatan Pribadi
                                            </span>
                                        )}
                                        {confirmSavePopup.summary.badgeCount > 0 && (
                                            <span className="rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-amber-700">
                                                🏅 {confirmSavePopup.summary.badgeCount} Lencana Apresiasi
                                            </span>
                                        )}
                                    </div>
                                )}
                            </div>
                        </div>

                        <div className="mt-5 flex flex-col-reverse sm:flex-row gap-2.5">
                            <button
                                type="button"
                                disabled={isSubmitting}
                                onClick={closeConfirmSavePopup}
                                className="w-full sm:flex-1 rounded-2xl border border-slate-300 bg-white px-4 py-2.5 sm:py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
                            >
                                Batal / Cek Lagi
                            </button>
                            <button
                                type="button"
                                disabled={isSubmitting}
                                onClick={confirmSubmitBeritaAcara}
                                className="w-full sm:flex-1 rounded-2xl bg-primary px-4 py-2.5 sm:py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-primary/90 disabled:opacity-60"
                            >
                                {isSubmitting
                                    ? 'Menyimpan...'
                                    : confirmSavePopup.isEditing
                                        ? 'Ya, Simpan Perubahan'
                                        : 'Ya, Simpan Berita Acara'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {successPopup && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm">
                    <div className="w-full max-w-sm rounded-3xl bg-white p-6 text-center shadow-2xl">
                        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100">
                            <svg className="h-8 w-8 text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                            </svg>
                        </div>
                        <h3 className="mb-2 text-xl font-bold text-slate-900">{successPopup.title}</h3>
                        <p className="mb-6 text-sm text-slate-500">{successPopup.message}</p>
                        <button onClick={closeSuccessPopup} className="w-full rounded-2xl bg-slate-900 py-3 text-sm font-semibold text-white transition hover:bg-slate-800">Tutup</button>
                    </div>
                </div>
            )}

            {toast && (
                <div className="fixed bottom-4 right-4 z-[100] rounded-xl bg-slate-900 px-6 py-3 text-sm font-medium text-white shadow-xl">
                    {toast}
                </div>
            )}
        </DashboardLayout>
    );
}
