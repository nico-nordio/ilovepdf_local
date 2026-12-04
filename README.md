# iLovePDF Local

**Convertitore PDF 100% locale, privato e senza backend.**  
Elabora e converti documenti PDF direttamente nel browser senza caricare alcun file su server esterni.

---

## Panoramica

**iLovePDF Local** è una web app client-side (`HTML` + `CSS` + `JavaScript`) progettata per offrire la semplicità d'uso dei convertitori PDF online mantenendo la **totale riservatezza dei dati**. Tutta la pipeline di lettura, rendering, estrazione coordinate e generazione dei pacchetti di destinazione avviene interamente nella memoria del browser dell'utente.

### Caratteristiche principali
- **Privacy assoluta:** zero upload, zero telemetria, nessun server intermedio.
- **Zero installazione:** funziona aprendo direttamente `index.html` nel browser (anche via `file://`).
- **Supporto PDF protetti:** gestione nativa della richiesta password per documenti cifrati.
- **Selezione granulare delle pagine:** griglia interattiva con anteprime lazy-loaded, supporto `Maiusc + Clic` per intervalli, selezione rapida (`Tutte`, `Nessuna`, `Inverti`) e sintassi testuale (`1-3, 5`).
- **Conversione multipla (Batch):** seleziona o trascina decine di PDF contemporaneamente per convertirli in sequenza con consumo di memoria piatto e scaricarli in un unico archivio `.zip` (o singolarmente).
- **Alta capacità e gestione ottimizzata della memoria:** cache LRU sulle miniature (supporta PDF da oltre `1.000–2.000` pagine senza appesantire lo scroll), rilascio immediato dei `canvas` e dei buffer binari durante la creazione dello ZIP, pulizia periodica di `PDF.js` e adattamento automatico delle dimensioni massime del canvas.

---

## Strumenti di conversione inclusi

### 1. Da PDF a Office (Fedeli al layout e modificabili)
Utilizzano un motore di **analisi ibrida** in tre fasi:
1. Rendering ad alta risoluzione della pagina completa.
2. Seconda passata con soppressione del testo orizzontale (`TextSuppressor`) per isolare lo sfondo grafico (foto, tabelle, sfumature, vettori) ed estrarre il colore esatto dei caratteri tramite campionamento pixel-a-pixel.
3. Ricostruzione dei blocchi di testo con coordinate, dimensioni, stile (grassetto/corsivo), spaziatura lettere calcolata e font mappati.

- **PDF in Word (`.docx`):** offre due modalità selezionabili dalla barra laterale:
  - **Modificabile (Flusso Word)** *(predefinita)*: ricostruisce un documento Word nativo con veri paragrafi che scorrono (`<w:p>`), titoli (`Heading 1–3`), elenchi puntati (`numbering.xml`), tabelle native (`<w:tbl>`) e immagini estratte separatamente tramite `page.getOperatorList()` (spostabili e ridimensionabili).
  - **Layout esatto (Ibrido):** genera un pacchetto OOXML con livello grafico di sfondo ad alta risoluzione e cornici posizionate (`<w:framePr>`), ideale per brochure e moduli complessi.
- **PDF in PowerPoint (`.pptx`):** offre sia la modalità **Modificabile (Oggetti separati)** — in cui container colorati, linee divisorie, foto e scritte diventano forme, immagini e caselle di testo indipendenti — sia **Layout esatto (Sfondo unico)**.

> **Nota sui PDF scansionati:** se il documento di origine è composto esclusivamente da immagini prive di livello testuale (senza OCR), le pagine vengono comunque esportate fedelmente come immagini ad alta definizione.

### 2. Da PDF a Immagine
- **PDF in JPG (`.jpg` / `.zip`):** esportazione con risoluzione selezionabile (`1.5×`, `2×`, `3×`) e cursore qualità JPEG (`50%–100%`). Genera un singolo file per una pagina o un archivio `.zip` per più pagine.
- **PDF in PNG (`.png` / `.zip`):** esportazione lossless ad alta nitidezza.
- **PDF in Immagine unica (`.png`):** unisce verticalmente tutte le pagine selezionate in un'unica immagine continua, con spaziatura configurabile (`0 px`, `16 px`, `32 px`) e auto-scaling di sicurezza entro i limiti del browser (`32.000 px`).

### 3. Da PDF a Testo e Web
- **PDF in HTML (`.html`):** offre la modalità **Modificabile (HTML5 + CSS)** (container flexbox, tabelle, foto, titoli ed elenchi strutturati) oltre a **Layout esatto** con layer testuale trasparente sovrapposto.
- **PDF in Testo (`.txt`):** estrazione del testo strutturato con ricostruzione di paragrafi, colonne, tabelle e divisori.
- **PDF in Markdown (`.md`):** conversione strutturata con titoli, tabelle GFM (`| ... |`), divisori (`---`) ed elenchi puntati.
- **PDF in JSON (`.json`):** esportazione strutturata con metadati del documento, blocchi semantici (`heading`, `paragraph`, `list_item`, `table`, `divider`), testo per pagina e coordinate opzionali.

---

## Struttura del progetto

