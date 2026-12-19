<?php

namespace App\Support;

/**
 * Menormalkan notasi LaTeX / simbol matematika Unicode ke ekspresi aljabar standar
 * (ramah untuk parser math_steps / SymPy dan LSA pada Essay Grader API)
 * tanpa mengubah teks uraian biasa non-matematika.
 */
class MathNormalizer
{
    /**
     * Memeriksa cepat apakah teks mengandung perintah LaTeX, pembungkus $, atau simbol matematika Unicode.
     */
    public static function hasMathNotation(?string $text): bool
    {
        if ($text === null || trim($text) === '') {
            return false;
        }

        return (bool) preg_match('/[\\\\$×÷·−²³√≤≥≠±≈πθαβΔ∞⇒→°]/u', $text);
    }

    /**
     * Mengubah notasi LaTeX & simbol matematika menjadi ekspresi aljabar standar
     * khusus untuk dikirim ke Essay Grader API. Baris (\n) tetap dipertahankan untuk math_steps.
     */
    public static function normalizeForGrader(?string $text): string
    {
        if ($text === null) {
            return '';
        }

        if (!self::hasMathNotation($text)) {
            return $text;
        }

        $out = str_replace(["\r\n", "\r"], "\n", $text);

        // 1. Lepas pembungkus delimiter LaTeX: $$...$$, $...$, \[...\], \(...\)
        $out = preg_replace('/\$\$([\s\S]*?)\$\$/u', '$1', $out) ?? $out;
        $out = preg_replace('/(?<!\\\\)\$([^$\n]+?)(?<!\\\\)\$/u', '$1', $out) ?? $out;
        $out = str_replace(['\\[', '\\]', '\\(', '\\)'], '', $out);

        // 2. Lepas perintah sizing \left dan \right
        $out = preg_replace('/\\\\(?:left|right)(?=[()\[\]|.{}\\\\]|\s)/u', '', $out) ?? $out;

        // 3. Lepas wrapper teks \text{...}, \mathrm{...}, \mathbf{...}
        foreach (['text', 'mathrm', 'mathbf', 'mathit', 'operatorname'] as $wrapper) {
            $out = self::unwrapSingleBraceCommand($out, $wrapper);
        }

        // 4. Konversi \frac{a}{b}, \dfrac{a}{b}, \tfrac{a}{b} (termasuk bersarang) -> (a)/(b)
        $out = self::convertFractions($out);

        // 5. Konversi \sqrt[n]{x} -> (x)^(1/(n)) dan \sqrt{x} -> sqrt(x)
        $out = self::convertRoots($out);

        // 6. Konversi simbol derajat sebelum pangkat umum
        $out = str_replace(['^{\\circ}', '^\\circ', '\\circ', '°'], '', $out);

        // 7. Konversi pangkat & indeks berkurung kurawal: ^{2} -> ^2, ^{x+1} -> ^(x+1)
        $out = self::convertScripts($out, '^');
        $out = self::convertScripts($out, '_');

        // 8. Ganti perintah fungsi trigonometri/logaritma LaTeX
        $out = preg_replace('/\\\\(sin|cos|tan|cot|sec|csc|log|ln)\b/u', '$1', $out) ?? $out;

        // 9. Ganti operator, relasi, & konstanta LaTeX/Unicode ke format aljabar standar
        $replacements = [
            '\\times' => '*',
            '\\cdot' => '*',
            '\\div' => '/',
            '\\leq' => '<=',
            '\\le' => '<=',
            '\\geq' => '>=',
            '\\ge' => '>=',
            '\\neq' => '!=',
            '\\ne' => '!=',
            '\\pm' => '+-',
            '\\approx' => '~=',
            '\\Rightarrow' => '=>',
            '\\rightarrow' => '=>',
            '\\to' => '=>',
            '\\pi' => 'pi',
            '\\theta' => 'theta',
            '\\alpha' => 'alpha',
            '\\beta' => 'beta',
            '\\Delta' => 'delta',
            '\\delta' => 'delta',
            '\\infty' => 'oo',
            '\\sum' => 'sum',
            '\\int' => 'int',
            '×' => '*',
            '·' => '*',
            '÷' => '/',
            '−' => '-',
            '≤' => '<=',
            '≥' => '>=',
            '≠' => '!=',
            '±' => '+-',
            '≈' => '~=',
            '⇒' => '=>',
            '→' => '=>',
            'π' => 'pi',
            'θ' => 'theta',
            'α' => 'alpha',
            'β' => 'beta',
            'Δ' => 'delta',
            '∞' => 'oo',
            '²' => '^2',
            '³' => '^3',
        ];
        $out = strtr($out, $replacements);

        // 10. Konversi Unicode akar √(x) -> sqrt(x) dan √16 -> sqrt(16)
        $out = preg_replace('/√\(([^()]+)\)/u', 'sqrt($1)', $out) ?? $out;
        $out = preg_replace('/√([0-9a-zA-Z]+)/u', 'sqrt($1)', $out) ?? $out;

        // 11. Rapikan spasi per baris tanpa menghilangkan pemisah langkah (\n)
        $lines = array_map(
            static fn (string $line): string => trim((string) preg_replace('/[ \t]+/', ' ', $line)),
            explode("\n", $out)
        );

        return implode("\n", $lines);
    }

