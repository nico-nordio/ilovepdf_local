'use strict';

// =========================================================================
// ANALISI SEMANTICA DEL LAYOUT (FLOW) AD ALTA FEDELTÀ
// - Raggruppa rettangoli colorati adiacenti (es. celle affiancate di intestazioni CV)
// - Traccia i clipping path PDF e ritaglia immagini visibili con proporzioni esatte
// - Applica la legge tipografica di word-fit per distinguere wrap reali da a-capo
// - Ricostruisce container, layout affiancati, linee colorate, colonne con divisore,
//   tabelle, titoli, elenchi puntati/numerati e paragrafi a flusso.
// =========================================================================

function rgbToHex(r, g, b) {
    return [r, g, b].map(v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('').toUpperCase();
}

function isNearWhiteHex(hex) {
    if (!hex || hex.length !== 6) return true;
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    return r > 250 && g > 250 && b > 250;
}

/**
 * Ritaglia un'immagine direttamente dal canvas di sfondo già renderizzato (senza testo):
 * garantisce rispetto al 100% di clipping path, maschere, rotazioni, profili CMYK/ICC e proporzioni.
 */
async function cropImageFromCanvas(bgCanvas, scale, x, y, width, height) {
    const sx = clamp(Math.round(x * scale), 0, bgCanvas.width - 1);
    const sy = clamp(Math.round(y * scale), 0, bgCanvas.height - 1);
    const sw = clamp(Math.round(width * scale), 1, bgCanvas.width - sx);
    const sh = clamp(Math.round(height * scale), 1, bgCanvas.height - sy);
    if (sw < 8 || sh < 8) return null;

    const c = document.createElement('canvas');
    c.width = sw;
    c.height = sh;
    const ctx = c.getContext('2d');
    if (!ctx) {
        releaseCanvas(c);
        return null;
    }
    ctx.drawImage(bgCanvas, sx, sy, sw, sh, 0, 0, sw, sh);

    // Scarta ritagli completamente uniformi (es. rettangoli vuoti/maschere bianche)
    const data = ctx.getImageData(0, 0, sw, sh).data;
    const step = Math.max(1, Math.floor((sw * sh) / 600));
    const r0 = data[0], g0 = data[1], b0 = data[2];
    let diffPixels = 0;
    for (let p = 0; p < sw * sh; p += step) {
        const i = p * 4;
        if (Math.abs(data[i] - r0) + Math.abs(data[i + 1] - g0) + Math.abs(data[i + 2] - b0) > 14) {
            diffPixels++;
            if (diffPixels >= 4) break;
        }
    }
    if (diffPixels < 4) {
        releaseCanvas(c);
        return null;
    }

    const blob = await canvasToBlob(c, 'image/jpeg', 0.92);
    releaseCanvas(c);
    return { bytes: new Uint8Array(await blob.arrayBuffer()), ext: 'jpeg' };
}

function sampleLineColor(bd, W, H, scale, x1, y1, x2, y2) {
    const px1 = clamp(Math.round(x1 * scale), 0, W - 1);
    const py1 = clamp(Math.round(y1 * scale), 0, H - 1);
    const px2 = clamp(Math.round(x2 * scale), 0, W - 1);
    const py2 = clamp(Math.round(y2 * scale), 0, H - 1);
    const steps = Math.max(8, Math.min(80, Math.round(Math.hypot(px2 - px1, py2 - py1))));
    let sumR = 0, sumG = 0, sumB = 0, count = 0;

    for (let s = 1; s < steps; s++) {
        const t = s / steps;
        const cx = Math.round(px1 + (px2 - px1) * t);
        const cy = Math.round(py1 + (py2 - py1) * t);
        let bestR = 255, bestG = 255, bestB = 255, bestDist = -1;
        for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
                const x = clamp(cx + dx, 0, W - 1);
                const y = clamp(cy + dy, 0, H - 1);
                const i = (y * W + x) * 4;
                const d = (255 - bd[i]) + (255 - bd[i + 1]) + (255 - bd[i + 2]);
                if (d > bestDist) {
                    bestDist = d;
                    bestR = bd[i]; bestG = bd[i + 1]; bestB = bd[i + 2];
                }
            }
        }
        if (bestDist > 20) {
            sumR += bestR; sumG += bestG; sumB += bestB; count++;
        }
    }
    if (!count) return null;
    return rgbToHex(sumR / count, sumG / count, sumB / count);
}

function sampleRectFillColor(bd, W, H, scale, x, y, w, h) {
    const pts = [
        [x + Math.min(8, w * 0.06), y + Math.min(8, h * 0.1)],
        [x + w - Math.min(8, w * 0.06), y + Math.min(8, h * 0.1)],
        [x + w - Math.min(8, w * 0.06), y + h - Math.min(8, h * 0.1)],
        [x + Math.min(8, w * 0.06), y + h - Math.min(8, h * 0.1)],
        [x + w * 0.5, y + Math.min(6, h * 0.08)],
        [x + w * 0.5, y + h - Math.min(6, h * 0.08)],
        [x + w * 0.85, y + h * 0.5]
    ];
    const buckets = new Map();
    for (const [px, py] of pts) {
        const sx = clamp(Math.round(px * scale), 0, W - 1);
        const sy = clamp(Math.round(py * scale), 0, H - 1);
        const i = (sy * W + sx) * 4;
        const hex = rgbToHex(bd[i], bd[i + 1], bd[i + 2]);
        if (isNearWhiteHex(hex)) continue;
        const key = `${Math.round(bd[i] / 5)}_${Math.round(bd[i + 1] / 5)}_${Math.round(bd[i + 2] / 5)}`;
        const entry = buckets.get(key) || { count: 0, hex };
        entry.count++;
        buckets.set(key, entry);
    }
    let best = null;
    for (const entry of buckets.values()) {
        if (!best || entry.count > best.count) best = entry;
    }
    return best ? best.hex : null;
}

function intersectBbox(a, b) {
    if (!a) return b;
    if (!b) return a;
    const x = Math.max(a.x, b.x);
    const y = Math.max(a.y, b.y);
    const endX = Math.min(a.endX, b.endX);
    const endY = Math.min(a.endY, b.endY);
    return endX > x && endY > y ? { x, y, endX, endY, width: endX - x, height: endY - y } : null;
}

/**
 * Estrae immagini indipendenti (rispettando il clipping path), container colorati
 * e linee orizzontali/verticali con colore e spessore reali.
 */
