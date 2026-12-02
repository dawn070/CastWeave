# CastWeave 技术选型决策

- **决策日期**：2026-11-25
- **对应任务书章节**：第三章 3.4
- **依据**：[竞品调研报告](../research/competitor-research.md)、[图引擎验证报告](../research/graph-engine-spike.md)
- **状态**：**已于 2026-11-25 20:01 获用户确认**（Q1–Q6，见 §9）

---

## 0. 结论摘要

| 决策项 | 结论 | 主要依据 |
|---|---|---|
| 图引擎 | **React Flow（`@xyflow/react`）** | 编辑型产品的交互成本最低，见 §1 |
| 布局 | **两阶段：群体锚点 + 簇内 ELK stress** | ELK 是三个方案里唯一原生理解层级子图的，见 §2 |
| 群体分组 | 数据层独立 `Group`；渲染层 React Flow 父节点；**只显示主群体**，区域尺寸由成员包围盒推导 | 见 §3 |
| 坐标保存 | `NodeLayout` 存**画布绝对坐标 + pinned**，与人物数据分离 | 见 §4 |
| 避免全图重排 | 增量放置 + 只对显式操作重排 + pinned 保护 | 见 §5 |
| 前端栈 | Vite + React 19 + TypeScript 5.9 + Zustand + Tailwind/shadcn + Dexie | 任务书初始候选，验证可行 |
| 桌面端 | **Tauri 2**（2026-12-02 确定）；复用 Web 前端，存储沿用 IndexedDB | 见 §6 |
| 导出 | **从数据模型生成 SVG/PNG**，不依赖引擎渲染 | 见 §7.1 |
| 数据版本 | `schemaVersion` + 迁移函数链 + 迁移前自动备份 | 见 §7.2 |

> 与任务书初始候选的差异：**没有差异**。React Flow + ELK.js 被验证为最适合本产品，因此不触发
> 「提出替代方案等待确认」的分支。差异只出现在两处实现细节上：布局算法用 `stress` 而非 `layered`；
> SVG 导出从「截取画布」改为「由数据生成」。

---

## 1. 为什么选 React Flow

### 1.1 决策依据

| 维度 | React Flow 13 | Cytoscape 3.35 | G6 5.1.1 |
|---|---|---|---|
| 自定义节点 | **普通 React 组件**，可以直接放表单、头像、按钮 | 样式表配置，复杂内容要靠 canvas 绘制 | 样式属性 + 自定义节点类，学习成本高 |
| 边标签/箭头 | HTML 覆盖层，任意样式 | 原生支持，样式受限于 canvas | 原生支持，白底标签可用 |
| 拖动/缩放/平移/选择 | **内置**，另有 MiniMap / Controls | 内置 | 内置（behavior 组合） |
| 分组 | 父节点（配合布局需换算坐标） | **compound 最成熟** | combo（可用） |
| 自动布局 | 无内置，需 ELK/dagre | 内置 fcose/cose，另有 cytoscape-elk | 内置多种，但组合语义要手调 |
| 平行边 | 自定义曲率 | **原生错开** | 需手算 `curveOffset`（内置转换有 bug） |
| 包体积（gzip） | **72 KB** | 172 KB | 422 KB |
| React/TS 集成 | **原生** | 需命令式封装 | 需命令式封装 |
| 扩展编辑功能 | **最容易**：Handle、NodeToolbar、NodeResizer、onConnect | 需要 edgehandles 等扩展 | 需要 create-edge 等 behavior |

### 1.2 为什么不是另外两个

- **Cytoscape**：渲染与分组最成熟，是**首选的备选方案**。落选原因只有一个：CastWeave 是「录入型编辑器」，
  大量交互是表单、内联编辑、拖拽连线、右键菜单，这些在 HTML 层做最省事；在 Cytoscape 里做同样的事需要
  在 canvas 上模拟。如果未来节点数增长到 500+ 或「导出/性能」成为首要矛盾，切到 Cytoscape 是合理退路，
  数据模型与布局策略可以原样复用。
- **G6**：能力最全，但包体最大、5.x API 变动大、combo 布局要手调、`process-parallel-edges` 在本场景直接报错。
  在 30–100 节点、以编辑为主的产品里，性价比最低。

### 1.3 结论的适用边界

如果出现以下任一情况，应重新评估并优先考虑 Cytoscape：

