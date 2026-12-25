import React, { useState, useEffect, useMemo, useRef } from 'react';
import DashboardLayout from '../components/layout/DashboardLayout';
import StatCard from '../components/ui/StatCard';
import { apiFetch, apiBase, getMediaUrl } from '../lib/api';
import * as XLSX from 'xlsx';
import { formatDateTimeLabel } from '../lib/date';
import useGuruWorkspace from '../hooks/useGuruWorkspace';
import { guruNavigation } from './guru/guruNavigation';
import FilterSelect from '../components/ui/FilterSelect';
import FormSelect from '../components/ui/FormSelect';
import ImageLightboxModal from '../components/ui/ImageLightboxModal';
import { MenjodohkanReviewList } from '../components/ui/SoalJenisEditor';
import MathText, { MathEssayAnswerDisplay } from '../components/ui/MathText';
import {
    JENIS_SOAL_OPTIONS,
    BLOOM_LEVEL_OPTIONS,
    formatJenisSoalLabel,
    getJenisSoalBadgeClass,
    formatKunciOrJawaban,
} from '../lib/soalHelpers';

const JENIS_ASESMEN_OPTIONS = [
    {
        value: 'ujian',
        label: 'Ujian',
        description: 'Evaluasi sumatif atau penilaian utama (UH, PTS, PAS)',
        badge: 'Utama',
        badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    },
    {
        value: 'pretest',
        label: 'Pretest',
        description: 'Pemetaan kemampuan awal siswa sebelum materi dimulai',
        badge: 'Awal',
        badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
    },
    {
        value: 'posttest',
        label: 'Posttest',
        description: 'Pengukuran pemahaman siswa setelah pembelajaran selesai',
        badge: 'Akhir',
        badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    },
];

const createDefaultSesiForm = () => ({
    id_kelas: '',
    id_mapel: '',
    tipe_soal: '',
    jenis_asesmen: 'ujian',
    waktu_mulai: '',
    waktu_selesai: '',
    durasi_menit: 60,
    target_bobot_total: 100,
    boleh_ulang: false,
    maks_percobaan: '',
    metode_penilaian: 'tertinggi',
    tampilkan_kunci: true,
    distribusi_paket: false,
    acak_soal: false,
    acak_opsi: false,
    jumlah_soal_tampil: '',
    token: '',
});

const serializeSesiDraft = (form, soalMap) => {
    const sortedSoalEntries = Object.keys(soalMap || {})
        .sort()
        .map((key) => [key, soalMap[key]]);
    return JSON.stringify({
        form: form || {},
        soal: sortedSoalEntries,
    });
};

