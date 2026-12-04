'use strict';

// =========================================================================
// NAVIGAZIONE, STRUMENTI E OPZIONI DINAMICHE
// =========================================================================
function showView(id) {
    ['view-home', 'view-upload', 'view-workspace', 'view-processing', 'view-result']
        .forEach(v => $(v).classList.toggle('hidden', v !== id));
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function goHome() {
    if (!state.busy) showView('view-home');
}

function openFilePicker(append = false) {
    if (state.busy) return;
    state.appendNextPick = !!append;
    $('pdf-file-input').click();
}

function renderHomeGrid() {
    $('tools-grid').innerHTML = TOOL_GROUPS.map(g => `
        <div>
            <div class="flex items-baseline gap-3 mb-4">
                <h2 class="text-lg font-extrabold text-gray-900">${g.title}</h2>
                <span class="text-xs font-semibold text-gray-400 uppercase tracking-wider">${g.subtitle}</span>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                ${TOOLS.filter(t => t.group === g.id).map(t => `
                    <button type="button" onclick="selectTool('${t.id}')" class="group text-left bg-white rounded-2xl p-5 border border-gray-200/80 shadow-sm hover:shadow-xl hover:border-brand/40 transition-all hover:-translate-y-1 flex gap-4 items-start">
                        <span class="w-12 h-12 rounded-xl ${t.colorBg} ${t.colorText} flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform">${t.icon}</span>
                        <span class="min-w-0">
                            <span class="block text-base font-extrabold text-gray-900 group-hover:text-brand transition-colors">${t.name}</span>
                            <span class="block text-sm text-gray-500 leading-relaxed mt-1">${t.desc}</span>
                        </span>
                    </button>`).join('')}
            </div>
        </div>`).join('');
}

function renderFormatChips() {
    $('format-chips').innerHTML = TOOLS.map(t =>
        `<button type="button" class="chip" data-tool="${t.id}" onclick="switchTool('${t.id}')"><span class="${t.colorText}">${t.icon}</span>${t.short}</button>`
    ).join('');
}

function selectTool(toolId) {
    const tool = TOOLS.find(t => t.id === toolId);
    if (!tool) return;
    state.currentTool = tool;
    if (state.pdfDoc || state.batchFiles.length > 1) {
        updateWorkspaceToolUI();
        showView('view-workspace');
        return;
    }
    const icon = $('upload-tool-icon');
    icon.className = `inline-flex items-center justify-center w-16 h-16 rounded-2xl mb-4 ${tool.colorBg} ${tool.colorText}`;
    icon.innerHTML = tool.icon;
    $('upload-tool-title').textContent = tool.name;
    $('upload-tool-desc').textContent = tool.desc;
    showView('view-upload');
}

function switchTool(toolId) {
    const tool = TOOLS.find(t => t.id === toolId);
    if (!tool) return;
    state.currentTool = tool;
    updateWorkspaceToolUI();
}

const selectField = (id, label, options, selected) => `
    <div>
        <label for="${id}" class="block text-xs font-bold uppercase tracking-wider text-gray-500 mb-2">${label}</label>
        <select id="${id}" onchange="updateMemoryWarning()" class="w-full bg-gray-50 border border-gray-300 text-gray-900 text-sm rounded-xl p-3 cursor-pointer">
            ${options.map(([v, l]) => `<option value="${v}"${String(v) === String(selected) ? ' selected' : ''}>${l}</option>`).join('')}
        </select>
    </div>`;

const checkField = (id, title, desc, checked = true) => `
    <label class="flex items-start gap-3 p-3 bg-gray-50 rounded-xl border border-gray-200 cursor-pointer">
        <input type="checkbox" id="${id}" ${checked ? 'checked' : ''} class="mt-0.5 w-4 h-4 accent-brand">
        <span class="text-xs text-gray-700 leading-relaxed"><strong class="block text-gray-900">${title}</strong>${desc}</span>
    </label>`;

function renderDynamicOptions(toolId) {
    const scaleOpts = [
        [1.5, 'Standard (1.5×) – più leggero'],
        [2, 'Alta (2×) – consigliata'],
        [3, 'Massima (3×) – stampa']
    ];
    let html = '';
    switch (toolId) {
        case 'doc':
            html = `
                <div>
                    <label for="opt-docx-mode" class="block text-xs font-bold uppercase tracking-wider text-gray-500 mb-2">Modalità di conversione</label>
                    <select id="opt-docx-mode" onchange="onDocxModeChange()" class="w-full bg-gray-50 border border-gray-300 text-gray-900 text-sm rounded-xl p-3 cursor-pointer">
                        <option value="flow" selected>Modificabile (Flusso Word) – consigliata</option>
                        <option value="hybrid">Layout esatto (Ibrido)</option>
                    </select>
                </div>
                <div id="opt-scale-wrap" class="hidden">
                    ${selectField('opt-scale', 'Qualità grafica e foto', scaleOpts, 2)}
                </div>`;
            break;
        case 'pptx':
            html = `
                <div>
                    <label for="opt-pptx-mode" class="block text-xs font-bold uppercase tracking-wider text-gray-500 mb-2">Modalità slide</label>
                    <select id="opt-pptx-mode" onchange="onPptxModeChange()" class="w-full bg-gray-50 border border-gray-300 text-gray-900 text-sm rounded-xl p-3 cursor-pointer">
                        <option value="elements" selected>Modificabile (Oggetti separati) – consigliata</option>
                        <option value="hybrid">Layout esatto (Sfondo unico)</option>
                    </select>
                </div>
                <div id="opt-scale-wrap" class="hidden">
                    ${selectField('opt-scale', 'Qualità grafica e foto', scaleOpts, 2)}
                </div>`;
            break;
        case 'jpg':
            html = selectField('opt-scale', 'Risoluzione', scaleOpts, 2) + `
                <div>
                    <div class="flex justify-between items-center mb-2">
                        <label for="opt-quality" class="text-xs font-bold uppercase tracking-wider text-gray-500">Qualità JPG</label>
                        <span id="opt-quality-val" class="text-xs font-bold text-brand">92%</span>
                    </div>
                    <input type="range" id="opt-quality" min="50" max="100" value="92" oninput="document.getElementById('opt-quality-val').textContent=this.value+'%'" class="w-full accent-brand cursor-pointer">
                </div>`;
            break;
        case 'png':
            html = selectField('opt-scale', 'Risoluzione', scaleOpts, 2);
            break;
        case 'single-image':
            html = selectField('opt-scale', 'Risoluzione', [[1, 'Compatta (1×)'], [1.5, 'Bilanciata (1.5×) – consigliata'], [2, 'Alta (2×)']], 1.5) +
                   selectField('opt-gap', 'Spazio tra le pagine', [[0, 'Nessuno'], [16, 'Medio (16 px)'], [32, 'Ampio (32 px)']], 16);
            break;
        case 'html':
            html = `
                <div>
                    <label for="opt-html-mode" class="block text-xs font-bold uppercase tracking-wider text-gray-500 mb-2">Modalità HTML</label>
                    <select id="opt-html-mode" onchange="onHtmlModeChange()" class="w-full bg-gray-50 border border-gray-300 text-gray-900 text-sm rounded-xl p-3 cursor-pointer">
                        <option value="semantic" selected>Modificabile (HTML5 + CSS) – consigliata</option>
                        <option value="exact">Layout esatto (Sfondo + testo selezionabile)</option>
                    </select>
                </div>
                <div id="opt-scale-wrap" class="hidden">
                    ${selectField('opt-scale', 'Qualità pagine', [[1.5, 'Standard (1.5×) – file leggero'], [2, 'Alta (2×)']], 1.5)}
                </div>`;
            break;
        case 'txt':
            html = checkField('opt-separators', 'Separatori di pagina', 'Aggiunge <code>--- Pagina X ---</code> tra le pagine.');
            break;
        case 'md':
            html = checkField('opt-md-headers', 'Intestazione per pagina', 'Inserisce <code>## Pagina X</code> all\'inizio di ogni pagina.');
            break;
        case 'json':
            html = checkField('opt-json-pretty', 'JSON formattato', 'Indentazione leggibile a 2 spazi.') +
                   checkField('opt-json-positions', 'Includi posizioni delle righe', 'Coordinate (pt) e dimensione del carattere di ogni riga.', false);
            break;
    }
    $('dynamic-options').innerHTML = html;
}

function onDocxModeChange() {
    const mode = $('opt-docx-mode')?.value || 'flow';
    $('opt-scale-wrap')?.classList.toggle('hidden', mode === 'flow');
    $('tool-info').innerHTML = mode === 'flow' ? WORD_FLOW_INFO : OFFICE_INFO('Word');
    updateMemoryWarning();
}

function onPptxModeChange() {
    const mode = $('opt-pptx-mode')?.value || 'elements';
    $('opt-scale-wrap')?.classList.toggle('hidden', mode === 'elements');
    $('tool-info').innerHTML = mode === 'elements' ? PPTX_ELEMENTS_INFO : OFFICE_INFO('PowerPoint');
    updateMemoryWarning();
}

function onHtmlModeChange() {
    const mode = $('opt-html-mode')?.value || 'semantic';
    $('opt-scale-wrap')?.classList.toggle('hidden', mode === 'semantic');
    $('tool-info').innerHTML = mode === 'semantic' ? HTML_SEMANTIC_INFO : HTML_EXACT_INFO;
    updateMemoryWarning();
}

function updateWorkspaceToolUI() {
    const tool = state.currentTool;
    const icon = $('sidebar-tool-icon');
    icon.className = `w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${tool.colorBg} ${tool.colorText}`;
    icon.innerHTML = tool.icon;
    $('sidebar-tool-title').textContent = tool.name;
    $('sidebar-tool-desc').textContent = tool.desc;
    $('tool-info').innerHTML = tool.info || '';
    document.querySelectorAll('#format-chips .chip').forEach(c => {
        c.dataset.active = String(c.dataset.tool === tool.id);
    });
    renderDynamicOptions(tool.id);
    updateConvertButton();
    updateMemoryWarning();
}

function updateConvertButton() {
    if (state.batchFiles.length > 1) {
        $('btn-convert-text').textContent = `Converti ${state.batchFiles.length} PDF in ${state.currentTool.short}`;
        $('btn-convert').disabled = false;
        return;
    }
    const n = state.selected.size;
    $('btn-convert-text').textContent = n
        ? `Converti ${plural(n, 'pagina', 'pagine')} in ${state.currentTool.short}`
        : 'Seleziona almeno una pagina';
    $('btn-convert').disabled = n === 0;
}

function updateMemoryWarning() {
    const box = $('memory-warning');
    if (state.batchFiles.length > 1) {
        box.classList.add('hidden');
        return;
    }
    const tool = state.currentTool;
    const n = state.selected.size;
    if (!state.pdfDoc || !tool.raster || !n) {
        box.classList.add('hidden');
        return;
    }
    const isFlowMode =
        (tool.id === 'doc' && ($('opt-docx-mode')?.value || 'flow') === 'flow') ||
        (tool.id === 'pptx' && ($('opt-pptx-mode')?.value || 'elements') === 'elements') ||
        (tool.id === 'html' && ($('opt-html-mode')?.value || 'semantic') === 'semantic');
    const scale = isFlowMode ? 1.5 : getNum('opt-scale', 2);
    const load = n * scale * scale * (isFlowMode ? 1 : (tool.group === 'office' ? 1.8 : 1));
    let msg = '';
    if (tool.id === 'single-image' && n * scale > 24) {
        msg = `<strong>${n} pagine a ${scale}×:</strong> l'immagine unica potrebbe superare i limiti del browser; la risoluzione verrà adattata automaticamente se necessario.`;
    } else if (load > 450) {
        msg = `<strong>Documento corposo (${n} pagine).</strong> La memoria viene rilasciata progressivamente pagina per pagina; l'operazione potrebbe richiedere qualche minuto.`;
    }
    box.innerHTML = msg;
    box.classList.toggle('hidden', !msg);
}

function backToWorkspace() {
    if (!state.pdfDoc && state.batchFiles.length < 2) {
        goHome();
        return;
    }
    showView('view-workspace');
}
