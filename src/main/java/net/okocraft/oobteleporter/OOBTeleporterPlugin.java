package net.okocraft.oobteleporter;

import io.papermc.paper.threadedregions.scheduler.ScheduledTask;
import org.bukkit.event.Listener;
import org.bukkit.plugin.java.JavaPlugin;

import java.util.concurrent.TimeUnit;

public final class OOBTeleporterPlugin extends JavaPlugin implements Listener {

    private ScheduledTask dispatchTask;

    private BoundsChecker checker;

    @Override
    public void onEnable() {
        this.checker = new BoundsChecker(this.getSLF4JLogger());
        // The async task only hands each player to that player's own scheduler; it reads no player or world state.
        this.dispatchTask = this.getServer().getAsyncScheduler().runAtFixedRate(
                this,
                ignored -> this.getServer().getOnlinePlayers().forEach(
                        player -> {
                            if (this.isEnabled()) {
                                player.getScheduler().run(this, task -> this.checker.check(player), null);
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
        this.checker.clear();
    }
}
