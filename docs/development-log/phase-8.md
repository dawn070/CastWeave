# 阶段 8 开发日志：桌面端扩展

- **状态**：✅ **已验收**（2026-12-02 22:38）
- **时间**：2026-12-02 21:05–22:38（UTC+8）
- **范围**：任务书 §七 阶段 8；方案与存储取舍由用户 2026-12-02 确认
- **桌面端说明**：[`docs/desktop.md`](../desktop.md)
- **验收脚本**：[`scripts/desktop-smoke.mjs`](../../scripts/desktop-smoke.mjs)

---

## 1. 目标与方案确认

任务书阶段 8 要求先比较 Tauri 与 Electron，再结合文件访问、数据库、安装包与维护成本定方案。
本机环境核对：Node 24.15、WebView2 158、VS 2022 C++ 14.39、Windows SDK 10.0.22621 均已就绪，
Rust 工具链缺失（本阶段安装 stable 1.100.1）。

用户确认三项决定（均按推荐方案）：

| # | 决策 | 选择 |
|---|---|---|
| 1 | 桌面框架 | **Tauri 2**（安装包几 MB、内存低） |
| 2 | 数据存储 | **沿用 IndexedDB（Dexie）**，不迁移 SQLite |
| 3 | 本地文件管理 | **原生导入导出 + `.castweave` 文件关联**，不做每项目一个磁盘文件的双数据源同步 |

**`.castweave` 而不是 `.castweave.json`**：Windows 的文件关联按最后一个扩展名注册，
`.castweave.json` 会被系统当成 `.json`，无法安全独占。`.castweave` 内容与 Web 的 JSON 完全一致，
两端可互相导入。

---

## 2. 时间节点

| 时间（UTC+8） | 事件 | 结果 |
|---|---|---|
| 21:05 | 核对阶段 0–7、git/远端、基线 | 211 单测 + typecheck 通过；远端 `0b30b04` 已同步 |
| 21:14 | 安装 Rust 1.100.1 与 Tauri CLI 2.13 | `cargo build` 通过 |
| 21:20 | 搭建 `src-tauri`：窗口、bundle、fileAssociations、capabilities | debug 构建 14.1 MB |
| 21:22 | 前端桌面桥接与原生导入导出 | typecheck / lint 通过 |
| 21:30 | Release 构建 + NSIS | 安装包 3.12 MiB |
| 21:34 | 安装、启动、文件关联、导入、重启恢复 | 桌面冒烟 9/9 |
| 21:38 | 卸载钩子：清理 `.castweave` 关联 | 卸载后注册表键为空 |
| 21:41 | 全量回归 | 214 Vitest + 7 E2E 通过 |
| 21:43 | 升级测试：0.1.0 → 0.1.1 覆盖安装 | `DisplayVersion` 更新；项目与 25 个节点恢复 |

---

## 3. 实际实现

### 3.1 工程结构

```
src-tauri/
├── Cargo.toml            tauri 2、plugin-dialog、plugin-single-instance、base64
├── build.rs
├── tauri.conf.json       identifier com.castweave.app；NSIS currentUser；.castweave 关联
├── capabilities/default.json   仅 core:default + dialog:default
├── nsis-hooks.nsh        卸载后清理 .castweave 注册表键
├── icons/               由 img/app图标v1.png 生成（移除 android / iOS 目录）
└── src/
    ├── main.rs
    └── lib.rs            单实例、文件关联、读取/写入命令
```

### 3.2 Rust 侧命令面（最小权限）

| 命令 | 用途 |
|---|---|
| `take_pending_file` | 取走启动时由文件关联传入的路径（取后清空） |
| `read_project_text` | 读取项目文件，20 MB 上限与 Web 端一致 |
| `write_file_base64` | 写入导出文件（Blob → base64，避免字节数组 IPC 开销） |

- **没有开放 `fs` 插件**：文件读写只走上述三个命令，路径来自系统对话框或文件关联，
  不需要给前端任意路径权限。
- **单实例**：`tauri-plugin-single-instance` 最先注册；第二次双击 `.castweave` 时把路径
  emit 给已运行窗口并聚焦，第二进程退出。
- **启动竞态**：WebView 加载完成前事件无法送达，路径先存入 `PendingFile` 状态，
  前端挂载后主动取走；运行期间则直接走事件。

### 3.3 前端适配

