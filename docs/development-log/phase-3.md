# 阶段 3 开发日志：人物关系管理与基础图谱

- **状态**：✅ 已验收（2026-11-27 20:13）
- **时间**：2026-11-27，首个依赖变更 19:13；浏览器验收 19:20–19:33；最终检查 19:33
- **范围**：任务书 §七 阶段 3：Relation 模型、有向/无向、预设与自定义类型、关系 CRUD、
  同一对人物多条关系、基础图谱、边标签与箭头、侧栏与画布连线建关系
- **不在范围**：ELK 自动布局、群体区域、节点拖动与坐标保存、折叠、重新布局、搜索定位（阶段 4）；
  持久化与导出（阶段 5）

---

## 1. 目标与完成情况

| # | 任务书要求 | 状态 | 证据 |
|---|---|---|---|
| 1 | 定义 Relation 数据模型 | ✅ | `src/types/models.ts`、数据模型 §1.4 |
| 2 | 有向和无向关系 | ✅ | `directed` + 箭头 marker；浏览器实测 3 条有向边 |
| 3 | 预设关系类型 | ✅ | 家庭 / 社会 / 婚姻 / 其他共 19 个预设 |
| 4 | 自定义关系类型 | ✅ | 「自定义」输入；限 24 字；单测与弹窗测试 |
| 5 | 添加、编辑、删除关系 | ✅ | 人物详情「添加」、关系详情「编辑 / 删除」；浏览器实测 |
| 6 | 同一对人物多条关系 | ✅ | 理惠—雅也「订婚 + 同事」；平行边与标签错开 |
| 7 | 画布生成关系连线 | ✅ | React Flow 自定义边；8 条关系实测 |
| 8 | 边标签与箭头 | ✅ | 标签胶囊；有向边 `markerEnd`；无向无箭头 |
| 9 | 侧边栏建立关系 | ✅ | 人物详情「添加关系」弹窗 |
| 10 | 画布连线建立关系 | ✅ | 从加贺右侧圆点拖到榊左侧，弹窗预填两端并成功保存 |
| — | 删除人物级联关系 | ✅ | 删除海斗后关系 8 → 7，人物 20 → 19 |
| — | 关系的查看与选中 | ✅ | 点击节点/边/标签联动右栏；关系详情与人物关系列表 |

---

## 2. 时间节点

| 时间（UTC+8） | 事件 | 结果 |
|---|---|---|
| 19:10–19:13 | 读取 `ui-ux-pro-max` 与阶段 0 原型；安装 `@xyflow/react@13.0.3` | 依赖就绪 |
| 19:13 | shadcn CLI 生成 Dialog | 生成代码再次误用 `cn` 包，已改回 `@/lib/utils` |
| 19:16 | Relation 类型、预设、偏移、校验、布局、store 扩展 | 类型检查通过 |
| 19:17 | 首次运行测试 | 84 用例；修复 3 处测试/常量问题 |
| 19:18 | 图谱节点、边、画布与关系 UI 完成；dev server 启动 | 首屏 20 节点、0 关系 |
| 19:20 | 发现 6 列单排被 `fitView` 压到 0.506 | 改为每排 3 列折排 + 手动计算初始视口 |
| 19:21–19:27 | 定位边不渲染：节点异步测量未写入 `handleBounds` | 显式 `measured` + `handles`，不依赖 DOM 测量 |
| 19:27 | 平行边偏移、同列标签插槽、标签 z-index、边颜色 | 标签不再压节点或互相重叠 |
| 19:28–19:30 | 浏览器验证：建关系、拖拽连线、编辑、删除、级联 | 全部通过 |
| 19:30–19:33 | 1440×900 与 1280×800 截图；最终检查 | 87 用例、构建 756 ms |

> 时间来自文件时间戳、命令输出与截图；未逐分钟记录的操作按区间合并。

---

## 3. 实际实现

### 3.1 数据层

- `Relation`：`id / projectId / sourceId / targetId / type / directed / notes`。
- `src/lib/relations.ts`：
  - 4 个分类、19 个预设及默认方向；`normalizeRelationDraft`；
  - `relationsForPerson`：以某人为基准给出出向 / 入向 / 无向；
  - `relationSignature`：检测完全重复（无向忽略顺序、类型忽略大小写）；
  - `edgeOffsets`：同一对人物多条边的垂直偏移（56 px 步长）。
- `src/lib/validation.ts`：端点存在、不得自连、类型必填且 ≤24 字、完全重复拒绝；
  编辑时排除自身。
