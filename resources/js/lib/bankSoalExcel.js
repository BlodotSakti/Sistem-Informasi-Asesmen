import * as XLSX from 'xlsx';
import * as CFB from 'cfb';

export const BANK_SOAL_EXCEL_HEADERS = [
    'Mata Pelajaran',
    'Isi Soal',
    'Gambar Pendukung (Opsional)',
    'Opsi A',
    'Opsi B',
    'Opsi C',
    'Opsi D',
    'Opsi E',
    'Kunci Jawaban',
    'Jenis Soal',
    'Topik Materi',
    'Paket Soal (Opsional)',
    'Level Kognitif Bloom',
    'Gambar Opsi A (Opsional)',
    'Gambar Opsi B (Opsional)',
    'Gambar Opsi C (Opsional)',
    'Gambar Opsi D (Opsional)',
    'Gambar Opsi E (Opsional)',
    'Gambar Pasangan A (Mencocokkan)',
    'Gambar Pasangan B (Mencocokkan)',
    'Gambar Pasangan C (Mencocokkan)',
    'Gambar Pasangan D (Mencocokkan)',
    'Gambar Pasangan E (Mencocokkan)',
    'Penilaian AI Esai (Ya/Tidak)',
    'Lematisasi (Ya/Tidak)',
    'Kata Kunci Penilaian AI',
    'Bobot Aturan (Rule-Based)',
    'Bobot Makna (LSA)',
    'Ambang Minimal Kata Kunci / Tgate (%)',
    'Target Minimal Kata Kunci (Opsional)',
    'Langkah Matematis (Opsional)',
    'Bobot Matematika (SymPy)',
];

const MAX_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB

