# TDD Workflow

This document defines the TDD cycle used in this project.
It governs how tests and implementation are proposed, written, reviewed, and committed.

## Cycle

Each unit of work follows three phases in strict order.

### RED — Write the tests

1. The AI proposes what tests will be written: scope, cases, and intent. No test code yet.
2. The developer reviews the proposal and confirms or requests changes.
3. The AI writes the test code.
4. The AI stops. No implementation is written.
5. The developer reviews the test code and confirms.
6. The AI commits with type `test`.
7. The AI stops again after the `test` commit.
8. RED is closed only after the `test` commit has been created.

### GREEN — Write the implementation

1. The AI writes the minimal implementation needed to make the tests pass.
2. The AI stops.
3. The developer reviews the implementation and confirms.
4. The AI commits with type `feat` or `fix`.
5. GREEN is closed.

### REFACTOR — Clean up (if needed)

1. If tests or implementation can be meaningfully improved — better naming, reduced duplication, clearer structure — the AI proposes the changes.
2. The developer decides whether to apply them.
3. If applied and confirmed, the AI commits with type `refactor`.
4. If nothing needs changing, this phase is skipped without comment.

## Rules

- The AI never writes test code before the proposal is confirmed.
- The AI never writes implementation before RED is closed and committed.
- The AI never moves to GREEN before RED is closed.
- The RED-closing `test` commit is mandatory. It is never optional or skippable.
- If the developer has confirmed the RED tests but the `test` commit has not been created yet, the AI must stop and create that commit before doing anything in GREEN.
- After the developer confirms the RED tests, any further code change must be limited to creating or fixing the RED `test` commit until that commit exists.
- The AI never moves to REFACTOR before GREEN is closed.
- Each commit covers exactly one phase of one unit of work.
- If the developer rejects the proposal in RED, the AI revises the proposal and stops again.
- If the developer rejects test code in RED, the AI revises the tests and stops again. No implementation is written.
- If the developer rejects implementation in GREEN, the AI revises and stops again. No new tests are written unless a gap is found.
- In RED, tests should fail because the expected behavior is not implemented yet, not because of avoidable compilation errors.
- In RED, parameter validation for public contracts must be considered explicitly as part of the proposed test cases.
- If validation rules are already clear from the brief, existing decisions, or prior discussion, RED tests must include them.
- If validation rules are unclear or have non-obvious tradeoffs, the AI must stop and ask the developer how the parameters should be validated before writing the tests.
- In RED, minimal contract scaffolding is allowed when needed to keep tests compilable.
- Allowed RED scaffolding includes signatures, enums, interfaces, error types, and explicit placeholders such as `throw new Error('Not implemented yet')`.
- RED scaffolding must not contain business behavior; it exists only to keep the failure focused on logic rather than compilation.

## Unit of work

A unit of work is one cohesive piece of behavior: a service method, a controller endpoint, a cache operation, a rate limit check. Small enough that RED and GREEN each produce a single focused commit.
