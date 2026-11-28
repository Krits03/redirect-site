# 部署文档

从零把这个跳转站放到 Cloudflare Pages，并绑上旧域名。全文按「先能跑，再绑域名，最后验证」的顺序排。

---

## 0. 这个仓库部署的是什么

```
build.mjs        → dist/index.html, 404.html, config.js, redirect.js, _headers, robots.txt
```

- **产物在 `dist/`**，已 gitignore，必须构建后才有
- Pages 只需要静态文件，没有服务端逻辑，不需要 Node 运行时
- `_headers` 只有 Pages 认（Cloudflare 专有），其它托管商忽略

---

## 1. 前置条件

| 项 | 要求 |
| --- | --- |
| Cloudflare 账号 | 免费版足够 |
| Pages 项目 | 需先存在，名字下面统一用 `pages-redirect-shell` |
| 本地 Node | ≥ 18（`build.mjs` 用到 `fs/promises`） |
| 部署工具 | 三选一：Dashboard 拖拽 / `wrangler` / GitHub Actions |

验证账号与项目状态：

```bash
cf whoami                 # 确认登录，记下 account id
cf pages list             # 看项目是否已存在
```

> 本机 `cf` 是 1.0.0-rc.x，`cf pages deploy <目录>` 不接受 `--project-name`（实测报 `Unknown arguments: project-name`）。要命令行直传，用 `wrangler`，见第 4 节。

---

## 2. 配置跳转目标

构建时读环境变量，改目标不用动代码：

| 变量 | 默认 | 说明 |
| --- | --- | --- |
| `REDIRECT_TARGET` | `https://site.kr-zhan.top` | 新站地址，必须 http(s)，可带子路径 |
| `REDIRECT_DELAY` | `3000` | 等待毫秒数，驱动倒计时与进度条 |

```bash
node build.mjs
# ✓ dist/ 已生成
#   目标: https://site.kr-zhan.top/
#   等待: 3000ms (3s)

REDIRECT_TARGET=https://new.example.com REDIRECT_DELAY=5000 node build.mjs
```

构建会校验：URL 合法、协议是 http(s)、延迟非负、模板占位符全部替换。任一项不满足直接退出，不会产出半成品。

本地预检（不部署）：

```bash
node build.mjs && python3 -m http.server 8099 -d dist
# 打开 http://127.0.0.1:8099/some/path?x=1#top
# 应显示倒计时，随后跳到 目标域名 + 同一路径
```

---

## 3. 方式 A：Dashboard 上传（最快，适合一次性）

1. Dashboard → Workers & Pages → Create → Pages → **Upload assets**
2. 项目名填 `pages-redirect-shell`
3. 把 **`dist/` 里的全部文件** 拖进去（不是仓库根目录）
4. Deploy

优点：不需要任何凭证配置。缺点：每次改目标都要手动重传。

---

## 4. 方式 B：wrangler 直传（推荐日常用）

```bash
# 首次
pnpm dlx wrangler login          # 浏览器授权，或设 CLOUDFLARE_API_TOKEN
pnpm dlx wrangler pages project create pages-redirect-shell --production-branch main

# 每次发布
node build.mjs
pnpm dlx wrangler pages deploy dist \
  --project-name pages-redirect-shell \
  --branch main \
  --commit-dirty=true
```

`--commit-dirty=true` 避免在没有 git 提交信息时报 dirty 警告。

产物地址形如 `https://<hash>.pages-redirect-shell.pages.dev`，生产环境同时更新 `https://pages-redirect-shell.pages.dev`。

---

## 5. 方式 C：GitHub Actions（推 main 自动部署）

工作流在 `.github/workflows/deploy.yml`，已配好，只差凭证。

### 5.1 填仓库变量与密钥

仓库 Settings → Secrets and variables → Actions：

**Variables**（构建参数，非机密）

| 名称 | 值 |
| --- | --- |
| `REDIRECT_TARGET` | 新站地址；留空 = 默认 `https://site.kr-zhan.top` |
| `REDIRECT_DELAY` | 毫秒数；留空 = `3000` |

**Secrets**（部署凭证）

| 名称 | 从哪拿 |
| --- | --- |
| `CLOUDFLARE_ACCOUNT_ID` | `cf whoami` 里的 `accounts[].id`，或 Dashboard 右侧栏 |
| `CLOUDFLARE_API_TOKEN` | Dashboard → My Profile → API Tokens → Create Token → 模板 **Cloudflare Pages: Edit** |

Token 权限范围建议只给：`Account → Cloudflare Pages → Edit`，并限定到本账号，别用 Global API Key。

### 5.2 首次部署

项目必须**先存在**，否则 Action 会报 `Project not found`：