1. 单项目节点稳定超过 300 个；
2. 需要 60fps 的下钻/动画/大规模高亮；
3. 「导出即所见」成为硬需求，且不接受自己写 SVG 序列化。

---

## 2. 为什么选这个布局方案

### 2.1 结论

**两阶段布局 + 用户主动触发全量重排**：

```
阶段 A：群体锚点        —— 按网格（或环形）给每个群体一个画布锚点，保证群体区域互不重叠
阶段 B：簇内布局        —— 每个群体内部用 ELK stress 排成员；无群体人物在元层单独占位
阶段 C：增量放置        —— 新增人物只计算它自己的位置，不碰其它节点
阶段 D：全量重排        —— 只有用户点「重新自动布局」才执行 A+B
```

### 2.2 为什么不直接用「一次全图布局」

实测（`graph-engine-spike.md` §5.2）：

- ELK `layered` 在 14 人 / 21 关系上给出 **2373×402** 的长条，节点文字小到不可读；
- ELK `stress` 给出 **742×700**，可读，但群体是被动聚类，无法保证「群体区域」；
- Cytoscape `fcose` 不认识 compound，会把不同群体的人穿插；
- G6 `antv-dagre` 给出 1400×200 长条且耗时 **4.5 秒**。

一次全图布局无法同时满足「群体聚集」「减少交叉」「可读」三件事。分阶段把**确定的约束**（群体区域）交给
应用层，把**需要优化的部分**（簇内排布）交给算法，是更可控的做法。

### 2.3 为什么簇内用 ELK `stress`

- 人物关系以无向家庭关系为主，`layered` 假设的是 DAG，方向语义不匹配；
- `stress` 在同样数据上更紧凑（742×700 vs 2373×402），且无节点重叠；
- ELK 能理解群体子图，Phase 4 若想试「整图层级布局」，不用换库。

### 2.4 体积风险与缓解

ELK `elk.bundled.js` 约 1.46 MB（gzip 452 KB）。缓解顺序：

1. **动态 import**：只在第一次布局时加载，首屏不付这个代价；
2. **Worker 版本**（`elk-api.js` + `elk-worker.min.js`）：主线程不卡顿；
3. 若仍嫌大，簇内改用 `dagre`（约 30 KB），接受布局质量下降。

不因为体积直接换引擎：这是「加载策略」问题，不是「引擎能力」问题。

---

## 3. 如何实现群体分组

### 3.1 数据层

```ts
interface Group {
  id: string            // 稳定 ID
  projectId: string
  name: string
  type: 'family' | 'org' | 'school' | 'other'
  color: string         // 画布上的区分色
}
interface Person {
  id: string
  projectId: string
  name: string
  aliases: string[]
  groupIds: string[]    // 允许多个
  description: string
  notes: string
}
```

群体是**独立实体**，不是特殊节点；人物通过 `groupIds` 归属，允许多个。

### 3.2 渲染层（React Flow）

- 每个群体一个**父节点**（`type: 'familyGroup'`），成员通过 `parentId` 关联，坐标为相对父节点。
- **群体框的位置和尺寸由成员包围盒推导**，不单独持久化：
  - `box = bbox(members) + padding`，`padding.top` 额外留出标题高度；
  - 这样成员一移动，框自动跟着变，不会出现「框和数据不同步」；
  - 折叠态改为渲染一个聚合节点，尺寸固定。

### 3.3 多群体人物（需求冲突的处理）

任务书 §4.3 要求「一个角色可以属于多个群体」，同时又要求「群体在画布上形成视觉区域」。两个群体区域无法
同时包含同一个人而不重叠。

**用户确认的规则（2026-11-25 20:01）**：

- `groupIds[0]` 是**主群体**；
- **人物只在主群体的区域里显示**；
- **其余群体不在画布上显示任何标记**（不做彩色标签、不做重叠区域）；
- 详情面板仍然列出该人物的全部群体，数据模型保留完整的 `groupIds`；
- 删除主群体时，`groupIds` 顺延，`groupIds[0]` 成为新主群体；若变为空数组，人物落到「无群体」层。

> 与初稿的差异：初稿建议「其余群体以彩色标签显示在节点上」，用户选择更简洁的方案——画布上只体现主群体，
> 避免节点信息过载。数据层不受影响，后续若要加回标签无需迁移数据。

---

## 4. 如何保存节点位置

