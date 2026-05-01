# Backlog

## Next

- Respect provider-imposed cooldowns from `FunTranslations` `429` responses.
  The provider returns `retry_after` in the response body and does not use the `Retry-After` header.
  The response body shape to support is:
  `{ error: { code: 429, message: string }, retry_after: number }`.
  After the current `TranslationProviderService` unit, extend `RateLimitControl` with a second capability dedicated to registering provider cooldowns after upstream throttling.
  When that unit is implemented, `TranslationProviderService` should parse `retry_after` and forward the cooldown information into the rate-limit component.
  Goal: prevent avoidable retries, reduce the chance of repeated `429` responses, and make local outbound protection more respectful of provider limits.
