import gameConfig from '../data/gameConfig.json';
import { generateFloor } from '../dungeon/BspGen';
import { computeFov, hasLineOfSight } from './fov';
import type {
  Enemy,
  FloatingEffect,
  FloorData,
  GameMode,
  GameSnapshot,
  InventoryState,
  PlayerState,
  Pos,
  SoundEvent
} from './types';

export function calcDamage(attackerAtk: number, defenderDef: number): number {
  return Math.max(1, attackerAtk - defenderDef);
}

export class RoguelikeSim {
  public mode: GameMode = 'title';
  public seed: number;
  public floor = 1;
  public turn = 0;
  public score = 0;
  public kills = 0;
  public muted = false;

  public floorData!: FloorData;
  public visible!: Uint8Array;
  public explored!: Uint8Array;
  public player!: PlayerState;
  public inventory!: InventoryState;
  public logs: string[] = [];
  public effects: FloatingEffect[] = [];

  private nextEffectId = 1;
  private onSound?: (event: SoundEvent) => void;

  constructor(seed = 42, onSound?: (event: SoundEvent) => void) {
    this.seed = Number.isFinite(seed) ? Math.floor(seed) : 42;
    this.onSound = onSound;
    this.resetRun('title');
  }

  public resetRun(targetMode: GameMode = 'playing'): void {
    this.mode = targetMode;
    this.floor = 1;
    this.turn = 0;
    this.score = 0;
    this.kills = 0;
    this.logs = [];
    this.effects = [];

    const pCfg = gameConfig.player;
    this.player = {
      x: 0,
      y: 0,
      hp: pCfg.baseMaxHp,
      maxHp: pCfg.baseMaxHp,
      baseAtk: pCfg.baseAtk,
      baseDef: pCfg.baseDef,
      weaponName: '火把短匕',
      weaponBonus: 0,
      armorName: '旅行布袍',
      armorBonus: 0,
      atk: pCfg.baseAtk,
      def: pCfg.baseDef,
      level: 1,
      xp: 0,
      nextLevelXp: pCfg.xpPerLevelMultiplier
    };

    this.inventory = {
      potions: pCfg.initialPotions,
      bombs: pCfg.initialBombs,
      maxPotions: pCfg.maxPotions,
      maxBombs: pCfg.maxBombs
    };

    this.loadFloor(1);
    this.pushLog(`进入余烬地牢第 1 层「${this.floorData.name}」（Seed: ${this.seed}）。`);
  }

  public startGame(): void {
    if (this.mode === 'title') {
      this.mode = 'playing';
      this.pushLog('探险开始！探索迷雾，寻找装备与下行阶梯。');
    } else if (this.mode === 'gameover' || this.mode === 'victory') {
      this.resetRun('playing');
    }
  }

  public togglePause(): void {
    if (this.mode === 'playing') {
      this.mode = 'paused';
      this.pushLog('游戏已暂停（按 P 恢复）。');
    } else if (this.mode === 'paused') {
      this.mode = 'playing';
      this.pushLog('游戏继续。');
    }
  }

  public toggleMute(): void {
    this.muted = !this.muted;
  }

  private emitSound(ev: SoundEvent): void {
    if (!this.muted && this.onSound) {
      this.onSound(ev);
    }
  }

  private loadFloor(floorNum: number): void {
    this.floor = floorNum;
    this.floorData = generateFloor(this.seed, floorNum);
    this.player.x = this.floorData.spawn.x;
    this.player.y = this.floorData.spawn.y;
    const len = this.floorData.width * this.floorData.height;
    this.explored = new Uint8Array(len);
    this.visible = new Uint8Array(len);
    this.recomputeFov();
  }

  public recomputeFov(): void {
    this.visible = computeFov(
      this.floorData.tiles,
      this.floorData.width,
      this.floorData.height,
      this.player.x,
      this.player.y,
      gameConfig.grid.fovRadius
    );
    for (let i = 0; i < this.visible.length; i += 1) {
      if (this.visible[i] === 1) {
        this.explored[i] = 1;
      }
    }
  }

  private pushLog(text: string): void {
    this.logs.unshift(text);
    if (this.logs.length > 30) {
      this.logs.length = 30;
    }
  }

  private spawnEffect(x: number, y: number, text: string, color: string): void {
    this.effects.push({ id: this.nextEffectId++, x, y, text, color, ttl: 24 });
    if (this.effects.length > 24) this.effects.shift();
  }

