# 阶段 7 开发日志：完整测试、体验优化与 Web 发布

- **状态**：✅ **已验收**（2026-12-01 19:34）
- **时间**：2026-12-01 18:36–19:34（UTC+8）
- **范围**：任务书 §七 阶段 7；另按用户 2026-12-01 的决定补做任务书 §4.1 的最小项目管理
- **测试报告**：[`docs/testing/phase-7-test-report.md`](../testing/phase-7-test-report.md)
- **部署说明**：[`docs/deployment.md`](../deployment.md)
- **用户说明**：[`docs/user-guide.md`](../user-guide.md)
- **更名**：项目于 2026-12-01 19:55 由 NovelMap 更名为 CastWeave；本日志保留阶段执行时的原名。

---

## 1. 目标与启动确认

按任务书阶段 7：真实场景端到端测试、CRUD / 布局 / 导入导出 / 刷新恢复复核、
加载与运行性能优化、部署配置、用户说明与测试报告。

启动前发现两个范围/交付缺口，经用户确认：

| # | 缺口 | 用户决定 |
|---|---|---|
| 1 | 任务书 §4.1 项目管理从未排进阶段 1–6，而阶段 7 验收第 1 步是「新建项目」 | **本阶段补最小多项目管理**（列表、新建、切换、重命名、删除、隔离） |
| 2 | 未指定部署目标 | **通用静态部署包**：dist、相对路径、Nginx / Docker / 任意静态托管说明；不对外发布 |
| 3 | 端到端测试如何固化 | **新增 Playwright E2E**，使用本机 Chrome，不下载浏览器 |

---

## 2. 时间节点

| 时间（UTC+8） | 事件 | 结果 |
|---|---|---|
| 18:36 | 读取任务书、进度记录、现有代码；跑基线 | 191 用例通过；确认项目管理缺失 |
| 18:37 | 登记阶段 7 目标、计划文件、风险、验收方式 | `docs/progress.md` §7 |
| 18:38–18:42 | 多项目存储、活跃项目 ID、同步日志归属、项目仓库 | `tsc` 通过 |
| 18:42 | 项目管理服务与项目菜单 UI | 新建 / 切换 / 重命名 / 删除可用 |
| 18:42 | 项目管理单测 | 22 个相关用例通过 |
| 18:43 | 安装 `@playwright/test`；`npm audit fix` 修复 cross-spawn | 0 vulnerabilities |
| 18:44 | 首轮 E2E | 3 个失败；画布停在「正在布局…」 |
| 18:46 | 定位 `layoutRequested` 未随项目切换重置 | 新增 `layoutProjectId` 复位逻辑 |
| 18:47 | 修正 E2E 期望（空群体不渲染区域；删除全部项目的回退顺序） | — |
| 18:49 | 全量 E2E | 5 个通过，含真实关闭浏览器重开 |
| 18:52 | 性能基线 / 优化：骨架屏、依赖分包、相对 base | FCP 456 → 144–216 ms |
| 18:53 | 分包配置误把 ELK 并入静态 chunk，首屏多 1.4 MB | 排除 `elkjs`，恢复动态 chunk |
| 18:55 | 部署配置与文档；子路径静态服务验证 | `/novelmap/` 下 20 人物、0 失败请求 |
| 18:56 | 删除项目前自动备份 | 单测通过 |
| 18:57 | 用户说明、部署说明、测试报告 | 文档就位 |
| 18:58 | 项目菜单截图（1440 / 1280） | `phase-7-*.png` |
| 19:00–19:05 | 格式 / Lint / 类型 / 单测 / E2E / 构建复跑 | 全部通过 |

---

## 3. 实际实现

### 3.1 多项目管理（任务书 §4.1）

**存储**

- `projects` 表由「始终一行」改为「一行一个项目」；`saveStoredProject` 只 `put` 当前项目，不删除其他行。
- 新增 `loadStoredProjectById`、`listStoredProjects`、`deleteStoredProject`。
- 新增 `localStorage['novelmap:active-project']`：启动时按它恢复上次打开的项目，而不是「最近保存的那一行」。
- 同步日志写入 `projectId`；恢复时只有日志与目标项目一致才采用，避免打开 A 却恢复 B。

**业务（`src/services/project-library.ts`）**

| 操作 | 行为 |
|---|---|
| 新建 | 校验名称（非空、≤60 字、全局唯一）→ 落盘当前项目 → 创建空白快照 → 切换 |
| 切换 | 落盘当前 → 按 ID 读取 → 校验 → 应用；失败不改动当前项目 |
| 重命名 | 校验唯一后更新名称并落盘 |
| 删除 | 二次确认由 UI 负责；先排空写入队列 → 写 `delete-project` 备份 → 删除 → 打开最近剩余项目；没有剩余则创建「未命名项目」 |
| 未保存守卫 | 有未保存的人物/群体编辑时，新建/切换/删除被阻止并提示 |

