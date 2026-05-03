# Final Implementation Decisions

This document collects the implementation decisions currently adopted in the project.

This document served as the decision log throughout the implementation of the POC and captures the final choices that were adopted, together with the main tradeoffs behind them.

For this challenge, I consciously chose to simplify the architecture and treat the solution as a proof of concept aimed at satisfying the brief well within a constrained scope. Additional ideas that emerged during design are not considered mandatory parts of the final implementation, and remain documented only as possible improvements, extensions, or evolutions toward a more production-oriented context.

The goal is to clearly distinguish between:

- hypotheses or alternatives explored during design
- choices that actually made it into the current solution

## How To Use This File

- Update this document only when a decision has actually been confirmed and implemented, or when it has been explicitly fixed as a final choice
- Prefer short, verifiable statements that are easy to defend during an interview
- Keep tradeoffs close to the related decision, without turning this file into a brainstorming space

## Current State

- Working decision log with the current final structure in place; details may still be refined during implementation

## Final Decisions

### API

- The API will expose the two endpoints required by the brief: one for basic Pokemon information and one for the translated description
- The translated endpoint will always attempt a translation: `Yoda` for Pokemon with habitat `cave` or `isLegendary = true`, `Shakespeare` in all other cases
- The translated endpoint will expose a `translationStatus` metadata field with three possible values: `translated`, `temporarily_unavailable`, and `description_missing`
- `translationStatus` is a deliberate extension beyond the minimum fields explicitly required by the brief; it is kept to make fallback behavior explicit to API clients instead of leaving it implicit in the returned description alone
- `description_missing` is returned when `PokéAPI` contains no English entry in `flavor_text_entries` for the requested Pokemon; in that case `description` will be `null`
- On the basic endpoint, if the description is absent, `description` will be `null` without additional fields
- Request validation will accept only Pokemon identifiers up to `100` characters long and composed exclusively of alphanumeric characters, `-`, and `_`; any other input will be rejected with `400 Bad Request`, while valid identifiers will be delegated to `PokéAPI` for resolution
- Application flow orchestration will remain concentrated in a `PokemonQueryService` acting as a facade, so that controllers, translation services, and cache components do not share the same responsibility in a confusing way
- `PokemonQueryService` will orchestrate the use case, but dedicated provider-facing services will remain responsible for the actual outbound HTTP calls
- The choice of translation type will remain encapsulated in a `TranslationService`
- Cache access and updates will remain encapsulated in a `PokemonCacheService`
- Authentication is outside the scope of the final POC, even though it was explored during brainstorming as a possible extension for a more realistic system boundary

### External Service Integration

- `PokéAPI` will remain the source of Pokemon data required by the brief
- `PokeApiClient` will expose the two `PokéAPI` lookup steps separately, so `PokemonQueryService` can orchestrate them explicitly instead of always forcing a full two-call hydration
- The first public step will resolve the requested Pokemon identifier and expose the species reference returned by `GET /pokemon/{id or name}`
- The second public step will follow the species reference with `GET /pokemon-species/{id or name}` and normalize the fields needed by the application
- Calling `pokemon-species/{name}` directly was considered, but the final POC will avoid assuming that every public Pokemon identifier always matches a canonical species identifier
- The Pokemon description will be extracted from the first English element in the `flavor_text_entries` array of the `pokemon-species` endpoint; if no English entry exists, the description will be treated as absent
- The description text will be normalized by removing control characters (`\n`, `\f`, `\r`) and collapsing repeated whitespace; this is an acceptable simplification for a flat string field in a JSON API, while in production it might be preferable to preserve meaningful line breaks if the text is rendered with structure
- Translation requests will be attempted only when the normalized description is non-empty; blank text will be treated as absent description and will not be sent to `FunTranslations`
- `FunTranslations` will remain the translation provider for the translated endpoint, using the base URL indicated by the brief: `https://funtranslations.mercxry.me/`
- An in-memory cache will be placed in front of external provider calls
- Conceptually, the cache will store the domain data we actually care about, keyed by Pokemon name, rather than the full raw payloads returned by providers
- A simplified representation is the following:

