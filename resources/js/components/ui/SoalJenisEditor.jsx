import React, { useRef } from 'react';
import {
    parseMenjodohkanOpsi,
    parseMenjodohkanMap,
    validateOptionImageFile,
    getMenjodohkanOptionImage,
} from '../../lib/soalHelpers';
import { getMediaUrl } from '../../lib/api';
import MathText from './MathText';

function OptionImagePicker({
    image,
    onChange,
    onPreview,
    onWarning,
    caption = 'Gambar Opsi',
    ariaLabel = 'Unggah gambar opsi',
    compact = false,
}) {
    const inputRef = useRef(null);
    const previewUrl = image?.url ? getMediaUrl(image.url) : null;

    const handleFileSelect = (event) => {
        const file = event.target.files?.[0];
        if (!file) return;

        const check = validateOptionImageFile(file);
        if (!check.valid) {
            if (inputRef.current) inputRef.current.value = '';
            if (onWarning) {
                onWarning(check.title, check.message, 'error');
            } else {
                alert(check.message);
            }
            return;
        }

        const nextUrl = URL.createObjectURL(file);
        if (inputRef.current) inputRef.current.value = '';
        onChange({ file, url: nextUrl, keepKey: null });
    };

    const handleRemove = (event) => {
        event.stopPropagation();
        if (inputRef.current) inputRef.current.value = '';
        onChange(null);
    };

    return (
        <div className="space-y-2">
            <input
                ref={inputRef}
                type="file"
                accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                aria-label={ariaLabel}
                onChange={handleFileSelect}
                className="hidden"
            />

            {previewUrl ? (
                <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-slate-200/90 bg-white p-2 shadow-2xs">
                    <div className="relative shrink-0">
                        <img
                            src={previewUrl}
                            alt={caption}
                            onClick={() => onPreview?.(previewUrl, caption)}
                            title="Klik untuk memperbesar gambar"
                            className={`${compact ? 'h-16 w-20 sm:h-20 sm:w-24' : 'h-20 w-28 sm:h-24 sm:w-32'} cursor-zoom-in rounded-lg border border-slate-100 bg-slate-50 object-contain p-0.5 transition hover:opacity-90`}
                        />
                        <button
                            type="button"
                            onClick={handleRemove}
                            aria-label={`Hapus ${caption}`}
                            title="Hapus gambar opsi"
                            className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-rose-500 text-[11px] font-bold text-white shadow-sm transition hover:bg-rose-600"
                        >
                            ×
                        </button>
                    </div>
                    <div className="min-w-0 flex-1 space-y-1.5">
                        <p className="truncate text-[11px] font-medium text-slate-600">
                            {image?.file?.name || 'Gambar tersimpan'}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5">
                            <button
                                type="button"
                                onClick={() => onPreview?.(previewUrl, caption)}
                                className="inline-flex items-center gap-1 rounded-lg border border-primary/25 bg-primary/5 px-2 py-1 text-[11px] font-semibold text-primary transition hover:bg-primary/10"
                            >
                                🔍 Perbesar
                            </button>
                            <button
                                type="button"
                                onClick={() => inputRef.current?.click()}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-600 transition hover:bg-slate-100"
                            >
                                🔄 Ganti
                            </button>
                        </div>
                    </div>
                </div>
            ) : (
                <button
                    type="button"
                    onClick={() => inputRef.current?.click()}
                    className="inline-flex w-full sm:w-auto items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:border-primary/50 hover:bg-primary/[0.03] hover:text-primary"
                >
                    <svg className="h-3.5 w-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                    </svg>
                    <span>Tambah Gambar</span>
                </button>
            )}
        </div>
    );
}

