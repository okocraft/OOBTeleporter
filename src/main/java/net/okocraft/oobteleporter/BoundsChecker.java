package net.okocraft.oobteleporter;

import org.bukkit.Location;
import org.bukkit.World;
import org.bukkit.entity.Player;
import org.slf4j.Logger;

import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

final class BoundsChecker {

    private final Logger logger;

    /** Worlds whose invalid spawn has been reported; an entry is removed when a scan sees the spawn valid again. */
    private final Set<UUID> reportedWorlds = ConcurrentHashMap.newKeySet();

    BoundsChecker(Logger logger) {
        this.logger = logger;
    }

    void clear() {
        this.reportedWorlds.clear();
    }

    // Runs on the player's scheduler.
    void check(Player player) {
        World world = player.getWorld();
        Location spawn = world.getSpawnLocation();
        boolean spawnValid = isInBounds(world, spawn);
        if (spawnValid) {
            this.reportedWorlds.remove(world.getUID());
        }

        if (isInBounds(world, player.getLocation())) {
            return;
        }

        if (!spawnValid) {
            // Teleporting to a spawn that is itself out of bounds would repeat every scan.
            if (this.reportedWorlds.add(world.getUID())) {
                this.logger.warn(
                        "The spawn of world '{}' is outside its world border or below the depth limit; players there are not teleported.",
                        world.getName()
                );
            }
            return;
        }

        player.teleportAsync(spawn);
    }

    private static boolean isInBounds(World world, Location location) {
        return world.getWorldBorder().isInside(location) && location.getY() >= world.getMinHeight() - 256;
    }
}
