package net.okocraft.oobteleporter;

import io.papermc.paper.threadedregions.scheduler.ScheduledTask;
import org.bukkit.Location;
import org.bukkit.World;
import org.bukkit.entity.Player;
import org.bukkit.event.Listener;
import org.bukkit.plugin.java.JavaPlugin;

import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.TimeUnit;

public final class OOBTeleporterPlugin extends JavaPlugin implements Listener {

    /** Worlds whose invalid spawn has been reported; an entry is removed when a scan sees the spawn valid again. */
    private final Set<UUID> reportedWorlds = ConcurrentHashMap.newKeySet();

    private ScheduledTask dispatchTask;

    @Override
    public void onEnable() {
        // The async task only hands each player to that player's own scheduler; it reads no player or world state.
        this.dispatchTask = this.getServer().getAsyncScheduler().runAtFixedRate(
                this,
                ignored -> this.getServer().getOnlinePlayers().forEach(
                        player -> {
                            if (this.isEnabled()) {
                                player.getScheduler().run(this, task -> this.checkPlayer(player), null);
                            }
                        }
                ),
                3, 3, TimeUnit.SECONDS
        );
    }

    @Override
    public void onDisable() {
        if (this.dispatchTask != null) {
            this.dispatchTask.cancel();
            this.dispatchTask = null;
        }
        this.reportedWorlds.clear();
    }

    // Runs on the player's scheduler.
    private void checkPlayer(Player player) {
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
                this.getSLF4JLogger().warn(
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
