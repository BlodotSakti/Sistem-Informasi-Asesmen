import React, { useState, useMemo, useRef } from 'react';
import DashboardLayout from '../components/layout/DashboardLayout';
import StatCard from '../components/ui/StatCard';
import FilterSelect from '../components/ui/FilterSelect';
import FormSelect from '../components/ui/FormSelect';
import { apiFetch, getMediaUrl } from '../lib/api';
import useGuruWorkspace from '../hooks/useGuruWorkspace';
import { guruNavigation } from './guru/guruNavigation';
import * as XLSX from 'xlsx';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import ImageLightboxModal from '../components/ui/ImageLightboxModal';
import { downloadBankSoalTemplateExcel, parseBankSoalExcelRows, extractCellImagesFromXlsxBinary } from '../lib/bankSoalExcel';
import { BenarSalahEditor, MenjodohkanEditor, PilihanGandaOpsiEditor, EssayAiGradingToggle, EssayLemmatizationCheckbox } from '../components/ui/SoalJenisEditor';
import MathText from '../components/ui/MathText';
import { MathFieldHelper } from '../components/ui/MathEquationEditor';
import {
    JENIS_SOAL_OPTIONS,
    BLOOM_LEVEL_OPTIONS,
    AUDIO_PLAY_LIMIT_OPTIONS,
    formatJenisSoalLabel,
    getJenisSoalBadgeClass,
    formatKunciOrJawaban,
    countGambarOpsi,
    hydratePgGambarOpsiState,
    hydrateMenjodohkanFormState,
    preparePgSubmission,
    prepareMenjodohkanSubmission,
    appendOptionImagesToFormData,
} from '../lib/soalHelpers';

const BLOOM_OPTIONS = ['C1', 'C2', 'C3', 'C4', 'C5', 'C6'];

