# CastWeave 数据模型（阶段 5）

> 适用范围：阶段 2「人物与群体管理」+ 阶段 3「人物关系管理与基础图谱」+ 阶段 4「自动布局、群体可视化与画布交互」
> + 阶段 5「持久化、导入导出和稳定性」。
> 代码来源：[`src/types/models.ts`](../src/types/models.ts)、[`src/lib/drafts.ts`](../src/lib/drafts.ts)、
> [`src/lib/relations.ts`](../src/lib/relations.ts)、[`src/lib/validation.ts`](../src/lib/validation.ts)、
> [`src/lib/project-file.ts`](../src/lib/project-file.ts)、
> [`src/stores/project-store.ts`](../src/stores/project-store.ts)。
> 布局与画布状态：坐标由 `NodeLayout` 承载（§1.5），折叠与视口属于展示状态（`ui-store`）；
> 布局规则见 [布局策略](./layout-strategy.md)；存储、备份与恢复见 [数据备份](./data-backup.md)。

---

## 1. 实体

### 1.1 Project

```ts
interface Project {
  id: string
  name: string
  schemaVersion: number
  createdAt: string // ISO 8601
  updatedAt: string // ISO 8601，任何写入都会刷新
}
```

一个项目对应一本小说。阶段 7 起支持多项目：左栏项目菜单可新建、切换、重命名与删除
（任务书 §4.1）。项目名称在全部项目间唯一，长度不超过 60 个字符；不同项目在 IndexedDB 中
各占一行，人物 / 群体 / 关系的 `projectId` 指向所属项目。

### 1.2 Person

```ts
interface Person {
  id: string
  projectId: string
  name: string
  gender?: 'male' | 'female' // 可选；缺失表示未知
  aliases: string[]
  groupIds: string[] // 有序：第一个是主群体
  description: string
  notes: string
}
```

- `name` 必填；`gender`、`aliases`、`description`、`notes` 可为空。
- `gender` 用于人物卡片的 ♂ / ♀ 标识与关系类型过滤：未填写时不显示符号，也不排除任何关系；
  夫妻 / 订婚要求两端性别不同，父女、父子、母女、母子、兄弟、姐妹按各自的方向与性别校验。
  只影响新建关系的可选项，不删除或改写已有关系。
- 别名指向同一个人物实体，不创建新人物。
- `groupIds` 是人物侧维护的归属关系，允许为空（未分组），也允许多个。
- **顺序有意义**：`groupIds[0]` 是主群体。画布上只显示主群体（阶段 0 决策 Q3），
  其余群体保留在数据中并在详情面板列出。
- 展示状态（画布坐标、折叠、视口）不属于 Person：坐标由 `NodeLayout` 承载，折叠与视口在 `ui-store`。

### 1.3 Group

```ts
type GroupType = 'family' | 'org' | 'school' | 'other'

interface Group {
  id: string
  projectId: string
  name: string
  type: GroupType
  color: string // hex，用于列表与画布
}
```

群体是独立实体，不是特殊人物节点，也不持有成员 ID 列表。成员关系只有一份来源：
`Person.groupIds`。

### 1.4 Relation

```ts
interface Relation {
  id: string
  projectId: string
  sourceId: string
  targetId: string
  type: string // 预设标签（如「夫妻」「父子」）或自定义文本
  directed: boolean
  notes: string
}
```

- 方向语义：`directed: true` 表示箭头从 `sourceId` 指向 `targetId`；`directed: false` 表示双方对等。
- 关系类型只存字符串，不引入独立的 `RelationType` 实体。预设清单（家庭 / 社会 / 婚姻 / 其他）
  是界面与默认方向的来源，见 `src/lib/relations.ts`；自定义类型同样存入 `type`。
- 同一对人物可以保存多条关系（例如「订婚」+「同事」）。关系有自己的稳定 ID，
  不允许用人物双方作为标识。
- 多群体只影响画布里人物落在哪个群体区域，不影响关系本身。

### 1.5 NodeLayout

```ts
interface NodeLayout {
  personId: string
  projectId: string
  x: number // 画布绝对坐标，节点左上角
  y: number
  pinned: boolean // 用户是否手动拖动过
}
```