    /**
     * Membaca isi kurung kurawal seimbang mulai dari posisi '{'.
     *
     * @return array{0: string, 1: int}|null [isi_dalam_kurung, indeks_setelah_kurung_tutup]
     */
    private static function extractBraceGroup(string $str, int $openPos): ?array
    {
        $len = strlen($str);
        if ($openPos >= $len || $str[$openPos] !== '{') {
            return null;
        }

        $depth = 0;
        for ($i = $openPos; $i < $len; $i++) {
            if ($str[$i] === '{') {
                $depth++;
            } elseif ($str[$i] === '}') {
                $depth--;
                if ($depth === 0) {
                    return [substr($str, $openPos + 1, $i - $openPos - 1), $i + 1];
                }
            }
        }

        return null;
    }

    private static function unwrapSingleBraceCommand(string $str, string $command): string
    {
        $token = '\\' . $command;
        $guard = 0;

        while (($pos = strpos($str, $token)) !== false && $guard < 50) {
            $guard++;
            $cursor = $pos + strlen($token);
            while ($cursor < strlen($str) && $str[$cursor] === ' ') {
                $cursor++;
            }
            $group = self::extractBraceGroup($str, $cursor);
            if ($group === null) {
                break;
            }
            [$inner, $after] = $group;
            $str = substr($str, 0, $pos) . $inner . substr($str, $after);
        }

        return $str;
    }

    private static function convertFractions(string $str): string
    {
        $guard = 0;
        while (preg_match('/\\\\(?:d|t)?frac\b/', $str, $m, PREG_OFFSET_CAPTURE) && $guard < 50) {
            $guard++;
            $start = (int) $m[0][1];
            $cursor = $start + strlen($m[0][0]);
            while ($cursor < strlen($str) && $str[$cursor] === ' ') {
                $cursor++;
            }

            $numGroup = self::extractBraceGroup($str, $cursor);
            if ($numGroup === null) {
                break;
            }
            [$num, $afterNum] = $numGroup;
            while ($afterNum < strlen($str) && $str[$afterNum] === ' ') {
                $afterNum++;
            }

            $denGroup = self::extractBraceGroup($str, $afterNum);
            if ($denGroup === null) {
                break;
            }
            [$den, $afterDen] = $denGroup;

            $num = self::formatMathAtom(trim($num));
            $den = self::formatMathAtom(trim($den));
            $replacement = $num . '/' . $den;
            $str = substr($str, 0, $start) . $replacement . substr($str, $afterDen);
        }

        return $str;
    }

    private static function formatMathAtom(string $expr): string
    {
        if ($expr === '') {
            return '()';
        }

        if (preg_match('/^[0-9a-zA-Z.]+$/', $expr)) {
            return $expr;
        }

        return '(' . $expr . ')';
    }

    private static function convertRoots(string $str): string
    {
        $guard = 0;
        while (($pos = strpos($str, '\\sqrt')) !== false && $guard < 50) {
            $guard++;
            $cursor = $pos + 5;
            while ($cursor < strlen($str) && $str[$cursor] === ' ') {
                $cursor++;
            }

            $degree = null;
            if ($cursor < strlen($str) && $str[$cursor] === '[') {
                $closeBracket = strpos($str, ']', $cursor + 1);
                if ($closeBracket !== false) {
                    $degree = trim(substr($str, $cursor + 1, $closeBracket - $cursor - 1));
                    $cursor = $closeBracket + 1;
                    while ($cursor < strlen($str) && $str[$cursor] === ' ') {
                        $cursor++;
                    }
                }
            }

            $bodyGroup = self::extractBraceGroup($str, $cursor);
            if ($bodyGroup === null) {
                break;
            }
            [$body, $afterBody] = $bodyGroup;
            $body = trim($body);

            $replacement = ($degree !== null && $degree !== '' && $degree !== '2')
                ? self::formatMathAtom($body) . '^(1/' . self::formatMathAtom($degree) . ')'
                : "sqrt({$body})";

            $str = substr($str, 0, $pos) . $replacement . substr($str, $afterBody);
        }

        return $str;
    }

    private static function convertScripts(string $str, string $operator): string
    {
        $needle = $operator . '{';
        $guard = 0;

        while (($pos = strpos($str, $needle)) !== false && $guard < 80) {
            $guard++;
            $group = self::extractBraceGroup($str, $pos + 1);
            if ($group === null) {
                break;
            }
            [$inner, $after] = $group;
            $inner = trim($inner);
            $formatted = preg_match('/^[0-9a-zA-Z]+$/', $inner)
                ? "{$operator}{$inner}"
                : "{$operator}({$inner})";
            $str = substr($str, 0, $pos) . $formatted . substr($str, $after);
        }

        return $str;
    }
}
