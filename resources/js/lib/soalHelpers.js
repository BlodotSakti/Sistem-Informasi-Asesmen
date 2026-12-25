export const JENIS_SOAL_OPTIONS = [
    {
        value: 'pilihan_ganda',
        label: 'Pilihan Ganda',
        description: 'Satu jawaban benar dari beberapa opsi (A, B, C, ...)',
        badge: 'PG',
        badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
    },
    {
        value: 'pilihan_ganda_kompleks',
        label: 'Pilihan Ganda Kompleks',
        description: 'Lebih dari satu jawaban benar dengan pilihan centang',
        badge: 'PGK',
        badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    },
    {
        value: 'benar_salah',
        label: 'Benar / Salah',
        description: 'Satu pernyataan tunggal bernilai Benar atau Salah',
        badge: 'B/S',
        badgeClass: 'bg-teal-50 text-teal-700 border-teal-200',
    },
    {
        value: 'menjodohkan',
        label: 'Mencocokkan',
        description: 'Pasangkan pernyataan kiri & kanan (penilaian parsial)',
        badge: 'Pasang',
        badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    },
    {
        value: 'esai',
        label: 'Esai',
        description: 'Jawaban uraian dengan dukungan penilaian AI & manual',
        badge: 'Esai',
        badgeClass: 'bg-purple-50 text-purple-700 border-purple-200',
    },
];

export const BLOOM_LEVEL_OPTIONS = [
    {
        value: 'C1',
        label: 'C1 — Mengingat',
        shortLabel: 'C1',
        description: 'Mengenali atau mengingat kembali fakta, istilah, dan konsep dasar',
        badge: 'C1',
        badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
    },
    {
        value: 'C2',
        label: 'C2 — Memahami',
        shortLabel: 'C2',
        description: 'Menjelaskan makna, menafsirkan, atau merangkum informasi',
        badge: 'C2',
        badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
    },
    {
        value: 'C3',
        label: 'C3 — Menerapkan',
        shortLabel: 'C3',
        description: 'Menggunakan konsep atau prosedur pada situasi konkret',
        badge: 'C3',
        badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    },
    {
        value: 'C4',
        label: 'C4 — Menganalisis',
        shortLabel: 'C4',
        description: 'Memilah informasi, menemukan pola, dan melihat keterkaitan',
        badge: 'C4',
        badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    },
    {
        value: 'C5',
        label: 'C5 — Mengevaluasi',
        shortLabel: 'C5',
        description: 'Menilai, membandingkan, dan memberi pertimbangan kritis',
        badge: 'C5',
        badgeClass: 'bg-orange-50 text-orange-800 border-orange-200',
    },
    {
        value: 'C6',
        label: 'C6 — Mencipta',
        shortLabel: 'C6',
        description: 'Merancang, menyusun solusi baru, atau menghasilkan karya',
        badge: 'C6',
        badgeClass: 'bg-purple-50 text-purple-700 border-purple-200',
    },
];

export const AUDIO_PLAY_LIMIT_OPTIONS = [
    {
        value: '',
        label: 'Tanpa Batas (Bebas Putar Ulang)',
        description: 'Siswa dapat memutar audio berulang kali selama ujian',
        badge: '∞',
        badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
    },
    {
        value: '1',
        label: '1 Kali Putar (Standar TOEFL Ketat)',
        description: 'Audio hanya dapat diputar satu kali per siswa',
        badge: '1x',
        badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    },
    {
        value: '2',
        label: '2 Kali Putar (Standar Ujian Sekolah)',
        description: 'Siswa mendapat satu kali kesempatan memutar ulang',
        badge: '2x',
        badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    },
    {
        value: '3',
        label: '3 Kali Putar',
        description: 'Memberi ruang mendengar detail percakapan hingga 3 kali',
        badge: '3x',
        badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
    },
    {
        value: '5',
        label: '5 Kali Putar',
        description: 'Fleksibel untuk soal latihan atau rekaman berdurasi panjang',
        badge: '5x',
        badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    },
];

