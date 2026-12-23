// 《连夜偷甘蔗》v9 全局单通道串行方言语音引擎（6位地域角色 + 4位男女老板 + 道具/抛掷/回本/印章音效）
(function (global) {
  const NS = (global.StealCane = global.StealCane || {});

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.sfxMuted = false;
      this.bgmMuted = false;
      this.bgmWanted = false;
      this.bgmTimer = null;
      this.bgmStep = 0;
      this.chaseIntensity = 0;
      this.duckUntil = 0;
      this.bgmFadeTimer = null;
      this.bgmTracks = {
        stealth: new Audio('./assets/bgm_stealth.mp3?v=25'),
        chase: new Audio('./assets/bgm_chase.mp3?v=25'),
      };
      Object.values(this.bgmTracks).forEach((t) => {
        t.loop = true;
        t.preload = 'none';
        t.volume = 0;
        t.playsInline = true;
        t.setAttribute('playsinline', '');
        t.setAttribute('webkit-playsinline', '');
      });
      this._silentKick = false;
      this._silentHtml = null;
      this.bgmBaseVol = { stealth: 0.13, chase: 0.18 };
      this.bgmCurVol = { stealth: 0, chase: 0 };
      this.listenerX = 600;
      this.listenerY = 1200;

      // 延迟按需创建 Audio 实例，避免启动时同步创建 90+ 媒体解码器导致 WebView 卡死
      this.voiceClips = {};
      const manifest = {
        // 甘蔗叔（男·广府）
        boss_patrol: './assets/vo_boss_patrol.mp3',
        boss_chase: './assets/vo_boss_chase.mp3',
        boss_tired: './assets/vo_boss_tired.mp3',
        boss_caught: './assets/vo_boss_caught.mp3',
        boss_caught_zero: './assets/vo_boss_caught_zero.mp3',
        // 王姐（女·东北）
        boss_wang_patrol: './assets/vo_boss_wang_patrol.mp3',
        boss_wang_chase: './assets/vo_boss_wang_chase.mp3',
        boss_wang_tired: './assets/vo_boss_wang_tired.mp3',
        boss_wang_caught: './assets/vo_boss_wang_caught.mp3',
        boss_wang_caught_zero: './assets/vo_boss_wang_caught_zero.mp3',
        // 幺婶（女·川渝）
        boss_yao_patrol: './assets/vo_boss_yao_patrol.mp3',
        boss_yao_chase: './assets/vo_boss_yao_chase.mp3',
        boss_yao_tired: './assets/vo_boss_yao_tired.mp3',
        boss_yao_caught: './assets/vo_boss_yao_caught.mp3',
        boss_yao_caught_zero: './assets/vo_boss_yao_caught_zero.mp3',
        // 周总（男·江浙沪）
        boss_zhou_patrol: './assets/vo_boss_zhou_patrol.mp3',
        boss_zhou_chase: './assets/vo_boss_zhou_chase.mp3',
        boss_zhou_tired: './assets/vo_boss_zhou_tired.mp3',
        boss_zhou_caught: './assets/vo_boss_zhou_caught.mp3',
        boss_zhou_caught_zero: './assets/vo_boss_zhou_caught_zero.mp3',
      };

      const fullChars = ['xiaomei', 'panghu', 'laoliu'];
      const fullScenes = ['idle', 'harvest', 'heavy', 'skill', 'stash', 'chased', 'relief', 'escape', 'caught'];
      fullChars.forEach((ch) => {
        fullScenes.forEach((sc) => {
          manifest[`${ch}_${sc}`] = `./assets/vo_${ch}_${sc}.mp3`;
        });
      });

      // 新角色（冻梨姐·东北 / 微辣妹·川渝）核心场景配音
      ['aqiang', 'dongli', 'weila', 'marcus', 'zoe', 'leo', 'claire'].forEach((ch) => {
        ['idle', 'harvest', 'skill', 'chased', 'relief', 'caught'].forEach((sc) => {
          manifest[`${ch}_${sc}`] = `./assets/vo_${ch}_${sc}.mp3`;
        });
      });

      this.voiceManifest = manifest;

      // Web Audio 合成狗吠，无需依赖外部 mp3

      this.voiceBus = {
        active: null,
        activeKey: null,
        lastEndedAt: 0,
        seqToken: 0,
        safetyTimer: null,
        relayTimer: null,
      };
      this.lastVoiceAt = {};
      this._sfxResumeWaiters = [];
      if (typeof document !== 'undefined') {
        document.addEventListener('visibilitychange', () => {
          if (!document.hidden) this.unlock();
        });
      }
    }

    get muted() {
      return this.sfxMuted && this.bgmMuted;
    }

    isVoiceBusy(minGapMs = 450) {
      const bus = this.voiceBus;
      if (bus.active && !bus.active.paused && !bus.active.ended) return true;
      if (bus.relayTimer) return true;
      if (bus.lastEndedAt && performance.now() - bus.lastEndedAt < minGapMs) return true;
      return false;
    }

    stopAllVoices() {
      const bus = this.voiceBus;
      bus.seqToken++;
      if (bus.safetyTimer) {
        clearTimeout(bus.safetyTimer);
        bus.safetyTimer = null;
      }
      if (bus.relayTimer) {
        clearTimeout(bus.relayTimer);
        bus.relayTimer = null;
      }
      Object.values(this.voiceClips).forEach((clip) => {
        try {
          clip.onended = null;
          clip.onerror = null;
          if (!clip.paused) clip.pause();
          clip.currentTime = 0;
        } catch (e) {}
      });
      bus.active = null;
      bus.activeKey = null;
    }

    setSfxMuted(m) {
      this.sfxMuted = Boolean(m);
      if (this.sfxMuted) this.stopAllVoices();
    }

    setBgmMuted(m) {
      this.bgmMuted = Boolean(m);
      if (this.bgmMuted) {
        this.stopBgm();
      } else if (this.bgmWanted) {
        this.unlock();
        this.startBgm();
      }
    }

    toggleMute() {
      const next = !(this.sfxMuted && this.bgmMuted);
      this.setSfxMuted(next);
      this.setBgmMuted(next);
      return next;
    }

    _setPlaybackSession() {
      try {
        if (navigator.audioSession) navigator.audioSession.type = 'playback';
      } catch (e) {}
    }

    _kickSilentBuffer() {
      if (!this.ctx) return;
      try {
        const buf = this.ctx.createBuffer(1, 1, this.ctx.sampleRate || 22050);
        const src = this.ctx.createBufferSource();
        const gain = this.ctx.createGain();
        gain.gain.value = 0.0001;
        src.buffer = buf;
        src.connect(gain).connect(this.ctx.destination);
        src.start(0);
        this._silentKick = true;
      } catch (e) {}
    }

    _unlockHtmlMedia() {
      Object.values(this.bgmTracks).forEach((track) => {
        try {
          track.playsInline = true;
          if (!track.paused) return;
          const keepPaused = this.bgmMuted || !this.bgmWanted;
          const prevVol = track.volume;
          if (keepPaused) track.volume = 0.001;
          else if (track.volume < 0.01) track.volume = 0.01;
          const p = track.play();
          if (p && p.then) {
            p.then(() => {
              if (keepPaused) {
                track.pause();
                try { track.currentTime = 0; } catch (e) {}
              }
              track.volume = keepPaused ? 0 : prevVol;
            }).catch(() => {
              track.volume = prevVol;
            });
          }
        } catch (e) {}
      });
      if (!this._silentHtml) {
        try {
          const silent = new Audio('data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAgD4AAAB9AAACABAAZGF0YQIAAAAA');
          silent.loop = true;
          silent.preload = 'auto';
          silent.playsInline = true;
          silent.volume = 0.001;
          this._silentHtml = silent;
        } catch (e) {}
      }
      if (this._silentHtml && this._silentHtml.paused) {
        const p = this._silentHtml.play();
        if (p && p.catch) p.catch(() => {});
      }
    }

    _isIOS() {
      return /iP(hone|ad|od)/.test(navigator.userAgent)
        || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    }

    _encodeWav(samples, sampleRate) {
      const n = samples.length;
      const buf = new ArrayBuffer(44 + n * 2);
      const view = new DataView(buf);
      const writeStr = (offset, text) => {
        for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
      };
      writeStr(0, 'RIFF');
      view.setUint32(4, 36 + n * 2, true);
      writeStr(8, 'WAVE');
      writeStr(12, 'fmt ');
      view.setUint32(16, 16, true);
      view.setUint16(20, 1, true);
      view.setUint16(22, 1, true);
      view.setUint32(24, sampleRate, true);
      view.setUint32(28, sampleRate * 2, true);
      view.setUint16(32, 2, true);
      view.setUint16(34, 16, true);
      writeStr(36, 'data');
      view.setUint32(40, n * 2, true);
      let offset = 44;
      for (let i = 0; i < n; i++) {
        const s = Math.max(-1, Math.min(1, samples[i]));
        view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
        offset += 2;
      }
      return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
    }

    _makeTone(freq, dur, vol, kind = 'sine') {
      const sampleRate = 22050;
      const n = Math.max(1, Math.floor(sampleRate * dur));
      const samples = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const t = i / sampleRate;
        const env = Math.exp(-t * (3.2 / dur));
        let wave = Math.sin(2 * Math.PI * freq * t);
        if (kind === 'square') wave = wave >= 0 ? 1 : -1;
        if (kind === 'noise') wave = Math.random() * 2 - 1;
        samples[i] = wave * vol * env;
      }
      return this._encodeWav(samples, sampleRate);
    }

    _ensureHtmlSfx() {
      if (this._htmlSfx) return;
      this._htmlSfx = {
        chop: this._makeTone(320, 0.08, 0.22, 'square'),
        snap: this._makeTone(520, 0.12, 0.28, 'noise'),
        step: this._makeTone(180, 0.06, 0.16, 'sine'),
        rustle: this._makeTone(1400, 0.08, 0.12, 'noise'),
        throw: this._makeTone(640, 0.16, 0.22, 'sine'),
        bark: this._makeTone(420, 0.14, 0.3, 'square'),
        pickup: this._makeTone(880, 0.12, 0.22, 'sine'),
        stash: this._makeTone(740, 0.16, 0.22, 'sine'),
        skill: this._makeTone(980, 0.18, 0.24, 'square'),
        alert: this._makeTone(760, 0.14, 0.22, 'sine'),
        caught: this._makeTone(140, 0.28, 0.32, 'square'),
        thunder: this._makeTone(90, 0.4, 0.28, 'noise'),
        pant: this._makeTone(260, 0.12, 0.14, 'noise'),
      };
      this._htmlSfxPool = {};
    }

    _playHtmlSfx(name, vol = 1) {
      this._ensureHtmlSfx();
      const url = this._htmlSfx[name];
      if (!url) return false;
      try {
        let pool = this._htmlSfxPool[name];
        if (!pool) {
          pool = [];
          this._htmlSfxPool[name] = pool;
        }
        let audio = pool.find((item) => item.paused || item.ended);
        if (!audio) {
          audio = new Audio(url);
          audio.preload = 'auto';
          audio.playsInline = true;
          audio.setAttribute('playsinline', '');
          pool.push(audio);
        }
        audio.volume = clamp(vol, 0.08, 1);
        try { audio.currentTime = 0; } catch (e) {}
        const p = audio.play();
        if (p && p.catch) p.catch(() => {});
        return true;
      } catch (e) {
        return false;
      }
    }

    _iosSfx(name, vol = 1) {
      if (!this._isIOS() || this.sfxMuted) return false;
      this.unlock();
      return this._playHtmlSfx(name, vol);
    }

    unlock() {
      this._setPlaybackSession();
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();
      }
      if (this._isIOS()) {
        this._ensureHtmlSfx();
        if (!this._htmlSfxPrimed) {
          this._htmlSfxPrimed = true;
          Object.keys(this._htmlSfx).forEach((name) => {
            this._playHtmlSfx(name, 0.001);
            (this._htmlSfxPool[name] || []).forEach((audio) => {
              try { audio.pause(); audio.currentTime = 0; } catch (e) {}
            });
          });
        }
      }
      this._kickSilentBuffer();
      this._unlockHtmlMedia();
      if (this.ctx.state === 'suspended' || this.ctx.state === 'interrupted') {
        this.ctx.resume().then(() => {
          this._kickSilentBuffer();
          this._flushSfxWaiters();
        }).catch(() => {});
      } else if (this.ctx.state === 'running') {
        this._flushSfxWaiters();
      }
    }

    _flushSfxWaiters() {
      if (this.sfxMuted) {
        this._sfxResumeWaiters = [];
        return;
      }
      if (!this.ctx || this.ctx.state !== 'running') return;
      const waiters = this._sfxResumeWaiters.splice(0);
      waiters.forEach((fn) => {
        try { fn(); } catch (e) {}
      });
    }

    _sfxGate(replay) {
      if (this.sfxMuted) return false;
      this.unlock();
      if (!this.ctx) return false;
      if (this.ctx.state === 'running') return true;
      if (typeof replay === 'function') {
        this._sfxResumeWaiters.push(replay);
        if (this._sfxResumeWaiters.length > 8) this._sfxResumeWaiters.shift();
      }
      return false;
    }

    setListener(x, y) {
      this.listenerX = x;
      this.listenerY = y;
    }

    calcSpatial(srcX, srcY, maxDist = 720, power = 1.45) {
      if (srcX == null || srcY == null) return { vol: 1, pan: 0 };
      const dx = srcX - this.listenerX;
      const dy = srcY - this.listenerY;
      const d = Math.hypot(dx, dy);
      if (d >= maxDist) return { vol: 0, pan: 0 };
      const linear = 1 - d / maxDist;
      const vol = Math.pow(linear, power);
      const pan = clamp(dx / 360, -0.85, 0.85);
      return { vol, pan };
    }

    connectWithPan(node, pan) {
      if (this.ctx && typeof this.ctx.createStereoPanner === 'function') {
        const panner = this.ctx.createStereoPanner();
        panner.pan.value = pan;
        node.connect(panner).connect(this.ctx.destination);
      } else if (this.ctx) {
        node.connect(this.ctx.destination);
      }
    }

    _hasVoice(key) {
      return Boolean(this.voiceManifest && this.voiceManifest[key]);
    }

    _getVoiceClip(key) {
      if (!this._hasVoice(key)) return null;
      if (!this.voiceClips[key]) {
        const a = new Audio(`${this.voiceManifest[key]}?v=19`);
        a.preload = 'auto';
        this.voiceClips[key] = a;
      }
      return this.voiceClips[key];
    }

    hasCharVoice(charId, scene) {
      return this._hasVoice(`${charId}_${scene}`);
    }

    _resolveCharVoiceKey(charId, scene) {
      const direct = `${charId}_${scene}`;
      if (this._hasVoice(direct)) return direct;
      // 没有本场景配音时，只用动作接近的替补；禁止再把背重映射成被追。
      const fallbackMap = { heavy: 'harvest', stash: 'relief', escape: 'relief' };
      const fbScene = fallbackMap[scene];
      if (!fbScene) return null;
      const fb = `${charId}_${fbScene}`;
      return this._hasVoice(fb) ? fb : null;
    }

    _playSingleClip(key, vol, onFinished) {
      const clip = this._getVoiceClip(key);
      this.stopAllVoices();
      if (!clip || this.sfxMuted) {
        if (onFinished) onFinished();
        return;
      }

      const bus = this.voiceBus;
      const token = bus.seqToken;
      let done = false;

      const finishOnce = () => {
        if (done || token !== bus.seqToken) return;
        done = true;
        if (bus.safetyTimer) {
          clearTimeout(bus.safetyTimer);
          bus.safetyTimer = null;
        }
        clip.onended = null;
        clip.onerror = null;
        if (bus.active === clip) {
          bus.active = null;
          bus.activeKey = null;
        }
        bus.lastEndedAt = performance.now();
        if (onFinished) onFinished();
      };

      const startClip = () => {
        if (token !== bus.seqToken) return;
        try {
          if (clip.readyState >= 1) clip.currentTime = 0;
        } catch (e) {}
        clip.volume = clamp(vol, 0.08, 1.0);
        const p = clip.play();
        if (p && p.catch) {
          p.catch(() => {
            if (token !== bus.seqToken) return;
            const retry = () => {
              clip.removeEventListener('canplay', retry);
              if (token !== bus.seqToken) return;
              try {
                const p2 = clip.play();
                if (p2 && p2.catch) p2.catch(() => finishOnce());
              } catch (e2) {
                finishOnce();
              }
            };
            clip.addEventListener('canplay', retry);
            try { clip.load(); } catch (e3) { finishOnce(); }
          });
        }
      };

      try {
        clip.onended = finishOnce;
        clip.onerror = finishOnce;
        bus.active = clip;
        bus.activeKey = key;
        this.lastVoiceAt[key] = performance.now();

        const estMs = Number.isFinite(clip.duration) && clip.duration > 0.2
          ? Math.ceil(clip.duration * 1000) + 320
          : 3400;
        this.duckUntil = performance.now() + estMs;
        bus.safetyTimer = setTimeout(finishOnce, estMs);

        if (clip.readyState >= 2) startClip();
        else {
          const onReady = () => {
            clip.removeEventListener('canplay', onReady);
            startClip();
          };
          clip.addEventListener('canplay', onReady);
          try { clip.load(); } catch (e) { startClip(); }
        }
      } catch (e) {
        finishOnce();
      }
    }

    playCharVoice(charId, scene, srcX = null, srcY = null, maxDist = 960, force = false, onFinished = null) {
      const key = this._resolveCharVoiceKey(charId, scene);
      if (!key) {
        if (onFinished) onFinished();
        return false;
      }
      return this.playOnChannel('player', key, srcX, srcY, maxDist, force, onFinished);
    }

    playBossVoice(voicePrefix, action, srcX = null, srcY = null, maxDist = 760, force = false, onFinished = null) {
      const key = `${voicePrefix || 'boss'}_${action}`;
      const resolved = this._hasVoice(key) ? key : `boss_${action}`;
      this.playOnChannel('boss', resolved, srcX, srcY, maxDist, force, onFinished);
    }

    playVoice(key, srcX = null, srcY = null, maxDist = 760, force = false, onFinished = null) {
      const chName = key.startsWith('boss') ? 'boss' : 'player';
      this.playOnChannel(chName, key, srcX, srcY, maxDist, force, onFinished);
    }

    playOnChannel(_chName, key, srcX = null, srcY = null, maxDist = 760, force = false, onFinished = null) {
      if (this.sfxMuted) {
        if (onFinished) onFinished();
        return false;
      }
      if (!this._hasVoice(key)) {
        if (onFinished) onFinished();
        return false;
      }

      const now = performance.now();
      if (!force && this.lastVoiceAt[key] && now - this.lastVoiceAt[key] < 2100) return false;
      if (!force && this.isVoiceBusy(320)) return false;

      const { vol } = this.calcSpatial(srcX, srcY, maxDist);
      if (vol < 0.08 && !force) return false;
      const finalVol = clamp(force ? 1.0 : Math.max(0.58, vol), 0.28, 1.0);

      this._playSingleClip(key, finalVol, onFinished);
      return true;
    }

    playCaughtSequence(charId, bossVoiceKey, onBossStart = null, onAllDone = null) {
      this.stopAllVoices();
      if (this.sfxMuted) {
        if (onBossStart) onBossStart();
        if (onAllDone) onAllDone();
        return;
      }
      const playerKey = this._resolveCharVoiceKey(charId, 'caught');
      const finalBossKey = this._hasVoice(bossVoiceKey) ? bossVoiceKey : 'boss_caught';
      this._playSingleClip(playerKey, 1.0, () => {
        if (this.sfxMuted || !finalBossKey) {
          if (onAllDone) onAllDone();
          return;
        }
        const bus = this.voiceBus;
        const relayToken = bus.seqToken;
        bus.relayTimer = setTimeout(() => {
          if (relayToken !== bus.seqToken) return;
          bus.relayTimer = null;
          if (onBossStart) onBossStart();
          this._playSingleClip(finalBossKey, 1.0, () => {
            if (onAllDone) onAllDone();
          });
        }, 180);
      });
    }

    setChaseMode(active) {
      const next = active ? 1 : 0;
      if (next !== this.chaseIntensity) {
        this.chaseIntensity = next;
        if (this.bgmWanted && !this.bgmMuted) {
          this._ensureBgmPlaying();
        }
      }
    }

    _ensureBgmPlaying() {
      if (this.bgmMuted || !this.bgmWanted) return;
      Object.values(this.bgmTracks).forEach((track) => {
        if (track.paused) {
          if (track.volume < 0.01) track.volume = 0.01;
          const p = track.play();
          if (p && p.catch) p.catch(() => {});
        }
      });
    }

    startBgm() {
      this.bgmWanted = true;
      if (this.bgmMuted) return;
      this._ensureBgmPlaying();
      if (this.bgmFadeTimer) return;
      this.bgmFadeTimer = setInterval(() => {
        if (this.bgmMuted || !this.bgmWanted) return;
        const duck = performance.now() < this.duckUntil ? 0.25 : 1.0;
        const wantStealth = this.chaseIntensity ? 0 : this.bgmBaseVol.stealth * duck;
        const wantChase = this.chaseIntensity ? this.bgmBaseVol.chase * duck : 0;
        const step = 0.045;
        this.bgmCurVol.stealth += clamp(wantStealth - this.bgmCurVol.stealth, -step, step);
        this.bgmCurVol.chase += clamp(wantChase - this.bgmCurVol.chase, -step, step);
        try {
          this.bgmTracks.stealth.volume = clamp(this.bgmCurVol.stealth, 0, 1);
          this.bgmTracks.chase.volume = clamp(this.bgmCurVol.chase, 0, 1);
        } catch (e) {}
        if (this.bgmTracks.stealth.paused && wantStealth > 0.01) {
          if (this.bgmTracks.stealth.volume < 0.01) this.bgmTracks.stealth.volume = 0.01;
          const p = this.bgmTracks.stealth.play();
          if (p && p.catch) p.catch(() => {});
        }
        if (this.bgmTracks.chase.paused && wantChase > 0.01) {
          if (this.bgmTracks.chase.volume < 0.01) this.bgmTracks.chase.volume = 0.01;
          const p = this.bgmTracks.chase.play();
          if (p && p.catch) p.catch(() => {});
        }
      }, 80);
    }

    stopBgm(clearWanted = false) {
      if (clearWanted) this.bgmWanted = false;
      if (this.bgmFadeTimer) {
        clearInterval(this.bgmFadeTimer);
        this.bgmFadeTimer = null;
      }
      if (this.bgmTimer) {
        clearInterval(this.bgmTimer);
        this.bgmTimer = null;
      }
      this.bgmCurVol.stealth = 0;
      this.bgmCurVol.chase = 0;
      Object.values(this.bgmTracks).forEach((track) => {
        try {
          track.volume = 0;
          if (!track.paused) track.pause();
        } catch (e) {}
      });
    }

    playStash() {
      if (this._iosSfx('stash')) return;
      if (!this._sfxGate(() => this.playStash())) return;
      const t = this.ctx.currentTime;
      [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, t + idx * 0.055);
        g.gain.setValueAtTime(0.001, t + idx * 0.055);
        g.gain.linearRampToValueAtTime(0.11, t + idx * 0.055 + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0008, t + idx * 0.055 + 0.2);
        osc.connect(g).connect(this.ctx.destination);
        osc.start(t + idx * 0.055);
        osc.stop(t + idx * 0.055 + 0.22);
      });
    }

    // 刚刚回本！清脆收银机+星光和弦
    playBreakEven() {
      if (this._iosSfx('stash')) return;
      if (!this._sfxGate(() => this.playBreakEven())) return;
      const t = this.ctx.currentTime;
      [587.33, 880, 1174.66, 1567.98].forEach((f, idx) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, t + idx * 0.06);
        g.gain.setValueAtTime(0.001, t + idx * 0.06);
        g.gain.linearRampToValueAtTime(0.12, t + idx * 0.06 + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0008, t + idx * 0.06 + 0.32);
        osc.connect(g).connect(this.ctx.destination);
        osc.start(t + idx * 0.06);
        osc.stop(t + idx * 0.06 + 0.35);
      });
    }

    // 扔火腿肠专属音效：嗖—（滑音抛掷）+ 啪（落地弹跳）
    playThrowSausage() {
      if (this._iosSfx('throw')) return;
      if (!this._sfxGate(() => this.playThrowSausage())) return;
      const t = this.ctx.currentTime;
      const whoosh = this.ctx.createOscillator();
      const wg = this.ctx.createGain();
      whoosh.type = 'sine';
      whoosh.frequency.setValueAtTime(280, t);
      whoosh.frequency.exponentialRampToValueAtTime(860, t + 0.14);
      whoosh.frequency.exponentialRampToValueAtTime(340, t + 0.28);
      wg.gain.setValueAtTime(0.001, t);
      wg.gain.linearRampToValueAtTime(0.12, t + 0.04);
      wg.gain.exponentialRampToValueAtTime(0.001, t + 0.29);
      whoosh.connect(wg).connect(this.ctx.destination);
      whoosh.start(t);
      whoosh.stop(t + 0.31);

      // 落地软弹“啪！”
      const plop = this.ctx.createOscillator();
      const pg = this.ctx.createGain();
      plop.type = 'triangle';
      plop.frequency.setValueAtTime(220, t + 0.30);
      plop.frequency.exponentialRampToValueAtTime(95, t + 0.39);
      pg.gain.setValueAtTime(0.11, t + 0.30);
      pg.gain.exponentialRampToValueAtTime(0.001, t + 0.40);
      plop.connect(pg).connect(this.ctx.destination);
      plop.start(t + 0.30);
      plop.stop(t + 0.42);
    }

    // 捡道具泡泡啵一声 + 飞入闪烁音
    playPickupProp() {
      if (this._iosSfx('pickup')) return;
      if (!this._sfxGate(() => this.playPickupProp())) return;
      const t = this.ctx.currentTime;
      // 泡泡破掉“啵”
      const pop = this.ctx.createOscillator();
      const pg = this.ctx.createGain();
      pop.type = 'sine';
      pop.frequency.setValueAtTime(320, t);
      pop.frequency.exponentialRampToValueAtTime(920, t + 0.06);
      pg.gain.setValueAtTime(0.12, t);
      pg.gain.exponentialRampToValueAtTime(0.001, t + 0.075);
      pop.connect(pg).connect(this.ctx.destination);
      pop.start(t);
      pop.stop(t + 0.08);
      // 存入清脆三连音
      [659.25, 880, 1318.5].forEach((f, i) => {
        const o = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        o.type = 'triangle';
        o.frequency.setValueAtTime(f, t + 0.06 + i * 0.055);
        g.gain.setValueAtTime(0.095, t + 0.06 + i * 0.055);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.06 + i * 0.055 + 0.16);
        o.connect(g).connect(this.ctx.destination);
        o.start(t + 0.06 + i * 0.055);
        o.stop(t + 0.06 + i * 0.055 + 0.18);
      });
    }

    // 结算印章砸落重击音效
    playStampSlam() {
      if (this._iosSfx('caught')) return;
      if (!this._sfxGate(() => this.playStampSlam())) return;
      const t = this.ctx.currentTime;
      const thud = this.ctx.createOscillator();
      const tg = this.ctx.createGain();
      thud.type = 'triangle';
      thud.frequency.setValueAtTime(190, t);
      thud.frequency.exponentialRampToValueAtTime(46, t + 0.24);
      tg.gain.setValueAtTime(0.22, t);
      tg.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      thud.connect(tg).connect(this.ctx.destination);
      thud.start(t);
      thud.stop(t + 0.30);
    }

    playSkillReady() {
      if (this._iosSfx('skill', 0.7)) return;
      if (!this._sfxGate(() => this.playSkillReady())) return;
      const t = this.ctx.currentTime;
      [880, 1318.5].forEach((f, idx) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, t + idx * 0.075);
        g.gain.setValueAtTime(0.001, t + idx * 0.075);
        g.gain.linearRampToValueAtTime(0.09, t + idx * 0.075 + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0008, t + idx * 0.075 + 0.24);
        osc.connect(g).connect(this.ctx.destination);
        osc.start(t + idx * 0.075);
        osc.stop(t + idx * 0.075 + 0.26);
      });
    }

    playFootstep(style = 'slap', inDense = false, inPuddle = false) {
      if (this._iosSfx(inPuddle || inDense ? 'rustle' : 'step', 0.7)) return;
      if (!this._sfxGate(() => this.playFootstep(style, inDense, inPuddle))) return;
      const t = this.ctx.currentTime;
      if (inPuddle) {
        this.playRustle(0.09, 1300);
        return;
      }
      if (style === 'slap') {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(280 + Math.random() * 60, t);
        osc.frequency.exponentialRampToValueAtTime(95, t + 0.045);
        g.gain.setValueAtTime(0.052, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
        osc.connect(g).connect(this.ctx.destination);
        osc.start(t);
        osc.stop(t + 0.055);
      } else if (style === 'heavy') {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(125, t);
        osc.frequency.exponentialRampToValueAtTime(52, t + 0.075);
        g.gain.setValueAtTime(0.075, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
        osc.connect(g).connect(this.ctx.destination);
        osc.start(t);
        osc.stop(t + 0.085);
      } else if (style === 'tiptoe') {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(520 + Math.random() * 90, t);
        g.gain.setValueAtTime(0.025, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.035);
        osc.connect(g).connect(this.ctx.destination);
        osc.start(t);
        osc.stop(t + 0.04);
      } else {
        this.playRustle(0.042, 950);
      }
      if (inDense) this.playRustle(0.055, 2200);
    }

    playBossStep(srcX, srcY) {
      if (this._isIOS()) {
        const { vol } = this.calcSpatial(srcX, srcY, 480);
        if (vol < 0.06) return;
        if (this._iosSfx('step', Math.max(0.2, vol))) return;
      }
      if (!this._sfxGate(() => this.playBossStep(srcX, srcY))) return;
      const { vol, pan } = this.calcSpatial(srcX, srcY, 480);
      if (vol < 0.06) return;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(115, t);
      osc.frequency.exponentialRampToValueAtTime(48, t + 0.065);
      g.gain.setValueAtTime(0.08 * vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
      osc.connect(g);
      this.connectWithPan(g, pan);
      osc.start(t);
      osc.stop(t + 0.075);
    }

    playRustle(vol = 0.06, centerFreq = 2000) {
      if (this._iosSfx('rustle', Math.max(0.25, vol * 4))) return;
      if (!this._sfxGate(() => this.playRustle(vol, centerFreq))) return;
      const t = this.ctx.currentTime;
      const len = Math.floor(this.ctx.sampleRate * 0.075);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        d[i] = (Math.random() * 2 - 1) * Math.sin((i / len) * Math.PI);
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'bandpass';
      filt.frequency.value = centerFreq;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.075);
      src.connect(filt).connect(g).connect(this.ctx.destination);
      src.start(t);
    }

    playBark(srcX = null, srcY = null, force = false) {
      if (this._isIOS()) {
        const { vol } = this.calcSpatial(srcX, srcY, 1180, 1.05);
        if (vol < 0.06 && !force) return;
        if (this._iosSfx('bark', force ? 1 : Math.max(0.35, vol))) return;
      }
      if (!this._sfxGate(() => this.playBark(srcX, srcY, force))) return;
      const { vol, pan } = this.calcSpatial(srcX, srcY, 1180, 1.05);
      if (vol < 0.06 && !force) return;
      const finalVol = clamp(force ? Math.max(0.88, vol) : Math.max(0.32, vol * 0.98), 0.2, 1.0);
      const now = this.ctx.currentTime;
      const pitchScale = 0.93 + Math.random() * 0.15;

      [0, 0.145].forEach((offset, idx) => {
        const st = now + offset;
        const dur = idx === 0 ? 0.125 : 0.14;
        const burstGain = this.ctx.createGain();
        burstGain.gain.setValueAtTime(0.001, st);
        burstGain.gain.linearRampToValueAtTime(0.36 * finalVol * (idx === 0 ? 1 : 0.92), st + 0.014);
        burstGain.gain.exponentialRampToValueAtTime(0.001, st + dur);
        this.connectWithPan(burstGain, pan);

        // 主声带锯齿波（汪！前扬后降）
        const vocal = this.ctx.createOscillator();
        vocal.type = 'sawtooth';
        vocal.frequency.setValueAtTime(520 * pitchScale, st);
        vocal.frequency.exponentialRampToValueAtTime(590 * pitchScale, st + 0.025);
        vocal.frequency.exponentialRampToValueAtTime(195 * pitchScale, st + dur);

        // 胸腔共鸣低频三角波
        const sub = this.ctx.createOscillator();
        sub.type = 'triangle';
        sub.frequency.setValueAtTime(260 * pitchScale, st);
        sub.frequency.exponentialRampToValueAtTime(105 * pitchScale, st + dur);

        const f1 = this.ctx.createBiquadFilter();
        f1.type = 'bandpass';
        f1.frequency.setValueAtTime(680 * pitchScale, st);
        f1.Q.value = 2.4;

        const f2 = this.ctx.createBiquadFilter();
        f2.type = 'bandpass';
        f2.frequency.setValueAtTime(1380 * pitchScale, st);
        f2.Q.value = 3.0;

        const vocalGain = this.ctx.createGain();
        vocalGain.gain.value = 0.72;
        const subGain = this.ctx.createGain();
        subGain.gain.value = 0.45;

        vocal.connect(f1).connect(vocalGain).connect(burstGain);
        vocal.connect(f2).connect(vocalGain);
        sub.connect(subGain).connect(burstGain);

        vocal.start(st);
        vocal.stop(st + dur + 0.02);
        sub.start(st);
        sub.stop(st + dur + 0.02);

        // 短促气流喷气噪声（增加真实犬吠质感）
        const nLen = Math.floor(this.ctx.sampleRate * 0.075);
        const nBuf = this.ctx.createBuffer(1, nLen, this.ctx.sampleRate);
        const nData = nBuf.getChannelData(0);
        for (let i = 0; i < nLen; i++) {
          nData[i] = (Math.random() * 2 - 1) * Math.exp(-i / (nLen * 0.42));
        }
        const nSrc = this.ctx.createBufferSource();
        nSrc.buffer = nBuf;
        const nFilt = this.ctx.createBiquadFilter();
        nFilt.type = 'bandpass';
        nFilt.frequency.value = 1150;
        nFilt.Q.value = 1.8;
        const nGain = this.ctx.createGain();
        nGain.gain.setValueAtTime(0.28 * finalVol, st);
        nGain.gain.exponentialRampToValueAtTime(0.001, st + 0.075);
        nSrc.connect(nFilt).connect(nGain).connect(burstGain);
        nSrc.start(st);
      });
    }

    playDogPant(srcX, srcY) {
      if (this._iosSfx('pant', 0.6)) return;
      if (!this._sfxGate(() => this.playDogPant(srcX, srcY))) return;
      const { vol, pan } = this.calcSpatial(srcX, srcY, 540, 1.25);
      if (vol < 0.06) return;
      const t = this.ctx.currentTime;
      [0, 0.17].forEach((offset, idx) => {
        const st = t + offset;
        const len = Math.floor(this.ctx.sampleRate * 0.11);
        const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < len; i++) {
          d[i] = (Math.random() * 2 - 1) * Math.sin((i / len) * Math.PI);
        }
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        const filt = this.ctx.createBiquadFilter();
        filt.type = 'bandpass';
        filt.frequency.value = idx === 0 ? 1150 : 1450;
        filt.Q.value = 3.0;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.14 * vol, st);
        g.gain.exponentialRampToValueAtTime(0.001, st + 0.11);
        src.connect(filt).connect(g);
        this.connectWithPan(g, pan);
        src.start(st);
      });
    }

    playThunder() {
      if (this._iosSfx('thunder')) return;
      if (!this._sfxGate(() => this.playThunder())) return;
      const t = this.ctx.currentTime;
      const len = Math.floor(this.ctx.sampleRate * 0.9);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.35));
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.value = 220;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.18, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
      src.connect(filt).connect(g).connect(this.ctx.destination);
      src.start(t);
    }

    playSkill(charId) {
      if (this._iosSfx('skill')) return;
      if (!this._sfxGate(() => this.playSkill(charId))) return;
      const t = this.ctx.currentTime;

      const makeNoiseBurst = (startOffset, dur, freq, q, vol, type = 'bandpass') => {
        const st = t + startOffset;
        const len = Math.max(64, Math.floor(this.ctx.sampleRate * dur));
        const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < len; i++) {
          d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.45));
        }
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        const filt = this.ctx.createBiquadFilter();
        filt.type = type;
        filt.frequency.setValueAtTime(freq, st);
        if (q) filt.Q.value = q;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, st);
        g.gain.linearRampToValueAtTime(vol, st + Math.min(0.015, dur * 0.2));
        g.gain.exponentialRampToValueAtTime(0.001, st + dur);
        src.connect(filt).connect(g).connect(this.ctx.destination);
        src.start(st);
      };

      if (charId === 'aqiang') {
        // 拖鞋涡轮：人字拖三连啪啪 + 涡轮增压啸叫
        [0, 0.065, 0.13].forEach((off, i) => {
          const o = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          o.type = 'triangle';
          o.frequency.setValueAtTime(320 + i * 70, t + off);
          o.frequency.exponentialRampToValueAtTime(95, t + off + 0.045);
          g.gain.setValueAtTime(0.14, t + off);
          g.gain.exponentialRampToValueAtTime(0.001, t + off + 0.05);
          o.connect(g).connect(this.ctx.destination);
          o.start(t + off);
          o.stop(t + off + 0.055);
        });
        const turbo = this.ctx.createOscillator();
        const tg = this.ctx.createGain();
        turbo.type = 'sawtooth';
        turbo.frequency.setValueAtTime(240, t + 0.06);
        turbo.frequency.exponentialRampToValueAtTime(1320, t + 0.36);
        const filt = this.ctx.createBiquadFilter();
        filt.type = 'bandpass';
        filt.frequency.setValueAtTime(600, t + 0.06);
        filt.frequency.exponentialRampToValueAtTime(2200, t + 0.36);
        tg.gain.setValueAtTime(0.001, t + 0.06);
        tg.gain.linearRampToValueAtTime(0.14, t + 0.14);
        tg.gain.exponentialRampToValueAtTime(0.001, t + 0.40);
        turbo.connect(filt).connect(tg).connect(this.ctx.destination);
        turbo.start(t + 0.06);
        turbo.stop(t + 0.42);
      } else if (charId === 'dongli') {
        // 大嗓门镇场：大喇叭啸叫 + 浑厚声浪冲击波 + 低频震颤回响
        const squeak = this.ctx.createOscillator();
        const sg = this.ctx.createGain();
        squeak.type = 'sine';
        squeak.frequency.setValueAtTime(2150, t);
        squeak.frequency.exponentialRampToValueAtTime(2850, t + 0.065);
        sg.gain.setValueAtTime(0.001, t);
        sg.gain.linearRampToValueAtTime(0.09, t + 0.012);
        sg.gain.exponentialRampToValueAtTime(0.001, t + 0.075);
        squeak.connect(sg).connect(this.ctx.destination);
        squeak.start(t);
        squeak.stop(t + 0.085);

        // 三波扩散声浪（大喇叭双谐波 + 低音炮震地）
        [0.05, 0.19, 0.34].forEach((off, idx) => {
          const st = t + off;
          const amp = 0.18 - idx * 0.035;
          [220, 330, 440].forEach((baseF, hi) => {
            const o = this.ctx.createOscillator();
            const f = this.ctx.createBiquadFilter();
            const g = this.ctx.createGain();
            o.type = hi === 0 ? 'sawtooth' : 'square';
            o.frequency.setValueAtTime(baseF * (1.12 - idx * 0.08), st);
            o.frequency.exponentialRampToValueAtTime(baseF * 0.68, st + 0.24);
            f.type = 'bandpass';
            f.frequency.setValueAtTime(980, st);
            f.Q.value = 1.6;
            g.gain.setValueAtTime(0.001, st);
            g.gain.linearRampToValueAtTime(amp * (hi === 0 ? 1 : 0.45), st + 0.018);
            g.gain.exponentialRampToValueAtTime(0.001, st + 0.25);
            o.connect(f).connect(g).connect(this.ctx.destination);
            o.start(st);
            o.stop(st + 0.27);
          });
          const sub = this.ctx.createOscillator();
          const subG = this.ctx.createGain();
          sub.type = 'sine';
          sub.frequency.setValueAtTime(115, st);
          sub.frequency.exponentialRampToValueAtTime(48, st + 0.22);
          subG.gain.setValueAtTime(0.18 - idx * 0.04, st);
          subG.gain.exponentialRampToValueAtTime(0.001, st + 0.24);
          sub.connect(subG).connect(this.ctx.destination);
          sub.start(st);
          sub.stop(st + 0.26);
        });
        makeNoiseBurst(0.05, 0.28, 1200, 1.5, 0.11);
      } else if (charId === 'weila') {
        // 牛油香雾弹：噗嗤嘭炸开 + 滚油滋啦香雾弥漫
        const pop = this.ctx.createOscillator();
        const pg = this.ctx.createGain();
        pop.type = 'sine';
        pop.frequency.setValueAtTime(190, t);
        pop.frequency.exponentialRampToValueAtTime(62, t + 0.14);
        pg.gain.setValueAtTime(0.22, t);
        pg.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
        pop.connect(pg).connect(this.ctx.destination);
        pop.start(t);
        pop.stop(t + 0.18);
        makeNoiseBurst(0.03, 0.45, 2600, 1.2, 0.18, 'highpass');
        makeNoiseBurst(0.08, 0.36, 1400, 2.0, 0.14, 'bandpass');
      } else if (charId === 'xiaomei') {
        // 静音狂锯：高能折叠锯高速拉锯声 + 俐落清脆刀光和弦
        [0, 0.07, 0.14, 0.21].forEach((off, i) => {
          makeNoiseBurst(off, 0.06, 3400 + i * 350, 3.0, 0.13);
          const o = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          o.type = 'triangle';
          o.frequency.setValueAtTime(740 + i * 160, t + off);
          o.frequency.exponentialRampToValueAtTime(1180 + i * 180, t + off + 0.06);
          g.gain.setValueAtTime(0.09, t + off);
          g.gain.exponentialRampToValueAtTime(0.001, t + off + 0.09);
          o.connect(g).connect(this.ctx.destination);
          o.start(t + off);
          o.stop(t + off + 0.1);
        });
      } else if (charId === 'panghu') {
        // 撒肠退敌：弹跳噗通 + 抛物线烤肠呼啸落地
        const boing = this.ctx.createOscillator();
        const bg = this.ctx.createGain();
        boing.type = 'sine';
        boing.frequency.setValueAtTime(180, t);
        boing.frequency.exponentialRampToValueAtTime(520, t + 0.12);
        bg.gain.setValueAtTime(0.15, t);
        bg.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
        boing.connect(bg).connect(this.ctx.destination);
        boing.start(t);
        boing.stop(t + 0.16);
        this.playThrowSausage();
      } else if (charId === 'laoliu') {
        // 就地变甘蔗：忍者烟雾“嘭！” + 甘蔗叶沙沙 + 俏皮木鱼隐身音
        makeNoiseBurst(0, 0.22, 1650, 1.4, 0.20);
        const poof = this.ctx.createOscillator();
        const pg = this.ctx.createGain();
        poof.type = 'sine';
        poof.frequency.setValueAtTime(280, t);
        poof.frequency.exponentialRampToValueAtTime(92, t + 0.12);
        pg.gain.setValueAtTime(0.18, t);
        pg.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
        poof.connect(pg).connect(this.ctx.destination);
        poof.start(t);
        poof.stop(t + 0.15);
        [587.33, 880].forEach((f, idx) => {
          const o = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          o.type = 'triangle';
          o.frequency.setValueAtTime(f, t + 0.08 + idx * 0.075);
          g.gain.setValueAtTime(0.12, t + 0.08 + idx * 0.075);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.18 + idx * 0.075);
          o.connect(g).connect(this.ctx.destination);
          o.start(t + 0.08 + idx * 0.075);
          o.stop(t + 0.20 + idx * 0.075);
        });
      } else if (charId === 'marcus') {
        // 欧步变向：球鞋急停吱吱声 + 疾风突破呼啸
        [0, 0.085].forEach((off, idx) => {
          const sq = this.ctx.createOscillator();
          const sg = this.ctx.createGain();
          sq.type = 'sine';
          sq.frequency.setValueAtTime(idx === 0 ? 1950 : 2350, t + off);
          sq.frequency.exponentialRampToValueAtTime(idx === 0 ? 1420 : 1780, t + off + 0.065);
          sg.gain.setValueAtTime(0.12, t + off);
          sg.gain.exponentialRampToValueAtTime(0.001, t + off + 0.07);
          sq.connect(sg).connect(this.ctx.destination);
          sq.start(t + off);
          sq.stop(t + off + 0.075);
        });
        makeNoiseBurst(0.12, 0.28, 1200, 1.0, 0.18);
        const dash = this.ctx.createOscillator();
        const dg = this.ctx.createGain();
        dash.type = 'sawtooth';
        dash.frequency.setValueAtTime(260, t + 0.12);
        dash.frequency.exponentialRampToValueAtTime(980, t + 0.34);
        dg.gain.setValueAtTime(0.11, t + 0.12);
        dg.gain.exponentialRampToValueAtTime(0.001, t + 0.36);
        dash.connect(dg).connect(this.ctx.destination);
        dash.start(t + 0.12);
        dash.stop(t + 0.38);
      } else if (charId === 'zoe') {
        // 复古节拍：电音低音 Drop + 动感四连复古合成器琶音
        const drop = this.ctx.createOscillator();
        const dg = this.ctx.createGain();
        drop.type = 'sine';
        drop.frequency.setValueAtTime(165, t);
        drop.frequency.exponentialRampToValueAtTime(48, t + 0.24);
        dg.gain.setValueAtTime(0.22, t);
        dg.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
        drop.connect(dg).connect(this.ctx.destination);
        drop.start(t);
        drop.stop(t + 0.28);
        [392.0, 493.88, 587.33, 783.99].forEach((f, i) => {
          const o = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          o.type = 'square';
          o.frequency.setValueAtTime(f, t + i * 0.065);
          const filt = this.ctx.createBiquadFilter();
          filt.type = 'lowpass';
          filt.frequency.value = 1800;
          g.gain.setValueAtTime(0.09, t + i * 0.065);
          g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.065 + 0.15);
          o.connect(filt).connect(g).connect(this.ctx.destination);
          o.start(t + i * 0.065);
          o.stop(t + i * 0.065 + 0.17);
        });
      } else if (charId === 'leo') {
        // 林间跑酷：腾空破风 + 钻林枝叶沙沙 + 轻快口哨上扬
        makeNoiseBurst(0, 0.24, 1800, 1.3, 0.17);
        const w = this.ctx.createOscillator();
        const wg = this.ctx.createGain();
        w.type = 'sine';
        w.frequency.setValueAtTime(520, t + 0.04);
        w.frequency.exponentialRampToValueAtTime(1240, t + 0.24);
        wg.gain.setValueAtTime(0.12, t + 0.04);
        wg.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
        w.connect(wg).connect(this.ctx.destination);
        w.start(t + 0.04);
        w.stop(t + 0.30);
      } else if (charId === 'claire') {
        // 闪光灯自拍：单反机械快门咔嚓两声 + 闪光灯高压充电滋鸣
        makeNoiseBurst(0, 0.04, 3600, 2.2, 0.22);
        makeNoiseBurst(0.055, 0.05, 2900, 2.0, 0.20);
        const flash = this.ctx.createOscillator();
        const fg = this.ctx.createGain();
        flash.type = 'sine';
        flash.frequency.setValueAtTime(1600, t + 0.05);
        flash.frequency.exponentialRampToValueAtTime(3400, t + 0.28);
        fg.gain.setValueAtTime(0.001, t + 0.05);
        fg.gain.linearRampToValueAtTime(0.11, t + 0.08);
        fg.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
        flash.connect(fg).connect(this.ctx.destination);
        flash.start(t + 0.05);
        flash.stop(t + 0.34);
      } else {
        makeNoiseBurst(0, 0.18, 1600, 1.5, 0.15);
      }
    }

    playChopTick(progress = 0.5) {
      if (this._iosSfx('chop', 0.55 + progress * 0.35)) return;
      if (!this._sfxGate(() => this.playChopTick(progress))) return;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(260 + progress * 240, t);
      osc.frequency.exponentialRampToValueAtTime(110, t + 0.06);
      gain.gain.setValueAtTime(0.075, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.075);
    }

    playCaneSnap(isRare = false) {
      if (this._iosSfx('snap', isRare ? 1 : 0.85)) return;
      if (!this._sfxGate(() => this.playCaneSnap(isRare))) return;
      const t = this.ctx.currentTime;
      const buf = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * 0.09), this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (data.length * 0.25));
      }
      const noise = this.ctx.createBufferSource();
      noise.buffer = buf;
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'bandpass';
      filt.frequency.value = 1650;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.2, t);
      ng.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
      noise.connect(filt).connect(ng).connect(this.ctx.destination);
      noise.start(t);

      const freqs = isRare ? [523.25, 659.25, 783.99, 1046.5] : [440, 587.33];
      freqs.forEach((f, idx) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, t + idx * 0.065);
        g.gain.setValueAtTime(0.085, t + idx * 0.065);
        g.gain.exponentialRampToValueAtTime(0.001, t + idx * 0.065 + 0.16);
        osc.connect(g).connect(this.ctx.destination);
        osc.start(t + idx * 0.065);
        osc.stop(t + idx * 0.065 + 0.18);
      });
    }

    playAlert(srcX = null, srcY = null) {
      if (this._iosSfx('alert')) return;
      if (!this._sfxGate(() => this.playAlert(srcX, srcY))) return;
      const { vol, pan } = this.calcSpatial(srcX, srcY, 680);
      if (vol < 0.05) return;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(640, t);
      osc.frequency.linearRampToValueAtTime(920, t + 0.13);
      g.gain.setValueAtTime(0.095 * vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.17);
      osc.connect(g);
      this.connectWithPan(g, pan);
      osc.start(t);
      osc.stop(t + 0.18);
    }

    playPickup() {
      this.playPickupProp();
    }

    playCaught() {
      if (this._iosSfx('caught')) return;
      if (!this._sfxGate(() => this.playCaught())) return;
      const t = this.ctx.currentTime;
      const hit = this.ctx.createOscillator();
      const hg = this.ctx.createGain();
      hit.type = 'triangle';
      hit.frequency.setValueAtTime(160, t);
      hit.frequency.exponentialRampToValueAtTime(55, t + 0.35);
      hg.gain.setValueAtTime(0.18, t);
      hg.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
      hit.connect(hg).connect(this.ctx.destination);
      hit.start(t);
      hit.stop(t + 0.4);
    }

    playEscape() {
      this.playBreakEven();
    }
  }

  NS.sound = new SoundEngine();
})(window);
