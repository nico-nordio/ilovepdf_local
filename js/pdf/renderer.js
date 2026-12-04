'use strict';

// =========================================================================
// VERIFICA LIBRERIE ESTERNE
// =========================================================================
function checkExternalLibraries() {
    const missing = [];
    if (typeof pdfjsLib === 'undefined') missing.push('PDF.js');
    if (typeof JSZip === 'undefined') missing.push('JSZip');
    if (typeof tailwind === 'undefined') {
        missing.push('Tailwind CSS');
        if (!$('tw-fallback')) {
            const st = document.createElement('style');
            st.id = 'tw-fallback';
            st.textContent = '.hidden{display:none!important}';
            document.head.appendChild(st);
        }
    }
    const banner = $('offline-banner');
    if (!missing.length) {
        banner.classList.add('hidden');
        return;
    }
    $('offline-banner-text').innerHTML = `<strong>Librerie non raggiungibili: ${missing.join(', ')}.</strong> ` +
        (navigator.onLine ? 'Controlla la connessione o eventuali blocchi del firewall.' : 'Sei offline.') +
        ' Per l\'uso 100% offline salva le librerie nella cartella <code>./libs/</code> come spiegato in <code>README.md</code> e in <code>js/config.js</code>.';
    banner.classList.remove('hidden');
}

function assertLibraries(tool) {
    if (typeof pdfjsLib === 'undefined') {
        throw new Error('PDF.js non è disponibile. Connettiti a Internet o usa i file locali in ./libs/.');
    }
    if (tool && tool.needsZip && typeof JSZip === 'undefined') {
        throw new Error('JSZip non è disponibile (serve per .docx/.pptx/.zip). Connettiti a Internet o usa ./libs/jszip.min.js.');
    }
}

// =========================================================================
// RENDERING PDF SU CANVAS
// =========================================================================
async function renderPageToCanvas(page, scale) {
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport }).promise;
    return canvas;
}

/**
 * Soppressione del testo durante il rendering: PDF.js disegna i glifi con fillText/strokeText.
 * Durante run() il testo orizzontale non viene disegnato, così si ottiene lo "sfondo" della pagina
 * (foto, grafica, colori) su cui posizionare il testo modificabile. Il testo ruotato resta nell'immagine.
 */
const TextSuppressor = (() => {
    const Ctx = (typeof window !== 'undefined') ? window.CanvasRenderingContext2D : undefined;
    if (!Ctx || !Ctx.prototype.getTransform) return { run: (fn) => fn() };
    const proto = Ctx.prototype;
    const origFill = proto.fillText;
    const origStroke = proto.strokeText;
    let depth = 0;
    const upright = (ctx) => {
        const m = ctx.getTransform();
        const s = Math.max(Math.abs(m.a), Math.abs(m.d)) || 1;
        return m.a > 0 && m.d > 0 && Math.abs(m.b) < s * 0.03 && Math.abs(m.c) < s * 0.03;
    };
    proto.fillText = function (...args) {
        if (depth > 0 && upright(this)) return;
        return origFill.apply(this, args);
    };
    proto.strokeText = function (...args) {
        if (depth > 0 && upright(this)) return;
        return origStroke.apply(this, args);
    };
    return {
        async run(fn) {
            depth++;
            try {
                return await fn();
            } finally {
                depth--;
            }
        }
    };
})();
