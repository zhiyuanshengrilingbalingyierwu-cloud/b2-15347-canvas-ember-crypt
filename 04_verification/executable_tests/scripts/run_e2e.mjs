import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../..');

const targetArg = process.argv.find((a) => a.startsWith('--target='));
const target = targetArg ? targetArg.split('=')[1] : 'reference';
if (target !== 'reference' && target !== 'starter') {
  console.error('Usage: node scripts/run_e2e.mjs --target=reference|starter');
  process.exit(2);
}

const distDir = path.join(repoRoot, target === 'reference' ? '03_reference_solution/dist' : '02_starter/dist');
if (!fs.existsSync(path.join(distDir, 'index.html'))) {
  console.error(`Missing built dist directory: ${distDir}. Run npm run build first.`);
  process.exit(2);
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml'
};

function startStaticServer(rootDir) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      const filePath = path.join(rootDir, urlPath === '/' ? 'index.html' : urlPath);
      if (!filePath.startsWith(rootDir) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        res.writeHead(404);
        res.end('Not Found');
        return;
      }
      const ext = path.extname(filePath);
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, port: addr.port });
    });
  });
}

async function launchBrowser() {
  const args = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
  try {
    return await chromium.launch({ headless: true, args });
  } catch {
    // Fallback to installed Chrome if Playwright bundled browser is not downloaded
    return await chromium.launch({ headless: true, channel: 'chrome', args });
  }
}

async function computeCanvasVariance(page) {
  return await page.evaluate(() => {
    const c = document.getElementById('game-canvas');
    if (!c) return 0;
    const ctx = c.getContext('2d');
    if (!ctx) return 0;
    const data = ctx.getImageData(0, 0, c.width, c.height).data;
    let sum = 0;
    let sumSq = 0;
    let n = 0;
    for (let i = 0; i < data.length; i += 16) {
      const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      sum += lum;
      sumSq += lum * lum;
      n += 1;
    }
    const mean = sum / n;
    return sumSq / n - mean * mean;
  });
}

function assert(cond, msg, checks) {
  checks.push({ check: msg, passed: Boolean(cond) });
  if (!cond) {
    throw new Error(`ASSERTION FAILED: ${msg}`);
  }
}

const { server, port } = await startStaticServer(distDir);
const browser = await launchBrowser();
const consoleErrors = [];
const pageErrors = [];
const checks = [];
const evidenceDir = path.join(repoRoot, 'evidence');
fs.mkdirSync(evidenceDir, { recursive: true });

