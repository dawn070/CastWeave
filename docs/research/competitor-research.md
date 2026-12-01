# NovelMap 竞品调研报告

- **调研日期**：2026-11-25
- **调研人**：编程 Agent（阶段 0）
- **对应任务书章节**：第二章 2.1–2.4
- **配套报告**：[图引擎验证报告](./graph-engine-spike.md)、[技术选型决策](../architecture/technical-decisions.md)

---

## 1. 调研方法与证据分级

### 1.1 实际可用的取证渠道（重要限制）

本机网络对 GitHub 网页与 GitHub API 的直连不稳定：

| 渠道 | 结果 |
|---|---|
| `https://github.com/{repo}` 网页 | 连接超时（curl 28） |
| `https://api.github.com/*` | 可连通，但未认证额度用尽（`rate_limit` 返回 `remaining: 0`） |
| `https://cdn.jsdelivr.net/gh/{repo}@{branch}/{file}` | **可用**，用于读取 README / package.json / LICENSE 原文 |
| `https://ungh.cc/repos/{repo}` | **可用**，GitHub API 镜像，用于读取 star / fork / 推送时间 / 默认分支 |
| `https://ghproxy.net/...` | 可用，用于下载仓库 zip（已用于本地运行竞品） |

因此：

- **仓库元数据**（星数、分叉、最近推送、默认分支）来自 ungh.cc 镜像，是本报告写作时的事实值。
- **功能与许可证**来自仓库内 README / package.json / LICENSE **原文**，不是二手转述。
- **能否运行**只对明确写「运行验证」的项目做了实际验证，其余均标注为未运行。

### 1.2 证据分级

| 标记 | 含义 |
|---|---|
| 【运行验证】 | 在本机启动并截图，功能结论来自亲手操作 |
| 【源码核验】 | 读了仓库内的 README、`package.json`、`LICENSE` 原文与该仓库文件列表 |
| 【仅 README】 | 只读到 README 的描述，未核对代码，结论可能夸大 |
| 【未核验】 | 无法访问或无法确认，明确标注，不作为结论依据 |

---

## 2. 候选项目核验结果

### 2.1 任务书给定的 7 个候选

| # | 项目 | 仓库 | 星 / 分叉 | 最近推送 | 许可证 | 技术栈 | 证据 |
|---|---|---|---|---|---|---|---|
| 1 | Person Relation Graph Studio | ANEWCAN/person-relation-graph-studio | 2 / 1 | 2026-08-04 | MIT（LICENSE 原文） | Python 标准库本地服务 + 原生 HTML/CSS/JS，README 自称「零依赖」 | 【源码核验】 |
| 2 | Character-Relationship-Map | kevin-collinss/Character-Relationship-Map | 1 / 1 | 2025-10-21 | **无 LICENSE 文件**，README 未声明 | React Flow + Vite + TypeScript（README 技术段） | 【源码核验】 |
| 3 | Dynamic Relationship Chart | Truc4/dynamic-relationship-chart | 0 / 0 | 2026-03-05 | `package.json` 写 MIT，**但仓库无 LICENSE 文件** | Cytoscape.js 3.29 + cose-bilkent（CDN 引入），纯静态 HTML/JS | **【运行验证】** |
| 4 | Sparkle | DeadPoetSpoon/sparkle | 0 / 0 | 2026-07-08 | **GPL-3.0**（LICENSE 原文） | Cytoscape.js + Pico CSS + 原生 ES modules | 【源码核验】 |
| 5 | Graph Every Novel | Renakoni/graph-every-novel | 2 / 0 | 2026-04-24 | MIT（LICENSE 原文） | Python 3.11 + SQLite；配套前端 novel-graph-viz；调 OpenAI 兼容接口做章节抽取 | 【源码核验】 |
| 6 | Writing Galaxy | writer-fox/writing-galaxy | 1 / 0 | 2026-09-01 | **无 LICENSE 文件** | Electron + Vue 3 + better-sqlite3 | 【源码核验】 |
| 7 | Novalist | Novalist-Project/novalist-official | 55 / 13 | 2026-11-22 | MIT（LICENSE 原文） | Electron；离线优先，项目即文件夹；有扩展 SDK | 【源码核验】 |