export function downloadBankSoalTemplateExcel(filename = 'Template_Import_Soal_SMAN.xlsx') {
    const exampleData = [
        {
            'Mata Pelajaran': 'Bahasa Indonesia (X)',
            'Isi Soal': 'Siapakah penemu bola lampu?',
            'Gambar Pendukung (Opsional)': '',
            'Opsi A': 'Albert Einstein',
            'Opsi B': 'Thomas Edison',
            'Opsi C': 'Nikola Tesla',
            'Opsi D': 'Isaac Newton',
            'Opsi E': 'Galileo Galilei',
            'Kunci Jawaban': 'Thomas Edison',
            'Jenis Soal': 'Pilihan Ganda',
            'Topik Materi': 'Sejarah Penemuan',
            'Paket Soal (Opsional)': 'Paket A',
            'Level Kognitif Bloom': 'C1',
            'Penilaian AI Esai (Ya/Tidak)': '',
            'Lematisasi (Ya/Tidak)': '',
            'Kata Kunci Penilaian AI': '',
            'Bobot Aturan (Rule-Based)': '',
            'Bobot Makna (LSA)': '',
            'Ambang Minimal Kata Kunci / Tgate (%)': '',
            'Target Minimal Kata Kunci (Opsional)': '',
            'Langkah Matematis (Opsional)': '',
            'Bobot Matematika (SymPy)': '',
        },
        {
            'Mata Pelajaran': 'Bahasa Indonesia (X)',
            'Isi Soal': 'Jelaskan apa yang dimaksud dengan majas personifikasi beserta satu contohnya!',
            'Gambar Pendukung (Opsional)': '',
            'Opsi A': '',
            'Opsi B': '',
            'Opsi C': '',
            'Opsi D': '',
            'Opsi E': '',
            'Kunci Jawaban': 'Majas personifikasi adalah gaya bahasa yang memberikan sifat-sifat manusia kepada benda mati. Contoh: Angin menari-nari di sela dedaunan.',
            'Jenis Soal': 'Esai',
            'Topik Materi': 'Gaya Bahasa',
            'Paket Soal (Opsional)': 'Paket A',
            'Level Kognitif Bloom': 'C3',
            'Penilaian AI Esai (Ya/Tidak)': 'Ya',
            'Lematisasi (Ya/Tidak)': 'Ya',
            'Kata Kunci Penilaian AI': 'majas, gaya bahasa, sifat manusia, benda mati',
            'Bobot Aturan (Rule-Based)': 0.4,
            'Bobot Makna (LSA)': 0.6,
            'Ambang Minimal Kata Kunci / Tgate (%)': 40,
            'Target Minimal Kata Kunci (Opsional)': '',
            'Langkah Matematis (Opsional)': '',
            'Bobot Matematika (SymPy)': '',
        },
        {
            'Mata Pelajaran': 'Bahasa Indonesia (X)',
            'Isi Soal': 'Menurut pendapat Anda, bagaimana dampak penggunaan media sosial terhadap budaya literasi pelajar saat ini? Berikan argumen Anda!',
            'Gambar Pendukung (Opsional)': '',
            'Opsi A': '',
            'Opsi B': '',
            'Opsi C': '',
            'Opsi D': '',
            'Opsi E': '',
            'Kunci Jawaban': 'Rubrik guru: ketajaman argumen, contoh relevan, dan struktur paragraf (opsional).',
            'Jenis Soal': 'Esai',
            'Topik Materi': 'Teks Argumentasi',
            'Paket Soal (Opsional)': 'Paket A',
            'Level Kognitif Bloom': 'C5',
            'Penilaian AI Esai (Ya/Tidak)': 'Tidak',
            'Lematisasi (Ya/Tidak)': '',
            'Kata Kunci Penilaian AI': '',
            'Bobot Aturan (Rule-Based)': '',
            'Bobot Makna (LSA)': '',
            'Ambang Minimal Kata Kunci / Tgate (%)': '',
            'Target Minimal Kata Kunci (Opsional)': '',
            'Langkah Matematis (Opsional)': '',
            'Bobot Matematika (SymPy)': '',
        },
        {
            'Mata Pelajaran': 'Bahasa Indonesia (X)',
            'Isi Soal': 'Manakah dari berikut ini yang merupakan bahasa pemrograman?',
            'Gambar Pendukung (Opsional)': '',
            'Opsi A': 'Python',
            'Opsi B': 'Kobra',
            'Opsi C': 'JavaScript',
            'Opsi D': 'HTML',
            'Opsi E': 'C++',
            'Kunci Jawaban': 'Python, JavaScript, C++',
            'Jenis Soal': 'Pilihan Ganda Kompleks',
            'Topik Materi': 'Informatika',
            'Paket Soal (Opsional)': 'Paket B',
            'Level Kognitif Bloom': 'C2',
            'Kata Kunci Penilaian AI': '',
            'Bobot Aturan (Rule-Based)': '',
            'Bobot Makna (LSA)': '',
            'Ambang Minimal Kata Kunci / Tgate (%)': '',
            'Target Minimal Kata Kunci (Opsional)': '',
            'Langkah Matematis (Opsional)': '',
            'Bobot Matematika (SymPy)': '',
        },
        {
            'Mata Pelajaran': 'Bahasa Indonesia (X)',
            'Isi Soal': 'CPU merupakan komponen fisik (hardware) yang berfungsi sebagai pusat pemrosesan data pada komputer.',
            'Gambar Pendukung (Opsional)': '',
            'Opsi A': '',
            'Opsi B': '',
            'Opsi C': '',
            'Opsi D': '',
            'Opsi E': '',
            'Kunci Jawaban': 'Benar',
            'Jenis Soal': 'Benar Salah',
            'Topik Materi': 'Perangkat Keras',
            'Paket Soal (Opsional)': 'Paket A',
            'Level Kognitif Bloom': 'C1',
            'Penilaian AI Esai (Ya/Tidak)': '',
            'Lematisasi (Ya/Tidak)': '',
            'Kata Kunci Penilaian AI': '',
            'Bobot Aturan (Rule-Based)': '',
            'Bobot Makna (LSA)': '',
            'Ambang Minimal Kata Kunci / Tgate (%)': '',
            'Target Minimal Kata Kunci (Opsional)': '',
            'Langkah Matematis (Opsional)': '',
            'Bobot Matematika (SymPy)': '',
        },
        {
            'Mata Pelajaran': 'Bahasa Indonesia (X)',
            'Isi Soal': 'Pasangkan perangkat keras komputer berikut dengan fungsinya yang tepat!',
            'Gambar Pendukung (Opsional)': '',
            'Opsi A': 'CPU => Pusat pemrosesan data',
            'Opsi B': 'RAM => Penyimpanan sementara saat program berjalan',
            'Opsi C': 'SSD => Penyimpanan permanen berkecepatan tinggi',
            'Opsi D': 'GPU => Pengolah grafis dan tampilan layar',
            'Opsi E': '',
            'Kunci Jawaban': '',
            'Jenis Soal': 'Mencocokkan',
            'Topik Materi': 'Perangkat Keras',
            'Paket Soal (Opsional)': 'Paket B',
            'Level Kognitif Bloom': 'C2',
            'Kata Kunci Penilaian AI': '',
            'Bobot Aturan (Rule-Based)': '',
            'Bobot Makna (LSA)': '',
            'Ambang Minimal Kata Kunci / Tgate (%)': '',
            'Target Minimal Kata Kunci (Opsional)': '',
            'Langkah Matematis (Opsional)': '',
            'Bobot Matematika (SymPy)': '',
        },
    ];

    const worksheet = XLSX.utils.json_to_sheet(exampleData, { header: BANK_SOAL_EXCEL_HEADERS });
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Template Soal');

    worksheet['!cols'] = [
        { wch: 26 }, // Mata Pelajaran
        { wch: 45 }, // Isi Soal
        { wch: 28 }, // Gambar Pendukung (Opsional)
        { wch: 20 }, // Opsi A
        { wch: 20 }, // Opsi B
        { wch: 20 }, // Opsi C
        { wch: 20 }, // Opsi D
        { wch: 20 }, // Opsi E
        { wch: 32 }, // Kunci Jawaban
        { wch: 24 }, // Jenis Soal
        { wch: 22 }, // Topik Materi
        { wch: 24 }, // Paket Soal (Opsional)
        { wch: 22 }, // Level Kognitif Bloom
        { wch: 25 }, // Gambar Opsi A (Opsional)
        { wch: 25 }, // Gambar Opsi B (Opsional)
        { wch: 25 }, // Gambar Opsi C (Opsional)
        { wch: 25 }, // Gambar Opsi D (Opsional)
        { wch: 25 }, // Gambar Opsi E (Opsional)
        { wch: 30 }, // Gambar Pasangan A (Mencocokkan)
        { wch: 30 }, // Gambar Pasangan B (Mencocokkan)
        { wch: 30 }, // Gambar Pasangan C (Mencocokkan)
        { wch: 30 }, // Gambar Pasangan D (Mencocokkan)
        { wch: 30 }, // Gambar Pasangan E (Mencocokkan)
        { wch: 28 }, // Penilaian AI Esai (Ya/Tidak)
        { wch: 24 }, // Lematisasi (Ya/Tidak)
        { wch: 34 }, // Kata Kunci Penilaian AI
        { wch: 26 }, // Bobot Aturan (Rule-Based)
        { wch: 22 }, // Bobot Makna (LSA)
        { wch: 36 }, // Ambang Minimal Kata Kunci / Tgate (%)
        { wch: 34 }, // Target Minimal Kata Kunci (Opsional)
        { wch: 28 }, // Langkah Matematis (Opsional)
        { wch: 26 }, // Bobot Matematika (SymPy)
    ];

    XLSX.writeFile(workbook, filename);
}

function uint8ToUtf8(bytes) {
    if (!bytes) return '';
    const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    if (typeof TextDecoder !== 'undefined') {
        return new TextDecoder('utf-8').decode(u8);
    }
    let str = '';
    for (let i = 0; i < u8.length; i++) {
        str += String.fromCharCode(u8[i]);
    }
    return str;
}

function uint8ToBase64(bytes) {
    const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    let binary = '';
    const chunkSize = 0x8000;
    for (let i = 0; i < u8.length; i += chunkSize) {
        const chunk = u8.subarray(i, i + chunkSize);
        binary += String.fromCharCode.apply(null, chunk);
    }
    if (typeof btoa === 'function') {
        return btoa(binary);
    }
    return Buffer.from(u8).toString('base64');
}

