import type { TileType } from './types';

/**
 * Bresenham line-of-sight test: returns true if (x0,y0) can see (x1,y1)
 * without passing through any blocking wall tile in between.
 */
export function hasLineOfSight(
  tiles: readonly TileType[],
  width: number,
  height: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number
): boolean {
  if (x1 < 0 || y1 < 0 || x1 >= width || y1 >= height) return false;
  let cx = x0;
  let cy = y0;
  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;

  while (cx !== x1 || cy !== y1) {
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      cx += sx;
    }
    if (e2 < dx) {
      err += dx;
      cy += sy;
    }
    if (cx === x1 && cy === y1) return true;
    if (cx < 0 || cy < 0 || cx >= width || cy >= height) return false;
    if (tiles[cy * width + cx] === 0) return false;
  }
  return true;
}

/**
 * Computes symmetric line-of-sight FOV with wall occlusion.
 * Walls directly bordering visible floor tiles remain visible, while tiles behind walls are strictly occluded.
 */
export function computeFov(
  tiles: readonly TileType[],
  width: number,
  height: number,
  originX: number,
  originY: number,
  radius: number
): Uint8Array {
  const vis = new Uint8Array(width * height);
  const r2 = radius * radius + radius * 0.5;
  const minX = Math.max(0, originX - radius);
  const maxX = Math.min(width - 1, originX + radius);
  const minY = Math.max(0, originY - radius);
  const maxY = Math.min(height - 1, originY + radius);

  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      const dx = x - originX;
      const dy = y - originY;
      if (dx * dx + dy * dy > r2) continue;
      if (hasLineOfSight(tiles, width, height, originX, originY, x, y)) {
        vis[y * width + x] = 1;
      }
    }
  }
  vis[originY * width + originX] = 1;
  return vis;
}
