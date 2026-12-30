import type { RoguelikeSim } from '../sim/RoguelikeSim';
import type { Enemy, GroundItem } from '../sim/types';

const CANVAS_W = 960;
const CANVAS_H = 640;
const MAP_ORIGIN_X = 12;
const MAP_ORIGIN_Y = 12;
const TILE = 19; // 36 * 19 = 684px wide, 26 * 19 = 494px tall
const SIDEBAR_X = 708;
const SIDEBAR_W = 240;
const LOG_Y = 516;
const LOG_W = 684;
const LOG_H = 112;

export class DungeonRenderer {
  private ctx: CanvasRenderingContext2D;
  private frame = 0;

  constructor(canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('2D canvas context unavailable');
    }
    this.ctx = ctx;
  }

  public render(sim: RoguelikeSim): void {
    this.frame += 1;
    const ctx = this.ctx;
    ctx.fillStyle = '#0e0b10';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    this.drawMap(sim);
    this.drawSidebar(sim);
    this.drawLogPanel(sim);

    if (sim.mode === 'title') {
      this.drawOverlay(
        '余 烬 地 牢',
        'EMBER CRYPT · 3-FLOOR ROGUELIKE',
        [
          `当前确定性种子 Seed: ${sim.seed}`,
          'WASD / 方向键移动与碰撞攻击 · Space 等待回合',
          '数字键 1 喝余烬药水 (+35 HP) · 数字键 2 引爆余烬炸弹 (半径 2)',
          '探索 3 层随机地牢，收集武器护盾，击败第 3 层「余烬守望者」通关'
        ],
        '按 Enter 或点击下方「开始探险」进入地牢',
        '#f97316'
      );
    } else if (sim.mode === 'paused') {
      this.drawOverlay(
        '游 戏 暂 停',
        `第 ${sim.floor}/${3} 层 · 回合 ${sim.turn} · 积分 ${sim.score}`,
        ['按 P 恢复探险，或按 R 重置本局'],
        'PAUSED',
        '#eab308'
      );
    } else if (sim.mode === 'gameover') {
      this.drawOverlay(
        '勇 者 陨 落',
        'PERMADEATH · 永久死亡',
        [
          `最终抵达：第 ${sim.floor} 层「${sim.floorData.name}」`,
          `最终积分：${sim.score} | 击杀怪物：${sim.kills} | 存活回合：${sim.turn}`,
          `最终等级：Lv.${sim.player.level} | 装备：${sim.player.weaponName} / ${sim.player.armorName}`
        ],
        '按 R 或 Enter 重新开始新局',
        '#ef4444'
      );
    } else if (sim.mode === 'victory') {
      this.drawOverlay(
        '征 服 余 烬 地 牢',
        'VICTORY · 击败余烬守望者',
        [
          `最终积分：${sim.score} | 总击杀：${sim.kills} | 总回合：${sim.turn}`,
          `通关等级：Lv.${sim.player.level} | 剩余 HP：${sim.player.hp}/${sim.player.maxHp}`,
          `终局装备：${sim.player.weaponName} (+${sim.player.weaponBonus}) / ${sim.player.armorName} (+${sim.player.armorBonus})`
        ],
        '按 R 或 Enter 开启新一轮挑战',
        '#22c55e'
      );
    }
  }

  private drawMap(sim: RoguelikeSim): void {
    const ctx = this.ctx;
    const { width, height, tiles, enemies, items } = sim.floorData;
    const mapW = width * TILE;
    const mapH = height * TILE;

    ctx.fillStyle = '#070508';
    ctx.fillRect(MAP_ORIGIN_X - 2, MAP_ORIGIN_Y - 2, mapW + 4, mapH + 4);
    ctx.strokeStyle = '#3b2926';
    ctx.lineWidth = 2;
    ctx.strokeRect(MAP_ORIGIN_X - 2, MAP_ORIGIN_Y - 2, mapW + 4, mapH + 4);

    // Collect boss nova telegraph tiles
    const novaSet = new Set<number>();
    for (const e of enemies) {
      if (e.chargingNova) {
        for (const t of e.novaTelegraphTiles) {
          novaSet.add(t.y * width + t.x);
        }
      }
    }

    const pulse = 0.5 + 0.5 * Math.sin(this.frame * 0.12);

    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const idx = y * width + x;
        const exp = sim.explored[idx] === 1;
        if (!exp) continue;

        const vis = sim.visible[idx] === 1;
        const tile = tiles[idx];
        const px = MAP_ORIGIN_X + x * TILE;
        const py = MAP_ORIGIN_Y + y * TILE;

        if (tile === 0) {
          // Stone brick wall
          ctx.fillStyle = vis ? '#3a2d36' : '#1b161c';
          ctx.fillRect(px, py, TILE, TILE);
          ctx.fillStyle = vis ? '#4c3b46' : '#231d25';
          ctx.fillRect(px + 1, py + 1, TILE - 2, 4);
          ctx.fillStyle = vis ? '#241b22' : '#130f14';
          ctx.fillRect(px, py + TILE - 2, TILE, 2);
        } else {
          // Cobble dungeon floor with subtle torchlight falloff
          const dist = Math.hypot(x - sim.player.x, y - sim.player.y);
          const checker = (x + y) % 2 === 0;
          if (vis) {
            const glow = Math.max(0, 1 - dist / 7.5);
            const r = Math.round((checker ? 40 : 34) + glow * (34 + pulse * 6));
            const g = Math.round((checker ? 31 : 27) + glow * 20);
            const b = Math.round((checker ? 36 : 31) + glow * 10);
            ctx.fillStyle = `rgb(${r},${g},${b})`;
          } else {
            ctx.fillStyle = checker ? '#161218' : '#130f15';
          }
          ctx.fillRect(px, py, TILE, TILE);

          if (tile === 2) {
            // Descending stairs
            ctx.fillStyle = vis ? '#fbbf24' : '#785a1c';
            for (let s = 0; s < 4; s += 1) {
              ctx.fillRect(px + 3 + s * 3, py + 3 + s * 3, TILE - 6 - s * 3, 2);
            }
          }

          if (vis && novaSet.has(idx)) {
            ctx.fillStyle = `rgba(255, 56, 86, ${0.28 + pulse * 0.25})`;
            ctx.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
            ctx.strokeStyle = '#ff3d5a';
            ctx.lineWidth = 1;
            ctx.strokeRect(px + 1.5, py + 1.5, TILE - 3, TILE - 3);
          }
        }
      }
    }

    // Items (draw if explored, brighter if visible)
    for (const it of items) {
      const idx = it.y * width + it.x;
      if (!sim.explored[idx]) continue;
      this.drawItemSprite(it, sim.visible[idx] === 1);
    }

    // Enemies (only visible inside FOV)
    for (const enemy of enemies) {
      const idx = enemy.y * width + enemy.x;
      if (!sim.visible[idx]) continue;
      this.drawEnemySprite(enemy);
    }

    // Player Hero sprite
    this.drawPlayerSprite(sim.player.x, sim.player.y);

    // Floating combat numbers
    ctx.font = 'bold 11px monospace';
    ctx.textAlign = 'center';
    for (const ef of sim.effects) {
      const px = MAP_ORIGIN_X + ef.x * TILE + TILE / 2;
      const py = MAP_ORIGIN_Y + ef.y * TILE - (24 - ef.ttl) * 0.45;
      ctx.fillStyle = '#000';
      ctx.fillText(ef.text, px + 1, py + 1);
      ctx.fillStyle = ef.color;
      ctx.fillText(ef.text, px, py);
    }
    ctx.textAlign = 'left';
  }

  private drawPlayerSprite(gx: number, gy: number): void {
    const ctx = this.ctx;
    const px = MAP_ORIGIN_X + gx * TILE;
    const py = MAP_ORIGIN_Y + gy * TILE;
    // Soft warm torch halo
    const grad = ctx.createRadialGradient(px + TILE / 2, py + TILE / 2, 2, px + TILE / 2, py + TILE / 2, TILE * 1.4);
    grad.addColorStop(0, 'rgba(255, 168, 76, 0.35)');
    grad.addColorStop(1, 'rgba(255, 168, 76, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(px - TILE, py - TILE, TILE * 3, TILE * 3);

    // Pixel knight silhouette
    ctx.fillStyle = '#38bdf8'; // cloak/armor
    ctx.fillRect(px + 4, py + 7, 11, 9);
    ctx.fillStyle = '#fde68a'; // visor/head
    ctx.fillRect(px + 5, py + 2, 9, 6);
    ctx.fillStyle = '#1e293b'; // eyes
    ctx.fillRect(px + 7, py + 4, 2, 2);
    ctx.fillRect(px + 11, py + 4, 2, 2);
    ctx.fillStyle = '#f97316'; // ember torch blade
    ctx.fillRect(px + 15, py + 4, 2, 9);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(px + 15, py + 2, 2, 3);
  }

  private drawEnemySprite(enemy: Enemy): void {
    const ctx = this.ctx;
    const px = MAP_ORIGIN_X + enemy.x * TILE;
    const py = MAP_ORIGIN_Y + enemy.y * TILE;

    if (enemy.type === 'goblin') {
      ctx.fillStyle = '#65a30d';
      ctx.fillRect(px + 5, py + 5, 9, 10);
      ctx.fillRect(px + 3, py + 6, 2, 3);
      ctx.fillRect(px + 14, py + 6, 2, 3);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(px + 6, py + 7, 2, 2);
      ctx.fillRect(px + 11, py + 7, 2, 2);
    } else if (enemy.type === 'skeleton') {
      ctx.fillStyle = '#e7e5e4';
      ctx.fillRect(px + 5, py + 3, 9, 6);
      ctx.fillRect(px + 6, py + 9, 7, 7);
      ctx.fillStyle = '#1c1917';
      ctx.fillRect(px + 6, py + 5, 2, 2);
      ctx.fillRect(px + 11, py + 5, 2, 2);
      ctx.fillStyle = '#a8a29e';
      ctx.fillRect(px + 14, py + 5, 2, 10); // bow
    } else if (enemy.type === 'golem') {
      ctx.fillStyle = '#9a3412';
      ctx.fillRect(px + 2, py + 3, 15, 14);
      ctx.fillStyle = '#f97316';
      ctx.fillRect(px + 4, py + 5, 11, 3);
      ctx.fillStyle = '#fde047';
      ctx.fillRect(px + 5, py + 6, 3, 2);
      ctx.fillRect(px + 11, py + 6, 3, 2);
    } else {
      // Warden Boss
      ctx.fillStyle = '#881337';
      ctx.fillRect(px + 1, py + 2, 17, 15);
      ctx.fillStyle = '#ff3d5a';
      ctx.fillRect(px + 3, py + 1, 3, 4);
      ctx.fillRect(px + 13, py + 1, 3, 4);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(px + 5, py + 6, 3, 3);
      ctx.fillRect(px + 11, py + 6, 3, 3);
    }

    // Mini HP bar above enemy
    const ratio = Math.max(0, enemy.hp / enemy.maxHp);
    ctx.fillStyle = '#1f161a';
    ctx.fillRect(px + 2, py - 2, TILE - 4, 3);
    ctx.fillStyle = enemy.isBoss ? '#ff3d5a' : '#ef4444';
    ctx.fillRect(px + 2, py - 2, Math.max(1, Math.round((TILE - 4) * ratio)), 3);
  }

  private drawItemSprite(it: GroundItem, visible: boolean): void {
    const ctx = this.ctx;
    const px = MAP_ORIGIN_X + it.x * TILE;
    const py = MAP_ORIGIN_Y + it.y * TILE;
    ctx.save();
    ctx.globalAlpha = visible ? 1 : 0.4;
    ctx.fillStyle = it.color;
    if (it.itemId === 'potion') {
      ctx.fillRect(px + 7, py + 4, 5, 3);
      ctx.fillRect(px + 5, py + 7, 9, 8);
      ctx.fillStyle = '#fecdd3';
      ctx.fillRect(px + 7, py + 9, 2, 3);
    } else if (it.itemId === 'bomb') {
      ctx.fillRect(px + 5, py + 7, 9, 9);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(px + 9, py + 3, 3, 4);
    } else if (it.kind === 'weapon') {
      ctx.fillRect(px + 9, py + 3, 3, 10);
      ctx.fillRect(px + 6, py + 11, 9, 2);
      ctx.fillRect(px + 9, py + 13, 3, 3);
    } else {
      // shield
      ctx.fillRect(px + 4, py + 4, 11, 9);
      ctx.fillRect(px + 6, py + 13, 7, 3);
    }
    ctx.restore();
  }

  private drawSidebar(sim: RoguelikeSim): void {
    const ctx = this.ctx;
    ctx.fillStyle = '#171219';
    ctx.fillRect(SIDEBAR_X, 12, SIDEBAR_W, 616);
    ctx.strokeStyle = '#3b2926';
    ctx.lineWidth = 2;
    ctx.strokeRect(SIDEBAR_X, 12, SIDEBAR_W, 616);

    const x = SIDEBAR_X + 14;
    let y = 36;

    ctx.fillStyle = '#fb923c';
    ctx.font = 'bold 16px monospace';
    ctx.fillText('余烬地牢 EMBER CRYPT', x, y);
    y += 20;

    ctx.fillStyle = '#a89a90';
    ctx.font = '12px monospace';
    ctx.fillText(`第 ${sim.floor}/${3} 层 · ${sim.floorData.name}`, x, y);
    y += 18;
    ctx.fillText(`Seed: ${sim.seed}   回合: ${sim.turn}`, x, y);
    y += 22;

    // HP Bar
    const p = sim.player;
    ctx.fillStyle = '#f4ece1';
    ctx.font = 'bold 12px monospace';
    ctx.fillText(`HP  ${p.hp} / ${p.maxHp}`, x, y);
    y += 6;
    ctx.fillStyle = '#2d1c22';
    ctx.fillRect(x, y, SIDEBAR_W - 28, 12);
    const hpRatio = Math.max(0, p.hp / p.maxHp);
    ctx.fillStyle = hpRatio > 0.35 ? '#ef4444' : '#f97316';
    ctx.fillRect(x, y, Math.round((SIDEBAR_W - 28) * hpRatio), 12);
    y += 26;

    // XP Bar
    ctx.fillStyle = '#d8b4fe';
    ctx.fillText(`LV.${p.level}  XP ${p.xp} / ${p.nextLevelXp}`, x, y);
    y += 6;
    ctx.fillStyle = '#241a2e';
    ctx.fillRect(x, y, SIDEBAR_W - 28, 8);
    ctx.fillStyle = '#a855f7';
    ctx.fillRect(x, y, Math.round((SIDEBAR_W - 28) * Math.min(1, p.xp / p.nextLevelXp)), 8);
    y += 24;

    // Combat stats
    ctx.fillStyle = '#f4ece1';
    ctx.font = '12px monospace';
    ctx.fillText(`攻击 ATK: ${p.atk}  防御 DEF: ${p.def}`, x, y);
    y += 18;
    ctx.fillStyle = '#93c5fd';
    ctx.fillText(`武器: ${p.weaponName} (+${p.weaponBonus})`, x, y);
    y += 18;
    ctx.fillText(`防具: ${p.armorName} (+${p.armorBonus})`, x, y);
    y += 24;

    // Inventory
    ctx.fillStyle = '#fde68a';
    ctx.font = 'bold 12px monospace';
    ctx.fillText('消耗品背包', x, y);
    y += 18;
    ctx.font = '12px monospace';
    ctx.fillStyle = '#f472b6';
    ctx.fillText(`[1] 余烬药水: ${sim.inventory.potions}/${sim.inventory.maxPotions} (+35HP)`, x, y);
    y += 18;
    ctx.fillStyle = '#fbbf24';
    ctx.fillText(`[2] 余烬炸弹: ${sim.inventory.bombs}/${sim.inventory.maxBombs} (18AoE)`, x, y);
    y += 24;

    // Score & Kills
    ctx.fillStyle = '#86efac';
    ctx.fillText(`积分: ${sim.score}   击杀: ${sim.kills}`, x, y);
    y += 18;
    ctx.fillStyle = '#a89a90';
    ctx.fillText(`本层余敌: ${sim.floorData.enemies.length}   音效: ${sim.muted ? '关' : '开'}`, x, y);
    y += 26;

    // Minimap
    ctx.fillStyle = '#fde68a';
    ctx.font = 'bold 12px monospace';
    ctx.fillText('地牢小地图', x, y);
    y += 8;
    const cell = 5;
    const mmW = sim.floorData.width * cell;
    const mmH = sim.floorData.height * cell;
    ctx.fillStyle = '#09070b';
    ctx.fillRect(x, y, mmW, mmH);
    ctx.strokeStyle = '#3b2926';
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, mmW, mmH);

    for (let gy = 0; gy < sim.floorData.height; gy += 1) {
      for (let gx = 0; gx < sim.floorData.width; gx += 1) {
        const idx = gy * sim.floorData.width + gx;
        if (!sim.explored[idx]) continue;
        const t = sim.floorData.tiles[idx];
        if (t === 0) continue;
        ctx.fillStyle = t === 2 ? '#fbbf24' : sim.visible[idx] ? '#6b5a63' : '#2e2630';
        ctx.fillRect(x + gx * cell, y + gy * cell, cell, cell);
      }
    }
    for (const e of sim.floorData.enemies) {
      if (!sim.visible[e.y * sim.floorData.width + e.x]) continue;
      ctx.fillStyle = e.isBoss ? '#ff3d5a' : '#f87171';
      ctx.fillRect(x + e.x * cell, y + e.y * cell, cell, cell);
    }
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(x + p.x * cell, y + p.y * cell, cell, cell);

    y += mmH + 22;
    ctx.fillStyle = '#9ca3af';
    ctx.font = '11px monospace';
    ctx.fillText('图例: 蓝=勇者 金=楼梯 红=敌', x, y);
    y += 16;
    ctx.fillText('粉=药水 橙=炸弹 紫/青=装备', x, y);
  }

  private drawLogPanel(sim: RoguelikeSim): void {
    const ctx = this.ctx;
    ctx.fillStyle = '#141016';
    ctx.fillRect(MAP_ORIGIN_X, LOG_Y, LOG_W, LOG_H);
    ctx.strokeStyle = '#3b2926';
    ctx.lineWidth = 2;
    ctx.strokeRect(MAP_ORIGIN_X, LOG_Y, LOG_W, LOG_H);

    ctx.fillStyle = '#fb923c';
    ctx.font = 'bold 12px monospace';
    ctx.fillText('地牢战报', MAP_ORIGIN_X + 10, LOG_Y + 18);

    ctx.font = '12px monospace';
    const maxLines = 5;
    for (let i = 0; i < Math.min(maxLines, sim.logs.length); i += 1) {
      ctx.fillStyle = i === 0 ? '#fef3c7' : '#a89a90';
      ctx.fillText(`• ${sim.logs[i]}`, MAP_ORIGIN_X + 10, LOG_Y + 36 + i * 16);
    }
  }

  private drawOverlay(title: string, subtitle: string, lines: string[], cta: string, accent: string): void {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(8, 6, 10, 0.80)';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    const boxW = 640;
    const boxH = 310;
    const bx = (CANVAS_W - boxW) / 2;
    const by = (CANVAS_H - boxH) / 2;

    ctx.fillStyle = '#18121a';
    ctx.fillRect(bx, by, boxW, boxH);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.strokeRect(bx, by, boxW, boxH);

    ctx.textAlign = 'center';
    ctx.fillStyle = accent;
    ctx.font = 'bold 34px monospace';
    ctx.fillText(title, CANVAS_W / 2, by + 64);

    ctx.fillStyle = '#d6c8bc';
    ctx.font = '14px monospace';
    ctx.fillText(subtitle, CANVAS_W / 2, by + 94);

    ctx.fillStyle = '#f4ece1';
    ctx.font = '13px monospace';
    lines.forEach((line, idx) => {
      ctx.fillText(line, CANVAS_W / 2, by + 138 + idx * 26);
    });

    ctx.fillStyle = accent;
    ctx.font = 'bold 15px monospace';
    ctx.fillText(cta, CANVAS_W / 2, by + boxH - 28);
    ctx.textAlign = 'left';
  }
}
