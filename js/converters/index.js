'use strict';

// =========================================================================
// MOTORE DI CONVERSIONE (SINGOLO & BATCH STREAMING SALVA-MEMORIA)
// =========================================================================
const CONVERTERS = {
    'doc': (p) => convertOffice('doc', p),
    'pptx': (p) => convertOffice('pptx', p),
    'jpg': (p) => convertToImages('jpg', p),
    'png': (p) => convertToImages('png', p),
    'single-image': convertToSingleImage,
    'html': convertToHtml,
    'txt': convertToText,
    'md': convertToMarkdown,
    'json': convertToJson
};

const yieldToMain = () => new Promise(resolve => setTimeout(resolve, 0));

let progressScope = { base: 0, span: 1 };

async function startConversion() {
    if (state.busy) return;
    const isBatch = state.batchFiles.length > 1;
    if (!isBatch && !state.pdfDoc) return;

    const tool = state.currentTool;
    try {
        assertLibraries(tool);
        if (isBatch && typeof JSZip === 'undefined') {
            throw new Error('JSZip non è disponibile (necessario per raccogliere la conversione multipla in ZIP).');
        }
    } catch (err) {
        showToast(err.message, 'error');
        checkExternalLibraries();
        return;
    }

    if (isBatch) {
        await runBatchConversion(tool);
        return;
    }

    const pages = Array.from(state.selected).sort((a, b) => a - b);
    if (!pages.length) {
        showToast('Seleziona almeno una pagina.', 'error');
        return;
    }

    state.busy = true;
    state.cancelRequested = false;
    progressScope = { base: 0, span: 1 };
    clearResult();
    showView('view-processing');
    updateProgress(2, 'Preparazione…');
    try {
        await state.thumbQueue;
        const result = await CONVERTERS[tool.id](pages);
        updateProgress(100, 'Completato!');
        showResult(result);
    } catch (err) {
        if (err instanceof CancelError) {
            showToast('Conversione annullata.', 'info');
        } else {
            console.error(err);
            showToast('Errore durante la conversione: ' + (err?.message || 'errore imprevisto'), 'error');
        }
        showView('view-workspace');
    } finally {
        state.busy = false;
    }
}

/**
 * Conversione multi-PDF sequenziale con rilascio immediato della RAM:
 * apre un PDF alla volta, lo converte, lo inserisce nello ZIP finale e distrugge il documento prima del successivo.
 */
async function runBatchConversion(tool) {
    const files = state.batchFiles.slice();
    const rangeStr = $('opt-page-range')?.value || 'tutte';

    state.busy = true;
    state.cancelRequested = false;
    clearResult();
    showView('view-processing');
    updateProgress(1, `Avvio conversione di ${files.length} file PDF…`);

    const masterZip = new JSZip();
    const usedNames = new Set();
    const batchItems = [];
    let skipped = 0;

    try {
        for (let fIdx = 0; fIdx < files.length; fIdx++) {
            checkCancel();
            const file = files[fIdx];
            progressScope = {
                base: (fIdx / files.length) * 90,
                span: (1 / files.length) * 0.90
            };
            updateProgress(progressScope.base + 1, `[${fIdx + 1}/${files.length}] Apertura di ${file.name}…`);

            let doc = null;
            try {
                doc = await openPdfDocumentFromFile(file);
                state.pdfDoc = doc;
                state.pdfFile = file;
                state.baseFilename = sanitizeBaseName(file.name);
                state.fontCache.clear();

                const pages = parsePageRange(rangeStr, doc.numPages);
                if (!pages.length) {
                    skipped++;
                    continue;
                }

                const res = await CONVERTERS[tool.id](pages);
                let outName = res.filename;
                let dupIdx = 2;
                while (usedNames.has(outName.toLowerCase())) {
                    const dot = res.filename.lastIndexOf('.');
                    outName = dot > 0
                        ? `${res.filename.slice(0, dot)}_${dupIdx}${res.filename.slice(dot)}`
                        : `${res.filename}_${dupIdx}`;
                    dupIdx++;
                }
                usedNames.add(outName.toLowerCase());

                const alreadyCompressed = /\.(docx|pptx|zip|jpg|jpeg|png)$/i.test(outName);
                masterZip.file(outName, res.blob, { compression: alreadyCompressed ? 'STORE' : 'DEFLATE' });
                if (batchItems.length < 40) {
                    batchItems.push({ filename: outName, size: res.blob.size, blob: res.blob });
                }
            } finally {
                state.pdfDoc = null;
                state.pdfFile = null;
                state.fontCache.clear();
                if (doc) {
                    try { await doc.destroy(); } catch (_) {}
                }
                await yieldToMain();
            }
        }

        if (!usedNames.size) {
            throw new Error('Nessuna pagina valida trovata nei file selezionati.');
        }

        progressScope = { base: 0, span: 1 };
        updateProgress(91, 'Creazione archivio ZIP finale…');
        const zipBlob = await generateZip(masterZip, 'application/zip');
        updateProgress(100, 'Completato!');

        showResult({
            blob: zipBlob,
            filename: `ilovepdf_local_${tool.id}_${usedNames.size}_file.zip`,
            subtitle: `${plural(usedNames.size, 'file convertito', 'file convertiti')} in ${tool.short} · Archivio ZIP da ${formatBytes(zipBlob.size)}`,
            note: skipped ? `${plural(skipped, 'file ignorato', 'file ignorati')} perché non contenevano le pagine richieste.` : '',
            buttonText: `Scarica tutto (.zip · ${usedNames.size} file)`,
            previewType: 'batch',
            batchItems
        });
    } catch (err) {
        if (err instanceof CancelError) {
            showToast('Conversione batch annullata.', 'info');
        } else {
            console.error(err);
            showToast('Errore durante il batch: ' + (err?.message || 'errore imprevisto'), 'error');
        }
        showView('view-workspace');
    } finally {
        progressScope = { base: 0, span: 1 };
        state.busy = false;
    }
}

async function forEachPage(pages, label, fn) {
    for (let i = 0; i < pages.length; i++) {
        checkCancel();
        const localPct = 5 + (i / pages.length) * 85;
        const globalPct = progressScope.base + localPct * progressScope.span;
        const prefix = state.batchFiles.length > 1 && state.pdfFile ? `[${state.pdfFile.name}] ` : '';
        updateProgress(globalPct, `${prefix}${label}: pagina ${pages[i]} (${i + 1} di ${pages.length})`);

        const page = await state.pdfDoc.getPage(pages[i]);
        try {
            await fn(page, pages[i], i);
        } finally {
            page.cleanup();
        }

        // Pulizia periodica delle cache interne di PDF.js su documenti molto lunghi + respiro al Garbage Collector
        if ((i + 1) % 20 === 0 && state.pdfDoc?.cleanup) {
            try { state.pdfDoc.cleanup(); } catch (_) {}
        }
        await yieldToMain();
    }
    checkCancel();
}

function generateZip(zip, mimeType) {
    return zip.generateAsync(
        { type: 'blob', mimeType, compression: 'DEFLATE', compressionOptions: { level: 6 }, streamFiles: true },
        meta => updateProgress(91 + meta.percent * 0.08, 'Compressione del file…')
    );
}