export function formatJenisSoalLabel(jenis) {
    switch (jenis) {
        case 'pilihan_ganda':
            return 'Pilihan Ganda';
        case 'pilihan_ganda_kompleks':
            return 'Pilihan Ganda Kompleks';
        case 'benar_salah':
            return 'Benar / Salah';
        case 'menjodohkan':
            return 'Mencocokkan';
        case 'esai':
        case 'essay':
            return 'Esai';
        default:
            return String(jenis || '-').replace(/_/g, ' ');
    }
}

export function getJenisSoalBadgeClass(jenis) {
    switch (jenis) {
        case 'pilihan_ganda':
            return 'bg-sky-50 text-sky-700 border-sky-200';
        case 'pilihan_ganda_kompleks':
            return 'bg-indigo-50 text-indigo-700 border-indigo-200';
        case 'benar_salah':
            return 'bg-teal-50 text-teal-700 border-teal-200';
        case 'menjodohkan':
            return 'bg-amber-50 text-amber-800 border-amber-200';
        case 'esai':
        case 'essay':
            return 'bg-purple-50 text-purple-700 border-purple-200';
        default:
            return 'bg-slate-100 text-slate-700 border-slate-200';
    }
}

export function parseMenjodohkanOpsi(rawOpsi) {
    let parsed = rawOpsi;
    if (typeof parsed === 'string') {
        try {
            parsed = JSON.parse(parsed);
        } catch {
            parsed = {};
        }
    }
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const kiri = Array.isArray(parsed.kiri) ? parsed.kiri.map((v) => String(v ?? '').trim()).filter(Boolean) : [];
        const kanan = Array.isArray(parsed.kanan) ? parsed.kanan.map((v) => String(v ?? '').trim()).filter(Boolean) : [];
        return { kiri, kanan };
    }
    return { kiri: [], kanan: [] };
}

export function parseMenjodohkanMap(rawValue) {
    if (!rawValue) return {};
    let parsed = rawValue;
    if (typeof parsed === 'string') {
        try {
            parsed = JSON.parse(parsed);
        } catch {
            return {};
        }
    }
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const result = {};
        Object.entries(parsed).forEach(([k, v]) => {
            const kTrim = String(k ?? '').trim();
            const vTrim = String(v ?? '').trim();
            if (kTrim) result[kTrim] = vTrim;
        });
        return result;
    }
    return {};
}

export function formatKunciOrJawaban(jenis, rawValue) {
    if (rawValue === null || rawValue === undefined || rawValue === '') return '-';

    if (jenis === 'menjodohkan') {
        const map = parseMenjodohkanMap(rawValue);
        const entries = Object.entries(map);
        if (entries.length === 0) return '-';
        return entries.map(([k, v]) => `${k} → ${v || '(kosong)'}`).join(' | ');
    }

    if (Array.isArray(rawValue)) {
        return rawValue.join(', ') || '-';
    }

    if (typeof rawValue === 'string') {
        const trimmed = rawValue.trim();
        if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
            try {
                const parsed = JSON.parse(trimmed);
                if (Array.isArray(parsed)) return parsed.join(', ') || '-';
                if (parsed && typeof parsed === 'object') {
                    const entries = Object.entries(parsed);
                    return entries.length > 0
                        ? entries.map(([k, v]) => `${k} → ${v || '(kosong)'}`).join(' | ')
                        : '-';
                }
            } catch {
                // fallback to plain string
            }
        }
        return trimmed || '-';
    }

    return String(rawValue);
}

export const MAX_OPTION_IMAGE_SIZE = 2 * 1024 * 1024; // 2 MB

export function validateOptionImageFile(file) {
    if (!file) return { valid: false, title: 'Berkas Tidak Ditemukan', message: 'Silakan pilih berkas gambar terlebih dahulu.' };
    if (file.size > MAX_OPTION_IMAGE_SIZE) {
        const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
        return {
            valid: false,
            title: 'Ukuran Gambar Terlalu Besar',
            message: `Berkas gambar "${file.name}" berukuran ${sizeMb} MB. Batas maksimal gambar opsi jawaban adalah 2 MB.`,
        };
    }
    const validExtensions = ['.jpg', '.jpeg', '.png', '.webp'];
    const ext = '.' + (file.name.split('.').pop() || '').toLowerCase();
    if (!validExtensions.includes(ext) && !String(file.type || '').startsWith('image/')) {
        return {
            valid: false,
            title: 'Format Gambar Tidak Didukung',
            message: `Format gambar "${file.name}" tidak didukung. Silakan gunakan format JPG, JPEG, PNG, atau WEBP.`,
        };
    }
    return { valid: true };
}

