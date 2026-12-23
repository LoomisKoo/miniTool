// 《连夜偷甘蔗》v9 启动与交互胶水层（暗夜月光统一UI · 6位地域角色 · 4大付费模式 · 道具贝塞尔飞入动效 · 零遮挡结算演出）
(function () {
  const { StealCaneGame, sound, CONFIG, renderSharePosterToCanvas } = window.StealCane;
  const appShell = document.querySelector('.app-shell');
  const canvas = document.getElementById('gameCanvas');
  const hudCharAvatar = document.getElementById('hudCharAvatar');
  const hudCharName = document.getElementById('hudCharName');
  const hudCarry = document.getElementById('hudCarry');
  const hudValue = document.getElementById('hudValue');
  const hudProfit = document.getElementById('hudProfit');
  const stageBtn = document.getElementById('stageBtn');
  const bannerToast = document.getElementById('bannerToast');
  const buffBar = document.getElementById('buffBar');
  const flyLayer = document.getElementById('flyLayer');
  const joystickZone = document.getElementById('joystickZone');
  const joyKnob = document.getElementById('joyKnob');
  const chopBtn = document.getElementById('chopBtn');
  const chopLabel = document.getElementById('chopLabel');
  const skillBtn = document.getElementById('skillBtn');
  const skillIconWrap = document.getElementById('skillIconWrap');
  const skillSubLabel = document.getElementById('skillSubLabel');
  const skillCdMask = document.getElementById('skillCdMask');
  const sausageBtn = document.getElementById('sausageBtn');
  const sausageLabel = document.getElementById('sausageLabel');
  const charBtn = document.getElementById('charBtn');
  const charModal = document.getElementById('charModal');
  const closeCharBtn = document.getElementById('closeCharBtn');
  const charGrid = document.getElementById('charGrid');
  const stageModal = document.getElementById('stageModal');
  const closeStageBtn = document.getElementById('closeStageBtn');
  const stageList = document.getElementById('stageList');
  const resultModal = document.getElementById('resultModal');
  const posterCanvas = document.getElementById('posterCanvas');
  const replayBtn = document.getElementById('replayBtn');
  const modalTip = document.getElementById('modalTip');

  let bannerTimer = null;
  let prevSkillCooling = false;
  let flashTimer = null;
  let joyReturnTimer = null;
  let lastSkillIconChar = null;

  const SKILL_ICONS = {
    aqiang: `<svg viewBox="0 0 64 64" fill="none"><path d="M38 6L14 35h15l-5 23 26-30H35l3-22z" fill="#ffe46b" stroke="#182a3a" stroke-width="3.8" stroke-linejoin="round"/><path d="M8 22h11M6 31h8" stroke="#fff8d6" stroke-width="3.5" stroke-linecap="round"/></svg>`,
    dongli: `<svg viewBox="0 0 64 64" fill="none"><path d="M12 25h12l18-11v36L24 39H12a4 4 0 01-4-4v-6a4 4 0 014-4z" fill="#ff8a9e" stroke="#182a3a" stroke-width="3.6" stroke-linejoin="round"/><path d="M47 22c4 4 4 16 0 20M53 16c7 7 7 25 0 32" stroke="#ffe58f" stroke-width="3.8" stroke-linecap="round"/></svg>`,
    weila: `<svg viewBox="0 0 64 64" fill="none"><path d="M44 16c4 10 1 25-11 33-8 5-17 4-21-1 9-1 14-6 17-14 3-7 3-13 6-18 3-2 7-2 9 0z" fill="#ff6647" stroke="#182a3a" stroke-width="3.6" stroke-linejoin="round"/><path d="M41 16c2-5 6-8 11-7" stroke="#6ee79a" stroke-width="4" stroke-linecap="round"/><circle cx="20" cy="22" r="5" fill="#ffd88a" opacity="0.85"/><circle cx="14" cy="31" r="3.5" fill="#ffb085" opacity="0.8"/></svg>`,
    xiaomei: `<svg viewBox="0 0 64 64" fill="none"><path d="M46 12C29 12 16 24 16 40c0 5 1 9 3 12 5-12 15-21 29-24 2-6 1-12-2-16z" fill="#7ef29a" stroke="#142b22" stroke-width="3.8" stroke-linejoin="round"/><path d="M16 48l-6 8" stroke="#d9a05b" stroke-width="5.5" stroke-linecap="round"/><path d="M46 38l3 6 6 3-6 3-3 6-3-6-6-3 6-3 3-6z" fill="#fff7c2" stroke="#182a3a" stroke-width="2" stroke-linejoin="round"/></svg>`,
    panghu: `<svg viewBox="0 0 64 64" fill="none"><g transform="rotate(-32 32 32)"><rect x="10" y="23" width="44" height="18" rx="9" fill="#ff7f63" stroke="#182a3a" stroke-width="3.8"/><path d="M22 25v14M32 25v14M42 25v14" stroke="#ffd7b5" stroke-width="2.8" stroke-linecap="round"/></g><path d="M48 10l2.5 5 5 2.5-5 2.5-2.5 5-2.5-5-5-2.5 5-2.5L48 10z" fill="#ffe885" stroke="#182a3a" stroke-width="2"/></svg>`,
    laoliu: `<svg viewBox="0 0 64 64" fill="none"><path d="M24 54V16M40 54V20" stroke="#6ee79a" stroke-width="9" stroke-linecap="round"/><path d="M19 30h10M19 42h10M35 34h10M35 45h10" stroke="#e9ffcf" stroke-width="2.8" stroke-linecap="round"/><path d="M24 20C14 14 10 10 8 15c3 4 8 8 16 8zM40 22c10-6 14-10 16-5-3 4-8 8-16 8z" fill="#9ef7b0" stroke="#142b22" stroke-width="2.6" stroke-linejoin="round"/></svg>`,
    marcus: `<svg viewBox="0 0 64 64" fill="none"><circle cx="32" cy="32" r="22" fill="#4de1c1" stroke="#142b22" stroke-width="3.8"/><path d="M10 32h44M32 10v44M17 17c8 8 8 22 0 30M47 17c-8 8-8 22 0 30" stroke="#142b22" stroke-width="3" stroke-linecap="round"/></svg>`,
    zoe: `<svg viewBox="0 0 64 64" fill="none"><path d="M24 44V16l26-6v28" stroke="#ff82a9" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="18" cy="46" r="8" fill="#ffe58f" stroke="#182a3a" stroke-width="3.2"/><circle cx="44" cy="40" r="8" fill="#ff82a9" stroke="#182a3a" stroke-width="3.2"/></svg>`,
    leo: `<svg viewBox="0 0 64 64" fill="none"><path d="M12 24h28c6 0 10-4 10-9s-4-8-9-8" stroke="#a8d672" stroke-width="4.5" stroke-linecap="round"/><path d="M8 35h38c6 0 10 4 10 9s-4 8-9 8" stroke="#ffe58f" stroke-width="4.5" stroke-linecap="round"/><path d="M16 46h20" stroke="#a8d672" stroke-width="4" stroke-linecap="round"/></svg>`,
    claire: `<svg viewBox="0 0 64 64" fill="none"><rect x="10" y="20" width="44" height="30" rx="8" fill="#c7a4ff" stroke="#182a3a" stroke-width="3.6"/><path d="M22 20l4-7h12l4 7" fill="#ffe58f" stroke="#182a3a" stroke-width="3.2" stroke-linejoin="round"/><circle cx="32" cy="35" r="9" fill="#182a3a" stroke="#fff6d6" stroke-width="3"/><circle cx="46" cy="27" r="2.8" fill="#ffe58f"/></svg>`,
  };

  function followBlocked() {
    return !!(window.StealCanePlaybook && window.StealCanePlaybook.isFollowBlocked && window.StealCanePlaybook.isFollowBlocked());
  }

  function pulseButton(el, cls, ms = 480) {
    if (!el) return;
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
    setTimeout(() => el.classList.remove(cls), ms);
  }

  // 拾取道具贝塞尔曲线飞入动效（火腿肠飞向右下角肠按钮；镰刀/人字拖飞向左上 Buff 栏）
  function animatePropFlyIn({ type, screenX, screenY, cfg }) {
    if (!flyLayer || !cfg || !cfg.icon) return;
    const shellRect = appShell.getBoundingClientRect();
    const targetEl = type === 'sausage' ? sausageBtn : buffBar;
    const tRect = targetEl.getBoundingClientRect();

    const startX = Math.max(24, Math.min(shellRect.width - 24, screenX));
    const startY = Math.max(60, Math.min(shellRect.height - 60, screenY));
    const endX = (tRect.left - shellRect.left) + tRect.width * 0.5;
    const endY = (tRect.top - shellRect.top) + (type === 'sausage' ? tRect.height * 0.5 : 14);

    const ctrlX = (startX + endX) * 0.5 + (type === 'sausage' ? 48 : -42);
    const ctrlY = Math.min(startY, endY) - 90;

    const img = document.createElement('img');
    img.src = cfg.icon;
    img.className = 'fly-prop-item';
    img.style.left = '0px';
    img.style.top = '0px';
    flyLayer.appendChild(img);

    const dur = 460;
    const t0 = performance.now();
    function step(now) {
      const p = Math.min(1, (now - t0) / dur);
      const ease = 1 - Math.pow(1 - p, 2.4);
      const inv = 1 - ease;
      const x = inv * inv * startX + 2 * inv * ease * ctrlX + ease * ease * endX;
      const y = inv * inv * startY + 2 * inv * ease * ctrlY + ease * ease * endY;
      const scale = p < 0.25 ? 0.8 + (p / 0.25) * 0.45 : 1.25 - ((p - 0.25) / 0.75) * 0.65;
      img.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${scale.toFixed(2)}) rotate(${(ease * 360).toFixed(0)}deg)`;
      img.style.opacity = p > 0.82 ? String(Math.max(0, 1 - (p - 0.82) / 0.18)) : '1';
      if (p < 1) {
        requestAnimationFrame(step);
      } else {
        img.remove();
        if (type === 'sausage') pulseButton(sausageBtn, 'receive-bounce', 520);
        else pulseButton(buffBar, 'receive-flash', 420);
      }
    }
    requestAnimationFrame(step);
  }

  let joyPointerId = null;
  let chopPointerId = null;

  function forceReleaseControls() {
    joyPointerId = null;
    chopPointerId = null;
    chopBtn.classList.remove('holding');
    joystickZone.classList.remove('floating', 'returning');
    joystickZone.style.left = '';
    joystickZone.style.top = '';
    joystickZone.style.bottom = '';
    joyKnob.style.transform = 'translate(0px, 0px)';
    game.setJoystickVector(0, 0, false);
    game.setChopHeld(false);
  }

  const hudCache = {
    avatar: '',
    charName: '',
    carryText: '',
    bagFull: null,
    valueText: '',
    profitText: '',
    netPos: null,
    stageText: '',
    canChop: null,
    chopLabel: '',
    skillSub: '',
    cooling: null,
    skillActive: null,
    cdPct: '',
    cdText: '',
    sausageText: '',
    sausageEmpty: null,
    buffHtml: null,
  };

  const game = new StealCaneGame(canvas, {
    onHudUpdate(snap) {
      if (hudCache.avatar !== snap.char.avatar) {
        hudCache.avatar = snap.char.avatar;
        hudCharAvatar.src = snap.char.avatar;
      }
      if (hudCache.charName !== snap.char.name) {
        hudCache.charName = snap.char.name;
        hudCharName.textContent = snap.char.name;
      }
      const carryText = `${snap.carriedCount}/${snap.maxCarry}`;
      if (hudCache.carryText !== carryText) {
        hudCache.carryText = carryText;
        hudCarry.textContent = carryText;
      }
      if (hudCache.bagFull !== snap.bagFull) {
        hudCache.bagFull = snap.bagFull;
        hudCarry.classList.toggle('full', snap.bagFull);
        chopBtn.classList.toggle('bag-full', snap.bagFull);
      }

      const money = (n) => {
        const v = Math.abs(Number(n) || 0);
        return Number.isInteger(v) ? String(v) : v.toFixed(1);
      };
      const valueText = `¥${money(snap.totalValue)}`;
      if (hudCache.valueText !== valueText) {
        hudCache.valueText = valueText;
        hudValue.textContent = valueText;
      }
      const net = snap.netProfit;
      const profitText = net >= 0 ? `+¥${money(net)}` : `-¥${money(net)}`;
      if (hudCache.profitText !== profitText) {
        hudCache.profitText = profitText;
        hudProfit.textContent = profitText;
      }
      const netPos = net >= 0;
      if (hudCache.netPos !== netPos) {
        hudCache.netPos = netPos;
        hudProfit.classList.toggle('profit', netPos);
        hudProfit.classList.toggle('loss', !netPos);
      }

      const stageText = `${snap.stage.name} ▾`;
      if (hudCache.stageText !== stageText) {
        hudCache.stageText = stageText;
        stageBtn.textContent = stageText;
      }

      if (hudCache.canChop !== snap.canChop) {
        hudCache.canChop = snap.canChop;
        chopBtn.classList.toggle('ready', snap.canChop);
      }
      const nextChopLabel = snap.bagFull ? '回据点存' : snap.canChop ? '按住砍!' : '砍甘蔗';
      if (hudCache.chopLabel !== nextChopLabel) {
        hudCache.chopLabel = nextChopLabel;
        chopLabel.textContent = nextChopLabel;
      }

      if (lastSkillIconChar !== snap.char.id) {
        lastSkillIconChar = snap.char.id;
        skillIconWrap.innerHTML = SKILL_ICONS[snap.char.id] || SKILL_ICONS.aqiang;
        skillBtn.setAttribute('aria-label', `${snap.char.skillName}：${snap.char.skillDesc}`);
      }
      const cooling = snap.skillCd > 0.05;
      const isSkillActive = snap.skillActive > 0.05;
      const nextSkillSub = cooling
        ? `冷却${Math.ceil(snap.skillCd)}s`
        : isSkillActive
          ? `${snap.char.skillName} ${snap.skillActive.toFixed(1)}s`
          : (snap.char.skillName || '绝活');
      if (hudCache.skillSub !== nextSkillSub) {
        hudCache.skillSub = nextSkillSub;
        skillSubLabel.textContent = nextSkillSub;
      }
      if (hudCache.cooling !== cooling) {
        hudCache.cooling = cooling;
        skillBtn.classList.toggle('cooling', cooling);
      }
      if (hudCache.skillActive !== isSkillActive) {
        hudCache.skillActive = isSkillActive;
        skillBtn.classList.toggle('active', isSkillActive);
      }
      if (cooling) {
        const maxCd = Math.max(1, snap.skillMaxCd || snap.char.skillCooldown || 10);
        const pct = `${Math.max(0, Math.min(100, (snap.skillCd / maxCd) * 100)).toFixed(1)}%`;
        const cdText = `${Math.ceil(snap.skillCd)}s`;
        if (hudCache.cdPct !== pct) {
          hudCache.cdPct = pct;
          skillCdMask.style.setProperty('--cd-pct', pct);
        }
        if (hudCache.cdText !== cdText) {
          hudCache.cdText = cdText;
          skillCdMask.textContent = cdText;
        }
      } else if (prevSkillCooling) {
        hudCache.cdPct = '0%';
        skillCdMask.style.setProperty('--cd-pct', '0%');
        skillBtn.classList.remove('cd-ready-flash');
        void skillBtn.offsetWidth;
        skillBtn.classList.add('cd-ready-flash');
        clearTimeout(flashTimer);
        flashTimer = setTimeout(() => skillBtn.classList.remove('cd-ready-flash'), 750);
      }
      prevSkillCooling = cooling;

      const sausageText = `诱狗5s ×${snap.sausages}`;
      if (hudCache.sausageText !== sausageText) {
        hudCache.sausageText = sausageText;
        sausageLabel.textContent = sausageText;
      }
      const sausageEmpty = snap.sausages <= 0;
      if (hudCache.sausageEmpty !== sausageEmpty) {
        hudCache.sausageEmpty = sausageEmpty;
        sausageBtn.classList.toggle('empty', sausageEmpty);
      }

      const buffHtml = [];
      if (snap.bagFull) {
        buffHtml.push(`<div class="buff-tag warn">背满${snap.maxCarry}根！沿虚线去外围据点卸货</div>`);
      }
      if (isSkillActive) {
        buffHtml.push(`<div class="buff-tag gold">${snap.char.skillName} · ${snap.char.skillShort}<span class="buff-time">${snap.skillActive.toFixed(1)}s</span></div>`);
      }
      if (snap.buffs.sickle > 0) {
        const sc = CONFIG.PROPS.sickle;
        buffHtml.push(`<div class="buff-tag gold"><img class="buff-icon" src="${sc.icon}" alt="" />${sc.shortEffect}<span class="buff-time">${snap.buffs.sickle.toFixed(1)}s</span></div>`);
      }
      if (snap.buffs.slipper > 0) {
        const sl = CONFIG.PROPS.slipper;
        buffHtml.push(`<div class="buff-tag"><img class="buff-icon" src="${sl.icon}" alt="" />${sl.shortEffect}<span class="buff-time">${snap.buffs.slipper.toFixed(1)}s</span></div>`);
      }
      const nextBuffHtml = buffHtml.join('');
      if (hudCache.buffHtml !== nextBuffHtml) {
        hudCache.buffHtml = nextBuffHtml;
        buffBar.innerHTML = nextBuffHtml;
      }
    },
    onBanner(msg) {
      bannerToast.textContent = msg;
      bannerToast.classList.add('show');
      clearTimeout(bannerTimer);
      bannerTimer = setTimeout(() => bannerToast.classList.remove('show'), 3400);
    },
    onPropPickup(info) {
      animatePropFlyIn(info);
    },
    onSkillCast() {
      pulseButton(skillBtn, 'cast-bounce', 400);
    },
    onSausageThrown() {
      pulseButton(sausageBtn, 'throw-bounce', 380);
    },
    onStateChange(st, result) {
      if (st === 'playing' || st === 'ready') {
        appShell.classList.remove('controls-hidden');
        if (resultModal.hidden) resultModal.hidden = false;
        if (resultModal.classList.contains('hidden') || resultModal.classList.contains('open') || resultModal.classList.contains('is-closing')) {
          resultModal.classList.remove('hidden', 'open', 'is-closing');
        }
        prevSkillCooling = false;
        skillBtn.classList.remove('cd-ready-flash');
      } else if (st === 'climax') {
        appShell.classList.add('controls-hidden');
        bannerToast.classList.remove('show');
        forceReleaseControls();
      } else if (st === 'ended' && result) {
        try {
          renderSharePosterToCanvas(posterCanvas, result, result.bgImg, result.charSheetImg, result.dogSheetImg, result.caughtSpriteImg);
        } catch (e) {}
        if (window.StealCanePlaybook) window.StealCanePlaybook.onEnded(result);
        const isWeb = document.documentElement.classList.contains('platform-web');
        if (!isWeb && window.XhsAppBind && typeof window.XhsAppBind.openShare === 'function') {
          window.XhsAppBind.openShare();
        } else {
          if (resultModal.hidden) resultModal.hidden = false;
          resultModal.classList.remove('hidden', 'is-closing');
          resultModal.classList.add('open');
        }
      }
      if (window.StealCanePlaybook) window.StealCanePlaybook.onState(st);
    },
  });
  window.__stealCaneGame = game;
  window.__stealCaneSound = sound;

  window.xhsRestartGame = () => {
    if (followBlocked()) return;
    charModal.classList.remove('open');
    stageModal.classList.remove('open');
    if (resultModal.hidden) resultModal.hidden = false;
    if (resultModal.classList.contains('hidden') || resultModal.classList.contains('open') || resultModal.classList.contains('is-closing')) {
      resultModal.classList.remove('hidden', 'open', 'is-closing');
    }
    appShell.classList.remove('controls-hidden');
    if (window.StealCanePlaybook) window.StealCanePlaybook.closeRank();
    game.restartGame();
  };

  function renderCharCards() {
    const PB = window.StealCanePlaybook;
    charGrid.innerHTML = CONFIG.CHARACTERS.map((c) => {
      const parts = c.region.split(' · ');
      const area = parts[0] || c.region;
      const dialect = parts[1] || '';
      const locked = PB && !PB.isCharUnlocked(c.id);
      return `
      <div class="char-card ${game.selectedCharId === c.id ? 'selected' : ''} ${locked ? 'locked' : ''}" data-char="${c.id}">
        ${locked ? '<span class="lock-mark">锁</span>' : ''}
        <div class="char-avatar-col">
          <img src="${c.avatar}" alt="${c.name}" />
          <span class="c-region">${area}</span>
        </div>
        <div class="char-info-col">
          <div class="char-head-row">
            <span class="c-name">${c.name}</span>
            <span class="c-carry">背${c.maxCarry}根${dialect ? ' · ' + dialect : ''}</span>
          </div>
          <div class="c-passive">被动：${c.passive}</div>
          <div class="c-skill"><strong>绝活·${c.skillName}</strong>：${c.skillDesc}</div>
        </div>
      </div>
    `;
    }).join('');
    charGrid.querySelectorAll('.char-card').forEach((el) => {
      el.addEventListener('click', () => {
        sound.unlock();
        sound.playPickupProp();
        const id = el.dataset.char;
        if (PB && !PB.isCharUnlocked(id)) {
          PB.openGateDialog(id);
          return;
        }
        game.selectCharacter(id);
        if (PB) PB.rememberPick(id, game.selectedStageId);
        renderCharCards();
        charModal.classList.remove('open');
      });
    });
  }
  window.__stealCaneRenderChars = renderCharCards;

  function renderStageCards() {
    stageList.innerHTML = CONFIG.STAGES.map((s) => {
      const bossChips = (s.bossIds || ['shushu']).map((bid) => {
        const b = CONFIG.BOSSES[bid] || CONFIG.BOSSES.shushu;
        return `<span class="stage-boss-chip"><img src="${b.avatar}" alt="${b.name}" />${b.name}·${b.region}</span>`;
      }).join('');
      return `
        <div class="stage-card ${game.selectedStageId === s.id ? 'selected' : ''}" data-stage="${s.id}">
          <div class="stage-top">
            <strong>${s.name}</strong>
            <span class="stage-fee-pill">门票 ¥${s.entryFee}</span>
          </div>
          <div class="stage-bosses">${bossChips}</div>
          <div class="stage-desc">${s.desc}</div>
        </div>
      `;
    }).join('');
    stageList.querySelectorAll('.stage-card').forEach((el) => {
      el.addEventListener('click', () => {
        sound.unlock();
        sound.playPickupProp();
        game.selectStage(el.dataset.stage);
        if (window.StealCanePlaybook) window.StealCanePlaybook.rememberPick(game.selectedCharId, el.dataset.stage);
        renderStageCards();
        stageModal.classList.remove('open');
      });
    });
  }

  renderCharCards();
  renderStageCards();

  const unlockAudio = () => {
    try { sound.unlock(); } catch (_) {}
  };
  // iOS Safari 只有抬手/点击才算有效手势，按下时解锁经常失败
  ['pointerdown', 'pointerup', 'touchstart', 'touchend', 'click', 'keydown'].forEach((ev) => {
    window.addEventListener(ev, unlockAudio, true);
  });

  charBtn.addEventListener('click', () => {
    if (followBlocked()) return;
    renderCharCards();
    charGrid.scrollTop = 0;
    charModal.classList.add('open');
  });
  closeCharBtn.addEventListener('click', () => charModal.classList.remove('open'));
  stageBtn.addEventListener('click', () => { if (followBlocked()) return; renderStageCards(); stageModal.classList.add('open'); });
  closeStageBtn.addEventListener('click', () => stageModal.classList.remove('open'));

  // ==================== 全屏浮动摇杆 ====================
  let joyCenterX = 0;
  let joyCenterY = 0;
  const joySize = 112;
  const joyHalf = joySize / 2;
  const maxKnobR = 34;

  function updateJoyFromClient(clientX, clientY) {
    const dx = clientX - joyCenterX;
    const dy = clientY - joyCenterY;
    const len = Math.hypot(dx, dy);
    const clamped = Math.min(len, maxKnobR);
    const nx = len > 4 ? (dx / len) * (clamped / maxKnobR) : 0;
    const ny = len > 4 ? (dy / len) * (clamped / maxKnobR) : 0;
    joyKnob.style.transform = `translate(${nx * maxKnobR}px, ${ny * maxKnobR}px)`;
    game.setJoystickVector(nx, ny, true);
  }

  function isInteractiveTarget(target) {
    if (!target || !target.closest) return false;
    return Boolean(
      target.closest(
        'button, .hud-plaque, .phase-row, .action-pad, .modal-backdrop, .rank-screen, .gate-bubble, #xhsChrome, .xhs-chrome, .xhs-sheet, .xhs-modal, .xhs-dialog, .xhs-app-dialog, [data-xhs-ui]'
      )
    );
  }

  appShell.addEventListener('pointerdown', (e) => {
    if (followBlocked()) return;
    if (joyPointerId !== null) return;
    if (game.state === 'climax' || game.state === 'ended') return;
    if (charModal.classList.contains('open') || stageModal.classList.contains('open') || resultModal.classList.contains('open')) return;
    const rankScreen = document.getElementById('rankScreen');
    if (rankScreen && !rankScreen.hidden) return;
    if (isInteractiveTarget(e.target)) return;
    e.preventDefault();
    clearTimeout(joyReturnTimer);
    joyPointerId = e.pointerId;
    const rect = appShell.getBoundingClientRect();
    const localX = Math.max(joyHalf + 6, Math.min(rect.width - joyHalf - 6, e.clientX - rect.left));
    const localY = Math.max(joyHalf + 6, Math.min(rect.height - joyHalf - 6, e.clientY - rect.top));
    joyCenterX = rect.left + localX;
    joyCenterY = rect.top + localY;
    joystickZone.classList.remove('returning');
    joystickZone.classList.add('floating');
    joystickZone.style.bottom = 'auto';
    joystickZone.style.left = `${localX - joyHalf}px`;
    joystickZone.style.top = `${localY - joyHalf}px`;
    joyKnob.style.transform = 'translate(0px, 0px)';
    updateJoyFromClient(e.clientX, e.clientY);
  });

  window.addEventListener('pointermove', (e) => {
    if (e.pointerId !== joyPointerId) return;
    updateJoyFromClient(e.clientX, e.clientY);
  });

  const resetJoy = (e) => {
    if (e.pointerId !== joyPointerId) return;
    joyPointerId = null;
    const rect = appShell.getBoundingClientRect();
    const defLeft = 16;
    const defTop = Math.max(120, rect.height - joySize - 20);
    joystickZone.classList.remove('floating');
    joystickZone.classList.add('returning');
    joystickZone.style.left = `${defLeft}px`;
    joystickZone.style.top = `${defTop}px`;
    joyKnob.style.transform = 'translate(0px, 0px)';
    game.setJoystickVector(0, 0, false);

    clearTimeout(joyReturnTimer);
    joyReturnTimer = setTimeout(() => {
      if (joyPointerId === null) {
        joystickZone.classList.remove('returning');
        joystickZone.style.left = '';
        joystickZone.style.top = '';
        joystickZone.style.bottom = '';
      }
    }, 240);
  };
  window.addEventListener('pointerup', resetJoy);
  window.addEventListener('pointercancel', resetJoy);

  // ==================== 稳定按住连续砍甘蔗（setPointerCapture 防断触） ====================
  const startChop = (e) => {
    if (followBlocked()) return;
    e.preventDefault();
    e.stopPropagation();
    chopPointerId = e.pointerId;
    try { chopBtn.setPointerCapture(e.pointerId); } catch (_) {}
    chopBtn.classList.add('holding');
    game.setChopHeld(true);
  };
  const stopChop = (e) => {
    if (chopPointerId === null) return;
    if (e && e.pointerId !== undefined && e.pointerId !== chopPointerId) return;
    chopPointerId = null;
    chopBtn.classList.remove('holding');
    game.setChopHeld(false);
  };
  chopBtn.addEventListener('pointerdown', startChop);
  chopBtn.addEventListener('contextmenu', (e) => e.preventDefault());
  chopBtn.addEventListener('lostpointercapture', stopChop);
  window.addEventListener('pointerup', stopChop);
  window.addEventListener('pointercancel', stopChop);
  window.addEventListener('blur', () => {
    chopPointerId = null;
    chopBtn.classList.remove('holding');
    game.setChopHeld(false);
  });

  // 多点触控：移动摇杆时另一根手指可直接按技能与火腿肠，不依赖容易在双指下丢失的 click 合成
  let lastSkillPressAt = 0;
  const triggerSkill = (e) => {
    if (followBlocked()) return;
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    const now = performance.now();
    if (now - lastSkillPressAt < 120) return;
    lastSkillPressAt = now;
    game.castSkill();
  };
  skillBtn.addEventListener('pointerdown', triggerSkill);
  skillBtn.addEventListener('contextmenu', (e) => e.preventDefault());

  let lastSausagePressAt = 0;
  const triggerSausage = (e) => {
    if (followBlocked()) return;
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    const now = performance.now();
    if (now - lastSausagePressAt < 120) return;
    lastSausagePressAt = now;
    game.throwSausage();
  };
  sausageBtn.addEventListener('pointerdown', triggerSausage);
  sausageBtn.addEventListener('contextmenu', (e) => e.preventDefault());

  window.addEventListener('keydown', (e) => {
    if (followBlocked()) return;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (game.state === 'ready') game.startGame();
    game.keys.add(e.code);
    if (e.code === 'KeyQ') game.castSkill();
    if (e.code === 'KeyE') game.throwSausage();
  });
  window.addEventListener('keyup', (e) => game.keys.delete(e.code));

  replayBtn.addEventListener('click', () => { if (followBlocked()) return; game.restartGame(); });

  let restoringResult = false;
  const resultModalObserver = new MutationObserver(() => {
    if (restoringResult) return;
    if (resultModal.classList.contains('open')) return;
    const needUnhide = resultModal.hidden;
    const needCleanClass = resultModal.classList.contains('hidden') || resultModal.classList.contains('is-closing');
    const needResetGame = game.state === 'ended' || game.state === 'climax';
    const needShowControls = !needResetGame && appShell.classList.contains('controls-hidden');
    if (!needUnhide && !needCleanClass && !needResetGame && !needShowControls) return;

    restoringResult = true;
    try {
      if (needUnhide) resultModal.hidden = false;
      if (needCleanClass) resultModal.classList.remove('hidden', 'is-closing');
      if (needResetGame) {
        game.returnToReady();
      } else if (needShowControls) {
        appShell.classList.remove('controls-hidden');
      }
      resultModalObserver.takeRecords();
    } finally {
      restoringResult = false;
    }
  });
  resultModalObserver.observe(resultModal, {
    attributes: true,
    attributeFilter: ['class', 'hidden']
  });
})();