- `src/lib/graph-layout.ts`：
  - 阶段 3 临时布局：按主群体分列、列内纵向排列；每排最多 3 个群体列，避免长条被缩小；
  - `graphBounds` 计算包围盒供初始视口使用；
  - `labelSlotOffsets`：同列同起点的标签左右错开 44 px。
- `project-store`：`relations`、创建/编辑/删除关系；删除人物级联删除其关系。
- `ui-store`：`selection` 增加 relation；关系弹窗状态 `relationDialog`（create / edit）。

### 3.2 图谱（React Flow 13）

- `PersonNode`：144×56 卡片，群体色条 + 姓名 + 群体名；左右各一个 Handle。
- `RelationEdge`：二次贝塞尔曲线、可选箭头、标签胶囊；选中变主色；
  同列标签固定在起点旁的节点间隙，并按 `labelSlot` 左右错开。
- `GraphCanvas`：节点/边由 store 派生；点节点选中人物、点边或标签选中关系、点空白返回概览；
  `onConnect` 打开新建关系弹窗；禁用节点拖动与键盘删除。
- 初始视口：按容器尺寸与图谱包围盒计算缩放并居中（React Flow 的 `fitView` 在本环境不 resolve，
  手动调用也挂起）；阶段 4 接入正式布局与控制条时替换。
- 人物节点使用显式 `width/height/measured/handles`：不依赖 React Flow 的异步 DOM 测量，
  保证边与箭头稳定渲染。

### 3.3 关系界面

- 人物详情「关联关系」：按出向 / 入向 / 无向列出对方人物、类型、方向与备注；
  点击进入关系详情，「添加」打开弹窗。
- 关系详情：起点 → 终点、方向说明、备注、编辑 / 删除；删除二次确认。
- 关系弹窗（shadcn Dialog）：
  - 起点 / 终点 Select；
  - 预设类型一键选择（家庭 / 社会 / 婚姻 / 其他），「自定义」显示输入框；
  - 选择预设时自动套用该类型的默认方向，仍可手动切换；
  - 无向 / 有向分段按钮、备注、关系预览；
  - 关闭即丢弃，保存后自动选中新关系。
- 画布连线：从人物右侧圆点拖到另一人物左侧圆点，弹窗预填两端。

---

## 4. 关键决策

| # | 决策 | 理由 / 影响 |
|---|---|---|
| D1 | `Relation.type` 存字符串，不建类型实体 | 任务书字段如此；预设只是界面清单，自定义直接落库，导入导出简单 |
| D2 | 完全重复（同端点 + 同类型 + 同方向）拒绝，其余多条允许 | 避免误点产生重复边，同时保留「订婚 + 同事」这类多条关系 |
| D3 | 同列边标签放在第一个节点间隙，并按起点分配横向插槽 | 临时列布局下，长边会经过中间节点；固定中点会把标签压在节点上 |
| D4 | 边组件显式给出 `measured` 与 Handle 坐标 | 实测异步测量未写入 `handleBounds`，导致边不渲染；显式尺寸更确定 |
| D5 | 初始视口由容器尺寸计算，不使用 `fitView` | `fitView` 在本环境不 resolve；手动计算可测且可解释 |
| D6 | 关系表单用模态 Dialog，不用右栏内联 | 画布拖拽与侧栏添加共用；关闭即丢弃，避免跨实体草稿 |
| D7 | 删除人物级联删除关系，删除关系不影响人物 | 关系依附人物；与阶段 2 删除文案一致 |
| D8 | 通知改到右上角 `top-right`（offset 64） | 关系弹窗较高，底部通知会遮住「创建关系」；右上不压表单与左栏 |
| D9 | 画布只做基础交互（选中、连线、缩放/平移默认行为） | 节点拖动、适应视图按钮、布局重排属于阶段 4，未提前实现 |

---

## 5. 文件清单

**新增**

