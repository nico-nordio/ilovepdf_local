'use strict';

// =========================================================================
// ANALISI TESTO, FONT E LAYOUT IBRIDO
// =========================================================================
const FONT_ALIASES = [
    [/^(arial|helvetica|helv|arimo|liberationsans|nimbussans)/i, 'Arial'],
    [/^(timesnewroman|times|tinos|liberationserif|nimbusroman)/i, 'Times New Roman'],
    [/^(couriernew|courier|cousine|liberationmono|nimbusmono)/i, 'Courier New'],
    [/^calibri/i, 'Calibri'],
    [/^cambria/i, 'Cambria'],
    [/^segoe/i, 'Segoe UI'],
    [/^georgia/i, 'Georgia'],
    [/^verdana/i, 'Verdana'],
    [/^tahoma/i, 'Tahoma'],
    [/^garamond/i, 'Garamond'],
    [/^bookantiqua/i, 'Book Antiqua'],
    [/^century/i, 'Century Gothic'],
    [/^trebuchet/i, 'Trebuchet MS'],
    [/^symbol/i, 'Symbol'],
    [/^(zapfdingbats|dingbats)/i, 'Wingdings']
];

const FONT_ASCENT = {
    'Arial': 0.905,
    'Times New Roman': 0.891,
    'Courier New': 0.833,
    'Calibri': 0.952,
    'Cambria': 0.95,
    'Georgia': 0.917,
    'Verdana': 1.005,
    'Tahoma': 1.0,
    'Segoe UI': 1.079,
    'Garamond': 0.86,
    'Century Gothic': 1.006,
    'Trebuchet MS': 0.939
};

const ascentOf = (family) => FONT_ASCENT[family] || 0.9;

