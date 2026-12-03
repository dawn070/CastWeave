# CastWeave 桌面端（Windows）

> 阶段 8 交付（2026-12-02 验收通过）。桌面端复用同一套 Web 前端与业务逻辑，只新增系统窗口、
> 原生文件对话框、文件关联与安装包。产品行为与 Web 版一致。

## 1. 运行要求

| 项 | 要求 |
|---|---|
| 系统 | Windows 10 / 11 x64 |
| 运行时 | Microsoft Edge WebView2 Runtime（Windows 10 1803+ / Windows 11 通常已内置）；若缺失，安装器会尝试下载官方引导程序，需要联网 |
| 安装权限 | 当前用户安装（`%LOCALAPPDATA%\CastWeave`），无需管理员 |

## 2. 安装与启动

1. 从 [GitHub Releases](https://github.com/dawn070/CastWeave/releases/latest) 下载
   `CastWeave_0.1.2_x64-setup.exe`（当前版本 v0.1.2）；本地构建的安装包位于
   `src-tauri/target/release/bundle/nsis/`。
2. 按向导完成安装；开始菜单与桌面快捷方式指向 CastWeave。
3. 首次启动会创建窗口（默认 1440×900，最小 1280×800）。

开发模式：

```bash
npm run desktop:dev     # 启动 Vite + Tauri 窗口（需要 Rust 工具链）
npm run desktop:build   # 构建发布版与 NSIS 安装包
```

## 3. 桌面端与 Web 端的差异

| 能力 | Web | 桌面端 |
|---|---|---|
| 项目数据存储 | IndexedDB（Dexie） | 同左（WebView2 内的 IndexedDB） |
| JSON 导出 | 浏览器下载 `.json` | 系统「另存为」，默认 `.castweave` |
| 导入 | 文件选择框 | 系统「打开」对话框；支持 `.castweave` / `.json` |
| 双击项目文件 | 无 | `.castweave` 关联到 CastWeave，双击即打开并进入导入确认 |
| SVG / PNG 导出 | 浏览器下载 | 系统「另存为」 |
| 自动更新 | — | 未实现（见 §7） |

## 4. `.castweave` 文件

- 内容与 Web 导出的 JSON **完全一致**（同一 schema、同一校验）。
- 使用独立扩展名而不是 `.castweave.json`：Windows 的文件关联按**最后一个**扩展名注册，
  `.castweave.json` 会被系统当作 `.json`，无法安全独占。
- Web 端导入框同时接受 `.castweave` 与 `.json`；桌面端「另存为」也提供 JSON 过滤器，
  因此两端可以互相迁移，不需要手工改扩展名。

## 5. 数据目录与备份

### 5.1 数据位置

桌面端没有引入 SQLite：项目仍保存在 WebView2 的 IndexedDB 中，位于当前用户目录：

```
%LOCALAPPDATA%\com.castweave.app\EBWebView\
```

该目录由 WebView2 管理，包含 IndexedDB、localStorage（主题、左栏状态、活跃项目）与缓存。
应用代码不直接读写这里；升级或重装应用不会改变这个目录的路径。

### 5.2 备份与恢复

- **推荐**：定期用顶栏「导出」保存 `.castweave` / `.json` 文件，文件即完整项目快照。
- 应用内自动备份：导入、迁移、删除项目、数据损坏前会写入 `backups` 表（保留最近 5 份，
  无恢复界面）。这是开发期安全网，**不能替代**导出文件。
- 恢复：新建或打开任意项目后「导入」备份文件，确认替换即可。
- 整机迁移：导出文件 → 在新机器安装 CastWeave → 导入。

### 5.3 备份/恢复边界

- 导出文件包含项目、群体、人物、关系、节点坐标与视口状态，不包含应用设置（主题等）。
- `.castweave` 与 `.json` 可互相导入；不兼容更低版本的应用（数据格式 v2，v1 文件会自动迁移）。

## 6. 升级与卸载

- **升级**：直接运行新版本安装包覆盖安装。同一 identifier（`com.castweave.app`）下，
  WebView2 数据目录保持不变，项目、主题与活跃项目都会保留。
  实测 0.1.0 → 0.1.1 覆盖安装后，20 人物项目与 25 个画布节点均恢复。
- **卸载**：NSIS 卸载程序只删除安装目录、快捷方式与文件关联注册，
  **不会删除** `%LOCALAPPDATA%\com.castweave.app`。
- **彻底清除**：卸载应用后手动删除上述目录。删除前请先导出项目。
- 卸载后重新安装：原数据目录仍在，重新安装即可继续使用；若希望从空状态开始，
  卸载后删除数据目录再安装。

## 7. 已知限制

- 安装包未做代码签名，Windows SmartScreen 可能提示「未知发布者」。优先点「仍要运行」；
  若直接双击仍无法打开，可右键 → **以管理员身份运行** 临时绕过（程序本身不需要管理员权限）。
  签名入口已预留：本地证书用 `npm run desktop:build:signed`，免费开源签名（SignPath Foundation）、
  校验文件与发布流程见 [`signing.md`](signing.md)。
- 未实现自动更新；升级需要手动下载并运行新安装包。
- 未在 Windows 10 实机验证（开发机为 Windows 11 26200）；WebView2 版本要求见 §1。
- 文件关联只注册 `.castweave`；`.json` 不作为默认打开方式，避免抢占系统关联。
- 多标签/多窗口未开放：单实例运行，第二次双击文件会交给已运行窗口处理。

## 8. 数据存储取舍（IndexedDB vs SQLite）

| 维度 | IndexedDB（采用） | SQLite（未采用） |
|---|---|---|
| 与 Web 版一致性 | 完全一致，同一仓库层与 214 个单测 | 需新增仓库实现与迁移逻辑 |
| 迁移风险 | 无 | 高：数据格式、备份、损坏恢复都要重做 |
| 外部可读性 | 需应用内导出 | 单文件可直接复制 |
| 备份 | 导出文件 + 自动备份表 | 数据库文件 + 导出 |
| 结论 | ✅ 阶段 8 采用 | 若未来需要外部工具/多进程访问再评估 |

数据目录、备份与恢复的约定见 §5；Web 与桌面端的数据迁移路径见 §4。
