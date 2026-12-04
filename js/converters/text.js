'use strict';

// =========================================================================
// CONVERSIONE TESTO, MARKDOWN E JSON (STRUTTURA SEMANTICA VELOCE)
// =========================================================================
function blockRunsPlainText(runs) {
    return (runs || []).map(r => r.text).join('').trim();
}

function blockRunsMarkdown(runs) {
    return (runs || []).map(r => {
        const clean = r.text.replace(/([\\`*_[\]|])/g, '\\$1');
        if (!clean.trim()) return clean;
        const lead = clean.match(/^\s*/)[0];
        const trail = clean.match(/\s*$/)[0];
        let core = clean.trim();
        if (r.bold && r.italic) core = `***${core}***`;
        else if (r.bold) core = `**${core}**`;
        else if (r.italic) core = `*${core}*`;
        return `${lead}${core}${trail}`;
    }).join('').trim();
}

async function extractSemanticLayouts(pages) {
    const rawPages = [];
    await forEachPage(pages, 'Analisi struttura testo', async (page, n) => {
        const res = await analyzeTextStructurePage(page);
        res.pageNum = n;
        rawPages.push(res);
    });
    const bodySize = computeBodyFontSize(rawPages);
    const margins = computeUnifiedSectionMargins(rawPages);
    return rawPages.map((p, idx) => ({
        pageNum: p.pageNum,
        ptWidth: p.ptWidth,
        ptHeight: p.ptHeight,
        lines: p.lines,
        layout: buildFlowBlocks(p.lines, [], p.hLines, p.vLines, [], p.ptWidth, p.ptHeight, bodySize, margins[idx])
    }));
}

async function convertToText(pages) {
    const sep = $('opt-separators')?.checked ?? true;
    const analyzed = await extractSemanticLayouts(pages);
    const chunks = analyzed.map(({ pageNum, layout }) => {
        const linesOut = [];
        for (const b of layout.blocks) {
            if (b.type === 'paragraph') {
                const prefix = b.isBullet ? '• ' : '';
                linesOut.push(prefix + blockRunsPlainText(b.runs));
                if (b.bottomBorder) linesOut.push('----------------------------------------');
            } else if (b.type === 'hr') {
                linesOut.push('----------------------------------------');
            } else if (b.type === 'table') {
                for (const rowObj of b.rows) {
                    const cells = Array.isArray(rowObj) ? rowObj : rowObj.cells;
                    const cols = cells.map(cell =>
                        b.isRichCells
                            ? cell.map(p => blockRunsPlainText(p.runs)).join(' / ')
                            : cell.map(s => s.text).join(' ')
                    );
                    linesOut.push(cols.join('  |  '));
                }
            }
        }
        const text = linesOut.join('\n\n');
        return sep ? `--- Pagina ${pageNum} ---\n${text}` : text;
    });

    const text = chunks.join('\n\n');
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    return {
        blob,
        filename: `${state.baseFilename}.txt`,
        subtitle: `Testo strutturato estratto da ${plural(pages.length, 'pagina', 'pagine')} · ${formatBytes(blob.size)}`,
        buttonText: 'Scarica testo (.txt)',
        previewType: 'text',
        text
    };
}

async function convertToMarkdown(pages) {
    const headers = $('opt-md-headers')?.checked ?? true;
    const analyzed = await extractSemanticLayouts(pages);
    const chunks = analyzed.map(({ pageNum, layout }) => {
        const out = headers ? [`## Pagina ${pageNum}`] : [];
        for (const b of layout.blocks) {
            if (b.type === 'paragraph') {
                if (b.headingLevel > 0) {
                    const hashes = '#'.repeat(Math.min(6, b.headingLevel + 1));
                    out.push(`${hashes} ${blockRunsPlainText(b.runs)}`);
                } else if (b.isBullet) {
                    out.push(`- ${blockRunsMarkdown(b.runs)}`);
                } else {
                    out.push(blockRunsMarkdown(b.runs));
                }
                if (b.bottomBorder) out.push('---');
            } else if (b.type === 'hr') {
                out.push('---');
            } else if (b.type === 'table') {
                const colCount = b.colWidths.length;
                const mdRows = b.rows.map(rowObj => {
                    const cells = Array.isArray(rowObj) ? rowObj : rowObj.cells;
                    const formatted = cells.map(cell =>
                        b.isRichCells
                            ? cell.map(p => blockRunsMarkdown(p.runs)).join('<br>')
                            : cell.map(s => blockRunsMarkdown(s.runs)).join(' ')
                    );
                    return `| ${formatted.join(' | ')} |`;
                });
                if (mdRows.length) {
                    const headerRow = mdRows[0];
                    const divider = `| ${Array.from({ length: colCount }, () => '---').join(' | ')} |`;
                    out.push([headerRow, divider, ...mdRows.slice(1)].join('\n'));
                }
            }
        }
        return out.join('\n\n').trim();
    });

    const md = `# ${state.baseFilename}\n\n${chunks.join('\n\n---\n\n')}\n`;
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    return {
        blob,
        filename: `${state.baseFilename}.md`,
        subtitle: `Markdown con titoli, tabelle ed elenchi da ${plural(pages.length, 'pagina', 'pagine')} · ${formatBytes(blob.size)}`,
        buttonText: 'Scarica Markdown (.md)',
        previewType: 'text',
        text: md
    };
}

async function convertToJson(pages) {
    const pretty = $('opt-json-pretty')?.checked ?? true;
    const positions = $('opt-json-positions')?.checked ?? false;
    let metadata = {};
    try {
        metadata = (await state.pdfDoc.getMetadata())?.info || {};
    } catch (_) {}

    const analyzed = await extractSemanticLayouts(pages);
    const entries = analyzed.map(({ pageNum, ptWidth, ptHeight, lines, layout }) => {
        const text = linesToText(lines);
        const blocks = layout.blocks.map(b => {
            if (b.type === 'paragraph') {
                return {
                    type: b.headingLevel ? `heading_${b.headingLevel}` : (b.isBullet ? 'list_item' : 'paragraph'),
                    text: blockRunsPlainText(b.runs),
                    hasDividerBelow: !!b.bottomBorder
                };
            }
            if (b.type === 'table') {
                return {
                    type: 'table',
                    columns: b.colWidths.length,
                    rows: b.rows.map(rowObj => {
                        const cells = Array.isArray(rowObj) ? rowObj : rowObj.cells;
                        return cells.map(cell =>
                            b.isRichCells
                                ? cell.map(p => blockRunsPlainText(p.runs)).join('\n')
                                : cell.map(s => s.text).join(' ')
                        );
                    })
                };
            }
            if (b.type === 'hr') return { type: 'divider', color: `#${b.color}` };
            return { type: b.type };
        });

        const entry = {
            page: pageNum,
            width: +ptWidth.toFixed(2),
            height: +ptHeight.toFixed(2),
            characterCount: text.length,
            text,
            blocks
        };
        if (positions) {
            entry.lines = lines.map(l => ({
                text: l.text,
                x: +l.segments[0].x.toFixed(1),
                y: +(l.baseline - l.fs).toFixed(1),
                fontSize: +l.fs.toFixed(1)
            }));
        }
        return entry;
    });

    const json = JSON.stringify({
        filename: state.pdfFile?.name || `${state.baseFilename}.pdf`,
        totalPages: state.pdfDoc.numPages,
        exportedPages: pages.length,
        exportedAt: new Date().toISOString(),
        metadata,
        pages: entries
    }, null, pretty ? 2 : 0);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    return {
        blob,
        filename: `${state.baseFilename}.json`,
        subtitle: `Dati JSON strutturati esportati · ${formatBytes(blob.size)}`,
        buttonText: 'Scarica JSON (.json)',
        previewType: 'text',
        text: json
    };
}