export function PilihanGandaOpsiEditor({
    jenisSoal = 'pilihan_ganda',
    opsiJawaban = [],
    gambarOpsi = [],
    kunciJawaban = '',
    kunciKompleks = [],
    onChangeOpsi,
    onChangeGambarOpsi,
    onChangeKunci,
    onChangeKunciKompleks,
    onPreviewImage,
    onWarning,
}) {
    const isKompleks = jenisSoal === 'pilihan_ganda_kompleks';

    const handleTextChange = (idx, nextText) => {
        const oldText = opsiJawaban[idx];
        const nextOpsi = [...opsiJawaban];
        nextOpsi[idx] = nextText;
        onChangeOpsi(nextOpsi);

        // Sinkronkan kunci jawaban jika opsi yang diubah sedang terpilih sebagai kunci
        if (!isKompleks && oldText && kunciJawaban === oldText && onChangeKunci) {
            onChangeKunci(nextText);
        }
        if (isKompleks && oldText && Array.isArray(kunciKompleks) && kunciKompleks.includes(oldText) && onChangeKunciKompleks) {
            onChangeKunciKompleks(
                kunciKompleks.map((item) => (item === oldText ? nextText : item)).filter(Boolean)
            );
        }
    };

    const handleImageChange = (idx, nextImg) => {
        const nextImages = [...(gambarOpsi || [])];
        while (nextImages.length < opsiJawaban.length) nextImages.push(null);
        nextImages[idx] = nextImg;
        onChangeGambarOpsi(nextImages);

        // Jika gambar diunggah pada opsi yang masih kosong teksnya, isi label otomatis agar kunci jawaban langsung bisa dipilih
        if (nextImg && !String(opsiJawaban[idx] || '').trim()) {
            const autoLabel = `Opsi ${String.fromCharCode(65 + idx)}`;
            const nextOpsi = [...opsiJawaban];
            nextOpsi[idx] = autoLabel;
            onChangeOpsi(nextOpsi);
        }
    };

    const handleRemoveOption = (idx) => {
        if (opsiJawaban.length <= 2) return;
        const removedText = opsiJawaban[idx];
        const nextOpsi = opsiJawaban.filter((_, i) => i !== idx);
        const nextImages = (gambarOpsi || []).filter((_, i) => i !== idx);
        onChangeOpsi(nextOpsi);
        onChangeGambarOpsi(nextImages);

        if (!isKompleks && removedText && kunciJawaban === removedText && onChangeKunci) {
            onChangeKunci('');
        }
        if (isKompleks && removedText && Array.isArray(kunciKompleks) && kunciKompleks.includes(removedText) && onChangeKunciKompleks) {
            onChangeKunciKompleks(kunciKompleks.filter((item) => item !== removedText));
        }
    };

    const handleAddOption = () => {
        onChangeOpsi([...opsiJawaban, '']);
        const nextImages = [...(gambarOpsi || [])];
        while (nextImages.length < opsiJawaban.length) nextImages.push(null);
        nextImages.push(null);
        onChangeGambarOpsi(nextImages);
    };

    const handleToggleKey = (idx) => {
        const letter = String.fromCharCode(65 + idx);
        let value = String(opsiJawaban[idx] || '').trim();
        const hasImg = Boolean(gambarOpsi?.[idx]?.url || gambarOpsi?.[idx]?.file);

        if (!value) {
            if (!hasImg) return;
            value = `Opsi ${letter}`;
            const nextOpsi = [...opsiJawaban];
            nextOpsi[idx] = value;
            onChangeOpsi(nextOpsi);
        }

        if (isKompleks) {
            const nextSet = new Set(kunciKompleks || []);
            if (nextSet.has(value)) nextSet.delete(value);
            else nextSet.add(value);
            onChangeKunciKompleks?.(Array.from(nextSet));
        } else {
            onChangeKunci?.(value);
        }
    };

    return (
        <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-sky-200/80 bg-sky-50/50 px-3.5 py-2.5 text-xs text-sky-900">
                <p className="leading-relaxed">
                    <strong>Opsi Jawaban ({isKompleks ? 'Pilihan Ganda Kompleks' : 'Pilihan Ganda'}):</strong> Anda dapat mengisi teks, mengunggah gambar pendukung (JPG/PNG/WEBP, maks. 2 MB), atau keduanya. Klik tombol <strong>Jadikan Kunci</strong> untuk menandai jawaban benar dengan cepat.
                </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                {opsiJawaban.map((opsi, idx) => {
                    const letter = String.fromCharCode(65 + idx);
                    const img = gambarOpsi?.[idx] || null;
                    const trimmed = String(opsi || '').trim();
                    const hasContent = Boolean(trimmed || img?.url || img?.file);
                    const isKeySelected = isKompleks
                        ? Boolean(trimmed && Array.isArray(kunciKompleks) && kunciKompleks.includes(trimmed))
                        : Boolean(trimmed && kunciJawaban === trimmed);

                    return (
                        <div
                            key={idx}
                            className={`flex min-w-0 flex-col gap-2.5 rounded-2xl border p-3 sm:p-3.5 transition ${
                                isKeySelected
                                    ? isKompleks
                                        ? 'border-indigo-300 bg-indigo-50/40 ring-1 ring-indigo-200'
                                        : 'border-emerald-300 bg-emerald-50/40 ring-1 ring-emerald-200'
                                    : 'border-slate-200 bg-slate-50/60'
                            }`}
                        >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                    <span
                                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold ${
                                            isKeySelected
                                                ? isKompleks
                                                    ? 'bg-indigo-600 text-white'
                                                    : 'bg-emerald-600 text-white'
                                                : 'bg-white border border-slate-200 text-slate-700'
                                        }`}
                                    >
                                        {letter}
                                    </span>
                                    <span className="text-xs sm:text-sm font-semibold text-slate-800">
                                        Opsi {letter}
                                    </span>
                                </div>

                                <div className="flex items-center gap-1.5">
                                    <button
                                        type="button"
                                        disabled={!hasContent}
                                        onClick={() => handleToggleKey(idx)}
                                        className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition disabled:opacity-40 disabled:cursor-not-allowed ${
                                            isKeySelected
                                                ? isKompleks
                                                    ? 'bg-indigo-600 text-white shadow-2xs'
                                                    : 'bg-emerald-600 text-white shadow-2xs'
                                                : 'border border-slate-200 bg-white text-slate-600 hover:border-emerald-300 hover:text-emerald-700'
                                        }`}
                                    >
                                        {isKeySelected ? '✓ Kunci Benar' : 'Jadikan Kunci'}
                                    </button>

                                    {opsiJawaban.length > 2 && (
                                        <button
                                            type="button"
                                            onClick={() => handleRemoveOption(idx)}
                                            className="rounded-lg px-2 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50 transition"
                                        >
                                            Hapus
                                        </button>
                                    )}
                                </div>
                            </div>

                            <input
                                aria-label={`Opsi ${letter}`}
                                value={opsi}
                                onChange={(event) => handleTextChange(idx, event.target.value)}
                                placeholder={`Tulis teks opsi ${letter} (opsional jika memakai gambar)...`}
                                className="w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-normal text-slate-800 outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15"
                            />

                            <OptionImagePicker
                                image={img}
                                onChange={(nextImg) => handleImageChange(idx, nextImg)}
                                onPreview={onPreviewImage}
                                onWarning={onWarning}
                                caption={`Gambar Opsi ${letter}`}
                                ariaLabel={`Unggah gambar Opsi ${letter}`}
                                compact
                            />
                        </div>
                    );
                })}
            </div>

            <button
                type="button"
                onClick={handleAddOption}
                className="inline-flex items-center gap-1.5 rounded-xl border border-primary/30 bg-primary/5 px-4 py-2 text-xs sm:text-sm font-semibold text-primary hover:bg-primary/10 transition"
            >
                + Tambah Opsi Jawaban
            </button>
        </div>
    );
}

