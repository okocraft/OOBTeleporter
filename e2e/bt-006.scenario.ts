import { scenario } from "@okocraft/paper-e2e";
import { MOVE_TIMEOUT_MS, isAtSpawn, prepareWorld } from "./support.ts";

/** How long the server gets to log that a player left, after the bot quit. */
const QUIT_TIMEOUT_MS = 10_000;

const OUTSIDE = { x: 40, y: -60, z: 40 } as const;

export default scenario({
  id: "BT-006",
  title: "The scan keeps working for the others when a player quits, and for a player who rejoins",
  bots: ["Alice", "Bob"],
  async run(env, t) {
    const alice = env.bot("Alice");
    await prepareWorld(env);
    await env.setWorldBorder({ size: 40 });
    env.spectate("Alice", "Bob");

    await t.step("Bob quits", async () => {
      const mark = env.server.mark();
      await env.bot("Bob").quit();
      const left = await env.waitUntil(
        () => env.server.since(mark).some((l) => l.includes("Bob left the game")),
        QUIT_TIMEOUT_MS,
      );
      t.check({
        key: "quit",
        title: "Bob left the server",
        observed: { lines: env.server.since(mark).filter((l) => l.includes("Bob")) },
        expect: { "the server logged that Bob left": left },
      });
    });

    await t.step("Alice is put outside after Bob is gone", async () => {
      await env.teleport("Alice", OUTSIDE.x, OUTSIDE.y, OUTSIDE.z);
      const moved = await env.waitUntil(
        async () => isAtSpawn(await env.position("Alice")),
        MOVE_TIMEOUT_MS,
      );
      t.check({
        key: "others-moved",
        title: "Alice is moved to the spawn although another player's scheduler was retired",
        observed: {
          teleports: env.teleportAnswers("Alice"),
          alice: await env.position("Alice"),
          aliceDied: alice.died,
        },
        expect: {
          "Alice was put outside": env
            .teleportAnswers("Alice")
            .some((l) => l.includes("40.500000, -60.000000, 40.500000")),
          "Alice is at the spawn": moved,
          "she did not die": !alice.died,
        },
      });
    });

    await t.step("Bob joins again and is put outside", async () => {
      await env.join("Bob");
      env.spectate("Bob");
      await env.teleport("Bob", OUTSIDE.x, OUTSIDE.y, OUTSIDE.z);
      const moved = await env.waitUntil(
        async () => isAtSpawn(await env.position("Bob")),
        MOVE_TIMEOUT_MS,
      );
      t.check({
        key: "rejoined-moved",
        title: "Bob, after rejoining, is moved to the spawn",
        observed: { bob: await env.position("Bob"), bobDied: env.bot("Bob").died },
        expect: { "Bob is at the spawn": moved, "he did not die": !env.bot("Bob").died },
      });
    });
  },
});
