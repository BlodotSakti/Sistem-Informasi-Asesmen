import React, { useEffect, useRef, useState } from 'react';
import MathText, { containsMathExpression } from './MathText';

export const MATH_KEYPAD_GROUPS = [
    {
        id: 'struktur',
        label: 'Struktur',
        items: [
            { label: 'a/b', title: 'Pecahan', insert: '\\frac{}{}', cursorOffset: 6 },
            { label: 'xⁿ', title: 'Pangkat', insert: '^{}', cursorOffset: 2 },
            { label: 'xₙ', title: 'Indeks bawah', insert: '_{}', cursorOffset: 2 },
            { label: '√x', title: 'Akar kuadrat', insert: '\\sqrt{}', cursorOffset: 6 },
            { label: 'ⁿ√x', title: 'Akar pangkat n', insert: '\\sqrt[]{}', cursorOffset: 6 },
            { label: '( )', title: 'Kurung', insert: '()', cursorOffset: 1 },
        ],
    },
    {
        id: 'operator',
        label: 'Operator',
        items: [
            { label: '+', title: 'Tambah', insert: ' + ', cursorOffset: 3 },
            { label: '−', title: 'Kurang', insert: ' - ', cursorOffset: 3 },
            { label: '×', title: 'Kali', insert: ' \\times ', cursorOffset: 8 },
            { label: '÷', title: 'Bagi', insert: ' \\div ', cursorOffset: 6 },
            { label: '=', title: 'Sama dengan', insert: ' = ', cursorOffset: 3 },
            { label: '≠', title: 'Tidak sama dengan', insert: ' \\neq ', cursorOffset: 6 },
            { label: '≤', title: 'Kurang dari sama dengan', insert: ' \\leq ', cursorOffset: 6 },
            { label: '≥', title: 'Lebih dari sama dengan', insert: ' \\geq ', cursorOffset: 6 },
            { label: '±', title: 'Plus minus', insert: ' \\pm ', cursorOffset: 5 },
            { label: '≈', title: 'Kira-kira sama dengan', insert: ' \\approx ', cursorOffset: 9 },
            { label: '⇒', title: 'Maka / langkah selanjutnya', insert: ' \\Rightarrow ', cursorOffset: 13 },
        ],
    },
    {
        id: 'simbol',
        label: 'Fungsi & Simbol',
        items: [
            { label: 'π', title: 'Pi', insert: '\\pi ', cursorOffset: 4 },
            { label: 'θ', title: 'Theta', insert: '\\theta ', cursorOffset: 7 },
            { label: 'α', title: 'Alpha', insert: '\\alpha ', cursorOffset: 7 },
            { label: 'β', title: 'Beta', insert: '\\beta ', cursorOffset: 6 },
            { label: 'Δ', title: 'Delta', insert: '\\Delta ', cursorOffset: 7 },
            { label: '°', title: 'Derajat', insert: '^{\\circ}', cursorOffset: 8 },
            { label: '∞', title: 'Tak hingga', insert: '\\infty ', cursorOffset: 7 },
            { label: '∑', title: 'Sigma / Jumlah', insert: '\\sum ', cursorOffset: 5 },
            { label: '∫', title: 'Integral', insert: '\\int ', cursorOffset: 5 },
            { label: 'sin', title: 'Sinus', insert: '\\sin()', cursorOffset: 5 },
            { label: 'cos', title: 'Cosinus', insert: '\\cos()', cursorOffset: 5 },
            { label: 'tan', title: 'Tangen', insert: '\\tan()', cursorOffset: 5 },
            { label: 'log', title: 'Logaritma', insert: '\\log()', cursorOffset: 5 },
        ],
    },
];

/**
 * Menyisipkan snippet matematika tepat di posisi kursor elemen input/textarea.
 * Jika `wrapDollar = true`, membungkus otomatis dengan `$...$` (kecuali kursor sudah berada di dalam `$...$`).
 */
