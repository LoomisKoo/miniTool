/**
 * xhs-reward-session.js — §3.5 赞赏会话（顶栏 / Dialog 文字钮 / 退出挽留）
 *
 * 依赖：xhs.miniTool.rewardAuthor / setCloseRetentionEnabled（≥9.53.3）
 * 可选：window.XhsCap.reward；html[data-xhs-reward-l1=tool|play|grow]
 *
 * 暴露：
 *   window.xhsOpenReward()
 *   window.XhsRewardSession.{ noteOp, markDepth, markSharedOrCommented, open, sync }
 */
(function (global) {
  'use strict';
  if (!global || global.XhsRewardSession) return;

  var L1 = {
    tool: { stayMs: 25000, ops: 8 },
    play: { stayMs: 30000, ops: 10 },
    grow: { stayMs: 45000, ops: 12 }
  };

  var meta = {
    t0: Date.now(),
    ops: 0,
    deep: false,
    shareOrComment: false,
    rewarded: false,
    retentionOn: false
  };

  function l1Profile() {
    var root = document.documentElement;
    var key = (root && root.getAttribute('data-xhs-reward-l1')) || 'tool';
    return L1[key] || L1.tool;
  }

  function mt() {
    try {
      return (global.xhs && global.xhs.miniTool) || null;
    } catch (e) {
      return null;
    }
  }

  function Cap() {
    return global.XhsCap || global.LatteCap || global.PaintCap || null;
  }

  function toast(msg) {
    var text = String(msg || '');
    try {
      if (global.xhs && typeof global.xhs.showToast === 'function') {
        global.xhs.showToast({ title: text, icon: 'none' });
        return;
      }
    } catch (e) {}
    try {
      if (typeof global.showToast === 'function') {
        global.showToast(text);
        return;
      }
    } catch (e2) {}
    try {
      if (global.XhsAppBind && typeof global.XhsAppBind.toast === 'function') {
        global.XhsAppBind.toast(text);
        return;
      }
    } catch (e3) {}
    try {
      var el = document.getElementById('toast');
      if (el) {
        el.textContent = text;
        el.classList.add('show');
        global.clearTimeout(el._xhsRewardToastTimer);
        el._xhsRewardToastTimer = global.setTimeout(function () {
          el.classList.remove('show');
        }, 2400);
      }
    } catch (e4) {}
  }

  function rewardAvailable() {
    var m = mt();
    /* §3.5：顶栏赞赏入口默认展示；明确无能力时点击再 toast，避免模拟器/预览误藏 */
    if (!global.xhs || !global.xhs.miniTool) return Promise.resolve(true);
    if (!m || typeof m.rewardAuthor !== 'function') return Promise.resolve(true);
    try {
      if (typeof global.xhs.canIUse === 'function' && !global.xhs.canIUse('rewardAuthor')) {
        return Promise.resolve(true);
      }
    } catch (e) {}
    return Promise.resolve(true);
  }

  function rewardAuthor() {
    var c = Cap();
    /* Cap.reward.open 由 ensureCapHooks 挂成自身时禁止再进，否则会死循环 */
    var open = c && c.reward && c.reward.open;
    if (typeof open === 'function' && open !== rewardAuthor) {
      return Promise.resolve(open());
    }
    var m = mt();
    if (!m || typeof m.rewardAuthor !== 'function') {
      return Promise.reject({ errCode: -1, errMsg: 'rewardAuthor unavailable' });
    }
    try {
      return Promise.resolve(m.rewardAuthor());
    } catch (e) {
      return Promise.reject(e);
    }
  }

  function setCloseRetentionEnabled(enabled) {
    var c = Cap();
    var retain = c && c.reward && c.reward.retain;
    if (typeof retain === 'function' && retain !== setCloseRetentionEnabled) {
      return Promise.resolve(retain(!!enabled)).catch(function () {
        return false;
      });
    }
    var m = mt();
    if (!m || typeof m.setCloseRetentionEnabled !== 'function') return Promise.resolve(false);
    try {
      return Promise.resolve(m.setCloseRetentionEnabled({ enabled: !!enabled }));
    } catch (e) {
      return Promise.resolve(false);
    }
  }

  function isBounce() {
    var stay = Date.now() - meta.t0;
    return stay < 8000 && meta.ops < 3;
  }

  function metL1() {
    var p = l1Profile();
    var stay = Date.now() - meta.t0;
    return stay >= p.stayMs && meta.ops >= p.ops && meta.deep;
  }

  function shouldRetain() {
    if (global.XhsEngageGate && typeof global.XhsEngageGate.isFeatureEnabled === 'function') {
      if (!global.XhsEngageGate.isFeatureEnabled('exitReward')) return false;
    }
    if (meta.rewarded) return false;
    if (isBounce()) return false;
    if (meta.shareOrComment) return true;
    return metL1();
  }

  function syncRetention() {
    var next = shouldRetain();
    if (next === meta.retentionOn) return;
    meta.retentionOn = next;
    setCloseRetentionEnabled(next);
  }

  function noteOp(n) {
    meta.ops += n == null ? 1 : n;
    if (meta.ops >= 1) meta.deep = true;
    syncRetention();
  }

  function markDepth() {
    if (meta.deep) return;
    meta.deep = true;
    syncRetention();
  }

  function markSharedOrCommented() {
    meta.shareOrComment = true;
    syncRetention();
  }

  var rewardBusy = false;

  function openReward() {
    if (rewardBusy) return;
    rewardBusy = true;
    noteOp(1);
    meta.rewarded = true;
    syncRetention();
    function done() { rewardBusy = false; }
    rewardAvailable()
      .then(function (ok) {
        if (!ok) {
          toast('赞赏暂不可用');
          return null;
        }
        return rewardAuthor().then(function () {
          toast('感谢支持');
        });
      })
      .catch(function () {
        toast('赞赏暂不可用');
      })
      .then(done, done);
  }

  function ensureCapHooks() {
    var c = Cap();
    if (!c) {
      c = global.XhsCap = global.XhsCap || {};
    }
    if (typeof c.rewardAvailable !== 'function') {
      c.rewardAvailable = rewardAvailable;
    }
    if (!c.reward) {
      c.reward = {
        open: rewardAuthor,
        retain: setCloseRetentionEnabled
      };
    }
  }

  function makeRewardChip(id) {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.id = id;
    btn.className = 'xhs-share-chip';
    btn.textContent = '赞赏';
    btn.setAttribute('aria-label', '赞赏');
    btn.setAttribute('data-xhs-reward-wired', '1');
    btn.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      openReward();
    });
    return btn;
  }

  function ensureShareDialogReward() {
    var existing = document.getElementById('xhsShareReward');
    if (existing) {
      existing.hidden = false;
      if (!existing.getAttribute('data-xhs-reward-wired')) {
        existing.setAttribute('data-xhs-reward-wired', '1');
        existing.addEventListener('click', function (e) {
          e.preventDefault();
          e.stopPropagation();
          openReward();
        });
      }
      return;
    }
    var save = document.getElementById('xhsShareSave');
    var row = save && save.parentElement;
    if (!row) {
      var dialog = document.getElementById('xhsShareDialog');
      if (!dialog) return;
      row =
        dialog.querySelector('.xhs-share-sec, .xhs-share-chips, .xhs-share-actions, .xhs-app-chips') ||
        dialog.querySelector('.xhs-app-panel');
    }
    if (!row) return;
    var cancel = row.querySelector('#xhsShareCancel');
    var chip = makeRewardChip('xhsShareReward');
    if (cancel && cancel.parentElement === row) row.insertBefore(chip, cancel);
    else row.appendChild(chip);
  }

  function ensureRankShareReward() {
    var existing = document.getElementById('rankShareReward');
    if (existing) {
      if (!existing.getAttribute('data-xhs-reward-wired')) {
        existing.setAttribute('data-xhs-reward-wired', '1');
        existing.addEventListener('click', function (e) {
          e.preventDefault();
          e.stopPropagation();
          openReward();
        });
      }
      return;
    }
    var ov = document.getElementById('rankShareOv');
    if (!ov) return;
    var row = ov.querySelector('.rank-share-row');
    var actions = ov.querySelector('.rank-share-actions');
    var host = row || actions;
    if (!host) return;
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'rankShareReward';
    btn.className = 'rank-share-btn';
    btn.textContent = '赞赏';
    btn.setAttribute('aria-label', '赞赏');
    btn.setAttribute('data-xhs-reward-wired', '1');
    btn.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      openReward();
    });
    if (row) row.appendChild(btn);
    else host.appendChild(btn);
  }

  function isShareOrCommentTarget(el) {
    if (!el || !el.id) return false;
    var id = el.id;
    return (
      id === 'xhsShareFriend' ||
      id === 'xhsShareNote' ||
      id === 'xhsShareComment' ||
      id === 'rankShareFriend' ||
      id === 'rankShareNote' ||
      id === 'rankShareComment' ||
      id === 'shareFriend' ||
      id === 'shareNote' ||
      id === 'shareComment' ||
      /ShareFriend|ShareNote|ShareComment/i.test(id)
    );
  }

  function wireGlobal() {
    if (document.documentElement.getAttribute('data-xhs-reward-session') === '1') return;
    document.documentElement.setAttribute('data-xhs-reward-session', '1');

    ensureCapHooks();
    setCloseRetentionEnabled(false);

    document.addEventListener(
      'pointerdown',
      function (e) {
        var t = e.target;
        if (!t || !t.closest) return;
        if (t.closest('#xhsChrome, .xhs-chrome-btn, #xhsSettingsSheet, #xhsShareDialog, #rankShareOv, .xhs-more-mask')) {
          return;
        }
        noteOp(1);
      },
      { passive: true }
    );

    document.addEventListener(
      'click',
      function (e) {
        var t = e.target;
        if (!t || !t.closest) return;
        var btn = t.closest('button, a, [role="button"]');
        if (btn && isShareOrCommentTarget(btn)) {
          markSharedOrCommented();
        }
      },
      true
    );

    function refreshUi() {
      ensureShareDialogReward();
      ensureRankShareReward();
    }
    refreshUi();
    setInterval(function () {
      refreshUi();
      syncRetention();
    }, 4000);

    try {
      var mo = new MutationObserver(function () {
        ensureRankShareReward();
        ensureShareDialogReward();
      });
      mo.observe(document.documentElement, { childList: true, subtree: true });
    } catch (e) {}
  }

  global.xhsOpenReward = openReward;
  global.XhsRewardSession = {
    noteOp: noteOp,
    markDepth: markDepth,
    markSharedOrCommented: markSharedOrCommented,
    open: openReward,
    sync: syncRetention,
    available: rewardAvailable
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', wireGlobal);
  } else {
    wireGlobal();
  }
  global.addEventListener('load', function () {
    ensureCapHooks();
    ensureShareDialogReward();
    ensureRankShareReward();
    syncRetention();
  });
})(typeof window !== 'undefined' ? window : globalThis);
