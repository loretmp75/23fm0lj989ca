# Decisioni Implementative Finali

Questo documento raccoglie le decisioni implementative effettivamente adottate nel progetto.

Per questa challenge abbiamo scelto consapevolmente di semplificare molto l'architettura, trattando la soluzione come un proof of concept mirato a soddisfare bene il brief con un perimetro contenuto. Le idee aggiuntive emerse durante la progettazione non vengono considerate parte obbligatoria dell'implementazione finale, ma restano documentate come ipotesi di miglioramento, estensione o evoluzione verso un contesto piu' vicino alla produzione.

L'obiettivo e' distinguere in modo netto tra:

- ipotesi o alternative valutate durante la progettazione
- scelte davvero entrate nella soluzione finale

## Come usare questo file

- Aggiornare questo documento solo quando una decisione e' stata davvero confermata e implementata, o quando e' stata esplicitamente fissata come scelta finale
- Preferire frasi brevi, verificabili nel codice e facili da spiegare durante il colloquio
- Tenere gli eventuali tradeoff accanto alla decisione, senza trasformare il file in un brainstorming

## Stato attuale

- Documento iniziale, da completare insieme all'implementazione

## Decisioni finali

### API

- L'API esporra' i due endpoint richiesti dal brief: uno per le informazioni base del Pokemon e uno per la descrizione tradotta
- L'endpoint tradotto provera' sempre ad applicare una traduzione: `Yoda` per Pokemon con habitat `cave` o `isLegendary = true`, `Shakespeare` in tutti gli altri casi
- L'endpoint tradotto esporra' un metadato `translationStatus` con tre valori: `translated`, `temporarily_unavailable` e `description_missing`
- `description_missing` viene restituito quando `PokéAPI` non contiene alcuna voce `flavor_text` in inglese per il Pokemon richiesto; in quel caso `description` sara' `null`
- Sull'endpoint base, se la descrizione e' assente, `description` sara' `null` senza campi aggiuntivi
- Il coordinamento del flusso applicativo restera' concentrato in un `PokemonQueryService` con ruolo di facade, per evitare che controller, servizi di traduzione e componenti di cache condividano in modo confuso la stessa responsabilita'
- La scelta del tipo di traduzione restera' incapsulata in un `TranslationService`
- L'accesso e l'aggiornamento della cache resteranno incapsulati in un `PokemonCacheService`

### Integrazione con servizi esterni

- `PokéAPI` restera' la fonte dei dati Pokemon richiesti dal brief
- La descrizione del Pokemon verra' estratta dal primo elemento in inglese dell'array `flavor_text_entries` dell'endpoint `pokemon-species`; se non e' presente alcuna voce in inglese, la descrizione sara' trattata come assente
- Il testo della descrizione verra' normalizzato rimuovendo i caratteri di controllo (`\n`, `\f`, `\r`) e collassando gli spazi multipli; e' una semplificazione adeguata per un campo stringa piatto in una API JSON, ma in produzione potrebbe essere preferibile preservare i ritorni a capo significativi se il testo viene renderizzato con struttura
- `FunTranslations` restera' il provider di traduzione per l'endpoint tradotto
- Davanti alle chiamate verso provider esterni useremo una cache in memoria
- A livello concettuale, la cache conservera' i dati di dominio che ci interessano, indicizzati per nome Pokemon, invece dei payload completi restituiti dai provider
- Una possibile rappresentazione semplificata e' la seguente:

```ts
pokemons = {};
pokemons["mewtwo"] = {
  name: "mewtwo",
  description: {
    status: "not_translated" | "translated" | "temporarily_unavailable" | "description_missing",
    text: string | null
  },
  habitat: "rare",
  isLegendary: true
}
```

