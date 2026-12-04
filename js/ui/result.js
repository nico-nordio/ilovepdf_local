'use strict';

// =========================================================================
// VISTA RISULTATO E ANTEPRIMA (TESTO, IMMAGINI & ARCHIVIO BATCH)
// =========================================================================
function clearResult() {
    revokeUrls(state.resultUrls);
    state.result = null;
    if ($('result-preview-content')) $('result-preview-content').innerHTML = '';
}

function showResult(result) {
    state.result = result;
    $('result-subtitle').textContent = result.subtitle;
    const note = $('result-note');
    note.textContent = result.note || '';
    note.classList.toggle('hidden', !result.note);
    $('btn-download-main-text').textContent = result.buttonText;
    $('btn-download-main').onclick = () => {
        triggerDownload(result.blob, result.filename);
        showToast('Download avviato!', 'success');
    };

    const box = $('result-preview-content');
    box.innerHTML = '';
    const copyBtn = $('btn-copy-text');

    if (result.previewType === 'text') {
        copyBtn.classList.remove('hidden');
        const pre = document.createElement('pre');
        pre.className = 'w-full max-h-[28rem] overflow-auto bg-gray-900 text-gray-100 p-4 rounded-xl text-xs font-mono leading-relaxed whitespace-pre-wrap break-words';
        const text = result.text || '(Nessun testo rilevato: il PDF potrebbe essere una scansione. Prova PDF in Word o in JPG.)';
        pre.textContent = text.length > 100000 ? text.slice(0, 100000) + '\n\n… anteprima troncata: scarica il file completo.' : text;
        box.appendChild(pre);
    } else if (result.previewType === 'batch') {
        copyBtn.classList.add('hidden');
        const list = document.createElement('div');
        list.className = 'space-y-2 max-h-[28rem] overflow-y-auto pr-1';
        for (const item of (result.batchItems || [])) {
            const row = document.createElement('div');
            row.className = 'flex items-center justify-between gap-3 p-3 bg-gray-50 rounded-xl border border-gray-200/80';
            row.innerHTML = `
                <div class="min-w-0">
                    <p class="text-sm font-bold text-gray-900 truncate">${escapeHtml(item.filename)}</p>
                    <p class="text-xs text-gray-500">${formatBytes(item.size)}</p>
                </div>`;
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'px-3 py-1.5 bg-white hover:bg-gray-100 border border-gray-300 rounded-lg text-xs font-bold shrink-0';
            btn.textContent = 'Scarica';
            btn.onclick = () => triggerDownload(item.blob, item.filename);
            row.appendChild(btn);
            list.appendChild(row);
        }
        box.appendChild(list);
    } else {
        copyBtn.classList.add('hidden');
        const grid = document.createElement('div');
        grid.className = result.images.length === 1 ? 'flex justify-center' : 'grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4';
        for (const img of result.images) {
            const url = URL.createObjectURL(img.blob);
            state.resultUrls.push(url);
            const card = document.createElement('div');
            card.className = 'bg-gray-50 rounded-xl p-2.5 border border-gray-200/80 flex flex-col gap-2 max-w-full';
            card.innerHTML = `<img src="${url}" alt="${escapeHtml(img.filename)}" loading="lazy" class="w-full max-h-[28rem] object-contain rounded-lg bg-white shadow-sm">
                <div class="flex items-center justify-between gap-2"><span class="text-xs font-semibold text-gray-600 truncate">${escapeHtml(img.filename)}</span></div>`;
            if (!img.noDownload) {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'px-2.5 py-1 bg-white hover:bg-gray-100 border border-gray-300 rounded-lg text-xs font-bold shrink-0';
                btn.textContent = 'Scarica';
                btn.onclick = () => triggerDownload(img.fullBlob || img.blob, img.filename);
                card.lastElementChild.appendChild(btn);
            }
            grid.appendChild(card);
        }
        box.appendChild(grid);
    }
    showView('view-result');
}

async function copyPreviewText() {
    const text = state.result?.text;
    if (!text) return;
    try {
        if (!navigator.clipboard?.writeText) throw new Error('Clipboard API non disponibile');
        await navigator.clipboard.writeText(text);
        showToast('Testo copiato negli appunti!', 'success');
        return;
    } catch (_) {}
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;opacity:0;pointer-events:none';
    document.body.appendChild(ta);
    ta.select();
    try {
        const ok = document.execCommand('copy');
        showToast(ok ? 'Testo copiato negli appunti!' : 'Copia non riuscita.', ok ? 'success' : 'error');
    } catch (_) {
        showToast('Impossibile copiare il testo.', 'error');
    } finally {
        ta.remove();
    }
}
