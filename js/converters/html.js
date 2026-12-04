'use strict';

// =========================================================================
// CONVERSIONE HTML — SEMANTICO MODIFICABILE & LAYOUT ESATTO
// =========================================================================
async function convertToHtml(pages) {
    const mode = $('opt-html-mode')?.value || 'semantic';
    if (mode === 'semantic') {
        return convertToSemanticHtml(pages);
    }
    return convertToExactHtml(pages);
}

function uint8ToDataUrl(bytes, ext) {
    let bin = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
        bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    const mime = ext === 'png' ? 'image/png' : 'image/jpeg';
    return `data:${mime};base64,${btoa(bin)}`;
}

function htmlRuns(runs) {
    return runs.map(r => {
        const styles = [
            `font-family:'${escapeHtml(r.family)}',sans-serif`,
            `font-size:${(r.size * 4 / 3).toFixed(1)}px`,
            `color:#${r.color}`
        ];
        if (r.bold) styles.push('font-weight:700');
        if (r.italic) styles.push('font-style:italic');
        return `<span style="${styles.join(';')}">${escapeHtml(r.text)}</span>`;
    }).join('');
}

async function convertToSemanticHtml(pages) {
    const pagesRaw = [];
    const previews = [];
    await forEachPage(pages, 'Ricostruzione HTML semantico', async (page, n, i) => {
        const res = await analyzeFlowPage(page, i < MAX_PREVIEWS);
        res.pageNum = n;
        if (res.preview) previews.push({ filename: `Pagina ${n}`, blob: res.preview, noDownload: true });
        res.preview = null;
        pagesRaw.push(res);
    });

    const bodySize = computeBodyFontSize(pagesRaw);
    const unifiedMargins = computeUnifiedSectionMargins(pagesRaw);
    const px = (pt) => Math.round(pt * 4 / 3);

    const renderBlockHtml = (block) => {
        const mt = px(block.spaceBeforePt || 0);
        if (block.type === 'paragraph') {
            const tag = block.headingLevel > 0 ? `h${block.headingLevel}` : 'p';
            const st = [`margin:${mt}px 0 0 0`];
            if (block.lineSpacingPt > 0) st.push(`line-height:${px(block.lineSpacingPt)}px`);
            if (block.alignment && block.alignment !== 'left') st.push(`text-align:${block.alignment === 'both' ? 'justify' : block.alignment}`);
            if (block.leftIndentPt > 5 && !block.isBullet) st.push(`padding-left:${px(block.leftIndentPt)}px`);
            if (block.bottomBorder) {
                st.push(`border-bottom:${Math.max(1, Math.round(block.bottomBorder.sizePt * 4 / 3))}px solid #${block.bottomBorder.color}`);
                st.push(`padding-bottom:${px(block.bottomBorder.gapPt || 3)}px`);
            }
            if (block.isBullet) {
                return `<ul style="margin:${mt}px 0 0 0;padding-left:${px(Math.max(18, block.leftIndentPt + 14))}px"><li>${htmlRuns(block.runs)}</li></ul>`;
            }
            return `<${tag} style="${st.join(';')}">${htmlRuns(block.runs)}</${tag}>`;
        }
        if (block.type === 'hr') {
            return `<hr style="border:0;border-top:${Math.max(1, Math.round(block.sizePt * 4 / 3))}px solid #${block.color};margin:${mt}px 0 0 0">`;
        }
        if (block.type === 'image') {
            if (!block.bytes) return '';
            const src = uint8ToDataUrl(block.bytes, block.ext);
            block.bytes = null;
            const align = block.alignment === 'center' ? 'margin-left:auto;margin-right:auto;' : (block.alignment === 'right' ? 'margin-left:auto;' : '');
            return `<div style="margin-top:${mt}px"><img src="${src}" alt="" style="display:block;max-width:100%;width:${px(block.width)}px;height:auto;${align}"></div>`;
        }
        if (block.type === 'container') {
            const sumW = block.columns.reduce((a, c) => a + c.width, 0) || 1;
            const bdr = block.borderColor ? `border:1px solid #${block.borderColor};` : '';
            const colsHtml = block.columns.map(col => {
                const pct = (col.width / sumW * 100).toFixed(2);
                const bg = (col.fillColor || block.fillColor) ? `background:#${col.fillColor || block.fillColor};` : '';
                const pad = `padding:${px(block.padTopPt ?? 8)}px 12px ${px(block.padBottomPt ?? 8)}px ${px(col.padLeftPt ?? 10)}px;`;
                const inner = col.blocks.map(renderBlockHtml).join('\n');
                return `<div style="flex:0 0 ${pct}%;max-width:${pct}%;box-sizing:border-box;${bg}${pad}">${inner}</div>`;
            }).join('\n');
            return `<div style="display:flex;flex-wrap:wrap;align-items:center;margin-top:${mt}px;${bdr}">${colsHtml}</div>`;
        }
        if (block.type === 'table') {
            const sumW = block.colWidths.reduce((a, b) => a + b, 0) || 1;
            const gridBdr = block.hasBorders ? `1px solid #${block.borderColor || 'CBD5E1'}` : 'none';
            const rowsHtml = block.rows.map(rowObj => {
                const cells = Array.isArray(rowObj) ? rowObj : rowObj.cells;
                const pb = px((rowObj && rowObj.padBottomPt) ?? 4);
                const tds = cells.map((cell, cIdx) => {
                    const pct = (block.colWidths[cIdx] / sumW * 100).toFixed(2);
                    const pl = block.colPadsPt ? px(block.colPadsPt[cIdx] || 0) : 8;
                    const vBdr = (block.insideV && cIdx > 0)
                        ? `border-left:${Math.max(1, Math.round(block.insideV.sizePt * 4 / 3))}px solid #${block.insideV.color};`
                        : `border:${gridBdr};`;
                    const inner = block.isRichCells
                        ? cell.map(renderBlockHtml).join('\n')
                        : cell.map(s => htmlRuns(s.runs)).join(' ');
                    return `<td style="width:${pct}%;vertical-align:top;padding:2px 8px ${pb}px ${pl}px;${vBdr}">${inner}</td>`;
                }).join('');
                return `<tr>${tds}</tr>`;
            }).join('\n');
            return `<table style="width:100%;border-collapse:collapse;margin-top:${mt}px">${rowsHtml}</table>`;
        }
        return '';
    };

    const pageSections = pagesRaw.map((p, idx) => {
        const layout = buildFlowBlocks(p.lines, p.images, p.hLines, p.vLines, p.containers || [], p.ptWidth, p.ptHeight, bodySize, unifiedMargins[idx]);
        const pad = `${px(layout.marginTop)}px ${px(layout.marginRight)}px ${px(layout.marginBottom)}px ${px(layout.marginLeft)}px`;
        return `<article class="doc-page" style="max-width:${px(p.ptWidth)}px;min-height:${px(p.ptHeight)}px;padding:${pad};box-sizing:border-box">${layout.blocks.map(renderBlockHtml).join('\n')}</article>`;
    });

    const html = `<!DOCTYPE html>
<html lang="it">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${escapeHtml(state.baseFilename)}</title>
<style>
body{margin:0;padding:24px 12px;background:#e5e7eb;font-family:Calibri,Arial,sans-serif;color:#111827;line-height:1.35}
.doc-page{margin:0 auto 24px;background:#fff;box-shadow:0 4px 18px rgba(0,0,0,.12)}
h1,h2,h3,p{font-weight:400}
@media print{body{background:#fff;padding:0}.doc-page{box-shadow:none;margin:0;max-width:none!important;page-break-after:always}}
</style>
</head>
<body>
${pageSections.join('\n')}
</body>
</html>`;

    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    return {
        blob,
        filename: `${state.baseFilename}.html`,
        subtitle: `HTML semantico e modificabile con container, tabelle e immagini · ${formatBytes(blob.size)}`,
        buttonText: 'Scarica HTML (.html)',
        previewType: 'images',
        images: previews
    };
}

