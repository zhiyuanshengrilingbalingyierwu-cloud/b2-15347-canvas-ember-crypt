# AI 开发轨迹摘要（Ember Crypt）

1. **需求拆解与架构分层（阶段 1）**：将「零框架浏览器原生 Canvas 2D Roguelike」拆解为 18 条可量化验证需求（`REQ-01..REQ-18`），规划纯逻辑层（`BspGen.ts`, `fov.ts`, `RoguelikeSim.ts`）、程序化渲染层（`DungeonRenderer.ts`）、Web Audio 合成层（`SynthAudio.ts`）与只读状态观测桥（`window.__GAME_STATE__`）。
2. **核心确定性内核实现（阶段 2）**：实现 `mulberry32` 伪随机、4 层深度 BSP 空间划分 + BFS 连通硬校验、墙体遮挡 FOV、4 种怪物差异化 AI（含 Boss 蓄力预警新星）、装备与消耗品系统及 3 层推进/永久死亡闭环。
3. **程序化像素渲染与双工程构建（阶段 3）**：纯代码绘制石墙/地砖/火光衰减、勇者与 4 类怪物像素精灵、小地图与四态覆盖层；同步构建可编译运行的 `02_starter` 起始工程作为评测起点与反对照基线。
4. **自动化验收闭环与视觉核验（阶段 4）**：编写 `verify_manifest.mjs`、Vitest 单元套件与 Playwright 正反对照无头 E2E，在本地干净环境完整跑通构建、单测、正对照全绿、反对照预期失败与 4 张实跑 PNG 截图人工视觉复核。
