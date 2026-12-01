# 阶段 2 开发日志：人物与群体管理

- **状态**：✅ 已验收（2026-11-27 15:08）
- **时间**：2026-11-27，首个新增文件 14:39，浏览器验收 14:47–14:52，最终检查 14:52
- **范围**：任务书 §七 阶段 2 + 阶段 1 验收确认的 P1-1=B、P1-2=C、左栏「已分组 / 未分组」
- **不在范围**：关系管理（阶段 3）、画布与自动布局（阶段 3–4）、持久化（阶段 5）

---

## 1. 目标与完成情况

| # | 任务书要求 | 状态 | 证据 |
|---|---|---|---|
| 1 | 定义 Project / Person / Group 数据模型 | ✅ | `src/types/models.ts`、`docs/architecture/data-model.md` |
| 2 | 新建、编辑、删除人物 | ✅ | 左栏就地新建、右栏内联编辑、AlertDialog 删除确认 |
| 3 | 别名管理 | ✅ | 标签式增删，保存时去重与冲突校验 |
| 4 | 人物搜索 | ✅ | 姓名 + 别名，忽略大小写；左栏实时过滤 |
| 5 | 群体创建、编辑和删除 | ✅ | 左栏就地新建；右栏改名 / 类型 / 颜色；删除二次确认 |
| 6 | 人物与多个群体的关联 | ✅ | 人物表单多选 + 主群体设置；群体详情即时加/移成员 |
| 7 | 人物详情与群体详情侧边栏 | ✅ | 右栏详情 / 编辑 / 项目概览三态 |
| 8 | 基础数据校验 | ✅ | 姓名必填、重名、别名冲突、群体重名 |
| — | 基础测试 | ✅ | Vitest + Testing Library，5 个文件 / 43 个用例 |
| — | 阶段 1 确认项：shadcn 行为组件 | ✅ | AlertDialog / Select / Label / Sonner 已接入 |

---

## 2. 时间节点

| 时间（UTC+8） | 事件 | 结果 |
|---|---|---|
| 14:39 | 探测 shadcn registry 与 npm，写入 `components.json` | 两者均返回 200 |
| 14:39–14:41 | `shadcn add alert-dialog select label sonner` | 生成 4 个组件；同时误装 `cn`、`next-themes` |
| 14:41–14:44 | 修正生成代码与依赖 | 改回 `@/lib/utils`；移除 `cn`、`next-themes`；补 `tw-animate-css` 与 popover token |
| 14:44 | 数据层与表单组件落盘 | draft / validation / search / id / stores |
| 14:46 | 左栏、右栏、App 壳层完成；首次测试通过 | 43 用例；typecheck / lint / build 通过 |
| 14:47 | 启动 dev server，首次浏览器截图 | `phase-2-1440x900.png` |
| 14:47–14:50 | 新建、编辑、多群体、未保存守卫实测 | 全部通过；发现 toast 遮挡保存按钮并修复 |
| 14:50–14:52 | 别名搜索、删除人物、群体增删与成员移出 | 全部通过；`phase-2-1280x800.png` |
| 14:52 | 最终 format / lint / test / build | 0 error / 0 warning；43 passed；737 ms |

> 时间来自文件时间戳、命令输出与截图；未逐分钟记录的操作按区间合并。

---

## 3. 实际实现

### 3.1 数据层（内存）

- `src/lib/id.ts`：`person_<uuid>` / `group_<uuid>`，非安全上下文退化为时间戳 + 随机串。
- `src/lib/drafts.ts`：PersonDraft / GroupDraft、实体 ↔ 草稿转换、脏检查、保存前清洗。
- `src/lib/validation.ts`：姓名必填、人物/群体重名、别名冲突（全局唯一）、别名不得等于姓名。
- `src/lib/person-query.ts`：姓名 + 别名搜索、已分组 / 未分组分段。
- `src/lib/group-options.ts`：群体类型标签、8 色调色板、新建群体的取色规则。
- `src/stores/project-store.ts`：Project / Person / Group 的 CRUD、多群体归属、主群体顺延、
  删除群体剥离归属、每次写入刷新 `updatedAt`。
