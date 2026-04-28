# Considerazioni Sul Progetto

Questo file raccoglie osservazioni, decisioni, tradeoff e punti da attenzionare durante lo sviluppo del coding challenge.

L'obiettivo e' rendere esplicito il ragionamento dietro le scelte, in modo che sia facile ripercorrerlo e spiegarlo durante il colloquio.

## Come usare questo file

- Aggiungere una nuova sezione o un nuovo punto ogni volta che emerge una considerazione rilevante.
- Tenere separati fatti, decisioni gia' prese, dubbi aperti e tradeoff.
- Preferire note brevi e chiare, facili da difendere a voce.

## Decisioni confermate

- Useremo un approccio TDD, sempre, cercando di coprire il più possibile
- La IA ci auta ad individuare eventuali edge case e suggerirà modi per rompere il codice
- Dove possibile si testa sempre unitariamente
- I test e2 ci proviamo ma sono da considerare nice to have, in quanto onerosi da mettere su
- Anche se non esplicitato nel brief, vogliamo che le API siano protette; possiamo eventualmente prevedere un tot di chiamaste non protette, se proprio (possiamo fare in modo che la guard sia abilitabile in modo semplice)
- La creazione utenti e' fuori scope; useremo invece seed nel repository con alcuni utenti di test
- Dobbiamo documentare chiaramente i possibili codici di errore delle nostre API, inclusi almeno 404, 429 e 5xx
- Metteremo una cache davanti alle chiamate verso i servizi di terze parti per evitare richieste ripetute non necessarie
- La cache avra' un TTL di default di 24 ore, configurabile, e dovra' poter essere invalidata

## Requisiti da prevedere a livello di design

- Vogliamo prevedere un rate limit per utente; l'implementazione puo' rientrare o meno nello scope finale, ma il requisito va almeno disegnato e documentato
- Dobbiamo tenere conto del throttling delle API di terze parti e prevedere anche un limite interno al numero di richieste che noi inviamo verso l'esterno in una finestra temporale, per ridurre il rischio di ban o blocchi
- Il rate limit delle nostre API non puo' essere progettato indipendentemente da quello outbound verso i provider terzi: i due limiti devono essere compatibili
- Non possiamo accettare dai client un volume di richieste superiore a quello che possiamo sostenere verso le API esterne, a meno di coprirlo tramite cache, code o fallback espliciti
- Possibile baseline da discutere: massimo 30 chiamate al minuto rolling verso terze parti e massimo 10 chiamate al minuto per utente sulle nostre API
- Tutte le soglie devono essere configurabili
- In prospettiva, il rate limit per utente puo' evolvere in tier diversi legati a profili o accordi commerciali
- Va definita una strategia di gestione e mapping degli errori provenienti dai servizi esterni, in particolare per 4xx e 5xx
- Va chiarito quando la nostra API deve propagare, trasformare o assorbire errori come 404 e 429

## Fuori scope dichiarato

- La creazione utenti tramite API o flussi dedicati non rientra nel perimetro del challenge

## Tradeoff e note per il colloquio

- Le API protette aggiungono complessita' rispetto al brief, ma rendono il progetto piu' vicino a uno scenario reale e aprono spazio per spiegare le scelte di sicurezza
- L'uso di seed per utenti di test riduce il perimetro implementativo senza nascondere il tema dell'autenticazione
- Il rate limit per utente puo' essere trattato come requisito progettuale minimo, anche se non venisse completato end-to-end
- La cache riduce latenza e dipendenza dai servizi esterni, ma introduce tradeoff su freschezza del dato e invalidazione
- Un limite anche sulle chiamate outbound verso terze parti aumenta la robustezza del sistema, ma puo' introdurre code, fallback o risposte degradate da spiegare bene
- Un limite rolling per minuto e' piu' semplice da implementare e spiegare; un vincolo piu' stretto come 1 richiesta al secondo protegge meglio dai burst ma aumenta la complessita'
- La gestione degli errori esterni va resa esplicita per evitare che il comportamento della nostra API sembri casuale o troppo dipendente dai provider
- La configurazione del rate limit puo' essere progettata fin da subito in modo estendibile, cosi' da supportare in futuro tier diversi per utenti o clienti senza introdurre ora un sistema commerciale completo

## Dubbi aperti

- In attesa delle prime note.

## Evoluzioni future possibili

- Differenziare limiti e quote per tier di servizio, piano o accordo commerciale
- Associare a profili diversi non solo soglie di traffico, ma anche SLA, priorita' o funzionalita' abilitate
