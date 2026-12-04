'use strict';

// =========================================================================
// STATO GLOBALE DELL'APPLICAZIONE
// =========================================================================
const state = {
    currentTool: TOOLS[0],
    pdfFile: null,
    pdfDoc: null,
    batchFiles: [],          // Coda multi-PDF per conversione batch
    appendNextPick: false,   // Se true, il selettore file aggiunge alla coda invece di sostituire
    baseFilename: 'documento',
    docToken: 0,
    selected: new Set(),
    lastClicked: null,
    thumbQueue: Promise.resolve(),
    thumbObserver: null,
    thumbUrls: [],
    loadedThumbs: [],        // Cache LRU miniature { card, url } per documenti con centinaia/migliaia di pagine
    resultUrls: [],
    fontCache: new Map(),
    result: null,
    busy: false,
    cancelRequested: false
};

const $ = (id) => document.getElementById(id);
