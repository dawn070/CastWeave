# 图引擎技术验证报告（阶段 0）

- **验证日期**：2026-11-25
- **对应任务书章节**：第三章 3.1–3.3
- **原型位置**：`spike/`（独立 `package.json`，不进入生产依赖）
- **截图**：`docs/research/screenshots/{reactflow,cytoscape,g6}.png`
- **结论**：[技术选型决策](../architecture/technical-decisions.md)

---

## 1. 验证目标

用**同一套测试数据、同一个验证场景清单**，分别用 React Flow、Cytoscape.js、AntV G6 实现，回答：

1. 自定义人物节点的实现难度
2. 关系线方向箭头与文字标签的表现
3. 拖动、缩放、平移、选择体验
4. 群体/复合节点/分组支持
5. 自动布局与扩展能力
6. 同一对人物多条关系的表现
7. 新增节点后保持旧位置的可行性
8. 大量节点时的性能（本次只做到 14 节点，如实说明）
9. React/TypeScript 集成体验
10. 文档、维护状态、许可证（另见选型文档）
11. **追加**：SVG/PNG 导出可行性（任务书 §4.7 要求，但原比较维度里没有）

---

## 2. 实际使用的版本

| 包 | 版本 |
|---|---|
| react / react-dom | 19.3.1 |
| vite | 8.3.8 |
| typescript | 5.9.3 |
| @xyflow/react | **13.0.3** |
| cytoscape | **3.35.0** |
| cytoscape-fcose | 2.2.0 |
| @antv/g6 | **5.1.1** |
| elkjs | 0.12.1 |

> 任务书写的是「React Flow」，实际包名是 `@xyflow/react`（同一团队的新包名），版本 13。

---

## 3. 测试数据（`spike/src/data.ts`）

按任务书 §3.3 构造，人物名与家族名借用《你杀了谁》的名单作标签，**关系端点与类型是为验证场景编排的虚构数据**，
不代表原著设定。

| 项 | 数量 |
|---|---|
| 群体 | 3（樱木家 / 栗原家 / 山之内家） |
| 人物 | 14（12 个属于群体 + 2 个不属于任何群体） |
| 关系 | 21 |
| 群体内关系 | 14 条（夫妻、母女、父女、祖孙、婆媳、兄妹、母子、父子、姐弟） |
| 跨群体关系 | 7 条（订婚、同事、朋友、上下级、雇佣、旧识、敌对） |
| 有向关系 | 9 条（父女、母子、上下级等） |
| 无向关系 | 12 条（夫妻、朋友、兄妹等） |
| 同一对人物多条关系 | 洋一 ↔ 正则：同事 + 朋友（2 条） |
| 新增场景 | 新增「绀野真穗」+ 一条「同学」跨群体关系 |

`data.ts` 里额外导出 `scenarioChecklist`，页面底部直接显示这 6 条，避免文档与实现脱节。

---

## 4. 三个实现的关键做法

### 4.1 React Flow（`src/engines/ReactFlowView.tsx`，235 行 + 3 个自定义渲染组件）

- **自定义节点**：`PersonNode`（左侧群体色条 + 姓名 + 别名 + 左右 Handle），`GroupNode`（虚线框 + 群体名）。
- **关系边**：`RelationEdge` 用 `getBezierPath` 画贝塞尔，标签用 `EdgeLabelRenderer` 定位在 `labelX/labelY`；
  有向关系通过 `markerEnd: MarkerType.ArrowClosed` 加箭头。
- **平行边**：`data.parallel` 索引决定曲率（0 走中线，奇数上弯、偶数下弯），同一对人物的多条关系不会完全重合。
- **分组**：群体是**父节点**（`type: 'familyGroup'`），成员通过 `parentId` 挂载，坐标为相对父节点。
- **布局**：ELK（`elkjs/lib/elk.bundled.js`），群体作为 ELK 子图，`hierarchyHandling: INCLUDE_CHILDREN`。
- **坐标持久化**：`onNodeDragStop` 把全部节点坐标写入 `localStorage`，初始化时合并覆盖布局结果。