- `src/stores/ui-store.ts`：搜索、单选、编辑草稿、`pendingSelection` 切换守卫。

### 3.2 界面

- **左栏**：项目名、搜索、群体列表（主群体人数）、人物列表拆「已分组 / 未分组」；
  两个「+」按钮就地输入，回车创建、Esc 取消，重名显示行内错误。
- **右栏**：项目概览 / 人物详情 / 人物编辑 / 群体详情 / 群体编辑。
  - 人物编辑：姓名、别名标签、群体多选与「设为主群体」、简介、备注、显式保存 / 取消。
  - 群体编辑：名称、类型（shadcn Select）、颜色；成员在详情页管理。
  - 删除：AlertDialog 二次确认，文案说明关联处理。
  - 未保存切换：右侧面板显示「编辑人物」时点击其他对象会弹出「放弃未保存的修改？」。
- **通知**：Sonner 位于 `bottom-center`，避免遮挡右栏底部的保存 / 取消按钮。
- 右栏固定 320 px（P1-2=C），三栏各自滚动，页面无整页滚动条。

### 3.3 测试

```
src/lib/validation.test.ts              12
src/lib/person-query.test.ts             6
src/stores/project-store.test.ts        10
src/stores/ui-store.test.ts             10
src/components/layout/left-sidebar.test.tsx 5
合计                                    43
```

覆盖：校验规则、别名清洗、搜索与分段、CRUD、多群体顺序、主群体顺延、删除级联、
编辑草稿脏检查、切换守卫、左栏新建与重名错误、别名搜索。

---

## 4. 关键决策

| # | 决策 | 理由 / 影响 |
|---|---|---|
| D1 | 草稿与实体分离，显式保存 | 满足 P1-2=C；未保存状态可判定，避免半成品写入 |
| D2 | 切换守卫放在 ui-store，而不是各点击处 | 左栏、右栏、返回概览共用同一逻辑，避免遗漏 |
| D3 | `groupIds[0]` = 主群体，顺序即优先级 | 与阶段 0 Q3 的画布规则一致；删除主群体后自动顺延 |
| D4 | 别名全项目唯一，且不能与其他人物姓名/别名冲突 | 防止搜索歧义与重复人物实体 |
| D5 | 删除群体只解除归属，不删人物 | 群体是分类而非拥有者；操作可恢复（重新加入） |
| D6 | 群体成员增删即时生效 | 与「群体编辑表单」分离，减少跨人物草稿的复杂度；有 toast 反馈 |
| D7 | 编辑取消直接丢弃 | 取消是明确动作；只有「切换对象」才做二次确认 |
| D8 | 通知改到 `bottom-center` | 浏览器实测发现右下角 toast 遮住保存按钮，属真实交互问题 |

---

## 5. 文件清单

**新增**

| 文件 | 说明 |
|---|---|
| `components.json` | shadcn CLI 配置 |
| `src/lib/id.ts` / `drafts.ts` / `validation.ts` / `person-query.ts` / `group-options.ts` | 数据与校验工具 |
| `src/stores/project-store.ts` | 项目数据仓库 |
| `src/components/ui/alert-dialog.tsx` / `select.tsx` / `label.tsx` / `sonner.tsx` / `textarea.tsx` / `button-variants.ts` | UI 组件（前四者为 shadcn 生成后修正） |
| `src/components/common/confirm-dialog.tsx` / `form-field.tsx` / `section.tsx` | 表单与弹窗封装 |
| `src/components/person/alias-field.tsx` / `group-membership-field.tsx` / `person-form.tsx` / `person-details.tsx` | 人物模块 |
| `src/components/group/group-form.tsx` / `group-details.tsx` | 群体模块 |
| `src/components/layout/unsaved-changes-dialog.tsx` | 未保存切换确认 |
| `src/test/setup.ts` / `reset-stores.ts` + 5 个测试文件 | 测试基础设施 |
| `docs/architecture/data-model.md` | 数据模型文档 |
| `docs/development-log/phase-2.md` | 本文件 |
| `docs/development-log/phase-2-1440x900.png` / `-person-edit-1440x900.png` / `-unsaved-dialog-1440x900.png` / `-1280x800.png` | 本机实测截图 |

