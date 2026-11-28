# pages-redirect-shell

旧域名 → 新站的客户端跳转中转页。任意路径保留 path/query/hash，等待 3 秒后在**当前标签页**打开新站。

目标地址来自**部署平台的构建环境变量**，仓库里没有 secret、也不依赖某个平台的 CI 变量，所以同一份仓库可以直接搬到任何静态托管平台。

## 快速开始

```bash
node build.mjs                # 用默认目标构建到 dist/
python3 -m http.server 8099 -d dist   # 本地预览
```

```bash
REDIRECT_TARGET=https://new.example.com REDIRECT_DELAY=5000 node build.mjs
```

| 变量 | 默认 | 说明 |
| --- | --- | --- |
| `REDIRECT_TARGET` | `https://site.kr-zhan.top` | 新站地址，必须 http(s)，可带子路径 |
| `REDIRECT_DELAY` | `3000` | 等待毫秒数，驱动倒计时与进度条 |

未配置或为空字符串时回退默认值；构建日志会标明每个值来自环境变量还是默认值。URL 非法、延迟为负、占位符未替换都会直接构建失败。

产物 `dist/`（已 gitignore）：

| 文件 | 说明 |
| --- | --- |
| `index.html` | 根路径，占位符已替换 |
| `404.html` | 与 index 同内容，平台 404 回退到它 → 任意路径都能跳 |
| `config.js` | `window.REDIRECT_CONFIG = { target, delay }` |
| `redirect.js` | 跳转逻辑、倒计时、明暗主题切换 |
| `_headers` | `no-store` / `noindex` / `no-referrer`（Cloudflare 专有） |
| `robots.txt` | `Disallow: /` |

## 部署

把仓库接到平台，构建命令 `node build.mjs`、输出目录 `dist`，变量配到平台的**构建环境变量**（Production/Preview 都配）。改完 Redeploy 一次，之后 push 自动部署。

| 平台 | 构建命令 | 输出目录 | 变量配在哪 |
| --- | --- | --- | --- |
| Cloudflare Pages | `node build.mjs` | `dist` | Settings → Variables and Secrets |
| Vercel | `node build.mjs` | `dist` | Settings → Environment Variables |
| Netlify | `node build.mjs` | `dist` | Build & deploy → Environment variables |
| EdgeOne Pages | `node build.mjs` | `dist` | 项目 → 构建配置 → 环境变量 |

Cloudflare 用 `cf` 一次性配好（等价于上表）：

```bash
ENVS='{"REDIRECT_TARGET":{"value":"https://site.kr-zhan.top"},"REDIRECT_DELAY":{"value":"3000"},"NODE_VERSION":{"value":"22"}}'
cf pages edit <项目名> \
  --build-config-build-command "node build.mjs" \
  --build-config-destination-dir "dist" \
  --deployment-configs-production-env-vars "$ENVS" \
  --deployment-configs-preview-env-vars "$ENVS"
```

> 构建命令/输出目录**不能留空**：留空会把整个仓库当静态站发布，根路径 404（`index.html` 在 `src/`），同时 `README.md`、`build.mjs` 对外可访问。

不接 Git 集成时手动部署：

```bash
node build.mjs
pnpm dlx wrangler pages deploy dist --project-name <项目名> --branch main
# 或 Dashboard → Pages → Upload assets → 拖 dist/ 里的文件
```

## 跳转与主题

- `location.replace()` 同标签页跳转，不留历史，后退不回中转页
- `/index.html` 归一成 `/`，其余路径原样保留；已在新站域下不跳
- 无 JS 时由 `meta refresh` 兜底跳首页
- 配色取自博客 `app/assets/css/color.css`（`--hue-theme: 166deg` 青 / `--hue-accent: 228deg` 蓝）
- 默认跟随系统，左下角三态切换（浅色/系统/深色），存 `localStorage`，首屏前套用不闪白

## 上线验证

```bash
OLD=https://old.example.com
curl -sI "$OLD/" | grep -iE 'cache-control|x-robots-tag'      # no-store + noindex
curl -s -o /dev/null -w '%{http_code}\n' "$OLD/any/path?x=1"  # 404 + 我们的页面
curl -s -o /dev/null -w '%{http_code}\n' "$OLD/README.md"     # 期望 404
curl -s "$OLD/robots.txt"                                      # Disallow: /
```

浏览器再确认：3 秒后落到新站同一路径（带参数）、主题切换不闪、后退不回中转页。

## 故障排查

| 现象 | 原因 → 处理 |
| --- | --- |
| 根路径 404 但 `/README.md` 能打开 | 构建命令/输出目录留空 → 补上并 Redeploy |
| 构建日志显示 `(默认值)` | 变量没进构建环境 → 核对名称、写在 Production/Preview、保存后重新部署 |
| 改了变量页面没变 | 变量是构建时注入 → 重新构建部署，刷新缓存无用 |
| `✗ REDIRECT_TARGET` / `✗ 还有未替换的占位符` | URL 缺协议 / 模板新增了未映射占位符 |
| 平台 Node 太旧 | 加环境变量 `NODE_VERSION=22` |
| 绑定域名后超时或跳旧站 | 旧 Worker Route / Redirect Rule / Bulk Redirect 抢占 → 先删 |

## 维护

- 改目标/延迟：改平台环境变量 → 重新部署，不动仓库
- 改配色：`src/index.html` 顶部 `--hue-theme` / `--hue-accent`
- 零运行时依赖；`_headers` 仅 Cloudflare 认，其它平台自行加响应头
- 想改成服务端 302（SEO 更好）：在项目根放 `_middleware.js`

  ```js
  export const onRequest = ({ request }) => {
    const url = new URL(request.url)
    return Response.redirect(`https://site.kr-zhan.top${url.pathname}${url.search}`, 302)
  }
  ```

- 部署数超过 100 的 Pages 项目删不掉，清理用 `pages-prune` / `pages-nuke`