export function parseGambarOpsi(rawGambarOpsi) {
    if (!rawGambarOpsi) return {};
    if (typeof rawGambarOpsi === 'string') {
        try {
            const parsed = JSON.parse(rawGambarOpsi);
            return parsed && typeof parsed === 'object' ? parsed : {};
        } catch {
            return {};
        }
    }
    return typeof rawGambarOpsi === 'object' ? rawGambarOpsi : {};
}

export function getPgOptionImage(rawGambarOpsi, optionLabel) {
    if (!optionLabel) return null;
    const parsed = parseGambarOpsi(rawGambarOpsi);
    if (!parsed || Array.isArray(parsed)) return null;
    const val = parsed[optionLabel];
    return typeof val === 'string' && val.trim() !== '' ? val : null;
}

export function getMenjodohkanOptionImage(rawGambarOpsi, side, label) {
    if (!label || (side !== 'kiri' && side !== 'kanan')) return null;
    const parsed = parseGambarOpsi(rawGambarOpsi);
    const sideMap = parsed?.[side];
    if (!sideMap || typeof sideMap !== 'object') return null;
    const val = sideMap[label];
    return typeof val === 'string' && val.trim() !== '' ? val : null;
}

export function countGambarOpsi(rawGambarOpsi) {
    const parsed = parseGambarOpsi(rawGambarOpsi);
    if (!parsed || typeof parsed !== 'object') return 0;
    if (parsed.kiri || parsed.kanan) {
        const kCount = Object.values(parsed.kiri || {}).filter((v) => typeof v === 'string' && v.trim() !== '').length;
        const rCount = Object.values(parsed.kanan || {}).filter((v) => typeof v === 'string' && v.trim() !== '').length;
        return kCount + rCount;
    }
    return Object.values(parsed).filter((v) => typeof v === 'string' && v.trim() !== '').length;
}

export function hasAnyGambarOpsi(rawGambarOpsi) {
    return countGambarOpsi(rawGambarOpsi) > 0;
}

export function isAutoGeneratedPgOptionLabel(text) {
    return /^Opsi\s+[A-Z](?:\s*\(\d+\))?$/i.test(String(text ?? '').trim());
}

export function shouldHidePgOptionText(opsiText, hasOptionImage, acakOpsi = false) {
    return Boolean(acakOpsi && hasOptionImage && isAutoGeneratedPgOptionLabel(opsiText));
}

export function makeUniqueCanonicalLabel(baseLabel, usedSet) {
    let candidate = baseLabel;
    let counter = 2;
    while (usedSet.has(candidate)) {
        candidate = `${baseLabel} (${counter})`;
        counter += 1;
    }
    usedSet.add(candidate);
    return candidate;
}

export function hydratePgGambarOpsiState(opsiList, rawGambarOpsi) {
    const parsed = parseGambarOpsi(rawGambarOpsi);
    return (opsiList || []).map((label) => {
        const src = getPgOptionImage(parsed, label);
        return src
            ? { file: null, url: src, keepKey: label }
            : { file: null, url: null, keepKey: null };
    });
}

export function hydrateMenjodohkanFormState(opsiJawaban, kunciJawaban, rawGambarOpsi) {
    const { kiri, kanan } = parseMenjodohkanOpsi(opsiJawaban);
    const kunciMap = parseMenjodohkanMap(kunciJawaban);
    const gambar = parseGambarOpsi(rawGambarOpsi);
    const keys = kiri.length > 0 ? kiri : Object.keys(kunciMap);

    let pairs = [
        { kiri: '', kanan: '', kiri_gambar: null, kanan_gambar: null },
        { kiri: '', kanan: '', kiri_gambar: null, kanan_gambar: null },
        { kiri: '', kanan: '', kiri_gambar: null, kanan_gambar: null },
    ];

    if (keys.length > 0) {
        pairs = keys.map((k) => {
            const rightLabel = kunciMap[k] || '';
            const kiriSrc = getMenjodohkanOptionImage(gambar, 'kiri', k);
            const kananSrc = getMenjodohkanOptionImage(gambar, 'kanan', rightLabel);
            return {
                kiri: k,
                kanan: rightLabel,
                kiri_gambar: kiriSrc ? { file: null, url: kiriSrc, keepKey: k } : null,
                kanan_gambar: kananSrc ? { file: null, url: kananSrc, keepKey: rightLabel } : null,
            };
        });
    }

    const usedRight = new Set(pairs.map((p) => p.kanan).filter(Boolean));
    const distractors = kanan
        .filter((r) => !usedRight.has(r))
        .map((r) => {
            const src = getMenjodohkanOptionImage(gambar, 'kanan', r);
            return {
                teks: r,
                gambar: src ? { file: null, url: src, keepKey: r } : null,
            };
        });

    return { pairs, distractors };
}