**导入语义保持不变**：导入替换当前项目，保留文件中的项目 ID；替换前备份，导入成功后删除旧项目行，
避免同一份数据出现两个项目。

**界面（`ProjectSwitcher`）**

- 左栏顶部「当前项目」改为按钮，打开项目菜单；
- 列出全部项目（人物 / 关系数、更新时间、当前标记），点击切换；
- 菜单右上角「+」新建，底部「重命名 / 删除」，内联输入与居中确认弹窗；
- 沿用阶段 6 的 popover 材质与 iOS 控件。

### 3.2 阻断缺陷修复：新项目不布局

**现象**：新建项目、导入无坐标项目、或切换回没有布局的项目后，画布永久显示「正在布局…」。

**根因**：`GraphCanvas` 用 `layoutRequested` 保证「首次进入只布局一次」；该标记是整页级的，
切换项目后没有重置。新项目没有 `NodeLayout`，但守卫已为 `true`，首次布局永远不会再触发。

**修复**：增加 `layoutProjectId`，当 `project.id` 变化时把 `layoutRequested` 复位；
每个项目允许触发一次首次布局，已有坐标的项目仍不会重复布局。

**验证**：新建 5 群体 / 6 人物、导入 30 人无坐标数据、切换回有坐标项目，三者均正常；
E2E 覆盖。

### 3.3 性能

| 改动 | 目的 |
|---|---|
| `index.html` 启动骨架屏 | React 与 IndexedDB 就绪前先显示品牌与「正在打开项目…」，支持明暗与减少动效 |
| Rolldown `codeSplitting` 分组 | react / xyflow / ui / dexie 独立 chunk，首屏并行下载、回访命中缓存 |
| 显式保留 `elkjs` 动态 chunk | 避免被并入静态依赖；首版配置曾导致 ELK 1.4 MB 进入首屏，已修正 |
| `base: './'` | 静态资源相对路径，支持任意子目录部署 |

实测见测试报告 §7：FCP 456 ms → 144–216 ms；首屏静态 JS 278.8 KB gzip（阶段 6 为 277.2 KB）；
首次节点出现 433–632 ms，与优化前 460 ms 同一量级，瓶颈仍是 ELK 动态 chunk。

### 3.4 部署

- `deploy/nginx.conf`：SPA 兜底、`/assets/*` 一年 immutable、`index.html` no-cache、gzip、安全头；
- `deploy/Dockerfile`：`node:24-alpine` 构建 + `nginx:1.27-alpine` 托管；
- `.dockerignore`：排除 node_modules / dist / 文档 / 原始素材；
- `docs/deployment.md`：任意静态托管、Nginx、Docker、缓存、子路径、数据位置与备份；
- 清理 `public/tmp-large.json`、`public/tmp-restore.json`（阶段 5/6 遗留测试文件，会被打进 dist）。

### 3.5 E2E

`playwright.config.ts`：`channel: 'chrome'`、1440×900、`webServer` 先 `npm run build` 再 `npm run preview`，
且 `reuseExistingServer: false`——避免复用旧 dist 造成假通过（本轮曾因此多跑一次）。

| 文件 | 场景 |
|---|---|
| `e2e/acceptance.spec.ts` | 最终验收全流程；30/5/40 压力数据；损坏 JSON；项目管理 CRUD |
| `e2e/persistence.spec.ts` | 真实关闭 Chrome 进程后重开，20 人物 / 18 关系恢复 |
| `e2e/edge.spec.ts` | Edge 冒烟：加载画布、新建项目、无 pageerror |
| `e2e/helpers.ts` | 项目 / 群体 / 人物 / 关系 / 导入的公共操作 |

---

## 4. 关键决策

| # | 决策 | 理由 |
|---|---|---|
| 1 | 活跃项目存 localStorage，而不是「最近保存的一行」 | 多项目下最近保存的可能是后台自动保存的另一个项目；用户预期是「上次打开的那个」 |
| 2 | 同步日志带项目 ID | 防止切换项目后关闭页面，恢复时把旧项目日志套到新项目 |
| 3 | 删除项目前自动备份 | 任务书 §九.8 要求高危操作有保护；界面确认之外再加一层可人工恢复的快照 |
| 4 | 导入仍为「替换当前项目」 | 保持阶段 5 已验收的语义与「导出再导入」一致性；多项目下不额外制造重复项目 |
| 5 | E2E 使用本机 Chrome（channel） | 不下载 ~150 MB 浏览器；本机已有 Chrome / Edge；文档写明前置条件 |
| 6 | `reuseExistingServer: false` | E2E 必须验证最新构建；复用旧服务会让「修复是否生效」无法判断 |
| 7 | ELK 不参与静态分包 | 它必须保持动态 import；否则首屏多下载 1.4 MB |

