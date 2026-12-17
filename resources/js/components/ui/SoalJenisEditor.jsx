import React from 'react';
import { parseMenjodohkanOpsi, parseMenjodohkanMap } from '../../lib/soalHelpers';

export function MenjodohkanReviewList({ opsiJawaban, jawabanSiswa, kunciJawaban, showKunci = true }) {
    const { kiri } = parseMenjodohkanOpsi(opsiJawaban);
    const jawabMap = parseMenjodohkanMap(jawabanSiswa);
    const kunciMap = parseMenjodohkanMap(kunciJawaban);
    const rows = kiri.length > 0 ? kiri : Object.keys(kunciMap);

    if (rows.length === 0) {
        return <p className="text-xs italic text-slate-400">Data pasangan tidak tersedia.</p>;
    }

    return (
        <div className="space-y-2 mt-2">
            {rows.map((leftItem, idx) => {
                const chosen = jawabMap[leftItem] || '';
                const expected = kunciMap[leftItem] || '';
                const isPairRight = Boolean(chosen) && Boolean(expected) && chosen === expected;

                return (
                    <div
                        key={idx}
                        className={`rounded-xl border px-3.5 py-2.5 text-xs sm:text-sm transition ${
                            isPairRight
                                ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
                                : 'border-rose-200 bg-rose-50/60 text-rose-900'
                        }`}
                    >
                        <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] gap-1.5 sm:gap-3 sm:items-center">
                            <div className="font-semibold text-slate-800 break-words">
                                <span className="mr-1.5 inline-flex h-5 w-5 items-center justify-center rounded-md bg-white/80 text-[11px] font-bold text-slate-500 border border-slate-200">
                                    {idx + 1}
                                </span>
                                {leftItem}
                            </div>
                            <span className="hidden sm:inline text-slate-400 font-bold">→</span>
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className={`font-medium break-words ${isPairRight ? 'text-emerald-800' : 'text-rose-700'}`}>
                                    <span className="sm:hidden text-slate-400 mr-1">→</span>
                                    {chosen || <em className="text-slate-400 font-normal">Tidak dijawab</em>}
                                </span>
                                <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                    isPairRight ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'
                                }`}>
                                    {isPairRight ? '✓ Tepat' : '✗ Salah'}
                                </span>
                            </div>
                        </div>
                        {!isPairRight && showKunci && expected && (
                            <div className="mt-1.5 pt-1.5 border-t border-rose-200/60 text-[11px] text-emerald-700 font-medium">
                                Kunci seharusnya: <strong className="text-emerald-800">{expected}</strong>
                            </div>
                        )}
                    </div>
                );
            })}
        </div>
    );
}

export function BenarSalahEditor({ value, onChange }) {
    const selected = value === 'Benar' || value === 'Salah' ? value : '';

    return (
        <div className="space-y-2.5">
            <p className="text-xs font-normal text-slate-500">
                Model tunggal (1 soal = 1 pernyataan). Pilih apakah pernyataan pada isi soal bernilai <strong>Benar</strong> atau <strong>Salah</strong>.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                    type="button"
                    onClick={() => onChange('Benar')}
                    aria-pressed={selected === 'Benar'}
                    className={`flex items-center justify-between rounded-2xl border-2 px-4 py-3.5 text-left transition-all cursor-pointer ${
                        selected === 'Benar'
                            ? 'border-emerald-500 bg-emerald-50 text-emerald-900 shadow-sm ring-2 ring-emerald-500/20'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-emerald-300 hover:bg-emerald-50/40'
                    }`}
                >
                    <div className="flex items-center gap-3">
                        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-base font-bold ${
                            selected === 'Benar' ? 'bg-emerald-600 text-white' : 'bg-emerald-100 text-emerald-700'
                        }`}>
                            ✓
                        </span>
                        <div>
                            <span className="block text-sm font-bold">Benar</span>
                            <span className="block text-[11px] font-normal text-slate-500">Pernyataan sesuai / tepat</span>
                        </div>
                    </div>
                    <span className={`h-5 w-5 rounded-full border-2 flex items-center justify-center ${
                        selected === 'Benar' ? 'border-emerald-600 bg-emerald-600' : 'border-slate-300'
                    }`}>
                        {selected === 'Benar' && <span className="h-2 w-2 rounded-full bg-white" />}
                    </span>
                </button>

                <button
                    type="button"
                    onClick={() => onChange('Salah')}
                    aria-pressed={selected === 'Salah'}
                    className={`flex items-center justify-between rounded-2xl border-2 px-4 py-3.5 text-left transition-all cursor-pointer ${
                        selected === 'Salah'
                            ? 'border-rose-500 bg-rose-50 text-rose-900 shadow-sm ring-2 ring-rose-500/20'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-rose-300 hover:bg-rose-50/40'
                    }`}
                >
                    <div className="flex items-center gap-3">
                        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-base font-bold ${
                            selected === 'Salah' ? 'bg-rose-600 text-white' : 'bg-rose-100 text-rose-700'
                        }`}>
                            ✗
                        </span>
                        <div>
                            <span className="block text-sm font-bold">Salah</span>
                            <span className="block text-[11px] font-normal text-slate-500">Pernyataan keliru / tidak sesuai</span>
                        </div>
                    </div>
                    <span className={`h-5 w-5 rounded-full border-2 flex items-center justify-center ${
                        selected === 'Salah' ? 'border-rose-600 bg-rose-600' : 'border-slate-300'
                    }`}>
                        {selected === 'Salah' && <span className="h-2 w-2 rounded-full bg-white" />}
                    </span>
                </button>
            </div>
        </div>
    );
}

export function MenjodohkanEditor({
    pairs = [],
    distractors = [],
    onChangePairs,
    onChangeDistractors,
}) {
    const safePairs = pairs.length >= 2
        ? pairs
        : [
            ...(pairs || []),
            ...Array.from({ length: Math.max(0, 2 - (pairs?.length || 0)) }, () => ({ kiri: '', kanan: '' })),
        ];

    const updatePair = (idx, field, val) => {
        const next = safePairs.map((item, i) => (i === idx ? { ...item, [field]: val } : item));
        onChangePairs(next);
    };

    const removePair = (idx) => {
        if (safePairs.length <= 2) return;
        const next = safePairs.filter((_, i) => i !== idx);
        onChangePairs(next);
    };

    const addPair = () => {
        onChangePairs([...safePairs, { kiri: '', kanan: '' }]);
    };

    const updateDistractor = (idx, val) => {
        const next = (distractors || []).map((item, i) => (i === idx ? val : item));
        onChangeDistractors(next);
    };

    const removeDistractor = (idx) => {
        onChangeDistractors((distractors || []).filter((_, i) => i !== idx));
    };

    const addDistractor = () => {
        onChangeDistractors([...(distractors || []), '']);
    };

    return (
        <div className="space-y-4">
            <div className="rounded-2xl border border-amber-200/80 bg-amber-50/50 p-3.5 sm:p-4 text-xs text-amber-900 space-y-1">
                <p className="font-bold flex items-center gap-1.5">
                    <span>🔗</span>
                    <span>Daftar Pasangan Soal Mencocokkan (Minimal 2 Pasangan)</span>
                </p>
                <p className="text-amber-800/90 leading-relaxed">
                    Tulis pernyataan di sisi kiri beserta pasangan benarnya di sisi kanan. Saat ujian berlangsung, <strong>urutan sisi kanan otomatis diacak</strong> oleh sistem, dan penilaian menggunakan <strong>skor parsial/proporsional</strong> (tiap pasangan benar dihitung).
                </p>
            </div>

            <div className="space-y-3">
                {safePairs.map((pair, idx) => (
                    <div
                        key={idx}
                        className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3 sm:p-4 space-y-2.5"
                    >
                        <div className="flex items-center justify-between">
                            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700">
                                <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-primary/10 text-primary font-bold">
                                    {idx + 1}
                                </span>
                                Pasangan {idx + 1}
                            </span>
                            {safePairs.length > 2 && (
                                <button
                                    type="button"
                                    onClick={() => removePair(idx)}
                                    className="rounded-lg px-2 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50 transition"
                                >
                                    Hapus
                                </button>
                            )}
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] gap-2.5 md:items-center">
                            <div className="min-w-0">
                                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                                    Pernyataan Kiri
                                </label>
                                <input
                                    type="text"
                                    value={pair.kiri}
                                    onChange={(e) => updatePair(idx, 'kiri', e.target.value)}
                                    placeholder={`Contoh: Item kiri ${idx + 1}`}
                                    className="w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15"
                                />
                            </div>

                            <div className="flex items-center justify-center text-xs font-bold text-slate-400 md:pt-5">
                                <span className="hidden md:inline-flex h-8 w-8 items-center justify-center rounded-full bg-white border border-slate-200 text-slate-500">→</span>
                                <span className="md:hidden inline-flex items-center gap-1 rounded-full bg-white border border-slate-200 px-2.5 py-0.5 text-[11px] text-slate-500">↓ Dipasangkan dengan</span>
                            </div>

                            <div className="min-w-0">
                                <label className="block text-[11px] font-semibold uppercase tracking-wider text-emerald-700 mb-1">
                                    Pasangan Benar (Kanan)
                                </label>
                                <input
                                    type="text"
                                    value={pair.kanan}
                                    onChange={(e) => updatePair(idx, 'kanan', e.target.value)}
                                    placeholder={`Contoh: Jawaban kanan ${idx + 1}`}
                                    className="w-full min-w-0 rounded-xl border border-emerald-300 bg-white px-3.5 py-2.5 text-sm outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/15"
                                />
                            </div>
                        </div>
                    </div>
                ))}

                <div className="flex flex-wrap items-center gap-3 pt-1">
                    <button
                        type="button"
                        onClick={addPair}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-primary/30 bg-primary/5 px-4 py-2 text-xs sm:text-sm font-semibold text-primary hover:bg-primary/10 transition"
                    >
                        + Tambah Pasangan
                    </button>
                    <button
                        type="button"
                        onClick={addDistractor}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs sm:text-sm font-semibold text-slate-600 hover:bg-slate-50 transition"
                    >
                        + Tambah Pengecoh Kanan (Opsional)
                    </button>
                </div>
            </div>

            {Array.isArray(distractors) && distractors.length > 0 && (
                <div className="rounded-2xl border border-slate-200 bg-slate-50/50 p-3.5 sm:p-4 space-y-2.5">
                    <div>
                        <p className="text-xs font-bold text-slate-700">Pilihan Pengecoh Sisi Kanan (Opsional)</p>
                        <p className="text-[11px] text-slate-500">Pilihan tambahan di sisi kanan yang tidak memiliki pasangan benar untuk mencegah siswa menebak sisa terakhir.</p>
                    </div>
                    <div className="space-y-2">
                        {distractors.map((dist, idx) => (
                            <div key={idx} className="flex items-center gap-2">
                                <input
                                    type="text"
                                    value={dist}
                                    onChange={(e) => updateDistractor(idx, e.target.value)}
                                    placeholder={`Teks pengecoh ${idx + 1}`}
                                    className="flex-1 min-w-0 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm outline-none transition focus:border-slate-900"
                                />
                                <button
                                    type="button"
                                    onClick={() => removeDistractor(idx)}
                                    className="shrink-0 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-100 transition"
                                >
                                    Hapus
                                </button>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}
