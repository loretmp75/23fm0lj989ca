# Backlog

## Completed

- Respect provider-imposed cooldowns from `FunTranslations` `429` responses.
  The provider returns `retry_after` in the response body and does not use the `Retry-After` header.
  The response body shape to support is:
  `{ error: { code: 429, message: string }, retry_after: number }`.
  `RateLimitControl` now exposes a second capability dedicated to registering provider cooldowns after upstream throttling.
  `FunTranslationsClient` parses `retry_after` and forwards the cooldown information into the rate-limit component.
  Goal: prevent avoidable retries, reduce the chance of repeated `429` responses, and make local outbound protection more respectful of provider limits.

## Next

1. Define shared application domain types.
   Introduce the explicit response and cache-related types we need for `translationStatus`, cached description state, and the `TranslationContext` already fixed in the decision log.

2. Build `TranslationService`.
   Keep translator selection and translation fallback isolated here.
   Cover `Yoda` vs `Shakespeare` and `temporarily_unavailable`.
   Keep `description_missing` handling in `PokemonQueryService`, which decides whether translation should be attempted at all.

3. Build `PokemonCacheService`.
   Keep cache access isolated behind one service.
   Cover cache reads, writes, TTL behavior, and domain states such as `not_translated`, `translated`, `temporarily_unavailable`, and `description_missing`.
   Maybe Bentocache?

4. Build `PokemonQueryService` basic flow.
   Make the facade cache-first for the basic endpoint: read cache first, call `PokeApiClient` only on cache miss, then update cache.

5. Build `PokemonQueryService` translated flow.
   Keep the same cache-first orchestration for the translated endpoint, then coordinate `PokeApiClient`, `TranslationService`, and cache updates only when needed.

6. Add HTTP layer for the two required endpoints.
   Introduce controller, request validation, and exception mapping so invalid Pokemon identifiers become `400`, unknown Pokemon become `404`, throttling becomes `429`, and temporary upstream failures become `503`.

7. Document the public HTTP contract in OpenAPI.
   Keep route summaries and response schemas explicit, including `translationStatus` on the translated endpoint.

8. Wire the application modules and runtime configuration.
   Register services in Nest, connect cache TTL and rate-limit configuration through environment variables, and keep the wiring simple and interview-friendly.

9. Add the highest-value end-to-end coverage.
   Focus on a small number of HTTP contract checks, including one throttling scenario and the key translated-description fallback behaviors.

10. Finalize delivery documentation.
    Update `README.md` with run instructions and production tradeoffs, then align `docs/final-implementation-decisions.md` with whatever was actually implemented.
