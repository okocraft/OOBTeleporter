import { scenario } from "@okocraft/paper-e2e";
import {
  centre,
  died,
  isAt,
  isAtSpawn,
  MOVE_TIMEOUT_MS,
  prepareWorld,
  spectate,
  STAY_WINDOW_MS,
} from "./support.ts";

const ALICE_AT = { x: 30, y: -60, z: 30 } as const;
const BOB_AT = { x: 3, y: -60, z: 3 } as const;

export default scenario({
  id: "BT-002",
  title: "A border shrunk around a standing player moves that player",
  bots: ["Alice", "Bob"],
  async run(env, t) {
    const [alice, bob] = [env.bot("Alice"), env.bot("Bob")];
    prepareWorld(env);
    env.server.command("worldborder set 200");
    spectate(env, "Alice", "Bob");
    await env.teleport("Alice", ALICE_AT.x, ALICE_AT.y, ALICE_AT.z);
    await env.teleport("Bob", BOB_AT.x, BOB_AT.y, BOB_AT.z);

    await t.step("the border is set to 40 blocks while both stand still", async () => {
      await env.settle();
      const before = [await env.position("Alice"), await env.position("Bob")];
      env.server.command("worldborder set 40");
      const moved = await env.waitUntil(
        async () => isAtSpawn(await env.position("Alice")),
        MOVE_TIMEOUT_MS,
      );
      t.check({
        key: "moved",
        title: "Alice, now outside the border, ends at the world spawn, alive",
        observed: {
          beforeShrink: before,
          alice: await env.position("Alice"),
          aliceDied: died(alice),
        },
        expect: {
          "Alice stood inside the old border": isAt(before[0] ?? null, {
            world: "minecraft:overworld",
            ...centre(ALICE_AT.x, ALICE_AT.y, ALICE_AT.z),
          }),
          "Alice is at the spawn": moved,
          "she did not die": !died(alice),
        },
      });
    });

    await t.step("Bob is still inside the shrunk border", async () => {
      await t.checkAbsent({
        key: "inside-untouched",
        title: "Bob, who stays inside the new border, is not moved",
        control: "moved",
        window: {
          ms: STAY_WINDOW_MS,
          reason: "two scan periods: at least one full scan runs after Alice's move",
        },
        observe: async () => ({ bob: await env.position("Bob"), bobDied: died(bob) }),
        expect: ({ bob: p, bobDied }) => ({
          "Bob is still where he was put": isAt(p, {
            world: "minecraft:overworld",
            ...centre(BOB_AT.x, BOB_AT.y, BOB_AT.z),
          }),
          "Bob did not die and respawn": !bobDied,
        }),
      });
    });
  },
});
