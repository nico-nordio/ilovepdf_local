'use strict';

// =========================================================================
// CONVERSIONE IMMAGINI (JPG, PNG, Immagine unica) — STREAMING IN MEMORIA
// =========================================================================
async function convertToImages(format, pages) {
    const requestedScale = getNum('opt-scale', 2);
    const quality = format === 'jpg' ? getNum('opt-quality', 92) / 100 : undefined;
    const mime = format === 'jpg' ? 'image/jpeg' : 'image/png';
    const EXT = format.toUpperCase();

    if (pages.length === 1) {
        let singleBlob = null;
        const filename = `${state.baseFilename}_pagina_${pages[0]}.${format}`;
        await forEachPage(pages, 'Rendering', async (page) => {
            const safeScale = clampSafeCanvasScale(page, requestedScale);
            const canvas = await renderPageToCanvas(page, safeScale);
            singleBlob = await canvasToBlob(canvas, mime, quality);
            releaseCanvas(canvas);
        });
        return {
            blob: singleBlob,
            filename,
            subtitle: `Immagine ${EXT} pronta · ${formatBytes(singleBlob.size)}`,
            buttonText: `Scarica ${EXT}`,
            previewType: 'images',
            images: [{ filename, blob: singleBlob }]
        };
    }

    // Streaming diretto nello ZIP: evita di trattenere tutte le immagini ad alta risoluzione in un array separato
    const zip = new JSZip();
    const previews = [];
    await forEachPage(pages, 'Rendering', async (page, n, i) => {
        const safeScale = clampSafeCanvasScale(page, requestedScale);
        const canvas = await renderPageToCanvas(page, safeScale);
        const filename = `${state.baseFilename}_pagina_${n}.${format}`;
        const blob = await canvasToBlob(canvas, mime, quality);
        if (i < MAX_PREVIEWS) {
            previews.push({ filename, blob: await makePreviewBlob(canvas), noDownload: true });
        }
        releaseCanvas(canvas);
        zip.file(filename, blob, { compression: 'STORE' });
    });

    updateProgress(91, 'Creazione archivio ZIP…');
    const blob = await generateZip(zip, 'application/zip');
    return {
        blob,
        filename: `${state.baseFilename}_${format}.zip`,
        subtitle: `${pages.length} immagini ${EXT} in un archivio ZIP · ${formatBytes(blob.size)}`,
        buttonText: `Scarica ZIP (${pages.length} immagini)`,
        previewType: 'images',
        images: previews
    };
}

function clampSafeCanvasScale(page, scale) {
    const vp = page.getViewport({ scale: 1 });
    const MAX_DIM = 16384;
    const MAX_AREA = 67e6; // ~268 MB RGBA buffer sicuro su tutti i browser
    const w = vp.width * scale;
    const h = vp.height * scale;
    if (w <= MAX_DIM && h <= MAX_DIM && w * h <= MAX_AREA) return scale;
    return scale * Math.min(MAX_DIM / w, MAX_DIM / h, Math.sqrt(MAX_AREA / (w * h))) * 0.98;
}

async function convertToSingleImage(pages) {
    let scale = getNum('opt-scale', 1.5);
    const gap = getNum('opt-gap', 16);
    const base = [];
    for (const n of pages) {
        const page = await state.pdfDoc.getPage(n);
        const vp = page.getViewport({ scale: 1 });
        base.push({ n, w: vp.width, h: vp.height });
        page.cleanup();
    }
    const dims = (s) => {
        const maxW = Math.max(...base.map(b => Math.round(b.w * s)));
        const totalH = base.reduce((acc, b, i) => acc + Math.round(b.h * s) + (i ? gap : 0), 0);
        return { maxW, totalH };
    };
    let { maxW, totalH } = dims(scale);
    const MAX_DIM = 32000, MAX_AREA = 150e6;
    if (totalH > MAX_DIM || maxW > MAX_DIM || maxW * totalH > MAX_AREA) {
        scale *= Math.min(MAX_DIM / totalH, MAX_DIM / maxW, Math.sqrt(MAX_AREA / (maxW * totalH))) * 0.98;
        ({ maxW, totalH } = dims(scale));
        showToast(`Risoluzione ridotta automaticamente a ${scale.toFixed(2)}× per rispettare i limiti del browser.`, 'info');
    }
    const merged = document.createElement('canvas');
    merged.width = maxW;
    merged.height = totalH;
    const ctx = merged.getContext('2d');
    if (!ctx) throw new Error('Memoria insufficiente per l\'immagine unica: riduci risoluzione o pagine.');
    ctx.fillStyle = '#f3f4f6';
    ctx.fillRect(0, 0, maxW, totalH);
    let y = 0;
    await forEachPage(pages, 'Unione', async (page) => {
        const c = await renderPageToCanvas(page, scale);
        ctx.drawImage(c, Math.floor((maxW - c.width) / 2), y);
        y += c.height + gap;
        releaseCanvas(c);
    });
    updateProgress(92, 'Esportazione PNG…');
    const preview = await makePreviewBlob(merged);
    const blob = await canvasToBlob(merged, 'image/png');
    releaseCanvas(merged);
    const filename = `${state.baseFilename}_completo.png`;
    return {
        blob,
        filename,
        subtitle: `${plural(pages.length, 'pagina unita', 'pagine unite')} · ${maxW} × ${totalH} px · ${formatBytes(blob.size)}`,
        buttonText: 'Scarica immagine (.png)',
        previewType: 'images',
        images: [{ filename, blob: preview, fullBlob: blob }]
    };
}