```ts
pokemons = {};
pokemons["mewtwo"] = {
  name: "mewtwo",
  speciesUrl: "https://pokeapi.co/api/v2/pokemon-species/150/",
  originalDescription: "It was created by a scientist after years of horrific gene splicing and DNA engineering experiments.",
  translatedDescription: {
    status: "not_requested" | "translated" | "temporarily_unavailable",
    text: string | null
  },
  habitat: "rare",
  isLegendary: true
}
```

- The cache will be populated on first access with the information available at that moment, and updated later when some data is still missing
- The cache is intentionally incremental: it stores reusable upstream state as soon as it becomes available, so later requests can complete only the missing work instead of repeating the whole provider flow
- The cache model will keep the original description separate from the translated one, so the basic endpoint can always return the standard text without being polluted by a later translated write
- `speciesUrl` is kept as internal orchestration data that allows `PokemonQueryService` to resume hydration efficiently when only the first `PokéAPI` step is already known
- `not_requested` is an internal cache state: it indicates that an original description is present but translation has not been attempted yet; it is never exposed in the API response
- `description_missing`, `translated`, and `temporarily_unavailable` are the only values returned to clients through the `translationStatus` field of the translated endpoint
- When the translated endpoint finds a `not_requested` state in cache, it attempts translation, updates the cache, and responds with the updated status
- The cache and the split `PokeApiClient` flow are adopted both to reduce latency and to better respect provider policies, especially the `PokéAPI` Fair Use Policy
- The same choice is expected to improve perceived responsiveness and theoretical throughput by avoiding repeated upstream work when some lookup state is already available locally
- The cache TTL default is hard coded to `24 hours` in the module wiring for simplicity
- The `24 hours` value is a pragmatic and arbitrary POC choice: the important design point for this challenge is introducing the cache and its incremental reuse, not fine tuning cache operations
- In production, the cache TTL should preferably be declared externally instead of being kept hard coded in the application wiring
- The final POC will not expose a dedicated cache invalidation endpoint or admin operation; cache refresh will happen through TTL expiry or process restart, and manual invalidation is intentionally left as a production-oriented evolution
- The final solution will not use `Redis`; the cache will remain local to the application process
- `TranslationService` will remain responsible for selecting the translation rule to apply based on Pokemon context
- `TranslationService` will coordinate translation requests and will use `FunTranslationsClient` for the actual outbound translation call
- `PokemonQueryService` will decide when a Pokemon original description is absent and will return `translationStatus = description_missing` without calling `TranslationService`
- `PokeApiClient` will remain responsible for outbound calls to `PokéAPI`
- `FunTranslationsClient` will remain responsible for outbound calls to `FunTranslations`
- To avoid tying the interface too tightly to the current rules only, `TranslationService` will receive an application context object modeled as `TranslationContext`, including at least description, habitat, and `isLegendary`, while leaving room for future extensions without changing the service contract
- Because `PokemonQueryService` is responsible for deciding whether a translation attempt should happen, `TranslationService` will accept only contexts with a present, non-empty description
- A separate strategy-object hierarchy was considered during design, but the final POC will keep the rule as a simple conditional inside `TranslationService` because the current rule set is intentionally small and does not justify extra indirection
- A possible representation of the context is the following:

```ts
type TranslationContext = {
  description: string;
  habitat: string | null;
  isLegendary: boolean;
};
```

- To limit impact on the translation provider, an in-memory outbound control will prevent exceeding the configured limit of `5` requests per minute toward `FunTranslations`
- `Rate Limit Control` will coordinate outbound calls to external providers so that configured limits are respected even under concurrent load; for example, if an API allows at most five calls per minute, the application must never issue more than five calls in that minute, even when many requests arrive at the same time
- Provider-facing services will consult `Rate Limit Control` before each outbound call; if no local capacity is available, `Rate Limit Control` will raise a `RateLimitExceededError` and the outbound call will not be attempted
- A single `Rate Limit Control` reservation will correspond to exactly one real outbound HTTP call
- Because the `PokéAPI` lookup flow is split into two sequential upstream calls, each public `PokeApiClient` step will reserve capacity only for the outbound HTTP call it is about to make
- If the first `PokéAPI` call succeeds but the second reservation is rejected, the operation will fail without returning a partial Pokemon payload; this keeps the public API contract explicit and avoids ambiguous partial responses in the POC
- No general rate limit will be introduced on our own API in the POC
- To limit impact on the Pokemon data provider, an in-memory outbound control will prevent exceeding the configured limit of `60` requests per minute toward `PokéAPI`
- Fine tuning of outbound limits is outside the scope of the challenge; the chosen thresholds are meant to make our POC interpretation of sustainable provider usage explicit, not to claim them as provider-certified limits