export default function GuruJadwalCbtPage({ session, onLogout }) {
    const { summary, workspace, sesiAsesmenHistory = [], loading, reloadWorkspace } = useGuruWorkspace(session);
    
    const [successPopup, setSuccessPopup] = useState(null);
    const [cbtSearch, setCbtSearch] = useState('');
    const [cbtFilterKelas, setCbtFilterKelas] = useState('');
    const [cbtFilterMapel, setCbtFilterMapel] = useState('');
    const [cbtFilterJenis, setCbtFilterJenis] = useState('');
    const [cbtFilterStatus, setCbtFilterStatus] = useState('semua');
    const [isSesiModalOpen, setIsSesiModalOpen] = useState(false);
    const [isSesiUnsavedExitModalOpen, setIsSesiUnsavedExitModalOpen] = useState(false);
    const [editingSesiId, setEditingSesiId] = useState(null);
    const [sesiDetailData, setSesiDetailData] = useState(null);
    const [sesiDetailLoading, setSesiDetailLoading] = useState(false);
    const [sesiLogs, setSesiLogs] = useState([]);
    const [detailActiveTab, setDetailActiveTab] = useState('siswa');
    const [expandedSiswaId, setExpandedSiswaId] = useState(null);
    const validasiPollTimerRef = useRef(null);
    const sesiModalInitialSnapshotRef = useRef(null);

    useEffect(() => {
        return () => {
            if (validasiPollTimerRef.current) {
                clearTimeout(validasiPollTimerRef.current);
            }
        };
    }, []);
    const [sesiForm, setSesiForm] = useState(createDefaultSesiForm);
    const [selectedSoalMap, setSelectedSoalMap] = useState({});
    const [autoDistributeBobot, setAutoDistributeBobot] = useState(true);
    const [sharedBankSoal, setSharedBankSoal] = useState([]);
    const [sharedBankSoalLoading, setSharedBankSoalLoading] = useState(false);

    // Filter states untuk tabel Bank Soal CBT
    const [bankSearch, setBankSearch] = useState('');
    const [bankFilterPaket, setBankFilterPaket] = useState('');
    const [bankFilterLevel, setBankFilterLevel] = useState('');
    const [bankFilterJenis, setBankFilterJenis] = useState('');
    const [bankFilterMedia, setBankFilterMedia] = useState('');
    const [zoomedImageUrl, setZoomedImageUrl] = useState(null);
    const [susulanModal, setSusulanModal] = useState({
        isOpen: false,
        loading: false,
        revoking: false,
        singleTarget: null,
        selectedIds: [],
        filterMode: 'belum',
        search: '',
        waktu_mulai_susulan: '',
        waktu_selesai_susulan: '',
        mode_kuota: 'batasi',
        kuota_percobaan_susulan: 1,
        catatan: '',
    });

    const toLocalDateTimeInputValue = (val) => {
        if (!val) return '';
        const d = val instanceof Date ? val : new Date(val);
        if (Number.isNaN(d.getTime())) return '';
        const pad = (n) => String(n).padStart(2, '0');
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
    };

    const openSusulanModal = (targetSiswa = null) => {
        const nowDate = new Date();
        const durasiMs = Math.max(60, Number(sesiDetailData?.sesi?.durasi_menit || 60)) * 60 * 1000;
        const defaultEnd = new Date(nowDate.getTime() + Math.max(durasiMs, 2 * 60 * 60 * 1000));
        const existing = targetSiswa?.akses_susulan || null;

        setSusulanModal({
            isOpen: true,
            loading: false,
            revoking: false,
            singleTarget: targetSiswa,
            selectedIds: targetSiswa ? [targetSiswa.id_siswa] : [],
            filterMode: 'belum',
            search: '',
            waktu_mulai_susulan: existing?.waktu_mulai_susulan
                ? toLocalDateTimeInputValue(existing.waktu_mulai_susulan)
                : toLocalDateTimeInputValue(nowDate),
            waktu_selesai_susulan: existing?.waktu_selesai_susulan
                ? toLocalDateTimeInputValue(existing.waktu_selesai_susulan)
                : toLocalDateTimeInputValue(defaultEnd),
            mode_kuota: existing?.mode_kuota || 'batasi',
            kuota_percobaan_susulan: existing?.kuota_percobaan_susulan || 1,
            catatan: existing?.catatan || '',
        });
    };

    const closeSusulanModal = () => {
        if (susulanModal.loading || susulanModal.revoking) return;
        setSusulanModal((prev) => ({ ...prev, isOpen: false }));
    };

    const toggleSusulanSiswaSelection = (idSiswa) => {
        setSusulanModal((prev) => {
            const exists = prev.selectedIds.includes(idSiswa);
            return {
                ...prev,
                selectedIds: exists
                    ? prev.selectedIds.filter((id) => id !== idSiswa)
                    : [...prev.selectedIds, idSiswa],
            };
        });
    };

    const handleSaveSusulan = async (e) => {
        e.preventDefault();
        if (!sesiDetailData?.sesi?.id_sesi) return;

        if (!susulanModal.selectedIds.length) {
            showSuccessPopup('Pilih Siswa', 'Pilih minimal satu siswa yang akan dibukakan akses susulan.', 'error');
            return;
        }
        if (!susulanModal.waktu_mulai_susulan || !susulanModal.waktu_selesai_susulan) {
            showSuccessPopup('Jadwal Belum Lengkap', 'Waktu mulai dan waktu selesai susulan wajib diisi.', 'error');
            return;
        }
        if (new Date(susulanModal.waktu_selesai_susulan) <= new Date(susulanModal.waktu_mulai_susulan)) {
            showSuccessPopup('Jadwal Tidak Valid', 'Waktu selesai susulan harus lebih besar dari waktu mulai susulan.', 'error');
            return;
        }

        setSusulanModal((prev) => ({ ...prev, loading: true }));
        try {
            const sesiId = sesiDetailData.sesi.id_sesi;
            const res = await apiFetch(`/api/guru/sesi-asesmen/${sesiId}/susulan`, session, {
                method: 'POST',
                body: JSON.stringify({
                    siswa_ids: susulanModal.selectedIds,
                    waktu_mulai_susulan: susulanModal.waktu_mulai_susulan,
                    waktu_selesai_susulan: susulanModal.waktu_selesai_susulan,
                    mode_kuota: susulanModal.mode_kuota,
                    kuota_percobaan_susulan: susulanModal.mode_kuota === 'batasi'
                        ? Math.max(1, Number(susulanModal.kuota_percobaan_susulan || 1))
                        : null,
                    catatan: susulanModal.catatan?.trim() || null,
                }),
            });
            setSusulanModal((prev) => ({ ...prev, isOpen: false, loading: false }));
            showSuccessPopup('Akses Susulan Disimpan', res.message || 'Akses ujian susulan berhasil disimpan.');
            await fetchSesiDetail(sesiId);
            reloadWorkspace();
        } catch (err) {
            setSusulanModal((prev) => ({ ...prev, loading: false }));
            showSuccessPopup('Gagal Menyimpan Susulan', err.message || 'Terjadi kesalahan saat menyimpan akses susulan.', 'error');
        }
    };

    const handleRevokeSusulan = async (idSiswa) => {
        if (!sesiDetailData?.sesi?.id_sesi) return;
        setSusulanModal((prev) => ({ ...prev, revoking: true }));
        try {
            const sesiId = sesiDetailData.sesi.id_sesi;
            const res = await apiFetch(`/api/guru/sesi-asesmen/${sesiId}/susulan/${idSiswa}`, session, {
                method: 'DELETE',
            });
            setSusulanModal((prev) => ({ ...prev, isOpen: false, revoking: false }));
            showSuccessPopup('Akses Susulan Ditutup', res.message || 'Akses ujian susulan berhasil dicabut.');
            await fetchSesiDetail(sesiId);
            reloadWorkspace();
        } catch (err) {
            setSusulanModal((prev) => ({ ...prev, revoking: false }));
            showSuccessPopup('Gagal Mencabut Akses', err.message || 'Terjadi kesalahan saat mencabut akses susulan.', 'error');
        }
    };

    const round2 = (num) => Math.round((Number(num) + Number.EPSILON) * 100) / 100;

    const divideBobotEvenly = (ids, totalTarget) => {
        const result = {};
        const count = ids.length;
        const target = Number(totalTarget) > 0 ? Number(totalTarget) : 100;
        if (count === 0) return result;
        if (count === 1) {
            result[ids[0]] = round2(target);
            return result;
        }
        const base = Math.floor((target / count) * 100) / 100;
        let runningSum = 0;
        ids.forEach((id, idx) => {
            if (idx < count - 1) {
                result[id] = base;
                runningSum = round2(runningSum + base);
            } else {
                result[id] = round2(Math.max(0.01, target - runningSum));
            }
        });
        return result;
    };

    const computeDistributedBobotMap = (selectedIds, bankList, targetTotal = 100, isMultiPaket = false, subsetCount = null) => {
        const cleanIds = selectedIds.map(id => Number(id)).filter(Boolean);
        if (cleanIds.length === 0) return {};

        const target = Number(targetTotal) > 0 ? Number(targetTotal) : 100;
        const parsedSubset = Number(subsetCount);
        const lookup = {};
        (bankList || []).forEach(s => {
            lookup[Number(s.id_soal)] = (s.paket_soal || '').trim();
        });

        const buildUniformPoolMap = (ids, divisor) => {
            const perItem = round2(Math.max(0.01, target / divisor));
            const out = {};
            ids.forEach(id => {
                out[id] = perItem;
            });
            return out;
        };

        if (isMultiPaket) {
            const namedGroups = {};
            const umumIds = [];
            cleanIds.forEach(id => {
                const pkt = lookup[id] || '';
                if (pkt) {
                    if (!namedGroups[pkt]) namedGroups[pkt] = [];
                    namedGroups[pkt].push(id);
                } else {
                    umumIds.push(id);
                }
            });

            const pkgKeys = Object.keys(namedGroups);
            if (pkgKeys.length > 1) {
                const avgPkgTotal = Math.round(pkgKeys.reduce((acc, k) => acc + namedGroups[k].length, 0) / pkgKeys.length) + umumIds.length;
                if (Number.isInteger(parsedSubset) && parsedSubset > 0 && parsedSubset < avgPkgTotal) {
                    return buildUniformPoolMap(cleanIds, parsedSubset);
                }

                const nextMap = {};
                if (umumIds.length === 0) {
                    pkgKeys.forEach(k => {
                        Object.assign(nextMap, divideBobotEvenly(namedGroups[k], target));
                    });
                    return nextMap;
                } else {
                    const avgPkgLen = pkgKeys.reduce((acc, k) => acc + namedGroups[k].length, 0) / pkgKeys.length;
                    const umumShare = round2((umumIds.length / (avgPkgLen + umumIds.length)) * target);
                    const pkgShare = round2(Math.max(1, target - umumShare));
                    Object.assign(nextMap, divideBobotEvenly(umumIds, umumShare));
                    pkgKeys.forEach(k => {
                        Object.assign(nextMap, divideBobotEvenly(namedGroups[k], pkgShare));
                    });
                    return nextMap;
                }
            }
        }

        if (Number.isInteger(parsedSubset) && parsedSubset > 0 && parsedSubset < cleanIds.length) {
            return buildUniformPoolMap(cleanIds, parsedSubset);
        }

        return divideBobotEvenly(cleanIds, target);
    };

    const [editingScoreId, setEditingScoreId] = useState(null);
    const [editScoreValue, setEditScoreValue] = useState('');
    const [unsavedChanges, setUnsavedChanges] = useState(false);
    const [unvalidatedSiswaIds, setUnvalidatedSiswaIds] = useState([]);
    const [unvalidatedCountBySesi, setUnvalidatedCountBySesi] = useState({});
    const [unsavedModalMode, setUnsavedModalMode] = useState('unsaved');
    const [pendingClearUnvalidatedScope, setPendingClearUnvalidatedScope] = useState(null);
    const [pendingAction, setPendingAction] = useState(null);
    const [isUnsavedModalOpen, setIsUnsavedModalOpen] = useState(false);
    const [isValidasiModalOpen, setIsValidasiModalOpen] = useState(false);
    const [unlockModal, setUnlockModal] = useState({ isOpen: false, id_sesi: null, id_siswa: null, loading: false });
    const [deleteModal, setDeleteModal] = useState({ isOpen: false, item: null, loading: false });
    const [validasiSiswaId, setValidasiSiswaId] = useState(null);
    const [validasiLoading, setValidasiLoading] = useState(false);
    const [selectedAttemptBySiswa, setSelectedAttemptBySiswa] = useState({});

    // Detail Siswa Modal States
    const [detailSiswaSearch, setDetailSiswaSearch] = useState('');
    const [detailSiswaStatus, setDetailSiswaStatus] = useState('');
    const [detailSiswaSort, setDetailSiswaSort] = useState('');
    const [downloadingPdf, setDownloadingPdf] = useState(null); // 'siswa' | 'kunci' | null

    const buildExportBaseName = (sesi) => {
        const tanggal = sesi?.waktu_mulai ? new Date(sesi.waktu_mulai).toISOString().slice(0, 10) : sesi?.id_sesi;
        return `${sesi?.mata_pelajaran || 'Mapel'}_${sesi?.kelas || 'Kelas'}_${tanggal}`.replace(/[^A-Za-z0-9_\-]+/g, '_');
    };

    const handleDownloadSoalPdf = async (withKunci) => {
        const sesi = sesiDetailData?.sesi;
        if (!sesi) return;
        setDownloadingPdf(withKunci ? 'kunci' : 'siswa');
        try {
            const response = await fetch(apiBase(`/api/guru/sesi-asesmen/${sesi.id_sesi}/export-soal-pdf?kunci=${withKunci ? 1 : 0}`), {
                credentials: 'same-origin',
                headers: {
                    Accept: 'application/pdf',
                    'X-Requested-With': 'XMLHttpRequest',
                    ...(session?.token ? { Authorization: `Bearer ${session.token}` } : {}),
                },
            });
            if (!response.ok) {
                let message = 'Gagal mengunduh PDF soal.';
                try { const json = await response.json(); message = json.message || message; } catch { /* ignore */ }
                throw new Error(message);
            }
            const blob = await response.blob();
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            const paketSuffix = sesi.multi_paket_aktif && (sesi.paket_groups || []).length > 1 ? `_${sesi.paket_groups.length}Paket` : '';
            link.download = `Soal_${buildExportBaseName(sesi)}${paketSuffix}${withKunci ? '_Kunci' : ''}.pdf`;
            document.body.appendChild(link);
            link.click();
            link.remove();
            URL.revokeObjectURL(url);
        } catch (err) {
            showSuccessPopup('Gagal', err.message || 'Gagal mengunduh PDF soal.');
        } finally {
            setDownloadingPdf(null);
        }
    };

    const handleDownloadAnalisisExcel = () => {
        if (!sesiDetailData) return;
        const { sesi, soal = [], siswa = [] } = sesiDetailData;
        const totalSudah = Number(sesiDetailData.statistik?.sudah_mengerjakan || 0);
        const totalSiswa = Number(sesiDetailData.statistik?.total_siswa || siswa.length || 0);

        if (totalSudah === 0) {
            showSuccessPopup(
                'Belum Ada Siswa Mengerjakan',
                `Dokumen Analisis Soal (Excel) belum dapat diunduh karena belum ada siswa yang mengerjakan atau mengumpulkan sesi CBT ini (0 dari ${totalSiswa} siswa).\n\nSilakan tunggu hingga minimal 1 siswa selesai mengerjakan ujian untuk menghasilkan rekapitulasi analisis butir soal dan jawaban.`,
                'error'
            );
            return;
        }

        const isEsai = (jenis) => jenis === 'esai' || jenis === 'essay';
        const jenisSingkat = (jenis) => {
            if (isEsai(jenis)) return 'Esai';
            if (jenis === 'pilihan_ganda_kompleks') return 'PGK';
            if (jenis === 'benar_salah') return 'B/S';
            if (jenis === 'menjodohkan') return 'Cocok';
            return 'PG';
        };
        const jenisPanjang = (jenis) => formatJenisSoalLabel(jenis);
        const HURUF = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
        const fmtNum = (n) => Math.round(Number(n || 0) * 100) / 100;

        const parseArr = (val) => {
            if (Array.isArray(val)) return val;
            try { const arr = JSON.parse(val); if (Array.isArray(arr)) return arr; } catch { /* bukan JSON */ }
            return null;
        };
        const opsiOf = (q) => (Array.isArray(q.opsi_jawaban) ? q.opsi_jawaban : parseArr(q.opsi_jawaban) || []);
        const labelOpsi = (q, teks) => {
            const t = String(teks ?? '').trim();
            const idx = opsiOf(q).findIndex((o) => String(o ?? '').trim() === t);
            return idx >= 0 ? `${HURUF[idx] || idx + 1}. ${t}` : t;
        };
        const formatKunci = (q) => {
            if (isEsai(q.jenis_soal)) return String(q.kunci_jawaban ?? '');
            if (q.jenis_soal === 'benar_salah' || q.jenis_soal === 'menjodohkan') {
                return formatKunciOrJawaban(q.jenis_soal, q.kunci_jawaban);
            }
            const arr = parseArr(q.kunci_jawaban);
            const list = arr || [q.kunci_jawaban];
            return list.filter((v) => v !== null && v !== undefined && String(v).trim() !== '').map((k) => labelOpsi(q, k)).join('; ');
        };
        const formatOpsiTerpilih = (q, jawab) => {
            const raw = jawab?.jawaban_siswa;
            if (raw === null || raw === undefined || String(raw).trim() === '') return '-';
            if (isEsai(q.jenis_soal)) return String(raw).trim();
            if (q.jenis_soal === 'menjodohkan') {
                const teks = formatKunciOrJawaban('menjodohkan', raw);
                const mark = jawab?.is_correct ? '✓' : (Number(jawab?.skor_diperoleh) > 0 ? '◐' : '✗');
                return `${teks} ${mark}`;
            }
            if (q.jenis_soal === 'benar_salah') {
                return `${String(raw).trim()} ${jawab?.is_correct ? '✓' : '✗'}`;
            }
            const arr = q.jenis_soal === 'pilihan_ganda_kompleks' ? parseArr(raw) : null;
            const teks = arr ? arr.map((a) => labelOpsi(q, a)).join(', ') : labelOpsi(q, raw);
            return `${teks} ${jawab?.is_correct ? '✓' : '✗'}`;
        };
        const safeSheetName = (name, used) => {
            let base = String(name).replace(/[\\/?*\[\]:]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 31) || 'Sheet';
            let candidate = base;
            let i = 2;
            while (used.has(candidate.toLowerCase())) {
                const suffix = ` (${i++})`;
                candidate = base.slice(0, 31 - suffix.length) + suffix;
            }
            used.add(candidate.toLowerCase());
            return candidate;
        };

        // --- Susun grup paket (urutan MASTER, sama dengan dokumen Soal PDF) ---
        const soalById = {};
        soal.forEach((q) => { soalById[q.id_detail] = q; });
        const rawGroups = Array.isArray(sesi?.paket_groups) && sesi.paket_groups.length > 0
            ? sesi.paket_groups
            : [{ nama: null, id_details: soal.map((q) => q.id_detail) }];
        const groups = rawGroups.map((g) => ({
            nama: g.nama || null,
            soal: (g.id_details || []).map((id) => soalById[id]).filter(Boolean),
        }));
        const isMulti = !!sesi?.multi_paket_aktif && groups.length > 1;
        const isAcak = !!sesi?.acak_soal;

        const sortedSiswa = [...siswa].sort((a, b) => (a.nama_lengkap || '').localeCompare(b.nama_lengkap || ''));
        const groupOfSiswa = (s) => {
            if (!isMulti) return groups[0];
            return groups.find((g) => g.nama === s.paket_aktif)
                || groups.find((g) => g.soal.some((q) => (s.urutan_soal || []).includes(q.id_detail)))
                || groups[0];
        };
        const jawabanMapOf = (s) => {
            const map = {};
            (s.jawaban_terpakai || s.detail_jawaban || []).forEach((d) => { map[d.id_detail] = d; });
            return map;
        };
        const noLabel = (q, idx) => `No.${idx + 1} (${jenisSingkat(q.jenis_soal)})${isMulti && !q.paket_soal ? ' [Umum]' : ''}`;

        const wb = XLSX.utils.book_new();
        const usedNames = new Set();
        const ringkasanPaket = [];

        const jumlahSoalTampilSesi = Number(sesi?.jumlah_soal_tampil || 0);
        const isSubsetAcakGlobal = jumlahSoalTampilSesi > 0 && jumlahSoalTampilSesi < soal.length;

        groups.forEach((group) => {
            const gSoal = group.soal;
            const gSiswa = sortedSiswa.filter((s) => groupOfSiswa(s) === group);
            const judulPaket = isMulti ? ` — ${group.nama.toUpperCase()}` : '';
            const isSubsetInGroup = jumlahSoalTampilSesi > 0 && jumlahSoalTampilSesi < gSoal.length;
            const poolSum = gSoal.reduce((acc, q) => acc + Number(q.bobot_nilai || 0), 0);
            const totalBobot = isSubsetInGroup && gSoal.length > 0
                ? fmtNum((poolSum / gSoal.length) * jumlahSoalTampilSesi)
                : fmtNum(poolSum);
            const jumlahPg = gSoal.filter((q) => !isEsai(q.jenis_soal)).length;
            const headerSoal = gSoal.map(noLabel);

            // --- Sheet Analisis Butir Soal (0 / 1 & teks esai) ---
            const rows = [
                [`ANALISIS BUTIR SOAL${judulPaket}`],
                [`${sesi?.mata_pelajaran || '-'} • ${sesi?.kelas || '-'} • ${isSubsetInGroup ? `Pool ${gSoal.length} soal (tampil ${jumlahSoalTampilSesi} soal acak/siswa)` : `${gSoal.length} soal`} • ${gSiswa.length} siswa • Target bobot ${totalBobot}`],
                [isAcak || isSubsetInGroup
                    ? 'Kolom "No." = nomor MASTER soal (sama dengan dokumen Soal PDF). Tanda "-" = soal tidak diujikan ke siswa tsb. Urutan tampil ada di sheet "Urutan Soal per Siswa".'
                    : 'Kolom "No." = nomor soal sesuai dokumen Soal PDF. Isi: 1 = Benar, 0 = Salah, esai berisi teks jawaban siswa.'],
                [],
                ['No', 'NISN', 'Nama Siswa', 'Status', ...headerSoal, isSubsetInGroup ? 'Jumlah Benar Non-Esai' : `Jumlah Benar PG (dari ${jumlahPg})`, 'Total Skor', 'Nilai Maks'],
            ];
            const benarPerSoal = gSoal.map(() => 0);
            const diujikanPerSoal = gSoal.map(() => 0);
            const skorList = [];
            let peserta = 0;

            gSiswa.forEach((s, i) => {
                const sudah = s.status === 'sudah';
                const jm = jawabanMapOf(s);
                const assignedSet = new Set((s.urutan_soal || []).map(Number));
                if (sudah) { peserta++; skorList.push(Number(s.total_skor || 0)); }
                let benarPg = 0;
                const cells = gSoal.map((q, qIdx) => {
                    if (!sudah) return '';
                    const jawab = jm[q.id_detail];
                    if (isSubsetInGroup && !jawab && assignedSet.size > 0 && !assignedSet.has(Number(q.id_detail))) {
                        return '-';
                    }
                    diujikanPerSoal[qIdx] += 1;
                    if (isEsai(q.jenis_soal)) {
                        const teks = String(jawab?.jawaban_siswa || '').trim();
                        return teks !== '' ? teks : '-';
                    }
                    const nilai = jawab?.is_correct ? 1 : 0;
                    benarPg += nilai;
                    benarPerSoal[qIdx] += nilai;
                    return nilai;
                });
                rows.push([
                    i + 1, s.nisn || '', s.nama_lengkap || '', sudah ? 'Sudah' : 'Belum Mengerjakan',
                    ...cells,
                    sudah ? benarPg : '',
                    sudah ? fmtNum(s.total_skor) : '',
                    sudah ? fmtNum(s.total_bobot_siswa || totalBobot) : '',
                ]);
            });
            if (gSiswa.length === 0) rows.push(['', '', '(Belum ada siswa yang mendapat paket ini)']);

            const persen = gSoal.map((q, idx) => {
                const denom = isSubsetInGroup ? diujikanPerSoal[idx] : peserta;
                return (isEsai(q.jenis_soal) || denom === 0 ? null : Math.round((benarPerSoal[idx] / denom) * 10000) / 100);
            });
            const kesukaran = (p) => (p === null ? '-' : p > 70 ? 'Mudah' : p >= 30 ? 'Sedang' : 'Sukar');
            rows.push([]);
            rows.push(['', '', 'Bobot Soal', '', ...gSoal.map((q) => fmtNum(q.bobot_nilai)), '', totalBobot, '']);
            if (isSubsetInGroup) {
                rows.push(['', '', 'Jumlah Siswa Mendapat Soal', '', ...gSoal.map((_, idx) => diujikanPerSoal[idx]), '', '', '']);
            }
            rows.push(['', '', 'Jumlah Siswa Benar', '', ...gSoal.map((q, idx) => (isEsai(q.jenis_soal) ? '-' : benarPerSoal[idx])), '', '', '']);
            rows.push(['', '', 'Persentase Benar (%)', '', ...persen.map((p) => (p === null ? '-' : p)), '', '', '']);
            rows.push(['', '', 'Tingkat Kesukaran', '', ...persen.map(kesukaran), '', '', '']);
            rows.push([]);
            rows.push(['', '', `Peserta mengerjakan: ${peserta} dari ${gSiswa.length} siswa${isMulti ? ` yang mendapat ${group.nama}` : ''}.`]);

            const wsA = XLSX.utils.aoa_to_sheet(rows);
            const lastCol = 4 + gSoal.length + 2;
            wsA['!merges'] = [0, 1, 2].map((r) => ({ s: { r, c: 0 }, e: { r, c: lastCol } }));
            wsA['!cols'] = [
                { wch: 5 }, { wch: 14 }, { wch: 30 }, { wch: 18 },
                ...gSoal.map((q) => ({ wch: isEsai(q.jenis_soal) ? 35 : 13 })),
                { wch: 22 }, { wch: 12 }, { wch: 11 },
            ];
            XLSX.utils.book_append_sheet(wb, wsA, safeSheetName(isMulti ? `Analisis ${group.nama}` : 'Analisis Butir Soal', usedNames));

            // --- Sheet Pilihan Jawaban Siswa ---
            const rows2 = [
                [`PILIHAN JAWABAN SISWA${judulPaket}`],
                ['Format: huruf opsi + teks jawaban. ✓ = Benar, ✗ = Salah, "-" = soal tidak muncul pada siswa tsb. Kolom "No." mengikuti dokumen Soal PDF.'],
                [],
                ['No', 'NISN', 'Nama Siswa', 'Status', ...headerSoal, 'Total Skor'],
            ];
            gSiswa.forEach((s, i) => {
                const sudah = s.status === 'sudah';
                const jm = jawabanMapOf(s);
                const assignedSet = new Set((s.urutan_soal || []).map(Number));
                rows2.push([
                    i + 1, s.nisn || '', s.nama_lengkap || '', sudah ? 'Sudah' : 'Belum Mengerjakan',
                    ...gSoal.map((q) => {
                        if (!sudah) return '';
                        if (isSubsetInGroup && !jm[q.id_detail] && assignedSet.size > 0 && !assignedSet.has(Number(q.id_detail))) {
                            return '-';
                        }
                        return formatOpsiTerpilih(q, jm[q.id_detail]);
                    }),
                    sudah ? fmtNum(s.total_skor) : '',
                ]);
            });
            rows2.push([]);
            rows2.push(['', '', 'Kunci Jawaban', '', ...gSoal.map((q) => (isEsai(q.jenis_soal) ? '(lihat sheet Kunci)' : formatKunci(q)))]);
            const wsP = XLSX.utils.aoa_to_sheet(rows2);
            wsP['!merges'] = [0, 1].map((r) => ({ s: { r, c: 0 }, e: { r, c: 4 + gSoal.length } }));
            wsP['!cols'] = [{ wch: 5 }, { wch: 14 }, { wch: 30 }, { wch: 18 }, ...gSoal.map(() => ({ wch: 26 })), { wch: 12 }];
            XLSX.utils.book_append_sheet(wb, wsP, safeSheetName(isMulti ? `Jawaban ${group.nama}` : 'Pilihan Jawaban Siswa', usedNames));

            ringkasanPaket.push([
                group.nama || 'Semua Soal',
                gSoal.length,
                totalBobot,
                gSiswa.length,
                peserta,
                gSiswa.length - peserta,
                skorList.length ? fmtNum(skorList.reduce((a, b) => a + b, 0) / skorList.length) : '-',
                skorList.length ? fmtNum(Math.max(...skorList)) : '-',
                skorList.length ? fmtNum(Math.min(...skorList)) : '-',
            ]);
        });

        // --- Sheet Daftar Soal & Kunci (dikelompokkan per paket) ---
        const kunciRows = [['DAFTAR SOAL & KUNCI JAWABAN'], []];
        const kunciHeader = ['No', 'Jenis Soal', 'Level Kognitif', 'Isi Soal', 'Kunci Jawaban', 'Bobot', 'Keterangan'];
        groups.forEach((group, gi) => {
            const total = fmtNum(group.soal.reduce((acc, q) => acc + Number(q.bobot_nilai || 0), 0));
            if (isMulti) {
                if (gi > 0) kunciRows.push([]);
                kunciRows.push([`${group.nama.toUpperCase()} — ${group.soal.length} soal, total bobot ${total}`]);
            }
            kunciRows.push(kunciHeader);
            group.soal.forEach((q, idx) => {
                const ket = isMulti ? (q.paket_soal ? group.nama : 'Umum (muncul di semua paket)') : (q.paket_soal || '-');
                kunciRows.push([idx + 1, jenisPanjang(q.jenis_soal), q.level_kognitif || '', q.isi_soal || '', formatKunci(q), fmtNum(q.bobot_nilai), ket]);
            });
            kunciRows.push(['', '', '', '', 'Total Bobot', total, '']);
        });
        const wsK = XLSX.utils.aoa_to_sheet(kunciRows);
        wsK['!cols'] = [{ wch: 5 }, { wch: 22 }, { wch: 14 }, { wch: 70 }, { wch: 40 }, { wch: 9 }, { wch: 28 }];

        // --- Sheet Urutan Soal per Siswa (jika acak soal atau subset acak aktif) ---
        let wsU = null;
        if (isAcak || isSubsetAcakGlobal) {
            const maxLen = Math.max(
                1,
                ...sortedSiswa.map((s) => (s.urutan_soal || []).length),
                isSubsetAcakGlobal ? jumlahSoalTampilSesi : Math.max(1, ...groups.map((g) => g.soal.length))
            );
            const rowsU = [
                ['URUTAN SOAL YANG TAMPIL DI LAYAR TIAP SISWA'],
                ['Contoh: "Urutan 1 = No.3" artinya soal pertama yang dilihat siswa adalah soal nomor 3 pada dokumen Soal PDF / sheet Analisis' + (isMulti ? ' paket siswa tersebut.' : '.')],
                ['Untuk siswa yang belum mengerjakan, urutan yang ditampilkan adalah urutan yang akan ia terima pada percobaan pertama.'],
                [],
                ['No', 'NISN', 'Nama Siswa', ...(isMulti ? ['Paket'] : []), 'Status', ...Array.from({ length: maxLen }, (_, i) => `Urutan ${i + 1}`)],
            ];
            sortedSiswa.forEach((s, i) => {
                const g = groupOfSiswa(s);
                const masterIndex = {};
                g.soal.forEach((q, idx) => { masterIndex[q.id_detail] = idx + 1; });
                const urutan = (s.urutan_soal || []).filter((id) => masterIndex[id]).map((id) => `No.${masterIndex[id]}`);
                rowsU.push([
                    i + 1, s.nisn || '', s.nama_lengkap || '', ...(isMulti ? [g.nama] : []),
                    s.status === 'sudah' ? 'Sudah' : 'Belum Mengerjakan',
                    ...urutan,
                ]);
            });
            wsU = XLSX.utils.aoa_to_sheet(rowsU);
            const lastColU = (isMulti ? 5 : 4) + maxLen - 1;
            wsU['!merges'] = [0, 1, 2].map((r) => ({ s: { r, c: 0 }, e: { r, c: Math.max(lastColU, 6) } }));
            wsU['!cols'] = [{ wch: 5 }, { wch: 14 }, { wch: 30 }, ...(isMulti ? [{ wch: 14 }] : []), { wch: 18 }, ...Array.from({ length: maxLen }, () => ({ wch: 10 }))];
        }

        // --- Sheet Ringkasan (sheet pertama) ---
        const tanggal = sesi?.waktu_mulai ? formatDateTimeLabel(sesi.waktu_mulai) : '-';
        const ringkasRows = [
            ['RINGKASAN ANALISIS SESI CBT'],
            [],
            ['Mata Pelajaran', sesi?.mata_pelajaran || '-'],
            ['Kelas', sesi?.kelas || '-'],
            ['Label Ujian', sesi?.tipe_soal || '-'],
            ['Jenis Asesmen', sesi?.jenis_asesmen || '-'],
            ['Waktu Mulai', tanggal],
            ['Mode Paket Soal', isMulti ? `Multi-Paket Otomatis (${groups.map((g) => g.nama).join(', ')}) — tiap siswa mendapat 1 paket` : 'Satu set soal untuk semua siswa'],
            ['Acak Urutan Soal', isAcak ? 'Ya — urutan tampil berbeda tiap siswa' : 'Tidak'],
            ['Penarikan Acak Subset Soal', isSubsetAcakGlobal ? `Ya — ${jumlahSoalTampilSesi} soal acak per siswa dari pool ${soal.length} soal` : 'Tidak (tampilkan semua soal)'],
            ['Acak Opsi Jawaban', sesi?.acak_opsi ? 'Ya — urutan pilihan jawaban berbeda tiap siswa' : 'Tidak'],
            ['Total Siswa', sortedSiswa.length],
            [],
            [isMulti ? 'REKAP PER PAKET' : 'REKAP NILAI'],
            ['Paket', 'Jumlah Soal', 'Total Bobot', 'Jumlah Siswa', 'Sudah', 'Belum', 'Rata-rata', 'Tertinggi', 'Terendah'],
            ...ringkasanPaket,
            [],
            ['CARA MEMBACA FILE INI'],
            [isMulti
                ? `• Setiap paket memiliki sheet sendiri: "Analisis <Paket>" (1 = benar, 0 = salah) dan "Jawaban <Paket>" (opsi yang dipilih siswa). Siswa hanya muncul di sheet paket yang ia kerjakan.`
                : '• Sheet "Analisis Butir Soal" berisi 1 = benar, 0 = salah (esai berisi teks jawaban). Sheet "Pilihan Jawaban Siswa" berisi opsi yang dipilih siswa.'],
            ['• Nomor soal (No.1, No.2, ...) adalah nomor MASTER yang sama dengan dokumen "Soal (PDF)" dan "Soal + Kunci (PDF)"' + (isMulti ? ' pada paket yang bersangkutan.' : '.')],
            ...(isMulti ? [['• Soal bertanda [Umum] muncul di semua paket.']] : []),
            ...(isAcak ? [['• Karena urutan soal diacak, lihat sheet "Urutan Soal per Siswa" untuk mengetahui urutan soal yang tampil di layar masing-masing siswa.']] : []),
            ['• Sheet "Daftar Soal & Kunci" memuat isi soal, kunci jawaban, dan bobot' + (isMulti ? ', dikelompokkan per paket.' : '.')],
        ];
        const wsR = XLSX.utils.aoa_to_sheet(ringkasRows);
        wsR['!cols'] = [{ wch: 20 }, { wch: 14 }, { wch: 12 }, { wch: 13 }, { wch: 9 }, { wch: 9 }, { wch: 11 }, { wch: 11 }, { wch: 11 }];

        // Susun ulang: Ringkasan di depan, lalu sheet analisis per paket, kunci, urutan.
        const finalWb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(finalWb, wsR, 'Ringkasan');
        wb.SheetNames.forEach((name) => XLSX.utils.book_append_sheet(finalWb, wb.Sheets[name], name));
        XLSX.utils.book_append_sheet(finalWb, wsK, 'Daftar Soal & Kunci');
        if (wsU) XLSX.utils.book_append_sheet(finalWb, wsU, 'Urutan Soal per Siswa');

        const suffix = isMulti ? `_${groups.length}Paket` : '';
        XLSX.writeFile(finalWb, `Analisis_Soal_${buildExportBaseName(sesi)}${suffix}.xlsx`);
    };

    const showSuccessPopup = (title, message, type = null) => {
        const isError = type === 'error' || /gagal|error|kesalahan|peringatan|tidak valid/i.test(String(title || ''));
        setSuccessPopup({ title, message, isError });
    };
    const closeSuccessPopup = () => setSuccessPopup(null);

    useEffect(() => {
        const hasPendingWork = Boolean(sesiDetailData) && (unsavedChanges || unvalidatedSiswaIds.length > 0);
        if (!hasPendingWork) return undefined;

        const handleBeforeUnload = (event) => {
            event.preventDefault();
            event.returnValue = '';
        };

        window.addEventListener('beforeunload', handleBeforeUnload);
        return () => window.removeEventListener('beforeunload', handleBeforeUnload);
    }, [sesiDetailData, unsavedChanges, unvalidatedSiswaIds]);

    const requestAction = (actionFn, options = {}) => {
        const {
            checkUnvalidated = false,
            siswaId = null,
            clearUnvalidatedOnConfirm = false,
        } = options;
        const hasUnvalidated = checkUnvalidated
            ? (siswaId !== null ? unvalidatedSiswaIds.includes(siswaId) : unvalidatedSiswaIds.length > 0)
            : false;

        if (unsavedChanges || hasUnvalidated) {
            const mode = unsavedChanges && hasUnvalidated
                ? 'both'
                : unsavedChanges
                    ? 'unsaved'
                    : 'unvalidated';
            setUnsavedModalMode(mode);
            setPendingClearUnvalidatedScope(
                clearUnvalidatedOnConfirm ? (siswaId !== null ? siswaId : 'ALL') : null
            );
            setPendingAction(() => actionFn);
            setIsUnsavedModalOpen(true);
        } else {
            actionFn();
        }
    };

    const confirmPendingAction = () => {
        setIsUnsavedModalOpen(false);
        setUnsavedChanges(false);
        setEditingScoreId(null);
        setEditScoreValue('');
        if (pendingClearUnvalidatedScope === 'ALL') {
            setUnvalidatedSiswaIds([]);
        } else if (pendingClearUnvalidatedScope !== null) {
            const targetId = pendingClearUnvalidatedScope;
            setUnvalidatedSiswaIds(prev => prev.filter(id => id !== targetId));
        }
        setPendingClearUnvalidatedScope(null);
        if (pendingAction) {
            pendingAction();
            setPendingAction(null);
        }
    };

    const cancelPendingAction = () => {
        setIsUnsavedModalOpen(false);
        setPendingClearUnvalidatedScope(null);
        setPendingAction(null);
    };

    const closeSesiDetail = () => {
        if (sesiDetailLoading) return;
        const closingSesiId = sesiDetailData?.sesi?.id_sesi;
        const remainingUnvalidatedCount = unvalidatedSiswaIds.length;
        requestAction(() => {
            if (closingSesiId) {
                setUnvalidatedCountBySesi(prev => ({
                    ...prev,
                    [closingSesiId]: remainingUnvalidatedCount,
                }));
            }
            setSesiDetailData(null);
            setExpandedSiswaId(null);
            setDetailSiswaSearch('');
            setDetailSiswaStatus('');
            setDetailSiswaSort('');
            setUnvalidatedSiswaIds([]);
        }, { checkUnvalidated: true, clearUnvalidatedOnConfirm: true });
    };

    const handleSwitchDetailTab = (nextTab) => {
        if (nextTab === detailActiveTab) return;
        const isLeavingSiswaTab = detailActiveTab === 'siswa';
        requestAction(() => {
            setDetailActiveTab(nextTab);
        }, { checkUnvalidated: isLeavingSiswaTab, clearUnvalidatedOnConfirm: false });
    };

    const handleEditScore = (id_detail, initialScore) => {
        setEditingScoreId(id_detail);
        setEditScoreValue(initialScore);
        setUnsavedChanges(true);
    };

    const handleCancelEditScore = () => {
        setEditingScoreId(null);
        setEditScoreValue('');
        setUnsavedChanges(false);
    };

    const handleSaveScore = async (id_sesi, id_detail, id_siswa, maxBobot = null, percobaanKe = null) => {
        const parsedScore = editScoreValue === '' ? NaN : Number(editScoreValue);
        const maxLimit = maxBobot !== null && maxBobot !== undefined ? Number(maxBobot) : NaN;

        if (editScoreValue === '' || Number.isNaN(parsedScore)) {
            showSuccessPopup('Skor Tidak Valid', 'Skor wajib diisi dengan angka yang valid.', 'error');
            return;
        }
        if (parsedScore < 0) {
            showSuccessPopup('Skor Tidak Valid', 'Skor tidak boleh kurang dari 0.', 'error');
            return;
        }
        if (!Number.isNaN(maxLimit) && parsedScore > maxLimit) {
            showSuccessPopup('Skor Melebihi Batas', `Skor tidak boleh melebihi bobot maksimal soal (${maxBobot}).`, 'error');
            return;
        }

        try {
            const payload = { skor: parsedScore };
            if (percobaanKe !== null && percobaanKe !== undefined) {
                payload.percobaan_ke = percobaanKe;
            }
            const res = await apiFetch(`/api/guru/sesi-asesmen/${id_sesi}/jawaban/${id_detail}/siswa/${id_siswa}/score`, session, {
                method: 'PUT',
                body: JSON.stringify(payload),
            });
            setSesiDetailData(prev => {
                if (!prev) return prev;
                const updatedSkor = Number(res.skor_diperoleh);
                const updatedIsCorrect = Boolean(res.is_correct);
                const updatedTotalSkor = Number(res.total_skor_baru);
                const updatedPercobaanKe = res.percobaan_diperbarui?.percobaan_ke ?? percobaanKe ?? null;

                const nextSiswa = prev.siswa.map((s) => {
                    if (s.id_siswa !== id_siswa) return s;

                    let nextRiwayat = s.riwayat_percobaan;
                    if (Array.isArray(s.riwayat_percobaan) && s.riwayat_percobaan.length > 0) {
                        const targetKe = updatedPercobaanKe ?? s.percobaan_tertinggi ?? s.riwayat_percobaan[s.riwayat_percobaan.length - 1].percobaan_ke;
                        nextRiwayat = s.riwayat_percobaan.map((p) => {
                            if (p.percobaan_ke !== targetKe) return p;
                            const nextDataJawaban = Array.isArray(p.data_jawaban)
                                ? p.data_jawaban.map((dj) =>
                                    Number(dj.id_detail) === Number(id_detail)
                                        ? { ...dj, skor_diperoleh: updatedSkor, is_correct: updatedIsCorrect, menunggu_koreksi_manual: false, sudah_dikoreksi_manual: true }
                                        : dj
                                )
                                : p.data_jawaban;
                            return {
                                ...p,
                                total_skor: res.percobaan_diperbarui ? Number(res.percobaan_diperbarui.total_skor) : updatedTotalSkor,
                                jumlah_benar: res.percobaan_diperbarui ? Number(res.percobaan_diperbarui.jumlah_benar) : p.jumlah_benar,
                                jumlah_salah: res.percobaan_diperbarui ? Number(res.percobaan_diperbarui.jumlah_salah) : p.jumlah_salah,
                                data_jawaban: nextDataJawaban,
                            };
                        });
                    }

                    const nextPercobaanTertinggi = res.percobaan_dipakai ?? res.percobaan_tertinggi ?? s.percobaan_dipakai ?? s.percobaan_tertinggi ?? 1;
                    const highestAttempt = Array.isArray(nextRiwayat)
                        ? nextRiwayat.find((p) => p.percobaan_ke === nextPercobaanTertinggi)
                        : null;

                    let nextDetailJawaban = s.detail_jawaban;
                    if (highestAttempt && Array.isArray(highestAttempt.data_jawaban) && highestAttempt.data_jawaban.length > 0) {
                        const highestMap = new Map(highestAttempt.data_jawaban.map((d) => [Number(d.id_detail), d]));
                        nextDetailJawaban = Array.isArray(s.detail_jawaban)
                            ? s.detail_jawaban.map((d) => {
                                const matched = highestMap.get(Number(d.id_detail));
                                return matched
                                    ? {
                                        ...d,
                                        jawaban_siswa: matched.jawaban_siswa ?? d.jawaban_siswa,
                                        skor_diperoleh: Number(matched.skor_diperoleh),
                                        is_correct: Boolean(matched.is_correct),
                                    }
                                    : d;
                            })
                            : s.detail_jawaban;
                    } else if (Array.isArray(s.detail_jawaban)) {
                        nextDetailJawaban = s.detail_jawaban.map((d) =>
                            Number(d.id_detail) === Number(id_detail)
                                ? { ...d, skor_diperoleh: updatedSkor, is_correct: updatedIsCorrect }
                                : d
                        );
                    }

                    const nextJawabanTerpakai = highestAttempt && Array.isArray(highestAttempt.data_jawaban) && highestAttempt.data_jawaban.length > 0
                        ? highestAttempt.data_jawaban.map((d) => ({
                            id_detail: Number(d.id_detail),
                            jawaban_siswa: d.jawaban_siswa ?? null,
                            is_correct: Boolean(d.is_correct),
                            skor_diperoleh: Number(d.skor_diperoleh ?? 0),
                        }))
                        : nextDetailJawaban;

                    const nextJumlahBenar = res.jumlah_benar_baru !== undefined
                        ? Number(res.jumlah_benar_baru)
                        : (Array.isArray(nextDetailJawaban) ? nextDetailJawaban.filter((d) => d.is_correct).length : s.jumlah_benar);

                    const nextMenungguCount = highestAttempt && Array.isArray(highestAttempt.data_jawaban)
                        ? highestAttempt.data_jawaban.filter((dj) => Boolean(dj.menunggu_koreksi_manual)).length
                        : 0;

                    return {
                        ...s,
                        perlu_validasi: res.perlu_validasi !== undefined ? Boolean(res.perlu_validasi) : true,
                        total_skor: updatedTotalSkor,
                        jumlah_benar: nextJumlahBenar,
                        percobaan_tertinggi: nextPercobaanTertinggi,
                        percobaan_dipakai: nextPercobaanTertinggi,
                        menunggu_koreksi_count: nextMenungguCount,
                        riwayat_percobaan: nextRiwayat,
                        detail_jawaban: nextDetailJawaban,
                        jawaban_terpakai: nextJawabanTerpakai,
                    };
                });

                const skorSemua = nextSiswa
                    .filter((s) => s.status === 'sudah')
                    .map((s) => Number(s.total_skor) || 0);
                const nextStatistik = prev.statistik ? {
                    ...prev.statistik,
                    rata_rata_skor: skorSemua.length > 0 ? Number((skorSemua.reduce((a, b) => a + b, 0) / skorSemua.length).toFixed(2)) : 0,
                    skor_tertinggi: skorSemua.length > 0 ? Number(Math.max(...skorSemua).toFixed(2)) : 0,
                    skor_terendah: skorSemua.length > 0 ? Number(Math.min(...skorSemua).toFixed(2)) : 0,
                } : prev.statistik;

                return {
                    ...prev,
                    siswa: nextSiswa,
                    statistik: nextStatistik,
                };
            });
            setEditingScoreId(null);
            setEditScoreValue('');
            setUnsavedChanges(false);
            const shouldMarkUnvalidated = res.perlu_validasi !== undefined ? Boolean(res.perlu_validasi) : true;
            if (shouldMarkUnvalidated) {
                setUnvalidatedSiswaIds(prev => {
                    const next = prev.includes(id_siswa) ? prev : [...prev, id_siswa];
                    setUnvalidatedCountBySesi(counts => ({ ...counts, [id_sesi]: next.length }));
                    return next;
                });
            }
            showSuccessPopup('Sukses', 'Skor berhasil diperbarui. Jangan lupa klik "Validasi Nilai" setelah selesai menilai esai siswa ini agar Analisis Diagnostik AI diperbarui.');
        } catch (error) {
            console.error('Failed to update score:', error);
            showSuccessPopup('Gagal Memperbarui Skor', error?.message || 'Gagal memperbarui skor.', 'error');
        }
    };

    const handleValidasiNilai = async () => {
        if (!validasiSiswaId || !sesiDetailData?.sesi?.id_sesi) return;
        const targetSesiId = sesiDetailData.sesi.id_sesi;
        const targetSiswaId = validasiSiswaId;
        setValidasiLoading(true);
        try {
            const res = await apiFetch(`/api/guru/sesi-asesmen/${targetSesiId}/validasi-nilai/${targetSiswaId}`, session, {
                method: 'POST'
            });
            setIsValidasiModalOpen(false);
            setUnvalidatedSiswaIds(prev => {
                const next = prev.filter(id => id !== targetSiswaId);
                setUnvalidatedCountBySesi(counts => ({ ...counts, [targetSesiId]: next.length }));
                return next;
            });
            setSesiDetailData(prev => {
                if (!prev || prev.sesi?.id_sesi !== targetSesiId) return prev;
                return {
                    ...prev,
                    siswa: prev.siswa.map((s) =>
                        s.id_siswa === targetSiswaId
                            ? {
                                ...s,
                                perlu_validasi: false,
                                ...(res?.analisis_diagnostik ? { analisis_diagnostik: res.analisis_diagnostik } : {}),
                            }
                            : s
                    ),
                };
            });
            if (res?.status === 'unchanged') {
                showSuccessPopup('Info', res.message);
            } else {
                if (res?.analisis_diagnostik) {
                    if (res.analisis_diagnostik.narasi_kekuatan === 'Sedang diproses oleh AI...') {
                        const pollAnalisis = (attempt = 1) => {
                            if (validasiPollTimerRef.current) {
                                clearTimeout(validasiPollTimerRef.current);
                            }
                            validasiPollTimerRef.current = setTimeout(async () => {
                                try {
                                    const freshDetail = await apiFetch(`/api/guru/sesi-asesmen/${targetSesiId}/detail`, session);
                                    const updatedSiswa = freshDetail?.siswa?.find((s) => s.id_siswa === targetSiswaId);
                                    if (updatedSiswa?.analisis_diagnostik) {
                                        setSesiDetailData(prev => {
                                            if (!prev || prev.sesi?.id_sesi !== targetSesiId) return prev;
                                            return {
                                                ...prev,
                                                siswa: prev.siswa.map((s) =>
                                                    s.id_siswa === targetSiswaId
                                                        ? { ...s, analisis_diagnostik: updatedSiswa.analisis_diagnostik }
                                                        : s
                                                ),
                                            };
                                        });
                                        if (updatedSiswa.analisis_diagnostik.narasi_kekuatan === 'Sedang diproses oleh AI...' && attempt < 4) {
                                            pollAnalisis(attempt + 1);
                                        }
                                    }
                                } catch {
                                    // Abaikan error polling latar belakang
                                }
                            }, 4000);
                        };
                        pollAnalisis(1);
                    }
                }
                showSuccessPopup('Validasi Berhasil', res?.message || 'Nilai berhasil divalidasi dan analisis diagnostik sedang diperbarui.');
            }
        } catch (error) {
            console.error('Failed to validate:', error);
            showSuccessPopup('Gagal Memvalidasi Nilai', error?.message || 'Gagal memvalidasi nilai.', 'error');
        } finally {
            setValidasiLoading(false);
        }
    };

    useEffect(() => {
        const fetchSharedSoal = async () => {
            if (!sesiForm.id_mapel) {
                setSharedBankSoal([]);
                return;
            }
            try {
                setSharedBankSoalLoading(true);
                const data = await apiFetch(`/api/guru/bank-soal-shared/${sesiForm.id_mapel}`, session);
                setSharedBankSoal(data || []);
            } catch (err) {
                console.error("Failed to fetch shared bank soal", err);
            } finally {
                setSharedBankSoalLoading(false);
            }
        };

        if (isSesiModalOpen) {
            fetchSharedSoal();
        }
    }, [sesiForm.id_mapel, isSesiModalOpen, session]);

    const submitSesiAsesmen = async (event) => {
        event.preventDefault();
        try {
            if (!sesiForm.id_kelas || !sesiForm.id_mapel || !sesiForm.jenis_asesmen) {
                showSuccessPopup('Validasi Gagal', 'Kelas, mata pelajaran, dan jenis asesmen wajib dipilih.', 'error');
                return;
            }

            const soalArr = Object.entries(selectedSoalMap)
                .filter(([id, bobot]) => bobot > 0)
                .map(([id, bobot]) => ({ id_soal: Number(id), bobot_nilai: Number(bobot) }));

            if (soalArr.length === 0) {
                showSuccessPopup('Validasi Gagal', 'Pilih minimal satu soal dan tentukan bobot nilainya.', 'error');
                return;
            }

            if (sesiForm.waktu_mulai && sesiForm.waktu_selesai && new Date(sesiForm.waktu_selesai) <= new Date(sesiForm.waktu_mulai)) {
                showSuccessPopup('Gagal Menyimpan Jadwal', 'Waktu selesai harus setelah waktu mulai.', 'error');
                return;
            }

            if (sesiForm.boleh_ulang && sesiForm.maks_percobaan !== '' && sesiForm.maks_percobaan !== null) {
                const parsedMaks = Number(sesiForm.maks_percobaan);
                if (!Number.isInteger(parsedMaks) || parsedMaks < 2 || parsedMaks > 100) {
                    showSuccessPopup('Validasi Gagal', 'Batas maksimal pengerjaan ulang harus berupa angka bulat antara 2 sampai 100 (atau kosongkan jika tanpa batas).', 'error');
                    return;
                }
            }

            if (sesiForm.jumlah_soal_tampil !== '' && sesiForm.jumlah_soal_tampil !== null) {
                const parsedTampil = Number(sesiForm.jumlah_soal_tampil);
                if (!Number.isInteger(parsedTampil) || parsedTampil < 1 || parsedTampil > soalArr.length) {
                    showSuccessPopup(
                        'Validasi Gagal',
                        `Jumlah soal tampil acak harus berupa angka bulat antara 1 sampai ${soalArr.length} (atau kosongkan untuk menampilkan semua soal).`,
                        'error'
                    );
                    return;
                }
            }

            const isEditing = editingSesiId !== null;

            await apiFetch(isEditing ? `/api/guru/sesi-asesmen/${editingSesiId}` : '/api/guru/sesi-asesmen', session, {
                method: isEditing ? 'PATCH' : 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    id_kelas: Number(sesiForm.id_kelas),
                    id_mapel: Number(sesiForm.id_mapel),
                    tipe_soal: sesiForm.tipe_soal,
                    jenis_asesmen: sesiForm.jenis_asesmen,
                    waktu_mulai: sesiForm.waktu_mulai,
                    waktu_selesai: sesiForm.waktu_selesai,
                    durasi_menit: Number(sesiForm.durasi_menit),
                    target_bobot_total: Number(sesiForm.target_bobot_total) > 0 ? Number(sesiForm.target_bobot_total) : 100,
                    boleh_ulang: sesiForm.boleh_ulang,
                    maks_percobaan: sesiForm.boleh_ulang && sesiForm.maks_percobaan !== '' && sesiForm.maks_percobaan !== null
                        ? Number(sesiForm.maks_percobaan)
                        : null,
                    metode_penilaian: sesiForm.boleh_ulang ? (sesiForm.metode_penilaian === 'terbaru' ? 'terbaru' : 'tertinggi') : 'tertinggi',
                    tampilkan_kunci: sesiForm.tampilkan_kunci,
                    distribusi_paket: !!sesiForm.distribusi_paket,
                    acak_soal: !!sesiForm.acak_soal,
                    acak_opsi: !!sesiForm.acak_opsi,
                    jumlah_soal_tampil: sesiForm.jumlah_soal_tampil !== '' && sesiForm.jumlah_soal_tampil !== null && Number(sesiForm.jumlah_soal_tampil) < soalArr.length
                        ? Number(sesiForm.jumlah_soal_tampil)
                        : null,
                    token: sesiForm.token,
                    soal: soalArr,
                }),
            });

            showSuccessPopup('Berhasil', isEditing ? 'Sesi Asesmen berhasil diperbarui.' : 'Sesi Asesmen berhasil dibuat.');
            sesiModalInitialSnapshotRef.current = null;
            setIsSesiUnsavedExitModalOpen(false);
            setIsSesiModalOpen(false);
            setEditingSesiId(null);
            setSelectedSoalMap({});
            setAutoDistributeBobot(true);
            setSesiForm(createDefaultSesiForm());
            setBankSearch('');
            setBankFilterPaket('');
            setBankFilterLevel('');
            setBankFilterJenis('');
            await reloadWorkspace();
        } catch (exception) {
            showSuccessPopup('Gagal Menyimpan Jadwal', exception.message || 'Gagal menyimpan sesi asesmen.');
        }
    };

    const isSesiFormDirty = useMemo(() => {
        if (!isSesiModalOpen || sesiModalInitialSnapshotRef.current === null) {
            return false;
        }
        return serializeSesiDraft(sesiForm, selectedSoalMap) !== sesiModalInitialSnapshotRef.current;
    }, [isSesiModalOpen, sesiForm, selectedSoalMap]);

    const openCreateSesiModal = () => {
        const freshForm = createDefaultSesiForm();
        const freshSoalMap = {};
        setEditingSesiId(null);
        setSelectedSoalMap(freshSoalMap);
        setAutoDistributeBobot(true);
        setSesiForm(freshForm);
        setBankSearch('');
        setBankFilterPaket('');
        setBankFilterLevel('');
        setBankFilterJenis('');
        setBankFilterMedia('');
        sesiModalInitialSnapshotRef.current = serializeSesiDraft(freshForm, freshSoalMap);
        setIsSesiUnsavedExitModalOpen(false);
        setIsSesiModalOpen(true);
    };

    const forceCloseSesiModal = () => {
        sesiModalInitialSnapshotRef.current = null;
        setIsSesiUnsavedExitModalOpen(false);
        setIsSesiModalOpen(false);
        setEditingSesiId(null);
    };

    const requestCloseSesiModal = () => {
        if (isSesiFormDirty) {
            setIsSesiUnsavedExitModalOpen(true);
            return;
        }
        forceCloseSesiModal();
    };

    useEffect(() => {
        if (!isSesiModalOpen) return undefined;

        const handleKeyDown = (event) => {
            if (event.key !== 'Escape') return;
            if (isSesiUnsavedExitModalOpen) {
                setIsSesiUnsavedExitModalOpen(false);
                return;
            }
            event.preventDefault();
            if (isSesiFormDirty) {
                setIsSesiUnsavedExitModalOpen(true);
            } else {
                forceCloseSesiModal();
            }
        };

        const handleBeforeUnload = (event) => {
            if (!isSesiFormDirty) return;
            event.preventDefault();
            event.returnValue = '';
        };

        window.addEventListener('keydown', handleKeyDown);
        window.addEventListener('beforeunload', handleBeforeUnload);
        return () => {
            window.removeEventListener('keydown', handleKeyDown);
            window.removeEventListener('beforeunload', handleBeforeUnload);
        };
    }, [isSesiModalOpen, isSesiFormDirty, isSesiUnsavedExitModalOpen]);

    const openEditSesiAsesmen = (item) => {
        setEditingSesiId(item.id_sesi);
        setAutoDistributeBobot(false); // Saat edit, pertahankan bobot tersimpan kecuali guru klik Bagi Rata
        const editForm = {
            id_kelas: String(item.id_kelas || ''),
            id_mapel: String(item.id_mapel || ''),
            tipe_soal: item.tipe_soal || '',
            jenis_asesmen: item.jenis_asesmen || 'ujian',
            waktu_mulai: item.waktu_mulai ? new Date(new Date(item.waktu_mulai).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '',
            waktu_selesai: item.waktu_selesai ? new Date(new Date(item.waktu_selesai).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '',
            durasi_menit: item.durasi_menit || 60,
            target_bobot_total: item.target_bobot_total ? Number(item.target_bobot_total) : 100,
            boleh_ulang: !!item.boleh_ulang,
            maks_percobaan: item.boleh_ulang && item.maks_percobaan ? String(item.maks_percobaan) : '',
            metode_penilaian: item.boleh_ulang && item.metode_penilaian === 'terbaru' ? 'terbaru' : 'tertinggi',
            tampilkan_kunci: item.tampilkan_kunci !== undefined ? !!item.tampilkan_kunci : true,
            distribusi_paket: !!item.distribusi_paket,
            acak_soal: !!item.acak_soal,
            acak_opsi: !!item.acak_opsi,
            jumlah_soal_tampil: item.jumlah_soal_tampil ? String(item.jumlah_soal_tampil) : '',
            token: item.token || '',
        };
        setSesiForm(editForm);

        const soalMap = {};
        (item.detail_sesi_soal || []).forEach(ds => {
            soalMap[ds.id_soal] = Number(ds.bobot_nilai);
        });
        setSelectedSoalMap(soalMap);
        sesiModalInitialSnapshotRef.current = serializeSesiDraft(editForm, soalMap);
        setIsSesiUnsavedExitModalOpen(false);
        
        setIsSesiModalOpen(true);
    };

    const handleDeleteSesiAsesmen = (id) => {
        const item = sesiAsesmenHistory.find((s) => s.id_sesi === id) || { id_sesi: id };
        setDeleteModal({ isOpen: true, item, loading: false });
    };

    const closeDeleteModal = () => {
        if (deleteModal.loading) return;
        setDeleteModal({ isOpen: false, item: null, loading: false });
    };

    const confirmDeleteSesiAsesmen = async () => {
        const id = deleteModal.item?.id_sesi;
        if (!id) return;
        setDeleteModal((prev) => ({ ...prev, loading: true }));
        try {
            await apiFetch(`/api/guru/sesi-asesmen/${id}`, session, { method: 'DELETE' });
            setDeleteModal({ isOpen: false, item: null, loading: false });
            showSuccessPopup('Berhasil', 'Jadwal CBT berhasil dihapus.');
            await reloadWorkspace();
        } catch (err) {
            setDeleteModal({ isOpen: false, item: null, loading: false });
            showSuccessPopup('Gagal Menghapus', err.message || 'Jadwal tidak dapat dihapus karena siswa sudah mulai mengerjakan.');
        }
    };

    const handleUnlockSiswa = (id_sesi, id_siswa) => {
        setUnlockModal({ isOpen: true, id_sesi, id_siswa, loading: false });
    };

    const confirmUnlockSiswa = async () => {
        const { id_sesi, id_siswa } = unlockModal;
        setUnlockModal((prev) => ({ ...prev, loading: true }));
        try {
            await apiFetch(`/api/guru/sesi-asesmen/${id_sesi}/unlock/${id_siswa}`, session, { method: 'POST' });
            showSuccessPopup('Berhasil', 'Status ujian siswa berhasil dibuka kuncinya.');
            // Refresh detail modal and keep the current active tab
            fetchSesiDetail(id_sesi, true);
        } catch (err) {
            showSuccessPopup('Gagal Membuka Kunci', err.message || 'Terjadi kesalahan saat membuka kunci.');
        } finally {
            setUnlockModal({ isOpen: false, id_sesi: null, id_siswa: null, loading: false });
        }
    };

    const fetchSesiDetail = async (idSesi, keepTab = false) => {
        requestAction(async () => {
            try {
                setSesiDetailLoading(true);
                if (!keepTab) {
                    setDetailActiveTab('siswa');
                    setExpandedSiswaId(null);
                    setUnvalidatedSiswaIds([]);
                }
                
                const [data, logs] = await Promise.all([
                    apiFetch(`/api/guru/sesi-asesmen/${idSesi}/detail`, session),
                    apiFetch(`/api/guru/sesi-asesmen/${idSesi}/log-pelanggaran`, session).catch(() => [])
                ]);
                
                setSesiDetailData(data);
                setSesiLogs(logs || []);
                const backendUnvalidated = (data?.siswa || [])
                    .filter((s) => Boolean(s.perlu_validasi))
                    .map((s) => s.id_siswa);
                setUnvalidatedSiswaIds(backendUnvalidated);
                setUnvalidatedCountBySesi(prev => ({
                    ...prev,
                    [idSesi]: backendUnvalidated.length,
                }));
            } catch (err) {
                console.error("Failed to fetch sesi detail", err);
                showSuccessPopup('Gagal', err.message || 'Gagal memuat detail sesi.');
            } finally {
                setSesiDetailLoading(false);
            }
        }, { checkUnvalidated: !keepTab, clearUnvalidatedOnConfirm: !keepTab });
    };

    const getSesiStatus = (waktuMulai, waktuSelesai) => {
        const now = new Date();
        const mulai = new Date(waktuMulai);
        const selesai = waktuSelesai ? new Date(waktuSelesai) : null;
        
        if (now < mulai) {
            return { label: 'Akan Datang', color: 'bg-amber-100 text-amber-700 border-amber-200' };
        } else if (selesai && now > selesai) {
            return { label: 'Selesai', color: 'bg-slate-100 text-slate-600 border-slate-200' };
        } else {
            return { label: 'Aktif', color: 'bg-emerald-100 text-emerald-700 border-emerald-200' };
        }
    };

    const canManageSesi = (sesiItem) => {
        if (typeof sesiItem?.can_manage === 'boolean') return sesiItem.can_manage;
        const assignments = workspace?.teaching_assignments || [];
        if (assignments.length === 0) return true;
        return assignments.some(
            (a) => Number(a.id_kelas) === Number(sesiItem?.id_kelas) && Number(a.id_mapel) === Number(sesiItem?.id_mapel)
        );
    };

    const canManageDetail = sesiDetailData?.sesi?.can_manage !== false;

    const cbtMapelOptions = useMemo(() => {
        const map = new Map();
        (workspace.mapel_options || []).forEach((m) => {
            const label = m.nama_lengkap || m.nama_mapel;
            if (m.id_mapel && label) map.set(String(m.id_mapel), label);
        });
        sesiAsesmenHistory.forEach((item) => {
            const label = item.mata_pelajaran?.nama_lengkap || item.mata_pelajaran?.nama_mapel;
            if (item.id_mapel && label && !map.has(String(item.id_mapel))) {
                map.set(String(item.id_mapel), label);
            }
        });
        return [
            { value: '', label: 'Semua Mata Pelajaran' },
            ...Array.from(map.entries())
                .sort((a, b) => a[1].localeCompare(b[1], 'id'))
                .map(([value, label]) => ({ value, label })),
        ];
    }, [workspace.mapel_options, sesiAsesmenHistory]);

    const cbtJenisOptions = useMemo(() => {
        const base = ['ujian', 'pretest', 'posttest'];
        const extra = new Set();
        sesiAsesmenHistory.forEach((item) => {
            const j = String(item.jenis_asesmen || '').trim().toLowerCase();
            if (j && !base.includes(j)) extra.add(j);
        });
        const labelOf = (v) => (v === 'ujian' ? 'Ujian' : v === 'pretest' ? 'Pretest' : v === 'posttest' ? 'Posttest' : v.charAt(0).toUpperCase() + v.slice(1));
        return [
            { value: '', label: 'Semua Jenis Asesmen' },
            ...[...base, ...Array.from(extra).sort()].map((v) => ({ value: v, label: labelOf(v) })),
        ];
    }, [sesiAsesmenHistory]);

    const getSesiUnvalidatedCount = (item) => (
        unvalidatedCountBySesi[item.id_sesi] !== undefined
            ? unvalidatedCountBySesi[item.id_sesi]
            : Number(item.belum_validasi_count || 0)
    );

    const baseFilteredSesiHistory = useMemo(() => {
        const searchLower = cbtSearch.trim().toLowerCase();
        return sesiAsesmenHistory.filter((item) => {
            if (cbtFilterKelas && String(item.id_kelas) !== String(cbtFilterKelas)) return false;
            if (cbtFilterMapel && String(item.id_mapel) !== String(cbtFilterMapel)) return false;
            if (cbtFilterJenis && String(item.jenis_asesmen || '').trim().toLowerCase() !== cbtFilterJenis) return false;
            if (!searchLower) return true;

            const mapel = (item.mata_pelajaran?.nama_lengkap || item.mata_pelajaran?.nama_mapel || '').toLowerCase();
            const kelas = (item.kelas?.nama_kelas || '').toLowerCase();
            const tipeSoal = (item.tipe_soal || '').toLowerCase();
            const tipeAsesmen = (item.jenis_asesmen || '').toLowerCase();
            return mapel.includes(searchLower) || kelas.includes(searchLower) || tipeSoal.includes(searchLower) || tipeAsesmen.includes(searchLower);
        });
    }, [sesiAsesmenHistory, cbtSearch, cbtFilterKelas, cbtFilterMapel, cbtFilterJenis]);

    const cbtStatusCounts = useMemo(() => {
        const counts = { semua: baseFilteredSesiHistory.length, aktif: 0, akan_datang: 0, selesai: 0, perlu_validasi: 0 };
        baseFilteredSesiHistory.forEach((item) => {
            const st = getSesiStatus(item.waktu_mulai, item.waktu_selesai).label;
            if (st === 'Aktif') counts.aktif += 1;
            else if (st === 'Akan Datang') counts.akan_datang += 1;
            else if (st === 'Selesai') counts.selesai += 1;
            if (canManageSesi(item) && getSesiUnvalidatedCount(item) > 0) {
                counts.perlu_validasi += 1;
            }
        });
        return counts;
    }, [baseFilteredSesiHistory, unvalidatedCountBySesi, workspace?.teaching_assignments]);

    const filteredSesiHistory = useMemo(() => {
        if (cbtFilterStatus === 'semua') return baseFilteredSesiHistory;
        return baseFilteredSesiHistory.filter((item) => {
            const st = getSesiStatus(item.waktu_mulai, item.waktu_selesai).label;
            if (cbtFilterStatus === 'aktif') return st === 'Aktif';
            if (cbtFilterStatus === 'akan_datang') return st === 'Akan Datang';
            if (cbtFilterStatus === 'selesai') return st === 'Selesai';
            if (cbtFilterStatus === 'perlu_validasi') return canManageSesi(item) && getSesiUnvalidatedCount(item) > 0;
            return true;
        });
    }, [baseFilteredSesiHistory, cbtFilterStatus, unvalidatedCountBySesi, workspace?.teaching_assignments]);

    const hasActiveCbtFilters = Boolean(
        cbtSearch.trim() !== '' ||
        cbtFilterKelas !== '' ||
        cbtFilterMapel !== '' ||
        cbtFilterJenis !== '' ||
        cbtFilterStatus !== 'semua'
    );

    const resetCbtFilters = () => {
        setCbtSearch('');
        setCbtFilterKelas('');
        setCbtFilterMapel('');
        setCbtFilterJenis('');
        setCbtFilterStatus('semua');
    };

    const filteredDetailSiswa = useMemo(() => {
        if (!sesiDetailData?.siswa) return [];
        let list = [...sesiDetailData.siswa];
        
        if (detailSiswaSearch) {
            const q = detailSiswaSearch.toLowerCase();
            list = list.filter(sw => sw.nama_lengkap?.toLowerCase().includes(q) || sw.nisn?.toLowerCase().includes(q));
        }
        
        if (detailSiswaStatus) {
            if (detailSiswaStatus === 'susulan') {
                list = list.filter(sw => Boolean(sw.akses_susulan));
            } else if (detailSiswaStatus === 'perlu_validasi') {
                list = list.filter(sw => unvalidatedSiswaIds.includes(sw.id_siswa) || Number(sw.menunggu_koreksi_count || 0) > 0);
            } else {
                list = list.filter(sw => sw.status === detailSiswaStatus);
            }
        }
        
        if (detailSiswaSort) {
            list.sort((a, b) => {
                const scoreA = a.total_skor || 0;
                const scoreB = b.total_skor || 0;
                if (detailSiswaSort === 'score_desc') return scoreB - scoreA;
                if (detailSiswaSort === 'score_asc') return scoreA - scoreB;
                return 0;
            });
        }
        return list;
    }, [sesiDetailData, detailSiswaSearch, detailSiswaStatus, detailSiswaSort, unvalidatedSiswaIds]);

    return (
        <DashboardLayout
            navigation={guruNavigation}
            user={session?.user}
            profileHref="/guru/profil"
            onLogout={onLogout}
            title="Jadwal CBT"
            subtitle="Manajemen Jadwal CBT"
        >
            <div className="mx-auto max-w-7xl space-y-6">
                <section className="flex flex-col gap-6">
                    <div className="rounded-2xl sm:rounded-[2.5rem] border border-[#8A2332]/30 bg-gradient-to-br from-[#8A2332] via-primary to-secondary p-4 sm:p-8 sm:p-12 text-white shadow-xl relative overflow-hidden">
                        <div className="absolute top-0 right-0 p-8 opacity-10">
                            <svg xmlns="http://www.w3.org/2000/svg" className="h-48 w-48" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                            </svg>
                        </div>
                        <div className="relative z-10 flex flex-col xl:flex-row justify-between items-start xl:items-center gap-8">
                            <div className="flex-1">
                                <p className="text-xs font-bold uppercase tracking-[0.4em] text-accent">Manajemen Jadwal Ujian</p>
                                <h3 className="mt-3 text-2xl sm:text-3xl font-extrabold tracking-tight text-[#EEDCC8]">Jadwal CBT</h3>
                                <p className="mt-2 max-w-xl text-base text-accent">Buat dan kelola sesi ujian (Computer Based Test) untuk siswa-siswi Anda di sini.</p>
                                <div className="mt-8">
                                    <button
                                        onClick={openCreateSesiModal}
                                        type="button"
                                        className="rounded-full border border-[#EEDCC8]/20 bg-white/10 px-6 py-3 text-sm font-semibold text-[#EEDCC8] shadow-md transition-all hover:bg-white/20 hover:scale-105 backdrop-blur-md whitespace-nowrap"
                                    >
                                        + Buat Jadwal CBT
                                    </button>
                                </div>
                            </div>
                            
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 w-full xl:w-[60%]">
                                <StatCard 
                                    label="Total Jadwal" 
                                    value={loading ? '...' : sesiAsesmenHistory.length} 
                                    description="Semua sesi ujian yang pernah dibuat" 
                                    tone="slate" 
                                    className="!bg-[#EEDCC8] !border-transparent h-full" 
                                    icon={<svg className="h-5 w-5 sm:h-6 sm:w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>}
                                />
                                <StatCard 
                                    label="Ujian Aktif" 
                                    value={loading ? '...' : summary?.cards?.ujian_aktif ?? 0} 
                                    description="Ujian yang sedang berlangsung atau akan datang" 
                                    tone="amber" 
                                    className="!bg-[#EEDCC8] !border-transparent h-full" 
                                    icon={<svg className="h-5 w-5 sm:h-6 sm:w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>}
                                />
                                
                            </div>
                        </div>
                    </div>
                </section>

                <div className="overflow-visible rounded-3xl border border-border bg-white shadow-sm">
                    <div className="border-b border-border px-4 sm:px-5 py-4 space-y-4">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div>
                                <h4 className="text-lg font-semibold text-slate-900">Daftar Jadwal CBT</h4>
                                <p className="text-sm text-slate-500">Daftar sesi asesmen yang telah dibuat.</p>
                            </div>
                            <button
                                onClick={openCreateSesiModal}
                                type="button"
                                className="self-start sm:self-auto rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-primary/85 whitespace-nowrap shadow-sm"
                            >
                                + Buat Jadwal CBT
                            </button>
                        </div>

                        {/* Quick Filter Status Jadwal CBT */}
                        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                            <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Filter status jadwal CBT">
                                {[
                                    { key: 'semua', label: 'Semua', count: cbtStatusCounts.semua, activeClass: 'bg-primary text-white border-primary shadow-sm', badgeActive: 'bg-white/20 text-white', badgeIdle: 'bg-slate-100 text-slate-600' },
                                    { key: 'aktif', label: 'Aktif', count: cbtStatusCounts.aktif, activeClass: 'bg-emerald-600 text-white border-emerald-600 shadow-sm', badgeActive: 'bg-white/20 text-white', badgeIdle: 'bg-emerald-50 text-emerald-700' },
                                    { key: 'akan_datang', label: 'Akan Datang', count: cbtStatusCounts.akan_datang, activeClass: 'bg-amber-600 text-white border-amber-600 shadow-sm', badgeActive: 'bg-white/20 text-white', badgeIdle: 'bg-amber-50 text-amber-700' },
                                    { key: 'selesai', label: 'Selesai', count: cbtStatusCounts.selesai, activeClass: 'bg-slate-700 text-white border-slate-700 shadow-sm', badgeActive: 'bg-white/20 text-white', badgeIdle: 'bg-slate-100 text-slate-600' },
                                    { key: 'perlu_validasi', label: '⚠️ Perlu Validasi', count: cbtStatusCounts.perlu_validasi, activeClass: 'bg-rose-600 text-white border-rose-600 shadow-sm', badgeActive: 'bg-white/20 text-white', badgeIdle: 'bg-rose-50 text-rose-700' },
                                ].map((tab) => {
                                    const isSelected = cbtFilterStatus === tab.key;
                                    return (
                                        <button
                                            key={tab.key}
                                            type="button"
                                            role="tab"
                                            aria-selected={isSelected}
                                            data-testid={`guru-cbt-filter-${tab.key}`}
                                            onClick={() => setCbtFilterStatus(tab.key)}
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
                            {hasActiveCbtFilters && (
                                <button
                                    type="button"
                                    onClick={resetCbtFilters}
                                    data-testid="btn-reset-guru-cbt-filters"
                                    className="inline-flex items-center gap-1 self-start sm:self-auto rounded-full border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 cursor-pointer whitespace-nowrap"
                                >
                                    <span>✕ Reset Filter</span>
                                </button>
                            )}
                        </div>

                        {/* Search + Dropdown Kelas, Mapel, Jenis Asesmen */}
                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-12 lg:items-center">
                            <div className="relative sm:col-span-2 lg:col-span-4">
                                <div className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none">
                                    <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                                    </svg>
                                </div>
                                <input 
                                    type="text" 
                                    placeholder="Cari kelas, mapel, tipe..." 
                                    className="w-full rounded-2xl border border-slate-300 bg-slate-50 py-2.5 pl-9 pr-4 text-sm outline-none transition focus:border-primary focus:bg-white focus:ring-1 focus:ring-primary"
                                    value={cbtSearch}
                                    onChange={(e) => setCbtSearch(e.target.value)}
                                />
                            </div>
                            <div className="lg:col-span-3">
                                <FilterSelect
                                    value={cbtFilterKelas}
                                    onChange={setCbtFilterKelas}
                                    options={[
                                        { value: '', label: 'Semua Kelas' },
                                        ...(workspace.kelas_options || []).map(k => ({ value: k.id_kelas, label: k.nama_kelas }))
                                    ]}
                                    placeholder="Semua Kelas"
                                    icon="🏫"
                                    className="w-full"
                                    accentClass="bg-accent border-accent text-white shadow-md shadow-gold-900"
                                    dropdownAccentClass="bg-accent border-accent text-white shadow-md shadow-gold-900"
                                />
                            </div>
                            <div className="lg:col-span-3">
                                <FilterSelect
                                    value={cbtFilterMapel}
                                    onChange={setCbtFilterMapel}
                                    options={cbtMapelOptions}
                                    placeholder="Semua Mata Pelajaran"
                                    icon="📚"
                                    className="w-full"
                                />
                            </div>
                            <div className="sm:col-span-2 lg:col-span-2">
                                <FilterSelect
                                    value={cbtFilterJenis}
                                    onChange={setCbtFilterJenis}
                                    options={cbtJenisOptions}
                                    placeholder="Semua Jenis Asesmen"
                                    icon="📝"
                                    align="right"
                                    className="w-full"
                                />
                            </div>
                        </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 pt-3 pb-1">
                        <p className="text-[11px] sm:text-xs text-slate-500 italic flex items-center">
                            <svg className="w-3 h-3 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4"></path></svg>
                            <span>Geser tabel ke kanan/kiri untuk melihat detail selengkapnya</span>
                        </p>
                        {sesiAsesmenHistory.length > 0 && (
                            <p className="text-xs font-medium text-slate-500" data-testid="guru-cbt-filter-count">
                                Menampilkan <strong className="text-slate-800">{filteredSesiHistory.length}</strong> dari <strong className="text-slate-800">{sesiAsesmenHistory.length}</strong> jadwal
                            </p>
                        )}
                    </div>
                    <div className="overflow-x-auto">
                        <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                            <thead className="border-b border-border bg-slate-50 text-xs uppercase tracking-[0.2em] text-slate-500">
                                <tr>
                                    <th className="px-5 py-4 font-semibold text-center w-16">No</th>
                                    <th className="px-5 py-4 font-semibold">Label Ujian</th>
                                    <th className="px-5 py-4 font-semibold">Kelas</th>
                                    <th className="px-5 py-4 font-semibold">Mapel</th>
                                    <th className="px-5 py-4 font-semibold">Jenis Asesmen</th>
                                    <th className="px-5 py-4 font-semibold">Waktu Pelaksanaan</th>
                                    <th className="px-5 py-4 font-semibold">Durasi</th>
                                    <th className="px-5 py-4 font-semibold text-center">Ulang</th>
                                    <th className="px-5 py-4 font-semibold text-center">Aksi</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 bg-white">
                                {filteredSesiHistory.map((item, index) => {
                                    const status = getSesiStatus(item.waktu_mulai, item.waktu_selesai);
                                    const isActiveRow = status.label === 'Aktif';
                                    const canManage = canManageSesi(item);
                                    const sesiUnvalidatedCount = unvalidatedCountBySesi[item.id_sesi] !== undefined
                                        ? unvalidatedCountBySesi[item.id_sesi]
                                        : Number(item.belum_validasi_count || 0);
                                    
                                    return (
                                        <tr key={item.id_sesi} className={`align-top transition-colors ${isActiveRow ? 'bg-blue-50/80 hover:bg-blue-50/100' : 'hover:bg-slate-50/70'}`}>
                                            <td className="px-5 py-4 text-center text-slate-500 font-medium">{index + 1}</td>
                                            <td className="px-5 py-4 font-semibold text-slate-900">
                                                <div>{item.tipe_soal}</div>
                                                {!canManage && (
                                                    <span className="mt-1.5 inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[10px] font-bold text-indigo-700 whitespace-nowrap">
                                                        👁 Mode Pantau (Wali Kelas)
                                                    </span>
                                                )}
                                                {canManage && sesiUnvalidatedCount > 0 && (
                                                    <span className="mt-1.5 inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[10px] font-bold text-amber-800 whitespace-nowrap">
                                                        ⚠️ {sesiUnvalidatedCount} Belum Divalidasi
                                                    </span>
                                                )}
                                                {Number(item.susulan_aktif_count || 0) > 0 && (
                                                    <span className="mt-1.5 ml-1 inline-flex items-center gap-1 rounded-full border border-violet-200 bg-violet-50 px-2.5 py-0.5 text-[10px] font-bold text-violet-700 whitespace-nowrap">
                                                        📌 {item.susulan_aktif_count} Susulan Aktif
                                                    </span>
                                                )}
                                                {Number(item.susulan_aktif_count || 0) === 0 && Number(item.susulan_diikuti_count || 0) > 0 && (
                                                    <span className="mt-1.5 ml-1 inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[10px] font-bold text-indigo-700 whitespace-nowrap">
                                                        📌 {item.susulan_diikuti_count} Ikut Susulan
                                                    </span>
                                                )}
                                                {Number(item.jumlah_soal_tampil || 0) > 0 && (
                                                    <span className="mt-1.5 ml-1 inline-flex items-center gap-1 rounded-full border border-teal-200 bg-teal-50 px-2.5 py-0.5 text-[10px] font-bold text-teal-800 whitespace-nowrap">
                                                        🎲 {item.jumlah_soal_tampil}/{item.detail_sesi_soal?.length || '?'} Soal Acak
                                                    </span>
                                                )}
                                            </td>
                                            <td className="px-5 py-4 text-slate-600">{item.kelas?.nama_kelas}</td>
                                            <td className="px-5 py-4 text-slate-600">{item.mata_pelajaran?.nama_lengkap || item.mata_pelajaran?.nama_mapel}</td>
                                            <td className="px-5 py-4 text-slate-600">{item.tipe_soal || '-'} • {item.jenis_asesmen || '-'}</td>
                                            <td className="px-5 py-4 text-slate-600">
                                                <div className="font-medium text-slate-900">{formatDateTimeLabel(item.waktu_mulai)}</div>
                                                {item.waktu_selesai ? <div className="mt-1 text-xs text-rose-600 font-medium">S/d: {formatDateTimeLabel(item.waktu_selesai)}</div> : null}
                                                <div className={`mt-2 inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${status.color}`}>
                                                    {status.label}
                                                </div>
                                            </td>
                                        <td className="px-5 py-4 text-slate-600">{item.durasi_menit} mnt</td>
                                        <td className="px-5 py-4 text-center">
                                            {item.boleh_ulang ? (
                                                <div className="inline-flex flex-col items-center gap-1">
                                                    <span className="inline-flex items-center rounded-full bg-primary/5 px-2.5 py-0.5 text-xs font-semibold text-primary whitespace-nowrap">
                                                        {item.maks_percobaan ? `Maks. ${item.maks_percobaan}x` : 'Boleh (∞)'}
                                                    </span>
                                                    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold border whitespace-nowrap ${
                                                        item.metode_penilaian === 'terbaru'
                                                            ? 'bg-sky-50 text-sky-700 border-sky-200'
                                                            : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                                    }`}>
                                                        {item.metode_penilaian === 'terbaru' ? '🕒 Nilai Terbaru' : '🏆 Nilai Tertinggi'}
                                                    </span>
                                                </div>
                                            ) : (
                                                <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-500">Sekali</span>
                                            )}
                                        </td>
                                        <td className="px-5 py-4 text-right">
                                            <div className="flex items-center justify-end gap-2">
                                                <button onClick={() => fetchSesiDetail(item.id_sesi)} title={canManage ? 'Detail' : 'Pantau Detail (Mode Wali Kelas)'} className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-slate-600 hover:bg-primary/50 hover:text-primary transition-colors">
                                                    <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg>
                                                </button>
                                                {canManage && (
                                                    <>
                                                        <button onClick={() => openEditSesiAsesmen(item)} title="Edit" className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-slate-600 hover:bg-amber-100 hover:text-amber-700 transition-colors">
                                                            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" /></svg>
                                                        </button>
                                                        <button onClick={() => handleDeleteSesiAsesmen(item.id_sesi)} title="Hapus" className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-slate-600 hover:bg-rose-100 hover:text-rose-700 transition-colors">
                                                            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                                                        </button>
                                                    </>
                                                )}
                                            </div>
                                        </td>
                                        </tr>
                                    );
                                })}
                                {!loading && filteredSesiHistory.length === 0 ? (
                                    <tr>
                                        <td colSpan="9" className="px-5 py-8 text-center text-sm text-slate-500">
                                            {hasActiveCbtFilters ? (
                                                <div className="flex flex-col items-center gap-2">
                                                    <span>Tidak ada jadwal CBT yang cocok dengan filter yang dipilih.</span>
                                                    <button
                                                        type="button"
                                                        onClick={resetCbtFilters}
                                                        className="rounded-full border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 cursor-pointer"
                                                    >
                                                        Tampilkan Semua Jadwal
                                                    </button>
                                                </div>
                                            ) : 'Belum ada riwayat jadwal CBT.'}
                                        </td>
                                    </tr>
                                ) : null}
                            </tbody>
                        </table>
                    </div>
                </div>

                {/* Detail Modal */}
                {(sesiDetailData || sesiDetailLoading) && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4" onClick={closeSesiDetail}>
                        <div className="w-full max-w-5xl max-h-[90vh] flex flex-col rounded-3xl bg-white shadow-xl" onClick={(e) => e.stopPropagation()}>
                            {sesiDetailLoading ? (
                                <div className="flex items-center justify-center py-20">
                                    <div className="h-10 w-10 animate-spin rounded-full border-b-2 border-t-2 border-blue-600"></div>
                                </div>
                            ) : sesiDetailData ? (
                                <>
                                    <div className="border-b border-border px-6 py-5 flex justify-between items-center shrink-0">
                                        <div>
                                            <h3 className="text-xl font-bold text-slate-900">
                                                Detail: {sesiDetailData.sesi.tipe_soal?.toUpperCase()} - {sesiDetailData.sesi.mata_pelajaran} ({formatDateTimeLabel(sesiDetailData.sesi.waktu_mulai)})
                                            </h3>
                                            <p className="text-sm text-slate-500 capitalize flex flex-wrap items-center gap-2 mt-0.5">
                                                <span>{sesiDetailData.sesi.jenis_asesmen} — {sesiDetailData.sesi.kelas}</span>
                                                {!canManageDetail && (
                                                    <span className="normal-case inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[11px] font-bold text-indigo-700">
                                                        👁 Mode Pantau (Wali Kelas)
                                                    </span>
                                                )}
                                                {sesiDetailData.sesi.token && (
                                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-primary/10 text-primary rounded-md font-mono text-xs font-bold border border-primary/20">
                                                        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" /></svg>
                                                        Token: {sesiDetailData.sesi.token}
                                                    </span>
                                                )}
                                            </p>
                                        </div>
                                        <button type="button" aria-label="Tutup detail sesi" onClick={closeSesiDetail} className="text-2xl text-slate-400 hover:text-slate-600">&times;</button>
                                    </div>
                                    <div className="p-6 space-y-6 overflow-y-auto">
                                        {!canManageDetail && (
                                            <div className="flex items-start gap-2.5 rounded-2xl border border-indigo-200 bg-indigo-50/70 px-4 py-3 text-xs text-indigo-900">
                                                <span className="text-base leading-none mt-0.5">👁</span>
                                                <p className="leading-relaxed">
                                                    <strong>Mode Pantau (Wali Kelas):</strong> Anda melihat sesi CBT milik guru mata pelajaran lain di kelas perwalian Anda. Anda dapat memantau progres &amp; nilai siswa serta membuka kunci (<em>unlock</em>) pelanggaran CBT, namun tidak dapat mengubah jadwal, mengunduh naskah soal PDF, atau mengubah skor penilaian.
                                                </p>
                                            </div>
                                        )}
                                        {/* Download / Export */}
                                        {(() => {
                                            const totalSudah = Number(sesiDetailData.statistik?.sudah_mengerjakan || 0);
                                            const totalSiswa = Number(sesiDetailData.statistik?.total_siswa || (sesiDetailData.siswa || []).length || 0);
                                            const hasPeserta = totalSudah > 0;

                                            return (
                                                <div className="flex flex-col gap-3 rounded-2xl border border-border bg-slate-50/60 p-4">
                                                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                                                        <div className="max-w-xl">
                                                            <p className="text-sm font-bold text-slate-800">Unduh Dokumen Sesi</p>
                                                            <p className="text-xs text-slate-500">Cetak soal untuk pembahasan di kelas, atau unduh analisis jawaban per soal (1 = benar, 0 = salah, esai berisi jawaban siswa).</p>
                                                            {(sesiDetailData.sesi?.multi_paket_aktif || sesiDetailData.sesi?.acak_soal || (Number(sesiDetailData.sesi?.jumlah_soal_tampil || 0) > 0 && Number(sesiDetailData.sesi.jumlah_soal_tampil) < sesiDetailData.soal.length)) && (
                                                                <p className="mt-1.5 text-[11px] leading-relaxed text-indigo-700 break-words">
                                                                    {sesiDetailData.sesi?.multi_paket_aktif && <>📦 Dokumen dipisah per paket ({(sesiDetailData.sesi?.paket_groups || []).map((g) => g.nama).join(', ')}). </>}
                                                                    {Number(sesiDetailData.sesi?.jumlah_soal_tampil || 0) > 0 && Number(sesiDetailData.sesi.jumlah_soal_tampil) < sesiDetailData.soal.length && (
                                                                        <>🎲 Setiap siswa mengerjakan <strong>{sesiDetailData.sesi.jumlah_soal_tampil} soal acak</strong> dari pool {sesiDetailData.soal.length} soal; soal yang tidak muncul ditandai "-" di Excel. </>
                                                                    )}
                                                                    {(sesiDetailData.sesi?.acak_soal || (Number(sesiDetailData.sesi?.jumlah_soal_tampil || 0) > 0 && Number(sesiDetailData.sesi.jumlah_soal_tampil) < sesiDetailData.soal.length)) && <>🔀 Nomor soal = nomor master; urutan tampil tiap siswa ada di sheet "Urutan Soal per Siswa".</>}
                                                                </p>
                                                            )}
                                                        </div>
                                                        <div className="flex flex-wrap items-center gap-2">
                                                            {canManageDetail && (
                                                                <>
                                                                    <button
                                                                        id="btn-kelola-susulan"
                                                                        type="button"
                                                                        onClick={() => openSusulanModal(null)}
                                                                        className="inline-flex items-center gap-1.5 rounded-xl border border-violet-300 bg-violet-50 px-4 py-2 text-xs font-bold text-violet-800 shadow-sm transition hover:bg-violet-100 active:scale-95"
                                                                    >
                                                                        <span>📌 Kelola Akses Susulan</span>
                                                                        {(Number(sesiDetailData.sesi?.susulan_aktif_count || 0) > 0 || Number(sesiDetailData.sesi?.susulan_diikuti_count || 0) > 0) && (
                                                                            <span className="rounded-full bg-violet-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                                                                                {Number(sesiDetailData.sesi?.susulan_aktif_count || 0) > 0
                                                                                    ? `${sesiDetailData.sesi.susulan_aktif_count} aktif`
                                                                                    : `${sesiDetailData.sesi.susulan_diikuti_count}`}
                                                                            </span>
                                                                        )}
                                                                    </button>
                                                                    <button
                                                                        id="btn-download-soal-pdf"
                                                                        type="button"
                                                                        disabled={downloadingPdf !== null}
                                                                        onClick={() => handleDownloadSoalPdf(false)}
                                                                        className="inline-flex items-center gap-2 rounded-xl border border-rose-200 bg-white px-4 py-2 text-xs font-bold text-rose-700 shadow-sm transition hover:bg-rose-50 disabled:opacity-60 active:scale-95"
                                                                    >
                                                                        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3M6 20h12a2 2 0 002-2V8l-6-6H6a2 2 0 00-2 2v14a2 2 0 002 2z" /></svg>
                                                                        {downloadingPdf === 'siswa' ? 'Menyiapkan...' : 'Soal (PDF)'}
                                                                    </button>
                                                                    <button
                                                                        id="btn-download-soal-kunci-pdf"
                                                                        type="button"
                                                                        disabled={downloadingPdf !== null}
                                                                        onClick={() => handleDownloadSoalPdf(true)}
                                                                        className="inline-flex items-center gap-2 rounded-xl border border-rose-200 bg-white px-4 py-2 text-xs font-bold text-rose-700 shadow-sm transition hover:bg-rose-50 disabled:opacity-60 active:scale-95"
                                                                    >
                                                                        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" /></svg>
                                                                        {downloadingPdf === 'kunci' ? 'Menyiapkan...' : 'Soal + Kunci (PDF)'}
                                                                    </button>
                                                                </>
                                                            )}
                                                            <button
                                                                id="btn-download-analisis-excel"
                                                                type="button"
                                                                onClick={handleDownloadAnalisisExcel}
                                                                title={hasPeserta ? 'Unduh analisis butir soal Excel' : 'Klik untuk informasi: belum ada data siswa yang mengerjakan'}
                                                                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold shadow-sm transition active:scale-95 ${
                                                                    hasPeserta
                                                                        ? 'bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer'
                                                                        : 'bg-emerald-50 text-emerald-800 border border-emerald-300 hover:bg-emerald-100 hover:border-emerald-400 cursor-pointer'
                                                                }`}
                                                            >
                                                                {hasPeserta ? (
                                                                    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18M3 14h18M10 3v18M14 3v18M5 3h14a2 2 0 012 2v14a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2z" /></svg>
                                                                ) : (
                                                                    <svg className="h-4 w-4 text-amber-600 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                                                                    </svg>
                                                                )}
                                                                <span>Analisis Soal (Excel)</span>
                                                                {!hasPeserta && (
                                                                    <span className="rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                                                                        Belum Ada Data
                                                                    </span>
                                                                )}
                                                            </button>
                                                        </div>
                                                    </div>

                                                    {!hasPeserta && (
                                                        <div className="flex items-start gap-2 rounded-xl border border-amber-200/90 bg-amber-50/90 p-2.5 text-xs text-amber-800">
                                                            <svg className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                                                            </svg>
                                                            <span className="leading-relaxed">
                                                                <strong>Perhatian:</strong> Berkas <strong>Analisis Soal (Excel)</strong> memerlukan data pengerjaan siswa. Saat ini baru <strong>0 dari {totalSiswa} siswa</strong> yang mengumpulkan ujian. Klik tombol di atas untuk info lebih lanjut.
                                                            </span>
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })()}

                                        {/* Statistik */}
                                        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
                                            <div className="rounded-2xl bg-primary/5 px-4 py-4 text-center">
                                                <p className="text-xl font-bold text-primary">{sesiDetailData.statistik.total_siswa}</p>
                                                <p className="text-xs text-primary/70">Total Siswa</p>
                                            </div>
                                            <div className="rounded-2xl bg-emerald-50 px-4 py-4 text-center">
                                                <p className="text-xl font-bold text-emerald-700">{sesiDetailData.statistik.sudah_mengerjakan}</p>
                                                <p className="text-xs text-emerald-500">Sudah</p>
                                            </div>
                                            <div className="rounded-2xl bg-rose-50 px-4 py-4 text-center">
                                                <p className="text-xl font-bold text-rose-700">{sesiDetailData.statistik.belum_mengerjakan}</p>
                                                <p className="text-xs text-rose-500">Belum</p>
                                            </div>
                                            <div className="rounded-2xl bg-amber-50 px-4 py-4 text-center">
                                                <p className="text-xl font-bold text-amber-700">{sesiDetailData.statistik.rata_rata_skor}</p>
                                                <p className="text-xs text-amber-500">Rata-Rata</p>
                                            </div>
                                            <div className="rounded-2xl bg-primary/5 px-4 py-4 text-center">
                                                <p className="text-xl font-bold text-primary">{sesiDetailData.statistik.skor_tertinggi}</p>
                                                <p className="text-xs text-primary/70">Tertinggi</p>
                                            </div>
                                            <div className="rounded-2xl bg-slate-100 px-4 py-4 text-center">
                                                <p className="text-xl font-bold text-slate-700">{sesiDetailData.statistik.skor_terendah}</p>
                                                <p className="text-xs text-slate-500">Terendah</p>
                                            </div>
                                        </div>

                                        {/* Daftar Soal */}
                                        <details className="group rounded-2xl border border-border">
                                            <summary className="cursor-pointer px-5 py-4 font-semibold text-slate-800 flex items-center justify-between flex-wrap gap-2">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <span>📋 Daftar Soal ({sesiDetailData.soal.length} soal — Target Bobot Sesi: {sesiDetailData.total_bobot})</span>
                                                    {sesiDetailData.sesi?.distribusi_paket && (
                                                        <span className="inline-flex items-center gap-1 rounded-full bg-violet-100 px-2.5 py-0.5 text-xs font-bold text-violet-700 border border-violet-200">
                                                            📦 Multi-Paket Otomatis
                                                        </span>
                                                    )}
                                                    {sesiDetailData.sesi?.acak_soal && (
                                                        <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 px-2.5 py-0.5 text-xs font-bold text-indigo-700 border border-indigo-200">
                                                            🔀 Acak Urutan Soal
                                                        </span>
                                                    )}
                                                    {sesiDetailData.sesi?.acak_opsi && (
                                                        <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2.5 py-0.5 text-xs font-bold text-sky-700 border border-sky-200">
                                                            🔀 Acak Opsi Jawaban
                                                        </span>
                                                    )}
                                                    {Number(sesiDetailData.sesi?.jumlah_soal_tampil || 0) > 0 && Number(sesiDetailData.sesi.jumlah_soal_tampil) < sesiDetailData.soal.length && (
                                                        <span className="inline-flex items-center gap-1 rounded-full bg-teal-100 px-2.5 py-0.5 text-xs font-bold text-teal-800 border border-teal-200">
                                                            🎲 Acak {sesiDetailData.sesi.jumlah_soal_tampil} dari {sesiDetailData.soal.length} Soal
                                                        </span>
                                                    )}
                                                </div>
                                                <span className="text-slate-400 group-open:rotate-180 transition">▼</span>
                                            </summary>
                                            <div className="border-t border-border px-5 py-4 space-y-3">
                                                {sesiDetailData.soal.map((s, idx) => (
                                                    <div key={s.id_detail} className="rounded-xl border border-slate-100 bg-slate-50/50 p-4">
                                                        <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                                                            <div className="flex flex-wrap items-center gap-2">
                                                                <span className="text-sm font-bold text-slate-700">Soal {idx + 1} <span className="font-normal text-slate-400">({s.jenis_soal})</span></span>
                                                                {(s.jenis_soal === 'esai' || s.jenis_soal === 'essay') && s.use_ai_grading === false && (
                                                                    <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 border border-amber-200 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                                                                        ✍️ Koreksi Manual
                                                                    </span>
                                                                )}
                                                                {s.paket_soal && (
                                                                    <span className="inline-flex items-center gap-1 rounded-md bg-violet-50 border border-violet-200 px-2 py-0.5 text-[10px] font-bold text-violet-700">
                                                                        📦 {s.paket_soal}
                                                                    </span>
                                                                )}
                                                                {s.gambar_soal && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => setZoomedImageUrl(getMediaUrl(s.gambar_soal_url || s.gambar_soal))}
                                                                        className="inline-flex items-center gap-1 rounded-md bg-sky-50 border border-sky-200 px-2 py-0.5 text-[10px] font-semibold text-sky-700 hover:bg-sky-100 transition cursor-pointer shadow-2xs"
                                                                        title="Klik untuk melihat pratinjau gambar"
                                                                    >
                                                                        🖼️ Gambar
                                                                    </button>
                                                                )}
                                                                {s.audio_soal && (
                                                                    <span 
                                                                        className="inline-flex items-center gap-1 rounded-md bg-indigo-50 border border-indigo-200 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 shadow-2xs"
                                                                        title={`Audio Pendukung Soal${s.batas_putar_audio ? ` (Maksimal putar ${s.batas_putar_audio}x)` : ' (Bebas putar tanpa batas)'}`}
                                                                    >
                                                                        🎵 Audio {s.batas_putar_audio ? `(${s.batas_putar_audio}x)` : '(∞)'}
                                                                    </span>
                                                                )}
                                                            </div>
                                                            <span className="text-xs font-medium text-slate-500">Bobot: {s.bobot_nilai}</span>
                                                        </div>
                                                        <p className="text-sm text-slate-600 whitespace-pre-wrap"><MathText text={s.isi_soal} /></p>
                                                        <div className="mt-1 text-xs text-emerald-600 font-medium whitespace-pre-wrap">
                                                            <span>Kunci: </span>
                                                            {(s.jenis_soal === 'esai' || s.jenis_soal === 'essay') ? (
                                                                <div className="mt-1">
                                                                    <MathEssayAnswerDisplay text={formatKunciOrJawaban(s.jenis_soal, s.kunci_jawaban)} />
                                                                </div>
                                                            ) : (
                                                                <MathText text={formatKunciOrJawaban(s.jenis_soal, s.kunci_jawaban)} />
                                                            )}
                                                        </div>
                                                        {(s.jenis_soal === 'esai' || s.jenis_soal === 'essay') && s.keywords && (
                                                            <p className="mt-1 text-xs text-indigo-600 font-medium whitespace-pre-wrap">Kata Kunci: {(() => { 
                                                                if (Array.isArray(s.keywords)) return s.keywords.join(', ');
                                                                try { const arr = JSON.parse(s.keywords); if (Array.isArray(arr)) return arr.join(', '); } catch {} 
                                                                return s.keywords; 
                                                            })()}</p>
                                                        )}
                                                    </div>
                                                ))}
                                            </div>
                                        </details>

                                        {/* Tabs Modal */}
                                        <div className="flex border-b border-border mt-4">
                                            <button 
                                                type="button"
                                                onClick={() => handleSwitchDetailTab('siswa')}
                                                className={`px-6 py-3 text-sm font-bold transition-colors border-b-2 ${detailActiveTab === 'siswa' ? 'border-primary text-primary' : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300'}`}
                                            >
                                                👥 Status Siswa
                                            </button>
                                            <button 
                                                type="button"
                                                onClick={() => handleSwitchDetailTab('log')}
                                                className={`px-6 py-3 text-sm font-bold transition-colors border-b-2 ${detailActiveTab === 'log' ? 'border-primary text-primary' : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300'}`}
                                            >
                                                ⚠️ Log Pelanggaran CBT
                                                {sesiLogs.length > 0 && (
                                                    <span className="ml-2 inline-flex items-center justify-center rounded-full bg-rose-100 px-2 py-0.5 text-xs font-bold text-rose-600">
                                                        {sesiLogs.length}
                                                    </span>
                                                )}
                                            </button>
                                        </div>

                                        {/* Daftar Siswa Tab */}
                                        {detailActiveTab === 'siswa' && (
                                            <div>
                                            
                                            <div className="flex flex-col sm:flex-row gap-3 mb-4">
                                                <input 
                                                    type="text" 
                                                    placeholder="Cari nama atau NISN..." 
                                                    value={detailSiswaSearch}
                                                    onChange={(e) => setDetailSiswaSearch(e.target.value)}
                                                    className="flex-1 rounded-2xl border border-slate-300 px-4 py-2 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20"
                                                />
                                                <div className="flex flex-wrap gap-2">
                                                    <FilterSelect
                                                        value={detailSiswaStatus}
                                                        onChange={setDetailSiswaStatus}
                                                        placeholder="Semua Status"
                                                        options={[
                                                            { value: '', label: 'Semua Status' },
                                                            { value: 'sudah', label: 'Sudah Mengerjakan' },
                                                            { value: 'belum', label: 'Belum Mengerjakan' },
                                                            { value: 'perlu_validasi', label: '⚠️ Perlu Validasi / Esai Manual' },
                                                            { value: 'susulan', label: 'Peserta Susulan' },
                                                        ]}
                                                        align="left"
                                                    />
                                                    <FilterSelect
                                                        value={detailSiswaSort}
                                                        onChange={setDetailSiswaSort}
                                                        placeholder="Urutkan Default"
                                                        options={[
                                                            { value: '', label: 'Urutkan Default' },
                                                            { value: 'score_desc', label: 'Skor Tertinggi' },
                                                            { value: 'score_asc', label: 'Skor Terendah' },
                                                        ]}
                                                        align="right"
                                                    />
                                                    {(detailSiswaSearch || detailSiswaStatus || detailSiswaSort) && (
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                setDetailSiswaSearch('');
                                                                setDetailSiswaStatus('');
                                                                setDetailSiswaSort('');
                                                            }}
                                                            className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 transition cursor-pointer whitespace-nowrap"
                                                        >
                                                            ✕ Reset
                                                        </button>
                                                    )}
                                                </div>
                                            </div>

                                            <p className="text-[11px] sm:text-xs text-slate-500 mb-2 italic flex items-center">
                                                <svg className="w-3 h-3 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4"></path></svg>
                                                Geser tabel ke kanan/kiri untuk melihat detail selengkapnya
                                            </p>
                                            <div className="overflow-x-auto rounded-2xl border border-border">
                                                <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                                                    <thead className="bg-slate-50 text-xs uppercase tracking-[0.15em] text-slate-500">
                                                        <tr>
                                                            <th className="px-4 py-3 font-semibold">Nama</th>
                                                            <th className="px-4 py-3 font-semibold">NISN</th>
                                                            <th className="px-4 py-3 font-semibold">Status</th>
                                                            <th className="px-4 py-3 font-semibold">Skor</th>
                                                            <th className="px-4 py-3 font-semibold">Benar</th>
                                                            <th className="px-4 py-3 font-semibold text-right">Aksi</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody className="divide-y divide-slate-100">
                                                        {filteredDetailSiswa.map((sw) => (
                                                            <React.Fragment key={sw.id_siswa}>
                                                                <tr className="hover:bg-slate-50/70">
                                                                    <td className="px-4 py-3 font-semibold text-slate-900">{sw.nama_lengkap}</td>
                                                                    <td className="px-4 py-3 text-slate-500">{sw.nisn}</td>
                                                                    <td className="px-4 py-3">
                                                                        <div className="flex flex-col gap-1 items-start">
                                                                            <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${sw.is_locked ? 'bg-rose-100 text-rose-700 border border-rose-200' : sw.status === 'sudah' ? 'bg-emerald-100/80 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                                                                                {sw.is_locked ? (
                                                                                    <>
                                                                                        <svg className="w-3.5 h-3.5 flex-shrink-0 text-rose-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                                                                                        </svg>
                                                                                        Terkunci
                                                                                    </>
                                                                                ) : sw.status === 'sudah' ? (
                                                                                    <>
                                                                                        <svg className="w-3.5 h-3.5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                                                                                        </svg>
                                                                                        Sudah
                                                                                    </>
                                                                                ) : (
                                                                                    <>
                                                                                        <svg className="w-3.5 h-3.5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M20 12H4" />
                                                                                        </svg>
                                                                                        Belum
                                                                                    </>
                                                                                )}
                                                                            </span>
                                                                            {sw.paket_aktif && (
                                                                                <span className="inline-flex items-center gap-1 rounded-md bg-violet-50 px-2 py-0.5 text-[11px] font-bold text-violet-700 border border-violet-200">
                                                                                    📦 {sw.paket_aktif}
                                                                                </span>
                                                                            )}
                                                                            {sw.status === 'sudah' && (
                                                                                <span className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700 border border-blue-200">
                                                                                    <svg className="w-3 h-3 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                                                                                    </svg>
                                                                                    {sw.jumlah_percobaan || 1}{sesiDetailData.sesi?.boleh_ulang && sesiDetailData.sesi?.maks_percobaan ? `/${sesiDetailData.sesi.maks_percobaan}` : ''}x Pengerjaan
                                                                                </span>
                                                                            )}
                                                                            {sw.menunggu_koreksi_count > 0 && (
                                                                                <span className="inline-flex items-center gap-1 rounded-md bg-sky-50 px-2 py-0.5 text-[11px] font-bold text-sky-800 border border-sky-200 whitespace-nowrap">
                                                                                    ⏳ {sw.menunggu_koreksi_count} Esai Manual
                                                                                </span>
                                                                            )}
                                                                            {unvalidatedSiswaIds.includes(sw.id_siswa) && (
                                                                                <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-700 border border-amber-300">
                                                                                    ⚠️ Belum Divalidasi
                                                                                </span>
                                                                            )}
                                                                            {sw.akses_susulan?.pernah_ikut_susulan && (
                                                                                <span
                                                                                    className="inline-flex items-center gap-1 rounded-md bg-violet-100 px-2 py-0.5 text-[11px] font-bold text-violet-800 border border-violet-300 whitespace-nowrap"
                                                                                    title={`Mengikuti ujian susulan pada ${formatDateTimeLabel(sw.akses_susulan.diikuti_pada)}${sw.akses_susulan.catatan ? ` • Catatan: ${sw.akses_susulan.catatan}` : ''}`}
                                                                                >
                                                                                    📌 Ikut Susulan
                                                                                </span>
                                                                            )}
                                                                            {sw.akses_susulan?.status_susulan === 'aktif' && (
                                                                                <span
                                                                                    className="inline-flex items-center gap-1 rounded-md bg-teal-50 px-2 py-0.5 text-[11px] font-bold text-teal-800 border border-teal-200 whitespace-nowrap"
                                                                                    title={`Akses susulan aktif: ${formatDateTimeLabel(sw.akses_susulan.waktu_mulai_susulan)} s/d ${formatDateTimeLabel(sw.akses_susulan.waktu_selesai_susulan)}${sw.akses_susulan.catatan ? ` • ${sw.akses_susulan.catatan}` : ''}`}
                                                                                >
                                                                                    🔓 Susulan Aktif
                                                                                </span>
                                                                            )}
                                                                            {sw.akses_susulan?.status_susulan === 'terjadwal' && (
                                                                                <span
                                                                                    className="inline-flex items-center gap-1 rounded-md bg-sky-50 px-2 py-0.5 text-[11px] font-bold text-sky-800 border border-sky-200 whitespace-nowrap"
                                                                                    title={`Dijadwalkan susulan: ${formatDateTimeLabel(sw.akses_susulan.waktu_mulai_susulan)} s/d ${formatDateTimeLabel(sw.akses_susulan.waktu_selesai_susulan)}${sw.akses_susulan.catatan ? ` • ${sw.akses_susulan.catatan}` : ''}`}
                                                                                >
                                                                                    🕒 Susulan Terjadwal
                                                                                </span>
                                                                            )}
                                                                            {sw.akses_susulan?.status_susulan === 'berakhir' && !sw.akses_susulan?.pernah_ikut_susulan && (
                                                                                <span
                                                                                    className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 border border-slate-300 whitespace-nowrap"
                                                                                    title={`Jadwal susulan telah berakhir (${formatDateTimeLabel(sw.akses_susulan.waktu_selesai_susulan)}) tanpa dikerjakan`}
                                                                                >
                                                                                    ⌛ Susulan Berakhir
                                                                                </span>
                                                                            )}
                                                                        </div>
                                                                    </td>
                                                                    <td className="px-4 py-3 text-slate-600">
                                                                        {sw.status === 'sudah' ? (() => {
                                                                            const isTerbaruMode = sesiDetailData.sesi?.metode_penilaian === 'terbaru';
                                                                            const usedAttemptNum = sw.percobaan_dipakai ?? sw.percobaan_tertinggi ?? (
                                                                                isTerbaruMode
                                                                                    ? sw.riwayat_percobaan?.[sw.riwayat_percobaan.length - 1]?.percobaan_ke
                                                                                    : sw.riwayat_percobaan?.reduce((prev, curr) => (Number(curr.total_skor) >= Number(prev.total_skor) ? curr : prev), sw.riwayat_percobaan[0])?.percobaan_ke
                                                                            );
                                                                            return (
                                                                             <div>
                                                                                <div className="flex items-center gap-1.5">
                                                                                    <span className="font-semibold text-slate-900">{sw.total_skor}/{sw.total_bobot_siswa || sesiDetailData.total_bobot}</span>
                                                                                    {sw.riwayat_percobaan && sw.riwayat_percobaan.length > 1 && (
                                                                                        <span
                                                                                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full border ${
                                                                                                isTerbaruMode
                                                                                                    ? 'text-sky-700 bg-sky-100 border-sky-200'
                                                                                                    : 'text-emerald-700 bg-emerald-100 border-emerald-200'
                                                                                            }`}
                                                                                            title={isTerbaruMode ? 'Nilai percobaan terbaru yang digunakan untuk penilaian' : 'Nilai tertinggi yang digunakan untuk penilaian'}
                                                                                        >
                                                                                            {isTerbaruMode ? 'Terbaru' : 'Tertinggi'}
                                                                                        </span>
                                                                                    )}
                                                                                </div>
                                                                                {sw.riwayat_percobaan && sw.riwayat_percobaan.length > 1 && (
                                                                                    <div className="mt-1 flex flex-col gap-0.5">
                                                                                        <span className="text-[10px] text-slate-400 font-medium">Nilai Percobaan:</span>
                                                                                        <div className="flex flex-wrap gap-1">
                                                                                            {sw.riwayat_percobaan.map((p) => {
                                                                                                const isUsed = usedAttemptNum !== undefined && usedAttemptNum !== null
                                                                                                    ? p.percobaan_ke === usedAttemptNum
                                                                                                    : Number(p.total_skor) === Number(sw.total_skor);
                                                                                                return (
                                                                                                    <span 
                                                                                                        key={p.percobaan_ke} 
                                                                                                        className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                                                                                            isUsed 
                                                                                                                ? (isTerbaruMode
                                                                                                                    ? 'bg-sky-100 text-sky-800 border border-sky-300 font-bold'
                                                                                                                    : 'bg-emerald-100 text-emerald-800 border border-emerald-300 font-bold')
                                                                                                                : 'bg-slate-100 text-slate-700 border border-slate-200'
                                                                                                        }`}
                                                                                                        title={`Percobaan ke-${p.percobaan_ke}: ${p.total_skor}/${p.total_bobot} • ${p.jumlah_benar} Benar${isUsed ? (isTerbaruMode ? ' (Nilai Terbaru Digunakan)' : ' (Nilai Tertinggi Digunakan)') : ''}`}
                                                                                                    >
                                                                                                        P{p.percobaan_ke}: {p.total_skor}{isUsed ? ' ★' : ''}
                                                                                                    </span>
                                                                                                );
                                                                                            })}
                                                                                        </div>
                                                                                    </div>
                                                                                )}
                                                                            </div>
                                                                            );
                                                                        })() : '-'}
                                                                    </td>
                                                                    <td className="px-4 py-3 text-slate-600">{sw.status === 'sudah' ? `${sw.jumlah_benar}/${sw.jumlah_soal_siswa || sesiDetailData.soal.length}` : '-'}</td>
                                                                    <td className="px-4 py-3 text-right">
                                                                        <div className="flex items-center justify-end gap-1.5">
                                                                            {sw.is_locked && (
                                                                                <button
                                                                                    onClick={() => handleUnlockSiswa(sesiDetailData.sesi.id_sesi, sw.id_siswa)}
                                                                                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 transition border border-emerald-200"
                                                                                    title="Buka kunci ujian siswa"
                                                                                >
                                                                                    <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 11V7a4 4 0 118 0m-4 8v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2z" /></svg>
                                                                                    Buka Kunci
                                                                                </button>
                                                                            )}
                                                                            {canManageDetail && (
                                                                                <button
                                                                                    type="button"
                                                                                    onClick={() => openSusulanModal(sw)}
                                                                                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition border whitespace-nowrap ${
                                                                                        sw.akses_susulan?.status_susulan === 'aktif' || sw.akses_susulan?.status_susulan === 'terjadwal'
                                                                                            ? 'bg-violet-100 text-violet-800 border-violet-300 hover:bg-violet-200'
                                                                                            : 'bg-violet-50 text-violet-700 border-violet-200 hover:bg-violet-100'
                                                                                    }`}
                                                                                    title={sw.akses_susulan?.is_aktif ? 'Ubah atau cabut akses ujian susulan' : 'Buka akses ujian susulan khusus siswa ini'}
                                                                                >
                                                                                    {sw.akses_susulan?.status_susulan === 'aktif' || sw.akses_susulan?.status_susulan === 'terjadwal' ? '✏️ Susulan' : '🔓 Susulan'}
                                                                                </button>
                                                                            )}
                                                                            {sw.status === 'sudah' && (
                                                                                <button
                                                                                    type="button"
                                                                                    onClick={() => requestAction(
                                                                                        () => setExpandedSiswaId(expandedSiswaId === sw.id_siswa ? null : sw.id_siswa),
                                                                                        {
                                                                                            checkUnvalidated: expandedSiswaId !== null,
                                                                                            siswaId: expandedSiswaId,
                                                                                            clearUnvalidatedOnConfirm: false,
                                                                                        }
                                                                                    )}
                                                                                    className="inline-flex items-center justify-center rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-primary/60 focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-1"
                                                                                >
                                                                                    {expandedSiswaId === sw.id_siswa ? 'Tutup' : 'Lihat Jawaban'}
                                                                                </button>
                                                                            )}
                                                                        </div>
                                                                    </td>
                                                                </tr>
                                                                {expandedSiswaId === sw.id_siswa && sw.detail_jawaban && (() => {
                                                                    const isTerbaruMode = sesiDetailData.sesi?.metode_penilaian === 'terbaru';
                                                                    const highestAttemptNum = sw.percobaan_dipakai ?? sw.percobaan_tertinggi ?? (
                                                                        isTerbaruMode
                                                                            ? sw.riwayat_percobaan?.[sw.riwayat_percobaan.length - 1]?.percobaan_ke
                                                                            : sw.riwayat_percobaan?.reduce((prev, curr) => (Number(curr.total_skor) > Number(prev.total_skor) ? curr : prev), sw.riwayat_percobaan[0])?.percobaan_ke
                                                                    );
                                                                    const currentAttemptNum = selectedAttemptBySiswa[sw.id_siswa] ?? (highestAttemptNum || sw.riwayat_percobaan?.length || 1);
                                                                    const activeAttempt = sw.riwayat_percobaan?.find(p => p.percobaan_ke === currentAttemptNum) || sw.riwayat_percobaan?.[sw.riwayat_percobaan.length - 1];
                                                                    const isViewingLatest = activeAttempt && activeAttempt.percobaan_ke === sw.riwayat_percobaan?.length;
                                                                    const isViewingHighest = activeAttempt && activeAttempt.percobaan_ke === highestAttemptNum;

                                                                    return (
                                                                        <tr>
                                                                            <td colSpan="6" className="bg-slate-50 px-4 py-4">
                                                                                {sw.riwayat_percobaan && sw.riwayat_percobaan.length > 1 && (
                                                                                    <div className="mb-4 rounded-xl border border-blue-200 bg-blue-50/70 p-3 sm:p-4">
                                                                                        <div className="flex items-center justify-between mb-2">
                                                                                            <h4 className="text-xs font-bold uppercase tracking-wider text-blue-900 flex items-center gap-1.5">
                                                                                                <svg className="w-4 h-4 text-blue-700" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                                                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                                                                                                </svg>
                                                                                                Riwayat Nilai Setiap Percobaan ({sw.jumlah_percobaan}x Pengerjaan)
                                                                                            </h4>
                                                                                            <span className="text-[11px] text-blue-700 font-semibold bg-blue-100 px-2 py-0.5 rounded-full">
                                                                                                Klik kartu untuk melihat jawaban percobaan
                                                                                            </span>
                                                                                        </div>
                                                                                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                                                                                            {sw.riwayat_percobaan.map((p) => {
                                                                                                const isHighest = p.percobaan_ke === highestAttemptNum;
                                                                                                const isLatest = p.percobaan_ke === sw.riwayat_percobaan.length;
                                                                                                const isSelected = p.percobaan_ke === currentAttemptNum;
                                                                                                const persentase = p.total_bobot > 0 ? ((p.total_skor / p.total_bobot) * 100).toFixed(1) : 0;
                                                                                                return (
                                                                                                    <button
                                                                                                        key={p.percobaan_ke}
                                                                                                        type="button"
                                                                                                        onClick={() => requestAction(() => setSelectedAttemptBySiswa(prev => ({ ...prev, [sw.id_siswa]: p.percobaan_ke })))}
                                                                                                        className={`text-left rounded-lg border p-2.5 transition-all cursor-pointer ${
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
                                                                                                        <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
                                                                                                            <span>Benar: <strong className="text-emerald-700">{p.jumlah_benar}</strong> / {p.jumlah_soal}</span>
                                                                                                            <span>{p.tanggal ? new Date(p.tanggal).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '-'}</span>
                                                                                                        </div>
                                                                                                    </button>
                                                                                                );
                                                                                            })}
                                                                                        </div>
                                                                                    </div>
                                                                                )}

                                                                                {sw.riwayat_percobaan && sw.riwayat_percobaan.length > 1 && (
                                                                                    <div className="flex items-center justify-between px-1 py-1 mb-2 bg-slate-100/80 rounded-lg px-3 py-2 border border-slate-200">
                                                                                        <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                                                                                            📝 Menampilkan Jawaban: <strong className="text-primary">Percobaan ke-{currentAttemptNum}</strong>
                                                                                            {isViewingHighest && (
                                                                                                <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${
                                                                                                    isTerbaruMode
                                                                                                        ? 'text-sky-700 bg-sky-100'
                                                                                                        : 'text-emerald-700 bg-emerald-100'
                                                                                                }`}>
                                                                                                    {isTerbaruMode ? 'Nilai Terbaru (Digunakan)' : 'Nilai Tertinggi (Digunakan)'}
                                                                                                </span>
                                                                                            )}
                                                                                            {isViewingLatest && !isViewingHighest && (
                                                                                                <span className="text-[10px] font-semibold text-blue-700 bg-blue-100 px-1.5 py-0.5 rounded-full">Pengerjaan Terbaru</span>
                                                                                            )}
                                                                                        </span>
                                                                                        <span className="text-xs font-semibold text-slate-600">
                                                                                            Skor: <strong className="text-primary">{activeAttempt ? activeAttempt.total_skor : sw.total_skor}</strong> / {activeAttempt ? activeAttempt.total_bobot : sesiDetailData.total_bobot} ({activeAttempt ? activeAttempt.jumlah_benar : sw.jumlah_benar} Benar)
                                                                                        </span>
                                                                                    </div>
                                                                                )}

                                                                                <div className="space-y-2">
                                                                                    {(function () {
                                                                                        if (activeAttempt?.data_jawaban && Array.isArray(activeAttempt.data_jawaban) && activeAttempt.data_jawaban.length > 0) {
                                                                                            const attemptIds = new Set(activeAttempt.data_jawaban.map(d => d.id_detail));
                                                                                            const matched = sesiDetailData.soal.filter(s => attemptIds.has(s.id_detail));
                                                                                            if (matched.length > 0) return matched;
                                                                                        }
                                                                                        if (sesiDetailData.sesi?.distribusi_paket && sw.paket_aktif) {
                                                                                            const matchedPkg = sesiDetailData.soal.filter(s => !s.paket_soal || s.paket_soal === sw.paket_aktif);
                                                                                            if (matchedPkg.length > 0) return matchedPkg;
                                                                                        }
                                                                                        return sesiDetailData.soal;
                                                                                    })().map((soal, sIdx) => {
                                                                                        let dj = null;
                                                                                        if (activeAttempt?.data_jawaban && Array.isArray(activeAttempt.data_jawaban)) {
                                                                                            const fromAtt = activeAttempt.data_jawaban.find(d => d.id_detail === soal.id_detail);
                                                                                            if (fromAtt) {
                                                                                                dj = {
                                                                                                    id_detail: fromAtt.id_detail,
                                                                                                    jawaban_siswa: fromAtt.jawaban_siswa,
                                                                                                    is_correct: fromAtt.is_correct,
                                                                                                    skor_diperoleh: fromAtt.skor_diperoleh,
                                                                                                    menunggu_koreksi_manual: Boolean(fromAtt.menunggu_koreksi_manual),
                                                                                                };
                                                                                            }
                                                                                        }
                                                                                        if (!dj) {
                                                                                            dj = sw.detail_jawaban.find(d => d.id_detail === soal.id_detail);
                                                                                        }
                                                                                        const jawSiswa = dj?.jawaban_siswa || '-';
                                                                                        const kunci = soal.kunci_jawaban;
                                                                                        const isCorrect = dj?.is_correct;
                                                                                        const isPartial = !isCorrect && Number(dj?.skor_diperoleh || 0) > 0;
                                                                                        const formatVal = (v) => formatKunciOrJawaban(soal.jenis_soal, v);
                                                                                        const isEsai = soal.jenis_soal === 'esai' || soal.jenis_soal === 'essay';
                                                                                        const isManualEssay = isEsai && soal.use_ai_grading === false;
                                                                                        const isPendingManual = Boolean(dj?.menunggu_koreksi_manual);
                                                                                        const maxBobotNum = Number(soal.bobot_nilai) || 0;
                                                                                        const kemiripan = maxBobotNum > 0 ? (Number(dj?.skor_diperoleh) || 0) / maxBobotNum : 0;
                                                                                        const parsedEditScore = editScoreValue === '' ? NaN : Number(editScoreValue);
                                                                                        const isEditTooHigh = !Number.isNaN(parsedEditScore) && parsedEditScore > maxBobotNum;
                                                                                        const isEditTooLow = !Number.isNaN(parsedEditScore) && parsedEditScore < 0;
                                                                                        const isEditScoreInvalid = editScoreValue === '' || Number.isNaN(parsedEditScore) || isEditTooHigh || isEditTooLow;
                                                                                        return (
                                                                                            <div key={soal.id_detail} className={`rounded-xl border px-4 py-3 text-xs ${isPendingManual ? 'border-sky-200 bg-sky-50/50' : isCorrect ? 'border-emerald-200 bg-emerald-50/50' : isPartial ? 'border-amber-200 bg-amber-50/40' : 'border-rose-200 bg-rose-50/50'}`}>
                                                                                                <div className="flex flex-wrap items-center justify-between gap-2 mb-3 border-b border-slate-200/50 pb-2">
                                                                                                    <div className="flex flex-col">
                                                                                                        <div className="flex flex-wrap items-center gap-2">
                                                                                                            <span className="font-bold text-slate-700">Soal {sIdx + 1}</span>
                                                                                                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                                                                                                                {formatJenisSoalLabel(soal.jenis_soal)}
                                                                                                            </span>
                                                                                                            {isManualEssay && (
                                                                                                                <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 border border-amber-200">
                                                                                                                    ✍️ Koreksi Manual
                                                                                                                </span>
                                                                                                            )}
                                                                                                            {soal.paket_soal && (
                                                                                                                <span className="inline-flex items-center gap-1 rounded bg-violet-100 px-1.5 py-0.5 text-[10px] font-bold text-violet-700">
                                                                                                                    📦 {soal.paket_soal}
                                                                                                                </span>
                                                                                                            )}
                                                                                                        </div>
                                                                                                    <span className="text-[10px] text-slate-400 mt-0.5">{soal.level_kognitif ? `Taksonomi Bloom: ${soal.level_kognitif}` : 'Level Kognitif tidak disetel'}</span>
                                                                                                </div>
                                                                                                <div className="text-right">
                                                                                                    <div className={`font-bold ${isPendingManual ? 'text-sky-700' : isCorrect ? 'text-emerald-600' : isPartial ? 'text-amber-700' : 'text-rose-600'}`}>
                                                                                                        {isPendingManual
                                                                                                            ? `⏳ Menunggu Koreksi Manual (${dj?.skor_diperoleh ?? 0}/${soal.bobot_nilai})`
                                                                                                            : `${isCorrect ? '✓ Benar' : isPartial ? '◐ Sebagian Benar' : '✗ Salah'} (${dj?.skor_diperoleh ?? 0}/${soal.bobot_nilai})`}
                                                                                                    </div>
                                                                                                    {isEsai && (
                                                                                                        <div className="text-[10px] text-slate-500 mt-0.5 font-semibold">
                                                                                                            {isManualEssay ? 'Mode: Koreksi Manual Guru (Non-AI)' : `Kemiripan: ${(kemiripan * 100).toFixed(0)}%`}
                                                                                                        </div>
                                                                                                    )}
                                                                                                </div>
                                                                                            </div>
                                                                                            
                                                                                            <div className="mb-3 space-y-2.5">
                                                                                                <p className="text-sm text-slate-700 whitespace-pre-wrap"><MathText text={soal.isi_soal} /></p>
                                                                                                {(soal.gambar_soal_url || soal.gambar_soal) && (
                                                                                                    <div>
                                                                                                        <div className="inline-block max-w-full">
                                                                                                            <img
                                                                                                                src={getMediaUrl(soal.gambar_soal_url || soal.gambar_soal)}
                                                                                                                alt="Gambar Soal"
                                                                                                                onClick={() => setZoomedImageUrl(getMediaUrl(soal.gambar_soal_url || soal.gambar_soal))}
                                                                                                                title="Klik untuk memperbesar gambar"
                                                                                                                className="max-h-44 max-w-full cursor-zoom-in rounded-lg border border-border object-contain shadow-sm transition hover:opacity-95"
                                                                                                            />
                                                                                                            <button
                                                                                                                type="button"
                                                                                                                onClick={() => setZoomedImageUrl(getMediaUrl(soal.gambar_soal_url || soal.gambar_soal))}
                                                                                                                className="mt-1 flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
                                                                                                            >
                                                                                                                🔍 Klik gambar untuk memperbesar
                                                                                                            </button>
                                                                                                        </div>
                                                                                                    </div>
                                                                                                )}
                                                                                                {(soal.audio_soal_url || soal.audio_soal) && (
                                                                                                    <div className="max-w-md rounded-xl border border-indigo-200 bg-white p-2.5 shadow-xs space-y-1.5">
                                                                                                        <span className="block text-[11px] font-semibold text-indigo-900">🎵 Audio Soal Listening</span>
                                                                                                        <audio
                                                                                                            controls
                                                                                                            controlsList="nodownload"
                                                                                                            src={getMediaUrl(soal.audio_soal_url || soal.audio_soal)}
                                                                                                            className="h-9 w-full max-w-full"
                                                                                                        />
                                                                                                    </div>
                                                                                                )}
                                                                                            </div>

                                                                                            {soal.jenis_soal === 'menjodohkan' ? (
                                                                                                <MenjodohkanReviewList
                                                                                                    opsiJawaban={soal.opsi_jawaban}
                                                                                                    jawabanSiswa={dj?.jawaban_siswa}
                                                                                                    kunciJawaban={kunci}
                                                                                                    gambarOpsi={soal.gambar_opsi}
                                                                                                    onZoomImage={(url) => setZoomedImageUrl(url)}
                                                                                                    showKunci={true}
                                                                                                />
                                                                                            ) : (
                                                                                                <div className="grid gap-4 sm:grid-cols-2 mt-1">
                                                                                                    <div className="min-w-0">
                                                                                                        <span className="text-slate-500 block mb-1">Jawaban Siswa:</span>
                                                                                                        {isEsai ? (
                                                                                                            <MathEssayAnswerDisplay text={formatVal(jawSiswa)} className="text-slate-800 font-medium" />
                                                                                                        ) : (
                                                                                                            <span className="text-slate-800 font-medium whitespace-pre-wrap"><MathText text={formatVal(jawSiswa)} /></span>
                                                                                                        )}
                                                                                                    </div>
                                                                                                    <div className="min-w-0">
                                                                                                        <span className="text-slate-500 block mb-1">
                                                                                                            {isManualEssay ? 'Rubrik / Panduan Penilaian:' : 'Kunci:'}
                                                                                                        </span>
                                                                                                        {isManualEssay && !String(kunci || '').trim() ? (
                                                                                                            <span className="text-slate-400 italic">Tanpa kunci (penilaian opini / koreksi manual guru)</span>
                                                                                                        ) : isEsai ? (
                                                                                                            <MathEssayAnswerDisplay text={formatVal(kunci)} className="text-emerald-700 font-medium" />
                                                                                                        ) : (
                                                                                                            <span className="text-emerald-700 font-medium whitespace-pre-wrap"><MathText text={formatVal(kunci)} /></span>
                                                                                                        )}
                                                                                                        {isEsai && !isManualEssay && soal.keywords && (
                                                                                                            <div className="mt-3">
                                                                                                                <span className="text-slate-500 block mb-1">Kata Kunci:</span>
                                                                                                                <span className="text-indigo-600 font-medium whitespace-pre-wrap">{formatVal(soal.keywords)}</span>
                                                                                                            </div>
                                                                                                        )}
                                                                                                    </div>
                                                                                                </div>
                                                                                            )}

                                                                                            {isEsai && canManageDetail && (
                                                                                                <div className="mt-4 pt-3 border-t border-slate-200/50 flex flex-col items-end gap-1.5">
                                                                                                    {editingScoreId === soal.id_detail ? (
                                                                                                        <>
                                                                                                            <div className="flex flex-wrap items-center justify-end gap-2">
                                                                                                                <div className="flex items-center gap-1.5">
                                                                                                                    <input
                                                                                                                        type="number"
                                                                                                                        min="0"
                                                                                                                        max={soal.bobot_nilai}
                                                                                                                        step="any"
                                                                                                                        value={editScoreValue}
                                                                                                                        onChange={(e) => setEditScoreValue(e.target.value)}
                                                                                                                        className={`w-20 rounded-md border shadow-sm sm:text-sm px-2 py-1 ${
                                                                                                                            isEditTooHigh || isEditTooLow
                                                                                                                                ? 'border-rose-500 text-rose-700 focus:border-rose-500 focus:ring-rose-500'
                                                                                                                                : 'border-slate-300 focus:border-primary focus:ring-primary'
                                                                                                                        }`}
                                                                                                                    />
                                                                                                                    <span className="text-xs font-semibold text-slate-500">/ {soal.bobot_nilai}</span>
                                                                                                                </div>
                                                                                                                <button type="button" onClick={handleCancelEditScore} className="text-xs px-3 py-1.5 text-slate-600 hover:bg-slate-200 rounded-lg transition-colors font-medium">Batal</button>
                                                                                                                <button
                                                                                                                    type="button"
                                                                                                                    disabled={isEditScoreInvalid}
                                                                                                                    onClick={() => handleSaveScore(sesiDetailData.sesi.id_sesi, soal.id_detail, sw.id_siswa, soal.bobot_nilai, activeAttempt?.percobaan_ke)}
                                                                                                                    className="text-xs px-3 py-1.5 bg-primary text-white hover:bg-primary/90 font-semibold rounded-lg shadow-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                                                                                                                >
                                                                                                                    Simpan Penilaian
                                                                                                                </button>
                                                                                                            </div>
                                                                                                            {(isEditTooHigh || isEditTooLow) && (
                                                                                                                <p className="text-[11px] font-medium text-rose-600">
                                                                                                                    {isEditTooHigh
                                                                                                                        ? `Skor tidak boleh melebihi bobot maksimal (${soal.bobot_nilai}).`
                                                                                                                        : 'Skor tidak boleh kurang dari 0.'}
                                                                                                                </p>
                                                                                                            )}
                                                                                                        </>
                                                                                                    ) : (
                                                                                                        <button type="button" onClick={() => requestAction(() => handleEditScore(soal.id_detail, dj?.skor_diperoleh ?? 0))} className="text-xs px-4 py-2 bg-slate-800 text-white hover:bg-slate-700 font-semibold rounded-lg shadow-sm transition-colors flex items-center gap-1.5">
                                                                                                            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                                                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                                                                                                            </svg>
                                                                                                            Edit Skor
                                                                                                        </button>
                                                                                                    )}
                                                                                                </div>
                                                                                            )}
                                                                                        </div>
                                                                                    );
                                                                                })}
                                                                            </div>
                                                                            
                                                                            {canManageDetail && (
                                                                                <div className="mt-4 flex flex-wrap items-center justify-end gap-3">
                                                                                    {sw.menunggu_koreksi_count > 0 && (
                                                                                <span className="inline-flex items-center gap-1 rounded-md bg-sky-50 px-2 py-0.5 text-[11px] font-bold text-sky-800 border border-sky-200 whitespace-nowrap">
                                                                                    ⏳ {sw.menunggu_koreksi_count} Esai Manual
                                                                                </span>
                                                                            )}
                                                                            {unvalidatedSiswaIds.includes(sw.id_siswa) && (
                                                                                        <span className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800">
                                                                                            ⚠️ Skor telah diubah — klik Validasi Nilai untuk memperbarui Analisis AI
                                                                                        </span>
                                                                                    )}
                                                                                    <button 
                                                                                        type="button"
                                                                                        onClick={() => requestAction(() => { setValidasiSiswaId(sw.id_siswa); setIsValidasiModalOpen(true); })}
                                                                                        className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold rounded-xl shadow-sm transition-colors flex items-center gap-2"
                                                                                    >
                                                                                        ✅ Validasi Nilai
                                                                                    </button>
                                                                                </div>
                                                                            )}
                                                                            {sw.analisis_diagnostik && (() => {
                                                                                const isUnvalidated = Boolean(sw.perlu_validasi) || unvalidatedSiswaIds.includes(sw.id_siswa);
                                                                                const isProcessingAi = sw.analisis_diagnostik.narasi_kekuatan === 'Sedang diproses oleh AI...';
                                                                                return (
                                                                                <div className={`mt-4 rounded-xl border p-4 ${isUnvalidated ? 'border-amber-300 bg-amber-50/40' : 'border-primary/20 bg-primary/5'}`}>
                                                                                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                                                                                        <div className="flex flex-wrap items-center gap-2">
                                                                                            <span className="text-sm">🤖</span>
                                                                                            <span className="text-xs font-bold text-primary">Analisis Diagnostik AI</span>
                                                                                            {isUnvalidated ? (
                                                                                                <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                                                                                                    ⚠️ Belum Diperbarui — Perlu Validasi Nilai
                                                                                                </span>
                                                                                            ) : isProcessingAi ? (
                                                                                                <span className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-blue-700">
                                                                                                    ⏳ Sedang Diproses AI...
                                                                                                </span>
                                                                                            ) : (
                                                                                                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                                                                                                    ✓ Sesuai Nilai Terbaru
                                                                                                </span>
                                                                                            )}
                                                                                        </div>
                                                                                        <span className="text-[10px] text-slate-400 italic">
                                                                                            *Berdasarkan hasil terbaik (Percobaan ke-{highestAttemptNum || sw.riwayat_percobaan?.length || 1})
                                                                                            {sw.analisis_diagnostik.tanggal_generate ? ` • Diperbarui ${formatDateTimeLabel(sw.analisis_diagnostik.tanggal_generate)}` : ''}
                                                                                        </span>
                                                                                    </div>
                                                                                    <div className="grid gap-3 sm:grid-cols-2">
                                                                                        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3">
                                                                                            <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 mb-1">💪 Kekuatan</p>
                                                                                            <p className="text-xs text-emerald-800 leading-relaxed">{sw.analisis_diagnostik.narasi_kekuatan || 'Belum tersedia'}</p>
                                                                                        </div>
                                                                                        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
                                                                                            <p className="text-[10px] font-bold uppercase tracking-wider text-amber-600 mb-1">📈 Area Peningkatan</p>
                                                                                            <p className="text-xs text-amber-800 leading-relaxed">{sw.analisis_diagnostik.narasi_kelemahan || 'Belum tersedia'}</p>
                                                                                        </div>
                                                                                    </div>
                                                                                </div>
                                                                                );
                                                                            })()}
                                                                        </td>
                                                                    </tr>
                                                                );
                                                            })()}
                                                            </React.Fragment>
                                                        ))}
                                                        {filteredDetailSiswa.length === 0 && (
                                                            <tr>
                                                                <td colSpan="6" className="px-4 py-8 text-center text-sm text-slate-500">
                                                                    Tidak ada data siswa yang cocok.
                                                                </td>
                                                            </tr>
                                                        )}
                                                    </tbody>
                                                </table>
                                            </div>
                                        </div>
                                        )}

                                        {/* Tab Log Pelanggaran */}
                                        {detailActiveTab === 'log' && (
                                            <div>
                                                <div className="flex items-center justify-between mb-4">
                                                    <h4 className="text-lg font-bold text-slate-800">⚠️ Log Aktivitas CBT Siswa</h4>
                                                    <p className="text-sm text-slate-500">Log ini mencatat aktivitas mencurigakan selama ujian.</p>
                                                </div>
                                                <div className="overflow-x-auto rounded-2xl border border-border">
                                                    <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                                                        <thead className="bg-slate-50 text-xs uppercase tracking-[0.15em] text-slate-500">
                                                            <tr>
                                                                <th className="px-4 py-3 font-semibold">Waktu</th>
                                                                <th className="px-4 py-3 font-semibold">Siswa</th>
                                                                <th className="px-4 py-3 font-semibold">Jenis Pelanggaran</th>
                                                                <th className="px-4 py-3 font-semibold">Keterangan</th>
                                                                <th className="px-4 py-3 font-semibold text-right">Aksi</th>
                                                            </tr>
                                                        </thead>
                                                        <tbody className="divide-y divide-slate-100">
                                                            {sesiLogs.map((log) => (
                                                                <tr key={log.id_log} className="hover:bg-slate-50/70">
                                                                    <td className="px-4 py-3 text-slate-500 font-mono text-xs whitespace-nowrap">
                                                                        {new Date(log.created_at).toLocaleString('id-ID')}
                                                                    </td>
                                                                    <td className="px-4 py-3 font-semibold text-slate-900">
                                                                        {log.siswa?.nama_lengkap} <br/>
                                                                        <span className="font-normal text-slate-500 text-xs">{log.siswa?.nisn}</span>
                                                                    </td>
                                                                    <td className="px-4 py-3">
                                                                        <span className="inline-flex items-center rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-semibold text-rose-700">
                                                                            {log.jenis_pelanggaran}
                                                                        </span>
                                                                    </td>
                                                                    <td className="px-4 py-3 text-slate-600 text-xs">
                                                                        {log.keterangan || '-'}
                                                                    </td>
                                                                    <td className="px-4 py-3 text-right">
                                                                        {(!log.is_resolved || log.is_resolved === '0' || log.is_resolved === 0) ? (
                                                                            <button onClick={() => handleUnlockSiswa(sesiDetailData.sesi.id_sesi, log.id_siswa ?? log.siswa?.id_siswa)} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 transition border border-emerald-200">
                                                                                <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 11V7a4 4 0 118 0m-4 8v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2z" /></svg>
                                                                                Buka Kunci
                                                                            </button>
                                                                        ) : (
                                                                            <span className="text-emerald-600 text-xs font-bold inline-flex items-center gap-1">
                                                                                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
                                                                                Dipulihkan
                                                                            </span>
                                                                        )}
                                                                    </td>
                                                                </tr>
                                                            ))}
                                                            {sesiLogs.length === 0 && (
                                                                <tr>
                                                                    <td colSpan="5" className="px-4 py-8 text-center text-sm text-slate-500">
                                                                        Tidak ada log pelanggaran yang tercatat untuk sesi ini. (Aman)
                                                                    </td>
                                                                </tr>
                                                            )}
                                                        </tbody>
                                                    </table>
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                    <div className="border-t border-border px-6 py-4 text-right">
                                        <button type="button" onClick={closeSesiDetail} className="rounded-xl bg-slate-900 px-5 py-2 text-sm font-semibold text-white transition hover:bg-primary/85">Tutup</button>
                                    </div>
                                </>
                            ) : null}
                        </div>
                    </div>
                )}

                {isSesiModalOpen && (
                    <div
                        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4 backdrop-blur-[1px]"
                        data-testid="sesi-modal-backdrop"
                        onClick={requestCloseSesiModal}
                    >
                        <form
                            onSubmit={submitSesiAsesmen}
                            onClick={(e) => e.stopPropagation()}
                            className="flex max-h-[94dvh] sm:max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl"
                        >
                            <div className="shrink-0 border-b border-border px-4 py-4 sm:px-6 sm:py-5 flex justify-between items-center gap-3">
                                <div className="min-w-0">
                                    <h3 className="text-lg sm:text-xl font-semibold text-slate-900 truncate">
                                        {editingSesiId ? 'Edit Jadwal Asesmen (CBT)' : 'Buat Jadwal Asesmen (CBT)'}
                                    </h3>
                                    <p className="text-xs text-slate-500 mt-0.5 hidden sm:block">Atur kelas, mata pelajaran, waktu pelaksanaan, dan distribusi soal ujian.</p>
                                </div>
                                <button
                                    type="button"
                                    aria-label="Tutup modal jadwal CBT"
                                    onClick={requestCloseSesiModal}
                                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xl leading-none text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                                >
                                    &times;
                                </button>
                            </div>
                            <style>{`
                                .datetime-left-icon {
                                    position: relative;
                                }
                                .datetime-left-icon::-webkit-calendar-picker-indicator {
                                    position: absolute;
                                    left: 14px;
                                    cursor: pointer;
                                }
                                .datetime-left-icon::-webkit-datetime-edit {
                                    padding-left: 24px;
                                }
                            `}</style>
                            <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden p-4 sm:p-6 space-y-5">
                                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                                    <FormSelect
                                        label="Kelas"
                                        required
                                        value={sesiForm.id_kelas}
                                        onChange={(nextVal) => setSesiForm(c => ({ ...c, id_kelas: nextVal }))}
                                        options={(workspace.kelas_options || []).map((item) => ({
                                            value: String(item.id_kelas),
                                            label: item.nama_kelas,
                                            icon: '🏫',
                                        }))}
                                        placeholder="Pilih kelas..."
                                        searchPlaceholder="Cari nama kelas..."
                                        emptyMessage="Kelas tidak ditemukan."
                                    />
                                    <FormSelect
                                        label="Mata Pelajaran"
                                        required
                                        value={sesiForm.id_mapel}
                                        onChange={(nextVal) => setSesiForm(c => ({ ...c, id_mapel: nextVal }))}
                                        options={(workspace.mapel_options || []).map((item) => ({
                                            value: String(item.id_mapel),
                                            label: item.nama_lengkap || item.nama_mapel,
                                            icon: '📚',
                                        }))}
                                        placeholder="Pilih mata pelajaran..."
                                        searchPlaceholder="Cari mata pelajaran..."
                                        emptyMessage="Mata pelajaran tidak ditemukan."
                                    />
                                    <label className="min-w-0 space-y-2 text-sm font-medium text-slate-700 block">
                                        <span>Tipe Soal (Label)</span>
                                        <input required value={sesiForm.tipe_soal} onChange={e => setSesiForm(c => ({...c, tipe_soal: e.target.value}))} className="w-full min-w-0 rounded-2xl border border-slate-300 bg-white px-4 py-3 text-sm outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10" placeholder="Contoh: Soal UTS Genap" />
                                    </label>
                                    <FormSelect
                                        label="Jenis Asesmen"
                                        required
                                        searchable={false}
                                        value={sesiForm.jenis_asesmen}
                                        onChange={(nextVal) => setSesiForm(c => ({ ...c, jenis_asesmen: nextVal }))}
                                        options={JENIS_ASESMEN_OPTIONS}
                                        placeholder="Pilih jenis asesmen..."
                                    />
                                    <div className="min-w-0 space-y-2">
                                        <label className="block text-sm font-medium text-slate-700">Waktu Mulai</label>
                                        <input required type="datetime-local" value={sesiForm.waktu_mulai} onChange={e => setSesiForm(c => ({...c, waktu_mulai: e.target.value}))} className="datetime-left-icon w-full min-w-0 max-w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-sm outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10" />
                                    </div>
                                    <div className="min-w-0 space-y-2">
                                        <label className="block text-sm font-medium text-slate-700">Waktu Berakhir</label>
                                        <input required type="datetime-local" value={sesiForm.waktu_selesai} onChange={e => setSesiForm(c => ({...c, waktu_selesai: e.target.value}))} className="datetime-left-icon w-full min-w-0 max-w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-sm outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10" />
                                    </div>
                                    <label className="min-w-0 space-y-2 text-sm font-medium text-slate-700 block">
                                        <span>Durasi (Menit)</span>
                                        <input required type="number" min="1" value={sesiForm.durasi_menit} onChange={e => setSesiForm(c => ({...c, durasi_menit: e.target.value}))} className="w-full min-w-0 rounded-2xl border border-slate-300 bg-white px-4 py-3 text-sm outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10" />
                                    </label>
                                    <label className="min-w-0 space-y-2 text-sm font-medium text-slate-700 block">
                                        <span>Token Ujian (Opsional)</span>
                                        <div className="flex items-stretch gap-2 min-w-0">
                                            <input type="text" maxLength="10" placeholder="Contoh: CBT123" value={sesiForm.token} onChange={e => setSesiForm(c => ({...c, token: e.target.value.toUpperCase()}))} className="min-w-0 flex-1 rounded-2xl border border-slate-300 bg-white px-4 py-3 text-sm outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10 font-mono uppercase" />
                                            <button type="button" onClick={() => setSesiForm(c => ({...c, token: Math.random().toString(36).substring(2, 8).toUpperCase()}))} className="shrink-0 px-3.5 sm:px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-2xl transition border border-slate-200 whitespace-nowrap">
                                                Acak Token
                                            </button>
                                        </div>
                                    </label>
                                </div>

                                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                    <div className="min-w-0 rounded-2xl border border-border bg-slate-50 px-3.5 sm:px-4 py-3.5">
                                        <div className="flex items-center justify-between gap-3">
                                            <div className="min-w-0">
                                                <p className="text-sm font-semibold text-slate-900">Boleh Dikerjakan Ulang</p>
                                                <p className="text-xs text-slate-500">Siswa dapat mengerjakan ujian lebih dari satu kali.</p>
                                            </div>
                                            <button
                                                type="button"
                                                role="switch"
                                                aria-label="Boleh Dikerjakan Ulang"
                                                aria-checked={sesiForm.boleh_ulang}
                                                onClick={() => setSesiForm(c => ({
                                                    ...c,
                                                    boleh_ulang: !c.boleh_ulang,
                                                    maks_percobaan: !c.boleh_ulang ? c.maks_percobaan : '',
                                                    metode_penilaian: !c.boleh_ulang ? (c.metode_penilaian || 'tertinggi') : 'tertinggi',
                                                }))}
                                                className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${sesiForm.boleh_ulang ? 'bg-primary' : 'bg-slate-300'}`}
                                            >
                                                <span className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${sesiForm.boleh_ulang ? 'translate-x-5' : 'translate-x-0.5'}`} />
                                            </button>
                                        </div>
                                        {sesiForm.boleh_ulang && (
                                            <div className="mt-3 pt-3 border-t border-slate-200/80 space-y-1.5">
                                                <div className="flex flex-wrap items-center justify-between gap-2">
                                                    <label htmlFor="input-maks-percobaan" className="text-xs font-semibold text-slate-700">
                                                        Batas Maksimal Pengerjaan (Opsional)
                                                    </label>
                                                    <div className="flex items-center gap-1.5">
                                                        <input
                                                            id="input-maks-percobaan"
                                                            type="number"
                                                            min="2"
                                                            max="100"
                                                            step="1"
                                                            placeholder="Tanpa batas"
                                                            value={sesiForm.maks_percobaan}
                                                            onChange={(e) => setSesiForm(c => ({ ...c, maks_percobaan: e.target.value }))}
                                                            className="w-28 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20"
                                                        />
                                                        <span className="text-xs font-medium text-slate-500">kali</span>
                                                    </div>
                                                </div>
                                                <p className="text-[11px] text-slate-500">
                                                    Kosongkan untuk tanpa batas. Isi minimal <strong>2</strong> (1x pengerjaan awal + 1x ulang).
                                                </p>

                                                <div className="pt-2.5 mt-2 border-t border-slate-200/80 space-y-2">
                                                    <span className="block text-xs font-semibold text-slate-700">
                                                        Pengambilan Nilai Akhir
                                                    </span>
                                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2" role="radiogroup" aria-label="Pengambilan Nilai Akhir">
                                                        <button
                                                            type="button"
                                                            role="radio"
                                                            aria-checked={sesiForm.metode_penilaian !== 'terbaru'}
                                                            onClick={() => setSesiForm(c => ({ ...c, metode_penilaian: 'tertinggi' }))}
                                                            className={`text-left rounded-xl border px-3 py-2 transition cursor-pointer ${
                                                                sesiForm.metode_penilaian !== 'terbaru'
                                                                    ? 'border-emerald-500 bg-emerald-50/80 ring-2 ring-emerald-200/80'
                                                                    : 'border-slate-200 bg-white hover:border-slate-300'
                                                            }`}
                                                        >
                                                            <div className="text-xs font-bold text-slate-900">🏆 Nilai Tertinggi</div>
                                                            <p className="mt-0.5 text-[10px] leading-snug text-slate-500">
                                                                Skor terbaik dari seluruh percobaan siswa.
                                                            </p>
                                                        </button>
                                                        <button
                                                            type="button"
                                                            role="radio"
                                                            aria-checked={sesiForm.metode_penilaian === 'terbaru'}
                                                            onClick={() => setSesiForm(c => ({ ...c, metode_penilaian: 'terbaru' }))}
                                                            className={`text-left rounded-xl border px-3 py-2 transition cursor-pointer ${
                                                                sesiForm.metode_penilaian === 'terbaru'
                                                                    ? 'border-sky-500 bg-sky-50/80 ring-2 ring-sky-200/80'
                                                                    : 'border-slate-200 bg-white hover:border-slate-300'
                                                            }`}
                                                        >
                                                            <div className="text-xs font-bold text-slate-900">🕒 Nilai Terbaru</div>
                                                            <p className="mt-0.5 text-[10px] leading-snug text-slate-500">
                                                                Skor dari pengerjaan terakhir yang dikumpulkan.
                                                            </p>
                                                        </button>
                                                    </div>
                                                </div>
                                            </div>
                                        )}
                                    </div>

                                    <div className="min-w-0 flex items-center justify-between gap-3 rounded-2xl border border-border bg-slate-50 px-3.5 sm:px-4 py-3.5">
                                        <div className="min-w-0">
                                            <p className="text-sm font-semibold text-slate-900">Tampilkan Kunci Jawaban ke Siswa</p>
                                            <p className="text-xs text-slate-500">Siswa dapat melihat kunci jawaban di menu Riwayat.</p>
                                        </div>
                                        <button
                                            type="button"
                                            role="switch"
                                            aria-checked={sesiForm.tampilkan_kunci}
                                            onClick={() => setSesiForm(c => ({...c, tampilkan_kunci: !c.tampilkan_kunci}))}
                                            className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${sesiForm.tampilkan_kunci ? 'bg-primary' : 'bg-slate-300'}`}
                                        >
                                            <span className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${sesiForm.tampilkan_kunci ? 'translate-x-5' : 'translate-x-0.5'}`} />
                                        </button>
                                    </div>

                                    <div className="min-w-0 flex items-center justify-between gap-3 rounded-2xl border border-violet-200 bg-violet-50/50 px-3.5 sm:px-4 py-3.5">
                                        <div className="min-w-0">
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                <p className="text-sm font-semibold text-slate-900">📦 Distribusi Multi-Paket Otomatis</p>
                                                <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-bold text-violet-700">Anti-Menyontek</span>
                                            </div>
                                            <p className="text-xs text-slate-500 mt-0.5">Jika memilih &gt;1 Paket Soal (misal Paket A &amp; Paket B), tiap siswa otomatis mendapat 1 paket soal berbeda.</p>
                                        </div>
                                        <button
                                            type="button"
                                            role="switch"
                                            aria-checked={sesiForm.distribusi_paket}
                                            onClick={() => {
                                                const nextVal = !sesiForm.distribusi_paket;
                                                setSesiForm(c => ({ ...c, distribusi_paket: nextVal }));
                                                if (autoDistributeBobot) {
                                                    setSelectedSoalMap(curr => computeDistributedBobotMap(Object.keys(curr), sharedBankSoal, sesiForm.target_bobot_total, nextVal, sesiForm.jumlah_soal_tampil));
                                                }
                                            }}
                                            className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${sesiForm.distribusi_paket ? 'bg-violet-600' : 'bg-slate-300'}`}
                                        >
                                            <span className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${sesiForm.distribusi_paket ? 'translate-x-5' : 'translate-x-0.5'}`} />
                                        </button>
                                    </div>

                                    <div className="min-w-0 flex items-center justify-between gap-3 rounded-2xl border border-indigo-200 bg-indigo-50/40 px-3.5 sm:px-4 py-3.5">
                                        <div className="min-w-0">
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                <p className="text-sm font-semibold text-slate-900">🔀 Acak Urutan Nomor Soal</p>
                                                <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-bold text-indigo-700">Per Siswa</span>
                                            </div>
                                            <p className="text-xs text-slate-500 mt-0.5">Urutan nomor soal yang tampil di layar tiap siswa akan diacak secara otomatis.</p>
                                        </div>
                                        <button
                                            type="button"
                                            role="switch"
                                            aria-label="Acak Urutan Nomor Soal"
                                            aria-checked={sesiForm.acak_soal}
                                            onClick={() => setSesiForm(c => ({ ...c, acak_soal: !c.acak_soal }))}
                                            className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${sesiForm.acak_soal ? 'bg-indigo-600' : 'bg-slate-300'}`}
                                        >
                                            <span className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${sesiForm.acak_soal ? 'translate-x-5' : 'translate-x-0.5'}`} />
                                        </button>
                                    </div>

                                    <div className="min-w-0 sm:col-span-2 flex items-center justify-between gap-3 rounded-2xl border border-sky-200 bg-sky-50/45 px-3.5 sm:px-4 py-3.5">
                                        <div className="min-w-0">
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                <p className="text-sm font-semibold text-slate-900">🔀 Acak Urutan Opsi Jawaban</p>
                                                <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-bold text-sky-700">Per Siswa</span>
                                            </div>
                                            <p className="text-xs text-slate-500 mt-0.5 leading-relaxed break-words">
                                                Urutan pilihan jawaban (Pilihan Ganda, PG Kompleks, &amp; Mencocokkan) diacak otomatis untuk tiap siswa. Nonaktifkan jika terdapat soal bertuliskan <em>&ldquo;A dan B benar&rdquo;</em> atau <em>&ldquo;Semua jawaban di atas benar&rdquo;</em>.
                                            </p>
                                        </div>
                                        <button
                                            type="button"
                                            role="switch"
                                            aria-label="Acak Urutan Opsi Jawaban"
                                            aria-checked={!!sesiForm.acak_opsi}
                                            onClick={() => setSesiForm(c => ({ ...c, acak_opsi: !c.acak_opsi }))}
                                            className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${sesiForm.acak_opsi ? 'bg-sky-600' : 'bg-slate-300'}`}
                                        >
                                            <span className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${sesiForm.acak_opsi ? 'translate-x-5' : 'translate-x-0.5'}`} />
                                        </button>
                                    </div>

                                    {(() => {
                                        const totalSelectedPool = Object.keys(selectedSoalMap).length;
                                        const parsedTampil = Number(sesiForm.jumlah_soal_tampil);
                                        const hasTampilValue = sesiForm.jumlah_soal_tampil !== '' && sesiForm.jumlah_soal_tampil !== null;
                                        const isExceedingPool = hasTampilValue && totalSelectedPool > 0 && parsedTampil > totalSelectedPool;
                                        const isValidSubset = hasTampilValue && Number.isInteger(parsedTampil) && parsedTampil >= 1 && totalSelectedPool > 0 && parsedTampil < totalSelectedPool;

                                        return (
                                            <div className="min-w-0 sm:col-span-2 rounded-2xl border border-teal-200 bg-teal-50/45 px-3.5 sm:px-4 py-3.5 space-y-2">
                                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                                    <div className="min-w-0">
                                                        <div className="flex flex-wrap items-center gap-1.5">
                                                            <label htmlFor="input-jumlah-soal-tampil" className="text-sm font-semibold text-slate-900">
                                                                🎲 Penarikan Acak Subset Soal (Opsional)
                                                            </label>
                                                            <span className="rounded-full bg-teal-100 px-2 py-0.5 text-[10px] font-bold text-teal-800">
                                                                Tanpa Paket
                                                            </span>
                                                        </div>
                                                        <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                                                            Ambil sebagian soal secara acak untuk tiap siswa dari total soal yang Anda centang (misal tampilkan <strong>50</strong> dari <strong>100</strong> soal). Kosongkan untuk menampilkan semua soal.
                                                        </p>
                                                    </div>
                                                    <div className="flex items-center gap-2 shrink-0">
                                                        <input
                                                            id="input-jumlah-soal-tampil"
                                                            type="number"
                                                            min="1"
                                                            max={totalSelectedPool > 0 ? totalSelectedPool : undefined}
                                                            step="1"
                                                            placeholder="Semua"
                                                            value={sesiForm.jumlah_soal_tampil}
                                                            onChange={(e) => {
                                                                const val = e.target.value;
                                                                setSesiForm(c => ({ ...c, jumlah_soal_tampil: val }));
                                                                if (autoDistributeBobot && Object.keys(selectedSoalMap).length > 0) {
                                                                    setSelectedSoalMap(curr => computeDistributedBobotMap(
                                                                        Object.keys(curr),
                                                                        sharedBankSoal,
                                                                        sesiForm.target_bobot_total,
                                                                        sesiForm.distribusi_paket,
                                                                        val
                                                                    ));
                                                                }
                                                            }}
                                                            className={`w-24 rounded-xl border bg-white px-3 py-2 text-center text-sm font-bold outline-none transition focus:ring-2 ${
                                                                isExceedingPool
                                                                    ? 'border-rose-400 text-rose-700 focus:border-rose-500 focus:ring-rose-200'
                                                                    : 'border-teal-300 text-slate-900 focus:border-teal-500 focus:ring-teal-200'
                                                            }`}
                                                        />
                                                        <span className="text-xs font-semibold text-slate-600 whitespace-nowrap">
                                                            dari {totalSelectedPool} soal
                                                        </span>
                                                    </div>
                                                </div>
                                                {isValidSubset && (
                                                    <p className="text-[11px] font-medium text-teal-800 bg-white/80 rounded-xl border border-teal-200/80 px-3 py-1.5">
                                                        ✓ Tiap siswa akan menerima <strong>{parsedTampil} soal acak berbeda</strong> dari pool {totalSelectedPool} soal (stabil saat refresh browser; teracak ulang pada percobaan berikutnya).
                                                    </p>
                                                )}
                                                {isExceedingPool && (
                                                    <p className="text-[11px] font-semibold text-rose-700 bg-rose-50 rounded-xl border border-rose-200 px-3 py-1.5">
                                                        ⚠️ Jumlah soal tampil ({parsedTampil}) melebihi total soal yang dipilih ({totalSelectedPool}). Kurangi angkanya atau pilih lebih banyak soal di bawah.
                                                    </p>
                                                )}
                                            </div>
                                        );
                                    })()}
                                </div>

                                {(() => {
                                    // Daftar paket unik di bank soal mata pelajaran ini
                                    const paketSummaryMap = {};
                                    sharedBankSoal.forEach(item => {
                                        const p = (item.paket_soal || '').trim();
                                        if (p) {
                                            if (!paketSummaryMap[p]) paketSummaryMap[p] = [];
                                            paketSummaryMap[p].push(item.id_soal);
                                        }
                                    });
                                    const availablePackages = Object.keys(paketSummaryMap).sort((a, b) =>
                                        a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })
                                    );

                                    const filteredBankSoal = sharedBankSoal.filter(item => {
                                        if (bankSearch && !item.isi_soal.toLowerCase().includes(bankSearch.toLowerCase())) return false;
                                        if (bankFilterPaket === '__TANPA_PAKET__' && (item.paket_soal || '').trim() !== '') return false;
                                        if (bankFilterPaket && bankFilterPaket !== '__TANPA_PAKET__' && (item.paket_soal || '').trim() !== bankFilterPaket) return false;
                                        if (bankFilterLevel && item.level_kognitif !== bankFilterLevel) return false;
                                        if (bankFilterJenis && item.jenis_soal !== bankFilterJenis) return false;
                                        if (bankFilterMedia === 'gambar' && !item.gambar_soal) return false;
                                        if (bankFilterMedia === 'audio' && !item.audio_soal) return false;
                                        return true;
                                    });

                                    const selectedIds = Object.keys(selectedSoalMap).map(Number);
                                    const targetBobot = Number(sesiForm.target_bobot_total) > 0 ? Number(sesiForm.target_bobot_total) : 100;
                                    const currentTotalBobot = round2(
                                        Object.values(selectedSoalMap).reduce((sum, val) => sum + (Number(val) || 0), 0)
                                    );

                                    // Hitung bobot per paket terpilih jika multi-paket aktif
                                    const selectedPackagesWeight = {};
                                    let selectedUmumWeight = 0;
                                    selectedIds.forEach(id => {
                                        const found = sharedBankSoal.find(s => Number(s.id_soal) === id);
                                        const pkt = (found?.paket_soal || '').trim();
                                        const w = Number(selectedSoalMap[id]) || 0;
                                        if (pkt) {
                                            selectedPackagesWeight[pkt] = round2((selectedPackagesWeight[pkt] || 0) + w);
                                        } else {
                                            selectedUmumWeight = round2(selectedUmumWeight + w);
                                        }
                                    });
                                    const selectedPackageNames = Object.keys(selectedPackagesWeight).sort((a, b) =>
                                        a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })
                                    );
                                    const isEffectiveMultiPaket = sesiForm.distribusi_paket && selectedPackageNames.length > 1;
                                    const parsedSubsetCount = Number(sesiForm.jumlah_soal_tampil);
                                    const isEffectiveSubset = Number.isInteger(parsedSubsetCount) && parsedSubsetCount > 0 && parsedSubsetCount < selectedIds.length;
                                    const effectiveSubsetBobot = isEffectiveSubset && selectedIds.length > 0
                                        ? round2((currentTotalBobot / selectedIds.length) * parsedSubsetCount)
                                        : currentTotalBobot;
                                    const selectedWeightsArr = selectedIds.map(id => Number(selectedSoalMap[id]) || 0);
                                    const isUniformPoolWeight = selectedWeightsArr.length <= 1
                                        || selectedWeightsArr.every(w => Math.abs(w - selectedWeightsArr[0]) < 0.01);

                                    const isBobotMatched = selectedIds.length > 0 && (
                                        isEffectiveSubset
                                            ? Math.abs(effectiveSubsetBobot - targetBobot) < 0.5
                                            : isEffectiveMultiPaket
                                                ? selectedPackageNames.every(p => Math.abs(round2(selectedPackagesWeight[p] + selectedUmumWeight) - targetBobot) < 0.05)
                                                : Math.abs(currentTotalBobot - targetBobot) < 0.05
                                    );

                                    const handleRedistributeBobot = (customIds = null, customTarget = null, customMulti = null, customSubset = undefined) => {
                                        const idsToUse = customIds ?? Object.keys(selectedSoalMap);
                                        const targetToUse = customTarget ?? sesiForm.target_bobot_total;
                                        const multiToUse = customMulti ?? sesiForm.distribusi_paket;
                                        const subsetToUse = customSubset !== undefined ? customSubset : sesiForm.jumlah_soal_tampil;
                                        setSelectedSoalMap(computeDistributedBobotMap(idsToUse, sharedBankSoal, targetToUse, multiToUse, subsetToUse));
                                    };

                                    const toggleSelectPackage = (paketName) => {
                                        const pkgIds = paketSummaryMap[paketName] || [];
                                        if (pkgIds.length === 0) return;
                                        const allAlreadySelected = pkgIds.every(id => !!selectedSoalMap[id]);
                                        setSelectedSoalMap(curr => {
                                            const next = { ...curr };
                                            if (allAlreadySelected) {
                                                pkgIds.forEach(id => delete next[id]);
                                            } else {
                                                pkgIds.forEach(id => {
                                                    if (!next[id]) next[id] = 10;
                                                });
                                            }
                                            if (autoDistributeBobot) {
                                                return computeDistributedBobotMap(Object.keys(next), sharedBankSoal, sesiForm.target_bobot_total, sesiForm.distribusi_paket, sesiForm.jumlah_soal_tampil);
                                            }
                                            return next;
                                        });
                                    };

                                    const allFilteredSelected = filteredBankSoal.length > 0 && filteredBankSoal.every(item => !!selectedSoalMap[item.id_soal]);
                                    const someFilteredSelected = filteredBankSoal.length > 0 && filteredBankSoal.some(item => !!selectedSoalMap[item.id_soal]) && !allFilteredSelected;
                                    const allBankSelected = sharedBankSoal.length > 0 && sharedBankSoal.every(item => !!selectedSoalMap[item.id_soal]);
                                    const someBankSelected = sharedBankSoal.length > 0 && sharedBankSoal.some(item => !!selectedSoalMap[item.id_soal]) && !allBankSelected;

                                    const toggleSelectAllFiltered = () => {
                                        if (filteredBankSoal.length === 0) return;
                                        setSelectedSoalMap(curr => {
                                            const next = { ...curr };
                                            if (allFilteredSelected) {
                                                filteredBankSoal.forEach(item => delete next[item.id_soal]);
                                            } else {
                                                filteredBankSoal.forEach(item => {
                                                    if (!next[item.id_soal]) next[item.id_soal] = 10;
                                                });
                                            }
                                            if (autoDistributeBobot) {
                                                return computeDistributedBobotMap(Object.keys(next), sharedBankSoal, sesiForm.target_bobot_total, sesiForm.distribusi_paket, sesiForm.jumlah_soal_tampil);
                                            }
                                            return next;
                                        });
                                    };

                                    const toggleSelectAllBank = () => {
                                        if (sharedBankSoal.length === 0) return;
                                        setSelectedSoalMap(curr => {
                                            const next = { ...curr };
                                            if (allBankSelected) {
                                                sharedBankSoal.forEach(item => delete next[item.id_soal]);
                                            } else {
                                                sharedBankSoal.forEach(item => {
                                                    if (!next[item.id_soal]) next[item.id_soal] = 10;
                                                });
                                            }
                                            if (autoDistributeBobot) {
                                                return computeDistributedBobotMap(Object.keys(next), sharedBankSoal, sesiForm.target_bobot_total, sesiForm.distribusi_paket, sesiForm.jumlah_soal_tampil);
                                            }
                                            return next;
                                        });
                                    };

                                    return (
                                        <div className="mt-6 pt-6 border-t border-border space-y-4">
                                            {/* Panel Pengaturan Total Nilai Sesi & Pembagian Bobot Otomatis */}
                                            <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4 space-y-3">
                                                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                                                    <div className="space-y-1">
                                                        <div className="flex flex-wrap items-center gap-2">
                                                            <h5 className="text-sm font-bold text-slate-900">⚖️ Pengaturan Total Nilai &amp; Pembagian Bobot Soal</h5>
                                                            <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                                                                Default 100
                                                            </span>
                                                        </div>
                                                        <p className="text-xs text-slate-500">
                                                            Sistem otomatis membagi rata bobot setiap soal terpilih agar total nilai pas sesuai target. Anda tetap dapat mengubah bobot per butir soal di tabel bawah.
                                                        </p>
                                                    </div>

                                                    <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                                                        <div className="flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-1.5 shadow-2xs">
                                                            <span className="text-xs font-semibold text-slate-600 whitespace-nowrap">Target Total Nilai:</span>
                                                            <input
                                                                type="number"
                                                                min="1"
                                                                step="any"
                                                                value={sesiForm.target_bobot_total}
                                                                onChange={(e) => {
                                                                    const val = e.target.value;
                                                                    setSesiForm(c => ({ ...c, target_bobot_total: val }));
                                                                    if (autoDistributeBobot && Number(val) > 0) {
                                                                        handleRedistributeBobot(null, Number(val), null);
                                                                    }
                                                                }}
                                                                className="w-20 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-center text-sm font-bold text-slate-900 outline-none focus:border-primary focus:bg-white"
                                                            />
                                                        </div>
                                                        <button
                                                            type="button"
                                                            disabled={selectedIds.length === 0}
                                                            onClick={() => handleRedistributeBobot()}
                                                            className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed"
                                                        >
                                                            ⚖️ Bagi Rata Bobot ({targetBobot})
                                                        </button>
                                                    </div>
                                                </div>

                                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-slate-200/80 text-xs">
                                                    <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700 font-medium">
                                                        <input
                                                            type="checkbox"
                                                            checked={autoDistributeBobot}
                                                            onChange={(e) => {
                                                                const checked = e.target.checked;
                                                                setAutoDistributeBobot(checked);
                                                                if (checked && selectedIds.length > 0) {
                                                                    handleRedistributeBobot();
                                                                }
                                                            }}
                                                            className="h-4 w-4 rounded border-slate-300 text-primary focus:ring-primary"
                                                        />
                                                        <span>Bagi rata bobot otomatis saat memilih/mencentang soal</span>
                                                    </label>

                                                    {selectedIds.length > 0 && (
                                                        <div className="flex flex-wrap items-center gap-2">
                                                            {isEffectiveSubset ? (
                                                                <span
                                                                    data-testid="bobot-subset-summary"
                                                                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold border ${
                                                                        isBobotMatched
                                                                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                                                            : 'bg-amber-50 text-amber-800 border-amber-300'
                                                                    }`}
                                                                >
                                                                    {isBobotMatched ? '✅' : '⚠️'} Bobot Per Siswa ({parsedSubsetCount} dari {selectedIds.length} soal): {effectiveSubsetBobot} / {targetBobot}
                                                                </span>
                                                            ) : isEffectiveMultiPaket ? (
                                                                <div className="flex flex-wrap items-center gap-1.5">
                                                                    <span className="text-slate-500 font-medium">Bobot per Paket:</span>
                                                                    {selectedPackageNames.map(pkt => {
                                                                        const pkgTotal = round2(selectedPackagesWeight[pkt] + selectedUmumWeight);
                                                                        const ok = Math.abs(pkgTotal - targetBobot) < 0.05;
                                                                        return (
                                                                            <span
                                                                                key={pkt}
                                                                                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold border ${
                                                                                    ok ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-amber-700 border-amber-300'
                                                                                }`}
                                                                            >
                                                                                📦 {pkt}: {pkgTotal}/{targetBobot}
                                                                            </span>
                                                                        );
                                                                    })}
                                                                </div>
                                                            ) : (
                                                                <span
                                                                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold border ${
                                                                        isBobotMatched
                                                                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                                                            : 'bg-amber-50 text-amber-800 border-amber-300'
                                                                    }`}
                                                                >
                                                                    {isBobotMatched ? '✅' : '⚠️'} Total Bobot Soal Terpilih: {currentTotalBobot} / {targetBobot}
                                                                </span>
                                                            )}
                                                            {!isBobotMatched && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleRedistributeBobot()}
                                                                    className="text-primary font-bold underline hover:text-primary/80"
                                                                >
                                                                    Sesuaikan Otomatis
                                                                </button>
                                                            )}
                                                        </div>
                                                    )}
                                                </div>
                                                {isEffectiveSubset && !isUniformPoolWeight && (
                                                    <p className="text-[11px] text-amber-800 bg-amber-50/90 border border-amber-200 rounded-xl px-3 py-2 leading-relaxed">
                                                        💡 <strong>Saran:</strong> Bobot antar soal di pool saat ini tidak seragam. Untuk penarikan acak subset ({parsedSubsetCount} dari {selectedIds.length} soal), gunakan <strong>Bagi Rata Bobot</strong> agar total nilai maksimal setiap siswa selalu 100% seragam ({targetBobot}).
                                                    </p>
                                                )}
                                            </div>

                                            {/* Quick Select Paket Soal */}
                                            {sesiForm.id_mapel && availablePackages.length > 0 && (
                                                <div className="rounded-2xl border border-violet-200/80 bg-violet-50/40 p-3.5 space-y-2">
                                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                                        <span className="text-xs font-bold text-violet-950 flex items-center gap-1.5">
                                                            📦 Pilih Cepat Berdasarkan Paket Soal (Klik untuk pilih semua soal dalam paket):
                                                        </span>
                                                        {selectedIds.length > 0 && (
                                                            <button
                                                                type="button"
                                                                onClick={() => setSelectedSoalMap({})}
                                                                className="text-[11px] font-semibold text-rose-600 hover:underline"
                                                            >
                                                                Reset Pilihan ({selectedIds.length})
                                                            </button>
                                                        )}
                                                    </div>
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        {availablePackages.map(pkt => {
                                                            const pkgIds = paketSummaryMap[pkt] || [];
                                                            const selectedCountInPkg = pkgIds.filter(id => !!selectedSoalMap[id]).length;
                                                            const isAllSelected = pkgIds.length > 0 && selectedCountInPkg === pkgIds.length;
                                                            return (
                                                                <button
                                                                    key={pkt}
                                                                    type="button"
                                                                    onClick={() => toggleSelectPackage(pkt)}
                                                                    className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition border shadow-2xs ${
                                                                        isAllSelected
                                                                            ? 'bg-violet-600 text-white border-violet-600 hover:bg-violet-700'
                                                                            : selectedCountInPkg > 0
                                                                            ? 'bg-violet-100 text-violet-800 border-violet-300 hover:bg-violet-200'
                                                                            : 'bg-white text-slate-700 border-slate-200 hover:border-violet-300 hover:bg-violet-50'
                                                                    }`}
                                                                >
                                                                    <span>{isAllSelected ? '✓' : '+'} 📦 {pkt}</span>
                                                                    <span className={`rounded-full px-1.5 py-0.2 text-[10px] ${isAllSelected ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'}`}>
                                                                        {selectedCountInPkg > 0 ? `${selectedCountInPkg}/${pkgIds.length}` : `${pkgIds.length} Soal`}
                                                                    </span>
                                                                </button>
                                                            );
                                                        })}
                                                    </div>
                                                </div>
                                            )}

                                            <div className="space-y-3 mb-3">
                                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                                                    <h4 className="text-sm sm:text-base font-semibold text-slate-900">
                                                        Pilih Soal dari Bank Soal ({selectedIds.length} Terpilih)
                                                    </h4>
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        {sharedBankSoal.length > 0 && (
                                                            <label
                                                                className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold transition cursor-pointer select-none ${
                                                                    allBankSelected
                                                                        ? 'border-primary/40 bg-primary/10 text-primary'
                                                                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                                                                }`}
                                                            >
                                                                <input
                                                                    id="checkbox-pilih-semua-bank-soal"
                                                                    type="checkbox"
                                                                    checked={allBankSelected}
                                                                    disabled={sharedBankSoalLoading}
                                                                    ref={(el) => {
                                                                        if (el) el.indeterminate = someBankSelected;
                                                                    }}
                                                                    onChange={toggleSelectAllBank}
                                                                    className="h-4 w-4 rounded border-slate-300 text-primary focus:ring-primary cursor-pointer"
                                                                />
                                                                <span className="whitespace-nowrap">Semua Soal ({sharedBankSoal.length})</span>
                                                            </label>
                                                        )}
                                                        {filteredBankSoal.length > 0 && (
                                                            <button
                                                                type="button"
                                                                onClick={toggleSelectAllFiltered}
                                                                className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition whitespace-nowrap"
                                                            >
                                                                {allFilteredSelected
                                                                    ? 'Batal Pilih Tampilan Ini'
                                                                    : `Pilih Semua Tampilan Ini (${filteredBankSoal.length})`}
                                                            </button>
                                                        )}
                                                    </div>
                                                </div>

                                                {/* Filters — responsive grid (no horizontal modal overflow) */}
                                                <div className="relative z-20 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 w-full">
                                                    <div className="relative sm:col-span-2 lg:col-span-1">
                                                        <svg className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-4.35-4.35M17 11a6 6 0 11-12 0 6 6 0 0112 0z" />
                                                        </svg>
                                                        <input
                                                            type="text"
                                                            placeholder="Cari isi soal..."
                                                            value={bankSearch}
                                                            onChange={(e) => setBankSearch(e.target.value)}
                                                            className="w-full min-w-0 rounded-2xl border border-slate-200 bg-white py-2.5 pl-9 pr-3.5 text-sm text-slate-700 shadow-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15"
                                                        />
                                                    </div>
                                                    <FilterSelect
                                                        value={bankFilterPaket}
                                                        onChange={setBankFilterPaket}
                                                        placeholder="Semua Paket"
                                                        icon="📦"
                                                        align="left"
                                                        className="w-full"
                                                        options={[
                                                            { value: '', label: 'Semua Paket' },
                                                            { value: '__TANPA_PAKET__', label: 'Tanpa Paket (Umum)' },
                                                            ...availablePackages.map(p => ({ value: p, label: `📦 ${p}` })),
                                                        ]}
                                                    />
                                                    <FilterSelect
                                                        value={bankFilterLevel}
                                                        onChange={setBankFilterLevel}
                                                        placeholder="Semua Level"
                                                        icon="🧠"
                                                        align="left"
                                                        className="w-full"
                                                        options={[
                                                            { value: '', label: 'Semua Level' },
                                                            ...BLOOM_LEVEL_OPTIONS.map(opt => ({ value: opt.value, label: opt.label })),
                                                        ]}
                                                    />
                                                    <FilterSelect
                                                        value={bankFilterJenis}
                                                        onChange={setBankFilterJenis}
                                                        placeholder="Semua Jenis"
                                                        icon="❓"
                                                        align="left"
                                                        className="w-full"
                                                        options={[
                                                            { value: '', label: 'Semua Jenis' },
                                                            ...JENIS_SOAL_OPTIONS.map(opt => ({ value: opt.value, label: opt.label })),
                                                        ]}
                                                    />
                                                    <FilterSelect
                                                        value={bankFilterMedia}
                                                        onChange={setBankFilterMedia}
                                                        placeholder="Semua Media"
                                                        icon="🖼️"
                                                        align="right"
                                                        className="w-full"
                                                        options={[
                                                            { value: '', label: 'Semua Media' },
                                                            { value: 'gambar', label: '🖼️ Ada Gambar' },
                                                            { value: 'audio', label: '🎵 Ada Audio' },
                                                        ]}
                                                    />
                                                </div>
                                            </div>
                                            
                                            {/* Petunjuk Geser Tabel (hanya muncul di layar kecil) */}
                                            <p className="text-[11px] sm:text-xs text-slate-500 mb-2 italic flex items-center lg:hidden">
                                                <svg className="w-3 h-3 mr-1 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4"></path></svg>
                                                Geser tabel ke kanan/kiri untuk melihat detail selengkapnya
                                            </p>
                                            <div className="relative z-10 max-h-[45vh] overflow-y-auto overflow-x-auto border border-border rounded-2xl shadow-sm">
                                        <table className="min-w-full text-left text-sm divide-y divide-slate-200">
                                            <thead className="bg-slate-50 sticky top-0 z-10">
                                                <tr>
                                                    <th className="px-4 py-3 font-semibold text-slate-600 whitespace-nowrap">
                                                        <label
                                                            className="inline-flex items-center gap-2 cursor-pointer select-none"
                                                            title={allFilteredSelected ? 'Batalkan pilih semua soal yang tampil' : `Ceklis semua soal yang tampil (${filteredBankSoal.length})`}
                                                        >
                                                            <input
                                                                id="checkbox-header-pilih-semua"
                                                                type="checkbox"
                                                                aria-label="Pilih semua soal di tabel"
                                                                checked={allFilteredSelected}
                                                                disabled={sharedBankSoalLoading || filteredBankSoal.length === 0}
                                                                ref={(el) => {
                                                                    if (el) el.indeterminate = someFilteredSelected;
                                                                }}
                                                                onChange={toggleSelectAllFiltered}
                                                                className="h-4 w-4 rounded border-slate-300 text-primary focus:ring-primary cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                                                            />
                                                            <span>Pilih</span>
                                                        </label>
                                                    </th>
                                                    <th className="px-4 py-3 font-semibold text-slate-600">Isi Soal</th>
                                                    <th className="px-4 py-3 font-semibold text-slate-600">Paket</th>
                                                    <th className="px-4 py-3 font-semibold text-slate-600">Level Kognitif</th>
                                                    <th className="px-4 py-3 font-semibold text-slate-600">Tingkat</th>
                                                    <th className="px-4 py-3 font-semibold text-slate-600">Topik</th>
                                                    <th className="px-4 py-3 font-semibold text-slate-600">Jenis</th>
                                                    <th className="px-4 py-3 font-semibold text-slate-600">Bobot</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-slate-100">
                                                {sharedBankSoalLoading && <tr><td colSpan="8" className="px-4 py-8 text-center text-slate-500">Memuat bank soal...</td></tr>}
                                                {!sharedBankSoalLoading && filteredBankSoal
                                                    .map(item => (
                                                    <tr key={item.id_soal} className="hover:bg-slate-50">
                                                        <td className="px-4 py-3">
                                                            <input 
                                                                type="checkbox" 
                                                                checked={!!selectedSoalMap[item.id_soal]}
                                                                onChange={e => {
                                                                    const checked = e.target.checked;
                                                                    setSelectedSoalMap(curr => {
                                                                        const next = {...curr};
                                                                        if (checked) next[item.id_soal] = 10;
                                                                        else delete next[item.id_soal];
                                                                        if (autoDistributeBobot) {
                                                                            return computeDistributedBobotMap(Object.keys(next), sharedBankSoal, sesiForm.target_bobot_total, sesiForm.distribusi_paket, sesiForm.jumlah_soal_tampil);
                                                                        }
                                                                        return next;
                                                                    });
                                                                }}
                                                                className="h-4 w-4 rounded border-slate-300 text-primary focus:ring-primary"
                                                            />
                                                        </td>
                                                        <td className="px-4 py-3 min-w-[280px] max-w-md">
                                                            <div className="whitespace-pre-wrap break-words text-slate-800 leading-relaxed"><MathText text={item.isi_soal} /></div>
                                                            {(item.gambar_soal || item.audio_soal) && (
                                                                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                                                                    {item.gambar_soal && (
                                                                        <button
                                                                            type="button"
                                                                            onClick={(e) => {
                                                                                e.stopPropagation();
                                                                                setZoomedImageUrl(getMediaUrl(item.gambar_soal_url || item.gambar_soal));
                                                                            }}
                                                                            className="inline-flex items-center gap-1 rounded-md bg-sky-50 border border-sky-200 px-2 py-0.5 text-[11px] font-semibold text-sky-700 hover:bg-sky-100 transition cursor-pointer shadow-2xs"
                                                                            title="Klik untuk melihat pratinjau gambar"
                                                                        >
                                                                            <span>🖼️</span>
                                                                            <span>Gambar</span>
                                                                            <svg className="w-2.5 h-2.5 text-sky-500 opacity-70" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                                                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                                                                            </svg>
                                                                        </button>
                                                                    )}
                                                                    {item.audio_soal && (
                                                                        <span
                                                                            className="inline-flex items-center gap-1 rounded-md bg-indigo-50 border border-indigo-200 px-2 py-0.5 text-[11px] font-semibold text-indigo-700 shadow-2xs"
                                                                            title={`Audio Pendukung Soal${item.batas_putar_audio ? ` (Maksimal putar ${item.batas_putar_audio}x)` : ' (Bebas putar tanpa batas)'}`}
                                                                        >
                                                                            <span>🎵</span>
                                                                            <span>Audio {item.batas_putar_audio ? `(${item.batas_putar_audio}x)` : '(∞)'}</span>
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            )}
                                                        </td>
                                                        <td className="px-4 py-3 whitespace-nowrap">
                                                            {item.paket_soal ? (
                                                                <span className="inline-flex items-center gap-1 rounded-md bg-violet-50 border border-violet-200 px-2 py-0.5 text-xs font-bold text-violet-700">
                                                                    📦 {item.paket_soal}
                                                                </span>
                                                            ) : (
                                                                <span className="text-xs text-slate-400">Umum</span>
                                                            )}
                                                        </td>
                                                        <td className="px-4 py-3"><span className="inline-flex px-2 py-1 rounded bg-slate-100 text-xs font-medium text-slate-600">{item.level_kognitif}</span></td>
                                                        <td className="px-4 py-3">
                                                            <div className="flex flex-col">
                                                                <span>{item.mata_pelajaran?.nama_lengkap || item.mata_pelajaran?.nama_mapel}</span>
                                                                <span className={`mt-1 inline-flex w-max px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider ${item.created_by === session.user.id_pengguna ? 'bg-primary/10 text-primary' : 'bg-amber-100 text-amber-700'}`}>
                                                                    {item.created_by === session.user.id_pengguna ? 'Soal Anda' : (item.pembuat?.role === 'admin' ? 'Soal Admin' : 'Soal Guru Lain')}
                                                                </span>
                                                            </div>
                                                        </td>
                                                        <td className="px-4 py-3">{item.topik_materi}</td>
                                                        <td className="px-4 py-3 whitespace-nowrap">
                                                            <div className="flex flex-col items-start gap-1">
                                                                <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold ${getJenisSoalBadgeClass(item.jenis_soal)}`}>
                                                                    {formatJenisSoalLabel(item.jenis_soal)}
                                                                </span>
                                                                {item.jenis_soal === 'esai' && item.use_ai_grading === false && (
                                                                    <span className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                                                                        ✍️ Koreksi Manual
                                                                    </span>
                                                                )}
                                                                {item.jenis_soal === 'esai' && item.use_ai_grading !== false && item.use_lemmatization === false && (
                                                                    <span className="inline-flex items-center gap-1 rounded-md border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10px] font-bold text-sky-800">
                                                                        🔤 Tanpa Lematisasi
                                                                    </span>
                                                                )}
                                                            </div>
                                                        </td>
                                                        <td className="px-4 py-3">
                                                            <input 
                                                                type="number"
                                                                min="0.01"
                                                                step="any"
                                                                value={selectedSoalMap[item.id_soal] ?? ''}
                                                                onChange={e => {
                                                                    const raw = e.target.value;
                                                                    setSelectedSoalMap(curr => ({
                                                                        ...curr,
                                                                        [item.id_soal]: raw === '' ? '' : Number(raw),
                                                                    }));
                                                                }}
                                                                disabled={!selectedSoalMap[item.id_soal] && selectedSoalMap[item.id_soal] !== 0 && selectedSoalMap[item.id_soal] !== ''}
                                                                className="w-20 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm font-semibold disabled:bg-slate-100 outline-none transition focus:border-slate-900"
                                                            />
                                                        </td>
                                                    </tr>
                                                ))}
                                                {!sesiForm.id_mapel && (
                                                    <tr><td colSpan="8" className="px-4 py-8 text-center text-slate-500">Silakan pilih Mata Pelajaran terlebih dahulu.</td></tr>
                                                )}
                                                {!sharedBankSoalLoading && sesiForm.id_mapel && sharedBankSoal.length === 0 && (
                                                    <tr><td colSpan="8" className="px-4 py-8 text-center text-slate-500">Bank soal kosong untuk mata pelajaran ini.</td></tr>
                                                )}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                                    );
                                })()}
                            </div>
                            <div className="shrink-0 border-t border-border bg-slate-50 px-4 py-3.5 sm:px-6 sm:py-4 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 sm:gap-3">
                                <button type="button" onClick={requestCloseSesiModal} className="w-full sm:w-auto rounded-full border border-slate-200 bg-white sm:border-transparent sm:bg-transparent px-5 py-2.5 sm:py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-200 cursor-pointer">Batal</button>
                                <button type="submit" disabled={Object.keys(selectedSoalMap).length === 0} className="w-full sm:w-auto rounded-full bg-primary px-5 py-2.5 sm:py-2 text-sm font-semibold text-white transition hover:bg-primary/85 disabled:opacity-50 disabled:cursor-not-allowed">
                                    {editingSesiId ? 'Simpan Perubahan' : 'Simpan Jadwal & Aktifkan'}
                                </button>
                            </div>
                        </form>
                    </div>
                )}

                {isSesiUnsavedExitModalOpen && (
                    <div
                        className="fixed inset-0 z-[110] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
                        onClick={() => setIsSesiUnsavedExitModalOpen(false)}
                    >
                        <div
                            role="dialog"
                            aria-modal="true"
                            aria-labelledby="modal-konfirmasi-keluar-jadwal-title"
                            data-testid="modal-konfirmasi-keluar-jadwal"
                            className="w-full max-w-md rounded-3xl bg-white p-5 sm:p-6 shadow-2xl"
                            onClick={(e) => e.stopPropagation()}
                        >
                            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
                                <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                                </svg>
                            </div>
                            <h3 id="modal-konfirmasi-keluar-jadwal-title" className="text-lg sm:text-xl font-bold text-slate-900 mb-2">
                                {editingSesiId ? 'Perubahan Jadwal CBT Belum Disimpan' : 'Pembuatan Jadwal CBT Belum Selesai'}
                            </h3>
                            <p className="text-sm text-slate-600 mb-6 leading-relaxed">
                                {editingSesiId
                                    ? 'Anda telah mengubah pengaturan atau daftar soal pada jadwal CBT ini tetapi belum menyimpannya. Apakah Anda ingin melanjutkan pengisian atau tetap keluar dan membatalkan perubahan?'
                                    : 'Anda sedang mengisi formulir atau sudah memilih soal untuk jadwal CBT baru yang belum disimpan. Apakah Anda ingin melanjutkan membuat jadwal CBT atau tetap keluar?'}
                            </p>
                            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 sm:gap-3">
                                <button
                                    type="button"
                                    data-testid="btn-tetap-keluar-jadwal"
                                    onClick={forceCloseSesiModal}
                                    className="w-full sm:w-auto rounded-xl border border-rose-200 bg-rose-50 px-5 py-2.5 text-sm font-semibold text-rose-700 hover:bg-rose-100 transition cursor-pointer"
                                >
                                    Tetap Keluar
                                </button>
                                <button
                                    type="button"
                                    data-testid="btn-lanjutkan-jadwal"
                                    onClick={() => setIsSesiUnsavedExitModalOpen(false)}
                                    className="w-full sm:w-auto rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-white hover:bg-primary/90 transition shadow-sm cursor-pointer"
                                >
                                    Lanjutkan Membuat Jadwal
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {successPopup && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm">
                    <div className="w-full max-w-sm rounded-3xl bg-white p-6 text-center shadow-2xl">
                        <div className={`mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full ${successPopup.isError ? 'bg-rose-100' : 'bg-emerald-100'}`}>
                            {successPopup.isError ? (
                                <svg className="h-8 w-8 text-rose-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                                </svg>
                            ) : (
                                <svg className="h-8 w-8 text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                                </svg>
                            )}
                        </div>
                        <h3 className="mb-2 text-xl font-bold text-slate-900">{successPopup.title}</h3>
                        <p className="mb-6 text-sm text-slate-500 whitespace-pre-line">{successPopup.message}</p>
                        <button onClick={closeSuccessPopup} className="w-full rounded-2xl bg-slate-900 py-3 text-sm font-semibold text-white transition hover:bg-slate-800">Tutup</button>
                    </div>
                </div>
            )}

            {isUnsavedModalOpen && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm">
                    <div role="dialog" aria-modal="true" className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
                        <h3 className="text-xl font-bold text-slate-900 mb-2">
                            {unsavedModalMode === 'both'
                                ? 'Perubahan Belum Disimpan & Belum Divalidasi'
                                : unsavedModalMode === 'unvalidated'
                                    ? 'Nilai Belum Divalidasi'
                                    : 'Perubahan Belum Disimpan'}
                        </h3>
                        <p className="text-sm text-slate-600 mb-6 leading-relaxed">
                            {unsavedModalMode === 'both'
                                ? 'Anda sedang mengubah nilai soal esai yang belum disimpan, serta terdapat perubahan nilai yang belum divalidasi (Analisis Diagnostik AI belum diperbarui). Apakah Anda ingin melanjutkan penilaian atau keluar dan mengabaikan perubahan?'
                                : unsavedModalMode === 'unvalidated'
                                    ? 'Nilai esai yang Anda ubah sudah tersimpan, tetapi Anda belum menekan tombol "Validasi Nilai" untuk memperbarui Analisis Diagnostik AI. Apakah Anda ingin kembali untuk memvalidasi nilai atau tetap keluar?'
                                    : 'Anda sedang mengubah skor esai tetapi belum menyimpannya. Apakah Anda ingin melanjutkan penilaian atau membatalkan dan mengabaikan perubahan tersebut?'}
                        </p>
                        <div className="flex gap-3 justify-end">
                            <button type="button" onClick={cancelPendingAction} className="rounded-xl px-5 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 transition">
                                {unsavedModalMode === 'unvalidated' ? 'Kembali untuk Validasi' : 'Lanjutkan Penilaian'}
                            </button>
                            <button type="button" onClick={confirmPendingAction} className="rounded-xl bg-rose-600 px-5 py-2 text-sm font-semibold text-white hover:bg-rose-700 transition">
                                {unsavedModalMode === 'unvalidated' ? 'Tetap Keluar' : 'Abaikan Perubahan'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {isValidasiModalOpen && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm">
                    <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
                        <h3 className="text-xl font-bold text-slate-900 mb-2">Konfirmasi Validasi Nilai</h3>
                        <p className="text-sm text-slate-600 mb-6">
                            Apakah Anda yakin sudah selesai melakukan <strong>Review</strong> dan <strong>Edit Skor</strong> (jika ada) untuk siswa ini? 
                            <br/><br/>
                            Mengeklik Validasi akan memicu pembuatan ulang <strong>Analisis Diagnostik AI</strong> berdasarkan skor terbaru.
                        </p>
                        <div className="flex gap-3 justify-end">
                            <button onClick={() => setIsValidasiModalOpen(false)} className="rounded-xl px-5 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 transition" disabled={validasiLoading}>Batal</button>
                            <button onClick={handleValidasiNilai} className="rounded-xl bg-emerald-600 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-700 transition flex items-center gap-2" disabled={validasiLoading}>
                                {validasiLoading ? 'Memvalidasi...' : 'Ya, Validasi'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {unlockModal.isOpen && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm">
                    <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
                        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
                            <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                            </svg>
                        </div>
                        <h3 className="text-xl font-bold text-slate-900 mb-2">Konfirmasi Buka Kunci</h3>
                        <p className="text-sm text-slate-600 mb-6">
                            Apakah Anda yakin ingin membuka kunci ujian untuk siswa ini? 
                            <br/><br/>
                            <strong>Informasi:</strong> Siswa akan dapat melanjutkan pengerjaan ujian dengan progres jawaban dan sisa waktu yang tersimpan.
                        </p>
                        <div className="flex gap-3 justify-end">
                            <button onClick={() => setUnlockModal({ isOpen: false, id_sesi: null, id_siswa: null, loading: false })} className="rounded-xl px-5 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 transition" disabled={unlockModal.loading}>Batal</button>
                            <button onClick={confirmUnlockSiswa} className="rounded-xl bg-amber-600 px-5 py-2 text-sm font-semibold text-white hover:bg-amber-700 transition flex items-center gap-2" disabled={unlockModal.loading}>
                                {unlockModal.loading ? 'Memproses...' : 'Ya, Buka Kunci'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {deleteModal.isOpen && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm" onClick={closeDeleteModal}>
                    <div id="modal-hapus-jadwal-cbt" role="dialog" aria-modal="true" className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
                        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
                            <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                            </svg>
                        </div>
                        <h3 className="text-xl font-bold text-slate-900 mb-2">Hapus Jadwal CBT?</h3>
                        <p className="text-sm text-slate-600 mb-4">Jadwal yang dihapus tidak dapat dikembalikan.</p>
                        {deleteModal.item?.tipe_soal && (
                            <div className="mb-6 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm">
                                <p className="font-semibold text-slate-900">{deleteModal.item.tipe_soal}</p>
                                <p className="mt-0.5 text-slate-500">
                                    {deleteModal.item.mata_pelajaran?.nama_lengkap || deleteModal.item.mata_pelajaran?.nama_mapel || '-'} • {deleteModal.item.kelas?.nama_kelas || '-'}
                                </p>
                                {deleteModal.item.waktu_mulai && (
                                    <p className="mt-0.5 text-xs text-slate-400">{formatDateTimeLabel(deleteModal.item.waktu_mulai)}</p>
                                )}
                            </div>
                        )}
                        <div className="flex gap-3 justify-end">
                            <button id="btn-batal-hapus-jadwal" type="button" onClick={closeDeleteModal} className="rounded-xl px-5 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 transition disabled:opacity-50" disabled={deleteModal.loading}>Batal</button>
                            <button id="btn-konfirmasi-hapus-jadwal" type="button" onClick={confirmDeleteSesiAsesmen} className="rounded-xl bg-rose-600 px-5 py-2 text-sm font-semibold text-white hover:bg-rose-700 transition flex items-center gap-2 disabled:opacity-70" disabled={deleteModal.loading}>
                                {deleteModal.loading ? 'Menghapus...' : 'Ya, Hapus'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {susulanModal.isOpen && sesiDetailData && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/45 p-3 sm:p-4 backdrop-blur-sm" onClick={closeSusulanModal}>
                    <div
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="modal-susulan-title"
                        className="w-full max-w-2xl max-h-[92vh] flex flex-col rounded-3xl bg-white shadow-2xl overflow-hidden"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4 sm:px-6 shrink-0 bg-violet-50/60">
                            <div className="min-w-0">
                                <span className="inline-flex items-center gap-1 rounded-full bg-violet-100 px-2.5 py-0.5 text-[11px] font-bold text-violet-800 border border-violet-200">
                                    📌 Whitelist Per-Siswa
                                </span>
                                <h3 id="modal-susulan-title" className="mt-1.5 text-lg sm:text-xl font-bold text-slate-900 truncate">
                                    {susulanModal.singleTarget
                                        ? `Akses Susulan — ${susulanModal.singleTarget.nama_lengkap}`
                                        : 'Kelola Akses Ujian Susulan'}
                                </h3>
                                <p className="mt-0.5 text-xs text-slate-600 leading-relaxed">
                                    Jadwal utama sesi tidak berubah. Hanya siswa yang dipilih di sini yang dapat mengakses CBT pada jam susulan.
                                </p>
                            </div>
                            <button
                                type="button"
                                aria-label="Tutup modal akses susulan"
                                onClick={closeSusulanModal}
                                className="rounded-xl p-1.5 text-slate-400 hover:bg-white hover:text-slate-700 transition text-xl leading-none"
                            >
                                &times;
                            </button>
                        </div>

                        <form onSubmit={handleSaveSusulan} className="flex flex-col flex-1 min-h-0">
                            <div className="p-5 sm:p-6 space-y-5 overflow-y-auto flex-1">
                                {susulanModal.singleTarget ? (
                                    <div className="rounded-2xl border border-violet-200 bg-violet-50/40 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                        <div>
                                            <p className="text-sm font-bold text-slate-900">{susulanModal.singleTarget.nama_lengkap}</p>
                                            <p className="text-xs text-slate-500">
                                                NISN: {susulanModal.singleTarget.nisn || '-'} •{' '}
                                                {susulanModal.singleTarget.status === 'sudah'
                                                    ? `Sudah mengerjakan (${susulanModal.singleTarget.jumlah_percobaan || 1}x)`
                                                    : 'Belum mengerjakan'}
                                            </p>
                                        </div>
                                        {susulanModal.singleTarget.akses_susulan?.pernah_ikut_susulan && (
                                            <span className="inline-flex items-center gap-1 self-start sm:self-center rounded-full bg-violet-100 border border-violet-300 px-2.5 py-1 text-[11px] font-bold text-violet-800">
                                                📌 Pernah Ikut Susulan ({formatDateTimeLabel(susulanModal.singleTarget.akses_susulan.diikuti_pada)})
                                            </span>
                                        )}
                                    </div>
                                ) : (() => {
                                    const allStudents = sesiDetailData.siswa || [];
                                    const belumStudents = allStudents.filter((s) => s.status !== 'sudah');
                                    const filteredList = allStudents.filter((s) => {
                                        if (susulanModal.filterMode === 'belum' && s.status === 'sudah') return false;
                                        if (susulanModal.filterMode === 'susulan' && !s.akses_susulan) return false;
                                        if (susulanModal.search.trim()) {
                                            const q = susulanModal.search.toLowerCase();
                                            return (s.nama_lengkap || '').toLowerCase().includes(q) || (s.nisn || '').toLowerCase().includes(q);
                                        }
                                        return true;
                                    });

                                    return (
                                        <div className="space-y-3">
                                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                                <label className="text-xs font-bold uppercase tracking-wider text-slate-700">
                                                    Pilih Siswa Susulan ({susulanModal.selectedIds.length} dipilih)
                                                </label>
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                    {belumStudents.length > 0 && (
                                                        <button
                                                            type="button"
                                                            onClick={() => setSusulanModal((prev) => ({
                                                                ...prev,
                                                                selectedIds: Array.from(new Set([...prev.selectedIds, ...belumStudents.map((s) => s.id_siswa)])),
                                                            }))}
                                                            className="rounded-lg border border-violet-200 bg-violet-50 px-2.5 py-1 text-[11px] font-semibold text-violet-700 hover:bg-violet-100 transition"
                                                        >
                                                            + Pilih Semua Belum ({belumStudents.length})
                                                        </button>
                                                    )}
                                                    {susulanModal.selectedIds.length > 0 && (
                                                        <button
                                                            type="button"
                                                            onClick={() => setSusulanModal((prev) => ({ ...prev, selectedIds: [] }))}
                                                            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 transition"
                                                        >
                                                            Bersihkan
                                                        </button>
                                                    )}
                                                </div>
                                            </div>

                                            <div className="flex flex-col sm:flex-row gap-2">
                                                <input
                                                    type="text"
                                                    value={susulanModal.search}
                                                    onChange={(e) => setSusulanModal((prev) => ({ ...prev, search: e.target.value }))}
                                                    placeholder="Cari nama atau NISN siswa..."
                                                    className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-xs outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-200"
                                                />
                                                <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5 self-start sm:self-auto">
                                                    {[
                                                        { key: 'belum', label: 'Belum' },
                                                        { key: 'semua', label: 'Semua' },
                                                        { key: 'susulan', label: 'Susulan' },
                                                    ].map((tab) => (
                                                        <button
                                                            key={tab.key}
                                                            type="button"
                                                            onClick={() => setSusulanModal((prev) => ({ ...prev, filterMode: tab.key }))}
                                                            className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition ${
                                                                susulanModal.filterMode === tab.key
                                                                    ? 'bg-white text-violet-800 shadow-xs'
                                                                    : 'text-slate-500 hover:text-slate-700'
                                                            }`}
                                                        >
                                                            {tab.label}
                                                        </button>
                                                    ))}
                                                </div>
                                            </div>

                                            <div className="max-h-48 overflow-y-auto rounded-2xl border border-slate-200 divide-y divide-slate-100">
                                                {filteredList.length === 0 ? (
                                                    <div className="px-4 py-6 text-center text-xs text-slate-500">
                                                        Tidak ada siswa pada filter ini.
                                                    </div>
                                                ) : filteredList.map((sw) => {
                                                    const checked = susulanModal.selectedIds.includes(sw.id_siswa);
                                                    return (
                                                        <label
                                                            key={sw.id_siswa}
                                                            className={`flex items-center justify-between gap-3 px-3.5 py-2.5 cursor-pointer transition ${
                                                                checked ? 'bg-violet-50/70' : 'hover:bg-slate-50'
                                                            }`}
                                                        >
                                                            <div className="flex items-center gap-3 min-w-0">
                                                                <input
                                                                    type="checkbox"
                                                                    checked={checked}
                                                                    onChange={() => toggleSusulanSiswaSelection(sw.id_siswa)}
                                                                    className="h-4 w-4 rounded border-slate-300 text-violet-600 focus:ring-violet-500 shrink-0"
                                                                />
                                                                <div className="min-w-0">
                                                                    <p className="text-xs sm:text-sm font-semibold text-slate-900 truncate">{sw.nama_lengkap}</p>
                                                                    <p className="text-[11px] text-slate-500">NISN: {sw.nisn || '-'}</p>
                                                                </div>
                                                            </div>
                                                            <div className="flex flex-wrap items-center justify-end gap-1 shrink-0">
                                                                <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                                                    sw.status === 'sudah' ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'
                                                                }`}>
                                                                    {sw.status === 'sudah' ? `Sudah (${sw.jumlah_percobaan || 1}x)` : 'Belum'}
                                                                </span>
                                                                {sw.akses_susulan?.status_susulan === 'aktif' && (
                                                                    <span className="rounded-full bg-teal-100 px-2 py-0.5 text-[10px] font-bold text-teal-800">Aktif</span>
                                                                )}
                                                                {sw.akses_susulan?.pernah_ikut_susulan && (
                                                                    <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-bold text-violet-800">📌 Pernah</span>
                                                                )}
                                                            </div>
                                                        </label>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    );
                                })()}

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div>
                                        <label className="block text-xs font-bold text-slate-700 mb-1.5">Waktu Mulai Susulan</label>
                                        <input
                                            type="datetime-local"
                                            required
                                            value={susulanModal.waktu_mulai_susulan}
                                            onChange={(e) => setSusulanModal((prev) => ({ ...prev, waktu_mulai_susulan: e.target.value }))}
                                            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-200"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-bold text-slate-700 mb-1.5">Waktu Selesai Susulan</label>
                                        <input
                                            type="datetime-local"
                                            required
                                            value={susulanModal.waktu_selesai_susulan}
                                            onChange={(e) => setSusulanModal((prev) => ({ ...prev, waktu_selesai_susulan: e.target.value }))}
                                            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-200"
                                        />
                                    </div>
                                </div>

                                <div className="space-y-2.5">
                                    <label className="block text-xs font-bold text-slate-700">Aturan Percobaan Selama Susulan</label>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                        <button
                                            type="button"
                                            onClick={() => setSusulanModal((prev) => ({ ...prev, mode_kuota: 'batasi' }))}
                                            className={`text-left rounded-2xl border p-3.5 transition ${
                                                susulanModal.mode_kuota === 'batasi'
                                                    ? 'border-violet-500 bg-violet-50/70 ring-2 ring-violet-200'
                                                    : 'border-slate-200 bg-white hover:border-slate-300'
                                            }`}
                                        >
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="text-xs font-bold text-slate-900">🎯 Batasi Khusus Susulan</span>
                                                <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-bold text-violet-700">Direkomendasikan</span>
                                            </div>
                                            <p className="mt-1 text-[11px] text-slate-600 leading-relaxed">
                                                Tentukan jatah percobaan khusus selama susulan (tetap aman untuk remedial maupun sesi boleh ulang).
                                            </p>
                                        </button>

                                        <button
                                            type="button"
                                            onClick={() => setSusulanModal((prev) => ({ ...prev, mode_kuota: 'ikuti_sesi' }))}
                                            className={`text-left rounded-2xl border p-3.5 transition ${
                                                susulanModal.mode_kuota === 'ikuti_sesi'
                                                    ? 'border-violet-500 bg-violet-50/70 ring-2 ring-violet-200'
                                                    : 'border-slate-200 bg-white hover:border-slate-300'
                                            }`}
                                        >
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="text-xs font-bold text-slate-900">🔁 Ikuti Aturan Sesi</span>
                                                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                                                    {sesiDetailData.sesi?.boleh_ulang
                                                        ? (sesiDetailData.sesi?.maks_percobaan ? `Maks. ${sesiDetailData.sesi.maks_percobaan}x` : 'Ulang ∞')
                                                        : 'Sekali'}
                                                </span>
                                            </div>
                                            <p className="mt-1 text-[11px] text-slate-600 leading-relaxed">
                                                Siswa susulan mendapat hak percobaan yang sama dengan jadwal utama selama jam susulan.
                                            </p>
                                        </button>
                                    </div>

                                    {susulanModal.mode_kuota === 'batasi' && (
                                        <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                            <div>
                                                <p className="text-xs font-bold text-slate-800">Kuota Percobaan Susulan</p>
                                                <p className="text-[11px] text-slate-500">
                                                    Untuk siswa yang sudah pernah submit (remedial), kuota ini dihitung sebagai tambahan dari percobaan sebelumnya.
                                                </p>
                                            </div>
                                            <div className="flex items-center gap-2 shrink-0">
                                                <input
                                                    type="number"
                                                    min={1}
                                                    max={20}
                                                    value={susulanModal.kuota_percobaan_susulan}
                                                    onChange={(e) => setSusulanModal((prev) => ({ ...prev, kuota_percobaan_susulan: e.target.value }))}
                                                    className="w-20 rounded-xl border border-slate-300 bg-white px-3 py-2 text-center text-sm font-bold outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-200"
                                                />
                                                <span className="text-xs font-semibold text-slate-600">kali</span>
                                            </div>
                                        </div>
                                    )}
                                </div>

                                <div>
                                    <label className="block text-xs font-bold text-slate-700 mb-1.5">Catatan Susulan (Opsional)</label>
                                    <input
                                        type="text"
                                        maxLength={255}
                                        placeholder="Misal: Sakit hari Selasa / Izin lomba / Kendala jaringan"
                                        value={susulanModal.catatan}
                                        onChange={(e) => setSusulanModal((prev) => ({ ...prev, catatan: e.target.value }))}
                                        className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-200"
                                    />
                                </div>

                                {susulanModal.singleTarget?.akses_susulan?.is_aktif && (
                                    <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                        <div className="text-xs text-rose-800">
                                            <p className="font-bold">Cabut Akses Susulan Aktif</p>
                                            <p className="mt-0.5 text-[11px] text-rose-700">
                                                {susulanModal.singleTarget.akses_susulan.pernah_ikut_susulan
                                                    ? 'Siswa tidak bisa masuk lagi, namun penanda "Ikut Susulan" tetap tersimpan.'
                                                    : 'Siswa akan langsung dicabut dari daftar akses susulan.'}
                                            </p>
                                        </div>
                                        <button
                                            type="button"
                                            disabled={susulanModal.revoking || susulanModal.loading}
                                            onClick={() => handleRevokeSusulan(susulanModal.singleTarget.id_siswa)}
                                            className="rounded-xl border border-rose-300 bg-white px-3.5 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100 transition disabled:opacity-60 whitespace-nowrap"
                                        >
                                            {susulanModal.revoking ? 'Mencabut...' : 'Cabut Akses'}
                                        </button>
                                    </div>
                                )}
                            </div>

                            <div className="border-t border-border bg-slate-50/70 px-5 py-3.5 sm:px-6 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2.5 shrink-0">
                                <span className="text-xs text-slate-500 text-center sm:text-left">
                                    {susulanModal.selectedIds.length} siswa dipilih untuk akses susulan
                                </span>
                                <div className="flex items-center justify-end gap-2">
                                    <button
                                        type="button"
                                        onClick={closeSusulanModal}
                                        disabled={susulanModal.loading || susulanModal.revoking}
                                        className="rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold text-slate-600 hover:bg-slate-200/70 transition disabled:opacity-50"
                                    >
                                        Batal
                                    </button>
                                    <button
                                        type="submit"
                                        disabled={susulanModal.loading || susulanModal.revoking || susulanModal.selectedIds.length === 0}
                                        className="rounded-xl bg-violet-600 px-5 py-2 text-xs sm:text-sm font-bold text-white shadow-sm hover:bg-violet-700 transition disabled:opacity-50"
                                    >
                                        {susulanModal.loading ? 'Menyimpan...' : 'Simpan Akses Susulan'}
                                    </button>
                                </div>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            <ImageLightboxModal
                imageUrl={zoomedImageUrl}
                alt="Pratinjau Gambar Soal"
                caption="Gambar Pendukung Soal"
                onClose={() => setZoomedImageUrl(null)}
            />
        </DashboardLayout>
    );
}