### 4.2 Cytoscape.js（`src/engines/CytoscapeView.tsx`，294 行 + `src/lib/cluster.ts`）

- **自定义节点**：`round-rectangle` + 双行标签（姓名 / 别名），群体成员用 `border-color: data(color)`，
  每个节点左/上边框体现群体色。
- **关系边**：`curve-style: bezier` + `target-arrow-shape: data(arrow)`（有向为 `triangle`，无向为 `none`）；
  标签 `text-background` 白底保证可读。
- **平行边**：Cytoscape 原生 `control-point-step-size: 34`，同一对节点的多条边自动错开。
- **分组**：**compound node**（真父子结构），父节点自动按子节点包围盒撑开。
- **布局**：**两阶段**——群体按 3 列网格分配锚点，每簇内部用 `fcose` 布局后平移到锚点。
  原因：`fcose` 不认识 compound 语义，直接对全图跑会把不同群体的人穿插在一起。
- **坐标持久化**：`cy.on('dragfree', 'node')` 写 `localStorage`。

### 4.3 AntV G6（`src/engines/G6View.tsx`，278 行）

- **自定义节点**：`rect` 节点，群体色作为 `stroke`，`labelText` 为姓名。
- **关系边**：`quadratic` 边 + `endArrow` + 带白底的 `labelText`。
- **平行边**：**自己算 `curveOffset`**。G6 5.1.1 内置的 `process-parallel-edges` 转换在本场景下渲染时报错
  （见 §6 第 8 条），所以没用它。
- **分组**：**combo**（`rect` combo），节点通过 `combo` 字段归属。
- **布局**：`combo-combined` + 内层 `grid`（群体 3 列、群体内 2 列）。
- **坐标持久化**：监听 `node:dragend` / `combo:dragend`，从 `getElementPosition` 读坐标写 `localStorage`。

---

## 5. 场景验证结果（全部为本机实际运行）

| # | 验证项 | React Flow | Cytoscape.js | AntV G6 |
|---|---|---|---|---|
| 1 | 人物节点可自定义 | ✅ HTML 组件，最容易 | ✅ 样式表可做，自由度中 | ✅ 样式属性可做，自由度中 |
| 2 | 关系线显示方向 | ✅ `ArrowClosed` | ✅ `target-arrow-shape` | ✅ `endArrow` |
| 3 | 关系线显示文字 | ✅ HTML 标签，可任意样式 | ✅ 支持，白底标签可读 | ✅ 支持，白底标签可读 |
| 4 | 人物可拖动 | ✅ | ✅ | ✅ |
| 5 | 画布缩放、平移 | ✅ 内置 + Controls | ✅ 内置（滚轮） | ✅ `zoom-canvas` / `drag-canvas` |
| 6 | 基本分组/视觉聚类 | ✅ 父节点（虚线框） | ✅ compound（最成熟） | ✅ combo（可用） |
| 7 | 自动布局结果可读 | ✅ ELK stress：742×700，节点不重叠 | ✅ 两阶段 fcose：三簇横排，可读 | ✅ combo+grid：三簇矩阵，可读 |
| 8 | 拖动后坐标能保留 | ✅ 刷新后恢复 | ✅ 刷新后恢复 | ✅ 刷新后恢复 |
| 9 | 新增节点不无故重排 | ✅ **0/17 节点位移，最大 0px** | ✅ **0/17，0px** | ✅ **0/14，0px** |
| 10 | 同一对多条关系 | ✅ 曲率错开 | ✅ 原生错开 | ⚠️ 需手算 `curveOffset` |

**三个引擎都达到了任务书 §3.3 的最低要求。**

### 5.1 实测数据

