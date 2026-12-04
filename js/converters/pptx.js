'use strict';

// =========================================================================
// GENERATORE POWERPOINT (.pptx / OOXML) — IBRIDO & OGGETTI SEPARATI
// =========================================================================

function writePptxCommonParts(zip, pageCount, slideCx, slideCy) {
    const NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
    const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
    const XML_HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
    const RELS_OPEN = '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">';
    const EMPTY_TREE = '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';

    const idxArr = Array.from({ length: pageCount }, (_, i) => i);
    const slideOverrides = idxArr.map(i => `<Override PartName="/ppt/slides/slide${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`).join('');
    zip.file('[Content_Types].xml', `${XML_HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpeg" ContentType="image/jpeg"/><Default Extension="png" ContentType="image/png"/><Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/><Override PartName="/ppt/presProps.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presProps+xml"/><Override PartName="/ppt/viewProps.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.viewProps+xml"/><Override PartName="/ppt/tableStyles.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.tableStyles+xml"/><Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/><Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/><Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>${slideOverrides}</Types>`);
    zip.file('_rels/.rels', `${XML_HEAD}${RELS_OPEN}<Relationship Id="rId1" Type="${REL}/officeDocument" Target="ppt/presentation.xml"/></Relationships>`);

    const presRels = [
        `<Relationship Id="rId1" Type="${REL}/slideMaster" Target="slideMasters/slideMaster1.xml"/>`,
        `<Relationship Id="rIdTheme" Type="${REL}/theme" Target="theme/theme1.xml"/>`,
        `<Relationship Id="rIdPres" Type="${REL}/presProps" Target="presProps.xml"/>`,
        `<Relationship Id="rIdView" Type="${REL}/viewProps" Target="viewProps.xml"/>`,
        `<Relationship Id="rIdTbl" Type="${REL}/tableStyles" Target="tableStyles.xml"/>`,
        ...idxArr.map(i => `<Relationship Id="rId${i + 2}" Type="${REL}/slide" Target="slides/slide${i + 1}.xml"/>`)
    ];
    zip.file('ppt/_rels/presentation.xml.rels', `${XML_HEAD}${RELS_OPEN}${presRels.join('')}</Relationships>`);
    zip.file('ppt/presentation.xml', `${XML_HEAD}<p:presentation ${NS} saveSubsetFonts="1"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>${idxArr.map(i => `<p:sldId id="${256 + i}" r:id="rId${i + 2}"/>`).join('')}</p:sldIdLst><p:sldSz cx="${slideCx}" cy="${slideCy}"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`);
    zip.file('ppt/presProps.xml', `${XML_HEAD}<p:presentationPr ${NS}/>`);
    zip.file('ppt/viewProps.xml', `${XML_HEAD}<p:viewPr ${NS}><p:gridSpacing cx="76200" cy="76200"/></p:viewPr>`);
    zip.file('ppt/tableStyles.xml', `${XML_HEAD}<a:tblStyleLst xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" def="{5C22544A-7EE6-4342-B048-85BDC9FD1C3A}"/>`);
    zip.file('ppt/slideMasters/_rels/slideMaster1.xml.rels', `${XML_HEAD}${RELS_OPEN}<Relationship Id="rId1" Type="${REL}/slideLayout" Target="../slideLayouts/slideLayout1.xml"/><Relationship Id="rId2" Type="${REL}/theme" Target="../theme/theme1.xml"/></Relationships>`);
    zip.file('ppt/slideMasters/slideMaster1.xml', `${XML_HEAD}<p:sldMaster ${NS}><p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg><p:spTree>${EMPTY_TREE}</p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>`);
    zip.file('ppt/slideLayouts/_rels/slideLayout1.xml.rels', `${XML_HEAD}${RELS_OPEN}<Relationship Id="rId1" Type="${REL}/slideMaster" Target="../slideMasters/slideMaster1.xml"/></Relationships>`);
    zip.file('ppt/slideLayouts/slideLayout1.xml', `${XML_HEAD}<p:sldLayout ${NS} type="blank" preserve="1"><p:cSld name="Vuoto"><p:spTree>${EMPTY_TREE}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`);
    const solid = '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>';
    zip.file('ppt/theme/theme1.xml', `${XML_HEAD}<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Office Theme"><a:themeElements><a:clrScheme name="Office"><a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1><a:lt1><a:sysClr val="window" lastClr="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="44546A"/></a:dk2><a:lt2><a:srgbClr val="E7E6E6"/></a:lt2><a:accent1><a:srgbClr val="4472C4"/></a:accent1><a:accent2><a:srgbClr val="ED7D31"/></a:accent2><a:accent3><a:srgbClr val="A5A5A5"/></a:accent3><a:accent4><a:srgbClr val="FFC000"/></a:accent4><a:accent5><a:srgbClr val="5B9BD5"/></a:accent5><a:accent6><a:srgbClr val="70AD47"/></a:accent6><a:hlink><a:srgbClr val="0563C1"/></a:hlink><a:folHlink><a:srgbClr val="954F72"/></a:folHlink></a:clrScheme><a:fontScheme name="Office"><a:majorFont><a:latin typeface="Calibri Light"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme><a:fmtScheme name="Office"><a:fillStyleLst>${solid}${solid}${solid}</a:fillStyleLst><a:lnStyleLst><a:ln w="6350">${solid}</a:ln><a:ln w="12700">${solid}</a:ln><a:ln w="19050">${solid}</a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst>${solid}${solid}${solid}</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`);
}

