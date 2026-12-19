import React, { useRef, useState } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import MathText, { MathEssayAnswerDisplay } from '../MathText';
import { MathEssayEditor, MathFieldHelper } from '../MathEquationEditor';

describe('MathText & MathEssayAnswerDisplay', () => {
    it('renders plain text without KaTeX markup', () => {
        const { container } = render(
            <MathText text="Fotosintesis menghasilkan oksigen dan glukosa." />
        );
        expect(screen.getByText('Fotosintesis menghasilkan oksigen dan glukosa.')).toBeTruthy();
        expect(container.querySelector('.katex')).toBeNull();
    });

    it('renders inline and display LaTeX expressions with KaTeX', () => {
        const { container } = render(
            <MathText text={'Hitung nilai $x = \\frac{6}{2}$ dan $$\\sqrt{x^2 + y^2}$$'} />
        );
        const katexNodes = container.querySelectorAll('.katex');
        expect(katexNodes.length).toBeGreaterThanOrEqual(2);
    });

    it('renders multi-line math essay steps as numbered step list', () => {
        const answer = '2x + 4 = 10\n2x = 6\nx = \\frac{6}{2} = 3';
        const { container } = render(<MathEssayAnswerDisplay text={answer} />);

        const list = screen.getByTestId('math-steps-display');
        expect(list).toBeTruthy();
        expect(list.children.length).toBe(3);
        expect(list.children[0].firstChild.textContent).toBe('1');
        expect(list.children[1].firstChild.textContent).toBe('2');
        expect(list.children[2].firstChild.textContent).toBe('3');
        expect(container.querySelectorAll('.katex').length).toBeGreaterThanOrEqual(3);
    });
});

describe('MathEssayEditor', () => {
    function ControlledEditor({ initialValue = '', defaultMathMode = false, antiCheatHandlers = {} }) {
        const [val, setVal] = useState(initialValue);
        return (
            <div>
                <MathEssayEditor
                    value={val}
                    onChange={setVal}
                    defaultMathMode={defaultMathMode}
                    antiCheatHandlers={antiCheatHandlers}
                />
                <pre data-testid="raw-value">{val}</pre>
            </div>
        );
    }

    it('defaults to free-text textarea for non-math essay and keeps existing placeholder', () => {
        const onPaste = vi.fn();
        render(<ControlledEditor defaultMathMode={false} antiCheatHandlers={{ onPaste }} />);

        const textarea = screen.getByPlaceholderText('Ketikkan jawaban essay Anda di sini...');
        expect(textarea).toBeTruthy();

        fireEvent.paste(textarea);
        expect(onPaste).toHaveBeenCalledTimes(1);
    });

    it('auto-opens step-by-step math mode when defaultMathMode=true, inserts keypad formula, adds steps, and previews KaTeX', () => {
        const { container } = render(<ControlledEditor defaultMathMode={true} />);

        const step1 = screen.getByLabelText('Langkah 1');
        fireEvent.change(step1, { target: { value: '2x + 4 = 10' } });

        // Tambah langkah kedua via tombol
        fireEvent.click(screen.getByRole('button', { name: /\+ Tambah Langkah/i }));
        const step2 = screen.getByLabelText('Langkah 2');
        fireEvent.focus(step2);

        // Sisipkan pecahan dari keypad
        fireEvent.click(screen.getByRole('button', { name: /Pecahan/i }));
        expect(step2.value).toBe('\\frac{}{}');

        // Ubah isi langkah 2 dan tekan Enter untuk menambah langkah 3
        fireEvent.change(step2, { target: { value: 'x = \\frac{6}{2}' } });
        fireEvent.keyDown(step2, { key: 'Enter' });

        const step3 = screen.getByLabelText('Langkah 3');
        fireEvent.change(step3, { target: { value: 'x = 3' } });

        expect(screen.getByTestId('raw-value').textContent).toBe('2x + 4 = 10\nx = \\frac{6}{2}\nx = 3');

        // Live KaTeX preview muncul
        const preview = screen.getByTestId('math-live-preview');
        expect(preview).toBeTruthy();
        expect(container.querySelectorAll('.katex').length).toBeGreaterThanOrEqual(3);
    });
});

describe('MathFieldHelper', () => {
    function ControlledField() {
        const [val, setVal] = useState('');
        const ref = useRef(null);
        return (
            <div>
                <textarea ref={ref} aria-label="Isi Soal" value={val} onChange={(e) => setVal(e.target.value)} />
                <MathFieldHelper value={val} onChange={setVal} inputRef={ref} wrapDollar={true} />
            </div>
        );
    }

    it('opens keypad, inserts inline $...$ LaTeX, and renders KaTeX preview', () => {
        const { container } = render(<ControlledField />);
        fireEvent.click(screen.getByRole('button', { name: /Rumus MTK/i }));
        fireEvent.click(screen.getByRole('button', { name: /Pecahan/i }));

        const textarea = screen.getByLabelText('Isi Soal');
        expect(textarea.value).toBe('$\\frac{}{}$');
        expect(container.querySelector('.katex')).not.toBeNull();
    });
});