  public tickEffects(): void {
    for (let i = this.effects.length - 1; i >= 0; i -= 1) {
      this.effects[i].ttl -= 1;
      if (this.effects[i].ttl <= 0) {
        this.effects.splice(i, 1);
      }
    }
  }

  public stepMove(dx: number, dy: number): boolean {
    if (this.mode !== 'playing') return false;
    if (dx === 0 && dy === 0) return this.stepWait();

    const nx = this.player.x + dx;
    const ny = this.player.y + dy;
    if (nx < 0 || ny < 0 || nx >= this.floorData.width || ny >= this.floorData.height) {
      return false;
    }
    const tile = this.floorData.tiles[ny * this.floorData.width + nx];
    if (tile === 0) {
      return false; // Bump wall does not spend turn
    }

    const targetEnemy = this.floorData.enemies.find((e) => e.x === nx && e.y === ny);
    if (targetEnemy) {
      this.playerAttack(targetEnemy);
    } else {
      this.player.x = nx;
      this.player.y = ny;
      this.emitSound('move');
      this.pickupItemsAt(nx, ny);
      if (tile === 2 && this.floor < gameConfig.grid.maxFloors) {
        this.descendStairs();
        return true;
      }
    }

    this.advanceTurn();
    return true;
  }

  public stepWait(): boolean {
    if (this.mode !== 'playing') return false;
    this.pushLog('你原地戒备了一回合。');
    this.advanceTurn();
    return true;
  }

  public usePotion(): boolean {
    if (this.mode !== 'playing') return false;
    if (this.inventory.potions <= 0) {
      this.pushLog('余烬药水已用尽！');
      return false;
    }
    if (this.player.hp >= this.player.maxHp) {
      this.pushLog('生命值已满，无需饮用药水。');
      return false;
    }
    this.inventory.potions -= 1;
    const before = this.player.hp;
    this.player.hp = Math.min(this.player.maxHp, this.player.hp + gameConfig.player.potionHeal);
    const healed = this.player.hp - before;
    this.emitSound('potion');
    this.spawnEffect(this.player.x, this.player.y, `+${healed}`, '#4ade80');
    this.pushLog(`饮用余烬药水，回复 ${healed} HP（剩余 ${this.inventory.potions} 瓶）。`);
    this.advanceTurn();
    return true;
  }

  public useBomb(): boolean {
    if (this.mode !== 'playing') return false;
    if (this.inventory.bombs <= 0) {
      this.pushLog('余烬炸弹已用尽！');
      return false;
    }
    this.inventory.bombs -= 1;
    const radius = gameConfig.player.bombRadius;
    const dmg = gameConfig.player.bombDamage;
    this.emitSound('bomb');
    this.spawnEffect(this.player.x, this.player.y, 'BOOM!', '#fb923c');

    const hitList = this.floorData.enemies.filter(
      (e) => Math.max(Math.abs(e.x - this.player.x), Math.abs(e.y - this.player.y)) <= radius
    );
    for (const enemy of hitList) {
      enemy.hp -= dmg;
      this.spawnEffect(enemy.x, enemy.y, `-${dmg}`, '#f97316');
      if (enemy.hp <= 0) {
        this.handleEnemyKilled(enemy);
      }
    }
    this.pushLog(`引爆余烬炸弹！命中 ${hitList.length} 名敌人，各造成 ${dmg} 点火焰伤害。`);
    if (this.mode === 'playing') {
      this.advanceTurn();
    }
    return true;
  }

  public descendIfOnStairs(): boolean {
    if (this.mode !== 'playing') return false;
    const s = this.floorData.stairs;
    if (!s || this.player.x !== s.x || this.player.y !== s.y) return false;
    this.descendStairs();
    return true;
  }

  private descendStairs(): void {
    const nextFloor = this.floor + 1;
    this.score += 100;
    this.turn += 1;
    this.emitSound('stairs');
    this.loadFloor(nextFloor);
    this.pushLog(`沿石阶深入第 ${nextFloor}/${gameConfig.grid.maxFloors} 层「${this.floorData.name}」（+100 分）。`);
  }

