# Pokemon Challenge

Working repository for the coding challenge described in [docs/source_docs/software-engineering-challenge.md](docs/source_docs/software-engineering-challenge.md).

The repository now contains a fully implemented POC of the required REST API,
along with the supporting design notes and implementation decisions kept to
make the reasoning path explicit.

## Challenge Context

The challenge is being approached with a scope and communication style consistent with a `Senior Software Engineer` / `Tech Team Lead` role.

The goal is not only to satisfy the minimum functional requirements, but also to make the following visible:

- clarity of implementation decisions
- conscious scope management
- tradeoffs between a POC and possible production-grade evolutions
- attention to testing, observability, and third-party provider integration

## Repository Documentation

- [AGENTS.md](AGENTS.md): project working agreement and collaboration guidelines
- [docs/source_docs/software-engineering-challenge.md](docs/source_docs/software-engineering-challenge.md): challenge brief, treated as the source of truth
- [docs/brainstorming/README.md](docs/brainstorming/README.md): explains the purpose of the exploratory documents and why they are kept as project history
- [docs/brainstorming/ipotesi-architettura.md](docs/brainstorming/ipotesi-architettura.md): architectural hypotheses, exploratory ideas, and evaluated directions
- [docs/brainstorming/considerazioni.md](docs/brainstorming/considerazioni.md): notes, tradeoffs, and analysis checkpoints
- [docs/final-implementation-decisions.md](docs/final-implementation-decisions.md): implementation decisions currently adopted for the POC
- [docs/data](docs/data): fixtures and sample payloads used to inspect external providers

## Runtime Setup

The application is implemented as a `NestJS` REST API and can be run locally or
through Docker.

### Local Run

Requirements:

- `Node.js 24`
- `npm`

Commands:

```bash
npm install
npm run build
npm run start:dev
```

In this repository, local development currently defaults to port `5001` because
port `5000` is already occupied in the developer environment. The application
still reads configuration from `.env`, so `PORT` can be changed when needed.

### Docker Run

The repository provides a small shell wrapper so Docker remains the only required runtime tool on hosts without `Node.js`.

Build the image:

```bash
./docker.sh build
```

Run the container:

```bash
./docker.sh run
```

If Docker reports that port `5000` is already in use on your machine, keep the container port unchanged and only switch the host port. For example:

```bash
HOST_PORT=8090 ./docker.sh run
```

This means the application still listens on port `5000` inside the container, but it is exposed on `http://localhost:8090` on your machine.

### Docker Test Execution

If the host environment does not have `Node.js`, the test suite can be executed entirely through Docker containers.

Run unit tests:

```bash
./docker.sh test-unit
```

Run end-to-end tests:

```bash
./docker.sh test-e2e
```

Run the full suite:

```bash
./docker.sh test
```

Run the full suite with coverage:

```bash
./docker.sh coverage
```

Each command builds the shared test image if needed, then starts a temporary `--rm` container that runs the requested Jest suite and streams the test output directly to the terminal.

### Environment Variables

The current setup uses:

- `PORT`: HTTP port exposed by the Nest application
- `NODE_ENV`: runtime environment label
- ENABLE_TEST_LOGS: Set to false to skip NestJS logs visible during tests
- 
Use `.env.example` as the template for local configuration.

## Production Considerations

The implementation is intentionally scoped as a proof of concept. The main things that would change for a production deployment:

- **Distributed cache** — the in-memory cache works for a single instance but would need to be replaced with Redis or equivalent when running multiple replicas, to avoid inconsistent state across nodes.
- **Externalized configuration** — cache TTL, outbound rate-limit windows, and port are currently wired directly in code. In production these should be injected through environment-specific configuration.
- **Outbound rate-limit persistence** — the rolling window tracking outbound calls to PokéAPI and FunTranslations lives in process memory. Across restarts or multiple instances this resets, which risks exceeding provider limits or being inconsistent. A centralized store would be needed.
- **Authentication and tiered access** — the API is currently unauthenticated. In production, identifying callers would unlock per-client rate limiting tied to a subscription tier (free, basic, premium), making inbound limits meaningful rather than arbitrary and allowing upstream budget to be allocated proportionally.
- **Inbound rate limiting** — the API currently has no limits on callers. Without authentication, any global inbound limit is necessarily arbitrary. Per-client limits become precise and enforceable once callers are identified.
- **Structured log shipping** — logs are emitted through the NestJS logger in a structured format but written to stdout only. Production deployments would route them to a log aggregation system and add alerting on persistent upstream errors or anomalous degradation patterns.

Full tradeoff documentation is in [docs/final-implementation-decisions.md](docs/final-implementation-decisions.md).
