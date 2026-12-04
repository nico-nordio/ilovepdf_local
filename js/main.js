'use strict';

// =========================================================================
// AVVIO APPLICAZIONE
// =========================================================================
document.addEventListener('DOMContentLoaded', () => {
    checkExternalLibraries();
    renderHomeGrid();
    renderFormatChips();
    setupGlobalDrop();
    $('thumbnails-grid').addEventListener('click', onThumbClick);
    $('opt-page-range').addEventListener('input', onRangeInput);
    window.addEventListener('online', checkExternalLibraries);
});
