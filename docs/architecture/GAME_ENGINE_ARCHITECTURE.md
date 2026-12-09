# Game engine architecture

Hinjewadi is a walkable block with a campus gate, tea stall and transit stop linked by a continuous pavement. Members spawn on a clear pad. A readable nameplate or the accessible directory opens the same HTML profile card. The scene has no simulation responsibility outside its route.

```mermaid
flowchart LR
    Blender["Blender source in metres"] --> Export["GLB plus collider and spawn manifest"]
    Export --> Render["Three.js via R3F and Drei"]
    Export --> Client["Client Rapier prediction"]
    Export --> Server["Server Rapier character controller"]
    Input["Keyboard or touch input"] --> Client
    Input -->|Sequenced intent| Server
    Server -->|Snapshot and last input sequence| Client
    Client --> Render
    Render --> View["Follow camera and HTML overlays"]
```

## Coordinates and simulation

Use metres, a right-handed Y-up frame, forward along negative Z at yaw zero and yaw in radians. World data includes a revision hash, bounds, metres per unit, spawn pose, fixed collision shapes, capsule dimensions, speed and step parameters. Validate the spawn and a complete landmark route offline against the shipping collider set. Represent static steps and kerbs with simple ramps and boxes where possible.

Input adapters build the same normalised horizontal wish vector in world X/Z and facing yaw from WASD/arrows or a touch stick. Drag or keyboard camera controls adjust orbit and pitch. The camera sphere-casts against scenery and shortens its boom behind obstructions. Suspend input on modal focus, pointer cancellation, lost focus and backgrounding. A short server input lease stops a character whose last input was lost.

The authoritative room advances fixed 50 ms steps, at most one step of movement per tick per character. The client predicts the local capsule with the same controller and collider data, smooths render frames, and reconciles against the last server pose and acknowledged sequence. Keep a bounded input history. On excess divergence or a long pause snap to the last known valid pose and clear the queue. Remote avatars interpolate between snapshots with an initial 100 ms buffer. On a gap hold the last valid pose and recover with the next full snapshot. Remote players are visual peers with no mutual rigid-body impulses.

## Loading and rendering

1. Mount the HTML shell, fetch the signed-in member's choices and the world descriptor. Show transfer progress, an explicit enter action and a directory link.
2. Load the client-only canvas and Rapier WASM, critical pavement, colliders and the minimal preset avatar. Check the world revision before joining. Optional decorations and higher detail stream after spawn.
3. Instance repeated props and share materials. Bake static lighting where practical. Start mobile with capped pixel ratio, compressed textures, limited shadows and distance-based detail. An edited preset changes mesh/material IDs from the allowlist.
4. Stop rendering on hidden tabs. On route exit, leave the room, remove listeners, release owned geometries, textures, physics world and animation handles. On context loss, show the social UI and offer a clean re-entry.

## Asset acceptance

Author original geometry and fictional signage. Export glTF 2.0 assets as GLB with baked transforms and consistent scale. Ship the collision manifest alongside its matching visual revision. Avoid external texture URLs and embedded executable content. Check finite transforms, mesh bounds, reachable spawn, texture dimensions, animation clips, material count and compressed bytes before publishing.

Each manifest entry links a digest to the source file, creator, source URL where applicable, licence text/version, modifications and required attribution. Include distribution and derivative rights for meshes, fonts, textures and animations. Bundle required credits in an accessible credits view. Missing proof holds that asset out of the build.

The acceptance run covers the three-landmark route on both input modes, stopping at walls, camera clipping, resume from background, and a fallback journey with WebGL disabled. Measure the cold-entry and frame budgets on the [reference devices](../requirements/NON_FUNCTIONAL_REQUIREMENTS.md). [glTF format](https://www.khronos.org/gltf/)

## Phase 03 implementation

The local walk reads the same GLB digest and box collider manifest that the headless route tests use. The shared world-data package owns the 50 ms Rapier step, normalized movement and camera sphere cast. React Three Fiber renders interpolated poses. Drei loads the self-contained model after the member selects Enter and the API confirms onboarding. The HTML landmark guide uses the Blender overview independently of WebGL. Live peers and directory search remain assigned to Phases 04 and 05.
