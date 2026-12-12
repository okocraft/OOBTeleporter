import { scenario } from "@okocraft/paper-e2e";
import {
  centre,
  died,
  isAt,
  MOVE_TIMEOUT_MS,
  prepareWorld,
  spectate,
  SPAWN,
  teleportAnswers,
  STAY_WINDOW_MS,
} from "./support.ts";

const NETHER = "minecraft:the_nether";
const OVERWORLD = "minecraft:overworld";
/** Half of the 40-block nether border: inside it, the player was moved back by the plugin. */
const NETHER_HALF_BORDER = 20;
const NETHER_OUT = { x: 200, y: 70, z: 200 } as const;
/** Far outside the 40-block nether border, inside the untouched overworld border. */
const OVERWORLD_FAR = { x: 100, y: -60, z: 100 } as const;

export default scenario({
  id: "BT-004",
  title: "Only the border of the player's own world counts, and the player stays in that world",
  bots: ["Alice", "Bob"],
  async run(env, t) {
    const [alice, bob] = [env.bot("Alice"), env.bot("Bob")];
    prepareWorld(env);
    spectate(env, "Alice", "Bob");
    const answer = await env.inWorld(NETHER, "worldborder set 40");
    // The player who must stay is placed first, so the scan that moves Alice has seen Bob too.
    await env.teleport("Bob", OVERWORLD_FAR.x, OVERWORLD_FAR.y, OVERWORLD_FAR.z, {
      world: OVERWORLD,
    });
    await env.teleport("Alice", NETHER_OUT.x, NETHER_OUT.y, NETHER_OUT.z, { world: NETHER });

    await t.step(
      "Alice is outside the nether border; Bob is far out in the overworld",
      async () => {
        const moved = await env.waitUntil(async () => {
          const p = await env.position("Alice");
          return (
            p !== null &&
            p.world === NETHER &&
            Math.abs(p.x) < NETHER_HALF_BORDER &&
            Math.abs(p.z) < NETHER_HALF_BORDER
          );
        }, MOVE_TIMEOUT_MS);
        const alicePos = await env.position("Alice");
        const awayFromSpawn =
          alicePos !== null &&
          !(Math.abs(alicePos.x - SPAWN.x) < 1 && Math.abs(alicePos.z - SPAWN.z) < 1);
        t.check({
          key: "moved-in-nether",
          title: "Alice is moved back inside the nether border, still in the nether, alive",
          observed: {
            netherBorder: answer,
            teleports: teleportAnswers(env, "Alice"),
            alice: alicePos,
            aliceDied: died(alice),
          },
          expect: {
            "the nether border was set to 40": answer.some((line) =>
              /Set the world border to 40\.0 block/.test(line),
            ),
            "Alice was put at 200 in the nether": teleportAnswers(env, "Alice").some((l) =>
              l.includes("200.500000"),
            ),
            "Alice is in the nether, back inside its border": moved,
            "she is not at the overworld spawn's x/z": awayFromSpawn,
            "she did not die": !died(alice),
          },
        });
        await t.checkAbsent({
          key: "other-world-untouched",
          title: "Bob, 100 blocks out in the overworld whose border is huge, is not moved",
          control: "moved-in-nether",
          window: {
            ms: STAY_WINDOW_MS,
            reason: "two scan periods: at least one full scan runs after Alice's move",
          },
          observe: async () => ({ bob: await env.position("Bob"), bobDied: died(bob) }),
          expect: ({ bob: p, bobDied }) => ({
            "Bob is still in the overworld where he was put": isAt(p, {
              world: OVERWORLD,
              ...centre(OVERWORLD_FAR.x, OVERWORLD_FAR.y, OVERWORLD_FAR.z),
            }),
            "Bob did not die and respawn": !bobDied,
          }),
        });
      },
    );
  },
});