- **绝对坐标**：与渲染引擎无关，便于阶段 5 导出 SVG 与跨引擎迁移。
- 与 `Person` 一对一，但分开存放：重新布局只动坐标，不碰业务数据。
- `pinned = true` 表示用户手动调整过，「重新自动布局」默认不移动它。
- 布局缺失（首次进入）时由一次全量自动布局补齐；删除人物时一并删除其坐标。

---

## 2. 不变量

| # | 规则 | 落地位置 |
|---|---|---|
| 1 | ID 唯一且不可变，格式 `<prefix>_<uuid>`（`person_` / `group_` / `relation_`） | `src/lib/id.ts` |
| 2 | 同一项目内人物姓名唯一（去空格、忽略大小写） | `validatePersonDraft` |
| 3 | 人物姓名不得等于其他人物已有的别名 | `validatePersonDraft` |
| 4 | 同一人物内别名唯一；别名不得等于本人姓名 | `validatePersonDraft` + `normalizePersonDraft` |
| 5 | 别名不得与其他人物姓名或别名冲突（全项目唯一） | `validatePersonDraft` |
| 6 | 同一项目内群体名称唯一 | `validateGroupDraft` |
| 7 | `groupIds` 不重复，且只引用现存群体；保存时保持顺序 | `addMembership` / `setPrimaryGroup` |
| 8 | 删除群体只移除归属，不删除人物；主群体被删时顺延到下一个群体 | `deleteGroup` |
| 9 | 删除人物时级联删除其作为起点或终点的关系；不修改群体 | `deletePerson` |
| 10 | 关系的起点与终点必须是现存人物，且不能是同一个人 | `validateRelationDraft` |
| 11 | 关系类型去空格后必填，最长 24 字符 | `validateRelationDraft` |
| 12 | 完全重复的关系被拒绝：有向按「起点 + 终点 + 类型」，无向忽略双方顺序 | `relationSignature` |
| 13 | 同一对人物允许不同类型或不同方向的多条关系 | `createRelation` |
| 14 | 删除关系不删除人物 | `deleteRelation` |
| 15 | 任何结构性写入都刷新 `Project.updatedAt`；拖动中的坐标更新不刷新，松手时刷新 | `touch()` / `moveNode` / `commitNodeDrag` |
| 16 | `NodeLayout` 与 `Person` 一一对应，不引用不存在的人物 | `createPerson` / `deletePerson` |
| 17 | 坐标必须是有限数字；群体区域由成员坐标推导，不单独存储 | `graph-layout.ts` |

---

## 3. 编辑草稿（仅界面态）

右栏编辑使用显式保存，因此草稿不进入实体：

```ts
interface PersonDraft {
  name: string
  aliases: string[]
  groupIds: string[]
  description: string
  notes: string
}

interface GroupDraft {
  name: string
  type: GroupType
  color: string
}

interface RelationDraft {
  sourceId: string
  targetId: string
  type: string
  directed: boolean
  notes: string
}
```

- `baseline` 是进入编辑时的快照，`draft` 是当前输入；两者不等即「有未保存修改」。
- 切换选中对象时若草稿有改动，跳转被挂起为 `pendingSelection`，由确认弹窗决定放弃或继续编辑。
- 保存时先校验，再清洗（去首尾空格、去空别名、去重、移除与姓名相同的别名），最后写回实体。
- 取消直接丢弃草稿，不写回。
- 关系表单是模态弹窗：关闭即丢弃草稿，保存时才写入；它不参与人物/群体的切换守卫。

---

## 4. 操作语义

