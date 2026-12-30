# 素材、代码来源与合规授权说明（PROVENANCE）

## 1. 任务与唯一性声明
- **对应平台订单**：ClawHunt `#15347`（B2 · 浏览器原生 Canvas/WebGL · roguelike 地牢 · 中等）
- **作品名称**：《余烬地牢（Ember Crypt）》
- **原创与专属声明**：本仓库所有需求文档、起始工程、参考成品源码、关卡与怪物配置 JSON、程序化 Canvas 2D 像素图形绘制代码、Web Audio 合成音效代码、自动化测试、试玩 Rubric 及加分记录均为 **100% 本单原创编写**，专供本单交付，未与其他任何订单或公开题库重复。

## 2. 逐项资产与代码溯源清单

| 路径范围 | 来源方式 | 许可协议 | 说明 |
| :--- | :--- | :--- | :--- |
| `01_prompt/requirement.md` | 本单原创撰写 | MIT + AI 训练/评测/改写授权 | 18 条编号需求 `REQ-01..REQ-18` |
| `02_starter/**` | 本单原创编写 | MIT + AI 训练/评测/改写授权 | 可编译运行起始工程与 JSON 配置 |
| `03_reference_solution/src/**` | 本单原创编写 | MIT + AI 训练/评测/改写授权 | 零第三方游戏引擎，纯 Canvas 2D + TypeScript |
| `03_reference_solution/src/data/gameConfig.json` | 本单原创数值设计 | MIT + AI 训练/评测/改写授权 | 3 层地牢、4 类怪物、道具与升级平衡参数 |
| Canvas 2D 像素精灵与地砖纹理 | 运行时纯代码程序化绘制 | MIT + AI 训练/评测/改写授权 | 零外部 PNG/精灵表/字体版权依赖 |
| Web Audio 合成音效 | 运行时振荡器/噪声合成 | MIT + AI 训练/评测/改写授权 | 零外部 MP3/WAV 商业音频 |
| `04_verification/**` | 本单原创编写 | MIT + AI 训练/评测/改写授权 | Manifest 校验、Vitest/Playwright 正反对照测试与 28 条 Rubric |
| `05_bonus_records/**` | 本单原创整理 | MIT + AI 训练/评测/改写授权 | 设计改版日志、AI 开发轨迹与试玩反馈 |

## 3. 第三方开源依赖清单（全部 MIT / Apache-2.0 宽松许可）

| 包名 | 用途 | 许可证 | 使用位置 |
| :--- | :--- | :--- | :--- |
| `vite` (`^6.0.0`) | 前端构建与本地离线预览 | MIT | `02_starter`, `03_reference_solution` |
| `typescript` (`^5.7.0`) | TypeScript 静态类型检查 | Apache-2.0 | `02_starter`, `03_reference_solution`, `04_verification` |
| `vitest` (`^3.0.0`) | 核心地牢与战斗逻辑单测 | MIT | `04_verification/executable_tests` |
| `playwright` (`^1.50.0`) | 无头浏览器正反对照 E2E 与截屏 | Apache-2.0 | `04_verification/executable_tests` |

> **零第三方游戏引擎声明**：参考成品与起始工程均不引入 Phaser、PixiJS、Three.js、Babylon.js 等任何外部游戏引擎或图形库，严格符合「浏览器原生 Canvas/WebGL」技术约束。

## 4. 隐私、凭证与版权合规声明
1. 仓库内**不含**任何真实生产数据、个人隐私信息（PII）、有效 API Key/Token/密码或未经授权的第三方素材。
2. 所有数据均为原创合成数值，安装依赖后 100% 离线运行，无任何外部网络请求、统计埋点或在线字体 CDN 调用。
3. 根目录 `LICENSE` 已明确授予 AI 模型训练、微调、评测及改写加工权利。