function computeSlideDimensions(firstPage) {
    const fw = firstPage.ptWidth * PT_EMU, fh = firstPage.ptHeight * PT_EMU;
    let sc = Math.min(1, 51206400 / fw, 51206400 / fh);
    if (Math.min(fw, fh) * sc < 914400) sc = Math.min(914400 / Math.min(fw, fh), 51206400 / Math.max(fw, fh));
    return { slideCx: Math.round(fw * sc), slideCy: Math.round(fh * sc) };
}

/**
 * Modalità ibrida (Sfondo unico + caselle di testo).
 */
async function buildPptx(pages) {
    const zip = new JSZip();
    const NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
    const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
    const XML_HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
    const RELS_OPEN = '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">';
    const EMPTY_TREE = '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';

    const { slideCx, slideCy } = computeSlideDimensions(pages[0]);

    pages.forEach((p, idx) => {
        const n = idx + 1;
        const pw = p.ptWidth * PT_EMU, ph = p.ptHeight * PT_EMU;
        const ratio = Math.min(slideCx / pw, slideCy / ph);
        const offX = Math.round((slideCx - pw * ratio) / 2), offY = Math.round((slideCy - ph * ratio) / 2);
        const emuPerPt = PT_EMU * ratio;
        zip.file(`ppt/media/slide${n}.jpeg`, p.bgBytes, { compression: 'STORE' });
        p.bgBytes = null;

        const shapes = [`<p:pic><p:nvPicPr><p:cNvPr id="2" name="Sfondo pagina ${p.pageNum}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="rId2"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x="${offX}" y="${offY}"/><a:ext cx="${Math.round(pw * ratio)}" cy="${Math.round(ph * ratio)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`];

        p.segments.forEach((seg, sIdx) => {
            const x = Math.round(offX + seg.x * emuPerPt);
            const y = Math.round(offY + (seg.baseline - ascentOf(seg.family) * seg.fs) * emuPerPt);
            const cx = Math.max(25400, Math.round(seg.width * emuPerPt * 1.02));
            const cy = Math.max(25400, Math.round(seg.fs * 1.25 * emuPerPt));
            const spacing = letterSpacingFor(seg);
            const spc = spacing ? ` spc="${clamp(Math.round(spacing * ratio * 100), -400000, 400000)}"` : '';
            const runs = seg.runs.map(r => {
                const f = escapeXml(r.family);
                return `<a:r><a:rPr lang="it-IT" sz="${clamp(Math.round(r.size * ratio * 100), 100, 400000)}"${r.bold ? ' b="1"' : ''}${r.italic ? ' i="1"' : ''}${spc} dirty="0"><a:solidFill><a:srgbClr val="${r.color}"/></a:solidFill><a:latin typeface="${f}"/><a:cs typeface="${f}"/></a:rPr><a:t>${escapeXml(r.text)}</a:t></a:r>`;
            }).join('');
            shapes.push(`<p:sp><p:nvSpPr><p:cNvPr id="${sIdx + 3}" name="Testo ${sIdx + 1}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr><p:txBody><a:bodyPr wrap="none" lIns="0" tIns="0" rIns="0" bIns="0" rtlCol="0" anchor="t"><a:noAutofit/></a:bodyPr><a:lstStyle/><a:p><a:pPr algn="l"><a:lnSpc><a:spcPct val="100000"/></a:lnSpc><a:spcBef><a:spcPts val="0"/></a:spcBef><a:spcAft><a:spcPts val="0"/></a:spcAft></a:pPr>${runs}<a:endParaRPr lang="it-IT" sz="${clamp(Math.round(seg.fs * ratio * 100), 100, 400000)}" dirty="0"/></a:p></p:txBody></p:sp>`);
        });

        zip.file(`ppt/slides/_rels/slide${n}.xml.rels`, `${XML_HEAD}${RELS_OPEN}<Relationship Id="rId1" Type="${REL}/slideLayout" Target="../slideLayouts/slideLayout1.xml"/><Relationship Id="rId2" Type="${REL}/image" Target="../media/slide${n}.jpeg"/></Relationships>`);
        zip.file(`ppt/slides/slide${n}.xml`, `${XML_HEAD}<p:sld ${NS}><p:cSld><p:spTree>${EMPTY_TREE}${shapes.join('')}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`);
    });

    writePptxCommonParts(zip, pages.length, slideCx, slideCy);
    return generateZip(zip, 'application/vnd.openxmlformats-officedocument.presentationml.presentation');
}

