/*! Public web demo: keep play, drop Xiaohongshu publish actions. */
(function () {
  'use strict';

  function toast(msg) {
    var el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { el.classList.remove('show'); }, 1600);
  }

  function saveResultCard() {
    var cv = document.getElementById('cardCv');
    if (!cv) { toast('海报还没好'); return; }
    var data;
    try { data = cv.toDataURL('image/png'); } catch (e) { toast('生成图片失败'); return; }
    var a = document.createElement('a');
    a.href = data;
    a.download = '端水大师.png';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    toast('图片已保存');
  }

  function bindSave() {
    var btn = document.getElementById('saveBtn');
    if (!btn || btn.getAttribute('data-web-demo') === '1') return;
    btn.setAttribute('data-web-demo', '1');
    btn.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopImmediatePropagation();
      saveResultCard();
    }, true);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bindSave);
  else bindSave();
})();
