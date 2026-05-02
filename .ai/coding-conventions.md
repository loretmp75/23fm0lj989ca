# Coding Conventions

This document defines project-level coding conventions that complement the TDD workflow.

## API Documentation

- Every public HTTP endpoint must be documented in OpenAPI.
- OpenAPI documentation is part of the API contract.
- Tests must cover the meaningful OpenAPI contract details for each public endpoint.
- Test endpoint-specific OpenAPI details in the same area as the endpoint tests, not in one large monolithic OpenAPI test.
- Verify only meaningful contract details: route presence, summary, expected responses, and request or response schemas when relevant.

## Comments

- Write comments only when they add context that is not obvious from the code itself.
- Use comments to explain why a choice was made, what constraint is being respected, or what risk is being avoided.
- Comment non-obvious tradeoffs, assumptions, invariants, and workarounds.
- Do not write comments that restate the code.
- Prefer clear naming, small functions, and simple control flow over explanatory comments.
- Keep comments short, concrete, and specific to this codebase.
- When leaving a TODO or FIXME, make it actionable and precise.

### Examples

Good:

```ts
// PokeAPI can return multiple English flavor texts for the same species.
// We keep the first matching entry to make the response deterministic.
const englishFlavorText = flavorTextEntries.find(
  (entry) => entry.language.name === 'en',
);
```

```ts
// This mapping stays local to the controller to keep the flow explicit
// until a second endpoint needs the same response shape.
return {
  name: pokemon.name,
  description,
};
```

```ts
// The upstream API may omit habitat for some species.
// We normalize missing values to null to keep the response schema stable.
const habitat = species.habitat?.name ?? null;
```

```ts
// Guard against partial upstream failures before building the public response.
// Returning inconsistent data here would break the API contract.
if (!pokemon || !species) {
  throw new ServiceUnavailableException();
}
```

```ts
// TODO: Replace this in-memory cache with a shared store if the service
// needs to keep cache consistency across multiple application instances.
```

Bad:

```ts
// Get the English flavor text
const englishFlavorText = flavorTextEntries.find(
  (entry) => entry.language.name === 'en',
);
```

```ts
// Return the response
return {
  status: 'ok',
};
```

```ts
// Check if pokemon exists
if (!pokemon) {
  throw new NotFoundException();
}
```

```ts
// Temporary fix
const normalizedDescription = description.replace(/\s+/g, ' ').trim();
```

Better:

```ts
// PokeAPI flavor text often contains newlines and form-feed characters.
// Normalize whitespace so the API returns readable single-line text.
const normalizedDescription = description.replace(/\s+/g, ' ').trim();
```

```ts
// TODO: improve this
```

Better:

```ts
// TODO: Move response normalization into a dedicated mapper if a second
// endpoint needs the same transformation logic.
```

## Logging

- Application logging is mandatory in the final implementation.
- Add logs only when they are useful for startup visibility, debugging, or operational diagnosis.
- Keep logs intentional and low-noise.
- Do not add logs that duplicate framework logs or obvious control flow.
- Prefer structured logs over free-form strings so events remain queryable by stable fields.
- Keep a stable `event` field and add contextual fields such as `provider`, `pokemonName`, `route`, `operation`, `outcome`, `statusCode`, and `errorType` only when they are relevant.
- Use `debug` for internal orchestration details such as cache hit or miss, incremental hydration, and translation-attempt decisions.
- Use `info` for bootstrap visibility and a very small number of important application lifecycle events.
- Use `warn` for throttling, temporary upstream degradation, and business fallbacks.
- Use `error` for unexpected failures or dependency errors that prevent the intended behavior from completing.
- Do not log full external payloads or other large blobs of data unless there is a very specific debugging need.