/**
 * Menyiapkan daftar opsi bersih + metadata gambar opsi untuk Pilihan Ganda / PG Kompleks.
 */
export function preparePgSubmission(opsiList = [], gambarOpsiList = []) {
    const cleanOptions = [];
    const imageMeta = [];
    const usedLabels = new Set();

    opsiList.forEach((rawText, idx) => {
        const trimmed = String(rawText ?? '').trim();
        const img = gambarOpsiList[idx] || null;
        const hasImg = Boolean(img && (img.file instanceof File || img.url));

        if (!trimmed && !hasImg) {
            return;
        }

        const finalLabel = trimmed
            ? makeUniqueCanonicalLabel(trimmed, usedLabels)
            : makeUniqueCanonicalLabel(`Opsi ${String.fromCharCode(65 + idx)}`, usedLabels);

        cleanOptions.push(finalLabel);
        imageMeta.push(hasImg ? img : null);
    });

    return { cleanOptions, imageMeta };
}

/**
 * Menyiapkan payload opsi_jawaban, kunci_jawaban, dan metadata gambar untuk Soal Mencocokkan.
 */
export function prepareMenjodohkanSubmission(pairs = [], distractors = []) {
    const usedKiri = new Set();
    const usedKanan = new Set();

    const normalizedPairs = (pairs || []).map((p, idx) => {
        const rawKiri = String(p?.kiri || '').trim();
        const rawKanan = String(p?.kanan || '').trim();
        const kiriImg = p?.kiri_gambar && (p.kiri_gambar.file instanceof File || p.kiri_gambar.url) ? p.kiri_gambar : null;
        const kananImg = p?.kanan_gambar && (p.kanan_gambar.file instanceof File || p.kanan_gambar.url) ? p.kanan_gambar : null;
        const hasKiri = Boolean(rawKiri || kiriImg);
        const hasKanan = Boolean(rawKanan || kananImg);

        return {
            idx,
            rawKiri,
            rawKanan,
            kiriImg,
            kananImg,
            hasKiri,
            hasKanan,
        };
    });

    if (normalizedPairs.some((p) => (p.hasKiri && !p.hasKanan) || (!p.hasKiri && p.hasKanan))) {
        return { error: 'Lengkapi kedua sisi (kiri & kanan, teks atau gambar) pada setiap pasangan yang diisi.' };
    }

    const filledPairs = normalizedPairs.filter((p) => p.hasKiri && p.hasKanan);
    if (filledPairs.length < 2) {
        return { error: 'Minimal 2 pasangan pernyataan kiri & kanan diperlukan untuk soal mencocokkan.' };
    }

    const kiriList = [];
    const kiriImageMeta = [];
    const kananList = [];
    const kananImageMap = new Map();
    const kunciMap = {};

    for (const p of filledPairs) {
        const kiriLabel = p.rawKiri || makeUniqueCanonicalLabel(`Item Kiri ${p.idx + 1}`, usedKiri);
        if (p.rawKiri) {
            if (usedKiri.has(kiriLabel)) {
                return { error: 'Pernyataan sisi kiri pada soal mencocokkan tidak boleh duplikat.' };
            }
            usedKiri.add(kiriLabel);
        }

        const kananLabel = p.rawKanan || makeUniqueCanonicalLabel(`Pilihan Kanan ${p.idx + 1}`, usedKanan);
        if (!usedKanan.has(kananLabel)) {
            usedKanan.add(kananLabel);
            kananList.push(kananLabel);
        }
        if (p.kananImg && !kananImageMap.has(kananLabel)) {
            kananImageMap.set(kananLabel, p.kananImg);
        }

        kiriList.push(kiriLabel);
        kiriImageMeta.push(p.kiriImg);
        kunciMap[kiriLabel] = kananLabel;
    }

    (distractors || []).forEach((d, idx) => {
        const rawText = typeof d === 'string' ? d.trim() : String(d?.teks || '').trim();
        const img = typeof d === 'object' && d?.gambar && (d.gambar.file instanceof File || d.gambar.url) ? d.gambar : null;
        if (!rawText && !img) return;

        const label = rawText || makeUniqueCanonicalLabel(`Pengecoh ${idx + 1}`, usedKanan);
        if (!usedKanan.has(label)) {
            usedKanan.add(label);
            kananList.push(label);
        }
        if (img && !kananImageMap.has(label)) {
            kananImageMap.set(label, img);
        }
    });

    const kananImageMeta = kananList.map((label) => kananImageMap.get(label) || null);

    return {
        error: null,
        kiriList,
        kananList,
        kunciMap,
        kiriImageMeta,
        kananImageMeta,
    };
}

