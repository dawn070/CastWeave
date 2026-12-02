# Windows 签名与发布校验

> 目标：让下载者双击安装包时不再看到「发布者未知 / Windows 已保护你的电脑」。
> 这是 **签名与信誉** 问题，不能靠代码绕过。本文记录两条路线：
> A. 本地/自持证书签名（已接好构建入口）；B. SignPath Foundation 免费开源签名。
>
> **当前决定（2026-12-02）**：暂不申请 SignPath Foundation。未签名版本在
> [README](../README.md) 中记录「仍要运行 / 以管理员身份运行」的临时办法；
> 本文保留，供后续维护时直接采用。

## 1. 现状

- 当前安装包与 `castweave.exe` 均为 `NotSigned`，SmartScreen 会拦截。
- 用管理员身份运行只是提权后绕过 SmartScreen，不是解决办法。
- 安装包路径：`src-tauri/target/release/bundle/nsis/`。

## 2. 本地/自持证书签名（已接入）

### 2.1 准备证书

证书必须包含 **代码签名 EKU**（`1.3.6.1.5.5.7.3.3`），并满足以下任一条件：

- 已安装到 `Cert:\CurrentUser\My`（推荐，签名不暴露私钥文件）；
- 或有一个 `.pfx` 文件与密码。

查看本机可用的代码签名证书：

```powershell
Get-ChildItem Cert:\CurrentUser\My |
  Where-Object { $_.EnhancedKeyUsageList.ObjectId -contains '1.3.6.1.5.5.7.3.3' } |
  Select-Object Subject, Thumbprint, NotAfter
```

> 自签名证书只对**安装了该证书的机器**有效，不能解决别人电脑上的提示。
> 正式分发请用 CA 证书（见 §4）或 SignPath（见 §5）。

### 2.2 构建并签名

Tauri 已预留 `signCommand`（`src-tauri/tauri.signing.conf.json`），签名包装脚本是
`scripts/sign-windows.mjs`。它会先签应用 exe，再由 Tauri 打包并签安装包。

**用证书指纹：**

```powershell
$env:CASTWEAVE_SIGN_CERT_SHA1 = '你的证书 SHA1 指纹'
npm run desktop:build:signed
```

**用 .pfx：**

```powershell
$env:CASTWEAVE_SIGN_PFX = 'C:\path\to\code-signing.pfx'
$env:CASTWEAVE_SIGN_PFX_PASSWORD = '密码'
npm run desktop:build:signed
```

可选环境变量：

| 变量 | 默认 | 说明 |
|---|---|---|
| `CASTWEAVE_SIGN_TIMESTAMP` | `http://timestamp.digicert.com` | RFC3161 时间戳，建议保留 |
| `CASTWEAVE_SIGN_SIGTOOL` | 自动查找 Windows SDK | 指定 `signtool.exe` |

未配置证书时，`desktop:build:signed` 会**明确失败**，不会静默产出未签名包；
普通构建仍用 `npm run desktop:build`。

### 2.3 验证

```powershell
Get-AuthenticodeSignature .\src-tauri\target\release\castweave.exe |
  Format-List Status, StatusMessage, SignerCertificate

Get-AuthenticodeSignature .\src-tauri\target\release\bundle\nsis\*.exe |
  Format-List Status, SignerCertificate
```

`Status` 应为 `Valid`。若为 `UnknownError`，通常是证书链/时间戳问题。

注意：NSIS 的**卸载器**在打包过程中生成，签的是最终安装包外层；卸载器本身可能仍无签名，
这不影响安装与日常启动。

## 3. Release 校验文件

签名会改变文件字节，**每次重新构建或签名后**都要重新生成：

```bash
npm run release:checksums
```

默认在 `src-tauri/target/release/bundle/nsis/` 生成 `SHA256SUMS.txt`：

```
e4ec04a0...  CastWeave_0.1.1_x64-setup.exe
```

把它和安装包一起上传到 GitHub Release。下载者可校验：

```powershell
Get-FileHash .\CastWeave_0.1.1_x64-setup.exe -Algorithm SHA256
```

## 4. 证书方案对比

| 方案 | 首次下载是否零提示 | 成本 | 说明 |
|---|---|---|---|
| EV 代码签名证书 | 基本是 | 高（按年） | SmartScreen 即时信誉；通常需组织资料 + 硬件令牌/云 HSM |
| OV 代码签名证书 | 不一定 | 中 | 显示真实发布者，但新证书需要下载量积累信誉 |
| 自签名证书 | 仅本机 | 免费 | 别人电脑仍需安装证书 |
| SignPath Foundation | 视信誉而定 | 免费（开源） | 发布者显示为 SignPath Foundation；见 §5 |

## 5. SignPath Foundation（免费开源签名）