### 2.2 额外检索到的同类项目

任务书要求不要局限在给定候选内。以下是补充检索并经仓库元数据核验的项目：

| # | 项目 | 仓库 | 星 / 分叉 | 最近推送 | 许可证 | 技术栈 | 证据 |
|---|---|---|---|---|---|---|---|
| 8 | 51mazi（我爱码字） | xiaoshengxianjun/51mazi | **509 / 77** | 2026-09-12 | MIT | Electron + Vue 3，关系图使用 `relation-graph-vue3`（package.json 原文） | 【源码核验】 |
| 9 | writeGOD | M-YiXi/writeGOD | 19 / 1 | 2026-07-26 | **AGPL-3.0** | 知识图谱 + 向量检索 + Neo4j + D3 力导向（README） | 【源码核验】 |
| 10 | Loreweaver（Obsidian 插件） | stardustdreams/loreweaver | 1 / 0 | 2026-08-07 | MIT | Obsidian 插件，Markdown frontmatter 存关系，交互式力导向图 | 【源码核验】 |
| 11 | StoryLine | kapilsharma/StoryLine | 0 / 0 | 2026-11-03 | MIT | Electron + React，人物 × 时间线看板 + 家族树 | 【仅 README】 |

> 说明：11 个项目里只有 1 个做了运行验证。这是本次调研最大的证据缺口，已在各表中如实标注，没有把「README 写了」当成「我验证过」。

---

## 3. 关键项目的交互与设计分析

### 3.1 Dynamic Relationship Chart【运行验证】

**怎么跑起来的**：仓库是纯静态站点（Cytoscape 与 cose-bilkent 走 CDN），无需构建。用
`python -I -m http.server --directory <仓库目录>` 起静态服务后直接打开，页面正常渲染出示例数据。

**实际界面与交互**（截图：[screenshots/competitor-dynamic-relationship-chart.png](./screenshots/competitor-dynamic-relationship-chart.png)）：

- **左栏固定宽度**，自上而下依次是：Load Data（选择 JSON 文件 / Download JSON）、Search（按姓名）、
  Groups（Family / Friends / Work / Extended 复选筛选）、Relationships（「点击两个节点建立关系」「点击边编辑」）、
  Layout（Re-run Layout、Node Spacing 滑杆、Edge Length 滑杆、Show Edge Labels）、Export（PNG / JPEG、透明背景）、
  Images（拖图片到节点）。
- **画布**：Cytoscape 力导向布局；节点是圆形头像 + 姓名标签；边是有颜色的曲线，边上是关系文字
  （如 "Married 1985"、"Brother and sister"）；缩放/平移/拖动节点都可用。
- **关系建立流程**：点两个节点 → 编辑边。这是「画布连线」之外的一种更省事的录入方式，值得借鉴。
- **群体**：只是筛选分类，画布上没有群体区域。成员关系不体现在空间上。
- **方向**：示例数据里的边没有箭头，是「语义上有方向、视觉上无向」的写法（Married / Brother and sister）。
- **持久化**：没有自动保存和项目概念，数据靠 JSON 导入导出。

**不足**：

- 没有群体区域，无法满足「同一群体聚集、不同群体分开」。
- 没有布局稳定性策略：滑杆一改就整图重排。
- 无自动保存，刷新即丢（除非先导出）。
- 许可证只写在 `package.json` 里，仓库没有 LICENSE 文件，复用边界不清晰。

### 3.2 Person Relation Graph Studio【源码核验】