---

## 5. 文件清单

新增：

| 文件 | 说明 |
|---|---|
| `src/database/active-project.ts` | 活跃项目 ID 读写 |
| `src/services/project-library.ts` + `.test.ts` | 项目列表 / 新建 / 切换 / 重命名 / 删除 / 导入替换 |
| `src/components/layout/project-switcher.tsx` | 左栏项目菜单 |
| `playwright.config.ts`、`e2e/*` | E2E 配置、验收 / 持久化 / Edge 场景、公共操作 |
| `deploy/nginx.conf`、`deploy/Dockerfile`、`.dockerignore` | 静态部署包 |
| `docs/deployment.md`、`docs/user-guide.md` | 部署说明、用户使用说明 |
| `docs/testing/phase-7-test-report.md`、`docs/development-log/phase-7.md` | 测试报告、本日志 |
| `docs/development-log/phase-7-project-menu-1440x900.png`、`-1280x800.png`、`phase-7-graph-1280x800.png` | 截图 |

修改（主要）：

| 文件 | 改动 |
|---|---|
| `src/database/db.ts`、`project-repository.ts`、`autosave.ts` | 多项目行、按 ID 读取、活跃项目恢复、日志归属 |
| `src/stores/project-store.ts` | `renameProject` |
| `src/components/layout/left-sidebar.tsx` | 接入 `ProjectSwitcher` |
| `src/components/data/data-actions.tsx` | 导入走 `replaceCurrentProject`，清理旧项目行 |
| `src/components/graph/graph-canvas.tsx` | 修复项目切换后不布局；`projectId` 依赖 |
| `src/database/*.test.ts` | 多项目仓库 / 活跃恢复 / 日志隔离 |
| `vite.config.ts` | `base: './'`、分包、Vitest 排除 e2e / spike |
| `index.html` | 启动骨架屏、图标相对路径 |
| `tsconfig.json` | 纳入 `e2e` 与 Playwright 配置的类型检查 |
| `package.json` / `package-lock.json` | `@playwright/test`、`test:e2e`；cross-spawn 升级 |
| `.gitignore` / `.prettierignore` | 忽略 Playwright 产物与临时脚本 |
| `docs/architecture/data-model.md`、`data-backup.md`、`technical-decisions.md` | 多项目存储、删除备份、导入语义更新 |
| `public/` | 删除两个遗留测试 JSON |

---

## 6. 测试与构建

```
npm run typecheck    ✅ 通过
npm run lint         ✅ 0 error / 0 warning
npm run format:check ✅ 通过
npm test             ✅ 21 files / 211 tests passed（含性别追加）
npm run test:e2e     ✅ 7 tests passed（含性别场景；Chrome 5 + Edge 1 + 真实重开）
npm run build        ✅ 通过
```

构建产物：入口 131.93 kB（gzip 38.04）/ react 218.75（68.27）/ xyflow 247.44（85.16）/
ui 177.83（56.06）/ dexie 97.73（31.28）/ ELK 动态 1,466.11（453.41）/ CSS 70.56（13.27）。

---

## 7. 截图

| 文件 | 内容 |
|---|---|
| `phase-7-project-menu-1440x900.png` | 项目菜单：两个项目、当前标记、新建 / 重命名 / 删除 |
| `phase-7-project-menu-1280x800.png` | 1280 宽度下的项目菜单 |
| `phase-7-graph-1280x800.png` | 20 人物 / 18 关系在 1280 下的最终画布 |
| `phase-7-gender-1440x900.png` | 人物卡片 ♂ / ♀ 与未填写提示 |
| `phase-7-gender-relation-1440x900.png` | 男→男时夫妻 / 订婚 / 父女等被禁用 |

---

## 8. 已知问题与风险

