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
  teleportAnswers,
} from "./support.ts";

const INSIDE = { x: 5, y: -60, z: 5 } as const;
const OUTSIDE_A = { x: 40, y: -60, z: 40 } as const;
const OUTSIDE_C = { x: -40, y: -60, z: -40 } as const;

export default scenario({
  id: "BT-001",
  title: "A player outside the world border is moved to the world spawn, one inside is not",
  bots: ["Alice", "Bob", "Carol"],
  async run(env, t) {
    const [alice, bob, carol] = [env.bot("Alice"), env.bot("Bob"), env.bot("Carol")];
    prepareWorld(env);
    env.server.command("worldborder set 40");
    spectate(env, "Alice", "Carol");
    await env.teleport("Alice", 2, -60, -2);
    await env.teleport("Carol", -2, -60, 2);
    await env.teleport("Bob", INSIDE.x, INSIDE.y, INSIDE.z);

    await t.step("Alice and Carol are put outside the 40-block border", async () => {
      const before = [await env.position("Alice"), await env.position("Carol")];
      await env.teleport("Alice", OUTSIDE_A.x, OUTSIDE_A.y, OUTSIDE_A.z);
      await env.teleport("Carol", OUTSIDE_C.x, OUTSIDE_C.y, OUTSIDE_C.z);
      const moved = await env.waitUntil(
        async () =>
          isAtSpawn(await env.position("Alice")) && isAtSpawn(await env.position("Carol")),
        MOVE_TIMEOUT_MS,
      );
      t.check({
        key: "moved",
        title: "Alice and Carol end at the world spawn, alive",
        observed: {
          inside: before,
          teleports: [...teleportAnswers(env, "Alice"), ...teleportAnswers(env, "Carol")],
          alice: await env.position("Alice"),
          carol: await env.position("Carol"),
          aliceDied: died(alice),
          carolDied: died(carol),
        },
        expect: {
          "both were inside before they were put outside": before.every(
            (p) => p !== null && Math.abs(p.x) < 5 && Math.abs(p.z) < 5,
          ),
          "both teleports were accepted":
            teleportAnswers(env, "Alice").length >= 2 && teleportAnswers(env, "Carol").length >= 2,
          "Alice and Carol are at the spawn": moved,
          "nobody died on the way": !died(alice) && !died(carol),
        },
      });
    });

    await t.step("Bob stayed inside through the same scans", async () => {
      await t.checkAbsent({
        key: "inside-untouched",
        title: "Bob, inside the border, is not moved",
        control: "moved",
        window: {
          ms: STAY_WINDOW_MS,
          reason:
            "two scan periods: at least one full scan of every player runs after the move above",
        },
        observe: async () => ({ bob: await env.position("Bob"), bobDied: died(bob) }),
        expect: ({ bob: p, bobDied }) => ({
          "Bob is still where he was put": isAt(p, {
            world: "minecraft:overworld",
            ...centre(INSIDE.x, INSIDE.y, INSIDE.z),
          }),
          "Bob did not die and respawn": !bobDied,
        }),
      });
    });

    await t.step("Alice is put outside again", async () => {
      await env.teleport("Alice", OUTSIDE_A.x, OUTSIDE_A.y, OUTSIDE_A.z);
      const again = await env.waitUntil(
        async () => isAtSpawn(await env.position("Alice")),
        MOVE_TIMEOUT_MS,
      );
      t.check({
        key: "repeated",
        title: "The scan repeats: Alice is moved a second time",
        observed: {
          teleports: teleportAnswers(env, "Alice"),
          alice: await env.position("Alice"),
          aliceDied: died(alice),
        },
        expect: {
          "Alice was put outside twice": teleportAnswers(env, "Alice").length >= 3,
          "Alice is at the spawn again": again,
          "she did not die": !died(alice),
        },
      });
    });
  },
});