try {
  const page = await browser.newPage({ viewport: { width: 1024, height: 740 } });
  page.on('console', (m) => {
    if (m.type() === 'error') consoleErrors.push(m.text());
  });
  page.on('pageerror', (err) => pageErrors.push(String(err)));

  await page.goto(`http://127.0.0.1:${port}/?seed=42`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(250);

  const initState = await page.evaluate(() => window.__GAME_STATE__);
  const titleVariance = await computeCanvasVariance(page);

  if (target === 'reference') {
    await page.screenshot({ path: path.join(evidenceDir, '01_title.png') });
  }

  assert(
    consoleErrors.length === 0 && pageErrors.length === 0,
    `REQ-01: Zero console/page errors on boot (console=${JSON.stringify(consoleErrors)}, page=${JSON.stringify(pageErrors)})`,
    checks
  );
  assert(titleVariance > 100, `REQ-01: Canvas non-black variance > 100 (actual=${titleVariance.toFixed(1)})`, checks);
  assert(initState && initState.mode === 'title' && initState.seed === 42, 'REQ-01/REQ-18: Title mode with seed=42', checks);

  // Start game via Enter
  await page.keyboard.press('Enter');
  await page.waitForTimeout(150);
  const startState = await page.evaluate(() => window.__GAME_STATE__);
  assert(startState.mode === 'playing' && startState.floor === 1, 'REQ-01: Enter transitions to Floor 1 playing', checks);
  assert(startState.exploredCount > 0 && startState.visibleCount > 0, 'REQ-05: FOV active on spawn', checks);

  // Explore via preset keyboard steps to uncover new FOV tiles & pick up spawn-room item
  const dirs = ['KeyD', 'KeyD', 'KeyS', 'KeyS', 'KeyA', 'KeyA', 'KeyW', 'KeyD', 'KeyS', 'KeyD', 'KeyD', 'KeyS'];
  for (const k of dirs) {
    await page.keyboard.press(k);
    await page.waitForTimeout(45);
  }
  const exploreState = await page.evaluate(() => window.__GAME_STATE__);
  assert(exploreState.turn > 0, `REQ-06: Keyboard movement advances turns (turn=${exploreState.turn})`, checks);
  assert(exploreState.exploredCount >= startState.exploredCount, 'REQ-05: Exploration expands/maintains FOV memory', checks);

  if (target === 'reference') {
    await page.screenshot({ path: path.join(evidenceDir, '02_fov_explore.png') });
  }

  // Test pause (P) blocks movement, resume (P) restores movement
  await page.keyboard.press('KeyP');
  await page.waitForTimeout(60);
  const pausedState = await page.evaluate(() => window.__GAME_STATE__);
  assert(pausedState.mode === 'paused', 'REQ-15: P key pauses game', checks);
  await page.keyboard.press('Space');
  const stillPaused = await page.evaluate(() => window.__GAME_STATE__);
  assert(stillPaused.turn === pausedState.turn, 'REQ-15: Input blocked while paused', checks);
  await page.keyboard.press('KeyP');
  await page.waitForTimeout(60);

function bfsNextStep(tiles, w, h, sx, sy, tx, ty) {
  const start = sy * w + sx;
  const goal = ty * w + tx;
  if (start === goal) return null;
  const q = [start];
  const parent = new Int32Array(w * h).fill(-1);
  parent[start] = start;
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1]
  ];
  while (q.length > 0) {
    const cur = q.shift();
    if (cur === goal) break;
    const cx = cur % w;
    const cy = Math.floor(cur / w);
    for (const [dx, dy] of dirs) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx <= 0 || ny <= 0 || nx >= w - 1 || ny >= h - 1) continue;
      const nIdx = ny * w + nx;
      if (tiles[nIdx] !== 0 && parent[nIdx] === -1) {
        parent[nIdx] = cur;
        q.push(nIdx);
      }
    }
  }
  if (parent[goal] === -1) return null;
  let step = goal;
  while (parent[step] !== start) {
    step = parent[step];
  }
  const nx = step % w;
  const ny = Math.floor(step / w);
  if (nx > sx) return 'KeyD';
  if (nx < sx) return 'KeyA';
  if (ny > sy) return 'KeyS';
  return 'KeyW';
}

  // Test bomb usage + REAL enemy melee combat + kill + potion healing via BFS pathfinding!
  let usedBombInCombat = false;
  let usedPotionInCombat = false;
  for (let step = 0; step < 90; step += 1) {
    const st = await page.evaluate(() => window.__GAME_STATE__);
    if (st.mode !== 'playing' || st.enemies.length === 0) break;
    // Pick nearest alive enemy
    const sorted = [...st.enemies].sort(
      (a, b) =>
        Math.abs(a.x - st.player.x) + Math.abs(a.y - st.player.y) - (Math.abs(b.x - st.player.x) + Math.abs(b.y - st.player.y))
    );
    const foe = sorted[0];
    const cheb = Math.max(Math.abs(foe.x - st.player.x), Math.abs(foe.y - st.player.y));
    if (!usedBombInCombat && cheb <= 2 && st.inventory.bombs > 0) {
      await page.keyboard.press('Digit2');
      usedBombInCombat = true;
      await page.waitForTimeout(60);
      continue;
    }
    if (!usedPotionInCombat && st.player.hp < st.player.maxHp - 10 && st.inventory.potions > 0) {
      await page.keyboard.press('Digit1');
      usedPotionInCombat = true;
      await page.waitForTimeout(60);
      continue;
    }
    const key = bfsNextStep(st.tiles, st.width, st.height, st.player.x, st.player.y, foe.x, foe.y);
    if (!key) break;
    await page.keyboard.press(key);
    await page.waitForTimeout(35);
    const afterStep = await page.evaluate(() => window.__GAME_STATE__);
    if (afterStep.kills >= 1 && usedBombInCombat) {
      break;
    }
  }
  const combatState = await page.evaluate(() => window.__GAME_STATE__);
  assert(usedBombInCombat && combatState.kills >= 1 && combatState.score > 0, `REQ-07/REQ-10: Real combat kill + bomb hit achieved (kills=${combatState.kills}, score=${combatState.score})`, checks);

  if (target === 'reference') {
    await page.screenshot({ path: path.join(evidenceDir, '03_combat_inventory.png') });
  }

  // Trigger REAL permadeath gameover by standing next to an enemy and pressing Space until HP == 0
  for (let step = 0; step < 120; step += 1) {
    const st = await page.evaluate(() => window.__GAME_STATE__);
    if (st.mode === 'gameover') break;
    if (st.enemies.length === 0) break;
    const sorted = [...st.enemies].sort(
      (a, b) =>
        Math.abs(a.x - st.player.x) + Math.abs(a.y - st.player.y) - (Math.abs(b.x - st.player.x) + Math.abs(b.y - st.player.y))
    );
    const foe = sorted[0];
    const dist = Math.abs(foe.x - st.player.x) + Math.abs(foe.y - st.player.y);
    if (dist <= 1) {
      await page.keyboard.press('Space');
    } else {
      const key = bfsNextStep(st.tiles, st.width, st.height, st.player.x, st.player.y, foe.x, foe.y);
      await page.keyboard.press(key || 'Space');
    }
    await page.waitForTimeout(25);
  }
  const deadState = await page.evaluate(() => window.__GAME_STATE__);
  assert(deadState.mode === 'gameover' && deadState.player.hp === 0, `REQ-14: Real permadeath gameover reached (mode=${deadState.mode}, hp=${deadState.player.hp})`, checks);

  if (target === 'reference') {
    await page.screenshot({ path: path.join(evidenceDir, '04_gameover_restart.png') });
  }

  // Test full restart via R key resets floor=1, turn=0, score=0, kills=0, full HP
  await page.keyboard.press('KeyR');
  await page.waitForTimeout(150);
  const resetState = await page.evaluate(() => window.__GAME_STATE__);
  assert(
    resetState.mode === 'playing' &&
      resetState.floor === 1 &&
      resetState.turn === 0 &&
      resetState.score === 0 &&
      resetState.kills === 0 &&
      resetState.player.hp === resetState.player.maxHp,
    'REQ-15: R key cleanly resets floor, turn, score, kills, and HP',
    checks
  );

  // Test Mute key M
  await page.keyboard.press('KeyM');
  const mutedState = await page.evaluate(() => window.__GAME_STATE__);
  assert(mutedState.muted === true, 'REQ-17: M key toggles audio mute cleanly', checks);

  assert(consoleErrors.length === 0 && pageErrors.length === 0, 'REQ-01: Zero console/page errors after full E2E', checks);

  const report = {
    problem_id: 15347,
    target,
    passed: true,
    timestamp: new Date().toISOString(),
    seed: 42,
    canvas_variance: Number(titleVariance.toFixed(2)),
    console_errors: consoleErrors,
    page_errors: pageErrors,
    checks_passed: checks.filter((c) => c.passed).length,
    checks_total: checks.length,
    checks
  };

  if (target === 'reference') {
    fs.writeFileSync(path.join(evidenceDir, 'verify_report.json'), JSON.stringify(report, null, 2) + '\n', 'utf8');
  }
  console.log(`E2E [${target}] PASSED: ${report.checks_passed}/${report.checks_total} assertions green (variance=${report.canvas_variance})`);
  await browser.close();
  server.close();
  process.exit(0);
} catch (err) {
  console.error(`E2E [${target}] FAILED (expected for --target=starter negative control):`, err.message);
  await browser.close();
  server.close();
  process.exit(1);
}
