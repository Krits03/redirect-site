# 部署文档

把这个跳转站放到任意静态托管平台（Cloudflare Pages / Vercel / Netlify / EdgeOne …），并绑上旧域名。全文按「先能跑，再绑域名，最后验证」的顺序排。

**核心原则**：目标地址来自**部署平台自己的构建环境变量**，仓库里不放任何 secret、也不依赖某个平台的 CI 变量。所以同一份仓库可以原样搬到别的平台，只改该平台的变量值即可。

---

## 0. 这个仓库部署的是什么

```
build.mjs  →  dist/index.html, 404.html, config.js, redirect.js, _headers, robots.txt
```

- **产物在 `dist/`**，已 gitignore，必须构建后才有
- 只需要静态文件，没有服务端逻辑，不需要 Node 运行时
- `_headers` 只有 Cloudflare Pages 认（专有格式），其它托管商自动忽略
- 构建命令永远是 `node build.mjs`，输出目录永远是 `dist`，平台差异只在环境变量怎么填

---

## 1. 前置条件

| 项 | 要求 |
| --- | --- |
| 托管账号 | Cloudflare / Vercel / Netlify / EdgeOne 任一，免费版足够 |
| 平台项目 | 已创建并连到本仓库（Git 集成） |
| 构建环境 Node | ≥ 18（`build.mjs` 用 `fs/promises`）；平台默认过旧时加 `NODE_VERSION=22` |
| 本地 Node（可选） | 仅本地预检 / 手动直传时需要 |

检查 Cloudflare 侧状态：

```bash
cf whoami                 # 确认登录
cf pages list             # 项目是否存在
cf pages get <项目名>      # 看 build_config 和 deployment_configs
```

---

## 2. 配置跳转目标

`build.mjs` 在构建时读环境变量：

| 变量 | 默认 | 说明 |
| --- | --- | --- |
| `REDIRECT_TARGET` | `https://site.kr-zhan.top` | 新站地址，必须 http(s)，可带子路径（`https://example.com/go`） |
| `REDIRECT_DELAY` | `3000` | 等待毫秒数，驱动倒计时与进度条 |

- 未配置、或平台注入成空字符串，都回退到默认值
- 构建日志会标明每个值来自环境变量还是默认值：

```text
✓ dist/ 已生成
  目标: https://site.kr-zhan.top/  (来自 REDIRECT_TARGET)
  等待: 3000ms (3s)  (来自 REDIRECT_DELAY)
  运行环境: node v22.20.0 · Cloudflare Pages
```

构建会校验：URL 合法、协议是 http(s)、延迟非负、模板占位符全部替换。任一项不满足直接退出（平台构建会标红失败），不会产出半成品。

本地预检：

```bash
node build.mjs
REDIRECT_TARGET=https://new.example.com REDIRECT_DELAY=5000 node build.mjs

python3 -m http.server 8099 -d dist
# 打开 http://127.0.0.1:8099/some/path?x=1#top
# 应显示倒计时，随后跳到 目标域名 + 同一路径
```

---

## 3. 平台构建（Cloudflare Pages 示例）

1. 项目 → **Settings → Build configuration**
   - Build command：`node build.mjs`
   - Build output directory：`dist`
   - Root directory：**留空**
   - Build image：v3（默认）
2. 项目 → **Settings → Variables and Secrets**，Production 和 Preview **都配**：

   | 名称 | 值 | 类型 |
   | --- | --- | --- |
   | `REDIRECT_TARGET` | `https://site.kr-zhan.top` | Plaintext |
   | `REDIRECT_DELAY` | `3000` | Plaintext |
   | `NODE_VERSION` | `22` | Plaintext（可省） |

3. 保存后 **Redeploy** 一次；之后每次 push `main` 都自动构建部署。

CLI 等价操作（本机 `cf` 1.0.0-rc.x 已验证）：

```bash
cf pages edit <项目名> \
  --build-config-build-command "node build.mjs" \
  --build-config-destination-dir "dist" \
  --deployment-configs-production-env-vars \
    '{"REDIRECT_TARGET":{"value":"https://site.kr-zhan.top"},"REDIRECT_DELAY":{"value":"3000"},"NODE_VERSION":{"value":"22"}}' \
  --deployment-configs-preview-env-vars \
    '{"REDIRECT_TARGET":{"value":"https://site.kr-zhan.top"},"REDIRECT_DELAY":{"value":"3000"},"NODE_VERSION":{"value":"22"}}'
```

