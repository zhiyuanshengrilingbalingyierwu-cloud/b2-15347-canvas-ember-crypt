import gameConfig from '../data/gameConfig.json';
import { createMulberry32, type DeterministicRng } from '../sim/rng';
import type { Enemy, FloorData, GroundItem, ItemId, MonsterType, Pos, Room, TileType } from '../sim/types';

interface BspNode {
  x: number;
  y: number;
  w: number;
  h: number;
  left?: BspNode;
  right?: BspNode;
  room?: Room;
}

const MIN_LEAF_W = 8;
const MIN_LEAF_H = 7;

function splitNode(node: BspNode, rng: DeterministicRng, depth: number): void {
  if (depth >= 4) return;
  const canSplitH = node.h >= MIN_LEAF_H * 2;
  const canSplitV = node.w >= MIN_LEAF_W * 2;
  if (!canSplitH && !canSplitV) return;

  let splitH: boolean;
  if (canSplitH && !canSplitV) {
    splitH = true;
  } else if (canSplitV && !canSplitH) {
    splitH = false;
  } else if (node.w / node.h >= 1.25) {
    splitH = false;
  } else if (node.h / node.w >= 1.25) {
    splitH = true;
  } else {
    splitH = rng.next() < 0.5;
  }

  if (splitH) {
    const cut = rng.nextInt(MIN_LEAF_H, node.h - MIN_LEAF_H);
    node.left = { x: node.x, y: node.y, w: node.w, h: cut };
    node.right = { x: node.x, y: node.y + cut, w: node.w, h: node.h - cut };
  } else {
    const cut = rng.nextInt(MIN_LEAF_W, node.w - MIN_LEAF_W);
    node.left = { x: node.x, y: node.y, w: cut, h: node.h };
    node.right = { x: node.x + cut, y: node.y, w: node.w - cut, h: node.h };
  }
  splitNode(node.left, rng, depth + 1);
  splitNode(node.right, rng, depth + 1);
}

function carveRoomInLeaves(node: BspNode, rng: DeterministicRng, rooms: Room[]): void {
  if (node.left && node.right) {
    carveRoomInLeaves(node.left, rng, rooms);
    carveRoomInLeaves(node.right, rng, rooms);
    return;
  }
  const maxW = Math.max(4, node.w - 2);
  const maxH = Math.max(4, node.h - 2);
  const rw = rng.nextInt(Math.min(4, maxW), Math.min(8, maxW));
  const rh = rng.nextInt(Math.min(4, maxH), Math.min(6, maxH));
  const rx = node.x + rng.nextInt(1, Math.max(1, node.w - rw - 1));
  const ry = node.y + rng.nextInt(1, Math.max(1, node.h - rh - 1));
  const room: Room = {
    x: rx,
    y: ry,
    w: rw,
    h: rh,
    cx: Math.floor(rx + rw / 2),
    cy: Math.floor(ry + rh / 2)
  };
  node.room = room;
  rooms.push(room);
}

function getRepresentativeRoom(node: BspNode): Room {
  if (node.room) return node.room;
  if (node.left) return getRepresentativeRoom(node.left);
  return getRepresentativeRoom(node.right!);
}

function carveCorridor(tiles: TileType[], width: number, height: number, a: Pos, b: Pos, horizontalFirst: boolean): void {
  let cx = a.x;
  let cy = a.y;
  const setFloor = (x: number, y: number) => {
    if (x > 0 && y > 0 && x < width - 1 && y < height - 1) {
      tiles[y * width + x] = 1;
    }
  };
  if (horizontalFirst) {
    while (cx !== b.x) {
      setFloor(cx, cy);
      cx += cx < b.x ? 1 : -1;
    }
    while (cy !== b.y) {
      setFloor(cx, cy);
      cy += cy < b.y ? 1 : -1;
    }
  } else {
    while (cy !== b.y) {
      setFloor(cx, cy);
      cy += cy < b.y ? 1 : -1;
    }
    while (cx !== b.x) {
      setFloor(cx, cy);
      cx += cx < b.x ? 1 : -1;
    }
  }
  setFloor(b.x, b.y);
}

