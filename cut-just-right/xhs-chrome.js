/*!
 * xhs-chrome.js — 统一顶栏 + 更多好玩（Playbook §4.7 / §3.4）
 *
 *   XhsChrome.mount({
 *     title: '',                 // 顶栏一律不显示工具名（可省略）
 *     currentId: 'wash-pig',
 *     onSettings: fn,
 *     onShare: fn,
 *     followSoft: true,          // 新壳：胶囊左侧作者入口（头像+短名；先官方分享再开更多好玩）
 *     autoShare: true,           // 默认开；整蛊/助眠等传 false，或 html data-xhs-auto-share="0"
 *     games: [...]               // 可选覆盖目录
 *   })
 */
(function (global) {
  'use strict';

  if (!global || global.XhsChrome) return;

  var ICON_BASE = './assets/more-icons/';
  var GUIDE_BASE = './assets/guide/';
  var CHROME_ICON_BASE = './assets/chrome-icons/';
  /* 作者资料无平台读取接口；与引导第 2 步截图保持同一人 */
  var DEFAULT_AUTHOR = {
    name: 'MR.古歌',
    bio: 'AI深度玩家 | coding · 视觉创作 · 产品设计\nApp/小工具/web 多平台创作者',
    avatar: CHROME_ICON_BASE + 'author.jpg'
  };
  /* 共用引导图：新旧壳暂共用一套；有旧壳专图时再拆 old */
  var DEFAULT_GUIDE_IMAGES = {
    new: [
      GUIDE_BASE + 'step1-capsule.png',
      GUIDE_BASE + 'step2-author.png',
      GUIDE_BASE + 'step3-works.jpg'
    ],
    old: [
      GUIDE_BASE + 'step1-capsule.png',
      GUIDE_BASE + 'step2-author.png',
      GUIDE_BASE + 'step3-works.jpg'
    ]
  };
  /* 更多好玩只放精选；完整数量走「查看全部」。图标必须本地打包，不能拉远程图 */
  var PUBLISHED_COUNT = 60;
  var DEFAULT_GAMES = [
    { id: 'meow-hotpot', appId: '6b24051494feae0015e1ca1d', name: '转转火锅', blurb: '转着吃火锅，看这一桌能不能吃回本', tag: '休闲玩法', plays: 86421, icon: ICON_BASE + 'meow-hotpot.jpg' },
    { id: 'pet-cat', appId: '6b07acf3261c1b0015ec3d23', name: '撸宠模拟器', blurb: '手指划过猫背，还能顺手捋一捋尾巴', tag: '休闲玩法', plays: 213508, icon: ICON_BASE + 'pet-cat.jpg' },
    { id: 'smash-bank', appId: '6b1e64a088c18f00150cf997', name: '猪猪存钱罐', blurb: '敲开小猪存钱罐，掉金币也掉惊喜', tag: '休闲玩法', plays: 157264, icon: ICON_BASE + 'smash-bank.jpg' },
    { id: 'make-it-rain', appId: '6b0ab692261c1b0015ec5353', name: '财神撒钱', blurb: '黄金吐钞满天飞，3D 撒钱超解压', tag: '休闲玩法', plays: 241790, icon: ICON_BASE + 'make-it-rain.jpg' },
    { id: 'meow-studio', appId: '6b0c06f7fae1a5001524303a', name: '呼噜猫', blurb: '捏一只会呼噜的猫，换装再闯关', tag: '休闲玩法', plays: 98637, icon: ICON_BASE + 'meow-studio.jpg' },
    { id: 'bite-popsicle', appId: '6b0eaa74fae1a50015243ffa', name: '融融冰棒', blurb: '按住冰棒慢慢融，化完收进罐子里', tag: '休闲玩法', plays: 124815, icon: ICON_BASE + 'bite-popsicle.jpg' },
    { id: 'mochi-pet', appId: '6b0b7c223894b3001504f1f1', name: '软软团子屋', blurb: '软乎乎的团子可以捏，比云吸猫还上头', tag: '休闲玩法', plays: 176402, icon: ICON_BASE + 'mochi-pet.jpg' },
    { id: 'meow-keyboard', appId: '6b0bf0018eb4360015020f55', name: '喵键盘', blurb: '捏 3D 键帽，听一声声清脆麻将音', tag: '休闲玩法', plays: 189653, icon: ICON_BASE + 'meow-keyboard.jpg' },
    { id: 'cabbage-shred', appId: '6b180074fae1a500156a3360', name: '蔬菜刨刨乐', blurb: '左右来回搓成丝，比谁堆得更高', tag: '休闲玩法', plays: 71328, icon: ICON_BASE + 'cabbage-shred.jpg' },
    { id: 'bubble-pop', appId: '6b02e433fae1a5001523f499', name: '捏泡泡', blurb: '点破一整张泡泡纸，限时冲分', tag: '休闲玩法', plays: 258941, icon: ICON_BASE + 'bubble-pop.jpg' },
  ];
  /* 使用人数榜：按人数降序；列表最多 18、最少 10；只带对应图标 */
  var MORE_MIN = 10;
  var MORE_MAX = 18;
  var RANK_GAMES = [
    { id: 'buffet-breakeven', appId: '6b07af1353ca3e00150c326f', name: '自助回本模拟器', blurb: '测测这顿自助能不能吃回本', tag: '娱乐测试', plays: 286400, icon: ICON_BASE + 'buffet-breakeven.jpg' },
    { id: 'make-it-rain', appId: '6b0ab692261c1b0015ec5353', name: '财神撒钱', blurb: '黄金吐钞满天飞，3D 撒钱超解压', tag: '休闲玩法', plays: 264200, icon: ICON_BASE + 'make-it-rain.jpg' },
    { id: 'happy-scratch', appId: '6b08d6b63894b3001504e1ca', name: '财神刮刮乐', blurb: '模拟狂刮，看是暴富还是省钱', tag: '休闲玩法', plays: 247800, icon: ICON_BASE + 'happy-scratch.jpg' },
    { id: 'color-atelier', appId: '6b240e9594feae0015e1ca92', name: '魔女秘药', blurb: '调出你的超能力秘药', tag: '休闲玩法', plays: 221300, icon: ICON_BASE + 'color-atelier.jpg' },
    { id: 'baohongshu', appId: '6aa64bd98af69e00155023ac', name: '爆红书', blurb: '模拟爆红，看笔记从零涨到爆', tag: '休闲玩法', plays: 206900, icon: ICON_BASE + 'baohongshu.jpg' },
    { id: 'latte-art-3d', appId: '6b1fa7150eddc30015030727', name: '咖啡拉花', blurb: '指尖倾倒奶泡，拉出 3D 拿铁', tag: '休闲玩法', plays: 192600, icon: ICON_BASE + 'latte-art-3d.jpg' },
    { id: 'paint-sling', appId: '6b1e290088c18f00150cf494', name: '钟摆泼画', blurb: '甩一下，泼出流体画', tag: '休闲玩法', plays: 178400, icon: ICON_BASE + 'paint-sling.jpg' },
    { id: 'meow-hotpot', appId: '6b24051494feae0015e1ca1d', name: '转转火锅', blurb: '转着吃火锅，看这一桌能不能吃回本', tag: '休闲玩法', plays: 161800, icon: ICON_BASE + 'meow-hotpot.jpg' },
    { id: 'gesture-christmas-tree', appId: '6b1534b93894b30015052de2', name: '极光圣诞树', blurb: '挥手装扮圣诞树，还能隔空下雪', tag: '休闲玩法', plays: 148700, icon: ICON_BASE + 'gesture-christmas-tree.jpg' },
    { id: 'meow-studio', appId: '6b0c06f7fae1a5001524303a', name: '呼噜猫', blurb: '捏一只会呼噜的猫，换装再闯关', tag: '休闲玩法', plays: 135200, icon: ICON_BASE + 'meow-studio.jpg' },
    { id: 'pluck-hair', appId: '6b06ffae3894b3001504d53d', name: '拔毛模拟器', blurb: '按住往外拖，越快叫得越欢', tag: '休闲玩法', plays: 126400, icon: ICON_BASE + 'pluck-hair.jpg' },
    { id: 'bite-popsicle', appId: '6b0eaa74fae1a50015243ffa', name: '融融冰棒', blurb: '按住冰棒慢慢融，化完收进罐子里', tag: '休闲玩法', plays: 114300, icon: ICON_BASE + 'bite-popsicle.jpg' },
    { id: 'cut-just-right', appId: '6afae482261c190015807ed7', name: '端水大师', blurb: '切成 8 块一样大，测测公平手感', tag: '休闲玩法', plays: 107600, icon: ICON_BASE + 'cut-just-right.jpg' },
    { id: 'meow-keyboard', appId: '6b0bf0018eb4360015020f55', name: '喵键盘', blurb: '捏 3D 键帽，听一声声清脆麻将音', tag: '休闲玩法', plays: 96800, icon: ICON_BASE + 'meow-keyboard.jpg' },
    { id: 'rose-pawnshop', appId: '6b168abc8eb4360015024f18', name: '玫瑰典当行', blurb: '看准真假，开对当价，守信经营', tag: '休闲玩法', plays: 89100, icon: ICON_BASE + 'rose-pawnshop.jpg' },
    { id: 'mochi-pet', appId: '6b0b7c223894b3001504f1f1', name: '软软团子屋', blurb: '软乎乎的团子可以捏，比云吸猫还上头', tag: '休闲玩法', plays: 81400, icon: ICON_BASE + 'mochi-pet.jpg' },
    { id: 'idol-agency', appId: '6ad09cfcf919cc001505c9f5', name: '造星计划', blurb: '从新人带到顶流，经营偶像公司', tag: '休闲玩法', plays: 73900, icon: ICON_BASE + 'idol-agency.jpg' },
    { id: 'miss-lantern', appId: '6b152e3b53ca3e00150c8851', name: '星空灯', blurb: '写一句想念，松手让孔明灯飞走', tag: '休闲玩法', plays: 66200, icon: ICON_BASE + 'miss-lantern.jpg' },
  ];

  function $(sel, root) {
    return (root || document).querySelector(sel);
  }

  function tool() {
    var x = global.xhs || global.$xhs;
    return (x && x.miniTool) || null;
  }

  function applyWindowInfo(info) {
    var root = document.documentElement;
    var mb = (info && info.menuButtons) || {};
    var safe = (info && info.safeArea) || {};
    var cap = mb.capsule;
    var hasCap = !!(cap && Number(cap.width) > 0 && Number(cap.height) > 0);
    var hasOldBtns = ['back', 'me', 'share'].some(function (k) {
      var r = mb[k];
      return !!(r && Number(r.width) > 0 && Number(r.height) > 0);
    });
    // 有胶囊 → 新版；无胶囊（老版独立钮或低版本未返回 capsule）→ 老版，避免挡住左上角系统返回钮
    var shell = hasCap ? 'new' : (hasOldBtns ? 'old' : (tool() ? 'old' : 'new'));
    root.setAttribute('data-xhs-shell', shell);

    var safeTop = Number(safe.top);
    if (!isFinite(safeTop)) safeTop = 0;
    var btnBottom = 0;
    var rects = [];
    if (hasCap) rects.push(cap);
    ['back', 'me', 'share'].forEach(function (k) {
      var r = mb[k];
      if (r && Number(r.width) > 0) rects.push(r);
    });
    rects.forEach(function (r) {
      var b = Number(r.bottom);
      var t = Number(r.top);
      if (isFinite(b)) btnBottom = Math.max(btnBottom, b);
      if (isFinite(t) && t > 0 && (!isFinite(Number(root.style.getPropertyValue('--xhs-btn-top'))) || true)) {
        /* keep */
      }
    });

    var padTop = Math.max(safeTop, hasCap ? Number(cap.top) || safeTop : safeTop);
    if (btnBottom > 0 && !hasCap) {
      /* 老版：内容可从系统钮顶对齐；次行在导航下 */
      padTop = Math.max(safeTop, Number((mb.back && mb.back.top) || (mb.share && mb.share.top) || safeTop));
    }
    root.style.setProperty('--xhs-nav-pad-top', padTop + 'px');
    root.style.setProperty('--xhs-nav-h', '44px');

    var btnTop = null;
    var btnBottom = 0;
    var rects2 = [];
    if (hasCap) rects2.push(cap);
    else {
      ['back', 'me', 'share'].forEach(function (k) {
        var r = mb[k];
        if (r && Number(r.width) > 0) rects2.push(r);
      });
    }
    rects2.forEach(function (r) {
      var t = Number(r.top);
      var b = Number(r.bottom);
      var h = Number(r.height);
      if (!isFinite(b) && isFinite(t) && isFinite(h)) b = t + h;
      if (isFinite(t) && t >= 0) btnTop = btnTop == null ? t : Math.min(btnTop, t);
      if (isFinite(b)) btnBottom = Math.max(btnBottom, b);
    });
    var capH = 32;
    if (btnTop != null && btnBottom > btnTop) capH = Math.max(28, Math.round(btnBottom - btnTop));
    var navBtnTop = btnTop != null ? btnTop : safeTop;
    // 新壳：导航行 = 胶囊高（与系统钮垂直对齐）；老壳：导航行 + 次行
    var chromeBody = shell === 'old' ? 94 : capH;
    // 内容顶 = chrome 底；chrome 自身用 --xhs-nav-btn-top 对齐系统钮顶
    var contentTop = navBtnTop + chromeBody;
    root.style.setProperty('--xhs-nav-btn-top', navBtnTop + 'px');
    root.style.setProperty('--xhs-chrome-body', chromeBody + 'px');
    root.style.setProperty('--xhs-nav-pad-top', contentTop + 'px');
    root.style.setProperty('--xhs-capsule-h', capH + 'px');
    if (hasCap) {
      var vw = document.documentElement.clientWidth || window.innerWidth || 0;
      var right = Math.max(0, vw - Number(cap.left));
      root.style.setProperty('--xhs-capsule-right', Math.ceil(right + 6) + 'px');
      root.style.setProperty('--xhs-capsule-left', Number(cap.left) + 'px');
      root.style.setProperty('--xhs-capsule-top', Number(cap.top) + 'px');
      root.style.setProperty('--xhs-capsule-w', Math.max(60, Math.round(Number(cap.width) || 87)) + 'px');
    } else {
      root.style.setProperty('--xhs-capsule-right', '96px');
      root.style.removeProperty('--xhs-capsule-left');
      root.style.removeProperty('--xhs-capsule-top');
      root.style.setProperty('--xhs-capsule-w', '87px');
    }
    return shell;
  }

  function refreshSafeArea() {
    var m = tool();
    function readFallbackSafeTop() {
      var root = document.documentElement;
      var safeTop = 0;
      try {
        var cs = getComputedStyle(root).getPropertyValue('--xhs-safe-t') || '0';
        safeTop = parseFloat(cs) || 0;
      } catch (e) {}
      if (!safeTop) {
        try { safeTop = parseFloat(getComputedStyle(document.documentElement).paddingTop) || 0; } catch (e2) {}
      }
      // 模拟器常见：状态栏约 44~54
      if (!safeTop) safeTop = 47;
      return safeTop;
    }
    if (!m || typeof m.getWindowInfo !== 'function') {
      var root = document.documentElement;
      // 端内无 getWindowInfo（<9.49）一定是老版壳，需让出系统返回钮；仅纯浏览器预览用 new
      var fallbackShell = m ? 'old' : 'new';
      var chromeBody = fallbackShell === 'old' ? 94 : 44;
      var safeTop = readFallbackSafeTop();
      root.setAttribute('data-xhs-shell', fallbackShell);
      root.style.setProperty('--xhs-nav-btn-top', safeTop + 'px');
      root.style.setProperty('--xhs-chrome-body', chromeBody + 'px');
      root.style.setProperty('--xhs-nav-pad-top', (safeTop + chromeBody) + 'px');
      root.style.setProperty('--xhs-capsule-h', '32px');
      root.style.setProperty('--xhs-capsule-w', '87px');
      root.style.setProperty('--xhs-capsule-right', '96px');
      root.style.removeProperty('--xhs-capsule-left');
      root.style.removeProperty('--xhs-capsule-top');
      return Promise.resolve(fallbackShell);
    }
    return Promise.resolve(m.getWindowInfo()).then(applyWindowInfo).catch(function () {
      var root = document.documentElement;
      var safeTop = readFallbackSafeTop();
      root.setAttribute('data-xhs-shell', 'old');
      root.style.setProperty('--xhs-nav-btn-top', safeTop + 'px');
      root.style.setProperty('--xhs-capsule-w', '87px');
      root.style.setProperty('--xhs-capsule-right', '96px');
      root.style.removeProperty('--xhs-capsule-left');
      root.style.removeProperty('--xhs-capsule-top');
      root.style.setProperty('--xhs-chrome-body', '94px');
      root.style.setProperty('--xhs-nav-pad-top', (safeTop + 94) + 'px');
      return 'old';
    });
  }

  function ensureStyles() {
    var chromeLink = document.querySelector('link[href*="xhs-chrome.css"]');
    /* 自动挂材质包（与 chrome.css 同目录的 xhs-skins.css） */
    if (chromeLink && !document.querySelector('link[href*="xhs-skins.css"]')) {
      var skins = document.createElement('link');
      skins.rel = 'stylesheet';
      skins.href = String(chromeLink.getAttribute('href') || '').replace(/xhs-chrome\.css(\?.*)?$/, 'xhs-skins.css$1');
      if (skins.href && skins.href.indexOf('xhs-skins.css') !== -1) {
        chromeLink.parentNode.insertBefore(skins, chromeLink);
      }
    }
    if (!document.body.getAttribute('data-skin')) {
      document.body.setAttribute('data-skin', 'glass');
    }
  }

  /* 顶栏图标：立体 emoji 风 PNG；含赞赏 §3.5 */
  var CHROME_ICONS = {
    settings: '<img class="xhs-chrome-emoji-img" src="' + CHROME_ICON_BASE + 'settings.png" alt="" draggable="false" />',
    more: '<img class="xhs-chrome-emoji-img" src="' + CHROME_ICON_BASE + 'gamepad.png" alt="" draggable="false" />',
    share: '<img class="xhs-chrome-emoji-img" src="' + CHROME_ICON_BASE + 'share.png" alt="" draggable="false" />',
    reward: '<img class="xhs-chrome-emoji-img" src="' + CHROME_ICON_BASE + 'reward.png" alt="" draggable="false" />'
  };

  function syncFollowTip(wrap) {
    var tip = (wrap && $('#xhsFollowTip', wrap)) || $('#xhsFollowTip');
    if (!tip) return;
    /* 跟在设置 / 分享 / 赞赏后面，避免被顶栏 margin 推到右侧 */
    var actions = $('#xhsChromeActionsNew', wrap) || $('#xhsChromeActionsNew');
    if (actions && tip.parentNode !== actions) actions.appendChild(tip);
    tip.style.left = '';
    tip.style.right = '';
    tip.style.top = '';
    var shell = document.documentElement.getAttribute('data-xhs-shell') || 'old';
    /* 新壳常驻「关注」入口；点开引导不隐藏 */
    var show = shell === 'new' && tip.getAttribute('data-enabled') === '1';
    tip.hidden = !show;
    if (!show) return;
    paintFollowChip(tip, wrap && wrap._xhsOpts);
  }

  function shortAuthorName(name) {
    var s = String(name || '').replace(/^\s*MR\.?\s*/i, '').trim();
    return s || '作者';
  }

  function paintFollowChip(tip, opts) {
    if (!tip) return;
    var author = authorOf(opts);
    var nameText = shortAuthorName(author.name);
    tip.setAttribute('aria-label', nameText + '，更多好玩');
    var name = tip.querySelector('.xhs-follow-tip__name');
    if (name) name.textContent = nameText;
    var img = tip.querySelector('img.xhs-follow-tip__av');
    if (!img) return;
    img.src = author.avatar || DEFAULT_AUTHOR.avatar;
    img.onerror = function () {
      img.onerror = null;
      var fallback = document.createElement('span');
      fallback.className = 'xhs-follow-tip__av is-fallback';
      fallback.setAttribute('aria-hidden', 'true');
      fallback.textContent = nameText.slice(0, 1);
      if (img.parentNode) img.parentNode.replaceChild(fallback, img);
    };
  }

  function buildChrome(opts) {
    var wrap = document.createElement('div');
    wrap.className = 'xhs-chrome';
    wrap.id = 'xhsChrome';
    wrap._xhsOpts = opts;
    /* §4.7：顶栏一律不显示工具名；新壳设置/分享/赞赏+作者芯片，旧壳另有更多好玩 */
    var titleText = '';
    var followSoft = opts.followSoft !== false;
    wrap.innerHTML =
      '<div class="xhs-chrome-nav' + (titleText ? ' has-title' : '') + '" id="xhsChromeNav">' +
        '<h1 class="xhs-chrome-title' + (titleText ? '' : ' is-hidden') + '" id="xhsChromeTitle"></h1>' +
        '<div class="xhs-chrome-actions" id="xhsChromeActionsNew"></div>' +
        '<button type="button" class="xhs-follow-tip" id="xhsFollowTip" hidden' +
          ' data-enabled="' + (followSoft ? '1' : '0') + '"' +
          ' aria-label="关注作者">' +
          '<img class="xhs-follow-tip__av" alt="" draggable="false" />' +
          '<span class="xhs-follow-tip__name"></span>' +
        '</button>' +
      '</div>' +
      '<div class="xhs-chrome-actions-row" id="xhsChromeActionsOld"></div>';
    paintFollowChip($('#xhsFollowTip', wrap), opts);

    var titleEl = $('#xhsChromeTitle', wrap);
    titleEl.textContent = titleText;
    var showReward = opts.showReward !== false && typeof opts.onReward === 'function';

    function mkBtns(host, hideMore) {
      host.innerHTML = '';
      [
        { id: 'settings', label: '设置', fn: opts.onSettings },
        { id: 'more', label: '更多好玩', fn: function () { openMore(opts); } },
        { id: 'share', label: '分享', fn: opts.onShare },
        { id: 'reward', label: '赞赏', fn: opts.onReward, optional: true }
      ].forEach(function (b) {
        if (b.id === 'more' && hideMore) return;
        if (b.id === 'reward' && !showReward) return;
        if (typeof b.fn !== 'function' && b.id !== 'more') return;
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'xhs-chrome-btn xhs-chrome-btn--icon';
        btn.dataset.chrome = b.id;
        btn.setAttribute('aria-label', b.label);
        btn.setAttribute('title', b.label);
        if (b.id === 'reward') btn.hidden = !!opts.rewardHidden;
        btn.innerHTML = CHROME_ICONS[b.id] || b.label;
        btn.addEventListener('click', function (e) {
          e.preventDefault();
          if (b.id === 'more') openMore(opts);
          else if (typeof b.fn === 'function') b.fn();
        });
        host.appendChild(btn);
      });
    }

    mkBtns($('#xhsChromeActionsNew', wrap), true);
    mkBtns($('#xhsChromeActionsOld', wrap), false);

    var tip = $('#xhsFollowTip', wrap);
    var actionsNew = $('#xhsChromeActionsNew', wrap);
    if (tip && actionsNew) actionsNew.appendChild(tip);
    if (tip) {
      tip.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        openShareThenMore(opts);
      });
    }
    return wrap;
  }

  function fitTitle() {
    var shell = document.documentElement.getAttribute('data-xhs-shell') || 'old';
    var title = $('#xhsChromeTitle');
    var nav = $('#xhsChromeNav');
    if (!title || !nav) return;
    var text = (title.textContent || '').trim();
    /* §4.7：空名或 > 4 字 → 整段藏名 */
    if (!text || text.length > 4) {
      title.textContent = '';
      title.classList.add('is-hidden');
      nav.classList.remove('has-title');
      return;
    }
    if (shell !== 'new') {
      title.classList.remove('is-hidden');
      nav.classList.add('has-title');
      return;
    }
    /* §4.7：装不下先砍名 → 整段不显示（禁止 …） */
    title.classList.remove('is-hidden');
    nav.classList.add('has-title');
    requestAnimationFrame(function () {
      var actions = $('#xhsChromeActionsNew');
      if (!actions) return;
      var capRight = 96;
      try {
        capRight = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--xhs-capsule-right')) || 96;
      } catch (e) {}
      var limitRight = window.innerWidth - capRight - 4;
      var actRight = actions.getBoundingClientRect().right;
      var titleRight = title.getBoundingClientRect().right;
      var overflow = actRight > limitRight + 1 || titleRight > actions.getBoundingClientRect().left - 2;
      if (!overflow) {
        var btns = actions.querySelectorAll('.xhs-chrome-btn');
        for (var i = 0; i < btns.length; i++) {
          var b = btns[i];
          if (b.scrollHeight > b.clientHeight + 1 || b.scrollWidth > b.clientWidth + 1) {
            overflow = true;
            break;
          }
        }
      }
      if (overflow) {
        title.classList.add('is-hidden');
        nav.classList.remove('has-title');
      }
    });
  }

  function morePlaysOn(opts) {
    if (opts && opts.morePlays === false) return false;
    return true;
  }

  function currentToolId(opts) {
    if (opts && opts.currentId) return String(opts.currentId);
    try {
      return document.documentElement.getAttribute('data-xhs-id') || '';
    } catch (e) {
      return '';
    }
  }

  function morePrefixCount() {
    var n = MORE_MAX;
    try {
      var attr = parseInt(document.documentElement.getAttribute('data-xhs-more-n') || '', 10);
      if (isFinite(attr) && attr > 0) n = attr;
    } catch (e) {}
    if (n < MORE_MIN) n = MORE_MIN;
    if (n > MORE_MAX) n = MORE_MAX;
    return n;
  }

  function gamesOf(opts) {
    var src = (opts.games && opts.games.length) ? opts.games : RANK_GAMES.slice();
    var list = src.slice();
    var cur = currentToolId(opts);
    if (cur) {
      list = list.filter(function (g) { return g.id !== cur; });
    }
    list.sort(function (a, b) {
      return (Number(b.plays) || 0) - (Number(a.plays) || 0);
    });
    return list.slice(0, morePrefixCount());
  }

  function formatPlays(n) {
    n = Number(n);
    if (!isFinite(n) || n <= 0) return '';
    var wan = Math.round(n / 1000) / 10;
    var text = wan.toFixed(1).replace(/\.0$/, '');
    return text + '万人玩过';
  }

  function animateOpen(mask) {
    /* 先挂上再双 rAF，保证初始 translateY(108%) 被绘制后再开启动画 */
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        if (mask && mask.parentNode) mask.classList.add('is-open');
      });
    });
  }

  function closeMore() {
    var mask = $('#xhsMoreMask');
    if (!mask) return;
    mask.classList.remove('is-open');
    setTimeout(function () {
      if (mask && !mask.classList.contains('is-open') && mask.parentNode) mask.parentNode.removeChild(mask);
    }, 320);
  }

  function closeGuide() {
    var moreMask = $('#xhsMoreMask');
    if (moreMask) moreMask.classList.remove('is-under-cap-guide');
    var mask = $('#xhsGuideMask');
    if (!mask) return;
    mask.classList.remove('is-open');
    setTimeout(function () {
      if (mask && !mask.classList.contains('is-open') && mask.parentNode) mask.parentNode.removeChild(mask);
    }, 320);
  }

  function guideSteps(game, opts) {
    var shell = document.documentElement.getAttribute('data-xhs-shell') || 'old';
    var imgs = (opts && opts.guideImages) || DEFAULT_GUIDE_IMAGES;
    var pack = shell === 'old' ? (imgs.old || imgs.new || []) : (imgs.new || imgs.old || []);
    return [
      {
        title: '点击右上角「⋯」',
        desc: '',
        img: pack[0] || '',
        layout: 'capsule'
      },
      {
        title: '点作者头像进入主页',
        desc: '',
        img: pack[1] || '',
        layout: 'author'
      },
      {
        title: '主页切到「作品」',
        desc: '',
        img: pack[2] || '',
        layout: 'works'
      }
    ];
  }

  function followGuideSteps(opts) {
    /* 与「更多游戏」前两步同图；文案第二步改为「点击关注」 */
    var shell = document.documentElement.getAttribute('data-xhs-shell') || 'old';
    var imgs = (opts && opts.guideImages) || DEFAULT_GUIDE_IMAGES;
    var pack = shell === 'old' ? (imgs.old || imgs.new || []) : (imgs.new || imgs.old || []);
    return [
      {
        title: '点击右上角「⋯」',
        img: pack[0] || '',
        layout: 'capsule'
      },
      {
        title: '点击关注',
        img: pack[1] || '',
        layout: 'author'
      }
    ];
  }

  function openStepsGuide(cfg) {
    cfg = cfg || {};
    closeGuide();
    var mask = document.createElement('div');
    mask.id = 'xhsGuideMask';
    mask.className = 'xhs-more-mask xhs-guide-mask';
    var sheet = document.createElement('div');
    sheet.className = 'xhs-more-sheet xhs-guide-sheet';
    sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-modal', 'true');
    var steps = cfg.steps || [];
    var stepsHtml = steps.map(function (s, i) {
      var n = i + 1;
      var media = s.img
        ? '<div class="xhs-guide-media"><img class="xhs-guide-img" src="' + s.img + '" alt="" loading="lazy" /></div>'
        : '<div class="xhs-guide-media is-empty" aria-hidden="true"><span>' + n + '</span></div>';
      return (
        '<div class="xhs-guide-step" data-step="' + n + '" data-layout="' + (s.layout || '') + '">' +
          '<div class="xhs-guide-copy">' +
            '<div class="xhs-guide-title"><span class="xhs-guide-num">' + n + '</span><span class="xhs-guide-title-text"></span></div>' +
          '</div>' +
          media +
        '</div>'
      );
    }).join('');
    sheet.innerHTML =
      '<div class="xhs-more-head"><h3></h3>' +
      '<button type="button" class="xhs-dlg-close" data-close-guide="1" aria-label="关闭">×</button></div>' +
      '<div class="xhs-guide-steps">' + stepsHtml + '</div>' +
      '<div class="xhs-guide-foot">' +
        '<button type="button" class="xhs-chrome-btn xhs-guide-done" data-close-guide="1">知道了</button>' +
      '</div>';
    var headTitle = $('h3', sheet);
    if (headTitle) headTitle.textContent = cfg.title || '引导';
    var stepNodes = sheet.querySelectorAll('.xhs-guide-step');
    for (var i = 0; i < stepNodes.length; i++) {
      var t = $('.xhs-guide-title-text', stepNodes[i]);
      if (t) t.textContent = steps[i].title;
    }
    if (cfg.highlightCapsule) {
      var moreMask = $('#xhsMoreMask');
      if (moreMask) moreMask.classList.add('is-under-cap-guide');
      mask.classList.add('has-cap-guide');
      var capGuide = document.createElement('div');
      capGuide.className = 'xhs-cap-guide';
      capGuide.setAttribute('aria-hidden', 'true');
      capGuide.innerHTML =
        '<div class="xhs-cap-guide__ring"></div>' +
        '<div class="xhs-cap-guide__pulse"></div>' +
        '<div class="xhs-cap-guide__pulse xhs-cap-guide__pulse--2"></div>' +
        '<div class="xhs-cap-guide__pointer">' +
          '<svg class="xhs-cap-guide__arrow" viewBox="0 0 38 34" fill="none">' +
            '<defs><linearGradient id="xhsCapArrG" x1="4" y1="28" x2="34" y2="4" gradientUnits="userSpaceOnUse">' +
              '<stop offset="0%" stop-color="#ff7eb3"/><stop offset="35%" stop-color="#ffd26f"/><stop offset="70%" stop-color="#5eead4"/><stop offset="100%" stop-color="#c084fc"/>' +
            '</linearGradient></defs>' +
            '<g class="xhs-cap-guide__c1">' +
              '<path d="M6 27L19 15L32 27" stroke="rgba(12,14,20,0.78)" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>' +
              '<path d="M6 27L19 15L32 27" stroke="url(#xhsCapArrG)" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/>' +
            '</g>' +
            '<g class="xhs-cap-guide__c2">' +
              '<path d="M6 17L19 5L32 17" stroke="rgba(12,14,20,0.78)" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>' +
              '<path d="M6 17L19 5L32 17" stroke="url(#xhsCapArrG)" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/>' +
            '</g>' +
          '</svg>' +
        '</div>';
      mask.appendChild(capGuide);
    }
    mask.appendChild(sheet);
    bindIconFallback(sheet);
    mask.addEventListener('click', function (e) {
      if (e.target === mask || (e.target && e.target.getAttribute('data-close-guide'))) {
        closeGuide();
        if (typeof cfg.onClose === 'function') cfg.onClose();
      }
    });
    document.body.appendChild(mask);
    animateOpen(mask);
  }

  function openFollowGuide(opts) {
    /* 「关注」是常驻入口，可反复打开引导；不因关 Sheet 而隐藏 */
    openStepsGuide({
      title: '关注作者',
      steps: followGuideSteps(opts),
      highlightCapsule: true
    });
  }

  function openGuide(game, opts) {
    /* 叠在「更多好玩」列表上，不关掉列表 Sheet */
    openStepsGuide({
      title: '更多游戏',
      steps: guideSteps(game, opts),
      highlightCapsule: true
    });
  }

  function authorOf(opts) {
    var src = (opts && opts.author) || DEFAULT_AUTHOR;
    return {
      name: src.name || DEFAULT_AUTHOR.name,
      bio: src.bio || DEFAULT_AUTHOR.bio,
      avatar: src.avatar || DEFAULT_AUTHOR.avatar
    };
  }

  function renderAuthorBar(opts) {
    var author = authorOf(opts);
    var row = document.createElement('div');
    row.className = 'xhs-more-author';
    var main = document.createElement('button');
    main.type = 'button';
    main.className = 'xhs-more-author-main';
    main.setAttribute('aria-label', (author.name || '作者') + '，查看如何去主页');
    var img = document.createElement('img');
    img.className = 'xhs-more-author-av';
    img.alt = '';
    img.src = author.avatar;
    img.addEventListener('error', function () {
      var fallback = document.createElement('span');
      fallback.className = 'xhs-more-author-av is-fallback';
      fallback.setAttribute('aria-hidden', 'true');
      fallback.textContent = (author.name || '作').slice(0, 1);
      if (img.parentNode) img.parentNode.replaceChild(fallback, img);
    });
    var copy = document.createElement('span');
    copy.className = 'xhs-more-author-copy';
    var name = document.createElement('span');
    name.className = 'xhs-more-author-name';
    name.textContent = author.name || '';
    var bio = document.createElement('span');
    bio.className = 'xhs-more-author-bio';
    bio.textContent = String(author.bio || '').split('\n')[0];
    copy.appendChild(name);
    copy.appendChild(bio);
    main.appendChild(img);
    main.appendChild(copy);
    main.addEventListener('click', function () {
      openGuide(null, opts);
    });
    var follow = document.createElement('button');
    follow.type = 'button';
    follow.className = 'xhs-more-follow';
    follow.textContent = '关注';
    follow.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      openFollowGuide(opts);
    });
    row.appendChild(main);
    row.appendChild(follow);
    return row;
  }

  function rewardAvailable(opts) {
    if (!opts || typeof opts.onReward !== 'function') return false;
    if (opts.showReward === false || opts.rewardHidden) return false;
    var topReward = document.querySelector('#xhsChrome [data-chrome="reward"]');
    return !(topReward && topReward.hidden);
  }

  function catalogCount(opts) {
    if (opts && opts.games && opts.games.length) return opts.games.length;
    return PUBLISHED_COUNT;
  }

  function openCommentDraft() {
    var mt = tool();
    if (!mt || typeof mt.interactionOpenApi !== 'function') return;
    try {
      mt.interactionOpenApi({
        payload: { action: 'post_comment', content: '' },
        saveToAlbum: false
      });
    } catch (e) {}
  }

  function renderGameIcon(g) {
    if (g.icon) {
      return '<img class="xhs-more-ico" src="' + g.icon + '" alt="" loading="lazy" />';
    }
    var emoji = g.emoji || '✦';
    return '<span class="xhs-more-ico placeholder" aria-hidden="true">' + emoji + '</span>';
  }

  function bindIconFallback(root) {
    var imgs = (root || document).querySelectorAll('img.xhs-more-ico');
    for (var i = 0; i < imgs.length; i++) {
      imgs[i].addEventListener('error', function () {
        var span = document.createElement('span');
        span.className = 'xhs-more-ico placeholder';
        span.setAttribute('aria-hidden', 'true');
        span.textContent = '✦';
        if (this.parentNode) this.parentNode.replaceChild(span, this);
      });
    }
  }

  function tryNavigateOrGuide(g, btn, opts) {
    var mt = tool();
    var appId = g && g.appId;
    var cur = currentToolId(opts);
    if (cur && g && g.id === cur) return;
    if (!appId || !mt || typeof mt.navigateToMiniTool !== 'function') {
      openGuide(g, opts);
      return;
    }
    if (btn) btn.disabled = true;
    var done = false;
    function fallback() {
      if (done) return;
      done = true;
      if (btn) btn.disabled = false;
      openGuide(g, opts);
    }
    try {
      var ret = mt.navigateToMiniTool({
        appId: appId,
        extraData: { from: (opts && opts.currentId) || '' }
      });
      if (ret && typeof ret.then === 'function') {
        ret.then(function () {
          done = true;
          if (btn) btn.disabled = false;
        }, fallback);
      } else {
        done = true;
        if (btn) btn.disabled = false;
      }
    } catch (e) {
      fallback();
    }
  }

  function openShareThenMore(opts) {
    var mt = tool();
    var opened = false;
    function next() {
      if (opened) return;
      opened = true;
      openMore(opts);
    }
    if (!mt || typeof mt.share !== 'function') {
      next();
      return;
    }
    try {
      var ret = mt.share({ type: 'card' });
      if (ret && typeof ret.then === 'function') ret.then(next, next);
      else next();
    } catch (e) {
      next();
    }
  }

  function openMore(opts) {
    closeMore();
    closeGuide();
    var list = gamesOf(opts);
    var mask = document.createElement('div');
    mask.id = 'xhsMoreMask';
    mask.className = 'xhs-more-mask';
    var sheet = document.createElement('div');
    sheet.className = 'xhs-more-sheet';
    sheet.innerHTML =
      '<div class="xhs-more-head"><h3>更多好玩</h3>' +
      '<button type="button" class="xhs-dlg-close" data-close="1" aria-label="关闭">×</button></div>' +
      '<div class="xhs-more-author-slot" id="xhsMoreAuthor"></div>' +
      '<div class="xhs-more-sec">' +
        '<span class="xhs-more-sec-title">我的小游戏</span>' +
        '<span class="xhs-more-sec-count" id="xhsMoreCount"></span>' +
        '<button type="button" class="xhs-more-all" id="xhsMoreAll"></button>' +
      '</div>' +
      '<div class="xhs-more-body">' +
        '<div class="xhs-more-list" id="xhsMoreList"></div>' +
      '</div>' +
      '<div class="xhs-more-foot" id="xhsMoreFoot">' +
        '<div class="xhs-more-comment">' +
          '<span class="xhs-more-comment-copy">' +
            '<span class="xhs-more-comment-title">许愿新玩法</span>' +
            '<span class="xhs-more-comment-sub">想看的新游戏或新功能，写在评论里</span>' +
          '</span>' +
          '<button type="button" class="xhs-more-comment-btn" id="xhsMoreComment">去许愿</button>' +
        '</div>' +
      '</div>';
    mask.appendChild(sheet);
    var authorHost = $('#xhsMoreAuthor', sheet);
    if (authorHost) authorHost.appendChild(renderAuthorBar(opts));
    var countEl = $('#xhsMoreCount', sheet);
    if (countEl) countEl.textContent = '精选 ' + list.length + ' 款';
    var allBtn = $('#xhsMoreAll', sheet);
    if (allBtn) {
      allBtn.textContent = '查看全部 ' + catalogCount(opts);
      allBtn.addEventListener('click', function () {
        openGuide(null, opts);
      });
    }
    var foot = $('#xhsMoreFoot', sheet);
    if (foot && rewardAvailable(opts)) {
      var reward = document.createElement('button');
      reward.type = 'button';
      reward.className = 'xhs-more-reward';
      reward.innerHTML =
        '<span class="xhs-more-reward-copy">' +
          '<span class="xhs-more-reward-title">赞赏作者</span>' +
          '<span class="xhs-more-reward-sub">喜欢这些小游戏，可以支持一下</span>' +
        '</span>' +
        '<span class="xhs-more-reward-btn">赞赏</span>';
      reward.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        try { opts.onReward(); } catch (err) {}
      });
      foot.insertBefore(reward, foot.firstChild);
    }
    var commentBtn = $('#xhsMoreComment', sheet);
    if (commentBtn) {
      commentBtn.addEventListener('click', function () {
        openCommentDraft();
      });
    }
    var host = $('#xhsMoreList', sheet);
    var showPlays = morePlaysOn(opts);
    list.forEach(function (g) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'xhs-more-item';
      var tag = g.tag || ((g.tags && g.tags[0]) || '');
      var playsText = showPlays ? formatPlays(g.plays) : '';
      btn.innerHTML =
        renderGameIcon(g) +
        '<span class="xhs-more-copy">' +
          '<span class="xhs-more-title-row"><span class="xhs-more-name"></span>' +
          (tag ? '<span class="xhs-more-tag"></span>' : '') +
          (playsText ? '<span class="xhs-more-plays"></span>' : '') +
          '</span>' +
          '<span class="xhs-more-blurb"></span>' +
        '</span>' +
        '<span class="xhs-more-go" aria-hidden="true"></span>';
      $('.xhs-more-name', btn).textContent = g.name;
      $('.xhs-more-blurb', btn).textContent = g.blurb || '';
      if (tag) $('.xhs-more-tag', btn).textContent = tag;
      if (playsText) $('.xhs-more-plays', btn).textContent = playsText;
      btn.addEventListener('click', function () {
        tryNavigateOrGuide(g, btn, opts);
      });
      host.appendChild(btn);
    });
    bindIconFallback(host);
    mask.addEventListener('click', function (e) {
      if (e.target === mask || (e.target && e.target.getAttribute('data-close'))) {
        closeGuide();
        closeMore();
      }
    });
    document.body.appendChild(mask);
    animateOpen(mask);
  }

  function setShareLabel(text) {
    var label = text == null || text === '' ? '分享' : String(text);
    var nodes = document.querySelectorAll('#xhsChrome [data-chrome="share"]');
    for (var i = 0; i < nodes.length; i++) {
      nodes[i].setAttribute('aria-label', label);
      nodes[i].setAttribute('title', label);
      // 图标钮只改无障碍文案，不覆盖 SVG
      if (!nodes[i].classList.contains('xhs-chrome-btn--icon')) {
        nodes[i].textContent = label;
      }
    }
    fitTitle();
  }

  function setRewardVisible(on) {
    var nodes = document.querySelectorAll('#xhsChrome [data-chrome="reward"]');
    for (var i = 0; i < nodes.length; i++) {
      nodes[i].hidden = !on;
    }
  }

  function mount(opts) {
    opts = opts || {};
    ensureStyles();
    try { document.body.classList.add('has-xhs-chrome'); } catch (e) {}
    var old = $('#xhsChrome');
    if (old && old.parentNode) old.parentNode.removeChild(old);
    var el = buildChrome(opts);
    var host = opts.host ? (typeof opts.host === 'string' ? $(opts.host) : opts.host) : document.body;
    if (!host) host = document.body;
    host.appendChild(el);
    function afterSafe() {
      fitTitle();
      syncFollowTip(el);
    }
    refreshSafeArea().then(afterSafe);
    window.addEventListener('resize', function () {
      refreshSafeArea().then(afterSafe);
    });
    if (global.XhsEngageGate && typeof global.XhsEngageGate.startAutoShare === 'function') {
      global.XhsEngageGate.startAutoShare({
        enabled: opts.autoShare !== false,
        toolId: opts.currentId || ''
      });
    }
    return {
      el: el,
      refresh: function () { return refreshSafeArea().then(afterSafe); },
      openMore: function () { openMore(opts); },
      setShareLabel: setShareLabel,
      setRewardVisible: setRewardVisible
    };
  }

  global.XhsChrome = {
    mount: mount,
    refreshSafeArea: refreshSafeArea,
    setShareLabel: setShareLabel,
    setRewardVisible: setRewardVisible,
    DEFAULT_GAMES: DEFAULT_GAMES,
    RANK_GAMES: RANK_GAMES
  };
})(typeof window !== 'undefined' ? window : typeof globalThis !== 'undefined' ? globalThis : this);
