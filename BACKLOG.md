# Backlog

## Completed

- Add HTTP layer for the two required endpoints.
  `PokemonController` now exposes `GET /pokemon/:name` and
  `GET /pokemon/translated/:name`, applies identifier validation through
  `ParsePokemonNamePipe`, protects `/pokemon/translated` from being shadowed by
  the basic route, and maps the main provider and local throttling failures to
  `400`, `404`, `429`, and `503`.
- Document the public HTTP contract in OpenAPI.
  The application now publishes Swagger metadata for both required endpoints,
  exposes the OpenAPI JSON document from `/docs-json`, and keeps the translated
  endpoint schema explicit by documenting `translationStatus` in the `200`
  response payload.
- Add the highest-value end-to-end coverage for the HTTP contract.
  The current e2e suite covers the main happy paths, identifier validation,
  `404` propagation, `429` and `503` behavior for `PokéAPI`, translation
  fallback to the standard description, the `description_missing` case, and the
  public OpenAPI document.
- Wire the application modules and runtime configuration.
  The Nest wiring is in place in `PokemonModule`, with the cache, rate-limit
  control, provider clients, translation service, and query service registered
  explicitly in a way that is easy to follow during the interview.
  For this POC, operational defaults such as cache TTL and outbound rate limits
  remain configured in the module instead of being externalized.
- Respect provider-imposed cooldowns from `FunTranslations` `429` responses.
  The provider returns `retry_after` in the response body and does not use the `Retry-After` header.
  The response body shape to support is:
  `{ error: { code: 429, message: string }, retry_after: number }`.
  `RateLimitControl` now exposes a second capability dedicated to registering provider cooldowns after upstream throttling.
  `FunTranslationsClient` parses `retry_after` and forwards the cooldown information into the rate-limit component.
  Goal: prevent avoidable retries, reduce the chance of repeated `429` responses, and make local outbound protection more respectful of provider limits.
- Define shared application domain types for translation.
  Introduced the first shared types needed by the application layer:
  `TranslationContext`, `TranslationStatus`, and the `TranslationResult`
  contract returned by `TranslationService`.
- Build `TranslationService`.
  The service now validates that translation is attempted only with a present,
  non-empty description, selects the translation rule from Pokemon context, and
  falls back to the original description with
  `translationStatus = temporarily_unavailable` when `FunTranslations`
  is rate limited or temporarily unavailable.
- Build `PokemonCacheService`.
  Cache access now remains isolated behind a dedicated service and interface.
  The current implementation is an in-memory `SimplePokemonCacheService` with
  cache reads, writes, default TTL in seconds, per-entry TTL override, FIFO
  eviction for the oldest entry when `maxEntries` is reached, and basic key
  validation.
- Refactor `PokeApiClient` and the Pokemon cache contract before `PokemonQueryService`.
  The previous all-in-one lookup is now split into two explicit public steps:
  one Pokemon lookup to discover the species URL, and one species fetch to
  hydrate description, habitat, and legendary status.
  The cache contract now models partial hydration explicitly so
  `PokemonQueryService` can reuse already known upstream state and avoid
  unnecessary `PokéAPI` calls.
- Build `PokemonQueryService` basic flow.
  The basic facade now follows a cache-first flow: return fully hydrated cache
  entries immediately, hydrate only species details when the species URL is
  already known, and call `PokéAPI` only for the missing steps before updating
  the cache.
- Build `PokemonQueryService` translated flow.
  The translated facade now keeps the same cache-first orchestration and only
  coordinates `PokeApiClient`, `TranslationService`, and cache updates when the
  translated description is missing or needs to be retried after a temporary
  translation failure.
- Double check application logging (optional).
  Structured, low-noise logs have been revisited near the end of the project.
  Final adjustments are now in place for `warn` and `error` coverage around
  provider throttling, provider degradation, bootstrap visibility, and
  unexpected failures.
- Add a final load-test step.
  A focused final load/stress validation was defined and executed through four
  explicit runs covering warm cache behavior, cold cache behavior, translation
  fallback under load, and intentional saturation of the local `PokéAPI`
  budget. The final run produced repeatable `429` responses from our own API,
  confirming that local outbound protection can reject requests before
  generating avoidable upstream traffic. The run setup, conditions, and results
  are documented in the standalone load-test workspace.
- Finalize delivery documentation.
  `README.md` received a delivery-oriented pass: runtime setup for both local
  and Docker execution, environment variable reference, and a dedicated
  production considerations section covering distributed cache, externalized
  configuration, outbound rate-limit persistence, authentication and tiered
  access, and inbound rate limiting.
- Clarify the role of the final implementation document.
  `README.md` now provides the primary project orientation, while
  `docs/final-implementation-decisions.md` is explicitly framed as the
  decision log that served the POC implementation and captures the final
  choices and main tradeoffs behind them.

## Next