export function appendOptionImagesToFormData(formData, jenisSoal, { imageMeta = [], kiriImageMeta = [], kananImageMeta = [] } = {}) {
    if (jenisSoal === 'pilihan_ganda' || jenisSoal === 'pilihan_ganda_kompleks') {
        formData.append('gambar_opsi_synced', '1');
        imageMeta.forEach((img, idx) => {
            if (!img) return;
            if (img.file instanceof File) {
                formData.append(`gambar_opsi_files[${idx}]`, img.file);
            } else if (img.keepKey) {
                formData.append(`gambar_opsi_keep[${idx}]`, img.keepKey);
            }
        });
    } else if (jenisSoal === 'menjodohkan') {
        formData.append('gambar_opsi_synced', '1');
        kiriImageMeta.forEach((img, idx) => {
            if (!img) return;
            if (img.file instanceof File) {
                formData.append(`gambar_opsi_kiri_files[${idx}]`, img.file);
            } else if (img.keepKey) {
                formData.append(`gambar_opsi_kiri_keep[${idx}]`, img.keepKey);
            }
        });
        kananImageMeta.forEach((img, idx) => {
            if (!img) return;
            if (img.file instanceof File) {
                formData.append(`gambar_opsi_kanan_files[${idx}]`, img.file);
            } else if (img.keepKey) {
                formData.append(`gambar_opsi_kanan_keep[${idx}]`, img.keepKey);
            }
        });
    }
}

/**
 * Mengklasifikasikan status satu butir jawaban secara konsisten:
 * - 'menunggu': soal esai mode Koreksi Manual Guru yang belum dinilai/divalidasi
 * - 'benar': skor_diperoleh >= bobot_nilai (skor penuh)
 * - 'sebagian': 0 < skor_diperoleh < bobot_nilai (skor parsial pada Mencocokkan, PGK, Esai)
 * - 'salah': skor_diperoleh <= 0
 */
export function classifySoalStatus(item) {
    if (item?.menunggu_koreksi_manual) {
        return 'menunggu';
    }

    const skor = Number(item?.skor_diperoleh ?? 0);
    const bobot = Number(item?.bobot_nilai ?? 0);
    const eps = 0.005;

    if (bobot > 0) {
        if (skor >= bobot - eps) return 'benar';
        if (skor > eps) return 'sebagian';
        return 'salah';
    }

    return item?.is_correct ? 'benar' : 'salah';
}

/**
 * Menghitung ringkasan jumlah soal Benar, Sebagian Benar, Menunggu Koreksi, dan Salah dari daftar detail hasil.
 */
export function summarizeSoalStatuses(items) {
    const counts = { benar: 0, sebagian: 0, salah: 0, menunggu: 0, total: 0 };
    if (!Array.isArray(items)) return counts;

    for (const item of items) {
        const status = classifySoalStatus(item);
        counts[status] = (counts[status] || 0) + 1;
        counts.total += 1;
    }

    return counts;
}
