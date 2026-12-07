# Folder architecture

At Phase 00 the repository contains the root guidance and the documents under `docs/`. The tree below is the intended layout as slices land. A directory is created with its first consumer.

```text
connect-peopleofpune/
  apps/
    web/src/
      app/                       Next.js routes, layouts and feature composition
      features/
        identity/ profiles/ discovery/ relationships/ inbox/ safety/
        world/                   canvas, input, camera, prediction, asset loading
      components/                shared accessible controls with multiple consumers
    api/
      src/
        main.ts                  configuration and transport bootstrap
        modules/
          identity/ profiles/ relationships/ messaging/ safety/ world/
        platform/                JWT verification, Prisma lifecycle, logging
        realtime/                Socket.IO ingress and authorised event delivery
      prisma/                    schema, reviewed SQL migrations and dev fixtures
  packages/
    contracts/                   HTTP specification, socket schemas and DTOs
    world-data/                  immutable manifest, collider data, movement constants
    tsconfig/                    shared strict compiler defaults and target overrides
  assets/hinjewadi/              Blender sources, export recipes and licence ledger
  infra/                         Compose and container definitions
  .github/workflows/             CI and release workflows
  docs/                          requirements, architecture, contracts and delivery
  pnpm-workspace.yaml
  pnpm-lock.yaml
  turbo.json
  package.json
```

In the web app, a route composes a feature screen. A feature owns its queries, forms and state. Frame data lives in the renderer's mutable simulation buffers. Avoid a global per-frame Zustand update. Keep private HTTP query results separate per signed-in subject.

In the API, a feature owns its Nest module, use cases and data access. A messaging HTTP controller validates its contract and calls the messaging service. The service obtains the relationship policy inside the write transaction and writes the message. The gateway can signal the result through the feature's public interface. Other modules never reach into the messaging repository. Use Nest dependency injection at these boundaries, and add a separate repository interface only for an actual second adapter or test seam.

## Dependency direction

```mermaid
flowchart TD
    Web["apps/web features"] --> C["packages/contracts"]
    API["apps/api modules"] --> C
    Web --> W["packages/world-data"]
    API --> W
    Gateway["API transport adapters"] --> API
    API --> P["API platform adapters"]
```

Packages expose deliberate entry points through package exports. Contracts contain wire schemas and examples. World data contains versioned values consumable by browser and server. Neither package imports an app, ORM, Nest module or rendering framework. Avoid a general-purpose shared services package. Check forbidden imports and server-only leaks in the foundation CI.

Keep feature tests near their module. Cross-app journey tests and performance fixtures appear with the first end-to-end slice. The API owns schema migrations. Exported, content-addressed world assets go to the static origin. The repository records source, provenance and the manifest mapping each export to its digest.
