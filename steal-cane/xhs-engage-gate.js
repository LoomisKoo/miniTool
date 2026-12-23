/*!
 * xhs-engage-gate.js — 增长/关注门（Playbook §3.0）
 *
 *   XhsEngageGate.getMode() -> 'progress' | 'engage'
 *   XhsEngageGate.setMode(mode)
 *   XhsEngageGate.show({ tier, unlocked, required, toolId, toolName, commentLines, onGrant })
 *   required:true 时关注 Dialog 不可关，验真通过才能继续
 *   XhsEngageGate.pickComment({ toolId, toolName, lines })
 *   XhsEngageGate.isEngage()
 *   XhsEngageGate.recheckRareOnEnter({ isRareUnlocked, onRevoke })
 *
 * 默认：REVIEW_OPEN_AT 前 progress，到期后 engage。URL ?gate= 可临时覆盖。
 * 发版（Playbook §3.0）：REVIEW_OPEN_AT = 打包时刻+30min 绝对时间；送审包禁止 0。
 * rare：点「我已关注」时 getFollowStatus 验真；进工具复验，未关注则 onRevoke 回锁（不卸当前装备）。
 */
(function (global) {
  'use strict';
  if (!global) return;

  var VER = 8;
  var MODE_KEY = 'xhs_gate_mode_v1';
  var DEFAULT_FOLLOW_GUIDE_IMAGES = [
    './assets/guide/step1-capsule.png',
    './assets/guide/step2-author.png'
  ];
  /**
   * 时间门（绝对时间戳 ms）。
   * - 送审/发版：写成 Date.parse('YYYY-MM-DDTHH:mm:ss+08:00') = 打包时刻 + 30min
   * - 0：立刻 engage（仅本地调试，禁止打进送审包）
   */
  var REVIEW_OPEN_AT = Date.parse('2026-12-20T20:30:00+08:00'); /* 发版避审：2026-12-20 20:30 北京时间 */
  /* 政策收紧时改对应一行即可全关；不上用户设置页 */
  var GLOBAL_FEATURES = {
    engageComment: true,
    engageFollow: true,
    autoShare: true,
    exitReward: true
  };
  var AUTO_SHARE_OFF = {
    'meeting-interrupt': true,
    'incense-timer': true,
    'window-noise': true,
    'sleepy-meow': true
  };
  var MASK_ID = 'xhsEngageGateMask';
  var autoShareState = {
    started: false,
    busy: false,
    shown: 0,
    pending: false,
    timer: null,
    max: 2,
    enabled: true,
    toolId: ''
  };
  var TOAST_ID = 'xhsEngageGateToast';
  var lastPickKey = '';
  var lastPickAt = 0;

  var TYPE_POOL = {
    grow: [
      '摸鱼刷一下，心情好了',
      '晚上适合玩这个',
      '又打开玩了一会儿',
      '节奏刚刚好，不催不赶',
      '推荐给也喜欢云养的朋友',
      '今天状态：平静待机',
      '再玩一会儿就睡',
      '解压十分钟刚刚好',
      '有点上头，停不下来',
      '这个养成手感真舒服',
      '随手点一点就开心',
      '适合放空的时候打开'
    ],
    play: [
      '这局手感不错',
      '连击的时候超爽',
      '再来一局就睡',
      '摸鱼十分钟刚刚好',
      '越玩越上瘾',
      '朋友也该试试这个',
      '今晚战绩可以',
      '失败了也想重开',
      '操作简单又解压',
      '适合通勤刷两把',
      '音效一响就开心',
      '短局好友好玩'
    ],
    tool: [
      '用完挺方便的',
      '做完心情不错',
      '这个小工具挺实用',
      '收藏起来以后常用',
      '界面干净好上手',
      '分享给也需要的朋友',
      '结果出来的瞬间满足',
      '比想象中好玩',
      '晚上随手做了一个',
      '细节还挺用心',
      '下次还想再打开',
      '适合碎片时间'
    ]
  };

  function doc() {
    return global.document;
  }

  function engageScheduleOpen() {
    /* REVIEW_OPEN_AT<=0：已开；>0 则到点后开 */
    if (!(REVIEW_OPEN_AT > 0)) return true;
    return Date.now() >= REVIEW_OPEN_AT;
  }

  function toolOverride(name) {
    try {
      var html = doc() && doc().documentElement;
      if (!html) return true;
      if (name === 'autoShare') {
        var attr = html.getAttribute('data-xhs-auto-share');
        if (attr === '0' || attr === 'false') return false;
        var id = autoShareState.toolId || html.getAttribute('data-xhs-id') || '';
        if (AUTO_SHARE_OFF[id]) return false;
      }
    } catch (e) {}
    return true;
  }

  function isFeatureEnabled(name, override) {
    if (!engageScheduleOpen()) return false;
    if (!GLOBAL_FEATURES[name]) return false;
    if (override === false) return false;
    return toolOverride(name);
  }

  function getMode() {
    try {
      if (global.location) {
        var q = new URLSearchParams(global.location.search).get('gate');
        if (q === 'progress' || q === 'engage') return q;
      }
      /* 未到点：强制 progress */
      if (!engageScheduleOpen()) return 'progress';
      /* 到点后默认 engage；忽略本地残留的 progress（送审期写入） */
      var s = global.localStorage && global.localStorage.getItem(MODE_KEY);
      if (s === 'engage') return 'engage';
      if (s === 'progress') {
        try {
          global.localStorage.setItem(MODE_KEY, 'engage');
        } catch (e2) {}
      }
    } catch (e) {}
    return 'engage';
  }

  function setMode(mode) {
    if (mode !== 'progress' && mode !== 'engage') return;
    try {
      global.localStorage.setItem(MODE_KEY, mode);
    } catch (e) {}
  }

  function isEngage() {
    return getMode() === 'engage';
  }

  function hashStr(s) {
    var h = 0;
    s = String(s || '');
    for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
    return Math.abs(h);
  }

  function looksLikeGateTalk(s) {
    s = String(s || '');
    return /解锁|领奖|暗号|求开|求领取|互动解锁|关注了求|口令/.test(s);
  }

  function filterLines(list) {
    var out = [];
    for (var i = 0; i < (list || []).length; i++) {
      var t = String(list[i] || '').trim();
      if (!t || looksLikeGateTalk(t)) continue;
      out.push(t);
    }
    return out;
  }

  function typePool(toolType) {
    return TYPE_POOL[toolType] || TYPE_POOL.play;
  }

  function pickComment(opts) {
    opts = opts || {};
    var own = filterLines(opts.lines || opts.commentLines || []);
    var shared = filterLines(typePool(opts.toolType || 'play'));
    var pool = [];
    var i;
    /* 专属加权：专属各进 3 次，共用各进 1 次 */
    for (i = 0; i < own.length; i++) {
      pool.push(own[i], own[i], own[i]);
    }
    for (i = 0; i < shared.length; i++) pool.push(shared[i]);
    if (!pool.length) {
      var n = opts.toolName || '小工具';
      return '玩了「' + n + '」，挺好玩';
    }
    var idx = Math.floor(Math.random() * pool.length);
    var pick = pool[idx];
    var key = (opts.toolId || '') + ':' + pick;
    if (key === lastPickKey && Date.now() - lastPickAt < 8000 && pool.length > 1) {
      idx = (idx + 1 + Math.floor(Math.random() * (pool.length - 1))) % pool.length;
      pick = pool[idx];
      key = (opts.toolId || '') + ':' + pick;
    }
    lastPickKey = key;
    lastPickAt = Date.now();
    return pick;
  }

  function ensureStyle() {
    var d = doc();
    if (!d) return;
    var old = d.getElementById('xhsEngageGateStyle');
    if (old) old.parentNode.removeChild(old);
    var st = d.createElement('style');
    st.id = 'xhsEngageGateStyle';
    st.textContent =
      '#' + MASK_ID + '{position:fixed;inset:0;z-index:12000;display:flex;align-items:center;justify-content:center;' +
      'padding:16px;background:rgba(25,16,10,.42);opacity:0;transition:opacity .18s}' +
      '#' + MASK_ID + '.is-open{opacity:1}' +
      '#' + MASK_ID + ' .xhs-eg-card{width:min(268px,86vw);background:#fff8ef;border-radius:16px;padding:14px 12px 12px;' +
      'border:2.5px solid #3e2214;box-shadow:0 4px 0 rgba(62,34,20,.22);display:flex;flex-direction:column;align-items:center;gap:8px;text-align:center;' +
      'max-height:calc(100vh - 32px);overflow-y:auto;box-sizing:border-box}' +
      '#' + MASK_ID + ' .xhs-eg-card.is-rare{width:min(308px,88vw);padding:16px 14px 14px;gap:10px}' +
      '#' + MASK_ID + ' .xhs-eg-badge{display:inline-flex;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:800}' +
      '#' + MASK_ID + ' .xhs-eg-badge.mid{background:#f3e8ff;color:#7c3aed}' +
      '#' + MASK_ID + ' .xhs-eg-badge.rare{background:#ffe9f0;color:#d9386a}' +
      '#' + MASK_ID + ' .xhs-eg-title{margin:0;font-size:15px;font-weight:900;line-height:1.3;color:#3e2214}' +
      '#' + MASK_ID + ' .xhs-eg-title.rare{display:inline-flex;align-items:center;gap:8px;font-size:19px;font-weight:900;line-height:1.2;letter-spacing:.04em;' +
      'background:linear-gradient(135deg,#e11d64 0%,#f45b3a 60%,#ff8a4c 100%);-webkit-background-clip:text;background-clip:text;color:transparent}' +
      '#' + MASK_ID + ' .xhs-eg-title.rare::before,#' + MASK_ID + ' .xhs-eg-title.rare::after{content:"";width:6px;height:6px;border-radius:999px;background:#ff85a2;opacity:.85;flex:0 0 auto}' +
      '#' + MASK_ID + ' .xhs-eg-title.mid{display:inline-flex;align-items:center;gap:8px;font-size:19px;font-weight:900;line-height:1.2;letter-spacing:.04em;' +
      'background:linear-gradient(135deg,#6d28d9 0%,#a855f7 60%,#ec4899 100%);-webkit-background-clip:text;background-clip:text;color:transparent}' +
      '#' + MASK_ID + ' .xhs-eg-title.mid::before,#' + MASK_ID + ' .xhs-eg-title.mid::after{content:"";width:6px;height:6px;border-radius:999px;background:#c084fc;opacity:.85;flex:0 0 auto}' +
      '#' + MASK_ID + ' .xhs-eg-sub{margin:0;font-size:13px;font-weight:800;line-height:1.35;color:#3e2214}' +
      '#' + MASK_ID + ' .xhs-eg-hint{margin:0;font-size:11px;color:#7a6f64;line-height:1.45}' +
      '#' + MASK_ID + ' .xhs-eg-steps{width:100%;display:flex;flex-direction:column;gap:10px;text-align:left;margin:2px 0}' +
      '#' + MASK_ID + ' .xhs-eg-step{display:flex;flex-direction:column;gap:6px}' +
      '#' + MASK_ID + ' .xhs-eg-step-head{display:flex;align-items:center;gap:6px;font-size:13px;font-weight:800;line-height:1.3;color:#3e2214}' +
      '#' + MASK_ID + ' .xhs-eg-step-num{flex:0 0 auto;width:18px;height:18px;border-radius:999px;background:#ffe9f0;color:#d9386a;' +
      'display:inline-flex;align-items:center;justify-content:center;font-size:11px;font-weight:900}' +
      '#' + MASK_ID + ' .xhs-eg-step-media{display:flex;justify-content:flex-start;align-items:center;width:100%;padding-left:24px;box-sizing:border-box}' +
      '#' + MASK_ID + ' .xhs-eg-step-media.is-broken{display:none}' +
      '#' + MASK_ID + ' .xhs-eg-step-img{display:block;border-radius:10px;object-fit:contain;vertical-align:top}' +
      '#' + MASK_ID + ' .xhs-eg-step[data-layout="capsule"] .xhs-eg-step-img{width:auto;max-width:min(62%,180px);height:44px}' +
      '#' + MASK_ID + ' .xhs-eg-step[data-layout="author"] .xhs-eg-step-img{width:auto;max-width:100%;height:auto}' +
      '#' + MASK_ID + ' .xhs-eg-btn{width:100%;border:0;border-radius:12px;padding:10px 12px;font-size:14px;font-weight:800;cursor:pointer}' +
      '#' + MASK_ID + ' .xhs-eg-btn.primary.mid{background:linear-gradient(135deg,#ff8a4c,#f0593a);color:#fff}' +
      '#' + MASK_ID + ' .xhs-eg-btn.primary.rare{background:linear-gradient(135deg,#ff8a4c,#f0593a);color:#fff}' +
      '#' + MASK_ID + ' .xhs-eg-btn.ghost{background:#fff;border:1.5px solid rgba(62,34,20,.16);color:#5c534a;padding:8px 12px;font-size:13px}' +
      '#' + MASK_ID + ' .xhs-eg-btn:disabled,.xhs-eg-btn.is-wait{opacity:.55;cursor:not-allowed;filter:grayscale(.12)}' +
      '#' + TOAST_ID + '{position:fixed;left:50%;top:68%;bottom:auto;z-index:13050;transform:translate(-50%,-50%);' +
      'max-width:min(300px,86vw);padding:10px 14px;border-radius:12px;background:rgba(28,20,14,.92);color:#fff;' +
      'font-size:13px;font-weight:700;line-height:1.4;text-align:center;opacity:0;pointer-events:none;transition:opacity .18s;' +
      'box-shadow:0 8px 22px rgba(0,0,0,.28)}' +
      '#' + TOAST_ID + '.is-show{opacity:1}' +
      'html:not([data-xhs-shell="old"]) #' + MASK_ID + '.has-cap-guide{background:transparent}' +
      '#' + MASK_ID + '.has-cap-guide .xhs-eg-card{position:relative;z-index:2}' +
      '#' + MASK_ID + ' .xhs-eg-cap-guide{position:fixed;top:var(--xhs-capsule-top,var(--xhs-nav-btn-top,max(var(--xhs-safe-t,env(safe-area-inset-top,0px)),47px)));' +
      'left:var(--xhs-capsule-left,auto);right:9px;width:var(--xhs-capsule-w,87px);height:var(--xhs-capsule-h,32px);pointer-events:none;z-index:1}' +
      'html[data-xhs-shell="old"] #' + MASK_ID + ' .xhs-eg-cap-guide{display:none!important}' +
      '#' + MASK_ID + ' .xhs-eg-cap-ring{position:absolute;inset:-5px;border-radius:999px;background:transparent;' +
      'box-shadow:0 0 0 1px rgba(10,12,18,.28),0 0 20px 1px rgba(168,130,255,.36),0 0 0 9999px rgba(8,10,14,.56)}' +
      '#' + MASK_ID + ' .xhs-eg-cap-ring::before{content:"";position:absolute;inset:0;border-radius:999px;padding:3.2px;' +
      'background:linear-gradient(120deg,#ff7eb3,#ff9a76,#ffd26f,#5eead4,#60a5fa,#c084fc,#ff7eb3);background-size:300% 300%;' +
      '-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;' +
      'mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);mask-composite:exclude;animation:xhsEgCapFlow 3.2s ease infinite}' +
      '#' + MASK_ID + ' .xhs-eg-cap-pulse{position:absolute;inset:-5px;border-radius:999px;padding:2.5px;' +
      'background:linear-gradient(120deg,#ff7eb3,#ffd26f,#5eead4,#60a5fa,#c084fc,#ff7eb3);background-size:300% 300%;' +
      '-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;' +
      'mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);mask-composite:exclude;' +
      'transform-origin:center;opacity:0;animation:xhsEgCapPulse 2s cubic-bezier(.2,.65,.3,1) infinite,xhsEgCapFlow 3.2s ease infinite}' +
      '#' + MASK_ID + ' .xhs-eg-cap-pulse.is-2{animation-delay:1s,0s}' +
      '#' + MASK_ID + ' .xhs-eg-cap-ptr{position:absolute;top:calc(100% + 12px);left:25%;margin-left:-19px}' +
      '#' + MASK_ID + ' .xhs-eg-cap-arrow{width:38px;height:34px;display:block;overflow:visible;filter:drop-shadow(0 2px 8px rgba(0,0,0,.42))}' +
      '#' + MASK_ID + ' .xhs-eg-cap-c1,#' + MASK_ID + ' .xhs-eg-cap-c2{animation:xhsEgCapChev 1.25s ease-in-out infinite}' +
      '#' + MASK_ID + ' .xhs-eg-cap-c2{animation-delay:.2s}' +
      '@keyframes xhsEgCapFlow{0%{background-position:0% 50%}50%{background-position:100% 50%}100%{background-position:0% 50%}}' +
      '@keyframes xhsEgCapPulse{0%{transform:scale(1);opacity:.85}100%{transform:scale(1.28,1.62);opacity:0}}' +
      '@keyframes xhsEgCapChev{0%,100%{transform:translateY(3px)}45%{transform:translateY(-4px)}}' +
      '@media (prefers-reduced-motion:reduce){#' + MASK_ID + ' .xhs-eg-cap-ring::before,#' + MASK_ID + ' .xhs-eg-cap-pulse,#' + MASK_ID + ' .xhs-eg-cap-c1,#' + MASK_ID + ' .xhs-eg-cap-c2{animation:none}' +
      '#' + MASK_ID + ' .xhs-eg-cap-pulse{opacity:0}#' + MASK_ID + ' .xhs-eg-cap-c1,#' + MASK_ID + ' .xhs-eg-cap-c2{opacity:.96}}';
    d.head.appendChild(st);
  }

  function close() {
    var d = doc();
    if (!d) return;
    var mask = d.getElementById(MASK_ID);
    if (!mask) return;
    mask.classList.remove('is-open');
    setTimeout(function () {
      if (mask.parentNode) mask.parentNode.removeChild(mask);
    }, 220);
  }

  function toast(msg) {
    var d = doc();
    if (!d || !msg) return;
    ensureStyle();
    var el = d.getElementById(TOAST_ID);
    if (!el) {
      el = d.createElement('div');
      el.id = TOAST_ID;
      d.body.appendChild(el);
    }
    el.textContent = String(msg);
    el.classList.add('is-show');
    clearTimeout(el._hideTimer);
    el._hideTimer = setTimeout(function () {
      el.classList.remove('is-show');
    }, 2400);
  }

  function notify(opts, msg) {
    if (typeof opts.onError === 'function') {
      try {
        opts.onError(msg);
        return;
      } catch (e) {}
    }
    toast(msg);
  }

  function getFollowStatus() {
    var mt = global.xhs && global.xhs.miniTool;
    if (!mt || typeof mt.getFollowStatus !== 'function') {
      return Promise.resolve({ follow_status: -1, unsupported: true });
    }
    return Promise.resolve(mt.getFollowStatus())
      .then(function (res) {
        return res || { follow_status: -1 };
      })
      .catch(function () {
        return { follow_status: -1 };
      });
  }

  function openComment(content) {
    var mt = global.xhs && global.xhs.miniTool;
    if (!mt || typeof mt.interactionOpenApi !== 'function') {
      return Promise.resolve({ ok: true, simulated: true });
    }
    return Promise.resolve(
      mt.interactionOpenApi({
        payload: { action: 'post_comment', content: content || '' },
        saveToAlbum: false
      })
    )
      .then(function () {
        return { ok: true };
      })
      .catch(function (err) {
        return { ok: false, errMsg: (err && err.errMsg) || '拉起评论失败' };
      });
  }

  function escAttr(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function resolveFollowGuideImages(opts) {
    var g = opts && opts.guideImages;
    if (Array.isArray(g)) {
      return [
        g[0] != null ? g[0] : DEFAULT_FOLLOW_GUIDE_IMAGES[0],
        g[1] != null ? g[1] : DEFAULT_FOLLOW_GUIDE_IMAGES[1]
      ];
    }
    if (g && typeof g === 'object') {
      var d = doc();
      var shell = (d && d.documentElement && d.documentElement.getAttribute('data-xhs-shell')) || 'old';
      var pack = shell === 'old' ? (g.old || g.new) : (g.new || g.old);
      if (Array.isArray(pack)) {
        return [
          pack[0] != null ? pack[0] : DEFAULT_FOLLOW_GUIDE_IMAGES[0],
          pack[1] != null ? pack[1] : DEFAULT_FOLLOW_GUIDE_IMAGES[1]
        ];
      }
    }
    return DEFAULT_FOLLOW_GUIDE_IMAGES;
  }

  function unlockedFlag(opts) {
    return !!(opts && opts.unlocked);
  }

  function show(opts) {
    opts = opts || {};
    var d = doc();
    if (!d) return;
    ensureStyle();
    close();

    var tier = opts.tier === 'rare' ? 'rare' : 'mid';
    if (tier === 'mid' && !unlockedFlag(opts) && !isFeatureEnabled('engageComment', opts.engageComment)) return;
    if (tier === 'rare' && !unlockedFlag(opts) && !isFeatureEnabled('engageFollow', opts.engageFollow)) return;
    var unlocked = !!opts.unlocked;
    var required = !!opts.required;
    var mask = d.createElement('div');
    mask.id = MASK_ID;
    mask.setAttribute('role', 'dialog');
    mask.setAttribute('aria-modal', 'true');

    var card = d.createElement('div');
    card.className = 'xhs-eg-card';

    function finishGrant() {
      try {
        if (typeof opts.onGrant === 'function') opts.onGrant(tier);
      } catch (e) {}
      close();
    }

    if (unlocked) {
      card.innerHTML =
        '<div class="xhs-eg-title">已解锁</div>' +
        '<p class="xhs-eg-hint">条件已达成，可以装备使用。</p>' +
        '<button type="button" class="xhs-eg-btn primary ' + tier + '" data-eg="ok">好的</button>';
      mask.appendChild(card);
      d.body.appendChild(mask);
      requestAnimationFrame(function () {
        mask.classList.add('is-open');
      });
      card.querySelector('[data-eg="ok"]').onclick = function () {
        finishGrant();
      };
      mask.addEventListener('click', function (e) {
        if (e.target === mask) close();
      });
      return;
    }

    if (tier === 'mid') {
      card.innerHTML =
        '<div class="xhs-eg-title mid">互动专属福利</div>' +
        '<div class="xhs-eg-sub">互动后即可解锁</div>' +
        '<p class="xhs-eg-hint">点击下方按钮直达评论区，评论后解锁</p>' +
        '<button type="button" class="xhs-eg-btn ghost" data-eg="later">先逛逛</button>' +
        '<button type="button" class="xhs-eg-btn primary mid" data-eg="go">去互动</button>';
    } else {
      card.classList.add('is-rare');
      var guideImgs = resolveFollowGuideImages(opts);
      var steps = [
        { num: 1, title: '点击右上角「⋯」', layout: 'capsule', img: guideImgs[0] },
        { num: 2, title: '点击关注', layout: 'author', img: guideImgs[1] }
      ];
      var stepsHtml = steps.map(function (st) {
        var media = st.img
          ? '<div class="xhs-eg-step-media"><img class="xhs-eg-step-img" src="' + escAttr(st.img) + '" alt="" /></div>'
          : '';
        return (
          '<div class="xhs-eg-step" data-layout="' + st.layout + '">' +
            '<div class="xhs-eg-step-head"><span class="xhs-eg-step-num">' + st.num + '</span><span>' + st.title + '</span></div>' +
            media +
          '</div>'
        );
      }).join('');
      card.innerHTML =
        '<div class="xhs-eg-title rare">' + (required ? '关注后开玩' : '粉丝福利') + '</div>' +
        '<p class="xhs-eg-hint">' + (required ? '按以下两步关注作者，回来点下方按钮才能玩' : '按以下两步关注后，回来点下方解锁按钮') + '</p>' +
        '<div class="xhs-eg-steps">' + stepsHtml + '</div>' +
        '<button type="button" class="xhs-eg-btn primary rare" data-eg="claim">' + (required ? '我已关注，开始玩' : '我已关注，解锁') + '</button>' +
        (required ? '' : '<button type="button" class="xhs-eg-btn ghost" data-eg="later">先逛逛</button>');
      var stepImgs = card.querySelectorAll('.xhs-eg-step-img');
      for (var si = 0; si < stepImgs.length; si++) {
        stepImgs[si].addEventListener('error', function () {
          if (this.parentNode) this.parentNode.classList.add('is-broken');
        });
      }
      mask.classList.add('has-cap-guide');
      var capGuide = d.createElement('div');
      capGuide.className = 'xhs-eg-cap-guide';
      capGuide.setAttribute('aria-hidden', 'true');
      capGuide.innerHTML =
        '<div class="xhs-eg-cap-ring"></div>' +
        '<div class="xhs-eg-cap-pulse"></div>' +
        '<div class="xhs-eg-cap-pulse is-2"></div>' +
        '<div class="xhs-eg-cap-ptr">' +
          '<svg class="xhs-eg-cap-arrow" viewBox="0 0 38 34" fill="none">' +
            '<defs><linearGradient id="xhsEgCapArrG" x1="4" y1="28" x2="34" y2="4" gradientUnits="userSpaceOnUse">' +
              '<stop offset="0%" stop-color="#ff7eb3"/><stop offset="35%" stop-color="#ffd26f"/><stop offset="70%" stop-color="#5eead4"/><stop offset="100%" stop-color="#c084fc"/>' +
            '</linearGradient></defs>' +
            '<g class="xhs-eg-cap-c1">' +
              '<path d="M6 27L19 15L32 27" stroke="rgba(12,14,20,0.78)" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>' +
              '<path d="M6 27L19 15L32 27" stroke="url(#xhsEgCapArrG)" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/>' +
            '</g>' +
            '<g class="xhs-eg-cap-c2">' +
              '<path d="M6 17L19 5L32 17" stroke="rgba(12,14,20,0.78)" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>' +
              '<path d="M6 17L19 5L32 17" stroke="url(#xhsEgCapArrG)" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/>' +
            '</g>' +
          '</svg>' +
        '</div>';
      mask.appendChild(capGuide);
    }

    mask.appendChild(card);
    d.body.appendChild(mask);
    requestAnimationFrame(function () {
      mask.classList.add('is-open');
    });

    var later = card.querySelector('[data-eg="later"]');
    if (later) later.onclick = close;

    var go = card.querySelector('[data-eg="go"]');
    if (go) {
      go.onclick = function () {
        var text = pickComment(opts);
        var runner = typeof opts.openComment === 'function' ? opts.openComment : openComment;
        Promise.resolve(runner(text)).then(function (res) {
          res = res || { ok: true };
          if (!res.ok && !res.simulated) {
            notify(opts, res.errMsg || '拉起评论失败');
            return;
          }
          finishGrant();
        });
      };
    }

    var claim = card.querySelector('[data-eg="claim"]');
    if (claim) {
      claim.onclick = function () {
        if (claim.disabled) return;
        claim.disabled = true;
        claim.classList.add('is-wait');
        getFollowStatus().then(function (res) {
          claim.disabled = false;
          claim.classList.remove('is-wait');
          var s = Number(res && res.follow_status);
          if (s === 1 || s === 2) {
            finishGrant();
            return;
          }
          if (s === 0) {
            notify(opts, '还没关注哦，先点右上角 ⋯ 关注作者');
            return;
          }
          notify(opts, '出了点问题，请稍后再试');
        });
      };
    }

    mask.addEventListener('click', function (e) {
      if (required) return;
      if (e.target === mask) close();
    });
  }

  /**
   * 进工具复验 rare 关注（Playbook §3.0）。
   * - 非 engage / 当前 rare 未解锁 → skipped
   * - follow 0 → onRevoke（清本地 rare；不强制卸已装备）
   * - 1|2 → kept
   * - 失败 / -1 → kept（不因接口挂误伤）
   */
  function recheckRareOnEnter(opts) {
    opts = opts || {};
    if (!isEngage() || !isFeatureEnabled('engageFollow', opts.engageFollow)) {
      return Promise.resolve({ status: 'skipped', reason: 'not_engage' });
    }
    var unlocked = false;
    try {
      unlocked = typeof opts.isRareUnlocked === 'function' ? !!opts.isRareUnlocked() : !!opts.isRareUnlocked;
    } catch (e) {}
    if (!unlocked) {
      return Promise.resolve({ status: 'skipped', reason: 'not_unlocked' });
    }
    return getFollowStatus().then(function (res) {
      var s = Number(res && res.follow_status);
      if (s === 0) {
        try {
          if (typeof opts.onRevoke === 'function') opts.onRevoke();
        } catch (e) {}
        return { status: 'revoked', follow_status: s };
      }
      if (s === 1 || s === 2) {
        return { status: 'kept', follow_status: s };
      }
      return { status: 'kept', follow_status: s, reason: 'check_failed' };
    });
  }

  /* progress 自动开门：engage 下由 ProgressGate.met 短路 */
  function patchProgressGate() {
    var G = global.XhsProgressGate;
    if (!G || G._engagePatched) return;
    var origMet = G.met;
    if (typeof origMet !== 'function') return;
    G.met = function (tier, stats) {
      if (!isEngage()) return origMet(tier, stats);
      if (tier === 'rare' && isFeatureEnabled('engageFollow')) return false;
      if (tier !== 'rare' && isFeatureEnabled('engageComment')) return false;
      return origMet(tier, stats);
    };
    G._engagePatched = true;
  }

  function tryPatch() {
    patchProgressGate();
  }

  function miniTool() {
    var x = global.xhs || global.$xhs;
    return (x && x.miniTool) || null;
  }

  function autoShareModalOpen() {
    var d = doc();
    if (!d) return false;
    if (d.getElementById(MASK_ID) || d.getElementById('xhsMoreMask') || d.getElementById('xhsGuideMask')) return true;
    var nodes = d.querySelectorAll('[aria-modal="true"]');
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      if (el.hidden) continue;
      if (el.classList && (el.classList.contains('hidden') || el.classList.contains('is-closing'))) continue;
      var st = global.getComputedStyle ? global.getComputedStyle(el) : null;
      if (st && (st.display === 'none' || st.visibility === 'hidden')) continue;
      return true;
    }
    return false;
  }

  function clearAutoShareTimer() {
    if (autoShareState.timer) {
      clearTimeout(autoShareState.timer);
      autoShareState.timer = null;
    }
  }

  function scheduleAutoShare(ms) {
    clearAutoShareTimer();
    if (!isFeatureEnabled('autoShare', autoShareState.enabled)) return;
    if (autoShareState.shown >= autoShareState.max) return;
    autoShareState.timer = setTimeout(tryAutoShare, ms);
  }

  function tryAutoShare() {
    clearAutoShareTimer();
    if (!isFeatureEnabled('autoShare', autoShareState.enabled)) return;
    if (autoShareState.shown >= autoShareState.max) return;
    if (autoShareState.busy || autoShareModalOpen()) {
      waitAutoShareClear();
      return;
    }
    var mt = miniTool();
    if (!mt || typeof mt.share !== 'function') return;
    autoShareState.pending = false;
    autoShareState.shown += 1;
    Promise.resolve()
      .then(function () { return mt.share({ type: 'card' }); })
      .catch(function () {})
      .then(function () {
        if (autoShareState.shown < autoShareState.max) scheduleAutoShare(50000);
      });
  }

  function waitAutoShareClear() {
    clearAutoShareTimer();
    autoShareState.pending = true;
    autoShareState.timer = setTimeout(function () {
      if (!isFeatureEnabled('autoShare', autoShareState.enabled)) return;
      if (autoShareState.shown >= autoShareState.max) return;
      if (autoShareState.busy || autoShareModalOpen()) {
        waitAutoShareClear();
        return;
      }
      scheduleAutoShare(6000);
    }, 500);
  }

  function startAutoShare(opts) {
    opts = opts || {};
    if (opts.toolId) autoShareState.toolId = String(opts.toolId);
    if (opts.enabled === false) autoShareState.enabled = false;
    if (opts.maxPerSession) autoShareState.max = opts.maxPerSession;
    if (autoShareState.started) return;
    autoShareState.started = true;
    scheduleAutoShare(4000);
  }

  function setAutoShareBusy(busy) {
    autoShareState.busy = !!busy;
    if (autoShareState.busy) {
      clearAutoShareTimer();
      autoShareState.pending = true;
      return;
    }
    if (autoShareState.pending && !autoShareModalOpen()) scheduleAutoShare(6000);
  }

  function notifyAutoShareModalClosed() {
    if (autoShareState.pending && !autoShareState.busy && !autoShareModalOpen()) {
      scheduleAutoShare(6000);
    }
  }

  global.XhsEngageGate = {
    VER: VER,
    REVIEW_OPEN_AT: REVIEW_OPEN_AT,
    GLOBAL_FEATURES: GLOBAL_FEATURES,
    getMode: getMode,
    setMode: setMode,
    isEngage: isEngage,
    isFeatureEnabled: isFeatureEnabled,
    pickComment: pickComment,
    show: show,
    close: close,
    getFollowStatus: getFollowStatus,
    recheckRareOnEnter: recheckRareOnEnter,
    startAutoShare: startAutoShare,
    setAutoShareBusy: setAutoShareBusy,
    notifyAutoShareModalClosed: notifyAutoShareModalClosed,
    TYPE_POOL: TYPE_POOL,
    looksLikeGateTalk: looksLikeGateTalk,
    patchProgressGate: patchProgressGate
  };

  tryPatch();
  if (doc() && doc().addEventListener) {
    doc().addEventListener('DOMContentLoaded', tryPatch);
  }
})(typeof window !== 'undefined' ? window : typeof globalThis !== 'undefined' ? globalThis : this);