```text
ilovepdf_local/
├── index.html                  # Markup principale della web app
├── css/
│   └── styles.css              # Stili personalizzati (miniature, chip, scrollbar, animazioni)
└── js/
    ├── config.js               # Configurazione Tailwind, LIB_CONFIG, costanti e catalogo strumenti
    ├── state.js                # Stato globale dell'applicazione e helper DOM
    ├── utils.js                # Utility generali (escape, toast, canvas, download, progress)
    ├── main.js                 # Entry point e inizializzazione eventi
    ├── pdf/
    │   ├── renderer.js         # Rendering pagine su Canvas, TextSuppressor, controllo librerie
    │   ├── text-analyzer.js    # Analisi font, misurazione testo, campionamento colore e layout ibrido
    │   └── flow-analyzer.js    # Estrazione immagini/vettori e ricostruzione semantica (paragrafi, tabelle, titoli, liste)
    ├── converters/
    │   ├── index.js            # Orchestrazione conversioni, ciclo pagine e generazione ZIP
    │   ├── office.js           # Flusso comune Word / PowerPoint
    │   ├── docx.js             # Generatore OOXML Word (.docx)
    │   ├── pptx.js             # Generatore OOXML PowerPoint (.pptx)
    │   ├── images.js           # Esportazione JPG, PNG e Immagine unica
    │   ├── html.js             # Esportazione HTML fedele con testo selezionabile
    │   └── text.js             # Esportazione TXT, Markdown e JSON
    └── ui/
        ├── navigation.js       # Cambio viste, griglia strumenti e opzioni dinamiche
        ├── loader.js           # Caricamento file, drag & drop e gestione password
        ├── thumbnails.js       # Miniature lazy-loaded e selezione pagine
        └── result.js           # Schermata risultato, anteprime e copia negli appunti
├── images/   
      └── ilovepdf-local.ico    # Logo     
```

---

## Avvio rapido

### Utilizzo standard (con connessione Internet)
1. Apri il file `index.html` con doppio clic in qualsiasi browser moderno (**Chrome**, **Edge**, **Firefox**, **Safari**).
2. Trascina un file PDF in qualsiasi punto della finestra o clicca su **Seleziona un file PDF**.

---

## Configurazione 100% Offline

Per utilizzare l'applicazione in ambienti completamente isolati o senza connessione Internet, è sufficiente ospitare localmente le tre librerie client:

1. Crea una cartella chiamata `libs` nella stessa directory di `index.html`:
   ```text
   ├── index.html
   ├── css/
   ├── js/
   ├── images/
   └── libs/
       ├── tailwind.min.js
       ├── pdf.min.js
       ├── pdf.worker.min.js
       ├── jszip.min.js
       ├── cmaps/              (opzionale, per PDF con caratteri CJK)
       └── standard_fonts/     (opzionale, per font standard PDF)
   ```

2. Scarica i file nelle versioni compatibili:
   - **PDF.js (`v3.11.174`):** `pdf.min.js` e `pdf.worker.min.js`
   - **JSZip (`v3.10.1`):** `jszip.min.js`
   - **Tailwind CSS (Play CDN script):** salvato come `tailwind.min.js`

3. Nel tag `<head>` di `index.html`, sostituisci i tag `<script src="https://...">` con i percorsi locali:
   ```html
   <script src="./libs/tailwind.min.js"></script>
   <script src="./libs/pdf.min.js"></script>
   <script src="./libs/jszip.min.js"></script>
   ```

4. In `js/config.js`, aggiorna l'oggetto `LIB_CONFIG`:
   ```javascript
   const LIB_CONFIG = {
       pdfWorkerSrc: './libs/pdf.worker.min.js',
       cMapUrl: './libs/cmaps/',
       standardFontDataUrl: './libs/standard_fonts/'
   };
   ```

*(Nota: se una libreria CDN non è raggiungibile all'avvio, l'app mostra automaticamente un banner informativo con le istruzioni di ripristino).*

---

## Stack tecnologico

| Componente | Tecnologia | Utilizzo |
| :--- | :--- | :--- |
| **Core & UI** | HTML5, Vanilla JS (ES2022+), Tailwind CSS | Interfaccia single-page, gestione stato, lazy loading |
| **Motore PDF** | [PDF.js](https://mozilla.github.io/pdf.js/) `v3.11.174` | Parsing PDF, rendering Canvas, estrazione coordinate e font |
| **Archivi & OOXML** | [JSZip](https://stuk.github.io/jszip/) `v3.10.1` | Creazione pacchetti `.docx`, `.pptx` e archivi `.zip` |

---

## Limitazioni note

- **Elementi grafici nei file Office:** immagini, grafici e sfondi nei file `.docx` e `.pptx` sono raggruppati in un livello immagine di sfondo per garantire la fedeltà visiva; solo i testi nativi del PDF vengono convertiti in blocchi modificabili.
- **Testo ruotato:** nei formati Office, il testo ruotato o inclinato viene preservato nello sfondo grafico per evitare disallineamenti nelle cornici.
- **Documenti molto voluminosi:** su PDF con centinaia di pagine ad alta risoluzione (`3×`), il consumo di RAM dipende dai limiti del singolo tab del browser; l'interfaccia segnala preventivamente le configurazioni più impegnative.

---

## Licenza

Progetto distribuito per uso personale e professionale in locale. Le librerie di terze parti integrate (`PDF.js`, `JSZip`, `Tailwind CSS`) restano soggette alle rispettive licenze open source.