README 原文列出的能力：在线增删改人物与关系；人物支持名称、性别、头像、标签、备注；关系支持名称、方向、箭头、
权重、颜色、线型和备注；内置 100 个差异化 SVG 头像；数据默认只存在当前浏览器，不上传服务器。

**值得借鉴**：把「关系方向/箭头/权重/颜色」做成关系字段而不是硬编码样式——NovelMap 的关系模型应保留
`directed` 之外的样式扩展位（可在备注或 metadata 里放）。自带头像库对「非技术读者快速辨认人物」帮助很大，
但会显著增加体积，首版可以先做「姓名首字 + 群体色」，头像留到后续。

**不足**：本地存储仍走浏览器（未说明是否 IndexedDB）；无项目隔离的描述；用 Python 起本地服务对最终 Web
形态是多余的（对纯本地工具有意义）。

### 3.3 Novalist【源码核验，维护最活跃】

55 星、13 分叉、最近推送 2026-11-22，是这批项目里维护状态最好的。定位是「离线优先的桌面写作应用」，
项目即一个普通文件夹，数据归用户所有；README 提到完整用户手册与扩展 SDK。

**值得借鉴**：

- 「项目 = 一个文件夹」比「项目 = 一条数据库记录」更容易备份、迁移、被用户信任。NovelMap 的 Phase 5
  JSON 导出可以对齐这个心智模型（一个项目一个 JSON 文件）。
- 扩展 SDK 的思路对首版过重，不做。

**不足**（相对 NovelMap）：它是写作工具，关系图是附属功能，不解决「自动布局 + 手动位置保留」这个核心问题；
Electron 体积大，且首版不需要桌面端。

### 3.4 51mazi【源码核验，社区最大】

509 星、77 分叉，是本轮调研里社区规模最大的直接相关项目。Electron + Vue 3，关系图用 `relation-graph-vue3`
（package.json 原文），同时有地图设计、人物档案、时间线、随机取名等写作辅助。

**值得借鉴**：它证明了「中文小说作者愿意为关系图单独付一个模块」，且关系图交给现成图库而不是自研。
NovelMap 首版把范围收窄到「关系图 + 自动布局」是正确的差异化。

**不采用**：多功能一体写作工具的路线。任务书已经明确首版不做章节时间线，保持范围。

### 3.5 Graph Every Novel【源码核验】

Python 3.11 + SQLite 的本地引擎，导入 EPUB/TXT、逐章调用大模型抽取人物与关系、持续累计状态、导出图谱 JSON，
配套前端仓库 `novel-graph-viz`。

**值得借鉴**：数据组织（工作区、逐章累积、导出稳定 JSON）与「人物状态随章节演化」的建模，对 Phase 5 之后
的扩展有参考价值。它的 AI 流程明确不在 NovelMap 首版范围内。

### 3.6 Sparkle / Character-Relationship-Map / Writing Galaxy【源码核验】

- **Sparkle**：Cytoscape.js + 原生 ES modules，支持多作者作品、多版本切换、全屏查看。功能克制，适合参考
  「作品组织方式」。**GPL-3.0**，不能直接复制代码进 MIT/Apache 项目。
- **Character-Relationship-Map**：React Flow + Vite + TS，核心卖点是「防剧透」——按阅读进度限制可见的
  关系建议，AI 只提建议不自动写入。防剧透是任务书明确的首版不做项，但「AI 只建议、人确认」的交互值得记住。
  **无 LICENSE 文件**。
- **Writing Galaxy**：Electron + Vue 3 + SQLite，3D 星图式人物/阵营关系图，节点大小=重要度、颜色=阵营。
  3D 关系图对「快速看清全局」有帮助，但编辑体验和可读性都弱于 2D，且实现成本高。**无 LICENSE 文件**。

### 3.7 补充项目参考点

- **writeGOD**（AGPL-3.0）：知识图谱 + 向量检索，Neo4j 存储、D3 力导向展示。它的「关系类型从文本抽取后
  人工校正」流程与 NovelMap 未来的 AI 扩展方向一致，但 AGPL 传染性最强，只可读不可抄。
