package net.okocraft.oobteleporter;

import org.bukkit.Location;
import org.bukkit.World;
import org.bukkit.WorldBorder;
import org.bukkit.entity.Player;
import org.junit.jupiter.api.Test;
import org.slf4j.Logger;

import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.contains;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class BoundsCheckerTest {

    private static final int MIN_HEIGHT = -64;
    /** The void limit: the lowest Y that is still inside. */
    private static final double LIMIT = MIN_HEIGHT - 256;

    private final Logger logger = mock(Logger.class);
    private final BoundsChecker checker = new BoundsChecker(this.logger);

    /** A world whose border is the square of this half size around 0 and whose spawn is at the given place. */
    private static World world(String name, double halfSize, double spawnX, double spawnY) {
        var world = mock(World.class);
        var border = mock(WorldBorder.class);
        when(border.isInside(any(Location.class))).thenAnswer(invocation -> {
            var location = invocation.<Location>getArgument(0);
            return Math.abs(location.getX()) <= halfSize && Math.abs(location.getZ()) <= halfSize;
        });
        when(world.getWorldBorder()).thenReturn(border);
        when(world.getMinHeight()).thenReturn(MIN_HEIGHT);
        when(world.getUID()).thenReturn(UUID.randomUUID());
        when(world.getName()).thenReturn(name);
        when(world.getSpawnLocation()).thenReturn(new Location(world, spawnX, spawnY, 0));
        return world;
    }

    /** A world whose spawn is outside its border. */
    private static World invalidSpawnWorld(String name) {
        return world(name, 100, 500, 64);
    }

    private static World world() {
        return world("world", 100, 0, 64);
    }

    private static Player playerAt(World world, double x, double y, double z) {
        var player = mock(Player.class);
        when(player.getWorld()).thenReturn(world);
        when(player.getLocation()).thenReturn(new Location(world, x, y, z));
        return player;
    }

    @Test
    void aPlayerInsideTheBorderIsNotMoved() {
        var world = world();
        var player = playerAt(world, 50, 64, -50);

        this.checker.check(player);

        verify(player, never()).teleportAsync(any(Location.class));
    }

    @Test
    void aPlayerOutsideTheBorderIsMovedToTheSpawn() {
        var world = world();
        var player = playerAt(world, 101, 64, 0);

        this.checker.check(player);

        verify(player).teleportAsync(world.getSpawnLocation());
        verifyNoInteractions(this.logger);
    }

    @Test
    void aPlayerBelowTheVoidLimitIsMovedToTheSpawn() {
        var world = world();
        var player = playerAt(world, 0, LIMIT - 1, 0);

        this.checker.check(player);

        verify(player).teleportAsync(world.getSpawnLocation());
    }

    @Test
    void aPlayerAtOrAboveTheVoidLimitIsNotMoved() {
        var world = world();
        var atTheLimit = playerAt(world, 0, LIMIT, 0);
        var above = playerAt(world, 0, LIMIT + 1, 0);

        this.checker.check(atTheLimit);
        this.checker.check(above);

        verify(atTheLimit, never()).teleportAsync(any(Location.class));
        verify(above, never()).teleportAsync(any(Location.class));
    }

    @Test
    void theVoidLimitFollowsTheMinimumHeightOfTheWorld() {
        var world = world();
        when(world.getMinHeight()).thenReturn(0);
        var belowTheLimit = playerAt(world, 0, -257, 0);
        var atTheLimit = playerAt(world, 0, -256, 0);

        this.checker.check(belowTheLimit);
        this.checker.check(atTheLimit);

        verify(belowTheLimit).teleportAsync(world.getSpawnLocation());
        verify(atTheLimit, never()).teleportAsync(any(Location.class));
    }

    @Test
    void aSpawnOutsideTheBorderIsNotATeleportTarget() {
        var world = invalidSpawnWorld("world");
        var player = playerAt(world, 101, 64, 0);

        this.checker.check(player);

        verify(player, never()).teleportAsync(any(Location.class));
    }

    @Test
    void aSpawnBelowTheVoidLimitIsNotATeleportTarget() {
        var world = world("world", 100, 0, LIMIT - 1);
        var player = playerAt(world, 101, 64, 0);

        this.checker.check(player);

        verify(player, never()).teleportAsync(any(Location.class));
    }

    @Test
    void anInvalidSpawnIsReportedOncePerWorldWhateverTheScansAndPlayers() {
        var world = invalidSpawnWorld("lobby");
        var alice = playerAt(world, 101, 64, 0);
        var bob = playerAt(world, -150, 64, 0);

        this.checker.check(alice);
        this.checker.check(bob);
        this.checker.check(alice);

        verify(this.logger, times(1)).warn(contains("outside its world border"), eq("lobby"));
    }

    @Test
    void aPlayerInsideDoesNotReportAnInvalidSpawn() {
        var world = invalidSpawnWorld("world");
        var player = playerAt(world, 0, 64, 0);

        this.checker.check(player);

        verifyNoInteractions(this.logger);
    }

    @Test
    void eachWorldIsReportedOnItsOwn() {
        var first = invalidSpawnWorld("first");
        var second = invalidSpawnWorld("second");

        this.checker.check(playerAt(first, 101, 64, 0));
        this.checker.check(playerAt(second, 101, 64, 0));

        verify(this.logger).warn(anyString(), eq("first"));
        verify(this.logger).warn(anyString(), eq("second"));
    }

    @Test
    void aSpawnThatBecameValidIsReportedAgainWhenItBreaksAgain() {
        var world = invalidSpawnWorld("world");
        var player = playerAt(world, 101, 64, 0);
        this.checker.check(player);

        when(world.getSpawnLocation()).thenReturn(new Location(world, 0, 64, 0));
        this.checker.check(player);
        verify(player).teleportAsync(world.getSpawnLocation());

        when(world.getSpawnLocation()).thenReturn(new Location(world, 500, 64, 0));
        this.checker.check(player);

        verify(this.logger, times(2)).warn(anyString(), eq("world"));
    }

    @Test
    void clearForgetsTheReportedWorlds() {
        var world = invalidSpawnWorld("world");
        var player = playerAt(world, 101, 64, 0);
        this.checker.check(player);

        this.checker.clear();
        this.checker.check(player);

        verify(this.logger, times(2)).warn(anyString(), eq("world"));
    }
}
