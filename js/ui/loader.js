'use strict';

// =========================================================================
// CARICAMENTO FILE (SINGOLO & MULTI-PDF BATCH AD ALTA CAPACITÀ)
// =========================================================================
function setupGlobalDrop() {
    const overlay = $('drop-overlay');
    const hasFiles = (e) => Array.from(e.dataTransfer?.types || []).includes('Files');
    let depth = 0;

    window.addEventListener('dragenter', e => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        depth++;
        overlay.classList.remove('hidden');
    });
    window.addEventListener('dragover', e => {
        if (hasFiles(e)) e.preventDefault();
    });
    window.addEventListener('dragleave', e => {
        if (!hasFiles(e)) return;
        depth = Math.max(0, depth - 1);
        if (!depth) overlay.classList.add('hidden');
    });
    window.addEventListener('drop', e => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        depth = 0;
        overlay.classList.add('hidden');
        if (state.busy) {
            showToast('Attendi la fine della conversione in corso.', 'info');
            return;
        }
        const files = Array.from(e.dataTransfer.files || []);
        if (files.length) {
            const inWorkspace = !$('view-workspace').classList.contains('hidden');
            loadPdfFiles(files, { append: inWorkspace });
        }
    });
}

function handleFileSelect(event) {
    const files = Array.from(event.target.files || []);
    const append = state.appendNextPick;
    state.appendNextPick = false;
    event.target.value = '';
    if (files.length) loadPdfFiles(files, { append });
}

function isPdfFile(file) {
    return file && (file.type === 'application/pdf' || /\.pdf$/i.test(file.name));
}

