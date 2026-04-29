# Ipotesi Di Architettura

Questo documento raccoglie idee, ipotesi e opzioni architetturali del progetto.

L'obiettivo non e' definire tutto subito, ma costruire una traccia chiara di come vogliamo organizzare codice, servizi e componenti di supporto.

## Come usare questo file

- Usarlo come working draft architetturale.
- Tenere separate le scelte sul codice da quelle di infrastruttura.
- Segnare in modo esplicito cosa e' deciso, cosa e' solo un'ipotesi e cosa resta aperto.
- Privilegiare soluzioni semplici, leggibili e facili da spiegare in colloquio.
- Trattarlo come documento esplorativo, non come descrizione finale dell'implementazione.

## Stato Del Documento

- Documento esplorativo, utile a tracciare opzioni e dubbi prima di convergere sulle decisioni finali.

## Architettura del codice

### Obiettivo

- Definire come organizzare moduli, responsabilita' e dipendenze applicative.

### Idee iniziali

- Usare `NestJS` per strutturare le API, la validazione, la documentazione e i componenti applicativi
- Usare `Prisma` come strumento di accesso al dato per questa challenge

### Ipotesi forti

- `NestJS` sara' il framework applicativo principale
- `Prisma` sara' la soluzione di accesso al dato per questa challenge
- Per l'endpoint di traduzione useremo una `strategy` per selezionare il tipo di traduzione da applicare in base alle regole di business
- Il comportamento di fallback restera' la descrizione standard quando la traduzione non e' disponibile o fallisce
- I risultati dell'endpoint tradotto saranno messi in cache, ma distinguendo tra esiti funzionali diversi

### Dubbi aperti

- Va definito il shape esatto del metadato da restituire al client quando la traduzione non viene applicata o fallisce
- Va definito come modellare in cache gli esiti della traduzione, distinguendo almeno tra traduzione applicata, traduzione non applicabile per regola e traduzione fallita per problemi del provider

## Architettura infrastrutturale

### Obiettivo

- Definire i componenti tecnici necessari a eseguire, configurare e supportare il servizio.

### Idee iniziali

- Prevedere un `Dockerfile` per containerizzare il servizio applicativo
- Prevedere un `docker-compose.yml` per orchestrare l'ambiente locale completo
- Usare `docker-compose` per avviare anche eventuali servizi accessori come database e cache, necessari a simulare in locale un ambiente realistico e riproducibile

### Ipotesi forti

- Il `Dockerfile` copre il packaging e il runtime dell'applicazione
- Il `docker-compose.yml` copre l'avvio locale dell'intero sistema, inclusi i servizi di supporto
- In produzione database, cache e altri componenti infrastrutturali sarebbero verosimilmente gia' disponibili o gestiti separatamente; nel challenge locale vanno invece resi disponibili per permettere una demo end-to-end
- `Postgres` sara' il database del progetto
- `Redis` verra' usato come supporto per cache e rate limiting
- L'autenticazione usera' JWT stateless; non implementeremo per ora un meccanismo completo di revoca dei token
- Se in futuro servisse la revoca, una possibile evoluzione e' mantenere in `Redis` una blacklist dei token revocati con TTL almeno pari alla loro scadenza naturale
- Un'ulteriore evoluzione possibile, piu' robusta ma fuori scope per questa challenge, sarebbe persistere la blacklist anche su database per poter ricostruire lo stato in caso di perdita di `Redis`

### Dubbi aperti

- In attesa delle prime note.

## Tradeoff e note per il colloquio

- Il brief chiede esplicitamente un `Dockerfile`; aggiungere anche `docker-compose` non sostituisce il requisito, ma migliora l'eseguibilita' locale
- Distinguere tra packaging dell'applicazione e orchestrazione dell'ambiente aiuta a spiegare la differenza tra contesto locale e contesto produttivo
- In locale il costo di simulare servizi esterni gia' presenti in produzione e' giustificato dalla necessita' di rendere il progetto eseguibile e valutabile end-to-end
- `NestJS` accelera il challenge perche' offre una struttura chiara e funzionalita' utili gia' pronte, come validazione, guard e documentazione
- `Prisma` introduce un overhead rispetto a un accesso manuale al dato, ma in questo contesto migliora leggibilita', schema management e velocita' di sviluppo
- In alcuni percorsi molto sensibili alle performance un accesso manuale al dato potrebbe essere preferibile rispetto a un ORM, ma non e' il focus di questo challenge
- Nel caso dell'autenticazione, spesso i sistemi reali delegano parte della complessita' a componenti o provider dedicati; per questo progetto manteniamo una soluzione semplice e spiegabile
- Per l'endpoint tradotto non basta cachare il testo finale: e' utile cachare anche il motivo dell'esito, per distinguere i casi stabili da quelli dovuti a errori temporanei
- Un esito di traduzione non applicabile per regola puo' avere un TTL piu' lungo, mentre un fallimento del provider di traduzione dovrebbe avere un TTL piu' corto per favorire nuovi tentativi
- Gli scenari di rate limiting o throttling, sia interni sia dei provider esterni, vanno trattati come casi `429 Too Many Requests`, non come `409`
- Esporre al client un metadato sullo stato della traduzione rende il fallback esplicito e evita risposte ambigue
- Una possibile modellazione della response e' introdurre un campo `translationStatus`, con valori come `translated`, `not_applicable` e `fallback_provider_unavailable`