**修改**

| 文件 | 变更 |
|---|---|
| `src/stores/ui-store.ts` | 从「搜索 + 单选」扩展为草稿、守卫与删除清理 |
| `src/components/layout/left-sidebar.tsx` | 接入 store；新增就地创建、已分组/未分组、真实搜索 |
| `src/components/layout/details-panel.tsx` | 拆分为五态；移除 mock 直读 |
| `src/components/layout/app-header.tsx` / `canvas-placeholder.tsx` | 阶段标识与实时计数 |
| `src/components/ui/button.tsx` | 样式函数拆到 `button-variants.ts`（避免 fast-refresh 告警） |
| `src/app/App.tsx` | 挂载 Toaster 与未保存弹窗 |
| `vite.config.ts` / `package.json` | Vitest 配置、`test` 脚本、依赖 |
| `src/index.css` | 引入 `tw-animate-css`，补 popover token |

---

## 6. 测试与构建

```
npm run typecheck    ✅ 通过
npm run lint         ✅ 0 error / 0 warning
npm run format:check ✅ 仅 .md 被忽略（按既有 .prettierignore）
npm test             ✅ 5 files / 43 tests passed，3.32 s
npm run build        ✅ 2293 modules，737 ms
```

构建产物（阶段 2 末次）：

| 文件 | 原始 | gzip |
|---|---|---|
| `index.html` | 0.53 kB | 0.37 kB |
| CSS | 35.57 kB | 7.10 kB |
| JS | 430.28 kB | 133.06 kB |

对比阶段 1（JS 275.38 kB / 85.76 kB gzip，CSS 21.06 kB / 4.78 kB gzip）：
JS gzip +47.3 kB，主要来自 `radix-ui` 原语、Sonner 与新增组件。
阶段 3 引入图引擎时需评估动态 import，避免主包继续膨胀。

依赖变化：`radix-ui@1.8.1`、`sonner@2.0.8`、`tw-animate-css@1.4.0`（dev）；
新增 dev：`vitest@5.1.2`、`jsdom@31.0.1`、`@testing-library/react@16.3.3`、
`@testing-library/user-event`、`@testing-library/jest-dom`。
`npm install` 后 324 包、0 漏洞。

---

## 7. 浏览器实测（Chromium / IAB）

| 场景 | 操作 | 结果 |
|---|---|---|
| 新建人物 | 左栏「+」→「测试人物」→ 回车 | 21 人物；未分组 6；自动选中并显示详情 |
| 重名 | 输入「樱木千鹤」回车 | 行内错误「已存在同名人物」，未创建 |
| 编辑人物 | 改名、别名「小甲」、勾选樱木家、保存 | 已分组 16 / 未分组 5；别名与主群体正确 |
| 多群体 | 加贺加入樱木家 + 栗原家 | 详情显示两个群体、1 个主群体与「多群体」徽标 |
| 未保存守卫 | 千鹤改名后点加贺 | 弹「放弃未保存的修改？」；继续编辑保留草稿；放弃后切换且原数据未变 |
| 别名搜索 | 搜索「真穗」 | 1/20，仅桧川真穗；已分组段隐藏 |
| 删除人物 | 榊警官 → 删除 → 确认 | 19 人物；未分组 4；回到概览；toast 反馈 |
| 新建群体 | 「警视厅」 | 群体 6；自动进入群体详情 |
| 编辑群体 | 类型改「组织」、颜色 `#0891b2` | 详情徽标与颜色生效（实测 `rgb(8, 145, 178)`） |
| 成员管理 | 加贺加入后移出 | 成员 1 → 0；左侧未分组 3 → 4 |
| 删除群体 | 重新加入加贺后删除警视厅 | 群体 5；加贺保留且回到未分组；确认文案含成员数 |
| 1280×800 | 选中桧川真穗 | 三栏无整页滚动，详情与按钮完整 |

