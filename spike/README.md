# NovelMap 图引擎验证原型（阶段 0）

同一套测试数据、同一个场景清单，分别用三个图引擎实现，用来回答「选哪个引擎」和「布局怎么做」。

**这不是产品代码。** 它只用于取证，阶段 1 不会复用它，也不会把这里的依赖带进生产工程。

## 运行

```bash
cd spike
npm install
npm run dev        # http://localhost:5180
npm run typecheck  # tsc --noEmit
npm run build      # 类型检查 + 生产构建
```

## 页面能做什么

顶部三个标签页：

| 标签 | 引擎 | 群体实现 | 布局 |
|---|---|---|---|
| React Flow + ELK | `@xyflow/react` 13.0.3 | 父节点（`parentId`） | ELK `stress`，群体作为子图 |
| Cytoscape.js + fcose | `cytoscape` 3.35.0 | compound node | 两阶段：群体网格锚点 + 簇内 `fcose` |
| AntV G6 + combo | `@antv/g6` 5.1.1 | combo | `combo-combined` + 内层 `grid` |

每个页面工具栏：

- **重新自动布局**：重新计算并应用布局（覆盖手动位置）
- **新增人物 + 跨群体关系**：在「樱木理惠」附近新增「绀野真穗」，状态栏显示旧节点位移
- **清空本地坐标**：清空 `localStorage` 并刷新

## 测试数据

`src/data.ts`：3 个群体、14 个人物（含 2 个无群体）、21 条关系，覆盖群体内 / 跨群体 / 有向 / 无向 /
同一对人物多条关系。人物名与家族名取自《你杀了谁》的原始 PPT，但**关系端点是虚构的验证数据**，不代表原著。

## 验证「布局稳定性」的方法

1. 打开任一引擎页，记下状态栏的「新增后位移」为空；
2. 点「新增人物 + 跨群体关系」；
3. 状态栏会显示类似 `0/17 个节点移动，最大 0 px` —— 说明新增节点没有触发全图重排。

验证「坐标保留」：拖动任一人物 → 刷新页面 → 状态栏显示「坐标来源：从 localStorage 恢复」，节点停在拖后的位置。

## 已知取舍（原型专属，已写入验证报告）

- **关闭了 React StrictMode**：三个画布库都会在双挂载下重复初始化，G6 的首个实例销毁后其异步 render 会报错。
  正式项目应按各库的销毁语义处理，而不是简单关闭。见 `src/main.tsx` 注释。
- **G6 关闭了动画**：入场动画在切换标签时不会结束，导致 `render()` 的 Promise 不 resolve。
- **Cytoscape 的两阶段布局是应用层代码**（`src/lib/cluster.ts`），不是引擎能力；`fcose` 不认识 compound 语义。
- **G6 的平行边是手算 `curveOffset`**：内置 `process-parallel-edges` 在本场景渲染报错。
- 页面暴露了 `window.__novelmapSpike` / `window.__spikeG6` 等调试句柄，用于自动化验证，不是产品 API。

## 辅助脚本

`scripts/probe-elk.mjs`：在 Node 里跑 ELK 的不同算法，对比画布尺寸、重叠数、各群体包围盒，
用来决定用 `layered` 还是 `stress`。这不是产品代码，但保留了当时的对比依据。

```bash
node scripts/probe-elk.mjs
```