async function convertToExactHtml(pages) {
    const scale = getNum('opt-scale', 1.5);
    const sections = [];
    const previews = [];
    const pct = (v, t) => (v / t * 100).toFixed(3);
    await forEachPage(pages, 'Generazione HTML fedele', async (page, n, i) => {
        const vp1 = page.getViewport({ scale: 1 });
        const canvas = await renderPageToCanvas(page, scale);
        const blob = await canvasToBlob(canvas, 'image/jpeg', 0.9);
        if (i < MAX_PREVIEWS) previews.push({ filename: `Pagina ${n}`, blob: await makePreviewBlob(canvas), noDownload: true });
        releaseCanvas(canvas);
        const tc = await page.getTextContent();
        const model = buildTextModel(tc, vp1, page, { uprightOnly: true });
        const pw = vp1.width, ph = vp1.height;
        const spans = model.segments.map(s =>
            `<span style="left:${pct(s.x, pw)}%;top:${pct(s.baseline - s.fs * 0.85, ph)}%;font-size:${pct(s.fs, pw)}cqw" data-w="${pct(s.width, pw)}">${escapeHtml(s.text)}</span>`
        ).join('');
        sections.push(`<section class="page" style="aspect-ratio:${pw.toFixed(2)}/${ph.toFixed(2)};max-width:${Math.round(pw * 4 / 3)}px"><img src="${await blobToDataURL(blob)}" alt="Pagina ${n}"><div class="tl">${spans}</div></section>`);
    });
    const html = `<!DOCTYPE html>
<html lang="it">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${escapeHtml(state.baseFilename)}</title>
<style>
body{margin:0;padding:24px 12px;background:#e5e7eb;font-family:Arial,Helvetica,sans-serif}
.page{position:relative;margin:0 auto 24px;background:#fff;box-shadow:0 4px 18px rgba(0,0,0,.15);container-type:inline-size;overflow:hidden}
.page img{position:absolute;inset:0;width:100%;height:100%;display:block;user-select:none}
.tl span{position:absolute;white-space:pre;line-height:1;color:transparent;transform-origin:0 0}
.tl span::selection{background:rgba(37,99,235,.3)}
@media print{body{background:#fff;padding:0}.page{box-shadow:none;margin:0;max-width:none!important;page-break-after:always}}
</style>
</head>
<body>
${sections.join('\n')}
<script>
function fitText(){document.querySelectorAll('.tl span').forEach(function(s){s.style.transform='';var p=s.closest('.page');var t=parseFloat(s.dataset.w)/100*p.clientWidth;var a=s.getBoundingClientRect().width;if(a>0&&t>0)s.style.transform='scaleX('+(t/a)+')';});}
window.addEventListener('load',fitText);var _ft;window.addEventListener('resize',function(){clearTimeout(_ft);_ft=setTimeout(fitText,150);});
</script>
</body>
</html>`;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    return {
        blob,
        filename: `${state.baseFilename}.html`,
        subtitle: `Pagina web identica al PDF con testo selezionabile · ${formatBytes(blob.size)}`,
        buttonText: 'Scarica HTML (.html)',
        previewType: 'images',
        images: previews
    };
}
