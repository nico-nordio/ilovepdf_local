'use strict';

// =========================================================================
// UTILITÀ GENERALI
// =========================================================================
class CancelError extends Error {}

function checkCancel() {
    if (state.cancelRequested) throw new CancelError('Annullato');
}

function requestCancel() {
    state.cancelRequested = true;
    updateProgress(null, 'Annullamento in corso…');
}

function escapeHtml(str) {
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function escapeXml(str) {
    return String(str)
        .replace(CTRL_RE, '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');
}

function formatBytes(bytes) {
    if (!bytes) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB'];
    const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
    return `${parseFloat((bytes / Math.pow(1024, i)).toFixed(i ? 1 : 0))} ${units[i]}`;
}

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const getNum = (id, def) => {
    const v = parseFloat($(id)?.value);
    return Number.isFinite(v) ? v : def;
};
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

function showToast(message, type = 'info') {
    const colors = { success: 'bg-emerald-600', error: 'bg-red-600', info: 'bg-gray-900' };
    const toast = document.createElement('div');
    toast.className = `pointer-events-auto px-4 py-3 rounded-xl shadow-lg text-sm font-semibold text-white transition-all duration-300 ${colors[type] || colors.info}`;
    toast.textContent = message;
    $('toast-container').appendChild(toast);
    setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateY(8px)';
        setTimeout(() => toast.remove(), 300);
    }, type === 'error' ? 5000 : 3200);
}

function releaseCanvas(canvas) {
    if (!canvas) return;
    canvas.width = 0;
    canvas.height = 0;
}

function canvasToBlob(canvas, mime, quality) {
    return new Promise((resolve, reject) =>
        canvas.toBlob(
            b => b ? resolve(b) : reject(new Error('Immagine troppo grande per il browser: riduci la risoluzione.')),
            mime,
            quality
        )
    );
}

function blobToDataURL(blob) {
    return new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(r.result);
        r.onerror = reject;
        r.readAsDataURL(blob);
    });
}

async function makePreviewBlob(source) {
    const w = Math.min(480, source.width);
    const c = document.createElement('canvas');
    c.width = w;
    c.height = Math.max(1, Math.round(source.height * w / source.width));
    const ctx = c.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, 0, 0, c.width, c.height);
    const blob = await canvasToBlob(c, 'image/jpeg', 0.82);
    releaseCanvas(c);
    return blob;
}

function revokeUrls(list) {
    while (list.length) URL.revokeObjectURL(list.pop());
}

function updateProgress(percent, text) {
    if (percent !== null) {
        const p = clamp(Math.round(percent), 0, 100);
        $('progress-bar').style.width = `${p}%`;
        $('progress-percent').textContent = `${p}%`;
    }
    if (text) $('progress-status').textContent = text;
}

function triggerDownload(blob, filename) {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
}
