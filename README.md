# 《余烬地牢（Ember Crypt）》— B2 浏览器原生 Canvas/WebGL Roguelike 地牢开发评测题

- **对应任务**：ClawHunt `#15347`（B2 · 浏览器原生 Canvas/WebGL · roguelike 地牢 · 中等）
- **技术栈**：纯原生 TypeScript + HTML5 Canvas 2D + Vite（零第三方游戏引擎依赖）+ Vitest + Playwright
- **核心特性**：`?seed=42` 确定性 `mulberry32` 伪随机、3 层 BSP 连通地牢生成、对称阴影投射战争迷雾（FOV）、4 类差异化怪物与第 3 层 Boss AI、装备/药水/余烬炸弹背包、升级成长、永久死亡与重开、正反对照自动化验收套件与 28 条二元 Rubric。

## 目录结构

```text
b2-15347-canvas-ember-crypt/
├── README.md
├── LICENSE
├── PROVENANCE.md
├── 01_prompt/
│   └── requirement.md              # 18 条编号需求 REQ-01..REQ-18
├── 02_starter/                     # 可构建启动的起始工程（核心玩法留空，用于反对照测试）
├── 03_reference_solution/          # 完整可玩参考成品 + BUILD_AND_RUN.md
├── 04_verification/
│   ├── verify_manifest.mjs         # 四要素结构与 JSON Schema 校验 + SHA-256 清单生成
│   ├── executable_tests/           # Vitest 逻辑单测 + Playwright 无头正反对照 E2E
│   └── agent_playtest/             # 按键手册、3 阶段试玩目标、28 条绑定 req_id 二元 Rubric
├── 05_bonus_records/               # 设计改版记录 v0.1->v1.0、AI 开发轨迹、试玩反馈
└── evidence/                       # 实跑报告 verify_report.json、构建测试日志、SHA-256 与 4 张实跑 PNG 截图
```

## 快速四步复现验证（离线零外部依赖）

前置环境：`Node.js >= 20 LTS`（含 `npm`）。

```bash
# 1. 校验四要素齐全与数据 Schema，生成 SHA-256 清单
node 04_verification/verify_manifest.mjs

# 2. 验证起始工程与参考成品均可干净安装、类型检查与构建（退出码均为 0）
cd 02_starter && npm ci && npm run build && npx tsc --noEmit && cd ..
cd 03_reference_solution && npm ci && npm run build && npx tsc --noEmit && cd ..

# 3. 运行 Vitest 核心规则单测 + Playwright 无头正反对照 E2E（?seed=42）
cd 04_verification/executable_tests && npm ci
npm run test:unit
npm run test:e2e -- --target=reference
npm run test:e2e -- --target=starter   # 反对照：预期空工程玩法断言失败，证明测试无空过
```

如需本地试玩参考成品：

```bash
cd 03_reference_solution && npm run preview -- --port 4173
# 浏览器打开 http://127.0.0.1:4173/?seed=42
```