async function extractPageGraphics(page, vp1, bgCanvas, bd, W, H, sampleScale) {
    const OPS = pdfjsLib.OPS;
    let opList;
    try {
        opList = await page.getOperatorList();
    } catch (_) {
        return { images: [], hLines: [], vLines: [], containers: [] };
    }

    const stack = [];
    let ctm = [1, 0, 0, 1, 0, 0];
    let lineWidth = 1;
    let fillColor = null;
    let strokeColor = null;
    let clipBbox = { x: 0, y: 0, endX: vp1.width, endY: vp1.height, width: vp1.width, height: vp1.height };

    const rawImages = [];
    const hLines = [];
    const vLines = [];
    const containers = [];
    let pendingRects = [];
    let pendingSegs = [];
    let pendingPathBbox = null;
    let nextClip = false;

    const toPagePt = (m, x, y) => {
        const px = m[0] * x + m[2] * y + m[4];
        const py = m[1] * x + m[3] * y + m[5];
        const t = vp1.transform;
        return [t[0] * px + t[2] * py + t[4], t[1] * px + t[3] * py + t[5]];
    };

    const ctmScale = (m) => ((Math.hypot(m[0], m[1]) + Math.hypot(m[2], m[3])) / 2) || 1;

    const expandPathBbox = (pt) => {
        if (!pendingPathBbox) {
            pendingPathBbox = { x: pt[0], y: pt[1], endX: pt[0], endY: pt[1] };
        } else {
            if (pt[0] < pendingPathBbox.x) pendingPathBbox.x = pt[0];
            if (pt[1] < pendingPathBbox.y) pendingPathBbox.y = pt[1];
            if (pt[0] > pendingPathBbox.endX) pendingPathBbox.endX = pt[0];
            if (pt[1] > pendingPathBbox.endY) pendingPathBbox.endY = pt[1];
        }
    };

    const pushHLine = (y, x1, x2, thickness, color) => {
        const cx1 = Math.max(clipBbox.x, x1);
        const cx2 = Math.min(clipBbox.endX, x2);
        if (cx2 - cx1 < 24 || y < clipBbox.y - 1 || y > clipBbox.endY + 1 || y < 2 || y > vp1.height - 2) return;
        const sampled = bd ? sampleLineColor(bd, W, H, sampleScale, cx1, y, cx2, y) : null;
        const col = (sampled && !isNearWhiteHex(sampled)) ? sampled : (color && !isNearWhiteHex(color) ? color : null);
        if (!col) return;
        hLines.push({ y, x1: cx1, x2: cx2, thickness: clamp(thickness, 0.5, 6), color: col });
    };

    const pushVLine = (x, y1, y2, thickness, color) => {
        const cy1 = Math.max(clipBbox.y, y1);
        const cy2 = Math.min(clipBbox.endY, y2);
        if (cy2 - cy1 < 16 || x < clipBbox.x - 1 || x > clipBbox.endX + 1 || x < 2 || x > vp1.width - 2) return;
        const sampled = bd ? sampleLineColor(bd, W, H, sampleScale, x, cy1, x, cy2) : null;
        const col = (sampled && !isNearWhiteHex(sampled)) ? sampled : (color && !isNearWhiteHex(color) ? color : null);
        if (!col) return;
        vLines.push({ x, y1: cy1, y2: cy2, thickness: clamp(thickness, 0.5, 6), color: col });
    };

    const applyClipIfPending = () => {
        if (nextClip && pendingPathBbox) {
            const pb = {
                x: pendingPathBbox.x,
                y: pendingPathBbox.y,
                endX: pendingPathBbox.endX,
                endY: pendingPathBbox.endY,
                width: pendingPathBbox.endX - pendingPathBbox.x,
                height: pendingPathBbox.endY - pendingPathBbox.y
            };
            const next = intersectBbox(clipBbox, pb);
            if (next) clipBbox = next;
        }
        nextClip = false;
        pendingPathBbox = null;
    };

    const commitPath = (isFill, isStroke) => {
        const scaledLw = lineWidth * ctmScale(ctm);

        for (const r of pendingRects) {
            const clipped = intersectBbox(clipBbox, { x: r.x, y: r.y, endX: r.x + r.w, endY: r.y + r.h });
            if (!clipped) continue;
            const { x, y, width: w, height: h } = clipped;

            if (isFill) {
                if (h <= 5.5 && w > 24) {
                    pushHLine(y + h / 2, x, x + w, Math.max(0.75, h), fillColor);
                } else if (w <= 5.5 && h > 16) {
                    pushVLine(x + w / 2, y, y + h, Math.max(0.75, w), fillColor);
                } else if (w > 28 && h > 20 && !(w > vp1.width * 0.96 && h > vp1.height * 0.96)) {
                    const sampled = bd ? sampleRectFillColor(bd, W, H, sampleScale, x, y, w, h) : fillColor;
                    const col = (sampled && !isNearWhiteHex(sampled)) ? sampled : (fillColor && !isNearWhiteHex(fillColor) ? fillColor : null);
                    if (col) {
                        containers.push({
                            x, y, width: w, height: h, endX: x + w, endY: y + h,
                            fillColor: col,
                            borderColor: isStroke && strokeColor && !isNearWhiteHex(strokeColor) ? strokeColor : null
                        });
                    }
                }
            }
            if (isStroke && w > 24 && h > 10) {
                if (h <= 5.5) {
                    pushHLine(y + h / 2, x, x + w, Math.max(0.75, scaledLw), strokeColor);
                } else if (w <= 5.5) {
                    pushVLine(x + w / 2, y, y + h, Math.max(0.75, scaledLw), strokeColor);
                } else if (!(w > vp1.width * 0.96 && h > vp1.height * 0.96)) {
                    const col = strokeColor && !isNearWhiteHex(strokeColor) ? strokeColor : null;
                    if (col) {
                        pushHLine(y, x, x + w, scaledLw, col);
                        pushHLine(y + h, x, x + w, scaledLw, col);
                        pushVLine(x, y, y + h, scaledLw, col);
                        pushVLine(x + w, y, y + h, scaledLw, col);
                    }
                }
            }
        }

        if (isStroke || isFill) {
            for (const [p1, p2] of pendingSegs) {
                const dx = Math.abs(p2[0] - p1[0]);
                const dy = Math.abs(p2[1] - p1[1]);
                const col = isStroke ? strokeColor : fillColor;
                if (dy < 2 && dx > 24) {
                    pushHLine((p1[1] + p2[1]) / 2, Math.min(p1[0], p2[0]), Math.max(p1[0], p2[0]), scaledLw, col);
                } else if (dx < 2 && dy > 16) {
                    pushVLine((p1[0] + p2[0]) / 2, Math.min(p1[1], p2[1]), Math.max(p1[1], p2[1]), scaledLw, col);
                }
            }
        }

        applyClipIfPending();
        pendingRects = [];
        pendingSegs = [];
    };

    const recordImageBbox = (m) => {
        const pts = [
            toPagePt(m, 0, 0),
            toPagePt(m, 1, 0),
            toPagePt(m, 0, 1),
            toPagePt(m, 1, 1)
        ];
        const xs = pts.map(p => p[0]);
        const ys = pts.map(p => p[1]);
        const raw = {
            x: Math.max(0, Math.min(...xs)),
            y: Math.max(0, Math.min(...ys)),
            endX: Math.min(vp1.width, Math.max(...xs)),
            endY: Math.min(vp1.height, Math.max(...ys))
        };
        const visible = intersectBbox(clipBbox, raw);
        if (!visible) return;
        if (visible.width < 16 || visible.height < 16) return;
        if (visible.width > vp1.width * 0.96 && visible.height > vp1.height * 0.96) return;
        rawImages.push(visible);
    };

    const parseColorRGB = (args) => {
        if (!args || args.length < 3) return null;
        const maxV = Math.max(args[0], args[1], args[2]);
        const k = maxV <= 1 ? 255 : 1;
        return rgbToHex(args[0] * k, args[1] * k, args[2] * k);
    };

    for (let i = 0; i < opList.fnArray.length; i++) {
        const fn = opList.fnArray[i];
        const args = opList.argsArray[i];
        if (fn === OPS.save) {
            stack.push({ ctm: ctm.slice(), lineWidth, fillColor, strokeColor, clipBbox: { ...clipBbox } });
        } else if (fn === OPS.restore) {
            if (stack.length) {
                const prev = stack.pop();
                ctm = prev.ctm;
                lineWidth = prev.lineWidth;
                fillColor = prev.fillColor;
                strokeColor = prev.strokeColor;
                clipBbox = prev.clipBbox;
            }
        } else if (fn === OPS.transform) {
            ctm = pdfjsLib.Util.transform(ctm, args);
        } else if (fn === OPS.setLineWidth) {
            lineWidth = Number(args?.[0]) || 1;
        } else if (fn === OPS.setFillRGBColor) {
            fillColor = parseColorRGB(args);
        } else if (fn === OPS.setStrokeRGBColor) {
            strokeColor = parseColorRGB(args);
        } else if (fn === OPS.setFillGray) {
            const v = (Number(args?.[0]) || 0) * (args?.[0] <= 1 ? 255 : 1);
            fillColor = rgbToHex(v, v, v);
        } else if (fn === OPS.setStrokeGray) {
            const v = (Number(args?.[0]) || 0) * (args?.[0] <= 1 ? 255 : 1);
            strokeColor = rgbToHex(v, v, v);
        } else if (fn === OPS.clip || fn === OPS.eoClip) {
            nextClip = true;
        } else if (fn === OPS.paintImageXObject || fn === OPS.paintInlineImageXObject) {
            recordImageBbox(ctm);
        } else if (fn === OPS.constructPath && Array.isArray(args?.[0]) && Array.isArray(args?.[1])) {
            const subOps = args[0];
            const coords = args[1];
            let ci = 0;
            let cur = null;
            let startPt = null;
            let pathPts = [];
            for (const sub of subOps) {
                if (sub === OPS.moveTo) {
                    cur = toPagePt(ctm, coords[ci], coords[ci + 1]);
                    startPt = cur;
                    pathPts = [cur];
                    expandPathBbox(cur);
                    ci += 2;
                } else if (sub === OPS.lineTo) {
                    const nxt = toPagePt(ctm, coords[ci], coords[ci + 1]);
                    ci += 2;
                    if (cur) pendingSegs.push([cur, nxt]);
                    pathPts.push(nxt);
                    expandPathBbox(nxt);
                    cur = nxt;
                } else if (sub === OPS.curveTo) {
                    cur = toPagePt(ctm, coords[ci + 4], coords[ci + 5]);
                    pathPts.push(cur);
                    expandPathBbox(cur);
                    ci += 6;
                } else if (sub === OPS.curveTo2 || sub === OPS.curveTo3) {
                    cur = toPagePt(ctm, coords[ci + 2], coords[ci + 3]);
                    pathPts.push(cur);
                    expandPathBbox(cur);
                    ci += 4;
                } else if (sub === OPS.closePath) {
                    if (cur && startPt) pendingSegs.push([cur, startPt]);
                    if (pathPts.length >= 4 && pathPts.length <= 5) {
                        const xs = pathPts.map(p => p[0]);
                        const ys = pathPts.map(p => p[1]);
                        const rx = Math.min(...xs), ry = Math.min(...ys);
                        const rw = Math.max(...xs) - rx, rh = Math.max(...ys) - ry;
                        if (rw > 0.5 && rh > 0.5) pendingRects.push({ x: rx, y: ry, w: rw, h: rh });
                    }
                    cur = startPt;
                } else if (sub === OPS.rectangle) {
                    const rx = coords[ci], ry = coords[ci + 1], rw = coords[ci + 2], rh = coords[ci + 3];
                    ci += 4;
                    const pts = [
                        toPagePt(ctm, rx, ry),
                        toPagePt(ctm, rx + rw, ry),
                        toPagePt(ctm, rx + rw, ry + rh),
                        toPagePt(ctm, rx, ry + rh)
                    ];
                    pts.forEach(expandPathBbox);
                    const xs = pts.map(p => p[0]);
                    const ys = pts.map(p => p[1]);
                    const x0 = Math.min(...xs), y0 = Math.min(...ys);
                    pendingRects.push({ x: x0, y: y0, w: Math.max(...xs) - x0, h: Math.max(...ys) - y0 });
                }
            }
        } else if (fn === OPS.fill || fn === OPS.eoFill) {
            commitPath(true, false);
        } else if (fn === OPS.stroke || fn === OPS.closeStroke) {
            commitPath(false, true);
        } else if (fn === OPS.fillStroke || fn === OPS.eoFillStroke || fn === OPS.closeFillStroke || fn === OPS.closeEOFillStroke) {
            commitPath(true, true);
        } else if (fn === OPS.endPath) {
            applyClipIfPending();
            pendingRects = [];
            pendingSegs = [];
        }
    }

    // Deduplica bbox immagini sovrapposte (es. immagine + maschera) e ritaglia dal canvas bg pulito
    const images = [];
    for (const raw of rawImages) {
        const dup = images.some(im =>
            Math.abs(im.x - raw.x) < 5 && Math.abs(im.y - raw.y) < 5 &&
            Math.abs(im.width - raw.width) < 5 && Math.abs(im.height - raw.height) < 5
        );
        if (dup) continue;
        if (!bgCanvas) continue;
        const cropped = await cropImageFromCanvas(bgCanvas, sampleScale, raw.x, raw.y, raw.width, raw.height);
        if (!cropped) continue;
        images.push({
            type: 'image',
            x: raw.x,
            y: raw.y,
            endX: raw.endX,
            endY: raw.endY,
            width: raw.width,
            height: raw.height,
            bytes: cropped.bytes,
            ext: cropped.ext
        });
    }

    // Deduplica container sovrapposti o contenuti interamente in un container identico
    const uniqContainers = [];
    for (const c of containers) {
        // Escludi rettangoli che coincidono esattamente con un'immagine (es. placeholder sotto la foto)
        const sameAsImg = images.some(im =>
            Math.abs(im.x - c.x) < 4 && Math.abs(im.y - c.y) < 4 &&
            Math.abs(im.width - c.width) < 4 && Math.abs(im.height - c.height) < 4
        );
        if (sameAsImg) continue;
        const dup = uniqContainers.some(u =>
            Math.abs(u.x - c.x) < 6 && Math.abs(u.y - c.y) < 6 &&
            Math.abs(u.width - c.width) < 6 && Math.abs(u.height - c.height) < 6
        );
        if (!dup) uniqContainers.push(c);
    }

    const uniqHLines = [];
    for (const hl of hLines) {
        const dup = uniqHLines.some(u => Math.abs(u.y - hl.y) < 3 && Math.abs(u.x1 - hl.x1) < 8 && Math.abs(u.x2 - hl.x2) < 8);
        if (!dup) uniqHLines.push(hl);
    }
    const uniqVLines = [];
    for (const vl of vLines) {
        const dup = uniqVLines.some(u => Math.abs(u.x - vl.x) < 3 && Math.abs(u.y1 - vl.y1) < 8 && Math.abs(u.y2 - vl.y2) < 8);
        if (!dup) uniqVLines.push(vl);
    }

    return { images, hLines: uniqHLines, vLines: uniqVLines, containers: uniqContainers };
}