| 文件 | 说明 |
|---|---|
| `src/lib/relations.ts` | 预设、类型/重复判断、按人物查询、边偏移、草稿清洗 |
| `src/lib/graph-layout.ts` | 临时分列/折排布局、包围盒、标签插槽 |
| `src/components/graph/person-node.tsx` | 人物节点与 Handle |
| `src/components/graph/relation-edge.tsx` | 关系边、箭头、标签定位 |
| `src/components/graph/graph-canvas.tsx` | React Flow 画布、视口、选中与连线 |
| `src/components/relation/relation-dialog.tsx` | 新建 / 编辑关系弹窗 |
| `src/components/relation/relation-details.tsx` | 关系详情与删除 |
| `src/components/ui/dialog.tsx` | shadcn Dialog（生成后修正 import） |
| `src/lib/relations.test.ts` / `graph-layout.test.ts` | 关系与布局单测 |
| `src/components/relation/relation-dialog.test.tsx` / `person/person-details.test.tsx` | 弹窗与关系列表测试 |
| `docs/development-log/phase-3.md` | 本文件 |
| `docs/development-log/phase-3-graph-1440x900.png` | 图谱 + 关系详情（8 条关系） |
| `docs/development-log/phase-3-person-relations-1440x900.png` | 人物关系列表（理惠 4 条） |
| `docs/development-log/phase-3-relation-dialog-1440x900.png` | 新建关系弹窗（拖拽连线预填） |
| `docs/development-log/phase-3-1280x800.png` | 1280×800 图谱与详情 |

**修改**

| 文件 | 变更 |
|---|---|
| `src/types/models.ts` | 新增 `Relation` |
| `src/lib/validation.ts` / `drafts.ts` / `id.ts` | 关系校验、`relation_` 前缀 |
| `src/stores/project-store.ts` | relations 状态与 CRUD、级联删除 |
| `src/stores/ui-store.ts` | 关系选中、关系弹窗、删除清理 |
| `src/components/person/person-details.tsx` | 关联关系列表、添加入口、删除文案含关系数 |
| `src/components/layout/details-panel.tsx` | 关系详情、项目概览增加关系统计 |
| `src/components/layout/app-header.tsx` | 阶段标识改为「阶段 3 · 关系与图谱」 |
| `src/app/App.tsx` | 挂载关系弹窗；通知位置调整 |
| `src/index.css` | 关系标签 z-index；移除旧画布点阵类 |
| `src/data/mock-data.ts` | `mockRelations: []` |
| `src/test/reset-stores.ts` | 重置 relations 与关系弹窗 |
| `vite.config.ts` / `package.json` | 无新增测试配置；新增 `@xyflow/react` |
| `docs/architecture/data-model.md` | Relation、不变量、操作语义、示例 |
| `docs/progress.md` / `README.md` | 阶段 3 记录与说明 |

> 已删除阶段 1 的 `src/components/layout/canvas-placeholder.tsx`，由 `GraphCanvas` 替代；
> 同时移除只为旧占位区服务的 `.canvas-grid` 样式。

---

## 6. 测试与构建

```
npm run typecheck    ✅ 通过
npm run lint         ✅ 0 error / 0 warning
npm run format       ✅ 已执行；format:check 通过（.md 按既有忽略）
npm test             ✅ 9 files / 87 tests passed（6.48 s）
npm run build        ✅ 2317 modules，756 ms
```

构建产物：

| 文件 | 原始 | gzip |
|---|---|---|
| `index.html` | 0.53 kB | 0.37 kB |
| CSS | 54.39 kB | 9.78 kB |
| JS | 699.94 kB | 223.53 kB |

对比阶段 2（JS 430.28 kB / 133.06 gzip）：JS gzip **+90.5 kB**，主要来自 `@xyflow/react`
与 Dialog。Vite 提示单 chunk >500 kB；阶段 4 接入 ELK 前必须评估动态 import 或拆包。

依赖：新增 `@xyflow/react@13.0.3`（MIT）；Dialog 复用 `radix-ui`。

---

## 7. 浏览器实测（Chromium / IAB）

| 场景 | 操作 | 结果 |
|---|---|---|
| 侧栏建关系 | 千鹤 → 洋一，预设「夫妻」 | 生成无向边与标签；人物详情列出对方 |
| 有向关系 | 千鹤 → 理惠「母女」、洋一 → 理惠「父女」、均 → 海斗「父子」 | 3 条边带箭头；无向边无 marker |
| 同一对多条 | 理惠 — 雅也「订婚」+「同事」 | 2 条边与 2 个标签，错开显示 |
| 画布连线 | 加贺右侧圆点拖到榊左侧圆点 | 弹窗预填两端；选「同事」保存后边数 +1 |
| 编辑关系 | 「同事」改为「朋友」 | 边标签同步更新，关系条数不变 |
| 删除关系 | 删除「朋友」 | 边数 −1，两位人物保留 |
| 删除人物级联 | 删除小坂海斗 | 人物 20→19，关系 8→7，关系列表与边同步消失 |
| 选中联动 | 点节点 / 边 / 标签 | 右栏分别显示人物 / 关系详情；节点高亮、边变主色 |
| 初始视口 | 1440×900、1280×800 加载 | 图全部可见（1280 下 20 节点仍完整） |
| 标签可读性 | 8 条关系、两对平行关系 | 无标签压节点、无标签互相重叠（DOM 矩形检测） |