| 指标 | React Flow + ELK | Cytoscape + fcose | G6 + combo/grid |
|---|---|---|---|
| 自动布局耗时（14 人 / 21 关系，浏览器内，多次运行区间） | 118–289 ms | **12–72 ms** | 97–155 ms |
| 生产包体积（min，未压缩） | **209.4 KB** | 563.9 KB | 1461.6 KB |
| 生产包体积（gzip） | **72.2 KB** | 172.2 KB | 422.0 KB |
| 布局库额外体积 | ELK 1463.4 KB（gzip 452.3 KB） | 无（fcose 内置在 563.9 KB 内） | 无（内置布局） |
| 新增节点后旧节点位移 | 0 px | 0 px | 0 px |
| 渲染方式 | HTML DOM | Canvas | Canvas |

> 体积说明：ELK 用的是 `elk.bundled.js`（单文件、主线程执行、约 1.46 MB / gzip 452 KB）。若改用
> `elk-api.js` + worker 的拆分形式，主线程包会显著变小，但需要额外配置 worker；这一点建议在 Phase 4
> 用「动态 import + 首次布局时才加载」来缓解，而不是换引擎。

### 5.2 关于布局差异的说明（重要）

Cytoscape 和 G6 的「三簇横排 / 矩阵」布局，是**我在应用层写的两阶段/网格锚点策略**，不是引擎自带的能力：

- Cytoscape 的 `fcose` 不认识 compound 语义，必须自己做簇级排布；
- G6 的 `antv-dagre` 在本数据上把图拉成 1400×200 的长条、耗时 4.5 秒，只能换 `grid`；
- React Flow 的 ELK 是**唯一**原生理解层级（群体子图）的方案。

所以「布局质量」这一项不能简单说某引擎更好，只能得出：**ELK 的层级布局能力最完整，另两个引擎需要更多应用层代码**。

---

## 6. 验证过程中发现的坑（全部实际遇到并处理）

1. **ELK 的 `children` 重复（我的实现错误）**
   `groupedIds` 收集的是群体 ID，却拿来判断人物 ID，导致 14 个人物既作为群体子节点、又作为根节点重复送入 ELK
   （根节点 17 个子元素 = 3 群体 + 14 人）。现象是群体框尺寸正常但子节点坐标飞到框外。修正为
   `groupList.some(g => person.groupIds.includes(g.id))` 后恢复正常。
   > 教训：布局结果异常时，先把送进引擎的图结构打出来，比盯着画布猜快得多。

2. **React Flow 父节点里的子节点被挤到右下角**
   早期误以为 ELK 返回绝对坐标，做了减法；实际 ELK 返回的是**相对父节点**的坐标。修正后正常。

3. **React Flow 群体框只有一条上边框**
   `.group-node` 没设 `width/height: 100%`，内部 div 高度为 0，只画出了上边框。CSS 补上即可。

4. **React Flow 拖动结束保存的是旧坐标**
   `onNodeDragStop` 里读 `instance.getNodes()` 拿到的是未提交的位置。改用回调参数
   `(event, node, nodes)` 里的最终坐标，同时用 `getNodes()` 补齐其余节点。

5. **React Flow `fitView` 时机**
   `fitView` 可能在节点尺寸测量完成前执行。原型里用短延时兜底；正式实现应改用 `useNodesInitialized()`
   或 `onNodesInitialized` 后再 fit。

6. **Cytoscape `fit()` 会放大超过 100%**
   图比视口小时 `fit` 会放大，节点被拉得过大且留白不均。改为 `fit` 后若 `zoom > 1` 就 `zoom(1)` 并 `center`。

7. **G6 `combo-combined + antv-dagre` 性能与形状都差**
   14 个节点耗时 **4546 ms**，结果是一条 1400×200 的长条。换成 `combo-combined + grid` 后降到
   97–127 ms，三簇矩阵可读。

8. **G6 `process-parallel-edges` 报错**
   启用该转换后渲染抛 `TypeError: Cannot read properties of undefined (reading 'draw')`。移除后正常；
   平行边改为按索引手算 `curveOffset`。

9. **G6 动画导致 `render()` 不结束**
   切换标签页挂载时，入场动画不会结束，`render()` 的 Promise 与 `afterrender` 都不触发，
   状态栏一直停在「布局中」。设置 `animation: false` 后正常。
   > 这条对正式项目同样重要：自动化测试里不要依赖带动画的 render。