export default function GuruBankSoalPage({ session, onLogout }) {
    const { summary, workspace, loading, reloadWorkspace } = useGuruWorkspace(session);
    
    const [successPopup, setSuccessPopup] = useState(null);
    const [zoomedImage, setZoomedImage] = useState(null);
    const openZoomImage = (url, caption = '') => setZoomedImage(url ? { url, caption } : null);
    const [bankForm, setBankForm] = useState({
        id_mapel: '',
        isi_soal: '',
        jenis_soal: 'pilihan_ganda',
        opsi_jawaban: ['', '', '', ''],
        gambar_opsi: [null, null, null, null],
        kunci_jawaban: '',
        kunci_jawaban_kompleks: [],
        pasangan_menjodohkan: [
            { kiri: '', kanan: '', kiri_gambar: null, kanan_gambar: null },
            { kiri: '', kanan: '', kiri_gambar: null, kanan_gambar: null },
            { kiri: '', kanan: '', kiri_gambar: null, kanan_gambar: null },
        ],
        pengecoh_menjodohkan: [],
        topik_materi: '',
        paket_soal: '',
        level_kognitif: '',
        gambar_soal: null,
        gambar_soal_url: '',
        hapus_gambar: false,
        audio_soal: null,
        audio_soal_url: '',
        hapus_audio: false,
        batas_putar_audio: '',
        use_ai_grading: true,
        use_lemmatization: true,
        keywords: '',
        rule_weight: 0.5,
        lsa_weight: 0.5,
        use_math: false,
        math_steps: '',
        math_weight: 0.0,
        tgate: 0,
        required_keywords_count: '',
    });
    const [bankSearch, setBankSearch] = useState('');
    const [bankFilterMapel, setBankFilterMapel] = useState('');
    const [bankFilterPaket, setBankFilterPaket] = useState('');
    const [bankFilterJenis, setBankFilterJenis] = useState('');
    const [bankFilterLevel, setBankFilterLevel] = useState('');
    const [importPaketName, setImportPaketName] = useState('');
    const [isFormOpen, setIsFormOpen] = useState(false);
    const [editingBankSoalId, setEditingBankSoalId] = useState(null);
    const [expandedBankFolders, setExpandedBankFolders] = useState({});
    const [pageMap, setPageMap] = useState({});
    
    const [isImporting, setIsImporting] = useState(false);
    const [importResult, setImportResult] = useState(null);
    const [pendingImportFile, setPendingImportFile] = useState(null);

    const fileInputRef = useRef(null);
    const imageInputRef = useRef(null);
    const audioInputRef = useRef(null);
    const formRef = useRef(null);
    const isiSoalRef = useRef(null);
    const kunciEsaiRef = useRef(null);
    const mathStepsRef = useRef(null);

    const showSuccessPopup = (title, message, type = null) => {
        const isError = type === 'error' || /gagal|error|kesalahan|peringatan|tidak valid/i.test(String(title || ''));
        setSuccessPopup({ title, message, isError });
    };
    const closeSuccessPopup = () => setSuccessPopup(null);
    const toggleBankFolder = (id) => setExpandedBankFolders(prev => ({...prev, [id]: !prev[id]}));

    const paketOptions = useMemo(() => {
        const set = new Set();
        (workspace.bank_soal || []).forEach((item) => {
            if (bankFilterMapel && String(item.id_mapel) !== String(bankFilterMapel)) return;
            const p = (item.paket_soal || '').trim();
            if (p) set.add(p);
        });
        return Array.from(set).sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));
    }, [workspace.bank_soal, bankFilterMapel]);

    const bankRows = useMemo(() => {
        const search = bankSearch.trim().toLowerCase();

        return (workspace.bank_soal || []).filter((item) => {
            if (bankFilterMapel && String(item.id_mapel) !== String(bankFilterMapel)) return false;
            if (bankFilterPaket === '__TANPA_PAKET__' && (item.paket_soal || '').trim() !== '') return false;
            if (bankFilterPaket && bankFilterPaket !== '__TANPA_PAKET__' && (item.paket_soal || '').trim() !== bankFilterPaket) return false;
            if (bankFilterJenis && item.jenis_soal !== bankFilterJenis) return false;
            if (bankFilterLevel && item.level_kognitif !== bankFilterLevel) return false;

            if (!search) {
                return true;
            }

            return [
                item.mata_pelajaran?.nama_mapel,
                item.topik_materi,
                item.paket_soal,
                item.level_kognitif,
                item.jenis_soal,
                item.isi_soal,
            ]
                .filter(Boolean)
                .some((value) => String(value).toLowerCase().includes(search));
        });
    }, [bankSearch, bankFilterMapel, bankFilterPaket, bankFilterJenis, bankFilterLevel, workspace.bank_soal]);

    const groupedBankSoal = useMemo(() => {
        return bankRows.reduce((acc, soal) => {
            const id = soal.id_mapel;
            if (!acc[id]) {
                acc[id] = {
                    mapel: soal.mata_pelajaran,
                    soals: []
                };
            }
            acc[id].soals.push(soal);
            return acc;
        }, {});
    }, [bankRows]);

    const openEditBankSoal = (item) => {
        setEditingBankSoalId(item.id_soal);
        let parsedPairs = [
            { kiri: '', kanan: '', kiri_gambar: null, kanan_gambar: null },
            { kiri: '', kanan: '', kiri_gambar: null, kanan_gambar: null },
            { kiri: '', kanan: '', kiri_gambar: null, kanan_gambar: null },
        ];
        let parsedDistractors = [];
        if (item.jenis_soal === 'menjodohkan') {
            const hydrated = hydrateMenjodohkanFormState(item.opsi_jawaban, item.kunci_jawaban, item.gambar_opsi);
            parsedPairs = hydrated.pairs;
            parsedDistractors = hydrated.distractors;
        }

        const opsiArr = Array.isArray(item.opsi_jawaban) ? item.opsi_jawaban : ['', '', '', ''];
        const hydratedPgImages = (item.jenis_soal === 'pilihan_ganda' || item.jenis_soal === 'pilihan_ganda_kompleks')
            ? hydratePgGambarOpsiState(opsiArr, item.gambar_opsi)
            : [null, null, null, null];

        setBankForm({
            id_mapel: String(item.id_mapel || ''),
            isi_soal: item.isi_soal || '',
            jenis_soal: item.jenis_soal || 'pilihan_ganda',
            opsi_jawaban: opsiArr,
            gambar_opsi: hydratedPgImages,
            kunci_jawaban: (item.jenis_soal !== 'pilihan_ganda_kompleks' && item.jenis_soal !== 'menjodohkan') ? (item.kunci_jawaban || '') : '',
            kunci_jawaban_kompleks: item.jenis_soal === 'pilihan_ganda_kompleks' ? (function() { try { return JSON.parse(item.kunci_jawaban); } catch { return []; } })() : [],
            pasangan_menjodohkan: parsedPairs,
            pengecoh_menjodohkan: parsedDistractors,
            topik_materi: item.topik_materi || '',
            paket_soal: item.paket_soal || '',
            level_kognitif: item.level_kognitif || '',
            gambar_soal: null,
            gambar_soal_url: getMediaUrl(item.gambar_soal_url || item.gambar_soal),
            hapus_gambar: false,
            audio_soal: null,
            audio_soal_url: getMediaUrl(item.audio_soal_url || item.audio_soal),
            hapus_audio: false,
            batas_putar_audio: item.batas_putar_audio ? String(item.batas_putar_audio) : '',
            use_ai_grading: item.use_ai_grading !== false,
            use_lemmatization: item.use_lemmatization !== false,
            keywords: item.keywords ? item.keywords.join('\n') : '',
            rule_weight: item.rule_weight ?? 0.5,
            lsa_weight: item.lsa_weight ?? 0.5,
            use_math: Boolean(item.math_steps && item.math_steps.length > 0),
            math_steps: item.math_steps ? item.math_steps.join('\n') : '',
            math_weight: item.math_weight ?? 0.0,
            tgate: item.tgate ?? 0,
            required_keywords_count: item.required_keywords_count ?? '',
        });
        
        // Smooth scroll ke arah form
        setTimeout(() => {
            if (formRef.current) {
                formRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
            } else {
                const el = document.getElementById('guru-bank-soal-form');
                el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
        }, 80);
    };

    const resetBankForm = () => {
        setEditingBankSoalId(null);
        if (imageInputRef.current) {
            imageInputRef.current.value = '';
        }
        if (audioInputRef.current) {
            audioInputRef.current.value = '';
        }
        setBankForm((current) => ({
            ...current,
            isi_soal: '',
            opsi_jawaban: ['', '', '', ''],
            gambar_opsi: [null, null, null, null],
            kunci_jawaban: '',
            kunci_jawaban_kompleks: [],
            pasangan_menjodohkan: [
                { kiri: '', kanan: '', kiri_gambar: null, kanan_gambar: null },
                { kiri: '', kanan: '', kiri_gambar: null, kanan_gambar: null },
                { kiri: '', kanan: '', kiri_gambar: null, kanan_gambar: null },
            ],
            pengecoh_menjodohkan: [],
            topik_materi: '',
            paket_soal: '',
            level_kognitif: '',
            gambar_soal: null,
            gambar_soal_url: '',
            hapus_gambar: false,
            audio_soal: null,
            audio_soal_url: '',
            hapus_audio: false,
            batas_putar_audio: '',
            use_ai_grading: true,
            use_lemmatization: true,
            keywords: '',
            rule_weight: 0.5,
            lsa_weight: 0.5,
            use_math: false,
            math_steps: '',
            math_weight: 0.0,
            tgate: 0,
            required_keywords_count: '',
        }));
    };

    const [confirmDeleteSoal, setConfirmDeleteSoal] = useState({ isOpen: false, id: null, loading: false });

    const handleDeleteBankSoal = (id) => {
        setConfirmDeleteSoal({ isOpen: true, id, loading: false });
    };

    const confirmDeleteBankSoalAction = async () => {
        const { id } = confirmDeleteSoal;
        if (!id) return;
        setConfirmDeleteSoal((prev) => ({ ...prev, loading: true }));
        try {
            await apiFetch(`/api/guru/bank-soal/${id}`, session, { method: 'DELETE' });
            setConfirmDeleteSoal({ isOpen: false, id: null, loading: false });
            showSuccessPopup('Berhasil', 'Soal berhasil dihapus.');
            await reloadWorkspace();
        } catch (err) {
            setConfirmDeleteSoal({ isOpen: false, id: null, loading: false });
            showSuccessPopup('Gagal Menghapus', err.message || 'Soal tidak dapat dihapus karena sudah dipakai dalam sesi ujian.', 'error');
        }
    };

    const handleImageFileChange = (e) => {
        const file = e.target.files?.[0];
        if (!file) return;

        if (file.size > 2 * 1024 * 1024) {
            const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
            if (imageInputRef.current) imageInputRef.current.value = '';
            showSuccessPopup('Ukuran Gambar Terlalu Besar', `Berkas gambar "${file.name}" berukuran ${sizeMb} MB. Batas maksimal ukuran gambar adalah 2 MB.`, 'error');
            return;
        }

        const validExtensions = ['.jpg', '.jpeg', '.png', '.webp'];
        const ext = '.' + (file.name.split('.').pop() || '').toLowerCase();
        if (!validExtensions.includes(ext) && !file.type.startsWith('image/')) {
            if (imageInputRef.current) imageInputRef.current.value = '';
            showSuccessPopup('Format Gambar Tidak Didukung', `Format gambar "${file.name}" tidak didukung. Silakan gunakan format JPG, JPEG, PNG, atau WEBP.`, 'error');
            return;
        }

        const previewUrl = URL.createObjectURL(file);
        setBankForm(curr => ({
            ...curr,
            gambar_soal: file,
            gambar_soal_url: previewUrl,
            hapus_gambar: false
        }));
    };

    const handleAudioFileChange = (e) => {
        const file = e.target.files?.[0];
        if (!file) return;

        if (file.size > 10 * 1024 * 1024) {
            const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
            if (audioInputRef.current) audioInputRef.current.value = '';
            showSuccessPopup('Ukuran Audio Terlalu Besar', `Berkas audio "${file.name}" berukuran ${sizeMb} MB. Batas maksimal berkas audio listening adalah 10 MB (durasi ideal 1-3 menit).`, 'error');
            return;
        }

        const validExtensions = ['.mp3', '.wav', '.m4a', '.ogg', '.aac'];
        const ext = '.' + (file.name.split('.').pop() || '').toLowerCase();
        if (!validExtensions.includes(ext) && !file.type.startsWith('audio/')) {
            if (audioInputRef.current) audioInputRef.current.value = '';
            showSuccessPopup('Format Audio Tidak Didukung', `Format audio "${file.name}" tidak didukung. Silakan gunakan format MP3, WAV, M4A, OGG, atau AAC.`, 'error');
            return;
        }

        const previewUrl = URL.createObjectURL(file);
        setBankForm(curr => ({
            ...curr,
            audio_soal: file,
            audio_soal_url: previewUrl,
            hapus_audio: false,
            batas_putar_audio: curr.batas_putar_audio || '2'
        }));
    };

    const submitBankSoal = async (event) => {
        event.preventDefault();

        try {
            if (!bankForm.id_mapel || !bankForm.topik_materi.trim() || !bankForm.level_kognitif) {
                showSuccessPopup('Validasi Gagal', 'Mata pelajaran, topik materi, dan level kognitif Bloom wajib diisi sebelum menyimpan soal.', 'error');
                return;
            }

            const isEditing = editingBankSoalId !== null;
            
            const formData = new FormData();
            formData.append('id_mapel', Number(bankForm.id_mapel));
            formData.append('isi_soal', bankForm.isi_soal);
            formData.append('jenis_soal', bankForm.jenis_soal);
            formData.append('topik_materi', bankForm.topik_materi);
            formData.append('paket_soal', (bankForm.paket_soal || '').trim());
            formData.append('level_kognitif', bankForm.level_kognitif);

            if (bankForm.jenis_soal === 'pilihan_ganda' || bankForm.jenis_soal === 'pilihan_ganda_kompleks') {
                const { cleanOptions, imageMeta } = preparePgSubmission(bankForm.opsi_jawaban, bankForm.gambar_opsi);
                if (cleanOptions.length < 2) {
                    showSuccessPopup('Validasi Gagal', 'Minimal 2 opsi jawaban diperlukan.', 'error');
                    return;
                }
                cleanOptions.forEach((ops, index) => {
                    formData.append(`opsi_jawaban[${index}]`, ops);
                });
                appendOptionImagesToFormData(formData, bankForm.jenis_soal, { imageMeta });
            }

            if (bankForm.jenis_soal === 'pilihan_ganda_kompleks') {
                bankForm.kunci_jawaban_kompleks.forEach(kunci => {
                    formData.append('kunci_jawaban[]', kunci);
                });
            } else if (bankForm.jenis_soal === 'benar_salah') {
                if (bankForm.kunci_jawaban !== 'Benar' && bankForm.kunci_jawaban !== 'Salah') {
                    showSuccessPopup('Validasi Gagal', 'Pilih kunci jawaban Benar atau Salah terlebih dahulu.', 'error');
                    return;
                }
                formData.append('opsi_jawaban[0]', 'Benar');
                formData.append('opsi_jawaban[1]', 'Salah');
                formData.append('kunci_jawaban', bankForm.kunci_jawaban);
            } else if (bankForm.jenis_soal === 'menjodohkan') {
                const prepared = prepareMenjodohkanSubmission(bankForm.pasangan_menjodohkan, bankForm.pengecoh_menjodohkan);
                if (prepared.error) {
                    showSuccessPopup('Validasi Gagal', prepared.error, 'error');
                    return;
                }
                formData.append('opsi_jawaban', JSON.stringify({ kiri: prepared.kiriList, kanan: prepared.kananList }));
                formData.append('kunci_jawaban', JSON.stringify(prepared.kunciMap));
                appendOptionImagesToFormData(formData, 'menjodohkan', {
                    kiriImageMeta: prepared.kiriImageMeta,
                    kananImageMeta: prepared.kananImageMeta,
                });
            } else {
                formData.append('kunci_jawaban', bankForm.kunci_jawaban);
            }

            if (bankForm.jenis_soal === 'esai') {
                formData.append('use_ai_grading', bankForm.use_ai_grading === false ? '0' : '1');
                formData.append('use_lemmatization', bankForm.use_lemmatization === false ? '0' : '1');
                const keywordArray = bankForm.keywords.split('\n').map(k => k.trim()).filter(Boolean);
                keywordArray.forEach(kw => {
                    formData.append('keywords[]', kw);
                });
                formData.append('rule_weight', bankForm.rule_weight);
                formData.append('lsa_weight', bankForm.lsa_weight);
                formData.append('tgate', bankForm.tgate === '' ? 0 : bankForm.tgate);
                if (bankForm.required_keywords_count !== '' && bankForm.required_keywords_count !== null) {
                    formData.append('required_keywords_count', bankForm.required_keywords_count);
                }

                if (bankForm.use_math) {
                    const mathStepsArray = bankForm.math_steps.split('\n').map(k => k.trim()).filter(Boolean);
                    mathStepsArray.forEach(kw => {
                        formData.append('math_steps[]', kw);
                    });
                    formData.append('math_weight', bankForm.math_weight);
                } else {
                    formData.append('math_weight', 0.0);
                }
            }

            if (bankForm.gambar_soal instanceof File) {
                if (bankForm.gambar_soal.size > 2 * 1024 * 1024) {
                    showSuccessPopup('Validasi Gagal', `Ukuran berkas gambar (${(bankForm.gambar_soal.size / (1024 * 1024)).toFixed(1)} MB) melebihi batas maksimal 2 MB.`, 'error');
                    return;
                }
                formData.append('gambar_soal', bankForm.gambar_soal);
            } else if (bankForm.hapus_gambar) {
                formData.append('hapus_gambar', 'true');
            }

            if (bankForm.audio_soal instanceof File) {
                if (bankForm.audio_soal.size > 10 * 1024 * 1024) {
                    showSuccessPopup('Validasi Gagal', `Ukuran berkas audio (${(bankForm.audio_soal.size / (1024 * 1024)).toFixed(1)} MB) melebihi batas maksimal 10 MB.`, 'error');
                    return;
                }
                formData.append('audio_soal', bankForm.audio_soal);
            } else if (bankForm.hapus_audio) {
                formData.append('hapus_audio', 'true');
            }
            if ((bankForm.audio_soal instanceof File || bankForm.audio_soal_url) && !bankForm.hapus_audio) {
                formData.append('batas_putar_audio', bankForm.batas_putar_audio ? Number(bankForm.batas_putar_audio) : 0);
            }

            if (isEditing) {
                formData.append('_method', 'PATCH');
            }

            await apiFetch(isEditing ? `/api/guru/bank-soal/${editingBankSoalId}` : '/api/guru/bank-soal', session, {
                method: 'POST',
                body: formData,
            });

            showSuccessPopup('Berhasil', isEditing ? 'Bank soal berhasil diperbarui.' : 'Bank soal berhasil disimpan.');

            resetBankForm();
            await reloadWorkspace();
        } catch (exception) {
            showSuccessPopup('Gagal Menyimpan Soal', exception.message || 'Gagal menyimpan bank soal.');
        }
    };

    const handleFileUpload = (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setPendingImportFile(file);
        if (fileInputRef.current) fileInputRef.current.value = '';
    };

    const confirmImportExcelAction = () => {
        if (!pendingImportFile) return;
        const file = pendingImportFile;

        const reader = new FileReader();
        reader.onload = async (evt) => {
            try {
                setIsImporting(true);
                setImportResult(null);

                const bstr = evt.target.result;
                const wb = XLSX.read(bstr, { type: 'binary' });
                const wsname = wb.SheetNames[0];
                const ws = wb.Sheets[wsname];
                const data = XLSX.utils.sheet_to_json(ws, { defval: '' });
                
                if (data.length === 0) {
                    setPendingImportFile(null);
                    showSuccessPopup('Format File Tidak Valid', 'File Excel kosong atau format tidak sesuai.', 'error');
                    return;
                }

                const cellImages = extractCellImagesFromXlsxBinary(bstr, ws);
                const { mapelGroup, skippedRows } = parseBankSoalExcelRows(data, workspace?.mapel_options || [], {
                    isGuru: true,
                    cellImages,
                    defaultPaket: importPaketName,
                });

                let totalCreated = 0;
                for (const [idMapel, soalArray] of Object.entries(mapelGroup)) {
                    const res = await apiFetch('/api/guru/bank-soal/bulk', session, {
                        method: 'POST',
                        body: JSON.stringify({
                            id_mapel: parseInt(idMapel),
                            soal: soalArray
                        })
                    });
                    totalCreated += res.data ? res.data.length : soalArray.length;
                }
                
                setImportResult({
                    created: totalCreated,
                    updated: 0,
                    skipped: skippedRows.length,
                    skipped_rows: skippedRows.map((msg, i) => {
                        const match = msg.match(/^Baris (\d+):\s*(.+)$/);
                        if (match) return { row: match[1], reason: match[2] };
                        return { row: '?', reason: msg };
                    })
                });
                
                setPendingImportFile(null);
                await reloadWorkspace();
            } catch (err) {
                console.error(err);
                setPendingImportFile(null);
                showSuccessPopup('Gagal Import Excel', 'Terjadi kesalahan saat memproses file Excel: ' + (err.message || err), 'error');
            } finally {
                setIsImporting(false);
            }
        };
        reader.readAsBinaryString(file);
    };

    const downloadTemplateExcel = () => {
        downloadBankSoalTemplateExcel("Template_Import_Soal_Guru_SMAN.xlsx");
    };

    return (
        <DashboardLayout
            navigation={guruNavigation}
            user={session?.user}
            profileHref="/guru/profil"
            onLogout={onLogout}
            title="Bank Soal"
            subtitle="Manajemen Bank Soal Ujian"
        >
            <div className="mx-auto max-w-7xl space-y-6">
                <section className="flex flex-col gap-6">
                    <div className="rounded-2xl sm:rounded-[2.5rem] border border-[#8A2332]/30 bg-gradient-to-br from-[#8A2332] via-primary to-secondary p-4 sm:p-8 sm:p-12 text-white shadow-xl relative overflow-hidden">
                        <div className="absolute top-0 right-0 p-8 opacity-10">
                            <svg xmlns="http://www.w3.org/2000/svg" className="h-48 w-48" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
                            </svg>
                        </div>
                        <div className="relative z-10 flex flex-col xl:flex-row justify-between items-start xl:items-center gap-8">
                            <div className="flex-1">
                                <p className="text-xs font-bold uppercase tracking-[0.4em] text-accent">Bank Soal & Penilaian</p>
                                <h3 className="mt-3 text-2xl sm:text-3xl font-extrabold tracking-tight text-[#EEDCC8]">Bank Soal</h3>
                                <p className="mt-2 max-w-xl text-base text-accent">Kelola koleksi soal untuk berbagai mata pelajaran yang Anda ampu secara terpusat.</p>
                            </div>
                            
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 w-full xl:w-[60%]">
                                <StatCard 
                                    label="Total Soal" 
                                    value={loading ? '...' : (workspace.bank_soal || []).length} 
                                    description="Semua soal yang Anda buat" 
                                    tone="blue" 
                                    className="!bg-[#EEDCC8] !border-transparent h-full" 
                                    icon={<svg className="h-5 w-5 sm:h-6 sm:w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>}
                                />
                                <StatCard 
                                    label="Mata Pelajaran" 
                                    value={loading ? '...' : Object.keys(groupedBankSoal).length} 
                                    description="Topik terdaftar" 
                                    tone="emerald" 
                                    className="!bg-[#EEDCC8] !border-transparent h-full" 
                                    icon={<svg className="h-5 w-5 sm:h-6 sm:w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" /></svg>}
                                />
                                
                            </div>
                        </div>
                    </div>
                </section>

                <form
                    ref={formRef}
                    id="guru-bank-soal-form"
                    onSubmit={submitBankSoal}
                    className="rounded-2xl sm:rounded-3xl border border-border bg-white p-4 sm:p-6 shadow-sm overflow-visible scroll-mt-24 sm:scroll-mt-28"
                >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-4">
                        <div>
                            <p className="text-xs sm:text-sm font-medium uppercase tracking-[0.3em] text-slate-500">Bank Soal</p>
                            <h3 className="mt-1 text-lg sm:text-xl font-semibold text-slate-900">
                                {editingBankSoalId ? 'Edit Soal Digital' : 'Input Soal Digital Terstruktur'}
                            </h3>
                        </div>
                        {editingBankSoalId && (
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800 ring-1 ring-inset ring-amber-600/20">
                                ✏️ Mode Edit Soal
                            </span>
                        )}
                    </div>
                    <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
                        <FormSelect
                            label="Mata Pelajaran"
                            required
                            value={bankForm.id_mapel}
                            onChange={(nextVal) => setBankForm((current) => ({ ...current, id_mapel: nextVal }))}
                            options={(workspace.mapel_options || []).map((item) => ({
                                value: String(item.id_mapel),
                                label: item.nama_lengkap || item.nama_mapel,
                                icon: '📚',
                            }))}
                            placeholder="Pilih mata pelajaran..."
                            searchPlaceholder="Cari mata pelajaran..."
                            emptyMessage="Mata pelajaran tidak ditemukan."
                        />
                        <FormSelect
                            label="Jenis Soal"
                            required
                            value={bankForm.jenis_soal}
                            onChange={(nextJenis) => {
                                setBankForm((current) => ({
                                    ...current,
                                    jenis_soal: nextJenis,
                                    kunci_jawaban: nextJenis === 'benar_salah'
                                        ? (current.kunci_jawaban === 'Benar' || current.kunci_jawaban === 'Salah' ? current.kunci_jawaban : 'Benar')
                                        : current.jenis_soal === 'benar_salah' ? '' : current.kunci_jawaban,
                                    pasangan_menjodohkan: nextJenis === 'menjodohkan' && (!Array.isArray(current.pasangan_menjodohkan) || current.pasangan_menjodohkan.length < 2)
                                        ? [{ kiri: '', kanan: '' }, { kiri: '', kanan: '' }, { kiri: '', kanan: '' }]
                                        : current.pasangan_menjodohkan,
                                }));
                            }}
                            options={JENIS_SOAL_OPTIONS}
                            placeholder="Pilih jenis soal..."
                            searchable={false}
                        />
                        <label className="min-w-0 space-y-2 text-sm font-medium text-slate-700">
                            <span>Topik Materi</span>
                            <input required value={bankForm.topik_materi} onChange={(event) => setBankForm((current) => ({ ...current, topik_materi: event.target.value }))} className="w-full min-w-0 rounded-2xl border border-slate-300 bg-white px-4 py-3 outline-none transition focus:border-slate-900" placeholder="Contoh: Sistem Persamaan Linear" />
                        </label>
                        <FormSelect
                            label="Level Kognitif Bloom"
                            required
                            value={bankForm.level_kognitif}
                            onChange={(nextLevel) => setBankForm((current) => ({ ...current, level_kognitif: nextLevel }))}
                            options={BLOOM_LEVEL_OPTIONS}
                            placeholder="Pilih level kognitif (C1–C6)..."
                            searchable={false}
                        />
                        <div className="min-w-0 space-y-2 text-sm font-medium text-slate-700 md:col-span-2">
                            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                                <label htmlFor="guru-input-paket-soal" className="font-semibold text-slate-800">
                                    Kode / Nama Paket Soal <span className="text-xs font-normal text-slate-500">(Opsional)</span>
                                </label>
                                <span className="text-xs font-normal text-slate-500">Kosongkan jika soal bersifat umum (tanpa paket)</span>
                            </div>
                            <input
                                id="guru-input-paket-soal"
                                type="text"
                                list="guru-paket-soal-suggestions"
                                maxLength={100}
                                value={bankForm.paket_soal || ''}
                                onChange={(event) => setBankForm((current) => ({ ...current, paket_soal: event.target.value }))}
                                className="w-full min-w-0 rounded-2xl border border-slate-300 bg-white px-4 py-3 outline-none transition focus:border-slate-900"
                                placeholder="Misal: Paket A"
                            />
                            <datalist id="guru-paket-soal-suggestions">
                                <option value="Paket A" />
                                <option value="Paket B" />
                                <option value="Paket C" />
                                <option value="Paket D" />
                                <option value="Paket Susulan" />
                                {paketOptions.map((p) => (
                                    <option key={p} value={p} />
                                ))}
                            </datalist>
                            <div className="space-y-1.5 pt-0.5">
                                <p className="text-xs font-normal leading-relaxed text-slate-500 break-words">
                                    💡 <strong>Contoh penamaan:</strong> <span className="font-medium text-slate-700">Paket A</span>, <span className="font-medium text-slate-700">Paket B</span>, atau <span className="font-medium text-slate-700">UTS Ganjil - Paket A</span>.
                                </p>
                                <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="text-[11px] font-medium text-slate-400">Pilihan cepat:</span>
                                    {['Paket A', 'Paket B', 'Paket C'].map((pkg) => (
                                        <button
                                            key={pkg}
                                            type="button"
                                            onClick={() => setBankForm((current) => ({ ...current, paket_soal: pkg }))}
                                            className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                                                bankForm.paket_soal === pkg
                                                    ? 'border-emerald-500 bg-emerald-50 text-emerald-700 font-semibold'
                                                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                                            }`}
                                        >
                                            {pkg}
                                        </button>
                                    ))}
                                    {bankForm.paket_soal && (
                                        <button
                                            type="button"
                                            onClick={() => setBankForm((current) => ({ ...current, paket_soal: '' }))}
                                            className="rounded-lg border border-rose-200 bg-rose-50/70 px-2.5 py-1 text-xs text-rose-600 hover:bg-rose-100 transition"
                                        >
                                            ✕ Jadikan Umum (Tanpa Paket)
                                        </button>
                                    )}
                                </div>
                            </div>
                        </div>
                        <div className="min-w-0 space-y-2 text-sm font-medium text-slate-700 md:col-span-2">
                            <label htmlFor="guru-bank-isi-soal" className="block">Isi Soal</label>
                            <textarea id="guru-bank-isi-soal" ref={isiSoalRef} required rows="4" value={bankForm.isi_soal} onChange={(event) => setBankForm((current) => ({ ...current, isi_soal: event.target.value }))} className="w-full min-w-0 rounded-2xl border border-slate-300 bg-white px-4 py-3 outline-none transition focus:border-slate-900" placeholder="Tulis soal secara lengkap" />
                            <MathFieldHelper
                                value={bankForm.isi_soal}
                                onChange={(val) => setBankForm((current) => ({ ...current, isi_soal: val }))}
                                inputRef={isiSoalRef}
                                wrapDollar={true}
                                buttonLabel="∑ Sisipkan Rumus MTK"
                            />
                        </div>
                        <div className="min-w-0 md:col-span-2 grid grid-cols-1 lg:grid-cols-2 gap-4">
                            {/* Gambar Pendukung (Opsional) */}
                            <div className="min-w-0 rounded-2xl border border-slate-200/80 bg-slate-50/50 p-3.5 sm:p-4 space-y-2.5 text-sm font-medium text-slate-700">
                                <div>
                                    <span className="block font-semibold text-slate-800">Gambar Pendukung (Opsional)</span>
                                    <p className="mt-0.5 text-xs font-normal text-slate-500">
                                        Format berkas yang didukung: <span className="font-semibold text-slate-700">JPG, JPEG, PNG, WEBP</span> (Maks. <span className="font-semibold text-slate-700">2 MB</span>).
                                    </p>
                                </div>
                                <div className="flex min-w-0 flex-col items-start gap-3">
                                    {bankForm.gambar_soal_url && !bankForm.hapus_gambar && (
                                        <div className="relative inline-block max-w-full rounded-2xl border border-slate-200 bg-white p-2.5 shadow-xs">
                                            <img
                                                src={bankForm.gambar_soal_url}
                                                alt="Preview Gambar Soal"
                                                onClick={() => openZoomImage(bankForm.gambar_soal_url, bankForm.gambar_soal?.name || 'Gambar Soal')}
                                                title="Klik untuk memperbesar gambar"
                                                className="max-h-44 sm:max-h-52 w-auto max-w-full cursor-zoom-in rounded-xl object-contain transition hover:opacity-95"
                                            />
                                            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs font-normal text-slate-500">
                                                {bankForm.gambar_soal?.name ? (
                                                    <span className="max-w-[180px] sm:max-w-xs truncate">{bankForm.gambar_soal.name}</span>
                                                ) : (
                                                    <span>Gambar tersimpan</span>
                                                )}
                                                <button
                                                    type="button"
                                                    onClick={() => openZoomImage(bankForm.gambar_soal_url, bankForm.gambar_soal?.name || 'Gambar Soal')}
                                                    className="text-primary hover:underline font-medium"
                                                >
                                                    🔍 Klik untuk perbesar
                                                </button>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    if (imageInputRef.current) imageInputRef.current.value = '';
                                                    setBankForm(curr => ({ ...curr, hapus_gambar: true, gambar_soal: null, gambar_soal_url: '' }));
                                                }}
                                                className="absolute -right-2 -top-2 flex h-7 w-7 items-center justify-center rounded-full bg-rose-500 text-white hover:bg-rose-600 shadow-md transition"
                                                title="Hapus Gambar"
                                            >
                                                <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" /></svg>
                                            </button>
                                        </div>
                                    )}
                                    <input
                                        ref={imageInputRef}
                                        type="file"
                                        accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                                        onChange={handleImageFileChange}
                                        className="block w-full min-w-0 max-w-full text-xs sm:text-sm text-slate-500 file:mr-3 sm:file:mr-4 file:rounded-full file:border-0 file:bg-primary/10 file:px-3 sm:file:px-4 file:py-2 file:text-xs sm:file:text-sm file:font-semibold file:text-primary hover:file:bg-primary/15"
                                    />
                                </div>
                            </div>

                            {/* Audio / Suara Pendukung - Listening (Opsional) */}
                            <div className="min-w-0 rounded-2xl border border-indigo-200/80 bg-indigo-50/30 p-3.5 sm:p-4 space-y-2.5 text-sm font-medium text-slate-700">
                                <div>
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className="font-semibold text-slate-800">Audio / Suara Pendukung (Opsional)</span>
                                        <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-indigo-700">
                                            Listening CBT
                                        </span>
                                    </div>
                                    <p className="mt-0.5 text-xs font-normal text-slate-500">
                                        Format berkas yang didukung: <span className="font-semibold text-slate-700">MP3, WAV, M4A, OGG, AAC</span> (Maks. <span className="font-semibold text-slate-700">10 MB</span>).
                                    </p>
                                </div>

                                <div className="flex min-w-0 flex-col items-stretch gap-3">
                                    {bankForm.audio_soal_url && !bankForm.hapus_audio && (
                                        <div className="relative rounded-2xl border border-indigo-200 bg-white p-3 shadow-xs space-y-2">
                                            <div className="flex items-center justify-between gap-2 pr-6">
                                                <span className="text-xs font-semibold text-indigo-950 truncate">
                                                    🎵 {bankForm.audio_soal?.name || 'Audio soal tersimpan'}
                                                </span>
                                            </div>
                                            <audio
                                                controls
                                                controlsList="nodownload"
                                                src={bankForm.audio_soal_url}
                                                className="h-10 w-full max-w-full"
                                            />
                                            <button
                                                type="button"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    if (audioInputRef.current) audioInputRef.current.value = '';
                                                    setBankForm(curr => ({
                                                        ...curr,
                                                        hapus_audio: true,
                                                        audio_soal: null,
                                                        audio_soal_url: '',
                                                        batas_putar_audio: ''
                                                    }));
                                                }}
                                                className="absolute -right-2 -top-2 flex h-7 w-7 items-center justify-center rounded-full bg-rose-500 text-white hover:bg-rose-600 shadow-md transition"
                                                title="Hapus Audio"
                                            >
                                                <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" /></svg>
                                            </button>
                                        </div>
                                    )}

                                    <input
                                        ref={audioInputRef}
                                        type="file"
                                        accept=".mp3,.wav,.m4a,.ogg,.aac,audio/*"
                                        onChange={handleAudioFileChange}
                                        className="block w-full min-w-0 max-w-full text-xs sm:text-sm text-slate-500 file:mr-3 sm:file:mr-4 file:rounded-full file:border-0 file:bg-indigo-600/10 file:px-3 sm:file:px-4 file:py-2 file:text-xs sm:file:text-sm file:font-semibold file:text-indigo-700 hover:file:bg-indigo-600/15"
                                    />

                                    {bankForm.audio_soal_url && !bankForm.hapus_audio && (
                                        <div className="pt-1">
                                            <FormSelect
                                                label="Batas Pemutaran Ulang Audio oleh Siswa (Standar Listening)"
                                                size="sm"
                                                tone="indigo"
                                                searchable={false}
                                                value={bankForm.batas_putar_audio ?? ''}
                                                onChange={(nextVal) => setBankForm(curr => ({ ...curr, batas_putar_audio: nextVal }))}
                                                options={AUDIO_PLAY_LIMIT_OPTIONS}
                                                placeholder="Pilih batas pemutaran audio..."
                                            />
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                        {bankForm.jenis_soal === 'pilihan_ganda' || bankForm.jenis_soal === 'pilihan_ganda_kompleks' ? (
                            <div className="min-w-0 md:col-span-2">
                                <PilihanGandaOpsiEditor
                                    jenisSoal={bankForm.jenis_soal}
                                    opsiJawaban={bankForm.opsi_jawaban || []}
                                    gambarOpsi={bankForm.gambar_opsi || []}
                                    kunciJawaban={bankForm.kunci_jawaban || ''}
                                    kunciKompleks={bankForm.kunci_jawaban_kompleks || []}
                                    onChangeOpsi={(nextOpsi) => setBankForm((curr) => ({ ...curr, opsi_jawaban: nextOpsi }))}
                                    onChangeGambarOpsi={(nextImgs) => setBankForm((curr) => ({ ...curr, gambar_opsi: nextImgs }))}
                                    onChangeKunci={(nextKunci) => setBankForm((curr) => ({ ...curr, kunci_jawaban: nextKunci }))}
                                    onChangeKunciKompleks={(nextKompleks) => setBankForm((curr) => ({ ...curr, kunci_jawaban_kompleks: nextKompleks }))}
                                    onPreviewImage={openZoomImage}
                                    onWarning={showSuccessPopup}
                                />
                            </div>
                        ) : null}
                        {bankForm.jenis_soal === 'menjodohkan' ? (
                            <div className="min-w-0 md:col-span-2">
                                <MenjodohkanEditor
                                    pairs={bankForm.pasangan_menjodohkan || []}
                                    distractors={bankForm.pengecoh_menjodohkan || []}
                                    onChangePairs={(nextPairs) => setBankForm((current) => ({ ...current, pasangan_menjodohkan: nextPairs }))}
                                    onChangeDistractors={(nextDist) => setBankForm((current) => ({ ...current, pengecoh_menjodohkan: nextDist }))}
                                    onPreviewImage={openZoomImage}
                                    onWarning={showSuccessPopup}
                                />
                            </div>
                        ) : bankForm.jenis_soal === 'benar_salah' ? (
                            <div className="min-w-0 space-y-2 text-sm font-medium text-slate-700 md:col-span-2">
                                <span>Kunci Jawaban (Benar / Salah)</span>
                                <BenarSalahEditor
                                    value={bankForm.kunci_jawaban}
                                    onChange={(val) => setBankForm((current) => ({ ...current, kunci_jawaban: val }))}
                                />
                            </div>
                        ) : (
                            <div className="min-w-0 space-y-2 text-sm font-medium text-slate-700 md:col-span-2">
                                <label htmlFor="guru-bank-kunci-jawaban" className="block">
                                    {bankForm.jenis_soal === 'esai' && bankForm.use_ai_grading === false
                                        ? 'Kunci / Rubrik Panduan Penilaian Guru (Opsional)'
                                        : 'Kunci Jawaban'}
                                </label>
                                {bankForm.jenis_soal === 'pilihan_ganda_kompleks' ? (
                                    <div className="flex flex-wrap gap-4 pt-2">
                                        {bankForm.opsi_jawaban.filter(Boolean).map((opsi, idx) => (
                                            <label key={idx} className="flex items-center gap-2 cursor-pointer">
                                                <input type="checkbox" value={opsi} checked={bankForm.kunci_jawaban_kompleks.includes(opsi)} onChange={(e) => { const checked = e.target.checked; const val = e.target.value; setBankForm(curr => { const next = new Set(curr.kunci_jawaban_kompleks); if (checked) next.add(val); else next.delete(val); return { ...curr, kunci_jawaban_kompleks: Array.from(next) }; }); }} className="h-4 w-4 rounded border-slate-300 text-slate-900 focus:ring-slate-900" />
                                                <span className="text-sm font-normal text-slate-700 break-words">{opsi}</span>
                                            </label>
                                        ))}
                                        {bankForm.opsi_jawaban.filter(Boolean).length === 0 && <span className="text-xs text-slate-400">Isi opsi jawaban terlebih dahulu.</span>}
                                    </div>
                                ) : (
                                    <div>
                                        <input
                                            id="guru-bank-kunci-jawaban"
                                            ref={kunciEsaiRef}
                                            required={!(bankForm.jenis_soal === 'esai' && bankForm.use_ai_grading === false)}
                                            value={bankForm.kunci_jawaban}
                                            onChange={(event) => setBankForm((current) => ({ ...current, kunci_jawaban: event.target.value }))}
                                            className="w-full min-w-0 rounded-2xl border border-slate-300 bg-white px-4 py-3 outline-none transition focus:border-slate-900"
                                            placeholder={
                                                bankForm.jenis_soal === 'esai'
                                                    ? (bankForm.use_ai_grading === false
                                                        ? 'Opsional: tulis rubrik/poin penilaian sebagai panduan koreksi manual guru'
                                                        : 'Panduan jawaban esai')
                                                    : 'Harus sama dengan salah satu opsi'
                                            }
                                        />
                                        {bankForm.jenis_soal === 'esai' && (
                                            <MathFieldHelper
                                                value={bankForm.kunci_jawaban}
                                                onChange={(val) => setBankForm((current) => ({ ...current, kunci_jawaban: val }))}
                                                inputRef={kunciEsaiRef}
                                                wrapDollar={true}
                                                buttonLabel="∑ Rumus Kunci Esai"
                                            />
                                        )}
                                    </div>
                                )}
                            </div>
                        )}
                        {bankForm.jenis_soal === 'esai' && (
                            <EssayAiGradingToggle
                                enabled={bankForm.use_ai_grading !== false}
                                onChange={(nextVal) => setBankForm((current) => ({ ...current, use_ai_grading: nextVal }))}
                            />
                        )}
                        {bankForm.jenis_soal === 'esai' && bankForm.use_ai_grading !== false && (
                            <>
                                <EssayLemmatizationCheckbox
                                    enabled={bankForm.use_lemmatization !== false}
                                    onChange={(nextVal) => setBankForm((current) => ({ ...current, use_lemmatization: nextVal }))}
                                />
                                <label className="min-w-0 space-y-2 text-sm font-medium text-slate-700 md:col-span-2">
                                    <span>Kata Kunci Penilaian AI (Satu per baris)</span>
                                    <p className="text-xs font-normal text-slate-500">Gunakan <code>;</code> untuk memisahkan sinonim. Gunakan <code>**</code> untuk wajib persis. <br/>Contoh: <code>**Soekarno;Bung Karno</code></p>
                                    <textarea rows="3" value={bankForm.keywords} onChange={(event) => setBankForm((current) => ({ ...current, keywords: event.target.value }))} className="w-full min-w-0 rounded-2xl border border-slate-300 bg-white px-4 py-3 outline-none transition focus:border-slate-900" placeholder="Kata kunci 1&#10;Kata kunci 2;Sinonim 2" />
                                </label>
                                <label className="min-w-0 space-y-2 text-sm font-medium text-slate-700">
                                    <span>Bobot Aturan (Rule-Based)</span>
                                    <input type="number" step="0.1" min="0" max="1" value={bankForm.rule_weight} onChange={(event) => setBankForm((current) => ({ ...current, rule_weight: event.target.value }))} className="w-full min-w-0 rounded-2xl border border-slate-300 bg-white px-4 py-3 outline-none transition focus:border-slate-900" />
                                </label>
                                <label className="min-w-0 space-y-2 text-sm font-medium text-slate-700">
                                    <span>Bobot Makna (LSA)</span>
                                    <input type="number" step="0.1" min="0" max="1" value={bankForm.lsa_weight} onChange={(event) => setBankForm((current) => ({ ...current, lsa_weight: event.target.value }))} className="w-full min-w-0 rounded-2xl border border-slate-300 bg-white px-4 py-3 outline-none transition focus:border-slate-900" />
                                </label>
                                <label className="min-w-0 space-y-2 text-sm font-medium text-slate-700 md:col-span-2">
                                    <span>Ambang Minimal Kata Kunci / Tgate (%)</span>
                                    <p className="text-xs font-normal text-slate-500">Persentase minimal kata kunci (dan langkah matematis) yang harus disebut siswa agar penilaian makna (LSA) diaktifkan. Di bawah ambang ini, nilai dipotong penalti. Isi <code>0</code> untuk menonaktifkan.</p>
                                    <input type="number" step="5" min="0" max="100" value={bankForm.tgate} onChange={(event) => setBankForm((current) => ({ ...current, tgate: event.target.value }))} className="w-full min-w-0 rounded-2xl border border-slate-300 bg-white px-4 py-3 outline-none transition focus:border-slate-900" />
                                </label>
                                <label className="min-w-0 space-y-2 text-sm font-medium text-slate-700 md:col-span-2">
                                    <span>Target Minimal Kata Kunci (Opsional)</span>
                                    <p className="text-xs font-normal text-slate-500">Gunakan jika soal meminta siswa menyebutkan sebagian opsi (contoh: minta 5 dari 8 opsi yang didaftarkan). Siswa yang menjawab sejumlah target ini akan mendapat nilai penuh 100%. Kosongkan jika seluruh kata kunci wajib ada.</p>
                                    <input type="number" min="1" placeholder="Contoh: 5" value={bankForm.required_keywords_count ?? ''} onChange={(event) => setBankForm((current) => ({ ...current, required_keywords_count: event.target.value }))} className="w-full min-w-0 rounded-2xl border border-slate-300 bg-white px-4 py-3 outline-none transition focus:border-slate-900" />
                                </label>
                                
                                <div className="min-w-0 md:col-span-2 mt-4 pt-4 border-t border-slate-200">
                                    <label className="flex items-center gap-3 cursor-pointer p-4 rounded-2xl border border-slate-200 bg-slate-50 hover:bg-slate-100 transition">
                                        <input type="checkbox" checked={bankForm.use_math} onChange={(e) => setBankForm(c => ({...c, use_math: e.target.checked}))} className="h-5 w-5 shrink-0 rounded border-slate-300 text-primary focus:ring-primary" />
                                        <div className="min-w-0">
                                            <span className="block text-sm font-bold text-slate-800">Gunakan Penilaian Matematis (SymPy AI)</span>
                                            <span className="block text-xs font-normal text-slate-500 mt-0.5">Aktifkan untuk soal yang butuh evaluasi kebenaran rumus/persamaan secara mutlak.</span>
                                        </div>
                                    </label>
                                </div>

                                {bankForm.use_math && (
                                    <>
                                        <div className="min-w-0 space-y-2 text-sm font-medium text-slate-700 md:col-span-2">
                                            <label htmlFor="guru-bank-math-steps" className="block">Langkah Matematis (Satu persamaan per baris)</label>
                                            <p className="text-xs font-normal text-slate-500">Contoh: <code>Q = 1000 - 0.5P</code> atau gunakan tombol keypad di bawah untuk pecahan/akar/pangkat.</p>
                                            <textarea id="guru-bank-math-steps" ref={mathStepsRef} rows="3" value={bankForm.math_steps} onChange={(event) => setBankForm((current) => ({ ...current, math_steps: event.target.value }))} className="w-full min-w-0 rounded-2xl border border-slate-300 bg-white px-4 py-3 outline-none transition focus:border-slate-900 font-mono text-xs sm:text-sm" placeholder="Langkah 1&#10;Langkah 2" />
                                            <MathFieldHelper
                                                value={bankForm.math_steps}
                                                onChange={(val) => setBankForm((current) => ({ ...current, math_steps: val }))}
                                                inputRef={mathStepsRef}
                                                wrapDollar={false}
                                                autoMath={true}
                                                buttonLabel="∑ Keypad Langkah MTK"
                                            />
                                        </div>
                                        <label className="min-w-0 space-y-2 text-sm font-medium text-slate-700 md:col-span-2">
                                            <span>Bobot Matematika (SymPy)</span>
                                            <input type="number" step="0.1" min="0" max="1" value={bankForm.math_weight} onChange={(event) => setBankForm((current) => ({ ...current, math_weight: event.target.value }))} className="w-full min-w-0 rounded-2xl border border-slate-300 bg-white px-4 py-3 outline-none transition focus:border-slate-900" />
                                        </label>
                                    </>
                                )}
                            </>
                        )}
                    </div>
                    <div className="mt-4 flex flex-wrap gap-3">
                        <button type="submit" className="rounded-full bg-primary px-5 py-3 text-sm font-semibold text-white transition hover:bg-primary/85">
                            {editingBankSoalId ? 'Simpan Perubahan' : 'Simpan Soal'}
                        </button>
                        {editingBankSoalId ? (
                            <button type="button" onClick={resetBankForm} className="rounded-full border border-slate-300 px-5 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50">Batal Edit</button>
                        ) : null}
                    </div>
                </form>

                <div className="relative overflow-hidden rounded-[2rem] border border-emerald-500/20 bg-gradient-to-br from-emerald-50 via-white to-emerald-50 p-6 sm:p-8 shadow-sm mt-6">
                    <div className="absolute top-0 right-0 p-6 opacity-[0.03] pointer-events-none hidden md:block">
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-40 w-40 text-emerald-900" viewBox="0 0 24 24" fill="currentColor">
                            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6zm-1 2.5L17.5 9H13V4.5zM6 20V4h5v7h7v9H6z"/>
                        </svg>
                    </div>
                    
                    <div className="relative z-10 flex flex-col lg:flex-row lg:items-start justify-between gap-6 sm:gap-8">
                        <div className="flex-1 space-y-4">
                            <div className="inline-flex items-center gap-2 rounded-full bg-emerald-100/80 px-3 py-1.5 text-xs font-semibold text-emerald-800 ring-1 ring-inset ring-emerald-600/20">
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>
                                Jalur Cepat
                            </div>
                            
                            <div>
                                <h4 className="text-xl font-bold text-slate-900">Import Soal Massal (Excel)</h4>
                                <p className="text-sm text-slate-600 mt-2 leading-relaxed max-w-2xl">
                                    Hemat waktu Anda! Tambahkan puluhan hingga ratusan soal sekaligus menggunakan file Excel (<code>.xlsx</code>). Anda dapat menyisipkan <strong>Gambar Pendukung Soal</strong> maupun <strong>Gambar Opsi Jawaban</strong> langsung di dalam baris soal pada file Excel.
                                </p>
                            </div>
                            
                            <div className="flex flex-col sm:flex-row sm:flex-wrap gap-3 sm:gap-5 pt-1">
                                <div className="flex items-center gap-2 text-xs font-medium text-slate-700">
                                    <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-100 font-bold text-emerald-700">1</div>
                                    Unduh template Excel (<code>.xlsx</code>)
                                </div>
                                <div className="flex items-center gap-2 text-xs font-medium text-slate-700">
                                    <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-100 font-bold text-emerald-700">2</div>
                                    Isi data soal & sisipkan gambar (jika ada)
                                </div>
                                <div className="flex items-center gap-2 text-xs font-medium text-slate-700">
                                    <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-100 font-bold text-emerald-700">3</div>
                                    Klik Pilih & Import Excel
                                </div>
                            </div>

                            <div className="mt-3 rounded-2xl border border-emerald-200/80 bg-white/90 p-4 text-xs text-slate-600 space-y-2 shadow-sm">
                                <p className="font-bold text-slate-800 flex items-center gap-1.5">
                                    <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-emerald-600 shrink-0" viewBox="0 0 20 20" fill="currentColor">
                                        <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
                                    </svg>
                                    Panduan & Persyaratan Import Soal Excel:
                                </p>
                                <ul className="list-disc pl-5 space-y-1 leading-relaxed text-slate-600">
                                    <li><strong>Format File:</strong> Gunakan file berformat <code>.xlsx</code> (disarankan menggunakan template resmi dari tombol <strong>Unduh Template</strong>).</li>
                                    <li><strong>Kolom Wajib:</strong> <code>Mata Pelajaran</code> (harus sesuai dengan mapel yang Anda ampu, misal: <em>Informatika (XI)</em>), <code>Isi Soal</code>, <code>Jenis Soal</code> (<em>Pilihan Ganda</em>, <em>Pilihan Ganda Kompleks</em>, <em>Benar Salah</em>, <em>Mencocokkan</em>, atau <em>Esai</em>), <code>Kunci Jawaban</code> (boleh kosong khusus <em>Mencocokkan</em> atau <em>Esai Koreksi Manual</em>), dan <code>Level Kognitif Bloom</code> (<em>C1–C6</em>).</li>
                                    <li><strong>Paket Soal (Opsional):</strong> Anda dapat mengisi kolom <code>Paket Soal (Opsional)</code> di Excel (misal: <em>Paket A</em>, <em>Paket B</em>) atau menetapkan nama paket secara langsung pada kolom input di samping sebelum mengklik <strong>Pilih &amp; Import Excel</strong>.</li>
                                    <li><strong>Pilihan Ganda &amp; PG Kompleks:</strong> Isi minimal 2 opsi (<code>Opsi A</code> s/d <code>Opsi E</code>) dan pastikan teks <code>Kunci Jawaban</code> sama persis dengan opsi (pisahkan dengan koma <code>,</code> jika lebih dari satu jawaban benar pada PG Kompleks). Jika opsi hanya berupa gambar tanpa teks, <code>Kunci Jawaban</code> dapat diisi dengan label otomatis (misal <code>Opsi B</code> atau cukup huruf <code>B</code>, dan <code>A, C</code> untuk PG Kompleks).</li>
                                    <li><strong>Soal Benar Salah (Tunggal):</strong> Isi kolom <code>Jenis Soal</code> dengan <em>Benar Salah</em>, kosongkan <code>Opsi A–E</code>, dan isi kolom <code>Kunci Jawaban</code> dengan <code>Benar</code> atau <code>Salah</code>.</li>
                                    <li><strong>Soal Mencocokkan:</strong> Isi kolom <code>Jenis Soal</code> dengan <em>Mencocokkan</em> (atau <em>Menjodohkan</em>), lalu tulis minimal 2 pasangan pada <code>Opsi A</code> s/d <code>Opsi E</code> dengan format <code>Kiri =&gt; Kanan</code> (contoh: <code>CPU =&gt; Pusat pemrosesan data</code>). Kolom <code>Kunci Jawaban</code> boleh dikosongkan karena otomatis terbentuk dari pasangan tersebut. Untuk pengecoh kanan tanpa pasangan kiri, tulis <code>=&gt; Teks Pengecoh</code>.</li>
                                    <li><strong>Soal Esai (Penilaian AI, Lematisasi, &amp; Koreksi Manual):</strong> Kolom <code>Penilaian AI Esai (Ya/Tidak)</code> bersifat opsional (default <code>Ya</code>). Isi <code>Ya</code> (atau kosongkan) agar esai dikoreksi otomatis menggunakan API AI Scoring, atau isi <code>Tidak</code> / <code>Manual</code> untuk soal opini/uraian terbuka yang ingin dikoreksi manual oleh Guru (kolom <code>Kunci Jawaban</code> boleh diisi rubrik singkat atau dikosongkan). Kolom <code>Lematisasi (Ya/Tidak)</code> juga opsional (default <code>Ya</code>); isi <code>Tidak</code> jika soal bertipe pengecekan tata bahasa (misalnya: tenses) agar imbuhan dan bentuk kata tetap dinilai utuh.</li>
                                    <li><strong>Gambar Pendukung Soal (Opsional):</strong> Pada kolom <code>Gambar Pendukung (Opsional)</code> di baris soal yang diinginkan, klik menu <strong>Insert &rarr; Pictures</strong> di Excel (mendukung <em>Place in Cell</em> maupun <em>Place over Cells</em>).</li>
                                    <li><strong>Gambar Opsi Jawaban (Opsional — PG, PG Kompleks, &amp; Mencocokkan):</strong> Sisipkan gambar via <strong>Insert &rarr; Pictures</strong> tepat pada kolom:
                                        <ul className="list-disc pl-5 mt-1 space-y-0.5 text-slate-600">
                                            <li><strong>PG &amp; PG Kompleks:</strong> kolom <code>Gambar Opsi A (Opsional)</code> s/d <code>Gambar Opsi E (Opsional)</code> (atau langsung di sel kolom <code>Opsi A</code>–<code>E</code>).</li>
                                            <li><strong>Mencocokkan:</strong> kolom <code>Gambar Opsi A</code>–<code>E</code> untuk gambar <strong>sisi kiri</strong>, dan kolom <code>Gambar Pasangan A (Mencocokkan)</code>–<code>E</code> untuk gambar <strong>sisi kanan / pengecoh</strong>.</li>
                                        </ul>
                                        Format yang didukung: <strong>JPG, JPEG, PNG, WEBP</strong> (maksimal <strong>2 MB</strong> per gambar). Template Excel lama tanpa kolom gambar opsi tetap dapat diimpor seperti biasa.
                                    </li>
                                    <li><strong>Menambah Lebih dari 5 Opsi / Pasangan (Opsional):</strong> Template bawaan menyediakan <code>Opsi A</code> s/d <code>Opsi E</code>. Jika membutuhkan lebih dari 5 opsi atau pasangan (misalnya sampai <code>G</code> atau hingga <code>Z</code>), cukup tambahkan kolom baru di Excel mengikuti pola nama yang sama: <code>Opsi F</code>, <code>Opsi G</code>, <code>Gambar Opsi F</code>, <code>Gambar Opsi G</code>, dan/atau <code>Gambar Pasangan F</code>, <code>Gambar Pasangan G</code> — sistem akan otomatis membacanya.</li>
                                </ul>
                            </div>
                        </div>

                        <div className="flex flex-col gap-3 min-w-[240px] w-full lg:w-72 lg:pt-2">
                            <input type="file" accept=".xlsx, .xls" className="hidden" ref={fileInputRef} onChange={handleFileUpload} />
                            <div className="rounded-xl border border-emerald-200/90 bg-white/95 p-3 shadow-xs space-y-1.5">
                                <label className="block text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                                    📦 Nama Paket Soal File Ini (Opsional)
                                </label>
                                <input
                                    type="text"
                                    list="guru-import-paket-list"
                                    value={importPaketName}
                                    onChange={(e) => setImportPaketName(e.target.value)}
                                    placeholder="Misal: Paket A"
                                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20"
                                />
                                <datalist id="guru-import-paket-list">
                                    <option value="Paket A" />
                                    <option value="Paket B" />
                                    <option value="Paket C" />
                                    <option value="Paket D" />
                                    {paketOptions.map((p) => (
                                        <option key={p} value={p} />
                                    ))}
                                </datalist>
                                <p className="text-[10px] leading-snug text-slate-500">
                                    Jika diisi, baris di Excel yang kolom Paket-nya kosong otomatis masuk ke paket ini.
                                </p>
                            </div>
                            <button type="button" onClick={downloadTemplateExcel} className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-emerald-200 bg-white px-5 py-3 text-sm font-bold text-emerald-700 transition-all hover:border-emerald-300 hover:bg-emerald-50 active:scale-95 shadow-sm">
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" /></svg>
                                Unduh Template
                            </button>
                            <button type="button" disabled={isImporting} onClick={() => fileInputRef.current?.click()} className="group flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white transition-all hover:bg-emerald-700 active:scale-95 shadow-md shadow-emerald-500/20 disabled:opacity-70 disabled:pointer-events-none relative overflow-hidden">
                                <div className="absolute inset-0 bg-white/20 translate-y-full transition-transform group-hover:translate-y-0 duration-300 ease-in-out"></div>
                                {isImporting ? (
                                    <>
                                        <svg className="animate-spin h-5 w-5 text-white relative z-10" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>
                                        <span className="relative z-10">Mengimpor...</span>
                                    </>
                                ) : (
                                    <>
                                        <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 relative z-10" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" /></svg>
                                        <span className="relative z-10">Pilih & Import Excel</span>
                                    </>
                                )}
                            </button>
                        </div>
                    </div>
                </div>

                {importResult && (
                    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                        <h5 className="font-semibold text-slate-800 mb-3 flex items-center gap-2">
                            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-emerald-600" viewBox="0 0 20 20" fill="currentColor">
                                <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                            </svg>
                            Ringkasan Import
                        </h5>
                        <div className="grid grid-cols-3 gap-4 mb-4">
                            <div className="rounded-lg bg-emerald-50 p-3 text-center border border-emerald-100">
                                <div className="text-2xl font-bold text-emerald-700">{importResult.created}</div>
                                <div className="text-xs font-medium text-emerald-600 mt-1 uppercase tracking-wide">Baru</div>
                            </div>
                            <div className="rounded-lg bg-blue-50 p-3 text-center border border-blue-100">
                                <div className="text-2xl font-bold text-blue-700">{importResult.updated}</div>
                                <div className="text-xs font-medium text-blue-600 mt-1 uppercase tracking-wide">Diperbarui</div>
                            </div>
                            <div className="rounded-lg bg-rose-50 p-3 text-center border border-rose-100">
                                <div className="text-2xl font-bold text-rose-700">{importResult.skipped}</div>
                                <div className="text-xs font-medium text-rose-600 mt-1 uppercase tracking-wide">Dilewati</div>
                            </div>
                        </div>
                        {importResult.skipped_rows && importResult.skipped_rows.length > 0 && (
                            <div className="mt-4">
                                <p className="text-sm font-semibold text-rose-700 mb-2 flex items-center gap-1.5">
                                    <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                                        <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                                    </svg>
                                    Detail Data Dilewati (Baris Excel):
                                </p>
                                <div className="max-h-40 overflow-y-auto rounded-lg border border-rose-100 bg-rose-50/50 p-2">
                                    <ul className="space-y-1">
                                        {importResult.skipped_rows.map((skip, idx) => (
                                            <li key={idx} className="text-xs text-rose-600 flex items-start">
                                                <span className="font-mono font-medium min-w-[60px] inline-block">Baris {skip.row}:</span>
                                                <span className="flex-1">{skip.reason}</span>
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            </div>
                        )}
                    </div>
                )}

                <div className="overflow-visible rounded-3xl border border-border bg-white">
                    <div className="border-b border-border px-5 py-4">
                        <h4 className="text-lg font-semibold text-slate-900">Data Bank Soal</h4>
                        <p className="text-sm text-slate-500 mt-1">Daftar soal yang telah Anda buat atau unggah. Pastikan topik dan level Bloom terisi.</p>
                    </div>
                    <div className="border-b border-border px-5 py-4">
                        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-5 lg:items-end">
                            <label className="space-y-2 text-sm font-medium text-slate-700">
                                <span>Filter Mapel</span>
                                <FilterSelect
                                    value={bankFilterMapel}
                                    onChange={setBankFilterMapel}
                                    options={[
                                        { value: '', label: 'Semua Mapel' },
                                        ...(workspace.mapel_options || []).map(item => ({ value: String(item.id_mapel), label: item.nama_lengkap || item.nama_mapel }))
                                    ]}
                                    placeholder="Semua Mapel"
                                    icon="📚"
                                    align="left"
                                    className="w-full"
                                    accentClass="bg-primary border-primary text-white shadow-md shadow-blue-900"
                                    dropdownAccentClass="bg-primary border-primary text-white shadow-md shadow-blue-900"
                                />
                            </label>
                            <label className="space-y-2 text-sm font-medium text-slate-700">
                                <span>Paket Soal</span>
                                <FilterSelect
                                    value={bankFilterPaket}
                                    onChange={setBankFilterPaket}
                                    options={[
                                        { value: '', label: 'Semua Paket' },
                                        { value: '__TANPA_PAKET__', label: 'Tanpa Paket (Umum)' },
                                        ...paketOptions.map((p) => ({ value: p, label: `📦 ${p}` })),
                                    ]}
                                    placeholder="Semua Paket"
                                    icon="📦"
                                    align="left"
                                    className="w-full"
                                    accentClass="bg-violet-700 border-violet-700 text-white shadow-md"
                                    dropdownAccentClass="bg-violet-700 border-violet-700 text-white shadow-md"
                                />
                            </label>
                            <label className="space-y-2 text-sm font-medium text-slate-700">
                                <span>Jenis Soal</span>
                                <FilterSelect
                                    value={bankFilterJenis}
                                    onChange={setBankFilterJenis}
                                    options={[
                                        { value: '', label: 'Semua Jenis' },
                                        ...JENIS_SOAL_OPTIONS,
                                    ]}
                                    placeholder="Semua Jenis"
                                    icon="❓"
                                    align="left"
                                    className="w-full"
                                    // warna untuk tombol Utama filter aktif
                                    accentClass="bg-accent border-accent text-white shadow-md shadow-gold-900"

                                    // warna untuk item dropdown yang dipilih
                                    dropdownAccentClass="bg-accent border-accent text-white shadow-md shadow-gold-900"
                                />
                            </label>
                            <label className="space-y-2 text-sm font-medium text-slate-700">
                                <span>Level Kognitif</span>
                                <FilterSelect
                                    value={bankFilterLevel}
                                    onChange={setBankFilterLevel}
                                    options={[
                                        { value: '', label: 'Semua Level' },
                                        ...BLOOM_LEVEL_OPTIONS.map(opt => ({ value: opt.value, label: opt.label }))
                                    ]}
                                    placeholder="Semua Level"
                                    icon="🧠"
                                    align="left"
                                    className="w-full"
                                    // warna untuk tombol Utama filter aktif
                                    accentClass="bg-secondary border-secondary text-white shadow-md shadow-red-900"

                                    // warna untuk item dropdown yang dipilih
                                    dropdownAccentClass="bg-secondary border-secondary text-white shadow-md shadow-red-900"
                                />
                            </label>
                            <label className="space-y-2 text-sm font-medium text-slate-700">
                                <span>Cari soal</span>
                                <input value={bankSearch} onChange={(event) => setBankSearch(event.target.value)} className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-2 outline-none transition focus:border-slate-900" placeholder="Topik atau isi soal" />
                            </label>
                        </div>
                    </div>
                    <div className="p-5 bg-slate-50/30">
                        {Object.entries(groupedBankSoal).length > 0 ? Object.entries(groupedBankSoal).map(([id_mapel, group]) => {
                            const itemsPerPage = 15;
                            const currentPage = pageMap[id_mapel] || 1;
                            const totalPages = Math.ceil(group.soals.length / itemsPerPage);
                            const currentSoals = group.soals.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);
                            
                            return (
                            <details key={id_mapel} open className="group mb-5 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm last:mb-0">
                                <summary className="flex cursor-pointer items-center justify-between border-b border-slate-200 bg-slate-50/80 px-5 py-4 list-none transition hover:bg-slate-100 [&::-webkit-details-marker]:hidden">
                                    <div className="flex items-center gap-4">
                                        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white text-slate-400 shadow-sm border border-slate-200 group-open:bg-blue-600 group-open:text-white group-open:border-blue-600 transition-colors">
                                            <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" /></svg>
                                        </div>
                                        <div>
                                            <h5 className="text-base font-bold text-slate-800">{group.mapel?.nama_lengkap || group.mapel?.nama_mapel || 'Mapel Tidak Diketahui'}</h5>
                                            <p className="mt-0.5 flex items-center gap-1.5 text-xs font-medium text-slate-500">
                                                <span className="flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-slate-200 px-1.5 text-[10px] text-slate-600">{group.soals.length}</span>
                                                Soal
                                            </p>
                                        </div>
                                    </div>
                                    <div className="text-slate-400 transition-transform group-open:-rotate-180">
                                        <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" /></svg>
                                    </div>
                                </summary>
                                <p className="text-[11px] sm:text-xs text-slate-500 mb-2 italic flex items-center">
                                    <svg className="w-3 h-3 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4"></path></svg>
                                    Geser tabel ke kanan/kiri untuk melihat detail selengkapnya
                                </p>
                                <div className="overflow-x-auto">
                                    <table className="min-w-full divide-y divide-slate-100 text-left text-sm">
                                        <thead className="bg-white text-[11px] uppercase tracking-[0.2em] text-slate-400">
                                            <tr>
                                                <th className="px-5 py-4 font-semibold">No</th>
                                                <th className="px-5 py-4 font-semibold">Topik</th>
                                                <th className="px-5 py-4 font-semibold">Isi Soal</th>
                                                <th className="px-5 py-4 font-semibold">Bloom</th>
                                                <th className="px-5 py-4 font-semibold">Jenis</th>
                                                <th className="px-5 py-4 font-semibold">Kunci</th>
                                                <th className="px-5 py-4 font-semibold text-right">Aksi</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-50 bg-white">
                                            {currentSoals.map((item, index) => (
                                                <tr key={item.id_soal} className="align-top transition-colors hover:bg-slate-50/80">
                                                    <td className="px-5 py-4 font-semibold text-slate-400">{(currentPage - 1) * itemsPerPage + index + 1}</td>
                                                    <td className="px-5 py-4 text-slate-600 whitespace-nowrap">
                                                        <div>{item.topik_materi}</div>
                                                        {item.paket_soal && (
                                                            <span className="mt-1 inline-flex items-center gap-1 rounded-md bg-violet-50 border border-violet-200 px-2 py-0.5 text-[10px] font-bold text-violet-700">
                                                                📦 {item.paket_soal}
                                                            </span>
                                                        )}
                                                    </td>
                                                    <td className="px-5 py-4 text-slate-800 min-w-[250px] max-w-md">
                                                        <div className="line-clamp-3 break-words"><MathText text={item.isi_soal} /></div>
                                                        {(item.gambar_soal || item.audio_soal || countGambarOpsi(item.gambar_opsi) > 0) && (
                                                            <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                                                {item.gambar_soal && (
                                                                    <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                                                                        🖼️ Gambar
                                                                    </span>
                                                                )}
                                                                {countGambarOpsi(item.gambar_opsi) > 0 && (
                                                                    <span className="inline-flex items-center gap-1 rounded-md bg-sky-50 border border-sky-200/70 px-1.5 py-0.5 text-[10px] font-semibold text-sky-700">
                                                                        🖼️ {countGambarOpsi(item.gambar_opsi)} Gambar Opsi
                                                                    </span>
                                                                )}
                                                                {item.audio_soal && (
                                                                    <span className="inline-flex items-center gap-1 rounded-md bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700">
                                                                        🎵 Audio {item.batas_putar_audio ? `(${item.batas_putar_audio}x)` : '(∞)'}
                                                                    </span>
                                                                )}
                                                            </div>
                                                        )}
                                                    </td>
                                                    <td className="px-5 py-4 text-slate-600 whitespace-nowrap">
                                                        <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-1 text-[11px] font-medium text-slate-600">
                                                            {item.level_kognitif}
                                                        </span>
                                                    </td>
                                                    <td className="px-5 py-4 text-slate-600 whitespace-nowrap">
                                                        <div className="flex flex-col items-start gap-1">
                                                            <span className={`inline-flex items-center px-2.5 py-1 rounded-md border text-[11px] font-semibold ${getJenisSoalBadgeClass(item.jenis_soal)}`}>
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
                                                    <td className="px-5 py-4 text-slate-700 font-medium min-w-[200px] max-w-xs">
                                                        {item.jenis_soal === 'esai' && !String(item.kunci_jawaban || '').trim() ? (
                                                            <span className="text-xs italic text-slate-400">Rubrik manual (kosong)</span>
                                                        ) : (
                                                            <div className="line-clamp-3 break-words"><MathText text={formatKunciOrJawaban(item.jenis_soal, item.kunci_jawaban)} /></div>
                                                        )}
                                                    </td>
                                                    <td className="px-5 py-4 text-right">
                                                        <div className="flex items-center justify-end gap-2">
                                                            <button onClick={() => openEditBankSoal(item)} title="Edit" className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-slate-600 hover:bg-amber-100 hover:text-amber-700 transition-colors">
                                                                <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" /></svg>
                                                            </button>
                                                            <button onClick={() => handleDeleteBankSoal(item.id_soal)} title="Hapus" className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-slate-600 hover:bg-rose-100 hover:text-rose-700 transition-colors">
                                                                <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                                                            </button>
                                                        </div>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                                {totalPages > 1 && (
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t border-slate-100 bg-slate-50/50 px-5 py-4">
                                        <span className="text-xs text-slate-500 font-medium">
                                            Menampilkan {(currentPage - 1) * itemsPerPage + 1} - {Math.min(currentPage * itemsPerPage, group.soals.length)} dari {group.soals.length} soal
                                        </span>
                                        <div className="flex flex-wrap items-center gap-1.5">
                                            <button
                                                disabled={currentPage === 1}
                                                onClick={() => setPageMap(prev => ({...prev, [id_mapel]: currentPage - 1}))}
                                                className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                                            >
                                                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 19l-7-7 7-7" /></svg>
                                            </button>
                                            {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
                                                <button
                                                    key={page}
                                                    onClick={() => setPageMap(prev => ({...prev, [id_mapel]: page}))}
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
                                                onClick={() => setPageMap(prev => ({...prev, [id_mapel]: currentPage + 1}))}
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
                                <p className="mt-1 text-sm text-slate-500">Tidak ada soal yang cocok dengan filter pencarian Anda.</p>
                            </div>
                        )}
                    </div>
                </div>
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
                        <p className="mb-6 text-sm text-slate-500">{successPopup.message}</p>
                        <button onClick={closeSuccessPopup} className="w-full rounded-2xl bg-slate-900 py-3 text-sm font-semibold text-white transition hover:bg-slate-800">Tutup</button>
                    </div>
                </div>
            )}
            <ConfirmModal
                isOpen={confirmDeleteSoal.isOpen}
                title="Hapus Soal?"
                message="Apakah Anda yakin ingin menghapus soal ini dari Bank Soal? Soal yang dihapus tidak dapat dikembalikan."
                loading={confirmDeleteSoal.loading}
                onConfirm={confirmDeleteBankSoalAction}
                onCancel={() => setConfirmDeleteSoal({ isOpen: false, id: null, loading: false })}
            />
            <ConfirmModal
                isOpen={!!pendingImportFile}
                title="Konfirmasi Import Soal Excel"
                message={`Apakah Anda yakin ingin mengimpor soal dari berkas "${pendingImportFile?.name || ''}"?\n\nPastikan nama kolom dan format isian sudah sesuai dengan template.`}
                confirmText="Ya, Import Sekarang"
                cancelText="Batal"
                variant="success"
                loading={isImporting}
                onConfirm={confirmImportExcelAction}
                onCancel={() => {
                    if (!isImporting) setPendingImportFile(null);
                }}
            />
            <ImageLightboxModal
                imageUrl={zoomedImage?.url || null}
                alt={zoomedImage?.caption || 'Pratinjau Gambar Diperbesar'}
                caption={zoomedImage?.caption || ''}
                onClose={() => setZoomedImage(null)}
            />
        </DashboardLayout>
    );
}
