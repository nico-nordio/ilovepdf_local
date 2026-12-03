# iLovePDF Local

**Convertitore PDF 100% locale, privato e senza backend.**  
Elabora e converti documenti PDF direttamente nel browser senza caricare alcun file su server esterni.

---

## Panoramica

**iLovePDF Local** è una web app single-file (`HTML` + `JavaScript`) progettata per offrire la semplicità d'uso dei convertitori PDF online mantenendo la **totale riservatezza dei dati**. Tutta la pipeline di lettura, rendering, estrazione coordinate e generazione dei pacchetti di destinazione avviene interamente nella memoria del browser dell'utente.

### Caratteristiche principali
- **Privacy assoluta:** zero upload, zero telemetria, nessun server intermedio.
- **Zero installazione:** funziona aprendo direttamente il file `.html` nel browser.
- **Supporto PDF protetti:** gestione nativa della richiesta password per documenti cifrati.
- **Selezione granulare delle pagine:** griglia interattiva con anteprime lazy-loaded, supporto `Maiusc + Clic` per intervalli, selezione rapida (`Tutte`, `Nessuna`, `Inverti`) e sintassi testuale (`1-3, 5`).
- **Gestione ottimizzata della memoria:** rilascio immediato dei `canvas` temporanei, revoca degli `ObjectURL`, limitazione intelligente delle anteprime e riduzione automatica della scala per evitare saturazione RAM.

---

## Strumenti di conversione inclusi

### 1. Da PDF a Office (Fedeli al layout e modificabili)
Utilizzano un motore di **analisi ibrida** in tre fasi:
1. Rendering ad alta risoluzione della pagina completa.
2. Seconda passata con soppressione del testo orizzontale (`TextSuppressor`) per isolare lo sfondo grafico (foto, tabelle, sfumature, vettori) ed estrarre il colore esatto dei caratteri tramite campionamento pixel-a-pixel.
3. Ricostruzione dei blocchi di testo con coordinate, dimensioni, stile (grassetto/corsivo), spaziatura lettere calcolata e font mappati.

- **PDF in Word (`.docx`):** genera un pacchetto OOXML nativo con livello grafico di sfondo e cornici posizionate (`<w:framePr>`) contenenti testo realmente modificabile in Microsoft Word o LibreOffice Writer.
- **PDF in PowerPoint (`.pptx`):** converte ogni pagina in una slide proporzionata con sfondo grafico e caselle di testo editabili (`<p:sp txBox="1">`).

> **Nota sui PDF scansionati:** se il documento di origine è composto esclusivamente da immagini prive di livello testuale (senza OCR), le pagine vengono comunque esportate fedelmente come immagini ad alta definizione.

### 2. Da PDF a Immagine
- **PDF in JPG (`.jpg` / `.zip`):** esportazione con risoluzione selezionabile (`1.5×`, `2×`, `3×`) e cursore qualità JPEG (`50%–100%`). Genera un singolo file per una pagina o un archivio `.zip` per più pagine.
- **PDF in PNG (`.png` / `.zip`):** esportazione lossless ad alta nitidezza.
- **PDF in Immagine unica (`.png`):** unisce verticalmente tutte le pagine selezionate in un'unica immagine continua, con spaziatura configurabile (`0 px`, `16 px`, `32 px`) e auto-scaling di sicurezza entro i limiti del browser (`32.000 px`).

### 3. Da PDF a Testo e Web
- **PDF in HTML (`.html`):** genera un singolo file web autocontenuto che riproduce visivamente ogni pagina con un layer testuale trasparente sovrapposto, rendendo il testo selezionabile, copiabile e ricercabile (`Ctrl+F` / `Cmd+F`).
- **PDF in Testo (`.txt`):** estrazione del testo con ricostruzione di righe e paragrafi e separatori di pagina opzionali.
- **PDF in Markdown (`.md`):** conversione strutturata con riconoscimento automatico dei titoli (basato sulla mediana delle dimensioni del font) e normalizzazione degli elenchi puntati.
- **PDF in JSON (`.json`):** esportazione strutturata con metadati del documento, conteggio caratteri, testo per pagina e (opzionalmente) coordinate `(x, y)` e dimensione del font di ogni singola riga.

---

## Avvio rapido

### Utilizzo standard (con connessione Internet)
1. Scarica il file `ilovepdf_local_convertitore_pdf_2.html`.
2. Fai doppio clic sul file per aprirlo in qualsiasi browser moderno (**Chrome**, **Edge**, **Firefox**, **Safari**).
3. Trascina un file PDF in qualsiasi punto della finestra o clicca su **Seleziona un file PDF**.

---

## Configurazione 100% Offline

Per utilizzare l'applicazione in ambienti completamente isolati o senza connessione Internet, è sufficiente ospitare localmente le tre librerie client:

1. Crea una cartella chiamata `libs` nella stessa directory del file HTML:
   ```text
   ├── ilovepdf_local_convertitore_pdf_2.html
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

3. Nel tag `<head>` del file HTML, sostituisci i tag `<script src="https://...">` con i percorsi locali:
   ```html
   <script src="./libs/tailwind.min.js"></script>
   <script src="./libs/pdf.min.js"></script>
   <script src="./libs/jszip.min.js"></script>
   ```

4. All'inizio dello `<script>` principale, aggiorna l'oggetto `LIB_CONFIG`:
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
