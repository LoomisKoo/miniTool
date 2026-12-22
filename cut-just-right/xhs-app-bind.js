/*!
 * xhs-app-bind.js — 各工具共用：设置 Sheet / 分享 Dialog + XhsChrome.mount
 *
 * <html
 *   data-xhs-title="..." data-xhs-id="tool-id" data-xhs-howto="玩法文案"
 *   data-xhs-share-friend="btnId" data-xhs-share-note="btnId"
 *   data-xhs-share-comment="btnId" data-xhs-share-save="btnId"
 *   data-xhs-share-prep="fnName"           // 打开分享前钩子；返回 false 则取消打开
 *   data-xhs-settings-fn="fnName"          // 有则完全接管设置（不走公共 Sheet）
 *   data-xhs-sound-get="fn" data-xhs-sound-set="fn"
 *   data-xhs-music-get="fn" data-xhs-music-set="fn"
 *   data-xhs-reward-fn="xhsOpenReward"   // §3.5 赞赏；缺省 xhsOpenReward
 *   data-xhs-credit="参考声明文案">
 *
 * DOM：#xhsSettingsSheet / #xhsHowToBody / #xhsMusicRow+#xhsChkMusic / #xhsSoundRow+#xhsChkSound
 * 玩法直接写在设置 Dialog 内（#xhsHowToBody），不再二级弹层。
 * 开关也可用 button.xhs-app-switch#xhsSwMusic / #xhsSwSound（.on + aria-pressed）
 */