function connectTree(node: BspNode, tiles: TileType[], width: number, height: number, rng: DeterministicRng): void {
  if (!node.left || !node.right) return;
  connectTree(node.left, tiles, width, height, rng);
  connectTree(node.right, tiles, width, height, rng);
  const ra = getRepresentativeRoom(node.left);
  const rb = getRepresentativeRoom(node.right);
  carveCorridor(tiles, width, height, { x: ra.cx, y: ra.cy }, { x: rb.cx, y: rb.cy }, rng.next() < 0.5);
}

export function bfsReachable(tiles: readonly TileType[], width: number, height: number, start: Pos): Set<number> {
  const visited = new Set<number>();
  const startIdx = start.y * width + start.x;
  if (tiles[startIdx] === 0) return visited;
  const queue: number[] = [startIdx];
  visited.add(startIdx);
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1]
  ];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    const cx = cur % width;
    const cy = Math.floor(cur / width);
    for (const [dx, dy] of dirs) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx <= 0 || ny <= 0 || nx >= width - 1 || ny >= height - 1) continue;
      const nIdx = ny * width + nx;
      if (tiles[nIdx] !== 0 && !visited.has(nIdx)) {
        visited.add(nIdx);
        queue.push(nIdx);
      }
    }
  }
  return visited;
}

export function verifyConnectivity(floorData: FloorData): boolean {
  const reachable = bfsReachable(floorData.tiles, floorData.width, floorData.height, floorData.spawn);
  if (reachable.size === 0) return false;
  if (floorData.stairs) {
    const sIdx = floorData.stairs.y * floorData.width + floorData.stairs.x;
    if (!reachable.has(sIdx)) return false;
  }
  for (const e of floorData.enemies) {
    if (!reachable.has(e.y * floorData.width + e.x)) return false;
  }
  for (const it of floorData.items) {
    if (!reachable.has(it.y * floorData.width + it.x)) return false;
  }
  return true;
}

