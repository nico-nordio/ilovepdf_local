# ❤️ iLovePDF Local

**iLovePDF Local** è un'applicazione web **single-file** (un unico file `.html`) ispirata allo stile visivo e al flusso di lavoro di *iLovePDF*. Permette di convertire documenti PDF in 9 formati diversi direttamente nel browser, **senza installazioni e senza caricare alcun file su server esterni**.

## ✨ Funzionalità Principali

* 🔒 **100% Locale & Privato**: tutta l'elaborazione avviene sul tuo dispositivo tramite JavaScript. Nessun dato lascia mai il browser.

* 📦 **Zero Installazione**: basta scaricare `ilovepdf_local_convertitore_pdf.html` e aprirlo con qualsiasi browser moderno.

* 🖱️ **Drag & Drop + Anteprime**: trascina il PDF per visualizzare le miniature delle pagine e selezionare l'intervallo esatto (es. `tutte` oppure `1-3, 5`).

* ⚡ **Cambio Formato Rapido**: passa da un formato di conversione all'altro nel workspace senza dover ricaricare il file PDF.

* 👀 **Anteprima Risultati**: visualizza la galleria delle immagini generate (con download singolo o in archivio `.zip`) oppure il testo estratto con pulsante di copia rapida negli appunti.

* 📱 **Design Responsivo & Favicon App**: interfaccia adattiva per desktop, tablet e mobile, con favicon SVG/PNG 256×256 integrata.

## 🛠️ Strumenti di Conversione Inclusi (9 Formati)

| Strumento | Formato Output | Caratteristiche Principali | 
| ----- | ----- | ----- | 
| **PDF in JPG** | `.jpg` / `.zip` | Scelta risoluzione (`1.5x`, `2x`, `3x`) e qualità JPG (`50%–100%`). Crea automaticamente uno `.zip` per più pagine. | 
| **PDF in PNG** | `.png` / `.zip` | Esportazione senza perdita di qualità con risoluzione regolabile. | 
| **PDF in Immagine Unica** | `.png` | Unisce verticalmente tutte le pagine selezionate in una sola immagine lunga, con spaziatura personalizzabile. | 
| **PDF in Word** | `.docx` / `.doc` | **Modalità Fedele (`.docx`)**: mantiene al 100% grafica, font, colori e orientamento originali.  **Modalità Solo Testo (`.doc`)**: testo modificabile con interruzioni di pagina opzionali. | 
| **PDF in PowerPoint** | `.pptx` | Trasforma ogni pagina del PDF in una slide PowerPoint 100% fedele alle proporzioni e alla grafica originali. | 
| **PDF in Testo** | `.txt` | Estrazione pulita del testo con separatori di pagina (`--- Pagina X ---`) opzionali. | 
| **PDF in HTML** | `.html` | Pagina web pronta per browser e stampa, in modalità **Layout fedele** (immagini) o **Testo strutturato**. | 
| **PDF in Markdown** | `.md` | Converte il testo in Markdown pulito con intestazioni `## Pagina X` opzionali. | 
| **PDF in JSON** | `.json` | Esporta metadati del PDF, conteggio pagine e testo strutturato pagina per pagina (con *Pretty Print* opzionale). | 

## 🚀 Come Usarlo

1. **Clona la repository** o scarica direttamente il file HTML:

   ```
   git clone https://github.com/tuo-username/ilovepdf-local.git
   
   ```

2. Fai doppio clic su `ilovepdf_local_convertitore_pdf.html` per aprirlo nel tuo browser (Chrome, Edge, Firefox, Safari).

3. Scegli lo strumento desiderato, trascina il tuo PDF, imposta le opzioni nella barra laterale e clicca su **Converti**.

> **Nota sulla connessione:** le librerie esterne (Tailwind CSS, PDF.js, JSZip e Google Fonts) vengono caricate tramite CDN all'apertura della pagina. Una volta aperta la scheda, l'elaborazione dei PDF è interamente locale.

## 🧰 Stack Tecnologico

* **HTML5 & Vanilla JavaScript** — Architettura single-file senza build step o dipendenze Node.js.

* **Tailwind CSS (CDN)** — Styling moderno e responsivo.

* [**PDF.js**](https://mozilla.github.io/pdf.js/) **(`v3.11.174`)** — Motore di rendering su Canvas ed estrazione testo/metadati.

* [**JSZip**](https://stuk.github.io/jszip/) **(`v3.10.1`)** — Generazione in locale di archivi `.zip` e pacchetti OpenXML nativi (`.docx` e `.pptx`).

## 📄 Licenza

Distribuito sotto licenza **MIT**. Sentiti libero di usarlo, modificarlo e condividerlo.