| 操作 | 行为 |
|---|---|
| 新建人物 | 只需姓名；默认 `aliases: []`、`groupIds: []`、简介与备注为空 |
| 编辑人物 | 覆盖姓名、别名、群体归属、简介、备注；群体顺序即主群体顺序 |
| 删除人物 | 二次确认后移除实体；级联删除相关关系，并移除其群体归属 |
| 新建群体 | 只需名称；默认类型「其他」，颜色按调色板取第一个未占用色 |
| 编辑群体 | 名称、类型、颜色；成员关系不在此表单修改 |
| 删除群体 | 二次确认；从所有人物的 `groupIds` 中移除该 ID，人物保留 |
| 加入群体 | 追加到 `groupIds` 末尾；空列表时自动成为主群体 |
| 移出群体 | 仅移除该 ID；若移除的是主群体，下一个群体自动成为主群体 |
| 设为主群体 | 把该 ID 移到 `groupIds[0]`，其余顺序不变 |
| 新建关系 | 校验端点、类型与重复；成功后写入并选中该关系 |
| 编辑关系 | 可修改起点、终点、类型、方向、备注；重复检查排除自身 |
| 删除关系 | 二次确认；只移除关系，两位人物保留 |
| 拖动节点 | 拖动中写坐标、不改 `pinned`；松手时写坐标并置 `pinned = true` |
| 新增人物 | 只做增量放置（贴关系对象或同群体成员），不触发布局；布局尚未生成时交给首次完整布局 |
| 改主群体 | 只重新放置该人物到新群体区域，其他节点坐标不变 |
| 重新自动布局 | 全量重算（簇内 ELK + 簇间打包），pinned 节点坐标保持不变 |

---

## 5. 持久化与版本

- 运行期数据在 Zustand store；持久化为 Dexie/IndexedDB 数据库 `novelmap`，表 `projects` 一行一个
  项目快照（键为 `project.id`），当前打开的项目记在 `localStorage['novelmap:active-project']`。
  实现见 `src/database/`、`src/services/project-library.ts`。
- 新建 / 切换项目前先把当前项目落盘；删除项目前自动写一份 `delete-project` 备份，再删除该行；
  删除当前项目后打开最近保存的剩余项目，没有剩余时创建一个空白项目。
- 自动保存：人物/群体/关系/项目变更立即写入；拖动坐标与视口防抖 600 ms；页面隐藏时再强制写入一次。
  每次写入前同步写 localStorage 日志，写入成功后删除，用于「改完立刻关页面」的兜底。
- `Project.schemaVersion` 当前为 `2`（v2 新增可选的人物 `gender`），导出文件根节点也带
  `schemaVersion`；迁移链在 `src/lib/project-file.ts` 的 `MIGRATIONS`，必须连续（1→2→3），
  迁移前把原始数据写入 `backups`。v1 → v2 是纯增量迁移：旧文件没有性别字段，按未知处理。
- 导入：先完整校验（结构 → ID 唯一 → 引用完整），通过后二次确认才替换当前项目；替换前自动备份。
  校验失败不改动任何状态。导入保留文件中的业务 ID，因此「导出再导入」数据一致。
- 坐标与人物数据分离：`x/y/pinned` 只在 `NodeLayout`；群体区域由成员坐标推导，不存储；
  折叠状态与视口作为 `viewState` 随项目保存，但不参与业务不变量。
- 版本与恢复细节见 [数据备份](./data-backup.md)；JSON 结构示例见 §6。

---

## 6. 示例

```json
{
  "project": {
    "id": "project_001",
    "name": "你杀了谁",
    "schemaVersion": 2,
    "createdAt": "2026-11-24T21:00:00+08:00",
    "updatedAt": "2026-11-27T14:44:00+08:00"
  },
  "person": {
    "id": "person_chizuru",
    "projectId": "project_001",
    "name": "樱木千鹤",
    "gender": "female",
    "aliases": ["千鹤"],
    "groupIds": ["group_sakuraki", "group_kurihara"],
    "description": "樱木家女主人。",
    "notes": ""
  },
  "group": {
    "id": "group_sakuraki",
    "projectId": "project_001",
    "name": "樱木家",
    "type": "family",
    "color": "#2563eb"
  },
  "relation": {
    "id": "relation_001",
    "projectId": "project_001",
    "sourceId": "person_chizuru",
    "targetId": "person_rie",
    "type": "母女",
    "directed": true,
    "notes": "长女"
  },
  "layout": {
    "personId": "person_chizuru",
    "projectId": "project_001",
    "x": 320,
    "y": 180,
    "pinned": true
  }
}
```

上例中千鹤属于两个群体：主群体是樱木家，栗原家是次要群体；同时千鹤有一条指向理惠的有向关系「母女」。
