/*!
 * xhs-progress-gate.js — 玩法进度门（Playbook §3 / mode=progress）
 *
 * engage 模式见 xhs-engage-gate.js（会短路 met，避免进度自动开门）。
 * 默认：中档累计 3；彩头累计 10。
 * 日榜条件须显式 rankOk:true（或带 dayRank 字段）；countOnly 传 rankOk:false。
 *
 *   XhsProgressGate.met('mid', stats)
 *   XhsProgressGate.met('rare', stats)
 *   XhsProgressGate.copy('mid', { name: '花斑猪', stats })
 */
(function (global) {
  'use strict';

  if (!global) return;

  var GATE_VER = 5;
  /* 始终覆盖旧 Gate（模拟器/热更可能先注入无 VER 的旧版，导致日榜文案残留） */

  var DEFAULTS = {
    mid: { dayRank: 100, rounds: 3 },
    rare: { dayRank: 30, rounds: 10 }
  };

  function num(v, fallback) {
    var n = Number(v);
    return isFinite(n) ? n : fallback;
  }

  function normalize(stats) {
    stats = stats || {};
    var rankOk;
    if (stats.rankOk === true) rankOk = true;
    else if (stats.rankOk === false) rankOk = false;
    else if (typeof stats.hasDayRank === 'boolean') rankOk = stats.hasDayRank;
    /* 仅「显式传入有效 dayRank」才开日榜；已 normalize 的 dayRank:null 不算 */
    else {
      rankOk =
        Object.prototype.hasOwnProperty.call(stats, 'dayRank') &&
        stats.dayRank != null &&
        stats.dayRank !== '';
    }
    return {
      rounds: Math.max(0, num(stats.rounds, 0)),
      hasDayRank: rankOk,
      dayRank: stats.dayRank == null || stats.dayRank === '' ? null : num(stats.dayRank, null),
      bestScore: stats.bestScore == null ? null : num(stats.bestScore, null),
      scoreMid: stats.scoreMid == null ? null : num(stats.scoreMid, null),
      scoreRare: stats.scoreRare == null ? null : num(stats.scoreRare, null),
      labelRounds: stats.labelRounds || '局',
      labelScore: stats.labelScore || '最高分',
      overrides: stats.overrides || null
    };
  }

  function thr(tier, stats) {
    var base = DEFAULTS[tier] || DEFAULTS.mid;
    var o = (stats.overrides && stats.overrides[tier]) || {};
    return {
      dayRank: o.dayRank != null ? num(o.dayRank, base.dayRank) : base.dayRank,
      rounds: o.rounds != null ? num(o.rounds, base.rounds) : base.rounds
    };
  }

  function met(tier, stats) {
    var s = normalize(stats);
    var t = thr(tier, s);
    if (s.hasDayRank && s.dayRank != null && s.dayRank > 0 && s.dayRank <= t.dayRank) return true;
    if (tier === 'mid' && s.scoreMid != null && s.bestScore != null && s.bestScore >= s.scoreMid) return true;
    if (tier === 'rare' && s.scoreRare != null && s.bestScore != null && s.bestScore >= s.scoreRare) return true;
    if (s.rounds >= t.rounds) return true;
    return false;
  }

  function progressParts(tier, stats) {
    var s = normalize(stats);
    var t = thr(tier, s);
    var parts = [];
    if (s.hasDayRank) {
      if (s.dayRank != null && s.dayRank > 0) {
        parts.push('日榜第 ' + s.dayRank + '（目标前 ' + t.dayRank + '）');
      } else {
        parts.push('日榜进前 ' + t.dayRank);
      }
    }
    parts.push('已完成 ' + s.rounds + '/' + t.rounds + ' ' + s.labelRounds);
    if (tier === 'mid' && s.scoreMid != null) {
      parts.push(s.labelScore + ' ≥ ' + s.scoreMid + (s.bestScore != null ? '（当前 ' + s.bestScore + '）' : ''));
    }
    if (tier === 'rare' && s.scoreRare != null) {
      parts.push(s.labelScore + ' ≥ ' + s.scoreRare + (s.bestScore != null ? '（当前 ' + s.bestScore + '）' : ''));
    }
    return parts;
  }

  function progressLine(tier, stats) {
    return progressParts(tier, stats).join('\n');
  }

  function copy(tier, opts) {
    opts = opts || {};
    /* 传原始 stats，避免 normalize 二次把 dayRank:null 误判成开日榜 */
    var raw = opts.stats;
    var name = opts.name || '增益';
    var done = met(tier, raw);
    var parts = progressParts(tier, raw);
    var intro = parts.length <= 1
      ? '达成以下条件即可解锁'
      : '达成以下任意条件即可解锁';
    return {
      title: '解锁「' + name + '」',
      desc: done ? '条件已达成，可以装备使用。' : (intro + '\n' + parts.join('\n')),
      cta: done ? '好的' : '知道了，继续玩',
      met: done,
      tier: tier
    };
  }

  global.XhsProgressGate = {
    VER: GATE_VER,
    DEFAULTS: DEFAULTS,
    met: met,
    copy: copy,
    progressLine: progressLine
  };
})(typeof window !== 'undefined' ? window : typeof globalThis !== 'undefined' ? globalThis : this);
