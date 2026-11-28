# pages-redirect-shell

旧域名 → `https://site.kr-zhan.top` 的客户端跳转中转站。**任意路径**都会带上原样的 path / query / hash，在**同一标签页**打开新站。

## 为什么用 HTML 而不是 `_redirects` / 301

- Cloudflare Pages 的 `_redirects` 确实支持外部目标（`/blog/* https://new.domain/:splat`），但规则有上限（2000 静态 + 100 动态，合计 2100），跨域规则在部分场景/套餐下也容易被拦或需走 Bulk Redirects。
- 跳转页只需要一个文件，不占规则配额，改目标域名不用动服务端配置。
- 代价：语义上是 `200 + JS`，不是 301。对 SEO 的损失用 `canonical` + `noindex` 兜住；真正的永久迁移还是应该在新站确认收录后补 301。

## 文件

| 文件 | 作用 |
| --- | --- |
| `index.html` | 根路径 `/` 的中转页（含样式、`meta refresh` 无 JS 兜底） |
| `404.html` | 与 `index.html` 同内容；Pages 对未匹配路径回退到它，所以任意路径都能跳 |
| `redirect.js` | 唯一逻辑：算目标 URL、防死循环、`location.replace` 同标签页跳转 |
| `_headers` | `no-store` + `noindex` + `no-referrer`，避免中转页被缓存或被抓 |
| `robots.txt` | 全站禁止抓取 |

改跳转目标只改 `redirect.js` 里的 `TARGET`，并且 `index.html` 里的 `meta refresh`、`link rel=canonical`、手动链接也要一起改。

## 本地验证

```bash
cd ~/Projects/pages-redirect-shell
python3 -m http.server 8080
# 打开 http://localhost:8080/some/post?x=1#top
# 应跳到 https://site.kr-zhan.top/some/post?x=1#top
```

想先看效果不真跳：把 `redirect.js` 里的 `DELAY` 改大（如 `3000`）或临时注释掉 `location.replace`。

## 部署

**方式一：Dashboard 直传（最省事）**

Cloudflare Dashboard → Workers & Pages → Create → Pages → Upload assets → 把本目录（`index.html`、`404.html`、`redirect.js`、`_headers`、`robots.txt`）拖进去 → 项目名随意 → 绑定旧域名。

**方式二：CLI**

本机 `cf` 1.0.0-rc.x 的 `cf pages deploy <目录>` **不接受项目名参数**（实测 `--project-name` 报 `Unknown arguments: project-name`），所以直传用 wrangler 更稳：

```bash
cd ~/Projects/pages-redirect-shell
pnpm dlx wrangler pages deploy . --project-name pages-redirect-shell --branch main
```

或者先用 `cf pages create` 建项目、再用 Dashboard 上传产物。

## 绑定旧域名后的检查清单

1. `curl -I https://旧域名/任意路径` → 200，`cache-control: no-store`，`x-robots-tag: noindex`
2. 浏览器打开带参数的深链接 → 落到新站同一路径
3. 后退键 → 不该回到中转页（`location.replace` 已处理）
4. `https://旧域名/robots.txt` → `Disallow: /`
5. 旧域名若在 Cloudflare 上，确认 DNS 指向 Pages（CNAME）且没被 Redirect Rules 抢先拦截
