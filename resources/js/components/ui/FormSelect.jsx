import React, { useState, useEffect, useRef, useMemo, useId } from 'react';

/**
 * FormSelect — custom dropdown modern, aksesibel, dan responsif untuk menggantikan
 * <select> bawaan browser pada formulir (Bank Soal Admin & Guru).
 */
export default function FormSelect({
    label,
    ariaLabel,
    value,
    onChange,
    options = [],
    placeholder = 'Pilih opsi...',
    required = false,
    disabled = false,
    searchable = 'auto',
    searchPlaceholder = 'Cari pilihan...',
    emptyMessage = 'Pilihan tidak ditemukan.',
    creatable = false,
    onCreateOption,
    createLabel = (val) => `Buat & pilih "${val}"`,
    createHint = 'Opsi baru akan otomatis ditambahkan ke daftar',
    minCreateLength = 2,
    maxCreateLength = 60,
    size = 'md',
    tone = 'primary',
    wrapSelected = false,
    onOpenChange,
    onImagePreview,
    className = '',
    id,
}) {
    const autoId = useId();
    const labelId = `${id || autoId}-label`;
    const listboxId = `${id || autoId}-listbox`;

    const [open, setOpen] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [highlightedIndex, setHighlightedIndex] = useState(-1);

    const containerRef = useRef(null);
    const triggerRef = useRef(null);
    const searchInputRef = useRef(null);

    const normalizedOptions = useMemo(
        () =>
            options.map((opt) =>
                typeof opt === 'string'
                    ? { value: opt, label: opt }
                    : opt
            ),
        [options]
    );

    const selectedOption = useMemo(
        () => normalizedOptions.find((opt) => String(opt.value) === String(value ?? '')),
        [normalizedOptions, value]
    );

    const showSearch = creatable || searchable === true || (searchable === 'auto' && normalizedOptions.length >= 7);

    const normalizedQuery = useMemo(
        () => searchQuery.trim().replace(/\s+/g, ' '),
        [searchQuery]
    );

    const hasExactMatch = useMemo(() => {
        if (!normalizedQuery) return false;
        const lower = normalizedQuery.toLowerCase();
        return normalizedOptions.some(
            (opt) =>
                String(opt.label || '').trim().toLowerCase() === lower ||
                String(opt.value || '').trim().toLowerCase() === lower
        );
    }, [normalizedOptions, normalizedQuery]);

    const isCreateTooLong = creatable && normalizedQuery.length > maxCreateLength;
    const isCreateTooShort = creatable && normalizedQuery.length > 0 && normalizedQuery.length < minCreateLength && !hasExactMatch;
    const canCreate =
        creatable &&
        normalizedQuery.length >= minCreateLength &&
        normalizedQuery.length <= maxCreateLength &&
        !hasExactMatch;

    const filteredOptions = useMemo(() => {
        if (!showSearch || !normalizedQuery) return normalizedOptions;
        const q = normalizedQuery.toLowerCase();
        return normalizedOptions.filter((opt) => {
            const labelText = String(opt.label || '').toLowerCase();
            const descText = String(opt.description || '').toLowerCase();
            const badgeText = String(opt.badge || '').toLowerCase();
            return labelText.includes(q) || descText.includes(q) || badgeText.includes(q);
        });
    }, [normalizedOptions, showSearch, normalizedQuery]);

    // Tutup menu saat klik di luar
    useEffect(() => {
        if (!open) return;
        const handleOutside = (event) => {
            if (containerRef.current && !containerRef.current.contains(event.target)) {
                setOpen(false);
            }
        };
        document.addEventListener('mousedown', handleOutside);
        document.addEventListener('touchstart', handleOutside);
        const hasCustomFallbackValue = !selectedOption && creatable && String(value ?? '').trim() !== '';
    const displayLabel = selectedOption
        ? selectedOption.label
        : hasCustomFallbackValue
            ? String(value)
            : placeholder;
    const hasSelectedDisplay = Boolean(selectedOption || hasCustomFallbackValue);

    return () => {
            document.removeEventListener('mousedown', handleOutside);
            document.removeEventListener('touchstart', handleOutside);
        };
    }, [open]);

    // Reset search & set highlight saat menu dibuka/ditutup
    useEffect(() => {
        onOpenChange?.(open);
        if (open) {
            const currentIdx = filteredOptions.findIndex((opt) => String(opt.value) === String(value ?? ''));
            setHighlightedIndex(currentIdx >= 0 ? currentIdx : 0);
            if (showSearch) {
                setTimeout(() => searchInputRef.current?.focus(), 0);
            }
        } else {
            setSearchQuery('');
            setHighlightedIndex(-1);
        }
    }, [open]);

    // Jaga highlight tetap valid saat filter berubah
    useEffect(() => {
        if (open) {
            setHighlightedIndex(filteredOptions.length > 0 ? 0 : -1);
        }
    }, [searchQuery]);

    const handleSelect = (opt) => {
        onChange?.(opt.value);
        setOpen(false);
        triggerRef.current?.focus();
    };

    const handleCreate = () => {
        if (!canCreate) return;
        onCreateOption?.(normalizedQuery);
        onChange?.(normalizedQuery);
        setOpen(false);
        triggerRef.current?.focus();
    };

    const handleKeyDown = (event) => {
        if (disabled) return;

        if (event.key === 'Escape') {
            if (open) {
                event.preventDefault();
                setOpen(false);
                triggerRef.current?.focus();
            }
            return;
        }

        if (event.key === 'ArrowDown') {
            event.preventDefault();
            if (!open) {
                setOpen(true);
            } else if (filteredOptions.length > 0) {
                setHighlightedIndex((prev) => (prev + 1) % filteredOptions.length);
            }
            return;
        }

        if (event.key === 'ArrowUp') {
            event.preventDefault();
            if (!open) {
                setOpen(true);
            } else if (filteredOptions.length > 0) {
                setHighlightedIndex((prev) => (prev <= 0 ? filteredOptions.length - 1 : prev - 1));
            }
            return;
        }

        if (event.key === 'Enter') {
            if (open) {
                event.preventDefault();
                if (highlightedIndex >= 0 && filteredOptions[highlightedIndex]) {
                    handleSelect(filteredOptions[highlightedIndex]);
                } else if (canCreate) {
                    handleCreate();
                }
            }
        }
    };

    const isIndigo = tone === 'indigo';
    const isSmall = size === 'sm';

    const openRingClass = isIndigo
        ? 'border-indigo-500 ring-4 ring-indigo-500/15 bg-white'
        : 'border-primary ring-4 ring-primary/10 bg-white';

    const activeItemClass = isIndigo
        ? 'bg-indigo-50/90 text-indigo-900 border-indigo-200/80'
        : 'bg-primary/[0.07] text-primary border-primary/20';

    const activeCheckClass = isIndigo
        ? 'bg-indigo-600 text-white'
        : 'bg-primary text-white';

    const hasCustomFallbackValue = !selectedOption && creatable && String(value ?? '').trim() !== '';
    const displayLabel = selectedOption
        ? selectedOption.label
        : hasCustomFallbackValue
            ? String(value)
            : placeholder;
    const hasSelectedDisplay = Boolean(selectedOption || hasCustomFallbackValue);

    return (
        <div
            ref={containerRef}
            className={`relative min-w-0 space-y-2 ${open ? 'z-40' : 'z-10'} ${className}`}
            onKeyDown={handleKeyDown}
        >
            {label && (
                <div className="flex items-center justify-between gap-2">
                    <span
                        id={labelId}
                        onClick={() => !disabled && triggerRef.current?.focus()}
                        className={
                            isSmall
                                ? 'block text-xs font-semibold text-slate-700 cursor-pointer select-none'
                                : 'block text-sm font-medium text-slate-700 cursor-pointer select-none'
                        }
                    >
                        {label}
                        {required && <span className="ml-0.5 text-rose-500" aria-hidden="true">*</span>}
                    </span>
                </div>
            )}

            <button
                ref={triggerRef}
                id={id}
                type="button"
                role="combobox"
                disabled={disabled}
                aria-label={!label && ariaLabel ? ariaLabel : undefined}
                aria-labelledby={label ? labelId : undefined}
                aria-expanded={open}
                aria-haspopup="listbox"
                aria-controls={listboxId}
                aria-required={required || undefined}
                onClick={() => !disabled && setOpen((prev) => !prev)}
                className={[
                    'group flex w-full min-w-0 items-center justify-between gap-2.5 text-left border transition-all duration-150 outline-none',
                    isSmall
                        ? 'min-h-[40px] rounded-xl px-3 py-2 text-xs sm:text-sm'
                        : 'min-h-[48px] rounded-2xl px-3.5 sm:px-4 py-2.5 text-sm',
                    disabled
                        ? 'cursor-not-allowed bg-slate-100 border-slate-200 text-slate-400'
                        : open
                            ? openRingClass
                            : hasSelectedDisplay && !isSmall
                                ? 'bg-white border-primary/50 text-slate-900 shadow-xs hover:border-primary focus:border-primary focus:ring-4 focus:ring-primary/10'
                                : 'bg-white border-slate-300 text-slate-800 hover:border-slate-400 hover:bg-slate-50/40 focus:border-primary focus:ring-4 focus:ring-primary/10',
                ].join(' ')}
            >
                <span className="flex min-w-0 flex-1 items-center gap-2.5">
                    {selectedOption?.badge && (
                        <span
                            className={`inline-flex shrink-0 items-center justify-center rounded-lg border px-2 py-0.5 text-[11px] font-bold tracking-wide ${
                                selectedOption.badgeClass || 'bg-slate-100 text-slate-700 border-slate-200'
                            }`}
                        >
                            {selectedOption.badge}
                        </span>
                    )}
                    {selectedOption?.icon && !selectedOption?.badge && (
                        <span className="shrink-0 text-base leading-none">{selectedOption.icon}</span>
                    )}
                    {selectedOption?.imageUrl && (
                        <img
                            src={selectedOption.imageUrl}
                            alt=""
                            className="h-8 w-10 sm:h-9 sm:w-11 shrink-0 rounded-lg border border-slate-200 bg-slate-50 object-contain p-0.5"
                        />
                    )}
                    {hasCustomFallbackValue && (
                        <span className="shrink-0 text-base leading-none">✨</span>
                    )}
                    <span
                        className={`${wrapSelected ? 'leading-snug break-words' : 'truncate'} ${
                            hasSelectedDisplay ? 'font-medium text-slate-900' : 'font-normal text-slate-400'
                        }`}
                    >
                        {displayLabel}
                    </span>
                </span>

                <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full transition-colors ${
                        open
                            ? isIndigo
                                ? 'bg-indigo-100 text-indigo-700'
                                : 'bg-primary/10 text-primary'
                            : 'text-slate-400 group-hover:bg-slate-100 group-hover:text-slate-600'
                    }`}
                >
                    <svg
                        className={`h-4 w-4 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        aria-hidden="true"
                    >
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M19 9l-7 7-7-7" />
                    </svg>
                </span>
            </button>

            {open && (
                <div
                    className="absolute left-0 right-0 top-full mt-2 z-50 rounded-2xl border border-slate-200/90 bg-white shadow-xl shadow-slate-900/10 ring-1 ring-slate-900/5 overflow-hidden"
                >
                    {showSearch && (
                        <div className="border-b border-slate-100 bg-slate-50/70 p-2">
                            <div className="relative">
                                <svg
                                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                                    fill="none"
                                    viewBox="0 0 24 24"
                                    stroke="currentColor"
                                    aria-hidden="true"
                                >
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-4.35-4.35M17 11a6 6 0 11-12 0 6 6 0 0112 0z" />
                                </svg>
                                <input
                                    ref={searchInputRef}
                                    type="text"
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    placeholder={searchPlaceholder}
                                    className={`w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 ${searchQuery ? 'pr-8' : 'pr-3'} text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/15`}
                                />
                                {searchQuery && (
                                    <button
                                        type="button"
                                        aria-label="Hapus pencarian"
                                        onClick={() => {
                                            setSearchQuery('');
                                            searchInputRef.current?.focus();
                                        }}
                                        className="absolute right-2 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                                    >
                                        <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M6 18L18 6M6 6l12 12" />
                                        </svg>
                                    </button>
                                )}
                            </div>
                            {creatable && !normalizedQuery && (
                                <p className="mt-1.5 px-1 text-[11px] text-slate-500 leading-snug">
                                    Ketik nama baru untuk membuat pilihan kustom.
                                </p>
                            )}
                        </div>
                    )}

                    <div
                        id={listboxId}
                        role="listbox"
                        aria-label={!label && ariaLabel ? ariaLabel : undefined}
                        aria-labelledby={label ? labelId : undefined}
                        className="max-h-72 overflow-y-auto p-1.5 space-y-1"
                    >
                        {isCreateTooLong && (
                            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 leading-snug">
                                Maksimal {maxCreateLength} karakter ({normalizedQuery.length}/{maxCreateLength}).
                            </div>
                        )}

                        {canCreate && (
                            <button
                                type="button"
                                onClick={handleCreate}
                                className="w-full flex items-start gap-2.5 rounded-xl border border-dashed border-emerald-400/90 bg-emerald-50/80 px-3 py-2.5 text-left transition hover:bg-emerald-100/80 hover:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                            >
                                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-xs font-bold text-white shadow-2xs">
                                    +
                                </span>
                                <div className="min-w-0 flex-1">
                                    <span className="block text-xs sm:text-sm font-bold text-emerald-900 leading-snug break-words">
                                        {typeof createLabel === 'function' ? createLabel(normalizedQuery) : createLabel}
                                    </span>
                                    {createHint && (
                                        <span className="mt-0.5 block text-[11px] text-emerald-700 leading-snug break-words">
                                            {createHint}
                                        </span>
                                    )}
                                </div>
                            </button>
                        )}

                        {filteredOptions.length === 0 ? (
                            !canCreate && !isCreateTooLong && (
                                <div className="px-3 py-6 text-center text-xs sm:text-sm text-slate-400">
                                    {isCreateTooShort
                                        ? `Ketik minimal ${minCreateLength} karakter untuk membuat pilihan baru.`
                                        : emptyMessage}
                                </div>
                            )
                        ) : (
                            filteredOptions.map((opt, idx) => {
                                const isSelected = String(opt.value) === String(value ?? '');
                                const isHighlighted = idx === highlightedIndex;
                                const hasCustomFallbackValue = !selectedOption && creatable && String(value ?? '').trim() !== '';
    const displayLabel = selectedOption
        ? selectedOption.label
        : hasCustomFallbackValue
            ? String(value)
            : placeholder;
    const hasSelectedDisplay = Boolean(selectedOption || hasCustomFallbackValue);

    return (
                                    <button
                                        key={`${String(opt.value)}-${idx}`}
                                        type="button"
                                        role="option"
                                        aria-selected={isSelected}
                                        onMouseEnter={() => setHighlightedIndex(idx)}
                                        onClick={() => handleSelect(opt)}
                                        className={[
                                            'w-full flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-left transition-all duration-150',
                                            isSelected
                                                ? activeItemClass
                                                : isHighlighted
                                                    ? 'border-transparent bg-slate-100/80 text-slate-900'
                                                    : 'border-transparent text-slate-700 hover:bg-slate-50',
                                        ].join(' ')}
                                    >
                                        <div className="flex min-w-0 flex-1 items-start gap-2.5">
                                            {opt.badge && (
                                                <span
                                                    className={`mt-0.5 inline-flex min-w-[34px] shrink-0 items-center justify-center rounded-lg border px-1.5 py-0.5 text-[11px] font-bold tracking-wide ${
                                                        opt.badgeClass || 'bg-slate-100 text-slate-700 border-slate-200'
                                                    }`}
                                                >
                                                    {opt.badge}
                                                </span>
                                            )}
                                            {opt.icon && !opt.badge && (
                                                <span className="mt-0.5 shrink-0 text-base leading-none">{opt.icon}</span>
                                            )}
                                            {opt.imageUrl && (
                                                <img
                                                    src={opt.imageUrl}
                                                    alt={opt.label || ''}
                                                    title={onImagePreview ? 'Klik gambar untuk memperbesar' : undefined}
                                                    onClick={onImagePreview ? (e) => {
                                                        e.preventDefault();
                                                        e.stopPropagation();
                                                        onImagePreview(opt.imageUrl, opt.label || '');
                                                    } : undefined}
                                                    className={`h-12 w-14 sm:h-14 sm:w-16 shrink-0 rounded-lg border border-slate-200 bg-white object-contain p-0.5 shadow-2xs ${
                                                        onImagePreview ? 'cursor-zoom-in hover:opacity-90 transition' : ''
                                                    }`}
                                                />
                                            )}
                                            <div className="min-w-0 flex-1">
                                                <span
                                                    className={`block text-sm leading-snug break-words ${
                                                        isSelected ? 'font-bold' : 'font-semibold text-slate-800'
                                                    }`}
                                                >
                                                    {opt.label}
                                                </span>
                                                {opt.description && (
                                                    <span
                                                        className={`mt-0.5 block text-xs leading-snug break-words ${
                                                            isSelected ? 'opacity-85' : 'text-slate-500'
                                                        }`}
                                                    >
                                                        {opt.description}
                                                    </span>
                                                )}
                                            </div>
                                        </div>

                                        <div className="flex shrink-0 items-center gap-2">
                                            {opt.rightTag && !isSelected && (
                                                <span
                                                    className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap ${
                                                        opt.rightTagClass || 'border-amber-200 bg-amber-50 text-amber-700'
                                                    }`}
                                                >
                                                    {opt.rightTag}
                                                </span>
                                            )}
                                            <span className="flex h-5 w-5 shrink-0 items-center justify-center">
                                                {isSelected && (
                                                    <span className={`flex h-5 w-5 items-center justify-center rounded-full shadow-xs ${activeCheckClass}`}>
                                                        <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                                                        </svg>
                                                    </span>
                                                )}
                                            </span>
                                        </div>
                                    </button>
                                );
                            })
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
