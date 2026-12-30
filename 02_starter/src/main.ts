import gameConfig from './data/gameConfig.json';

declare global {
  interface Window {
    __GAME_STATE__?: Record<string, unknown>;
  }
}

/**
 * Starter scaffold for Ember Crypt (#15347).
 * TODO: Implement REQ-01..REQ-18:
 * - src/dungeon/BspGen.ts (3-floor deterministic BSP + BFS connectivity)
 * - src/sim/fov.ts (symmetric wall-occluded FOV)
 * - src/sim/RoguelikeSim.ts (turn combat, 4 monster AI, items, stairs, boss, permadeath)
 * - src/render/DungeonRenderer.ts (Canvas 2D pixel tiles, sprites, HUD, minimap)
 */
const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const ctx = canvas.getContext('2d');

if (ctx) {
  ctx.fillStyle = '#141016';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#fb923c';
  ctx.font = 'bold 28px monospace';
  ctx.fillText('Ember Crypt — Starter Project', 240, 290);
  ctx.fillStyle = '#a89a90';
  ctx.font = '14px monospace';
  ctx.fillText(`Loaded config v${gameConfig.version} (${gameConfig.grid.width}x${gameConfig.grid.height}) — core gameplay TODO`, 210, 330);
}

window.__GAME_STATE__ = {
  mode: 'starter_stub',
  seed: 42,
  floor: 0,
  turn: 0,
  score: 0,
  kills: 0,
  exploredCount: 0,
  visibleCount: 0
};
