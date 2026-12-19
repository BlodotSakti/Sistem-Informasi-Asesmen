import React, { useMemo } from 'react';
import katex from 'katex';

const LATEX_CMD_REGEX = /\\(frac|sqrt|times|div|cdot|pm|neq|leq|geq|approx|Rightarrow|rightarrow|pi|theta|alpha|beta|gamma|Delta|delta|infty|sum|int|sin|cos|tan|log|ln|circ|left|right|text|mathbf|overline)/;
const DELIMITER_REGEX = /(\$\$[\s\S]+?\$\$|\$(?:\\.|[^$\n])+\$|\\\([\s\S]+?\\\)|\\\[[\s\S]+?\\\])/;
const PURE_MATH_LINE_REGEX = /^[0-9a-zA-Z\s+\-*/=^_()[\]{}.,<>!:|°²³√×÷±≠≤≥≈→⇒πθαβΔ∞∑∫\\]+$/;
const HAS_MATH_OPERATOR_REGEX = /([=+\-*/^√×÷±≠≤≥≈→⇒]|\\frac|\\sqrt|\^\s*[\d{]|sqrt\s*\()/i;
const PROSE_WORD_REGEX = /\b(yang|adalah|dengan|untuk|pada|dari|dalam|karena|sehingga|maka|yaitu|atau|dan|tidak|bisa|dapat|harus|akan|telah|menjadi|merupakan|sebagai|fungsi|proses|energi|siswa|jawaban|jelaskan|hitunglah|tentukan)\b/i;

export function containsExplicitMath(text) {
    if (typeof text !== 'string' || !text) return false;
    return DELIMITER_REGEX.test(text);
}

export function containsMathExpression(text) {
    if (typeof text !== 'string' || !text.trim()) return false;
    if (DELIMITER_REGEX.test(text) || LATEX_CMD_REGEX.test(text)) return true;
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    return lines.some((line) => isAutoMathLine(line));
}

export function isAutoMathLine(line) {
    const trimmed = String(line || '').trim();
    if (!trimmed) return false;
    if (DELIMITER_REGEX.test(trimmed)) return false;
    if (LATEX_CMD_REGEX.test(trimmed)) return true;
    if (PROSE_WORD_REGEX.test(trimmed)) return false;
    if (!HAS_MATH_OPERATOR_REGEX.test(trimmed)) return false;
    if (!PURE_MATH_LINE_REGEX.test(trimmed)) return false;
    // Pastikan ada angka, simbol pangkat/akar, tanda '=', atau variabel aljabar
    return /(=|\^|√|sqrt\s*\(|\d+\s*[+\-*/×÷]\s*\d+)/i.test(trimmed);
}

/**
 * Menormalkan ekspresi matematika sederhana (misal sqrt(x), ×, ÷, ²) ke sintaks LaTeX
 * khusus untuk keperluan tampilan KaTeX yang lebih rapi.
 */
function preprocessForKatex(expr) {
    let out = String(expr || '').trim();
    // Jika pengguna mengetik `sqrt(x+1)` tanpa backslash, ubah jadi `\sqrt{x+1}` untuk pratinjau KaTeX
    out = out.replace(/(^|[^\\a-zA-Z])sqrt\(([^()]+)\)/g, '$1\\sqrt{$2}');
    out = out.replace(/√\(([^()]+)\)/g, '\\sqrt{$1}');
    out = out.replace(/√([0-9a-zA-Z]+)/g, '\\sqrt{$1}');
    out = out.replace(/×/g, '\\times ');
    out = out.replace(/÷/g, '\\div ');
    out = out.replace(/≠/g, '\\neq ');
    out = out.replace(/≤/g, '\\leq ');
    out = out.replace(/≥/g, '\\geq ');
    out = out.replace(/±/g, '\\pm ');
    out = out.replace(/≈/g, '\\approx ');
    out = out.replace(/⇒|→/g, '\\Rightarrow ');
    out = out.replace(/π/g, '\\pi ');
    out = out.replace(/θ/g, '\\theta ');
    out = out.replace(/α/g, '\\alpha ');
    out = out.replace(/β/g, '\\beta ');
    out = out.replace(/Δ/g, '\\Delta ');
    out = out.replace(/∞/g, '\\infty ');
    out = out.replace(/²/g, '^{2}');
    out = out.replace(/³/g, '^{3}');
    out = out.replace(/°/g, '^{\\circ}');
    return out;
}

export function renderLatexToHtml(expr, displayMode = false) {
    try {
        return katex.renderToString(preprocessForKatex(expr), {
            displayMode,
            throwOnError: false,
            strict: false,
            trust: false,
            output: 'html',
        });
    } catch {
        return null;
    }
}

function parseLineTokens(line) {
    const tokens = [];
    const regex = new RegExp(DELIMITER_REGEX.source, 'g');
    let lastIndex = 0;
    let match;

    while ((match = regex.exec(line)) !== null) {
        if (match.index > lastIndex) {
            tokens.push({ type: 'text', value: line.slice(lastIndex, match.index) });
        }
        const raw = match[0];
        let expr = raw;
        let displayMode = false;

        if (raw.startsWith('$$') && raw.endsWith('$$')) {
            expr = raw.slice(2, -2);
            displayMode = true;
        } else if (raw.startsWith('$') && raw.endsWith('$')) {
            expr = raw.slice(1, -1);
        } else if (raw.startsWith('\\[') && raw.endsWith('\\]')) {
            expr = raw.slice(2, -2);
            displayMode = true;
        } else if (raw.startsWith('\\(') && raw.endsWith('\\)')) {
            expr = raw.slice(2, -2);
        }

        tokens.push({ type: 'math', value: expr, displayMode });
        lastIndex = regex.lastIndex;
    }

    if (lastIndex < line.length) {
        tokens.push({ type: 'text', value: line.slice(lastIndex) });
    }

    return tokens;
}

/**
 * Merender teks yang mungkin mengandung notasi matematika KaTeX ($...$, $$...$$, \(...\), \[...\]).
 * Jika `autoMath = true`, baris yang berisi persamaan/perintah LaTeX tanpa pembungkus `$` juga ikut dirender.
 */
export default function MathText({ text, autoMath = false, className = '', as = 'span' }) {
    const content = text === null || text === undefined ? '' : String(text);

    const rendered = useMemo(() => {
        if (!content) return null;

        const hasExplicit = DELIMITER_REGEX.test(content);
        if (!hasExplicit && !autoMath && !LATEX_CMD_REGEX.test(content)) {
            return content;
        }

        const lines = content.split(/\r?\n/);

        return lines.map((line, lineIdx) => {
            const suffix = lineIdx < lines.length - 1 ? '\n' : null;

            if (!line.trim()) {
                return (
                    <React.Fragment key={lineIdx}>
                        {line}
                        {suffix}
                    </React.Fragment>
                );
            }

            if (DELIMITER_REGEX.test(line)) {
                const tokens = parseLineTokens(line);
                return (
                    <React.Fragment key={lineIdx}>
                        {tokens.map((tok, tIdx) => {
                            if (tok.type === 'text') {
                                return <React.Fragment key={tIdx}>{tok.value}</React.Fragment>;
                            }
                            const html = renderLatexToHtml(tok.value, tok.displayMode);
                            if (!html) {
                                return <React.Fragment key={tIdx}>{tok.value}</React.Fragment>;
                            }
                            if (tok.displayMode) {
                                return (
                                    <span
                                        key={tIdx}
                                        className="block my-2 max-w-full overflow-x-auto overflow-y-hidden py-1"
                                        dangerouslySetInnerHTML={{ __html: html }}
                                    />
                                );
                            }
                            return (
                                <span
                                    key={tIdx}
                                    className="inline-block max-w-full align-middle"
                                    dangerouslySetInnerHTML={{ __html: html }}
                                />
                            );
                        })}
                        {suffix}
                    </React.Fragment>
                );
            }

            if ((autoMath && isAutoMathLine(line)) || LATEX_CMD_REGEX.test(line)) {
                const html = renderLatexToHtml(line, false);
                if (html) {
                    return (
                        <React.Fragment key={lineIdx}>
                            <span
                                className="inline-block max-w-full align-middle"
                                dangerouslySetInnerHTML={{ __html: html }}
                            />
                            {suffix}
                        </React.Fragment>
                    );
                }
            }

            return (
                <React.Fragment key={lineIdx}>
                    {line}
                    {suffix}
                </React.Fragment>
            );
        });
    }, [content, autoMath]);

    const Tag = as;
    return <Tag className={className}>{rendered}</Tag>;
}

/**
 * Menampilkan jawaban esai siswa (mendukung jawaban teks biasa maupun langkah persamaan bertahap).
 * Jika jawaban memiliki >1 baris dan mengandung ekspresi matematika, tiap baris ditampilkan rapi sebagai kartu langkah.
 */
export function MathEssayAnswerDisplay({ text, className = '' }) {
    const content = text === null || text === undefined ? '' : String(text);
    const trimmed = content.trim();

    if (!trimmed) {
        return <em className="text-slate-400">Tidak dijawab</em>;
    }

    const lines = trimmed.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const hasMath = containsMathExpression(trimmed);

    if (hasMath && lines.length > 1) {
        return (
            <div className={`space-y-1.5 ${className}`} data-testid="math-steps-display">
                {lines.map((line, idx) => (
                    <div
                        key={idx}
                        className="flex items-start gap-2 rounded-xl border border-slate-200/80 bg-white/90 px-3 py-2 text-sm text-slate-800"
                    >
                        <span className="mt-0.5 inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-md bg-indigo-100 px-1.5 text-[10px] font-bold text-indigo-700">
                            {idx + 1}
                        </span>
                        <div className="min-w-0 flex-1 overflow-x-auto overflow-y-hidden py-0.5 leading-relaxed">
                            <MathText text={line} autoMath className="whitespace-pre-wrap break-words" />
                        </div>
                    </div>
                ))}
            </div>
        );
    }

    return (
        <MathText
            text={content}
            autoMath={hasMath}
            className={`whitespace-pre-wrap break-words ${className}`}
        />
    );
}