| 文件 | 变更 |
|---|---|
| `src/lib/desktop.ts` | 新增：环境检测、原生打开/另存为、文件读取、base64、文件关联事件 |
| `src/lib/download.ts` | 新增 `saveBlob`：桌面走系统「另存为」，Web 保持浏览器下载 |
| `src/components/data/data-actions.tsx` | 原生导入、`.castweave` 导出、关联文件进入现有导入确认流程 |
| `src/components/graph/graph-export-actions.tsx` | SVG / PNG 改走 `saveBlob`；取消保存不提示成功 |
| `src/lib/desktop.test.ts` | 新增 3 个纯函数测试（路径、base64、Web 环境判定） |

Web 端行为保持阶段 7 原样：浏览器仍用文件选择框与 `<a download>`；`.castweave` 只是新增的
可接受扩展名。

### 3.4 安装包与数据目录

- **安装包**：`src-tauri/target/release/bundle/nsis/CastWeave_0.1.1_x64-setup.exe`，
  3,272,689 字节（约 3.12 MiB），NSIS x64，当前用户安装（无需管理员）。
- **安装目录**：`%LOCALAPPDATA%\CastWeave`。
- **数据目录**：`%LOCALAPPDATA%\com.castweave.app\EBWebView`（WebView2 管理 IndexedDB 与
  localStorage）；实测导入 20 人物项目后约 15 MB。
- **卸载钩子**：Tauri 的 `APP_UNASSOCIATE` 会删除 ProgID 但留下 `.castweave` 扩展名键，
  导致卸载后双击仍显示文件类型却打不开。`nsis-hooks.nsh` 在 `NSIS_HOOK_POSTUNINSTALL`
  中仅当默认值等于「CastWeave Project」时删除该键。

---

## 4. 验证

### 4.1 自动化

| 检查 | 命令 | 结果 |
|---|---|---|
| 单元测试 | `npm run test` | 214/214 通过（22 文件） |
| E2E | `npm run test:e2e` | 7/7 通过（Chrome / Edge / 真实重开） |
| 类型 | `npm run typecheck` | 通过 |
| Lint | `npm run lint` | 通过（忽略 `src-tauri/target`、`gen`） |
| 格式 | `npm run format:check` | 通过 |
| Web 构建 | `npm run build` | 通过（`tauri build` 与 E2E 均复跑） |
| Rust | `cargo build` / `tauri build` | 通过；release 4 分 19 秒，二次增量 47 秒 |

### 4.2 桌面端黑盒验证（`npm run test:desktop`，9/9）

对**已安装**的应用通过 WebView2 远程调试端口驱动，非模拟环境：

| # | 检查 | 结果 |
|---|---|---|
| 1 | 启动后界面加载完成 | ✅ |
| 2 | 启动时文件关联打开项目文件 | ✅ |
| 3 | 导入后项目与画布正确 | ✅ 25 个 React Flow 节点（20 人 + 5 群体） |
| 4 | 运行中文件关联转交到已运行实例 | ✅ |
| 5 | 单实例转交后第二个进程退出 | ✅ |
| 6 | 项目写入 IndexedDB | ✅ 「你杀了谁」 |
| 7 | 导出写入命令可用 | ✅ 落盘内容与源文件逐字节一致 |
| 8 | 重启后项目与画布恢复 | ✅ 25 个节点 |
| 9 | 无远程静态资源依赖 | ✅ 资源均来自 `tauri://` / `tauri.localhost` / `ipc.localhost` |

### 4.3 安装 / 卸载 / 重装

| 操作 | 结果 |
|---|---|
| 静默安装 | 退出码 0；安装目录与开始菜单快捷方式创建 |
| 文件关联 | `HKCU\Software\Classes\.castweave` → `CastWeave Project`，命令指向安装目录 `castweave.exe "%1"` |
| 卸载 | 退出码 0；安装目录删除；`.castweave` 注册表键删除 |
| 数据保留 | 卸载后 `%LOCALAPPDATA%\com.castweave.app` 保留（15 MB） |
| 重装后启动 | 项目《你杀了谁》与 25 个节点恢复 |
| 升级 0.1.0 → 0.1.1 | 覆盖安装退出码 0；注册表 `DisplayVersion` 0.1.0 → 0.1.1；数据目录保持 15 MB；启动后项目与 25 个节点恢复 |

**环境说明（非产品缺陷）**：本仓库所在目录 `Desktop\其他文稿` 带有沙箱 ACL
（`Everyone` 拒绝删除子项、Low 完整性级别）。从该目录直接运行安装器会得到 NSIS 退出码 2，
应用本体也会因权限被拒而 panic。把安装包复制到普通目录（桌面、下载、临时目录）后安装、
启动均正常；发布后的用户不会遇到该限制。该仓库目录不用于分发安装包。

