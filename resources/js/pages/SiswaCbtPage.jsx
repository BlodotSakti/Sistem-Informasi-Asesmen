import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import AnalisisDiagnostikCard from '../components/ui/AnalisisDiagnostikCard';
import ImageLightboxModal from '../components/ui/ImageLightboxModal';
import CbtAudioPlayer from '../components/ui/CbtAudioPlayer';
import FormSelect from '../components/ui/FormSelect';
import { MenjodohkanReviewList } from '../components/ui/SoalJenisEditor';
import MathText, { MathEssayAnswerDisplay } from '../components/ui/MathText';
import { MathEssayEditor } from '../components/ui/MathEquationEditor';
import { getMediaUrl } from '../lib/api';
import {
    formatJenisSoalLabel,
    parseMenjodohkanOpsi,
    parseMenjodohkanMap,
    getPgOptionImage,
    getMenjodohkanOptionImage,
    shouldHidePgOptionText,
    classifySoalStatus,
    summarizeSoalStatuses,
} from '../lib/soalHelpers';

function apiBase(path) {
    return `${window.location.origin}${path}`;
}

export default function SiswaCbtPage({ session, onLogout, idSesi }) {
    // Kunci unik berbasis ID Siswa agar jika berganti akun di peramban yang sama tidak saling menimpa
    const studentId = session?.user?.profile?.id_siswa || session?.user?.id_pengguna || 'u0';
    const storageKey = `cbt-jawaban-${studentId}-${idSesi}`;
    const startStorageKey = `cbt-start-${studentId}-${idSesi}`;
    const remainingStorageKey = `cbt-remaining-${studentId}-${idSesi}`;
    const tokenStorageKey = `cbt-token-${studentId}-${idSesi}`;

    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState(null);
    const [completedMessage, setCompletedMessage] = useState(null);
    const [sesiData, setSesiData] = useState(null);
    const [soalData, setSoalData] = useState([]);
    const [jawaban, setJawaban] = useState({});
    const [currentIndex, setCurrentIndex] = useState(0);
    const [timeLeft, setTimeLeft] = useState(0);
    const timeLeftRef = useRef(0);
    useEffect(() => {
        timeLeftRef.current = timeLeft;
    }, [timeLeft]);
    const [resultData, setResultData] = useState(null);
    const [showSummary, setShowSummary] = useState(false);
    const [openMatchingIndex, setOpenMatchingIndex] = useState(null);

    useEffect(() => {
        setOpenMatchingIndex(null);
    }, [currentIndex]);
    const [showConfirmModal, setShowConfirmModal] = useState(false);

    const [isLockdownActive, setIsLockdownActive] = useState(false);
    const [lockdownWarning, setLockdownWarning] = useState(null);
    const [warningToast, setWarningToast] = useState(null);
    const [submitErrorPopup, setSubmitErrorPopup] = useState(null);
    const [isLockedOut, setIsLockedOut] = useState(false);
    const isLockedOutRef = useRef(false);
    useEffect(() => {
        isLockedOutRef.current = isLockedOut;
    }, [isLockedOut]);
    const [checkingUnlock, setCheckingUnlock] = useState(false);
    const [lockdownMessage, setLockdownMessage] = useState(null);
    const [zoomedImageUrl, setZoomedImageUrl] = useState(null);
    const [zoomedImageCaption, setZoomedImageCaption] = useState('');

    const openZoomModal = (url, caption = '') => {
        setZoomedImageUrl(url || null);
        setZoomedImageCaption(caption || '');
    };

    const warningTimerRef = useRef(null);

    // Bersihkan data legacy yang tidak ter-scope per siswa (mencegah kontaminasi akun sebelumnya)
    useEffect(() => {
        try {
            localStorage.removeItem(`cbt-jawaban-${idSesi}`);
            localStorage.removeItem(`cbt-jawaban-start-${idSesi}`);
            localStorage.removeItem(`cbt-jawaban-remaining-${idSesi}`);
            localStorage.removeItem(`cbt-start-${idSesi}`);
            localStorage.removeItem(`cbt-remaining-${idSesi}`);
            sessionStorage.removeItem(`cbt-token-${idSesi}`);
            Object.keys(localStorage).forEach((k) => {
                if (k.startsWith(`cbt-audio-play-${idSesi}-`)) {
                    localStorage.removeItem(k);
                }
            });
        } catch { /* ignore */ }
    }, [idSesi]);

    const triggerWarning = useCallback((msg) => {
        if (warningTimerRef.current) {
            clearTimeout(warningTimerRef.current);
        }
        setWarningToast(msg);
        warningTimerRef.current = setTimeout(() => {
            setWarningToast(null);
        }, 3000);
    }, []);

    useEffect(() => {
        return () => {
            if (warningTimerRef.current) {
                clearTimeout(warningTimerRef.current);
            }
        };
    }, []);

    const reportCheating = useCallback(async (jenis, keterangan) => {
        if (isLockedOutRef.current) return; // Cegah trigger berulang jika sudah terkunci
        isLockedOutRef.current = true;
        setIsLockdownActive(false); // Matikan event listener agar tidak trigger berulang
        setIsLockedOut(true);
        setLockdownMessage(keterangan);

        try {
            // Simpan sisa waktu pengerjaan saat terjadi pelanggaran agar timer tidak reset / bertambah
            if (timeLeftRef.current > 0) {
                localStorage.setItem(remainingStorageKey, String(timeLeftRef.current));
            }
        } catch { /* ignore */ }

        try {
            await fetch(apiBase(`/api/siswa/cbt/${idSesi}/log-pelanggaran`), {
                method: 'POST',
                credentials: 'same-origin',
                headers: {
                    'Content-Type': 'application/json',
                    Accept: 'application/json',
                    'X-Requested-With': 'XMLHttpRequest',
                    ...(session?.token ? { Authorization: `Bearer ${session.token}` } : {}),
                    'X-CSRF-TOKEN': window.__APP_CSRF__ || '',
                },
                body: JSON.stringify({ jenis_pelanggaran: jenis, keterangan }),
            });
        } catch { /* silent fail */ }
    }, [idSesi, session?.token, remainingStorageKey]);

    const saveTimerRef = useRef({});
    const activeSoal = soalData[currentIndex];

    // Browser Lockdown & Anti-Copy-Paste Event Listeners
    useEffect(() => {
        if (!isLockdownActive || resultData) return;

        const handleVisibilityChange = () => {
            if (document.hidden && !isLockedOutRef.current) {
                reportCheating('tab_switch', 'Anda terdeteksi berpindah tab atau meminimalkan browser.');
            }
        };

        const handleBlur = () => {
            if (!isLockedOutRef.current) {
                reportCheating('blur', 'Jendela ujian kehilangan fokus. Pastikan Anda tidak membuka aplikasi lain.');
            }
        };

        const handleContextMenu = (e) => {
            e.preventDefault();
            triggerWarning('Klik kanan dinonaktifkan demi keamanan dan kejujuran ujian.');
        };

        const handleCopy = (e) => {
            e.preventDefault();
            triggerWarning('Tindakan menyalin teks (Copy) tidak diizinkan selama ujian.');
        };

        const handlePaste = (e) => {
            e.preventDefault();
            triggerWarning('Tindakan menempelkan teks (Paste) tidak diizinkan selama ujian.');
        };

        const handleCut = (e) => {
            e.preventDefault();
            triggerWarning('Tindakan memotong teks (Cut) tidak diizinkan selama ujian.');
        };

        const handleDragStart = (e) => {
            e.preventDefault();
        };

        const handleDrop = (e) => {
            e.preventDefault();
            triggerWarning('Tindakan menyeret teks (Drag-and-Drop) tidak diizinkan.');
        };

        const handleKeyDown = (e) => {
            const isCtrlOrMeta = e.ctrlKey || e.metaKey;
            const key = e.key.toLowerCase();

            // Cegah pintasan Ctrl+C (Copy), Ctrl+V (Paste), Ctrl+X (Cut)
            if (isCtrlOrMeta && (key === 'c' || key === 'v' || key === 'x')) {
                e.preventDefault();
                const actionName = key === 'c' ? 'Copy' : key === 'v' ? 'Paste' : 'Cut';
                triggerWarning(`Kombinasi tombol Ctrl+${key.toUpperCase()} (${actionName}) tidak diizinkan selama ujian.`);
                return;
            }

            // Cegah Shift+Insert (Paste) & Ctrl+Insert (Copy)
            if ((e.shiftKey && e.key === 'Insert') || (e.ctrlKey && e.key === 'Insert')) {
                e.preventDefault();
                triggerWarning('Tombol pintasan copy-paste dinonaktifkan.');
                return;
            }

            // Cegah Ctrl+U (View Source), Ctrl+S (Save Page), Ctrl+P (Print)
            if (isCtrlOrMeta && (key === 'u' || key === 's' || key === 'p')) {
                e.preventDefault();
                return;
            }

            // Cegah F12 (Inspect Element)
            if (e.key === 'F12') {
                e.preventDefault();
                triggerWarning('Tombol F12 (Developer Tools) dinonaktifkan.');
                return;
            }
        };

        const handleFullscreenChange = () => {
            if (!document.fullscreenElement && !document.webkitIsFullScreen && !document.mozFullScreen) {
                if (!isLockedOutRef.current) {
                    reportCheating('fullscreen_exit', 'Anda keluar dari mode layar penuh.');
                }
            }
        };

        document.addEventListener('visibilitychange', handleVisibilityChange);
        window.addEventListener('blur', handleBlur);
        document.addEventListener('contextmenu', handleContextMenu);
        document.addEventListener('copy', handleCopy);
        document.addEventListener('paste', handlePaste);
        document.addEventListener('cut', handleCut);
        document.addEventListener('dragstart', handleDragStart);
        document.addEventListener('drop', handleDrop);
        document.addEventListener('keydown', handleKeyDown);
        document.addEventListener('fullscreenchange', handleFullscreenChange);
        document.addEventListener('webkitfullscreenchange', handleFullscreenChange);
        document.addEventListener('mozfullscreenchange', handleFullscreenChange);
        document.addEventListener('MSFullscreenChange', handleFullscreenChange);

        return () => {
            document.removeEventListener('visibilitychange', handleVisibilityChange);
            window.removeEventListener('blur', handleBlur);
            document.removeEventListener('contextmenu', handleContextMenu);
            document.removeEventListener('copy', handleCopy);
            document.removeEventListener('paste', handlePaste);
            document.removeEventListener('cut', handleCut);
            document.removeEventListener('dragstart', handleDragStart);
            document.removeEventListener('drop', handleDrop);
            document.removeEventListener('keydown', handleKeyDown);
            document.removeEventListener('fullscreenchange', handleFullscreenChange);
            document.removeEventListener('webkitfullscreenchange', handleFullscreenChange);
            document.removeEventListener('mozfullscreenchange', handleFullscreenChange);
            document.removeEventListener('MSFullscreenChange', handleFullscreenChange);
        };
    }, [isLockdownActive, resultData, reportCheating, triggerWarning]);

    // Persist jawaban to localStorage whenever it changes
    useEffect(() => {
        if (Object.keys(jawaban).length > 0 && !resultData) {
            try {
                localStorage.setItem(storageKey, JSON.stringify(jawaban));
            } catch { /* ignore quota errors */ }
        }
    }, [jawaban, storageKey, resultData]);

    // Load exam data (supports silent background checking for auto-unlock)
    const loadExamData = useCallback(async (silent = false) => {
        try {
            if (!silent) setLoading(true);
            const url = new URL(apiBase(`/api/siswa/cbt/${idSesi}`), window.location.origin || 'http://localhost');
            const searchParams = new URLSearchParams(window.location.search);
            let examToken = searchParams.get('token');
            if (examToken) {
                try { sessionStorage.setItem(tokenStorageKey, examToken); } catch { /* ignore */ }
            } else {
                try { examToken = sessionStorage.getItem(tokenStorageKey); } catch { /* ignore */ }
            }
            if (examToken) {
                url.searchParams.append('token', examToken);
            }

            const response = await fetch(url.toString(), {
                credentials: 'same-origin',
                headers: {
                    Accept: 'application/json',
                    'X-Requested-With': 'XMLHttpRequest',
                    ...(session?.token ? { Authorization: `Bearer ${session.token}` } : {}),
                },
            });

            if (!response.ok) {
                const errorBody = await response.json().catch(() => ({}));
                if (response.status === 403 && errorBody.locked) {
                    isLockedOutRef.current = true;
                    setIsLockedOut(true);
                    setLockdownMessage(errorBody.message || 'Ujian Terkunci karena terdeteksi pelanggaran.');
                    setLoading(false);
                    return false;
                }
                if (errorBody.sudah_dikerjakan) {
                    setCompletedMessage(errorBody.message || 'Anda sudah menyelesaikan ujian ini. Pengerjaan ulang tidak diperbolehkan oleh guru.');
                    throw new Error('SUDAH_DIKERJAKAN');
                }
                throw new Error(errorBody.message || 'Gagal memuat data ujian');
            }

            const data = await response.json();

            // Status kunci dibuka oleh guru pengawas
            isLockedOutRef.current = false;
            setIsLockedOut(false);
            setLockdownMessage(null);

            setSesiData(data.sesi);
            setSoalData(data.soal);

            // Merge: server answers + localStorage (localStorage takes priority)
            const serverAnswers = {};
            (data.jawaban_tersimpan || []).forEach((j) => {
                serverAnswers[j.id_detail] = j.teks_jawaban;
            });

            let localAnswers = {};
            try {
                const stored = localStorage.getItem(storageKey);
                if (stored) localAnswers = JSON.parse(stored);
            } catch { /* ignore */ }

            // Merge: localStorage overrides server
            setJawaban({ ...serverAnswers, ...localAnswers });

            // Initialize timer
            const now = new Date().getTime();
            const durationMs = data.sesi.durasi_menit * 60 * 1000;
            
            let studentStartTime = localStorage.getItem(startStorageKey);
            const savedRemaining = localStorage.getItem(remainingStorageKey);

            if (savedRemaining !== null && savedRemaining !== undefined) {
                // Siswa kembali setelah terkunci: lanjutkan sisa waktu yang tersimpan
                const preservedRemaining = Math.max(0, parseInt(savedRemaining, 10));
                studentStartTime = String(now - (durationMs - preservedRemaining * 1000));
                localStorage.setItem(startStorageKey, studentStartTime);
                localStorage.removeItem(remainingStorageKey);
            } else if (!studentStartTime || ((data.jawaban_tersimpan || []).length === 0 && (parseInt(studentStartTime, 10) + durationMs) <= now)) {
                studentStartTime = String(now);
                localStorage.setItem(startStorageKey, studentStartTime);
                (data.soal || []).forEach((s) => {
                    try { 
                        localStorage.removeItem(`cbt-audio-play-${studentId}-${idSesi}-${s.id_detail}`);
                        localStorage.removeItem(`cbt-audio-play-${idSesi}-${s.id_detail}`);
                    } catch { /* ignore */ }
                });
            }
            
            let endTime = parseInt(studentStartTime, 10) + durationMs;

            if (data.sesi.waktu_selesai) {
                const absoluteEndTime = new Date(data.sesi.waktu_selesai).getTime();
                if (absoluteEndTime < endTime) {
                    endTime = absoluteEndTime;
                }
            }

            const remaining = Math.max(0, Math.floor((endTime - now) / 1000));

            setTimeLeft(remaining);
            setError(null);
            setLoading(false);
            return true;
        } catch (err) {
            setError(err.message);
            setLoading(false);
            return false;
        }
    }, [idSesi, session?.token, studentId, storageKey, startStorageKey, remainingStorageKey, tokenStorageKey]);

    // Initial load
    useEffect(() => {
        loadExamData(false);
    }, [loadExamData]);

    // Polling background otomatis ketika ujian terkunci agar otomatis terbuka saat guru klik Buka Kunci
    useEffect(() => {
        if (!isLockedOut) return;

        const interval = setInterval(() => {
            loadExamData(true);
        }, 3500);

        return () => clearInterval(interval);
    }, [isLockedOut, loadExamData]);

    // Auto-save a single answer to backend (debounced per id_detail)
    const autoSaveAnswer = useCallback((idDetail, teksJawaban) => {
        if (saveTimerRef.current[idDetail]) {
            clearTimeout(saveTimerRef.current[idDetail]);
        }
        saveTimerRef.current[idDetail] = setTimeout(async () => {
            try {
                await fetch(apiBase(`/api/siswa/cbt/${idSesi}/save-answer`), {
                    method: 'POST',
                    credentials: 'same-origin',
                    headers: {
                        'Content-Type': 'application/json',
                        Accept: 'application/json',
                        'X-Requested-With': 'XMLHttpRequest',
                        ...(session?.token ? { Authorization: `Bearer ${session.token}` } : {}),
                        'X-CSRF-TOKEN': window.__APP_CSRF__ || '',
                    },
                    body: JSON.stringify({ id_detail: idDetail, teks_jawaban: teksJawaban }),
                });
            } catch { /* silent fail — localStorage is the backup */ }
        }, 2000);
    }, [idSesi, session?.token]);

    // Submit handler
    const handleSubmit = useCallback(async () => {
        if (submitting) return;
        setSubmitting(true);

        const payload = (soalData && soalData.length > 0)
            ? soalData.map((s) => ({
                id_detail: parseInt(s.id_detail, 10),
                teks_jawaban: jawaban[s.id_detail] ?? '',
            }))
            : Object.entries(jawaban).map(([id_detail, teks_jawaban]) => ({
                id_detail: parseInt(id_detail, 10),
                teks_jawaban,
            }));

        try {
            const response = await fetch(apiBase(`/api/siswa/cbt/${idSesi}/submit`), {
                method: 'POST',
                credentials: 'same-origin',
                headers: {
                    'Content-Type': 'application/json',
                    Accept: 'application/json',
                    'X-Requested-With': 'XMLHttpRequest',
                    ...(session?.token ? { Authorization: `Bearer ${session.token}` } : {}),
                    'X-CSRF-TOKEN': window.__APP_CSRF__ || '',
                },
                body: JSON.stringify({ jawaban: payload }),
            });

            if (!response.ok) {
                const errorBody = await response.json().catch(() => ({}));
                if (response.status === 403 && errorBody.locked) {
                    setIsLockedOut(true);
                    setLockdownMessage(errorBody.message || 'Ujian Terkunci karena terdeteksi pelanggaran saat menyimpan.');
                    return; // Stop submission
                }
                throw new Error(errorBody.message || 'Gagal menyimpan jawaban ujian');
            }

            const result = await response.json();

            // Clear localStorage on success
            try { 
                localStorage.removeItem(storageKey); 
                localStorage.removeItem(startStorageKey);
                localStorage.removeItem(remainingStorageKey);
                (soalData || []).forEach((s) => {
                    localStorage.removeItem(`cbt-audio-play-${studentId}-${idSesi}-${s.id_detail}`);
                    localStorage.removeItem(`cbt-audio-play-${idSesi}-${s.id_detail}`);
                });
                sessionStorage.removeItem(tokenStorageKey);
            } catch { /* ignore */ }

            setResultData(result);
        } catch (err) {
            setSubmitErrorPopup(err.message || "Terjadi kesalahan saat mengumpulkan ujian.");
            setSubmitting(false);
        }
    }, [jawaban, session?.token, idSesi, submitting, storageKey, startStorageKey, remainingStorageKey, tokenStorageKey, studentId, soalData]);

    // Timer
    useEffect(() => {
        if (loading || submitting || resultData || error || isLockedOut) return;

        if (timeLeft <= 0) {
            // Jika waktu sudah habis di awal, otomatis kumpulkan
            handleSubmit();
            return;
        }

        const timerId = setInterval(() => {
            setTimeLeft((prev) => {
                if (prev <= 1) {
                    clearInterval(timerId);
                    handleSubmit();
                    return 0;
                }
                return prev - 1;
            });
        }, 1000);

        return () => clearInterval(timerId);
    }, [loading, submitting, timeLeft, handleSubmit, resultData]);

    // Lockdown
    useEffect(() => {
        if (resultData) return;
        const handleContextMenu = (e) => e.preventDefault();
        const handleVisibilityChange = () => {
            if (document.visibilityState === 'hidden') {
                // Silently ignore or implement actual logging if backend supports it in the future
                // Currently removed to match the silent lock behavior of contextmenu
            }
        };
        window.addEventListener('contextmenu', handleContextMenu);
        document.addEventListener('visibilitychange', handleVisibilityChange);
        return () => {
            window.removeEventListener('contextmenu', handleContextMenu);
            document.removeEventListener('visibilitychange', handleVisibilityChange);
        };
    }, [resultData]);

    // Answer handlers
    const handleAnswerChange = (idDetail, value) => {
        setJawaban((prev) => ({ ...prev, [idDetail]: value }));
        autoSaveAnswer(idDetail, value);
    };

    const handleAnswerChangeKompleks = (idDetail, opsi, isChecked) => {
        setJawaban((prev) => {
            const currentAnsStr = prev[idDetail];
            let currentArr = [];
            try {
                if (currentAnsStr) currentArr = JSON.parse(currentAnsStr);
                if (!Array.isArray(currentArr)) currentArr = [];
            } catch { currentArr = []; }

            const nextSet = new Set(currentArr);
            if (isChecked) nextSet.add(opsi);
            else nextSet.delete(opsi);

            const nextArr = Array.from(nextSet);
            const nextValue = nextArr.length > 0 ? JSON.stringify(nextArr) : '';
            autoSaveAnswer(idDetail, nextValue);
            return { ...prev, [idDetail]: nextValue };
        });
    };

    const handleAnswerChangeMenjodohkan = (idDetail, leftItem, rightValue) => {
        setJawaban((prev) => {
            const currentMap = parseMenjodohkanMap(prev[idDetail]);
            if (rightValue) {
                currentMap[leftItem] = rightValue;
            } else {
                delete currentMap[leftItem];
            }
            const nextValue = Object.keys(currentMap).length > 0 ? JSON.stringify(currentMap) : '';
            autoSaveAnswer(idDetail, nextValue);
            return { ...prev, [idDetail]: nextValue };
        });
    };

    const getSoalAnswerStatus = (soal) => {
        const raw = jawaban[soal.id_detail];
        if (!raw) return { answered: false, partial: false, label: 'Belum' };
        if (soal.jenis_soal === 'menjodohkan') {
            const { kiri } = parseMenjodohkanOpsi(soal.opsi_jawaban);
            const map = parseMenjodohkanMap(raw);
            const matchedCount = kiri.filter((k) => Boolean(map[k])).length;
            if (matchedCount === 0) return { answered: false, partial: false, label: 'Belum' };
            if (kiri.length > 0 && matchedCount < kiri.length) {
                return { answered: true, partial: true, label: `Sebagian (${matchedCount}/${kiri.length})` };
            }
            return { answered: true, partial: false, label: 'Terjawab' };
        }
        return { answered: true, partial: false, label: 'Terjawab' };
    };

    const formatTime = (seconds) => {
        const h = Math.floor(seconds / 3600);
        const m = Math.floor((seconds % 3600) / 60);
        const s = seconds % 60;
        if (h > 0) return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
        return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    };

    const renderZoomModal = () => (
        <ImageLightboxModal
            imageUrl={zoomedImageUrl}
            alt={zoomedImageCaption || 'Pratinjau Gambar Soal Diperbesar'}
            caption={zoomedImageCaption}
            onClose={() => {
                setZoomedImageUrl(null);
                setZoomedImageCaption('');
            }}
        />
    );

    // --- RESULT SCREEN ---
    if (resultData) {
        const detailHasilList = Array.isArray(resultData.detail_hasil) ? resultData.detail_hasil : [];
        const statusSummary = summarizeSoalStatuses(detailHasilList);
        const hasCompleteDetail = detailHasilList.length > 0 && detailHasilList.length >= Number(resultData.jumlah_soal || 0);

        const skorPercobaanIni = resultData.skor_percobaan_ini !== undefined && resultData.skor_percobaan_ini !== null
            ? Number(resultData.skor_percobaan_ini)
            : Number(resultData.total_skor || 0);
        const skorResmi = Number(resultData.total_skor ?? skorPercobaanIni);
        const benarPercobaanIni = hasCompleteDetail
            ? statusSummary.benar
            : (resultData.jumlah_benar_percobaan_ini !== undefined && resultData.jumlah_benar_percobaan_ini !== null
                ? Number(resultData.jumlah_benar_percobaan_ini)
                : Number(resultData.jumlah_benar || 0));
        const sebagianPercobaanIni = statusSummary.sebagian;
        const menungguPercobaanIni = statusSummary.menunggu;
        const salahPercobaanIni = hasCompleteDetail
            ? statusSummary.salah
            : Math.max(
                0,
                (resultData.jumlah_salah_percobaan_ini !== undefined && resultData.jumlah_salah_percobaan_ini !== null
                    ? Number(resultData.jumlah_salah_percobaan_ini)
                    : Number(resultData.jumlah_salah || 0)) - sebagianPercobaanIni
            );
        const hasSebagianBenar = sebagianPercobaanIni > 0;
        const hasMenungguKoreksi = menungguPercobaanIni > 0;
        const summaryCardCount = 4 + (hasSebagianBenar ? 1 : 0) + (hasMenungguKoreksi ? 1 : 0);
        const summaryGridClass = summaryCardCount >= 6
            ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-6'
            : summaryCardCount === 5
                ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5'
                : 'grid-cols-2 sm:grid-cols-4';
        const nilaiHero = Number(skorPercobaanIni.toFixed(2));
        return (
            <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50 font-sans text-slate-900">
                <div className="mx-auto max-w-4xl px-4 sm:px-6 py-8 sm:py-12">
                    {/* Score Hero */}
                    <div className="mb-8 sm:mb-10 rounded-2xl sm:rounded-3xl border border-border bg-white p-6 sm:p-10 text-center shadow-lg">
                        <div className="mx-auto mb-4 flex h-28 w-28 sm:h-40 sm:w-40 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 shadow-xl">
                            <span data-testid="cbt-result-hero-score" className="text-2xl sm:text-4xl font-black text-white">{nilaiHero}</span>
                        </div>
                        <h1 className="text-2xl sm:text-3xl font-bold text-slate-800">Ujian Selesai!</h1>
                        <p className="mt-2 text-lg text-slate-500">{resultData.mata_pelajaran} — <span className="capitalize">{resultData.jenis_asesmen}</span></p>
                        <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                            <div className="inline-flex items-center rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
                                Tipe Soal: <span className="ml-1 uppercase text-slate-800">{resultData.tipe_soal || 'CBT'}</span>
                            </div>
                            {resultData.sesi?.is_susulan && (
                                <div className="inline-flex items-center gap-1 rounded-full bg-violet-100 border border-violet-300 px-3 py-1 text-xs font-bold text-violet-800">
                                    📌 Ujian Susulan
                                </div>
                            )}
                            {Number(resultData.percobaan_ke || 1) > 1 && (
                                <div className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-bold ${
                                    resultData.sesi?.metode_penilaian === 'terbaru'
                                        ? 'bg-sky-50 border-sky-200 text-sky-700'
                                        : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                                }`}>
                                    {resultData.sesi?.metode_penilaian === 'terbaru'
                                        ? `🕒 Nilai Terbaru Digunakan (Percobaan ke-${resultData.percobaan_dipakai ?? resultData.percobaan_ke})`
                                        : `🏆 Nilai Tertinggi Digunakan (Percobaan ke-${resultData.percobaan_dipakai ?? resultData.percobaan_tertinggi ?? resultData.percobaan_ke})`}
                                </div>
                            )}
                        </div>
                        {Number(resultData.percobaan_ke || 1) > 1 && Number(skorPercobaanIni.toFixed(2)) !== Number(skorResmi.toFixed(2)) && (
                            <p className="mt-2 text-xs text-slate-500">
                                Skor percobaan ke-{resultData.percobaan_ke} ini: <strong className="text-slate-700">{skorPercobaanIni.toFixed(2)}</strong> • Skor resmi yang tercatat: <strong className="text-primary">{skorResmi.toFixed(2)}</strong>
                            </p>
                        )}

                        {hasMenungguKoreksi && (
                            <div className="mt-4 rounded-2xl border border-sky-200 bg-sky-50/80 px-4 py-3 text-left text-xs sm:text-sm text-sky-900" data-testid="banner-menunggu-koreksi">
                                <span className="font-bold">⏳ Menunggu Koreksi Guru:</span> Terdapat <strong>{menungguPercobaanIni} soal esai</strong> yang dikoreksi manual oleh Guru. Skor akhir Anda akan diperbarui otomatis setelah Guru menyelesaikan penilaian dan memvalidasi nilai.
                            </div>
                        )}

                        <div className={`mt-8 grid gap-3 sm:gap-4 ${summaryGridClass}`}>
                            <div className="rounded-2xl bg-primary/5 px-4 py-5">
                                <p className="text-2xl font-bold text-primary">{skorPercobaanIni.toFixed(2)}</p>
                                <p className="mt-1 text-xs font-medium text-primary">Skor / {resultData.total_bobot}</p>
                            </div>
                            <div className="rounded-2xl bg-emerald-50 px-4 py-5" data-testid="summary-card-benar">
                                <p className="text-2xl font-bold text-emerald-700">{benarPercobaanIni}</p>
                                <p className="mt-1 text-xs font-medium text-emerald-600">Benar</p>
                            </div>
                            {hasSebagianBenar && (
                                <div className="rounded-2xl border border-amber-200/70 bg-amber-50 px-4 py-5" data-testid="summary-card-sebagian">
                                    <p className="text-2xl font-bold text-amber-700">{sebagianPercobaanIni}</p>
                                    <p className="mt-1 text-xs font-medium text-amber-700">Sebagian Benar</p>
                                </div>
                            )}
                            {hasMenungguKoreksi && (
                                <div className="rounded-2xl border border-sky-200/80 bg-sky-50 px-4 py-5" data-testid="summary-card-menunggu">
                                    <p className="text-2xl font-bold text-sky-700">{menungguPercobaanIni}</p>
                                    <p className="mt-1 text-xs font-medium text-sky-700">Menunggu Koreksi</p>
                                </div>
                            )}
                            <div className="rounded-2xl bg-rose-50 px-4 py-5" data-testid="summary-card-salah">
                                <p className="text-2xl font-bold text-rose-700">{salahPercobaanIni}</p>
                                <p className="mt-1 text-xs font-medium text-error">Salah</p>
                            </div>
                            <div className={`rounded-2xl px-4 py-5 ${summaryCardCount === 5 ? 'col-span-2 sm:col-span-1 bg-slate-100/80' : summaryCardCount >= 6 ? 'bg-slate-100/80' : 'bg-amber-50'}`} data-testid="summary-card-total">
                                <p className={`text-2xl font-bold ${summaryCardCount > 4 ? 'text-slate-700' : 'text-amber-700'}`}>{resultData.jumlah_soal}</p>
                                <p className={`mt-1 text-xs font-medium ${summaryCardCount > 4 ? 'text-slate-500' : 'text-accent'}`}>Total Soal</p>
                            </div>
                        </div>
                    </div>

                    {/* Per-soal breakdown */}
                    <h2 className="mb-4 text-xl font-bold text-slate-800">Ringkasan Jawaban</h2>
                    <div className="space-y-4">
                        {detailHasilList.map((rawItem, idx) => {
                            const soalFromExam = (soalData || []).find((s) => Number(s.id_detail) === Number(rawItem.id_detail)) || {};
                            const item = {
                                ...soalFromExam,
                                ...rawItem,
                                gambar_soal: rawItem.gambar_soal ?? soalFromExam.gambar_soal,
                                gambar_soal_url: rawItem.gambar_soal_url ?? soalFromExam.gambar_soal_url,
                                gambar_opsi: rawItem.gambar_opsi ?? soalFromExam.gambar_opsi,
                                audio_soal: rawItem.audio_soal ?? soalFromExam.audio_soal,
                                audio_soal_url: rawItem.audio_soal_url ?? soalFromExam.audio_soal_url,
                                batas_putar_audio: rawItem.batas_putar_audio ?? soalFromExam.batas_putar_audio,
                            };
                            const imgSrc = getMediaUrl(item.gambar_soal_url || item.gambar_soal);
                            const audioSrc = getMediaUrl(item.audio_soal_url || item.audio_soal);
                            const soalStatus = classifySoalStatus(item);

                            return (
                            <div key={item.id_detail || idx} className={`rounded-2xl border p-5 shadow-sm ${soalStatus === 'benar' ? 'border-emerald-200 bg-emerald-50/40' : soalStatus === 'sebagian' ? 'border-amber-200 bg-amber-50/40' : soalStatus === 'menunggu' ? 'border-sky-200 bg-sky-50/40' : 'border-rose-200 bg-rose-50/40'}`}>
                                <div className="flex flex-wrap items-start justify-between gap-2">
                                    <h3 className="font-semibold text-slate-800">Soal {idx + 1}</h3>
                                    <span className={`rounded-full px-3 py-1 text-xs font-bold ${soalStatus === 'benar' ? 'bg-emerald-100 text-emerald-700' : soalStatus === 'sebagian' ? 'bg-amber-100 text-amber-800' : soalStatus === 'menunggu' ? 'bg-sky-100 text-sky-800' : 'bg-rose-100 text-rose-700'}`}>
                                        {soalStatus === 'menunggu'
                                            ? `⏳ Menunggu Koreksi Guru (Bobot ${Number(item.bobot_nilai).toFixed(2).replace(/\.00$/, '')})`
                                            : `${soalStatus === 'benar' ? '✓ Benar' : soalStatus === 'sebagian' ? '◐ Sebagian Benar' : '✗ Salah'} — ${Number(item.skor_diperoleh).toFixed(2).replace(/\.00$/, '')}/${Number(item.bobot_nilai).toFixed(2).replace(/\.00$/, '')}`}
                                    </span>
                                </div>
                                <p className="mt-2 text-sm text-slate-600 whitespace-pre-wrap">
                                    <MathText text={item.isi_soal} />
                                </p>
                                {imgSrc && (
                                    <div className="mt-3">
                                        <div className="inline-block max-w-full">
                                            <img
                                                src={imgSrc}
                                                alt="Gambar Soal"
                                                onClick={() => setZoomedImageUrl(imgSrc)}
                                                title="Klik untuk memperbesar gambar"
                                                className="max-h-48 sm:max-h-56 max-w-full cursor-zoom-in rounded-lg border border-border object-contain shadow-sm transition hover:opacity-95"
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
                                    <div className="mt-4">
                                        <CbtAudioPlayer
                                            src={audioSrc}
                                            idSesi={idSesi}
                                            idDetail={item.id_detail}
                                            idSiswa={studentId}
                                            batasPutar={item.batas_putar_audio}
                                            isReview={true}
                                        />
                                    </div>
                                )}
                                {item.jenis_soal === 'menjodohkan' ? (
                                    <MenjodohkanReviewList
                                        opsiJawaban={item.opsi_jawaban}
                                        jawabanSiswa={item.jawaban_siswa}
                                        kunciJawaban={item.kunci_jawaban}
                                        gambarOpsi={item.gambar_opsi}
                                        onZoomImage={(url, caption) => openZoomModal(url, caption)}
                                        showKunci={resultData.sesi?.tampilkan_kunci !== false}
                                    />
                                ) : Array.isArray(item.opsi_jawaban) && item.opsi_jawaban.length > 0 && (
                                    <div className="mt-3 grid gap-2">
                                        {item.opsi_jawaban.map((opsi, oIdx) => {
                                            let kunciArr = [item.kunci_jawaban];
                                            try { const p = JSON.parse(item.kunci_jawaban); if (Array.isArray(p)) kunciArr = p; } catch {}
                                            let jawabanArr = [item.jawaban_siswa];
                                            try { const p = JSON.parse(item.jawaban_siswa); if (Array.isArray(p)) jawabanArr = p; } catch {}

                                            const isCorrectOption = kunciArr.includes(opsi);
                                            const isChosenOption = jawabanArr.includes(opsi);
                                            const optImgRaw = getPgOptionImage(item.gambar_opsi, opsi);
                                            const optImgSrc = optImgRaw ? getMediaUrl(optImgRaw) : null;
                                            const letter = String.fromCharCode(65 + oIdx);
                                            const isResultAcakOpsi = Boolean(resultData.sesi?.acak_opsi ?? sesiData?.acak_opsi);
                                            const hideOptionText = shouldHidePgOptionText(opsi, Boolean(optImgSrc), isResultAcakOpsi);
                                            const zoomCaption = hideOptionText ? `Opsi ${letter}` : `Opsi ${letter} — ${opsi}`;

                                            let style = 'border-border bg-white text-slate-600';
                                            let label = '';
                                            let icon = '○';

                                            if (isChosenOption && isCorrectOption) {
                                                style = 'border-emerald-300 bg-emerald-50 text-emerald-800 shadow-sm';
                                                icon = '✓';
                                                label = resultData.sesi?.tampilkan_kunci !== false ? 'Pilihan Anda (Kunci Jawaban)' : 'Pilihan Anda (Benar)';
                                            } else if (isChosenOption && !isCorrectOption) {
                                                style = 'border-rose-300 bg-rose-50 text-rose-800 shadow-sm';
                                                icon = '✗';
                                                label = 'Pilihan Anda (Salah)';
                                            } else if (!isChosenOption && isCorrectOption) {
                                                if (resultData.sesi?.tampilkan_kunci !== false) {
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

                                {item.jenis_soal !== 'menjodohkan' && (!Array.isArray(item.opsi_jawaban) || item.opsi_jawaban.length === 0) && (
                                    <div className={`mt-3 grid gap-2 text-sm ${resultData.sesi?.tampilkan_kunci !== false ? 'sm:grid-cols-2' : ''}`}>
                                        <div className="rounded-xl bg-white/80 px-4 py-2.5 border border-border">
                                            <span className="font-medium text-slate-500">Jawaban Anda:</span>
                                            <div className="mt-1.5 text-slate-800">
                                                <MathEssayAnswerDisplay text={formatJawaban(item.jawaban_siswa, item.jenis_soal)} />
                                            </div>
                                        </div>
                                        {resultData.sesi?.tampilkan_kunci !== false && (
                                            <div className="rounded-xl bg-white/80 px-4 py-2.5 border border-border">
                                                <span className="font-medium text-slate-500">
                                                    {item.use_ai_grading === false ? 'Panduan Penilaian Guru:' : 'Kunci Jawaban:'}
                                                </span>
                                                <div className="mt-1.5 text-slate-800">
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
                    <AnalisisDiagnostikCard analisis={resultData.analisis_diagnostik} />

                    <div className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-4">
                        <a href="/siswa/riwayat-cbt" className="w-full sm:w-auto rounded-xl border border-border bg-white px-6 py-3 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 text-center">
                            Lihat Riwayat CBT
                        </a>
                        <a href="/siswa/dashboard" className="w-full sm:w-auto rounded-xl bg-primary px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-primary/85 text-center">
                            Kembali ke Dashboard
                        </a>
                    </div>
                </div>
                {renderZoomModal()}
            </div>
        );
    }

    // --- LOADING ---
    if (loading) {
        return (
            <div className="flex min-h-screen items-center justify-center bg-slate-50">
                <div className="text-center">
                    <div className="mx-auto h-12 w-12 animate-spin rounded-full border-b-2 border-t-2 border-primary"></div>
                    <p className="mt-4 text-slate-500 font-medium">Memuat Soal Ujian...</p>
                </div>
            </div>
        );
    }

    // --- ALREADY COMPLETED (no retakes) ---
    if (error === 'SUDAH_DIKERJAKAN') {
        return (
            <div className="flex min-h-screen items-center justify-center bg-slate-50">
                <div className="rounded-3xl border border-emerald-200 bg-white px-8 py-8 shadow-sm max-w-md text-center space-y-4">
                    <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100">
                        <svg className="h-8 w-8 text-emerald-600" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" /></svg>
                    </div>
                    <h2 className="text-xl font-bold text-slate-900">Ujian Sudah Dikerjakan</h2>
                    <p className="text-sm text-slate-600">{completedMessage || 'Anda sudah menyelesaikan ujian ini. Pengerjaan ulang tidak diperbolehkan oleh guru.'}</p>
                    <div className="flex flex-col gap-2 pt-2">
                        <a href="/siswa/riwayat-cbt" className="inline-block rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700">Lihat Riwayat CBT</a>
                        <a href="/siswa/sesi-aktif" className="inline-block text-sm font-semibold text-slate-500 hover:text-slate-700">Kembali ke Sesi Aktif</a>
                    </div>
                </div>
            </div>
        );
    }

    // --- ERROR ---
    if (error) {
        return (
            <div className="flex min-h-screen items-center justify-center bg-slate-50">
                <div className="rounded-2xl border border-rose-200 bg-rose-50 px-6 py-4 text-rose-700 shadow-sm max-w-md text-center">
                    <h2 className="text-lg font-bold mb-2">Terjadi Kesalahan</h2>
                    <p className="text-sm">{error}</p>
                    <a href="/siswa/dashboard" className="mt-4 inline-block text-sm font-semibold text-rose-600 hover:text-rose-800">Kembali ke Dashboard</a>
                </div>
            </div>
        );
    }

    // --- LOCKDOWN REQUIREMENT ---
    if (isLockedOut) {
        return (
            <div className="flex min-h-screen items-center justify-center bg-slate-900 p-4 font-sans text-slate-100">
                <div className="w-full max-w-md overflow-hidden rounded-3xl bg-white shadow-2xl animate-pulse">
                    <div className="bg-rose-600 p-6 text-center">
                        <div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-full bg-white text-rose-600 shadow-inner">
                            <svg className="h-10 w-10" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                            </svg>
                        </div>
                        <h2 className="text-2xl font-black text-white">UJIAN TERKUNCI</h2>
                    </div>
                    <div className="p-8 text-center text-slate-700">
                        <p className="mb-4 text-base font-medium">Anda terdeteksi melakukan tindakan pelanggaran:</p>
                        <div className="mb-6 rounded-xl bg-rose-50 p-4 border border-rose-100">
                            <p className="text-sm font-semibold text-rose-700">"{lockdownMessage}"</p>
                        </div>
                        <p className="text-sm text-slate-500 mb-6">Ujian dihentikan sementara. Silakan lapor kepada Guru pengawas untuk meminta akses kelanjutan ujian (Buka Kunci).</p>
                        <div className="flex flex-col gap-2.5">
                            <button
                                type="button"
                                disabled={checkingUnlock}
                                onClick={async () => {
                                    setCheckingUnlock(true);
                                    const success = await loadExamData(false);
                                    setCheckingUnlock(false);
                                    if (!success) {
                                        triggerWarning('Ujian masih berstatus terkunci. Hubungi Guru pengawas untuk membuka kunci.');
                                    }
                                }}
                                className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-800 px-6 py-3 text-sm font-bold text-white shadow transition hover:bg-slate-700 w-full disabled:opacity-60"
                            >
                                {checkingUnlock ? (
                                    <>
                                        <svg className="animate-spin h-4 w-4 text-white" viewBox="0 0 24 24" fill="none">
                                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"></path>
                                        </svg>
                                        Memeriksa Status Ujian...
                                    </>
                                ) : (
                                    'Periksa Status & Lanjutkan Ujian'
                                )}
                            </button>
                            <a href="/siswa/dashboard" className="inline-flex items-center justify-center rounded-xl bg-slate-100 px-6 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-200 w-full">
                                Kembali ke Dashboard
                            </a>
                        </div>
                    </div>
                </div>
            </div>
        );
    }

    if (!isLockdownActive) {
        return (
            <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
                <div className="rounded-3xl border border-border bg-white px-8 py-10 shadow-lg max-w-lg text-center space-y-6">
                    <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-rose-100">
                        <svg className="h-10 w-10 text-rose-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                        </svg>
                    </div>
                    <div>
                        <h2 className="text-2xl font-bold text-slate-900 mb-2">Mode Keamanan Ujian</h2>
                        <p className="text-slate-600 leading-relaxed text-sm">
                            Ujian ini membutuhkan mode layar penuh (Fullscreen) untuk mencegah kecurangan. 
                            Anda dilarang berpindah aplikasi, membuka tab baru, menyalin/menempel jawaban, atau menekan tombol klik kanan. 
                            Segala bentuk pelanggaran akan dicatat secara otomatis.
                        </p>
                    </div>
                    <button
                        onClick={async () => {
                            try {
                                const elem = document.documentElement;
                                if (elem.requestFullscreen) {
                                    await elem.requestFullscreen();
                                } else if (elem.webkitRequestFullscreen) { /* Safari */
                                    await elem.webkitRequestFullscreen();
                                } else if (elem.msRequestFullscreen) { /* IE11 */
                                    await elem.msRequestFullscreen();
                                }
                            } catch (e) {
                                console.warn('Fullscreen API gagal atau tidak didukung:', e);
                            }
                            setIsLockdownActive(true);
                        }}
                        className="w-full rounded-2xl bg-primary px-6 py-4 text-base font-bold text-white shadow-md transition hover:bg-primary/90 focus:outline-none focus:ring-4 focus:ring-primary/30"
                    >
                        Saya Mengerti, Mulai Ujian
                    </button>
                </div>
            </div>
        );
    }

    // --- EXAM SCREEN ---
    return (
        <div className="min-h-screen bg-slate-100 font-sans text-slate-900 flex flex-col selection:bg-transparent select-none">
            {/* Anti Copy-Paste & Soft Warning Toast */}
            {warningToast && (
                <div className="fixed top-5 left-1/2 -translate-x-1/2 z-[100] w-[90%] max-w-md animate-in fade-in slide-in-from-top-4 duration-200">
                    <div className="flex items-center gap-3 rounded-2xl bg-slate-900/95 text-white px-5 py-3.5 shadow-2xl backdrop-blur-md border border-amber-400/40">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-500/20 text-amber-400">
                            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                            </svg>
                        </div>
                        <div className="flex-1 text-xs sm:text-sm font-medium text-slate-100">
                            {warningToast}
                        </div>
                        <button
                            type="button"
                            onClick={() => setWarningToast(null)}
                            className="text-slate-400 hover:text-white transition p-1"
                        >
                            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                            </svg>
                        </button>
                    </div>
                </div>
            )}

            {/* Lockdown Warning Modal */}
            {lockdownWarning && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
                    <div className="rounded-3xl border-2 border-rose-500 bg-white p-8 max-w-sm text-center shadow-2xl animate-bounce">
                        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-rose-100 text-rose-600">
                            <svg className="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                            </svg>
                        </div>
                        <h3 className="text-xl font-bold text-slate-900 mb-2">Peringatan!</h3>
                        <p className="text-rose-600 font-medium">{lockdownWarning}</p>
                    </div>
                </div>
            )}
            
            {/* Submit Error Modal */}
            {submitErrorPopup && (
                <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
                    <div className="w-full max-w-sm rounded-3xl bg-white p-6 text-center shadow-2xl">
                        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-rose-100 text-rose-600">
                            <svg className="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                            </svg>
                        </div>
                        <h3 className="mb-2 text-xl font-bold text-slate-800">Gagal Mengumpulkan</h3>
                        <p className="mb-6 text-slate-600">{submitErrorPopup}</p>
                        <button
                            onClick={() => setSubmitErrorPopup(null)}
                            className="w-full rounded-xl bg-slate-900 py-3 font-semibold text-white transition hover:bg-slate-800"
                        >
                            Tutup & Coba Lagi
                        </button>
                    </div>
                </div>
            )}

            {/* Header */}
            <header className="sticky top-0 z-10 flex flex-col sm:flex-row items-center justify-between border-b border-border bg-secondary px-3 py-3 sm:py-0 sm:px-6 sm:h-16 backdrop-blur-md shadow-sm gap-3 sm:gap-0">
                <div className="flex w-full sm:w-auto items-center space-x-3 justify-center sm:justify-start">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-accent font-bold">
                        CBT
                    </div>
                    <div className="min-w-0 text-center sm:text-left flex-1 sm:flex-none">
                        <h1 className="font-semibold leading-tight text-accent truncate text-sm sm:text-base">{sesiData?.mata_pelajaran || 'Ujian'}</h1>
                        <p className="text-[10px] sm:text-xs font-medium text-accent/80 uppercase tracking-widest truncate">
                            {sesiData?.tipe_soal || 'CBT'} • {sesiData?.jenis_asesmen}
                            {sesiData?.paket_aktif ? ` • 📦 ${sesiData.paket_aktif}` : ''}
                            {sesiData?.is_susulan ? ' • 📌 Susulan' : ''}
                        </p>
                    </div>
                </div>

                <div className="flex w-full sm:w-auto items-center gap-2 sm:gap-6">
                    <div className="flex flex-1 sm:flex-none items-center justify-center space-x-2 sm:space-x-3 rounded-xl bg-primary px-3 py-2 sm:px-4 border border-border shadow-inner">
                        <span className="relative flex h-2.5 w-2.5 sm:h-3 sm:w-3 shrink-0">
                            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-secondary/70 opacity-75"></span>
                            <span className="relative inline-flex h-2.5 w-2.5 sm:h-3 sm:w-3 rounded-full bg-secondary"></span>
                        </span>
                        <span className={`font-mono text-sm sm:text-lg font-bold tracking-wider ${timeLeft < 300 ? 'text-rose-600' : 'text-accent'}`}>
                            {formatTime(timeLeft)}
                        </span>
                    </div>
                    <button
                        onClick={() => setShowSummary(true)}
                        disabled={submitting}
                        className="flex-1 sm:flex-none rounded-xl bg-primary px-3 py-2 sm:px-5 text-xs sm:text-sm font-semibold text-accent shadow-sm transition hover:bg-primary/85 disabled:opacity-50 whitespace-nowrap text-center"
                    >
                        Kumpulkan Jawaban
                    </button>
                </div>
            </header>

            <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col lg:flex-row items-start gap-4 sm:gap-8 p-3 sm:p-6">
                {/* Mobile Question Palette */}
                <div className="w-full lg:hidden mb-4">
                    <div className="rounded-3xl border border-border bg-secondary p-6 shadow-sm">
                        <h3 className="mb-4 text-sm font-bold uppercase tracking-widest text-accent">Navigasi Soal</h3>

                        <div className="grid grid-cols-5 gap-2 sm:grid-cols-8">
                            {soalData.map((soal, idx) => {
                                const ansStatus = getSoalAnswerStatus(soal);
                                const isActive = idx === currentIndex;

                                return (
                                    <button
                                        key={soal.id_detail}
                                        onClick={() => setCurrentIndex(idx)}
                                        className={`flex h-12 w-full items-center justify-center rounded-xl font-semibold transition-all ${
                                            isActive
                                                ? 'bg-primary text-white shadow-md ring-2 ring-primary ring-offset-2'
                                                : ansStatus.partial
                                                ? 'bg-amber-100 text-amber-800 hover:bg-amber-200'
                                                : ansStatus.answered
                                                ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200'
                                                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                                        }`}
                                    >
                                        {idx + 1}
                                    </button>
                                );
                            })}
                        </div>

                        <div className="mt-8 space-y-3 border-t border-slate-100 pt-6">
                            <div className="flex items-center text-sm">
                                <span className="mr-3 block h-4 w-4 rounded-md bg-emerald-100"></span>
                                <span className="text-accent">Sudah Dijawab</span>
                            </div>
                            <div className="flex items-center text-sm">
                                <span className="mr-3 block h-4 w-4 rounded-md bg-slate-100"></span>
                                <span className="text-accent">Belum Dijawab</span>
                            </div>
                            <div className="flex items-center text-sm">
                                <span className="mr-3 block h-4 w-4 rounded-md bg-primary"></span>
                                <span className="text-accent">Sedang Dibuka</span>
                            </div>
                        </div>

                        <div className="mt-6 border-t border-slate-100 pt-4 text-center text-xs text-accent">
                            Jawaban tersimpan otomatis
                        </div>
                    </div>
                </div>

                {/* Question Area */}
                <div className="flex-1 w-full rounded-2xl sm:rounded-3xl border border-border bg-white p-4 sm:p-8 shadow-sm">
                    {showSummary ? (
                        <div className="animate-in fade-in zoom-in-95 duration-300">
                            <h2 className="mb-6 text-2xl font-bold text-slate-800 text-center">Konfirmasi Pengumpulan Jawaban</h2>
                            <p className="mb-8 text-slate-600 text-center">Pastikan semua soal telah terjawab. Anda tidak dapat mengubah jawaban setelah menekan tombol Selesai Ujian.</p>
                            
                            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 mb-10">
                                {soalData.map((soal, idx) => {
                                    const ansStatus = getSoalAnswerStatus(soal);
                                    return (
                                        <div key={soal.id_detail} className={`flex items-center justify-between gap-2 rounded-xl border p-4 ${ansStatus.partial ? 'border-amber-200 bg-amber-50' : ansStatus.answered ? 'border-emerald-200 bg-emerald-50' : 'border-rose-200 bg-rose-50'}`}>
                                            <span className="font-bold text-slate-700">Soal {idx + 1}</span>
                                            <span className={`text-xs font-semibold px-2 py-1 rounded-md ${ansStatus.partial ? 'text-amber-800 bg-amber-100' : ansStatus.answered ? 'text-emerald-700 bg-emerald-100' : 'text-rose-700 bg-rose-100'}`}>
                                                {ansStatus.label}
                                            </span>
                                        </div>
                                    );
                                })}
                            </div>

                            <div className="flex items-center justify-center space-x-4 border-t border-slate-100 pt-8">
                                <button
                                    onClick={() => setShowSummary(false)}
                                    className="rounded-xl border border-border bg-white px-6 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                                >
                                    Kembali ke Soal
                                </button>
                                <button
                                    onClick={() => setShowConfirmModal(true)}
                                    disabled={submitting}
                                    className="rounded-xl bg-primary px-8 py-3 text-sm font-semibold text-accent shadow-sm transition hover:bg-primary/85 disabled:opacity-50 flex items-center"
                                >
                                    {submitting ? 'Menyimpan...' : 'Selesai Ujian'}
                                </button>
                            </div>
                        </div>
                    ) : activeSoal ? (
                        <div className="animate-in fade-in slide-in-from-bottom-2 duration-300">
                            <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-2">
                                    <h2 className="text-xl font-bold text-slate-800">
                                        Soal No. {currentIndex + 1}
                                    </h2>
                                    <span className="rounded-lg bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">
                                        {formatJenisSoalLabel(activeSoal.jenis_soal)}
                                    </span>
                                </div>
                                <span className="rounded-lg bg-slate-100 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-slate-500">
                                    Bobot: {activeSoal.bobot_nilai}
                                </span>
                            </div>

                            <div className="prose prose-slate max-w-none text-lg leading-relaxed text-slate-700 whitespace-pre-wrap select-none">
                                <MathText text={activeSoal.isi_soal} />
                                {activeSoal.gambar_soal && (
                                    <div className="mt-4">
                                        <div className="inline-block max-w-full">
                                            <img
                                                src={getMediaUrl(activeSoal.gambar_soal_url || activeSoal.gambar_soal)}
                                                alt="Ilustrasi Soal"
                                                onDragStart={(e) => e.preventDefault()}
                                                onClick={() => setZoomedImageUrl(getMediaUrl(activeSoal.gambar_soal_url || activeSoal.gambar_soal))}
                                                title="Klik untuk memperbesar gambar"
                                                className="max-h-64 max-w-full cursor-zoom-in rounded-xl border border-border object-contain shadow-sm transition hover:opacity-95"
                                            />
                                            <button
                                                type="button"
                                                onClick={() => setZoomedImageUrl(getMediaUrl(activeSoal.gambar_soal_url || activeSoal.gambar_soal))}
                                                className="mt-1.5 flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                                            >
                                                🔍 Klik gambar untuk memperbesar
                                            </button>
                                        </div>
                                    </div>
                                )}
                            </div>

                            {activeSoal.audio_soal && (
                                <div className="mt-6">
                                    <CbtAudioPlayer
                                        src={getMediaUrl(activeSoal.audio_soal_url || activeSoal.audio_soal)}
                                        idSesi={idSesi}
                                        idDetail={activeSoal.id_detail}
                                        idSiswa={studentId}
                                        batasPutar={activeSoal.batas_putar_audio}
                                        isReview={false}
                                    />
                                </div>
                            )}

                            <div className="mt-8 space-y-4">
                                {activeSoal.jenis_soal === 'benar_salah' ? (
                                    <div className="space-y-3">
                                        <p className="text-xs sm:text-sm text-slate-500">
                                            Tentukan apakah pernyataan di atas <strong>Benar</strong> atau <strong>Salah</strong>:
                                        </p>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                                            {['Benar', 'Salah'].map((pilihan) => {
                                                const isSelected = jawaban[activeSoal.id_detail] === pilihan;
                                                const isBenar = pilihan === 'Benar';
                                                return (
                                                    <button
                                                        key={pilihan}
                                                        type="button"
                                                        onClick={() => handleAnswerChange(activeSoal.id_detail, pilihan)}
                                                        aria-pressed={isSelected}
                                                        className={`group flex items-center justify-between rounded-2xl border-2 p-4 sm:p-5 text-left transition-all cursor-pointer ${
                                                            isSelected
                                                                ? (isBenar
                                                                    ? 'border-emerald-500 bg-emerald-50 text-emerald-900 shadow-sm ring-2 ring-emerald-500/20'
                                                                    : 'border-rose-500 bg-rose-50 text-rose-900 shadow-sm ring-2 ring-rose-500/20')
                                                                : 'border-border bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                                                        }`}
                                                    >
                                                        <div className="flex items-center gap-3.5">
                                                            <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-lg font-bold transition ${
                                                                isSelected
                                                                    ? (isBenar ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white')
                                                                    : (isBenar ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700')
                                                            }`}>
                                                                {isBenar ? '✓' : '✗'}
                                                            </span>
                                                            <div>
                                                                <span className="block text-base font-bold">{pilihan}</span>
                                                                <span className="block text-xs text-slate-500">
                                                                    {isBenar ? 'Pernyataan sesuai / tepat' : 'Pernyataan tidak sesuai / keliru'}
                                                                </span>
                                                            </div>
                                                        </div>
                                                        <span className={`h-5 w-5 shrink-0 rounded-full border-2 flex items-center justify-center ${
                                                            isSelected
                                                                ? (isBenar ? 'border-emerald-600 bg-emerald-600' : 'border-rose-600 bg-rose-600')
                                                                : 'border-slate-300'
                                                        }`}>
                                                            {isSelected && <span className="h-2 w-2 rounded-full bg-white" />}
                                                        </span>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>
                                ) : activeSoal.jenis_soal === 'menjodohkan' ? (() => {
                                    const { kiri, kanan } = parseMenjodohkanOpsi(activeSoal.opsi_jawaban);
                                    const currentPairs = parseMenjodohkanMap(jawaban[activeSoal.id_detail]);
                                    const matchedCount = kiri.filter((k) => Boolean(currentPairs[k])).length;
                                    const hasRightImages = kanan.some((r) => Boolean(getMenjodohkanOptionImage(activeSoal.gambar_opsi, 'kanan', r)));

                                    return (
                                        <div className="space-y-4">
                                            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs sm:text-sm text-amber-900">
                                                <span>🔗 Pasangkan setiap pernyataan di sisi kiri dengan jawaban yang paling tepat di sisi kanan.</span>
                                                <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                                                    matchedCount === kiri.length && kiri.length > 0
                                                        ? 'bg-emerald-100 text-emerald-700'
                                                        : 'bg-white text-amber-800 border border-amber-200'
                                                }`}>
                                                    Terpasangkan: {matchedCount}/{kiri.length}
                                                </span>
                                            </div>

                                            {hasRightImages && (
                                                <div className="rounded-2xl border border-slate-200/90 bg-slate-50/70 p-3.5 sm:p-4 space-y-2.5">
                                                    <div className="flex flex-wrap items-center justify-between gap-1">
                                                        <p className="text-xs font-bold uppercase tracking-wider text-slate-600">
                                                            🖼️ Daftar Pilihan Kanan (Klik Gambar untuk Perbesar)
                                                        </p>
                                                    </div>
                                                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
                                                        {kanan.map((rightItem, rIdx) => {
                                                            const letter = String.fromCharCode(65 + rIdx);
                                                            const rawImg = getMenjodohkanOptionImage(activeSoal.gambar_opsi, 'kanan', rightItem);
                                                            const imgUrl = rawImg ? getMediaUrl(rawImg) : null;
                                                            return (
                                                                <div
                                                                    key={rIdx}
                                                                    className="flex flex-col rounded-xl border border-slate-200 bg-white p-2 shadow-2xs"
                                                                >
                                                                    <div className="flex items-center gap-1.5 mb-1.5">
                                                                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-primary/10 text-[11px] font-bold text-primary">
                                                                            {letter}
                                                                        </span>
                                                                        <span className="text-xs font-semibold text-slate-700 break-words leading-snug line-clamp-2">
                                                                            {rightItem}
                                                                        </span>
                                                                    </div>
                                                                    {imgUrl ? (
                                                                        <div className="mt-auto space-y-1">
                                                                            <img
                                                                                src={imgUrl}
                                                                                alt={`Pilihan ${letter}: ${rightItem}`}
                                                                                onDragStart={(e) => e.preventDefault()}
                                                                                onClick={() => openZoomModal(imgUrl, `Pilihan ${letter} — ${rightItem}`)}
                                                                                title="Klik untuk memperbesar gambar"
                                                                                className="h-24 sm:h-28 w-full cursor-zoom-in rounded-lg border border-slate-100 bg-slate-50 object-contain p-1 transition hover:opacity-90"
                                                                            />
                                                                            <button
                                                                                type="button"
                                                                                onClick={() => openZoomModal(imgUrl, `Pilihan ${letter} — ${rightItem}`)}
                                                                                className="w-full rounded-md bg-primary/5 py-1 text-[10px] font-semibold text-primary hover:bg-primary/10 transition"
                                                                            >
                                                                                🔍 Perbesar
                                                                            </button>
                                                                        </div>
                                                                    ) : (
                                                                        <div className="mt-auto rounded-lg bg-slate-50 px-2 py-3 text-center text-[11px] text-slate-400">
                                                                            Hanya teks
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            );
                                                        })}
                                                    </div>
                                                </div>
                                            )}

                                            <div className="space-y-3">
                                                {kiri.map((leftItem, idx) => {
                                                    const chosenRight = currentPairs[leftItem] || '';
                                                    const isDropdownOpen = openMatchingIndex === idx;
                                                    const leftRawImg = getMenjodohkanOptionImage(activeSoal.gambar_opsi, 'kiri', leftItem);
                                                    const leftImgSrc = leftRawImg ? getMediaUrl(leftRawImg) : null;
                                                    const chosenRightRawImg = chosenRight
                                                        ? getMenjodohkanOptionImage(activeSoal.gambar_opsi, 'kanan', chosenRight)
                                                        : null;
                                                    const chosenRightImgSrc = chosenRightRawImg ? getMediaUrl(chosenRightRawImg) : null;

                                                    const matchingOptions = kanan.map((rightItem, rIdx) => {
                                                        const usedByIndex = kiri.findIndex(
                                                            (otherLeft) => otherLeft !== leftItem && currentPairs[otherLeft] === rightItem
                                                        );
                                                        const usedElsewhere = usedByIndex !== -1;
                                                        const rightRawImg = getMenjodohkanOptionImage(activeSoal.gambar_opsi, 'kanan', rightItem);
                                                        return {
                                                            value: rightItem,
                                                            label: rightItem,
                                                            imageUrl: rightRawImg ? getMediaUrl(rightRawImg) : undefined,
                                                            badge: String.fromCharCode(65 + rIdx),
                                                            badgeClass: usedElsewhere
                                                                ? 'bg-amber-50 text-amber-700 border-amber-200'
                                                                : 'bg-slate-100 text-slate-600 border-slate-200',
                                                            rightTag: usedElsewhere ? `Dipakai #${usedByIndex + 1}` : undefined,
                                                        };
                                                    });

                                                    return (
                                                        <div
                                                            key={idx}
                                                            className={`relative rounded-2xl border p-3.5 sm:p-4 transition-all ${
                                                                isDropdownOpen ? 'z-30' : 'z-0'
                                                            } ${
                                                                chosenRight
                                                                    ? 'border-primary/35 bg-primary/[0.03] shadow-xs'
                                                                    : 'border-slate-200/90 bg-white hover:border-slate-300'
                                                            }`}
                                                        >
                                                            <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] gap-2.5 md:gap-3 md:items-start">
                                                                <div className="min-w-0 space-y-2">
                                                                    <div className="flex items-start gap-2.5 min-w-0">
                                                                        <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold transition-colors ${
                                                                            chosenRight
                                                                                ? 'bg-primary text-white shadow-xs'
                                                                                : 'bg-slate-100 text-slate-700'
                                                                        }`}>
                                                                            {idx + 1}
                                                                        </span>
                                                                        <span className="text-sm sm:text-base font-medium text-slate-800 break-words pt-0.5 select-none">
                                                                            {leftItem}
                                                                        </span>
                                                                    </div>
                                                                    {leftImgSrc && (
                                                                        <div className="pl-0 sm:pl-9">
                                                                            <div className="inline-flex flex-col items-start gap-1.5 max-w-full rounded-xl border border-slate-200/90 bg-white p-1.5 shadow-2xs">
                                                                                <img
                                                                                    src={leftImgSrc}
                                                                                    alt={`Gambar pernyataan ${idx + 1}: ${leftItem}`}
                                                                                    onDragStart={(e) => e.preventDefault()}
                                                                                    onClick={() => openZoomModal(leftImgSrc, `Pernyataan #${idx + 1} — ${leftItem}`)}
                                                                                    title="Klik untuk memperbesar gambar"
                                                                                    className="max-h-36 sm:max-h-40 max-w-full cursor-zoom-in rounded-lg bg-slate-50 object-contain transition hover:opacity-95"
                                                                                />
                                                                                <button
                                                                                    type="button"
                                                                                    onClick={() => openZoomModal(leftImgSrc, `Pernyataan #${idx + 1} — ${leftItem}`)}
                                                                                    className="inline-flex items-center gap-1 rounded-md bg-primary/5 px-2 py-0.5 text-[11px] font-semibold text-primary hover:bg-primary/10 transition"
                                                                                >
                                                                                    🔍 Perbesar gambar
                                                                                </button>
                                                                            </div>
                                                                        </div>
                                                                    )}
                                                                </div>

                                                                <div className="flex items-center justify-center md:pt-2">
                                                                    <span className={`hidden md:inline-flex h-8 w-8 items-center justify-center rounded-full border font-bold text-sm transition-colors ${
                                                                        chosenRight
                                                                            ? 'bg-primary/10 border-primary/25 text-primary'
                                                                            : 'bg-white border-slate-200 text-slate-400'
                                                                    }`}>→</span>
                                                                    <span className={`md:hidden inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                                                        chosenRight
                                                                            ? 'bg-primary/10 text-primary'
                                                                            : 'bg-slate-100 text-slate-500'
                                                                    }`}>↓ Pilih Pasangan</span>
                                                                </div>

                                                                <div className="min-w-0 space-y-2">
                                                                    <div className="flex items-center gap-2 min-w-0">
                                                                        <FormSelect
                                                                            ariaLabel={`Pasangan untuk ${leftItem}`}
                                                                            value={chosenRight}
                                                                            onChange={(nextVal) => handleAnswerChangeMenjodohkan(activeSoal.id_detail, leftItem, nextVal)}
                                                                            options={matchingOptions}
                                                                            placeholder="Pilih pasangan jawaban..."
                                                                            searchPlaceholder="Cari jawaban pasangan..."
                                                                            wrapSelected
                                                                            onImagePreview={(url, lbl) => openZoomModal(url, `Pilihan Kanan — ${lbl}`)}
                                                                            onOpenChange={(isOpen) => setOpenMatchingIndex(isOpen ? idx : (prev) => (prev === idx ? null : prev))}
                                                                            className="flex-1 min-w-0 !space-y-0"
                                                                        />
                                                                        {chosenRight && (
                                                                            <button
                                                                                type="button"
                                                                                onClick={() => handleAnswerChangeMenjodohkan(activeSoal.id_detail, leftItem, '')}
                                                                                aria-label={`Hapus pasangan untuk ${leftItem}`}
                                                                                title="Hapus pasangan ini"
                                                                                className="flex h-12 w-11 shrink-0 items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-400 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 transition cursor-pointer"
                                                                            >
                                                                                ✕
                                                                            </button>
                                                                        )}
                                                                    </div>
                                                                    {chosenRightImgSrc && (
                                                                        <div className="inline-flex flex-col items-start gap-1.5 max-w-full rounded-xl border border-primary/20 bg-white p-1.5 shadow-2xs">
                                                                            <img
                                                                                src={chosenRightImgSrc}
                                                                                alt={`Gambar pasangan terpilih: ${chosenRight}`}
                                                                                onDragStart={(e) => e.preventDefault()}
                                                                                onClick={() => openZoomModal(chosenRightImgSrc, `Pasangan Terpilih — ${chosenRight}`)}
                                                                                title="Klik untuk memperbesar gambar"
                                                                                className="max-h-32 sm:max-h-36 max-w-full cursor-zoom-in rounded-lg bg-slate-50 object-contain transition hover:opacity-95"
                                                                            />
                                                                            <button
                                                                                type="button"
                                                                                onClick={() => openZoomModal(chosenRightImgSrc, `Pasangan Terpilih — ${chosenRight}`)}
                                                                                className="inline-flex items-center gap-1 rounded-md bg-primary/5 px-2 py-0.5 text-[11px] font-semibold text-primary hover:bg-primary/10 transition"
                                                                            >
                                                                                🔍 Perbesar gambar
                                                                            </button>
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    );
                                })() : activeSoal.jenis_soal === 'pilihan_ganda' || activeSoal.jenis_soal === 'pilihan_ganda_kompleks' ? (() => {
                                    const opsiList = activeSoal.opsi_jawaban || [];
                                    const hasAnyOptionImg = opsiList.some((opsi) => Boolean(getPgOptionImage(activeSoal.gambar_opsi, opsi)));
                                    const isAcakOpsi = Boolean(sesiData?.acak_opsi);

                                    return (
                                        <div className={hasAnyOptionImg ? 'grid grid-cols-1 sm:grid-cols-2 gap-3.5' : 'grid gap-3'}>
                                            {opsiList.map((opsi, idx) => {
                                                const isKompleks = activeSoal.jenis_soal === 'pilihan_ganda_kompleks';
                                                const letter = String.fromCharCode(65 + idx);
                                                const rawOptImg = getPgOptionImage(activeSoal.gambar_opsi, opsi);
                                                const optImgSrc = rawOptImg ? getMediaUrl(rawOptImg) : null;
                                                const hideOptionText = shouldHidePgOptionText(opsi, Boolean(optImgSrc), isAcakOpsi);
                                                const zoomCaption = hideOptionText ? `Opsi ${letter}` : `Opsi ${letter} — ${opsi}`;
                                                const imgAlt = hideOptionText ? `Gambar Opsi ${letter}` : `Gambar Opsi ${letter}: ${opsi}`;

                                                let isChecked = false;
                                                if (isKompleks) {
                                                    try {
                                                        const arr = JSON.parse(jawaban[activeSoal.id_detail] || '[]');
                                                        isChecked = Array.isArray(arr) && arr.includes(opsi);
                                                    } catch { isChecked = false; }
                                                } else {
                                                    isChecked = jawaban[activeSoal.id_detail] === opsi;
                                                }

                                                return (
                                                    <label
                                                        key={idx}
                                                        className={`group relative flex cursor-pointer flex-col gap-3 rounded-2xl border p-3.5 sm:p-4 transition-all ${
                                                            isChecked
                                                                ? 'border-primary bg-primary/[0.05] shadow-sm ring-2 ring-primary/15'
                                                                : 'border-border bg-white hover:border-primary/30 hover:bg-slate-50/70'
                                                        }`}
                                                    >
                                                        <div className="flex items-start gap-3">
                                                            <div className="flex h-6 shrink-0 items-center">
                                                                <input
                                                                    type={isKompleks ? 'checkbox' : 'radio'}
                                                                    name={`soal-${activeSoal.id_detail}${isKompleks ? `-${idx}` : ''}`}
                                                                    value={opsi}
                                                                    checked={isChecked}
                                                                    onChange={(e) => {
                                                                        if (isKompleks) {
                                                                            handleAnswerChangeKompleks(activeSoal.id_detail, e.target.value, e.target.checked);
                                                                        } else {
                                                                            handleAnswerChange(activeSoal.id_detail, e.target.value);
                                                                        }
                                                                    }}
                                                                    className={`h-5 w-5 border-slate-300 text-primary focus:ring-primary ${isKompleks ? 'rounded' : 'rounded-full'}`}
                                                                />
                                                            </div>
                                                            <span
                                                                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-xs font-bold ${
                                                                    isChecked
                                                                        ? 'bg-primary text-white'
                                                                        : 'bg-slate-100 text-slate-600'
                                                                }`}
                                                            >
                                                                {letter}
                                                            </span>
                                                            {!hideOptionText && (
                                                                <div className="min-w-0 flex-1 text-sm sm:text-base text-slate-700 font-medium break-words select-none">
                                                                    <MathText text={opsi} />
                                                                </div>
                                                            )}
                                                        </div>

                                                        {optImgSrc && (
                                                            <div className="mt-auto space-y-1.5 pt-1">
                                                                <div className="overflow-hidden rounded-xl border border-slate-200/80 bg-white p-1.5 shadow-2xs">
                                                                    <img
                                                                        src={optImgSrc}
                                                                        alt={imgAlt}
                                                                        onDragStart={(e) => e.preventDefault()}
                                                                        onClick={(e) => {
                                                                            e.preventDefault();
                                                                            e.stopPropagation();
                                                                            openZoomModal(optImgSrc, zoomCaption);
                                                                        }}
                                                                        title="Klik untuk memperbesar gambar"
                                                                        className="max-h-44 sm:max-h-52 w-full cursor-zoom-in rounded-lg bg-slate-50/70 object-contain transition hover:opacity-95"
                                                                    />
                                                                </div>
                                                                <button
                                                                    type="button"
                                                                    onClick={(e) => {
                                                                        e.preventDefault();
                                                                        e.stopPropagation();
                                                                        openZoomModal(optImgSrc, zoomCaption);
                                                                    }}
                                                                    className="inline-flex items-center gap-1 rounded-lg bg-primary/5 px-2.5 py-1 text-xs font-semibold text-primary hover:bg-primary/10 transition"
                                                                >
                                                                    🔍 Perbesar gambar
                                                                </button>
                                                            </div>
                                                        )}
                                                    </label>
                                                );
                                            })}
                                        </div>
                                    );
                                })() : (
                                    <MathEssayEditor
                                        soalId={activeSoal.id_detail}
                                        value={jawaban[activeSoal.id_detail] || ''}
                                        defaultMathMode={Boolean(activeSoal.has_math_steps)}
                                        onChange={(nextVal) => handleAnswerChange(activeSoal.id_detail, nextVal)}
                                        antiCheatHandlers={{
                                            onPaste: (e) => {
                                                e.preventDefault();
                                                triggerWarning('Menempelkan teks (Paste) tidak diizinkan pada jawaban esai. Silakan ketik jawaban secara manual.');
                                            },
                                            onCopy: (e) => {
                                                e.preventDefault();
                                                triggerWarning('Menyalin teks (Copy) tidak diizinkan selama ujian.');
                                            },
                                            onCut: (e) => {
                                                e.preventDefault();
                                                triggerWarning('Memotong teks (Cut) tidak diizinkan selama ujian.');
                                            },
                                            onDrop: (e) => {
                                                e.preventDefault();
                                                triggerWarning('Menyeret teks (Drag-and-Drop) tidak diizinkan pada jawaban esai.');
                                            },
                                        }}
                                    />
                                )}
                            </div>

                            {/* Navigation inside card */}
                            <div className="mt-10 flex items-center justify-between border-t border-slate-100 pt-6">
                                <button
                                    onClick={() => setCurrentIndex((p) => Math.max(0, p - 1))}
                                    disabled={currentIndex === 0}
                                    className="rounded-xl border border-border bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-40"
                                >
                                    &larr; Sebelumnya
                                </button>
                                {currentIndex === soalData.length - 1 ? (
                                    <button
                                        onClick={() => setShowSummary(true)}
                                        className="rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-accent shadow-sm transition hover:bg-primary/85"
                                    >
                                        Kumpulkan Jawaban
                                    </button>
                                ) : (
                                    <button
                                        onClick={() => setCurrentIndex((p) => Math.min(soalData.length - 1, p + 1))}
                                        className="rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-accent transition hover:bg-primary/85 disabled:opacity-40"
                                    >
                                        Selanjutnya &rarr;
                                    </button>
                                )}
                            </div>
                        </div>
                    ) : (
                        <div className="text-center text-slate-500 py-10">Tidak ada soal yang tersedia.</div>
                    )}
                </div>

                {/* Question Palette Sidebar - Desktop only */}
                <aside className="hidden lg:block w-80 shrink-0 space-y-6">
                    <div className="rounded-3xl border border-border bg-secondary p-6 shadow-sm sticky top-24">
                        <h3 className="mb-4 text-sm font-bold uppercase tracking-widest text-accent">Navigasi Soal</h3>

                        <div className="grid grid-cols-5 gap-2">
                            {soalData.map((soal, idx) => {
                                const ansStatus = getSoalAnswerStatus(soal);
                                const isActive = idx === currentIndex;

                                return (
                                    <button
                                        key={soal.id_detail}
                                        onClick={() => setCurrentIndex(idx)}
                                        className={`flex h-12 w-full items-center justify-center rounded-xl font-semibold transition-all ${
                                            isActive
                                                ? 'bg-primary text-white shadow-md ring-2 ring-primary ring-offset-2'
                                                : ansStatus.partial
                                                ? 'bg-amber-100 text-amber-800 hover:bg-amber-200'
                                                : ansStatus.answered
                                                ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200'
                                                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                                        }`}
                                    >
                                        {idx + 1}
                                    </button>
                                );
                            })}
                        </div>

                        <div className="mt-8 space-y-3 border-t border-slate-100 pt-6">
                            <div className="flex items-center text-sm">
                                <span className="mr-3 block h-4 w-4 rounded-md bg-emerald-100"></span>
                                <span className="text-accent">Sudah Dijawab</span>
                            </div>
                            <div className="flex items-center text-sm">
                                <span className="mr-3 block h-4 w-4 rounded-md bg-slate-100"></span>
                                <span className="text-accent">Belum Dijawab</span>
                            </div>
                            <div className="flex items-center text-sm">
                                <span className="mr-3 block h-4 w-4 rounded-md bg-primary"></span>
                                <span className="text-accent">Sedang Dibuka</span>
                            </div>
                        </div>

                        <div className="mt-6 border-t border-slate-100 pt-4 text-center text-xs text-accent">
                            Jawaban tersimpan otomatis
                        </div>
                    </div>
                </aside>
            </main>

            {/* Custom Confirm Modal */}
            {showConfirmModal && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
                    <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl animate-in fade-in zoom-in-95">
                        <h3 className="mb-2 text-xl font-bold text-slate-800">Akhiri Ujian?</h3>
                        <p className="mb-6 text-slate-600">
                            Anda yakin ingin mengakhiri ujian? Jawaban tidak dapat diubah lagi setelah dikumpulkan.
                        </p>
                        <div className="flex items-center justify-end space-x-3">
                            <button
                                onClick={() => setShowConfirmModal(false)}
                                disabled={submitting}
                                className="rounded-xl px-4 py-2 text-sm font-semibold text-slate-600 transition hover:bg-slate-100"
                            >
                                Batal
                            </button>
                            <button
                                onClick={() => {
                                    setShowConfirmModal(false);
                                    handleSubmit();
                                }}
                                disabled={submitting}
                                className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-primary/90 disabled:opacity-50 flex items-center"
                            >
                                {submitting ? 'Menyimpan...' : 'Ya, Kumpulkan'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
            {renderZoomModal()}
        </div>
    );
}

function formatJawaban(value, jenisSoal) {
    if (!value) return null;
    if (jenisSoal === 'pilihan_ganda_kompleks') {
        try {
            const arr = JSON.parse(value);
            if (Array.isArray(arr)) return arr.join(', ');
        } catch { /* fallback */ }
    }
    return value;
}