- La cache viene popolata al primo accesso con le informazioni disponibili in quel momento, e aggiornata successivamente se mancano dati
- `not_translated` e' uno stato interno della cache: indica che la descrizione e' presente ma la traduzione non e' ancora stata tentata; non viene mai esposto nell'API response
- `description_missing`, `translated` e `temporarily_unavailable` sono gli unici valori restituiti al client tramite il campo `translationStatus` dell'endpoint tradotto
- Quando l'endpoint tradotto trova in cache uno stato `not_translated`, tenta la traduzione, aggiorna la cache e risponde con lo stato aggiornato
- La cache verra' adottata sia per ridurre la latenza sia per rispettare meglio le policy dei provider, in particolare la Fair Use Policy di `PokéAPI`
- Il TTL della cache sara' di `24 ore`, configurabile tramite variabile d'ambiente
- La soluzione finale non usera' `Redis`; la cache restera' locale al processo applicativo
- `TranslationService` usera' una strategia interna per selezionare il traduttore da applicare in base al contesto del Pokemon
- Per non legare troppo l'interfaccia alle sole regole attuali, il `TranslationService` ricevera' un input di contesto applicativo modellato come `TranslationContext`, che includa almeno descrizione, habitat e `isLegendary`, lasciando spazio a future estensioni senza cambiare il contratto del servizio
- Una possibile rappresentazione del contesto e' la seguente:

```ts
type TranslationContext = {
  description: string | null;
  habitat: string | null;
  isLegendary: boolean;
};
```
- Per limitare l'impatto sul provider di traduzione introdurremo un controllo outbound in memoria che impedisca di superare il limite documentato di `5` richieste al minuto verso `FunTranslations`
- Non introdurremo nel POC un rate limit generale sulla nostra API
- Se i dati richiesti non fossero in cache e non potessero essere richiesti a `PokéAPI` per esaurimento del budget outbound, la nostra API rispondera' con `429`

### Error handling e fallback

- Se i dati Pokemon richiesti sono gia' in cache, la risposta verra' servita dalla cache senza chiamare il provider
- Se la traduzione richiesta e' gia' in cache, la risposta verra' servita dalla cache
- Un `404` restituito da `PokéAPI` verra' propagato come `404` anche dalla nostra API, perche' in quel caso il dato richiesto non e' disponibile
- Se la traduzione serve, non e' in cache e il budget outbound verso `FunTranslations` lo consente, chiameremo il provider, salveremo il risultato in cache e risponderemo con `translationStatus = translated`
- Se la traduzione serve ma non puo' essere richiesta per limiti o indisponibilita' temporanea del provider, useremo la descrizione standard e risponderemo con `translationStatus = temporarily_unavailable`
- Se i dati Pokemon non sono in cache e non possono essere richiesti a `PokéAPI`, non essendoci un fallback equivalente, la risposta corretta sara' un errore `429 Too Many Requests`
- Errori inattesi o temporanei dei provider esterni, diversi da `404` e `429`, verranno trattati come indisponibilita' momentanea del servizio e mappati su `503 Service Unavailable`

### Testing

**Selezione e normalizzazione della descrizione**
- Verificheremo che venga selezionato il primo elemento in inglese dell'array `flavor_text_entries`; se sono presenti piu' voci in inglese, viene usata la prima
- Verificheremo che in assenza di voci in inglese la descrizione sia trattata come assente: `description = null` sull'endpoint base, `translationStatus = description_missing` sull'endpoint tradotto
- Verificheremo che la normalizzazione rimuova i caratteri di controllo (`\n`, `\f`, `\r`) e collassi gli spazi multipli in un singolo spazio

**Gestione degli errori dei provider esterni**
- Verificheremo che un `404` da `PokéAPI` produca un `404` dalla nostra API
- Verificheremo che un `429` da `PokéAPI`, in assenza di dato disponibile in cache, produca un `429` dalla nostra API
- Verificheremo che un errore inatteso da `PokéAPI` (es. `500`, timeout) produca un `503` dalla nostra API
- Verificheremo che un `429` da `FunTranslations` produca fallback alla descrizione standard con `translationStatus = temporarily_unavailable`
- Verificheremo che un errore inatteso da `FunTranslations` (es. `500`, timeout) produca anch'esso fallback con `translationStatus = temporarily_unavailable`