function sanitizeBaseName(name) {
    return String(name || '').replace(/\.pdf$/i, '').replace(/[\\/:*?"<>|]+/g, '_') || 'documento';
}

/**
 * Apre un File PDF restituendo l'istanza PDFDocumentProxy di PDF.js.
 * Il buffer viene trasferito al Web Worker liberando la memoria del main thread.
 */
async function openPdfDocumentFromFile(file) {
    const buffer = await file.arrayBuffer();
    const loadingTask = pdfjsLib.getDocument({
        data: new Uint8Array(buffer),
        cMapUrl: LIB_CONFIG.cMapUrl,
        cMapPacked: true,
        standardFontDataUrl: LIB_CONFIG.standardFontDataUrl,
        maxImageSize: 33554432,
        isEvalSupported: false
    });
    loadingTask.onPassword = (updatePassword, reason) => {
        const wrong = reason === pdfjsLib.PasswordResponses.INCORRECT_PASSWORD;
        const pw = window.prompt(
            wrong
                ? `Password errata per "${file.name}", riprova:`
                : `Il file "${file.name}" è protetto. Inserisci la password:`
        );
        if (pw === null) loadingTask.destroy();
        else updatePassword(pw);
    };
    return loadingTask.promise;
}

/**
 * Gestisce il caricamento di uno o più file PDF:
 * - 1 file: apre l'area di lavoro interattiva con le miniature pagina per pagina;
 * - 2+ file: attiva la modalità Batch a memoria piatta (nessun PDF resta aperto contemporaneamente).
 */
async function loadPdfFiles(inputFiles, { append = false } = {}) {
    const valid = inputFiles.filter(isPdfFile);
    if (!valid.length) {
        showToast('Seleziona almeno un file PDF valido.', 'error');
        return;
    }
    if (valid.length < inputFiles.length) {
        showToast(`Ignorati ${inputFiles.length - valid.length} file non PDF.`, 'info');
    }
    try {
        assertLibraries();
    } catch (err) {
        showToast(err.message, 'error');
        checkExternalLibraries();
        return;
    }

    // Costruisci l'elenco risultante di file
    let combined = [];
    if (append) {
        const existing = state.batchFiles.length ? state.batchFiles.slice() : (state.pdfFile ? [state.pdfFile] : []);
        combined = [...existing];
        for (const f of valid) {
            const dup = combined.some(e => e.name === f.name && e.size === f.size && e.lastModified === f.lastModified);
            if (!dup) combined.push(f);
        }
    } else {
        combined = valid;
    }

    if (combined.length === 1) {
        await loadSinglePdfFile(combined[0]);
    } else {
        enterBatchMode(combined);
    }
}

async function loadSinglePdfFile(file) {
    try {
        showToast('Apertura del PDF…', 'info');
        const pdfDoc = await openPdfDocumentFromFile(file);

        disposeDocument();
        state.batchFiles = [];
        state.pdfFile = file;
        state.pdfDoc = pdfDoc;
        state.baseFilename = sanitizeBaseName(file.name);
        state.selected = new Set(Array.from({ length: pdfDoc.numPages }, (_, i) => i + 1));

        $('ws-filename').textContent = file.name;
        $('ws-filemeta').textContent = `${plural(pdfDoc.numPages, 'pagina', 'pagine')} · ${formatBytes(file.size)}`;
        $('opt-page-range').value = 'tutte';

        $('single-pdf-panel').classList.remove('hidden');
        $('batch-pdf-panel').classList.add('hidden');

        buildThumbnailGrid();
        updateWorkspaceToolUI();
        updateSelectionInfo();
        showView('view-workspace');
    } catch (err) {
        console.error(err);
        const msg = err?.name === 'PasswordException'
            ? 'Apertura annullata: password necessaria.'
            : 'Impossibile leggere il PDF: potrebbe essere danneggiato o protetto.';
        showToast(msg, 'error');
    }
}

function enterBatchMode(files) {
    disposeDocument();
    state.batchFiles = files;
    state.baseFilename = 'conversione_batch';
    $('opt-page-range').value = 'tutte';
    renderBatchWorkspace();
    updateWorkspaceToolUI();
    showView('view-workspace');
}

function renderBatchWorkspace() {
    const files = state.batchFiles;
    const totalBytes = files.reduce((s, f) => s + (f.size || 0), 0);
    $('ws-filename').textContent = `${plural(files.length, 'file PDF caricato', 'file PDF caricati')} (Modalità Batch)`;
    $('ws-filemeta').textContent = `Dimensione totale: ${formatBytes(totalBytes)} · Elaborazione sequenziale salva-memoria`;

    $('single-pdf-panel').classList.add('hidden');
    $('batch-pdf-panel').classList.remove('hidden');

    $('batch-files-list').innerHTML = files.map((f, idx) => `
        <div class="flex items-center justify-between gap-3 p-3.5 bg-white rounded-2xl border border-gray-200/90 shadow-sm">
            <div class="flex items-center gap-3 min-w-0">
                <span class="w-9 h-9 rounded-xl bg-brand-light text-brand font-extrabold text-xs flex items-center justify-center shrink-0">${idx + 1}</span>
                <div class="min-w-0">
                    <p class="text-sm font-bold text-gray-900 truncate">${escapeHtml(f.name)}</p>
                    <p class="text-xs text-gray-500">${formatBytes(f.size)}</p>
                </div>
            </div>
            <button type="button" onclick="removeBatchFile(${idx})" class="px-2.5 py-1.5 text-xs font-bold text-gray-500 hover:text-red-600 hover:bg-red-50 rounded-lg shrink-0" title="Rimuovi file">Rimuovi</button>
        </div>
    `).join('');
}

async function removeBatchFile(index) {
    if (state.busy) return;
    state.batchFiles.splice(index, 1);
    if (state.batchFiles.length === 0) {
        resetAll();
    } else if (state.batchFiles.length === 1) {
        const remaining = state.batchFiles[0];
        state.batchFiles = [];
        await loadSinglePdfFile(remaining);
    } else {
        renderBatchWorkspace();
        updateWorkspaceToolUI();
    }
}

function disposeDocument() {
    state.docToken++;
    if (state.thumbObserver) {
        state.thumbObserver.disconnect();
        state.thumbObserver = null;
    }
    revokeUrls(state.thumbUrls);
    state.loadedThumbs = [];
    if ($('thumbnails-grid')) $('thumbnails-grid').innerHTML = '';
    state.fontCache.clear();
    clearResult();
    if (state.pdfDoc) {
        const old = state.pdfDoc;
        state.pdfDoc = null;
        state.thumbQueue.finally(() => {
            try { old.destroy(); } catch (_) {}
        });
    }
    state.thumbQueue = Promise.resolve();
    state.pdfFile = null;
    state.selected = new Set();
    state.lastClicked = null;
}

function resetAll() {
    if (state.busy) return;
    disposeDocument();
    state.batchFiles = [];
    state.baseFilename = 'documento';
    $('opt-page-range').value = 'tutte';
    selectTool(state.currentTool.id);
}