### 4.1 数据模型

```ts
interface NodeLayout {
  personId: string
  projectId: string
  x: number        // 画布绝对坐标
  y: number
  pinned: boolean  // 用户是否手动拖动过
}
```

- **绝对坐标**：与引擎无关，便于导出、跨引擎迁移、以及「从数据生成 SVG」；
- React Flow 渲染时把组内成员换算成相对父节点的坐标（`abs - box.origin`），换算函数只有一个；
- `pinned` 记录「用户动过」，是全量重排时的保护标记。

### 4.2 为什么坐标不放进 Person

任务书 §5.5 已经要求「画布坐标、折叠状态和视口属于展示状态，不应混入人物基本信息」。这样做还有两个好处：

1. 改布局参数、重新布局时只动 `NodeLayout`，不碰业务数据，便于撤销；
2. 导入导出时可以单独校验坐标，损坏的坐标不会污染人物数据。

### 4.3 视口与折叠状态

同样属于展示状态，建议存 `ProjectViewState`：

```ts
interface ProjectViewState {
  viewport: { x: number; y: number; zoom: number }
  collapsedGroupIds: string[]
}
```

---

## 5. 如何避免全图重新布局

### 5.1 四条硬规则

1. **数据变更不触发布局**。增删改人物/关系只更新节点与边，不动其它节点坐标。
2. **新增人物走增量放置**（确定性规则）：
   - 取该人物关联关系中**度数最高**的已存在人物 `anchor`；
   - 位置 = `anchor` 右下方固定偏移 `(180, 120)`；
   - 若与已有节点包围盒相交，按 `(40, 40)` 步长外推，最多 20 次；
   - `pinned = false`（它还没被用户手动调整）。
3. **全量重排只在用户显式操作时执行**（工具栏「重新自动布局」）。
4. **重排保护 pinned 节点**：默认只排 unpinned 节点，pinned 节点作为固定约束参与布局；
   另提供「全部重排」并二次确认。

### 5.2 验收方式

Phase 4 的测试用例必须包含：

- 新增 1 人 + 1 条跨群体关系后，所有旧节点位移 **= 0**（本次原型已验证三个引擎都是 0px）；
- 拖动 3 个节点后新增 1 人，被拖动的 3 个节点位移仍为 0；
- 点「重新自动布局」后，pinned 节点位移为 0；
- 点「全部重排」后，允许全部移动，且布局结果无节点重叠。

---

## 6. 如何保证 Web 与桌面端复用

### 6.1 分层约束

```
src/features/*   ← 纯 React 组件，不直接碰 indexedDB / fs / tauri
src/stores/*     ← Zustand，纯内存状态
src/services/*   ← 业务用例（增删改、导入导出、布局编排）
src/database/*   ← 唯一允许访问持久化的层，暴露 ProjectRepository 接口
```

`ProjectRepository` 接口（Phase 5 落地）：

```ts
interface ProjectRepository {
  listProjects(): Promise<ProjectSummary[]>
  loadProject(id: string): Promise<CastWeaveProject>
  saveProject(project: CastWeaveProject): Promise<void>
  deleteProject(id: string): Promise<void>
  exportProject(id: string): Promise<Blob>   // JSON
  importProject(json: string): Promise<ProjectSummary>
}
```

- **Web**：Dexie / IndexedDB 实现；
- **桌面（已确定）**：继续复用 Dexie / IndexedDB，见 §6.2；
- 业务代码只依赖接口，不依赖具体实现。

### 6.2 Tauri vs Electron（2026-12-02 确定：Tauri 2）

| 维度 | Tauri 2 | Electron |
|---|---|---|
| 安装包体积 | 小（几 MB 级） | 大（100 MB 级） |
| 内存占用 | 低 | 高 |
| 原生能力 | Rust 侧 plugin（dialog、fs、sql） | Node 生态最全 |
| 与 Web 前端复用 | 直接复用 | 直接复用 |
| 维护成本 | 需要 Rust 工具链 | 纯 JS，团队更熟 |

**已采用 Tauri 2**（用户 2026-12-02 确认）：CastWeave 只需要「窗口 + 文件对话框 + 现有 IndexedDB」，
不需要 Node 原生模块；体积与内存优势明显。开发机已具备 VS 2022 C++ 工具链、Windows SDK 与
WebView2，Rust 工具链按需安装。

