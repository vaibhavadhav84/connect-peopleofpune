# People of Pune

People of Pune is an independent browser-based community and professional networking project. Its first planned neighbourhood is Hinjewadi, where members will be able to walk from a fictional office-campus gate to a tea stall, meet one another and exchange connection requests.

**Project status · 7 December 2026.** Phase 01 provides a Next.js home page, NestJS health endpoints and a private PostgreSQL service for local development. The [tracker](docs/IMPLEMENTATION_TRACKER.md) records verification and the next review gate.

## Run locally

With nvm available, run these commands from the repository root.

```sh
nvm install
nvm use
npm install --global pnpm@12.26.0
pnpm install --frozen-lockfile
pnpm dev
```

Open the home page at `http://127.0.0.1:3000`. Liveness at `http://127.0.0.1:3001/health/live` returns `{"status":"ok"}`. Readiness at `/health/ready` returns 200 while serving and 503 while draining. The API accepts `API_HOST`, `API_PORT` and `LOG_LEVEL` from the process environment. Its Phase 01 probes require only the API process. Next development mode reloads page edits. Restart the dev command after changing API or shared contract code.

Run the same native checks as CI from the repository root.

```sh
pnpm lint
pnpm typecheck
pnpm test:contracts
pnpm build
pnpm smoke
```

## Run with Docker

Use Docker Engine with the Compose plugin. For a persistent local database, copy `.env.example` to a new `.env` file and set `POSTGRES_PASSWORD` to a locally generated password. Keep it for subsequent starts of the same volume. Compose binds web and API ports to loopback. PostgreSQL is reachable only on the Compose network.

```sh
docker compose up --build --wait
docker compose ps
docker compose down
```

To test all three containers against an empty database, run `sh scripts/smoke-compose.sh`. It uses its own project name, temporary password and volume, checks both health endpoints and the page, counts product tables, and removes that project's resources on exit.

## Read the design

| Question | Documents |
| --- | --- |
| Who is the MVP for, and when is it ready? | [Product](docs/requirements/PRODUCT_REQUIREMENTS.md) · [Functional requirements](docs/requirements/FUNCTIONAL_REQUIREMENTS.md) · [Quality targets](docs/requirements/NON_FUNCTIONAL_REQUIREMENTS.md) |
| Where do responsibilities live? | [System design, decisions and version evidence](docs/architecture/SYSTEM_ARCHITECTURE.md) · [Monorepo layout](docs/architecture/FOLDER_ARCHITECTURE.md) |
| How do walking, multiplayer and privacy work? | [Game engine](docs/architecture/GAME_ENGINE_ARCHITECTURE.md) · [Realtime](docs/architecture/REALTIME_ARCHITECTURE.md) · [Security](docs/architecture/SECURITY_ARCHITECTURE.md) |
| What do clients and services exchange? | [Data model and ER diagram](docs/database/DATABASE_SCHEMA.md) · [HTTP API](docs/api/API_SPECIFICATION.md) · [Socket.IO events](docs/api/WEBSOCKET_CONTRACTS.md) |
| How will we prove and ship it? | [Testing](docs/TESTING_STRATEGY.md) · [Deployment](docs/DEPLOYMENT_STRATEGY.md) · [Roadmap](docs/DEVELOPMENT_ROADMAP.md) · [Phase tracker and risks](docs/IMPLEMENTATION_TRACKER.md) |
| How should contributors work here? | [Repository guidance](CLAUDE.md) |

## Architecture in brief

The MVP design places the world and accessible directory in Next.js. One long-running NestJS process will own HTTP, Socket.IO and the live simulation. Supabase Auth will issue identities. PostgreSQL will store profiles, relationships, messages and moderation records. Room positions will reset on a server restart while confirmed messages persist.

## Reference and ownership

The Bengaluru site and the People of City organisation describe exploration as a way to meet people. Pune uses that product idea with its own setting, code, artwork and interaction design. The upstream repository URL returned “Not Found” from the public GitHub API during this review. Its internals and asset permissions remain unverified. Each Pune asset needs its own provenance record before inclusion. [People of Bengaluru](https://peopleofbengaluru.com/) · [People of City](https://github.com/peopleofcity) · [Reference repository](https://github.com/peopleofcity/peopleofcity)
