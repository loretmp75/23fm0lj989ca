# Backlog

## Completed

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

## Next

1. Add HTTP layer for the two required endpoints.
   Introduce controller, request validation, and exception mapping so invalid Pokemon identifiers become `400`, unknown Pokemon become `404`, throttling becomes `429`, and temporary upstream failures become `503`.

2. Document the public HTTP contract in OpenAPI.
   Keep route summaries and response schemas explicit, including `translationStatus` on the translated endpoint.

3. Wire the application modules and runtime configuration.
   Register services in Nest, connect cache TTL and rate-limit configuration through environment variables, and keep the wiring simple and interview-friendly.

4. Add the highest-value end-to-end coverage.
   Focus on a small number of HTTP contract checks, including one throttling scenario and the key translated-description fallback behaviors.

5. Finalize delivery documentation.
   Update `README.md` with run instructions and production tradeoffs, then align `docs/final-implementation-decisions.md` with whatever was actually implemented.

6. Double check application logging (optional).
   Revisit structured, low-noise logs near the end only if useful, and make any final adjustments to `debug`, `warn`, or `error` coverage for throttling, provider degradation, fallbacks, and unexpected failures.

7. Review `docs/final-implementation-decisions.md`.
   Remove repetitions, clarify any ambiguous concepts, and make sure the document stays aligned with the actual final state of the implementation.

8. Add a final load-test step.
   Define and run a focused load or stress check near the end of the project.
   The expectation is that outbound protection should prevent avoidable `429` responses from `PokéAPI`, `FunTranslations`, and any other externally rate-limited dependency we use, while our own API may return `429` first when local fair-use capacity is exhausted.
   Details, thresholds, and exact scenarios will be decided later, but this validation must remain visible in the backlog.
