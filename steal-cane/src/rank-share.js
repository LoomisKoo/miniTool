/*!
 * 排行榜分享 · 共用骨架（庆祝底 + 软徽章 + 叙事文案）
 * 用法：
 *   RankShare.configure({ assetBase: './assets/rank-poster/', Cap: window.XhsCap });
 *   RankShare.open(payload);
 * payload 必填：toolName, score（>0）, scoreText；可选 actionLine/rank/period/scoreLabel/…
 */
(function (root) {
  'use strict';

  var CFG = {
    assetBase: './assets/rank-poster/',
    Cap: null,
    toast: null
  };
  var cache = {};
  var wait = null;
  var lastUrl = '';
  var lastPayload = null;
  var closeTimer = 0;
  var mounted = false;

  function Cap() {
    return CFG.Cap || root.XhsCap || root.Cap || null;
  }

  function toast(msg, ms) {
    if (typeof CFG.toast === 'function') { CFG.toast(msg, ms); return; }
    if (root.toast) { root.toast(msg, ms); return; }
    try { console.log('[RankShare]', msg); } catch (e) {}
  }

  function periodLabel(p) {
    if (p === 'day' || p === '日榜') return '日榜';
    if (p === 'week' || p === '周榜') return '周榜';
    if (p === 'month' || p === '月榜') return '月榜';
    if (p === 'all' || p === '总榜' || !p) return '总榜';
    return String(p);
  }

  function tierOf(rank) {
    rank = Math.floor(Number(rank) || 0);
    if (rank === 1) return { id: 1 };
    if (rank === 2) return { id: 2 };
    if (rank === 3) return { id: 3 };
    return { id: 0 };
  }

  function badgeKey(tier) {
    if (tier && tier.id === 1) return 'badge-1.png';
    if (tier && tier.id === 2) return 'badge-2.png';
    if (tier && tier.id === 3) return 'badge-3.png';
    return 'badge-n.png';
  }

  function normalize(data) {
    var tool = data.toolName || '小工具';
    var rank = Math.floor(Number(data.rank) || 0);
    var period = periodLabel(data.period || data.periodKey);
    var score = +data.score || 0;
    var scoreText = data.scoreText != null ? String(data.scoreText) : String(score);
    var actionLine = data.actionLine || ('我在「' + tool + '」里玩');
    var rankLine = data.rankLine || (rank > 0
      ? ('拿了' + period + '第 ' + rank + ' 名')
      : '刷出了自己的最好成绩');
    var scoreLabel = data.scoreLabel || '我的成绩';
    var scoreHint = data.scoreHint || '';
    var invite = data.invite || ('你也来「' + tool + '」比一比');
    var search = data.search || ('小红书 🔍 搜索 ' + tool);
    var caption = data.caption || (rank > 0
      ? (actionLine + '，' + rankLine + '，' + scoreLabel + ' ' + scoreText + '。' + invite)
      : (actionLine + '，' + scoreLabel + '拿到 ' + scoreText + '。' + invite));
    var emotion = data.emotion || (rank === 1
      ? '第 1 名到手了，快来围观'
      : rank > 0
        ? (rankLine + '，晒给你看')
        : '这成绩拿出来晒晒');
    return {
      toolName: tool,
      period: period,
      periodKey: data.periodKey || data.period || 'all',
      rank: rank,
      actionLine: actionLine,
      rankLine: rankLine,
      score: score,
      scoreText: scoreText,
      scoreLabel: scoreLabel,
      scoreHint: scoreHint,
      invite: invite,
      search: search,
      caption: caption,
      emotion: emotion,
      nickname: data.nickname || '',
      tier: data.tier || tierOf(rank),
      noteTitle: data.noteTitle || null,
      fileName: data.fileName || (tool + '-榜战报.png')
    };
  }

  function loadAssets() {
    if (wait) return wait;
    var files = [
      'rank-bg-celebrate.jpg', 'app-icon.png',
      'badge-1.png', 'badge-2.png', 'badge-3.png', 'badge-n.png'
    ];
    wait = Promise.all(files.map(function (name) {
      return new Promise(function (resolve) {
        if (cache[name] && cache[name].complete) { resolve(cache[name]); return; }
        var im = new Image();
        im.onload = function () { cache[name] = im; resolve(im); };
        im.onerror = function () { resolve(null); };
        im.src = CFG.assetBase + name;
      });
    })).then(function () { return cache; });
    return wait;
  }

  function drawCover(c, img, x, y, w, h) {
    if (!img || !img.width) return false;
    var ir = img.width / img.height, rr = w / h;
    var sx = 0, sy = 0, sw = img.width, sh = img.height;
    if (ir > rr) { sw = img.height * rr; sx = (img.width - sw) / 2; }
    else { sh = img.width / rr; sy = (img.height - sh) / 2; }
    c.drawImage(img, sx, sy, sw, sh, x, y, w, h);
    return true;
  }

  function drawFit(c, img, x, y, w, h) {
    if (!img || !img.width) return false;
    var ir = img.width / img.height, rr = w / h;
    var dw = w, dh = h, dx = x, dy = y;
    if (ir > rr) { dh = w / ir; dy = y + (h - dh) / 2; }
    else { dw = h * ir; dx = x + (w - dw) / 2; }
    c.drawImage(img, dx, dy, dw, dh);
    return true;
  }

  function roundRect(c, x, y, w, h, r) {
    if (r > w / 2) r = w / 2;
    if (r > h / 2) r = h / 2;
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  function roundRectImage(c, img, x, y, size, radius, bw) {
    c.save();
    roundRect(c, x, y, size, size, radius);
    c.clip();
    if (!drawCover(c, img, x, y, size, size)) {
      c.fillStyle = '#ff6f8f';
      c.fillRect(x, y, size, size);
    }
    c.restore();
    if (bw) {
      roundRect(c, x, y, size, size, radius);
      c.lineWidth = bw; c.strokeStyle = '#5b3a2e'; c.stroke();
    }
  }

  function stickerText(c, text, x, y, size, fill, ink) {
    c.save();
    c.font = '900 ' + size + 'px "PingFang SC", "Helvetica Neue", sans-serif';
    c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.lineJoin = 'round';
    c.lineWidth = size * 0.22; c.strokeStyle = ink || '#5b3a2e'; c.strokeText(text, x, y + size * 0.08);
    c.lineWidth = size * 0.12; c.strokeStyle = '#fff'; c.strokeText(text, x, y);
    c.fillStyle = fill || '#ff2f62'; c.fillText(text, x, y);
    c.restore();
  }

  /** 按画布可用宽度自适应字号，避免长成绩溢出 */
  function fitStickerSize(c, text, maxSize, maxWidth) {
    var size = maxSize;
    var t = String(text || '');
    c.save();
    c.font = '900 ' + size + 'px "PingFang SC", "Helvetica Neue", sans-serif';
    while (size > 28 && c.measureText(t).width > maxWidth) {
      size -= 2;
      c.font = '900 ' + size + 'px "PingFang SC", "Helvetica Neue", sans-serif';
    }
    c.restore();
    return size;
  }

  function render(data) {
    var d = normalize(data);
    d.primary = data.primary === 'friend' ? 'friend' : 'comment';
    d.shareType = data.shareType === 'card' ? 'card' : 'image';
    lastPayload = d;
    var W = 750, H = 1000, scale = 2;
    var cvs = document.createElement('canvas');
    cvs.width = W * scale; cvs.height = H * scale;
    var c = cvs.getContext('2d');
    c.scale(scale, scale);
    var ink = '#5b3a2e';
    var bg = cache['rank-bg-celebrate.jpg'];
    var icon = cache['app-icon.png'];
    var medal = cache[badgeKey(d.tier)];
    var scoreNum = +d.score || 0;

    if (!drawCover(c, bg, 0, 0, W, H)) {
      c.fillStyle = '#fff1e4'; c.fillRect(0, 0, W, H);
    }
    c.fillStyle = 'rgba(255,248,239,.28)';
    c.fillRect(0, 0, W, H);

    var iconSize = 112;
    roundRectImage(c, icon, 40, 36, iconSize, 28, 4);
    (function () {
      var tx = 40 + iconSize + 28;
      var ty = 36 + iconSize / 2 + 18;
      var size = 48;
      var title = d.toolName;
      c.save();
      c.font = '900 ' + size + 'px "PingFang SC", "Helvetica Neue", sans-serif';
      c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.lineJoin = 'round';
      c.fillStyle = ink; c.fillText(title, tx, ty + size * 0.08);
      c.lineWidth = size * 0.22; c.strokeStyle = ink; c.strokeText(title, tx, ty + size * 0.08);
      c.lineWidth = size * 0.12; c.strokeStyle = '#fff'; c.strokeText(title, tx, ty);
      c.fillStyle = '#ff6f8f'; c.fillText(title, tx, ty);
      c.restore();
    })();

    drawFit(c, medal, (W - 250) / 2, 140, 250, 250);

    c.textAlign = 'center';
    c.fillStyle = ink;
    c.font = '800 30px "PingFang SC", sans-serif';
    c.fillText(d.actionLine, W / 2, 430);

    c.font = '900 48px "PingFang SC", sans-serif';
    c.fillText(d.rankLine, W / 2, 495);

    c.font = '800 26px "PingFang SC", sans-serif';
    c.fillStyle = '#8a6352';
    c.fillText(d.scoreLabel, W / 2, 545);

    var good = scoreNum >= 85 || (typeof d.scoreText === 'string' && d.scoreText.indexOf('%') >= 0 && parseFloat(d.scoreText) >= 85);
    var scoreSize = fitStickerSize(c, d.scoreText, 96, W - 96);
    stickerText(c, d.scoreText, W / 2, 660, scoreSize, good ? '#ff2f62' : '#ff8a2b', ink);

    c.fillStyle = '#8a6352';
    c.font = '700 22px "PingFang SC", sans-serif';
    if (d.scoreHint) c.fillText(d.scoreHint, W / 2, 715);

    roundRect(c, 90, 752, W - 180, 64, 18);
    c.fillStyle = ink; c.fill();
    c.fillStyle = '#fff8ef'; c.font = '800 24px "PingFang SC", sans-serif';
    c.textBaseline = 'middle';
    c.fillText(d.search, W / 2, 784);

    c.fillStyle = '#8a6352';
    c.font = '700 20px "PingFang SC", sans-serif';
    c.textBaseline = 'alphabetic';
    c.fillText(d.invite, W / 2, 850);

    // jpeg：榜海报有照片底，png 体积过大容易导致 interactionOpenApi 关工具后不拉评论
    lastUrl = cvs.toDataURL('image/jpeg', 0.88);
    return lastUrl;
  }

  function ensureDom() {
    var styleCss = [
      '#rankShareOv{position:fixed;top:0;right:0;bottom:0;left:0;z-index:9999;display:none;align-items:center;justify-content:center;background:rgba(40,28,22,.45);padding:16px;box-sizing:border-box;}',
      '#rankShareOv.show{display:flex;}',
      '#rankShareOv .rank-share-card{position:relative;width:min(88vw,360px);max-height:calc(100% - 32px);padding:10px 12px 12px;overflow-y:auto;-webkit-overflow-scrolling:touch;background:#fffaf4;border-radius:16px;box-shadow:0 12px 40px rgba(40,28,22,.28);box-sizing:border-box;animation:rankShareIn .28s cubic-bezier(.2,1.2,.36,1);}',
      '@keyframes rankShareIn{from{transform:translateY(8px) scale(.96);opacity:0}to{transform:none;opacity:1}}',
      '#rankShareOv .rank-share-title{margin:0 28px 6px;font-size:15px;font-weight:800;line-height:1.3;color:#5b3a2e;text-align:center;}',
      '#rankShareOv .rank-share-x{appearance:none;position:absolute;right:10px;top:10px;width:28px;height:28px;margin:0;padding:0;border:0;border-radius:999px;background:rgba(91,58,46,.08);color:#8a6352;font-size:16px;line-height:1;cursor:pointer;}',
      '#rankShareOv .rank-share-preview{margin:0 auto 8px;width:100%;aspect-ratio:3/4;max-height:min(48vh,420px);border-radius:10px;overflow:hidden;border:1px solid rgba(91,58,46,.18);background:#fff8ef;}',
      '#rankShareOv .rank-share-preview img{display:block;width:100%;height:100%;object-fit:contain;-webkit-user-drag:none;user-select:none;}',
      /* §3.3.3：主 CTA + 横排次出口，禁止五连竖排松散按钮 */
      '#rankShareOv .rank-share-actions{display:flex;flex-direction:column;gap:6px;padding:0;}',
      '#rankShareOv .rank-share-btn{width:100%;min-height:40px;border:0;border-radius:12px;font-size:14px;font-weight:700;color:#fff;background:#ff5a7a;cursor:pointer;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none;}',
      '#rankShareOv .rank-share-btn.share{background:#ff8a4a;}',
      '#rankShareOv .rank-share-btn.ghost{display:none;}',
      '#rankShareOv .rank-share-row{display:flex;gap:6px;}',
      '#rankShareOv .rank-share-row .rank-share-btn{flex:1;min-height:34px;background:#fff;color:#5b3a2e;border:1px solid rgba(91,58,46,.2);font-size:12px;font-weight:600;}',
      '#rankShareOv .rank-share-row .rank-share-btn.share{background:#fff;color:#5b3a2e;}'
    ].join('');
    var style = document.getElementById('rankShareStyle');
    if (!style) {
      style = document.createElement('style');
      style.id = 'rankShareStyle';
      document.head.appendChild(style);
    }
    style.textContent = styleCss;
    if (mounted && document.getElementById('rankShareOv')) return;
    if (!document.getElementById('rankShareOv')) {
      var ov = document.createElement('div');
      ov.id = 'rankShareOv';
      ov.setAttribute('aria-hidden', 'true');
      ov.innerHTML = [
        '<div class="rank-share-card">',
        '  <button type="button" class="rank-share-x" id="rankShareClose" aria-label="关闭">×</button>',
        '  <div class="rank-share-title" id="rankShareTitle">晒排名</div>',
        '  <div class="rank-share-preview"><img id="rankShareImg" alt="榜战报海报" /></div>',
        '  <div class="rank-share-actions">',
        '    <button type="button" class="rank-share-btn" id="rankShareComment">分享到评论区</button>',
        '    <div class="rank-share-row">',
        '      <button type="button" class="rank-share-btn share" id="rankShareNote">分享笔记</button>',
        '      <button type="button" class="rank-share-btn" id="rankShareSave">保存图片</button>',
        '      <button type="button" class="rank-share-btn" id="rankShareReward">赞赏</button>',
        '    </div>',
        '  </div>',
        '</div>'
      ].join('');
      document.body.appendChild(ov);
      ov.addEventListener('click', function (e) {
        if (e.target === ov) close();
      });
      document.getElementById('rankShareClose').addEventListener('click', close);
      document.getElementById('rankShareComment').addEventListener('click', sharePrimary);
      document.getElementById('rankShareNote').addEventListener('click', shareNote);
      document.getElementById('rankShareSave').addEventListener('click', savePoster);
      var rewardBtn = document.getElementById('rankShareReward');
      if (rewardBtn && !rewardBtn.getAttribute('data-xhs-reward-wired')) {
        rewardBtn.setAttribute('data-xhs-reward-wired', '1');
        rewardBtn.addEventListener('click', function () {
          try {
            if (typeof root.xhsOpenReward === 'function') root.xhsOpenReward();
            else if (root.XhsRewardSession && typeof root.XhsRewardSession.open === 'function') {
              root.XhsRewardSession.open();
            }
          } catch (eR) {}
        });
      }
    }
    mounted = true;
  }

  function syncPrimaryBtn() {
    var btn = document.getElementById('rankShareComment');
    if (!btn) return;
    var mode = (lastPayload && lastPayload.primary) || 'comment';
    if (mode === 'friend') {
      btn.textContent = '发送给朋友';
      btn.setAttribute('aria-label', '发送给朋友');
    } else {
      btn.textContent = '晒到评论区';
      btn.setAttribute('aria-label', '晒到评论区');
    }
  }

  function showOverlay(url, emotion) {
    var ov = document.getElementById('rankShareOv');
    var img = document.getElementById('rankShareImg');
    var title = document.getElementById('rankShareTitle');
    if (!ov || !img) return;
    if (closeTimer) { clearTimeout(closeTimer); closeTimer = 0; }
    img.src = url || '';
    if (title) title.textContent = emotion || '这成绩拿出来晒晒';
    syncPrimaryBtn();
    ov.classList.add('show');
    ov.setAttribute('aria-hidden', 'false');
  }

  function open(raw) {
    ensureDom();
    var payload = normalize(raw || {});
    if (!(payload.score > 0) && !(payload.scoreText && payload.scoreText !== '0')) {
      toast(payload.emptyToast || '先出成绩再来晒排名');
      return;
    }
    payload.primary = 'comment';
    payload.shareType = 'image';
    function show() {
      var url = render(payload);
      showOverlay(url, payload.emotion);
    }
    loadAssets().then(show).catch(show);
  }

  /**
   * 通用分享 Dialog：与晒排名同一壳，主按钮可切「发送给朋友」或「晒到评论区」。
   * opts: { dataUrl, emotion, caption, noteTitle, fileName, toolName,
   *         primary: 'friend'|'comment', shareType: 'card'|'image' }
   */
  function openPoster(opts) {
    opts = opts || {};
    ensureDom();
    var dataUrl = opts.dataUrl || opts.url || '';
    if (!dataUrl && opts.primary !== 'friend' && opts.shareType !== 'card') {
      toast(opts.emptyToast || '海报还没好，稍后再试');
      return;
    }
    var tool = opts.toolName || '小工具';
    var caption = opts.caption || opts.content || ('我在「' + tool + '」里玩，你也来试试');
    var emotion = opts.emotion || opts.title || '这成绩拿出来晒晒';
    var noteTitle = opts.noteTitle || String(emotion).slice(0, 20);
    var primary = opts.primary === 'friend' ? 'friend' : 'comment';
    var shareType = opts.shareType === 'card' ? 'card' : 'image';
    lastUrl = dataUrl || '';
    lastPayload = {
      toolName: tool,
      caption: String(caption).slice(0, 1000),
      emotion: emotion,
      noteTitle: String(noteTitle).slice(0, 20),
      fileName: opts.fileName || (tool + '-分享.jpg'),
      primary: primary,
      shareType: shareType,
      rank: 0,
      score: 0,
      scoreText: '',
      period: '',
      periodKey: ''
    };
    showOverlay(dataUrl, emotion);
  }

  function close() {
    var ov = document.getElementById('rankShareOv');
    if (!ov) return;
    if (closeTimer) { clearTimeout(closeTimer); closeTimer = 0; }
    ov.classList.remove('show');
    ov.setAttribute('aria-hidden', 'true');
  }

  function dataUrlToFile(dataUrl, name) {
    var arr = dataUrl.split(',');
    var mime = (arr[0].match(/:(.*?);/) || [])[1] || 'image/png';
    var bstr = atob(arr[1]);
    var n = bstr.length;
    var u8 = new Uint8Array(n);
    while (n--) u8[n] = bstr.charCodeAt(n);
    return new File([u8], name || 'rank.png', { type: mime });
  }

  function toTempPath(dataUrl) {
    var C = Cap();
    if (C && C.toTempPath) return C.toTempPath(dataUrl);
    var bridge = root.xhs && root.xhs.miniTool;
    if (bridge && typeof bridge.writeTempFile === 'function') {
      return Promise.resolve(bridge.writeTempFile({ data: dataUrl })).then(function (res) {
        return (res && (res.filePath || res.path)) || '';
      });
    }
    return Promise.resolve('');
  }

  function shareFriend() {
    var mt = root.xhs && root.xhs.miniTool;
    if (!mt || typeof mt.share !== 'function') {
      toast('当前环境暂不支持发送给朋友（需 App 9.53+ 全屏）', 2400);
      return;
    }
    var shareType = (lastPayload && lastPayload.shareType) || 'card';
    var opts = { type: shareType === 'image' ? 'image' : 'card' };
    function go(resource) {
      if (opts.type === 'image') {
        if (!resource) { toast('海报还没好，稍后再试'); return; }
        opts.image_resource = resource;
      }
      Promise.resolve(mt.share(opts))
        .then(function () { toast('已打开分享', 1600); })
        .catch(function (err) {
          var code = err && err.errCode;
          if (code === 15502) toast('请在全屏小工具内分享，或稍后再试', 2200);
          else if (code === 15503) toast('今天分享次数用完了', 2200);
          else toast('分享失败，可先存图或发笔记', 2200);
        });
    }
    if (opts.type !== 'image') {
      go('');
      return;
    }
    // image 模式：优先临时文件路径，否则直接 data URL
    toTempPath(lastUrl).then(function (path) {
      go(path || lastUrl);
    }).catch(function () { go(lastUrl); });
  }

  function sharePrimary() {
    if (lastPayload && lastPayload.primary === 'friend') {
      shareFriend();
      return;
    }
    shareComment();
  }

  function shareComment() {
    if (!lastUrl) { open(lastPayload || {}); return; }
    var text = (lastPayload && lastPayload.caption) || '';
    var snap = { page: 'rank', period: lastPayload && lastPayload.periodKey, rank: lastPayload && lastPayload.rank };
    var C = Cap();
    var mt = root.xhs && root.xhs.miniTool;
    // 评论区只走 interactionOpenApi(post_comment)，绝不走 postNote；关小工具是官方预期
    function invokeComment(payload, saveToAlbum) {
      if (C && typeof C.call === 'function') {
        return C.call('interactionOpenApi', { payload: payload, saveToAlbum: !!saveToAlbum });
      }
      if (mt && typeof mt.interactionOpenApi === 'function') {
        return Promise.resolve(mt.interactionOpenApi({ payload: payload, saveToAlbum: !!saveToAlbum }));
      }
      return Promise.reject(new Error('interactionOpenApi:unsupported'));
    }
    if (!(C && typeof C.call === 'function') && !(mt && typeof mt.interactionOpenApi === 'function')) {
      toast('当前预览不支持发评论，请先存图或发笔记', 2200);
      return;
    }
    toTempPath(lastUrl).then(function (path) {
      var payload = { action: 'post_comment', content: text };
      var hasMedia = !!path;
      if (hasMedia) payload.media_bean = [{ media_type: 'image', cover_image_url: path }];
      try {
        var s = JSON.stringify(snap);
        if (s && s.length <= 2048) payload.miniToolSnapshotInfo = s;
      } catch (e) {}
      // 无本地句柄时不带 media、不存相册，避免「工具关了但评论没起来」
      return invokeComment(payload, hasMedia);
    }).then(function () {}).catch(function () { toast('拉起评论区失败，可先存图或发笔记', 2200); });
  }

  function shareNote() {
    if (!lastUrl) open(lastPayload || {});
    if (!lastUrl) { toast('生成海报失败'); return; }
    var text = (lastPayload && lastPayload.caption) || '';
    var title = (lastPayload && lastPayload.noteTitle) || (function () {
      var p = lastPayload || {};
      var t = p.rank > 0
        ? (p.toolName + p.period + '第' + p.rank + '名')
        : (p.toolName + (p.scoreText || ''));
      return String(t).slice(0, 20);
    })();
    var C = Cap();
    var mt = root.xhs && root.xhs.miniTool;
    var opts = { dataUrl: lastUrl, title: title, content: text };

    // 发笔记必须走 postNote（兼容 Cap.note.post / Cap.postNote / 原生 bridge）
    if (C && C.note && typeof C.note.post === 'function') {
      C.note.post(opts)
        .then(function () { toast('已打开发布页', 1800); })
        .catch(function (err) { toast((C.note.hint && C.note.hint(err)) || '打开发布页失败', 2200); });
      return;
    }
    if (C && typeof C.postNote === 'function') {
      Promise.resolve(C.postNote(opts))
        .then(function () { toast('已打开发布页', 1800); })
        .catch(function () { toast('打开发布页失败', 2200); });
      return;
    }
    function sendPostNote(url) {
      var payload = { title: title, content: text, pageType: 'photo_publish' };
      if (url) payload.mediaInfo = { image_resources: [{ url: url }] };
      if (C && typeof C.call === 'function') return C.call('postNote', payload);
      if (mt && typeof mt.postNote === 'function') return Promise.resolve(mt.postNote(payload));
      return Promise.reject(new Error('postNote:unsupported'));
    }
    if ((C && typeof C.call === 'function') || (mt && typeof mt.postNote === 'function')) {
      toTempPath(lastUrl).then(function (path) {
        return sendPostNote(path || lastUrl);
      }).then(function () { toast('已打开发布页', 1800); })
        .catch(function () { toast('打开发布页失败', 2200); });
      return;
    }
    try {
      var file = dataUrlToFile(lastUrl, (lastPayload && lastPayload.fileName) || '榜战报.jpg');
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        navigator.share({ files: [file], text: text }).catch(function () {});
        return;
      }
    } catch (e) {}
    var a = document.createElement('a');
    a.href = lastUrl; a.download = (lastPayload && lastPayload.fileName) || '榜战报.jpg';
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    toast('图片已保存，去小红书发布吧', 2200);
  }

  function savePoster() {
    if (!lastUrl) open(lastPayload || {});
    if (!lastUrl) { toast('生成海报失败'); return; }
    var bridge = root.xhs && root.xhs.miniTool;
    if (bridge && typeof bridge.writeTempFile === 'function') {
      Promise.resolve(bridge.writeTempFile({ data: lastUrl })).then(function (res) {
        return bridge.saveImageToPhotosAlbum({ filePath: res.filePath });
      }).then(function () { toast('已保存到相册'); })
        .catch(function () { toast('保存失败，请检查相册权限后重试', 2200); });
      return;
    }
    var a = document.createElement('a');
    a.href = lastUrl; a.download = (lastPayload && lastPayload.fileName) || '榜战报.png';
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    toast('图片已生成');
  }

  function configure(opts) {
    if (!opts) return api;
    if (opts.assetBase) CFG.assetBase = opts.assetBase;
    if (opts.Cap) CFG.Cap = opts.Cap;
    if (opts.toast) CFG.toast = opts.toast;
    wait = null;
    return api;
  }

  /** 在榜页头插入「晒排名」按钮（幂等） */
  function mountButton(parent, opts) {
    opts = opts || {};
    ensureDom();
    if (!parent) return null;
    var id = opts.id || 'boardShareBtn';
    var existed = document.getElementById(id);
    if (existed) return existed;
    var btn = document.createElement(opts.tag || 'button');
    btn.type = 'button';
    btn.id = id;
    btn.className = opts.className || 'rank-share-entry';
    btn.setAttribute('aria-label', '晒排名');
    btn.textContent = opts.label || '晒排名';
    if (!document.getElementById('rankShareEntryStyle')) {
      var st = document.createElement('style');
      st.id = 'rankShareEntryStyle';
      st.textContent = '.rank-share-entry{flex:0 0 auto;min-height:36px;padding:6px 12px;border:0;border-radius:12px;font-size:13px;font-weight:900;color:#fff8ef;background:#ff6f8f;box-shadow:0 0 0 2px #5b3a2e,0 3px 0 2px #5b3a2e;cursor:pointer;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none;}';
      document.head.appendChild(st);
    }
    btn.addEventListener('click', function () {
      var payload = typeof opts.getPayload === 'function' ? opts.getPayload() : opts.payload;
      if (!payload) { toast('先出成绩再来晒排名'); return; }
      open(payload);
    });
    parent.appendChild(btn);
    return btn;
  }

  var api = {
    configure: configure,
    open: open,
    openPoster: openPoster,
    close: close,
    render: render,
    ensureDom: ensureDom,
    mountButton: mountButton,
    loadAssets: loadAssets,
    lastUrl: function () { return lastUrl; },
    lastPayload: function () { return lastPayload; }
  };

  root.RankShare = api;
})(typeof window !== 'undefined' ? window : this);
