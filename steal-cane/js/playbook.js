/* 连夜偷甘蔗 · Playbook 壳层：进度门 / 榜 / 分享 / 彩蛋 / 存档 */
(function (global) {
  'use strict';

  var SAVE_KEY = 'steal-cane:save:v1';
  var MID_CHARS = { marcus: 1, zoe: 1 };
  var RARE_CHARS = { leo: 1, claire: 1 };
  var CHAR_TIER = {
    marcus: 'mid', zoe: 'mid',
    leo: 'rare', claire: 'rare'
  };
  var CHAR_NAME = {
    marcus: '马库斯', zoe: '佐伊', leo: '利奥', claire: '克莱尔'
  };

  var save = {
    rounds: 0,
    midUnlocked: false,
    rareUnlocked: false,
    bestValue: 0,
    todayKey: '',
    todayBest: 0,
    lastResult: null,
    sfxOn: true,
    musicOn: true,
    charId: 'aqiang',
    stageId: 'classic',
    updatedAt: 0
  };

  var period = 'day';
  var lastRankPack = null;
  var rankCache = {};
  var eggMoonCd = 0;
  var eggFlyCd = 0;
  var cloud = null;
  var lastShareUrl = '';
  var lastSharePack = null;
  var lastFullResult = null;
  var followBlocked = false;
  var followCheckBusy = false;

  function $(id) { return document.getElementById(id); }
  function todayKey() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function toast(msg) {
    if (global.XhsAppBind && typeof global.XhsAppBind.toast === 'function') {
      global.XhsAppBind.toast(msg);
      return;
    }
    var el = $('bannerToast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    el.style.zIndex = '13060';
    setTimeout(function () { el.classList.remove('show'); }, 2200);
  }
  function playTick() {
    var sound = global.StealCane && global.StealCane.sound;
    if (sound && sound.playPickupProp) {
      try { sound.unlock(); sound.playPickupProp(); } catch (e) {}
    }
  }
  function gateStats() {
    return { rounds: save.rounds, rankOk: false, labelRounds: '局' };
  }
  function persistLocal() {
    save.updatedAt = Date.now();
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) {}
    if (cloud && cloud.save) cloud.save(save).catch(function () {});
    if (global.XhsCap && global.XhsCap.storage && global.XhsCap.storage.set) {
      try { global.XhsCap.storage.set(SAVE_KEY, JSON.stringify(save)); } catch (e2) {}
    }
  }
  function applySave(obj) {
    if (!obj || typeof obj !== 'object') return;
    ['rounds', 'bestValue', 'todayBest'].forEach(function (k) {
      if (obj[k] != null) save[k] = Number(obj[k]) || 0;
    });
    save.midUnlocked = !!(obj.midUnlocked || save.midUnlocked);
    save.rareUnlocked = !!(obj.rareUnlocked || save.rareUnlocked);
    if (obj.todayKey) save.todayKey = obj.todayKey;
    if (obj.lastResult) save.lastResult = obj.lastResult;
    if (typeof obj.sfxOn === 'boolean') save.sfxOn = obj.sfxOn;
    if (typeof obj.musicOn === 'boolean') save.musicOn = obj.musicOn;
    if (obj.charId) save.charId = obj.charId;
    if (obj.stageId) save.stageId = obj.stageId;
    if (obj.updatedAt) save.updatedAt = obj.updatedAt;
  }
  function loadLocal() {
    try {
      var raw = localStorage.getItem(SAVE_KEY);
      if (raw) applySave(JSON.parse(raw));
    } catch (e) {}
    var key = todayKey();
    if (save.todayKey !== key) {
      save.todayKey = key;
      save.todayBest = 0;
    }
  }
  function mergeSave(a, b) {
    if (!a) return b;
    if (!b) return a;
    var newer = (Number(b.updatedAt) || 0) >= (Number(a.updatedAt) || 0) ? b : a;
    var older = newer === b ? a : b;
    newer.rounds = Math.max(Number(a.rounds) || 0, Number(b.rounds) || 0);
    newer.bestValue = Math.max(Number(a.bestValue) || 0, Number(b.bestValue) || 0);
    newer.midUnlocked = !!(a.midUnlocked || b.midUnlocked || newer.rounds >= 3);
    newer.rareUnlocked = !!(a.rareUnlocked || b.rareUnlocked);
    if ((older.todayKey === newer.todayKey)) {
      newer.todayBest = Math.max(Number(a.todayBest) || 0, Number(b.todayBest) || 0);
    }
    return newer;
  }

  function refreshUnlocks() {
    var Gate = global.XhsProgressGate;
    var stats = gateStats();
    var midNow = Gate ? Gate.met('mid', stats) : save.rounds >= 3;
    var rareNow = Gate ? Gate.met('rare', stats) : save.rounds >= 10;
    var justMid = midNow && !save.midUnlocked;
    var justRare = rareNow && !save.rareUnlocked && !(global.XhsEngageGate && global.XhsEngageGate.isEngage && global.XhsEngageGate.isEngage());
    if (midNow) save.midUnlocked = true;
    if (rareNow && !(global.XhsEngageGate && global.XhsEngageGate.isEngage && global.XhsEngageGate.isEngage())) {
      save.rareUnlocked = true;
    }
    if (justMid) toast('国际友人马库斯、佐伊来蔗林帮忙了');
    if (justRare) toast('利奥、克莱尔也加入今晚的偷蔗小队');
    persistLocal();
    updateGateBubble();
  }

  function isCharUnlocked(id) {
    if (MID_CHARS[id]) return !!save.midUnlocked;
    if (RARE_CHARS[id]) return !!save.rareUnlocked;
    return true;
  }
  function charTier(id) { return CHAR_TIER[id] || ''; }

  function isEngageMode() {
    return !!(global.XhsEngageGate && global.XhsEngageGate.isEngage && global.XhsEngageGate.isEngage());
  }

  function showRequiredFollow() {
    var EG = global.XhsEngageGate;
    followBlocked = true;
    if (!EG || typeof EG.show !== 'function') return;
    EG.show({
      tier: 'rare',
      required: true,
      unlocked: false,
      toolId: 'steal-cane',
      toolName: '甘蔗偷偷乐',
      onGrant: function () {
        followBlocked = false;
      },
      onError: function (msg) { toast(msg); }
    });
  }

  function enforceFollowToPlay() {
    var EG = global.XhsEngageGate;
    var followReady = EG && typeof EG.isEngage === 'function' && EG.isEngage()
      && (typeof EG.isFeatureEnabled !== 'function' || EG.isFeatureEnabled('engageFollow'));
    if (!followReady) {
      followBlocked = false;
      if (EG && typeof EG.close === 'function') EG.close();
      return;
    }
    if (followCheckBusy) return;
    followCheckBusy = true;
    var settled = false;
    var timer = setTimeout(function () {
      if (settled) return;
      settled = true;
      followCheckBusy = false;
      followBlocked = false;
    }, 3000);
    var check = typeof EG.getFollowStatus === 'function'
      ? EG.getFollowStatus()
      : Promise.resolve({ follow_status: -1, unsupported: true });
    Promise.resolve(check).then(function (res) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      followCheckBusy = false;
      var s = Number(res && res.follow_status);
      if (s === 1 || s === 2) {
        followBlocked = false;
        if (typeof EG.close === 'function') EG.close();
        return;
      }
      if (s === 0) {
        showRequiredFollow();
        return;
      }
      followBlocked = false;
    }).catch(function () {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      followCheckBusy = false;
      followBlocked = false;
    });
  }

  function scheduleFollowGateOpen() {
    var EG = global.XhsEngageGate;
    var openAt = EG && Number(EG.REVIEW_OPEN_AT);
    if (!(openAt > 0)) return;
    var wait = openAt - Date.now();
    if (wait <= 0) return;
    setTimeout(function () { enforceFollowToPlay(); }, wait + 80);
  }

  function bindFollowGate() {
    document.addEventListener('pointerdown', function (e) {
      if (!followBlocked) return;
      var t = e.target;
      if (t && t.closest && (t.closest('#xhsEngageGateMask') || t.closest('#xhsEngageGateToast'))) return;
      e.preventDefault();
      e.stopPropagation();
    }, true);
    document.addEventListener('keydown', function (e) {
      if (!followBlocked) return;
      e.preventDefault();
      e.stopPropagation();
    }, true);
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) enforceFollowToPlay();
    });
  }

  function updateGateBubble() {
    var el = $('gateBubble');
    if (!el) return;
    if (!save.midUnlocked) {
      el.hidden = false;
      el.textContent = '再玩 ' + Math.max(0, 3 - save.rounds) + ' 局，国际友人来帮忙';
    } else if (!save.rareUnlocked) {
      el.hidden = false;
      el.textContent = '再玩 ' + Math.max(0, 10 - save.rounds) + ' 局，再来两位偷蔗搭子';
    } else {
      el.hidden = true;
    }
  }

  function openGateDialog(charId) {
    var tier = charTier(charId) || 'mid';
    var unlocked = tier === 'rare' ? save.rareUnlocked : save.midUnlocked;
    if (isEngageMode()) {
      global.XhsEngageGate.show({
        tier: tier,
        unlocked: unlocked,
        toolId: 'steal-cane',
        toolName: '连夜偷甘蔗',
        commentLines: (global.XhsEngageComments && global.XhsEngageComments.lines) || [],
        onGrant: function () {
          if (tier === 'mid') save.midUnlocked = true;
          else save.rareUnlocked = true;
          persistLocal();
          updateGateBubble();
          if (typeof global.__stealCaneRenderChars === 'function') global.__stealCaneRenderChars();
        }
      });
      return;
    }
    var Gate = global.XhsProgressGate;
    var name = CHAR_NAME[charId] || '增益选手';
    var pack = Gate ? Gate.copy(tier, { name: name, stats: gateStats() }) : {
      title: '解锁「' + name + '」',
      desc: '再完成几局即可解锁',
      cta: '知道了'
    };
    $('gateTitle').textContent = pack.title;
    $('gateBody').innerHTML = String(pack.desc || '').replace(/\n/g, '<br>');
    $('gateOk').textContent = pack.cta || '知道了';
    openLayer($('gateDialog'));
  }

  function openLayer(el) {
    if (!el) return;
    el.hidden = false;
    el.classList.remove('is-closing', 'open', 'xhs-open');
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        el.classList.add(el.classList.contains('xhs-app-dialog') ? 'xhs-open' : 'open');
      });
    });
  }
  function closeLayer(el) {
    if (!el) return;
    el.classList.remove('open', 'xhs-open');
    el.classList.add('is-closing');
    setTimeout(function () {
      el.classList.remove('is-closing');
      if (el.id === 'gateDialog' || el.id === 'rankScreen') el.hidden = true;
      if (el.id === 'resultModal') {
        el.hidden = false;
        el.classList.remove('hidden');
      }
    }, 240);
  }

  function hidePlayHud(hide) {
    document.querySelector('.app-shell').classList.toggle('rank-open', !!hide);
  }

  function formatMoney(v) {
    var n = Number(v) || 0;
    return '¥' + (Math.round(n * 10) / 10).toFixed(n % 1 === 0 ? 0 : 1);
  }
  function scoreFromValue(v) { return Math.max(0, Math.round((Number(v) || 0) * 10)); }
  function valueFromScore(s) { return (Number(s) || 0) / 10; }

  function localPlaceholder() {
    var v = save.bestValue || 0;
    lastRankPack = {
      period: period,
      list: v > 0 ? [{ rank: 1, nickname: '蔗林夜客', score: scoreFromValue(v), isMe: true }] : [],
      mine: v > 0 ? { rank: 1, score: scoreFromValue(v) } : null
    };
    renderRank(lastRankPack, true);
  }

  function renderRank(pack, placeholder) {
    var list = $('rankList');
    var empty = $('rankEmpty');
    var mine = $('rankMine');
    var rows = (pack && pack.list) || [];
    var my = pack && pack.mine;
    var tags = ['蔗王夜行', '满载而归', '田埂快手'];
    if (mine) {
      var myVal = my && my.score != null ? valueFromScore(my.score) : save.bestValue;
      var rankNum = my && my.rank != null ? Number(my.rank) : 0;
      if (rankNum > 500) rankNum = 0;
      mine.innerHTML = myVal > 0
        ? ('我的本局市价 ' + (rankNum > 0 ? ('第 ' + rankNum + ' 名 · ') : '') + '<strong>' + formatMoney(myVal) + '</strong>')
        : '我的本局市价 — 先偷一把再来冲榜';
    }
    if (list) {
      list.innerHTML = rows.slice(0, 100).map(function (r, i) {
        var rank = r.rank || (i + 1);
        var name = r.nickname || r.nick || ('夜客' + rank);
        var sc = valueFromScore(r.score);
        var isMe = !!(r.isMe || r.self);
        var cls = 'rank-row';
        var tag = '';
        if (rank === 1) { cls += ' top1'; tag = '<span class="tag tag-top1">' + tags[0] + '</span>'; }
        else if (rank === 2) { cls += ' top2'; tag = '<span class="tag tag-top2">' + tags[1] + '</span>'; }
        else if (rank === 3) { cls += ' top3'; tag = '<span class="tag tag-top3">' + tags[2] + '</span>'; }
        if (isMe) { cls += ' is-me'; tag += ' <span class="tag">我</span>'; }
        return '<div class="' + cls + '"><span class="rk">' + rank + '</span><span class="nm">' +
          name + ' ' + tag + '</span><strong class="sc">' + formatMoney(sc) + '</strong></div>';
      }).join('');
    }
    if (empty) empty.hidden = rows.length > 0;
    if (placeholder && !rows.length && empty) empty.hidden = false;
  }

  function loadCloudRank(p) {
    period = p || period || 'day';
    document.querySelectorAll('.period-btn').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-period') === period);
    });
    var cached = rankCache[period];
    if (cached && Date.now() - cached.at < 40000) {
      lastRankPack = cached.pack;
      renderRank(cached.pack, false);
      return;
    }
    localPlaceholder();
    if (!global.XhsCap || !global.XhsCap.rank) return;
    global.XhsCap.ready('rank').then(function (ok) {
      if (!ok) return null;
      return global.XhsCap.rank.load(period);
    }).then(function (pack) {
      if (!pack) return;
      lastRankPack = pack;
      rankCache[period] = { at: Date.now(), pack: pack };
      renderRank(pack, false);
      if (period === 'all' && global.XhsRankJump && pack.mine) {
        try { global.XhsRankJump.note(pack.mine); } catch (e) {}
      }
    }).catch(function () { localPlaceholder(); });
  }

  function submitRoundScore(totalValue) {
    rankCache = {};
    if (!global.XhsCap || !global.XhsCap.rank) return;
    global.XhsCap.ready('rank').then(function (ok) {
      if (!ok) return;
      return global.XhsCap.rank.submit(scoreFromValue(totalValue));
    }).then(function () {
      setTimeout(function () {
        if (!global.XhsCap.rank.load) return;
        global.XhsCap.rank.load('all').then(function (pack) {
          if (pack && pack.mine && global.XhsRankJump) global.XhsRankJump.note(pack.mine);
        }).catch(function () {});
      }, 600);
    }).catch(function () {});
  }

  function buildRankSharePayload() {
    var pack = lastRankPack;
    var my = pack && pack.mine ? pack.mine : null;
    var val = my && my.score != null ? valueFromScore(my.score) : save.bestValue;
    var rank = my && my.rank != null ? Number(my.rank) : 0;
    if (rank > 500) rank = 0;
    var periodName = period === 'day' ? '日榜' : (period === 'week' ? '周榜' : '总榜');
    return {
      toolName: '连夜偷甘蔗',
      actionLine: '我在甘蔗林偷到了 ' + formatMoney(val),
      rankLine: rank > 0 ? ('拿了' + periodName + '第 ' + rank + ' 名') : '刷出了自己的最好成绩',
      scoreLabel: '本局市价',
      scoreHint: '被捉住前偷到的甘蔗总市价越高越靠前',
      invite: '你也来连夜偷甘蔗，看谁更能回本',
      search: '小红书 🔍 搜索 连夜偷甘蔗',
      caption: rank > 0
        ? ('我偷到 ' + formatMoney(val) + '，拿了' + periodName + '第 ' + rank + ' 名')
        : ('我偷到 ' + formatMoney(val) + '，来连夜偷甘蔗比比？'),
      emotion: rank > 0 ? ('我拿了' + periodName + '第' + rank + '名') : ('我偷到了' + formatMoney(val)),
      score: Math.max(0, val),
      scoreText: formatMoney(val),
      rank: rank,
      period: period,
      emptyToast: '先偷出一点市价，再来晒排名'
    };
  }

  function defaultResult() {
    if (save.lastResult) return save.lastResult;
    return {
      totalCount: 0,
      totalValue: 0,
      netProfit: -38,
      entryFee: 38,
      charId: save.charId || 'aqiang',
      charName: '靓仔添',
      stageName: '38元 体验场',
      caughtBy: 'boss',
      bossName: '甘蔗叔',
      posterQuote: '今晚蔗林见，被捉前偷到全归你',
      byType: { green: 0, purple: 0, gold: 0 }
    };
  }

  function prepSharePoster() {
    var canvas = $('posterCanvas');
    var result = lastFullResult || defaultResult();
    var game = global.__stealCaneGame;
    var images = game && game.images ? game.images : {};
    if (global.StealCane && global.StealCane.renderSharePosterToCanvas && canvas) {
      global.StealCane.renderSharePosterToCanvas(
        canvas,
        result,
        images.posterStageBg,
        result.charSheetImg || images[result.charSheet] || images.sheetAqiang,
        images.sheetDog,
        result.caughtSpriteImg || images[result.caughtKey] || images.caughtAqiang
      );
      try { lastShareUrl = canvas.toDataURL('image/png'); } catch (e) { lastShareUrl = ''; }
    }
    var img = $('xhsSharePosterImg');
    var ph = $('xhsSharePosterPh');
    var titleEl = $('xhsShareTitle');
    var lead = $('xhsShareLead');
    if (img && lastShareUrl) {
      img.src = lastShareUrl;
      img.hidden = false;
    }
    if (ph) ph.hidden = !!lastShareUrl;
    var val = formatMoney(result.totalValue || 0);
    lastSharePack = {
      title: ('我偷到' + val).slice(0, 20),
      content: (result.charName || '我') + '在连夜偷甘蔗里偷到' + val + '，' + (result.posterQuote || '') + ' 来小红书搜「连夜偷甘蔗」一起回本！',
      lead: (result.charName || '我') + '偷到 ' + val + ' · ' + (result.posterQuote || '被捉前偷到全归你')
    };
    if (titleEl) {
      titleEl.textContent = (game && game.state === 'ended') ? '今晚战绩' : '分享战绩';
      titleEl.setAttribute('data-locked', '1');
    }
    if (lead) {
      lead.textContent = lastSharePack.lead;
      lead.setAttribute('data-locked', '1');
    }
    return lastShareUrl;
  }

  function shareViaCap(kind) {
    var url = lastShareUrl || prepSharePoster();
    if (!url) return;
    var pack = lastSharePack || { title: '连夜偷甘蔗', content: '来小红书搜「连夜偷甘蔗」一起偷一把' };
    if (!global.XhsCap) {
      if (kind === 'save') {
        var a = document.createElement('a');
        a.href = url;
        a.download = '连夜偷甘蔗_战绩海报.png';
        a.click();
      }
      return;
    }
    if (kind === 'friend' && global.XhsCap.share) {
      global.XhsCap.share.imageFromDataUrl(url).catch(function () {});
    } else if (kind === 'note' && global.XhsCap.note) {
      global.XhsCap.note.post({ title: pack.title, content: pack.content, dataUrl: url }).catch(function () {});
    } else if (kind === 'comment' && global.XhsCap.comment) {
      global.XhsCap.comment.open({ content: pack.content, images: [url], saveToAlbum: true }).catch(function () {});
    } else if (kind === 'save') {
      var mt = global.xhs && global.xhs.miniTool;
      if (mt && mt.writeTempFile && mt.saveImageToPhotosAlbum) {
        mt.writeTempFile({ base64: url.split(',')[1] }).then(function (r) {
          return mt.saveImageToPhotosAlbum({ filePath: r.filePath || r });
        }).catch(function () {});
      } else if (global.XhsCap.note && global.XhsCap.note.save) {
        global.XhsCap.note.save({ dataUrl: url }).catch(function () {});
      }
    }
  }

  function bindEggs() {
    function showEgg(text) {
      var el = $('eggBubble');
      if (!el) return;
      el.hidden = false;
      el.textContent = text;
      el.classList.add('show');
      setTimeout(function () {
        el.classList.remove('show');
        setTimeout(function () { el.hidden = true; }, 220);
      }, 1400);
    }
    var moon = $('eggMoon');
    var fly = $('eggFirefly');
    if (moon) moon.addEventListener('click', function (e) {
      e.preventDefault(); e.stopPropagation();
      var now = Date.now();
      if (now < eggMoonCd) return;
      eggMoonCd = now + 2500;
      moon.classList.remove('pulse');
      void moon.offsetWidth;
      moon.classList.add('pulse');
      playTick();
      showEgg('今晚风紧，脚步放轻');
    });
    if (fly) fly.addEventListener('click', function (e) {
      e.preventDefault(); e.stopPropagation();
      var now = Date.now();
      if (now < eggFlyCd) return;
      eggFlyCd = now + 2500;
      fly.classList.remove('pulse');
      void fly.offsetWidth;
      fly.classList.add('pulse');
      playTick();
      showEgg('嘘，别出声');
    });
  }

  function bindAppLike() {
    ['gesturestart', 'gesturechange', 'gestureend'].forEach(function (evt) {
      document.addEventListener(evt, function (e) { e.preventDefault(); }, { passive: false });
    });
    document.addEventListener('touchmove', function (e) {
      if (e.touches && e.touches.length > 1) e.preventDefault();
    }, { passive: false });
    function isEditable(t) {
      if (!t) return false;
      var tag = t.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || t.isContentEditable;
    }
    document.addEventListener('selectstart', function (e) {
      if (isEditable(e.target)) return;
      e.preventDefault();
    });
    document.addEventListener('contextmenu', function (e) {
      if (isEditable(e.target)) return;
      e.preventDefault();
    });
  }

  function bindUi() {
    $('rankBtn') && $('rankBtn').addEventListener('click', function () {
      playTick();
      openRank();
    });
    $('rankBackBtn') && $('rankBackBtn').addEventListener('click', function () {
      playTick();
      closeRank();
    });
    $('btnRankShare') && $('btnRankShare').addEventListener('click', function () {
      playTick();
      if (global.RankShare && RankShare.open) RankShare.open(buildRankSharePayload());
      else if (global.XhsAppBind) XhsAppBind.openShare();
    });
    document.querySelectorAll('.period-btn').forEach(function (b) {
      b.addEventListener('click', function () {
        playTick();
        loadCloudRank(b.getAttribute('data-period'));
      });
    });
    ['gateMask', 'gateClose', 'gateOk'].forEach(function (id) {
      var n = $(id);
      if (n) n.addEventListener('click', function () { closeLayer($('gateDialog')); });
    });
    $('shareResultBtn') && $('shareResultBtn').addEventListener('click', function () {
      playTick();
      prepSharePoster();
      if (global.XhsAppBind && XhsAppBind.openShare) XhsAppBind.openShare();
    });
    $('xhsShareReplay') && $('xhsShareReplay').addEventListener('click', function () {
      if (followBlocked) { showRequiredFollow(); return; }
      playTick();
      var dlg = $('xhsShareDialog');
      if (dlg) {
        dlg.classList.remove('xhs-open');
        dlg.hidden = true;
      }
      var game = global.__stealCaneGame;
      if (game && typeof game.restartGame === 'function') {
        game.restartGame();
      } else if (typeof global.xhsRestartGame === 'function') {
        global.xhsRestartGame();
      }
    });
    function restoreGameAfterShareClose() {
      var game = global.__stealCaneGame;
      if (game && (game.state === 'ended' || game.state === 'climax') && typeof game.returnToReady === 'function') {
        game.returnToReady();
      }
    }
    ['xhsShareMask', 'xhsShareCancel'].forEach(function (id) {
      var n = $(id);
      if (n) n.addEventListener('click', restoreGameAfterShareClose);
    });
    $('xhsShareDialog') && $('xhsShareDialog').addEventListener('click', function (e) {
      if (e.target === $('xhsShareDialog')) restoreGameAfterShareClose();
    });
    $('btnShareFriendAct') && $('btnShareFriendAct').addEventListener('click', function () { shareViaCap('friend'); });
    $('btnShareNote') && $('btnShareNote').addEventListener('click', function () { shareViaCap('note'); });
    $('btnShareComment') && $('btnShareComment').addEventListener('click', function () { shareViaCap('comment'); });
    $('btnSavePoster') && $('btnSavePoster').addEventListener('click', function () { shareViaCap('save'); });

    ['charModal', 'stageModal', 'resultModal'].forEach(function (id) {
      var el = $(id);
      if (!el) return;
      el.addEventListener('click', function (e) {
        if (e.target === el) closeLayer(el);
      });
    });
  }

  function openRank() {
    var screen = $('rankScreen');
    if (!screen) return;
    hidePlayHud(true);
    screen.hidden = false;
    screen.classList.remove('is-closing');
    requestAnimationFrame(function () { screen.classList.add('open'); });
    loadCloudRank(period);
  }
  function closeRank() {
    var screen = $('rankScreen');
    if (!screen) return;
    screen.classList.remove('open');
    screen.classList.add('is-closing');
    setTimeout(function () {
      screen.classList.remove('is-closing');
      screen.hidden = true;
      hidePlayHud(false);
    }, 240);
  }

  function applyAudioPrefs() {
    var sound = global.StealCane && global.StealCane.sound;
    if (!sound) return;
    sound.setSfxMuted(!save.sfxOn);
    sound.setBgmMuted(!save.musicOn);
  }

  function onEnded(result) {
    if (!result) return;
    lastFullResult = result;
    save.rounds += 1;
    save.lastResult = {
      totalCount: result.totalCount,
      totalValue: result.totalValue,
      netProfit: result.netProfit,
      entryFee: result.entryFee,
      charId: result.charId,
      charName: result.charName,
      stageName: result.stageName,
      caughtBy: result.caughtBy,
      bossName: result.bossName,
      posterQuote: result.posterQuote,
      byType: result.byType || { green: 0, purple: 0, gold: 0 },
      charSheet: result.charSheetImg ? null : null
    };
    save.bestValue = Math.max(save.bestValue, Number(result.totalValue) || 0);
    var key = todayKey();
    if (save.todayKey !== key) { save.todayKey = key; save.todayBest = 0; }
    save.todayBest = Math.max(save.todayBest, Number(result.totalValue) || 0);
    refreshUnlocks();
    submitRoundScore(result.totalValue || 0);
    if (global.XhsEngageGate && global.XhsEngageGate.setAutoShareBusy) {
      global.XhsEngageGate.setAutoShareBusy(false);
    }
  }

  function onState(st) {
    var busy = st === 'playing' || st === 'climax';
    if (global.XhsEngageGate && global.XhsEngageGate.setAutoShareBusy) {
      global.XhsEngageGate.setAutoShareBusy(busy);
    }
  }

  function boot() {
    loadLocal();
    applyAudioPrefs();
    refreshUnlocks();
    bindAppLike();
    bindFollowGate();
    bindEggs();
    bindUi();
    if (global.RankShare && RankShare.configure) {
      RankShare.configure({
        assetBase: './assets/rank-poster/',
        Cap: global.XhsCap || null,
        toast: toast
      });
    }
    if (global.XhsRankJump && XhsRankJump.mountToast) {
      try { XhsRankJump.mountToast({ unit: '' }); } catch (e) {}
    }
    if (global.XhsCloudSave && global.XhsCap) {
      cloud = XhsCloudSave.create({
        localKey: SAVE_KEY,
        collection: 'save',
        Cap: global.XhsCap,
        merge: mergeSave
      });
      cloud.load().then(function (obj) {
        if (obj) {
          applySave(mergeSave(save, obj));
          applyAudioPrefs();
          refreshUnlocks();
        }
      }).catch(function () {});
    }
    var game = global.__stealCaneGame;
    if (game) {
      if (save.charId && isCharUnlocked(save.charId)) game.selectCharacter(save.charId, false);
      else if (save.charId && !isCharUnlocked(save.charId)) game.selectCharacter('aqiang', false);
      if (save.stageId && save.stageId !== game.selectedStageId) {
        game.selectedStageId = save.stageId;
        game.resetWorld();
        game.state = 'ready';
      }
    }
    if (typeof global.__stealCaneRenderChars === 'function') global.__stealCaneRenderChars();
    if (global.XhsEngageGate && global.XhsEngageGate.recheckRareOnEnter) {
      global.XhsEngageGate.recheckRareOnEnter({
        isRareUnlocked: function () { return !!save.rareUnlocked; },
        onRevoke: function () {
          save.rareUnlocked = false;
          persistLocal();
          updateGateBubble();
          if (typeof global.__stealCaneRenderChars === 'function') global.__stealCaneRenderChars();
        }
      });
    }
    updateGateBubble();
    enforceFollowToPlay();
    scheduleFollowGateOpen();
  }

  global.xhsPrepShare = function () {
    prepSharePoster();
    return true;
  };
  global.xhsGetSound = function () { return !!save.sfxOn; };
  global.xhsSetSound = function (on) {
    save.sfxOn = !!on;
    applyAudioPrefs();
    persistLocal();
  };
  global.xhsGetMusic = function () { return !!save.musicOn; };
  global.xhsSetMusic = function (on) {
    save.musicOn = !!on;
    applyAudioPrefs();
    persistLocal();
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  global.StealCanePlaybook = {
    boot: boot,
    isCharUnlocked: isCharUnlocked,
    charTier: charTier,
    openGateDialog: openGateDialog,
    isFollowBlocked: function () { return !!followBlocked; },
    onEnded: onEnded,
    onState: onState,
    openLayer: openLayer,
    closeLayer: closeLayer,
    closeRank: closeRank,
    rememberPick: function (charId, stageId) {
      if (charId) save.charId = charId;
      if (stageId) save.stageId = stageId;
      persistLocal();
    },
    save: save
  };
})(window);
