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
- Anche se non esplicitato nel brief, vogliamo che le API siano protette
- La creazione utenti e' fuori scope; useremo invece seed nel repository con alcuni utenti di test

## Requisiti da prevedere a livello di design

- Vogliamo prevedere un rate limit per utente; l'implementazione puo' rientrare o meno nello scope finale, ma il requisito va almeno disegnato e documentato

## Fuori scope dichiarato

- La creazione utenti tramite API o flussi dedicati non rientra nel perimetro del challenge

## Tradeoff e note per il colloquio

- Le API protette aggiungono complessita' rispetto al brief, ma rendono il progetto piu' vicino a uno scenario reale e aprono spazio per spiegare le scelte di sicurezza
- L'uso di seed per utenti di test riduce il perimetro implementativo senza nascondere il tema dell'autenticazione
- Il rate limit per utente puo' essere trattato come requisito progettuale minimo, anche se non venisse completato end-to-end

## Dubbi aperti

- In attesa delle prime note.