The following diagram summarizes the main component responsibilities and the main outbound dependencies involved in the request flow.

```mermaid
flowchart LR
    Controller[PokemonController] --> Query[PokemonQueryService]
    Query --> Cache[PokemonCacheService]
    Query --> Coordinator[InFlightRequestCoordinator]
    Query --> Strategy[TranslationService]
    Query --> PokemonLookup[PokeApiClient lookupPokemon]
    Query --> SpeciesLookup[PokeApiClient fetchPokemonSpecies]
    Strategy --> TranslationApi[FunTranslationsClient]
    PokemonLookup --> RateLimit[Rate Limit Control]
    SpeciesLookup --> RateLimit
    TranslationApi --> RateLimit
    PokemonLookup --> PokeAPI[PokéAPI /pokemon]
    SpeciesLookup --> PokeAPI2[PokéAPI /pokemon-species]
    TranslationApi --> FunTranslations[FunTranslations]
```

The following sequence highlights the concurrency-specific behavior introduced in the final implementation: when two translated requests for the same Pokemon arrive together, base hydration and translation are each executed only once, and the in-flight promise is shared by both callers.

```mermaid
sequenceDiagram
    participant A as Request A
    participant B as Request B
    participant Query as PokemonQueryService
    participant Cache as PokemonCacheService
    participant Coordinator as InFlightRequestCoordinator
    participant PokeApi as PokeApiClient
    participant Translation as TranslationService

    A->>Query: getTranslatedPokemon("mewtwo")
    B->>Query: getTranslatedPokemon("mewtwo")

    Query->>Cache: get(cacheKey)
    Query->>Coordinator: run(baseKey, hydrateBase)
    Coordinator->>PokeApi: lookupPokemon + fetchPokemonSpecies
    PokeApi-->>Coordinator: base data
    Coordinator-->>Query: shared base result

    Query->>Cache: get(cacheKey)
    Query->>Coordinator: run(translationKey, translate)
    Coordinator->>Translation: translateDescription(...)
    Translation-->>Coordinator: translated or fallback result
    Coordinator-->>Query: shared translation result

    Query-->>A: translated response
    Query-->>B: translated response
```

### Error Handling And Fallback

- Requests whose Pokemon identifier is longer than `100` characters or contains characters other than alphanumeric, `-`, or `_` will produce `400 Bad Request`
- If the requested Pokemon data is already in cache, the response will be served from cache without calling the provider
- If the requested translation is already in cache, the response will be served from cache
- A `404` returned by `PokéAPI` will be propagated as `404` by our API as well, because in that case the requested data is not available
- If the requested data is not in cache and cannot be requested from `PokéAPI` because our configured outbound fair-use budget is exhausted, `Rate Limit Control` will raise a `RateLimitExceededError` and our API will respond with `429 Too Many Requests`
- `429` responses from upstream providers are handled differently depending on the metadata available:
  - For `PokéAPI`, a `429` will be translated into a dedicated application exception; if no cached data is available, our API will also respond with `429`, because in that case the upstream request cannot currently be satisfied
  - For `PokéAPI`, a `429` will not register a local cooldown in `Rate Limit Control`, because in this POC we do not rely on retry window metadata we can safely mirror
  - For `FunTranslations`, a `429` will trigger fallback to the standard description with `translationStatus = temporarily_unavailable`
  - For `FunTranslations`, a local cooldown will be registered only when the upstream response includes a valid `retry_after` value
