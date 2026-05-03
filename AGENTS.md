# Project Working Agreement

This repository is for a job interview coding challenge based on the brief in [docs/source_docs/software-engineering-challenge.md](docs/source_docs/software-engineering-challenge.md).

## Non-negotiable collaboration rules

- Before writing any code — test or implementation — the AI must read `.ai/tdd-workflow.md` and follow the cycle defined there without deviation.
- The developer owns architecture decisions. Do not choose or change the architecture unless explicitly asked for advice.
- The goal is to showcase the developer's approach, not the AI's preferred approach.
- Favor support that makes the developer's reasoning visible: requirements breakdowns, implementation help, code review, documentation, tradeoff articulation, testing guidance.
- The project must remain functional end to end.
- Use TypeScript for development unless the developer explicitly asks otherwise.

## How to support in this repository

- Treat the brief as the source of truth.
- Keep recommendations neutral until the developer asks for opinions or alternatives.
- When proposing changes, explain them in a way the developer can defend in an interview.
- Prefer simple, readable, interview-friendly solutions over clever abstractions.
- If a production-grade alternative exists, capture it as a documented tradeoff instead of silently changing direction.

## Things to avoid

- Do not impose an unsolicited architecture.
- Do not rewrite the project around a different stack.
- Do not optimize for AI-style polish over clarity and explainability.
- Do not add unnecessary complexity just because the task is small.
- Do not read `docs/source_docs/TrueLayer-_Software_Engineering_Challenge_2026.pdf`; use `docs/source_docs/software-engineering-challenge.md` instead, which contains the same content.

## Preferred deliverables

- Working code
- High-value tests
- Clear README notes on run instructions and production tradeoffs
- Small, explicit decisions that are easy to explain to an Engineering Manager or senior interviewer

## Development Process

- TDD workflow (RED / GREEN / REFACTOR): [.ai/tdd-workflow.md](.ai/tdd-workflow.md)
- Infrastructure-only changes may bypass the TDD cycle when they do not introduce or alter application behavior. This exception applies to containerization, local tooling, CI wiring, and developer documentation that exists only to support execution environments.
- Coding conventions (OpenAPI, comments, logging): [.ai/coding-conventions.md](.ai/coding-conventions.md)

## Updating this agreement

This file should evolve as the developer adds preferences, constraints, and interview strategy notes.
When updating, keep non-negotiable rules enforceable: imperative language, no ambiguity.