export function insertMathSnippetIntoElement(el, currentValue, item, wrapDollar = false) {
    const val = String(currentValue || '');
    const start = el && typeof el.selectionStart === 'number' ? el.selectionStart : val.length;
    const end = el && typeof el.selectionEnd === 'number' ? el.selectionEnd : val.length;

    let prefix = '';
    let suffix = '';
    let offset = item.cursorOffset ?? item.insert.length;

    if (wrapDollar) {
        const before = val.slice(0, start);
        const dollarCountBefore = (before.match(/(?<!\\)\$/g) || []).length;
        const insideDollar = dollarCountBefore % 2 === 1;
        if (!insideDollar) {
            prefix = '$';
            suffix = '$';
            offset += 1;
        }
    }

    const insertion = `${prefix}${item.insert}${suffix}`;
    const nextValue = `${val.slice(0, start)}${insertion}${val.slice(end)}`;
    const nextCursor = start + offset;

    return { nextValue, nextCursor };
}

export function MathKeypadToolbar({ onInsert, compact = false }) {
    const [activeGroup, setActiveGroup] = useState('struktur');
    const currentGroup = MATH_KEYPAD_GROUPS.find((g) => g.id === activeGroup) || MATH_KEYPAD_GROUPS[0];

    return (
        <div className={`rounded-2xl border border-indigo-200/80 bg-indigo-50/50 ${compact ? 'p-2.5' : 'p-3'} space-y-2`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-white/90 p-1 border border-indigo-100">
                    {MATH_KEYPAD_GROUPS.map((group) => (
                        <button
                            key={group.id}
                            type="button"
                            onClick={() => setActiveGroup(group.id)}
                            className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                                activeGroup === group.id
                                    ? 'bg-primary text-white shadow-2xs'
                                    : 'text-slate-600 hover:bg-indigo-50 hover:text-indigo-700'
                            }`}
                        >
                            {group.label}
                        </button>
                    ))}
                </div>
                <span className="text-[10px] sm:text-[11px] font-medium text-indigo-700/80">
                    Klik tombol untuk menyisipkan simbol ke posisi kursor
                </span>
            </div>

            <div className="flex flex-wrap gap-1.5">
                {currentGroup.items.map((item) => (
                    <button
                        key={`${currentGroup.id}-${item.label}`}
                        type="button"
                        title={item.title}
                        aria-label={`Sisipkan ${item.title}`}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => onInsert(item)}
                        className="min-w-[2.25rem] rounded-xl border border-indigo-200/90 bg-white px-2.5 py-1.5 text-xs sm:text-sm font-bold text-slate-800 shadow-2xs transition hover:border-primary hover:bg-primary/5 hover:text-primary active:scale-95 cursor-pointer"
                    >
                        {item.label}
                    </button>
                ))}
            </div>
        </div>
    );
}

/**
 * Editor Jawaban Esai Siswa pada halaman CBT:
 * - Mode Teks Bebas (default untuk esai biasa, tetap dilengkapi tombol sisipkan rumus opsional)
 * - Mode Persamaan Bertahap (otomatis aktif untuk soal dengan math_steps / bobot matematika,
 *   atau bisa diaktifkan siswa kapan saja lewat tombol "∑ Mode Matematika").
 */
export function MathEssayEditor({
    value = '',
    onChange,
    defaultMathMode = false,
    soalId = 'essay',
    antiCheatHandlers = {},
}) {
    const initialHasMath = defaultMathMode || containsMathExpression(value);
    const [mathMode, setMathMode] = useState(initialHasMath);
    const [showFreeTextKeypad, setShowFreeTextKeypad] = useState(false);
    const [steps, setSteps] = useState(() => {
        const raw = String(value || '');
        if (!raw) return [''];
        return raw.split(/\r?\n/);
    });
    const [activeStepIdx, setActiveStepIdx] = useState(0);

    const stepInputRefs = useRef([]);
    const textareaRef = useRef(null);
    const lastSoalIdRef = useRef(soalId);

    // Sinkronisasi state lokal saat berpindah antar soal di CBT
    useEffect(() => {
        if (lastSoalIdRef.current !== soalId) {
            lastSoalIdRef.current = soalId;
            const nextRaw = String(value || '');
            const nextSteps = nextRaw ? nextRaw.split(/\r?\n/) : [''];
            setSteps(nextSteps);
            setActiveStepIdx(Math.max(0, nextSteps.length - 1));
            setMathMode(defaultMathMode || containsMathExpression(nextRaw));
            setShowFreeTextKeypad(false);
        }
    }, [soalId, defaultMathMode, value]);

    const emitSteps = (nextSteps) => {
        setSteps(nextSteps);
        const hasAnyContent = nextSteps.some((line) => line.trim() !== '');
        onChange(hasAnyContent ? nextSteps.join('\n') : '');
    };

    const handleSwitchMode = (nextIsMath) => {
        if (nextIsMath === mathMode) return;
        if (nextIsMath) {
            const raw = String(value || '');
            const parsed = raw ? raw.split(/\r?\n/) : [''];
            setSteps(parsed);
            setActiveStepIdx(Math.max(0, parsed.length - 1));
        }
        setMathMode(nextIsMath);
    };

    const handleStepChange = (idx, nextText) => {
        const nextSteps = steps.map((s, i) => (i === idx ? nextText : s));
        emitSteps(nextSteps);
    };

    const handleAddStep = (afterIdx = steps.length - 1) => {
        const insertAt = Math.min(steps.length, Math.max(0, afterIdx + 1));
        const nextSteps = [...steps.slice(0, insertAt), '', ...steps.slice(insertAt)];
        emitSteps(nextSteps);
        setActiveStepIdx(insertAt);
        requestAnimationFrame(() => {
            stepInputRefs.current[insertAt]?.focus();
        });
    };

    const handleRemoveStep = (idx) => {
        if (steps.length <= 1) {
            emitSteps(['']);
            setActiveStepIdx(0);
            return;
        }
        const nextSteps = steps.filter((_, i) => i !== idx);
        emitSteps(nextSteps);
        const nextFocus = Math.max(0, idx - 1);
        setActiveStepIdx(nextFocus);
        requestAnimationFrame(() => {
            stepInputRefs.current[nextFocus]?.focus();
        });
    };

    const handleInsertIntoStep = (item) => {
        const idx = Math.min(activeStepIdx, steps.length - 1);
        const el = stepInputRefs.current[idx];
        const { nextValue, nextCursor } = insertMathSnippetIntoElement(el, steps[idx] || '', item, false);
        handleStepChange(idx, nextValue);
        requestAnimationFrame(() => {
            if (el) {
                el.focus();
                el.setSelectionRange(nextCursor, nextCursor);
            }
        });
    };

    const handleInsertIntoTextarea = (item) => {
        const el = textareaRef.current;
        const { nextValue, nextCursor } = insertMathSnippetIntoElement(el, value || '', item, true);
        onChange(nextValue);
        requestAnimationFrame(() => {
            if (el) {
                el.focus();
                el.setSelectionRange(nextCursor, nextCursor);
            }
        });
    };

    const filledSteps = steps.filter((s) => s.trim() !== '');

    return (
        <div className="space-y-3">
            {/* Bar Mode Editor */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="inline-flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-200 bg-slate-100/80 p-1 self-start">
                    <button
                        type="button"
                        onClick={() => handleSwitchMode(false)}
                        className={`rounded-xl px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                            !mathMode
                                ? 'bg-white text-slate-900 shadow-2xs'
                                : 'text-slate-600 hover:text-slate-900'
                        }`}
                    >
                        📝 Teks Biasa
                    </button>
                    <button
                        type="button"
                        onClick={() => handleSwitchMode(true)}
                        className={`rounded-xl px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                            mathMode
                                ? 'bg-primary text-white shadow-2xs'
                                : 'text-slate-600 hover:text-primary'
                        }`}
                    >
                        ∑ Mode Matematika (Bertahap)
                    </button>
                </div>

                {!mathMode && (
                    <button
                        type="button"
                        onClick={() => setShowFreeTextKeypad((prev) => !prev)}
                        className={`inline-flex items-center gap-1.5 self-start sm:self-auto rounded-xl border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                            showFreeTextKeypad
                                ? 'border-indigo-300 bg-indigo-50 text-indigo-700'
                                : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-300 hover:text-indigo-700'
                        }`}
                    >
                        <span>∑ {showFreeTextKeypad ? 'Sembunyikan Keypad MTK' : 'Sisipkan Simbol MTK'}</span>
                    </button>
                )}
            </div>

            {mathMode ? (
                <div className="space-y-3 rounded-2xl border border-indigo-200 bg-white p-3 sm:p-4 shadow-2xs">
                    <MathKeypadToolbar onInsert={handleInsertIntoStep} />

                    <div className="space-y-2">
                        {steps.map((stepVal, idx) => (
                            <div key={idx} className="flex items-center gap-2">
                                <span
                                    className={`inline-flex h-8 min-w-8 shrink-0 items-center justify-center rounded-xl text-xs font-bold border ${
                                        activeStepIdx === idx
                                            ? 'bg-primary text-white border-primary'
                                            : 'bg-slate-100 text-slate-600 border-slate-200'
                                    }`}
                                >
                                    {idx + 1}
                                </span>
                                <input
                                    ref={(el) => { stepInputRefs.current[idx] = el; }}
                                    type="text"
                                    aria-label={`Langkah ${idx + 1}`}
                                    value={stepVal}
                                    onFocus={() => setActiveStepIdx(idx)}
                                    onChange={(e) => handleStepChange(idx, e.target.value)}
                                    {...antiCheatHandlers}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                            e.preventDefault();
                                            handleAddStep(idx);
                                        }
                                    }}
                                    placeholder={
                                        idx === 0
                                            ? 'Langkah 1 — misal: 2x + 4 = 10 atau \\frac{6}{2} = 3'
                                            : `Langkah ${idx + 1} — tekan Enter untuk menambah langkah baru`
                                    }
                                    className="w-full min-w-0 rounded-xl border border-slate-300 bg-slate-50/70 px-3.5 py-2.5 font-mono text-xs sm:text-sm text-slate-900 outline-none transition focus:border-primary focus:bg-white focus:ring-2 focus:ring-primary/20 select-text"
                                />
                                {steps.length > 1 && (
                                    <button
                                        type="button"
                                        aria-label={`Hapus langkah ${idx + 1}`}
                                        onClick={() => handleRemoveStep(idx)}
                                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100 transition cursor-pointer"
                                        title="Hapus langkah ini"
                                    >
                                        &times;
                                    </button>
                                )}
                            </div>
                        ))}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <button
                            type="button"
                            onClick={() => handleAddStep()}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-1.5 text-xs font-bold text-indigo-700 hover:bg-indigo-100 transition cursor-pointer"
                        >
                            + Tambah Langkah
                        </button>
                        <span className="text-[11px] text-slate-500">
                            Tekan <kbd className="rounded border border-slate-300 bg-slate-100 px-1 py-0.5 font-mono text-[10px]">Enter</kbd> untuk lanjut ke langkah berikutnya
                        </span>
                    </div>

                    {/* Live KaTeX Preview */}
                    <div className="rounded-xl border border-emerald-200/90 bg-emerald-50/40 p-3" data-testid="math-live-preview">
                        <div className="mb-1.5 flex items-center justify-between gap-2">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                                ✨ Pratinjau Persamaan (Real-Time)
                            </span>
                            <span className="text-[10px] font-semibold text-emerald-700">
                                {filledSteps.length} langkah terisi
                            </span>
                        </div>
                        {filledSteps.length === 0 ? (
                            <p className="text-xs italic text-slate-400">
                                Ketik persamaan atau klik simbol pada keypad di atas untuk melihat pratinjau rumus matematika...
                            </p>
                        ) : (
                            <div className="space-y-1.5">
                                {steps.map((line, idx) => {
                                    if (!line.trim()) return null;
                                    return (
                                        <div key={idx} className="flex items-start gap-2 rounded-lg bg-white/90 px-3 py-2 border border-emerald-100">
                                            <span className="mt-0.5 text-[10px] font-bold text-emerald-700 shrink-0">
                                                Langkah {idx + 1}:
                                            </span>
                                            <div className="min-w-0 flex-1 overflow-x-auto text-sm text-slate-900">
                                                <MathText text={line} autoMath />
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </div>
            ) : (
                <div className="space-y-2.5">
                    {showFreeTextKeypad && (
                        <MathKeypadToolbar onInsert={handleInsertIntoTextarea} compact />
                    )}
                    <textarea
                        ref={textareaRef}
                        rows={6}
                        value={value || ''}
                        onChange={(e) => onChange(e.target.value)}
                        {...antiCheatHandlers}
                        placeholder="Ketikkan jawaban essay Anda di sini..."
                        className="w-full rounded-2xl border border-slate-300 p-4 text-slate-700 shadow-sm outline-none transition focus:border-primary focus:ring-1 focus:ring-primary select-text"
                    />
                    {containsMathExpression(value) && (
                        <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-3" data-testid="math-freetext-preview">
                            <p className="mb-1 text-[11px] font-bold uppercase tracking-wider text-indigo-800">
                                ✨ Pratinjau Notasi Matematika
                            </p>
                            <div className="overflow-x-auto text-sm text-slate-800">
                                <MathText text={value} autoMath className="whitespace-pre-wrap break-words" />
                            </div>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}

/**
 * Helper toolbar & pratinjau KaTeX ringan untuk form Bank Soal Guru & Admin
 * (mendukung Isi Soal, Kunci Jawaban, maupun Langkah Matematika / math_steps).
 */
export function MathFieldHelper({
    value = '',
    onChange,
    inputRef,
    wrapDollar = true,
    autoMath = false,
    buttonLabel = '∑ Rumus MTK',
}) {
    const [open, setOpen] = useState(false);

    const handleInsert = (item) => {
        const el = inputRef?.current;
        const { nextValue, nextCursor } = insertMathSnippetIntoElement(el, value || '', item, wrapDollar);
        onChange(nextValue);
        requestAnimationFrame(() => {
            if (el) {
                el.focus();
                el.setSelectionRange(nextCursor, nextCursor);
            }
        });
    };

    const showPreview = Boolean(value && (autoMath ? String(value).trim() !== '' : containsMathExpression(value)));

    return (
        <div className="mt-2 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                    type="button"
                    onClick={() => setOpen((prev) => !prev)}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                        open
                            ? 'border-indigo-300 bg-indigo-50 text-indigo-700'
                            : 'border-slate-200 bg-white text-slate-600 hover:border-indigo-300 hover:text-indigo-700'
                    }`}
                >
                    <span>{open ? 'Tutup Keypad MTK' : buttonLabel}</span>
                </button>
                <span className="text-[10px] text-slate-400">
                    {wrapDollar ? 'Gunakan $...$ untuk rumus inline (misal $\\frac{1}{2}$)' : 'Satu langkah persamaan per baris'}
                </span>
            </div>

            {open && <MathKeypadToolbar onInsert={handleInsert} compact />}

            {showPreview && (
                <div className="rounded-xl border border-indigo-200/80 bg-indigo-50/40 px-3 py-2 text-xs sm:text-sm text-slate-800">
                    <span className="block mb-1 text-[10px] font-bold uppercase tracking-wider text-indigo-700">
                        Pratinjau Rumus (KaTeX)
                    </span>
                    <div className="overflow-x-auto">
                        <MathText text={value} autoMath={autoMath} className="whitespace-pre-wrap break-words" />
                    </div>
                </div>
            )}
        </div>
    );
}
