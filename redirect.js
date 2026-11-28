/* 旧域名 → 新站 中转跳转
 * 同标签页跳转（location.replace，不留历史），保留 path / query / hash
 */
(function () {
  'use strict'

  var TARGET = 'https://site.kr-zhan.top'   // 新站根地址，改这里
  var DELAY = 350                            // 毫秒；0 = 立即跳
  var target = new URL(TARGET)

  var destEl = document.getElementById('dest')
  var linkEl = document.getElementById('manual')

  // 防自跳死循环：已经在新站上就别跳了
  if (location.hostname === target.hostname) {
    if (destEl) destEl.textContent = '已在新站，无需跳转。'
    if (linkEl) linkEl.href = target.href
    return
  }

  // /index.html → /，其余路径（含 404 兜底页拿到的原始路径）原样保留
  var path = location.pathname.replace(/\/index\.html$/i, '/')
  var dest = target.origin + path + location.search + location.hash

  if (destEl) destEl.textContent = dest.replace(/^https:\/\//, '')
  if (linkEl) linkEl.href = dest

  // 让浏览器先画出页面，避免白屏闪烁；同时给慢网一个可见的「在跳了」
  if (DELAY > 0) {
    setTimeout(function () { location.replace(dest) }, DELAY)
  } else {
    location.replace(dest)
  }
})()
