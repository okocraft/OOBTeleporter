import { blockCentre, scenario } from "@okocraft/paper-e2e";
import {
  MOVE_TIMEOUT_MS,
  STAY_WINDOW_MS,
  SPAWN,
  isAt,
  isAtSpawn,
  prepareWorld,
} from "./support.ts";

/** The text of the plugin's warning about a spawn that is out of bounds (CB-007). */
const WARNING = "is outside its world border or below the depth limit";

/** A spawn outside the 40-block border: the plugin must not send players there. */
const BAD_SPAWN = { x: 100, y: -60, z: 100 } as const;
const OUTSIDE_A = { x: 40, y: -60, z: 40 } as const;
const OUTSIDE_B = { x: -40, y: -60, z: -40 } as const;

export default scenario({
  id: "BT-005",
  title: "A spawn outside the border is not a teleport target, and is reported once per world",
  bots: ["Alice", "Bob"],
  async run(env, t) {
    const [alice, bob] = [env.bot("Alice"), env.bot("Bob")];
    const warnings = (mark: number) => env.server.since(mark).filter((l) => l.includes(WARNING));
    await prepareWorld(env);
    await env.setWorldBorder({ size: 40 });
    env.spectate("Alice", "Bob");
    await env.teleport("Alice", 2, -60, -2);
    await env.teleport("Bob", -2, -60, 2);

    await t.step("with a valid spawn Alice is moved (control)", async () => {
      const mark = env.server.mark();
      await env.teleport("Alice", OUTSIDE_A.x, OUTSIDE_A.y, OUTSIDE_A.z);
      const moved = await env.waitUntil(
        async () => isAtSpawn(await env.position("Alice")),
        MOVE_TIMEOUT_MS,
      );
      t.check({
        key: "moved",
        title: "With a valid spawn, Alice outside the border ends at the spawn, with no warning",
        observed: {
          teleports: env.teleportAnswers("Alice"),
          alice: await env.position("Alice"),
          warnings: warnings(mark),
          aliceDied: alice.died,
        },
        expect: {
          "Alice was put outside": env.teleportAnswers("Alice").length >= 2,
          "Alice is at the spawn": moved,
          "nothing was reported": warnings(mark).length === 0,
          "she did not die": !alice.died,
        },
      });
    });

    await t.step("the spawn moves outside the border and both bots are put outside", async () => {
      const mark = env.server.mark();
      env.server.command(`minecraft:setworldspawn ${BAD_SPAWN.x} ${BAD_SPAWN.y} ${BAD_SPAWN.z}`);
      await env.teleport("Alice", OUTSIDE_A.x, OUTSIDE_A.y, OUTSIDE_A.z);
      await env.teleport("Bob", OUTSIDE_B.x, OUTSIDE_B.y, OUTSIDE_B.z);
      await t.checkAbsent({
        key: "no-loop",
        title: "Alice and Bob are not teleported to a spawn that is outside the border",
        control: "moved",
        window: {
          ms: STAY_WINDOW_MS,
          reason: "two scan periods: at least one full scan of both players runs in the window",
        },
        observe: async () => ({
          alice: await env.position("Alice"),
          bob: await env.position("Bob"),
          deaths: [alice.died, bob.died],
        }),
        expect: ({ alice: a, bob: b, deaths }) => ({
          "Alice is still where she was put": isAt(a, {
            world: "minecraft:overworld",
            ...blockCentre(OUTSIDE_A.x, OUTSIDE_A.y, OUTSIDE_A.z),
          }),
          "Bob is still where he was put": isAt(b, {
            world: "minecraft:overworld",
            ...blockCentre(OUTSIDE_B.x, OUTSIDE_B.y, OUTSIDE_B.z),
          }),
          "nobody died": !deaths.some(Boolean),
        }),
      });
      t.check({
        key: "warned-once",
        title: "The world is reported once, however many scans and players saw it",
        observed: { warnings: warnings(mark) },
        expect: {
          "exactly one warning was logged": warnings(mark).length === 1,
          "it names the overworld ('world')": warnings(mark).every((l) =>
            l.includes("world 'world'"),
          ),
        },
      });
    });

    await t.step("the spawn becomes valid again while nobody is outside", async () => {
      env.server.command(`minecraft:setworldspawn ${SPAWN.x} ${SPAWN.y} ${SPAWN.z}`);
      await env.teleport("Alice", 2, -60, -2);
      await env.teleport("Bob", -2, -60, 2);
      await t.pause(
        STAY_WINDOW_MS,
        "two scan periods: a scan that sees the valid spawn runs before the next step",
      );
    });

    await t.step("the spawn is invalid again", async () => {
      const mark = env.server.mark();
      env.server.command(`minecraft:setworldspawn ${BAD_SPAWN.x} ${BAD_SPAWN.y} ${BAD_SPAWN.z}`);
      await env.teleport("Alice", OUTSIDE_A.x, OUTSIDE_A.y, OUTSIDE_A.z);
      const warned = await env.waitUntil(() => warnings(mark).length > 0, MOVE_TIMEOUT_MS);
      t.check({
        key: "warned-again",
        title:
          "After a valid spawn was seen in between (nobody outside), the world is reported again",
        observed: { warnings: warnings(mark), alice: await env.position("Alice") },
        expect: {
          "a new warning was logged": warned,
          "Alice was not moved": isAt(await env.position("Alice"), {
            world: "minecraft:overworld",
            ...blockCentre(OUTSIDE_A.x, OUTSIDE_A.y, OUTSIDE_A.z),
          }),
        },
      });
    });
  },
});