  private pickupItemsAt(x: number, y: number): void {
    for (let i = this.floorData.items.length - 1; i >= 0; i -= 1) {
      const it = this.floorData.items[i];
      if (it.x !== x || it.y !== y) continue;

      if (it.itemId === 'potion') {
        if (this.inventory.potions >= this.inventory.maxPotions) {
          this.pushLog(`药水背包已满（${this.inventory.maxPotions}），无法拾取。`);
          continue;
        }
        this.inventory.potions += 1;
        this.floorData.items.splice(i, 1);
        this.emitSound('pickup');
        this.spawnEffect(x, y, '+药水', '#f472b6');
        this.pushLog(`拾取「${it.name}」（当前 ${this.inventory.potions} 瓶）。`);
      } else if (it.itemId === 'bomb') {
        if (this.inventory.bombs >= this.inventory.maxBombs) {
          this.pushLog(`炸弹背包已满（${this.inventory.maxBombs}），无法拾取。`);
          continue;
        }
        this.inventory.bombs += 1;
        this.floorData.items.splice(i, 1);
        this.emitSound('pickup');
        this.spawnEffect(x, y, '+炸弹', '#fbbf24');
        this.pushLog(`拾取「${it.name}」（当前 ${this.inventory.bombs} 枚）。`);
      } else if (it.kind === 'weapon' && typeof it.atkBonus === 'number') {
        this.floorData.items.splice(i, 1);
        this.emitSound('pickup');
        if (it.atkBonus > this.player.weaponBonus) {
          this.player.weaponName = it.name;
          this.player.weaponBonus = it.atkBonus;
          this.recalcStats();
          this.spawnEffect(x, y, `ATK+${it.atkBonus}`, '#38bdf8');
          this.pushLog(`装备「${it.name}」，攻击力提升至 ${this.player.atk}！`);
        } else {
          this.score += 25;
          this.pushLog(`拾取「${it.name}」（弱于当前武器），拆解获得 +25 分。`);
        }
      } else if (it.kind === 'armor' && typeof it.defBonus === 'number') {
        this.floorData.items.splice(i, 1);
        this.emitSound('pickup');
        if (it.defBonus > this.player.armorBonus) {
          this.player.armorName = it.name;
          this.player.armorBonus = it.defBonus;
          this.recalcStats();
          this.spawnEffect(x, y, `DEF+${it.defBonus}`, '#60a5fa');
          this.pushLog(`装备「${it.name}」，防御力提升至 ${this.player.def}！`);
        } else {
          this.score += 25;
          this.pushLog(`拾取「${it.name}」（弱于当前防具），拆解获得 +25 分。`);
        }
      }
    }
  }

  private recalcStats(): void {
    this.player.atk = this.player.baseAtk + this.player.weaponBonus;
    this.player.def = this.player.baseDef + this.player.armorBonus;
  }

  private playerAttack(enemy: Enemy): void {
    const dmg = calcDamage(this.player.atk, enemy.def);
    enemy.hp -= dmg;
    this.emitSound('attack');
    this.spawnEffect(enemy.x, enemy.y, `-${dmg}`, '#fde047');
    if (enemy.hp <= 0) {
      this.pushLog(`你击杀了「${enemy.name}」（伤害 ${dmg}）！`);
      this.handleEnemyKilled(enemy);
    } else {
      this.pushLog(`你攻击「${enemy.name}」造成 ${dmg} 点伤害（剩余 ${enemy.hp}/${enemy.maxHp}）。`);
    }
  }

  private handleEnemyKilled(enemy: Enemy): void {
    const idx = this.floorData.enemies.indexOf(enemy);
    if (idx !== -1) {
      this.floorData.enemies.splice(idx, 1);
    }
    this.kills += 1;
    this.score += enemy.score;
    this.gainXp(enemy.xp);
    if (enemy.isBoss) {
      this.mode = 'victory';
      this.emitSound('victory');
      this.pushLog(`余烬守望者轰然倒下！你征服了余烬地牢，最终积分 ${this.score}！`);
    }
  }

