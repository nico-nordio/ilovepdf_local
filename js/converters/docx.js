'use strict';

// =========================================================================
// GENERATORE WORD (.docx / OOXML) — MODALITÀ IBRIDA & MODALITÀ A FLUSSO
// =========================================================================
function wordRunXml(run, k, spacingPt) {
    const f = escapeXml(run.family);
    const hp = clamp(Math.round(run.size * k * 2), 2, 3276);
    const sp = spacingPt ? `<w:spacing w:val="${clamp(Math.round(spacingPt * k * 20), -31680, 31680)}"/>` : '';
    return `<w:r><w:rPr><w:rFonts w:ascii="${f}" w:hAnsi="${f}" w:eastAsia="${f}" w:cs="${f}"/>${run.bold ? '<w:b/><w:bCs/>' : ''}${run.italic ? '<w:i/><w:iCs/>' : ''}<w:color w:val="${run.color}"/>${sp}<w:sz w:val="${hp}"/><w:szCs w:val="${hp}"/></w:rPr><w:t xml:space="preserve">${escapeXml(run.text)}</w:t></w:r>`;
}

/**
 * Modalità ibrida (Layout esatto): sfondo ad alta risoluzione + cornici posizionate.
 */
async function buildDocx(pages) {
    const zip = new JSZip();
    const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
    const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
    const rels = [
        `<Relationship Id="rIdStyles" Type="${REL}/styles" Target="styles.xml"/>`,
        `<Relationship Id="rIdSettings" Type="${REL}/settings" Target="settings.xml"/>`
    ];
    const body = [];
    const tinyPPr = '<w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/><w:rPr><w:sz w:val="2"/><w:szCs w:val="2"/></w:rPr>';
    let lastSect = '';

    pages.forEach((p, idx) => {
        const k = Math.min(1, 31680 / (p.ptWidth * 20), 31680 / (p.ptHeight * 20));
        const wTw = Math.round(p.ptWidth * 20 * k), hTw = Math.round(p.ptHeight * 20 * k);
        const cx = Math.round(p.ptWidth * PT_EMU * k), cy = Math.round(p.ptHeight * PT_EMU * k);
        const media = `page${idx + 1}.jpeg`;
        const rId = `rIdImg${idx + 1}`;
        zip.file(`word/media/${media}`, p.bgBytes, { compression: 'STORE' });
        p.bgBytes = null; // libera subito il buffer in RAM
        rels.push(`<Relationship Id="${rId}" Type="${REL}/image" Target="media/${media}"/>`);

        body.push(`<w:p><w:pPr>${tinyPPr}</w:pPr><w:r><w:rPr><w:sz w:val="2"/><w:szCs w:val="2"/></w:rPr><w:drawing><wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="${251658240 + idx}" behindDoc="1" locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="page"><wp:posOffset>0</wp:posOffset></wp:positionH><wp:positionV relativeFrom="page"><wp:posOffset>0</wp:posOffset></wp:positionV><wp:extent cx="${cx}" cy="${cy}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapNone/><wp:docPr id="${idx + 1}" name="Sfondo pagina ${p.pageNum}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="0" name="${media}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rId}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:anchor></w:drawing></w:r></w:p>`);

        const used = new Set();
        for (const seg of p.segments) {
            let x = Math.max(0, Math.round(seg.x * 20 * k));
            let y = Math.max(0, Math.round((seg.baseline - ascentOf(seg.family) * seg.fs) * 20 * k));
            while (used.has(`${x},${y}`)) x++;
            used.add(`${x},${y}`);
            const spacing = letterSpacingFor(seg);
            body.push(`<w:p><w:pPr><w:framePr w:wrap="around" w:vAnchor="page" w:hAnchor="page" w:x="${x}" w:y="${y}"/><w:widowControl w:val="0"/><w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/><w:ind w:left="0" w:right="0" w:firstLine="0"/><w:jc w:val="left"/></w:pPr>${seg.runs.map(r => wordRunXml(r, k, spacing)).join('')}</w:p>`);
        }

        const sect = `<w:sectPr><w:type w:val="nextPage"/><w:pgSz w:w="${wTw}" w:h="${hTw}"${p.ptWidth > p.ptHeight ? ' w:orient="landscape"' : ''}/><w:pgMar w:top="0" w:right="0" w:bottom="0" w:left="0" w:header="0" w:footer="0" w:gutter="0"/><w:cols w:space="720"/></w:sectPr>`;
        if (idx < pages.length - 1) body.push(`<w:p><w:pPr>${tinyPPr}${sect}</w:pPr></w:p>`);
        else lastSect = sect;
    });

    zip.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpeg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/></Types>`);
    zip.file('_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="word/document.xml"/></Relationships>`);
    zip.file('word/_rels/document.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels.join('')}</Relationships>`);
    zip.file('word/styles.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="${W_NS}"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:eastAsia="Arial" w:cs="Arial"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="it-IT"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style></w:styles>`);
    zip.file('word/settings.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:settings xmlns:w="${W_NS}"><w:zoom w:percent="100"/><w:defaultTabStop w:val="708"/><w:characterSpacingControl w:val="doNotCompress"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>`);
    zip.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="${W_NS}" xmlns:r="${REL}" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:body>${body.join('')}${lastSect}</w:body></w:document>`);

    return generateZip(zip, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
}

/**
 * Modalità a flusso ad alta fedeltà (Word nativo modificabile):
 * margini di sezione unificati, spaziature esatte senza overflow di pagina,
 * container multi-colonna con sfondi e padding reali, tabelle con divisori e immagini nitide.
 */
async function buildFlowDocx(pagesRaw) {
    const zip = new JSZip();
    const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
    const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
    const rels = [
        `<Relationship Id="rIdStyles" Type="${REL}/styles" Target="styles.xml"/>`,
        `<Relationship Id="rIdSettings" Type="${REL}/settings" Target="settings.xml"/>`,
        `<Relationship Id="rIdNumbering" Type="${REL}/numbering" Target="numbering.xml"/>`
    ];

    const bodySize = computeBodyFontSize(pagesRaw);
    const unifiedMargins = computeUnifiedSectionMargins(pagesRaw);
    const layouts = pagesRaw.map((p, idx) =>
        buildFlowBlocks(p.lines, p.images, p.hLines, p.vLines, p.containers || [], p.ptWidth, p.ptHeight, bodySize, unifiedMargins[idx])
    );

    const body = [];
    let imgCounter = 0;
    let totalParagraphs = 0;
    let totalTables = 0;
    let totalImages = 0;

    const borderSz = (pt) => clamp(Math.round((pt || 1) * 8), 4, 48);

    const renderParagraphXml = (block, k, { insideCell = false } = {}) => {
        totalParagraphs++;
        const spBefore = Math.round((block.spaceBeforePt || 0) * 20 * k);
        const pPr = [];
        if (block.headingLevel > 0) {
            pPr.push(`<w:pStyle w:val="Heading${block.headingLevel}"/>`);
        }
        if (block.isBullet) {
            pPr.push('<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>');
        }
        if (block.bottomBorder) {
            const sz = borderSz(block.bottomBorder.sizePt);
            const spacePt = clamp(block.bottomBorder.gapPt || 3, 1, 12);
            pPr.push(`<w:pBdr><w:bottom w:val="single" w:sz="${sz}" w:space="${spacePt}" w:color="${block.bottomBorder.color}"/></w:pBdr>`);
        }
        // Usa after=0 perché spaceBeforePt sul blocco successivo misura già la distanza reale nel PDF!
        const lineVal = block.lineSpacingPt > 0
            ? clamp(Math.round(block.lineSpacingPt * 20 * k), 180, 640)
            : 236;
        const lineRule = block.lineSpacingPt > 0 ? 'atLeast' : 'auto';
        pPr.push(`<w:spacing w:before="${spBefore}" w:after="0" w:line="${lineVal}" w:lineRule="${lineRule}"/>`);

        if (block.isBullet) {
            const baseLeft = insideCell ? 360 : Math.max(360, Math.round((block.leftIndentPt + 14) * 20 * k));
            pPr.push(`<w:ind w:left="${baseLeft}" w:hanging="280"/>`);
        } else if (!insideCell) {
            const indAttrs = [];
            if (block.leftIndentPt > 5) indAttrs.push(`w:left="${Math.round(block.leftIndentPt * 20 * k)}"`);
            if (block.firstLinePt > 5) indAttrs.push(`w:firstLine="${Math.round(block.firstLinePt * 20 * k)}"`);
            else if (block.firstLinePt < -5) indAttrs.push(`w:hanging="${Math.round(-block.firstLinePt * 20 * k)}"`);
            if (indAttrs.length) pPr.push(`<w:ind ${indAttrs.join(' ')}/>`);
        }

        if (block.alignment && block.alignment !== 'left') {
            pPr.push(`<w:jc w:val="${block.alignment}"/>`);
        }

        const runsXml = block.runs.map(r => wordRunXml(r, k, 0)).join('');
        return `<w:p><w:pPr>${pPr.join('')}</w:pPr>${runsXml}</w:p>`;
    };

    const renderImageXml = (block, k, maxW, maxH, { insideCell = false } = {}) => {
        if (!block.bytes) return '<w:p/>';
        imgCounter++;
        totalImages++;
        const media = `img${imgCounter}.${block.ext}`;
        const rId = `rIdImg${imgCounter}`;
        zip.file(`word/media/${media}`, block.bytes, { compression: 'STORE' });
        block.bytes = null; // libera subito il buffer in RAM
        rels.push(`<Relationship Id="${rId}" Type="${REL}/image" Target="media/${media}"/>`);

        const fit = Math.min(1, maxW / block.width, maxH / block.height);
        const cx = Math.max(91440, Math.round(block.width * fit * PT_EMU * k));
        const cy = Math.max(91440, Math.round(block.height * fit * PT_EMU * k));
        const spBefore = insideCell ? 0 : Math.round((block.spaceBeforePt || 0) * 20 * k);
        const alignXml = block.alignment && block.alignment !== 'left' ? `<w:jc w:val="${block.alignment}"/>` : '';
        const indXml = (!insideCell && block.leftIndentPt > 5) ? `<w:ind w:left="${Math.round(block.leftIndentPt * 20 * k)}"/>` : '';

        return `<w:p><w:pPr><w:spacing w:before="${spBefore}" w:after="0"/>${indXml}${alignXml}</w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:docPr id="${imgCounter}" name="Immagine ${imgCounter}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${imgCounter}" name="${media}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rId}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
    };

    const makeSectPr = (p, layout, k) => {
        const wTw = Math.round(p.ptWidth * 20 * k);
        const hTw = Math.round(p.ptHeight * 20 * k);
        const mTop = Math.round(layout.marginTop * 20 * k);
        const mBot = Math.round(layout.marginBottom * 20 * k);
        const mLeft = Math.round(layout.marginLeft * 20 * k);
        const mRight = Math.round(layout.marginRight * 20 * k);
        return `<w:sectPr><w:pgSz w:w="${wTw}" w:h="${hTw}"${p.ptWidth > p.ptHeight ? ' w:orient="landscape"' : ''}/><w:pgMar w:top="${mTop}" w:right="${mRight}" w:bottom="${mBot}" w:left="${mLeft}" w:header="480" w:footer="480" w:gutter="0"/></w:sectPr>`;
    };

    let lastSect = '';

    pagesRaw.forEach((p, idx) => {
        const layout = layouts[idx];
        const k = Math.min(1, 31680 / (p.ptWidth * 20), 31680 / (p.ptHeight * 20));
        const contentWidthTw = Math.round(layout.contentWidth * 20 * k);
        const pageMaxH = Math.max(120, p.ptHeight - layout.marginTop - layout.marginBottom);

        for (const block of layout.blocks) {
            const spBefore = Math.round((block.spaceBeforePt || 0) * 20 * k);

            if (block.type === 'paragraph') {
                body.push(renderParagraphXml(block, k));
            } else if (block.type === 'hr') {
                const sz = borderSz(block.sizePt);
                body.push(`<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="${sz}" w:space="1" w:color="${block.color}"/></w:pBdr><w:spacing w:before="${spBefore}" w:after="0" w:line="40" w:lineRule="exact"/></w:pPr></w:p>`);
            } else if (block.type === 'container') {
                totalTables++;
                const tableWidthPt = block.totalWidth ? Math.min(layout.contentWidth, block.totalWidth) : layout.contentWidth;
                const tableWidthTw = Math.round(tableWidthPt * 20 * k);
                const tblIndTw = block.x > layout.marginLeft + 4 ? Math.round((block.x - layout.marginLeft) * 20 * k) : 0;

                const sumW = block.columns.reduce((a, c) => a + c.width, 0) || 1;
                const colTw = block.columns.map(c => Math.max(400, Math.round((c.width / sumW) * tableWidthTw)));
                const noneBorder = 'w:val="none" w:sz="0" w:space="0" w:color="auto"';
                const outerBorder = block.borderColor
                    ? `w:val="single" w:sz="6" w:space="0" w:color="${block.borderColor}"`
                    : noneBorder;
                const borders = `<w:tblBorders><w:top ${outerBorder}/><w:left ${outerBorder}/><w:bottom ${outerBorder}/><w:right ${outerBorder}/><w:insideH ${noneBorder}/><w:insideV ${noneBorder}/></w:tblBorders>`;

                const padTopTw = Math.round((block.padTopPt ?? 8) * 20 * k);
                const padBotTw = Math.round((block.padBottomPt ?? 8) * 20 * k);
                const gridCols = colTw.map(w => `<w:gridCol w:w="${w}"/>`).join('');

                const cellsXml = block.columns.map((col, cIdx) => {
                    const padLeftTw = Math.round((col.padLeftPt ?? 8) * 20 * k);
                    const padRightTw = 120;
                    const colMaxW = Math.max(36, (colTw[cIdx] - padLeftTw - padRightTw) / 20 / k);
                    const cellFill = col.fillColor || block.fillColor;
                    const shdXml = cellFill ? `<w:shd w:val="clear" w:color="auto" w:fill="${cellFill}"/>` : '';
                    const isImgOnly = col.blocks.length === 1 && col.blocks[0].type === 'image';
                    const vAlign = isImgOnly ? '<w:vAlign w:val="center"/>' : '<w:vAlign w:val="center"/>';
                    const tcMar = `<w:tcMar><w:top w:w="${padTopTw}" w:type="dxa"/><w:left w:w="${padLeftTw}" w:type="dxa"/><w:bottom w:w="${padBotTw}" w:type="dxa"/><w:right w:w="${padRightTw}" w:type="dxa"/></w:tcMar>`;
                    const inner = col.blocks.map(ib =>
                        ib.type === 'image'
                            ? renderImageXml(ib, k, colMaxW, pageMaxH, { insideCell: true })
                            : renderParagraphXml(ib, k, { insideCell: true })
                    ).join('') || '<w:p/>';
                    return `<w:tc><w:tcPr><w:tcW w:w="${colTw[cIdx]}" w:type="dxa"/>${shdXml}${tcMar}${vAlign}</w:tcPr>${inner}</w:tc>`;
                }).join('');

                if (spBefore > 20) {
                    body.push(`<w:p><w:pPr><w:spacing w:before="${spBefore}" w:after="0" w:line="20" w:lineRule="exact"/></w:pPr></w:p>`);
                }
                const indXml = tblIndTw > 0 ? `<w:tblInd w:w="${tblIndTw}" w:type="dxa"/>` : '<w:tblInd w:w="0" w:type="dxa"/>';
                body.push(`<w:tbl><w:tblPr><w:tblStyle w:val="TableGrid"/><w:tblW w:w="${tableWidthTw}" w:type="dxa"/>${indXml}${borders}</w:tblPr><w:tblGrid>${gridCols}</w:tblGrid><w:tr>${cellsXml}</w:tr></w:tbl>`);
            } else if (block.type === 'table') {
                totalTables++;
                const sumW = block.colWidths.reduce((a, b) => a + b, 0) || 1;
                const colTw = block.colWidths.map(w => Math.max(400, Math.round((w / sumW) * contentWidthTw)));
                const noneBorder = 'w:val="none" w:sz="0" w:space="0" w:color="auto"';
                const gridBorder = `w:val="single" w:sz="4" w:space="0" w:color="${block.borderColor || 'CBD5E1'}"`;
                const insideVBorder = block.insideV
                    ? `w:val="single" w:sz="${borderSz(block.insideV.sizePt)}" w:space="0" w:color="${block.insideV.color}"`
                    : (block.hasBorders ? gridBorder : noneBorder);
                const otherBorder = block.hasBorders ? gridBorder : noneBorder;
                const borders = `<w:tblBorders><w:top ${otherBorder}/><w:left ${otherBorder}/><w:bottom ${otherBorder}/><w:right ${otherBorder}/><w:insideH ${otherBorder}/><w:insideV ${insideVBorder}/></w:tblBorders>`;
                const gridCols = colTw.map(w => `<w:gridCol w:w="${w}"/>`).join('');

                const rowsXml = block.rows.map(rowObj => {
                    const rowCells = Array.isArray(rowObj) ? rowObj : rowObj.cells;
                    const rowPadBotTw = Math.round(((rowObj && rowObj.padBottomPt) ?? 4) * 20 * k);
                    const cellsXml = rowCells.map((cell, cIdx) => {
                        const colPadLeftTw = block.colPadsPt
                            ? Math.round((block.colPadsPt[cIdx] || 0) * 20 * k)
                            : 80;
                        const colPadRightTw = (block.insideV && cIdx === 0) ? 120 : 60;
                        const tcMar = `<w:tcMar><w:top w:w="20" w:type="dxa"/><w:left w:w="${colPadLeftTw}" w:type="dxa"/><w:bottom w:w="${rowPadBotTw}" w:type="dxa"/><w:right w:w="${colPadRightTw}" w:type="dxa"/></w:tcMar>`;
                        let cellInner = '';
                        if (block.isRichCells) {
                            cellInner = cell.length
                                ? cell.map(pBlock => renderParagraphXml(pBlock, k, { insideCell: true })).join('')
                                : '<w:p/>';
                        } else {
                            const cellRuns = [];
                            for (let s = 0; s < cell.length; s++) {
                                if (s > 0) cellRuns.push('<w:r><w:t xml:space="preserve"> </w:t></w:r>');
                                for (const r of cell[s].runs) cellRuns.push(wordRunXml(r, k, 0));
                            }
                            cellInner = `<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="236" w:lineRule="auto"/></w:pPr>${cellRuns.join('')}</w:p>`;
                        }
                        return `<w:tc><w:tcPr><w:tcW w:w="${colTw[cIdx]}" w:type="dxa"/>${tcMar}<w:vAlign w:val="top"/></w:tcPr>${cellInner}</w:tc>`;
                    }).join('');
                    return `<w:tr>${cellsXml}</w:tr>`;
                }).join('');

                if (spBefore > 20) {
                    body.push(`<w:p><w:pPr><w:spacing w:before="${spBefore}" w:after="0" w:line="20" w:lineRule="exact"/></w:pPr></w:p>`);
                }
                body.push(`<w:tbl><w:tblPr><w:tblStyle w:val="TableGrid"/><w:tblW w:w="${contentWidthTw}" w:type="dxa"/><w:tblInd w:w="0" w:type="dxa"/>${borders}</w:tblPr><w:tblGrid>${gridCols}</w:tblGrid>${rowsXml}</w:tbl>`);
            } else if (block.type === 'image') {
                body.push(renderImageXml(block, k, layout.contentWidth, pageMaxH));
            }
        }

        const sect = makeSectPr(p, layout, k);
        if (idx < pagesRaw.length - 1) {
            const nxt = pagesRaw[idx + 1];
            const sameSize = Math.abs(p.ptWidth - nxt.ptWidth) < 2 && Math.abs(p.ptHeight - nxt.ptHeight) < 2;
            if (sameSize) {
                body.push('<w:p><w:pPr><w:spacing w:before="0" w:after="0"/></w:pPr><w:r><w:br w:type="page"/></w:r></w:p>');
            } else {
                body.push(`<w:p><w:pPr><w:spacing w:before="0" w:after="0"/>${sect}</w:pPr></w:p>`);
            }
        } else {
            lastSect = sect;
        }
    });

    zip.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpeg" ContentType="image/jpeg"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/></Types>`);

    zip.file('_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="word/document.xml"/></Relationships>`);

    zip.file('word/_rels/document.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels.join('')}</Relationships>`);

    zip.file('word/styles.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="${W_NS}">
<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Calibri"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="it-IT"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="236" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>
<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:sz w:val="32"/><w:szCs w:val="32"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/><w:sz w:val="26"/><w:szCs w:val="26"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading3"><w:name w:val="heading 3"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:outlineLvl w:val="2"/></w:pPr><w:rPr><w:b/><w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr></w:style>
<w:style w:type="table" w:styleId="TableGrid"><w:name w:val="Table Grid"/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/></w:tblPr></w:style>
</w:styles>`);

    zip.file('word/numbering.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:numbering xmlns:w="${W_NS}">
<w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="hybridMultilevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="560" w:hanging="280"/></w:pPr><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:hint="default"/></w:rPr></w:lvl></w:abstractNum>
<w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>
</w:numbering>`);

    zip.file('word/settings.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:settings xmlns:w="${W_NS}"><w:zoom w:percent="100"/><w:defaultTabStop w:val="708"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>`);

    zip.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="${W_NS}" xmlns:r="${REL}" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:body>${body.join('')}${lastSect}</w:body></w:document>`);

    const blob = await generateZip(zip, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    return { blob, stats: { totalParagraphs, totalTables, totalImages } };
}
