# pages-redirect-shell

旧域名 → 新站的客户端跳转中转页。**任意路径**都会带上原样的 path / query / hash，等待 3 秒后在**当前标签页**打开新站。

目标地址在**构建时**由环境变量注入，所以同一个仓库谁都能用：

```bash
REDIRECT_TARGET=https://example.com node build.mjs
```

## 为什么用 HTML 而不是 `_redirects` / 301

- Pages 的 `_redirects` 支持外部目标，但有规则上限（2000 静态 + 100 动态），跨域规则在部分套餐/场景下也容易被限制。
- 跳转页零规则配额，换目标域名不用动服务端配置。
- 代价是语义从 `301` 变成 `200 + JS`；这里用 `canonical` + `noindex` + `robots.txt` 兜住，真要永久迁移还是建议在新站确认收录后补 301。

需要**服务端** 302（不加载页面、SEO 友好）的话，改用 Pages Functions 的 `_middleware.js` 或独立 Worker，见文末。

## 环境变量

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `REDIRECT_TARGET` | `https://site.kr-zhan.top` | 新站地址，必须是 http(s)；带子路径也可以（`https://example.com/go`） |
| `REDIRECT_DELAY` | `3000` | 等待毫秒数，页面会显示倒计时和进度条 |

## 用法

```bash
pnpm install --ignore-workspace  # 无依赖，仅为了 pnpm 脚本别名；也可跳过
node build.mjs                   # 用默认目标构建到 dist/
node build.mjs --help            # 不存在，看本文件

# 自定义目标 + 延迟
REDIRECT_TARGET=https://new.example.com REDIRECT_DELAY=5000 node build.mjs

# 本地预览（模拟 Pages 的 404 回退需要真实 Pages 或下面这段 python）
python3 -m http.server 8099 -d dist
```

构建产物 `dist/`（已 gitignore）：

| 文件 | 说明 |
| --- | --- |
| `index.html` | 根路径，占位符已替换 |
| `404.html` | 与 index 同内容，Pages 对未匹配路径回退到它 → 任意路径都能跳 |
| `config.js` | `window.REDIRECT_CONFIG = { target, delay }`，`redirect.js` 读它 |
| `redirect.js` | 跳转逻辑：算 URL、防自跳死循环、倒计时、主题切换 |
| `_headers` | `no-store` / `noindex` / `no-referrer` / `X-Frame-Options: DENY` |
| `robots.txt` | `Disallow: /` |

## 主题

配色直接搬自博客 `app/assets/css/color.css`：`--hue-theme: 166deg`（青）、`--hue-accent: 228deg`（蓝），明暗两套 token 一致。

- 默认**跟随系统**（`prefers-color-scheme`）
- 左下角三态胶囊：浅色 / 跟随系统 / 深色，选择存 `localStorage['redirect-theme']`，与站点一致
- 内联脚本在首屏前套用主题，避免闪白
- 尊重 `prefers-reduced-motion`

改主色只改 `src/index.html` 顶部的 `--hue-theme` / `--hue-accent`。

## 跳转行为

- `location.replace()`：同标签页，不留历史，后退不会回到中转页
- `/index.html` 归一成 `/`，其余路径原样保留
- 已在新站域下则不跳（防死循环）
- 倒计时 `3 → 2 → 1`，进度条 3 秒走满
- 无 JS 时由 `<meta http-equiv="refresh" content="3; url=...">` 兜底跳首页

## 部署

> 完整部署文档（环境变量、绑定旧域名、验证清单、回滚、故障排查）见 **[DEPLOY.md](./DEPLOY.md)**。

**Dashboard 直传**：Workers & Pages → Create → Pages → Upload assets → 拖 `dist/` 进去。

**CLI（wrangler）**：

```bash
node build.mjs
pnpm dlx wrangler pages deploy dist --project-name pages-redirect-shell --branch main
```

> 本机 `cf` 1.0.0-rc.x 的 `cf pages deploy <目录>` 不接受 `--project-name`，直传用 wrangler。

**GitHub Actions**（已配好 `.github/workflows/deploy.yml`，推 main 自动部署）：

1. 仓库 Settings → Secrets and variables → Actions
2. **Variables**（非机密，构建时注入）：
   - `REDIRECT_TARGET`：新站地址，留空则用默认 `https://site.kr-zhan.top`
   - `REDIRECT_DELAY`：等待毫秒，留空则用 `3000`
3. **Secrets**（部署凭证）：
   - `CLOUDFLARE_API_TOKEN`：Dashboard → My Profile → API Tokens → Create Token，模板选「Cloudflare Pages: Edit」，Account Resources 指定本账号
   - `CLOUDFLARE_ACCOUNT_ID`：在 `cf whoami` 的 `accounts[].id` 或 Dashboard 右侧栏查
4. 项目必须先存在：Dashboard 手动上传一次 `dist/`，或本地 `pnpm dlx wrangler pages deploy dist --project-name pages-redirect-shell`

之后每次 `git push` 就自动构建 + 部署，也可以在 Actions 页面手动 `Run workflow`。

## 上线检查清单

1. `curl -I https://旧域名/任意路径` → 200，`cache-control: no-store`，`x-robots-tag: noindex`
2. 浏览器开带参数的深链接 → 3 秒后落到新站同一路径
3. 点左下角切换明暗 → 无闪烁、刷新后保持
4. 后退键 → 不回中转页
5. `https://旧域名/robots.txt` → `Disallow: /`

## 想改成服务端 302

Pages Functions（不新建项目，跑在 Workers 上）：

```js
// 项目根目录 _middleware.js
export const onRequest = ({ request }) => {
  const url = new URL(request.url)
  return Response.redirect(`https://site.kr-zhan.top${url.pathname}${url.search}`, 302)
}
```

独立 Worker 同理，`wrangler deploy` 后绑旧域名即可。hash 不会发给服务器，由浏览器自动带过去。
