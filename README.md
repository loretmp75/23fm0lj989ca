# Pokemon Challenge

Working repository for the coding challenge described in [docs/source_docs/software-engineering-challenge.md](docs/source_docs/software-engineering-challenge.md).

At this stage the repository mainly collects the brief, design notes, and implementation decisions so the reasoning path is explicit before the codebase is fully implemented.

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

## Note

## Minimal Runtime Setup

The repository now includes a minimal `NestJS` application bootstrap so the project can be started and containerized while the Pokemon-specific features are implemented incrementally.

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

The application listens on port `5000` by default and reads configuration from `.env`.

### Docker Run

Build the image:

```bash
docker build -t pokemon-challenge .
```

Run the container:

```bash
docker run --env-file .env --rm -p 5000:5000 pokemon-challenge
```

If Docker reports that port `5000` is already in use on your machine, keep the container port unchanged and only switch the host port. For example:

```bash
docker run --env-file .env --rm -p 8090:5000 pokemon-challenge
```

This means the application still listens on port `5000` inside the container, but it is exposed on `http://localhost:8090` on your machine.

### Environment Variables

The minimal setup currently uses:

- `PORT`: HTTP port exposed by the Nest application
- `NODE_ENV`: runtime environment label

Use `.env.example` as the template for local configuration.