**Flusso della cache**
- Verificheremo che quando la cache contiene stato `not_translated`, l'endpoint tradotto tenti la traduzione, aggiorni la cache e restituisca `translationStatus = translated`
- Verificheremo che quando la cache contiene stato `not_translated` e il budget outbound e' esaurito, la risposta usi la descrizione standard con `translationStatus = temporarily_unavailable`
- Verificheremo che quando la cache contiene stato `translated`, l'endpoint tradotto non chiami `FunTranslations` e restituisca il testo gia' presente
- Verificheremo che quando la cache contiene stato `temporarily_unavailable` e il budget outbound e' disponibile, la traduzione venga ritentata, la cache aggiornata e la nuova descrizione restituita
- Verificheremo che quando la cache contiene stato `temporarily_unavailable` e il budget e' esaurito, venga restituito il testo standard gia' presente senza nuove chiamate al provider

**Responsabilita' dei componenti**
- Verificheremo che il `PokemonQueryService`, in quanto facade del caso d'uso, sia l'unico punto a orchestrare lettura cache, chiamate ai provider e aggiornamento dello stato finale della descrizione
- Verificheremo che il `TranslationService` selezioni correttamente la strategia di traduzione (`Yoda` o `Shakespeare`) a partire dal contesto ricevuto
- Verificheremo che il `PokemonCacheService` resti il solo punto di accesso tecnico alla cache applicativa

### Stack e framework

- Il framework applicativo sara' `NestJS`, che offre struttura chiara, validazione integrata e supporto nativo a `OpenAPI`/`Swagger` per la documentazione degli endpoint
- Il framework di test sara' `Jest`, incluso di default in `NestJS` senza configurazione aggiuntiva

### Esecuzione locale e packaging

- La soluzione finale prevedera' un solo `Dockerfile`
- Il `Dockerfile` sara' basato su `Node 24`
- Non useremo `docker-compose.yml`, per mantenere il progetto coerente con un POC senza servizi infrastrutturali locali obbligatori
- Non useremo `Postgres`, perche' la soluzione finale non prevedera' autenticazione utenti ne' persistenza applicativa dedicata

### Logging e osservabilita'

- Introdurremo un logging applicativo con livelli coerenti e usati in modo esplicito, evitando messaggi casuali o non classificati
- I log saranno strutturati in formato `JSON`, per rendere piu' semplice leggerli, filtrarli e analizzarli
- Nel POC i log potranno essere emessi in console
- La scelta della libreria terra' conto della possibilita' di integrare in futuro un sistema di logging esterno senza dover riscrivere il codice applicativo
- In produzione sarebbe opportuno configurare anche allarmi sui pattern di errore persistenti o anomali, in particolare verso i provider esterni

## Tradeoff dichiarati

- Una cache in memoria e' sufficiente per il perimetro del challenge, ma in produzione una cache distribuita come `Redis` sarebbe piu' adatta in presenza di piu' istanze applicative
- Anche i limiti outbound gestiti in memoria sono adeguati per un POC, ma in produzione sarebbe preferibile persisterli o centralizzarli per evitare incoerenze tra istanze e ridurre il rischio di `429` o ban dai provider esterni
- In produzione avrebbe senso introdurre limiti anche sulla nostra API, inclusi scenari non autenticati, per mantenere il servizio fruibile da un pubblico piu' ampio ed evitare che pochi client ne consumino in modo sproporzionato la capacita'
- Nel POC il logging in console e' sufficiente, ma in produzione sarebbe preferibile inviare gli eventi a un sistema esterno dedicato, mantenendo comunque un formato strutturato