(function (global) {
  'use strict';
  /* 允许业务先挂 toast；仅当壳已完整挂载（有 openSettings）时才跳过 */
  if (!global) return;
  var priorBind = global.XhsAppBind;
  if (priorBind && typeof priorBind.openSettings === 'function') return;
  var priorToast = priorBind && typeof priorBind.toast === 'function' ? priorBind.toast : null;

  var CLOSE_MS = 400;

  function $(id) { return document.getElementById(id); }

  function sheetOpen(el) {
    if (!el) return;
    el.hidden = false;
    el.classList.remove('xhs-open');
    // 双 rAF：先画出关闭态，再开，进出都有过渡
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        el.classList.add('xhs-open');
      });
    });
  }

  function sheetClose(el) {
    if (!el) return;
    el.classList.remove('xhs-open');
    setTimeout(function () {
      if (!el.classList.contains('xhs-open')) el.hidden = true;
    }, CLOSE_MS);
  }

  /** 工具内常见自建弹层：点半透明根节点关闭 */
  function dismissToolModal(root) {
    if (!root) return;
    if (root.classList.contains('xhs-app-dialog') || root.classList.contains('xhs-app-sheet')) {
      sheetClose(root);
      return;
    }
    root.classList.remove('show', 'is-open', 'open', 'on');
    root.classList.add('hidden');
    root.hidden = true;
    root.setAttribute('aria-hidden', 'true');
  }

  function wireMaskDismiss() {
    if (document.documentElement.getAttribute('data-xhs-mask-dismiss') === '1') return;
    document.documentElement.setAttribute('data-xhs-mask-dismiss', '1');
    document.addEventListener('click', function (e) {
      var t = e.target;
      if (!t) return;

      // 公共壳：点蒙层或点 Dialog 根（卡片外的 padding 区）
      if (t.classList && t.classList.contains('xhs-app-mask')) {
        var shell = t.closest('.xhs-app-dialog, .xhs-app-sheet');
        if (shell) dismissToolModal(shell);
        return;
      }
      if (t.classList && (t.classList.contains('xhs-app-dialog') || t.classList.contains('xhs-app-sheet'))) {
        dismissToolModal(t);
        return;
      }

      // 各工具自建：.modal-backdrop / .modal-mask / .overlay 点在根上才关
      if (t.classList && (
        t.classList.contains('modal-backdrop') ||
        t.classList.contains('modal-mask') ||
        t.classList.contains('overlay')
      )) {
        dismissToolModal(t);
      }
    }, false);
  }

  function readConfig() {
    var root = document.documentElement;
    var ds = root.dataset || {};
    // data-xhs-title="" 表示故意不显示工具名；未写该属性才回退 document.title
    var hasTitleAttr = root.hasAttribute('data-xhs-title');
    return {
      title: hasTitleAttr ? (ds.xhsTitle || '') : (document.title || ''),
      id: ds.xhsId || '',
      howto: ds.xhsHowto || '按屏幕提示操作即可。',
      // friend=发送给朋友；note=分享成笔记；comment=评论区；save=存图
      shareFriendId: ds.xhsShareFriend || '',
      shareNoteId: ds.xhsShareNote || '',
      shareCommentId: ds.xhsShareComment || '',
      shareSaveId: ds.xhsShareSave || '',
      sharePrep: ds.xhsSharePrep || '',
      settingsFn: ds.xhsSettingsFn || '',
      soundGet: ds.xhsSoundGet || '',
      soundSet: ds.xhsSoundSet || '',
      musicGet: ds.xhsMusicGet || '',
      musicSet: ds.xhsMusicSet || '',
      rewardFn: ds.xhsRewardFn || 'xhsOpenReward',
      credit: ds.xhsCredit || ''
    };
  }

  function clickId(id) {
    if (!id) return false;
    var n = $(id);
    if (!n || n.disabled) return false;
    n.click();
    return true;
  }

  /** 玩法文案 → 设置 Dialog 内分点列表（1. / 1、 / 纯换行） */
  function fillHowToBody(text) {
    var body = $('xhsHowToBody');
    if (!body) return;
    var raw = String(text == null ? '' : text).replace(/\r/g, '').trim();
    var lines = raw.split(/\n+/).map(function (s) { return s.trim(); }).filter(Boolean);
    var steps = lines.map(function (line) {
      return line.replace(/^\d+\s*[\.．、\)）]\s*/, '').trim();
    }).filter(Boolean);

    if (steps.length >= 2) {
      body.className = 'xhs-howto-steps';
      body.innerHTML = steps.map(function () {
        return (
          '<div class="xhs-howto-step">' +
            '<span class="xhs-howto-num"></span>' +
            '<span class="xhs-howto-text"></span>' +
          '</div>'
        );
      }).join('');
      var nums = body.querySelectorAll('.xhs-howto-num');
      var nodes = body.querySelectorAll('.xhs-howto-text');
      for (var i = 0; i < nodes.length; i++) {
        nums[i].textContent = String(i + 1);
        nodes[i].textContent = steps[i];
      }
      return;
    }

    body.className = '';
    body.textContent = raw;
  }

  function callFn(name) {
    if (!name) return null;
    var fn = global[name];
    return typeof fn === 'function' ? fn : null;
  }

  /** 读取开关当前值：checkbox.checked 或 button.on / aria-pressed */
  function readSwitch(el) {
    if (!el) return false;
    if (el.tagName === 'INPUT') return !!el.checked;
    return el.classList.contains('on') || el.getAttribute('aria-pressed') === 'true';
  }

  function writeSwitch(el, on) {
    if (!el) return;
    on = !!on;
    if (el.tagName === 'INPUT') {
      el.checked = on;
      return;
    }
    el.classList.toggle('on', on);
    el.setAttribute('aria-pressed', on ? 'true' : 'false');
  }

  function findSwitch(rowId, inputId, btnId) {
    return $(inputId) || $(btnId) || (function () {
      var row = $(rowId);
      if (!row) return null;
      return row.querySelector('input[type="checkbox"], .xhs-app-switch, button.switch');
    })();
  }

  function bindToggle(rowId, inputId, btnId, getName, setName) {
    var row = $(rowId);
    var sw = findSwitch(rowId, inputId, btnId);
    var getter = callFn(getName);
    var setter = callFn(setName);
    if (!row || !sw || !getter || !setter) return null;

    row.hidden = false;
    writeSwitch(sw, !!getter());

    function apply(next) {
      writeSwitch(sw, next);
      setter(!!next);
    }

    if (sw.tagName === 'INPUT') {
      sw.addEventListener('change', function () { apply(!!sw.checked); });
    } else {
      sw.addEventListener('click', function (e) {
        e.preventDefault();
        apply(!readSwitch(sw));
      });
    }

    // label 行点文字会原生联动 checkbox；div 行补一点整行可点
    if (row.tagName !== 'LABEL') {
      row.addEventListener('click', function (e) {
        if (e.target === sw || (sw.contains && sw.contains(e.target))) return;
        if (e.target.closest && e.target.closest('input, button, a')) return;
        apply(!readSwitch(sw));
      });
    }

    return { sync: function () { writeSwitch(sw, !!getter()); } };
  }

  function syncCredit(cfg) {
    var el = $('xhsSettingsCredit');
    if (!el) return;
    var text = (cfg.credit || '').trim();
    if (!text) {
      el.hidden = true;
      el.textContent = '';
      return;
    }
    el.hidden = false;
    el.textContent = text;
  }

  function bindUi(cfg) {
    var musicCtl = null;
    var soundCtl = null;

    wireMaskDismiss();

    function closeSettings() { sheetClose($('xhsSettingsSheet')); }

    var sm = $('xhsSettingsMask');
    var sc = $('xhsSettingsClose');
    if (sm) sm.addEventListener('click', closeSettings);
    if (sc) sc.addEventListener('click', closeSettings);

    // 旧「玩法 ›」入口：玩法已内嵌设置，隐藏残留按钮
    var hb = $('xhsBtnHowTo');
    if (hb) {
      hb.hidden = true;
      hb.setAttribute('aria-hidden', 'true');
    }

    musicCtl = bindToggle('xhsMusicRow', 'xhsChkMusic', 'xhsSwMusic', cfg.musicGet, cfg.musicSet);
    soundCtl = bindToggle('xhsSoundRow', 'xhsChkSound', 'xhsSwSound', cfg.soundGet, cfg.soundSet);

    // 兼容残留二级玩法 Dialog：仅关闭，不再打开
    ['xhsHowToMask', 'xhsHowToOk', 'xhsHowToClose'].forEach(function (id) {
      var n = $(id);
      if (n) n.addEventListener('click', function () { sheetClose($('xhsHowToDialog')); });
    });

    function closeShare() { sheetClose($('xhsShareDialog')); }
    ['xhsShareMask', 'xhsShareCancel'].forEach(function (id) {
      var n = $(id);
      if (n) n.addEventListener('click', closeShare);
    });

    function bindShareBtn(btnId, targetId, emptyToast) {
      var btn = $(btnId);
      if (!btn) return;
      btn.addEventListener('click', function () {
        closeShare();
        if (!clickId(targetId) && global.XhsAppBind && typeof global.XhsAppBind.toast === 'function') {
          global.XhsAppBind.toast(emptyToast || '暂不可用');
        }
      });
    }

    // 旧壳只有 #xhsShareNote：当发送给朋友；新壳拆成 friend / note / comment / save
    if ($('xhsShareFriend')) {
      bindShareBtn('xhsShareFriend', cfg.shareFriendId || cfg.shareNoteId, '暂无可分享内容');
      bindShareBtn('xhsShareNote', cfg.shareNoteId, '暂无可分享内容');
    } else {
      bindShareBtn('xhsShareNote', cfg.shareFriendId || cfg.shareNoteId, '暂无可分享内容');
    }
    bindShareBtn('xhsShareComment', cfg.shareCommentId, '暂不可用');
    bindShareBtn('xhsShareSave', cfg.shareSaveId, '暂无可保存内容');

    /* §3.5：分享 Dialog 文字「赞赏」次按钮（不关 Dialog，不抢主 CTA） */
    var rewardChip = $('xhsShareReward');
    if (rewardChip && !rewardChip.getAttribute('data-xhs-reward-wired')) {
      rewardChip.setAttribute('data-xhs-reward-wired', '1');
      rewardChip.addEventListener('click', function () {
        var fn = callFn(cfg.rewardFn || 'xhsOpenReward');
        if (fn) {
          try { fn(); } catch (e) { /* ignore */ }
        }
      });
    }

    return {
      syncToggles: function () {
        if (musicCtl) musicCtl.sync();
        if (soundCtl) soundCtl.sync();
      }
    };
  }

  function openSettings(cfg, ui) {
    if (cfg.settingsFn && typeof global[cfg.settingsFn] === 'function') {
      global[cfg.settingsFn]();
      return;
    }
    syncCredit(cfg);
    fillHowToBody(cfg.howto);
    if (ui && ui.syncToggles) ui.syncToggles();
    sheetOpen($('xhsSettingsSheet'));
  }

  function openShare(cfg) {
    var prep = callFn(cfg.sharePrep);
    if (prep) {
      try {
        if (prep() === false) return;
      } catch (err) {
        return;
      }
    }
    var title = $('xhsShareTitle');
    if (title && !title.getAttribute('data-locked')) title.textContent = '分享';
    var lead = $('xhsShareLead');
    if (lead && !lead.getAttribute('data-locked')) {
      lead.textContent = (cfg.shareFriendId || cfg.shareNoteId || cfg.shareSaveId)
        ? '好看就发出去吧'
        : '完成玩法后即可分享';
    }
    sheetOpen($('xhsShareDialog'));
  }

  var mountedUi = null;
  var chromeApi = null;

  function mount() {
    var cfg = readConfig();
    mountedUi = bindUi(cfg);
    syncCredit(cfg);
    fillHowToBody(cfg.howto);
    if (!global.XhsChrome || !cfg.id) return;
    chromeApi = global.XhsChrome.mount({
      title: cfg.title,
      currentId: cfg.id,
      followSoft: true,
      onSettings: function () { openSettings(cfg, mountedUi); },
      onShare: function () { openShare(cfg); },
      onReward: function () {
        var fn = callFn(cfg.rewardFn || 'xhsOpenReward');
        if (fn) {
          try { fn(); } catch (e) { /* ignore */ }
        }
      },
      showReward: true,
      rewardHidden: false
    });
    /* §3.5：分享 Dialog「赞赏」文字钮必有；仅顶栏图标按能力显隐 */
    var rewardChip = document.getElementById('xhsShareReward');
    if (rewardChip) rewardChip.hidden = false;

    if (chromeApi && typeof chromeApi.setRewardVisible === 'function') {
      var Cap = global.XhsCap;
      var showChrome = function (ok) {
        chromeApi.setRewardVisible(!!ok);
      };
      if (Cap && typeof Cap.rewardAvailable === 'function') {
        try {
          Promise.resolve(Cap.rewardAvailable()).then(function (ok) {
            /* 预览无端能力时仍展示顶栏，点击再提示 */
            showChrome(ok || !Cap.hasApi || !Cap.hasApi('rewardAuthor'));
          }).catch(function () {
            showChrome(true);
          });
        } catch (e2) {
          showChrome(true);
        }
      } else {
        showChrome(true);
      }
    }
  }

  global.XhsAppBind = {
    mount: mount,
    toast: priorToast,
    fillHowTo: fillHowToBody,
    openHowTo: function (text) {
      // 兼容旧调用：玩法已内嵌，改为打开设置
      var cfg = readConfig();
      if (text != null) fillHowToBody(text);
      else fillHowToBody(cfg.howto);
      openSettings(cfg, mountedUi);
    },
    openSettings: function () {
      openSettings(readConfig(), mountedUi);
    },
    openShare: function () {
      openShare(readConfig());
    },
    openMore: function () {
      if (chromeApi && typeof chromeApi.openMore === 'function') chromeApi.openMore();
    }
  };

  global.addEventListener('load', mount);
})(typeof window !== 'undefined' ? window : globalThis);
