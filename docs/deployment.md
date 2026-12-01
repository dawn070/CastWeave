# 部署说明

CastWeave 是纯前端应用：构建产物是一组静态文件，运行时不依赖后端服务。
用户数据保存在**浏览器本地**（IndexedDB），因此不存在服务器数据库，也不需要账号系统。

- 构建：`npm run build`，产物在 `dist/`
- 预览：`npm run preview` → <http://localhost:4173>
- 构建配置：`vite.config.ts` 使用 `base: './'`（相对路径），可部署在域名根目录或任意子路径

---

## 1. 构建与本地验证

```bash
npm ci
npm run build
npm run preview
```

检查项：

- 打开页面后首屏出现骨架屏，随后显示画布与 20 人物 / 18 关系；
- 新建人物、刷新页面后数据仍在；
- 顶栏「导出」可下载 JSON，工具栏可导出 SVG / PNG。

> `dist/` 已加入 `.gitignore`，发布时重新构建即可。

---

## 2. 任意静态托管

把 `dist/` 内的**全部文件**上传到站点根目录（或子目录）即可。因为资源引用是相对路径：

- 根路径部署：`https://example.com/`
- 子路径部署：`https://example.com/castweave/`（不需要改构建参数）

要求：

1. 服务器返回正确的 MIME 类型（`.js` 为 `text/javascript`，`.woff2` 为 `font/woff2`，`.svg` 为 `image/svg+xml`）。
2. 建议 `index.html` 不缓存、`/assets/*` 长缓存（文件名带内容哈希）。
3. 不需要 SPA 重写规则：应用没有前端路由，所有页面都是 `/index.html`。
   如托管平台默认要求重写，配置为 `/* → /index.html` 也无副作用。

常见平台：Nginx、Caddy、Apache、对象存储静态网站、Cloudflare Pages、Netlify、Vercel 等，
按平台默认的静态站点流程上传即可，无需环境变量或服务端运行时。

---

## 3. Nginx

`deploy/nginx.conf` 提供了完整的 `server` 块示例：

```bash
# 1. 构建
npm ci && npm run build

# 2. 上传 dist/ 内容到服务器，例如 /var/www/castweave
sudo rsync -av --delete dist/ /var/www/castweave/

# 3. 安装站点配置
sudo cp deploy/nginx.conf /etc/nginx/conf.d/castweave.conf
# 如使用上面的目录，把 root 改为 /var/www/castweave
sudo nginx -t && sudo systemctl reload nginx
```

配置要点：

| 路径 | 缓存 | 说明 |
|---|---|---|
| `/index.html` | `no-cache` | 发布后立即生效 |
| `/assets/*` | `max-age=31536000, immutable` | 文件名带哈希，可永久缓存 |
| 其余 | 默认 | 图标、字体等 |

同时开启 gzip，并对静态资源设置 `X-Content-Type-Options: nosniff` 与
`Referrer-Policy: strict-origin-when-cross-origin`。

---

## 4. Docker

```bash
docker build -f deploy/Dockerfile -t castweave:latest .
docker run --rm -p 8080:80 castweave:latest
# 打开 http://localhost:8080
```

`deploy/Dockerfile` 使用两阶段构建：`node:24-alpine` 执行 `npm ci && npm run build`，
`nginx:1.27-alpine` 只托管 `dist/` 并加载 `deploy/nginx.conf`。
`.dockerignore` 已排除 `node_modules`、`dist`、文档与原始素材，镜像只包含运行所需文件。

---

## 5. 发布前检查清单

- [ ] `npm run typecheck`、`npm run lint`、`npm test`、`npm run test:e2e` 全部通过
- [ ] `npm run build` 无报错
- [ ] `npm run preview` 下走完：新建项目 → 录入 → 刷新恢复 → 导出 / 导入
- [ ] 部署后用真实浏览器再走一遍上述流程（不同域名的 IndexedDB 是独立的）
- [ ] 站点使用 HTTPS（浏览器对本地存储的要求在普通 HTTP 下通常也可用，但 HTTPS 更稳妥）

---

## 6. 数据与备份

- 项目保存在用户浏览器的 IndexedDB（数据库名 `novelmap`），**不会上传到服务器**；
- 清除浏览器数据、换浏览器或换设备都会看不到原项目；
- 用户应定期用顶栏「导出」保存 JSON 备份，或使用工具栏导出 SVG / PNG；
- 自动备份（导入 / 迁移 / 损坏前快照）保存在同一浏览器的 `backups` 表，
  恢复流程见 [数据备份说明](./architecture/data-backup.md)。

---

## 7. 已知限制

- 生产构建中有来自 `react-compiler-runtime` 的 `"use no memo"` 指令保留提示，
  属于依赖包级警告，不影响运行；
- ELK 布局引擎是约 450 KB（gzip）的动态 chunk，首次进入需要等它下载完成后才布局；
  局域网 / 本机几乎无感，弱网下会看到「正在布局…」；
- 本项目不包含服务端账号、云同步或多人协作（首版范围，见任务书 §1.3）。
