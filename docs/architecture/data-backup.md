# 数据保存、备份与恢复

> 适用范围：阶段 5 起的本地数据。实现见 `src/database/`、`src/lib/project-file.ts`；
> 阶段日志见 [phase-5.md](../development-log/phase-5.md)。

---

## 1. 数据保存在哪里

| 位置 | 内容 | 生命周期 |
|---|---|---|
| IndexedDB 数据库 `novelmap`，表 `projects` | 每个项目一行：项目信息、群体、人物、关系、节点坐标、视图状态、`schemaVersion` | 长期，直到项目被删除或站点数据被清除 |
| IndexedDB 表 `backups` | 导入 / 迁移 / 本地数据损坏前的原始快照，最多 5 份 | 滚动覆盖 |
| `localStorage['novelmap:active-project']` | 上次打开的项目 ID | 长期；项目删除或切换时更新 |
| `localStorage['novelmap:pending-snapshot']` | 最近一次待落盘的快照（同步日志，带项目 ID） | 数据库写入成功后立即删除 |

- 数据库名 `novelmap` 与 `novelmap:*` 键是项目原名留下的历史名称，更名 CastWeave 后继续沿用，
  以保证已有本地数据不丢失。
- 数据只保存在**当前浏览器、当前站点地址**下，不经过任何服务器，也不跨设备同步。
- 开发环境是 `http://localhost:5173`；换成其它端口或域名会被当作另一个站点，看不到原来的数据。
- 无痕/隐私窗口关闭后数据会被清除。

## 2. 什么时候保存

| 变更 | 保存时机 |
|---|---|
| 新建 / 编辑 / 删除人物、群体、关系；新建 / 切换 / 重命名 / 删除项目；导入；重新布局 | 立即写入（一次 IndexedDB 事务） |
| 拖动节点、拖动群体、视图平移缩放、折叠群体 | 停止操作 600 ms 后写入 |
| 页面被隐藏 / 关闭 | 再强制写入一次 |
| 每次写入前 | 同步写 localStorage 日志，防止关闭页面时异步事务来不及提交 |

顶栏状态：

- 「保存中…」：正在写；
- 「已保存 10:09」：最近一次成功写入的时间；
- 「保存失败」：写入失败（如浏览器禁用存储），本次修改只留在页面里；
- 「读取失败」：启动时读不出已有数据，**本次会话已停止自动保存**，请刷新重试。这样不会用示例数据覆盖原项目。

## 3. 备份方式

### 3.1 JSON 导出（推荐）

顶栏「导出」下载 `castweave-<项目名>-<日期>-<时间>.json`，包含：

- 项目信息、群体、人物、关系、节点坐标、视图状态、`schemaVersion`。

建议在以下时机各导出一次：

- 完成一批人物/关系录入后；
- 导入替换项目之前；
- 升级应用版本之前。

导出的 JSON 就是完整的项目文件，可在任意浏览器用「导入」恢复。

### 3.2 自动备份表

以下操作前会自动把当前项目写入 `backups` 表（保留最近 5 份）：

- 删除项目前（`reason: delete-project`）；
- JSON 导入替换前（`reason: import`）；
- 数据版本迁移前（`reason: migration`）；
- 启动时发现本地数据损坏（`reason: corrupt`，保存的是原始损坏数据，便于排查）。

自动备份没有图形界面。需要时按 §4.2 取出。

### 3.3 同步日志

`novelmap:pending-snapshot` 只在「修改后数据库还没写完」的极短窗口内存在。正常保存成功后会自动删除，
不需要手工维护；启动时如果它比数据库新，会优先用它恢复。

## 4. 恢复流程

### 4.1 从 JSON 文件恢复

1. 打开应用；
2. 顶栏「导入」选择 `.json` 文件；
3. 校验通过后确认「导入并替换」；
4. 当前项目会先自动备份，再被文件内容替换（不会新建项目；其他项目不受影响）。

文件有问题时会列出具体位置（第几个人物、哪条关系），当前项目不受影响。
多项目下恢复某个备份时，先切换到目标项目再导入，避免替换错项目。

### 4.2 从自动备份恢复（开发者工具）

自动备份没有界面，可按下面步骤取出（Chrome / Edge：F12 → Console）：

```js
const db = await new Promise((resolve, reject) => {
  const request = indexedDB.open('novelmap')
  request.onsuccess = () => resolve(request.result)
  request.onerror = () => reject(request.error)
})
const backups = await new Promise((resolve, reject) => {
  const tx = db.transaction('backups', 'readonly')
  const all = tx.objectStore('backups').getAll()
  all.onsuccess = () => resolve(all.result)
  all.onerror = () => reject(all.error)
})
// 按时间升序列出，最后一条最新
console.table(backups.map((row) => ({ id: row.id, reason: row.reason, createdAt: row.createdAt })))
copy(JSON.stringify(backups.at(-1).data, null, 2)) // 复制最新备份的快照
```

把 `copy(...)` 得到的 JSON 保存为 `backup.json`，再用「导入」选择它即可。
`reason: corrupt` 的备份保存的是无法解析的原始数据，通常只用于排查，不建议导入。
`reason: delete-project` 是删除项目前的完整快照，可用来找回误删的项目。

### 4.3 数据库整体损坏

如果应用提示「读取失败」：

1. **不要继续编辑**（本次会话已停止自动保存）；
2. 刷新页面重试；
3. 仍失败时，用另一个浏览器或导出的 JSON 备用文件打开应用并导入；
4. 需要彻底重置时，在开发者工具 Application → Storage 中清除本站点数据，应用会以示例项目重新初始化。
   此操作会连同 `backups` 一起删除，请先确认已导出 JSON。

## 5. 多标签页

同一项目在两个标签页同时编辑时，后保存的页面会覆盖先保存的。应用会通过 `BroadcastChannel`
在另一个标签页保存时提示「当前页面可能已过期」，但不做自动合并。建议同一时间只在一个标签页编辑。

## 6. 数据版本与迁移

- 文件与项目都带 `schemaVersion`（当前 `2`；v1 文件导入时自动迁移，缺少性别按未知处理）。
- 结构升级时在 `src/lib/project-file.ts` 的 `MIGRATIONS` 中补一条连续迁移（n → n+1），
  不允许跳版本；缺少某一环会明确报错。
- 迁移前会把原始数据写入 `backups`（`reason: migration`），迁移函数必须可重入并有单测。
- 导入高于当前版本的文件会被拒绝，并提示升级应用。