- If translation is required, is not in cache, and outbound budget toward `FunTranslations` allows it, we will call the provider, save the result in cache, and respond with `translationStatus = translated`
- If translation is required but cannot be requested because `Rate Limit Control` raises a `RateLimitExceededError`, because `FunTranslations` responds with `429`, or because of temporary provider unavailability, we will use the standard description and respond with `translationStatus = temporarily_unavailable`
- Unexpected or temporary provider errors other than `404` and `429` will be treated as temporary service unavailability and mapped to `503 Service Unavailable`
- `PokemonQueryService` will handle local rate-limit rejections and upstream `429` responses through the same business path whenever they lead to the same outcome

### Testing

- The testing strategy will prioritize very high coverage on unit tests and only a minimal number of end-to-end tests
- End-to-end tests will be kept intentionally small because they are slower, intrinsically more complex, and more expensive to maintain than unit tests in the scope of this challenge
- End-to-end coverage will focus on a few high-value HTTP contract checks rather than attempting broad scenario duplication already covered by unit tests
- A dedicated end-to-end test will cover throttling behavior, because throttling is a deliberate cross-cutting behavior that is easy to break without noticing
- In the throttling end-to-end test, rate limiting will be configured specifically for the test environment with `limit = 1` and a short enough time window, then two consecutive requests will be executed to verify that the second one returns `429`

#### Request validation

- We will verify that requests containing characters outside the allowed set of alphanumeric, `-`, and `_`, or exceeding `100` characters, are rejected with `400 Bad Request` before any outbound provider call is attempted
- We will verify that validly formed but unknown Pokemon identifiers are delegated to `PokéAPI` resolution and therefore produce `404` rather than `400`

#### Description selection and normalization

- We will verify that the first English element of `flavor_text_entries` is selected; if multiple English entries are present, the first one will be used
- We will verify that, when no English entries exist, the description is treated as absent: `description = null` on the basic endpoint and `translationStatus = description_missing` on the translated endpoint
- We will verify that normalization removes control characters (`\n`, `\f`, `\r`) and collapses repeated whitespace into a single space
- We will verify that, if normalization produces an empty string, the description is treated as absent and no translation request is attempted

#### External provider error handling

- We will verify that a `404` from `PokéAPI` produces a `404` from our API
- We will verify that, when the local outbound fair-use limit toward `PokéAPI` is exhausted and no cached data is available, our API responds with `429`
- We will verify that a `429` from `PokéAPI`, in the absence of cached data, produces a `429` from our API
- We will verify that an unexpected `PokéAPI` error (for example `500` or timeout) produces a `503` from our API
- We will verify that a `429` from `FunTranslations` produces fallback to the standard description with `translationStatus = temporarily_unavailable`
- We will verify that an unexpected `FunTranslations` error (for example `500` or timeout) also produces fallback with `translationStatus = temporarily_unavailable`

#### Cache flow

- We will verify that when cache contains state `not_requested`, the translated endpoint attempts translation, updates the cache, and returns `translationStatus = translated`
- We will verify that when cache contains state `not_requested` and outbound budget is exhausted, the response uses the standard description with `translationStatus = temporarily_unavailable`
- We will verify that when cache contains state `translated`, the translated endpoint does not call `FunTranslations` and returns the already stored text
- We will verify that when cache contains state `temporarily_unavailable` and outbound budget is available, translation is retried, cache is updated, and the new description is returned
- We will verify that when cache contains state `temporarily_unavailable` and budget is exhausted, the already stored standard text is returned without new provider calls

#### Component responsibilities