同时确定的两项取舍：

- **存储沿用 IndexedDB（Dexie），不迁移 SQLite**：与 Web 版共用仓库层、数据格式与全部单测，
  升级/备份逻辑不变；SQLite 留到需要外部工具或多进程访问时再评估。
- **本地文件管理采用「原生导入导出 + `.castweave` 文件关联」**：不引入「每项目一个磁盘文件」的
  双数据源同步。文件关联使用 `.castweave` 而不是 `.castweave.json`，因为 Windows 只按最后一个
  扩展名注册关联。

桌面端说明见 [`docs/desktop.md`](../desktop.md)，实现记录见
[`docs/development-log/phase-8.md`](../development-log/phase-8.md)。

---

## 7. 数据备份与迁移

### 7.1 导出策略：从数据模型生成，而不是截取画布

任务书 §4.7 要求 PNG 和 SVG。三个引擎的渲染方式不同（HTML / Canvas / Canvas），「截取画布」会导致：

- React Flow 无法直接得到矢量图；
- 不同引擎导出结果不一致；
- 导出内容包含工具栏、选中态等无关元素。

**阶段 5 已按此实现**（`src/lib/svg-export.ts` / `image-export.ts`）：

```
CastWeaveProject（含 NodeLayout）
   ├─→ 生成 SVG：节点 = <rect> + <text>，关系 = <path> + <text>，群体 = 虚线 <rect>
   └─→ 生成 PNG：SVG → Blob → Image → canvas.drawImage → toBlob（2 倍像素比）
```

优点：结果确定、可测试（比对生成的 SVG 字符串）、与引擎解耦、任意缩放都清晰。代价：需要自己处理文字换行与
标签避让；标签放置已抽到 `graph-layout.relationLabelBoxes`，画布与导出共用同一套规则。

### 7.2 JSON 导出结构

阶段 5 实际实现（`src/lib/project-file.ts`）：

```jsonc
{
  "schemaVersion": 2,
  "exportedAt": "2026-11-29T02:07:00.000Z",
  "project": { "id": "...", "name": "...", "schemaVersion": 2, "createdAt": "...", "updatedAt": "..." },
  "groups": [],
  "persons": [],
  "relations": [],
  "layouts": [],
  "viewState": { "viewport": { "x": 0, "y": 0, "zoom": 1 }, "collapsedGroupIds": [] }
}
```

- 取消独立的 `relationTypes` 清单：自定义关系类型就是 `Relation.type` 字符串本身，
  没有额外的类型实体；单独维护一份清单会多一个可能与关系不同步的来源。
- `viewState` 只影响展示，导入时宽松校验（损坏的视口/折叠 ID 直接丢弃）。

### 7.3 导入校验（顺序不可颠倒）

1. 解析 JSON（失败 → 报错，不做任何写入）；
2. 校验 `schemaVersion` 存在、为整数且 ≤ 当前版本；缺失时回退到 `project.schemaVersion`；
3. 执行连续迁移链（`runMigrations`），缺环则报错；
4. 校验必填字段与类型（`id` 非空字符串、`name` 非空、坐标是有限数字、枚举与布尔值）；
5. 校验 ID 唯一性（`groups` / `persons` / `relations` 内部各自唯一）；
6. 校验引用完整性（`groupIds`、`sourceId`、`targetId`、`layouts.personId` 必须存在，禁止自连）；
7. **校验全部通过后**弹出确认，用户确认才替换当前项目，并在替换前写一份备份。

> 与原计划的差异：阶段 5 实现时是单项目应用，「默认导入为新项目」用户看不到结果；
> 因此实现为「确认后替换当前项目、保留文件中的业务 ID」，这样「导出再导入」数据一致。
> 阶段 7 已支持多项目，但导入语义仍保持「替换当前项目」，避免同一份数据出现两个项目行；
> 如需「导入为新项目」，可在 `replaceCurrentProject` 外层另加一个入口。

任何一步失败 → 中止并提示具体位置（第几个人物、哪条关系、哪个字段），现有项目不受影响。

### 7.4 版本迁移

```ts
// src/lib/project-file.ts
export type Migration = (file: Record<string, unknown>) => Record<string, unknown>
// 当前 v2。v1 → v2 新增可选的人物性别，是纯增量迁移
export const MIGRATIONS: Record<number, Migration> = { 1: (file) => file }

// 迁移链必须连续：1→2→3，不允许跳版本
export function runMigrations(file, from, target, migrations = MIGRATIONS) { /* ... */ }
```