/**
 * Modalità ad oggetti separati (100% modificabile in PowerPoint):
 * forme native colorate per i container, linee vettoriali modificabili,
 * immagini indipendenti spostabili e caselle di testo editabili.
 */
async function buildStructuredPptx(pagesRaw) {
    const zip = new JSZip();
    const NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
    const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
    const XML_HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
    const RELS_OPEN = '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">';
    const EMPTY_TREE = '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';

    const { slideCx, slideCy } = computeSlideDimensions(pagesRaw[0]);
    let imgGlobal = 0;
    let totalShapes = 0;
    let totalImages = 0;
    let totalTextBoxes = 0;

    pagesRaw.forEach((p, idx) => {
        const n = idx + 1;
        const pw = p.ptWidth * PT_EMU, ph = p.ptHeight * PT_EMU;
        const ratio = Math.min(slideCx / pw, slideCy / ph);
        const offX = Math.round((slideCx - pw * ratio) / 2), offY = Math.round((slideCy - ph * ratio) / 2);
        const emuPerPt = PT_EMU * ratio;

        const slideRels = [`<Relationship Id="rId1" Type="${REL}/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>`];
        const shapes = [];
        let shapeId = 2;

        // 1. Container colorati -> Rettangoli nativi PowerPoint
        for (const c of (p.containers || [])) {
            totalShapes++;
            const x = Math.round(offX + c.x * emuPerPt);
            const y = Math.round(offY + c.y * emuPerPt);
            const cx = Math.max(12700, Math.round(c.width * emuPerPt));
            const cy = Math.max(12700, Math.round(c.height * emuPerPt));
            const lnXml = c.borderColor
                ? `<a:ln w="12700"><a:solidFill><a:srgbClr val="${c.borderColor}"/></a:solidFill></a:ln>`
                : '<a:ln><a:noFill/></a:ln>';
            shapes.push(`<p:sp><p:nvSpPr><p:cNvPr id="${shapeId++}" name="Container ${shapeId}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:solidFill><a:srgbClr val="${c.fillColor}"/></a:solidFill>${lnXml}</p:spPr></p:sp>`);
        }

        // 2. Linee orizzontali e verticali -> Forme linea/rettangolo sottile native
        for (const hl of (p.hLines || [])) {
            totalShapes++;
            const x = Math.round(offX + hl.x1 * emuPerPt);
            const y = Math.round(offY + (hl.y - hl.thickness / 2) * emuPerPt);
            const cx = Math.max(12700, Math.round((hl.x2 - hl.x1) * emuPerPt));
            const cy = Math.max(9525, Math.round(hl.thickness * emuPerPt));
            shapes.push(`<p:sp><p:nvSpPr><p:cNvPr id="${shapeId++}" name="Linea H ${shapeId}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:solidFill><a:srgbClr val="${hl.color}"/></a:solidFill><a:ln><a:noFill/></a:ln></p:spPr></p:sp>`);
        }
        for (const vl of (p.vLines || [])) {
            totalShapes++;
            const x = Math.round(offX + (vl.x - vl.thickness / 2) * emuPerPt);
            const y = Math.round(offY + vl.y1 * emuPerPt);
            const cx = Math.max(9525, Math.round(vl.thickness * emuPerPt));
            const cy = Math.max(12700, Math.round((vl.y2 - vl.y1) * emuPerPt));
            shapes.push(`<p:sp><p:nvSpPr><p:cNvPr id="${shapeId++}" name="Linea V ${shapeId}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:solidFill><a:srgbClr val="${vl.color}"/></a:solidFill><a:ln><a:noFill/></a:ln></p:spPr></p:sp>`);
        }

        // 3. Immagini indipendenti -> Oggetti <p:pic> spostabili e ridimensionabili
        for (const im of (p.images || [])) {
            if (!im.bytes) continue;
            imgGlobal++;
            totalImages++;
            const mediaName = `img_${imgGlobal}.${im.ext}`;
            const rId = `rIdImg${imgGlobal}`;
            zip.file(`ppt/media/${mediaName}`, im.bytes, { compression: 'STORE' });
            im.bytes = null;
            slideRels.push(`<Relationship Id="${rId}" Type="${REL}/image" Target="../media/${mediaName}"/>`);

            const x = Math.round(offX + im.x * emuPerPt);
            const y = Math.round(offY + im.y * emuPerPt);
            const cx = Math.max(25400, Math.round(im.width * emuPerPt));
            const cy = Math.max(25400, Math.round(im.height * emuPerPt));
            shapes.push(`<p:pic><p:nvPicPr><p:cNvPr id="${shapeId++}" name="Immagine ${imgGlobal}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="${rId}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`);
        }

        // 4. Segmenti di testo -> Caselle di testo posizionate con precisione
        const segments = (p.lines || []).flatMap(l => l.segments);
        for (const seg of segments) {
            totalTextBoxes++;
            const x = Math.round(offX + seg.x * emuPerPt);
            const y = Math.round(offY + (seg.baseline - ascentOf(seg.family) * seg.fs) * emuPerPt);
            const cx = Math.max(25400, Math.round(seg.width * emuPerPt * 1.04));
            const cy = Math.max(25400, Math.round(seg.fs * 1.28 * emuPerPt));
            const spacing = letterSpacingFor(seg);
            const spc = spacing ? ` spc="${clamp(Math.round(spacing * ratio * 100), -400000, 400000)}"` : '';
            const runs = seg.runs.map(r => {
                const f = escapeXml(r.family);
                return `<a:r><a:rPr lang="it-IT" sz="${clamp(Math.round(r.size * ratio * 100), 100, 400000)}"${r.bold ? ' b="1"' : ''}${r.italic ? ' i="1"' : ''}${spc} dirty="0"><a:solidFill><a:srgbClr val="${r.color}"/></a:solidFill><a:latin typeface="${f}"/><a:cs typeface="${f}"/></a:rPr><a:t>${escapeXml(r.text)}</a:t></a:r>`;
            }).join('');
            shapes.push(`<p:sp><p:nvSpPr><p:cNvPr id="${shapeId++}" name="Testo ${shapeId}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr><p:txBody><a:bodyPr wrap="none" lIns="0" tIns="0" rIns="0" bIns="0" rtlCol="0" anchor="t"><a:noAutofit/></a:bodyPr><a:lstStyle/><a:p><a:pPr algn="l"><a:lnSpc><a:spcPct val="100000"/></a:lnSpc><a:spcBef><a:spcPts val="0"/></a:spcBef><a:spcAft><a:spcPts val="0"/></a:spcAft></a:pPr>${runs}<a:endParaRPr lang="it-IT" sz="${clamp(Math.round(seg.fs * ratio * 100), 100, 400000)}" dirty="0"/></a:p></p:txBody></p:sp>`);
        }

        zip.file(`ppt/slides/_rels/slide${n}.xml.rels`, `${XML_HEAD}${RELS_OPEN}${slideRels.join('')}</Relationships>`);
        zip.file(`ppt/slides/slide${n}.xml`, `${XML_HEAD}<p:sld ${NS}><p:cSld><p:spTree>${EMPTY_TREE}${shapes.join('')}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`);
    });

    writePptxCommonParts(zip, pagesRaw.length, slideCx, slideCy);
    const blob = await generateZip(zip, 'application/vnd.openxmlformats-officedocument.presentationml.presentation');
    return { blob, stats: { totalShapes, totalImages, totalTextBoxes } };
}