SignPath Foundation 为符合条件的开源项目提供免费 Authenticode 签名：证书由
SignPath Foundation 持有，签名在 SignPath 的云端完成，私钥不落到你的机器或 CI。

### 5.1 先确认资格

来自 [SignPath 条款](https://signpath.org/terms.html)：

- OSI 认可的开源许可证（CastWeave 是 MIT ✅）
- 无闭源组件、无恶意/潜在 unwanted 程序
- 项目在积极维护，且**已经有可下载的发布版本**
- 功能有文档说明（README / 下载页 / 商店页）
- 只签自己的项目与自行构建的二进制
- 所有团队成员在 GitHub 与 SignPath 都启用 **MFA/2FA**
- 每次签名请求需要**人工批准**

另外 SignPath 的 GitHub 连接器要求：

- 构建必须由 GitHub Actions 实际执行；
- 待签文件必须先通过 `actions/upload-artifact` 上传为工作流产物；
- 开源项目从构建到提交签名的所有 job 必须跑在 **GitHub 托管 runner** 上。

### 5.2 申请前准备

在仓库里放一份简短的代码签名政策（README 或 `SECURITY.md` 均可），包含：

- “Free code signing provided by SignPath.io, certificate by SignPath Foundation”
- 维护者与角色
- 隐私政策链接（没有就写“本应用不收集数据”）

然后到 <https://signpath.org/apply> 提交申请：仓库地址、许可证、发布页、说明为什么需要签名。
审核通常 1–2 周，是否通过由对方决定；项目太新、下载量太少可能被拒。

### 5.3 通过后的配置

1. 接受 SignPath 组织邀请，为所有成员开启 MFA。
2. 在 SignPath 里把 **GitHub.com** 添加为受信任构建系统，并安装 SignPath GitHub App。
3. 创建项目 `castweave`、签名策略 `release-signing`。
4. 创建两个 **Artifact Configuration**（因为 NSIS 不是 SignPath 的 deep-signing 容器，
   必须分两步签：先签内部 exe，再签安装包）。

**`app-exe`**（内部可执行文件）：

```xml
<artifact-configuration xmlns="http://signpath.io/artifact-configuration/v1">
  <zip-file>
    <pe-file path="castweave.exe">
      <authenticode-sign />
    </pe-file>
  </zip-file>
</artifact-configuration>
```

**`nsis-installer`**（安装包）：

```xml
<artifact-configuration xmlns="http://signpath.io/artifact-configuration/v1">
  <zip-file>
    <pe-file path="CastWeave_*_x64-setup.exe">
      <authenticode-sign />
    </pe-file>
  </zip-file>
</artifact-configuration>
```

> GitHub Actions 的 `upload-artifact` 默认把产物打成 ZIP，因此根元素是 `<zip-file>`。
> 若在 `upload-artifact` 里设置 `archive: false`，根元素改为 `<pe-file>`。

5. 创建 API Token（提交者权限），在 GitHub 仓库添加：
   - Secret：`SIGNPATH_API_TOKEN`
   - Variables：`SIGNPATH_ORGANIZATION_ID`、`SIGNPATH_PROJECT_SLUG`、
     `SIGNPATH_SIGNING_POLICY_SLUG`

### 5.4 CI 两阶段签名流程

由于 NSIS 安装包不能深度签名，顺序必须是：

1. `npx tauri build --no-bundle`：只编译应用，产出未签名 `castweave.exe`；
2. 上传 exe 产物 → SignPath `app-exe` 签名 → 下载已签名的 exe；
3. 用签名后的 exe 覆盖 `src-tauri/target/release/castweave.exe`；
4. `npx tauri bundle --bundles nsis`：用已签名的 exe 打包安装包（不会重新编译）；
5. 上传安装包 → SignPath `nsis-installer` 签名 → 下载；
6. 用签名后的安装包覆盖 bundle 目录，生成 SHA256SUMS，发布 Release。

> 第 4 步能成立的前提是 Tauri 的 `bundle` 命令只打包已构建产物；本项目已验证
> `npx tauri bundle --help` 与普通 `tauri build` 共用同一份 `target/release/castweave.exe`。

### 5.5 GitHub Actions 示例

```yaml
name: release-signpath

on:
  workflow_dispatch:
  push:
    tags: ['v*']

permissions:
  contents: write
  actions: read

jobs:
  sign-and-release:
    runs-on: windows-latest
    steps:
      - uses: actions/checkout@v4

      - uses: actions/setup-node@v4
        with:
          node-version: 24
          cache: npm

      - uses: dtolnay/rust-toolchain@stable

      - run: npm ci

      # 1. 只构建应用（beforeBuildCommand 会先构建前端）
      - run: npx tauri build --no-bundle

      # 2. 内部 exe 送签
      - id: upload-app
        uses: actions/upload-artifact@v7
        with:
          name: castweave-app-unsigned
          path: src-tauri/target/release/castweave.exe

      - name: Sign app exe
        uses: signpath/github-action-submit-signing-request@v3
        with:
          api-token: ${{ secrets.SIGNPATH_API_TOKEN }}
          organization-id: ${{ vars.SIGNPATH_ORGANIZATION_ID }}
          project-slug: ${{ vars.SIGNPATH_PROJECT_SLUG }}
          signing-policy-slug: ${{ vars.SIGNPATH_SIGNING_POLICY_SLUG }}
          artifact-configuration-slug: app-exe
          github-artifact-id: ${{ steps.upload-app.outputs.artifact-id }}
          wait-for-completion: true
          wait-for-completion-timeout-in-seconds: 3600
          output-artifact-directory: signed-app

      # 3. 用签名后的 exe 覆盖，再打包（bundle 不会重新编译）
      - run: Copy-Item signed-app/castweave.exe src-tauri/target/release/castweave.exe -Force

      - run: npx tauri bundle --bundles nsis

      # 4. 安装包送签
      - id: upload-installer
        uses: actions/upload-artifact@v7
        with:
          name: castweave-installer-unsigned
          path: src-tauri/target/release/bundle/nsis/*.exe

      - name: Sign installer
        uses: signpath/github-action-submit-signing-request@v3
        with:
          api-token: ${{ secrets.SIGNPATH_API_TOKEN }}
          organization-id: ${{ vars.SIGNPATH_ORGANIZATION_ID }}
          project-slug: ${{ vars.SIGNPATH_PROJECT_SLUG }}
          signing-policy-slug: ${{ vars.SIGNPATH_SIGNING_POLICY_SLUG }}
          artifact-configuration-slug: nsis-installer
          github-artifact-id: ${{ steps.upload-installer.outputs.artifact-id }}
          wait-for-completion: true
          wait-for-completion-timeout-in-seconds: 3600
          output-artifact-directory: signed-installer

      # 5. 校验、生成 SHA256、发布
      - shell: pwsh
        run: |
          Copy-Item signed-installer/*.exe src-tauri/target/release/bundle/nsis/ -Force
          npm run release:checksums
          Get-AuthenticodeSignature src-tauri/target/release/bundle/nsis/*.exe |
            Format-List Status, SignerCertificate

      - uses: softprops/action-gh-release@v2
        if: startsWith(github.ref, 'refs/tags/')
        with:
          files: |
            src-tauri/target/release/bundle/nsis/*.exe
            src-tauri/target/release/bundle/nsis/SHA256SUMS.txt
```

注意事项：

- 示例使用 SignPath 文档当前的 `actions/upload-artifact@v7`；只要版本 ≥ v4 且能输出
  `artifact-id` 即可，仓库里已有更高版本时按 GitHub 提示升级。
- SignPath 每次签名需要人工批准；`wait-for-completion-timeout-in-seconds: 3600`
  给审批留时间，审批人需在 SignPath 界面确认。
- 所有 job 必须用 GitHub 托管 runner（`windows-latest`），不能用自建 runner。
- 版本一致性：`package.json`、`src-tauri/Cargo.toml`、`src-tauri/tauri.conf.json`
  的版本必须一致；SignPath 会检查产物版本属性。
- SignPath Foundation 的证书发布者是 **SignPath Foundation**，不是 CastWeave；
  签名后通常不再显示「发布者未知」，但 SmartScreen 信誉仍会随下载量积累，
  不能保证上线第一天零提示。要做到“首次下载零提示”，EV 证书或 Microsoft Store 更稳。

## 6. 相关文件

| 文件 | 作用 |
|---|---|
| `src-tauri/tauri.signing.conf.json` | Tauri 签名配置覆盖（`signCommand`） |
| `scripts/sign-windows.mjs` | 本地签名包装器（指纹 / PFX / 时间戳 / 校验） |
| `scripts/release-checksums.mjs` | 生成 `SHA256SUMS.txt` |
| `npm run desktop:build:signed` | 带签名的完整构建 |
| `npm run release:checksums` | 重新生成校验文件 |

## 参考

- SignPath 条款：<https://signpath.org/terms.html>
- SignPath 申请：<https://signpath.org/apply>
- SignPath GitHub 连接器：<https://docs.signpath.io/trusted-build-systems/github>
- SignPath Artifact Configuration：<https://docs.signpath.io/artifact-configuration/syntax>
- Tauri Windows 签名配置：`node_modules/@tauri-apps/cli/config.schema.json` 中
  `bundle.windows.signCommand` / `certificateThumbprint`