- 迁移前把原始 JSON 写入 `backups` 表（保留最近 5 份）；
- 迁移函数必须可重入（同一输入重复执行结果一致）并有单元测试（`runMigrations` 已有链式测试）；
- IndexedDB 侧用 Dexie 的 `version(1)` 管理表结构，与数据 `schemaVersion` 分开记录；
  当前存储为单表文档（`projects` 一行一个项目快照，阶段 7 起可多行），表结构无需升级。

---

## 8. 最终技术栈

| 层 | 选型 | 版本 | 理由 |
|---|---|---|---|
| 构建 | Vite | 8.3 | 任务书候选，实测构建 1.4s，产物干净 |
| 框架 | React + TypeScript | 19.3 / 5.9 | 任务书候选；TS 5.9 而非 7.x，保证生态兼容 |
| 图引擎 | `@xyflow/react` | 13.0 | 见 §1 |
| 布局 | `elkjs` | 0.12 | 见 §2，动态 import |
| 状态 | Zustand | 5.1 | 任务书候选；小、无 Provider 嵌套 |
| UI | Tailwind + shadcn/ui（Radix 原语） | 4.3 / 1.8 | 任务书候选；可访问性由 Radix 保证 |
| 持久化 | Dexie / IndexedDB | 4.4 | 任务书候选；一个项目一份文档快照（阶段 7 起多项目），桌面端可替换 |
| 测试 | Vitest + Testing Library + jsdom | 5.1 / 16.3 / 31 | Phase 2 起随业务代码引入；持久化用 `fake-indexeddb` |
| 桌面 | Tauri 2（Phase 8） | — | 见 §6.2 |

---

## 9. 用户确认结果（2026-11-25 20:01）

| # | 问题 | 用户决定 | 落地要求 |
|---|---|---|---|
| Q1 | 图引擎与布局 | **确认 React Flow + ELK `stress`** | 后续实现按 §1、§2；Cytoscape 仅作为应急备选，不再并行投入 |
| Q2 | SVG 导出方式 | **接受「从数据模型生成」** | 任务书 §4.7 需同步修订；阶段 5 按 §7.1 实现，不引入 `html-to-image` |
| Q3 | 多群体人物画布归属 | **改规则**：人物只在主群体显示，其余群体不在画布显示 | 见 §3.3；数据层保留完整 `groupIds`，详情面板列出全部群体 |
| Q4 | 重新布局与 pinned | **先认可默认保留 pinned**；「一键全部重排」按钮**后续再考虑** | 阶段 4 只做「重新自动布局 + 默认保护 pinned」；不把「全部重排」列为必做项 |
| Q5 | 阶段 1 技术栈 | **确认** React 19 + TS 5.9 + Vite 8 + Tailwind/shadcn + Zustand + npm | 阶段 1 直接按此搭建，不再扩大选型 |
| Q6 | 仓库与阶段 1 范围 | **是**：单独 `git init`；**是**：阶段 1 用 mock 数据验收 | 已执行 `git init`；阶段 1 搜索仅过滤 mock 数据，不接数据层 |

**由此产生的后续待办（不阻塞阶段 1）**：

- Q4 的「全部重排」按钮：待阶段 4 评估，届时需再次确认是否加入。
- Q3 若未来想在节点上显示次要群体标签，属于纯展示层改动，不需要数据迁移。

---

## 10. 风险清单

| 风险 | 影响 | 缓解 |
|---|---|---|
| ELK 包体 452 KB（gzip） | 首屏变慢 | 动态 import + worker；必要时换 dagre |
| React Flow 无原生 SVG 导出 | Phase 5 需要额外开发 | 已改为数据生成 SVG（§7.1） |
| 30+ 节点性能未测 | Phase 4 可能返工 | Phase 4 验收强制 30 人 / 5 群体 / 40 关系 |
| 布局稳定性规则未经验证 | 用户可能仍觉得「乱动」 | Phase 4 用位移指标（0px）做量化验收 |
| 坐标绝对/相对换算出错 | 群体框错位 | 只保留一个换算函数 + 单元测试 |
| 多标签页并发写 | 数据覆盖 | Phase 5 用 `BroadcastChannel` 检测并提示 |