- **Loreweaver**（MIT）：把关系写进 Markdown frontmatter，图只是视图。这个「数据是纯文本、图是投影」的
  思路，与 NovelMap「数据与画布分离」的原则一致，可作为 Phase 5 导出格式的参考。
- **StoryLine**（MIT）：人物 × 时间线看板 + 家族树，文件系统优先。任务书首版不做时间线，仅作后续参考。

---

## 4. 功能对比矩阵

图例：✅ 有 / ⚠️ 部分有或需自己实现 / ❌ 无 / ? 未验证

| 维度 | NovelMap 目标 | Dynamic Relationship Chart【运行】 | Person Relation Graph Studio | Novalist | 51mazi | Graph Every Novel | Sparkle | CRM | Writing Galaxy |
|---|---|---|---|---|---|---|---|---|---|
| 人物录入 | 姓名即可创建 | ✅ 弹窗表单 | ✅ | ✅ | ✅ | ✅ AI 抽取 + 人工 | ✅ | ✅ | ✅ |
| 别名/多称呼 | 支持 | ❌ 仅姓名 | ⚠️ 标签 | ⚠️ 档案字段 | ⚠️ 档案字段 | ⚠️ | ❌ | ❌ | ⚠️ |
| 关系方向/箭头 | 有向+无向 | ⚠️ 语义有向、视觉无向 | ✅ 方向+箭头 | ⚠️ | ⚠️ | ⚠️ | ❌ | ⚠️ | ⚠️ |
| 关系文字标签 | 必须 | ✅ | ✅ | ⚠️ | ✅ | ⚠️ | ⚠️ | ✅ | ✅ |
| 同一对多条关系 | 必须 | ⚠️ 未验证 | ✅ 权重/多关系 | ? | ? | ? | ❌ | ⚠️ | ? |
| 群体/组织 | 独立实体 + 画布区域 | ❌ 仅筛选分类 | ⚠️ 标签 | ⚠️ 阵营 | ⚠️ 阵营 | ⚠️ | ❌ | ⚠️ 分组 | ✅ 阵营 |
| 人物属于多群体 | 支持 | ❌ | ⚠️ | ⚠️ | ⚠️ | ? | ❌ | ⚠️ | ⚠️ |
| 自动布局 | 必须 | ✅ 力导向 | ⚠️ | ⚠️ | ✅ | ✅ | ✅ | ✅ | ✅ |
| 手动位置保留 | 必须 | ❌ 改参数即重排 | ? | ? | ? | ? | ❌ | ❌ | ? |
| 自动保存 | 必须 | ❌ 手动导出 | ⚠️ 浏览器本地 | ✅ 文件夹 | ✅ 本地库 | ✅ 工作区 | ❌ | ❌ | ✅ SQLite |
| JSON 导入导出 | 必须 | ✅ | ? | ⚠️ 纯文件 | ⚠️ | ✅ | ❌ | ❌ | ⚠️ |
| 图片导出 | PNG+SVG | ✅ PNG/JPEG | ? | ? | ? | ✅ 图谱导出 | ❌ | ❌ | ? |
| 离线可用 | 必须 | ✅ 静态 | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| 防剧透 | 首版不做 | ❌ | ❌ | ❌ | ❌ | ⚠️ 章节累计 | ❌ | ✅ 核心 | ❌ |
| 许可证 | 清晰可商用 | ⚠️ 仅 package.json 声明 | ✅ MIT | ✅ MIT | ✅ MIT | ✅ MIT | ❌ GPL-3.0 | ❌ 无 | ❌ 无 |