export function MenjodohkanReviewList({
    opsiJawaban,
    jawabanSiswa,
    kunciJawaban,
    gambarOpsi = null,
    onZoomImage = null,
    showKunci = true,
}) {
    const { kiri } = parseMenjodohkanOpsi(opsiJawaban);
    const jawabMap = parseMenjodohkanMap(jawabanSiswa);
    const kunciMap = parseMenjodohkanMap(kunciJawaban);
    const rows = kiri.length > 0 ? kiri : Object.keys(kunciMap);

    if (rows.length === 0) {
        return <p className="text-xs italic text-slate-400">Data pasangan tidak tersedia.</p>;
    }

    const renderMiniImage = (rawSrc, label) => {
        const src = rawSrc ? getMediaUrl(rawSrc) : null;
        if (!src) return null;
        return (
            <div className="mt-1.5 inline-flex items-center gap-1.5">
                <img
                    src={src}
                    alt={label}
                    onClick={() => onZoomImage?.(src, label)}
                    title="Klik untuk memperbesar gambar"
                    className={`h-16 w-20 sm:h-20 sm:w-24 rounded-lg border border-slate-200 bg-white object-contain p-0.5 shadow-2xs ${
                        onZoomImage ? 'cursor-zoom-in hover:opacity-90 transition' : ''
                    }`}
                />
                {onZoomImage && (
                    <button
                        type="button"
                        onClick={() => onZoomImage(src, label)}
                        className="rounded-lg border border-primary/25 bg-white px-2 py-1 text-[10px] font-semibold text-primary hover:bg-primary/5"
                    >
                        🔍 Perbesar
                    </button>
                )}
            </div>
        );
    };

    return (
        <div className="space-y-2 mt-2">
            {rows.map((leftItem, idx) => {
                const chosen = jawabMap[leftItem] || '';
                const expected = kunciMap[leftItem] || '';
                const isPairRight = Boolean(chosen) && Boolean(expected) && chosen === expected;
                const leftImg = getMenjodohkanOptionImage(gambarOpsi, 'kiri', leftItem);
                const chosenImg = chosen ? getMenjodohkanOptionImage(gambarOpsi, 'kanan', chosen) : null;
                const expectedImg = expected ? getMenjodohkanOptionImage(gambarOpsi, 'kanan', expected) : null;

                return (
                    <div
                        key={idx}
                        className={`rounded-xl border px-3.5 py-2.5 text-xs sm:text-sm transition ${
                            isPairRight
                                ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
                                : 'border-rose-200 bg-rose-50/60 text-rose-900'
                        }`}
                    >
                        <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] gap-2 sm:gap-3 sm:items-center">
                            <div className="min-w-0">
                                <div className="font-semibold text-slate-800 break-words">
                                    <span className="mr-1.5 inline-flex h-5 w-5 items-center justify-center rounded-md bg-white/80 text-[11px] font-bold text-slate-500 border border-slate-200">
                                        {idx + 1}
                                    </span>
                                    <MathText text={leftItem} />
                                </div>
                                {renderMiniImage(leftImg, `Pernyataan ${idx + 1}: ${leftItem}`)}
                            </div>
                            <span className="hidden sm:inline text-slate-400 font-bold">→</span>
                            <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className={`font-medium break-words ${isPairRight ? 'text-emerald-800' : 'text-rose-700'}`}>
                                        <span className="sm:hidden text-slate-400 mr-1">→</span>
                                        {chosen ? <MathText text={chosen} /> : <em className="text-slate-400 font-normal">Tidak dijawab</em>}
                                    </span>
                                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                        isPairRight ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'
                                    }`}>
                                        {isPairRight ? '✓ Tepat' : '✗ Salah'}
                                    </span>
                                </div>
                                {renderMiniImage(chosenImg, `Jawaban Anda: ${chosen}`)}
                            </div>
                        </div>
                        {!isPairRight && showKunci && expected && (
                            <div className="mt-2 pt-2 border-t border-rose-200/60 text-[11px] text-emerald-700 font-medium">
                                <div>
                                    Kunci seharusnya: <strong className="text-emerald-800"><MathText text={expected} /></strong>
                                </div>
                                {renderMiniImage(expectedImg, `Kunci Seharusnya: ${expected}`)}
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
    onPreviewImage,
    onWarning,
}) {
    const safePairs = pairs.length >= 2
        ? pairs
        : [
            ...(pairs || []),
            ...Array.from({ length: Math.max(0, 2 - (pairs?.length || 0)) }, () => ({
                kiri: '',
                kanan: '',
                kiri_gambar: null,
                kanan_gambar: null,
            })),
        ];

    const updatePair = (idx, field, val) => {
        const next = safePairs.map((item, i) => (i === idx ? { ...item, [field]: val } : item));
        onChangePairs(next);
    };

    const updatePairImage = (idx, side, nextImg) => {
        const imgField = side === 'kiri' ? 'kiri_gambar' : 'kanan_gambar';
        const textField = side === 'kiri' ? 'kiri' : 'kanan';
        const next = safePairs.map((item, i) => {
            if (i !== idx) return item;
            const autoText = nextImg && !String(item[textField] || '').trim()
                ? (side === 'kiri' ? `Item Kiri ${idx + 1}` : `Pilihan Kanan ${idx + 1}`)
                : item[textField];
            return { ...item, [textField]: autoText, [imgField]: nextImg };
        });
        onChangePairs(next);
    };

    const removePair = (idx) => {
        if (safePairs.length <= 2) return;
        const next = safePairs.filter((_, i) => i !== idx);
        onChangePairs(next);
    };

    const addPair = () => {
        onChangePairs([...safePairs, { kiri: '', kanan: '', kiri_gambar: null, kanan_gambar: null }]);
    };

    const normalizeDistractor = (dist) =>
        typeof dist === 'string'
            ? { teks: dist, gambar: null }
            : { teks: dist?.teks || '', gambar: dist?.gambar || null };

    const updateDistractorText = (idx, val) => {
        const next = (distractors || []).map((item, i) => {
            const norm = normalizeDistractor(item);
            return i === idx ? { ...norm, teks: val } : norm;
        });
        onChangeDistractors(next);
    };

    const updateDistractorImage = (idx, nextImg) => {
        const next = (distractors || []).map((item, i) => {
            const norm = normalizeDistractor(item);
            if (i !== idx) return norm;
            const autoText = nextImg && !String(norm.teks || '').trim() ? `Pengecoh ${idx + 1}` : norm.teks;
            return { ...norm, teks: autoText, gambar: nextImg };
        });
        onChangeDistractors(next);
    };

    const removeDistractor = (idx) => {
        onChangeDistractors((distractors || []).filter((_, i) => i !== idx));
    };

    const addDistractor = () => {
        onChangeDistractors([...(distractors || []), { teks: '', gambar: null }]);
    };

    return (
        <div className="space-y-4">
            <div className="rounded-2xl border border-amber-200/80 bg-amber-50/50 p-3.5 sm:p-4 text-xs text-amber-900 space-y-1">
                <p className="font-bold flex items-center gap-1.5">
                    <span>🔗</span>
                    <span>Daftar Pasangan Soal Mencocokkan (Minimal 2 Pasangan)</span>
                </p>
                <p className="text-amber-800/90 leading-relaxed">
                    Tulis pernyataan di sisi kiri beserta pasangan benarnya di sisi kanan. Anda juga dapat <strong>mengunggah gambar</strong> pada sisi kiri, sisi kanan, maupun pengecoh (JPG/PNG/WEBP, maks. 2 MB). Saat ujian berlangsung, <strong>urutan sisi kanan otomatis diacak</strong> oleh sistem, dan penilaian menggunakan <strong>skor parsial/proporsional</strong>.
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

                        <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] gap-3 md:items-start">
                            <div className="min-w-0 space-y-2">
                                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                                    Pernyataan Kiri
                                </label>
                                <input
                                    type="text"
                                    value={pair.kiri || ''}
                                    onChange={(e) => updatePair(idx, 'kiri', e.target.value)}
                                    placeholder={`Contoh: Item kiri ${idx + 1}`}
                                    className="w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15"
                                />
                                <OptionImagePicker
                                    image={pair.kiri_gambar || null}
                                    onChange={(nextImg) => updatePairImage(idx, 'kiri', nextImg)}
                                    onPreview={onPreviewImage}
                                    onWarning={onWarning}
                                    caption={`Gambar Pernyataan Kiri ${idx + 1}`}
                                    ariaLabel={`Unggah gambar Pernyataan Kiri ${idx + 1}`}
                                    compact
                                />
                            </div>

                            <div className="flex items-center justify-center text-xs font-bold text-slate-400 md:pt-7">
                                <span className="hidden md:inline-flex h-8 w-8 items-center justify-center rounded-full bg-white border border-slate-200 text-slate-500">→</span>
                                <span className="md:hidden inline-flex items-center gap-1 rounded-full bg-white border border-slate-200 px-2.5 py-0.5 text-[11px] text-slate-500">↓ Dipasangkan dengan</span>
                            </div>

                            <div className="min-w-0 space-y-2">
                                <label className="block text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
                                    Pasangan Benar (Kanan)
                                </label>
                                <input
                                    type="text"
                                    value={pair.kanan || ''}
                                    onChange={(e) => updatePair(idx, 'kanan', e.target.value)}
                                    placeholder={`Contoh: Jawaban kanan ${idx + 1}`}
                                    className="w-full min-w-0 rounded-xl border border-emerald-300 bg-white px-3.5 py-2.5 text-sm outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/15"
                                />
                                <OptionImagePicker
                                    image={pair.kanan_gambar || null}
                                    onChange={(nextImg) => updatePairImage(idx, 'kanan', nextImg)}
                                    onPreview={onPreviewImage}
                                    onWarning={onWarning}
                                    caption={`Gambar Pasangan Kanan ${idx + 1}`}
                                    ariaLabel={`Unggah gambar Pasangan Kanan ${idx + 1}`}
                                    compact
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
                    <div className="space-y-2.5">
                        {distractors.map((rawDist, idx) => {
                            const dist = normalizeDistractor(rawDist);
                            return (
                                <div key={idx} className="rounded-xl border border-slate-200 bg-white p-2.5 sm:p-3 space-y-2">
                                    <div className="flex items-center gap-2">
                                        <input
                                            type="text"
                                            value={dist.teks}
                                            onChange={(e) => updateDistractorText(idx, e.target.value)}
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
                                    <OptionImagePicker
                                        image={dist.gambar}
                                        onChange={(nextImg) => updateDistractorImage(idx, nextImg)}
                                        onPreview={onPreviewImage}
                                        onWarning={onWarning}
                                        caption={`Gambar Pengecoh ${idx + 1}`}
                                        ariaLabel={`Unggah gambar Pengecoh ${idx + 1}`}
                                        compact
                                    />
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}
        </div>
    );
}

/**
 * Toggle responsif untuk mengaktifkan / menonaktifkan penilaian esai otomatis menggunakan API AI Scoring.
 * Diletakkan tepat di bawah kolom Kunci Jawaban khusus soal Esai (Bank Soal Admin & Guru).
 */
export function EssayAiGradingToggle({ enabled = true, onChange }) {
    const isAiEnabled = enabled !== false;

    return (
        <div
            className={`min-w-0 md:col-span-2 rounded-2xl border p-4 transition-colors ${
                isAiEnabled
                    ? 'border-indigo-200/90 bg-indigo-50/40'
                    : 'border-amber-300/90 bg-amber-50/60'
            }`}
        >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-slate-800">
                            Penilaian Otomatis Esai (AI Scoring API)
                        </span>
                        <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                                isAiEnabled
                                    ? 'border-emerald-200 bg-emerald-100 text-emerald-800'
                                    : 'border-amber-300 bg-amber-100 text-amber-800'
                            }`}
                        >
                            {isAiEnabled ? '🤖 AI Aktif' : '✍️ Koreksi Manual Guru'}
                        </span>
                    </div>
                    <p className="text-xs font-normal leading-relaxed text-slate-600">
                        {isAiEnabled ? (
                            <>
                                <strong>Aktif:</strong> Jawaban esai siswa akan dikoreksi otomatis oleh API AI Scoring berdasarkan Kunci Jawaban, Kata Kunci, LSA, dan/atau Langkah Matematis (SymPy). Guru tetap dapat mengubah nilai secara manual di Detail Sesi CBT.
                            </>
                        ) : (
                            <>
                                <strong>Nonaktif (Koreksi Manual):</strong> Jawaban esai <strong>tidak dikirim</strong> ke API AI Scoring — cocok untuk soal opini atau uraian terbuka dengan jawaban luas dan beragam. Skor awal berstatus <strong>Menunggu Koreksi Guru</strong> hingga Guru memberikan nilai dan mengklik <strong>Validasi Nilai</strong> di Detail Sesi CBT.
                            </>
                        )}
                    </p>
                </div>

                <button
                    type="button"
                    role="switch"
                    aria-checked={isAiEnabled}
                    aria-label="Penilaian Otomatis Esai (AI Scoring API)"
                    data-testid="toggle-essay-ai-grading"
                    onClick={() => onChange(!isAiEnabled)}
                    className={`inline-flex shrink-0 items-center justify-between gap-2.5 self-start sm:self-center rounded-full border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                        isAiEnabled
                            ? 'border-indigo-300 bg-indigo-600 text-white hover:bg-indigo-700'
                            : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                >
                    <span>{isAiEnabled ? 'Aktif' : 'Nonaktif'}</span>
                    <span
                        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                            isAiEnabled ? 'bg-white/30' : 'bg-slate-300'
                        }`}
                    >
                        <span
                            className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition-transform ${
                                isAiEnabled ? 'translate-x-4.5' : 'translate-x-1'
                            }`}
                        />
                    </span>
                </button>
            </div>
        </div>
    );
}

/**
 * Checkbox responsif untuk mengaktifkan / menonaktifkan tahap lematisasi pada preprocessing API AI Scoring Esai.
 * Diletakkan tepat di bawah panel Penilaian Otomatis Esai (AI Scoring API) dan hanya muncul saat AI aktif.
 */
export function EssayLemmatizationCheckbox({ enabled = true, onChange }) {
    const isLemmatizationEnabled = enabled !== false;

    return (
        <div
            className={`min-w-0 md:col-span-2 rounded-2xl border p-4 transition-colors ${
                isLemmatizationEnabled
                    ? 'border-slate-200 bg-slate-50/80'
                    : 'border-sky-300/90 bg-sky-50/70'
            }`}
        >
            <label className="flex items-start gap-3 cursor-pointer">
                <input
                    type="checkbox"
                    checked={isLemmatizationEnabled}
                    onChange={(e) => onChange(e.target.checked)}
                    data-testid="checkbox-essay-lemmatization"
                    className="mt-0.5 h-5 w-5 shrink-0 rounded border-slate-300 text-primary focus:ring-primary cursor-pointer"
                />
                <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-slate-800">
                            Aktifkan Lematisasi (Tahap Preprocessing AI)
                        </span>
                        <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                                isLemmatizationEnabled
                                    ? 'border-emerald-200 bg-emerald-100 text-emerald-800'
                                    : 'border-sky-300 bg-sky-100 text-sky-800'
                            }`}
                        >
                            {isLemmatizationEnabled ? '✓ Lematisasi Aktif' : '🔤 Tanpa Lematisasi'}
                        </span>
                    </div>
                    <p className="text-xs font-normal leading-relaxed text-slate-600">
                        {isLemmatizationEnabled
                            ? 'Kata berimbuhan atau variasi bentuk kata diubah ke kata dasarnya sebelum dicocokkan oleh API AI (cocok untuk penilaian pemahaman konsep umum).'
                            : 'Bentuk kata, imbuhan, dan variasi tenses dipertahankan utuh apa adanya saat dikoreksi oleh API AI.'}
                    </p>
                    <p className="rounded-xl border border-amber-200/80 bg-amber-50/80 px-3 py-1.5 text-xs font-medium text-amber-900">
                        <span className="font-bold">Catatan:</span> Jika soal bertipe pengecekan tata bahasa (misalnya: tenses), silahkan dinonaktifkan.
                    </p>
                </div>
            </label>
        </div>
    );
}
