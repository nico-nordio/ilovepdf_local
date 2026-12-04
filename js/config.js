'use strict';

// =========================================================================
// CONFIGURAZIONE TAILWIND
// =========================================================================
if (typeof tailwind !== 'undefined') {
    tailwind.config = {
        theme: {
            extend: {
                fontFamily: { sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'] },
                colors: { brand: { DEFAULT: '#e5322d', hover: '#c8231e', light: '#fef2f2' } }
            }
        }
    };
}

// =========================================================================
// CONFIGURAZIONE LIBRERIE — per l'uso offline sostituire con:
//   pdfWorkerSrc: './libs/pdf.worker.min.js', cMapUrl: './libs/cmaps/', standardFontDataUrl: './libs/standard_fonts/'
// =========================================================================
const LIB_CONFIG = {
    pdfWorkerSrc: 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js',
    cMapUrl: 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/cmaps/',
    standardFontDataUrl: 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/standard_fonts/'
};

if (typeof pdfjsLib !== 'undefined') {
    pdfjsLib.GlobalWorkerOptions.workerSrc = LIB_CONFIG.pdfWorkerSrc;
}

// =========================================================================
// COSTANTI GLOBALI
// =========================================================================
const PT_EMU = 12700; // 1 punto tipografico = 12700 EMU (Office)
const CTRL_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\uFFFE\uFFFF]/g;
const MAX_PREVIEWS = 12;
const MAX_RESIDENT_THUMBS = 180; // Limite LRU miniature contemporanee in RAM (supporta PDF da 2000+ pagine)

// =========================================================================
// DEFINIZIONE STRUMENTI
// =========================================================================
const ICONS = {
    doc: '<svg class="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/></svg>',
    pptx: '<svg class="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 12l3-3 3 3 4-4M8 21l4-4 4 4M3 4h18M4 4h16v12a1 1 0 01-1 1H5a1 1 0 01-1-1V4z"/></svg>',
    jpg: '<svg class="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"/></svg>',
    png: '<svg class="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z"/><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 13a3 3 0 11-6 0 3 3 0 016 0z"/></svg>',
    single: '<svg class="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 5a1 1 0 011-1h14a1 1 0 011 1v4H4V5zm0 6h16v8a1 1 0 01-1 1H5a1 1 0 01-1-1v-8z"/></svg>',
    txt: '<svg class="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6h16M4 12h16M4 18h7"/></svg>',
    html: '<svg class="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 20l4-16m4 4l4 4-4 4M6 16l-4-4 4-4"/></svg>',
    md: '<svg class="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 8h10M7 12h4m1 8l-4-4H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-3l-4 4z"/></svg>',
    json: '<svg class="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 4c-2 0-2 2-2 4s-2 4-2 4 2 2 2 4 0 4 2 4m8-16c2 0 2 2 2 4s2 4 2 4-2 2-2 4 0 4-2 4"/></svg>'
};

const WORD_FLOW_INFO = `
    <div class="p-4 rounded-2xl bg-blue-50 border border-blue-200 text-xs text-blue-900 leading-relaxed space-y-2">
        <p class="font-bold text-blue-950 text-sm">✓ Vero documento Word fedele e modificabile</p>
        <p>Ricostruisce <strong>container colorati</strong>, foto + testo affiancati, <strong>linee divisorie</strong>, colonne, tabelle native, elenchi e paragrafi a flusso mantenendo colori, font e proporzioni originali.</p>
        <p class="text-blue-800/80">Per brochure pubblicitarie o moduli con curve vettoriali complesse puoi anche scegliere <strong>Layout esatto (Ibrido)</strong>.</p>
    </div>`;

const PPTX_ELEMENTS_INFO = `
    <div class="p-4 rounded-2xl bg-orange-50 border border-orange-200 text-xs text-orange-900 leading-relaxed space-y-2">
        <p class="font-bold text-orange-950 text-sm">✓ Slide ad oggetti separati modificabili</p>
        <p>Container colorati, linee, foto e testi diventano <strong>forme, immagini e caselle di testo indipendenti</strong> in PowerPoint, spostabili e ricolorabili singolarmente.</p>
        <p class="text-orange-800/80">Se il PDF contiene grafici vettoriali complessi o sfumature, puoi scegliere <strong>Layout esatto (Ibrido)</strong>.</p>
    </div>`;

const HTML_SEMANTIC_INFO = `
    <div class="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-900 leading-relaxed space-y-2">
        <p class="font-bold text-rose-950 text-sm">✓ HTML5 + CSS pulito e strutturato</p>
        <p>Ricostruisce container, colonne flexbox, divisori colorati, tabelle <code>&lt;table&gt;</code>, immagini <code>&lt;img&gt;</code>, titoli ed elenchi realmente modificabili.</p>
    </div>`;

