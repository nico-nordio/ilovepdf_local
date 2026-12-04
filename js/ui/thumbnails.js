'use strict';

// =========================================================================
// MINIATURE (LAZY + CACHE LRU) E SELEZIONE PAGINE
// Ottimizzato per PDF anche oltre 1.000–2.000 pagine:
// - salta il rendering delle miniature già uscite dal viewport durante lo scroll rapido;
// - mantiene al massimo MAX_RESIDENT_THUMBS miniature decodificate in RAM.
// =========================================================================
const CHECK_SVG = '<svg width="14" height="14" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7"/></svg>';

function isNearViewport(el, marginPx = 1400) {
    if (!el || !el.isConnected) return false;
    const r = el.getBoundingClientRect();
    const vh = window.innerHeight || document.documentElement.clientHeight || 800;
    return r.bottom >= -marginPx && r.top <= vh + marginPx;
}

function evictOldThumbnailsIfNeeded() {
    while (state.loadedThumbs.length > MAX_RESIDENT_THUMBS) {
        // Cerca la miniatura più vecchia attualmente fuori schermo
        let idx = state.loadedThumbs.findIndex(entry => !isNearViewport(entry.card, 600));
        if (idx === -1) idx = 0;
        const [evicted] = state.loadedThumbs.splice(idx, 1);
        if (!evicted) break;
        URL.revokeObjectURL(evicted.url);
        const urlIdx = state.thumbUrls.indexOf(evicted.url);
        if (urlIdx !== -1) state.thumbUrls.splice(urlIdx, 1);
        if (evicted.card?.isConnected) {
            const img = evicted.card.querySelector('.thumb-img');
            if (img) img.removeAttribute('src');
            evicted.card.classList.remove('loaded');
            evicted.card.dataset.queued = '';
            if (state.thumbObserver) state.thumbObserver.observe(evicted.card);
        }
    }
}

function buildThumbnailGrid() {
    const grid = $('thumbnails-grid');
    grid.innerHTML = '';
    const token = state.docToken;
    const frag = document.createDocumentFragment();
    for (let n = 1; n <= state.pdfDoc.numPages; n++) {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'thumb';
        card.dataset.page = n;
        card.dataset.selected = String(state.selected.has(n));
        card.innerHTML = `<div class="thumb-frame"><div class="thumb-spinner"></div><img class="thumb-img" alt="Pagina ${n}"></div><span class="thumb-check">${CHECK_SVG}</span><span class="thumb-label">${n}</span>`;
        frag.appendChild(card);
    }
    grid.appendChild(frag);

    state.thumbObserver = new IntersectionObserver(entries => {
        for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            const card = entry.target;
            if (card.dataset.queued === '1') continue;
            card.dataset.queued = '1';
            state.thumbObserver.unobserve(card);
            enqueueThumb(card, token);
        }
    }, { rootMargin: '450px' });
    grid.querySelectorAll('.thumb').forEach(c => state.thumbObserver.observe(c));
}

function enqueueThumb(card, token) {
    state.thumbQueue = state.thumbQueue.then(async () => {
        if (token !== state.docToken || !card.isConnected || !state.pdfDoc) return;
        // Se l'utente ha scorso rapidamente oltre questa pagina, non bloccare la coda: ri-osserva per dopo
        if (!isNearViewport(card, 1500)) {
            card.dataset.queued = '';
            if (state.thumbObserver) state.thumbObserver.observe(card);
            return;
        }
        const page = await state.pdfDoc.getPage(Number(card.dataset.page));
        const scale = Math.min(1.6, 240 / page.getViewport({ scale: 1 }).width);
        const canvas = await renderPageToCanvas(page, scale);
        const blob = await canvasToBlob(canvas, 'image/jpeg', 0.78);
        releaseCanvas(canvas);
        page.cleanup();
        if (token !== state.docToken || !card.isConnected) return;

        evictOldThumbnailsIfNeeded();
        const url = URL.createObjectURL(blob);
        state.thumbUrls.push(url);
        state.loadedThumbs.push({ card, url });
        const img = card.querySelector('.thumb-img');
        img.onload = () => card.classList.add('loaded');
        img.src = url;
    }).catch(err => console.warn('Miniatura non generata:', err));
}

function onThumbClick(e) {
    const card = e.target.closest('.thumb');
    if (!card) return;
    const n = Number(card.dataset.page);
    if (e.shiftKey && state.lastClicked) {
        const [a, b] = [Math.min(n, state.lastClicked), Math.max(n, state.lastClicked)];
        const value = state.selected.has(state.lastClicked);
        for (let p = a; p <= b; p++) value ? state.selected.add(p) : state.selected.delete(p);
    } else {
        state.selected.has(n) ? state.selected.delete(n) : state.selected.add(n);
    }
    state.lastClicked = n;
    applySelection(true);
}

function selectAllPages(all) {
    if (!state.pdfDoc) return;
    state.selected = all ? new Set(Array.from({ length: state.pdfDoc.numPages }, (_, i) => i + 1)) : new Set();
    applySelection(true);
}

function invertSelection() {
    if (!state.pdfDoc) return;
    const next = new Set();
    for (let p = 1; p <= state.pdfDoc.numPages; p++) {
        if (!state.selected.has(p)) next.add(p);
    }
    state.selected = next;
    applySelection(true);
}

function onRangeInput() {
    if (state.batchFiles.length > 1) {
        updateConvertButton();
        return;
    }
    if (!state.pdfDoc) return;
    state.selected = new Set(parsePageRange($('opt-page-range').value, state.pdfDoc.numPages));
    applySelection(false);
}

function applySelection(updateInput) {
    document.querySelectorAll('#thumbnails-grid .thumb').forEach(c => {
        c.dataset.selected = String(state.selected.has(Number(c.dataset.page)));
    });
    if (updateInput && state.pdfDoc) $('opt-page-range').value = formatPageRange(state.selected, state.pdfDoc.numPages);
    updateSelectionInfo();
}

function updateSelectionInfo() {
    $('sel-count').textContent = state.selected.size;
    updateConvertButton();
    updateMemoryWarning();
}

function parsePageRange(input, total) {
    const clean = String(input || '').trim().toLowerCase();
    if (!clean || clean === 'tutte' || clean === 'all' || clean === '*') {
        return Array.from({ length: total }, (_, i) => i + 1);
    }
    const pages = new Set();
    for (const part of clean.split(/[,;\s]+/)) {
        if (!part) continue;
        const m = part.match(/^(\d+)?-(\d+)?$/);
        if (m) {
            const start = Math.max(1, parseInt(m[1] || '1', 10));
            const end = Math.min(total, parseInt(m[2] || String(total), 10));
            for (let p = start; p <= end; p++) pages.add(p);
        } else if (/^\d+$/.test(part)) {
            const p = parseInt(part, 10);
            if (p >= 1 && p <= total) pages.add(p);
        }
    }
    return Array.from(pages).sort((a, b) => a - b);
}

function formatPageRange(set, total) {
    if (set.size === total) return 'tutte';
    const arr = Array.from(set).sort((a, b) => a - b);
    const parts = [];
    for (let i = 0; i < arr.length; i++) {
        let j = i;
        while (j + 1 < arr.length && arr[j + 1] === arr[j] + 1) j++;
        parts.push(j > i ? `${arr[i]}-${arr[j]}` : `${arr[i]}`);
        i = j;
    }
    return parts.join(', ');
}