function detectImageMime(bytes, targetPath = '') {
    const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    if (u8.length >= 4 && u8[0] === 0x89 && u8[1] === 0x50 && u8[2] === 0x4e && u8[3] === 0x47) {
        return 'image/png';
    }
    if (u8.length >= 3 && u8[0] === 0xff && u8[1] === 0xd8 && u8[2] === 0xff) {
        return 'image/jpeg';
    }
    if (
        u8.length >= 12 &&
        u8[0] === 0x52 && u8[1] === 0x49 && u8[2] === 0x46 && u8[3] === 0x46 &&
        u8[8] === 0x57 && u8[9] === 0x45 && u8[10] === 0x42 && u8[11] === 0x50
    ) {
        return 'image/webp';
    }
    const lower = String(targetPath).toLowerCase();
    if (lower.endsWith('.png')) return 'image/png';
    if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
    if (lower.endsWith('.webp')) return 'image/webp';
    return null;
}

function parseRelsXml(xmlStr) {
    const relMap = {};
    if (!xmlStr) return relMap;
    const tagRegex = /<Relationship\b[^>]*>/gi;
    let match;
    while ((match = tagRegex.exec(xmlStr)) !== null) {
        const tag = match[0];
        const idMatch = tag.match(/\bId\s*=\s*["']([^"']+)["']/i);
        const targetMatch = tag.match(/\bTarget\s*=\s*["']([^"']+)["']/i);
        if (idMatch && targetMatch) {
            relMap[idMatch[1]] = targetMatch[1];
        }
    }
    return relMap;
}

function resolveXlMediaPath(target) {
    if (!target) return null;
    const cleaned = String(target).replace(/^(\.\.\/)+/, '').replace(/^\/+/, '');
    if (cleaned.startsWith('xl/')) return `/${cleaned}`;
    return `/xl/${cleaned}`;
}

function buildImageEntryResult(cfb, targetPath) {
    const cfbPath = resolveXlMediaPath(targetPath);
    if (!cfbPath || !CFB) return null;
    const entry = CFB.find(cfb, cfbPath);
    if (!entry || !entry.content) return null;

    const u8 = entry.content instanceof Uint8Array ? entry.content : new Uint8Array(entry.content);
    const mime = detectImageMime(u8, cfbPath);
    if (!mime) {
        return { error: 'Format gambar pada Excel tidak didukung (gunakan JPG, JPEG, PNG, atau WEBP).' };
    }
    if (u8.length > MAX_IMAGE_BYTES) {
        return { error: 'Ukuran gambar pada Excel melebihi batas maksimal 2 MB.' };
    }
    const base64 = uint8ToBase64(u8);
    return { dataUrl: `data:${mime};base64,${base64}` };
}

function colLettersToIndex(letters = '') {
    let idx = 0;
    const upper = String(letters || '').toUpperCase();
    for (let i = 0; i < upper.length; i += 1) {
        idx = idx * 26 + (upper.charCodeAt(i) - 64);
    }
    return idx - 1; // 0-based
}

