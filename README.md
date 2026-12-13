# People of Pune

People of Pune is an independent browser-based community and professional networking project. Its first planned neighbourhood is Hinjewadi, where members will be able to walk from a fictional office-campus gate to a tea stall, meet one another and exchange connection requests.

**Project status · 13 December 2026.** Phase 07 pilot qualification is in progress. Members can explore Hinjewadi together, discover people, manage connections, exchange private messages, block and report. Public invitations are on hold pending staging, device and operations checks. See the [pilot decision and measurements](docs/verification/PHASE_07_PILOT_READINESS.md).

## Run locally

With nvm available, run these commands from the repository root.

```sh
nvm install
nvm use
npm install --global pnpm@12.26.0
pnpm install --frozen-lockfile
pnpm dev
```

Open the home page at `http://127.0.0.1:3000`. Liveness at `http://127.0.0.1:3001/health/live` returns `{"status":"ok"}`. Readiness at `/health/ready` returns 200 while serving and 503 while draining. The API accepts `API_HOST`, `API_PORT` and `LOG_LEVEL` from the process environment. Readiness checks the profile table whenever a database is configured. Next development mode reloads page edits. Restart the dev command after changing API or shared contract code.

Run the same native checks as CI from the repository root.

```sh
pnpm lint
pnpm typecheck
pnpm test:contracts
pnpm build
pnpm smoke
```

## Run with Docker

Use Docker Engine with the Compose plugin. For a persistent local database, copy `.env.example` to a new `.env` file and set `POSTGRES_PASSWORD` and `POSTGRES_APP_PASSWORD` to independently generated passwords. Keep it for subsequent starts of the same volume. Compose binds web and API ports to loopback. PostgreSQL is reachable only on the Compose network.

```sh
docker compose up --build --wait
docker compose ps
docker compose down
```

To test the container stack against an empty database, run `sh scripts/smoke-compose.sh`. It provisions an isolated volume, upgrades the empty Phase 01 database, replays migrations, checks runtime grants, and verifies the protected API and avatar delivery.

## Walk through Hinjewadi

Open `/` for a rooftop tour and a public solo walk. The surrounding buildings, streets and green spaces use a reviewed [Hinjawadi Phase 1 map snapshot](assets/hinjewadi/map/README.md). The mini-map follows the avatar through the three landmarks. Open `/hinjewadi` for the illustrated guide and member multiplayer. Members with completed profiles can enter the 3D walk using WASD, arrows or the touch pad. Drag to look around. Face a walker within three metres and press **E** or tap **View profile**. The public solo walk includes three fictional preview residents. In multiplayer, avatars represent members currently in the room. The guide and account link stay available after graphics failure. Run `pnpm test:world` for the model and collision checks and `pnpm test:walk` after building for the browser journey using the local identity-test prerequisites below.

## Enable member accounts

Set `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` in the Compose environment. Use a dedicated project with email authentication enabled, asymmetric ES256 or RS256 signing keys, email confirmation enabled, and an email OTP template containing `{{ .Token }}`. Configure delivery and the approved site URL in Supabase. For Google login, enable the Google provider in Supabase, register the Supabase Auth callback URI in Google Cloud, and allow the exact web return URL (for example, `http://127.0.0.1:3002/account/callback`) in the Supabase redirect allowlist. The login panel uses the same tab for the PKCE return and email code flow. The browser uses tab-scoped storage. The API verifies the JWT and checks confirmed email against the provider. Keep the `pune` schema outside Supabase's exposed schemas.

Compose applies the Prisma migration with the database owner and provisions a restricted application login before starting the API. For native development, export the same Supabase variables to both apps, use an owner `DIRECT_DATABASE_URL` ending in `?schema=pune` for `pnpm --filter @people-of-pune/api db:migrate`, then run `psql -X -v ON_ERROR_STOP=1 -f infra/runtime-access.sql` against that database as the owner with `POSTGRES_APP_PASSWORD` set. Start the API with a `DATABASE_URL` for `pune_runtime`, and keep the owner credentials out of the serving environment. The web proxy uses `API_ORIGIN` (default `http://127.0.0.1:3001`).

After building, run `pnpm test:identity` with PostgreSQL tools available through `pg_config` or `PG_BIN`, and Chromium installed via `pnpm exec playwright install chromium` or selected with `CHROMIUM_EXECUTABLE_PATH`. The suite creates and removes its own database, signs test tokens locally and exercises the real browser SDK without sending email. Hosted OTP delivery is a separate staging check.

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

## Live multiplayer

Two members with completed profiles can enter Hinjewadi in separate browser sessions and meet at the tea stall. The API owns one 24-member room. A second controller for the same member takes over the existing slot.

Native development and Compose use the API on loopback port 3001 by default. For a hosted single-origin deployment, forward WebSocket upgrades on `/socket.io/` to the same API process as REST. For separate public origins, set `PUBLIC_REALTIME_ORIGIN` in the web runtime to the HTTPS API origin. After building, run `pnpm test:room` for transport and capacity checks and `pnpm test:walk` for the two-browser journey. Both use the local identity-test prerequisites above.
