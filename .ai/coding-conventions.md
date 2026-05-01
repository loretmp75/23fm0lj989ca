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
- Do not write comments that restate the code.
- Prefer clear naming and small functions over explanatory comments.

## Logging

- Add logs only when they are useful for startup visibility, debugging, or operational diagnosis.
- Keep logs intentional and low-noise.
- Do not add logs that duplicate framework logs or obvious control flow.
