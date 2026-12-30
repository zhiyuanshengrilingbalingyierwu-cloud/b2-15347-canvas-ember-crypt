export type GameMode = 'title' | 'playing' | 'paused' | 'victory' | 'gameover';

export type TileType = 0 | 1 | 2; // 0 = wall, 1 = floor, 2 = stairs_down

export type MonsterType = 'goblin' | 'skeleton' | 'golem' | 'warden';

export type ItemId =
  | 'potion'
  | 'bomb'
  | 'weapon_iron'
  | 'weapon_obsidian'
  | 'weapon_ember'
  | 'shield_leather'
  | 'shield_steel';

export type SoundEvent =
  | 'move'
  | 'attack'
  | 'hurt'
  | 'pickup'
  | 'potion'
  | 'bomb'
  | 'levelup'
  | 'stairs'
  | 'victory'
  | 'gameover';

export interface Pos {
  x: number;
  y: number;
}

export interface Room {
  x: number;
  y: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
}

export interface Enemy {
  id: string;
  type: MonsterType;
  name: string;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  atk: number;
  def: number;
  xp: number;
  score: number;
  sight: number;
  color: string;
  isBoss: boolean;
  turnCounter: number;
  chargingNova: boolean;
  novaTelegraphTiles: Pos[];
}

export interface GroundItem {
  id: string;
  itemId: ItemId;
  name: string;
  kind: 'consumable' | 'weapon' | 'armor';
  x: number;
  y: number;
  atkBonus?: number;
  defBonus?: number;
  color: string;
}

export interface PlayerState {
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  baseAtk: number;
  baseDef: number;
  weaponName: string;
  weaponBonus: number;
  armorName: string;
  armorBonus: number;
  atk: number;
  def: number;
  level: number;
  xp: number;
  nextLevelXp: number;
}

export interface InventoryState {
  potions: number;
  bombs: number;
  maxPotions: number;
  maxBombs: number;
}

export interface FloatingEffect {
  id: number;
  x: number;
  y: number;
  text: string;
  color: string;
  ttl: number;
}

export interface FloorData {
  floor: number;
  name: string;
  width: number;
  height: number;
  tiles: TileType[];
  rooms: Room[];
  spawn: Pos;
  stairs: Pos | null;
  enemies: Enemy[];
  items: GroundItem[];
  reachableCount: number;
  connectivityOk: boolean;
}

export interface GameSnapshot {
  mode: GameMode;
  seed: number;
  floor: number;
  maxFloors: number;
  floorName: string;
  turn: number;
  score: number;
  kills: number;
  width: number;
  height: number;
  tiles: readonly TileType[];
  player: PlayerState;
  inventory: InventoryState;
  stairs: Pos | null;
  enemies: Array<{
    id: string;
    type: MonsterType;
    name: string;
    x: number;
    y: number;
    hp: number;
    maxHp: number;
    atk: number;
    def: number;
    isBoss: boolean;
    chargingNova: boolean;
    visible: boolean;
  }>;
  items: Array<{
    id: string;
    itemId: ItemId;
    name: string;
    kind: string;
    x: number;
    y: number;
    visible: boolean;
  }>;
  exploredCount: number;
  visibleCount: number;
  lastLog: string;
  logs: string[];
  muted: boolean;
}