// =========================================================================
// REGOLE TIPOGRAFICHE DI PARAGRAFO, TITOLI ED ELENCHI
// =========================================================================
const BULLET_RE = /^([•●▪◦·‣⁃■□◆◇➢➤►✓✔–—\-*])\s+(.*)$/;
const ORDERED_RE = /^((?:\d{1,3}(?:\.\d{1,3})*|[a-zA-Z])[\.\)]|\(\d{1,3}\))\s+(.*)$/;
// Campi "Etichetta: valore" (es. "Indirizzo: ...", "Telefono: ...", "Email: ...", "P.IVA: ...")
const LABEL_LINE_RE = /^[A-ZÀ-ÖØ-Ý][A-Za-zÀ-ÿ0-9/.\s'-]{0,22}:\s+\S/;

function stripPrefixFromRuns(runs, count) {
    const out = [];
    let rem = count;
    for (const r of runs) {
        if (rem <= 0) {
            out.push({ ...r });
        } else if (r.text.length <= rem) {
            rem -= r.text.length;
        } else {
            out.push({ ...r, text: r.text.slice(rem) });
            rem = 0;
        }
    }
    if (out.length) out[0].text = out[0].text.replace(/^\s+/, '');
    return out.filter(r => r.text);
}

function mergeLineSegmentsToRuns(segments) {
    const runs = [];
    for (let s = 0; s < segments.length; s++) {
        if (s > 0 && runs.length) {
            runs[runs.length - 1] = { ...runs[runs.length - 1], text: runs[runs.length - 1].text + '   ' };
        }
        for (const r of segments[s].runs) runs.push({ ...r });
    }
    return runs;
}

function estimateWordPt(word, run) {
    if (!word) return 0;
    if (typeof measureTextPt === 'function' && run?.family) {
        try { return measureTextPt(word, run); } catch (_) {}
    }
    return word.length * (run?.size || 11) * 0.52;
}

function detectAlignment(paraLines, marginLeft, contentRight, contentWidth) {
    if (paraLines.length === 1) {
        const l = paraLines[0];
        const leftGap = l.x - marginLeft;
        const rightGap = contentRight - l.end;
        const widthRatio = (l.end - l.x) / contentWidth;
        if (widthRatio < 0.86 && leftGap > 18 && rightGap > 18 && Math.abs(leftGap - rightGap) < 16) return 'center';
        if (widthRatio < 0.75 && rightGap < 12 && leftGap > contentWidth * 0.35) return 'right';
        return 'left';
    }
    const nonLast = paraLines.slice(0, -1);
    const allTouchRight = nonLast.every(l => (contentRight - l.end) < 14);
    const allTouchLeft = nonLast.slice(1).every(l => Math.abs(l.x - paraLines[1].x) < 10);
    if (allTouchRight && allTouchLeft && nonLast.length >= 2) return 'both';

    const allCentered = paraLines.every(l => {
        const lg = l.x - marginLeft;
        const rg = contentRight - l.end;
        return lg > 14 && rg > 14 && Math.abs(lg - rg) < 16;
    });
    if (allCentered) return 'center';

    return 'left';
}

/**
 * Converte un elenco di righe in paragrafi a flusso usando la legge tipografica di word-fit:
 * due righe vengono unite solo se la prima parola della seconda riga NON poteva entrare
 * nello spazio residuo a destra della riga precedente.
 */
function buildParagraphsFromLines(lines, images, marginLeft, contentWidth, bodySize, { allowHeadings = true } = {}) {
    if (!lines.length) return [];
    const contentRight = marginLeft + contentWidth;
    // Margine destro effettivo osservato nel blocco (utile per colonne strette o box con padding interno)
    const observedMaxEnd = Math.max(...lines.map(l => l.segments[l.segments.length - 1].end));
    const wrapRightEdge = Math.min(contentRight, Math.max(observedMaxEnd, marginLeft + contentWidth * 0.82));

    const out = [];
    let i = 0;

    while (i < lines.length) {
        const line = lines[i];
        const lineX = line.segments[0].x;
        const lineEnd = line.segments[line.segments.length - 1].end;
        const lineRuns = mergeLineSegmentsToRuns(line.segments);
        const fullText = lineRuns.map(r => r.text).join('').trim();
        const isAllBold = lineRuns.length > 0 && lineRuns.every(r => r.bold);

        let headingLevel = 0;
        if (allowHeadings && fullText.length < 150 && line.segments.length === 1) {
            if (line.fs >= bodySize * 1.45) headingLevel = 1;
            else if (line.fs >= bodySize * 1.22) headingLevel = 2;
            else if (line.fs >= bodySize * 1.08 && isAllBold && fullText.length < 100) headingLevel = 3;
        }

        const bulletMatch = !headingLevel ? fullText.match(BULLET_RE) : null;
        const orderedMatch = !headingLevel && !bulletMatch ? fullText.match(ORDERED_RE) : null;

        const paraLines = [{ line, x: lineX, end: lineEnd, runs: lineRuns, text: fullText }];
        let k = i + 1;

        while (k < lines.length) {
            const nxt = lines[k];
            const prev = paraLines[paraLines.length - 1];
            const gapY = nxt.baseline - prev.line.baseline;
            const maxFs = Math.max(prev.line.fs, nxt.fs);

            const imgBetween = images.some(im => im.y > prev.line.baseline - 4 && im.y < nxt.baseline - nxt.fs * 0.5);
            if (imgBetween) break;
            if (gapY > maxFs * 1.52 || gapY < 0) break;
            if (Math.abs(nxt.fs - prev.line.fs) > Math.max(1.2, prev.line.fs * 0.12)) break;

            const nxtRuns = mergeLineSegmentsToRuns(nxt.segments);
            const nxtText = nxtRuns.map(r => r.text).join('').trim();
            if (!nxtText) break;

            // Non unire mai elenchi o righe "Etichetta: valore" (es. Telefono:, Email:, Indirizzo:)
            if (BULLET_RE.test(nxtText) || ORDERED_RE.test(nxtText) || LABEL_LINE_RE.test(nxtText)) break;

            const prevAllBold = prev.runs.length > 0 && prev.runs.every(r => r.bold);
            const nxtAllBold = nxtRuns.length > 0 && nxtRuns.every(r => r.bold);
            if (prevAllBold !== nxtAllBold) break;

            const nxtX = nxt.segments[0].x;
            const nxtEnd = nxt.segments[nxt.segments.length - 1].end;

            // Legge tipografica di word-fit: la prima parola della riga successiva entrava nella precedente?
            const firstWord = nxtText.split(/\s+/)[0] || '';
            const firstWordW = estimateWordPt(firstWord, nxtRuns[0]);
            const remainingSpace = wrapRightEdge - prev.end;
            if (remainingSpace > firstWordW + prev.line.fs * 0.45 + 6) {
                break; // C'era ampio spazio per la parola => a-capo intenzionale nel documento originale!
            }

            if (headingLevel > 0) {
                if (Math.abs(nxtX - prev.x) > 12) break;
            } else {
                const baseLeft = paraLines.length > 1 ? paraLines[1].x : prev.x;
                const indentDiff = Math.abs(nxtX - baseLeft);
                const isFirstLineIndent = paraLines.length === 1 && prev.x > nxtX && (prev.x - nxtX) <= 36;
                const isHangingContinuation = (bulletMatch || orderedMatch) && nxtX >= prev.x - 4 && nxtX <= prev.x + 36;
                if (indentDiff > 12 && !isFirstLineIndent && !isHangingContinuation) break;
            }

            paraLines.push({ line: nxt, x: nxtX, end: nxtEnd, runs: nxtRuns, text: nxtText });
            k++;
        }

        const alignment = detectAlignment(paraLines, marginLeft, contentRight, contentWidth);

        let mergedRuns = [];
        for (let rIdx = 0; rIdx < paraLines.length; rIdx++) {
            let rList = paraLines[rIdx].runs;
            if (rIdx === 0 && bulletMatch) {
                rList = stripPrefixFromRuns(rList, bulletMatch[1].length);
            }
            if (rIdx > 0 && mergedRuns.length && rList.length) {
                const lastRun = mergedRuns[mergedRuns.length - 1];
                const firstNext = rList[0];
                if (/[a-zàèéìòù]-$/.test(lastRun.text) && /^[a-zàèéìòù]/.test(firstNext.text)) {
                    lastRun.text = lastRun.text.slice(0, -1);
                } else if (!/\s$/.test(lastRun.text) && !/^\s/.test(firstNext.text)) {
                    lastRun.text += ' ';
                }
            }
            for (const r of rList) {
                const last = mergedRuns[mergedRuns.length - 1];
                if (last && last.family === r.family && last.bold === r.bold && last.italic === r.italic && last.color === r.color && Math.abs(last.size - r.size) < 0.3) {
                    last.text += r.text;
                } else {
                    mergedRuns.push({ ...r });
                }
            }
        }

        const firstX = paraLines[0].x;
        const bodyX = paraLines.length > 1 ? paraLines[1].x : firstX;
        const leftIndentPt = Math.max(0, bodyX - marginLeft);
        const firstLinePt = paraLines.length > 1 ? (firstX - bodyX) : 0;

        let lineSpacingPt = 0;
        if (paraLines.length > 1) {
            let sumGap = 0;
            for (let g = 1; g < paraLines.length; g++) sumGap += (paraLines[g].line.baseline - paraLines[g - 1].line.baseline);
            lineSpacingPt = sumGap / (paraLines.length - 1);
        }

        out.push({
            type: 'paragraph',
            y: paraLines[0].line.baseline - paraLines[0].line.fs * 0.9,
            endY: paraLines[paraLines.length - 1].line.baseline + paraLines[paraLines.length - 1].line.fs * 0.2,
            fs: paraLines[0].line.fs,
            headingLevel,
            isBullet: !!bulletMatch,
            isOrdered: !!orderedMatch,
            alignment,
            leftIndentPt,
            firstLinePt: (bulletMatch || orderedMatch) ? 0 : (Math.abs(firstLinePt) > 6 && Math.abs(firstLinePt) < 42 ? firstLinePt : 0),
            lineSpacingPt,
            runs: mergedRuns
        });

        i = k;
    }

    for (let b = 0; b < out.length; b++) {
        out[b].spaceBeforePt = b === 0 ? 0 : clamp(Math.max(0, out[b].y - out[b - 1].endY), 0, 48);
    }
    return out;
}

// =========================================================================
// COSTRUZIONE SEZIONI A COLONNE, CONTAINER E TABELLE
// =========================================================================

/**
 * Raggruppa container colorati adiacenti sulla stessa fascia orizzontale
 * (es. tabella d'intestazione in cui cella sinistra e cella destra sono due rettangoli separati).
 */
function groupAdjacentContainers(containers) {
    const sorted = containers.slice().sort((a, b) => a.y - b.y || a.x - b.x);
    const groups = [];
    const used = new Set();

    for (let i = 0; i < sorted.length; i++) {
        if (used.has(i)) continue;
        const seed = sorted[i];
        used.add(i);
        const row = [seed];
        let changed = true;
        while (changed) {
            changed = false;
            for (let j = 0; j < sorted.length; j++) {
                if (used.has(j)) continue;
                const cand = sorted[j];
                // Verifica sovrapposizione verticale significativa e non-sovrapposizione orizzontale
                const minY = Math.max(row[0].y, cand.y);
                const maxY = Math.min(row[0].endY, cand.endY);
                const overlapH = maxY - minY;
                const minH = Math.min(row[0].height, cand.height);
                if (overlapH < minH * 0.65) continue;

                const overlapsX = row.some(r => Math.min(r.endX, cand.endX) - Math.max(r.x, cand.x) > 8);
                if (overlapsX) continue;

                const touchesSide = row.some(r => Math.abs(r.endX - cand.x) <= 18 || Math.abs(cand.endX - r.x) <= 18);
                if (touchesSide) {
                    row.push(cand);
                    used.add(j);
                    changed = true;
                }
            }
        }
        row.sort((a, b) => a.x - b.x);
        groups.push({
            x: Math.min(...row.map(r => r.x)),
            y: Math.min(...row.map(r => r.y)),
            endX: Math.max(...row.map(r => r.endX)),
            endY: Math.max(...row.map(r => r.endY)),
            width: Math.max(...row.map(r => r.endX)) - Math.min(...row.map(r => r.x)),
            height: Math.max(...row.map(r => r.endY)) - Math.min(...row.map(r => r.y)),
            cells: row
        });
    }
    return groups;
}

/**
 * Partiziona gli elementi (immagini e righe di testo) di un'area in colonne affiancate
 * quando non si sovrappongono sull'asse X (es. foto a sinistra + testo a destra in un unico container).
 */
function splitElementsIntoColumns(boxX, boxEndX, boxLines, boxImgs, bodySize) {
    if (!boxImgs.length) {
        const minTextX = boxLines.length ? Math.min(...boxLines.flatMap(l => l.segments.map(s => s.x))) : boxX + 10;
        const padLeft = clamp(Math.max(0, minTextX - boxX), 0, 48);
        const colW = Math.max(60, (boxEndX - boxX) - padLeft - 8);
        return [{
            width: Math.max(60, boxEndX - boxX),
            padLeftPt: padLeft,
            blocks: buildParagraphsFromLines(boxLines, [], boxX + padLeft, colW, bodySize, { allowHeadings: true })
        }];
    }

    if (!boxLines.length && boxImgs.length === 1) {
        const im = boxImgs[0];
        const padLeft = clamp(Math.max(0, im.x - boxX), 0, 48);
        return [{
            width: Math.max(40, boxEndX - boxX),
            padLeftPt: padLeft,
            blocks: [{ ...im, alignment: 'left', spaceBeforePt: 0 }]
        }];
    }

    // Caso 1+ immagini + testo (o più immagini affiancate): partizione lungo l'asse X
    if (boxImgs.length === 1 && boxLines.length > 0) {
        const img = boxImgs[0];
        const textMinX = Math.min(...boxLines.flatMap(l => l.segments.map(s => s.x)));
        const textMaxX = Math.max(...boxLines.flatMap(l => l.segments.map(s => s.end)));

        if (img.endX <= textMinX + 8) {
            const splitX = (img.endX + textMinX) / 2;
            const leftColW = Math.max(img.width + 8, splitX - boxX);
            const rightColW = Math.max(80, boxEndX - splitX);
            const imgPadLeft = clamp(Math.max(0, img.x - boxX), 0, 36);
            const textPadLeft = clamp(Math.max(4, textMinX - splitX), 4, 36);
            return [
                {
                    width: leftColW,
                    padLeftPt: imgPadLeft,
                    blocks: [{ ...img, alignment: 'left', spaceBeforePt: 0 }]
                },
                {
                    width: rightColW,
                    padLeftPt: textPadLeft,
                    blocks: buildParagraphsFromLines(boxLines, [], textMinX, Math.max(80, boxEndX - textMinX - 8), bodySize, { allowHeadings: true })
                }
            ];
        }

        if (textMaxX <= img.x + 8) {
            const splitX = (textMaxX + img.x) / 2;
            const leftColW = Math.max(80, splitX - boxX);
            const rightColW = Math.max(img.width + 8, boxEndX - splitX);
            const textPadLeft = clamp(Math.max(0, textMinX - boxX), 0, 36);
            const imgPadLeft = clamp(Math.max(4, img.x - splitX), 4, 36);
            return [
                {
                    width: leftColW,
                    padLeftPt: textPadLeft,
                    blocks: buildParagraphsFromLines(boxLines, [], textMinX, Math.max(80, splitX - textMinX - 4), bodySize, { allowHeadings: true })
                },
                {
                    width: rightColW,
                    padLeftPt: imgPadLeft,
                    blocks: [{ ...img, alignment: 'left', spaceBeforePt: 0 }]
                }
            ];
        }
    }

    // Più immagini affiancate senza testo sovrapposto
    if (!boxLines.length && boxImgs.length > 1) {
        const sortedImgs = boxImgs.slice().sort((a, b) => a.x - b.x);
        const nonOverlap = sortedImgs.every((im, idx) => idx === 0 || im.x >= sortedImgs[idx - 1].endX - 4);
        if (nonOverlap) {
            return sortedImgs.map((im, idx) => {
                const leftEdge = idx === 0 ? boxX : (sortedImgs[idx - 1].endX + im.x) / 2;
                const rightEdge = idx === sortedImgs.length - 1 ? boxEndX : (im.endX + sortedImgs[idx + 1].x) / 2;
                return {
                    width: Math.max(im.width + 8, rightEdge - leftEdge),
                    padLeftPt: clamp(Math.max(0, im.x - leftEdge), 0, 24),
                    blocks: [{ ...im, alignment: 'center', spaceBeforePt: 0 }]
                };
            });
        }
    }

    // Fallback verticale dentro il container
    const paras = buildParagraphsFromLines(boxLines, boxImgs, boxX + 10, Math.max(80, (boxEndX - boxX) - 20), bodySize, { allowHeadings: true });
    const inner = [...paras, ...boxImgs.map(im => ({ ...im, alignment: 'center', spaceBeforePt: 6 }))].sort((a, b) => a.y - b.y);
    return [{ width: Math.max(60, boxEndX - boxX), padLeftPt: 10, blocks: inner }];
}

function clusterColumns(lines) {
    const xs = [];
    for (const l of lines) {
        for (const s of l.segments) xs.push(s.x);
    }
    xs.sort((a, b) => a - b);
    const cols = [];
    for (const x of xs) {
        const last = cols[cols.length - 1];
        if (!last || x - last.anchor > 20) {
            cols.push({ anchor: x, sum: x, count: 1 });
        } else {
            last.sum += x;
            last.count++;
            last.anchor = last.sum / last.count;
        }
    }
    return cols.map(c => c.anchor);
}

/**
 * Tabella a 2 colonne divisa da una linea verticale (es. Esperienza / Istruzione nei CV):
 * mantiene l'allineamento sinistro esatto con il titolo e la distanza esatta dalla linea divisoria.
 */
function buildVerticalSplitTable(regionLines, vLine, marginLeft, contentWidth, bodySize) {
    const splitX = vLine.x;
    const leftW = Math.max(60, splitX - marginLeft);
    const rightW = Math.max(100, (marginLeft + contentWidth) - splitX);

    const rightSegXs = regionLines.flatMap(l => l.segments.filter(s => (s.x + s.end) / 2 >= splitX).map(s => s.x));
    const rightMinX = rightSegXs.length ? Math.min(...rightSegXs) : splitX + 10;
    const rightPadPt = clamp(Math.max(6, rightMinX - splitX), 6, 36);

    const rawRows = [];
    let curRow = null;
    for (const line of regionLines) {
        const leftSegs = line.segments.filter(s => (s.x + s.end) / 2 < splitX);
        const rightSegs = line.segments.filter(s => (s.x + s.end) / 2 >= splitX);
        if (leftSegs.length > 0 || !curRow) {
            curRow = {
                topY: line.baseline - line.fs * 0.9,
                endY: line.baseline + line.fs * 0.25,
                leftLines: [],
                rightLines: []
            };
            rawRows.push(curRow);
        }
        curRow.endY = Math.max(curRow.endY, line.baseline + line.fs * 0.25);
        if (leftSegs.length) curRow.leftLines.push({ ...line, segments: leftSegs });
        if (rightSegs.length) curRow.rightLines.push({ ...line, segments: rightSegs });
    }

    const rows = rawRows.map((rr, idx) => {
        const rowGapPt = idx < rawRows.length - 1
            ? clamp(Math.max(4, rawRows[idx + 1].topY - rr.endY), 4, 28)
            : 4;
        const leftParas = buildParagraphsFromLines(rr.leftLines, [], marginLeft, leftW - 6, bodySize, { allowHeadings: false });
        const rightParas = buildParagraphsFromLines(rr.rightLines, [], rightMinX, rightW - rightPadPt, bodySize, { allowHeadings: false });
        return {
            padBottomPt: rowGapPt,
            cells: [leftParas, rightParas]
        };
    });

    return {
        type: 'table',
        y: Math.min(vLine.y1, regionLines[0].baseline - regionLines[0].fs),
        endY: Math.max(vLine.y2, regionLines[regionLines.length - 1].baseline + regionLines[regionLines.length - 1].fs * 0.3),
        colWidths: [leftW, rightW],
        colPadsPt: [0, rightPadPt],
        rows,
        isRichCells: true,
        hasBorders: false,
        insideV: { color: vLine.color, sizePt: vLine.thickness }
    };
}

function tryBuildTable(tableLines, hLines, vLines, marginLeft, contentWidth) {
    if (tableLines.length < 2) return null;
    const cols = clusterColumns(tableLines);
    if (cols.length < 2 || cols.length > 10) return null;

    const topY = tableLines[0].baseline - tableLines[0].fs;
    const botY = tableLines[tableLines.length - 1].baseline + tableLines[tableLines.length - 1].fs * 0.35;

    const rows = tableLines.map(line => {
        const cells = Array.from({ length: cols.length }, () => []);
        for (const seg of line.segments) {
            let bestCol = 0;
            let bestDist = Infinity;
            for (let c = 0; c < cols.length; c++) {
                const d = Math.abs(seg.x - cols[c]);
                if (d < bestDist) { bestDist = d; bestCol = c; }
            }
            cells[bestCol].push(seg);
        }
        return { padBottomPt: 3, cells };
    });

    const colRight = cols.slice(1);
    const maxEnd = Math.max(...tableLines.flatMap(l => l.segments.map(s => s.end)), marginLeft + contentWidth * 0.6);
    colRight.push(Math.max(maxEnd, cols[cols.length - 1] + 40));
    const colWidths = cols.map((c, i) => Math.max(36, colRight[i] - c));

    const matchedH = hLines.find(hl => hl.y >= topY - 10 && hl.y <= botY + 10 && (hl.x2 - hl.x1) > contentWidth * 0.3);
    const matchedV = vLines.find(vl => vl.y2 >= topY - 6 && vl.y1 <= botY + 6);

    return {
        type: 'table',
        y: topY,
        endY: botY,
        colWidths,
        rows,
        isRichCells: false,
        hasBorders: !!(matchedH || matchedV),
        borderColor: matchedH?.color || matchedV?.color || 'CBD5E1'
    };
}

/**
 * Ricostruisce i blocchi a flusso della pagina.
 * Accetta opzionalmente margini di sezione già unificati (`sectionMargins`) per coerenza multipagina.
 */
function buildFlowBlocks(lines, images, hLines, vLines, containers, ptWidth, ptHeight, bodySize, sectionMargins = null) {
    const margins = sectionMargins || computePageMargins(lines, images, hLines, containers, ptWidth, ptHeight);
    const { marginLeft, marginRight, marginTop, marginBottom } = margins;
    const contentWidth = Math.max(120, ptWidth - marginLeft - marginRight);
    const contentRight = marginLeft + contentWidth;

    const usedLines = new Set();
    const usedImages = new Set();
    const usedHLines = new Set();
    const usedVLines = new Set();
    const blocks = [];

    // ---------------------------------------------------------------------
    // FASE 1: GRUPPI DI CONTAINER COLORATI (singoli o celle adiacenti affiancate)
    // ---------------------------------------------------------------------
    const containerGroups = groupAdjacentContainers(containers || []);
    for (const grp of containerGroups) {
        const columns = [];
        let hasAnyContent = false;

        for (const cellBox of grp.cells) {
            const boxLines = [];
            lines.forEach((l, idx) => {
                if (usedLines.has(idx)) return;
                const cy = l.baseline - l.fs * 0.35;
                const cx = (l.segments[0].x + l.segments[l.segments.length - 1].end) / 2;
                if (cy >= cellBox.y - 6 && cy <= cellBox.endY + 6 && cx >= cellBox.x - 6 && cx <= cellBox.endX + 6) {
                    boxLines.push({ l, idx });
                }
            });
            const boxImgs = [];
            images.forEach((im, idx) => {
                if (usedImages.has(idx)) return;
                const cx = im.x + im.width / 2;
                const cy = im.y + im.height / 2;
                if (cy >= cellBox.y - 8 && cy <= cellBox.endY + 8 && cx >= cellBox.x - 8 && cx <= cellBox.endX + 8) {
                    boxImgs.push({ im, idx });
                }
            });

            if (boxLines.length || boxImgs.length) hasAnyContent = true;
            boxLines.forEach(x => usedLines.add(x.idx));
            boxImgs.forEach(x => usedImages.add(x.idx));

            const splitCols = splitElementsIntoColumns(
                cellBox.x,
                cellBox.endX,
                boxLines.map(x => x.l),
                boxImgs.map(x => x.im),
                bodySize
            );
            for (const sc of splitCols) {
                columns.push({
                    ...sc,
                    fillColor: cellBox.fillColor,
                    borderColor: cellBox.borderColor
                });
            }
        }

        if (!hasAnyContent) continue;

        const padTopPt = clamp(Math.max(4, computeInnerTopOffset(grp, columns)), 4, 24);
        const padBottomPt = clamp(Math.max(4, computeInnerBottomOffset(grp, columns)), 4, 24);

        blocks.push({
            type: 'container',
            x: grp.x,
            y: grp.y,
            endY: grp.endY,
            totalWidth: grp.width,
            padTopPt,
            padBottomPt,
            fillColor: grp.cells[0]?.fillColor || null,
            borderColor: grp.cells[0]?.borderColor || null,
            columns
        });
    }

    // ---------------------------------------------------------------------
    // FASE 2: FASCE CON IMMAGINI AFFIANCATE (a testo o ad altre immagini)
    // ---------------------------------------------------------------------
    for (let imIdx = 0; imIdx < images.length; imIdx++) {
        if (usedImages.has(imIdx)) continue;
        const seedImg = images[imIdx];

        // Cerca altre immagini sulla stessa riga orizzontale
        const rowImgs = [{ im: seedImg, idx: imIdx }];
        for (let j = imIdx + 1; j < images.length; j++) {
            if (usedImages.has(j)) continue;
            const cand = images[j];
            const overlapY = Math.min(seedImg.endY, cand.endY) - Math.max(seedImg.y, cand.y);
            const overlapX = Math.min(seedImg.endX, cand.endX) - Math.max(seedImg.x, cand.x);
            if (overlapY > Math.min(seedImg.height, cand.height) * 0.5 && overlapX <= 4) {
                rowImgs.push({ im: cand, idx: j });
            }
        }

        const bandTop = Math.min(...rowImgs.map(r => r.im.y));
        const bandBot = Math.max(...rowImgs.map(r => r.im.endY));
        const besideLines = [];
        lines.forEach((l, lIdx) => {
            if (usedLines.has(lIdx)) return;
            const cy = l.baseline - l.fs * 0.35;
            if (cy >= bandTop - 6 && cy <= bandBot + 6) besideLines.push({ l, lIdx });
        });

        if (rowImgs.length === 1 && !besideLines.length) continue;

        // Verifica che testo e immagine non si sovrappongano in X
        if (besideLines.length) {
            const overlapsText = besideLines.some(bl => {
                const lx0 = bl.l.segments[0].x;
                const lx1 = bl.l.segments[bl.l.segments.length - 1].end;
                return rowImgs.some(ri => Math.min(lx1, ri.im.endX) - Math.max(lx0, ri.im.x) > 8);
            });
            if (overlapsText) continue;
        }

        rowImgs.forEach(r => usedImages.add(r.idx));
        besideLines.forEach(x => usedLines.add(x.lIdx));

        const cols = splitElementsIntoColumns(
            marginLeft,
            contentRight,
            besideLines.map(x => x.l),
            rowImgs.map(x => x.im),
            bodySize
        );
        blocks.push({
            type: 'container',
            x: marginLeft,
            y: besideLines.length ? Math.min(bandTop, besideLines[0].l.baseline - besideLines[0].l.fs) : bandTop,
            endY: besideLines.length ? Math.max(bandBot, besideLines[besideLines.length - 1].l.baseline + 3) : bandBot,
            totalWidth: contentWidth,
            padTopPt: 2,
            padBottomPt: 2,
            fillColor: null,
            borderColor: null,
            columns: cols
        });
    }

    // ---------------------------------------------------------------------
    // FASE 3: SEZIONI A 2 COLONNE CON LINEA VERTICALE DIVISORIA
    // ---------------------------------------------------------------------
    vLines.forEach((vl, vlIdx) => {
        if (usedVLines.has(vlIdx)) return;
        if (vl.y2 - vl.y1 < 24) return;
        if (vl.x < marginLeft + 40 || vl.x > contentRight - 60) return;

        const regionLines = [];
        lines.forEach((l, lIdx) => {
            if (usedLines.has(lIdx)) return;
            const cy = l.baseline - l.fs * 0.35;
            if (cy >= vl.y1 - 8 && cy <= vl.y2 + 8) regionLines.push({ l, lIdx });
        });
        if (regionLines.length < 2) return;

        const hasLeft = regionLines.some(x => x.l.segments.some(s => (s.x + s.end) / 2 < vl.x));
        const hasRight = regionLines.some(x => x.l.segments.some(s => (s.x + s.end) / 2 >= vl.x));
        if (!hasLeft || !hasRight) return;

        usedVLines.add(vlIdx);
        regionLines.forEach(x => usedLines.add(x.lIdx));
        blocks.push(buildVerticalSplitTable(regionLines.map(x => x.l), vl, marginLeft, contentWidth, bodySize));
    });

    // ---------------------------------------------------------------------
    // FASE 4: RIGHE RIMANENTI (TABELLE + PARAGRAFI A FLUSSO)
    // ---------------------------------------------------------------------
    const remLines = lines.filter((_, idx) => !usedLines.has(idx));
    const remImages = images.filter((_, idx) => !usedImages.has(idx));

    let i = 0;
    while (i < remLines.length) {
        if (remLines[i].segments.length >= 2) {
            let j = i;
            while (j < remLines.length && remLines[j].segments.length >= 2) {
                if (j > i && (remLines[j].baseline - remLines[j - 1].baseline) > Math.max(remLines[j].fs, remLines[j - 1].fs) * 3.0) break;
                j++;
            }
            if (j - i >= 2) {
                const tbl = tryBuildTable(remLines.slice(i, j), hLines, vLines, marginLeft, contentWidth);
                if (tbl) {
                    blocks.push(tbl);
                    i = j;
                    continue;
                }
            }
        }

        let k = i + 1;
        while (k < remLines.length) {
            if (remLines[k].segments.length >= 2 && k + 1 < remLines.length && remLines[k + 1].segments.length >= 2) break;
            k++;
        }
        const paras = buildParagraphsFromLines(remLines.slice(i, k), remImages, marginLeft, contentWidth, bodySize, { allowHeadings: true });
        blocks.push(...paras);
        i = k;
    }

    for (const img of remImages) {
        const leftGap = img.x - marginLeft;
        const rightGap = contentRight - (img.x + img.width);
        let alignment = 'left';
        if (Math.abs(leftGap - rightGap) < 20) alignment = 'center';
        else if (rightGap < 16 && leftGap > contentWidth * 0.25) alignment = 'right';
        blocks.push({ ...img, leftIndentPt: alignment === 'left' ? Math.max(0, leftGap) : 0, alignment });
    }

    // ---------------------------------------------------------------------
    // FASE 5: LINEE ORIZZONTALI COLORATE
    // ---------------------------------------------------------------------
    hLines.forEach((hl, hlIdx) => {
        if (usedHLines.has(hlIdx)) return;
        const len = hl.x2 - hl.x1;
        if (len < contentWidth * 0.35) return;

        const insideOther = blocks.some(b =>
            ((b.type === 'table' && b.hasBorders) || b.type === 'container') &&
            hl.y >= b.y - 4 && hl.y <= b.endY + 4
        );
        if (insideOther) return;

        let bestPara = null;
        let bestDist = 16;
        for (const b of blocks) {
            if (b.type !== 'paragraph') continue;
            const d = hl.y - b.endY;
            if (d >= -4 && d <= bestDist) {
                bestDist = d;
                bestPara = b;
            }
        }
        if (bestPara && !bestPara.bottomBorder) {
            bestPara.bottomBorder = { color: hl.color, sizePt: hl.thickness, gapPt: Math.max(1, Math.round(bestDist)) };
            bestPara.endY = Math.max(bestPara.endY, hl.y + hl.thickness);
            usedHLines.add(hlIdx);
        } else {
            blocks.push({ type: 'hr', y: hl.y, endY: hl.y + hl.thickness, color: hl.color, sizePt: hl.thickness });
            usedHLines.add(hlIdx);
        }
    });

    blocks.sort((a, b) => a.y - b.y);

    for (let b = 0; b < blocks.length; b++) {
        if (b === 0) {
            blocks[b].spaceBeforePt = clamp(Math.max(0, blocks[0].y - marginTop), 0, 36);
        } else {
            const gap = blocks[b].y - blocks[b - 1].endY;
            blocks[b].spaceBeforePt = clamp(Math.max(0, gap), 0, 56);
        }
    }

    return {
        marginLeft,
        marginRight,
        marginTop,
        marginBottom,
        contentWidth,
        blocks
    };
}

function computeInnerTopOffset(grp, columns) {
    const ys = columns.flatMap(c => c.blocks.map(b => b.y)).filter(Number.isFinite);
    return ys.length ? Math.max(2, Math.min(...ys) - grp.y) : 8;
}

function computeInnerBottomOffset(grp, columns) {
    const ys = columns.flatMap(c => c.blocks.map(b => b.endY)).filter(Number.isFinite);
    return ys.length ? Math.max(2, grp.endY - Math.max(...ys)) : 8;
}

function computePageMargins(lines, images, hLines, containers, ptWidth, ptHeight) {
    const xs = [];
    const endXs = [];
    const ys = [];
    const endYs = [];

    for (const l of lines) {
        xs.push(l.segments[0].x);
        endXs.push(l.segments[l.segments.length - 1].end);
        ys.push(l.baseline - l.fs * 0.9);
        endYs.push(l.baseline + l.fs * 0.25);
    }
    for (const im of images) {
        xs.push(im.x); endXs.push(im.endX);
        ys.push(im.y); endYs.push(im.endY);
    }
    for (const c of (containers || [])) {
        xs.push(c.x); endXs.push(c.endX);
        ys.push(c.y); endYs.push(c.endY);
    }
    for (const hl of (hLines || [])) {
        xs.push(hl.x1); endXs.push(hl.x2);
        ys.push(hl.y); endYs.push(hl.y + hl.thickness);
    }

    return {
        marginLeft: xs.length ? clamp(Math.floor(Math.min(...xs)), 24, 90) : 54,
        marginRight: endXs.length ? clamp(Math.floor(ptWidth - Math.max(...endXs)), 24, 90) : 54,
        marginTop: ys.length ? clamp(Math.floor(Math.min(...ys)), 24, 84) : 48,
        marginBottom: endYs.length ? clamp(Math.floor(ptHeight - Math.max(...endYs)), 24, 84) : 48
    };
}

/**
 * Calcola margini coerenti su tutte le pagine con lo stesso formato carta,
 * evitando che una pagina quasi vuota alteri i margini delle pagine piene.
 */
function computeUnifiedSectionMargins(pagesRaw) {
    return pagesRaw.map((p) => {
        const sameGroup = pagesRaw.filter(o => Math.abs(o.ptWidth - p.ptWidth) < 2 && Math.abs(o.ptHeight - p.ptHeight) < 2);
        const perPage = sameGroup.map(o => computePageMargins(o.lines, o.images, o.hLines, o.containers, o.ptWidth, o.ptHeight));
        return {
            marginLeft: Math.min(...perPage.map(m => m.marginLeft)),
            marginRight: Math.min(...perPage.map(m => m.marginRight)),
            marginTop: Math.min(...perPage.map(m => m.marginTop)),
            marginBottom: Math.min(...perPage.map(m => m.marginBottom))
        };
    });
}

function computeBodyFontSize(pagesRaw) {
    const counts = new Map();
    for (const p of pagesRaw) {
        for (const l of p.lines) {
            const bucket = Math.round(l.fs * 2) / 2;
            counts.set(bucket, (counts.get(bucket) || 0) + l.text.length);
        }
    }
    let bestSize = 11;
    let bestWeight = -1;
    for (const [size, weight] of counts.entries()) {
        if (weight > bestWeight) {
            bestWeight = weight;
            bestSize = size;
        }
    }
    return bestSize;
}

/**
 * Analisi leggera solo testo + vettori (senza rendering su canvas):
 * velocissima per TXT, Markdown e JSON anche su centinaia di pagine.
 */
async function analyzeTextStructurePage(page) {
    const vp1 = page.getViewport({ scale: 1 });
    const textContent = await page.getTextContent();
    const model = buildTextModel(textContent, vp1, page, { uprightOnly: false });
    const graphics = await extractPageGraphics(page, vp1, null, null, 0, 0, 1);
    return {
        ptWidth: vp1.width,
        ptHeight: vp1.height,
        lines: model.lines,
        images: [],
        hLines: graphics.hLines,
        vLines: graphics.vLines,
        containers: []
    };
}

/**
 * Analisi completa di pagina per Word / PowerPoint / HTML semantico:
 * scala adattiva (2× per ritagli nitidi delle foto, ridotta automaticamente su pagine enormi).
 */
async function analyzeFlowPage(page, wantPreview) {
    const vp1 = page.getViewport({ scale: 1 });
    const maxDim = Math.max(vp1.width, vp1.height);
    const sampleScale = maxDim > 1200 ? 1.35 : 1.85;

    const full = await renderPageToCanvas(page, sampleScale);
    const bg = await TextSuppressor.run(() => renderPageToCanvas(page, sampleScale));
    const textContent = await page.getTextContent();
    const W = full.width, H = full.height;
    const fd = full.getContext('2d').getImageData(0, 0, W, H).data;
    const bd = bg.getContext('2d').getImageData(0, 0, W, H).data;

    const model = buildTextModel(textContent, vp1, page, {
        sampler: makeSampler(fd, bd, W, H, sampleScale),
        uprightOnly: false
    });

    const preview = wantPreview ? await makePreviewBlob(full) : null;
    const graphics = await extractPageGraphics(page, vp1, bg, bd, W, H, sampleScale);

    // Fallback per pagine scansionate senza testo né immagini estratte
    if (model.lines.length === 0 && graphics.images.length === 0) {
        const scanBlob = await canvasToBlob(full, 'image/jpeg', 0.9);
        graphics.images.push({
            type: 'image',
            x: 36,
            y: 36,
            endX: vp1.width - 36,
            endY: vp1.height - 36,
            width: Math.max(100, vp1.width - 72),
            height: Math.max(100, vp1.height - 72),
            bytes: new Uint8Array(await scanBlob.arrayBuffer()),
            ext: 'jpeg'
        });
    }

    releaseCanvas(full);
    releaseCanvas(bg);

    return {
        ptWidth: vp1.width,
        ptHeight: vp1.height,
        lines: model.lines,
        images: graphics.images,
        hLines: graphics.hLines,
        vLines: graphics.vLines,
        containers: graphics.containers,
        preview
    };
}