function classifyHeaderColumnForImage(rawHeader) {
    const h = String(rawHeader || '')
        .toLowerCase()
        .replace(/\(.*?\)/g, ' ')
        .replace(/[_\-]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

    if (!h) return null;

    if (h === 'gambar pendukung' || h === 'gambar soal' || h === 'gambar') {
        return { kind: 'soal' };
    }

    const optImgMatch = h.match(/^gambar\s+(?:opsi|pilihan|kiri)\s*([a-z]|(?:1\d|2[0-6]|[1-9]))$/);
    if (optImgMatch) {
        const token = optImgMatch[1];
        const idx = /^[a-z]$/.test(token) ? token.charCodeAt(0) - 97 : parseInt(token, 10) - 1;
        return { kind: 'opsi', index: idx, priority: 2 };
    }

    const pairImgMatch = h.match(/^gambar\s+(?:pasangan|kanan)\s*([a-z]|(?:1\d|2[0-6]|[1-9]))$/);
    if (pairImgMatch) {
        const token = pairImgMatch[1];
        const idx = /^[a-z]$/.test(token) ? token.charCodeAt(0) - 97 : parseInt(token, 10) - 1;
        return { kind: 'pasangan', index: idx, priority: 2 };
    }

    // Jika guru menyisipkan gambar langsung di kolom Opsi A..Z (fallback priority 1)
    const directOptMatch = h.match(/^(?:opsi|pilihan)\s*([a-z])$/);
    if (directOptMatch) {
        return { kind: 'opsi', index: directOptMatch[1].charCodeAt(0) - 97, priority: 1 };
    }

    return null;
}

function buildHeaderRoleMapFromWorksheet(worksheet) {
    const colRoles = {};
    if (!worksheet || !worksheet['!ref']) return colRoles;
    try {
        const range = XLSX.utils.decode_range(worksheet['!ref']);
        const headerRow = range.s.r;
        for (let c = range.s.c; c <= range.e.c; c += 1) {
            const addr = XLSX.utils.encode_cell({ r: headerRow, c });
            const cell = worksheet[addr];
            if (!cell || cell.v === undefined || cell.v === null) continue;
            const role = classifyHeaderColumnForImage(cell.v);
            if (role) {
                colRoles[c] = role;
            }
        }
    } catch {
        // ignore
    }
    return colRoles;
}

/**
 * Mengekstrak seluruh gambar yang disisipkan di file .xlsx berdasarkan koordinat (baris, kolom)
 * untuk Gambar Soal utama, Gambar Opsi A–E, dan Gambar Pasangan A–E (Mencocokkan).
 * Mendukung Place over Cells (drawing1.xml) maupun Excel 365 Place in Cell (richData).
 */
export function extractCellImagesFromXlsxBinary(bstr, worksheet = null) {
    const cellImages = {};
    if (!bstr || !CFB) return cellImages;

    const colRoles = buildHeaderRoleMapFromWorksheet(worksheet);

    const ensureRowBucket = (excelRow) => {
        if (!cellImages[excelRow]) {
            cellImages[excelRow] = { soal: null, opsi: {}, pasangan: {}, errors: [] };
        }
        return cellImages[excelRow];
    };

    const recordImage = (excelRow, colIdx, imgResult) => {
        if (!imgResult || excelRow < 2) return;
        const bucket = ensureRowBucket(excelRow);

        if (imgResult.error) {
            bucket.errors.push(imgResult.error);
            return;
        }

        const role = colIdx !== null && colIdx !== undefined ? colRoles[colIdx] : null;
        if (role?.kind === 'opsi') {
            const prev = bucket.opsi[role.index];
            if (!prev || (role.priority || 1) >= (prev._priority || 1)) {
                bucket.opsi[role.index] = { ...imgResult, _priority: role.priority || 1 };
            }
            return;
        }
        if (role?.kind === 'pasangan') {
            if (!bucket.pasangan[role.index]) {
                bucket.pasangan[role.index] = imgResult;
            }
            return;
        }
        if (role?.kind === 'soal' || !bucket.soal) {
            bucket.soal = imgResult;
        }
    };

    try {
        const cfb = CFB.read(bstr, { type: 'binary' });
        if (!cfb) return cellImages;

        // 1. Classic / Floating Drawings (xl/drawings/drawing1.xml)
        const drawingEntry = CFB.find(cfb, '/xl/drawings/drawing1.xml');
        const drawingRelsEntry = CFB.find(cfb, '/xl/drawings/_rels/drawing1.xml.rels');

        if (drawingEntry && drawingEntry.content && drawingRelsEntry && drawingRelsEntry.content) {
            const drawingXml = uint8ToUtf8(drawingEntry.content);
            const relMap = parseRelsXml(uint8ToUtf8(drawingRelsEntry.content));

            const anchorRegex = /<(?:xdr:)?(?:twoCellAnchor|oneCellAnchor)\b[\s\S]*?<\/(?:xdr:)?(?:twoCellAnchor|oneCellAnchor)>/gi;
            let anchorMatch;
            while ((anchorMatch = anchorRegex.exec(drawingXml)) !== null) {
                const block = anchorMatch[0];
                const fromMatch = block.match(/<(?:xdr:)?from\b[\s\S]*?<\/(?:xdr:)?from>/i);
                if (!fromMatch) continue;

                const rowMatch = fromMatch[0].match(/<(?:xdr:)?row>\s*(\d+)\s*<\/(?:xdr:)?row>/i);
                const colMatch = fromMatch[0].match(/<(?:xdr:)?col>\s*(\d+)\s*<\/(?:xdr:)?col>/i);
                const blipMatch = block.match(/<(?:a:)?blip\b[^>]*?\b(?:r:)?embed\s*=\s*["']([^"']+)["']/i);
                if (!rowMatch || !blipMatch) continue;

                const excelRow = parseInt(rowMatch[1], 10) + 1; // 0-based -> 1-based Excel row
                const colIdx = colMatch ? parseInt(colMatch[1], 10) : null;
                const rId = blipMatch[1];
                const target = relMap[rId];
                if (!target || excelRow < 2) continue;

                const imgResult = buildImageEntryResult(cfb, target);
                recordImage(excelRow, colIdx, imgResult);
            }
        }

        // 2. Modern Excel 365 "Place in Cell" (RichData vm="..." in xl/worksheets/sheet1.xml)
        const sheetEntry = CFB.find(cfb, '/xl/worksheets/sheet1.xml');
        const richRelEntry = CFB.find(cfb, '/xl/richData/richValueRel.xml');
        const richRelRelsEntry = CFB.find(cfb, '/xl/richData/_rels/richValueRel.xml.rels');

        if (sheetEntry && sheetEntry.content && richRelEntry && richRelEntry.content && richRelRelsEntry && richRelRelsEntry.content) {
            const sheetXml = uint8ToUtf8(sheetEntry.content);
            const richRelXml = uint8ToUtf8(richRelEntry.content);
            const richRelMap = parseRelsXml(uint8ToUtf8(richRelRelsEntry.content));

            const orderedRIds = [];
            const relTagRegex = /<(?:[\w]+:)?rel\b[^>]*?\b(?:r:)?id\s*=\s*["']([^"']+)["'][^>]*>/gi;
            let relMatch;
            while ((relMatch = relTagRegex.exec(richRelXml)) !== null) {
                orderedRIds.push(relMatch[1]);
            }

            const rvToRelIdx = [];
            const rdRichValEntry = CFB.find(cfb, '/xl/richData/rdrichvalue.xml');
            if (rdRichValEntry && rdRichValEntry.content) {
                const rdXml = uint8ToUtf8(rdRichValEntry.content);
                const rvRegex = /<(?:[\w]+:)?rv\b[^>]*>([\s\S]*?)<\/(?:[\w]+:)?rv>/gi;
                let rvMatch;
                while ((rvMatch = rvRegex.exec(rdXml)) !== null) {
                    const firstV = rvMatch[1].match(/<(?:[\w]+:)?v>\s*(\d+)\s*<\/(?:[\w]+:)?v>/i);
                    rvToRelIdx.push(firstV ? parseInt(firstV[1], 10) : rvToRelIdx.length);
                }
            }

            const vmToRvIdx = {};
            const metaEntry = CFB.find(cfb, '/xl/metadata.xml');
            if (metaEntry && metaEntry.content) {
                const metaXml = uint8ToUtf8(metaEntry.content);
                const rvbIndices = [];
                const rvbRegex = /<(?:[\w]+:)?rvb\b[^>]*?\bi\s*=\s*["'](\d+)["']/gi;
                let rvbMatch;
                while ((rvbMatch = rvbRegex.exec(metaXml)) !== null) {
                    rvbIndices.push(parseInt(rvbMatch[1], 10));
                }

                const valMetaMatch = metaXml.match(/<valueMetadata\b[\s\S]*?<\/valueMetadata>/i);
                if (valMetaMatch) {
                    const bkRegex = /<bk>[\s\S]*?<rc\b[^>]*?\bv\s*=\s*["'](\d+)["'][^>]*>[\s\S]*?<\/bk>/gi;
                    let bkMatch;
                    let vmIdx = 1;
                    while ((bkMatch = bkRegex.exec(valMetaMatch[0])) !== null) {
                        const vIdx = parseInt(bkMatch[1], 10);
                        vmToRvIdx[vmIdx] = rvbIndices[vIdx] !== undefined ? rvbIndices[vIdx] : vIdx;
                        vmIdx++;
                    }
                }
            }

            const cellRegex = /<c\b[^>]*?\br\s*=\s*["']([A-Z]+)(\d+)["'][^>]*?\bvm\s*=\s*["'](\d+)["'][^>]*>/gi;
            let cellMatch;
            while ((cellMatch = cellRegex.exec(sheetXml)) !== null) {
                const colIdx = colLettersToIndex(cellMatch[1]);
                const excelRow = parseInt(cellMatch[2], 10);
                const vmOneBased = parseInt(cellMatch[3], 10);
                if (excelRow < 2 || !vmOneBased) continue;

                const rvIdx = vmToRvIdx[vmOneBased] !== undefined ? vmToRvIdx[vmOneBased] : vmOneBased - 1;
                const relIdx = rvToRelIdx[rvIdx] !== undefined ? rvToRelIdx[rvIdx] : rvIdx;
                const rId = orderedRIds[relIdx];
                const target = rId ? richRelMap[rId] : null;
                if (!target) continue;

                const imgResult = buildImageEntryResult(cfb, target);
                recordImage(excelRow, colIdx, imgResult);
            }
        }
    } catch (err) {
        console.warn('Gagal mengekstrak gambar dari file Excel:', err);
    }

    return cellImages;
}

/**
 * Wrapper kompatibel untuk mengambil gambar pendukung utama per baris (1-based).
 */
export function extractImagesByRowFromXlsxBinary(bstr) {
    const cellImages = extractCellImagesFromXlsxBinary(bstr, null);
    const rowImages = {};
    Object.entries(cellImages).forEach(([row, bucket]) => {
        if (bucket.errors?.length > 0) {
            rowImages[row] = { error: bucket.errors[0] };
        } else if (bucket.soal) {
            rowImages[row] = bucket.soal;
        }
    });
    return rowImages;
}

function getRowField(normalizedRow, aliases) {
    for (const alias of aliases) {
        const key = alias.toLowerCase().trim();
        if (normalizedRow[key] !== undefined && normalizedRow[key] !== null && String(normalizedRow[key]).trim() !== '') {
            return normalizedRow[key];
        }
    }
    return undefined;
}

function parseDecimal(val, fallback = 0) {
    if (val === undefined || val === null || String(val).trim() === '') return fallback;
    const normalized = String(val).trim().replace(',', '.');
    const num = parseFloat(normalized);
    return Number.isFinite(num) ? num : fallback;
}

function normalizeJenisSoal(rawJenis) {
    if (!rawJenis) return 'pilihan_ganda';
    const cleaned = String(rawJenis)
        .trim()
        .toLowerCase()
        .replace(/[\s\-\/]+/g, '_');

    if (cleaned === 'pilihan_ganda_kompleks' || cleaned === 'pg_kompleks' || cleaned === 'pgk') {
        return 'pilihan_ganda_kompleks';
    }
    if (cleaned === 'benar_salah' || cleaned === 'benar_atau_salah' || cleaned === 'bs' || cleaned === 'b_s' || cleaned === 'true_false' || cleaned === 'tf') {
        return 'benar_salah';
    }
    if (
        cleaned === 'menjodohkan' ||
        cleaned === 'mencocokkan' ||
        cleaned === 'jodohkan' ||
        cleaned === 'cocokkan' ||
        cleaned === 'matching' ||
        cleaned === 'pasangan' ||
        cleaned === 'memasangkan'
    ) {
        return 'menjodohkan';
    }
    if (cleaned === 'esai' || cleaned === 'essay' || cleaned === 'uraian') {
        return 'esai';
    }
    return 'pilihan_ganda';
}

function normalizeBenarSalahKey(raw) {
    const val = String(raw ?? '').trim().toLowerCase();
    if (['benar', 'b', 'true', 't', 'ya', 'yes', '1'].includes(val)) return 'Benar';
    if (['salah', 's', 'false', 'f', 'tidak', 'no', '0'].includes(val)) return 'Salah';
    return null;
}

function parseMenjodohkanFromExcel(slotEntries, rawKunci, opsiImages = {}, pasanganImages = {}) {
    const kiri = [];
    const kanan = [];
    const kunciMap = {};
    const kiriImgMap = {};
    const kananImgMap = {};
    const seenKiri = new Set();
    let hasDuplicateKiri = false;

    const hasSlotContent = slotEntries.some(
        (entry, idx) => Boolean(String(entry || '').trim()) || Boolean(opsiImages[idx]?.dataUrl) || Boolean(pasanganImages[idx]?.dataUrl)
    );

    if (hasSlotContent) {
        slotEntries.forEach((rawEntry, idx) => {
            const str = String(rawEntry || '').trim();
            const leftImg = opsiImages[idx]?.dataUrl || null;
            const rightImg = pasanganImages[idx]?.dataUrl || null;
            if (!str && !leftImg && !rightImg) return;

            let left = '';
            let right = '';
            let isDistractor = false;

            const pairMatch = str.match(/^(.+?)\s*(?:=>|->|\|)\s*(.+)$/);
            const leftOnlyArrow = str.match(/^(.+?)\s*(?:=>|->|\|)\s*$/);
            const distractorMatch = str.match(/^(?:=>|->|\|)\s*(.+)$/);

            if (pairMatch) {
                left = pairMatch[1].trim();
                right = pairMatch[2].trim();
            } else if (leftOnlyArrow) {
                left = leftOnlyArrow[1].trim();
                if (rightImg) {
                    right = `Pilihan Kanan ${idx + 1}`;
                }
            } else if (distractorMatch) {
                isDistractor = true;
                right = distractorMatch[1].trim();
            } else if (!str && leftImg && rightImg) {
                left = `Item Kiri ${idx + 1}`;
                right = `Pilihan Kanan ${idx + 1}`;
            } else if (!str && !leftImg && rightImg) {
                isDistractor = true;
                right = `Pengecoh ${idx + 1}`;
            } else if (str && !rightImg && leftImg) {
                // Teks tanpa pemisah panah: abaikan bila tidak berpasangan
                return;
            }

            if (isDistractor) {
                if (right) {
                    if (!kanan.includes(right)) kanan.push(right);
                    const distImg = rightImg || leftImg;
                    if (distImg && !kananImgMap[right]) kananImgMap[right] = distImg;
                }
                return;
            }

            if (left && right) {
                if (seenKiri.has(left)) {
                    hasDuplicateKiri = true;
                } else {
                    seenKiri.add(left);
                    kiri.push(left);
                }
                if (!kanan.includes(right)) kanan.push(right);
                kunciMap[left] = right;
                if (leftImg && !kiriImgMap[left]) kiriImgMap[left] = leftImg;
                if (rightImg && !kananImgMap[right]) kananImgMap[right] = rightImg;
            }
        });
    } else {
        const fallbackEntries = String(rawKunci || '')
            .split(/[\r\n;]+/)
            .map((s) => s.trim())
            .filter(Boolean);

        fallbackEntries.forEach((str) => {
            const pairMatch = str.match(/^(.+?)\s*(?:=>|->|\|)\s*(.+)$/);
            if (pairMatch) {
                const left = pairMatch[1].trim();
                const right = pairMatch[2].trim();
                if (left && right) {
                    if (seenKiri.has(left)) {
                        hasDuplicateKiri = true;
                    } else {
                        seenKiri.add(left);
                        kiri.push(left);
                    }
                    if (!kanan.includes(right)) kanan.push(right);
                    kunciMap[left] = right;
                }
                return;
            }
            const distractorMatch = str.match(/^(?:=>|->|\|)\s*(.+)$/);
            if (distractorMatch) {
                const right = distractorMatch[1].trim();
                if (right && !kanan.includes(right)) {
                    kanan.push(right);
                }
            }
        });
    }

    const gambarOpsi =
        Object.keys(kiriImgMap).length > 0 || Object.keys(kananImgMap).length > 0
            ? { kiri: kiriImgMap, kanan: kananImgMap }
            : null;

    return { kiri, kanan, kunciMap, hasDuplicateKiri, gambarOpsi };
}

function resolveLetterShortcutKey(rawKey, opsiBySlot, cleanOptions) {
    const trimmed = String(rawKey ?? '').trim();
    if (!trimmed) return '';
    if (cleanOptions.includes(trimmed)) return trimmed;

    const letterMatch = trimmed.match(/^(?:opsi\s*)?([A-Za-z])$/);
    if (letterMatch) {
        const slotIdx = letterMatch[1].toUpperCase().charCodeAt(0) - 65;
        if (opsiBySlot[slotIdx]) {
            return opsiBySlot[slotIdx];
        }
    }
    return trimmed;
}

function normalizeLevelKognitif(rawLevel) {
    if (!rawLevel) return 'C1';
    const match = String(rawLevel).trim().toUpperCase().match(/C[1-6]/);
    return match ? match[0] : 'C1';
}

function parseUseAiGradingFromExcel(rawVal) {
    if (rawVal === undefined || rawVal === null || String(rawVal).trim() === '') {
        return true;
    }
    const normalized = String(rawVal).trim().toLowerCase();
    if (['tidak', 'no', 'false', '0', 'off', 'manual', 'nonaktif', 'koreksi manual', 'n'].includes(normalized)) {
        return false;
    }
    return true;
}

function parseUseLemmatizationFromExcel(rawVal) {
    if (rawVal === undefined || rawVal === null || String(rawVal).trim() === '') {
        return true;
    }
    const normalized = String(rawVal).trim().toLowerCase();
    if (['tidak', 'no', 'false', '0', 'off', 'nonaktif', 'tanpa', 'mati', 'n'].includes(normalized)) {
        return false;
    }
    return true;
}

export function buildMapelLookup(mapelList = []) {
    const mapelLookup = {};
    mapelList.forEach((m) => {
        if (!m || !m.id_mapel) return;
        const namaMapel = String(m.nama_mapel || '').trim();
        const tingkat = String(m.tingkat || '').trim();
        const namaLengkap = String(m.nama_lengkap || (tingkat ? `${namaMapel} (${tingkat})` : namaMapel)).trim();

        if (namaLengkap) mapelLookup[namaLengkap.toLowerCase()] = m.id_mapel;
        if (namaMapel) mapelLookup[namaMapel.toLowerCase()] = m.id_mapel;
        if (namaMapel && tingkat) {
            mapelLookup[`${namaMapel} (${tingkat})`.toLowerCase()] = m.id_mapel;
            mapelLookup[`${namaMapel} (kelas ${tingkat})`.toLowerCase()] = m.id_mapel;
            mapelLookup[`${namaMapel} - tingkat ${tingkat}`.toLowerCase()] = m.id_mapel;
        }
    });
    return mapelLookup;
}

export function parseBankSoalExcelRows(dataRows, mapelList = [], options = {}) {
    const { isGuru = false, rowImages = {}, cellImages = {}, defaultPaket = '' } = options;
    const mapelLookup = buildMapelLookup(mapelList);
    const mapelGroup = {};
    const skippedRows = [];

    dataRows.forEach((rawRow, idx) => {
        const excelRow = Number.isInteger(rawRow?.__rowNum__) ? rawRow.__rowNum__ + 1 : idx + 2;
        const normalizedRow = {};
        let hasAnyText = false;

        Object.entries(rawRow || {}).forEach(([k, v]) => {
            const key = String(k).toLowerCase().trim();
            normalizedRow[key] = v;
            if (
                v !== undefined &&
                v !== null &&
                String(v).trim() !== '' &&
                !key.startsWith('gambar pendukung') &&
                !key.startsWith('gambar opsi') &&
                !key.startsWith('gambar pasangan')
            ) {
                hasAnyText = true;
            }
        });

        const cellBucket = cellImages[excelRow] || null;
        const embeddedImg = cellBucket?.soal || rowImages[excelRow] || null;
        const opsiImgs = cellBucket?.opsi || {};
        const pasanganImgs = cellBucket?.pasangan || {};
        const hasAnyEmbeddedImg =
            Boolean(embeddedImg) ||
            Object.keys(opsiImgs).length > 0 ||
            Object.keys(pasanganImgs).length > 0 ||
            Boolean(cellBucket?.errors?.length);

        // Abaikan baris yang benar-benar kosong
        if (!hasAnyText && !hasAnyEmbeddedImg) {
            return;
        }

        if (cellBucket?.errors?.length > 0) {
            skippedRows.push(`Baris ${excelRow}: ${cellBucket.errors[0]}`);
            return;
        }

        if (embeddedImg?.error) {
            skippedRows.push(`Baris ${excelRow}: ${embeddedImg.error}`);
            return;
        }

        const rawMapel = getRowField(normalizedRow, [
            'mata pelajaran',
            'nama mata pelajaran',
            'nama_mapel',
            'nama mapel',
            'mapel',
        ]);
        const rawIdMapel = getRowField(normalizedRow, ['id_mapel', 'id mapel']);

        let resolvedId = null;
        if (rawMapel !== undefined) {
            const key = String(rawMapel).trim().toLowerCase();
            resolvedId = mapelLookup[key] || null;
            if (!resolvedId) {
                skippedRows.push(
                    isGuru
                        ? `Baris ${excelRow}: Mata Pelajaran '${rawMapel}' tidak ditemukan atau Anda tidak mengampu mata pelajaran ini.`
                        : `Baris ${excelRow}: Mata Pelajaran '${rawMapel}' tidak ditemukan.`
                );
                return;
            }
        } else if (rawIdMapel !== undefined) {
            resolvedId = parseInt(rawIdMapel, 10);
        }

        if (!resolvedId) {
            skippedRows.push(`Baris ${excelRow}: Kolom 'Mata Pelajaran' kosong.`);
            return;
        }

        const isiSoal = getRowField(normalizedRow, ['isi soal', 'isi_soal', 'pertanyaan', 'soal']);
        if (isiSoal === undefined || String(isiSoal).trim() === '') {
            skippedRows.push(`Baris ${excelRow}: Kolom 'Isi Soal' kosong.`);
            return;
        }

        const rawJenis = getRowField(normalizedRow, ['jenis soal', 'jenis_soal', 'tipe soal']);
        const jenisSoal = normalizeJenisSoal(rawJenis);

        const rawUseAiGrading = getRowField(normalizedRow, [
            'penilaian ai esai (ya/tidak)',
            'penilaian ai esai',
            'penilaian ai (ya/tidak)',
            'penilaian ai',
            'use_ai_grading',
            'use ai grading',
            'ai grading',
            'koreksi ai',
        ]);
        const useAiGrading = jenisSoal === 'esai' ? parseUseAiGradingFromExcel(rawUseAiGrading) : true;

        const rawUseLemmatization = getRowField(normalizedRow, [
            'lematisasi (ya/tidak)',
            'lematisasi',
            'lemmatisasi (ya/tidak)',
            'lemmatisasi',
            'use_lemmatization',
            'use lemmatization',
            'lemmatization',
        ]);
        const useLemmatization = jenisSoal === 'esai' ? parseUseLemmatizationFromExcel(rawUseLemmatization) : true;

        const rawKunciJawaban = getRowField(normalizedRow, ['kunci jawaban', 'kunci_jawaban', 'kunci']);
        const allowEmptyKunci = jenisSoal === 'menjodohkan' || (jenisSoal === 'esai' && !useAiGrading);
        if (!allowEmptyKunci && (rawKunciJawaban === undefined || String(rawKunciJawaban).trim() === '')) {
            skippedRows.push(`Baris ${excelRow}: Kolom 'Kunci Jawaban' kosong.`);
            return;
        }

        const rawTopik = getRowField(normalizedRow, ['topik materi', 'topik_materi', 'topik', 'materi']);
        const topikMateri = rawTopik !== undefined ? String(rawTopik).trim() : 'Umum';

        const rawPaket = getRowField(normalizedRow, [
            'paket soal (opsional)',
            'paket soal',
            'paket_soal',
            'kode paket',
            'nama paket',
            'paket',
        ]);
        const rowPaket = rawPaket !== undefined && String(rawPaket).trim() !== '' ? String(rawPaket).trim() : '';
        const fallbackPaket = defaultPaket ? String(defaultPaket).trim() : '';
        const paketSoal = rowPaket || fallbackPaket || null;

        const rawLevel = getRowField(normalizedRow, [
            'level kognitif bloom',
            'level kognitif',
            'level_kognitif',
            'level bloom',
            'bloom',
        ]);
        const levelKognitif = normalizeLevelKognitif(rawLevel);

        // Deteksi dinamis kolom Opsi A s/d Opsi Z (serta Gambar Opsi / Gambar Pasangan A s/d Z)
        const rawSlots = Array.from({ length: 26 }, (_, slotIdx) => {
            const lower = String.fromCharCode(97 + slotIdx);
            return getRowField(normalizedRow, [
                `opsi ${lower}`,
                `opsi_${lower}`,
                `pilihan ${lower}`,
                `pilihan_${lower}`,
            ]);
        });

        const opsi = [];
        const opsiBySlot = {};
        const pgGambarOpsi = {};

        rawSlots.forEach((rawVal, slotIdx) => {
            const text = rawVal !== undefined ? String(rawVal).trim() : '';
            const slotImg = opsiImgs[slotIdx]?.dataUrl || null;
            if (!text && !slotImg) return;

            const finalText = text || `Opsi ${String.fromCharCode(65 + slotIdx)}`;
            opsi.push(finalText);
            opsiBySlot[slotIdx] = finalText;
            if (slotImg) {
                pgGambarOpsi[finalText] = slotImg;
            }
        });

        let finalOpsiJawaban = opsi;
        let finalKunciJawaban = rawKunciJawaban !== undefined ? String(rawKunciJawaban).trim() : '';
        let finalGambarOpsi = null;

        if (jenisSoal === 'benar_salah') {
            const normalizedBs = normalizeBenarSalahKey(rawKunciJawaban);
            if (!normalizedBs) {
                skippedRows.push(`Baris ${excelRow}: Kunci Jawaban soal Benar Salah harus 'Benar' atau 'Salah' (ditemukan '${rawKunciJawaban}').`);
                return;
            }
            finalOpsiJawaban = ['Benar', 'Salah'];
            finalKunciJawaban = normalizedBs;
            finalGambarOpsi = null;
        } else if (jenisSoal === 'menjodohkan') {
            const parsedMatch = parseMenjodohkanFromExcel(rawSlots, rawKunciJawaban, opsiImgs, pasanganImgs);
            if (parsedMatch.hasDuplicateKiri) {
                skippedRows.push(`Baris ${excelRow}: Pernyataan sisi kiri pada soal Mencocokkan tidak boleh duplikat.`);
                return;
            }
            if (parsedMatch.kiri.length < 2) {
                skippedRows.push(`Baris ${excelRow}: Soal Mencocokkan membutuhkan minimal 2 pasangan dengan format 'Kiri => Kanan' pada Opsi A–E (atau pasangan gambar kiri & kanan).`);
                return;
            }
            finalOpsiJawaban = {
                kiri: parsedMatch.kiri,
                kanan: parsedMatch.kanan,
            };
            finalKunciJawaban = JSON.stringify(parsedMatch.kunciMap);
            finalGambarOpsi = parsedMatch.gambarOpsi;
        } else if (jenisSoal === 'pilihan_ganda') {
            finalKunciJawaban = resolveLetterShortcutKey(finalKunciJawaban, opsiBySlot, opsi);
            finalGambarOpsi = Object.keys(pgGambarOpsi).length > 0 ? pgGambarOpsi : null;
        } else if (jenisSoal === 'pilihan_ganda_kompleks') {
            const resolvedKeys = finalKunciJawaban
                .split(',')
                .map((part) => resolveLetterShortcutKey(part, opsiBySlot, opsi))
                .filter(Boolean);
            finalKunciJawaban = resolvedKeys.join(', ');
            finalGambarOpsi = Object.keys(pgGambarOpsi).length > 0 ? pgGambarOpsi : null;
        }

        const rawKeywords = getRowField(normalizedRow, [
            'kata kunci penilaian ai',
            'kata kunci penilaian ai (satu per baris / pisah koma)',
            'kata kunci ai',
            'kata kunci',
            'keywords',
            'keyword',
        ]);
        let keywords = [];
        if (rawKeywords !== undefined) {
            keywords = String(rawKeywords)
                .split(/[\r\n,]+/)
                .map((s) => s.trim())
                .filter(Boolean);
        }

        const rawRuleWeight = getRowField(normalizedRow, [
            'bobot aturan (rule-based)',
            'bobot aturan',
            'rule_weight',
            'rule weight',
        ]);
        const rawLsaWeight = getRowField(normalizedRow, [
            'bobot makna (lsa)',
            'bobot makna',
            'lsa_weight',
            'lsa weight',
        ]);
        const rawTgate = getRowField(normalizedRow, [
            'ambang minimal kata kunci / tgate (%)',
            'ambang minimal kata kunci (%)',
            'ambang minimal kata kunci',
            'tgate (%)',
            'tgate',
        ]);
        const rawRequiredKeywordsCount = getRowField(normalizedRow, [
            'target minimal kata kunci (opsional)',
            'target minimal kata kunci',
            'required_keywords_count',
            'required keywords count',
        ]);
        const rawMathSteps = getRowField(normalizedRow, [
            'langkah matematis (opsional)',
            'langkah matematis',
            'math_steps',
            'math steps',
        ]);
        const rawMathWeight = getRowField(normalizedRow, [
            'bobot matematika (sympy)',
            'bobot matematika / sympy (opsional)',
            'bobot matematika',
            'math_weight',
            'math weight',
        ]);

        let mathSteps = null;
        if (rawMathSteps !== undefined) {
            const parsedSteps = String(rawMathSteps)
                .split(/[\r\n]+/)
                .map((s) => s.trim())
                .filter(Boolean);
            if (parsedSteps.length > 0) {
                mathSteps = parsedSteps;
            }
        }

        const parsedRequiredCount =
            rawRequiredKeywordsCount !== undefined && String(rawRequiredKeywordsCount).trim() !== ''
                ? parseInt(String(rawRequiredKeywordsCount).trim(), 10)
                : null;

        if (!mapelGroup[resolvedId]) mapelGroup[resolvedId] = [];

        mapelGroup[resolvedId].push({
            isi_soal: String(isiSoal).trim(),
            jenis_soal: jenisSoal,
            kunci_jawaban: finalKunciJawaban,
            use_ai_grading: useAiGrading,
            use_lemmatization: useLemmatization,
            topik_materi: topikMateri,
            paket_soal: paketSoal,
            level_kognitif: levelKognitif,
            opsi_jawaban: finalOpsiJawaban,
            gambar_opsi: finalGambarOpsi,
            gambar_soal_base64: embeddedImg?.dataUrl || null,
            keywords,
            rule_weight: parseDecimal(rawRuleWeight, 0),
            lsa_weight: parseDecimal(rawLsaWeight, 0),
            tgate: parseDecimal(rawTgate, 0),
            required_keywords_count: Number.isFinite(parsedRequiredCount) && parsedRequiredCount > 0 ? parsedRequiredCount : null,
            math_steps: mathSteps,
            math_weight: parseDecimal(rawMathWeight, 0),
        });
    });

    return { mapelGroup, skippedRows };
}
