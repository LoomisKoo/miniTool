/*!
 * xhs-rank-jump.js — 排行榜跃迁提示（Playbook §6.5）
 *
 * 仅总榜 all；首次不弹；100 名内上升超过 1 名（Δ≥2）；最短间隔 8s。
 *
 *   XhsRankJump.exactRank(mine) -> 0 | 1..500
 *   XhsRankJump.mineLabel(mine, scoreFallback, unit)
 *   XhsRankJump.note(mine)      // 提交分数后 / 拉总榜后调用
 *   XhsRankJump.mountToast(opts)
 */
(function (global) {
  'use strict';

  if (!global || global.XhsRankJump) return;

  var LIST_SIZE = 100;
  var MIN_MS = 8000;
  var DEFAULT_KEY = 'xhs-rank-jump:v1';

  function exactRank(mine) {
    if (!mine) return 0;
    var st = mine.status;
    if (st === 'OVER_LIMIT' || st === 'NO_SCORE' || st === 'NOT_PARTICIPATING') return 0;
    if (st && st !== 'EXACT' && st !== 1 && st !== '1') {
      // 无 status 时：仅当 rank 为 1–500 才信
      var r0 = Math.floor(Number(mine.rank) || 0);
      return r0 >= 1 && r0 <= 500 ? r0 : 0;
    }
    var r = Math.floor(Number(mine.rank) || 0);
    return r >= 1 && r <= 500 ? r : 0;
  }

  function mineLabel(mine, scoreFallback, unit) {
    unit = unit || '';
    var score = mine && mine.score != null ? mine.score : scoreFallback;
    var scoreText = score != null ? String(score) + (unit ? unit : '') : '';
    var rank = exactRank(mine);
    if (rank > 0) {
      return scoreText ? ('我 · 第 ' + rank + ' 名 · ' + scoreText) : ('我 · 第 ' + rank + ' 名');
    }
    if (mine && mine.status === 'OVER_LIMIT') {
      return scoreText ? ('我 · 500+ · ' + scoreText) : '我 · 500+';
    }
    return scoreText ? ('我 · ' + scoreText) : '我 · 暂无成绩';
  }

  function loadState(key) {
    try {
      var raw = global.localStorage && global.localStorage.getItem(key);
      if (!raw) return { rank: 0, toastAt: 0 };
      var o = JSON.parse(raw);
      return {
        rank: Math.max(0, Math.floor(Number(o && o.rank) || 0)),
        toastAt: Math.max(0, Math.floor(Number(o && o.toastAt) || 0))
      };
    } catch (e) {
      return { rank: 0, toastAt: 0 };
    }
  }

  function saveState(key, state) {
    try {
      if (global.localStorage) {
        global.localStorage.setItem(key, JSON.stringify({
          rank: state.rank || 0,
          toastAt: state.toastAt || 0
        }));
      }
    } catch (e) {}
  }

  var toastEl = null;
  var hideTimer = 0;
  var onToast = null;

  function ensureToastEl() {
    if (toastEl && toastEl.parentNode) return toastEl;
    toastEl = global.document.getElementById('xhsRankJumpToast');
    if (!toastEl && global.document.body) {
      toastEl = global.document.createElement('div');
      toastEl.id = 'xhsRankJumpToast';
      toastEl.setAttribute('role', 'status');
      toastEl.style.cssText = [
        'position:fixed', 'left:50%', 'top:calc(12px + env(safe-area-inset-top,0px))',
        'transform:translateX(-50%) translateY(-12px)', 'z-index:80',
        'max-width:84vw', 'padding:10px 16px', 'border-radius:999px',
        'background:rgba(28,18,14,.92)', 'border:1px solid rgba(255,210,140,.35)',
        'color:#ffe9c8', 'font:700 13px/1.35 -apple-system,"PingFang SC",sans-serif',
        'opacity:0', 'visibility:hidden', 'pointer-events:none',
        'transition:opacity .22s ease,transform .22s ease,visibility .22s'
      ].join(';');
      global.document.body.appendChild(toastEl);
    }
    return toastEl;
  }

  function showToast(rank) {
    if (typeof onToast === 'function') {
      onToast(rank);
      return;
    }
    var el = ensureToastEl();
    if (!el) return;
    el.textContent = '当前第 ' + rank + ' 名';
    el.style.visibility = 'visible';
    el.style.opacity = '1';
    el.style.transform = 'translateX(-50%) translateY(0)';
    if (hideTimer) clearTimeout(hideTimer);
    hideTimer = setTimeout(function () {
      el.style.opacity = '0';
      el.style.transform = 'translateX(-50%) translateY(-12px)';
      setTimeout(function () { el.style.visibility = 'hidden'; }, 220);
    }, 2200);
  }

  /**
   * @param {object} opts
   * @param {object} [opts.mine] getMyRank 结果
   * @param {number} [opts.rank] 已算好的精确名次（优先）
   * @param {string} [opts.storageKey] 持久化 key
   * @returns {{ jumped: boolean, rank: number }}
   */
  function note(opts) {
    opts = opts || {};
    var key = opts.storageKey || DEFAULT_KEY;
    var rank = opts.rank != null ? Math.floor(Number(opts.rank) || 0) : exactRank(opts.mine);
    var state = loadState(key);
    if (rank <= 0) {
      return { jumped: false, rank: 0 };
    }
    if (state.rank <= 0) {
      state.rank = rank;
      saveState(key, state);
      return { jumped: false, rank: rank };
    }
    var delta = state.rank - rank;
    var jumped = false;
    var now = Date.now();
    if (rank <= LIST_SIZE && delta > 1 && now - state.toastAt >= MIN_MS) {
      state.toastAt = now;
      showToast(rank);
      jumped = true;
    }
    state.rank = rank;
    saveState(key, state);
    return { jumped: jumped, rank: rank };
  }

  function mountToast(opts) {
    opts = opts || {};
    if (typeof opts.onToast === 'function') onToast = opts.onToast;
    ensureToastEl();
  }

  global.XhsRankJump = {
    LIST_SIZE: LIST_SIZE,
    MIN_MS: MIN_MS,
    exactRank: exactRank,
    mineLabel: mineLabel,
    note: note,
    mountToast: mountToast
  };
})(typeof window !== 'undefined' ? window : this);
