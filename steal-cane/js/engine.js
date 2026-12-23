// 《连夜偷甘蔗》v9 核心引擎：付费入场模式 · 6位地域角色 · 4位男女老板 · 土狗双层嗅觉圈 · 泡泡道具与飞入动效 · 暗夜零遮挡结算演出
(function (global) {
  const NS = (global.StealCane = global.StealCane || {});

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function dist(ax, ay, bx, by) {
    return Math.hypot(ax - bx, ay - by);
  }

  function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  class StealCaneGame {
    constructor(canvas, uiCallbacks) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.ui = uiCallbacks;

      this.lightCanvas = document.createElement('canvas');
      this.lightCtx = this.lightCanvas.getContext('2d');

      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.viewW = 390;
      this.viewH = 844;

      this.images = {};
      this.loadAssets();

      this.selectedCharId = 'aqiang';
      this.selectedStageId = 'classic';
      this.state = 'ready'; // ready | playing | climax | ended
      this.keys = new Set();
      this.joyVec = { x: 0, y: 0, active: false };
      this.chopHeld = false;

      this.bindResize();
      this.resetWorld();
      this.lastTs = performance.now();
      this.loop = this.loop.bind(this);
      requestAnimationFrame(this.loop);
    }

    loadAssets() {
      const manifest = {
        sheetAqiang: './assets/sheet_aqiang.webp',
        sheetDongli: './assets/sheet_dongli.webp',
        sheetWeila: './assets/sheet_weila.webp',
        sheetXiaomei: './assets/sheet_xiaomei.webp',
        sheetPanghu: './assets/sheet_panghu.webp',
        sheetLaoliu: './assets/sheet_laoliu.webp',
        sheetMarcus: './assets/sheet_marcus.webp',
        sheetZoe: './assets/sheet_zoe.webp',
        sheetLeo: './assets/sheet_leo.webp',
        sheetClaire: './assets/sheet_claire.webp',
        sheetBoss: './assets/sheet_boss.webp',
        sheetBossWang: './assets/sheet_boss_wang.webp',
        sheetBossYao: './assets/sheet_boss_yao.webp',
        sheetBossZhou: './assets/sheet_boss_zhou.webp',
        sheetDog: './assets/sheet_dog.webp',
        caughtAqiang: './assets/caught_aqiang.webp',
        caughtDongli: './assets/caught_dongli.webp',
        caughtWeila: './assets/caught_weila.webp',
        caughtXiaomei: './assets/caught_xiaomei.webp',
        caughtPanghu: './assets/caught_panghu.webp',
        caughtLaoliu: './assets/caught_laoliu.webp',
        caughtMarcus: './assets/caught_marcus.webp',
        caughtZoe: './assets/caught_zoe.webp',
        caughtLeo: './assets/caught_leo.webp',
        caughtClaire: './assets/caught_claire.webp',
        avatarAqiang: './assets/avatar_aqiang.webp',
        avatarDongli: './assets/avatar_dongli.webp',
        avatarWeila: './assets/avatar_weila.webp',
        avatarXiaomei: './assets/avatar_xiaomei.webp',
        avatarPanghu: './assets/avatar_panghu.webp',
        avatarLaoliu: './assets/avatar_laoliu.webp',
        avatarMarcus: './assets/avatar_marcus.webp',
        avatarZoe: './assets/avatar_zoe.webp',
        avatarLeo: './assets/avatar_leo.webp',
        avatarClaire: './assets/avatar_claire.webp',
        avatarBossShushu: './assets/avatar_boss.webp',
        avatarBossWang: './assets/avatar_boss_wang.webp',
        avatarBossYao: './assets/avatar_boss_yao.webp',
        avatarBossZhou: './assets/avatar_boss_zhou.webp',
        propSickle: './assets/prop_sickle.webp?v=q1',
        propSausage: './assets/prop_sausage.webp?v=q1',
        propSlipper: './assets/prop_slipper.webp?v=q1',
        stampBloodProfit: './assets/stamp_blood_profit.webp',
        stampBreakEven: './assets/stamp_break_even.webp',
        stampFailFree: './assets/stamp_fail_free.webp',
        stampLoseTicket: './assets/stamp_lose_ticket.webp',
        stampEmptyCaught: './assets/stamp_empty_caught.webp',
        posterStageBg: './assets/poster_stage_bg.webp?v=q1',
        hideoutShed: './assets/hideout_shed.webp?v=q1',
        hideoutBasket: './assets/hideout_basket.webp?v=q1',
      };
      Object.entries(manifest).forEach(([k, src]) => {
        const img = new Image();
        img.decoding = 'async';
        img.src = src;
        this.images[k] = img;
      });
    }

    bindResize() {
      const resize = () => {
        const rect = this.canvas.parentElement.getBoundingClientRect();
        this.viewW = Math.max(320, Math.floor(rect.width || window.innerWidth));
        this.viewH = Math.max(480, Math.floor(rect.height || window.innerHeight));
        this.canvas.width = Math.floor(this.viewW * this.dpr);
        this.canvas.height = Math.floor(this.viewH * this.dpr);
        this.lightCanvas.width = Math.max(160, Math.floor(this.viewW * 0.5));
        this.lightCanvas.height = Math.max(240, Math.floor(this.viewH * 0.5));
      };
      resize();
      window.addEventListener('resize', resize);
    }

    sayPlayer(voiceScene, textOrPool, duration = 2.6, force = false) {
      const p = this.player;
      if (!p) return;
      const urgent = force || voiceScene === 'chased' || voiceScene === 'skill' || voiceScene === 'stash' || voiceScene === 'heavy' || voiceScene === 'relief';
      // 闲聊被占用时先不换嘴；砍蔗/动作句仍出字，声音由 playCharVoice 自己排队
      if (!urgent && voiceScene === 'idle' && NS.sound.isVoiceBusy(320)) return;
      const text = Array.isArray(textOrPool) ? pick(textOrPool) : textOrPool;
      this.setBubble(p, text, duration);
      if (voiceScene) {
        NS.sound.playCharVoice(p.char.id, voiceScene, p.x, p.y, 960, urgent);
      }
    }

    selectCharacter(charId, announce = true) {
      this.selectedCharId = charId;
      const charCfg = NS.getCharById(charId);
      if (this.player) {
        this.player.char = charCfg;
        this.player.skillCd = 0;
        this.player.skillActive = 0;
        if (announce) {
          this.setBubble(this.player, `${charCfg.name}就位！${charCfg.skillName}已就绪`, 2.2);
        }
      }
      this.ui.onHudUpdate(this.getHudSnapshot());
    }

    selectStage(stageId) {
      this.selectedStageId = stageId;
      this.resetWorld();
      this.state = 'playing';
      NS.sound.unlock();
      NS.sound.startBgm();
      this.ui.onStateChange('playing');
      const st = NS.getStageById(stageId);
      this.ui.onBanner(`已付门票 ¥${st.entryFee} · ${st.name}：被捉前偷到全归你！`);
    }

    resetWorld() {
      const CONFIG = NS.CONFIG;
      const charCfg = NS.getCharById(this.selectedCharId);
      const stageCfg = NS.getStageById(this.selectedStageId);
      this.stage = stageCfg;

      this.shake = 0;
      this.time = 0;
      this.chaseTime = 0;
      this.wasBeingChased = false;
      this.lastChaseMode = 'none';
      this.chaseBurstTime = 0;
      this.reliefCooldown = 0;
      this.caughtBy = null;
      this.caughtByBossId = stageCfg.bossIds[0] || 'shushu';
      this.caughtScenario = null;
      this.climax = null;
      this.dogsSpawnedExtra = false;
      this.fullWarnCooldown = 0;
      this.brokeEven = false;

      this.lightningAlpha = 0;
      this.nextLightningIn = 7 + Math.random() * 5;
      this.rainDrops = [];
      if (stageCfg.rain) {
        for (let i = 0; i < 65; i++) {
          this.rainDrops.push({
            x: Math.random() * this.viewW,
            y: Math.random() * this.viewH,
            len: 12 + Math.random() * 14,
            spd: 460 + Math.random() * 200,
          });
        }
      }

      this.exits = [];

      // 4 处外围【藏蔗据点】全部位于甘蔗林外圈田埂上
      this.hideouts = [
        { id: 'sw', x: 230, y: CONFIG.WORLD_H - 102, r: 62, label: '西南草棚', pulse: 0, stashed: [] },
        { id: 'se', x: CONFIG.WORLD_W - 230, y: CONFIG.WORLD_H - 102, r: 62, label: '东南竹筐', pulse: 0, stashed: [] },
        { id: 'nw', x: 230, y: 86, r: 62, label: '西北草棚', pulse: 0, stashed: [] },
        { id: 'ne', x: CONFIG.WORLD_W - 230, y: 86, r: 62, label: '东北竹筐', pulse: 0, stashed: [] },
      ];
      this.hideout = this.hideouts[0];

      this.player = {
        char: charCfg,
        x: CONFIG.WORLD_W * 0.5,
        y: CONFIG.WORLD_H - 142,
        vx: 0,
        vy: 0,
        facing: 1,
        moving: false,
        animTime: 0,
        stepTimer: 0,
        squatting: false,
        inDenseBed: false,
        wasInDense: false,
        inPuddle: false,
        idleNearCaneTimer: 0,
        idleBanterCooldown: 0,
        chaseBanterCooldown: 0,
        chopping: null,
        chopProgress: 0,
        chopSoundTimer: 0,
        slashAnim: 0,
        slashCount: 0,
        chopLunge: 0,
        spotMeter: 0,
        spotWarned: false,
        carried: [],
        stashed: [],
        byType: { green: 0, purple: 0, gold: 0 },
        buffs: { sickle: 0, slipper: 0 },
        skillCd: 0,
        skillActive: 0,
        skillFlash: 0,
        sausages: 1,
        afterimages: [],
        bubble: { text: pick(CONFIG.CHAR_QUOTES[charCfg.id].start), timer: 3.4 },
      };

      this.beds = [];
      this.canes = [];
      this.puddles = [];
      this.generateStageTerrain(stageCfg);

      this.props = [];
      this.spawnInitialProps();

      this.thrownSausages = [];
      this.ripples = [];
      this.particles = [];
      this.slashes = [];
      this.hitSparks = [];
      this.skillRings = [];
      this.floats = [];
      this.climaxConfetti = [];

      // 按模式配置生成对应的男女地域老板
      const bossIds = stageCfg.bossIds || ['shushu'];
      this.bosses = [];
      bossIds.forEach((bid, idx) => {
        const bx = idx === 0 ? CONFIG.WORLD_W * 0.5 : CONFIG.WORLD_W * 0.78;
        const by = idx === 0 ? 410 : 760;
        this.bosses.push(this.createBoss(bx, by, bid));
      });

      this.dogs = [];
      for (let i = 0; i < stageCfg.dogStart; i++) {
        this.dogs.push(this.createDog(i === 0 ? CONFIG.WORLD_W * 0.3 : CONFIG.WORLD_W * 0.72, 270 + i * 180, i === 0 ? '大黄' : '小黑'));
      }

      this.peer = {
        x: 240,
        y: 920,
        facing: 1,
        animTime: 0,
        state: 'sneak',
        caughtTimer: 0,
        tx: 340,
        ty: 820,
        bubble: { text: '嘘…交了门票可别亏本！', timer: 3.4 },
      };

      const bounds = this.getCameraBounds();
      this.cam = {
        x: clamp(this.player.x - this.viewW * 0.5, bounds.minX, bounds.maxX),
        y: clamp(this.player.y - this.viewH * 0.52, bounds.minY, bounds.maxY),
      };

      NS.sound.stopAllVoices();
      NS.sound.setChaseMode(false);
      NS.sound.setListener(this.player.x, this.player.y);
      this.ui.onHudUpdate(this.getHudSnapshot());
    }

    generateStageTerrain(stageCfg) {
      const CONFIG = NS.CONFIG;
      this.beds = [];
      this.canes = [];
      this.puddles = [];

      if (stageCfg.layout === 'maze') {
        this.beds = [
          { x: 85,  y: 130, w: 690, h: 175 },
          { x: 850, y: 130, w: 265, h: 290 },
          { x: 85,  y: 385, w: 280, h: 280 },
          { x: 435, y: 385, w: 680, h: 185 },
          { x: 85,  y: 745, w: 680, h: 190 },
          { x: 840, y: 650, w: 275, h: 320 },
          { x: 420, y: 1020, w: 695, h: 185 },
          { x: 85,  y: 1020, w: 265, h: 260 },
        ];
      } else if (stageCfg.layout === 'frenzy') {
        this.beds = [
          { x: 355, y: 480, w: 490, h: 460 },
          { x: 85,  y: 135, w: 380, h: 250 },
          { x: 735, y: 135, w: 380, h: 250 },
          { x: 85,  y: 1030, w: 330, h: 240 },
          { x: 785, y: 1030, w: 330, h: 270 },
          { x: 85,  y: 480, w: 200, h: 450 },
          { x: 915, y: 480, w: 200, h: 450 },
        ];
      } else {
        const colXs = [95, 435, 815];
        const colWidths = [275, 315, 290];
        const rowYs = [135, 470, 815, 1140];
        const rowHeights = [255, 265, 250, 200];
        for (let r = 0; r < rowYs.length; r++) {
          for (let c = 0; c < colXs.length; c++) {
            let h = rowHeights[r];
            if (r === 3 && c === 1) h = 155;
            if (r === 3 && c === 0) h = 165;
            this.beds.push({ x: colXs[c], y: rowYs[r], w: colWidths[c], h });
          }
        }
      }

      let idSeq = 0;
      const stepX = 46;
      const stepY = 42;
      for (const bed of this.beds) {
        for (let gy = bed.y + 20; gy < bed.y + bed.h - 12; gy += stepY) {
          for (let gx = bed.x + 22; gx < bed.x + bed.w - 14; gx += stepX) {
            const jx = gx + (Math.random() - 0.5) * 14;
            const jy = gy + (Math.random() - 0.5) * 12;
            if (dist(jx, jy, CONFIG.WORLD_W * 0.5, CONFIG.WORLD_H - 142) < 95) continue;
            if (this.hideouts && this.hideouts.some((h) => dist(jx, jy, h.x, h.y) < 98)) continue;

            const centerDist = dist(jx, jy, CONFIG.WORLD_W * 0.5, CONFIG.WORLD_H * 0.46);
            let type = 'green';
            if (centerDist < 295 && Math.random() < stageCfg.goldRate * 0.58) type = 'gold';
            else if (centerDist < 545 && Math.random() < stageCfg.purpleRate * 0.58) type = 'purple';

            this.canes.push({
              id: idSeq++,
              x: jx,
              y: jy,
              type,
              ripe: true,
              cut: false,
              regrowTimer: 0,
              swaySeed: Math.random() * Math.PI * 2,
              bendX: 0,
              shake: 0,
              height: 56 + Math.random() * 12,
            });
          }
        }
      }

      for (let i = 0; i < stageCfg.puddles; i++) {
        const pt = this.randomPathPoint();
        this.puddles.push({ x: pt.x, y: pt.y, rx: 38 + Math.random() * 18, ry: 22 + Math.random() * 10 });
      }
    }

    createBoss(x, y, bossId = 'shushu') {
      const cfg = NS.getBossById(bossId);
      return {
        bossId: cfg.id,
        cfg,
        name: cfg.name,
        x,
        y,
        angle: Math.PI * 0.5,
        animTime: 0,
        stepTimer: 0,
        state: 'patrol',
        stateTimer: 0,
        slowedTimer: 0,
        tiredCooldown: this.stage ? this.stage.tiredCycle : 12,
        waypoint: this.randomPathPoint(),
        alertTarget: null,
        flashRange: 265,
        flashHalfAngle: 0.43,
        bubble: { text: this.formatBossLine(cfg.id, pick(cfg.quotes.patrol)), timer: 3.4 },
        quoteTimer: 1.6 + Math.random() * 1.8,
      };
    }

    formatBossLine(bossId, tpl) {
      const cid = (this.player && this.player.char && this.player.char.id) || this.selectedCharId || 'aqiang';
      const fee = (this.stage && this.stage.entryFee) || 38;
      return NS.formatBossQuote ? NS.formatBossQuote(tpl, cid, bossId, fee) : tpl;
    }

    setBossBubble(boss, poolOrText, duration = 2.6) {
      const raw = Array.isArray(poolOrText) ? pick(poolOrText) : poolOrText;
      this.setBubble(boss, this.formatBossLine(boss.bossId, raw), duration);
    }

    createDog(x, y, name) {
      return {
        name,
        x,
        y,
        facing: 1,
        animTime: 0,
        pantTimer: 0,
        stamina: 100,
        tiredTimer: 0,
        sausageTimer: 0,
        slowedTimer: 0,
        blindedTimer: 0,
        barkTimer: 0.4,
        patrolBarkTimer: 3.2 + Math.random() * 3.5,
        wasChasing: false,
        lastSmellRange: 300,
        bubble: { text: `汪！${name}来巡田了！`, timer: 2.8 },
      };
    }

    randomPathPoint() {
      const corridorsX = [400, 780, 600, 120, 1080];
      const corridorsY = [425, 770, 1100, 260];
      if (Math.random() < 0.65) {
        return {
          x: pick(corridorsX) + (Math.random() - 0.5) * 40,
          y: 160 + Math.random() * (NS.CONFIG.WORLD_H - 340),
        };
      }
      return {
        x: 120 + Math.random() * (NS.CONFIG.WORLD_W - 240),
        y: pick(corridorsY) + (Math.random() - 0.5) * 35,
      };
    }

    spawnInitialProps() {
      const types = ['sickle', 'sausage', 'slipper', 'sausage'];
      types.forEach((t) => {
        const p = this.randomPathPoint();
        this.props.push({ type: t, x: p.x, y: p.y, bob: Math.random() * 6 });
      });
    }

    startGame() {
      NS.sound.unlock();
      NS.sound.startBgm();
      if (this.state === 'ended' || this.state === 'climax') {
        this.resetWorld();
      }
      this.state = 'playing';
      this.ui.onStateChange('playing');
    }

    returnToReady() {
      this.resetWorld();
      this.state = 'ready';
      this.climax = null;
      this.ui.onStateChange('ready');
    }

    restartGame() {
      NS.sound.unlock();
      NS.sound.startBgm();
      this.resetWorld();
      this.state = 'playing';
      this.ui.onStateChange('playing');
    }

    setJoystickVector(nx, ny, active) {
      if (active && this.state === 'ready') this.startGame();
      this.joyVec.x = nx;
      this.joyVec.y = ny;
      this.joyVec.active = active;
    }

    setChopHeld(held) {
      if (held && this.state === 'ready') this.startGame();
      this.chopHeld = held;
    }

    castSkill() {
      if (this.state === 'ready') this.startGame();
      if (this.state !== 'playing') return;
      const p = this.player;
      if (p.skillCd > 0) {
        this.addFloat(p.x, p.y - 42, `技能冷却中 ${Math.ceil(p.skillCd)}s`, '#cbd8de');
        return;
      }

      const c = p.char;
      p.skillCd = c.skillCooldown;
      p.skillActive = c.skillDuration;
      p.skillFlash = 1.0;
      this.shake = Math.max(this.shake, 5.5);

      this.skillRings.push(
        { x: p.x, y: p.y - 16, r: 16, maxR: c.id === 'dongli' ? 320 : 145, color: c.accent, glowRgb: c.glowRgb || '255,224,118', life: 0.58, maxLife: 0.58, lw: 5 },
        { x: p.x, y: p.y - 16, r: 8, maxR: c.id === 'dongli' ? 220 : 95, color: '#ffffff', glowRgb: c.glowRgb || '255,224,118', life: 0.42, maxLife: 0.42, lw: 2.8 }
      );
      for (let i = 0; i < 16; i++) {
        const a = (Math.PI * 2 * i) / 16 + Math.random() * 0.25;
        const sp = 60 + Math.random() * 95;
        const ml = 0.55 + Math.random() * 0.35;
        this.particles.push({
          kind: 'skillStar',
          x: p.x + Math.cos(a) * 14,
          y: p.y - 18 + Math.sin(a) * 10,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - 42,
          size: 5 + Math.random() * 3.8,
          rot: Math.random() * Math.PI,
          vrot: (Math.random() - 0.5) * 6,
          color: i % 2 === 0 ? '#ffffff' : c.accent,
          life: ml,
          maxLife: ml,
        });
      }

      NS.sound.playSkill(c.id);
      this.sayPlayer('skill', NS.CONFIG.CHAR_QUOTES[c.id].skillCast, 2.6, false);
      this.addFloat(p.x, p.y - 50, `${c.skillName}!`, c.accent);

      // 冬梅姐（大嗓门镇场） / 佐伊（复古节拍）：全场老板+土狗减速
      if (c.id === 'dongli' || c.id === 'zoe') {
        this.skillRings.push({ x: p.x, y: p.y - 16, r: 22, maxR: 420, color: '#ff8a9e', glowRgb: '255,138,158', life: 0.72, maxLife: 0.72, lw: 4 });
        this.bosses.forEach((b) => {
          b.slowedTimer = Math.max(b.slowedTimer, c.skillDuration);
          this.setBossBubble(b, b.cfg.quotes.slowed, 2.5);
        });
        this.dogs.forEach((d) => {
          d.slowedTimer = Math.max(d.slowedTimer, c.skillDuration);
          this.setBubble(d, '呜呜耳朵震麻了！', 2.2);
        });
      }

      // 克莱尔：闪光灯自拍（咔嚓闪晕附近老板2.8秒 + 土狗失嗅3.5秒）
      if (c.id === 'claire') {
        this.lightningAlpha = Math.max(this.lightningAlpha, 0.72);
        this.skillRings.push({ x: p.x, y: p.y - 16, r: 20, maxR: 380, color: '#fff8d6', glowRgb: '255,248,214', life: 0.55, maxLife: 0.55, lw: 6 });
        this.bosses.forEach((b) => {
          if (dist(b.x, b.y, p.x, p.y) < 440) {
            b.state = 'stunned';
            b.stateTimer = 2.8;
            this.setBossBubble(b, b.cfg.quotes.stunned, 2.6);
          }
        });
        this.dogs.forEach((d) => {
          if (dist(d.x, d.y, p.x, p.y) < 440) {
            d.blindedTimer = Math.max(d.blindedTimer, 3.5);
            d.wasChasing = false;
            this.setBubble(d, pick(NS.CONFIG.QUOTES.dogBlinded), 2.6);
          }
        });
      }

      // 蓉妹儿：牛油香雾弹（熏晕土狗4秒 + 自身提速35%）
      if (c.id === 'weila') {
        for (let i = 0; i < 18; i++) {
          const a = Math.random() * Math.PI * 2;
          const sp = 35 + Math.random() * 110;
          this.particles.push({
            kind: 'mist',
            x: p.x + Math.cos(a) * 18,
            y: p.y - 12 + Math.sin(a) * 14,
            vx: Math.cos(a) * sp,
            vy: Math.sin(a) * sp - 15,
            size: 16 + Math.random() * 14,
            color: i % 2 === 0 ? 'rgba(255, 118, 76, 0.55)' : 'rgba(255, 206, 112, 0.5)',
            life: 1.4 + Math.random() * 0.6,
            maxLife: 2.0,
          });
        }
        this.dogs.forEach((d) => {
          d.blindedTimer = Math.max(d.blindedTimer, c.skillDuration);
          d.wasChasing = false;
          this.setBubble(d, pick(NS.CONFIG.QUOTES.dogBlinded), 2.8);
        });
      }

      // 大顺哥：撒肠退敌（抛物线甩出淀粉肠：土狗啃6s + 附近老板看呆2.2s）
      if (c.id === 'panghu') {
        const angle = p.facing >= 0 ? -0.3 : Math.PI + 0.3;
        const tx = clamp(p.x + Math.cos(angle) * 155, 80, NS.CONFIG.WORLD_W - 80);
        const ty = clamp(p.y + Math.sin(angle) * 120, 90, NS.CONFIG.WORLD_H - 90);
        this.thrownSausages.push({
          startX: p.x,
          startY: p.y - 24,
          x: p.x,
          y: p.y - 24,
          tx,
          ty,
          flightT: 0,
          flightDur: 0.34,
          landed: false,
          bounceT: 0,
          timer: 9.0,
          durationBonus: 6.0,
        });
        this.bosses.forEach((b) => {
          if (dist(b.x, b.y, p.x, p.y) < 400) {
            b.state = 'stunned';
            b.stateTimer = 2.2;
            this.setBossBubble(b, b.cfg.quotes.stunned, 2.3);
          }
        });
      }

      if (this.ui.onSkillCast) this.ui.onSkillCast(c);
      this.ui.onHudUpdate(this.getHudSnapshot());
    }

    throwSausage() {
      const CONFIG = NS.CONFIG;
      if (this.state === 'ready') this.startGame();
      if (this.state !== 'playing') return;
      if (this.player.sausages <= 0) {
        this.setBubble(this.player, '火腿肠用完啦！快找找泡泡道具', 2.0);
        return;
      }
      this.player.sausages--;
      NS.sound.playThrowSausage();
      const angle = this.player.facing >= 0 ? -0.35 : Math.PI + 0.35;
      const tx = clamp(this.player.x + Math.cos(angle) * 150, 80, CONFIG.WORLD_W - 80);
      const ty = clamp(this.player.y + Math.sin(angle) * 125, 90, CONFIG.WORLD_H - 90);
      this.thrownSausages.push({
        startX: this.player.x,
        startY: this.player.y - 22,
        x: this.player.x,
        y: this.player.y - 22,
        tx,
        ty,
        flightT: 0,
        flightDur: 0.34,
        landed: false,
        bounceT: 0,
        timer: 8.5,
        durationBonus: 5.0,
      });
      this.sayPlayer(null, CONFIG.CHAR_QUOTES[this.player.char.id].throwSausage, 2.4, false);
      this.addFloat(this.player.x, this.player.y - 44, '嗖— 扔出烤肠!', '#ff9b85');
      if (this.ui.onSausageThrown) this.ui.onSausageThrown();
      this.ui.onHudUpdate(this.getHudSnapshot());
    }

    getMaxCarry() {
      return (this.player && this.player.char && this.player.char.maxCarry) || NS.CONFIG.PLAYER.MAX_CARRY;
    }

    getStashHintAt() {
      return (this.player && this.player.char && this.player.char.stashHintAt) || NS.CONFIG.PLAYER.STASH_HINT_AT;
    }

    findNearestHideout() {
      let best = this.hideouts[0];
      let bestD = Infinity;
      for (const h of this.hideouts) {
        const d = dist(this.player.x, this.player.y, h.x, h.y);
        if (d < bestD) {
          bestD = d;
          best = h;
        }
      }
      return best;
    }

    // 走进任意外围藏蔗据点自动卸货（已砍掉冗余“已存入xxx根”Toast，改为据点轻量飘字）
    depositAtHideout(h) {
      const target = h || this.findNearestHideout();
      const p = this.player;
      if (!target || p.carried.length <= 0) return;
      const deposited = p.carried.length;
      while (p.carried.length > 0) {
        const t = p.carried.pop();
        p.stashed.push(t);
        target.stashed.push(t);
      }
      target.pulse = 1.0;
      NS.sound.playStash();
      this.sayPlayer(NS.sound.hasCharVoice(p.char.id, 'stash') ? 'stash' : 'relief', NS.CONFIG.CHAR_QUOTES[p.char.id].stash, 2.6, false);
      this.spawnChopParticles(target.x, target.y - 12, '#ffe88a', 14);
      this.addFloat(target.x, target.y - 46, `+${deposited}根已落袋 · 速度恢复!`, '#8ef5a8');
      this.ui.onHudUpdate(this.getHudSnapshot());
    }

    setBubble(entity, text, duration = 2.6) {
      entity.bubble = { text, timer: duration };
    }

    addFloat(x, y, text, color = '#ffe588') {
      this.floats.push({ x, y, text, color, life: 1.15, maxLife: 1.15 });
    }

    addRipple(x, y, maxR, color = 'rgba(255, 240, 185, 0.72)') {
      this.ripples.push({ x, y, r: 14, maxR, color, alpha: 0.9 });
    }

    spawnChopParticles(x, y, color, count = 8) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 45 + Math.random() * 95;
        const maxLife = 0.35 + Math.random() * 0.22;
        this.particles.push({
          kind: 'drop',
          x,
          y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - 35,
          size: 2.8 + Math.random() * 2.8,
          color,
          life: maxLife,
          maxLife,
        });
      }
    }

    spawnChopBurst(cane, cfg, heavy = false, isSkill = false) {
      const p = this.player;
      const hx = cane.x;
      const hy = cane.y - 24;
      const ang = Math.atan2(hy - (p.y - 20), hx - p.x);
      const swingFlip = (p.slashCount++ % 2 === 0) ? 1 : -1;

      const glowColor = isSkill
        ? '#7ef7a5'
        : cane.type === 'gold'
          ? '#ffd84d'
          : cane.type === 'purple'
            ? '#e288f2'
            : '#8ff578';
      const slashLife = heavy ? 0.26 : 0.19;
      this.slashes.push({
        x: (p.x + hx) * 0.5 + Math.cos(ang) * 4,
        y: (p.y - 20 + hy) * 0.5,
        angle: ang + swingFlip * 0.22,
        flip: swingFlip,
        radius: heavy ? 44 : 34,
        thickness: heavy ? 14 : 9.5,
        glowColor,
        heavy,
        life: slashLife,
        maxLife: slashLife,
      });

      const sparkLife = heavy ? 0.28 : 0.18;
      this.hitSparks.push({
        x: hx,
        y: hy,
        rot: Math.random() * Math.PI * 0.5,
        scale: heavy ? 1.45 : 0.92,
        color: heavy ? '#fff4a8' : glowColor,
        heavy,
        life: sparkLife,
        maxLife: sparkLife,
      });

      const dropCount = heavy ? 12 : 5;
      for (let i = 0; i < dropCount; i++) {
        const a = ang + (Math.random() - 0.5) * (heavy ? 2.4 : 1.7);
        const sp = (heavy ? 95 : 65) + Math.random() * (heavy ? 165 : 95);
        const maxLife = 0.34 + Math.random() * 0.26;
        this.particles.push({
          kind: 'drop',
          x: hx + (Math.random() - 0.5) * 8,
          y: hy + (Math.random() - 0.5) * 8,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - (heavy ? 75 : 40),
          size: (heavy ? 3.2 : 2.4) + Math.random() * 2.6,
          color: i % 3 === 0 ? '#f4ffe8' : cfg.nodeColor,
          life: maxLife,
          maxLife,
        });
      }

      const lineCount = heavy ? 8 : 4;
      for (let i = 0; i < lineCount; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 140 + Math.random() * 140;
        const maxLife = 0.16 + Math.random() * 0.1;
        this.particles.push({
          kind: 'spark',
          x: hx,
          y: hy,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp,
          size: (heavy ? 12 : 8) + Math.random() * 6,
          color: i % 2 === 0 ? '#ffffff' : glowColor,
          life: maxLife,
          maxLife,
        });
      }

      const segCount = heavy ? 4 : 1;
      for (let i = 0; i < segCount; i++) {
        const a = -Math.PI * 0.5 + (Math.random() - 0.5) * 1.9;
        const sp = (heavy ? 90 : 60) + Math.random() * 110;
        const maxLife = 0.55 + Math.random() * 0.28;
        this.particles.push({
          kind: 'segment',
          x: hx + (Math.random() - 0.5) * 8,
          y: hy - Math.random() * 10,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - 65,
          len: heavy ? 12 + Math.random() * 6 : 8 + Math.random() * 4,
          thick: heavy ? 5.2 : 4.2,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 16,
          color: cfg.stalkColor,
          nodeColor: cfg.nodeColor,
          life: maxLife,
          maxLife,
        });
      }

      const leafCount = heavy ? 5 : 2;
      for (let i = 0; i < leafCount; i++) {
        const a = -Math.PI * 0.5 + (Math.random() - 0.5) * 2.2;
        const sp = 45 + Math.random() * 85;
        const maxLife = 0.72 + Math.random() * 0.38;
        this.particles.push({
          kind: 'leaf',
          x: hx + (Math.random() - 0.5) * 16,
          y: hy - 14 - Math.random() * 16,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - 25,
          size: 8 + Math.random() * 5,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 7,
          swaySeed: Math.random() * 6.28,
          color: cfg.leafColor,
          life: maxLife,
          maxLife,
        });
      }
    }

    getInputVector() {
      let ix = this.joyVec.active ? this.joyVec.x : 0;
      let iy = this.joyVec.active ? this.joyVec.y : 0;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) ix -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) ix += 1;
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) iy -= 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) iy += 1;
      const len = Math.hypot(ix, iy);
      if (len > 1) {
        ix /= len;
        iy /= len;
      }
      return { ix, iy, moving: len > 0.1 };
    }

    isPointInDenseBed(x, y) {
      for (const b of this.beds) {
        if (x >= b.x + 8 && x <= b.x + b.w - 8 && y >= b.y + 8 && y <= b.y + b.h - 8) return true;
      }
      return false;
    }

    isPointInPuddle(x, y) {
      for (const pd of this.puddles) {
        const dx = (x - pd.x) / pd.rx;
        const dy = (y - pd.y) / pd.ry;
        if (dx * dx + dy * dy <= 1) return true;
      }
      return false;
    }

    findNearestRipeCane() {
      const range = NS.CONFIG.PLAYER.CHOP_RANGE;
      const cur = this.player && this.player.chopping;
      if (cur && !cur.cut && dist(this.player.x, this.player.y, cur.x, cur.y) < range + 10) {
        return cur;
      }
      let best = null;
      let bestD = range;
      for (const c of this.canes) {
        if (c.cut) continue;
        const d = dist(this.player.x, this.player.y, c.x, c.y);
        if (d < bestD) {
          bestD = d;
          best = c;
        }
      }
      return best;
    }

    getHudSnapshot() {
      const CONFIG = NS.CONFIG;
      const p = this.player;
      const valMult = p.char.valueMult || 1.0;
      let totalValue = 0;
      p.stashed.forEach((t) => { totalValue += CONFIG.CANES[t].marketValue * valMult; });
      p.carried.forEach((t) => { totalValue += CONFIG.CANES[t].marketValue * valMult; });
      const entryFee = this.stage.entryFee || 38;
      const netProfit = totalValue - entryFee;

      const nearCane = this.findNearestRipeCane();
      const maxCarry = this.getMaxCarry();
      const bagFull = p.carried.length >= maxCarry;
      return {
        char: p.char,
        stage: this.stage,
        carriedCount: p.carried.length,
        stashedCount: p.stashed.length,
        maxCarry,
        bagFull,
        count: p.carried.length + p.stashed.length,
        entryFee,
        totalValue,
        netProfit,
        sausages: p.sausages,
        buffs: { ...p.buffs },
        skillCd: p.skillCd,
        skillMaxCd: p.char.skillCooldown,
        skillActive: p.skillActive,
        canChop: !!nearCane && !bagFull,
      };
    }

    loop(ts) {
      const dt = Math.min(0.05, (ts - this.lastTs) / 1000);
      this.lastTs = ts;
      this.time += dt;

      if (this.state === 'playing') {
        this.update(dt);
      } else if (this.state === 'climax') {
        this.updateClimax(dt);
      } else if (this.state === 'ready') {
        if (this.bosses[0]) this.bosses[0].angle = Math.PI * 0.5 + Math.sin(this.time * 0.9) * 0.65;
        this.updateCamera(dt);
      }

      this.render();
      requestAnimationFrame(this.loop);
    }

    update(dt) {
      NS.sound.setListener(this.player.x, this.player.y);
      if (this.fullWarnCooldown > 0) this.fullWarnCooldown -= dt;
      for (const h of this.hideouts) {
        if (h.pulse > 0) h.pulse = Math.max(0, h.pulse - dt * 1.8);
      }

      const totalStolen = this.player.carried.length + this.player.stashed.length;
      if (this.stage.dogSpawnAtCanes > 0 && !this.dogsSpawnedExtra && totalStolen >= this.stage.dogSpawnAtCanes) {
        this.dogsSpawnedExtra = true;
        const d = this.createDog(NS.CONFIG.WORLD_W * 0.32, 340, '大黄');
        this.dogs.push(d);
        NS.sound.playBark(d.x, d.y, true);
        this.addRipple(d.x, d.y - 16, 86, 'rgba(255, 183, 107, 0.78)');
        this.ui.onBanner(`偷满${this.stage.dogSpawnAtCanes}根惊动大黄！注意避开它的嗅觉虚线圈！`);
      }

      if (this.stage.rain) {
        this.rainDrops.forEach((rd) => {
          rd.y += rd.spd * dt;
          rd.x -= rd.spd * 0.22 * dt;
          if (rd.y > this.viewH) {
            rd.y = -20;
            rd.x = Math.random() * (this.viewW + 120);
          }
        });
        if (this.lightningAlpha > 0) this.lightningAlpha = Math.max(0, this.lightningAlpha - dt * 1.9);
        this.nextLightningIn -= dt;
        if (this.nextLightningIn <= 0) {
          this.nextLightningIn = 8 + Math.random() * 6;
          this.lightningAlpha = 0.85;
          NS.sound.playThunder();
        }
      }

      this.updatePlayer(dt);
      this.updateProps(dt);
      this.updateBosses(dt);
      this.updateDogs(dt);
      this.updatePeer(dt);
      this.updateFx(dt);
      this.updateCamera(dt);

      if (this.player.carried.length > 0) {
        for (const h of this.hideouts) {
          if (dist(this.player.x, this.player.y, h.x, h.y) < h.r) {
            this.depositAtHideout(h);
            break;
          }
        }
      }

      if (this.reliefCooldown > 0) this.reliefCooldown -= dt;
      const bossChasing = this.bosses.some((b) => b.state === 'chase');
      const dogChasing = this.dogs.some((d) => d.wasChasing && d.tiredTimer <= 0 && d.sausageTimer <= 0 && d.blindedTimer <= 0);
      const chaseMode = (bossChasing && dogChasing) ? 'both' : dogChasing ? 'dog' : bossChasing ? 'boss' : 'none';
      const beingChased = chaseMode !== 'none';
      NS.sound.setChaseMode(beingChased);
      const cid = this.player.char.id;
      const quotes = NS.CONFIG.CHAR_QUOTES[cid];
      if (beingChased) {
        this.chaseTime += dt;
        this.chaseBurstTime += dt;
        if (chaseMode !== this.lastChaseMode) {
          this.player.chaseBanterCooldown = 0;
        }
        if (this.player.chaseBanterCooldown <= 0) {
          this.player.chaseBanterCooldown = 3.6;
          const pool = chaseMode === 'both'
            ? (quotes.bothChase || quotes.beingChased)
            : chaseMode === 'dog'
              ? (quotes.dogChase || quotes.beingChased)
              : quotes.beingChased;
          this.sayPlayer('chased', pool, 2.8, false);
        }
      } else if (this.wasBeingChased) {
        if (this.chaseBurstTime >= 1.4 && this.reliefCooldown <= 0) {
          this.reliefCooldown = 7.0;
          this.sayPlayer('relief', quotes.relief, 3.2, false);
        }
        this.chaseBurstTime = 0;
      }
      this.wasBeingChased = beingChased;
      this.lastChaseMode = chaseMode;

      this.ui.onHudUpdate(this.getHudSnapshot());
    }

    updatePlayer(dt) {
      const CONFIG = NS.CONFIG;
      const p = this.player;
      const c = p.char;

      if (p.buffs.sickle > 0) p.buffs.sickle = Math.max(0, p.buffs.sickle - dt);
      if (p.buffs.slipper > 0) p.buffs.slipper = Math.max(0, p.buffs.slipper - dt);
      if (p.skillCd > 0) {
        p.skillCd = Math.max(0, p.skillCd - dt);
        if (p.skillCd === 0) NS.sound.playSkillReady();
      }
      if (p.skillActive > 0) p.skillActive = Math.max(0, p.skillActive - dt);
      if (p.skillFlash > 0) p.skillFlash = Math.max(0, p.skillFlash - dt * 1.85);
      if (p.bubble.timer > 0) p.bubble.timer -= dt;
      if (p.slashAnim > 0) p.slashAnim = Math.max(0, p.slashAnim - dt * 5.2);
      if (p.chopLunge > 0) p.chopLunge = Math.max(0, p.chopLunge - dt * 7.5);
      if (p.idleBanterCooldown > 0) p.idleBanterCooldown -= dt;
      if (p.chaseBanterCooldown > 0) p.chaseBanterCooldown -= dt;

      for (let i = p.afterimages.length - 1; i >= 0; i--) {
        p.afterimages[i].alpha -= dt * 2.8;
        if (p.afterimages[i].alpha <= 0) p.afterimages.splice(i, 1);
      }

      p.inDenseBed = this.isPointInDenseBed(p.x, p.y);
      p.inPuddle = this.isPointInPuddle(p.x, p.y);
      if (p.inDenseBed && !p.wasInDense) {
        NS.sound.playRustle(0.09, 1900);
        if (Math.random() < 0.45 && p.bubble.timer <= 0) {
          this.sayPlayer(null, CONFIG.CHAR_QUOTES[c.id].enterDense, 2.2, false);
        }
      }
      p.wasInDense = p.inDenseBed;

      const { ix, iy, moving } = this.getInputVector();
      const isChoppingInput = this.chopHeld || this.keys.has('Space');
      const nearCane = this.findNearestRipeCane();
      const maxCarry = this.getMaxCarry();
      const stashHintAt = this.getStashHintAt();
      const bagFull = p.carried.length >= maxCarry;

      if (isChoppingInput && nearCane) {
        if (bagFull) {
          if (this.fullWarnCooldown <= 0) {
            this.fullWarnCooldown = 2.4;
            const nh = this.findNearestHideout();
            if (nh) nh.pulse = 1.0;
            this.sayPlayer(NS.sound.hasCharVoice(c.id, 'heavy') ? 'heavy' : 'harvest', NS.sound.hasCharVoice(c.id, 'heavy') ? CONFIG.CHAR_QUOTES[c.id].bagFull : CONFIG.CHAR_QUOTES[c.id].harvest, 2.8, false);
            this.addFloat(p.x, p.y - 46, `背满${maxCarry}根! 沿虚线去最近据点卸货`, '#ff9b7a');
          }
        } else {
          p.moving = false;
          p.squatting = false;
          p.idleNearCaneTimer = 0;
          p.facing = nearCane.x >= p.x ? 1 : -1;
          if (p.chopping !== nearCane) {
            p.chopping = nearCane;
            p.chopProgress = 0;
          }
          const cfg = CONFIG.CANES[nearCane.type];
          const isXiaomeiSkill = c.id === 'xiaomei' && p.skillActive > 0;
          const isZoeSkill = c.id === 'zoe' && p.skillActive > 0;
          const speedMult = c.chopMult * (p.buffs.sickle > 0 ? 2.0 : 1.0) * (isXiaomeiSkill ? 2.2 : isZoeSkill ? 1.6 : 1.0);
          p.chopProgress += (dt * speedMult) / cfg.chopTime;
          nearCane.shake = 0.22;

          p.chopSoundTimer -= dt;
          if (p.chopSoundTimer <= 0) {
            p.chopSoundTimer = isXiaomeiSkill ? 0.14 : 0.21;
            p.slashAnim = 1.0;
            p.chopLunge = 1.0;
            this.shake = Math.max(this.shake, 2.2);
            NS.sound.playChopTick(p.chopProgress);
            this.spawnChopBurst(nearCane, cfg, false, isXiaomeiSkill);
            if (!isXiaomeiSkill) {
              const noiseR = cfg.noiseRadius * (p.buffs.sickle > 0 ? 0.55 : 1.0);
              this.addRipple(nearCane.x, nearCane.y, noiseR);
              this.alertEnemiesBySound(nearCane.x, nearCane.y, noiseR);
            }
          }

          if (p.chopProgress >= 1) {
            nearCane.cut = true;
            nearCane.regrowTimer = 34;
            p.chopping = null;
            p.chopProgress = 0;
            p.chopLunge = 1.0;
            p.carried.push(nearCane.type);
            p.byType[nearCane.type]++;
            this.shake = 7.5;
            NS.sound.playCaneSnap(nearCane.type !== 'green');
            this.spawnChopBurst(nearCane, cfg, true, isXiaomeiSkill);
            const valGain = (cfg.marketValue * (c.valueMult || 1.0)).toFixed(1);
            this.addFloat(nearCane.x, nearCane.y - 42, `+¥${valGain} ${cfg.name}`, cfg.nodeColor);

            // 检查是否刚刚回本！
            const snap = this.getHudSnapshot();
            if (!this.brokeEven && snap.netProfit >= 0) {
              this.brokeEven = true;
              NS.sound.playBreakEven();
              this.addFloat(p.x, p.y - 68, '门票已回本！后面全血赚！', '#ffe07d');
              this.sayPlayer(null, CONFIG.CHAR_QUOTES[c.id].breakEven, 3.0, true);
              this.ui.onBanner(`🎉 恭喜回本！往后每砍一根都是纯赚！`);
            } else {
              const cnt = p.carried.length;
              if (cnt >= maxCarry) {
                const nh = this.findNearestHideout();
                if (nh) nh.pulse = 1.0;
                this.sayPlayer(NS.sound.hasCharVoice(c.id, 'heavy') ? 'heavy' : 'harvest', NS.sound.hasCharVoice(c.id, 'heavy') ? CONFIG.CHAR_QUOTES[c.id].bagFull : CONFIG.CHAR_QUOTES[c.id].harvest, 3.0, false);
              } else if (cnt >= stashHintAt) {
                this.sayPlayer(NS.sound.hasCharVoice(c.id, 'heavy') ? 'heavy' : 'harvest', NS.sound.hasCharVoice(c.id, 'heavy') ? CONFIG.CHAR_QUOTES[c.id].heavyLoad : CONFIG.CHAR_QUOTES[c.id].harvest, 2.8, false);
              } else {
                this.sayPlayer('harvest', CONFIG.CHAR_QUOTES[c.id].harvest, 2.6, false);
              }
            }
          }
          return;
        }
      }

      p.chopping = null;
      p.chopProgress = 0;

      if (moving) {
        p.moving = true;
        p.squatting = false;
        p.idleNearCaneTimer = 0;
        const isTurbo = (c.id === 'aqiang' || c.id === 'marcus') && p.skillActive > 0;
        const isWeilaBoost = c.id === 'weila' && p.skillActive > 0;
        const isLeoBoost = c.id === 'leo' && p.skillActive > 0;
        let slow = 0;
        if (p.buffs.slipper <= 0 && !isTurbo) {
          p.carried.forEach((t) => { slow += CONFIG.CANES[t].weightSlow; });
          slow = Math.min(CONFIG.PLAYER.MAX_WEIGHT_SLOW, slow);
        }
        const denseDrag = p.inDenseBed && !isTurbo && !isLeoBoost && !c.noDenseDrag ? 0.87 : 1.0;
        const puddleDrag = p.inPuddle && !isTurbo ? 0.68 : 1.0;
        const skillSpdMult = (c.id === 'aqiang' && p.skillActive > 0) ? 1.65 : (c.id === 'marcus' && p.skillActive > 0) ? 1.55 : isWeilaBoost ? 1.35 : isLeoBoost ? 1.30 : 1.0;
        const spd = CONFIG.PLAYER.BASE_SPEED * c.speedMult * (1 - slow) * denseDrag * puddleDrag * skillSpdMult;
        p.vx = ix * spd;
        p.vy = iy * spd;
        p.x = clamp(p.x + p.vx * dt, 48, CONFIG.WORLD_W - 48);
        p.y = clamp(p.y + p.vy * dt, 52, CONFIG.WORLD_H - 48);
        if (Math.abs(ix) > 0.08) p.facing = ix >= 0 ? 1 : -1;

        p.animTime += dt * ((isTurbo || isWeilaBoost) ? 12.5 : 8.5 * (1 - slow * 0.4));

        if ((isTurbo || isWeilaBoost || isLeoBoost) && Math.random() < 0.45) {
          p.afterimages.push({ x: p.x, y: p.y, facing: p.facing, frame: this.getRunFrame(p.animTime), alpha: 0.55 });
        }

        p.stepTimer -= dt;
        if (p.stepTimer <= 0) {
          p.stepTimer = isTurbo ? 0.14 : 0.25;
          NS.sound.playFootstep(c.footstepStyle, p.inDenseBed, p.inPuddle);
          if (p.inPuddle) this.spawnChopParticles(p.x, p.y + 8, '#8ecae6', 3);
        }

        if (p.buffs.slipper <= 0 && p.carried.length >= 3 && Math.random() < dt * 1.15) {
          const rustleR = 95 + p.carried.length * 13;
          this.addRipple(p.x, p.y, rustleR, 'rgba(155, 228, 170, 0.45)');
          this.alertEnemiesBySound(p.x, p.y, rustleR);
        }
      } else {
        p.moving = false;
        p.vx = 0;
        p.vy = 0;
        p.squatting = true;

        if (nearCane && !bagFull && p.idleBanterCooldown <= 0) {
          p.idleNearCaneTimer += dt;
          if (p.idleNearCaneTimer >= 2.2) {
            p.idleNearCaneTimer = 0;
            p.idleBanterCooldown = 5.2;
            this.sayPlayer('idle', CONFIG.CHAR_QUOTES[c.id].idleNearCane, 3.2, false);
          }
        } else {
          p.idleNearCaneTimer = 0;
        }
      }

      for (const cane of this.canes) {
        if (cane.cut) {
          cane.regrowTimer -= dt;
          if (cane.regrowTimer <= 0) cane.cut = false;
          continue;
        }
        if (cane.shake > 0) cane.shake = Math.max(0, cane.shake - dt);
        const dp = dist(p.x, p.y, cane.x, cane.y);
        const targetBend = dp < 36 ? (cane.x >= p.x ? 1 : -1) * (36 - dp) * 0.55 : 0;
        cane.bendX += (targetBend - cane.bendX) * Math.min(1, dt * 12);
      }
    }

    getRunFrame(animTime) {
      const seq = [1, 2, 3, 2];
      return seq[Math.floor(animTime) % seq.length];
    }

    updateProps(dt) {
      const CONFIG = NS.CONFIG;
      for (let i = this.props.length - 1; i >= 0; i--) {
        const pr = this.props[i];
        pr.bob += dt * 3.2;
        if (dist(this.player.x, this.player.y, pr.x, pr.y) < 40) {
          const cfg = CONFIG.PROPS[pr.type];
          NS.sound.playPickupProp();
          if (pr.type === 'sausage') this.player.sausages++;
          else this.player.buffs[pr.type] = cfg.duration;
          this.spawnChopParticles(pr.x, pr.y - 6, cfg.color, 10);
          this.addFloat(pr.x, pr.y - 26, cfg.shortEffect, cfg.color);
          if (this.ui.onPropPickup) {
            this.ui.onPropPickup({
              type: pr.type,
              screenX: pr.x - this.cam.x,
              screenY: pr.y - this.cam.y,
              cfg,
            });
          }
          this.props.splice(i, 1);
        }
      }

      if (this.props.length < 3 && Math.random() < dt * 0.16) {
        const types = ['sickle', 'sausage', 'slipper'];
        const pt = this.randomPathPoint();
        this.props.push({ type: pick(types), x: pt.x, y: pt.y, bob: 0 });
      }

      // 更新抛出的火腿肠抛物线飞行 + 落地弹跳 + 香气波纹
      for (let i = this.thrownSausages.length - 1; i >= 0; i--) {
        const s = this.thrownSausages[i];
        if (!s.landed) {
          s.flightT = Math.min(1, s.flightT + dt / (s.flightDur || 0.34));
          s.x = s.startX + (s.tx - s.startX) * s.flightT;
          s.y = s.startY + (s.ty - s.startY) * s.flightT;
          if (s.flightT >= 1) {
            s.landed = true;
            s.bounceT = 0.28;
            this.addRipple(s.x, s.y, 72, 'rgba(255, 168, 125, 0.72)');
          }
        } else {
          if (s.bounceT > 0) s.bounceT = Math.max(0, s.bounceT - dt);
          s.timer -= dt;
          if (s.timer <= 0) this.thrownSausages.splice(i, 1);
        }
      }
    }

    alertEnemiesBySound(sx, sy, radius) {
      this.bosses.forEach((b) => {
        if (b.state === 'tired' || b.state === 'stunned') return;
        if (dist(b.x, b.y, sx, sy) < radius + 170) {
          b.alertTarget = { x: sx, y: sy };
          if (b.state !== 'chase') {
            b.state = 'investigate';
            b.stateTimer = 4.2;
            this.setBossBubble(b, b.cfg.quotes.investigate, 2.4);
            NS.sound.playBossVoice(b.cfg.voicePrefix, 'patrol', b.x, b.y, 920, false);
          }
        }
      });
    }

    isPlayerInFlashlight(b) {
      if (b.state === 'tired' || b.state === 'stunned') return false;
      const p = this.player;
      if (p.char.id === 'laoliu' && p.skillActive > 0) {
        if (dist(b.x, b.y, p.x, p.y) < b.flashRange * 0.7 && b.bubble.timer <= 0) {
          this.setBossBubble(b, b.cfg.quotes.confused, 2.5);
        }
        return false;
      }

      const d = dist(b.x, b.y, p.x, p.y);
      let hideFactor = p.char.stealthBonus * (p.char.id === 'leo' && p.skillActive > 0 ? 0.5 : 1.0);
      if (p.inDenseBed) hideFactor *= 0.56;
      if (p.squatting) hideFactor *= p.carried.length >= 5 ? 0.72 : 0.48;
      if (this.lightningAlpha > 0.3) hideFactor = Math.min(1.1, hideFactor * 1.35);

      const effectiveRange = b.flashRange * hideFactor;
      if (d > effectiveRange) return false;

      const angToPlayer = Math.atan2(p.y - b.y, p.x - b.x);
      let diff = angToPlayer - b.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      return Math.abs(diff) < b.flashHalfAngle;
    }

    updateBosses(dt) {
      const CONFIG = NS.CONFIG;
      let anySpotted = false;
      let spotterBoss = null;

      for (const b of this.bosses) {
        if (b.bubble.timer > 0) b.bubble.timer -= dt;
        if (b.slowedTimer > 0) b.slowedTimer = Math.max(0, b.slowedTimer - dt);
        b.quoteTimer -= dt;

        if (b.state === 'stunned') {
          b.stateTimer -= dt;
          if (b.stateTimer <= 0) b.state = 'patrol';
          continue;
        }

        b.tiredCooldown -= dt;
        if (b.tiredCooldown <= 0 && b.state !== 'tired') {
          b.state = 'tired';
          b.stateTimer = 3.6;
          b.tiredCooldown = this.stage.tiredCycle;
          this.setBossBubble(b, b.cfg.quotes.tired, 3.5);
          NS.sound.playBossVoice(b.cfg.voicePrefix, 'tired', b.x, b.y, 920, false);
        }

        if (b.state === 'tired') {
          b.stateTimer -= dt;
          if (b.stateTimer <= 0) b.state = 'patrol';
          continue;
        }

        const seesPlayer = this.isPlayerInFlashlight(b);
        if (seesPlayer) {
          anySpotted = true;
          spotterBoss = b;
          if (b.state !== 'chase') {
            NS.sound.playAlert(b.x, b.y);
            this.setBossBubble(b, b.cfg.quotes.chase, 2.8);
            NS.sound.playBossVoice(b.cfg.voicePrefix, 'chase', b.x, b.y, 960, dist(b.x, b.y, this.player.x, this.player.y) < 520);
          }
          b.state = 'chase';
          b.alertTarget = { x: this.player.x, y: this.player.y };
          b.stateTimer = 3.0;
        }

        if (b.state !== 'chase' && this.peer.state === 'sneak' && dist(b.x, b.y, this.peer.x, this.peer.y) < 110) {
          this.peer.state = 'caught';
          this.peer.caughtTimer = 4.2;
          this.setBubble(this.peer, pick(CONFIG.QUOTES.peerCaught), 3.4);
          this.setBubble(b, '抓到一个！抱头蹲好！', 2.6);
          b.state = 'tired';
          b.stateTimer = 2.0;
          continue;
        }

        let dest = b.waypoint;
        let spd = this.stage.bossSpeed;

        if (b.state === 'chase' && b.alertTarget) {
          dest = b.alertTarget;
          spd = this.stage.bossChaseSpeed;
          b.stateTimer -= dt;
          if (b.stateTimer <= 0) b.state = 'patrol';
        } else if (b.state === 'investigate' && b.alertTarget) {
          dest = b.alertTarget;
          spd = this.stage.bossSpeed * 1.15;
          b.stateTimer -= dt;
          if (b.stateTimer <= 0 || dist(b.x, b.y, dest.x, dest.y) < 35) b.state = 'patrol';
        } else {
          if (dist(b.x, b.y, dest.x, dest.y) < 42) b.waypoint = this.randomPathPoint();
          if (b.quoteTimer <= 0) {
            b.quoteTimer = 3.2 + Math.random() * 2.2;
            this.setBossBubble(b, b.cfg.quotes.patrol, 2.8);
            NS.sound.playBossVoice(b.cfg.voicePrefix, 'patrol', b.x, b.y, 960, false);
          }
        }

        if (b.slowedTimer > 0) spd *= 0.45;

        const ang = Math.atan2(dest.y - b.y, dest.x - b.x);
        let dAng = ang - b.angle;
        while (dAng > Math.PI) dAng -= Math.PI * 2;
        while (dAng < -Math.PI) dAng += Math.PI * 2;
        b.angle += clamp(dAng, -dt * 3.6, dt * 3.6);
        if (b.state === 'patrol') b.angle += Math.sin(this.time * 2.2 + b.x) * dt * 0.55;

        b.x = clamp(b.x + Math.cos(ang) * spd * dt, 70, CONFIG.WORLD_W - 70);
        b.y = clamp(b.y + Math.sin(ang) * spd * dt, 90, CONFIG.WORLD_H - 90);
        b.animTime += dt * (b.state === 'chase' ? 9.5 : 5.5) * (b.slowedTimer > 0 ? 0.5 : 1);

        b.stepTimer -= dt;
        if (b.stepTimer <= 0) {
          b.stepTimer = b.state === 'chase' ? 0.24 : 0.38;
          NS.sound.playBossStep(b.x, b.y);
        }

        const isDisguised = this.player.char.id === 'laoliu' && this.player.skillActive > 0;
        if (!isDisguised && dist(b.x, b.y, this.player.x, this.player.y) < 38) {
          this.triggerClimax(false, 'boss', b.bossId);
          return;
        }
      }

      if (anySpotted) {
        this.player.spotMeter += dt;
        if (this.player.spotMeter > CONFIG.PLAYER.SPOT_LIMIT * 0.35 && !this.player.spotWarned) {
          this.player.spotWarned = true;
          this.sayPlayer(null, CONFIG.CHAR_QUOTES[this.player.char.id].almostSpotted, 2.2, true);
        }
        if (this.player.spotMeter >= CONFIG.PLAYER.SPOT_LIMIT) {
          this.triggerClimax(false, 'boss', spotterBoss ? spotterBoss.bossId : this.bosses[0].bossId);
        }
      } else {
        this.player.spotMeter = Math.max(0, this.player.spotMeter - dt * 2.25);
        if (this.player.spotMeter < 0.1) this.player.spotWarned = false;
      }
    }

    getDogSmellRange() {
      const panghuFactor = this.player.char.id === 'panghu' ? 0.75 : this.player.char.id === 'leo' ? 0.85 : 1.0;
      return (310 + this.player.carried.length * 18) * panghuFactor;
    }

    updateDogs(dt) {
      const CONFIG = NS.CONFIG;
      const smellRange = this.getDogSmellRange();

      for (const d of this.dogs) {
        d.lastSmellRange = smellRange;
        if (d.bubble.timer > 0) d.bubble.timer -= dt;
        if (d.slowedTimer > 0) d.slowedTimer = Math.max(0, d.slowedTimer - dt);
        if (d.blindedTimer > 0) d.blindedTimer = Math.max(0, d.blindedTimer - dt);

        if (d.sausageTimer > 0) {
          d.sausageTimer -= dt;
          continue;
        }
        const landedSausage = this.thrownSausages.find((s) => s.landed);
        if (landedSausage) {
          const dd = dist(d.x, d.y, landedSausage.x, landedSausage.y);
          if (dd < 400) {
            const ang = Math.atan2(landedSausage.y - d.y, landedSausage.x - d.x);
            d.x += Math.cos(ang) * 215 * dt;
            d.y += Math.sin(ang) * 215 * dt;
            d.facing = Math.cos(ang) >= 0 ? 1 : -1;
            d.animTime += dt * 10;
            if (dd < 26) {
              const bonus = landedSausage.durationBonus || 5.0;
              const idx = this.thrownSausages.indexOf(landedSausage);
              if (idx >= 0) this.thrownSausages.splice(idx, 1);
              d.sausageTimer = bonus;
              d.wasChasing = false;
              this.setBubble(d, pick(CONFIG.QUOTES.dogSausage), 4.0);
              this.addFloat(d.x, d.y - 26, `${d.name}叛变 +${bonus}s`, '#ffb088');
            }
            continue;
          }
        }

        if (d.tiredTimer > 0) {
          d.tiredTimer -= dt;
          d.stamina = Math.min(100, d.stamina + dt * 30);
          d.pantTimer -= dt;
          if (d.pantTimer <= 0) {
            d.pantTimer = 0.62;
            NS.sound.playDogPant(d.x, d.y);
          }
          continue;
        }

        const isDisguised = this.player.char.id === 'laoliu' && this.player.skillActive > 0;
        const distToPlayer = dist(d.x, d.y, this.player.x, this.player.y);
        const canSmell = !isDisguised && d.blindedTimer <= 0 && distToPlayer < smellRange;

        if (isDisguised && distToPlayer < smellRange && (d.wasChasing || d.bubble.timer <= 0)) {
          this.setBubble(d, pick(CONFIG.QUOTES.dogConfused || ['咦？人味儿咋变甘蔗味儿了？']), 2.4);
        }

        if (canSmell) {
          const ang = Math.atan2(this.player.y - d.y, this.player.x - d.x);
          const dogSpd = (this.stage.id === 'frenzy' ? 162 : 174) * (d.slowedTimer > 0 ? 0.45 : 1);
          d.x = clamp(d.x + Math.cos(ang) * dogSpd * dt, 60, CONFIG.WORLD_W - 60);
          d.y = clamp(d.y + Math.sin(ang) * dogSpd * dt, 75, CONFIG.WORLD_H - 75);
          d.facing = Math.cos(ang) >= 0 ? 1 : -1;
          d.animTime += dt * 11;
          d.stamina -= dt * (this.stage.id === 'frenzy' ? 25 : 18);

          if (!d.wasChasing) {
            d.wasChasing = true;
            d.barkTimer = 2.0;
            NS.sound.playBark(d.x, d.y, distToPlayer < 460);
            this.addRipple(d.x, d.y - 16, 78, 'rgba(255, 183, 107, 0.72)');
            this.setBubble(d, pick(CONFIG.QUOTES.dogBark), 2.4);
          }

          d.barkTimer -= dt;
          if (d.barkTimer <= 0) {
            d.barkTimer = 2.0;
            NS.sound.playBark(d.x, d.y, distToPlayer < 420);
            this.addRipple(d.x, d.y - 16, 72, 'rgba(255, 183, 107, 0.65)');
            this.setBubble(d, pick(CONFIG.QUOTES.dogBark), 2.2);
          }
          d.pantTimer -= dt;
          if (d.pantTimer <= 0) {
            d.pantTimer = 0.8;
            NS.sound.playDogPant(d.x, d.y);
          }

          if (d.stamina <= 0) {
            d.tiredTimer = this.stage.id === 'frenzy' ? 4.4 : 3.2;
            d.wasChasing = false;
            this.setBubble(d, pick(CONFIG.QUOTES.dogTired), 3.0);
          }

          if (distToPlayer < 33) {
            const nearestBoss = this.bosses[0];
            this.triggerClimax(false, 'dog', nearestBoss ? nearestBoss.bossId : 'shushu');
            return;
          }
        } else {
          d.wasChasing = false;
          const b = this.bosses[0];
          const tx = b.x + Math.cos(this.time * 1.4 + d.y) * 95;
          const ty = b.y + Math.sin(this.time * 1.4 + d.x) * 95;
          const ang = Math.atan2(ty - d.y, tx - d.x);
          const patrolSpd = 116 * (d.slowedTimer > 0 ? 0.5 : 1);
          d.x += Math.cos(ang) * patrolSpd * dt;
          d.y += Math.sin(ang) * patrolSpd * dt;
          d.facing = Math.cos(ang) >= 0 ? 1 : -1;
          d.animTime += dt * 6;
          d.stamina = Math.min(100, d.stamina + dt * 16);

          d.patrolBarkTimer -= dt;
          if (d.patrolBarkTimer <= 0) {
            d.patrolBarkTimer = 5.2 + Math.random() * 3.2;
            NS.sound.playBark(d.x, d.y, false);
            this.addRipple(d.x, d.y - 16, 64, 'rgba(255, 206, 126, 0.55)');
            this.setBubble(d, '汪！谁在偷甘蔗！', 2.0);
          }
        }
      }
    }

    updatePeer(dt) {
      const peer = this.peer;
      if (peer.bubble.timer > 0) peer.bubble.timer -= dt;
      if (peer.state === 'caught') {
        peer.caughtTimer -= dt;
        if (peer.caughtTimer <= 0) {
          peer.state = 'sneak';
          const pt = this.randomPathPoint();
          peer.tx = pt.x;
          peer.ty = pt.y;
        }
        return;
      }
      const dd = dist(peer.x, peer.y, peer.tx, peer.ty);
      if (dd < 24) {
        const pt = this.randomPathPoint();
        peer.tx = pt.x;
        peer.ty = pt.y;
      } else {
        const ang = Math.atan2(peer.ty - peer.y, peer.tx - peer.x);
        peer.x += Math.cos(ang) * 86 * dt;
        peer.y += Math.sin(ang) * 86 * dt;
        peer.facing = Math.cos(ang) >= 0 ? 1 : -1;
        peer.animTime += dt * 6;
      }
    }

    updateFx(dt) {
      if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 24);
      for (let i = this.ripples.length - 1; i >= 0; i--) {
        const r = this.ripples[i];
        r.r += dt * 290;
        r.alpha = Math.max(0, 1 - r.r / r.maxR);
        if (r.r >= r.maxR) this.ripples.splice(i, 1);
      }
      for (let i = this.slashes.length - 1; i >= 0; i--) {
        this.slashes[i].life -= dt;
        if (this.slashes[i].life <= 0) this.slashes.splice(i, 1);
      }
      for (let i = this.hitSparks.length - 1; i >= 0; i--) {
        this.hitSparks[i].life -= dt;
        if (this.hitSparks[i].life <= 0) this.hitSparks.splice(i, 1);
      }
      for (let i = this.skillRings.length - 1; i >= 0; i--) {
        const sr = this.skillRings[i];
        sr.life -= dt;
        const prog = 1 - clamp(sr.life / sr.maxLife, 0, 1);
        sr.r = 16 + (sr.maxR - 16) * (1 - Math.pow(1 - prog, 2.2));
        if (sr.life <= 0) this.skillRings.splice(i, 1);
      }
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const pt = this.particles[i];
        if (pt.kind === 'leaf') {
          pt.vx *= Math.max(0, 1 - dt * 2.2);
          pt.vy = Math.min(75, pt.vy + 115 * dt);
          pt.x += (pt.vx + Math.sin(this.time * 7 + pt.swaySeed) * 26) * dt;
          pt.y += pt.vy * dt;
          pt.rot += pt.vrot * dt;
        } else if (pt.kind === 'skillStar') {
          pt.vx *= Math.max(0, 1 - dt * 2.5);
          pt.vy -= 18 * dt;
          pt.x += pt.vx * dt;
          pt.y += pt.vy * dt;
          pt.rot += pt.vrot * dt;
        } else if (pt.kind === 'mist') {
          pt.vx *= Math.max(0, 1 - dt * 1.8);
          pt.vy *= Math.max(0, 1 - dt * 1.8);
          pt.x += pt.vx * dt;
          pt.y += pt.vy * dt;
          pt.size += dt * 12;
        } else if (pt.kind === 'spark') {
          pt.vx *= Math.max(0, 1 - dt * 6);
          pt.vy *= Math.max(0, 1 - dt * 6);
          pt.x += pt.vx * dt;
          pt.y += pt.vy * dt;
        } else if (pt.kind === 'segment') {
          pt.x += pt.vx * dt;
          pt.y += pt.vy * dt;
          pt.vy += 380 * dt;
          pt.rot += pt.vrot * dt;
        } else {
          pt.x += pt.vx * dt;
          pt.y += pt.vy * dt;
          pt.vy += 320 * dt;
        }
        pt.life -= dt;
        if (pt.life <= 0) this.particles.splice(i, 1);
      }
      for (let i = this.floats.length - 1; i >= 0; i--) {
        const fl = this.floats[i];
        fl.y -= 36 * dt;
        fl.life -= dt;
        if (fl.life <= 0) this.floats.splice(i, 1);
      }
      for (let i = this.climaxConfetti.length - 1; i >= 0; i--) {
        const cf = this.climaxConfetti[i];
        cf.x += cf.vx * dt;
        cf.y += cf.vy * dt;
        cf.vy += 260 * dt;
        cf.rot += cf.vrot * dt;
        cf.life -= dt;
        if (cf.life <= 0) this.climaxConfetti.splice(i, 1);
      }
    }

    // 相机四周安全留白：走到顶部/底部边缘时仍允许镜头继续跟移，避免顶部HUD或底部摇杆按钮遮挡地图内容与藏蔗据点
    getCameraBounds() {
      const CONFIG = NS.CONFIG;
      const padTop = 195;
      const padBottom = 165;
      const padSide = 28;
      const minX = -padSide;
      const maxX = Math.max(minX, CONFIG.WORLD_W - this.viewW + padSide);
      const minY = -padTop;
      const maxY = Math.max(minY, CONFIG.WORLD_H - this.viewH + padBottom);
      return { minX, maxX, minY, maxY };
    }

    updateCamera(dt) {
      const bounds = this.getCameraBounds();
      const targetX = clamp(this.player.x - this.viewW * 0.5, bounds.minX, bounds.maxX);
      const targetY = clamp(this.player.y - this.viewH * 0.52, bounds.minY, bounds.maxY);
      this.cam.x += (targetX - this.cam.x) * Math.min(1, dt * 8);
      this.cam.y += (targetY - this.cam.y) * Math.min(1, dt * 8);
    }

    triggerClimax(escaped, caughtBy, bossId = null) {
      if (this.state === 'climax' || this.state === 'ended') return;
      this.state = 'climax';
      this.caughtBy = caughtBy;
      this.caughtByBossId = bossId || (this.bosses[0] ? this.bosses[0].bossId : 'shushu');
      NS.sound.stopBgm(true);
      NS.sound.stopAllVoices();
      this.shake = 15;

      // 立刻通知 UI 隐藏左下摇杆和右下按钮，彻底消除对白框遮挡！
      this.ui.onStateChange('climax');

      const snap = this.getHudSnapshot();
      const cid = this.player.char.id;
      const scenario = NS.getCaughtScenario(cid, this.caughtByBossId, snap.count, snap.totalValue, snap.entryFee, caughtBy);
      this.caughtScenario = scenario;
      this.climax = { escaped: false, caughtBy, bossId: this.caughtByBossId, timer: 4.8, maxTimer: 4.8, speaker: 'player' };

      NS.sound.playCaught();
      setTimeout(() => NS.sound.playStampSlam(), 140);

      // 生成印章砸落星光礼花粒子
      const palette = snap.netProfit >= 0
        ? ['#ffe27a', '#6ee79a', '#ff8a6b', '#ffffff']
        : ['#ff70a6', '#72d6ff', '#ffd166', '#ffffff'];
      this.climaxConfetti = [];
      for (let i = 0; i < 36; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 90 + Math.random() * 240;
        this.climaxConfetti.push({
          x: this.viewW * 0.5,
          y: this.viewH * 0.34,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - 110,
          size: 4 + Math.random() * 6,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 10,
          color: pick(palette),
          life: 1.4 + Math.random() * 1.2,
          maxLife: 2.6,
        });
      }

      this.setBubble(this.player, scenario.playerLine, 2.8);
      this.bosses.forEach((b) => { b.bubble.timer = 0; });
      const speakingBoss = this.bosses.find((b) => b.bossId === this.caughtByBossId) || this.bosses[0];

      NS.sound.playCaughtSequence(
        cid,
        scenario.bossVoiceKey,
        () => {
          if (this.climax) {
            this.climax.speaker = 'boss';
            if (speakingBoss) this.setBubble(speakingBoss, scenario.bossLine, 2.8);
          }
        },
        () => {
          if (this.climax) {
            this.climax.timer = Math.min(this.climax.timer, 0.48);
          }
        }
      );
    }

    updateClimax(dt) {
      this.updateFx(dt);
      this.climax.timer -= dt;
      if (this.climax.timer <= 0) {
        const { escaped, caughtBy } = this.climax;
        this.finishRound(escaped, caughtBy);
      }
    }

    finishRound(escaped, caughtBy) {
      if (this.state === 'ended') return;
      this.state = 'ended';

      const snap = this.getHudSnapshot();
      const scenario = this.caughtScenario;
      const bossCfg = NS.getBossById(this.caughtByBossId);

      const result = {
        escaped: false,
        caughtBy,
        bossId: bossCfg.id,
        bossName: bossCfg.name,
        chaseTime: this.chaseTime,
        caughtBadge: scenario ? scenario.badge : '现行犯',
        stampKey: scenario ? scenario.stampKey : 'stampFailFree',
        stampImg: scenario ? this.images[scenario.stampKey] : this.images.stampFailFree,
        stageId: this.stage.id,
        stageIndex: this.stage.index,
        stageName: this.stage.name,
        entryFee: snap.entryFee,
        totalValue: snap.totalValue,
        netProfit: snap.netProfit,
        charId: this.player.char.id,
        charName: this.player.char.name,
        totalCount: snap.count,
        carriedCount: snap.carriedCount,
        stashedCount: snap.stashedCount,
        byType: { ...this.player.byType },
        posterQuote: scenario ? scenario.posterQuote : '交了门票被按在地上，下次一定血赚！',
        bgImg: this.images.posterStageBg,
        charSheetImg: this.images[this.player.char.sheet],
        caughtSpriteImg: this.images[this.player.char.caughtKey],
        dogSheetImg: this.images.sheetDog,
      };

      this.ui.onStateChange('ended', result);
    }

    // ==================== 渲染管线 ====================
    drawSheetFrame(ctx, sheetImg, frameIdx, x, y, size, facing = 1, scaleY = 1) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(facing, scaleY);
      if (sheetImg && sheetImg.complete && sheetImg.naturalWidth > 0) {
        const sw = sheetImg.naturalWidth / 4;
        const sh = sheetImg.naturalHeight;
        ctx.drawImage(sheetImg, frameIdx * sw, 0, sw, sh, -size / 2, -size * 0.84, size, size);
      } else {
        ctx.fillStyle = '#8be08d';
        ctx.beginPath();
        ctx.arc(0, -18, size * 0.28, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    render() {
      const ctx = this.ctx;
      ctx.save();
      ctx.scale(this.dpr, this.dpr);

      const sx = (Math.random() - 0.5) * this.shake;
      const sy = (Math.random() - 0.5) * this.shake;

      ctx.fillStyle = '#15252d';
      ctx.fillRect(0, 0, this.viewW, this.viewH);

      ctx.save();
      ctx.translate(-this.cam.x + sx, -this.cam.y + sy);

      this.drawGroundAndBeds(ctx);
      this.drawHideout(ctx);
      this.drawDogSmellZones(ctx);
      this.drawStashGuideLine(ctx);
      this.drawRipples(ctx);
      this.drawProps(ctx);
      this.drawCanes(ctx, 'back');
      this.drawPeer(ctx);
      this.drawDogs(ctx);
      this.drawPlayer(ctx);
      this.drawBosses(ctx);
      this.drawCanes(ctx, 'front');
      this.drawParticles(ctx);

      ctx.restore();

      this.drawLightingLayer(ctx);

      if (this.stage.rain) {
        this.drawRainAndLightning(ctx);
      }

      this.drawSkillScreenGlow(ctx);

      ctx.save();
      ctx.translate(-this.cam.x + sx, -this.cam.y + sy);
      this.drawStashGuidePill(ctx);
      this.drawOverlayIndicators(ctx);
      ctx.restore();

      if (this.state === 'climax' && this.climax) {
        this.drawClimaxOverlay(ctx);
      }

      ctx.restore();
    }

    drawGroundAndBeds(ctx) {
      const CONFIG = NS.CONFIG;
      ctx.fillStyle = this.stage.rain ? '#26373d' : '#31423b';
      ctx.fillRect(36, 40, CONFIG.WORLD_W - 72, CONFIG.WORLD_H - 80);

      for (const b of this.beds) {
        ctx.fillStyle = '#1b312f';
        roundRectPath(ctx, b.x, b.y, b.w, b.h, 18);
        ctx.fill();
        ctx.strokeStyle = 'rgba(130, 195, 145, 0.22)';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.strokeStyle = 'rgba(110, 170, 130, 0.1)';
        ctx.lineWidth = 1.5;
        for (let ly = b.y + 32; ly < b.y + b.h - 14; ly += 42) {
          ctx.beginPath();
          ctx.moveTo(b.x + 12, ly);
          ctx.lineTo(b.x + b.w - 12, ly);
          ctx.stroke();
        }
      }

      for (const pd of this.puddles) {
        ctx.fillStyle = 'rgba(72, 128, 152, 0.45)';
        ctx.beginPath();
        ctx.ellipse(pd.x, pd.y, pd.rx, pd.ry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(165, 224, 245, 0.35)';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      ctx.strokeStyle = '#687b75';
      ctx.lineWidth = 5;
      ctx.strokeRect(36, 40, CONFIG.WORLD_W - 72, CONFIG.WORLD_H - 80);
    }

    // 土狗双层嗅觉圈：柔和微亮底晕 + 旋转虚线警戒环（与老板的扇形强光手电清晰区分）
    drawDogSmellZones(ctx) {
      for (const d of this.dogs) {
        if (d.tiredTimer > 0) continue;
        const lured = d.sausageTimer > 0 || d.blindedTimer > 0;
        const chasing = !lured && d.wasChasing;
        const r = lured ? 68 : (d.lastSmellRange || 310);

        ctx.save();
        ctx.translate(d.x, d.y);

        // 柔和径向嗅觉底晕
        const g = ctx.createRadialGradient(0, 0, 12, 0, 0, r);
        if (lured) {
          g.addColorStop(0, 'rgba(255, 152, 188, 0.24)');
          g.addColorStop(1, 'rgba(255, 152, 188, 0)');
        } else if (chasing) {
          const pulse = 0.78 + Math.sin(this.time * 9) * 0.22;
          g.addColorStop(0, `rgba(255, 112, 76, ${0.26 * pulse})`);
          g.addColorStop(0.75, `rgba(255, 112, 76, ${0.11 * pulse})`);
          g.addColorStop(1, 'rgba(255, 112, 76, 0)');
        } else {
          g.addColorStop(0, 'rgba(255, 206, 112, 0.16)');
          g.addColorStop(0.78, 'rgba(255, 206, 112, 0.06)');
          g.addColorStop(1, 'rgba(255, 206, 112, 0)');
        }
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();

        // 旋转虚线嗅觉边界环
        ctx.strokeStyle = lured
          ? 'rgba(255, 158, 198, 0.78)'
          : chasing
            ? 'rgba(255, 116, 82, 0.85)'
            : 'rgba(255, 214, 126, 0.52)';
        ctx.lineWidth = chasing ? 2.8 : 2;
        ctx.setLineDash(lured ? [6, 6] : [12, 9]);
        ctx.lineDashOffset = -this.time * (chasing ? 44 : 18);
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        // 追击时增加脉冲嗅觉波纹
        if (chasing) {
          const waveP = (this.time * 1.4) % 1;
          ctx.strokeStyle = `rgba(255, 130, 92, ${(1 - waveP) * 0.65})`;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(0, 0, 28 + waveP * (r - 28), 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    drawHideout(ctx) {
      const p = this.player;
      const carrying = p.carried.length > 0;
      const nearest = this.findNearestHideout();
      for (const h of this.hideouts) {
        this._drawSingleHideout(ctx, h, h === nearest, carrying);
      }
    }

    _drawSingleHideout(ctx, h, isNearest, carrying) {
      const stashed = h.stashed || [];
      const isShed = h.id === 'sw' || h.id === 'nw';
      const img = isShed ? this.images.hideoutShed : this.images.hideoutBasket;
      const ringPulse = 0.72 + Math.sin(this.time * 4.5 + h.x) * 0.28 + h.pulse * 0.45;
      const bounceScale = 1 + Math.sin(h.pulse * Math.PI) * 0.14;

      ctx.save();
      ctx.translate(h.x, h.y);

      const glow = ctx.createRadialGradient(0, 0, 10, 0, 0, h.r * 1.28);
      glow.addColorStop(0, carrying ? `rgba(255, 224, 122, ${0.42 * ringPulse})` : 'rgba(130, 232, 166, 0.22)');
      glow.addColorStop(1, 'rgba(255, 224, 122, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, h.r * 1.28, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = carrying ? '#ffe27a' : 'rgba(138, 226, 168, 0.65)';
      ctx.lineWidth = carrying ? 3 : 2;
      ctx.setLineDash([8, 6]);
      ctx.lineDashOffset = -this.time * 18;
      ctx.beginPath();
      ctx.ellipse(0, 10, h.r * 0.86, h.r * 0.54, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // 地面柔影
      ctx.fillStyle = 'rgba(10, 20, 20, 0.52)';
      ctx.beginPath();
      ctx.ellipse(0, 15, isShed ? 48 : 38, isShed ? 18 : 15, 0, 0, Math.PI * 2);
      ctx.fill();

      // 精绘透明图资（草棚 / 竹筐）+ 卸货弹性缩放
      ctx.save();
      ctx.translate(0, 16);
      ctx.scale(bounceScale, bounceScale);
      if (img && img.complete && img.naturalWidth > 0) {
        const drawSize = isShed ? 122 : 98;
        const offsetY = isShed ? -drawSize * 0.84 : -drawSize * 0.86;
        ctx.drawImage(img, -drawSize / 2, offsetY, drawSize, drawSize);

        // 灯笼 / 萤火虫玻璃瓶暖光微呼吸
        const lampFlicker = 0.62 + Math.sin(this.time * 6.2 + h.x) * 0.38;
        const lx = isShed ? 2 : -17;
        const ly = isShed ? -32 : -40;
        const lr = isShed ? 24 : 20;
        const lg = ctx.createRadialGradient(lx, ly, 2, lx, ly, lr);
        lg.addColorStop(0, `rgba(255, 224, 128, ${0.42 * lampFlicker})`);
        lg.addColorStop(1, 'rgba(255, 184, 72, 0)');
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.arc(lx, ly, lr, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = '#d9a85b';
        ctx.strokeStyle = '#5e3818';
        ctx.lineWidth = 3;
        roundRectPath(ctx, -34, -30, 68, 30, 14);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();

      // Q版圆滚贴纸木牌
      const signText = stashed.length > 0 ? `${h.label} · 存${stashed.length}根` : (isNearest && carrying ? `${h.label} · 最近据点` : `${h.label} · 存蔗`);
      ctx.font = '900 12px "PingFang SC", sans-serif';
      const tw = ctx.measureText(signText).width + 22;
      ctx.fillStyle = '#141b36';
      roundRectPath(ctx, -tw / 2, 29, tw, 25, 12.5);
      ctx.fill();
      ctx.fillStyle = 'rgba(39, 52, 100, 0.96)';
      ctx.strokeStyle = '#ffcf5c';
      ctx.lineWidth = 2.5;
      roundRectPath(ctx, -tw / 2, 26, tw, 25, 12.5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fff3c4';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(signText, 0, 39);

      ctx.restore();
    }

    getStashGuideContext() {
      if (this.state !== 'playing') return null;
      const p = this.player;
      const maxCarry = this.getMaxCarry();
      const hintAt = this.getStashHintAt();
      if (p.carried.length < hintAt) return null;

      const nearest = this.findNearestHideout();
      if (!nearest) return null;
      const full = p.carried.length >= maxCarry;
      const hx = nearest.x;
      const hy = nearest.y;
      const px = p.x;
      const py = p.y + 2;
      const d = dist(px, py, hx, hy);
      const ang = Math.atan2(hy - py, hx - px);
      return { nearest, full, maxCarry, hx, hy, px, py, d, ang };
    }

    drawStashGuideLine(ctx) {
      const g = this.getStashGuideContext();
      if (!g) return;
      const { nearest, full, px, py, d, ang } = g;
      const startOffset = 34;
      const endOffset = 44;
      if (d < Math.max(nearest.r, startOffset + endOffset + 12)) return;

      const sx = px + Math.cos(ang) * startOffset;
      const sy = py + Math.sin(ang) * startOffset;
      const ex = px + Math.cos(ang) * (d - endOffset);
      const ey = py + Math.sin(ang) * (d - endOffset);
      const lineColor = full ? '#ffdc6b' : '#8ef5a8';
      const glowColor = full ? 'rgba(255, 138, 107, 0.72)' : 'rgba(110, 231, 154, 0.58)';

      ctx.save();
      ctx.strokeStyle = glowColor;
      ctx.lineWidth = full ? 7.5 : 5.5;
      ctx.lineCap = 'round';
      ctx.setLineDash([14, 14]);
      ctx.lineDashOffset = -this.time * (full ? 72 : 48);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.stroke();

      ctx.strokeStyle = lineColor;
      ctx.lineWidth = full ? 3.8 : 2.8;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.stroke();
      ctx.setLineDash([]);

      const step = 95;
      const offset = (this.time * (full ? 72 : 48)) % step;
      for (let distAlong = startOffset + 28 + offset; distAlong < d - endOffset - 18; distAlong += step) {
        const ax = px + Math.cos(ang) * distAlong;
        const ay = py + Math.sin(ang) * distAlong;
        ctx.save();
        ctx.translate(ax, ay);
        ctx.rotate(ang);
        ctx.fillStyle = full ? '#fff4b8' : '#d8ffdf';
        ctx.strokeStyle = '#182b3a';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(7, 0);
        ctx.lineTo(-5, -5.5);
        ctx.lineTo(-2, 0);
        ctx.lineTo(-5, 5.5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }

    drawStashGuidePill(ctx) {
      const g = this.getStashGuideContext();
      if (!g) return;
      const { nearest, full, maxCarry, px, py, d, ang } = g;
      if (d < 135) return;

      const labelDist = Math.max(98, Math.min(148, d * 0.48));
      const lx = px + Math.cos(ang) * labelDist;
      const ly = py + Math.sin(ang) * labelDist - 14;
      const tip = full ? `背满${maxCarry}根！去${nearest.label} (${Math.round(d / 12)}m)` : `背重走得慢 · ${nearest.label} (${Math.round(d / 12)}m)`;

      ctx.save();
      ctx.font = '900 12px "PingFang SC", sans-serif';
      const tw = ctx.measureText(tip).width + 22;
      ctx.fillStyle = '#141b36';
      roundRectPath(ctx, lx - tw / 2, ly - 10.5, tw, 27, 13.5);
      ctx.fill();
      ctx.fillStyle = 'rgba(39, 52, 100, 0.96)';
      ctx.strokeStyle = full ? '#ff8577' : '#5ef2a8';
      ctx.lineWidth = 2.5;
      roundRectPath(ctx, lx - tw / 2, ly - 13.5, tw, 27, 13.5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = full ? '#ffe68a' : '#c4ffd8';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tip, lx, ly + 0.5);
      ctx.restore();
    }

    drawCanes(ctx, layer) {
      const CONFIG = NS.CONFIG;
      const viewMinX = this.cam.x - 75;
      const viewMaxX = this.cam.x + this.viewW + 75;
      const viewMinY = this.cam.y - 85;
      const viewMaxY = this.cam.y + this.viewH + 85;
      const py = this.player.y;

      for (const c of this.canes) {
        if (c.x < viewMinX || c.x > viewMaxX || c.y < viewMinY || c.y > viewMaxY) continue;
        const isFront = c.y > py + 6;
        if ((layer === 'front' && !isFront) || (layer === 'back' && isFront)) continue;

        const cfg = CONFIG.CANES[c.type];
        if (c.cut) {
          ctx.fillStyle = '#475c4b';
          ctx.beginPath();
          ctx.ellipse(c.x, c.y + 4, 10, 5, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = cfg.nodeColor;
          ctx.beginPath();
          ctx.ellipse(c.x, c.y + 2, 6, 3, 0, 0, Math.PI * 2);
          ctx.fill();
          continue;
        }

        ctx.save();
        const isBeingChopped = this.player.chopping === c && this.player.chopProgress > 0;
        const chopTilt = isBeingChopped ? this.player.chopProgress * 22 * this.player.facing : 0;
        const sway = Math.sin(this.time * 2.0 + c.swaySeed) * 3.8 + c.bendX + chopTilt + (c.shake > 0 ? Math.sin(this.time * 55) * 6 : 0);

        ctx.fillStyle = 'rgba(8, 18, 20, 0.4)';
        ctx.beginPath();
        ctx.ellipse(c.x, c.y + 5, 13, 6, 0, 0, Math.PI * 2);
        ctx.fill();

        [-4.5, 4.5].forEach((ox, idx) => {
          const h = idx === 0 ? c.height : c.height * 0.86;
          ctx.strokeStyle = cfg.stalkColor;
          ctx.lineWidth = 6.2;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(c.x + ox, c.y + 4);
          ctx.quadraticCurveTo(c.x + ox + sway * 0.45, c.y - h * 0.5, c.x + ox + sway, c.y - h);
          ctx.stroke();

          if (isBeingChopped) {
            const cutY = c.y - 14;
            const cutW = 3 + this.player.chopProgress * 5.5;
            ctx.strokeStyle = '#fff9d6';
            ctx.lineWidth = 2.4;
            ctx.beginPath();
            ctx.moveTo(c.x + ox - cutW, cutY - 2);
            ctx.lineTo(c.x + ox + cutW, cutY + 2);
            ctx.stroke();
          }

          ctx.strokeStyle = cfg.nodeColor;
          ctx.lineWidth = 1.8;
          [0.34, 0.66].forEach((ratio) => {
            const nx = c.x + ox + sway * ratio;
            const ny = c.y + 4 - h * ratio;
            ctx.beginPath();
            ctx.moveTo(nx - 3, ny);
            ctx.lineTo(nx + 3, ny);
            ctx.stroke();
          });
        });

        ctx.strokeStyle = cfg.leafColor;
        ctx.lineWidth = 2.8;
        [-19, -7, 8, 20].forEach((lx) => {
          ctx.beginPath();
          ctx.moveTo(c.x + sway, c.y - c.height * 0.82);
          ctx.quadraticCurveTo(c.x + sway + lx * 0.55, c.y - c.height - 14, c.x + sway + lx, c.y - c.height * 0.72);
          ctx.stroke();
        });

        if (c.type === 'gold') {
          const gPulse = 0.55 + Math.sin(this.time * 5 + c.swaySeed) * 0.45;
          ctx.fillStyle = `rgba(255, 242, 148, ${gPulse})`;
          ctx.beginPath();
          ctx.arc(c.x + sway, c.y - c.height - 4, 5.5, 0, Math.PI * 2);
          ctx.fill();
        } else if (c.type === 'purple') {
          ctx.fillStyle = 'rgba(232, 174, 232, 0.8)';
          ctx.beginPath();
          ctx.arc(c.x + sway, c.y - c.height - 3, 3.8, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    // 地面可拾取道具：无文字，精绘纯图标 + 半透明流光泡泡膜；丢出去的肠：无泡泡膜 + 抛物线 + 香气波纹
    drawProps(ctx) {
      const CONFIG = NS.CONFIG;
      const imgMap = {
        sickle: this.images.propSickle,
        sausage: this.images.propSausage,
        slipper: this.images.propSlipper,
      };

      for (const pr of this.props) {
        const cfg = CONFIG.PROPS[pr.type];
        const by = Math.sin(pr.bob) * 5;
        const pulse = 0.8 + Math.sin(this.time * 4.5 + pr.bob) * 0.2;

        ctx.save();
        ctx.translate(pr.x, pr.y);

        // 地面阴影
        ctx.fillStyle = 'rgba(8, 16, 24, 0.52)';
        ctx.beginPath();
        ctx.ellipse(0, 18, 20, 8, 0, 0, Math.PI * 2);
        ctx.fill();

        // 柔和底光环
        const halo = ctx.createRadialGradient(0, by, 6, 0, by, 34);
        halo.addColorStop(0, cfg.color + '66');
        halo.addColorStop(1, cfg.color + '00');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(0, by, 34, 0, Math.PI * 2);
        ctx.fill();

        // 精绘道具图标
        const iconImg = imgMap[pr.type];
        if (iconImg && iconImg.complete && iconImg.naturalWidth > 0) {
          ctx.drawImage(iconImg, -19, by - 19, 38, 38);
        }

        // 半透明流光泡泡膜包裹（一眼区分“可拾取” vs “扔出去给狗吃的”）
        const bubR = 23.5 + (pulse - 0.8) * 3;
        const bubGrad = ctx.createRadialGradient(-7, by - 8, 3, 0, by, bubR);
        bubGrad.addColorStop(0, 'rgba(255, 255, 255, 0.36)');
        bubGrad.addColorStop(0.65, 'rgba(165, 232, 255, 0.12)');
        bubGrad.addColorStop(1, 'rgba(255, 236, 175, 0.42)');
        ctx.fillStyle = bubGrad;
        ctx.beginPath();
        ctx.arc(0, by, bubR, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = `rgba(218, 246, 255, ${0.72 * pulse})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, by, bubR, 0, Math.PI * 2);
        ctx.stroke();

        // 泡泡高光月牙
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
        ctx.lineWidth = 2.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, by, bubR - 5, -Math.PI * 0.82, -Math.PI * 0.48);
        ctx.stroke();

        ctx.restore();
      }

      // 扔出去给狗吃的火腿肠（无泡泡膜，抛物线飞行 + 落地弹跳 + 香气波纹）
      const sImg = this.images.propSausage;
      for (const s of this.thrownSausages) {
        const arcH = !s.landed
          ? Math.sin(s.flightT * Math.PI) * 62
          : s.bounceT > 0
            ? Math.sin((s.bounceT / 0.28) * Math.PI) * 14
            : 0;

        ctx.save();
        ctx.translate(s.x, s.y);

        // 地面投影
        ctx.fillStyle = 'rgba(10, 18, 24, 0.5)';
        ctx.beginPath();
        ctx.ellipse(0, 8, Math.max(8, 16 - arcH * 0.12), Math.max(4, 7 - arcH * 0.05), 0, 0, Math.PI * 2);
        ctx.fill();

        // 落地后的诱狗香气波纹
        if (s.landed) {
          const wave = (this.time * 1.8) % 1;
          ctx.strokeStyle = `rgba(255, 164, 120, ${(1 - wave) * 0.82})`;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.ellipse(0, 4, 16 + wave * 38, 9 + wave * 20, 0, 0, Math.PI * 2);
          ctx.stroke();
        }

        // 火腿肠本体（飞行时旋转）
        ctx.translate(0, -arcH);
        ctx.rotate(!s.landed ? s.flightT * Math.PI * 3 : -0.35);
        if (sImg && sImg.complete && sImg.naturalWidth > 0) {
          ctx.drawImage(sImg, -17, -17, 34, 34);
        } else {
          ctx.fillStyle = '#e85d4a';
          roundRectPath(ctx, -14, -5, 28, 10, 5);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    drawPlayer(ctx) {
      const CONFIG = NS.CONFIG;
      const p = this.player;
      const c = p.char;
      const sheet = this.images[c.sheet];

      for (const af of p.afterimages) {
        ctx.save();
        ctx.globalAlpha = af.alpha * 0.52;
        this.drawSheetFrame(ctx, sheet, af.frame, af.x, af.y, 78, af.facing);
        ctx.restore();
      }

      ctx.fillStyle = 'rgba(8, 18, 22, 0.48)';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + 4, 21, 8, 0, 0, Math.PI * 2);
      ctx.fill();

      if (p.skillActive > 0 || p.skillFlash > 0) {
        const rgb = c.glowRgb || '255, 224, 118';
        const pulse = 0.78 + Math.sin(this.time * 8) * 0.22;
        const auraAlpha = p.skillActive > 0 ? (0.48 * pulse + p.skillFlash * 0.25) : p.skillFlash * 0.55;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const halo = ctx.createRadialGradient(p.x, p.y - 18, 6, p.x, p.y - 18, 56 + p.skillFlash * 16);
        halo.addColorStop(0, `rgba(${rgb}, ${Math.min(0.75, auraAlpha)})`);
        halo.addColorStop(0.55, `rgba(${rgb}, ${auraAlpha * 0.42})`);
        halo.addColorStop(1, `rgba(${rgb}, 0)`);
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(p.x, p.y - 18, 56 + p.skillFlash * 16, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = `rgba(${rgb}, ${Math.min(0.85, auraAlpha * 1.15)})`;
        ctx.lineWidth = 2.6;
        ctx.setLineDash([10, 7]);
        ctx.lineDashOffset = -this.time * 36;
        ctx.beginPath();
        ctx.ellipse(p.x, p.y + 3, 29, 12, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        if (p.skillActive > 0) {
          for (let i = 0; i < 4; i++) {
            const ang = this.time * 3.2 + (i * Math.PI) / 2;
            const sx = p.x + Math.cos(ang) * 32;
            const sy = p.y - 22 + Math.sin(ang) * 16 + Math.sin(this.time * 6 + i) * 3;
            const rOuter = 5.5 + Math.sin(this.time * 9 + i) * 1.5;
            const rInner = rOuter * 0.28;
            ctx.fillStyle = i % 2 === 0 ? '#ffffff' : c.accent;
            ctx.beginPath();
            for (let k = 0; k < 8; k++) {
              const rr = k % 2 === 0 ? rOuter : rInner;
              const a = (k * Math.PI) / 4;
              if (k === 0) ctx.moveTo(sx + Math.cos(a) * rr, sy + Math.sin(a) * rr);
              else ctx.lineTo(sx + Math.cos(a) * rr, sy + Math.sin(a) * rr);
            }
            ctx.closePath();
            ctx.fill();
          }
        }
        ctx.restore();
      }

      if (c.id === 'laoliu' && p.skillActive > 0) {
        const w = Math.sin(this.time * 10) * 3;
        [-8, 0, 8].forEach((ox) => {
          ctx.strokeStyle = '#5eb655';
          ctx.lineWidth = 7;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(p.x + ox, p.y + 4);
          ctx.lineTo(p.x + ox + w, p.y - 52);
          ctx.stroke();
        });
        ctx.strokeStyle = '#86e682';
        ctx.lineWidth = 3;
        [-22, -8, 10, 22].forEach((lx) => {
          ctx.beginPath();
          ctx.moveTo(p.x + w, p.y - 46);
          ctx.quadraticCurveTo(p.x + w + lx * 0.6, p.y - 68, p.x + w + lx, p.y - 40);
          ctx.stroke();
        });
        return;
      }

      if (p.carried.length > 0) {
        const sway = Math.sin(p.animTime * 1.5) * (p.moving ? 0.13 : 0.03);
        const leafWave = Math.sin(this.time * 7.5) * 3.2;
        ctx.save();
        ctx.translate(p.x - p.facing * 10, p.y - 28);
        ctx.scale(p.facing, 1);
        ctx.rotate(-0.62 + sway);

        const shown = Math.min(p.carried.length, 9);
        const caneLen = 54 + Math.min(shown, 6) * 2.2;
        const xStart = -24;
        const xEnd = xStart + caneLen;
        const thick = 5.4;

        for (let i = 0; i < Math.min(shown + 2, 7); i++) {
          const cfg = CONFIG.CANES[p.carried[i % shown]];
          const oy = (i - Math.min(shown + 2, 7) / 2) * 3.2;
          const spread = (i - 3) * 4.2;
          ctx.strokeStyle = cfg.leafColor;
          ctx.lineWidth = 2.6;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(xEnd - 4, oy);
          ctx.quadraticCurveTo(xEnd + 11, oy + spread * 0.7 + leafWave * 0.5, xEnd + 22, oy + spread * 1.35 + leafWave);
          ctx.stroke();
        }

        for (let i = 0; i < shown; i++) {
          const cfg = CONFIG.CANES[p.carried[i]];
          const oy = (i - (shown - 1) / 2) * 4.3;
          const jitter = ((i * 7) % 5) - 2;
          const xs = xStart + jitter;
          const xe = xEnd + jitter * 0.6;

          ctx.fillStyle = cfg.stalkDark || '#244d22';
          roundRectPath(ctx, xs - 1, oy - thick / 2 - 1, xe - xs + 2, thick + 2, thick * 0.45);
          ctx.fill();

          ctx.fillStyle = cfg.stalkColor;
          roundRectPath(ctx, xs, oy - thick / 2, xe - xs, thick, thick * 0.4);
          ctx.fill();

          ctx.fillStyle = 'rgba(255, 255, 235, 0.34)';
          ctx.fillRect(xs + 2, oy - thick * 0.34, xe - xs - 4, thick * 0.28);

          for (let nx = xs + 10; nx < xe - 5; nx += 13) {
            ctx.fillStyle = cfg.stalkDark || '#1e401d';
            ctx.fillRect(nx - 1.2, oy - thick / 2, 1.2, thick);
            ctx.fillStyle = cfg.nodeColor;
            ctx.fillRect(nx, oy - thick / 2 - 0.3, 2.2, thick + 0.6);
          }

          ctx.fillStyle = '#f5f2cf';
          ctx.beginPath();
          ctx.ellipse(xs + 1, oy, 2.0, thick * 0.44, 0.2, 0, Math.PI * 2);
          ctx.fill();
        }

        if (shown >= 2) {
          const bundleH = (shown - 1) * 4.3 + thick + 3;
          ctx.fillStyle = '#d9483b';
          ctx.strokeStyle = '#6b1812';
          ctx.lineWidth = 1.4;
          roundRectPath(ctx, -3, -bundleH / 2, 6, bundleH, 2.5);
          ctx.fill();
          ctx.stroke();
        }

        ctx.restore();
      }

      const frameIdx = p.moving ? this.getRunFrame(p.animTime) : 0;
      const squatScaleY = p.squatting && !p.moving && p.inDenseBed ? 0.86 : 1.0;
      const lungeX = p.chopLunge > 0 ? p.facing * Math.sin(p.chopLunge * Math.PI) * 7 : 0;
      this.drawSheetFrame(ctx, sheet, frameIdx, p.x + lungeX, p.y + 4, 80, p.facing, squatScaleY);
    }

    drawBosses(ctx) {
      for (const b of this.bosses) {
        const sheet = this.images[b.cfg.sheet] || this.images.sheetBoss;
        const facing = Math.cos(b.angle) >= 0 ? 1 : -1;
        let frame = 0;
        if (b.state === 'tired' || b.state === 'stunned') frame = 3;
        else if (b.state === 'chase') frame = Math.floor(b.animTime) % 2 === 0 ? 1 : 2;
        else frame = Math.floor(b.animTime) % 2 === 0 ? 0 : 1;

        ctx.fillStyle = 'rgba(8, 18, 22, 0.5)';
        ctx.beginPath();
        ctx.ellipse(b.x, b.y + 5, 23, 9, 0, 0, Math.PI * 2);
        ctx.fill();

        this.drawSheetFrame(ctx, sheet, frame, b.x, b.y + 5, 86, facing);
      }
    }

    drawDogs(ctx) {
      const sheet = this.images.sheetDog;
      for (const d of this.dogs) {
        const resting = d.tiredTimer > 0 || d.sausageTimer > 0;
        const frame = resting ? 3 : [0, 1, 2][Math.floor(d.animTime) % 3];
        ctx.fillStyle = 'rgba(8, 18, 22, 0.45)';
        ctx.beginPath();
        ctx.ellipse(d.x, d.y + 4, 20, 7.5, 0, 0, Math.PI * 2);
        ctx.fill();
        this.drawSheetFrame(ctx, sheet, frame, d.x, d.y + 4, 68, d.facing);
      }
    }

    drawPeer(ctx) {
      const peer = this.peer;
      const sheet = this.images.sheetAqiang;
      ctx.save();
      ctx.globalAlpha = 0.82;
      const frame = peer.state === 'caught' ? 0 : this.getRunFrame(peer.animTime);
      this.drawSheetFrame(ctx, sheet, frame, peer.x, peer.y + 4, 64, peer.facing);
      ctx.restore();
    }

    drawRipples(ctx) {
      for (const r of this.ripples) {
        ctx.save();
        ctx.strokeStyle = r.color;
        ctx.globalAlpha = r.alpha;
        ctx.lineWidth = 2.5;
        ctx.setLineDash([7, 5]);
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    drawParticles(ctx) {
      for (const pt of this.particles) {
        const alpha = clamp(pt.life / (pt.maxLife || 0.45), 0, 1);
        ctx.save();
        ctx.globalAlpha = alpha;
        if (pt.kind === 'segment') {
          ctx.translate(pt.x, pt.y);
          ctx.rotate(pt.rot);
          const w = pt.len;
          const h = pt.thick;
          ctx.fillStyle = pt.color;
          roundRectPath(ctx, -w / 2, -h / 2, w, h, h * 0.45);
          ctx.fill();
          ctx.fillStyle = pt.nodeColor;
          ctx.fillRect(-1.2, -h / 2, 2.4, h);
        } else if (pt.kind === 'leaf') {
          ctx.translate(pt.x, pt.y);
          ctx.rotate(pt.rot);
          ctx.fillStyle = pt.color;
          ctx.beginPath();
          ctx.moveTo(-pt.size, 0);
          ctx.quadraticCurveTo(0, -pt.size * 0.55, pt.size, 0);
          ctx.quadraticCurveTo(0, pt.size * 0.42, -pt.size, 0);
          ctx.fill();
        } else if (pt.kind === 'skillStar') {
          ctx.translate(pt.x, pt.y);
          ctx.rotate(pt.rot);
          ctx.globalCompositeOperation = 'lighter';
          const rOut = pt.size;
          const rIn = rOut * 0.28;
          ctx.fillStyle = pt.color;
          ctx.beginPath();
          for (let k = 0; k < 8; k++) {
            const rr = k % 2 === 0 ? rOut : rIn;
            const a = (k * Math.PI) / 4;
            if (k === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
            else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
          }
          ctx.closePath();
          ctx.fill();
        } else if (pt.kind === 'mist') {
          ctx.fillStyle = pt.color;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
          ctx.fill();
        } else if (pt.kind === 'spark') {
          const a = Math.atan2(pt.vy, pt.vx);
          ctx.translate(pt.x, pt.y);
          ctx.rotate(a);
          ctx.strokeStyle = pt.color;
          ctx.lineWidth = 2.2 * alpha;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(-pt.size * alpha, 0);
          ctx.lineTo(pt.size * 0.35, 0);
          ctx.stroke();
        } else {
          const a = Math.atan2(pt.vy, pt.vx);
          ctx.translate(pt.x, pt.y);
          ctx.rotate(a);
          ctx.fillStyle = pt.color;
          ctx.beginPath();
          ctx.ellipse(0, 0, pt.size * 1.35, pt.size * 0.68, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    }

    drawChopEffects(ctx) {
      for (const sl of this.slashes) {
        const t = 1 - clamp(sl.life / sl.maxLife, 0, 1);
        const alpha = Math.pow(1 - t, 1.35);
        const sweepStart = -1.25 + t * 0.95;
        const sweepEnd = Math.min(1.18, -0.35 + t * 2.15);
        if (sweepEnd <= sweepStart + 0.05) continue;

        ctx.save();
        ctx.translate(sl.x, sl.y);
        ctx.rotate(sl.angle);
        ctx.scale(1, sl.flip);
        ctx.globalCompositeOperation = 'lighter';

        const R = sl.radius + t * 10;
        const innerR = Math.max(8, R - sl.thickness * (1 - t * 0.35));
        const buildCrescent = (rOut, rIn, offset) => {
          ctx.beginPath();
          ctx.arc(0, 0, rOut, sweepStart, sweepEnd, false);
          ctx.arc(offset, 0, rIn, sweepEnd, sweepStart, true);
          ctx.closePath();
        };

        ctx.save();
        ctx.globalAlpha = alpha * 0.65;
        ctx.fillStyle = sl.glowColor;
        ctx.shadowColor = sl.glowColor;
        ctx.shadowBlur = sl.heavy ? 18 : 11;
        buildCrescent(R + 3, innerR - 2, -2);
        ctx.fill();
        ctx.restore();

        ctx.globalAlpha = alpha * 0.96;
        ctx.fillStyle = '#ffffff';
        buildCrescent(R, innerR + (R - innerR) * 0.42, -1);
        ctx.fill();
        ctx.restore();
      }

      for (const sp of this.hitSparks) {
        const t = 1 - clamp(sp.life / sp.maxLife, 0, 1);
        const alpha = 1 - t;
        ctx.save();
        ctx.translate(sp.x, sp.y);
        ctx.globalCompositeOperation = 'lighter';

        const ringR = (8 + t * (sp.heavy ? 36 : 22)) * sp.scale;
        ctx.strokeStyle = sp.color;
        ctx.globalAlpha = alpha * 0.72;
        ctx.lineWidth = (sp.heavy ? 3.5 : 2.2) * alpha;
        ctx.beginPath();
        ctx.arc(0, 0, ringR, 0, Math.PI * 2);
        ctx.stroke();

        const arm = (sp.heavy ? 24 : 16) * sp.scale * (1 - t * 0.45);
        const core = arm * 0.16;
        ctx.rotate(sp.rot + t * 0.3);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = '#ffffff';
        ctx.shadowColor = sp.color;
        ctx.shadowBlur = sp.heavy ? 14 : 8;
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
          const r = i % 2 === 0 ? arm : core;
          const a = (i * Math.PI) / 4;
          const px = Math.cos(a) * r;
          const py = Math.sin(a) * r;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    drawLightingLayer(ctx) {
      const lctx = this.lightCtx;
      const lw = this.lightCanvas.width;
      const lh = this.lightCanvas.height;
      const scaleX = lw / this.viewW;
      const scaleY = lh / this.viewH;

      lctx.globalCompositeOperation = 'source-over';
      lctx.clearRect(0, 0, lw, lh);
      const darkness = Math.max(0.06, 0.54 - this.lightningAlpha * 0.5);
      lctx.fillStyle = `rgba(9, 18, 28, ${darkness})`;
      lctx.fillRect(0, 0, lw, lh);

      lctx.globalCompositeOperation = 'destination-out';

      const px = (this.player.x - this.cam.x) * scaleX;
      const py = (this.player.y - this.cam.y) * scaleY;
      const pGrad = lctx.createRadialGradient(px, py, 14, px, py, 178 * scaleX);
      pGrad.addColorStop(0, 'rgba(255,255,255,0.96)');
      pGrad.addColorStop(0.65, 'rgba(255,255,255,0.52)');
      pGrad.addColorStop(1, 'rgba(255,255,255,0)');
      lctx.fillStyle = pGrad;
      lctx.beginPath();
      lctx.arc(px, py, 178 * scaleX, 0, Math.PI * 2);
      lctx.fill();

      // 藏蔗据点常亮暖光圈
      for (const h of this.hideouts) {
        const hx = (h.x - this.cam.x) * scaleX;
        const hy = (h.y - this.cam.y) * scaleY;
        const hGrad = lctx.createRadialGradient(hx, hy, 10, hx, hy, 118 * scaleX);
        hGrad.addColorStop(0, 'rgba(255,255,255,0.94)');
        hGrad.addColorStop(1, 'rgba(255,255,255,0)');
        lctx.fillStyle = hGrad;
        lctx.beginPath();
        lctx.arc(hx, hy, 118 * scaleX, 0, Math.PI * 2);
        lctx.fill();
      }

      // 土狗周围视野微亮光圈（与地面虚线嗅觉圈呼应）
      for (const d of this.dogs) {
        if (d.tiredTimer > 0) continue;
        const dx = (d.x - this.cam.x) * scaleX;
        const dy = (d.y - this.cam.y) * scaleY;
        const dr = ((d.sausageTimer > 0 || d.blindedTimer > 0) ? 70 : (d.lastSmellRange || 300) * 0.65) * scaleX;
        const dGrad = lctx.createRadialGradient(dx, dy, 8, dx, dy, dr);
        dGrad.addColorStop(0, 'rgba(255,255,255,0.72)');
        dGrad.addColorStop(0.65, 'rgba(255,255,255,0.34)');
        dGrad.addColorStop(1, 'rgba(255,255,255,0)');
        lctx.fillStyle = dGrad;
        lctx.beginPath();
        lctx.arc(dx, dy, dr, 0, Math.PI * 2);
        lctx.fill();
      }

      // 老板手电锥形强光
      for (const b of this.bosses) {
        if (b.state === 'tired' || b.state === 'stunned') continue;
        const bx = (b.x - this.cam.x) * scaleX;
        const by = (b.y - this.cam.y - 16) * scaleY;
        const r = b.flashRange * scaleX;
        const grad = lctx.createRadialGradient(bx, by, 6, bx, by, r);
        grad.addColorStop(0, 'rgba(255,255,255,1)');
        grad.addColorStop(0.7, 'rgba(255,255,255,0.85)');
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        lctx.fillStyle = grad;
        lctx.beginPath();
        lctx.moveTo(bx, by);
        lctx.arc(bx, by, r, b.angle - b.flashHalfAngle, b.angle + b.flashHalfAngle);
        lctx.closePath();
        lctx.fill();
      }

      ctx.drawImage(this.lightCanvas, 0, 0, this.viewW, this.viewH);

      ctx.save();
      ctx.translate(-this.cam.x, -this.cam.y);
      for (const b of this.bosses) {
        if (b.state === 'tired' || b.state === 'stunned') continue;
        const bx = b.x;
        const by = b.y - 16;
        const g = ctx.createRadialGradient(bx, by, 10, bx, by, b.flashRange);
        if (b.state === 'chase') {
          g.addColorStop(0, 'rgba(255, 130, 95, 0.42)');
          g.addColorStop(1, 'rgba(255, 130, 95, 0)');
        } else {
          g.addColorStop(0, 'rgba(255, 232, 150, 0.34)');
          g.addColorStop(1, 'rgba(255, 232, 150, 0)');
        }
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.arc(bx, by, b.flashRange, b.angle - b.flashHalfAngle, b.angle + b.flashHalfAngle);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    drawRainAndLightning(ctx) {
      ctx.save();
      ctx.strokeStyle = 'rgba(180, 226, 255, 0.36)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (const rd of this.rainDrops) {
        ctx.moveTo(rd.x, rd.y);
        ctx.lineTo(rd.x - rd.len * 0.22, rd.y + rd.len);
      }
      ctx.stroke();
      if (this.lightningAlpha > 0.02) {
        ctx.fillStyle = `rgba(225, 245, 255, ${this.lightningAlpha * 0.32})`;
        ctx.fillRect(0, 0, this.viewW, this.viewH);
      }
      ctx.restore();
    }

    drawSkillScreenGlow(ctx) {
      if (this.state !== 'playing') return;
      const p = this.player;
      if (p.skillActive <= 0 && p.skillFlash <= 0.02) return;
      const rgb = p.char.glowRgb || '255, 224, 118';
      const breath = 0.84 + Math.sin(this.time * 5.8) * 0.16;
      const edgeAlpha = p.skillActive > 0
        ? Math.min(0.36, 0.21 * breath + p.skillFlash * 0.14)
        : p.skillFlash * 0.26;

      ctx.save();
      const cx = this.viewW * 0.5;
      const cy = this.viewH * 0.5;
      const rIn = Math.min(this.viewW, this.viewH) * 0.42;
      const rOut = Math.hypot(cx, cy) * 1.04;
      const g = ctx.createRadialGradient(cx, cy, rIn, cx, cy, rOut);
      g.addColorStop(0, `rgba(${rgb}, 0)`);
      g.addColorStop(0.68, `rgba(${rgb}, ${edgeAlpha * 0.32})`);
      g.addColorStop(1, `rgba(${rgb}, ${edgeAlpha})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, this.viewW, this.viewH);

      ctx.strokeStyle = `rgba(${rgb}, ${edgeAlpha * 1.35})`;
      ctx.lineWidth = 3;
      ctx.strokeRect(2, 2, this.viewW - 4, this.viewH - 4);
      ctx.restore();
    }

    // Q版圆滚贴纸对白气泡（带卡通小尾巴与厚实硬投影）
    drawBubble(ctx, x, y, text, border = '#ffcf5c', bg = 'rgba(39, 52, 100, 0.96)', fg = '#fff9ec') {
      ctx.save();
      ctx.font = '900 12px "PingFang SC", sans-serif';
      const padX = 12;
      const tw = ctx.measureText(text).width;
      const w = tw + padX * 2;
      const h = 28;
      const bx = x - w / 2;
      const by = y - h - 4;
      // 硬投影
      ctx.fillStyle = '#141b36';
      roundRectPath(ctx, bx, by + 3, w, h, 14);
      ctx.fill();
      // 气泡本体
      ctx.fillStyle = bg;
      ctx.strokeStyle = border;
      ctx.lineWidth = 2.5;
      roundRectPath(ctx, bx, by, w, h, 14);
      ctx.fill();
      ctx.stroke();
      // 小尾巴
      ctx.beginPath();
      ctx.moveTo(x - 5.5, by + h - 1);
      ctx.lineTo(x, by + h + 6);
      ctx.lineTo(x + 5.5, by + h - 1);
      ctx.closePath();
      ctx.fillStyle = bg;
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(x - 5.5, by + h);
      ctx.lineTo(x, by + h + 6);
      ctx.lineTo(x + 5.5, by + h);
      ctx.strokeStyle = border;
      ctx.lineWidth = 2.3;
      ctx.lineJoin = 'round';
      ctx.stroke();
      ctx.fillStyle = fg;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, x, by + h / 2 + 0.5);
      ctx.restore();
    }

    drawOverlayIndicators(ctx) {
      const p = this.player;
      this.drawChopEffects(ctx);

      for (const sr of this.skillRings) {
        const a = clamp(sr.life / sr.maxLife, 0, 1);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = sr.color;
        ctx.globalAlpha = a * 0.78;
        ctx.lineWidth = sr.lw * (0.45 + a * 0.55);
        ctx.shadowColor = sr.color;
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.ellipse(sr.x, sr.y + 8, sr.r, sr.r * 0.68, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      if (p.spotMeter > 0.05) {
        const ratio = clamp(p.spotMeter / NS.CONFIG.PLAYER.SPOT_LIMIT, 0, 1);
        ctx.fillStyle = 'rgba(14, 24, 36, 0.9)';
        roundRectPath(ctx, p.x - 28, p.y - 76, 56, 8, 4);
        ctx.fill();
        ctx.fillStyle = ratio > 0.65 ? '#ff6b5e' : '#ffcf5c';
        roundRectPath(ctx, p.x - 27, p.y - 75, 54 * ratio, 6, 3);
        ctx.fill();
      }

      if (p.bubble.timer > 0) this.drawBubble(ctx, p.x, p.y - 68, p.bubble.text, p.char.accent || '#f2c464');
      for (const b of this.bosses) {
        if (b.bubble.timer > 0) {
          const border = b.state === 'chase' ? '#ff7b6b' : '#f2c464';
          this.drawBubble(ctx, b.x, b.y - 74, b.bubble.text, border, 'rgba(26, 22, 34, 0.94)', '#ffe9c2');
        }
      }
      for (const d of this.dogs) {
        if (d.bubble.timer > 0) this.drawBubble(ctx, d.x, d.y - 54, d.bubble.text, '#ffb76b', 'rgba(24, 24, 32, 0.92)', '#ffe6b8');
      }
      if (this.peer.bubble.timer > 0) {
        this.drawBubble(ctx, this.peer.x, this.peer.y - 56, this.peer.bubble.text, '#6ee79a');
      }

      for (const fl of this.floats) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, (fl.life / fl.maxLife) * 1.4);
        ctx.font = '900 15px "PingFang SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.strokeStyle = '#0e1b26';
        ctx.lineWidth = 4;
        ctx.strokeText(fl.text, fl.x, fl.y);
        ctx.fillStyle = fl.color;
        ctx.fillText(fl.text, fl.x, fl.y);
        ctx.restore();
      }
    }

    // 暗夜精绘结算定格演出：潮酷艺术字印章砸落特效 + 星光礼花 + 零遮挡暗夜双人对话卡
    drawClimaxOverlay(ctx) {
      const { timer, maxTimer } = this.climax;
      const prog = 1 - clamp(timer / (maxTimer || 4.8), 0, 1);
      const cx = this.player.x - this.cam.x;
      const cy = this.player.y - this.cam.y - 14;
      const scenario = this.caughtScenario;
      const bossCfg = NS.getBossById(this.caughtByBossId);

      ctx.save();
      // 柔和暗角聚焦
      ctx.fillStyle = `rgba(8, 16, 26, ${Math.min(0.46, prog * 1.4)})`;
      ctx.fillRect(0, 0, this.viewW, this.viewH);

      // 漫画速度线
      ctx.strokeStyle = 'rgba(255, 220, 128, 0.28)';
      ctx.lineWidth = 2.6;
      for (let i = 0; i < 20; i++) {
        const a = (Math.PI * 2 * i) / 20 + prog * 0.22;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * 88, cy + Math.sin(a) * 88);
        ctx.lineTo(cx + Math.cos(a) * 440, cy + Math.sin(a) * 440);
        ctx.stroke();
      }

      // 礼花星光粒子
      for (const cf of this.climaxConfetti) {
        ctx.save();
        ctx.globalAlpha = clamp(cf.life / 0.8, 0, 1);
        ctx.translate(cf.x, cf.y);
        ctx.rotate(cf.rot);
        ctx.fillStyle = cf.color;
        ctx.fillRect(-cf.size / 2, -cf.size / 2, cf.size, cf.size * 0.6);
        ctx.restore();
      }

      // 精绘艺术字印章砸落弹性特效（彻底替代丑陋系统字）
      const stampImg = scenario ? this.images[scenario.stampKey] : null;
      ctx.save();
      let scale = 1.0;
      if (prog < 0.08) scale = 2.1 - (prog / 0.08) * 1.22;
      else if (prog < 0.14) scale = 0.88 + ((prog - 0.08) / 0.06) * 0.16;
      else if (prog < 0.18) scale = 1.04 - ((prog - 0.14) / 0.04) * 0.04;
      ctx.translate(this.viewW / 2, this.viewH * 0.34);
      ctx.scale(scale, scale);
      ctx.rotate(-0.04);

      if (stampImg && stampImg.complete && stampImg.naturalWidth > 0) {
        const drawW = Math.min(this.viewW * 0.78, 300);
        const drawH = drawW * (stampImg.naturalHeight / stampImg.naturalWidth);
        ctx.shadowColor = 'rgba(255, 212, 110, 0.65)';
        ctx.shadowBlur = 24;
        ctx.drawImage(stampImg, -drawW / 2, -drawH / 2, drawW, drawH);
      } else {
        ctx.fillStyle = '#ffe07d';
        ctx.strokeStyle = '#122030';
        ctx.lineWidth = 7;
        ctx.font = '900 42px "PingFang SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const label = scenario ? scenario.badge : '当场被抓';
        ctx.strokeText(label, 0, 0);
        ctx.fillText(label, 0, 0);
      }
      ctx.restore();

      // 底部暗夜月光双人对话卡（此时摇杆与按钮已隐藏，居中显示绝对零遮挡！）
      const cardW = Math.min(this.viewW - 28, 368);
      const cardX = (this.viewW - cardW) / 2;
      const cardH = 136;
      const cardY = this.viewH - cardH - 42;

      ctx.fillStyle = '#121833';
      roundRectPath(ctx, cardX, cardY + 5, cardW, cardH, 24);
      ctx.fill();
      ctx.fillStyle = 'rgba(36, 49, 94, 0.97)';
      ctx.strokeStyle = '#ffcf5c';
      ctx.lineWidth = 3.2;
      roundRectPath(ctx, cardX, cardY, cardW, cardH, 24);
      ctx.fill();
      ctx.stroke();

      const drawWrapped = (text, x, y, maxW, lineH) => {
        let line = '';
        let row = 0;
        for (let i = 0; i < text.length; i++) {
          const test = line + text[i];
          if (ctx.measureText(test).width > maxW && line.length > 0) {
            ctx.fillText(line, x, y + row * lineH);
            line = text[i];
            row++;
            if (row >= 1) {
              const rem = text.slice(i);
              ctx.fillText(rem.length > 22 ? `${rem.slice(0, 21)}…` : rem, x, y + row * lineH);
              return;
            }
          } else {
            line = test;
          }
        }
        if (line) ctx.fillText(line, x, y + row * lineH);
      };

      const drawRow = (avatarImg, name, nameColor, text, ry, active) => {
        ctx.save();
        ctx.globalAlpha = active ? 1.0 : 0.45;
        const ax = cardX + 30;
        const ay = ry + 22;
        ctx.save();
        ctx.beginPath();
        ctx.arc(ax, ay, 18, 0, Math.PI * 2);
        ctx.clip();
        if (avatarImg && avatarImg.complete && avatarImg.naturalWidth > 0) {
          ctx.drawImage(avatarImg, ax - 18, ay - 18, 36, 36);
        } else {
          ctx.fillStyle = '#243a52';
          ctx.fillRect(ax - 18, ay - 18, 36, 36);
        }
        ctx.restore();
        ctx.strokeStyle = nameColor;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(ax, ay, 18, 0, Math.PI * 2);
        ctx.stroke();

        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.font = '900 12.5px "PingFang SC", sans-serif';
        ctx.fillStyle = nameColor;
        ctx.fillText(`【${name}】`, cardX + 56, ry + 4);

        ctx.font = '700 12.5px "PingFang SC", sans-serif';
        ctx.fillStyle = '#f5f1e6';
        drawWrapped(text, cardX + 56, ry + 22, cardW - 70, 17);
        ctx.restore();
      };

      const pAvatarKey = `avatar${this.player.char.id.charAt(0).toUpperCase()}${this.player.char.id.slice(1)}`;
      const bAvatarKey = `avatarBoss${bossCfg.id.charAt(0).toUpperCase()}${bossCfg.id.slice(1)}`;

      drawRow(
        this.images[pAvatarKey],
        this.player.char.name,
        this.player.char.accent || '#ffe07d',
        scenario ? scenario.playerLine : '',
        cardY + 12,
        true
      );

      // 分隔虚线
      ctx.strokeStyle = 'rgba(242, 196, 100, 0.25)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(cardX + 18, cardY + 68);
      ctx.lineTo(cardX + cardW - 18, cardY + 68);
      ctx.stroke();

      const bossSpeaking = this.climax.speaker === 'boss';
      drawRow(
        this.images[bAvatarKey] || this.images.avatarBossShushu,
        bossCfg.name,
        '#6ee79a',
        bossSpeaking && scenario ? scenario.bossLine : `（${bossCfg.name}正拿着手电走过来算账…）`,
        cardY + 74,
        bossSpeaking
      );

      ctx.restore();
    }
  }

  NS.StealCaneGame = StealCaneGame;
})(window);
