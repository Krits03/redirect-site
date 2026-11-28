/* 旧域名 → 新站 中转跳转
 * 目标与延迟来自构建时注入的 /config.js（window.REDIRECT_CONFIG），也支持运行时手改
 * 同标签页跳转（location.replace，不留历史），保留 path / query / hash
 */
(function () {
  'use strict'

  var cfg = window.REDIRECT_CONFIG || {}
  var target = new URL(cfg.target || 'https://site.kr-zhan.top')
  var delay = Number.isFinite(Number(cfg.delay)) ? Number(cfg.delay) : 3000

  var destEl = document.getElementById('dest')
  var linkEl = document.getElementById('manual')
  var countEl = document.getElementById('count')
  var barEl = document.querySelector('.progress > span')

  /* ---------- 主题：light / system / dark，与站点一致 ---------- */
  var root = document.documentElement
  var buttons = Array.prototype.slice.call(document.querySelectorAll('.theme-switch button'))
  var hint = document.querySelector('.theme-hint')
  var HINT = { light: '浅色主题', system: '主题跟随系统', dark: '深色主题' }

  function currentMode() {
    var saved = null
    try { saved = localStorage.getItem('redirect-theme') } catch (e) {}
    return saved === 'light' || saved === 'dark' ? saved : 'system'
  }

  function applyMode(mode) {
    if (mode === 'light' || mode === 'dark') root.dataset.theme = mode
    else delete root.dataset.theme
    if (hint) hint.textContent = HINT[mode] || HINT.system
    buttons.forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.mode === mode))
    })
  }

  buttons.forEach(function (b) {
    b.addEventListener('click', function () {
      var mode = b.dataset.mode
      try {
        if (mode === 'system') localStorage.removeItem('redirect-theme')
        else localStorage.setItem('redirect-theme', mode)
      } catch (e) {}
      applyMode(mode)
    })
  })
  applyMode(currentMode())

  /* ---------- 跳转 ---------- */
  // 防自跳死循环：已经在新站上就别跳了
  if (location.hostname === target.hostname) {
    if (destEl) destEl.textContent = '已在新站，无需跳转。'
    if (linkEl) linkEl.href = target.href
    if (countEl) countEl.textContent = '0'
    if (barEl) barEl.style.animation = 'none'
    return
  }

  // /index.html → /，其余路径（含 404 兜底拿到的原始路径）原样保留
  var path = location.pathname.replace(/\/index\.html$/i, '/')
  // 目标带子路径时（如 https://example.com/go）拼在前面
  var base = target.pathname.replace(/\/$/, '')
  var dest = target.origin + base + path + location.search + location.hash

  if (destEl) destEl.textContent = dest.replace(/^https:\/\//, '')
  if (linkEl) linkEl.href = dest

  // 倒计时显示：天花板取整，3s → 3,2,1
  var left = Math.ceil(delay / 1000)
  if (countEl) countEl.textContent = String(left)
  var timer = setInterval(function () {
    left -= 1
    if (countEl && left >= 0) countEl.textContent = String(left)
    if (left <= 0) clearInterval(timer)
  }, 1000)

  // 让浏览器先画出页面再跳，避免白屏闪烁
  if (delay > 0) setTimeout(function () { location.replace(dest) }, delay)
  else location.replace(dest)
})()
