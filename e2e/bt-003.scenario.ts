import { scenario } from "@okocraft/paper-e2e";
import {
  absorb,
  centre,
  died,
  isAt,
  isAtSpawn,
  MOVE_TIMEOUT_MS,
  prepareWorld,
  spectate,
  teleportAnswers,
  STAY_WINDOW_MS,
} from "./support.ts";

/** minHeight (-64) - 256 of the flat overworld (CB-003): below it a player is moved. */
const DEPTH_LIMIT = -320;
const DEEP = { x: 0, y: DEPTH_LIMIT - 1, z: 0 } as const;
const ABOVE = { x: 3, y: DEPTH_LIMIT + 1, z: 3 } as const;
const EXACT = { x: -3, y: DEPTH_LIMIT, z: -3 } as const;

export default scenario({
  id: "BT-003",
  title: "A player below the void limit is moved to the spawn, one at or above it is not",
  bots: ["Alice", "Bob", "Carol"],
  async run(env, t) {
    const [alice, bob, carol] = [env.bot("Alice"), env.bot("Bob"), env.bot("Carol")];
    prepareWorld(env);
    spectate(env, "Alice", "Bob", "Carol");
    absorb(env, "Alice", "Bob", "Carol");
    // The players who must stay are placed first, so the scan that moves Alice has seen them too.
    await env.teleport("Bob", ABOVE.x, ABOVE.y, ABOVE.z);
    await env.teleport("Carol", EXACT.x, EXACT.y, EXACT.z);
    await env.teleport("Alice", DEEP.x, DEEP.y, DEEP.z);

    await t.step(
      "Alice is one block below the limit, Bob one block above it, Carol exactly at it",
      async () => {
        const moved = await env.waitUntil(
          async () => isAtSpawn(await env.position("Alice")),
          MOVE_TIMEOUT_MS,
        );
        t.check({
          key: "moved",
          title: "Alice, one block below the limit, ends at the world spawn, alive",
          observed: {
            teleports: teleportAnswers(env, "Alice"),
            alice: await env.position("Alice"),
            aliceDied: died(alice),
          },
          expect: {
            "Alice was put at Y -321": teleportAnswers(env, "Alice").some((l) =>
              l.includes("-321.000000"),
            ),
            "Alice is at the spawn": moved,
            "she did not die": !died(alice),
          },
        });
        await t.checkAbsent({
          key: "not-below",
          title: "Bob (one block above the limit) and Carol (exactly at it) are not moved",
          control: "moved",
          window: {
            ms: STAY_WINDOW_MS,
            reason: "two scan periods: at least one full scan runs after Alice's move",
          },
          observe: async () => ({
            bob: await env.position("Bob"),
            carol: await env.position("Carol"),
            bobDied: died(bob),
            carolDied: died(carol),
          }),
          expect: ({ bob: b, carol: c, bobDied, carolDied }) => ({
            "Bob is still where he was put": isAt(b, {
              world: "minecraft:overworld",
              ...centre(ABOVE.x, ABOVE.y, ABOVE.z),
            }),
            "Carol is still where she was put": isAt(c, {
              world: "minecraft:overworld",
              ...centre(EXACT.x, EXACT.y, EXACT.z),
            }),
            "neither died and respawned": !bobDied && !carolDied,
          }),
        });
      },
    );
  },
});
