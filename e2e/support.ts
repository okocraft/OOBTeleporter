import type { E2eEnv } from "@okocraft/paper-e2e";

type PlayerPosition = NonNullable<Awaited<ReturnType<E2eEnv["position"]>>>;

/** The scan period of the plugin (CB-001): the first run is 3 s after enable, then every 3 s. */
const SCAN_PERIOD_MS = 3_000;

/**
 * How long a "must be moved" check waits: a scan period to reach the next run, plus the chunk load of
 * `teleportAsync`, plus a margin for a slow runner. It returns as soon as the move is seen.
 */
export const MOVE_TIMEOUT_MS = 15_000;

/** How long a "must stay" check watches: two scan periods, so at least one full scan sees the player. */
export const STAY_WINDOW_MS = 2 * SCAN_PERIOD_MS + 1_000;

/** The world spawn the scenarios set with `setworldspawn`: block coordinates, so the player ends exactly there. */
export const SPAWN = { x: 8, y: -60, z: 8 } as const;

/** Tolerance of a position comparison: well below the 0.5 that separates the spawn from a block-centred `tp` target. */
const TOLERANCE = 0.1;

/** The world spawn, border centre and a known state shared by every scenario. */
export async function prepareWorld(env: E2eEnv): Promise<void> {
  env.server.command(`minecraft:setworldspawn ${SPAWN.x} ${SPAWN.y} ${SPAWN.z}`);
  await env.setWorldBorder({ center: [0, 0] });
}

type Where = { world?: string; x: number; y: number; z: number };

export function isAt(p: PlayerPosition | null, to: Where): boolean {
  return (
    p !== null &&
    (to.world === undefined || p.world === to.world) &&
    Math.abs(p.x - to.x) < TOLERANCE &&
    Math.abs(p.y - to.y) < TOLERANCE &&
    Math.abs(p.z - to.z) < TOLERANCE
  );
}

export function isAtSpawn(p: PlayerPosition | null): boolean {
  return isAt(p, { world: "minecraft:overworld", ...SPAWN });
}