- We will verify that `PokemonQueryService`, as the use-case facade, is the only point orchestrating cache reads, provider calls, and updates to the final description state
- We will verify that `InFlightRequestCoordinator` remains responsible only for deduplicating equivalent in-flight work, without taking over use-case orchestration or provider-specific logic
- We will verify that `TranslationService` correctly selects the translation strategy (`Yoda` or `Shakespeare`) from the received context
- We will verify that `PokemonCacheService` remains the only technical access point to the application cache
- We will verify that `PokeApiClient` and `FunTranslationsClient` are the only components responsible for outbound HTTP calls to external providers
- We will verify that `Rate Limit Control` enforces provider limits correctly under concurrent load, so that parallel requests cannot cause the application to exceed the allowed number of calls within a time window
- We will verify that provider-facing services consult `Rate Limit Control` before outbound calls and propagate `RateLimitExceededError` when no local capacity is available
- We will verify that `PokemonQueryService` handles both local `RateLimitExceededError` and upstream `429` provider exceptions through the correct shared business path
- Application logs are intentionally excluded from dedicated automated tests in this POC
- This is a deliberate testing tradeoff: log assertions would add brittle checks tightly coupled to internal implementation details while contributing less value than business-behavior and public-contract coverage in the scope of the challenge
- Logging remains part of the final implementation for observability and diagnosis, but its presence is not treated as a first-class test target unless a very specific high-value scenario justifies it

### Stack And Framework

- The application framework will be `NestJS`, which provides clear structure, integrated validation, and native support for `OpenAPI`/`Swagger` endpoint documentation
- The test framework will be `Jest`, included by default in `NestJS` with no additional setup required

### Local Execution And Packaging

- The final solution will provide a single `Dockerfile`
- The `Dockerfile` will be based on `Node 24`
- We will not use `docker-compose.yml`, in order to keep the project aligned with a POC that has no mandatory local infrastructure services
- We will not use `Postgres`, because the final solution will not include user authentication or dedicated application persistence
- No user seed data will be introduced in the final solution, because authentication has been explicitly left out of scope for this POC

### Logging And Observability

- The final implementation will include application logging with coherent log levels used intentionally rather than arbitrarily
- Logs will use structured event payloads so they can be easily filtered, analyzed, and persisted in `JSON` form by a suitable logging provider
- Structured fields will be preferred over free-form strings so logs remain queryable in a real aggregation system
- `debug` logs will be reserved for internal orchestration decisions such as cache hit or miss, incremental hydration steps, and translation-attempt decisions
- `info` logs will be reserved for startup visibility and a very small number of relevant application lifecycle events
- `warn` logs will be used for throttling, temporary upstream degradation, and business fallbacks such as returning the original description because translation could not be completed
- `error` logs will be used for unexpected failures or dependency errors that prevent the intended behavior from being completed
- In this POC, log events are emitted through the default `NestJS` logger for simplicity
- The emitted log payloads are still structured and compatible with collection or serialization by a provider that persists them in `JSON` format
- A production-oriented logging provider or adapter could be introduced later without rewriting the application event shapes
- In production, alerts should also be configured for persistent or anomalous error patterns, especially toward external providers

## Declared Tradeoffs

- An in-memory cache is sufficient for the scope of the challenge, but in production a distributed cache such as `Redis` would be more appropriate when multiple application instances are involved
- TTL-only cache refresh keeps the POC simple, but in production an explicit invalidation mechanism would be preferable for operational control and faster recovery from stale or incorrect cached data
- In-memory outbound limits are adequate for a POC where they are implemented, but in production they should preferably be persisted or centralized to avoid inconsistency across instances and reduce the risk of `429` responses or provider bans
- Cache TTL and outbound rate-limit values are kept directly in `PokemonModule` for this POC, so the runtime wiring stays visible and easy to explain; in production these operational parameters should preferably be externalized through environment-specific configuration
- Reserving `PokéAPI` capacity one outbound call at a time keeps the rate limiter contract simple, but in production a more advanced reservation-and-release model could reduce inefficiency in multi-step flows where a later provider call never happens
- In production, repeated `429` responses from third-party providers should feed back into outbound protection policies, so limits can be tightened or adapted dynamically to reduce the risk of provider bans or prolonged throttling
- In production it would make sense to introduce limits on our own API as well, including unauthenticated scenarios, in order to keep the service usable for a broader audience and prevent a small number of clients from consuming a disproportionate amount of capacity
- The `PokéAPI` outbound limit of `60` requests per minute is a pragmatic POC baseline used to make fair use explicit; in production it should be revisited based on real traffic, provider guidance, and operational evidence
- Console logging is sufficient in the POC, but in production events should preferably be sent to a dedicated external system while still preserving a structured format