| 项 | 状态 | 说明 |
|---|---|---|
| Firefox / Safari 未验证 | ⚠️ | 本机无 Firefox；Safari 不能在 Windows 运行 |
| Nginx / Docker 未实际运行 | ⚠️ | 配置已提供；只验证了 `dist/` 在根路径与子路径下的静态服务 |
| 首次布局等待 ELK 450 KB | ⚠️ | 动态 chunk；弱网下「正在布局…」持续时间更长 |
| 20 人适应缩放 56% | ⚠️ | 阶段 4 布局遗留，未在本阶段改布局算法 |
| 无成员群体不出现在画布 | 设计 | 左栏仍列出；区域由成员包围盒推导 |
| 删除项目界面无法直接恢复备份 | 设计 | 备份写入 `backups` 表，按 `data-backup.md` §4.2 人工恢复 |
| 生产构建 `use no memo` 警告 | 已知 | 依赖包级，不影响运行 |
| 导入不能「另存为新项目」 | 保留 | 与阶段 5 验收语义一致；可在后续版本增加入口 |

---

## 9. 验收前追加：人物性别与关系过滤（2026-12-01 19:30）

> 阶段 7 自测完成后、用户验收前提出的新需求。

### 9.1 需求

1. 新增人物时建议填写性别；
2. 人物卡片姓名后显示 ♂（天蓝）/ ♀（粉红），未知不显示；
3. 建立关系时按性别禁用不可能的类型，例如男–男不能夫妻、父女。

### 9.2 实现

| 层 | 改动 |
|---|---|
| 数据模型 | `Person.gender?: 'male' \| 'female'`；缺省表示未知 |
| 版本 | `CURRENT_SCHEMA_VERSION` 1 → 2；`MIGRATIONS[1]` 为纯增量 no-op；导入缺省性别按未知处理 |
| 录入 | 左栏新建人物增加「性别：未设置 / ♂ / ♀」；人物编辑表单增加「性别」分段控件 |
| 提示 | 人物详情未填写时显示「未填写性别 · 建议补充」 |
| 画布 | 人物卡片姓名右侧显示 `--gender-male` / `--gender-female` 符号，姓名可截断、符号不截断 |
| 导出 | SVG / PNG 用同一组颜色；符号使用系统符号字体，避免内嵌 Inter 拉丁子集缺字 |
| 关系 | `genderConflictReason(type, source, target)` 纯函数；弹窗禁用冲突预设并说明原因；端点变化时清空已失效类型 |
| 兼容 | 已有关系不删除、不改写；编辑旧关系时提示不一致；任一端未知不限制 |

### 9.3 规则

| 类型 | 约束 |
|---|---|
| 夫妻 / 订婚 | 一男一女 |
| 父女 | 起点男、终点女 |
| 父子 / 兄弟 | 两端男 |
| 母女 / 姐妹 | 两端女 |
| 母子 | 起点女、终点男 |
| 其他（祖孙、叔侄、同事、自定义等） | 不限制 |

### 9.4 验证

```
npm run typecheck    ✅ 通过
npm run lint         ✅ 0 error / 0 warning
npm run format:check ✅ 通过
npm test             ✅ 21 files / 211 tests passed
npm run test:e2e     ✅ 7 tests passed（含性别场景）
npm run build        ✅ 通过
```

E2E `e2e/gender.spec.ts`：新建男 / 女 / 男 / 未知四个人物 → 卡片符号正确 → 未填写显示建议 →
男→女时夫妻可选、母女 / 姐妹禁用 → 男→男时夫妻 / 订婚 / 父女禁用、父子 / 兄弟可选 →
男→未知时不限制。

### 9.5 取舍

- 夫妻 / 订婚按一男一女过滤；如果以后需要支持同性伴侣，需要增加「不按性别过滤」开关。
- 前任 / 离异暂不按性别限制（历史关系可能复杂）。
- 已有关系不自动删除，避免用户补填性别时丢数据。
- 自定义关系类型不参与过滤（语义未知）。

---

## 10. 验收结果（2026-12-01 19:34）

**用户回复「验收通过！」，阶段 7 关闭。** 验收覆盖：

- 项目管理（新建 / 切换 / 重命名 / 删除、数据隔离）；
- 性别标识（♂ / ♀、未知不显示、详情建议）与关系类型性别过滤；
- 画布布局、拖动坐标、刷新恢复、真实关闭浏览器重开；
- JSON 导出 / 导入、SVG / PNG 导出、明暗主题、左栏收起；
- v1 → v2 数据迁移；
- 211 Vitest + 7 Playwright E2E、typecheck / lint / build 全部通过。

无遗留阻塞问题；Firefox / Safari、Nginx / Docker 实跑等作为已知限制保留。
**阶段 8 未启动，等待用户明确指令。**

---

## 11. 下一阶段

阶段 8：桌面端扩展（Tauri / Electron 比较、SQLite 与 IndexedDB 取舍、Windows 安装包）。
**阶段 7 已验收；阶段 8 需要用户的明确指令后才启动。**
