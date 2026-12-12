import type { E2eEnv, TestBot } from "@okocraft/paper-e2e";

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
export function prepareWorld(env: E2eEnv): void {
  env.server.command(`setworldspawn ${SPAWN.x} ${SPAWN.y} ${SPAWN.z}`);
  env.server.command("worldborder center 0 0");
}

/** Spectators fly and take neither void, border nor fall damage, so a bot stays where it was put. */
export function spectate(env: E2eEnv, ...names: string[]): void {
  for (const name of names) {
    env.server.command(`gamemode spectator ${name}`);
  }
}

/**
 * Void damage ignores invulnerability and gamemodes (spectators die below -128 too), so a bot that
 * must survive a few scans there gets the largest absorption the game allows (1024 health).
 */
export function absorb(env: E2eEnv, ...names: string[]): void {
  for (const name of names) {
    env.server.command(`effect give ${name} minecraft:absorption 1000 255 true`);
  }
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

/** The block centre that `env.teleport(name, x, y, z)` puts a player at. */
export function centre(x: number, y: number, z: number): Where {
  return { x: x + 0.5, y, z: z + 0.5 };
}

/** Whether the bot was shown a death (a death would respawn it at the spawn and fake a move). */
export function died(bot: TestBot): boolean {
  return (
    bot.packets.some((packet) => /death|combat_kill/.test(packet.name)) ||
    bot.messages.some((message) => message.translate?.startsWith("death.") === true)
  );
}

/** The server's answers to the teleports of a player: the evidence of where the scenario put it. */
export function teleportAnswers(env: E2eEnv, name: string): string[] {
  return env.server.lines.filter((line) => line.includes(`Teleported ${name} to `));
}
