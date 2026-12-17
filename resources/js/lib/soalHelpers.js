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
