<div align="center">

# CastWeave

### 让故事有脉络，让人物有联系。

**Every Character Has a Story. Every Story Has a Connection.**

<p>
  一款面向小说创作者的人物关系管理与可视化工具。<br/>
  以人物、群体和关系为线索，将零散设定编织成清晰直观的故事关系图谱。
</p>

<img src="./img/CastWeave-README-banner-v2.png" alt="CastWeave — 小说人物关系可视化工作台" width="100%" />

<p><strong>梳理人物，连接故事，编织属于你的世界。</strong></p>

</div>

---

> **CastWeave 不只是人物关系图。**
> 它帮助你持续整理人物档案、组织角色群体、梳理人物关系，并在可视化画布中自由探索故事世界。

<details>
<summary><strong>项目更名说明</strong></summary>

项目原名 **NovelMap**，于 2026-12-01 更名为 **CastWeave**。为兼容已有本地数据，内部 IndexedDB 数据库与 `localStorage['novelmap:*']` 键沿用旧名；本次仅调整显示名称与应用名称。

</details>

> <strong>项目进度 · 阶段 8 已验收</strong><br/>
> 阶段 0–8 全部完成并通过验收（2026-12-02）。首版到此收官，后续维护另行启动。<br/>
> 查看详细记录：[项目进展记录](./docs/progress.md)。

---

## 快速开始

环境要求：Node ≥ 20.19（本次验证使用 Node 24.15.0 / npm 11.12.1）。

```bash
npm install

npm run dev        # 开发服务器 http://localhost:5173
npm run build      # 类型检查 + 生产构建（输出 dist/）
npm run preview    # 预览生产构建 http://localhost:4173
npm test           # Vitest（214 用例）
npm run test:e2e   # Playwright E2E（需本机 Chrome，先构建再预览）
npm run typecheck  # tsc --noEmit
npm run lint       # ESLint 10
npm run format     # Prettier 格式化

npm run desktop:dev    # 桌面端开发（需要 Rust 工具链）
npm run desktop:build  # 构建 Windows 安装包（NSIS）
npm run desktop:build:signed  # 带签名构建（需证书，见 docs/signing.md）
npm run release:checksums     # 生成 SHA256SUMS.txt
npm run test:desktop   # 对已安装的桌面端做黑盒冒烟
```

桌面端构建环境：Rust stable、VS 2022 C++ 工具链、Windows SDK 与 WebView2；
详见 [`docs/desktop.md`](./docs/desktop.md)。

## Windows 桌面版

