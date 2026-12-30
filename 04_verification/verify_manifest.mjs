import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

const REQUIRED_PATHS = [
  'README.md',
  'LICENSE',
  'PROVENANCE.md',
  '01_prompt/requirement.md',
  '02_starter/package.json',
  '02_starter/src/main.ts',
  '02_starter/src/data/gameConfig.json',
  '03_reference_solution/package.json',
  '03_reference_solution/BUILD_AND_RUN.md',
  '03_reference_solution/src/dungeon/BspGen.ts',
  '03_reference_solution/src/sim/fov.ts',
  '03_reference_solution/src/sim/RoguelikeSim.ts',
  '03_reference_solution/src/render/DungeonRenderer.ts',
  '03_reference_solution/src/main.ts',
  '04_verification/verify_manifest.mjs',
  '04_verification/executable_tests/package.json',
  '04_verification/executable_tests/tests/unit.test.ts',
  '04_verification/executable_tests/scripts/run_e2e.mjs',
  '04_verification/agent_playtest/PLAYTEST_GUIDE.md',
  '04_verification/agent_playtest/rubric.json',
  '05_bonus_records/design_revisions.md',
  '05_bonus_records/ai_dev_trajectory.md',
  '05_bonus_records/playtest_feedback.md'
];

const missing = REQUIRED_PATHS.filter((rel) => !fs.existsSync(path.join(repoRoot, rel)));
if (missing.length > 0) {
  console.error('Manifest check FAILED — missing files:', missing);
  process.exit(1);
}

// Validate JSON schemas
const cfg = JSON.parse(fs.readFileSync(path.join(repoRoot, '03_reference_solution/src/data/gameConfig.json'), 'utf8'));
if (!cfg.grid || cfg.grid.maxFloors !== 3 || cfg.grid.width !== 36 || cfg.grid.height !== 26) {
  console.error('Invalid gameConfig.json grid schema');
  process.exit(1);
}
if (!cfg.monsters?.goblin || !cfg.monsters?.skeleton || !cfg.monsters?.golem || !cfg.monsters?.warden?.isBoss) {
  console.error('Invalid gameConfig.json monsters schema');
  process.exit(1);
}

const rubric = JSON.parse(fs.readFileSync(path.join(repoRoot, '04_verification/agent_playtest/rubric.json'), 'utf8'));
if (!Array.isArray(rubric.items) || rubric.items.length !== 28) {
  console.error(`Expected 28 binary rubric items, got ${rubric.items?.length}`);
  process.exit(1);
}
for (const item of rubric.items) {
  if (!item.id || !item.req_id || !item.criterion || item.type !== 'binary') {
    console.error('Invalid rubric item:', item);
    process.exit(1);
  }
}

// Verify zero third-party game engine dependencies in reference & starter
const forbiddenEngines = ['phaser', 'pixi.js', 'three', 'babylonjs', 'playcanvas'];
for (const dir of ['02_starter', '03_reference_solution']) {
  const pkg = JSON.parse(fs.readFileSync(path.join(repoRoot, dir, 'package.json'), 'utf8'));
  const deps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
  for (const eng of forbiddenEngines) {
    if (eng in deps) {
      console.error(`Forbidden game engine dependency "${eng}" found in ${dir}/package.json`);
      process.exit(1);
    }
  }
}

// Walk repo for SHA-256 manifest & PII/secret scan
const IGNORE_DIRS = new Set(['node_modules', 'dist', '.git']);
const SECRET_PATTERNS = [
  /cph_[a-f0-9]{16,}/i,
  /ghp_[A-Za-z0-9]{20,}/,
  /sk-[A-Za-z0-9]{20,}/,
  /-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----/
];

const files = [];
let secretHits = 0;

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORE_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full);
    } else {
      const rel = path.relative(repoRoot, full).replace(/\\/g, '/');
      if (rel === 'evidence/sha256_manifest.json') continue;
      const buf = fs.readFileSync(full);
      const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
      files.push({ path: rel, bytes: buf.length, sha256 });
      if (!rel.endsWith('.png') && !rel.endsWith('.zip')) {
        const text = buf.toString('utf8');
        for (const pat of SECRET_PATTERNS) {
          if (pat.test(text)) {
            console.error(`Secret pattern matched in ${rel}`);
            secretHits += 1;
          }
        }
      }
    }
  }
}

walk(repoRoot);
files.sort((a, b) => a.path.localeCompare(b.path));

if (secretHits > 0) {
  console.error(`PII/Secret scan FAILED with ${secretHits} hits`);
  process.exit(1);
}

const evidenceDir = path.join(repoRoot, 'evidence');
fs.mkdirSync(evidenceDir, { recursive: true });
const manifest = {
  problem_id: 15347,
  title: 'Ember Crypt',
  engine: 'Native HTML5 Canvas 2D',
  generated_at: new Date().toISOString(),
  required_elements_checked: REQUIRED_PATHS.length,
  rubric_items_count: rubric.items.length,
  secret_scan_hits: secretHits,
  file_count: files.length,
  files
};
fs.writeFileSync(path.join(evidenceDir, 'sha256_manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');
console.log(`verify_manifest OK: ${REQUIRED_PATHS.length} required files verified, 28 rubric items valid, 0 secret hits, ${files.length} files hashed to evidence/sha256_manifest.json`);
