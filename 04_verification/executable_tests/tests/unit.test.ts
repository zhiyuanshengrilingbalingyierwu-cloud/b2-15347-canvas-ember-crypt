import { describe, expect, it } from 'vitest';
import { generateFloor, verifyConnectivity } from '../../../03_reference_solution/src/dungeon/BspGen';
import { computeFov, hasLineOfSight } from '../../../03_reference_solution/src/sim/fov';
import { calcDamage, RoguelikeSim } from '../../../03_reference_solution/src/sim/RoguelikeSim';
import type { TileType } from '../../../03_reference_solution/src/sim/types';

describe('Ember Crypt Core Unit Verification (REQ-02..REQ-18)', () => {
  it('REQ-02/REQ-03/REQ-04: BSP 3 floors are deterministic, >=6 rooms, and 100% BFS connected', () => {
    for (const seed of [42, 7, 101, 2026, 999]) {
      for (const floor of [1, 2, 3]) {
        const a = generateFloor(seed, floor);
        const b = generateFloor(seed, floor);
        expect(a.rooms.length).toBeGreaterThanOrEqual(6);
        expect(a.connectivityOk).toBe(true);
        expect(verifyConnectivity(a)).toBe(true);
        expect(a.tiles).toEqual(b.tiles);
        expect(a.spawn).toEqual(b.spawn);
        expect(a.stairs).toEqual(b.stairs);
        expect(a.enemies.map((e) => [e.type, e.x, e.y])).toEqual(b.enemies.map((e) => [e.type, e.x, e.y]));
        expect(a.items.map((i) => [i.itemId, i.x, i.y])).toEqual(b.items.map((i) => [i.itemId, i.x, i.y]));
        if (floor < 3) {
          expect(a.stairs).not.toBeNull();
        } else {
          expect(a.stairs).toBeNull();
          expect(a.enemies.some((e) => e.isBoss && e.type === 'warden')).toBe(true);
        }
      }
    }
  });

  it('REQ-05: FOV strictly occludes tiles behind solid walls', () => {
    const w = 9;
    const h = 9;
    const tiles: TileType[] = new Array<TileType>(w * h).fill(1);
    // Solid vertical wall barrier at x=4
    for (let y = 0; y < h; y += 1) {
      tiles[y * w + 4] = 0;
    }
    const vis = computeFov(tiles, w, h, 2, 4, 6);
    expect(vis[4 * w + 2]).toBe(1); // player origin
    expect(vis[4 * w + 3]).toBe(1); // floor before wall
    expect(vis[4 * w + 4]).toBe(1); // wall surface itself
    expect(vis[4 * w + 5]).toBe(0); // tile directly behind wall MUST be hidden
    expect(vis[4 * w + 6]).toBe(0);
    expect(hasLineOfSight(tiles, w, h, 2, 4, 5, 4)).toBe(false);
  });

  it('REQ-06/REQ-07/REQ-15: movement, wall bump, pause gating, damage formula, and clean restart', () => {
    expect(calcDamage(12, 3)).toBe(9);
    expect(calcDamage(3, 10)).toBe(1);

    const sim = new RoguelikeSim(42);
    expect(sim.mode).toBe('title');
    expect(sim.stepWait()).toBe(false); // blocked on title
    sim.startGame();
    expect(sim.mode).toBe('playing');

    const t0 = sim.turn;
    expect(sim.stepWait()).toBe(true);
    expect(sim.turn).toBe(t0 + 1);

    sim.togglePause();
    expect(sim.mode).toBe('paused');
    expect(sim.stepWait()).toBe(false);
    sim.togglePause();
    expect(sim.mode).toBe('playing');

    // Clean restart resets all counters
    sim.score = 333;
    sim.kills = 4;
    sim.resetRun('playing');
    expect(sim.floor).toBe(1);
    expect(sim.turn).toBe(0);
    expect(sim.score).toBe(0);
    expect(sim.kills).toBe(0);
    expect(sim.player.level).toBe(1);
    expect(sim.player.hp).toBe(sim.player.maxHp);
  });

  it('REQ-09/REQ-10/REQ-11: potion cap, bomb AoE, equipment bonus, and level-up growth', () => {
    const sim = new RoguelikeSim(42);
    sim.startGame();

    // Potion not wasted at full HP
    const potBefore = sim.inventory.potions;
    expect(sim.usePotion()).toBe(false);
    expect(sim.inventory.potions).toBe(potBefore);

    // Potion heals +35 capped at maxHp
    sim.player.hp = sim.player.maxHp - 15;
    expect(sim.usePotion()).toBe(true);
    expect(sim.player.hp).toBe(sim.player.maxHp);
    expect(sim.inventory.potions).toBe(potBefore - 1);

    // Bomb deals 18 AoE within Chebyshev radius 2
    const target = sim.floorData.enemies[0];
    target.x = sim.player.x + 1;
    target.y = sim.player.y;
    const hpBefore = target.hp;
    expect(sim.useBomb()).toBe(true);
    expect(target.hp).toBe(hpBefore - 18);

    // Killing enemy grants XP and triggers level-up when threshold reached
    target.hp = 1;
    sim.player.xp = sim.player.nextLevelXp - 5;
    const lvBefore = sim.player.level;
    const atkBefore = sim.player.atk;
    sim.stepMove(1, 0); // bump attack kills target
    expect(sim.kills).toBeGreaterThanOrEqual(1);
    expect(sim.player.level).toBe(lvBefore + 1);
    expect(sim.player.atk).toBe(atkBefore + 3);
  });

  it('REQ-12/REQ-13/REQ-14: stair descent, Floor 3 Warden Boss victory, and permadeath gameover', () => {
    const sim = new RoguelikeSim(42);
    sim.startGame();

    // Descend floor 1 -> 2 -> 3
    for (const expectedFloor of [2, 3]) {
      const s = sim.floorData.stairs!;
      sim.player.x = s.x;
      sim.player.y = s.y;
      expect(sim.descendIfOnStairs()).toBe(true);
      expect(sim.floor).toBe(expectedFloor);
    }

    // Floor 3 has Boss Warden; defeating it triggers victory
    const boss = sim.floorData.enemies.find((e) => e.isBoss)!;
    expect(boss).toBeDefined();
    boss.x = sim.player.x + 1;
    boss.y = sim.player.y;
    boss.hp = 1;
    sim.stepMove(1, 0);
    expect(sim.mode).toBe('victory');

    // Permadeath test on fresh run
    sim.resetRun('playing');
    const foe = sim.floorData.enemies[0];
    foe.type = 'goblin';
    foe.x = sim.player.x + 1;
    foe.y = sim.player.y;
    foe.atk = 999;
    sim.player.hp = 5;
    sim.stepWait();
    expect(sim.player.hp).toBe(0);
    expect(sim.mode).toBe('gameover');
    expect(sim.stepWait()).toBe(false); // input blocked after permadeath
  });
});
