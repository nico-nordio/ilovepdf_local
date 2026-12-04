'use strict';

// =========================================================================
// CONVERSIONE OFFICE (Word & PowerPoint)
// =========================================================================
async function convertOffice(kind, pages) {
    if (kind === 'doc' && ($('opt-docx-mode')?.value || 'flow') === 'flow') {
        return convertWordFlow(pages);
    }
    if (kind === 'pptx' && ($('opt-pptx-mode')?.value || 'elements') === 'elements') {
        return convertPptxElements(pages);
    }

    const scale = getNum('opt-scale', 2);
    const analyzed = [];
    const previews = [];
    await forEachPage(pages, 'Analisi di layout, foto e testo', async (page, n, i) => {
        const res = await analyzeHybridPage(page, scale, i < MAX_PREVIEWS);
        res.pageNum = n;
        if (res.preview) previews.push({ filename: `Pagina ${n}`, blob: res.preview, noDownload: true });
        res.preview = null;
        analyzed.push(res);
    });
    updateProgress(91, kind === 'doc' ? 'Creazione documento Word…' : 'Creazione presentazione PowerPoint…');
    const blob = kind === 'doc' ? await buildDocx(analyzed) : await buildPptx(analyzed);
    const textBlocks = analyzed.reduce((s, p) => s + p.segments.length, 0);
    const label = kind === 'doc' ? 'Word' : 'PowerPoint';
    return {
        blob,
        filename: `${state.baseFilename}.${kind === 'doc' ? 'docx' : 'pptx'}`,
        subtitle: `${label} identico al PDF con ${plural(textBlocks, 'blocco', 'blocchi')} di testo modificabile · ${plural(pages.length, kind === 'doc' ? 'pagina' : 'slide', kind === 'doc' ? 'pagine' : 'slide')} · ${formatBytes(blob.size)}`,
        note: textBlocks === 0 ? 'Nessun testo selezionabile trovato: il PDF sembra una scansione, quindi le pagine sono riprodotte come immagini fedeli.' : '',
        buttonText: `Scarica ${label} (.${kind === 'doc' ? 'docx' : 'pptx'})`,
        previewType: 'images',
        images: previews
    };
}

async function convertWordFlow(pages) {
    const analyzed = [];
    const previews = [];
    await forEachPage(pages, 'Ricostruzione struttura Word', async (page, n, i) => {
        const res = await analyzeFlowPage(page, i < MAX_PREVIEWS);
        res.pageNum = n;
        if (res.preview) previews.push({ filename: `Pagina ${n}`, blob: res.preview, noDownload: true });
        res.preview = null;
        analyzed.push(res);
    });
    updateProgress(91, 'Creazione documento Word a flusso…');
    const { blob, stats } = await buildFlowDocx(analyzed);
    const parts = [
        plural(stats.totalParagraphs, 'paragrafo', 'paragrafi'),
        ...(stats.totalTables ? [plural(stats.totalTables, 'sezione/tabella', 'sezioni/tabelle')] : []),
        ...(stats.totalImages ? [plural(stats.totalImages, 'immagine', 'immagini')] : [])
    ];
    return {
        blob,
        filename: `${state.baseFilename}.docx`,
        subtitle: `Word nativo modificabile (${parts.join(', ')}) · ${plural(pages.length, 'pagina', 'pagine')} · ${formatBytes(blob.size)}`,
        note: stats.totalParagraphs === 0 && stats.totalTables === 0
            ? 'Nessun testo selezionabile trovato: il PDF sembra una scansione, quindi le pagine sono state inserite come immagini.'
            : '',
        buttonText: 'Scarica Word (.docx)',
        previewType: 'images',
        images: previews
    };
}

async function convertPptxElements(pages) {
    const analyzed = [];
    const previews = [];
    await forEachPage(pages, 'Estrazione forme, immagini e testi', async (page, n, i) => {
        const res = await analyzeFlowPage(page, i < MAX_PREVIEWS);
        res.pageNum = n;
        if (res.preview) previews.push({ filename: `Slide ${n}`, blob: res.preview, noDownload: true });
        res.preview = null;
        analyzed.push(res);
    });
    updateProgress(91, 'Creazione slide PowerPoint modificabili…');
    const { blob, stats } = await buildStructuredPptx(analyzed);
    const parts = [
        plural(stats.totalTextBoxes, 'testo', 'testi'),
        ...(stats.totalShapes ? [plural(stats.totalShapes, 'forma/linea', 'forme/linee')] : []),
        ...(stats.totalImages ? [plural(stats.totalImages, 'immagine', 'immagini')] : [])
    ];
    return {
        blob,
        filename: `${state.baseFilename}.pptx`,
        subtitle: `PowerPoint ad oggetti separati (${parts.join(', ')}) · ${plural(pages.length, 'slide', 'slide')} · ${formatBytes(blob.size)}`,
        buttonText: 'Scarica PowerPoint (.pptx)',
        previewType: 'images',
        images: previews
    };
}