---

## 5. 已知限制

| 项 | 说明 |
|---|---|
| 未签名 | Windows SmartScreen 可能提示「未知发布者」；未做代码签名 |
| 无自动更新 | 升级需手动运行新安装包；同一 identifier 覆盖安装保留数据 |
| Windows 10 未实机验证 | 开发机为 Windows 11 26200；要求 WebView2 Runtime |
| 原生「另存为」对话框未自动化 | 写入链路（base64 → Rust → 文件）已实测；对话框本身为系统组件，未纳入脚本 |
| WebView2 数据目录不透明 | 用户不能直接打开 IndexedDB；备份以应用内导出为准 |
| 安装包体积 | 3.12 MiB；不含 WebView2 运行时 |

---

## 6. 改动文件

新增：

- `src-tauri/`（工程、配置、capabilities、NSIS 钩子、图标）
- `src/lib/desktop.ts`、`src/lib/desktop.test.ts`
- `scripts/desktop-smoke.mjs`
- `scripts/sign-windows.mjs`、`scripts/release-checksums.mjs`
- `src-tauri/tauri.signing.conf.json`、`docs/signing.md`
- `docs/desktop.md`、`docs/development-log/phase-8.md`
修改：

- `src/lib/download.ts`、`src/components/data/data-actions.tsx`、
  `src/components/graph/graph-export-actions.tsx`
- `package.json` / `package-lock.json`（Tauri 依赖与 `desktop:*`、`test:desktop` 脚本）
- `.gitignore`、`eslint.config.js`
- `docs/architecture/technical-decisions.md` §6、`docs/user-guide.md`、`docs/progress.md`、`README.md`

---

## 7. 验收结果

用户 2026-12-02 22:38 答复「验收通过，本次项目暂时告一段落」，**阶段 8 关闭**，
首版阶段 0–8 全部完成。

验收覆盖：安装与启动、桌面端复用 Web 功能与 IndexedDB、原生打开/另存为、
`.castweave` 双击打开与单实例转交、卸载/升级保留数据、214 Vitest + 7 E2E + 桌面冒烟 9/9、
桌面端/签名/阶段日志文档。

未做或遗留（不阻塞验收）：

- SignPath Foundation 暂未申请；README 记录「仍要运行 / 以管理员身份运行」的临时办法；
- 安装包未签名、无自动更新；Windows 10 未实机验证。

**发布记录：** [`v0.1.1`](https://github.com/dawn070/CastWeave/releases/tag/v0.1.1)
于 2026-12-02 22:35（UTC+8）发布，tag 指向 `ad84cdb`；资产为
`CastWeave_0.1.1_x64-setup.exe`（3,274,263 字节）与 `SHA256SUMS.txt`。
下载复核哈希一致（`ddd3d7826f681ef85e8737e9fed2e8c44186ece0263c5abfb6725640de5aeb3f`）。
代码提交与 tag 已推送，Release 已发布；后续维护需重新下达指令。

---

## 8. 验收前补充：签名入口与 Release 校验（2026-12-02 22:01）

用户反馈「别人下载后双击会被 SmartScreen 拦截」，要求先做两件不花钱的事：

1. **预留签名配置**：新增 `src-tauri/tauri.signing.conf.json`（`bundle.windows.signCommand`
   → `scripts/sign-windows.mjs`）与 npm 脚本 `desktop:build:signed`。脚本支持证书指纹、
   `.pfx`、RFC3161 时间戳，并在签名后执行 `signtool verify`；没有配置证书时**明确失败**，
   不静默产出未签名包。普通 `desktop:build` 不受影响。
   实测：无证书时 Tauri 在打包前调用签名命令并报出中文指引。
2. **Release 校验文件**：新增 `scripts/release-checksums.mjs` 与 `release:checksums`，
   为 NSIS 安装包生成 `SHA256SUMS.txt`。已对当前安装包生成：
   `e4ec04a0ca30f122c0641fee49ef3c26310797848298232c0ccb1b90287d6b7e`。

同时新增 `docs/signing.md`，记录本地/自持证书签名、SHA256 校验与 SignPath Foundation
免费开源签名的完整流程（含 NSIS 必须分两阶段签名的原因、Artifact Configuration 与
GitHub Actions 示例）。签名不改变运行时代码；214 单测 / 7 E2E 基线不受影响。