截图：[初始 1440×900](./phase-2-1440x900.png)、
[人物编辑](./phase-2-person-edit-1440x900.png)、
[未保存弹窗](./phase-2-unsaved-dialog-1440x900.png)、
[1280×800](./phase-2-1280x800.png)。

> 测试环境说明：本次内嵌浏览器（IAB）会把 CSS 退场动画冻结在 0.2 s 的帧上，导致 Radix
> 弹窗在关闭后仍停留在 DOM（`data-state="closed"`）。为继续验证后续流程，在测试页面临时注入
> `animation: none` 覆盖（未改产品代码）。真实 Chromium 中动画会正常结束；此现象不作为产品缺陷记录，
> 但阶段 6 端到端测试应在常规浏览器中复核。另：IAB 的 Playwright 点击动作在部分按钮上超时，
> 验证改用坐标点击与 `el.click()`；输入仍通过 Playwright 完成。这两点均为测试环境限制。

---

## 8. 验收对照

| 任务书验收标准 | 状态 | 证据 |
|---|---|---|
| 可以创建和管理一本小说中的人物 | ✅ | 浏览器实测 + `left-sidebar.test.tsx` + store 测试 |
| 可以创建多个家庭或组织 | ✅ | 新建群体、类型「组织」并保存 |
| 一个角色可以属于多个群体 | ✅ | 加贺 = 樱木家（主）+ 栗原家；store 顺序测试 |
| 别名搜索能够定位原人物 | ✅ | 搜索「真穗」→ 1/20 |
| 删除操作有明确确认和关联处理 | ✅ | 人物/群体 AlertDialog；群体删除剥离归属 |
| 数据模型具有稳定 ID | ✅ | `person_<uuid>` / `group_<uuid>`；不随姓名变化 |
| 基础测试 | ✅ | 43 用例全部通过 |
| 用户确认后进入阶段 3 | ✅ 阶段 2 验收通过（2026-11-27 15:08）；阶段 3 按用户指令暂不启动 | §10 |

---

## 9. 已知问题与风险

| 项 | 状态 | 计划 |
|---|---|---|
| 无持久化，刷新回到示例数据 | 预期 | 阶段 5 接入 IndexedDB |
| JS gzip 133 kB（+47 kB） | ⚠️ 可接受 | 阶段 3 图引擎动态加载；必要时拆分 radix 依赖 |
| 仅 Chromium 验证 | ⚠️ | 阶段 6 补 Firefox / Safari |
| 编辑「取消」直接丢弃草稿 | 设计选择 | 如用户需要，可在阶段 6 加确认 |
| 群体成员增删即时生效、无撤销 | 设计选择 | 阶段 5/6 评估是否并入草稿或提供撤销 |
| 无关系数据时的删除文案 | 已处理 | 文案说明阶段 3 后关系会一并处理 |
| shadcn 生成代码的 `cn` 误解析 | 已修复 | 改回 `@/lib/utils`；后续 `add` 需复查 import |
| 未测 30+ 人物性能 | 不适用本阶段 | 阶段 4 强制补测 |

---

## 10. 用户确认结果（2026-11-27）

| # | 事项 | 决定 | 落地 |
|---|---|---|---|
| Q1 | 别名全项目唯一（不得与其他人物姓名/别名重复） | **接受** | 保持 `validatePersonDraft` 现状，无需改动 |
| Q2 | 编辑「取消」直接丢弃草稿 | **接受** | 保持现状，取消不加二次确认 |
| Q3 | 群体成员增删即时生效、无撤销 | **保持现状** | 群体详情维持即时操作；不增加撤销栈或移出确认 |
| Q4 | 是否验收阶段 2 并启动阶段 3 | **验收通过；暂不启动阶段 3** | 阶段 2 关闭；阶段 3 未启动 |

本轮只确认交互规则，无代码改动。阶段 2 已验收并关闭；用户明确暂不启动阶段 3，dev server（5173）已停止。

阶段 3 计划（任务书 §七 阶段 3）：Relation 模型、有向/无向、预设与自定义类型、
同一对人物多条关系、侧边栏建关系、画布连线（技术可行时）、基础图谱展示。
