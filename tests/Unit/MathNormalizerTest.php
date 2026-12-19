<?php

namespace Tests\Unit;

use App\Support\MathNormalizer;
use PHPUnit\Framework\TestCase;

class MathNormalizerTest extends TestCase
{
    public function test_plain_indonesian_essay_prose_is_untouched(): void
    {
        $prose = "Fotosintesis adalah proses tumbuhan mengubah energi cahaya matahari menjadi energi kimia.\nProses ini menghasilkan glukosa dan oksigen.";

        $this->assertFalse(MathNormalizer::hasMathNotation($prose));
        $this->assertSame($prose, MathNormalizer::normalizeForGrader($prose));
    }

    public function test_converts_latex_fractions_roots_powers_and_operators(): void
    {
        $input = "2x + 4 = 10\n2x = 6\nx = \\frac{6}{2} = 3\ny = \\sqrt{x^{2} + 16}\nz = \\sqrt[3]{27} \\times 2 \\div 3";

        $this->assertTrue(MathNormalizer::hasMathNotation($input));

        $normalized = MathNormalizer::normalizeForGrader($input);
        $lines = explode("\n", $normalized);

        $this->assertCount(5, $lines);
        $this->assertSame('2x + 4 = 10', $lines[0]);
        $this->assertSame('2x = 6', $lines[1]);
        $this->assertSame('x = 6/2 = 3', $lines[2]);
        $this->assertSame('y = sqrt(x^2 + 16)', $lines[3]);
        $this->assertSame('z = 27^(1/3) * 2 / 3', $lines[4]);
    }

    public function test_handles_nested_fractions_and_dollar_delimiters(): void
    {
        $input = 'Nilai $x = \frac{\frac{1}{2} + 3}{x^{2}}$ dan $a \leq b \neq c \geq 0$';

        $normalized = MathNormalizer::normalizeForGrader($input);

        $this->assertSame('Nilai x = (1/2 + 3)/(x^2) dan a <= b != c >= 0', $normalized);
    }

    public function test_formats_simple_fractions_without_redundant_parentheses_for_sympy(): void
    {
        $input = "\\frac{1}{4} + \\frac{2}{8} = \\frac{2}{8} + \\frac{2}{8}\n\\frac{2}{8} + \\frac{2}{8} = \\frac{4}{8}\n\\frac{x + 2}{4} = 3";
        $normalized = MathNormalizer::normalizeForGrader($input);

        $this->assertSame("1/4 + 2/8 = 2/8 + 2/8\n2/8 + 2/8 = 4/8\n(x + 2)/4 = 3", $normalized);
    }

    public function test_converts_unicode_math_symbols_and_superscripts(): void
    {
        $input = "L = π × r²\nd = √(a² + b²) ÷ 2\nx ≤ 10 ⇒ x ≠ 11";

        $this->assertTrue(MathNormalizer::hasMathNotation($input));

        $normalized = MathNormalizer::normalizeForGrader($input);
        $lines = explode("\n", $normalized);

        $this->assertSame('L = pi * r^2', $lines[0]);
        $this->assertSame('d = sqrt(a^2 + b^2) / 2', $lines[1]);
        $this->assertSame('x <= 10 => x != 11', $lines[2]);
    }

    public function test_normalizes_inline_math_with_step_labels_and_preserves_multiline_breaks(): void
    {
        $input = "Langkah 1: \$2x + 4 = 10\$\nLangkah 2: \$x = \\frac{6}{2}\$\nLangkah 3: x = 3";

        $normalized = MathNormalizer::normalizeForGrader($input);
        $lines = explode("\n", $normalized);

        $this->assertSame('Langkah 1: 2x + 4 = 10', $lines[0]);
        $this->assertSame('Langkah 2: x = 6/2', $lines[1]);
        $this->assertSame('Langkah 3: x = 3', $lines[2]);
    }
}