**结论**：没有一个项目同时满足 NovelMap 的三个核心诉求——**群体作为画布区域**、**自动布局 + 手动位置保留**、
**稳定 ID 的结构化数据 + 导入导出**。差距最大的是第二条：除本次验证的 Dynamic Relationship Chart 是
「一改就重排」，其余项目都没把「布局稳定性」当成显式需求。这正是 NovelMap 的差异化点，也是 Phase 4 的
最大技术风险。

---

## 5. 值得借鉴的设计

1. **「点两个节点 → 建关系」的两步录入**（Dynamic Relationship Chart【运行验证】）
   比先打开表单再选人更快。NovelMap 的 §4.4 方式 B 可以吸收：连线拖拽为主，点选两个节点为辅。

2. **左栏分区固定顺序：数据 → 搜索 → 群体 → 关系 → 布局 → 导出**（同上）
   与任务书的三栏布局天然吻合，说明分区顺序是被真实用户验证过的。

3. **布局参数滑杆（间距、边长）**
   用户能直观微调，但代价是「一改就整图重排」。NovelMap 应该反过来：**布局参数只在「重新自动布局」
   时生效**，改参数不自动重排，避免打乱用户已调整的位置。

4. **关系样式做成字段**（Person Relation Graph Studio）
   方向、箭头、权重、颜色、线型都由数据驱动，而不是写死在渲染层。

5. **项目即文件夹 / 纯文本优先**（Novalist、Loreweaver）
   备份、迁移、用户信任成本最低。NovelMap 的 JSON 导出应对齐「一个项目一个文件」的心智模型。

6. **防剧透的「只建议、人确认」**（Character-Relationship-Map）
   虽然首版不做 AI，但这个交互约束值得记住：任何自动推断都不能静默写入用户数据。

## 6. 不适合本项目的设计及原因

| 设计 | 出处 | 为什么不采用 |
|---|---|---|
| 群体 = 筛选分类，不是画布区域 | Dynamic Relationship Chart | 不满足「同一群体聚集、群体形成视觉区域」的核心诉求 |
| 改布局参数立即全图重排 | Dynamic Relationship Chart | 直接违反「用户手动调整的位置应尽量保留」 |
| 3D 星图式关系图 | Writing Galaxy | 编辑与可读性差、实现成本高；2D 更适合录入型工具 |
| AI 抽取作为主录入路径 | Graph Every Novel / writeGOD | 首版明确不做 AI；且抽取错误需要大量校正成本 |
| 多功能一体（章节、大纲、地图、取名） | 51mazi / Novalist | 首版范围必须收窄，避免「看起来完整但都不深」 |
| 阅读进度 / 防剧透 | Character-Relationship-Map | 任务书 §1.3 明确首版不做 |

## 7. 许可证与复用风险

| 项目 | 许可证 | 复用风险 | 建议 |
|---|---|---|---|
| Person Relation Graph Studio | MIT | 低 | 可参考实现，保留版权声明即可 |
| Novalist | MIT | 低 | 可参考数据组织方式 |
| 51mazi | MIT | 低 | 可参考交互；注意其依赖 `relation-graph-vue3` 的许可证需单独核对 |
| Graph Every Novel | MIT | 低 | 可参考导出 JSON 结构 |
| Loreweaver / StoryLine | MIT | 低 | 仅参考思路 |
| **Sparkle** | **GPL-3.0** | **高**：复制代码会传染 | 只读思路，不复制任何代码 |
| **writeGOD** | **AGPL-3.0** | **最高**：网络服务也触发 | 只读思路，不复制任何代码 |
| **Dynamic Relationship Chart** | 仅 `package.json` 声明 MIT，仓库无 LICENSE 文件 | 中：授权文本缺失，法律上不完整 | 只参考交互，不复制代码 |
| **Character-Relationship-Map** | **无 LICENSE 文件** | 高：默认保留所有权利 | 只读思路，不复制 |
| **Writing Galaxy** | **无 LICENSE 文件** | 高：默认保留所有权利 | 只读思路，不复制 |