> **构建命令和输出目录不能留空。** 留空时平台会把整个仓库当静态站发布：根路径没有 `index.html`（它在 `src/`，需要构建），线上直接 404，同时 `README.md`、`build.mjs` 会被公开访问。

---

## 4. 平台构建环境变量（推荐）

各平台叫法不同，本质都是「构建时注入 `process.env`」：

| 平台 | 构建命令 | 输出目录 | 变量配在哪 |
| --- | --- | --- | --- |
| Cloudflare Pages | `node build.mjs` | `dist` | Settings → Variables and Secrets（Production / Preview 各一套） |
| Vercel | `node build.mjs` | `dist` | Settings → Environment Variables（Production / Preview / Development） |
| Netlify | `node build.mjs` | `dist` | Site configuration → Build & deploy → Environment variables |
| EdgeOne Pages | `node build.mjs` | `dist` | 项目 → 构建配置 → 环境变量 |
| 任意 CI（Jenkins、GitLab CI…） | `node build.mjs` | `dist` | 在构建步骤里 `export REDIRECT_TARGET=...` |

要点：

- 变量只在**构建时**读取，改完必须重新构建/重新部署才生效；只重发缓存不会变
- 这些变量不是密码，用平台的「明文变量」即可，不需要 secret
- 仓库里不需要 `.env`、不需要 commit 任何配置；需要换目标时只改平台侧，仓库保持干净
- `_headers` 是 Cloudflare 专有，其它平台要自己加响应头（`Cache-Control: no-store`、`X-Robots-Tag: noindex`）

---

## 5. 手动上传 / wrangler 直传（备用）

不接 Git 集成时用这两条路，缺点是每次都要手动来一遍。

**Dashboard 上传**

```bash
node build.mjs     # 先本地构建
```

Dashboard → Workers & Pages → Create → Pages → **Upload assets** → 拖 **`dist/` 里的全部文件**（不是仓库根目录）。

**wrangler 直传**

```bash
pnpm dlx wrangler login          # 或设 CLOUDFLARE_API_TOKEN

node build.mjs
pnpm dlx wrangler pages deploy dist \
  --project-name <项目名> \
  --branch main \
  --commit-dirty=true
```

> 本机 `cf` 是 1.0.0-rc.x，`cf pages deploy <目录>` 不接受 `--project-name`（实测报 `Unknown arguments: project-name`），直传用 wrangler。

---

## 6. 绑定旧域名

三种情况，按旧域名当前在哪选：

| 旧域名现状 | 做法 |
| --- | --- |
| 已是 Cloudflare 上的站点（zone） | Pages 项目 → Custom domains → 添加旧域名，按提示改 CNAME |
| 托管在别处 | 在 DNS 商处把旧域名 CNAME 到 `<项目>.pages.dev` |
| 就是 `*.pages.dev` | 无需操作，项目自带；要跳自己的 pages.dev 需在项目里加自定义域 |

关键点：

- 绑定后在 **Pages 项目** 里把旧域名设为该项目的自定义域；Pages 会顺带签发证书
- 若旧域名上还挂着旧的 Worker Route / Redirect Rule / Bulk Redirect，**先删掉**，否则请求到不了 Pages
- Cloudflare 站点建议 SSL/TLS 模式为 **Full (strict)**
- 国内访问 `*.pages.dev` 可能不稳，绑自有域名后走的是你的 zone，通常更稳定

---

## 7. 上线验证

```bash
OLD=https://old.example.com

# 1) 头信息：no-store + noindex
curl -sI "$OLD/" | grep -iE 'cache-control|x-robots-tag|referrer-policy'
# cache-control: no-store, max-age=0
# x-robots-tag: noindex, nofollow
# referrer-policy: no-referrer

# 2) 任意深路径也返回中转页（状态 404，body 是我们的页面）
curl -s -o /dev/null -w '%{http_code}\n' "$OLD/2026/git-notes?x=1"
# 404

# 3) robots 禁止抓取
curl -s "$OLD/robots.txt"
# User-agent: *
# Disallow: /

# 4) 确认没有把仓库文件发出去
curl -s -o /dev/null -w '%{http_code}\n' "$OLD/README.md"     # 期望 404
curl -s -o /dev/null -w '%{http_code}\n' "$OLD/build.mjs"     # 期望 404

# 5) 浏览器手工确认
#    - 3 秒后落新站同一路径，query/hash 都在
#    - 左下角切浅色/深色，无闪烁，刷新后保持
#    - 后退键不回中转页
```

自动化 curl 断言：