截图：[图谱 1440](./phase-3-graph-1440x900.png)、
[人物关系列表](./phase-3-person-relations-1440x900.png)、
[新建关系弹窗](./phase-3-relation-dialog-1440x900.png)、
[1280×800](./phase-3-1280x800.png)。

> 测试环境限制：
> 1. 内嵌浏览器中 React Flow 的节点异步测量未写入 `handleBounds`，`fitView` 也不 resolve；
>    因此节点使用显式尺寸与 Handle 坐标、视口手动计算。真实浏览器中应同样成立。
> 2. CSS 动画会被冻结，测试时对 Dialog/Select/AlertDialog 注入 `animation: none`（未改产品代码）。
> 3. 长时间 HMR 后曾出现一次白屏；重新加载后同一操作（建关系、删人）无法复现，视为 HMR 状态残留，
>    阶段 6 在常规浏览器复核。
> 4. 通知在 IAB 中不会按计时器自动消失，截图前手动移除了 toast 节点；产品侧已限制
>    `visibleToasts=3`、`duration=3000`。

---

## 8. 验收对照

| 任务书验收标准 | 状态 | 证据 |
|---|---|---|
| 可以建立夫妻、母女、同事等关系 | ✅ | 浏览器实测 + 单测 |
| 有向和无向关系显示正确 | ✅ | `directed` 控制 marker；3 条有向边实测 |
| 关系标签与箭头方向正确 | ✅ | 标签类型、`source → target` 语义、详情文案 |
| 修改关系后画布同步更新 | ✅ | 同事 → 朋友，边标签即时更新 |
| 删除关系后节点仍然存在 | ✅ | 删除后人物仍 20 人 |
| 同一人物对之间可以保存多种关系 | ✅ | 订婚 + 同事；存储与偏移单测 |
| 用户确认后进入阶段 4 | ✅ 阶段 3 验收通过（2026-11-27 20:13）；阶段 4 按用户要求暂不启动 | §10 |

---

## 9. 已知问题与风险

| 项 | 状态 | 计划 |
|---|---|---|
| 同列长边会从中间节点背后穿过 | ⚠️ 已知 | 标签已避让；阶段 4 用 ELK 布局与群体区域解决 |
| 临时布局无拖动、无坐标保存、无群体区域 | 预期 | 阶段 4 |
| JS gzip 223.5 kB，单 chunk >500 kB | ⚠️ | 阶段 4 评估 ELK 动态 import；必要时拆分图模块 |
| 3 条以上平行关系的标签拥挤 | 未测 | 阶段 4 随布局一起验证 |
| 关系弹窗关闭即丢弃 | 设计选择 | 与「取消即丢弃」一致；如需确认可在阶段 6 加 |
| 画布无键盘选中 | 已知 | 左栏人物列表 + 右栏关系列表作为无障碍入口；阶段 6 评估 |
| 仅 Chromium 验证 | ⚠️ | 阶段 6 补 Firefox / Safari |
| 无持久化 | 预期 | 阶段 5 |
| 未测 30+ 人物 / 40+ 关系 | 阶段 4 强制项 | 阶段 4 补测 |

---

## 10. 下一阶段与待确认

阶段 4（任务书 §七）：接入 ELK 两阶段布局、群体区域与折叠、节点拖动与坐标保存、
搜索定位、缩放/平移/适应视图、手动重新布局、新增节点稳定性；使用 ≥30 人物 / 5 群体 /
40 关系验收。本阶段已验收（2026-11-27 20:13），dev server 已停止；阶段 4 按用户要求暂不启动。

**用户确认（2026-11-27）**

| # | 现象 / 问题 | 结论 |
|---|---|---|
| Q1 | 拖动任一人物方块时全部方块一起移动 | 预期行为：`nodesDraggable={false}`，拖拽被当作画布平移；单节点拖动留到阶段 4 |
| Q2 | 刷新页面后关系消失 | 预期行为：阶段 3 为内存数据，持久化在阶段 5；不在本阶段提前实现 |

本轮无代码改动。**验收结论：阶段 3 通过（2026-11-27 20:13）。**