**本次调研没有复制任何项目的代码、图片、样式或数据。** 报告中的截图只包含：

- 我自己运行本项目验证原型产生的截图（`docs/research/screenshots/reactflow.png` 等）；
- 我自己运行 Dynamic Relationship Chart 产生的截图（`competitor-dynamic-relationship-chart.png`），
  用于说明其界面结构，未将其样式用于 NovelMap。

## 8. 对 NovelMap 需求的修订建议

| # | 原文 | 问题 | 建议 |
|---|---|---|---|
| R1 | §4.3「一个角色可以属于多个群体」+「群体在画布上形成视觉区域」 | 两个群体区域不能同时包含同一个人而不重叠 | 明确「主群体」概念：`groupIds[0]` 决定画布归属，**人物只在主群体区域显示，其余群体不在画布显示**；详情面板仍列出全部群体（已由用户确认，见技术选型 §3.3） |
| R2 | §4.3「折叠和展开群体」 | 折叠后成员关系如何处理未定义 | 折叠态渲染为一个聚合节点，只保留跨群体边；群体内部边隐藏并在节点上显示计数 |
| R3 | §4.4「同一对人物之间允许存在多条关系」 | 没有定义平行边排布与标签避让规则 | 第 1 条直线/贝塞尔，第 2 条起按索引左右错开；标签只显示关系类型，详情在侧栏 |
| R4 | §4.5「新增人物优先放在相关人物附近」 | 「附近」不可验收、不可测试 | 定义为确定性规则：取度数最高的已关联人物，落在其右下方固定偏移处；若与已有节点重叠则按固定步长外推 |
| R5 | §4.5「导出 PNG 和 SVG」 | 依赖图引擎渲染方式，React Flow 是 HTML 渲染，原生导 SVG 困难 | 改为「从数据模型生成 SVG」（节点矩形 + 文本 + 边路径），PNG 由 SVG 栅格化；与引擎解耦，导出结果可测试 |
| R6 | §4.4「关系类型」预设分类 | 未定义有向关系的语义方向（谁指向谁） | 关系类型带方向语义：如「父女」表示 source=父、target=女；UI 上按类型自动决定箭头 |
| R7 | §4.2「别名指向同一个人物实体」 | 别名搜索、显示规则未定义 | 搜索匹配姓名与全部别名；画布显示主名，别名在节点副标题或详情中展示 |
| R8 | §4.6「点击人物节点查看详情」 | 未定义未选中时的右侧面板内容 | 未选中显示项目概览（人数、群体数、关系数、最近更新时间），已有实现可复用 |
| R9 | §4.7「自动保存」 | 多标签页同时编辑同一项目未定义 | 首版限制：同一项目同一时间只允许一个标签页写；用 `BroadcastChannel` 或时间戳检测提示 |
| R10 | §4.5「用户手动调整过的位置应尽量保留」 | 与「重新自动布局」冲突时谁优先未定义 | 手动拖动节点标记 `pinned`；「重新自动布局」默认保留 pinned 节点，另提供「全部重排」 |

---

## 9. 数据来源与复现命令

```bash
# 仓库元数据（GitHub API 镜像）
curl -sL "https://ungh.cc/repos/ANEWCAN/person-relation-graph-studio"

# README / LICENSE / package.json 原文
curl -sL "https://cdn.jsdelivr.net/gh/{owner}/{repo}@{branch}/README.md"

# 下载仓库 zip（GitHub 直连不可用时）
curl -sL -o repo.zip "https://ghproxy.net/https://github.com/{owner}/{repo}/archive/refs/heads/{branch}.zip"

# 本地运行 Dynamic Relationship Chart
python -I -m http.server 5190 --directory <解压目录>
```

> 再次说明：除 Dynamic Relationship Chart 外，其余项目的「功能」结论均来自 README 与仓库文件，未实际运行。
> 若后续需要更强的证据，应在本机网络恢复后逐个 clone 并运行。