```bash
set -e
OLD=https://old.example.com
test "$(curl -s -o /dev/null -w '%{http_code}' "$OLD/robots.txt")" = 200
curl -sI "$OLD/" | grep -qi 'x-robots-tag: noindex'
curl -s "$OLD/robots.txt" | grep -q 'Disallow: /'
test "$(curl -s -o /dev/null -w '%{http_code}' "$OLD/README.md")" = 404
echo "✓ 头部、robots、目录隔离正常"
```

首页跳转是 JS 行为，curl 看不到，别用 curl 断言 302——那是第 10 节服务端方案的验证项。被边缘缓存骗到时加 `?cb=$(date +%s)` 再看。

---

## 8. 回滚

```bash
cf pages deployments list --project-name <项目名> --per-page 25 --page 1
cf pages deployments rollback <deployment-id> --project-name <项目名>
```

或 Dashboard → 项目 → Deployments → 选历史版本 → Rollback。

注意：**反复自动部署会让历史堆积**。超过 100 个部署会删不掉项目，清理思路见 `~/Documents/Cloudflare-Pages-部署清理.md`（或本机 `pages-prune` / `pages-nuke` 脚本）。

---

## 9. 故障排查

| 现象 | 原因 | 处理 |
| --- | --- | --- |
| 根路径 404，但 `/README.md`、`/build.mjs` 能打开 | 构建命令/输出目录留空，整仓被当静态站发布 | 设 Build command `node build.mjs`、Output directory `dist`，然后 Redeploy |
| 构建日志显示 `(默认值)` | 平台没把变量传进构建环境 | 确认变量配在 **Production/Preview 构建环境**里，保存后重新部署；名字拼写逐个核对 |
| 改了变量但页面没变 | 变量只在构建时读取 | 重新构建/重新部署；只刷新浏览器或清缓存没用 |
| 构建失败，日志有 `✗ REDIRECT_TARGET` | URL 非法或协议不对 | 必须带 `https://`（或 `http://`），不能只写域名 |
| 构建失败，日志有 `✗ 还有未替换的占位符` | 模板里写了脚本不认识的新占位符 | 在 `build.mjs` 的 `vars` 里补上映射 |
| `node: command not found` / 语法报错 | 平台 Node 太旧 | 加环境变量 `NODE_VERSION=22` |
| 拖了仓库根目录没生效 | 根目录只有模板和脚本 | 拖 `dist/`，里面才有 `index.html` |
| 页面 404 但样式在 | 只传了 `index.html` | `dist/` 全量上传，`404.html` 决定深路径能否跳 |
| 绑定域名后仍跳旧站/超时 | 旧规则（Route / Redirect Rule）抢占 | 删除旧 Worker Route、Redirect Rules、Bulk Redirect |
| 一直加载不跳 | JS 被 CSP / 广告拦截拦了 | 检查控制台；无 JS 时 `meta refresh` 3 秒兜底仍应跳首页 |
| 深链接跳到首页 | `404.html` 缺失或被缓存 | 确认 `dist/404.html` 存在；清缓存后重试 |
| 主题切换无效 | `localStorage` 被禁用 | 页面仍按系统主题渲染，功能降级但不影响跳转 |

---

## 10. 可选：改成服务端 302

不需要加载页面、对 SEO 更友好。

**Pages Functions**（不新建项目，跑在 Workers 上）：

```js
// 项目根目录 _middleware.js（构建产物一起上传）
export const onRequest = ({ request }) => {
  const url = new URL(request.url)
  return Response.redirect(`https://site.kr-zhan.top${url.pathname}${url.search}`, 302)
}
```

**独立 Worker**：

```js
export default {
  fetch(request) {
    const url = new URL(request.url)
    return Response.redirect(`https://site.kr-zhan.top${url.pathname}${url.search}`, 302)
  },
}
```

`wrangler deploy` 后把旧域名的 Route 指到这个 Worker。hash 不会发给服务器，浏览器会自动带过去。

验证：

```bash
curl -sI https://old.example.com/2026/git-notes?x=1 | head -3
# HTTP/2 302
# location: https://site.kr-zhan.top/2026/git-notes?x=1
```

---

## 11. 维护备忘

- 改目标 / 延迟：改平台的环境变量 → 重新部署（见第 2、4 节），**不要**改仓库
- 改配色：`src/index.html` 顶部 `--hue-theme` / `--hue-accent`，与博客 `app/assets/css/color.css` 保持一致
- 仓库里没有任何部署凭证或平台专属变量，换平台只搬仓库 + 填两个变量
- 依赖：零运行时依赖，`package.json` 只提供脚本别名