function resolveFont(page, fontName, styles) {
    const cached = state.fontCache.get(fontName);
    if (cached) return cached;
    let obj = null;
    try {
        if (page.commonObjs.has(fontName)) obj = page.commonObjs.get(fontName);
    } catch (_) {}
    const raw = String(obj?.name || '').replace(/^[A-Z]{6}\+/, '').replace(/["'\\<>&;]/g, '');
    const lower = raw.toLowerCase();
    const bold = !!(obj?.bold || obj?.black) || /bold|black|heavy|semibold|demi/.test(lower);
    const italic = !!obj?.italic || /italic|oblique/.test(lower);
    const base = raw.split(/[-,]/)[0].replace(/(PSMT|PS|MT|Std|Pro|LT)$/, '');
    const compact = base.replace(/\s+/g, '');
    let family = '';
    for (const [re, name] of FONT_ALIASES) {
        if (re.test(compact)) {
            family = name;
            break;
        }
    }
    if (!family && compact && !/^(cidfont|font\d*|f\d+|t\d+|tt\d+|unknown|g_)/i.test(compact) && !/^\d+$/.test(compact)) {
        family = base.replace(/([a-z])([A-Z])/g, '$1 $2').trim();
    }
    if (!family) {
        const generic = styles?.[fontName]?.fontFamily || '';
        family = generic === 'serif' ? 'Times New Roman' : generic === 'monospace' ? 'Courier New' : 'Arial';
    }
    const res = { family, bold, italic };
    if (obj) state.fontCache.set(fontName, res);
    return res;
}

let measureCtx = null;
const fontAvailCache = new Map();

function getMeasureCtx() {
    return measureCtx || (measureCtx = document.createElement('canvas').getContext('2d'));
}

function isFontAvailable(family) {
    if (fontAvailCache.has(family)) return fontAvailCache.get(family);
    const ctx = getMeasureCtx();
    const sample = 'mmmmmmmmmmlliWWQ@#0';
    let ok = false;
    for (const generic of ['monospace', 'serif', 'sans-serif']) {
        ctx.font = `72px ${generic}`;
        const w0 = ctx.measureText(sample).width;
        ctx.font = `72px "${family}", ${generic}`;
        if (Math.abs(ctx.measureText(sample).width - w0) > 0.5) {
            ok = true;
            break;
        }
    }
    fontAvailCache.set(family, ok);
    return ok;
}

function measureTextPt(text, run) {
    const ctx = getMeasureCtx();
    ctx.font = `${run.italic ? 'italic ' : ''}${run.bold ? 'bold ' : ''}100px "${run.family}", sans-serif`;
    return ctx.measureText(text).width * run.size / 100;
}

/** Spaziatura caratteri (pt) per far coincidere la larghezza del testo con quella originale nel PDF. */
function letterSpacingFor(seg) {
    const chars = Array.from(seg.text).length;
    if (chars < 2) return 0;
    let measured = 0;
    for (const r of seg.runs) {
        if (!isFontAvailable(r.family)) return 0;
        measured += measureTextPt(r.text, r);
    }
    const sp = clamp((seg.width - measured) / chars, -0.15 * seg.fs, 0.5 * seg.fs);
    return Math.abs(sp) < 0.02 ? 0 : sp;
}

/** Campionatore: confronta pagina completa e sfondo senza testo per capire se un elemento è visibile e di che colore è. */
function makeSampler(full, bg, W, H, scale) {
    return (x, baseline, width, fs) => {
        const x0 = clamp(Math.floor(x * scale), 0, W);
        const x1 = clamp(Math.ceil((x + width) * scale), 0, W);
        const y0 = clamp(Math.floor((baseline - fs * 0.95) * scale), 0, H);
        const y1 = clamp(Math.ceil((baseline + fs * 0.25) * scale), 0, H);
        if (x1 <= x0 || y1 <= y0) return { visible: false };
        const step = Math.max(1, Math.floor(Math.sqrt((x1 - x0) * (y1 - y0) / 20000)));
        let maxD = 0, count = 0;
        for (let y = y0; y < y1; y += step) {
            for (let x2 = x0, i = (y * W + x0) * 4; x2 < x1; x2 += step, i += 4 * step) {
                const d = Math.abs(full[i] - bg[i]) + Math.abs(full[i + 1] - bg[i + 1]) + Math.abs(full[i + 2] - bg[i + 2]);
                if (d > 40) {
                    count++;
                    if (d > maxD) maxD = d;
                }
            }
        }
        if (count < 2) return { visible: false };
        const thr = Math.max(40, maxD * 0.55);
        let r = 0, g = 0, b = 0, n = 0;
        for (let y = y0; y < y1; y += step) {
            for (let x2 = x0, i = (y * W + x0) * 4; x2 < x1; x2 += step, i += 4 * step) {
                const d = Math.abs(full[i] - bg[i]) + Math.abs(full[i + 1] - bg[i + 1]) + Math.abs(full[i + 2] - bg[i + 2]);
                if (d >= thr) {
                    r += full[i];
                    g += full[i + 1];
                    b += full[i + 2];
                    n++;
                }
            }
        }
        const hex = [r, g, b].map(v => Math.round(v / n).toString(16).padStart(2, '0')).join('').toUpperCase();
        return { visible: true, color: hex };
    };
}

function buildRuns(items) {
    const runs = [];
    let prev = null;
    for (const it of items) {
        let text = it.str;
        const last = runs[runs.length - 1];
        if (prev && it.x - prev.end > Math.min(prev.fs, it.fs) * 0.15 && !/\s$/.test(last.text) && !/^\s/.test(text)) {
            text = ' ' + text;
        }
        if (last && last.family === it.family && last.bold === it.bold && last.italic === it.italic && last.color === it.color && Math.abs(last.size - it.fs) < 0.3) {
            last.text += text;
        } else {
            runs.push({ text, family: it.family, bold: it.bold, italic: it.italic, color: it.color, size: it.fs });
        }
        prev = it;
    }
    if (runs.length) {
        runs[0].text = runs[0].text.replace(/^\s+/, '');
        runs[runs.length - 1].text = runs[runs.length - 1].text.replace(/\s+$/, '');
    }
    return runs.filter(r => r.text);
}

/** Raggruppa gli elementi in righe e segmenti (blocchi orizzontali contigui, es. colonne di tabelle). */
function groupLines(items) {
    const sorted = items.slice().sort((a, b) => a.baseline - b.baseline || a.x - b.x);
    const lines = [];
    for (const it of sorted) {
        let line = null;
        for (let k = lines.length - 1; k >= Math.max(0, lines.length - 3); k--) {
            if (Math.abs(lines[k].baseline - it.baseline) <= Math.max(1, Math.min(lines[k].fs, it.fs) * 0.35)) {
                line = lines[k];
                break;
            }
        }
        if (!line) {
            line = { baseline: it.baseline, fs: it.fs, items: [] };
            lines.push(line);
        }
        line.items.push(it);
        line.fs = Math.max(line.fs, it.fs);
    }
    lines.sort((a, b) => a.baseline - b.baseline);

    for (const line of lines) {
        line.items.sort((a, b) => a.x - b.x);
        const groups = [];
        let cur = null, prev = null;
        for (const it of line.items) {
            const gap = prev ? it.x - prev.end : 0;
            const fsRef = prev ? Math.max(prev.fs, it.fs) : it.fs;
            if (!cur || gap > fsRef * 1.2 || gap < -fsRef * 0.6) {
                cur = [];
                groups.push(cur);
            }
            cur.push(it);
            prev = it;
        }
        line.segments = groups.map(g => {
            const runs = buildRuns(g);
            const main = g.reduce((a, b) => (b.fs > a.fs ? b : a));
            const end = Math.max(...g.map(i => i.end));
            return {
                x: g[0].x,
                end,
                width: end - g[0].x,
                baseline: main.baseline,
                fs: main.fs,
                family: main.family,
                runs,
                text: runs.map(r => r.text).join('')
            };
        }).filter(s => s.text.trim());
        line.text = line.segments.map(s => s.text).join('   ');
    }
    return lines.filter(l => l.segments.length);
}

/**
 * Costruisce il modello testuale di una pagina dalle coordinate di PDF.js (transform, width, fontName).
 * Coordinate in punti, origine in alto a sinistra.
 */
function buildTextModel(textContent, viewport, page, { sampler = null, uprightOnly = false } = {}) {
    const styles = textContent.styles || {};
    const items = [];
    const seen = new Set();
    for (const it of textContent.items) {
        if (typeof it.str !== 'string' || !it.transform) continue;
        const str = it.str.replace(CTRL_RE, '');
        if (!str.trim()) continue;
        const tx = pdfjsLib.Util.transform(viewport.transform, it.transform);
        const fs = Math.hypot(tx[2], tx[3]);
        if (!(fs > 0.5)) continue;
        const upright = tx[0] > 0 && tx[3] < 0 && Math.abs(tx[1]) < fs * 0.03 && Math.abs(tx[2]) < fs * 0.03;
        if (uprightOnly && !upright) continue;
        const x = tx[4], baseline = tx[5];
        const key = `${str}|${Math.round(x)}|${Math.round(baseline)}`;
        if (seen.has(key)) continue; // testo duplicato (finto grassetto)
        seen.add(key);
        const width = it.width > 0 ? it.width * viewport.scale : str.length * fs * 0.5;
        const item = { str, x, baseline, width, end: x + width, fs, ...resolveFont(page, it.fontName, styles), color: '000000', visible: true };
        if (sampler) Object.assign(item, sampler(x, baseline, width, fs));
        items.push(item);
    }
    const visibleItems = sampler ? items.filter(i => i.visible) : items;
    const lines = groupLines(visibleItems);
    return {
        items,
        visibleItems,
        lines,
        segments: lines.flatMap(l => l.segments)
    };
}

function linesToText(lines) {
    const out = [];
    let prev = null;
    for (const l of lines) {
        if (prev && l.baseline - prev.baseline > Math.max(prev.fs, l.fs) * 1.8) out.push('');
        out.push(l.text);
        prev = l;
    }
    return out.join('\n');
}

async function getPageTextLines(page) {
    const tc = await page.getTextContent();
    return buildTextModel(tc, page.getViewport({ scale: 1 }), page).lines;
}

/**
 * Analisi "ibrida" per Word/PowerPoint:
 * 1) render completo, 2) render senza testo (= sfondo con foto e grafica), 3) confronto pixel per colore e visibilità
 * del testo, 4) ripristino nello sfondo di ciò che non diventa testo modificabile (moduli, glifi speciali).
 */
async function analyzeHybridPage(page, scale, wantPreview) {
    const vp1 = page.getViewport({ scale: 1 });
    const full = await renderPageToCanvas(page, scale);
    const bg = await TextSuppressor.run(() => renderPageToCanvas(page, scale));
    const textContent = await page.getTextContent();
    const W = full.width, H = full.height;
    const fd = full.getContext('2d').getImageData(0, 0, W, H).data;
    const bctx = bg.getContext('2d');
    const bImg = bctx.getImageData(0, 0, W, H);
    const bd = bImg.data;

    const model = buildTextModel(textContent, vp1, page, { sampler: makeSampler(fd, bd, W, H, scale), uprightOnly: true });

    const mask = new Uint8Array(W * H);
    for (const it of model.visibleItems) {
        const x0 = clamp(Math.floor(it.x * scale) - 2, 0, W);
        const x1 = clamp(Math.ceil(it.end * scale) + 2, 0, W);
        const y0 = clamp(Math.floor((it.baseline - it.fs * 1.05) * scale) - 2, 0, H);
        const y1 = clamp(Math.ceil((it.baseline + it.fs * 0.32) * scale) + 2, 0, H);
        for (let y = y0; y < y1; y++) mask.fill(1, y * W + x0, y * W + x1);
    }
    let repaired = false;
    for (let p = 0, i = 0; p < mask.length; p++, i += 4) {
        if (mask[p]) continue;
        if (Math.abs(fd[i] - bd[i]) + Math.abs(fd[i + 1] - bd[i + 1]) + Math.abs(fd[i + 2] - bd[i + 2]) > 24) {
            bd[i] = fd[i];
            bd[i + 1] = fd[i + 1];
            bd[i + 2] = fd[i + 2];
            repaired = true;
        }
    }
    if (repaired) bctx.putImageData(bImg, 0, 0);

    const preview = wantPreview ? await makePreviewBlob(full) : null;
    releaseCanvas(full);
    const bgBlob = await canvasToBlob(bg, 'image/jpeg', 0.92);
    releaseCanvas(bg);

    return {
        ptWidth: vp1.width,
        ptHeight: vp1.height,
        bgBytes: new Uint8Array(await bgBlob.arrayBuffer()),
        segments: model.segments,
        preview
    };
}