```bash
# 先用方式 A 或 B 部署一次，或只建空项目
pnpm dlx wrangler pages project create pages-redirect-shell --production-branch main
```

然后 push：

```bash
git push origin main          # 或 Actions 页面点 Run workflow
```

### 5.3 工作流做了什么

```
checkout → setup-node 22 → node build.mjs（注入 Variables） → wrangler-action pages deploy dist
```

`concurrency` 设为同一分支只跑一个部署，避免两个 push 互相覆盖。

---

## 6. 绑定旧域名

三种情况，按旧域名当前在哪选：

| 旧域名现状 | 做法 |
| --- | --- |
| 已是 Cloudflare 上的站点（zone） | Pages 项目 → Custom domains → 添加旧域名，按提示改 CNAME |
| 托管在别处 | 在 DNS 商处把旧域名 CNAME 到 `pages-redirect-shell.pages.dev` |
| 就是 `*.pages.dev` | 无需操作，项目自带；要跳自己的 pages.dev 需在项目里加自定义域 |

关键点：

- 绑定后在 **Pages 项目** 里把旧域名设为该项目的自定义域；Pages 会顺带签发证书
- 若旧域名上还挂着旧的 Worker Route / Redirect Rule / Bulk Redirect，**先删掉**，否则请求到不了 Pages
- Cloudflare 站点建议 SSL/TLS 模式为 **Full (strict)**，避免 Pages 证书与源站模式冲突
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

# 4) 浏览器手工确认
#    - 3 秒后落新站同一路径，query/hash 都在
#    - 左下角切浅色/深色，无闪烁，刷新后保持
#    - 后退键不回中转页
```

自动化 curl 断言（可放进 CI）：

```bash
set -e
OLD=https://old.example.com
test "$(curl -s -o /dev/null -w '%{http_code}' "$OLD/robots.txt")" = 200
curl -sI "$OLD/" | grep -qi 'x-robots-tag: noindex'
curl -s "$OLD/robots.txt" | grep -q 'Disallow: /'
echo "✓ 头部与 robots 正常"
```

首页跳转是 JS 行为，curl 看不到，别用 curl 断言 302——那是第 10 节服务端方案的验证项。

---

## 8. 回滚

Pages 保留部署历史，随时回到上一版：

```bash
cf pages deployments list --project-name pages-redirect-shell --per-page 25 --page 1
cf pages deployments rollback <deployment-id> --project-name pages-redirect-shell
```

或 Dashboard → 项目 → Deployments → 选历史版本 → Rollback。

注意：本项目部署数量少，但**反复自动部署会让历史堆积**。超过 100 个部署会删不掉项目，清理思路见 `~/Documents/Cloudflare-Pages-部署清理.md`（或本机 `pages-prune` / `pages-nuke` 脚本）。

---

## 9. 故障排查

| 现象 | 原因 | 处理 |
| --- | --- | --- |
| Action 报 `Project not found` | Pages 项目还没建 | 先跑第 4 节 `pages project create` |
| Action 报 `Authentication error [code: 10000]` | Token 权限不足或账号不匹配 | 重发 Token，只勾 Pages: Edit + 本账号；核对 `CLOUDFLARE_ACCOUNT_ID` |
| 拖了仓库根目录没生效 | 根目录只有模板和脚本 | 拖 `dist/`，里面才有 `index.html` |
| 页面 404 但样式在 | 只传了 `index.html` | `dist/` 全量上传，`404.html` 决定深路径能否跳 |
| 绑定域名后仍跳旧站/超时 | 旧规则（Route / Redirect Rule）抢占 | 删除旧 Worker Route、Redirect Rules、Bulk Redirect |
| 一直加载不跳 | JS 被 CSP / 广告拦截拦了 | 检查控制台；无 JS 时 `meta refresh` 3 秒兜底仍应跳首页 |
| 深链接跳到首页 | `404.html` 缺失或缓存 | 确认 `dist/404.html` 存在；清缓存后重试 |
| 换目标后页面没变 | 只改了变量没重新部署 | `node build.mjs` 后重新 deploy，变量是构建时注入 |
| 主题切换无效 | `localStorage` 被禁用 | 页面仍按系统主题渲染，功能降级但不影响跳转 |

---

## 10. 可选：改成服务端 302

不需要加载页面、对 SEO 更友好。两种方式：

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

- 改目标：改环境变量 → 重新构建部署（见第 2 节）
- 改配色：`src/index.html` 顶部 `--hue-theme` / `--hue-accent`，与博客 `app/assets/css/color.css` 保持一致
- 改等待时间：`REDIRECT_DELAY`，同时影响倒计时与进度条
- 依赖：零运行时依赖，`package.json` 只提供脚本别名