export function generateFloor(seed: number, floorNumber: number): FloorData {
  const width = gameConfig.grid.width;
  const height = gameConfig.grid.height;
  const floorSeed = ((seed * 2654435761) ^ (floorNumber * 374761393)) >>> 0;
  const rng = createMulberry32(floorSeed);

  const tiles: TileType[] = new Array<TileType>(width * height).fill(0);
  const root: BspNode = { x: 1, y: 1, w: width - 2, h: height - 2 };
  splitNode(root, rng, 0);

  const rooms: Room[] = [];
  carveRoomInLeaves(root, rng, rooms);

  // Guarantee at least 6 rooms even on extreme seeds
  while (rooms.length < gameConfig.grid.minRoomsPerFloor) {
    const rw = rng.nextInt(4, 6);
    const rh = rng.nextInt(4, 5);
    const rx = rng.nextInt(2, width - rw - 2);
    const ry = rng.nextInt(2, height - rh - 2);
    const overlap = rooms.some(
      (r) => rx <= r.x + r.w + 1 && rx + rw + 1 >= r.x && ry <= r.y + r.h + 1 && ry + rh + 1 >= r.y
    );
    if (!overlap) {
      rooms.push({ x: rx, y: ry, w: rw, h: rh, cx: Math.floor(rx + rw / 2), cy: Math.floor(ry + rh / 2) });
    } else {
      break;
    }
  }

  for (const r of rooms) {
    for (let y = r.y; y < r.y + r.h; y += 1) {
      for (let x = r.x; x < r.x + r.w; x += 1) {
        tiles[y * width + x] = 1;
      }
    }
  }

  connectTree(root, tiles, width, height, rng);
  // Connect any fallback rooms sequentially to ensure 100% single connected component
  for (let i = 1; i < rooms.length; i += 1) {
    carveCorridor(
      tiles,
      width,
      height,
      { x: rooms[i - 1].cx, y: rooms[i - 1].cy },
      { x: rooms[i].cx, y: rooms[i].cy },
      i % 2 === 0
    );
  }

  const spawnRoom = rooms[0];
  const spawn: Pos = { x: spawnRoom.cx, y: spawnRoom.cy };

  // Find farthest room from spawn for stairs (floor 1-2) or Boss (floor 3)
  let farRoom = rooms[rooms.length - 1];
  let bestDist = -1;
  for (const r of rooms) {
    const d = Math.abs(r.cx - spawn.x) + Math.abs(r.cy - spawn.y);
    if (d > bestDist) {
      bestDist = d;
      farRoom = r;
    }
  }

  const stairs: Pos | null =
    floorNumber < gameConfig.grid.maxFloors ? { x: farRoom.cx, y: farRoom.cy } : null;
  if (stairs) {
    tiles[stairs.y * width + stairs.x] = 2;
  }

  const reachable = bfsReachable(tiles, width, height, spawn);
  const occupied = new Set<number>([spawn.y * width + spawn.x]);
  if (stairs) occupied.add(stairs.y * width + stairs.x);

  const floorSpec = gameConfig.floors[Math.min(floorNumber - 1, gameConfig.floors.length - 1)];

  // Gather candidate floor tiles inside rooms (excluding spawn room for monsters, preferring non-spawn for items)
  const roomTiles = (room: Room): Pos[] => {
    const out: Pos[] = [];
    for (let y = room.y; y < room.y + room.h; y += 1) {
      for (let x = room.x; x < room.x + room.w; x += 1) {
        const idx = y * width + x;
        if (tiles[idx] === 1 && reachable.has(idx) && !occupied.has(idx)) {
          out.push({ x, y });
        }
      }
    }
    return out;
  };

  const enemies: Enemy[] = [];
  const otherRooms = rooms.filter((r) => r !== spawnRoom);
  const monsterPoolRooms = otherRooms.length > 0 ? otherRooms : rooms;

  for (let i = 0; i < floorSpec.monsters.length; i += 1) {
    const mType = floorSpec.monsters[i] as MonsterType;
    const mCfg = gameConfig.monsters[mType];
    const targetRoom = mType === 'warden' ? farRoom : monsterPoolRooms[i % monsterPoolRooms.length];
    let candidates = roomTiles(targetRoom);
    if (candidates.length === 0) {
      candidates = rooms.flatMap(roomTiles);
    }
    const pos = mType === 'warden' ? { x: farRoom.cx, y: farRoom.cy } : rng.pick(candidates);
    occupied.add(pos.y * width + pos.x);
    enemies.push({
      id: `f${floorNumber}_m${i}_${mType}`,
      type: mType,
      name: mCfg.name,
      x: pos.x,
      y: pos.y,
      hp: mCfg.hp,
      maxHp: mCfg.hp,
      atk: mCfg.atk,
      def: mCfg.def,
      xp: mCfg.xp,
      score: mCfg.score,
      sight: mCfg.sight,
      color: mCfg.color,
      isBoss: Boolean('isBoss' in mCfg && mCfg.isBoss),
      turnCounter: 0,
      chargingNova: false,
      novaTelegraphTiles: []
    });
  }

  const items: GroundItem[] = [];
  // Place first helpful item in spawn room corner (easy early discovery), rest distributed across other rooms
  for (let i = 0; i < floorSpec.items.length; i += 1) {
    const itemId = floorSpec.items[i] as ItemId;
    const iCfg = gameConfig.items[itemId];
    const preferredRoom = i === 0 ? spawnRoom : rooms[(i % rooms.length)];
    let candidates = roomTiles(preferredRoom);
    if (candidates.length === 0) {
      candidates = rooms.flatMap(roomTiles);
    }
    if (candidates.length === 0) continue;
    const pos = rng.pick(candidates);
    occupied.add(pos.y * width + pos.x);
    items.push({
      id: `f${floorNumber}_i${i}_${itemId}`,
      itemId,
      name: iCfg.name,
      kind: iCfg.kind as GroundItem['kind'],
      x: pos.x,
      y: pos.y,
      atkBonus: 'atkBonus' in iCfg ? iCfg.atkBonus : undefined,
      defBonus: 'defBonus' in iCfg ? iCfg.defBonus : undefined,
      color: iCfg.color
    });
  }

  const floorData: FloorData = {
    floor: floorNumber,
    name: floorSpec.name,
    width,
    height,
    tiles,
    rooms,
    spawn,
    stairs,
    enemies,
    items,
    reachableCount: reachable.size,
    connectivityOk: false
  };
  floorData.connectivityOk = verifyConnectivity(floorData);
  return floorData;
}
