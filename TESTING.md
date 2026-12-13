# Game Test Guidelines

## Scope

These tests provide the minimum in-game smoke coverage needed before releasing OOBTeleporter. A PASS means that the plugin's user-visible core behavior works on the current Paper runtime:

- A player outside the world border of their world is moved to that world's spawn, and the scan repeats.
- A player below the void limit (the world's minimum height minus 256) is moved to the spawn; players at or above it are not.
- Players inside the border and above the limit are left alone.
- The border and the spawn of the player's own world are used, and the player stays in that world.
- No ERROR or FATAL line appears in the server log during the test flow.

The Baseline Smoke Tests below are automated in [`e2e/`](e2e), one scenario file per plan item (`OP-000`, `BT-001` to `BT-004`). They run on a real Paper server with bot players: build the plugin with `./gradlew build`, then run `paper-e2e run` in `e2e/` (the version of `paper-e2e` is pinned in `e2e/e2e.config.json`; see its [README](https://github.com/okocraft/public-ops/tree/main/paper-e2e)), or start the `E2E` workflow before a release. Bots that are put out of bounds are spectators (no void, border or fall damage), and a bot that was shown a death fails the check, because a respawn at the world spawn would look like the plugin's move.

## Core Behaviors

### CB-001: Periodic scan

Description:
On enable, an asynchronous task runs every three seconds (first run after three seconds) and checks every online player. Nothing is event-driven, so a player is moved at most about one scan period after the condition starts.

Importance:
This is the only trigger of the plugin. If the task does not run or stops after the first run, no player is ever moved.

Related code:
- `src/main/java/net/okocraft/oobteleporter/OOBTeleporterPlugin.java`

### CB-002: Outside the world border

Description:
A player whose location is not inside the border of their current world is teleported to that world's spawn location. This holds whether the player moved out or the border changed around them.

Importance:
This is the plugin's documented purpose.

Related code:
- `src/main/java/net/okocraft/oobteleporter/OOBTeleporterPlugin.java`

### CB-003: Void depth

Description:
A player whose Y is below the world's minimum height minus 256 (-320 in the overworld) is teleported to the world's spawn location. A player exactly at that Y is not moved.

Importance:
It recovers players who fell out of the world.

Related code:
- `src/main/java/net/okocraft/oobteleporter/OOBTeleporterPlugin.java`

### CB-004: Players in bounds are untouched

Description:
A player inside the border and not below the depth limit is not moved.

Importance:
A scan that moves the wrong players would be worse than none.

Related code:
- `src/main/java/net/okocraft/oobteleporter/OOBTeleporterPlugin.java`

### CB-005: Per-world border and spawn

Description:
The border and the spawn used are those of the world the player is in. A player outside the border of the nether is moved to the nether's spawn and stays in the nether; the border of another world does not affect a player.

Importance:
Dimensions have their own borders and spawns; moving a player across worlds would be a different feature.

Related code:
- `src/main/java/net/okocraft/oobteleporter/OOBTeleporterPlugin.java`

### CB-006: Shutdown

Description:
`onDisable` cancels the scan task.

Importance:
A task that outlives the plugin would run stale code. Not automated (see Test Design Notes).

Related code:
- `src/main/java/net/okocraft/oobteleporter/OOBTeleporterPlugin.java`

## Platform Dependency Points

### DP-001: Paper async scheduler

Platform:
Paper

Usage:
`getAsyncScheduler().runAtFixedRate(...)` starts the scan; the returned `ScheduledTask` is cancelled on disable.

Affected behaviors:
- CB-001
- CB-006

Regression risks:
- The scan does not start or runs only once. (The period itself is not measured: any period within the bounded wait passes.)
- The task is not cancelled on disable.

Relevant APIs / concepts:
- `AsyncScheduler#runAtFixedRate`
- `ScheduledTask#cancel`

Related code:
- `src/main/java/net/okocraft/oobteleporter/OOBTeleporterPlugin.java`

### DP-002: World, border and location queries

Platform:
Paper | Bukkit API

Usage:
`Player#getWorld`, `Player#getLocation`, `WorldBorder#isInside`, `World#getMinHeight` and `World#getSpawnLocation` decide whether and where to move a player.

Affected behaviors:
- CB-002
- CB-003
- CB-004
- CB-005

Regression risks:
- Border membership, minimum height or spawn semantics change (for example the global world spawn of recent Minecraft versions).
- Reading these values from the scheduler thread stops working.

Relevant APIs / concepts:
- `WorldBorder#isInside`
- `World#getMinHeight`
- `World#getSpawnLocation`

Related code:
- `src/main/java/net/okocraft/oobteleporter/OOBTeleporterPlugin.java`

### DP-003: Asynchronous teleport

Platform:
Paper

Usage:
`Player#teleportAsync(Location)` moves the player to the spawn.

Affected behaviors:
- CB-002
- CB-003
- CB-005

Regression risks:
- The teleport fails or is not applied.
- The destination chunk is not loaded in time.

Relevant APIs / concepts:
- `Player#teleportAsync`

Related code:
- `src/main/java/net/okocraft/oobteleporter/OOBTeleporterPlugin.java`

### DP-004: Plugin metadata and loading

Platform:
Paper | Bukkit API

Usage:
`plugin.yml` declares the main class and `api-version` 1.19; there are no commands, permissions or configuration.

Affected behaviors:
- CB-001

Regression risks:
- The plugin fails to load or enable.

Relevant APIs / concepts:
- `plugin.yml`
- `JavaPlugin`

Related code:
- `src/main/resources/plugin.yml`

## Baseline Smoke Tests

### OP-000: OOBTeleporter enables and a player can join

Purpose:
Verify that the plugin enables on the current Paper runtime and that a player can join.

Pass criteria:
- A bot joins.
- The server log shows OOBTeleporter enabled once (the bot joining is a precondition: the harness fails the scenario when it cannot join).
- No error appears in the server log and the plugin is not disabled again.

Covers:
- DP-004

### BT-001: A player outside the world border is moved to the spawn

Purpose:
Verify the core behavior: the periodic scan moves players who are outside the border to the spawn, leaves a player inside alone, and keeps scanning.

Setup:
1. Log in A, B and C; A and C are spectators.
2. Spawn 8 -60 8, border centre 0 0 (the game stores 0.5 0.5), size 40.
3. A and C inside (2 -60 -2, -2 -60 2), B inside at 5 -60 5.

Operation:
1. Teleport A and C outside the border (40 -60 40 and -40 -60 -40); the console answers to the teleports are recorded.
2. Wait until A and C are at the spawn (bounded wait).
3. Watch for two scan periods and read B.
4. Teleport A outside again and wait until she is at the spawn again.

Pass criteria:
- A and C were inside before, both teleports were accepted, and both end at the spawn (8, -60, 8), a position that no teleport put them at.
- No bot was shown a death.
- B is still at 5.5 -60 5.5 after the window (control: A and C were moved in the same scans).
- A is moved a second time.

Covers:
- CB-001
- CB-002
- CB-004
- DP-001
- DP-002
- DP-003

### BT-002: A border shrunk around a standing player moves that player

Purpose:
Verify that a player who becomes out of bounds because the border changed (not because they moved) is moved too.

Setup:
1. Log in A and B (spectators); spawn 8 -60 8, border size 200.
2. A at 30 -60 30 and B at 3 -60 3; the bots settle.

Operation:
1. Run `worldborder set 40`.
2. Wait until A is at the spawn, then watch for two scan periods and read B.

Pass criteria:
- A stood at 30.5 -60 30.5 before the change, and ends at the spawn; she did not die.
- B is still at 3.5 -60 3.5 (control: A was moved in the same scans).

Covers:
- CB-002
- CB-004
- DP-002
- DP-003

### BT-003: The void depth limit

Purpose:
Verify that a player one block below minimum height minus 256 is moved, and that players one block above and exactly at the limit are not.

Setup:
1. Log in A, B and C, all spectators with maximum absorption (void damage ignores invulnerability, so the bots below -128 would otherwise die and respawn at the spawn); spawn 8 -60 8, default border.
2. Teleport B to Y -319, C to Y -320, then A to Y -321 (the limit is bracketed from both sides).

Operation:
1. Wait until A is at the spawn.
2. Watch for two scan periods and read B and C.

Pass criteria:
- A ends at the spawn and did not die.
- B and C are still where they were put and did not die (control: A was moved in the same scans).

Covers:
- CB-003
- CB-004
- DP-002
- DP-003

### BT-004: Only the player's own world counts

Purpose:
Verify that the border and spawn of the player's world are used and that the player stays in that world.

Setup:
1. Log in A and B (spectators); spawn 8 -60 8; nether border size 40 (`execute in minecraft:the_nether run worldborder set 40`), overworld border untouched.

Operation:
1. Teleport B to 100 -60 100 in the overworld, then A to 200 70 200 in the nether.
2. Wait until A is back in the nether, away from the overworld spawn x/z (the nether has its own spawn); watch for two scan periods and read B.

Pass criteria:
- A ends in the nether, back inside its 40-block border (|x|, |z| < 20), not at the overworld spawn's x/z, and did not die. The exact nether spawn is the platform's choice and is only recorded as evidence.
- B is still in the overworld at 100.5 -60 100.5 (control: A was moved in the same scans).

Covers:
- CB-005
- DP-002
- DP-003

## Held Cases (suspected bugs)

These are not automated, so they have no BT or OP id. A passing test would only conform to the current behavior.

### Off-thread reads of player and world state

The scan runs on Paper's async scheduler and calls `Player#getWorld`, `Player#getLocation`, `World#getWorldBorder`, `WorldBorder#isInside` and `World#getSpawnLocation` there (`OOBTeleporterPlugin.java:21-23`, `:30-39`). Region-owned entity and location state must not be read off the owning thread (OKOCRAFT Paper/Folia threading guideline); the reads should happen on the player's scheduler. It works in practice on Paper, so a bot cannot show it; the `server-errors` check of every scenario only shows that no exception occurred.

### Endless teleport when the spawn is itself out of bounds

`world.getSpawnLocation()` is not checked against the border or the depth limit (`OOBTeleporterPlugin.java:36-39`). When the spawn is outside the border (or below the limit), a player is teleported to it every three seconds. Whether the plugin should handle that is a specification question.

## Test Design Notes

- CB-006 (task cancelled on disable) cannot be observed from outside; `server-errors` at shutdown is weak evidence only.
- The scan period is not measured: waits are bounded and return as soon as the condition holds; "stays" checks watch two periods.
- Not automated, because they need other plugins or are platform behavior rather than a promise of this plugin: the inclusivity of the border edge, another plugin cancelling the teleport, the ignored `teleportAsync` result, dead players, vehicles, a player who logs out outside and rejoins (the same scan path as BT-001).
- `api-version: 1.19` in `plugin.yml` is lower than the Paper APIs the plugin uses (documentation/metadata note only).
- The class implements `Listener` but registers none, so there is no event behavior.

## Maintenance Rules

Update this file when:

- A Core Behavior is added, removed, or changed.
- The plugin's dependency on Minecraft or Paper changes.
- A new regression is found.
- A baseline test proves unstable or redundant.