当前版本 **v0.1.2**（2026-12-03 发布）。从
[GitHub Releases](https://github.com/dawn070/CastWeave/releases/latest) 下载
`CastWeave_0.1.2_x64-setup.exe` 和 `SHA256SUMS.txt`，双击安装。安装包目前**未做代码签名**，
Windows 可能先弹出「Windows 已保护你的电脑 / 发布者未知」。

**当前未签名版本在部分电脑上需要以管理员身份运行：**

1. 先点提示中的 **「仍要运行」**；
2. 如果直接双击仍无法打开，请右键 `castweave.exe` 或开始菜单快捷方式 →
   **以管理员身份运行**。以管理员方式启动可以绕过 SmartScreen；
   程序本身并不要求管理员权限，这是未签名版本的临时解决办法。

安装目录为 `%LOCALAPPDATA%\CastWeave`，数据保存在 `%LOCALAPPDATA%\com.castweave.app`，
卸载不会删除数据；备份与迁移见 [`docs/desktop.md`](./docs/desktop.md)。
下载后可校验：

```powershell
Get-FileHash .\CastWeave_0.1.2_x64-setup.exe -Algorithm SHA256
Get-Content .\SHA256SUMS.txt
```

## 当前功能（首版 · 阶段 8 已验收）

- **桌面端（Windows）**：Tauri 2 安装包（约 3.12 MiB），复用同一套前端与 IndexedDB 数据；
  原生「打开 / 另存为」对话框，`.castweave` 文件关联（双击打开、单实例转交）。
- **项目管理**：左栏「当前项目」打开项目菜单，可新建、切换、重命名、删除小说项目；
  一个项目对应一本小说，数据完全隔离；删除前二次确认并自动备份。启动时恢复上次打开的项目。
- **外观**：浅色 / 深色 / 跟随系统三态切换，选择保存在本机；顶栏、左栏、浮动层使用克制的半透明材质，
  画布保持清晰；支持系统「减少动效 / 减少透明度 / 提高对比度」设置。
  启动时先显示轻量骨架屏，再进入画布。
- **左栏**：可一键收起为 64 px 图标栏（状态记住）；项目菜单、姓名/别名搜索、群体列表（主群体人数）、
  人物列表拆「已分组 / 未分组」。两处「+」可就地输入名称，回车创建、Esc 取消；
  点击人物或搜索回车会把画布定位到该人物并高亮。
- **中栏**：React Flow 关系画布。
  - 自动布局：群体内 ELK `stress` 排布，群体之间按关系权重打包成多列；群体形成极淡的虚线区域。
  - 拖动人物调整位置，松手后位置被记住（`pinned`）；拖群体标题条可整组移动。
  - ctrl+点击人物或群体标题条可多选，多选后拖动其中任一项会一起移动。
  - 「重新自动布局」不会移动手动调过的节点（含整组拖动过的群体）。
  - 群体可折叠为卡片（成员与相关关系线隐藏），点击卡片展开。
  - 关系边显示类型标签，有向关系带箭头；端点自动接在两张卡片最近的一条边上
    （上 / 下 / 左 / 右均可），标签会自动避让节点与其它标签；
    跨群体关系画在上层、描边更深。拖动卡片时端点实时跟随。
  - 底部浮动工具栏：缩小 / 缩放百分比（点击重置 100%）/ 放大 / 适应视图 / 重新自动布局 /
    **导出图片**（SVG / PNG，可选浅色或深色配色）/ 操作说明。
  - 从人物右侧圆点拖到另一人物，可打开预填两端的新建关系弹窗。
- **右栏**：浮动 inspector（材质 + 阴影）/ 项目概览 / 人物详情 / 人物编辑 / 群体详情 /
  群体编辑 / 关系详情。
  - 人物：姓名、可选性别（卡片显示 ♂ / ♀）、别名标签、多群体归属、关联关系列表、简介、备注。
  - 关系：预设 19 类（家庭 / 社会 / 婚姻 / 其他）或自定义类型、有向 / 无向、备注；
    两端性别已知时，自动禁用不可能的类型（如男–男不能夫妻 / 父女）。
    数据格式 v2（v1 项目自动迁移）。
  - 群体：名称、类型、颜色、成员增删、画布上折叠 / 展开（开关）。
  - 删除人物会级联删除其关系与坐标；删除群体只解除归属。
- **本地保存**：修改自动写入浏览器 IndexedDB，刷新或重开浏览器后恢复（含节点位置、视口、折叠状态）；
  顶栏显示「已保存 10:09 / 保存中 / 保存失败 / 读取失败」。首次启动载入内置示例项目
  《你杀了谁》（5 群体 / 20 人物 / 18 条关系），顶栏与画布标注「示例」，可直接编辑或新建空白项目。
- **快捷操作**：选中关系线或单个人物按 `Delete` 直接删除；选中群体或多个人物会先弹窗确认；
  `Ctrl+Z`（macOS `Cmd+Z`）撤回上一步修改（创建、编辑、删除、成员变更、拖动、重新布局）。
  撤销栈保留最近 50 步，刷新或导入后清空。
- **备份与导入导出**：顶栏「导出」下载完整项目 JSON；「导入」先校验再替换当前项目，
  替换前自动备份；损坏文件会列出具体错误且不改动当前项目。
- 设计系统见 [设计系统说明](./docs/architecture/design-system.md)；
  数据备份与恢复流程见 [数据备份说明](./docs/architecture/data-backup.md)；
  布局策略见 [布局策略](./docs/architecture/layout-strategy.md)。

## 技术栈

| 层 | 选型 | 版本 |
|---|---|---|
| 构建 | Vite | 8.3 |
| 框架 | React + TypeScript | 19.3 / 5.9 |
| 样式 | Tailwind CSS（`@tailwindcss/vite`）+ 设计 token | 4.3 |
| 字体 | Inter Variable（`@fontsource-variable/inter`，OFL-1.1，自托管） | 5.3 |
| 状态 | Zustand | 5.1 |
| 图谱 | React Flow（`@xyflow/react`） | 13.0 |
| 自动布局 | ELK（`elkjs`，动态 import，`stress`） | 0.12 |
| 持久化 | Dexie / IndexedDB | 4.4 |
| 桌面端 | Tauri 2（`@tauri-apps/api` / CLI）、NSIS 安装包 | 2.13 |
| 桌面文件 | Tauri `plugin-dialog` + 自定义 Rust 命令（不开放 fs 插件） | 2.9 |
| UI | shadcn 约定 + Radix 原语（Dialog / AlertDialog / Select / Popover / Switch / Label）、Sonner | — |
| 测试 | Vitest + Testing Library + jsdom + fake-indexeddb | 5.1 / 16.3 / 31 / 6.2 |
| E2E | Playwright（使用本机 Chrome / Edge，不下载浏览器） | 1.65 |
| 检查 | ESLint 10（flat config）+ Prettier 3.10 | — |

布局按 [技术选型决策](./docs/architecture/technical-decisions.md) 使用 ELK `stress`；
持久化使用 Dexie 多项目文档（`projects` 一行一个项目快照，活跃项目 ID 存 localStorage），
备份表与恢复流程见 [数据备份说明](./docs/architecture/data-backup.md)。
部署方式见 [部署说明](./docs/deployment.md)：`dist/` 可直接放在任意静态托管，也提供 Nginx / Docker 配置。

## 目录

```text
.
├── CastWeave-开发任务书.md        # 需求与分阶段计划（V1.1）
├── components.json               # shadcn CLI 配置
├── package.json                  # dev / build / test / desktop / release:* 脚本
├── vite.config.ts                # React + Tailwind 插件、@ 别名、分包、Vitest
├── playwright.config.ts          # E2E：本机 Chrome、先构建再预览
├── tsconfig.json                 # 严格模式 + 路径别名（含 e2e）
├── eslint.config.js / .prettierrc.json
├── src/
│   ├── app/App.tsx               # 三栏壳层 + 主题同步 + Toaster + 未保存弹窗
│   ├── components/
│   │   ├── layout/               # 顶栏、字标、主题切换、可收起左栏、项目菜单、浮动 inspector
│   │   ├── graph/                # React Flow 画布、节点、边、导出菜单
│   │   ├── data/                 # JSON 导入导出、保存状态
│   │   ├── person/               # 人物详情、编辑表单、别名、群体归属
│   │   ├── group/                # 群体详情与编辑表单
│   │   ├── relation/             # 关系弹窗、关系详情
│   │   ├── common/               # 确认弹窗、表单字段、区块
│   │   └── ui/                   # Button / Input / Badge / Dialog / Select / Popover / Switch / 分段控件
│   ├── database/                 # Dexie 表、项目仓库、活跃项目、自动保存与恢复（唯一访问 IndexedDB 的层）
│   ├── services/                 # project-snapshot（整体快照）、project-library（多项目管理）
│   ├── data/mock-data.ts         # 内置示例项目（20 人物 / 5 群体 / 18 关系）
│   ├── lib/                      # id / drafts / validation / relations / graph-layout /
│   │                             #   auto-layout / layout-elk / node-placement / person-query /
│   │                             #   project-file / group-palette / svg-export / image-export /
│   │                             #   download / desktop（Tauri 桥接）
│   ├── stores/                   # project-store、ui-store、persistence-store、theme-store
│   ├── test/                     # Vitest setup、store 重置、30/5/40 验收数据
│   ├── types/models.ts           # Project / Person / Group / Relation / NodeLayout
│   ├── index.css                 # 设计 token、材质、画布元素、可访问性
│   └── main.tsx                  # 先恢复本地数据再挂载
├── e2e/                          # Playwright：验收流程、真实关闭重开、Edge 冒烟、公共操作
├── scripts/                      # 桌面冒烟、Windows 签名包装、Release SHA256
├── src-tauri/                    # Tauri 2 工程：窗口、单实例、文件关联、NSIS 钩子、图标
├── deploy/                       # Nginx / Docker 静态部署配置
├── public/                       # favicon、应用图标、字标
├── docs/
│   ├── progress.md               # 项目进展（唯一进度来源）
│   ├── user-guide.md             # 用户使用说明
│   ├── deployment.md             # 构建、静态托管、Nginx、Docker、子路径
│   ├── desktop.md                # 桌面端安装、数据目录、备份、升级与卸载
│   ├── signing.md                # Windows 签名、SHA256、SignPath Foundation 流程
│   ├── testing/
│   │   └── phase-7-test-report.md # 阶段 7 测试报告
│   ├── projects/
│   │   └── youkilledwho.json     # 《你杀了谁》原著关系项目（含 PNG/SVG 导出成品）
│   ├── fixtures/
│   │   └── large-project.json    # 30 人物 / 5 群体 / 40 关系导入验收数据
│   ├── development-log/
│   │   ├── phase-1.md … phase-8.md
│   │   └── phase-{1..7}-*.png    # 布局、交互、导入导出、明暗主题、项目菜单截图
│   ├── research/
│   │   ├── competitor-research.md
│   │   ├── graph-engine-spike.md
│   │   └── screenshots/
│   └── architecture/
│       ├── design-system.md      # token、控件、画布视觉、导出、可访问性
│       ├── technical-decisions.md
│       ├── layout-strategy.md    # 布局算法、pinned 规则、稳定性、限制
│       ├── data-model.md         # 实体、不变量、操作语义、持久化与版本
│       └── data-backup.md        # 保存位置、备份方式、恢复流程、多标签页与迁移
├── spike/                        # 阶段 0 技术验证原型（独立依赖，不进生产）
└── 小说人物关系.pdf / .pptx       # 第三方版权素材：仅本地保留，不入公开仓库
```

## 文档索引

| 文档 | 内容 |
|---|---|
| [项目进展记录](./docs/progress.md) | 阶段目标、结果、时间节点、验收记录与变更日志 |
| [用户使用说明](./docs/user-guide.md) | 项目、人物、群体、关系、画布、导入导出与常见问题 |
| [部署说明](./docs/deployment.md) | 构建、静态托管、Nginx、Docker、缓存与子路径 |
| [桌面端说明](./docs/desktop.md) | 安装、数据目录、备份、升级卸载、IndexedDB 取舍 |
| [签名与发布校验](./docs/signing.md) | Windows 签名入口、SHA256、SignPath Foundation 流程 |
| [阶段 8 日志](./docs/development-log/phase-8.md) | Tauri 2 桌面端、文件关联、安装包、安装/卸载/升级验证 |
| [阶段 7 测试报告](./docs/testing/phase-7-test-report.md) | 验收场景、211 单测 / 7 E2E、性能前后对比、缺陷与限制 |
| [阶段 7 日志](./docs/development-log/phase-7.md) | 多项目管理、布局缺陷修复、性能优化、部署与 E2E |
| [设计系统](./docs/architecture/design-system.md) | token、控件、画布视觉、导出、可访问性检查清单 |
| [阶段 6 日志](./docs/development-log/phase-6.md) | 明暗主题、可收起左栏、浮动层、画布视觉、端点接最近边、导出同步、实测 |
| [《你杀了谁》关系项目](./docs/projects/youkilledwho.json) | 原著关系数据（20 人物 / 5 群体 / 18 关系），可从顶栏「导入」加载 |
| [阶段 5 日志](./docs/development-log/phase-5.md) | 持久化、自动保存、JSON 导入导出、SVG/PNG、稳定性修复 |
| [数据备份说明](./docs/architecture/data-backup.md) | 保存位置与时机、JSON 备份、自动备份恢复、多标签页、迁移 |
| [阶段 4 日志](./docs/development-log/phase-4.md) | 自动布局、群体区域与折叠、拖动、搜索定位、验收对照 |
| [布局策略](./docs/architecture/layout-strategy.md) | 两阶段布局、pinned 规则、稳定性与已知限制 |
| [阶段 3 日志](./docs/development-log/phase-3.md) | 关系模型、基础图谱、平行边、测试与浏览器实测 |
| [阶段 2 日志](./docs/development-log/phase-2.md) | 人物/群体实现、决策、测试、浏览器实测与风险 |
| [数据模型](./docs/architecture/data-model.md) | Project / Person / Group / Relation / NodeLayout、不变量、操作语义、持久化 |
| [阶段 1 日志](./docs/development-log/phase-1.md) | 工程初始化、三栏布局、验收记录 |
| [竞品调研报告](./docs/research/competitor-research.md) | 11 个同类项目的功能、许可证、维护状态 |
| [图引擎验证报告](./docs/research/graph-engine-spike.md) | React Flow / Cytoscape / G6 的实测对比 |
| [技术选型决策](./docs/architecture/technical-decisions.md) | 引擎、布局、分组、坐标、避免重排、桌面复用、备份迁移 |

## 阶段 0 原型（保留）

阶段 0 的三引擎技术验证原型在 `spike/`，拥有独立依赖，不参与生产构建：

```bash
cd spike
npm install
npm run dev        # http://localhost:5180
```

## 开源与许可

本项目以 **MIT** 许可证开源，详见 [LICENSE](./LICENSE)。

示例项目 `docs/projects/youkilledwho.*` 与开发日志截图中的角色名、关系数据仅用于功能演示；
《你杀了谁》及其角色版权归原作者所有。用户提供的原著 PDF / PPTX 不包含在仓库中。

第三方依赖遵循各自许可证：React / React Flow / Radix / Tailwind（MIT）、Dexie（Apache-2.0）、
ELK.js（EPL-2.0）、Inter（OFL-1.1）、Lucide（ISC）。

## 贡献

欢迎提交 Issue / PR。提交前请运行：

```bash
npm run typecheck && npm run lint && npm test && npm run build
```

涉及数据格式的改动需要同时更新 `schemaVersion` 与迁移链，并补充测试。

## 下一步

阶段 8（桌面端扩展）已于 **2026-12-02** 验收通过，阶段 0–8 首版全部收官。

项目暂时告一段落，后续维护需重新启动。可选的维护事项：

- 代码签名：本地证书用 `npm run desktop:build:signed`；免费开源签名的完整流程见
  [`docs/signing.md`](./docs/signing.md)（SignPath Foundation 暂未申请）。
- 发布新版本：`v0.1.2` 已于 2026-12-03 发布（安装包 + `SHA256SUMS.txt`），
  修复内置示例项目首次打开时没有关系连线的问题；后续版本按
  [项目进展记录](./docs/progress.md) 与 [`docs/signing.md`](./docs/signing.md)
  中的流程构建、校验并发布。
- Windows 10 实机验证与自动更新（当前均未做）。