  private gainXp(amount: number): void {
    this.player.xp += amount;
    const lvCfg = gameConfig.player.levelUp;
    while (this.player.xp >= this.player.nextLevelXp) {
      this.player.xp -= this.player.nextLevelXp;
      this.player.level += 1;
      this.player.maxHp += lvCfg.maxHpGain;
      this.player.baseAtk += lvCfg.atkGain;
      this.player.baseDef += lvCfg.defGain;
      this.recalcStats();
      const heal = Math.round(this.player.maxHp * lvCfg.healRatio);
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + heal);
      this.player.nextLevelXp = this.player.level * gameConfig.player.xpPerLevelMultiplier;
      this.emitSound('levelup');
      this.spawnEffect(this.player.x, this.player.y, `LV.${this.player.level}!`, '#c084fc');
      this.pushLog(`升级至 Lv.${this.player.level}！HP上限+${lvCfg.maxHpGain}、ATK+${lvCfg.atkGain}、DEF+${lvCfg.defGain}。`);
    }
  }

  private advanceTurn(): void {
    this.turn += 1;
    if (this.mode !== 'playing') return;
    this.runEnemiesTurn();
    this.recomputeFov();
  }

  private runEnemiesTurn(): void {
    const enemiesSnapshot = [...this.floorData.enemies];
    for (const enemy of enemiesSnapshot) {
      if (this.mode !== 'playing') break;
      if (enemy.hp <= 0) continue;
      enemy.turnCounter += 1;

      const dist = Math.abs(enemy.x - this.player.x) + Math.abs(enemy.y - this.player.y);
      const cheb = Math.max(Math.abs(enemy.x - this.player.x), Math.abs(enemy.y - this.player.y));
      const canSee =
        dist <= enemy.sight &&
        hasLineOfSight(
          this.floorData.tiles,
          this.floorData.width,
          this.floorData.height,
          enemy.x,
          enemy.y,
          this.player.x,
          this.player.y
        );

      if (enemy.type === 'warden') {
        this.stepWarden(enemy, dist, cheb, canSee);
      } else if (enemy.type === 'golem') {
        // Heavy slow brute: moves/attacks every 2 turns
        if (enemy.turnCounter % 2 === 0 && canSee) {
          if (dist === 1) this.enemyMelee(enemy);
          else this.moveEnemyToward(enemy, this.player.x, this.player.y);
        }
      } else if (enemy.type === 'skeleton') {
        this.stepSkeleton(enemy, dist, canSee);
      } else {
        // Goblin flanker: moves & gets a bonus rush step every 3rd turn
        if (canSee) {
          if (dist === 1) {
            this.enemyMelee(enemy);
          } else {
            this.moveEnemyToward(enemy, this.player.x, this.player.y);
            const newDist = Math.abs(enemy.x - this.player.x) + Math.abs(enemy.y - this.player.y);
            if (enemy.turnCounter % 3 === 0) {
              if (newDist === 1) this.enemyMelee(enemy);
              else this.moveEnemyToward(enemy, this.player.x, this.player.y);
            }
          }
        }
      }
    }
  }

  private stepSkeleton(enemy: Enemy, dist: number, canSee: boolean): void {
    if (!canSee) return;
    const aligned = enemy.x === this.player.x || enemy.y === this.player.y;
    if (aligned && dist >= 2 && dist <= 4) {
      const dmg = calcDamage(enemy.atk, this.player.def);
      this.damagePlayer(dmg, `${enemy.name}射出骨箭`);
      return;
    }
    if (dist === 1) {
      // Try stepping away once; otherwise melee
      const dx = Math.sign(enemy.x - this.player.x);
      const dy = Math.sign(enemy.y - this.player.y);
      if (!this.tryStepEnemy(enemy, enemy.x + dx, enemy.y + dy)) {
        this.enemyMelee(enemy);
      }
      return;
    }
    this.moveEnemyToward(enemy, this.player.x, this.player.y);
  }

  private stepWarden(enemy: Enemy, dist: number, cheb: number, canSee: boolean): void {
    const wCfg = gameConfig.monsters.warden;
    if (enemy.chargingNova) {
      // Release telegraphed nova
      const hit = enemy.novaTelegraphTiles.some((t) => t.x === this.player.x && t.y === this.player.y);
      enemy.chargingNova = false;
      enemy.novaTelegraphTiles = [];
      this.spawnEffect(enemy.x, enemy.y, 'NOVA!', '#ff3d5a');
      if (hit) {
        const dmg = calcDamage(wCfg.novaDamage, this.player.def);
        this.damagePlayer(dmg, `${enemy.name}释放余烬新星`);
      } else {
        this.pushLog(`${enemy.name}释放余烬新星，你及时闪避了火焰冲击！`);
      }
      return;
    }

    if (!canSee) return;

    if (enemy.turnCounter % wCfg.novaPeriod === 0 && cheb <= wCfg.novaRadius + 1) {
      enemy.chargingNova = true;
      enemy.novaTelegraphTiles = this.computeNovaTiles(enemy.x, enemy.y, wCfg.novaRadius);
      this.pushLog(`警告：${enemy.name}正在蓄力「余烬新星」，下回合范围引爆！`);
      return;
    }

    if (dist === 1) {
      this.enemyMelee(enemy);
    } else {
      this.moveEnemyToward(enemy, this.player.x, this.player.y);
    }
  }

  private computeNovaTiles(cx: number, cy: number, radius: number): Pos[] {
    const out: Pos[] = [];
    for (let y = cy - radius; y <= cy + radius; y += 1) {
      for (let x = cx - radius; x <= cx + radius; x += 1) {
        if (x === cx && y === cy) continue;
        if (x <= 0 || y <= 0 || x >= this.floorData.width - 1 || y >= this.floorData.height - 1) continue;
        if (this.floorData.tiles[y * this.floorData.width + x] !== 0) {
          out.push({ x, y });
        }
      }
    }
    return out;
  }

  private enemyMelee(enemy: Enemy): void {
    const dmg = calcDamage(enemy.atk, this.player.def);
    this.damagePlayer(dmg, `${enemy.name}近战重击`);
  }

  private damagePlayer(dmg: number, source: string): void {
    this.player.hp = Math.max(0, this.player.hp - dmg);
    this.emitSound('hurt');
    this.spawnEffect(this.player.x, this.player.y, `-${dmg}`, '#f87171');
    this.pushLog(`${source}，你受到 ${dmg} 点伤害（HP ${this.player.hp}/${this.player.maxHp}）。`);
    if (this.player.hp <= 0) {
      this.mode = 'gameover';
      this.emitSound('gameover');
      this.pushLog(`你倒在了第 ${this.floor} 层地牢中（永久死亡），按 R 重新开始。`);
    }
  }

  private moveEnemyToward(enemy: Enemy, tx: number, ty: number): void {
    const dx = Math.sign(tx - enemy.x);
    const dy = Math.sign(ty - enemy.y);
    const candidates: Pos[] =
      Math.abs(tx - enemy.x) >= Math.abs(ty - enemy.y)
        ? [
            { x: enemy.x + dx, y: enemy.y },
            { x: enemy.x, y: enemy.y + dy }
          ]
        : [
            { x: enemy.x, y: enemy.y + dy },
            { x: enemy.x + dx, y: enemy.y }
          ];
    for (const c of candidates) {
      if (c.x === enemy.x && c.y === enemy.y) continue;
      if (this.tryStepEnemy(enemy, c.x, c.y)) return;
    }
  }

  private tryStepEnemy(enemy: Enemy, nx: number, ny: number): boolean {
    if (nx <= 0 || ny <= 0 || nx >= this.floorData.width - 1 || ny >= this.floorData.height - 1) return false;
    if (this.floorData.tiles[ny * this.floorData.width + nx] === 0) return false;
    if (nx === this.player.x && ny === this.player.y) return false;
    if (this.floorData.enemies.some((other) => other !== enemy && other.x === nx && other.y === ny)) return false;
    enemy.x = nx;
    enemy.y = ny;
    return true;
  }

  public getSnapshot(): GameSnapshot {
    let exploredCount = 0;
    let visibleCount = 0;
    for (let i = 0; i < this.explored.length; i += 1) {
      if (this.explored[i] === 1) exploredCount += 1;
      if (this.visible[i] === 1) visibleCount += 1;
    }
    const w = this.floorData.width;
    return {
      mode: this.mode,
      seed: this.seed,
      floor: this.floor,
      maxFloors: gameConfig.grid.maxFloors,
      floorName: this.floorData.name,
      turn: this.turn,
      score: this.score,
      kills: this.kills,
      width: this.floorData.width,
      height: this.floorData.height,
      tiles: [...this.floorData.tiles],
      player: { ...this.player },
      inventory: { ...this.inventory },
      stairs: this.floorData.stairs ? { ...this.floorData.stairs } : null,
      enemies: this.floorData.enemies.map((e) => ({
        id: e.id,
        type: e.type,
        name: e.name,
        x: e.x,
        y: e.y,
        hp: e.hp,
        maxHp: e.maxHp,
        atk: e.atk,
        def: e.def,
        isBoss: e.isBoss,
        chargingNova: e.chargingNova,
        visible: this.visible[e.y * w + e.x] === 1
      })),
      items: this.floorData.items.map((it) => ({
        id: it.id,
        itemId: it.itemId,
        name: it.name,
        kind: it.kind,
        x: it.x,
        y: it.y,
        visible: this.visible[it.y * w + it.x] === 1
      })),
      exploredCount,
      visibleCount,
      lastLog: this.logs[0] ?? '',
      logs: this.logs.slice(0, 8),
      muted: this.muted
    };
  }
}