const HTML_EXACT_INFO = `
    <div class="p-4 rounded-2xl bg-gray-50 border border-gray-200 text-xs text-gray-700 leading-relaxed">
        Un unico file <code>.html</code> apribile ovunque: pagine identiche al PDF al pixel con testo selezionabile, copiabile e ricercabile (Ctrl+F).
    </div>`;

const OFFICE_INFO = (kind) => `
    <div class="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 leading-relaxed space-y-2">
        <p class="font-bold text-emerald-950 text-sm">✓ Identico al PDF al pixel e testo modificabile</p>
        <p>Impaginazione, foto, colori e grafica restano su un livello di sfondo ad alta risoluzione, mentre tutte le scritte diventano <strong>testo ${kind} modificabile</strong>.</p>
    </div>`;

const TOOLS = [
    {
        id: 'doc', group: 'office', name: 'PDF in Word', short: 'Word', ext: 'docx', needsZip: true, raster: true,
        colorBg: 'bg-blue-100', colorText: 'text-blue-600', icon: ICONS.doc,
        desc: 'Documento Word nativo modificabile (container, colonne, tabelle, foto e testo a flusso) o layout ibrido.',
        info: WORD_FLOW_INFO
    },
    {
        id: 'pptx', group: 'office', name: 'PDF in PowerPoint', short: 'PowerPoint', ext: 'pptx', needsZip: true, raster: true,
        colorBg: 'bg-orange-100', colorText: 'text-orange-600', icon: ICONS.pptx,
        desc: 'Slide con forme, linee, immagini e caselle di testo separate e modificabili.',
        info: PPTX_ELEMENTS_INFO
    },
    {
        id: 'jpg', group: 'image', name: 'PDF in JPG', short: 'JPG', ext: 'jpg', raster: true,
        colorBg: 'bg-amber-100', colorText: 'text-amber-600', icon: ICONS.jpg,
        desc: 'Ogni pagina in un\'immagine JPG ad alta qualità, singola o raccolta in ZIP.'
    },
    {
        id: 'png', group: 'image', name: 'PDF in PNG', short: 'PNG', ext: 'png', raster: true,
        colorBg: 'bg-yellow-100', colorText: 'text-yellow-700', icon: ICONS.png,
        desc: 'Pagine in PNG nitido e senza perdita di qualità.'
    },
    {
        id: 'single-image', group: 'image', name: 'PDF in Immagine unica', short: 'Img unica', ext: 'png', raster: true,
        colorBg: 'bg-purple-100', colorText: 'text-purple-600', icon: ICONS.single,
        desc: 'Tutte le pagine selezionate unite in un\'unica immagine PNG verticale.'
    },
    {
        id: 'html', group: 'text', name: 'PDF in HTML', short: 'HTML', ext: 'html', raster: true,
        colorBg: 'bg-rose-100', colorText: 'text-rose-600', icon: ICONS.html,
        desc: 'HTML5 semantico modificabile (container, tabelle, foto) oppure vista identica al PDF.',
        info: HTML_SEMANTIC_INFO
    },
    {
        id: 'txt', group: 'text', name: 'PDF in Testo', short: 'TXT', ext: 'txt',
        colorBg: 'bg-slate-200', colorText: 'text-slate-700', icon: ICONS.txt,
        desc: 'Estrai il testo strutturato con paragrafi, colonne e divisori ricostruiti.'
    },
    {
        id: 'md', group: 'text', name: 'PDF in Markdown', short: 'Markdown', ext: 'md',
        colorBg: 'bg-emerald-100', colorText: 'text-emerald-600', icon: ICONS.md,
        desc: 'Markdown con titoli, tabelle GFM, divisori ed elenchi puntati.'
    },
    {
        id: 'json', group: 'text', name: 'PDF in JSON', short: 'JSON', ext: 'json',
        colorBg: 'bg-cyan-100', colorText: 'text-cyan-600', icon: ICONS.json,
        desc: 'Metadati, blocchi semantici (titoli, tabelle, liste) e coordinate in JSON.'
    }
];

const TOOL_GROUPS = [
    { id: 'office', title: 'Da PDF a Office', subtitle: 'Fedeli al 100% e modificabili' },
    { id: 'image', title: 'Da PDF a immagine', subtitle: 'Alta risoluzione' },
    { id: 'text', title: 'Da PDF a testo e web', subtitle: 'Contenuti strutturati' }
];
