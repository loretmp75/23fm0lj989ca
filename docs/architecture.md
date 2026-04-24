# Architecture Notes

Questo documento raccoglie idee, ipotesi e decisioni architetturali del progetto.

L'obiettivo non e' definire tutto subito, ma costruire una traccia chiara di come vogliamo organizzare codice, servizi e componenti di supporto.

## Come usare questo file

- Usarlo come working draft architetturale.
- Tenere separate le scelte sul codice da quelle di infrastruttura.
- Segnare in modo esplicito cosa e' deciso, cosa e' solo un'ipotesi e cosa resta aperto.
- Privilegiare soluzioni semplici, leggibili e facili da spiegare in colloquio.

## Stato attuale

- Documento iniziale, da popolare progressivamente.

## Architettura del codice

### Obiettivo

- Definire come organizzare moduli, responsabilita' e dipendenze applicative.

### Idee iniziali

- Da discutere.

### Decisioni confermate

- Nessuna per ora.

### Dubbi aperti

- In attesa delle prime note.

## Architettura infrastrutturale

### Obiettivo

- Definire i componenti tecnici necessari a eseguire, configurare e supportare il servizio.

### Idee iniziali

- Prevedere un `Dockerfile` per containerizzare il servizio applicativo
- Prevedere un `docker-compose.yml` per orchestrare l'ambiente locale completo
- Usare `docker-compose` per avviare anche eventuali servizi accessori come database e cache, necessari a simulare in locale un ambiente realistico e riproducibile

### Decisioni confermate

- Il `Dockerfile` copre il packaging e il runtime dell'applicazione
- Il `docker-compose.yml` copre l'avvio locale dell'intero sistema, inclusi i servizi di supporto
- In produzione database, cache e altri componenti infrastrutturali sarebbero verosimilmente gia' disponibili o gestiti separatamente; nel challenge locale vanno invece resi disponibili per permettere una demo end-to-end

### Dubbi aperti

- In attesa delle prime note.

## Tradeoff e note per il colloquio

- Il brief chiede esplicitamente un `Dockerfile`; aggiungere anche `docker-compose` non sostituisce il requisito, ma migliora l'eseguibilita' locale
- Distinguere tra packaging dell'applicazione e orchestrazione dell'ambiente aiuta a spiegare la differenza tra contesto locale e contesto produttivo
- In locale il costo di simulare servizi esterni gia' presenti in produzione e' giustificato dalla necessita' di rendere il progetto eseguibile e valutabile end-to-end