10. **StrictMode 双挂载**
    React 19 的 StrictMode 会让三个画布库各初始化两次，首个实例销毁后未完成的异步 render 会报错
    （G6 表现为 `context.element` 为 undefined）。**原型为此关闭了 StrictMode**，并在
    `spike/src/main.tsx` 注释里写明：正式项目应按各库的销毁语义处理，而不是简单关闭。
    React Flow / Cytoscape 在双挂载下表现正常，但仍会重复创建实例。

---

## 7. 未验证 / 受限项（必须说明）

| 项 | 状态 | 原因与建议 |
|---|---|---|
| 30+ 节点、40+ 关系的性能 | ❌ 未测 | 本次只用了 14 人 / 21 关系。Phase 4 验收必须补测，重点看 Cytoscape/G6 的布局耗时与 React Flow 的 DOM 数量 |
| PNG / SVG 导出 | ❌ 未实现，仅评估 | React Flow 是 HTML 渲染，无原生 SVG；Cytoscape `cy.png()` 可用，SVG 需 `cytoscape-svg` 扩展；G6 是 Canvas，PNG 可 `toDataURL`，SVG 需换渲染器。**建议 Phase 5 从数据模型直接生成 SVG，与引擎解耦** |
| 群体折叠/展开 | ❌ 未实现 | React Flow 父节点可折叠（隐藏子节点）；Cytoscape compound 支持收起；G6 combo 有 `collapse-expand-combo` 转换。三者都能做，但都需要定义折叠后的关系聚合规则 |
| 画布拖拽连线建关系 | ❌ 未实现 | React Flow 有 Handle + `onConnect`，最直接；Cytoscape 需 `edgehandles` 扩展；G6 需 `create-edge` 行为。Phase 3 再验证 |
| 移动端 / 触摸 | ❌ 未测 | 首版面向桌面浏览器 |
| 桌面端（Tauri/Electron）复用 | ❌ 未验证 | 三个引擎都是纯 Web 库，理论上都可复用；Phase 7 再评估 |

---

## 8. 结论

1. 三个引擎都能满足 NovelMap 的核心场景，**差距不在「能不能」，而在「写多少应用层代码」**。
2. **React Flow 的编辑体验成本最低**：自定义节点是普通 React 组件，标签是 HTML，连接点是内置 Handle，
   后续加「从节点拖出连线建关系」「节点内联编辑」几乎不需要额外机制。
3. **Cytoscape 的分组与渲染最成熟**：compound 是真父子结构，Canvas 渲染、包体适中、布局最快，
   但要做富交互编辑（内联表单、拖拽连线）需要更多胶水代码。
4. **G6 能力最全但成本最高**：包体最大（422 KB gzip）、5.x API 变动大、combo 布局要手调、
   平行边转换有 bug、动画影响 render 生命周期。在本项目的规模下性价比最低。
5. **布局必须自己做「两阶段」**：无论选哪个引擎，都不要指望「一次全图布局」同时满足
   「群体聚集」和「旧节点位置不变」。正确做法是：群体锚点 + 簇内布局 + 新增节点增量放置 + 用户主动触发全量重排。

→ 最终路线见 [technical-decisions.md](../architecture/technical-decisions.md)。

---

## 9. 复现步骤

```bash
cd spike
npm install
npm run typecheck     # tsc --noEmit
npm run build         # 类型检查 + 生产构建
npm run dev           # http://localhost:5180
```

页面顶部三个标签页对应三个实现。每个页面工具栏：

- **重新自动布局**：重新计算并应用布局（会覆盖手动位置）
- **新增人物 + 跨群体关系**：在「樱木理惠」附近新增「绀野真穗」，状态栏显示旧节点位移
- **清空本地坐标**：清掉 localStorage 并刷新，回到自动布局结果

验证「坐标保留」：拖动任一人物 → 刷新页面 → 状态栏应显示「坐标来源：从 localStorage 恢复」，节点停在拖后的位置。
