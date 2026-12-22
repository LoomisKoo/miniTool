/*!
 * 端水大师 · cut-just-right
 * 选一样食物，划一刀切下去，切成 8 块一样大的。经典脚本，ES2017，无依赖。
 * 依赖：capability.js（XhsCap，可缺省）
 */
(function () {
  'use strict';

  var Cap = window.XhsCap || null;
  var $ = function (id) { return document.getElementById(id); };

  // 容器内先给一个保守的顶部避让值，等 getWindowInfo 返回后再精确修正
  if (window.xhs) { try { document.documentElement.classList.add('xhs'); } catch (e) {} }

  /* ───────── 基础工具 ───────── */
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hashStr(s) {
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  var clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  var lerp = function (a, b, t) { return a + (b - a) * t; };
  var easeOutBack = function (t) { var c = 1.70158; t -= 1; return 1 + (c + 1) * t * t * t + c * t * t; };
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function dateText(d) { return d.getFullYear() + '.' + pad2(d.getMonth() + 1) + '.' + pad2(d.getDate()); }

  /* ───────── 几何 ───────── */
  function polyArea(p) {
    var a = 0;
    for (var i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j].x * p[i].y - p[i].x * p[j].y;
    return a / 2;
  }
  function polyCentroid(p) {
    var a = 0, cx = 0, cy = 0;
    for (var i = 0, j = p.length - 1; i < p.length; j = i++) {
      var f = p[j].x * p[i].y - p[i].x * p[j].y;
      a += f; cx += (p[j].x + p[i].x) * f; cy += (p[j].y + p[i].y) * f;
    }
    a *= 0.5;
    if (Math.abs(a) < 1e-9) return { x: p[0].x, y: p[0].y };
    return { x: cx / (6 * a), y: cy / (6 * a) };
  }
  function polyBBox(p) {
    var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (var i = 0; i < p.length; i++) {
      var v = p[i];
      if (v.x < x0) x0 = v.x; if (v.x > x1) x1 = v.x;
      if (v.y < y0) y0 = v.y; if (v.y > y1) y1 = v.y;
    }
    return { x0: x0, y0: y0, x1: x1, y1: y1, w: x1 - x0, h: y1 - y0 };
  }
  var MIN_PIECE = 18; // 局部单位²，太碎的不算切开
  /**
   * 用直线（过 P，方向 d）切简单多边形（支持凹多边形，如心形 / 鲷鱼烧）。
   * 返回切出的多边形数组（≥2 块），没切开或切出碎渣返回 null。
   * 做法：插入交点 → 交点沿直线排序两两配对成内部弦 → 沿边界走，遇交点跳到配对点。
   */
  function splitPoly(p, P, d) {
    var n = p.length, pts = [], i;
    function side(v) { var s0 = d.x * (v.y - P.y) - d.y * (v.x - P.x); return Math.abs(s0) < 1e-7 ? 1e-7 : s0; }
    for (i = 0; i < n; i++) {
      var a = p[i], b = p[(i + 1) % n], sa = side(a), sb = side(b);
      pts.push({ x: a.x, y: a.y, X: false });
      if ((sa > 0) !== (sb > 0)) {
        var t = sa / (sa - sb), q = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, X: true };
        q.t = (q.x - P.x) * d.x + (q.y - P.y) * d.y;
        pts.push(q);
      }
    }
    var xs = [];
    for (i = 0; i < pts.length; i++) if (pts[i].X) { pts[i].idx = i; xs.push(pts[i]); }
    if (xs.length < 2 || xs.length % 2) return null;
    xs.sort(function (u, v) { return u.t - v.t; });
    for (i = 0; i < xs.length; i += 2) { xs[i].mate = xs[i + 1].idx; xs[i + 1].mate = xs[i].idx; }
    var m = pts.length, seen = [], out = [];
    for (i = 0; i < m; i++) {
      if (pts[i].X || seen[i]) continue;
      var poly = [], j = i, guard = 0;
      do {
        var q2 = pts[j]; poly.push({ x: q2.x, y: q2.y });
        if (q2.X) { var k = q2.mate; poly.push({ x: pts[k].x, y: pts[k].y }); j = (k + 1) % m; }
        else { seen[j] = true; j = (j + 1) % m; }
      } while (j !== i && guard++ < m * 2);
      if (poly.length >= 3) out.push(poly);
    }
    if (out.length < 2) return null;
    return out;
  }
  /* 多块多边形（甜甜圈切开后一块可能由缝两侧的几片组成） */
  function polysArea(ps) { var a = 0; for (var i = 0; i < ps.length; i++) a += Math.abs(polyArea(ps[i])); return a; }
  function polysCentroid(ps) {
    var A = 0, x = 0, y = 0;
    for (var i = 0; i < ps.length; i++) { var a = Math.abs(polyArea(ps[i])), c = polyCentroid(ps[i]); A += a; x += c.x * a; y += c.y * a; }
    return A ? { x: x / A, y: y / A } : polyCentroid(ps[0]);
  }
  function polysBBox(ps) {
    var b = polyBBox(ps[0]);
    for (var i = 1; i < ps.length; i++) { var q = polyBBox(ps[i]); b = { x0: Math.min(b.x0, q.x0), y0: Math.min(b.y0, q.y0), x1: Math.max(b.x1, q.x1), y1: Math.max(b.y1, q.y1) }; }
    b.w = b.x1 - b.x0; b.h = b.y1 - b.y0; return b;
  }
  function pointInPolys(pt, ps) { for (var i = 0; i < ps.length; i++) if (pointInPoly(pt, ps[i])) return true; return false; }
  /** 边是否落在甜甜圈的缝上（side: +1 / -1 / 0 任一侧） */
  function slitEdge(a, b, side, fd) {
    fd = fd || food;
    if (!fd || !fd.slit) return false;
    var y = DONUT_W / 2, sl = fd.slit;
    function on(v, sy) { return Math.abs(v.y - sy * y) < 1e-6 && v.x > sl[0] - 0.01 && v.x < sl[1] + 0.01; }
    if (side) return on(a, side) && on(b, side);
    return (on(a, 1) && on(b, 1)) || (on(a, -1) && on(b, -1));
  }
  function slitSpans(poly, side) {
    var out = [];
    for (var i = 0; i < poly.length; i++) { var a = poly[i], b = poly[(i + 1) % poly.length]; if (slitEdge(a, b, side)) out.push([Math.min(a.x, b.x), Math.max(a.x, b.x)]); }
    return out;
  }
  function slitTouch(p, q) {
    var s1 = [slitSpans(p, 1), slitSpans(p, -1)], s2 = [slitSpans(q, -1), slitSpans(q, 1)];
    for (var k = 0; k < 2; k++) for (var i = 0; i < s1[k].length; i++) for (var j = 0; j < s2[k].length; j++) {
      if (Math.min(s1[k][i][1], s2[k][j][1]) - Math.max(s1[k][i][0], s2[k][j][0]) > 1e-3) return true;
    }
    return false;
  }
  /** 切一块（多片）：每片各自切，再按「是否隔着缝相连」重新分组。没切开 / 有碎渣返回 null */
  function splitPiece(polys, P, d) {
    var all = [], did = false;
    for (var i = 0; i < polys.length; i++) {
      var sp = splitPoly(polys[i], P, d);
      if (sp) { did = true; all = all.concat(sp); } else all.push(polys[i]);
    }
    if (!did) return null;
    var par = all.map(function (_, k) { return k; });
    function f(k) { while (par[k] !== k) k = par[k] = par[par[k]]; return k; }
    if (food.slit) for (var a = 0; a < all.length; a++) for (var b = a + 1; b < all.length; b++) if (slitTouch(all[a], all[b])) par[f(a)] = f(b);
    var groups = {};
    for (var g = 0; g < all.length; g++) { var r = f(g); (groups[r] = groups[r] || []).push(all[g]); }
    var out = Object.keys(groups).map(function (k) { return groups[k]; });
    if (out.length < 2) return null;
    for (var m = 0; m < out.length; m++) if (polysArea(out[m]) < MIN_PIECE) return null;
    return out;
  }
  /** 直线与多边形边界的交点参数范围（用于碎屑落点） */
  function lineSpan(p, P, d) {
    var lo = 1e9, hi = -1e9, nx = -d.y, ny = d.x;
    for (var i = 0; i < p.length; i++) {
      var a = p[i], b = p[(i + 1) % p.length];
      var sa = (a.x - P.x) * nx + (a.y - P.y) * ny, sb = (b.x - P.x) * nx + (b.y - P.y) * ny;
      if ((sa > 0) !== (sb > 0)) {
        var t = sa / (sa - sb), x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t;
        var u = (x - P.x) * d.x + (y - P.y) * d.y;
        if (u < lo) lo = u; if (u > hi) hi = u;
      }
    }
    return lo < hi ? [{ x: P.x + d.x * lo, y: P.y + d.y * lo }, { x: P.x + d.x * hi, y: P.y + d.y * hi }] : null;
  }
  function edgeDist(pt, p) {
    var best = 1e9;
    for (var i = 0; i < p.length; i++) {
      var a = p[i], b = p[(i + 1) % p.length], vx = b.x - a.x, vy = b.y - a.y;
      var t = clamp(((pt.x - a.x) * vx + (pt.y - a.y) * vy) / (vx * vx + vy * vy || 1), 0, 1);
      var dx = a.x + vx * t - pt.x, dy = a.y + vy * t - pt.y, dd = Math.sqrt(dx * dx + dy * dy);
      if (dd < best) best = dd;
    }
    return best;
  }
  function pointInPoly(pt, p) {
    var c = false;
    for (var i = 0, j = p.length - 1; i < p.length; j = i++) {
      var a = p[i], b = p[j];
      if ((a.y > pt.y) !== (b.y > pt.y) && pt.x < (b.x - a.x) * (pt.y - a.y) / (b.y - a.y) + a.x) c = !c;
    }
    return c;
  }
  function circlePoly(r, n) {
    var out = [];
    for (var i = 0; i < n; i++) {
      var a = -Math.PI / 2 + i / n * Math.PI * 2;
      out.push({ x: Math.cos(a) * r, y: Math.sin(a) * r });
    }
    return out;
  }
  function chaikin(p, iters) {
    for (var k = 0; k < iters; k++) {
      var o = [];
      for (var i = 0; i < p.length; i++) {
        var a = p[i], b = p[(i + 1) % p.length];
        o.push({ x: a.x * 0.75 + b.x * 0.25, y: a.y * 0.75 + b.y * 0.25 }, { x: a.x * 0.25 + b.x * 0.75, y: a.y * 0.25 + b.y * 0.75 });
      }
      p = o;
    }
    return p;
  }
  function centerPoly(p) {
    var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    p.forEach(function (v) { x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); });
    var cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    return p.map(function (v) { return { x: v.x - cx, y: v.y - cy }; });
  }
  function starPoly() {
    var pts = [];
    for (var i = 0; i < 10; i++) { var a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 46 : 104; pts.push({ x: Math.cos(a) * r, y: Math.sin(a) * r }); }
    return centerPoly(chaikin(pts, 3));
  }
  function cloudPoly() {
    var pts = [];
    for (var i = 0; i < 180; i++) {
      var a = i / 180 * Math.PI * 2, r = 74 + 16 * Math.abs(Math.sin(a * 3.5 + 0.4));
      pts.push({ x: Math.cos(a) * r * 1.2, y: Math.sin(a) * r * 0.86 });
    }
    return centerPoly(pts);
  }
  function dinoPoly() {
    // 可爱剑龙饼干，头朝右
    var raw = [[-98, 18], [-74, 0], [-56, -14], [-50, -40], [-38, -22], [-26, -34], [-14, -60], [-4, -36], [8, -40], [20, -62], [28, -38], [40, -36],
      [50, -50], [54, -70], [66, -82], [84, -80], [96, -68], [94, -54], [80, -50], [66, -44], [62, -22], [60, 4], [56, 22], [58, 50], [42, 52], [38, 28],
      [10, 32], [-8, 32], [-6, 56], [-24, 58], [-28, 30], [-46, 26], [-70, 24]];
    return centerPoly(chaikin(raw.map(function (q) { return { x: q[0], y: q[1] }; }), 2));
  }
  var DONUT_W = 0.05; // 甜甜圈：极窄的「钥匙孔」缝把外圈和内孔连成一个简单多边形
  function donutPoly() {
    var R1 = 98, R0 = 36, out = [], n = 120, a0 = Math.asin(DONUT_W / 2 / R1), b0 = Math.asin(DONUT_W / 2 / R0), i;
    for (i = 0; i <= n; i++) { var a = a0 + (Math.PI * 2 - 2 * a0) * i / n; out.push({ x: Math.cos(a) * R1, y: Math.sin(a) * R1 }); }
    for (i = 0; i <= 48; i++) { var b = Math.PI * 2 - b0 - (Math.PI * 2 - 2 * b0) * i / 48; out.push({ x: Math.cos(b) * R0, y: Math.sin(b) * R0 }); }
    return out;
  }
  function roundRectPoly(w, h, r, seg) {
    var out = [], cs = [[w / 2 - r, h / 2 - r, 0], [-w / 2 + r, h / 2 - r, 0.5], [-w / 2 + r, -h / 2 + r, 1], [w / 2 - r, -h / 2 + r, 1.5]];
    for (var k = 0; k < 4; k++) for (var i = 0; i <= seg; i++) {
      var a = (cs[k][2] + i / seg * 0.5) * Math.PI;
      out.push({ x: cs[k][0] + Math.cos(a) * r, y: cs[k][1] + Math.sin(a) * r });
    }
    return out;
  }
  function heartPoly(n) {
    var out = [];
    for (var i = 0; i < n; i++) {
      var t = i / n * Math.PI * 2;
      var x = 16 * Math.pow(Math.sin(t), 3), y = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
      out.push({ x: x * 6, y: (y - 2.5) * 6 });
    }
    return out.reverse();
  }
  function fishPoly() {
    // 鲷鱼烧：头朝左的椭圆鱼身 + 右侧分叉鱼尾（凹形）
    var out = [], i, cx = -18, rx = 78, ry = 60;
    for (i = 0; i <= 40; i++) {
      var a = (30 + i / 40 * 300) * Math.PI / 180;
      out.push({ x: cx + Math.cos(a) * rx, y: Math.sin(a) * ry * (1 - 0.12 * Math.cos(a)) });
    }
    out.push({ x: 66, y: -14 }, { x: 88, y: -40 }, { x: 102, y: -50 }, { x: 98, y: -18 }, { x: 90, y: 0 }, { x: 98, y: 18 }, { x: 102, y: 50 }, { x: 88, y: 40 }, { x: 66, y: 14 });
    return out.reverse();
  }
  function P2(arr) { return arr.map(function (q) { return { x: q[0], y: q[1] }; }); }
  function eggPoly() {
    // 煎蛋：不规则起伏的蛋白边
    var out = [];
    for (var i = 0; i < 160; i++) {
      var a = i / 160 * Math.PI * 2, r = 84 + 9 * Math.sin(2 * a + 0.5) + 6 * Math.sin(3 * a + 1.9) + 3.5 * Math.sin(5 * a + 0.7) + 1.6 * Math.sin(9 * a + 2.1);
      out.push({ x: Math.cos(a) * r * 1.12, y: Math.sin(a) * r * 0.95 });
    }
    return centerPoly(out);
  }
  function bananaYC(x) { return 30 - 0.0068 * x * x; }
  function bananaPoly() {
    // 巧克力香蕉：两头上翘的月牙（凹边）+ 左端果柄
    var top = [], bot = [], n = 40, i;
    for (i = 0; i <= n; i++) {
      var x = -100 + 200 * i / n, w = 31 * Math.sqrt(Math.max(0, 1 - Math.pow(x / 104, 2))) + 5, yc = bananaYC(x);
      top.push({ x: x, y: yc - w }); bot.push({ x: x, y: yc + w * 0.92 });
    }
    var y0 = bananaYC(-100);
    var stem = P2([[-108, y0 + 4], [-118, y0 + 1], [-119, y0 - 7], [-108, y0 - 6]]);
    return centerPoly(chaikin(top.concat(bot.reverse(), stem), 1));
  }
  function croissantPoly() {
    // 牛角包：弯月形，外缘 5 节鼓包
    var R = 92, cy = 58, span = 1.55, n = 70, outer = [], inner = [], i;
    for (i = 0; i <= n; i++) {
      var u = -1 + 2 * i / n, ph = -Math.PI / 2 + u * span, nx = Math.cos(ph), ny = Math.sin(ph);
      var w = 6 + 34 * Math.pow(Math.cos(u * Math.PI / 2), 0.8), bump = 1 + 0.13 * Math.abs(Math.cos(u * 2.5 * Math.PI));
      var px = R * nx, py = cy + R * ny;
      outer.push({ x: px + nx * w * bump, y: py + ny * w * bump });
      inner.push({ x: px - nx * w * 0.62, y: py - ny * w * 0.62 });
    }
    var raw = chaikin(outer.concat(inner.reverse()), 1), bb = polyBBox(raw);
    CROI_C.x = -(bb.x0 + bb.x1) / 2; CROI_C.y = cy - (bb.y0 + bb.y1) / 2;
    return centerPoly(raw);
  }
  var CROI_C = { x: 0, y: 0 }; // 居中后的弯月圆心
  function gingerPoly() {
    // 姜饼饼干：圆饼 + 花边齿，避免人形轮廓
    var pts = [], d2r = Math.PI / 180;
    for (var a = 0; a < 360; a += 10) {
      var wave = (a % 30 < 15) ? 1.08 : 0.92;
      var r = 92 * wave;
      pts.push({ x: Math.cos(a * d2r) * r, y: Math.sin(a * d2r) * r });
    }
    return centerPoly(chaikin(pts, 1));
  }
  function maplePoly() {
    // 枫叶饼干：5 个带锯齿的叶尖 + 叶柄
    var lobes = [[-90, 100], [-26, 94], [34, 70], [146, 70], [206, 94]], notch = [-58, 4, 90, 176, 238];
    var prof = [[-0.85, 0.62], [-0.62, 0.74], [-0.5, 0.66], [-0.28, 0.86], [-0.16, 0.8], [0, 1], [0.16, 0.8], [0.28, 0.86], [0.5, 0.66], [0.62, 0.74], [0.85, 0.62]];
    var pts = [], d2r = Math.PI / 180;
    function pol(deg, r) { pts.push({ x: Math.cos(deg * d2r) * r, y: Math.sin(deg * d2r) * r }); }
    for (var k = 0; k < 5; k++) {
      var A = lobes[k][0], L = lobes[k][1], h = 28;
      pol(notch[(k + 4) % 5] + (k === 0 ? -360 : 0), 46);
      for (var j = 0; j < prof.length; j++) pol(A + prof[j][0] * h, L * prof[j][1]);
      if (k === 2) pts.push.apply(pts, P2([[8, 44], [6, 74], [0, 78], [-6, 74], [-8, 44]]));
    }
    return centerPoly(chaikin(pts, 1));
  }
  function catPoly() {
    // 小猫头饼干：椭圆脸 + 两只尖耳朵
    var pts = [], rx = 96, ry = 74, cy = 14;
    for (var d = -180; d < 180; d += 5) {
      if (d > -162 && d < -112) { if (d === -160) pts.push({ x: -74, y: -94 }); continue; }
      if (d > -68 && d < -18) { if (d === -65) pts.push({ x: 74, y: -94 }); continue; }
      var r = d * Math.PI / 180; pts.push({ x: Math.cos(r) * rx, y: cy + Math.sin(r) * ry });
    }
    return centerPoly(chaikin(pts, 2));
  }
  function pathPoly(c, p, dx, dy) {
    c.beginPath();
    c.moveTo(p[0].x + dx, p[0].y + dy);
    for (var i = 1; i < p.length; i++) c.lineTo(p[i].x + dx, p[i].y + dy);
    c.closePath();
  }

  /* ───────── 配料绘制（局部坐标，食物半径 100） ───────── */
  function blob(c, x, y, r) { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); }
  function gloss(c, x, y, rx, ry, a) {
    c.save(); c.globalAlpha = a; c.fillStyle = '#fff';
    c.beginPath(); c.ellipse(x, y, rx, ry, -0.6, 0, Math.PI * 2); c.fill(); c.restore();
  }
  var TOPPING_DRAW = {
    strawberry: function (c, t) {
      var r = t.r;
      c.save(); c.translate(t.x, t.y); c.rotate(t.rot);
      c.fillStyle = 'rgba(120,30,40,.18)';
      c.beginPath(); c.ellipse(1.5, r * 0.45, r * 0.95, r * 0.7, 0, 0, Math.PI * 2); c.fill();
      c.beginPath();
      c.moveTo(0, r * 1.05);
      c.bezierCurveTo(-r * 1.15, r * 0.25, -r * 0.95, -r * 0.95, 0, -r * 0.78);
      c.bezierCurveTo(r * 0.95, -r * 0.95, r * 1.15, r * 0.25, 0, r * 1.05);
      var g = c.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r * 1.2);
      g.addColorStop(0, '#ff8b97'); g.addColorStop(0.45, '#f0344d'); g.addColorStop(1, '#b3122c');
      c.fillStyle = g; c.fill();
      c.lineWidth = 0.9; c.strokeStyle = 'rgba(110,10,30,.55)'; c.stroke();
      c.fillStyle = '#ffe9a0';
      var seeds = [[-0.4, -0.2], [0.35, -0.25], [0, 0.05], [-0.45, 0.3], [0.45, 0.3], [-0.1, 0.55], [0.18, 0.62], [0.05, -0.42]];
      for (var i = 0; i < seeds.length; i++) {
        c.beginPath(); c.ellipse(seeds[i][0] * r, seeds[i][1] * r, r * 0.07, r * 0.11, seeds[i][0], 0, Math.PI * 2); c.fill();
      }
      c.fillStyle = '#39b25a'; c.strokeStyle = '#1f7a3a'; c.lineWidth = 0.7;
      for (var k = 0; k < 5; k++) {
        var a = -Math.PI / 2 + (k - 2) * 0.55;
        c.beginPath();
        c.moveTo(0, -r * 0.75);
        c.quadraticCurveTo(Math.cos(a - 0.35) * r * 0.55, -r * 0.75 + Math.sin(a - 0.35) * r * 0.55 + r * 0.25, Math.cos(a) * r * 0.62, -r * 0.75 + Math.sin(a) * r * 0.45 + r * 0.25);
        c.quadraticCurveTo(Math.cos(a + 0.35) * r * 0.4, -r * 0.75 + Math.sin(a + 0.35) * r * 0.3 + r * 0.2, 0, -r * 0.75);
        c.fill(); c.stroke();
      }
      gloss(c, -r * 0.42, -r * 0.18, r * 0.2, r * 0.38, 0.55);
      c.restore();
    },
    swirl: function (c, t) {
      var r = t.r;
      c.save(); c.translate(t.x, t.y); c.rotate(t.rot);
      c.fillStyle = 'rgba(150,80,90,.16)'; blob(c, 1.2, r * 0.35, r * 1.02); c.fill();
      var g = c.createRadialGradient(-r * 0.3, -r * 0.3, 0, 0, 0, r);
      g.addColorStop(0, '#ffffff'); g.addColorStop(0.7, '#fff3ea'); g.addColorStop(1, '#f2d9cf');
      c.fillStyle = g; blob(c, 0, 0, r); c.fill();
      c.strokeStyle = 'rgba(200,150,140,.65)'; c.lineWidth = r * 0.12; c.lineCap = 'round';
      c.beginPath();
      for (var a = 0; a < Math.PI * 4.2; a += 0.2) {
        var rr = r * 0.85 * (1 - a / (Math.PI * 4.6));
        var x = Math.cos(a) * rr, y = Math.sin(a) * rr;
        if (a === 0) c.moveTo(x, y); else c.lineTo(x, y);
      }
      c.stroke();
      gloss(c, -r * 0.35, -r * 0.4, r * 0.25, r * 0.16, 0.8);
      c.restore();
    },
    blueberry: function (c, t) {
      var r = t.r;
      c.save(); c.translate(t.x, t.y);
      c.fillStyle = 'rgba(40,30,80,.2)'; blob(c, 0.8, r * 0.4, r); c.fill();
      var g = c.createRadialGradient(-r * 0.35, -r * 0.35, 0, 0, 0, r);
      g.addColorStop(0, '#8d9df0'); g.addColorStop(0.5, '#3f4fa8'); g.addColorStop(1, '#232b6b');
      c.fillStyle = g; blob(c, 0, 0, r); c.fill();
      c.strokeStyle = '#1a1f4d'; c.lineWidth = r * 0.16;
      c.beginPath();
      for (var k = 0; k < 5; k++) { var a = k / 5 * Math.PI * 2 + t.rot; c.moveTo(0, 0); c.lineTo(Math.cos(a) * r * 0.32, Math.sin(a) * r * 0.32); }
      c.stroke();
      gloss(c, -r * 0.38, -r * 0.4, r * 0.25, r * 0.15, 0.6);
      c.restore();
    },
    pepperoni: function (c, t) {
      var r = t.r;
      c.save(); c.translate(t.x, t.y);
      c.fillStyle = 'rgba(90,20,10,.22)'; blob(c, 1, r * 0.25, r * 1.02); c.fill();
      var g = c.createRadialGradient(-r * 0.3, -r * 0.3, 0, 0, 0, r);
      g.addColorStop(0, '#e9573f'); g.addColorStop(0.8, '#bf2f22'); g.addColorStop(1, '#8e1c14');
      c.fillStyle = g; blob(c, 0, 0, r); c.fill();
      var rng = mulberry32(Math.floor(t.rot * 1000));
      c.fillStyle = 'rgba(255,190,150,.45)';
      for (var i = 0; i < 6; i++) { blob(c, (rng() - 0.5) * r * 1.2, (rng() - 0.5) * r * 1.2, r * (0.07 + rng() * 0.08)); c.fill(); }
      c.strokeStyle = 'rgba(120,20,10,.6)'; c.lineWidth = 0.8; blob(c, 0, 0, r * 0.97); c.stroke();
      gloss(c, -r * 0.4, -r * 0.42, r * 0.28, r * 0.14, 0.4);
      c.restore();
    },
    olive: function (c, t) {
      var r = t.r;
      c.save(); c.translate(t.x, t.y);
      c.strokeStyle = '#2b2a2a'; c.lineWidth = r * 0.55; blob(c, 0, 0, r * 0.68); c.stroke();
      c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = r * 0.12; c.beginPath(); c.arc(0, 0, r * 0.75, 3.6, 4.6); c.stroke();
      c.restore();
    },
    basil: function (c, t) {
      var r = t.r;
      c.save(); c.translate(t.x, t.y); c.rotate(t.rot);
      c.beginPath(); c.moveTo(-r, 0); c.quadraticCurveTo(0, -r * 0.85, r, 0); c.quadraticCurveTo(0, r * 0.85, -r, 0);
      var g = c.createLinearGradient(0, -r, 0, r); g.addColorStop(0, '#5fcf6a'); g.addColorStop(1, '#23873a');
      c.fillStyle = g; c.fill();
      c.strokeStyle = 'rgba(220,255,220,.6)'; c.lineWidth = 0.7; c.beginPath(); c.moveTo(-r * 0.85, 0); c.lineTo(r * 0.8, 0); c.stroke();
      c.restore();
    },
    seed: function (c, t) {
      var r = t.r;
      c.save(); c.translate(t.x, t.y); c.rotate(t.rot);
      c.beginPath(); c.moveTo(0, -r); c.bezierCurveTo(r * 0.8, -r * 0.3, r * 0.6, r, 0, r); c.bezierCurveTo(-r * 0.6, r, -r * 0.8, -r * 0.3, 0, -r);
      c.fillStyle = '#2a1d1a'; c.fill();
      gloss(c, -r * 0.15, -r * 0.2, r * 0.14, r * 0.35, 0.5);
      c.restore();
    },
    coffee: function (c, t) {
      var r = t.r;
      c.save(); c.translate(t.x, t.y); c.rotate(t.rot);
      c.fillStyle = 'rgba(40,20,10,.25)'; c.beginPath(); c.ellipse(0.8, 1.6, r * 0.75, r, 0, 0, 6.283); c.fill();
      var g = c.createRadialGradient(-r * 0.3, -r * 0.3, 0, 0, 0, r);
      g.addColorStop(0, '#9a5a32'); g.addColorStop(1, '#3d1f10');
      c.fillStyle = g; c.beginPath(); c.ellipse(0, 0, r * 0.72, r, 0, 0, 6.283); c.fill();
      c.strokeStyle = '#25120a'; c.lineWidth = r * 0.16; c.beginPath(); c.moveTo(0, -r * 0.8); c.quadraticCurveTo(r * 0.25, 0, 0, r * 0.8); c.stroke();
      gloss(c, -r * 0.3, -r * 0.4, r * 0.14, r * 0.26, 0.45);
      c.restore();
    },
    curl: function (c, t) {
      var r = t.r;
      c.save(); c.translate(t.x, t.y); c.rotate(t.rot);
      c.fillStyle = 'rgba(40,20,10,.2)'; c.fillRect(-r + 1, -r * 0.3 + 1.5, r * 2, r * 0.7);
      var g = c.createLinearGradient(0, -r * 0.35, 0, r * 0.35); g.addColorStop(0, '#8a5434'); g.addColorStop(0.5, '#4a2615'); g.addColorStop(1, '#2e160b');
      c.fillStyle = g; roundRect(c, -r, -r * 0.33, r * 2, r * 0.66, r * 0.3); c.fill();
      c.strokeStyle = 'rgba(255,220,190,.35)'; c.lineWidth = 0.7; c.beginPath(); c.moveTo(-r * 0.8, -r * 0.12); c.lineTo(r * 0.8, -r * 0.12); c.stroke();
      c.restore();
    },
    raspberry: function (c, t) {
      var r = t.r;
      c.save(); c.translate(t.x, t.y);
      c.fillStyle = 'rgba(90,10,30,.22)'; blob(c, 1, r * 0.35, r); c.fill();
      for (var i = 0; i < 9; i++) {
        var a = i / 9 * 6.283 + t.rot, rr = i === 8 ? 0 : r * 0.55;
        var x = i === 8 ? 0 : Math.cos(a) * rr, y = i === 8 ? 0 : Math.sin(a) * rr;
        var g = c.createRadialGradient(x - r * 0.12, y - r * 0.12, 0, x, y, r * 0.42);
        g.addColorStop(0, '#ff8aa6'); g.addColorStop(1, '#c4194a');
        c.fillStyle = g; blob(c, x, y, r * 0.42); c.fill();
      }
      gloss(c, -r * 0.3, -r * 0.35, r * 0.18, r * 0.1, 0.6);
      c.restore();
    },
    sesame: function (c, t) {
      var r = t.r;
      c.save(); c.translate(t.x, t.y); c.rotate(t.rot);
      c.fillStyle = 'rgba(90,50,10,.25)'; c.beginPath(); c.ellipse(0.5, 0.8, r * 0.55, r, 0, 0, 6.283); c.fill();
      c.fillStyle = '#fff3d6'; c.beginPath(); c.ellipse(0, 0, r * 0.5, r, 0, 0, 6.283); c.fill();
      c.strokeStyle = 'rgba(150,100,40,.5)'; c.lineWidth = 0.5; c.stroke();
      c.restore();
    },
    chive: function (c, t) {
      var r = t.r;
      c.save(); c.translate(t.x, t.y); c.rotate(t.rot);
      c.fillStyle = 'rgba(40,80,20,.2)'; c.beginPath(); c.ellipse(0.6, 1, r * 1.1, r * 0.55, 0, 0, 6.283); c.fill();
      c.fillStyle = '#4fae4a'; c.beginPath(); c.ellipse(0, 0, r, r * 0.5, 0, 0, 6.283); c.fill();
      c.fillStyle = '#9be08a'; c.beginPath(); c.ellipse(0, -r * 0.1, r * 0.55, r * 0.22, 0, 0, 6.283); c.fill();
      c.fillStyle = '#2b2b2b'; blob(c, r * 1.6, r * 0.9, 0.9); c.fill();
      c.restore();
    },
    almond: function (c, t) {
      var r = t.r;
      c.save(); c.translate(t.x, t.y); c.rotate(t.rot);
      c.fillStyle = 'rgba(110,60,20,.22)'; c.beginPath(); c.ellipse(0.8, 1.2, r * 0.62, r, 0, 0, 6.283); c.fill();
      c.beginPath(); c.moveTo(0, -r); c.quadraticCurveTo(r * 0.75, 0, 0, r); c.quadraticCurveTo(-r * 0.75, 0, 0, -r);
      c.fillStyle = '#fbe8c4'; c.fill(); c.lineWidth = 1.1; c.strokeStyle = '#b8783a'; c.stroke();
      c.strokeStyle = 'rgba(184,120,58,.45)'; c.lineWidth = 0.6; c.beginPath(); c.moveTo(0, -r * 0.6); c.lineTo(0, r * 0.6); c.stroke();
      c.restore();
    },
    pecan: function (c, t) {
      var r = t.r;
      c.save(); c.translate(t.x, t.y); c.rotate(t.rot);
      c.fillStyle = 'rgba(60,25,5,.25)'; c.beginPath(); c.ellipse(0.8, 1.2, r * 0.75, r * 1.05, 0, 0, 6.283); c.fill();
      var g = c.createRadialGradient(-r * 0.3, -r * 0.3, 0, 0, 0, r * 1.1); g.addColorStop(0, '#c07a3e'); g.addColorStop(1, '#6e3712');
      c.fillStyle = g; c.beginPath(); c.ellipse(0, 0, r * 0.7, r, 0, 0, 6.283); c.fill();
      c.strokeStyle = 'rgba(50,20,0,.55)'; c.lineWidth = 0.8;
      c.beginPath(); c.moveTo(0, -r * 0.9); c.lineTo(0, r * 0.9); c.stroke();
      for (var i = -2; i <= 2; i++) { c.beginPath(); c.moveTo(-r * 0.6, i * r * 0.32); c.quadraticCurveTo(-r * 0.2, i * r * 0.32 - 2, 0, i * r * 0.32); c.moveTo(r * 0.6, i * r * 0.32); c.quadraticCurveTo(r * 0.2, i * r * 0.32 - 2, 0, i * r * 0.32); c.stroke(); }
      gloss(c, -r * 0.25, -r * 0.4, r * 0.15, r * 0.25, 0.35);
      c.restore();
    },
    chip: function (c, t) {
      var r = t.r;
      c.save(); c.translate(t.x, t.y); c.rotate(t.rot);
      c.fillStyle = 'rgba(40,20,10,.22)'; blob(c, 0.8, r * 0.5, r * 0.9); c.fill();
      c.beginPath(); c.moveTo(0, -r); c.quadraticCurveTo(r * 0.9, r * 0.2, r * 0.7, r * 0.6); c.quadraticCurveTo(0, r, -r * 0.7, r * 0.6); c.quadraticCurveTo(-r * 0.9, r * 0.2, 0, -r);
      var g = c.createRadialGradient(-r * 0.3, -r * 0.2, 0, 0, 0, r); g.addColorStop(0, '#7a4a30'); g.addColorStop(1, '#2c160b');
      c.fillStyle = g; c.fill();
      gloss(c, -r * 0.25, -r * 0.1, r * 0.12, r * 0.22, 0.45);
      c.restore();
    },
    mm: function (c, t) {
      var r = t.r, cols = ['#ff6f8f', '#ffd95e', '#7fd6b9', '#7fb4ff', '#c9a7ff', '#ff9f6e'];
      var col = cols[Math.floor(t.rot * 10) % cols.length];
      c.save(); c.translate(t.x, t.y);
      c.fillStyle = 'rgba(60,30,30,.2)'; c.beginPath(); c.ellipse(0.8, r * 0.4, r, r * 0.8, 0, 0, 6.283); c.fill();
      c.fillStyle = col; c.beginPath(); c.ellipse(0, 0, r, r * 0.86, t.rot, 0, 6.283); c.fill();
      c.strokeStyle = 'rgba(80,40,30,.35)'; c.lineWidth = 0.7; c.stroke();
      gloss(c, -r * 0.35, -r * 0.35, r * 0.3, r * 0.16, 0.7);
      c.restore();
    },
    sugarstar: function (c, t) {
      var r = t.r;
      c.save(); c.translate(t.x, t.y); c.rotate(t.rot);
      c.beginPath();
      for (var i = 0; i < 10; i++) { var a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
      c.closePath();
      c.fillStyle = 'rgba(150,90,60,.2)'; c.save(); c.translate(0.6, 1.2); c.fill(); c.restore();
      c.fillStyle = Math.floor(t.rot * 7) % 2 ? '#ffd95e' : '#ffb3c4'; c.fill();
      c.strokeStyle = 'rgba(120,70,40,.45)'; c.lineWidth = 0.6; c.stroke();
      c.restore();
    },
    flower: function (c, t) {
      var r = t.r;
      c.save(); c.translate(t.x, t.y); c.rotate(t.rot);
      c.fillStyle = 'rgba(120,60,10,.25)';
      blob(c, 0.6, 0.8, r * 0.9); c.fill();
      for (var k = 0; k < 4; k++) {
        c.rotate(Math.PI / 2);
        c.fillStyle = k % 2 ? '#ffb43a' : '#ffc95a';
        c.beginPath(); c.ellipse(0, -r * 0.5, r * 0.36, r * 0.55, 0, 0, Math.PI * 2); c.fill();
      }
      c.fillStyle = '#e07a10'; blob(c, 0, 0, r * 0.22); c.fill();
      c.restore();
    }
  };

  /* ───────── 食物 ───────── */
  var FOODS = {
    cake: {
      id: 'cake', sound: 'soft',  name: '草莓奶油蛋糕', short: '蛋糕', grams: 1200, th: 15, topName: '草莓配料', tape: 'washi-pink',
      layers: [
        [1.0, '#c98b4f'], [0.86, '#f0c27c'], [0.68, '#fff6ee'], [0.56, '#f3c07a'], [0.38, '#ffeef3'], [0.2, '#ffc6d6']
      ],
      crumbs: ['#fff6ee', '#ffc6d6', '#f0c27c', '#ff8b97'],
      toppings: [
        { k: 'strawberry', n: 6, r: 10, v: 3, maxR: 70 },
        { k: 'swirl', n: 5, r: 8.5, v: 2, maxR: 72 },
        { k: 'blueberry', n: 7, r: 4.2, v: 1, maxR: 76 }
      ],
      drawBase: function (c, rng) {
        var g = c.createRadialGradient(-25, -30, 5, 0, 0, 102);
        g.addColorStop(0, '#fff2f6'); g.addColorStop(0.6, '#ffdbe6'); g.addColorStop(1, '#ffc0d3');
        c.fillStyle = g; blob(c, 0, 0, 100); c.fill();
        // 彩色糖针
        var cols = ['#7fd6b9', '#ffd95e', '#9fc4ff', '#ff9f6e', '#c9a7ff'];
        for (var i = 0; i < 70; i++) {
          var a = rng() * Math.PI * 2, rr = Math.sqrt(rng()) * 80;
          c.save(); c.translate(Math.cos(a) * rr, Math.sin(a) * rr); c.rotate(rng() * 3);
          c.fillStyle = cols[i % cols.length]; c.fillRect(-2, -0.7, 4, 1.4); c.restore();
        }
        // 奶油裱花边
        for (var k = 0; k < 26; k++) {
          var b = k / 26 * Math.PI * 2;
          var x = Math.cos(b) * 91, y = Math.sin(b) * 91;
          c.fillStyle = 'rgba(160,80,90,.18)'; blob(c, x + 0.8, y + 2, 7.5); c.fill();
          var g2 = c.createRadialGradient(x - 2.5, y - 2.5, 0.5, x, y, 8);
          g2.addColorStop(0, '#ffffff'); g2.addColorStop(1, '#ffe2ea');
          c.fillStyle = g2; blob(c, x, y, 7.4); c.fill();
          c.strokeStyle = 'rgba(230,170,185,.7)'; c.lineWidth = 0.9;
          c.beginPath(); c.arc(x, y, 4, b, b + 4); c.stroke();
        }
      }
    },
    pizza: {
      id: 'pizza', sound: 'crusty',  name: '芝士肠片披萨', short: '披萨', grams: 960, th: 9, topName: '肠片配料', tape: 'washi-yellow',
      layers: [[1.0, '#b0702c'], [0.7, '#e2a75a'], [0.4, '#f6d48a']],
      crumbs: ['#ffd66b', '#e2a75a', '#d9472b'],
      toppings: [
        { k: 'pepperoni', n: 8, r: 11, v: 3, maxR: 68 },
        { k: 'basil', n: 4, r: 7, v: 2, maxR: 70 },
        { k: 'olive', n: 7, r: 4.5, v: 1, maxR: 74 }
      ],
      drawBase: function (c, rng) {
        var g = c.createRadialGradient(-20, -25, 10, 0, 0, 100);
        g.addColorStop(0, '#f6c77a'); g.addColorStop(0.85, '#e0a050'); g.addColorStop(1, '#b8732c');
        c.fillStyle = g; blob(c, 0, 0, 100); c.fill();
        c.fillStyle = 'rgba(120,60,20,.25)';
        for (var i = 0; i < 40; i++) { var a = rng() * 6.283; blob(c, Math.cos(a) * (88 + rng() * 9), Math.sin(a) * (88 + rng() * 9), 1 + rng() * 1.6); c.fill(); }
        var s = c.createRadialGradient(0, 0, 40, 0, 0, 86);
        s.addColorStop(0, '#e2552f'); s.addColorStop(1, '#c23d22');
        c.fillStyle = s; blob(c, 0, 0, 85); c.fill();
        for (var j = 0; j < 46; j++) {
          var b = rng() * 6.283, rr = Math.sqrt(rng()) * 76;
          c.fillStyle = j % 3 ? 'rgba(255,220,110,.92)' : 'rgba(255,240,180,.95)';
          c.beginPath(); c.ellipse(Math.cos(b) * rr, Math.sin(b) * rr, 7 + rng() * 9, 5 + rng() * 6, rng() * 3, 0, 6.283); c.fill();
        }
        c.fillStyle = 'rgba(200,110,20,.35)';
        for (var q = 0; q < 30; q++) { var d = rng() * 6.283, r2 = Math.sqrt(rng()) * 78; blob(c, Math.cos(d) * r2, Math.sin(d) * r2, 1.5 + rng() * 2.5); c.fill(); }
      }
    },
    watermelon: {
      id: 'watermelon', sound: 'crunchy',  name: '冰镇大西瓜', short: '西瓜', grams: 2400, th: 13, topName: '西瓜籽', tape: 'washi-mint',
      layers: [[1.0, '#2f8a3f'], [0.82, '#7fcf6f'], [0.68, '#f4f7e2'], [0.55, '#ff6b74'], [0.3, '#ff4d5d']],
      crumbs: ['#ff4d5d', '#ff8b8f', '#2a1d1a'],
      toppings: [{ k: 'seed', n: 18, r: 3.6, v: 1, maxR: 74 }],
      drawBase: function (c, rng) {
        c.fillStyle = '#2f8a3f'; blob(c, 0, 0, 100); c.fill();
        c.strokeStyle = '#1d6a2c'; c.lineWidth = 3;
        for (var i = 0; i < 24; i++) { var a = i / 24 * 6.283; c.beginPath(); c.arc(0, 0, 97, a, a + 0.12); c.stroke(); }
        c.fillStyle = '#9ad97f'; blob(c, 0, 0, 94); c.fill();
        c.fillStyle = '#f6f8e6'; blob(c, 0, 0, 90); c.fill();
        var g = c.createRadialGradient(-15, -20, 10, 0, 0, 87);
        g.addColorStop(0, '#ff8a92'); g.addColorStop(0.7, '#ff4d5d'); g.addColorStop(1, '#f2394f');
        c.fillStyle = g; blob(c, 0, 0, 86.5); c.fill();
        c.fillStyle = 'rgba(255,255,255,.18)';
        for (var j = 0; j < 90; j++) { var b = rng() * 6.283, rr = Math.sqrt(rng()) * 82; blob(c, Math.cos(b) * rr, Math.sin(b) * rr, 0.8 + rng() * 1.6); c.fill(); }
      }
    },
    mooncake: {
      id: 'mooncake', sound: 'dense',  name: '桂花莲蓉月饼', short: '月饼', grams: 480, th: 18, topName: '桂花', tape: 'washi-yellow',
      layers: [[1.0, '#9a5b25'], [0.85, '#d9a15e'], [0.66, '#f0d7a4'], [0.52, '#ffb02e'], [0.4, '#f0d7a4'], [0.2, '#c98436']],
      crumbs: ['#f0d7a4', '#d9a15e', '#ffb02e'],
      toppings: [{ k: 'flower', n: 15, r: 4.6, v: 1, maxR: 76 }],
      drawBase: function (c) {
        var g = c.createRadialGradient(-25, -30, 5, 0, 0, 102);
        g.addColorStop(0, '#f5c27a'); g.addColorStop(0.7, '#d99348'); g.addColorStop(1, '#b06d2c');
        c.fillStyle = g; blob(c, 0, 0, 100); c.fill();
        for (var i = 0; i < 18; i++) {
          var a = i / 18 * 6.283;
          c.fillStyle = 'rgba(255,230,170,.35)'; blob(c, Math.cos(a) * 88, Math.sin(a) * 88, 10); c.fill();
          c.strokeStyle = 'rgba(130,70,20,.4)'; c.lineWidth = 1.2; c.beginPath(); c.arc(Math.cos(a) * 88, Math.sin(a) * 88, 10, a - 1.2, a + 1.2); c.stroke();
        }
        c.strokeStyle = 'rgba(130,70,20,.45)'; c.lineWidth = 2.5; blob(c, 0, 0, 70); c.stroke();
        c.strokeStyle = 'rgba(255,230,170,.5)'; c.lineWidth = 1.5; blob(c, 0, 0, 67); c.stroke();
        for (var k = 0; k < 8; k++) {
          c.save(); c.rotate(k / 8 * 6.283);
          c.strokeStyle = 'rgba(130,70,20,.35)'; c.lineWidth = 2;
          c.beginPath(); c.moveTo(0, -24); c.quadraticCurveTo(14, -44, 0, -60); c.quadraticCurveTo(-14, -44, 0, -24); c.stroke();
          c.restore();
        }
        c.fillStyle = 'rgba(120,60,15,.55)'; c.font = '900 30px "PingFang SC", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillText('圆', 0, 2);
        c.fillStyle = 'rgba(255,235,190,.45)'; c.fillText('圆', -1, 0);
      }
    }
  };
  function fillPoly(c, poly, style) { c.fillStyle = style; pathPoly(c, poly, 0, 0); c.fill(); }
  function clipPoly(c, poly) { pathPoly(c, poly, 0, 0); c.clip(); }
  FOODS.tiramisu = {
    id: 'tiramisu', name: '方块提拉米苏', short: '提拉米苏', grams: 800, th: 20, topName: '咖啡豆', tape: 'washi-yellow', sound: 'creamy', plate: 'round',
    shape: function () { return roundRectPoly(150, 150, 10, 4); },
    layers: [[1.0, '#6e4024'], [0.82, '#a8703f'], [0.66, '#fff3df'], [0.5, '#9a6438'], [0.34, '#fff3df'], [0.16, '#5e3620']],
    crumbs: ['#fff3df', '#6e4024', '#9a6438'],
    toppings: [
      { k: 'coffee', n: 7, r: 5.5, v: 2 },
      { k: 'curl', n: 6, r: 7, v: 1 },
      { k: 'swirl', n: 4, r: 8, v: 2 }
    ],
    drawBase: function (c, rng) {
      var poly = this.poly;
      var g = c.createLinearGradient(-75, -75, 75, 75); g.addColorStop(0, '#9a6640'); g.addColorStop(1, '#6b3f22');
      fillPoly(c, poly, g);
      c.save(); clipPoly(c, poly);
      for (var i = 0; i < 900; i++) {
        c.fillStyle = rng() < 0.5 ? 'rgba(60,30,15,.35)' : 'rgba(190,140,100,.3)';
        c.fillRect(rng() * 160 - 80, rng() * 160 - 80, 1.4, 1.4);
      }
      // 可可粉筛出的小爱心镂空
      c.fillStyle = 'rgba(255,240,220,.18)';
      for (var k = 0; k < 4; k++) { var x = -40 + (k % 2) * 80, y = -40 + Math.floor(k / 2) * 80; c.beginPath(); c.arc(x - 5, y, 6, Math.PI, 0); c.arc(x + 5, y, 6, Math.PI, 0); c.lineTo(x, y + 12); c.closePath(); c.fill(); }
      c.strokeStyle = 'rgba(255,240,220,.35)'; c.lineWidth = 3; pathPoly(c, poly, 0, 0); c.stroke();
      c.restore();
    }
  };
  FOODS.swissroll = {
    id: 'swissroll', name: '长条草莓瑞士卷', short: '瑞士卷', grams: 640, th: 18, topName: '草莓配料', tape: 'washi-pink', sound: 'spongy', plate: 'board',
    shape: function () { return roundRectPoly(196, 74, 30, 6); },
    layers: [[1.0, '#a8672d'], [0.8, '#f2c98a'], [0.6, '#fffaf0'], [0.45, '#f2c98a'], [0.3, '#fffaf0'], [0.14, '#d08c45']],
    crumbs: ['#fffaf0', '#f2c98a', '#ff8b97'],
    toppings: [
      { k: 'strawberry', n: 4, r: 8.5, v: 3 },
      { k: 'swirl', n: 5, r: 7.5, v: 2 },
      { k: 'blueberry', n: 5, r: 3.8, v: 1 }
    ],
    drawBase: function (c, rng) {
      var poly = this.poly;
      var g = c.createLinearGradient(0, -37, 0, 37); g.addColorStop(0, '#f0b468'); g.addColorStop(0.5, '#dc9548'); g.addColorStop(1, '#b8732f');
      fillPoly(c, poly, g);
      c.save(); clipPoly(c, poly);
      c.strokeStyle = 'rgba(140,70,20,.28)'; c.lineWidth = 4;
      for (var x = -110; x < 110; x += 14) { c.beginPath(); c.moveTo(x, -40); c.quadraticCurveTo(x + 6, 0, x, 40); c.stroke(); }
      c.fillStyle = 'rgba(255,255,255,.75)';
      for (var i = 0; i < 160; i++) { blob(c, rng() * 196 - 98, rng() * 74 - 37, 0.5 + rng() * 0.9); c.fill(); }
      c.restore();
    }
  };
  FOODS.heart = {
    id: 'heart', name: '心形巧克力蛋糕', short: '巧克力', grams: 900, th: 16, topName: '树莓配料', tape: 'washi-pink', sound: 'snap', plate: 'round',
    shape: function () { return heartPoly(120); },
    layers: [[1.0, '#2e170d'], [0.8, '#5e321c'], [0.62, '#f3dcc4'], [0.48, '#5e321c'], [0.3, '#3d1f12'], [0.12, '#2a140a']],
    crumbs: ['#3d1f12', '#6b3a24', '#ff8aa6'],
    toppings: [
      { k: 'raspberry', n: 5, r: 7.5, v: 3 },
      { k: 'curl', n: 6, r: 6.5, v: 1 },
      { k: 'swirl', n: 3, r: 7, v: 2 }
    ],
    drawBase: function (c, rng) {
      var poly = this.poly;
      var g = c.createRadialGradient(-30, -40, 5, 0, 0, 120); g.addColorStop(0, '#8a5236'); g.addColorStop(0.55, '#55301c'); g.addColorStop(1, '#341a0e');
      fillPoly(c, poly, g);
      c.save(); clipPoly(c, poly);
      // 白巧克力淋面
      c.strokeStyle = 'rgba(255,244,230,.85)'; c.lineWidth = 2.2; c.lineCap = 'round';
      for (var k = 0; k < 6; k++) {
        c.beginPath(); var y0 = -70 + k * 26;
        for (var x = -100; x <= 100; x += 10) { var y = y0 + (x / 10 % 2 ? 9 : -9) + x * 0.25; if (x === -100) c.moveTo(x, y); else c.lineTo(x, y); }
        c.stroke();
      }
      var cols = ['#ffd95e', '#fff1c2', '#ff9db2'];
      for (var i = 0; i < 40; i++) { c.fillStyle = cols[i % 3]; blob(c, rng() * 180 - 90, rng() * 170 - 85, 1 + rng()); c.fill(); }
      c.strokeStyle = 'rgba(255,200,170,.35)'; c.lineWidth = 3; pathPoly(c, poly, 0, 0); c.stroke();
      c.restore();
    }
  };
  FOODS.taiyaki = {
    id: 'taiyaki', name: '红豆鲷鱼烧', short: '鲷鱼烧', grams: 260, th: 16, topName: '芝麻', tape: 'washi-yellow', sound: 'crispy', plate: 'board',
    shape: fishPoly,
    layers: [[1.0, '#8a4e1c'], [0.78, '#d68b3c'], [0.58, '#6a2a2e'], [0.4, '#7d3438'], [0.24, '#d68b3c'], [0.1, '#b86a28']],
    crumbs: ['#d68b3c', '#6a2a2e', '#f0b468'],
    toppings: [{ k: 'sesame', n: 16, r: 3, v: 1 }],
    drawBase: function (c) {
      var poly = this.poly;
      var g = c.createRadialGradient(-40, -25, 5, -10, 0, 120); g.addColorStop(0, '#f6c477'); g.addColorStop(0.6, '#d9893a'); g.addColorStop(1, '#a8601f');
      fillPoly(c, poly, g);
      c.save(); clipPoly(c, poly);
      c.strokeStyle = 'rgba(120,60,15,.55)'; c.lineWidth = 7; pathPoly(c, poly, 0, 0); c.stroke();
      c.strokeStyle = 'rgba(255,225,170,.5)'; c.lineWidth = 2; pathPoly(c, poly, 0, 0); c.stroke();
      c.strokeStyle = 'rgba(130,65,20,.45)'; c.lineWidth = 2.2;
      for (var row = -2; row <= 2; row++) for (var col = 0; col < 5; col++) {
        var x = -35 + col * 17 + (row % 2 ? 8 : 0), y = row * 16;
        c.beginPath(); c.arc(x, y, 8, -1.1, 1.1); c.stroke();
      }
      c.beginPath(); c.arc(-62, -6, 26, -1.0, 1.1); c.stroke(); // 鳃
      c.lineWidth = 2; for (var f = 0; f < 4; f++) { c.beginPath(); c.moveTo(-20 + f * 14, -52); c.lineTo(-14 + f * 14, -64); c.stroke(); } // 背鳍
      for (var tl = -2; tl <= 2; tl++) { c.beginPath(); c.moveTo(70, tl * 5); c.lineTo(96, tl * 16); c.stroke(); } // 尾纹
      c.fillStyle = '#5b2e12'; blob(c, -76, -18, 7); c.fill();
      c.fillStyle = '#fff3d6'; blob(c, -78, -20, 2.4); c.fill();
      c.restore();
    }
  };
  FOODS.star = {
    id: 'star', name: '星星黄油饼干', short: '星星饼干', grams: 180, th: 11, topName: '彩豆配料', tape: 'washi-yellow', sound: 'cookie', plate: 'round',
    shape: starPoly,
    layers: [[1.0, '#a8652a'], [0.7, '#e3a35a'], [0.4, '#f2c27e']],
    crumbs: ['#f2c27e', '#e3a35a', '#fff3d6'],
    toppings: [{ k: 'mm', n: 6, r: 6, v: 2 }, { k: 'chip', n: 8, r: 4.5, v: 1 }],
    drawBase: function (c, rng) {
      var poly = this.poly;
      var g = c.createRadialGradient(-20, -25, 5, 0, 0, 110); g.addColorStop(0, '#fbd596'); g.addColorStop(0.7, '#eab06a'); g.addColorStop(1, '#c98440');
      fillPoly(c, poly, g);
      c.save(); clipPoly(c, poly);
      c.strokeStyle = 'rgba(170,100,40,.5)'; c.lineWidth = 9; pathPoly(c, poly, 0, 0); c.stroke();
      // 糖霜描边
      c.save(); c.scale(0.8, 0.8); c.strokeStyle = 'rgba(255,255,255,.9)'; c.lineWidth = 3.5; c.setLineDash([1, 7]); c.lineCap = 'round'; pathPoly(c, poly, 0, 0); c.stroke(); c.restore();
      c.fillStyle = 'rgba(255,255,255,.55)';
      for (var i = 0; i < 70; i++) { blob(c, rng() * 200 - 100, rng() * 200 - 100, 0.6 + rng() * 0.8); c.fill(); }
      c.restore();
    }
  };
  FOODS.cloud = {
    id: 'cloud', name: '云朵棉花糖', short: '棉花糖', grams: 120, th: 22, topName: '糖星星', tape: 'washi-mint', sound: 'pillow', plate: 'round',
    shape: cloudPoly,
    layers: [[1.0, '#e9c9d8'], [0.75, '#ffe9f2'], [0.5, '#fff6fa'], [0.25, '#ffeef5']],
    crumbs: ['#ffffff', '#ffe0ec', '#ffd95e'],
    toppings: [{ k: 'sugarstar', n: 11, r: 5.5, v: 1 }],
    drawBase: function (c, rng) {
      var poly = this.poly;
      var g = c.createRadialGradient(-30, -30, 5, 0, 0, 120); g.addColorStop(0, '#ffffff'); g.addColorStop(0.7, '#fff0f6'); g.addColorStop(1, '#ffd6e6');
      fillPoly(c, poly, g);
      c.save(); clipPoly(c, poly);
      c.strokeStyle = 'rgba(255,170,200,.45)'; c.lineWidth = 10; pathPoly(c, poly, 0, 0); c.stroke();
      // 烤过的小焦斑
      for (var i = 0; i < 6; i++) {
        var x = rng() * 160 - 80, y = rng() * 100 - 50, rg = c.createRadialGradient(x, y, 0, x, y, 14);
        rg.addColorStop(0, 'rgba(230,170,120,.35)'); rg.addColorStop(1, 'rgba(230,170,120,0)');
        c.fillStyle = rg; blob(c, x, y, 14); c.fill();
      }
      // 小表情
      c.fillStyle = '#5b3a2e'; blob(c, -22, -4, 4); c.fill(); blob(c, 22, -4, 4); c.fill();
      c.strokeStyle = '#5b3a2e'; c.lineWidth = 2.4; c.lineCap = 'round'; c.beginPath(); c.arc(0, 2, 7, 0.3, Math.PI - 0.3); c.stroke();
      c.fillStyle = 'rgba(255,120,160,.45)'; c.beginPath(); c.ellipse(-36, 8, 8, 5, 0, 0, 6.283); c.fill(); c.beginPath(); c.ellipse(36, 8, 8, 5, 0, 0, 6.283); c.fill();
      c.restore();
    }
  };
  FOODS.dino = {
    id: 'dino', name: '恐龙抹茶饼干', short: '恐龙饼干', grams: 220, th: 12, topName: '巧克力豆', tape: 'washi-mint', sound: 'cookie', plate: 'round',
    shape: dinoPoly,
    layers: [[1.0, '#9a5a24'], [0.65, '#dc9b55'], [0.3, '#8fc98a']],
    crumbs: ['#dc9b55', '#8fc98a', '#f2c27e'],
    toppings: [{ k: 'chip', n: 9, r: 4.5, v: 1 }, { k: 'mm', n: 4, r: 5.5, v: 2 }],
    drawBase: function (c, rng) {
      var poly = this.poly;
      fillPoly(c, poly, '#d99a55');
      c.save(); clipPoly(c, poly);
      var g = c.createRadialGradient(-20, -30, 5, 0, 0, 120); g.addColorStop(0, '#c6ecb4'); g.addColorStop(1, '#7fbf78');
      c.fillStyle = g; c.fillRect(-120, -120, 240, 240);
      c.strokeStyle = '#d99a55'; c.lineWidth = 12; pathPoly(c, poly, 0, 0); c.stroke(); // 饼干露边
      c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 2; c.setLineDash([2, 5]); c.lineCap = 'round'; c.save(); c.scale(0.9, 0.9); pathPoly(c, poly, 0, 0); c.stroke(); c.restore(); c.setLineDash([]);
      c.fillStyle = 'rgba(70,140,80,.35)';
      for (var i = 0; i < 9; i++) { blob(c, rng() * 120 - 70, rng() * 60 - 20, 4 + rng() * 6); c.fill(); }
      c.fillStyle = '#3c2a1e'; blob(c, 66, -36, 5); c.fill(); c.fillStyle = '#fff'; blob(c, 64.5, -37.5, 1.8); c.fill();
      c.fillStyle = 'rgba(255,130,160,.6)'; c.beginPath(); c.ellipse(76, -26, 6, 3.5, 0, 0, 6.283); c.fill();
      c.restore();
    }
  };
  FOODS.donut = {
    id: 'donut', name: '草莓糖霜甜甜圈', short: '甜甜圈', grams: 360, th: 20, topName: '树莓配料', tape: 'washi-pink', sound: 'spongy', plate: 'round',
    shape: donutPoly, slit: [35.9, 98.1],
    layers: [[1.0, '#b06a2c'], [0.75, '#e8a85e'], [0.5, '#fff1d8'], [0.3, '#e8a85e'], [0.14, '#ff9fbc']],
    crumbs: ['#fff1d8', '#e8a85e', '#ff9fbc'],
    toppings: [{ k: 'raspberry', n: 4, r: 7, v: 3 }, { k: 'curl', n: 6, r: 6, v: 1 }],
    drawBase: function (c, rng) {
      var poly = this.poly;
      var g = c.createRadialGradient(0, 0, 36, 0, 0, 100); g.addColorStop(0, '#c98440'); g.addColorStop(0.35, '#f2b56a'); g.addColorStop(0.85, '#e39b52'); g.addColorStop(1, '#b8732f');
      fillPoly(c, poly, g);
      c.save(); clipPoly(c, poly);
      // 波浪糖霜
      c.beginPath();
      for (var i = 0; i <= 120; i++) { var a = i / 120 * 6.283, r = 84 + 5 * Math.sin(a * 9) + (Math.sin(a * 4.3) > 0.7 ? 7 : 0); if (i) c.lineTo(Math.cos(a) * r, Math.sin(a) * r); else c.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
      c.closePath(); c.moveTo(45, 0); c.arc(0, 0, 45, 0, 6.283, true);
      var gg = c.createRadialGradient(-30, -30, 10, 0, 0, 95); gg.addColorStop(0, '#ffd3e2'); gg.addColorStop(1, '#ff8fb3');
      c.fillStyle = gg; c.fill();
      var cols = ['#ffffff', '#ffd95e', '#7fd6b9', '#7fb4ff', '#c9a7ff'];
      for (var k = 0; k < 90; k++) {
        var b = rng() * 6.283, rr = 50 + rng() * 32;
        c.save(); c.translate(Math.cos(b) * rr, Math.sin(b) * rr); c.rotate(rng() * 3); c.fillStyle = cols[k % 5]; c.fillRect(-2.4, -0.8, 4.8, 1.6); c.restore();
      }
      c.strokeStyle = 'rgba(120,60,20,.35)'; c.lineWidth = 3; c.beginPath(); c.arc(0, 0, 37.5, 0, 6.283); c.stroke();
      c.restore();
    }
  };
  FOODS.egg = {
    id: 'egg', name: '溏心煎蛋', short: '煎蛋', grams: 60, th: 8, topName: '葱花', tape: 'washi-yellow', sound: 'egg', plate: 'round',
    shape: eggPoly,
    layers: [[1.0, '#d9b98a'], [0.6, '#fffaf0'], [0.3, '#ffffff']],
    crumbs: ['#ffffff', '#ffd23f', '#9be08a'],
    toppings: [{ k: 'chive', n: 14, r: 4, v: 1 }],
    drawBase: function (c, rng) {
      var poly = this.poly;
      var g = c.createRadialGradient(-10, -10, 10, 0, 0, 115); g.addColorStop(0, '#ffffff'); g.addColorStop(0.75, '#fffaf0'); g.addColorStop(1, '#f6e6c8');
      fillPoly(c, poly, g);
      c.save(); clipPoly(c, poly);
      c.strokeStyle = 'rgba(205,150,80,.75)'; c.lineWidth = 9; pathPoly(c, poly, 0, 0); c.stroke(); // 煎焦的蕾丝边
      c.strokeStyle = 'rgba(160,100,40,.5)'; c.lineWidth = 3; pathPoly(c, poly, 0, 0); c.stroke();
      for (var i = 0; i < 5; i++) { c.fillStyle = 'rgba(255,255,255,.7)'; c.beginPath(); c.ellipse(rng() * 120 - 60, rng() * 100 - 50, 8 + rng() * 8, 4 + rng() * 4, rng() * 3, 0, 6.283); c.fill(); }
      // 溏心蛋黄（画在底图里：切到哪块就是哪块的）
      var yx = -14, yy = -6, yr = 30;
      c.fillStyle = 'rgba(230,170,40,.25)'; blob(c, yx + 2, yy + 4, yr + 6); c.fill();
      var yg = c.createRadialGradient(yx - 10, yy - 12, 2, yx, yy, yr); yg.addColorStop(0, '#ffe680'); yg.addColorStop(0.55, '#ffc21a'); yg.addColorStop(1, '#f39a0b');
      c.fillStyle = yg; blob(c, yx, yy, yr); c.fill();
      gloss(c, yx - 10, yy - 12, 9, 5, 0.75);
      c.restore();
    }
  };
  FOODS.banana = {
    id: 'banana', name: '巧克力淋面香蕉', short: '巧克力蕉', grams: 150, th: 16, topName: '彩糖配料', tape: 'washi-yellow', sound: 'mushy', plate: 'board',
    shape: bananaPoly,
    layers: [[1.0, '#4a2616'], [0.84, '#f4d97a'], [0.6, '#fff1c4'], [0.25, '#fde7a6']],
    crumbs: ['#fff1c4', '#4a2616', '#ffd95e'],
    toppings: [{ k: 'mm', n: 5, r: 5.5, v: 2 }, { k: 'sugarstar', n: 5, r: 4.5, v: 1 }],
    drawBase: function (c, rng) {
      var poly = this.poly, bb = polyBBox(poly);
      var g = c.createLinearGradient(0, bb.y0, 0, bb.y1); g.addColorStop(0, '#fff0a8'); g.addColorStop(1, '#f2c94c');
      fillPoly(c, poly, g);
      c.save(); clipPoly(c, poly);
      // 巧克力淋面盖住右边 75%，边缘滴落
      var x0 = bb.x0 + bb.w * 0.27;
      c.beginPath(); c.moveTo(x0, bb.y0 - 10);
      for (var y = bb.y0 - 10; y <= bb.y1 + 10; y += 6) c.lineTo(x0 - 6 * Math.abs(Math.sin(y * 0.21)) - (Math.sin(y * 0.07) > 0.6 ? 7 : 0), y);
      c.lineTo(bb.x1 + 10, bb.y1 + 10); c.lineTo(bb.x1 + 10, bb.y0 - 10); c.closePath();
      var cg = c.createLinearGradient(0, bb.y0, 0, bb.y1); cg.addColorStop(0, '#8a5232'); cg.addColorStop(0.5, '#5c3220'); cg.addColorStop(1, '#3a1d10');
      c.fillStyle = cg; c.fill();
      c.strokeStyle = 'rgba(255,220,190,.35)'; c.lineWidth = 3; c.lineCap = 'round';
      c.beginPath(); for (var x = x0 + 10; x < bb.x1 - 14; x += 4) { var yy = (bb.y0 + bb.y1) / 2 + (30 - 0.0068 * Math.pow(x - (bb.x0 + bb.x1) / 2 + 9, 2)) - 30 - 14; if (x === x0 + 10) c.moveTo(x, yy); else c.lineTo(x, yy); } c.stroke();
      var cols = ['#ffffff', '#ff8fb3', '#7fd6b9', '#7fb4ff', '#ffd95e'];
      for (var k = 0; k < 60; k++) { c.save(); c.translate(x0 + 6 + rng() * (bb.x1 - x0), bb.y0 + rng() * bb.h); c.rotate(rng() * 3); c.fillStyle = cols[k % 5]; c.fillRect(-2.2, -0.7, 4.4, 1.4); c.restore(); }
      // 香蕉皮的棕色小斑点 + 果柄
      c.fillStyle = 'rgba(120,80,20,.4)'; for (var s2 = 0; s2 < 6; s2++) { blob(c, bb.x0 + 14 + rng() * 30, bb.y0 + 20 + rng() * 40, 1 + rng() * 1.5); c.fill(); }
      c.fillStyle = '#6b4a22'; c.fillRect(bb.x0 - 2, bb.y0, 9, bb.h);
      c.restore();
      c.strokeStyle = 'rgba(150,110,40,.6)'; c.lineWidth = 2; pathPoly(c, poly, 0, 0); c.stroke();
    }
  };
  FOODS.croissant = {
    id: 'croissant', name: '黄油牛角包', short: '牛角包', grams: 90, th: 18, topName: '杏仁片', tape: 'washi-yellow', sound: 'flaky', plate: 'board',
    shape: croissantPoly,
    layers: [[1.0, '#8f4e15'], [0.84, '#e8a24a'], [0.7, '#fbe6b4'], [0.56, '#f3cf8a'], [0.42, '#fbe6b4'], [0.28, '#f3cf8a'], [0.14, '#fbe6b4']],
    crumbs: ['#e8a24a', '#fbe6b4', '#c87a2c'],
    toppings: [{ k: 'almond', n: 12, r: 5, v: 1 }],
    drawBase: function (c, rng) {
      var poly = this.poly, bb = polyBBox(poly), cy = (bb.y0 + bb.y1) / 2;
      var g = c.createRadialGradient(0, cy - 30, 10, 0, cy, 130); g.addColorStop(0, '#ffd994'); g.addColorStop(0.55, '#e9a24c'); g.addColorStop(1, '#b4681f');
      fillPoly(c, poly, g);
      c.save(); clipPoly(c, poly);
      // 节与节之间的卷层纹
      var cX = CROI_C.x, cY = CROI_C.y;
      for (var k = -4; k <= 4; k += 2) {
        var ph = -Math.PI / 2 + (k / 5) * 1.55, nx = Math.cos(ph), ny = Math.sin(ph), tx = -ny, ty = nx;
        c.lineCap = 'round';
        c.strokeStyle = 'rgba(130,60,10,.55)'; c.lineWidth = 3.2;
        c.beginPath(); c.moveTo(cX + nx * 60, cY + ny * 60); c.quadraticCurveTo(cX + nx * 96 + tx * 12, cY + ny * 96 + ty * 12, cX + nx * 140, cY + ny * 150); c.stroke();
        c.strokeStyle = 'rgba(255,235,190,.5)'; c.lineWidth = 1.4;
        c.beginPath(); c.moveTo(cX + nx * 60 + tx * 4, cY + ny * 60 + ty * 4); c.quadraticCurveTo(cX + nx * 96 + tx * 16, cY + ny * 96 + ty * 16, cX + nx * 140 + tx * 4, cY + ny * 140 + ty * 4); c.stroke();
      }
      gloss(c, cX - 20, cY - 116, 26, 6, 0.35); gloss(c, cX + 26, cY - 112, 14, 5, 0.25);
      c.fillStyle = 'rgba(255,255,255,.6)'; for (var i = 0; i < 50; i++) { blob(c, rng() * 200 - 100, rng() * 140 - 70, 0.6 + rng()); c.fill(); }
      c.restore();
      c.strokeStyle = 'rgba(120,60,15,.55)'; c.lineWidth = 2; pathPoly(c, poly, 0, 0); c.stroke();
    }
  };
  FOODS.ginger = {
    id: 'ginger', name: '姜饼饼干', short: '姜饼', grams: 110, th: 11, topName: '糖霜碎', tape: 'washi-pink', sound: 'ginger', plate: 'round',
    shape: gingerPoly,
    layers: [[1.0, '#7a3e14'], [0.6, '#b8702e'], [0.3, '#cf8a44']],
    crumbs: ['#b8702e', '#cf8a44', '#ffffff'],
    toppings: [{ k: 'mm', n: 5, r: 6, v: 2 }, { k: 'sugarstar', n: 5, r: 4.5, v: 1 }],
    drawBase: function (c, rng) {
      var poly = this.poly, bb = polyBBox(poly), hy = bb.y0 + 31;
      var g = c.createRadialGradient(-20, -40, 5, 0, 0, 130); g.addColorStop(0, '#e2a462'); g.addColorStop(0.7, '#c27a36'); g.addColorStop(1, '#9c5a22');
      fillPoly(c, poly, g);
      c.save(); clipPoly(c, poly);
      c.strokeStyle = 'rgba(110,55,15,.55)'; c.lineWidth = 7; pathPoly(c, poly, 0, 0); c.stroke();
      c.fillStyle = 'rgba(90,40,10,.25)'; for (var i = 0; i < 40; i++) { blob(c, rng() * 180 - 90, rng() * 180 - 90, 0.6 + rng() * 0.9); c.fill(); }
      // 白色糖霜：脸、袖口、裤脚
      c.strokeStyle = '#fffaf2'; c.lineCap = 'round'; c.lineJoin = 'round'; c.lineWidth = 3.4;
      c.fillStyle = '#fffaf2'; blob(c, -10, hy - 4, 3.6); c.fill(); blob(c, 10, hy - 4, 3.6); c.fill();
      c.fillStyle = '#3a1a08'; blob(c, -10, hy - 4, 1.8); c.fill(); blob(c, 10, hy - 4, 1.8); c.fill();
      c.beginPath(); c.arc(0, hy + 3, 10, 0.35, Math.PI - 0.35); c.stroke();
      c.fillStyle = 'rgba(255,120,140,.55)'; c.beginPath(); c.ellipse(-18, hy + 4, 5, 3, 0, 0, 6.283); c.fill(); c.beginPath(); c.ellipse(18, hy + 4, 5, 3, 0, 0, 6.283); c.fill();
      function zig(x, y, vert) { c.beginPath(); for (var z = 0; z <= 6; z++) { var o = (z % 2 ? 4 : -4); if (vert) c.lineTo(x + o, y - 9 + z * 3); else c.lineTo(x - 9 + z * 3, y + o); } c.stroke(); }
      zig(-70, hy + 47, true); zig(70, hy + 47, true); zig(-40, bb.y1 - 18, false); zig(40, bb.y1 - 18, false);
      c.restore();
    }
  };
  FOODS.maple = {
    id: 'maple', name: '枫糖枫叶饼干', short: '枫叶饼干', grams: 140, th: 10, topName: '碧根果', tape: 'washi-pink', sound: 'leafy', plate: 'round',
    shape: maplePoly,
    layers: [[1.0, '#9a5418'], [0.62, '#e0974a'], [0.3, '#d9502a']],
    crumbs: ['#e0974a', '#d9502a', '#f6c27a'],
    toppings: [{ k: 'pecan', n: 7, r: 6, v: 1 }],
    drawBase: function (c, rng) {
      var poly = this.poly;
      var g = c.createRadialGradient(-10, -20, 5, 0, 0, 120); g.addColorStop(0, '#f6c27a'); g.addColorStop(1, '#c97a32');
      fillPoly(c, poly, g);
      c.save(); clipPoly(c, poly);
      // 枫糖釉面（内缩一圈）
      c.save(); c.translate(0, -2); c.scale(0.84, 0.84);
      var gg = c.createRadialGradient(-20, -30, 5, 0, 0, 110); gg.addColorStop(0, '#ff9a5c'); gg.addColorStop(0.6, '#e8572e'); gg.addColorStop(1, '#b8331c');
      fillPoly(c, poly, gg); c.restore();
      // 叶脉
      c.strokeStyle = 'rgba(255,220,170,.75)'; c.lineWidth = 2.2; c.lineCap = 'round';
      var tips = [[-90, 80], [-28, 72], [32, 48], [148, 48], [208, 72]];
      tips.forEach(function (tp) { var a = tp[0] * Math.PI / 180; c.beginPath(); c.moveTo(0, 30); c.quadraticCurveTo(Math.cos(a) * tp[1] * 0.4, Math.sin(a) * tp[1] * 0.4 + 8, Math.cos(a) * tp[1], Math.sin(a) * tp[1]); c.stroke(); });
      c.beginPath(); c.moveTo(0, 30); c.lineTo(0, 70); c.stroke();
      c.fillStyle = 'rgba(255,240,210,.6)'; for (var i = 0; i < 45; i++) { blob(c, rng() * 180 - 90, rng() * 180 - 90, 0.5 + rng() * 0.8); c.fill(); }
      c.restore();
      c.strokeStyle = 'rgba(140,70,20,.6)'; c.lineWidth = 2; pathPoly(c, poly, 0, 0); c.stroke();
    }
  };
  FOODS.cat = {
    id: 'cat', name: '小猫黄油曲奇', short: '小猫曲奇', grams: 160, th: 12, topName: '巧克力豆', tape: 'washi-mint', sound: 'shortbread', plate: 'round',
    shape: catPoly,
    layers: [[1.0, '#a8652a'], [0.6, '#eab06a'], [0.3, '#f6d29a']],
    crumbs: ['#f6d29a', '#eab06a', '#3c2a1e'],
    toppings: [{ k: 'chip', n: 8, r: 4.5, v: 1 }, { k: 'sugarstar', n: 4, r: 4.5, v: 1 }],
    drawBase: function (c, rng) {
      var poly = this.poly, bb = polyBBox(poly), fy = bb.y0 + bb.h * 0.6;
      var g = c.createRadialGradient(-20, -20, 5, 0, 0, 120); g.addColorStop(0, '#fbdca2'); g.addColorStop(0.7, '#eeb470'); g.addColorStop(1, '#cf8842');
      fillPoly(c, poly, g);
      c.save(); clipPoly(c, poly);
      c.strokeStyle = 'rgba(170,100,40,.5)'; c.lineWidth = 9; pathPoly(c, poly, 0, 0); c.stroke();
      // 粉色耳朵内侧
      c.fillStyle = 'rgba(255,140,170,.75)';
      [-1, 1].forEach(function (sx) { c.beginPath(); c.moveTo(sx * 68, bb.y0 + 18); c.lineTo(sx * 50, bb.y0 + 52); c.lineTo(sx * 80, bb.y0 + 46); c.closePath(); c.fill(); });
      // 脸
      c.fillStyle = '#3c2a1e'; c.beginPath(); c.ellipse(-30, fy - 18, 7, 9, 0, 0, 6.283); c.fill(); c.beginPath(); c.ellipse(30, fy - 18, 7, 9, 0, 0, 6.283); c.fill();
      c.fillStyle = '#fff'; blob(c, -32, fy - 21, 2.4); c.fill(); blob(c, 28, fy - 21, 2.4); c.fill();
      c.fillStyle = '#ff7f9f'; c.beginPath(); c.moveTo(-5, fy - 6); c.lineTo(5, fy - 6); c.lineTo(0, fy); c.closePath(); c.fill();
      c.strokeStyle = '#3c2a1e'; c.lineWidth = 2.2; c.lineCap = 'round';
      c.beginPath(); c.arc(-5, fy + 1, 5, 0.1, Math.PI - 0.3); c.moveTo(10, fy + 1); c.arc(5, fy + 1, 5, 0.3, Math.PI - 0.1); c.stroke();
      c.lineWidth = 1.6; c.strokeStyle = 'rgba(60,42,30,.7)';
      [-1, 1].forEach(function (sx) { c.beginPath(); c.moveTo(sx * 46, fy - 2); c.lineTo(sx * 78, fy - 8); c.moveTo(sx * 46, fy + 4); c.lineTo(sx * 78, fy + 6); c.stroke(); });
      c.fillStyle = 'rgba(255,120,150,.4)'; c.beginPath(); c.ellipse(-46, fy + 12, 9, 5, 0, 0, 6.283); c.fill(); c.beginPath(); c.ellipse(46, fy + 12, 9, 5, 0, 0, 6.283); c.fill();
      c.fillStyle = 'rgba(255,255,255,.5)'; for (var i = 0; i < 40; i++) { blob(c, rng() * 190 - 95, rng() * 170 - 85, 0.6 + rng() * 0.7); c.fill(); }
      c.restore();
    }
  };
  // 不规则形状排在前面（12 种），规则形状放后面（6 种）
  var FOOD_ORDER = ['egg', 'heart', 'cat', 'banana', 'star', 'taiyaki', 'croissant', 'donut', 'ginger', 'cloud', 'maple', 'dino', 'cake', 'swissroll', 'tiramisu', 'pizza', 'watermelon', 'mooncake'];
  /* 食物门：免费 0–8；中档 9–13；限定 14+（含月饼） */
  var FOOD_FREE = 9;
  var FOOD_RARE_START = 14;
  var FOOD_RARE_ID = 'mooncake';
  var FOODS_UNLOCK_KEY = 'cut-just-right:foods-unlock';
  var FOODS_FOLLOW_KEY = 'cut-just-right:foods-follow-unlock'; /* legacy → rare */
  var FOODS_NOTE_KEY = 'cut-just-right:foods-note-unlock'; /* legacy → rare */
  var FOODS_SPLIT_KEY = 'cut-just-right:foods-split-v2';
  var foodsMidUnlocked = false;
  var foodsRareUnlocked = false;
  var FOODS_ROUNDS_KEY = 'cut-just-right:foods-rounds';
  var FOODS_DAYRANK_KEY = 'cut-just-right:foods-dayrank';
  var foodPlayRounds = 0;
  var foodDayRankBest = null;

  function loadFoodProgress() {
    try {
      var r = Number(localStorage.getItem(FOODS_ROUNDS_KEY));
      if (isFinite(r) && r > 0) foodPlayRounds = Math.floor(r);
      var d = Number(localStorage.getItem(FOODS_DAYRANK_KEY));
      if (isFinite(d) && d > 0) foodDayRankBest = Math.floor(d);
    } catch (e) {}
  }

  function saveFoodProgress() {
    try {
      localStorage.setItem(FOODS_ROUNDS_KEY, String(foodPlayRounds));
      if (foodDayRankBest != null) localStorage.setItem(FOODS_DAYRANK_KEY, String(foodDayRankBest));
    } catch (e) {}
  }

  function foodProgressStats() {
    return {
      rounds: foodPlayRounds,
      dayRank: foodDayRankBest,
      bestScore: Math.floor(bestFairAcross()),
      scoreMid: 85,
      scoreRare: 95,
      labelRounds: '局',
      labelScore: '最佳公平度'
    };
  }

  function tryFoodProgressGrant(silent) {
    var Gate = window.XhsProgressGate;
    var stats = foodProgressStats();
  var changed = false;
    if (!foodsMidUnlocked && Gate && Gate.met('mid', stats)) {
      saveFoodsMidUnlock();
      changed = true;
      if (!silent) toast('进阶食物已解锁');
    } else if (!foodsMidUnlocked && !Gate && stats.rounds >= 3) {
      saveFoodsMidUnlock();
      changed = true;
      if (!silent) toast('进阶食物已解锁');
    }
    if (!foodsRareUnlocked && Gate && Gate.met('rare', stats)) {
      saveFoodsRareUnlock();
      changed = true;
      if (!silent) toast('桂花莲蓉月饼已解锁');
    } else if (!foodsRareUnlocked && !Gate && stats.rounds >= 10) {
      saveFoodsRareUnlock();
      changed = true;
      if (!silent) toast('桂花莲蓉月饼已解锁');
    }
    if (changed) {
      saveFoodProgress();
      markPicker();
    }
    return changed;
  }

  function openFoodProgressDialog(tier, foodId) {
  /* xhs-engage-gate:injected */
  if (typeof globalThis !== 'undefined' && globalThis.XhsEngageGate && globalThis.XhsEngageGate.isEngage && globalThis.XhsEngageGate.isEngage()) {
    var __egTier = (tier === 'rare' || tier === 'note' || tier === 'follow') ? 'rare' : 'mid';
    var __egUnlocked = __egTier === 'mid' ? (!!midUnlocked) : (!!rareUnlocked);
    globalThis.XhsEngageGate.show({
      tier: __egTier,
      unlocked: __egUnlocked,
      toolId: "cut-just-right",
      toolName: "cut-just-right",
      commentLines: (globalThis.XhsEngageComments && globalThis.XhsEngageComments.lines) || [],
      onGrant: function () { if(tier==='mid'){midUnlocked=true;}else{rareUnlocked=true;}try{if(typeof saveUnlock==='function')saveUnlock();}catch(_e){}try{if(typeof syncUnlockUI==='function')syncUnlockUI();}catch(_e2){}try{if(typeof persistUnlock==='function')persistUnlock();}catch(_e3){} },
      onError: function (msg) { try { if (typeof showToast === 'function') showToast(msg); } catch (_t) {} }
    });
    return;
  }

    tryFoodProgressGrant(true);
    pendingFoodId = foodId || pendingFoodId;
    var name = tier === 'rare' ? '桂花莲蓉月饼' : '进阶食物';
    var Gate = window.XhsProgressGate;
    var pack = Gate
      ? Gate.copy(tier, {
        name: name,
        desc: tier === 'mid' ? '累计公平切分局数或日榜达标。' : '彩头月饼，可跳过。',
        stats: foodProgressStats(),
        skippable: tier === 'rare'
      })
      : { title: '解锁「' + name + '」', desc: '', cta: '知道了，继续玩', met: false };
    $('modalTitle').textContent = pack.title;
    $('modalBody').textContent = pack.desc;
    $('modalBody').style.whiteSpace = 'pre-line';
    $('modalOk').textContent = pack.cta;
    var ov = $('modalOv');
    ov.classList.remove('show');
    void ov.offsetWidth;
    ov.classList.add('show');
  }
  var pendingFoodId = null;

  function persistFoodFlag(key) {
    try { localStorage.setItem(key, '1'); } catch (e) {}
    if (Cap && Cap.storage) Cap.storage.set(key, '1');
  }

  function loadFoodFlag(key, apply) {
    var local = false;
    try { local = localStorage.getItem(key) === '1'; } catch (e) {}
    apply(local);
    var p = Cap && Cap.storage ? Cap.storage.get(key) : Promise.resolve(null);
    return Promise.resolve(p).then(function (v) {
      if (v === '1' || v === true || v === '"1"') {
        apply(true);
        try { localStorage.setItem(key, '1'); } catch (e2) {}
      } else if (local && Cap && Cap.storage) {
        Cap.storage.set(key, '1');
      }
      return local || v === '1' || v === true || v === '"1"';
    }).catch(function () { return local; });
  }

  function loadFoodsUnlock() {
    return loadFoodFlag(FOODS_UNLOCK_KEY, function (v) { foodsMidUnlocked = v; }).then(function () {
      return loadFoodFlag(FOODS_FOLLOW_KEY, function (v) {
        if (v) foodsRareUnlocked = true;
      });
    }).then(function () {
      return loadFoodFlag(FOODS_NOTE_KEY, function (v) { if (v) foodsRareUnlocked = true; });
    }).then(function () {
      try { localStorage.setItem(FOODS_SPLIT_KEY, '1'); } catch (e2) {}
      try { localStorage.removeItem('cut-just-right:foods-note-pending'); } catch (e3) {}
      return foodsMidUnlocked;
    });
  }

  function saveFoodsMidUnlock() {
    foodsMidUnlocked = true;
    persistFoodFlag(FOODS_UNLOCK_KEY);
    try { localStorage.setItem(FOODS_SPLIT_KEY, '1'); } catch (e) {}
  }

  function saveFoodsRareUnlock() {
    foodsRareUnlocked = true;
    persistFoodFlag(FOODS_NOTE_KEY);
  }

  function foodIndex(id) {
    return FOOD_ORDER.indexOf(id);
  }

  function isFoodRareTier(id) {
    var i = foodIndex(id);
    return i >= FOOD_RARE_START;
  }

  function isFoodLocked(id) {
    var i = foodIndex(id);
    if (i < 0 || i < FOOD_FREE) return false;
    if (i >= FOOD_RARE_START) return !foodsRareUnlocked;
    return !foodsMidUnlocked;
  }

  function foodLockHint(id) {
    if (!isFoodLocked(id)) return '';
    return '进度达标解锁';
  }

  function titleForFair(fair) {
    var tier = TIERS[TIERS.length - 1];
    for (var k = 0; k < TIERS.length; k++) if (fair >= TIERS[k][0]) { tier = TIERS[k]; break; }
    return tier[1];
  }

  function bestFairRecord() {
    var max = 0, id;
    for (id in bests) {
      if (!bests.hasOwnProperty(id) || !bests[id]) continue;
      var f = +bests[id].fair || 0;
      if (f > max) max = f;
    }
    return { fair: max, title: max > 0 ? titleForFair(max) : '' };
  }

  function requestFoodRareUnlock(targetId) {
    if (!isFoodLocked(targetId)) {
      if (targetId) selectFood(targetId);
      return;
    }
    pendingFoodId = targetId || FOOD_RARE_ID;
    openFoodProgressDialog('rare', pendingFoodId);
  }

  function restoreFoodsUnlock() {
    return loadFoodsUnlock();
  }

  function finishPendingFood() {
    if (pendingFoodId && FOODS[pendingFoodId] && !isFoodLocked(pendingFoodId)) {
      var id = pendingFoodId;
      pendingFoodId = null;
      selectFood(id);
    } else {
      pendingFoodId = null;
    }
  }

  function requestFoodsUnlock(targetId) {
    if (!isFoodLocked(targetId)) {
      if (targetId) selectFood(targetId);
      return;
    }
    if (isFoodRareTier(targetId)) requestFoodRareUnlock(targetId);
    else requestFoodsMidUnlock(targetId);
  }

  function requestFoodsMidUnlock(targetId) {
    if (!isFoodLocked(targetId)) {
      if (targetId) selectFood(targetId);
      return;
    }
    pendingFoodId = targetId || null;
    openFoodProgressDialog('mid', pendingFoodId);
  }

  Object.keys(FOODS).forEach(function (id) { var f = FOODS[id]; f.poly = f.shape ? f.shape() : circlePoly(100, 128); });

  function genToppings(food, rng) {
    var list = [];
    var poly = food.poly, bb = polyBBox(poly), ccx = 0, ccy = 0;
    for (var cTry = 0; cTry < 200; cTry++) {
      ccx = bb.x0 + rng() * bb.w; ccy = bb.y0 + rng() * bb.h;
      var cp = { x: ccx, y: ccy };
      if (pointInPoly(cp, poly) && edgeDist(cp, poly) > 22 && ccx * ccx + ccy * ccy > 400) break;
    }
    for (var ti = 0; ti < food.toppings.length; ti++) {
      var T = food.toppings[ti];
      for (var i = 0; i < T.n; i++) {
        for (var tries = 0; tries < 80; tries++) {
          var x, y;
          if (rng() < 0.55) { // 故意扎堆，制造不均匀
            var a = rng() * Math.PI * 2, rr = Math.sqrt(rng()) * (food.shape ? 26 : 34);
            x = ccx + Math.cos(a) * rr; y = ccy + Math.sin(a) * rr;
          } else {
            x = bb.x0 + rng() * bb.w; y = bb.y0 + rng() * bb.h;
          }
          if (T.maxR && Math.sqrt(x * x + y * y) > T.maxR) continue;
          var tp = { x: x, y: y };
          if (!pointInPoly(tp, poly) || edgeDist(tp, poly) < T.r + 5) continue;
          var ok = true;
          for (var j = 0; j < list.length; j++) {
            var o = list[j], dx = o.x - x, dy = o.y - y;
            if (dx * dx + dy * dy < Math.pow((o.r + T.r) * 0.92, 2)) { ok = false; break; }
          }
          if (ok) { list.push({ k: T.k, x: x, y: y, r: T.r, v: T.v, rot: rng() * Math.PI * 2 }); break; }
        }
      }
    }
    // 大的画在上面
    list.sort(function (a, b) { return a.r - b.r; });
    return list;
  }

  /** 把整只食物的顶面画进离屏画布（局部单位 → px） */
  function renderFoodTop(food, toppings, pxPerUnit, seed) {
    var bbx = polyBBox(food.poly), PADU = 6;
    var half = Math.max(100, -bbx.x0, bbx.x1, -bbx.y0, bbx.y1) + PADU;
    var size = Math.max(16, Math.ceil(half * 2 * pxPerUnit));
    var oc = document.createElement('canvas');
    oc.width = size; oc.height = size;
    var c = oc.getContext('2d');
    c.translate(size / 2, size / 2);
    c.scale(size / (half * 2), size / (half * 2));
    food.drawBase(c, mulberry32(seed));
    for (var i = 0; i < toppings.length; i++) TOPPING_DRAW[toppings[i].k](c, toppings[i]);
    // 顶光
    var g = c.createRadialGradient(-45, -55, 0, -45, -55, 90);
    g.addColorStop(0, 'rgba(255,255,255,.28)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    fillPoly(c, food.poly, g);
    return { canvas: oc, half: half };
  }

  /** 在当前变换（局部单位）下画一块；polys 可以是单个多边形或多片数组 */
  function drawPiece(c, polys, fd, top, opt) {
    if (polys[0] && polys[0].x !== undefined) polys = [polys];
    var th = fd.th, i, k;
    function path(dx, dy) { c.beginPath(); for (var q = 0; q < polys.length; q++) { var p = polys[q]; c.moveTo(p[0].x + dx, p[0].y + dy); for (var j = 1; j < p.length; j++) c.lineTo(p[j].x + dx, p[j].y + dy); c.closePath(); } }
    c.fillStyle = 'rgba(110,60,45,.18)'; path(2, th + 5); c.fill();
    for (i = 0; i < fd.layers.length; i++) { c.fillStyle = fd.layers[i][1]; path(0, th * fd.layers[i][0]); c.fill(); }
    c.save(); path(0, 0); c.clip();
    c.drawImage(top.canvas, -top.half, -top.half, top.half * 2, top.half * 2);
    c.restore();
    c.lineWidth = opt && opt.lw || 1;
    c.strokeStyle = 'rgba(255,255,255,.6)';
    c.beginPath();
    for (k = 0; k < polys.length; k++) {
      var p = polys[k];
      for (i = 0; i < p.length; i++) {
        var u = p[i], v = p[(i + 1) % p.length];
        if (fd.slit && slitEdge(u, v, 0, fd)) continue; // 甜甜圈的缝不描边
        c.moveTo(u.x, u.y); c.lineTo(v.x, v.y);
      }
    }
    c.stroke();
    if (opt && opt.flash > 0) { c.fillStyle = 'rgba(255,255,255,' + (opt.flash * 0.55) + ')'; path(0, 0); c.fill(); }
  }

  /* ───────── 声音（WebAudio 合成，包内无音频文件） ───────── */
  var MUTE_KEY = 'cut-just-right:muted';
  var MUSIC_KEY = 'cut-just-right:music';
  var SFX_KEY = 'cut-just-right:sfx';
  var actx = null, master = null, sfxBus = null, bgmBus = null, noiseBuf = null, pulseWave = null;
  var musicOn = true;
  var sfxOn = true;
  (function loadSoundPrefs() {
    try {
      if (localStorage.getItem(MUSIC_KEY) != null) musicOn = localStorage.getItem(MUSIC_KEY) !== '0';
      else if (localStorage.getItem(MUTE_KEY) === '1') musicOn = false;
      if (localStorage.getItem(SFX_KEY) != null) sfxOn = localStorage.getItem(SFX_KEY) !== '0';
      else if (localStorage.getItem(MUTE_KEY) === '1') sfxOn = false;
    } catch (e) { musicOn = true; sfxOn = true; }
  })();
  function soundAnyOn() { return musicOn || sfxOn; }
  function audio() {
    try {
      if (!actx) {
        var A = window.AudioContext || window.webkitAudioContext;
        if (!A) return null;
        actx = new A();
        var comp = actx.createDynamicsCompressor();
        comp.threshold.value = -16; comp.knee.value = 18; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
        master = actx.createGain(); master.gain.value = soundAnyOn() ? 0.9 : 0;
        master.connect(comp); comp.connect(actx.destination);
        sfxBus = actx.createGain(); sfxBus.gain.value = 1; sfxBus.connect(master);
        bgmBus = actx.createGain(); bgmBus.gain.value = 0.0001; bgmBus.connect(master);
        // 25% 占空比方波：芯片音乐主旋律音色
        var n = 24, re = new Float32Array(n), im = new Float32Array(n);
        for (var k = 1; k < n; k++) im[k] = (2 / (k * Math.PI)) * Math.sin(k * Math.PI * 0.25) * (k > 12 ? 0.5 : 1);
        pulseWave = actx.createPeriodicWave(re, im);
      }
      if (actx.state !== 'running' && !document.hidden) {
        var pr = actx.resume();
        if (pr && pr.then) pr.then(function () { BGM.kick(); }).catch(function () {});
        // iOS / 部分 WebView：手势内播一个静音 buffer 才算解锁
        try { var sb = actx.createBufferSource(); sb.buffer = actx.createBuffer(1, 1, 22050); sb.connect(actx.destination); sb.start(0); } catch (e2) {}
      }
      if (musicOn) BGM.start();
    } catch (e) { return null; }
    return actx;
  }
  function sfxCtx() { var a = audio(); return a && sfxOn ? a : null; }
  function getNoise(a) {
    if (noiseBuf) return noiseBuf;
    var len = Math.floor(a.sampleRate * 1.0);
    noiseBuf = a.createBuffer(1, len, a.sampleRate);
    var d = noiseBuf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return noiseBuf;
  }
  function env(g, t0, peak, att, dec) {
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + att);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + att + dec);
  }
  /** 噪声片段：type 滤波，f0→f1 频率扫动 */
  function noise(a, out, t, dur, type, f0, f1, q, peak, att) {
    var src = a.createBufferSource(); src.buffer = getNoise(a);
    var f = a.createBiquadFilter(); f.type = type; f.Q.value = q || 1;
    f.frequency.setValueAtTime(f0, t); if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    var g = a.createGain(); env(g, t, peak, att || 0.005, dur);
    src.connect(f); f.connect(g); g.connect(out);
    src.start(t, Math.random() * 0.4); src.stop(t + dur + 0.05);
  }
  /** 音调片段：type 波形，p0→p1 滑音 */
  function tone(a, out, t, dur, type, p0, p1, peak, att) {
    var o = a.createOscillator(), g = a.createGain();
    if (type === 'pulse' && pulseWave) o.setPeriodicWave(pulseWave); else o.type = type;
    o.frequency.setValueAtTime(p0, t); if (p1) o.frequency.exponentialRampToValueAtTime(p1, t + dur);
    env(g, t, peak, att || 0.005, dur);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.05);
    return o;
  }

  /** 各种食物材质的切割音 */
  var CUT_SOUND = {
    // 软：蛋糕 / 提拉米苏 / 瑞士卷 —— 低通的「噗叽」+ Q 弹回音
    soft: function (a, o, t) {
      noise(a, o, t, 0.16, 'lowpass', 1400, 380, 0.8, 0.5, 0.02);
      tone(a, o, t + 0.02, 0.2, 'sine', 330, 150, 0.32, 0.01);
      tone(a, o, t + 0.13, 0.14, 'sine', 210, 260, 0.12, 0.01);
    },
    // 脆 + 汁：西瓜 —— 一串碎脆颗粒 + 下滑的水声 + 几滴水珠
    crunchy: function (a, o, t) {
      for (var i = 0; i < 6; i++) noise(a, o, t + i * 0.014 + Math.random() * 0.006, 0.035, 'bandpass', 2200 + Math.random() * 1400, 0, 2.2, 0.32);
      noise(a, o, t + 0.06, 0.32, 'bandpass', 3600, 900, 1.6, 0.22, 0.03);
      for (var j = 0; j < 3; j++) { var p = 1100 + Math.random() * 700; tone(a, o, t + 0.12 + j * 0.07, 0.08, 'sine', p, p * 1.6, 0.09, 0.004); }
    },
    // 面饼咔嚓 + 芝士拉丝：披萨
    crusty: function (a, o, t) {
      for (var i = 0; i < 9; i++) noise(a, o, t + Math.random() * 0.13, 0.02, 'bandpass', 2800 + Math.random() * 2000, 0, 3, 0.2);
      var s = a.createOscillator(), lp = a.createBiquadFilter(), g = a.createGain(), lfo = a.createOscillator(), lg = a.createGain();
      s.type = 'sawtooth'; s.frequency.setValueAtTime(190, t + 0.08); s.frequency.exponentialRampToValueAtTime(120, t + 0.5);
      lfo.frequency.value = 9; lg.gain.value = 6; lfo.connect(lg); lg.connect(s.frequency);
      lp.type = 'lowpass'; lp.frequency.setValueAtTime(700, t + 0.08); lp.frequency.exponentialRampToValueAtTime(260, t + 0.5); lp.Q.value = 3;
      g.gain.setValueAtTime(0.0001, t + 0.08); g.gain.exponentialRampToValueAtTime(0.11, t + 0.2); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.52);
      s.connect(lp); lp.connect(g); g.connect(o); s.start(t + 0.08); s.stop(t + 0.56); lfo.start(t + 0.08); lfo.stop(t + 0.56);
    },
    // 实心闷响：月饼
    dense: function (a, o, t) {
      tone(a, o, t, 0.18, 'sine', 150, 52, 0.55, 0.004);
      noise(a, o, t, 0.12, 'lowpass', 520, 200, 1, 0.35, 0.004);
      noise(a, o, t + 0.01, 0.05, 'bandpass', 1300, 0, 1.5, 0.08);
    },
    // 绵密湿润：提拉米苏 —— 更软更长的「噗」+ 一点湿润的啵
    creamy: function (a, o, t) {
      noise(a, o, t, 0.24, 'lowpass', 900, 260, 0.7, 0.45, 0.03);
      noise(a, o, t + 0.05, 0.08, 'bandpass', 620, 0, 4, 0.18, 0.01);
      tone(a, o, t + 0.03, 0.22, 'sine', 240, 160, 0.22, 0.02);
    },
    // 海绵回弹：瑞士卷 —— 软切 + 两下 boing
    spongy: function (a, o, t) {
      noise(a, o, t, 0.14, 'lowpass', 1300, 420, 0.8, 0.4, 0.015);
      tone(a, o, t + 0.04, 0.12, 'sine', 300, 200, 0.22, 0.008);
      tone(a, o, t + 0.15, 0.14, 'sine', 240, 330, 0.16, 0.008);
    },
    // 外脆内软：鲷鱼烧 —— 轻咔嚓 + 柔软闷响
    crispy: function (a, o, t) {
      for (var i = 0; i < 5; i++) noise(a, o, t + i * 0.018 + Math.random() * 0.008, 0.03, 'bandpass', 2300 + Math.random() * 900, 0, 2.5, 0.2);
      tone(a, o, t + 0.07, 0.16, 'sine', 190, 95, 0.3, 0.006);
      noise(a, o, t + 0.07, 0.12, 'lowpass', 700, 300, 1, 0.18, 0.01);
    },
    // 煎蛋：滑溜溜的 Q 弹抖动（带颤音的 boing）+ 一点油润的嘶
    egg: function (a, o, t) {
      noise(a, o, t, 0.1, 'lowpass', 900, 300, 0.8, 0.28, 0.01);
      var s = a.createOscillator(), g = a.createGain(), lfo = a.createOscillator(), lg = a.createGain();
      s.type = 'sine'; s.frequency.setValueAtTime(300, t + 0.02); s.frequency.exponentialRampToValueAtTime(170, t + 0.32);
      lfo.frequency.value = 15; lg.gain.value = 28; lfo.connect(lg); lg.connect(s.frequency);
      env(g, t + 0.02, 0.24, 0.01, 0.3);
      s.connect(g); g.connect(o); s.start(t + 0.02); s.stop(t + 0.4); lfo.start(t + 0.02); lfo.stop(t + 0.4);
      noise(a, o, t + 0.05, 0.18, 'highpass', 5000, 0, 0.7, 0.04, 0.03);
    },
    // 香蕉：绵软黏糊的「噗啾」+ 巧克力壳一声轻咔
    mushy: function (a, o, t) {
      noise(a, o, t, 0.02, 'highpass', 3000, 0, 0.8, 0.18, 0.001);
      noise(a, o, t + 0.02, 0.24, 'lowpass', 600, 170, 0.9, 0.45, 0.02);
      noise(a, o, t + 0.06, 0.1, 'bandpass', 420, 0, 5, 0.2, 0.01);
      tone(a, o, t + 0.04, 0.18, 'sine', 180, 110, 0.2, 0.02);
    },
    // 牛角包：一大把细碎的酥皮沙沙声 + 软心的「噗」
    flaky: function (a, o, t) {
      for (var i = 0; i < 16; i++) noise(a, o, t + Math.random() * 0.22, 0.015, 'bandpass', 3000 + Math.random() * 3000, 0, 3, 0.11 + Math.random() * 0.05);
      noise(a, o, t + 0.04, 0.16, 'lowpass', 1200, 380, 0.8, 0.24, 0.02);
    },
    // 姜饼：硬脆的「咔」+ 粗颗粒碎裂
    ginger: function (a, o, t) {
      noise(a, o, t, 0.025, 'highpass', 1800, 0, 0.9, 0.36, 0.001);
      for (var i = 0; i < 5; i++) noise(a, o, t + 0.015 + i * 0.022 + Math.random() * 0.01, 0.04, 'bandpass', 1100 + Math.random() * 1100, 0, 2, 0.24);
      tone(a, o, t, 0.14, 'sine', 160, 70, 0.3, 0.002);
    },
    // 枫叶饼干：像踩落叶一样由高到低的一串细脆
    leafy: function (a, o, t) {
      for (var i = 0; i < 10; i++) noise(a, o, t + i * 0.02 + Math.random() * 0.006, 0.022, 'bandpass', 4600 - i * 260, 0, 2.6, 0.17 * (1 - i / 14));
      tone(a, o, t, 0.05, 'triangle', 900, 620, 0.06, 0.002);
    },
    // 小猫曲奇：酥松掉渣的沙沙闷响
    shortbread: function (a, o, t) {
      noise(a, o, t, 0.18, 'bandpass', 900, 480, 1.2, 0.3, 0.01);
      for (var i = 0; i < 6; i++) noise(a, o, t + Math.random() * 0.1, 0.03, 'bandpass', 1400 + Math.random() * 1000, 0, 2, 0.17);
      tone(a, o, t, 0.1, 'sine', 200, 100, 0.18, 0.003);
    },
    // 饼干：干脆的咔嚓碎裂 + 小闷响
    cookie: function (a, o, t) {
      for (var i = 0; i < 8; i++) noise(a, o, t + i * 0.012 + Math.random() * 0.01, 0.028, 'bandpass', 1700 + Math.random() * 1500, 0, 2.4, 0.26);
      tone(a, o, t + 0.01, 0.1, 'sine', 230, 120, 0.22, 0.004);
    },
    // 棉花糖：几乎无声的软噗 + 上扬的 boing
    pillow: function (a, o, t) {
      noise(a, o, t, 0.2, 'lowpass', 700, 250, 0.6, 0.32, 0.04);
      tone(a, o, t + 0.05, 0.22, 'sine', 220, 360, 0.2, 0.03);
    },
    // 清脆掰断：心形巧克力蛋糕
    snap: function (a, o, t) {
      noise(a, o, t, 0.03, 'highpass', 2400, 0, 0.8, 0.45, 0.001);
      tone(a, o, t, 0.06, 'triangle', 1900, 1300, 0.12, 0.001);
      noise(a, o, t + 0.04, 0.05, 'bandpass', 3200, 0, 2, 0.08);
    }
  };

  var SFX = {
    // 刀划过（轻）
    swish: function () {
      var a = sfxCtx(); if (!a) return;
      noise(a, sfxBus, a.currentTime, 0.16, 'bandpass', 5200, 1800, 1.2, 0.16, 0.02);
    },
    cut: function (kind) {
      var a = sfxCtx(); if (!a) return;
      SFX.swish();
      (CUT_SOUND[kind] || CUT_SOUND.soft)(a, sfxBus, a.currentTime + 0.03);
    },
    whoosh: function () {
      var a = sfxCtx(); if (!a) return;
      noise(a, sfxBus, a.currentTime, 0.2, 'highpass', 2400, 0, 0.7, 0.14, 0.05);
    },
    pop: function (p) {
      var a = sfxCtx(); if (!a) return;
      p = p || 620;
      tone(a, sfxBus, a.currentTime, 0.1, 'triangle', p, p * 1.6, 0.26, 0.004);
    },
    tick: function (i) {
      var a = sfxCtx(); if (!a) return;
      var t = a.currentTime;
      tone(a, sfxBus, t, 0.07, 'pulse', 880 + i * 62, 0, 0.1, 0.002);
      tone(a, sfxBus, t + 0.05, 0.09, 'sine', (880 + i * 62) * 2, 0, 0.06, 0.002);
    },
    ding: function (good) {
      var a = sfxCtx(); if (!a) return;
      var notes = good ? [784, 988, 1175, 1568] : [523, 466, 392];
      for (var i = 0; i < notes.length; i++) {
        tone(a, sfxBus, a.currentTime + i * 0.1, good ? 0.5 : 0.3, good ? 'sine' : 'triangle', notes[i], 0, 0.24, 0.01);
      }
    }
  };

  /* ───────── BGM：程序合成的芯片 / 合成器流行，48 小节 ≈ 99 秒无缝循环 ───────── */
  var BGM = (function () {
    var BPM = 116, STEP = 60 / BPM / 4, BAR_STEPS = 16;
    var VOL = 0.17, DUCK_VOL = 0.06;
    // 和弦根音（MIDI）与大小调
    var CH = { C: [48, 0], G: [43, 0], Am: [45, 1], F: [41, 0], Em: [40, 1], Dm: [50, 1] };
    // 曲式：intro4 · A8 · B8 · A8 · C8 · B8 · tail4 = 48 小节
    var SECTIONS = [
      { n: 'intro', bars: ['C', 'G', 'Am', 'F'], seed: 0 },
      { n: 'A', bars: ['C', 'G', 'Am', 'F', 'C', 'G', 'F', 'G'], seed: 11 },
      { n: 'B', bars: ['Am', 'F', 'C', 'G', 'Am', 'F', 'Dm', 'G'], seed: 23 },
      { n: 'A', bars: ['C', 'G', 'Am', 'F', 'C', 'G', 'F', 'G'], seed: 11 },
      { n: 'C', bars: ['F', 'G', 'Em', 'Am', 'F', 'G', 'Dm', 'G'], seed: 37 },
      { n: 'B2', bars: ['Am', 'F', 'C', 'G', 'Am', 'F', 'Dm', 'G'], seed: 23 },
      { n: 'tail', bars: ['F', 'G', 'C', 'G'], seed: 0 }
    ];
    var BARS = [];
    SECTIONS.forEach(function (s) { s.bars.forEach(function (c, i) { BARS.push({ sec: s, chord: c, i: i }); }); });
    var SCALE = [0, 2, 4, 5, 7, 9, 11];
    function chordTones(name) { var c = CH[name]; return [c[0] % 12, (c[0] + (c[1] ? 3 : 4)) % 12, (c[0] + 7) % 12]; }
    function inScale(m) { return SCALE.indexOf(((m % 12) + 12) % 12) >= 0; }
    // 旋律：每个乐段按种子生成，同名乐段完全重复 → 好记
    var melodies = {};
    function genMelody(sec) {
      if (melodies[sec.seed]) return melodies[sec.seed];
      var rng = mulberry32(sec.seed * 7919 + 3), out = [], prev = 76;
      for (var b = 0; b < sec.bars.length; b++) {
        if (b >= 4 && b < 6 && sec.bars[b] === sec.bars[b - 4]) { out.push(out[b - 4]); prev = 76; continue; }
        var ct = chordTones(sec.bars[b]), bar = [];
        for (var e = 0; e < 8; e++) {
          var last = b === sec.bars.length - 1 && e >= 4;
          if ((e % 2 === 1 && rng() < 0.3) || (e > 0 && rng() < 0.12) || (last && e > 4)) { bar.push(e > 0 && rng() < 0.5 ? -1 : null); continue; } // -1 = 延音
          var best = prev, bestW = -1e9;
          for (var m = 67; m <= 86; m++) {
            if (!inScale(m)) continue;
            var w = -Math.abs(m - prev) * 0.55 + rng() * 2.4;
            if (ct.indexOf(m % 12) >= 0) w += e % 2 === 0 ? 2.6 : 1.2;
            if (m === prev) w -= 1.2;
            if (w > bestW) { bestW = w; best = m; }
          }
          bar.push(best); prev = best;
        }
        out.push(bar);
      }
      melodies[sec.seed] = out;
      return out;
    }
    function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }

    var START_STEP = 4 * BAR_STEPS; // 直接从 A 段（鼓 + 主旋律）第一拍开始，跳过安静前奏
    var on = false, timer = 0, nextT = 0, step = START_STEP, leadBus = null, duck = false, started = false;
    function buses(a) {
      if (leadBus) return;
      leadBus = a.createGain(); leadBus.gain.value = 1; leadBus.connect(bgmBus);
      var dl = a.createDelay(1), fb = a.createGain(), wet = a.createGain(), lp = a.createBiquadFilter();
      dl.delayTime.value = STEP * 3; fb.gain.value = 0.28; wet.gain.value = 0.32; lp.type = 'lowpass'; lp.frequency.value = 2600;
      leadBus.connect(dl); dl.connect(lp); lp.connect(fb); fb.connect(dl); lp.connect(wet); wet.connect(bgmBus);
    }
    function kick(a, t, v) { tone(a, bgmBus, t, 0.16, 'sine', 140, 48, 0.9 * v, 0.002); }
    function snare(a, t, v) { noise(a, bgmBus, t, 0.12, 'bandpass', 2200, 1400, 0.9, 0.38 * v, 0.002); tone(a, bgmBus, t, 0.06, 'triangle', 240, 180, 0.18 * v, 0.002); }
    function hat(a, t, v) { noise(a, bgmBus, t, 0.035, 'highpass', 7500, 0, 0.7, 0.13 * v, 0.001); }
    function scheduleStep(a, s, t) {
      var barIdx = Math.floor(s / BAR_STEPS) % BARS.length, st = s % BAR_STEPS;
      var B = BARS[barIdx], sec = B.sec.n, c = CH[B.chord];
      var intro = sec === 'intro', tail = sec === 'tail', bridge = sec === 'C';
      // 鼓
      if (bridge) {
        if (st === 0) kick(a, t, 1);
        if (st === 8) snare(a, t, 1);
        if (st % 4 === 2) hat(a, t, 0.8);
      } else {
        if (st === 0 || st === 8 || (!intro && (st === 10 || (st === 14 && B.i % 2 === 1)))) kick(a, t, intro ? 0.7 : 1);
        if (!intro && (st === 4 || st === 12)) snare(a, t, 1);
        if (st % 2 === 0) hat(a, t, st % 4 === 2 ? 1 : 0.55);
        if (tail && B.i === 3 && st >= 12) snare(a, t, 0.5 + (st - 12) * 0.12); // 回到开头前的小过门
      }
      // 贝斯：八分音符八度跳
      if (st % 2 === 0) {
        var bm = c[0] - 12 + ((st / 2) % 2 === 1 ? 12 : 0);
        if (st === 14 && B.i % 2 === 1) bm += 7;
        tone(a, bgmBus, t, STEP * 1.6, 'triangle', mtof(bm), 0, 0.42, 0.006);
      }
      // 琶音：B / C / B2 段
      if (sec === 'B' || sec === 'C' || sec === 'B2') {
        var ct = [c[0] + 12, c[0] + 12 + (c[1] ? 3 : 4), c[0] + 19, c[0] + 24];
        var pat = [0, 1, 2, 3, 2, 1, 2, 3];
        tone(a, bgmBus, t, STEP * 0.9, 'sine', mtof(ct[pat[st % 8]] + 12), 0, 0.07, 0.003);
      }
      // 和弦 stab：intro / tail 反拍
      if ((intro || tail) && (st === 6 || st === 14)) {
        [0, c[1] ? 3 : 4, 7].forEach(function (iv) { tone(a, bgmBus, t, STEP * 1.5, 'pulse', mtof(c[0] + 24 + iv), 0, 0.05, 0.004); });
      }
      // 主旋律：A / B / C / B2 段，八分音符
      if (!intro && !tail && st % 2 === 0) {
        var mel = genMelody(B.sec)[B.i], note = mel[st / 2];
        if (note && note > 0) {
          var len = 1;
          for (var k = st / 2 + 1; k < 8 && mel[k] === -1; k++) len++;
          var dur = STEP * 2 * len * 0.92, o = a.createOscillator(), g = a.createGain();
          o.setPeriodicWave(pulseWave); o.frequency.setValueAtTime(mtof(note), t);
          if (len > 1) { o.frequency.setValueAtTime(mtof(note), t + 0.12); o.frequency.linearRampToValueAtTime(mtof(note) * 1.006, t + dur); }
          g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(sec === 'B2' ? 0.12 : 0.1, t + 0.008);
          g.gain.exponentialRampToValueAtTime(0.06, t + 0.09); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
          o.connect(g); g.connect(leadBus); o.start(t); o.stop(t + dur + 0.05);
          // B2 加一个高八度的柔和叠奏
          if (sec === 'B2') tone(a, leadBus, t, dur, 'sine', mtof(note + 12), 0, 0.035, 0.01);
        }
      }
    }
    function pump() {
      if (!actx || !on) return;
      if (actx.state !== 'running') return;
      var horizon = actx.currentTime + 0.18;
      if (nextT < actx.currentTime) nextT = actx.currentTime + 0.01; // 刚解锁 / 后台回来：立刻从当前拍接上
      while (nextT < horizon) {
        scheduleStep(actx, step, nextT);
        step = (step + 1) % (BARS.length * BAR_STEPS);
        nextT += STEP;
      }
    }
    function level() { return duck ? DUCK_VOL : VOL; }
    return {
      start: function () {
        if (on || !actx || !musicOn) return;
        buses(actx);
        on = true; nextT = actx.currentTime + 0.01;
        if (!started) { step = START_STEP; started = true; }
        bgmBus.gain.cancelScheduledValues(actx.currentTime);
        bgmBus.gain.setValueAtTime(0.0001, actx.currentTime);
        bgmBus.gain.exponentialRampToValueAtTime(level(), actx.currentTime + 0.25);
        timer = setInterval(pump, 30); pump();
      },
      stop: function () {
        on = false; clearInterval(timer); timer = 0;
        if (actx && bgmBus) { bgmBus.gain.cancelScheduledValues(actx.currentTime); bgmBus.gain.setTargetAtTime(0.0001, actx.currentTime, 0.05); }
      },
      duck: function (d) {
        duck = !!d;
        if (actx && bgmBus && on) { bgmBus.gain.cancelScheduledValues(actx.currentTime); bgmBus.gain.setTargetAtTime(level(), actx.currentTime, 0.35); }
      },
      kick: function () { if (on) pump(); },
      lengthSec: function () { return BARS.length * BAR_STEPS * STEP; }
    };
  })();

  function syncSettingsSoundUi() {
    var swMusic = $('swMusic');
    var swSfx = $('swSfx');
    if (swMusic) {
      swMusic.classList.toggle('on', !!musicOn);
      swMusic.setAttribute('aria-pressed', musicOn ? 'true' : 'false');
    }
    if (swSfx) {
      swSfx.classList.toggle('on', !!sfxOn);
      swSfx.setAttribute('aria-pressed', sfxOn ? 'true' : 'false');
    }
  }
  function applySoundMix() {
    var any = soundAnyOn();
    try {
      localStorage.setItem(MUSIC_KEY, musicOn ? '1' : '0');
      localStorage.setItem(SFX_KEY, sfxOn ? '1' : '0');
      localStorage.setItem(MUTE_KEY, any ? '0' : '1');
    } catch (e) {}
    var mb = $('muteBtn');
    if (mb) mb.classList.toggle('muted', !any);
    if (actx && master) master.gain.setTargetAtTime(any ? 0.9 : 0, actx.currentTime, 0.04);
    if (musicOn) audio(); else BGM.stop();
    syncSettingsSoundUi();
  }
  function setMusicOn(on) { musicOn = !!on; applySoundMix(); }
  function setSfxOn(on) { sfxOn = !!on; applySoundMix(); }
  function setMuted(m) {
    var off = !!m;
    musicOn = !off;
    sfxOn = !off;
    applySoundMix();
  }
  document.addEventListener('visibilitychange', function () {
    if (!actx) return;
    if (document.hidden) actx.suspend(); else if (soundAnyOn()) actx.resume();
  });
  function vib(type) { if (Cap && Cap.vibrate) Cap.vibrate.short(type); else if (navigator.vibrate) { try { navigator.vibrate(type === 'heavy' ? 30 : 12); } catch (e) {} } }

  /* ───────── 存储 ───────── */
  var STORE_KEY = 'cut-just-right:bests'; // { cake: { fair, date }, ... }
  function storeGet() {
    var p = Cap && Cap.storage ? Cap.storage.get(STORE_KEY) : Promise.resolve((function () { try { return localStorage.getItem(STORE_KEY); } catch (e) { return null; } })());
    return p.then(function (s) { try { return s ? JSON.parse(s) : null; } catch (e) { return null; } }).catch(function () { return null; });
  }
  function storeSet(obj) {
    var s = JSON.stringify(obj);
    if (Cap && Cap.storage) return Cap.storage.set(STORE_KEY, s);
    try { localStorage.setItem(STORE_KEY, s); } catch (e) {}
    return Promise.resolve(true);
  }

  /* ───────── 排行榜（Playbook §6 · 最高公平度 · 日/周/总） ───────── */
  var LEADERBOARD = { enabled: true, board: 1 };
  var RANK_PERIODS = ['day', 'week', 'all'];
  var RANK_LIST_SIZE = 100;
  var RANK_TOAST_MIN_MS = 8000;
  var RANK_JUMP_KEY = 'cut-just-right:rank-jump';
  var PODIUM_TAGS = ['端水王座', '人形天平', '稳手切糕'];
  var rankPeriod = 'all';
  var rankUiOn = false;
  var rankBusy = false;
  var lastKnownRank = 0;
  var lastRankToastAt = 0;
  var rankJumpPollTimer = 0;
  var rankUpHideTimer = 0;
  var boardCloseTimer = 0;
  var lastBoardMine = null;
  var lastRankPosterUrl = '';
  var rankShareCloseTimer = 0;

  function bestFairAcross() {
    var max = 0, id;
    for (id in bests) {
      if (!bests.hasOwnProperty(id) || !bests[id]) continue;
      var f = +bests[id].fair || 0;
      if (f > max) max = f;
    }
    return max;
  }

  function loadRankJumpState() {
    try {
      var raw = JSON.parse(localStorage.getItem(RANK_JUMP_KEY) || '{}');
      lastKnownRank = Math.max(0, Math.floor(Number(raw.rank) || 0));
      lastRankToastAt = Math.max(0, Math.floor(Number(raw.toastAt) || 0));
    } catch (e) { lastKnownRank = 0; lastRankToastAt = 0; }
  }

  function saveRankJumpState() {
    try {
      localStorage.setItem(RANK_JUMP_KEY, JSON.stringify({ rank: lastKnownRank, toastAt: lastRankToastAt }));
    } catch (e) {}
  }

  function setRankUiVisible(on) {
    /* 入口常显；无权限仍可打开空榜 */
    rankUiOn = !!LEADERBOARD.enabled;
    var btn = $('rankBtn');
    if (btn) {
      btn.classList.remove('hidden');
      var lab = btn.querySelector('span');
      if (lab) lab.textContent = '端水榜';
      btn.setAttribute('aria-label', '端水榜');
      btn.setAttribute('title', '端水榜');
    }
  }

  function periodTip(period) {
    if (period === 'day') return '今日最高公平度 · 使用小红书昵称';
    if (period === 'week') return '本周最高公平度 · 使用小红书昵称';
    return '历史最高公平度 · 使用小红书昵称';
  }

  function formatFairScore(n) {
    var v = Math.round((+n || 0) * 10) / 10;
    return (v % 1 === 0 ? v.toFixed(0) : v.toFixed(1)) + '%';
  }

  function escapeHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function minePayload(mine) {
    if (!mine) return null;
    return (mine.data && typeof mine.data === 'object') ? mine.data : mine;
  }

  /** 精确名次：1–500；OVER_LIMIT / 无成绩 / 未返回 → 0（本人条不写名次） */
  function exactMineRank(mine) {
    var d = minePayload(mine);
    if (!d) return 0;
    var status = d.status ? String(d.status) : '';
    if (status === 'OVER_LIMIT' || status === 'NO_SCORE' || status === 'NOT_PARTICIPATING') return 0;
    var r = Math.floor(Number(d.rank) || 0);
    return (r >= 1 && r <= 500) ? r : 0;
  }

  function mineScoreOf(mine) {
    var d = minePayload(mine);
    return d ? (+d.score || 0) : 0;
  }

  function isMineRow(row, mine, pos) {
    var d = minePayload(mine);
    if (!d || !row) return false;
    var a = row.userId || row.user_id;
    var b = d.userId || d.user_id;
    if (a && b && String(a) === String(b)) return true;
    var mr = exactMineRank(mine);
    return mr > 0 && mr === +pos;
  }

  function podiumTagHtml(pos) {
    var i = (+pos | 0) - 1;
    if (i < 0 || i > 2) return '';
    return '<span class="podium-tag p' + (i + 1) + '">' + PODIUM_TAGS[i] + '</span>';
  }

  function syncPeriodTabs() {
    var root = $('boardPeriods');
    if (!root) return;
    var btns = root.querySelectorAll('[data-period]');
    for (var i = 0; i < btns.length; i++) {
      var on = btns[i].getAttribute('data-period') === rankPeriod;
      btns[i].classList.toggle('is-on', on);
      btns[i].setAttribute('aria-selected', on ? 'true' : 'false');
    }
    var tip = $('boardTip');
    if (tip) tip.textContent = periodTip(rankPeriod);
  }

  function openBoard() {
    if (!LEADERBOARD.enabled) return;
    var ov = $('boardOv');
    if (!ov) return;
    if (boardCloseTimer) { clearTimeout(boardCloseTimer); boardCloseTimer = 0; }
    ov.classList.remove('closing');
    ov.classList.add('show');
    document.body.classList.add('is-rank-board');
    ov.setAttribute('aria-hidden', 'false');
    syncPeriodTabs();
    if (!rankCapabilityOk()) {
      var listEl = $('boardList');
      if (listEl) listEl.innerHTML = '<li class="board-empty">暂无榜单数据<small>当前未授权或暂不可用</small></li>';
      var mine = $('boardMine');
      if (mine) mine.textContent = '端水榜 · 暂不可用';
      return;
    }
    renderBoard(true);
    loadRank(false).then(function () { renderBoard(false); });
  }

  function closeBoard() {
    var ov = $('boardOv');
    if (!ov || !ov.classList.contains('show') || ov.classList.contains('closing')) return;
    ov.classList.add('closing');
    ov.setAttribute('aria-hidden', 'true');
    if (boardCloseTimer) clearTimeout(boardCloseTimer);
    boardCloseTimer = setTimeout(function () {
      boardCloseTimer = 0;
      ov.classList.remove('show', 'closing');
      document.body.classList.remove('is-rank-board');
    }, 280);
  }

  function setRankPeriod(period) {
    if (RANK_PERIODS.indexOf(period) < 0 || period === rankPeriod) return;
    rankPeriod = period;
    syncPeriodTabs();
    renderBoard(true);
    loadRank(false).then(function () { renderBoard(false); });
  }

  function hideRankUpBanner() {
    var el = $('rankUpBanner');
    if (!el) return;
    el.classList.remove('show');
    el.setAttribute('aria-hidden', 'true');
    if (rankUpHideTimer) { clearTimeout(rankUpHideTimer); rankUpHideTimer = 0; }
  }

  function showRankUpBanner(rank) {
    var el = $('rankUpBanner');
    var name = $('rankUpName');
    if (!el || !name) return;
    name.textContent = '当前第 ' + rank + ' 名';
    el.classList.add('show');
    el.setAttribute('aria-hidden', 'false');
    if (rankUpHideTimer) clearTimeout(rankUpHideTimer);
    rankUpHideTimer = setTimeout(hideRankUpBanner, 2200);
  }

  /** §6.5：仅总榜；首次不弹；上升超过 1 名且间隔 ≥8s */
  function maybeNotifyRankJump(rank) {
    rank = Math.max(0, Math.floor(Number(rank) || 0));
    if (rank <= 0) return;
    if (lastKnownRank <= 0) {
      lastKnownRank = rank;
      saveRankJumpState();
      return;
    }
    var jumped = lastKnownRank - rank;
    if (rank <= RANK_LIST_SIZE && jumped > 1 && Date.now() - lastRankToastAt >= RANK_TOAST_MIN_MS) {
      lastRankToastAt = Date.now();
      showRankUpBanner(rank);
    }
    lastKnownRank = rank;
    saveRankJumpState();
  }

  function pollMyRankForJump() {
    if (!LEADERBOARD.enabled || !Cap || !Cap.rank || Cap.rank.isDenied()) return;
    if (!Cap.rank.isAvailable || !Cap.rank.isAvailable()) return;
    Cap.rank.load('all', LEADERBOARD.board, true).then(function (pack) {
      if (pack) maybeNotifyRankJump(exactMineRank(pack.mine));
    }).catch(function () {});
  }

  function scheduleRankJumpPoll() {
    if (rankJumpPollTimer) return;
    rankJumpPollTimer = setTimeout(function () {
      rankJumpPollTimer = 0;
      pollMyRankForJump();
    }, 1200);
  }

  function submitScore(score) {
    if (!LEADERBOARD.enabled || !Cap || !Cap.rank) return Promise.resolve(null);
    return Cap.rank.submit(Math.round(score * 10) / 10, LEADERBOARD.board).then(function (res) {
      scheduleRankJumpPoll();
      return res;
    });
  }

  function loadRank(force) {
    if (!LEADERBOARD.enabled || !Cap || !Cap.rank || Cap.rank.isDenied()) {
      setRankUiVisible(false);
      return Promise.resolve(null);
    }
    if (!Cap.rank.isAvailable || !Cap.rank.isAvailable()) {
      setRankUiVisible(false);
      return Promise.resolve(null);
    }
    if (rankBusy) return Promise.resolve(null);
    rankBusy = true;
    return Cap.rank.load(rankPeriod, LEADERBOARD.board, !!force).then(function (pack) {
      rankBusy = false;
      setRankUiVisible(true);
      // 跃迁只比对总榜，切换日/周不误弹
      if (rankPeriod === 'all' && pack) maybeNotifyRankJump(exactMineRank(pack.mine));
      if (rankPeriod === 'day' && pack && pack.mine) {
        var dr = exactMineRank(pack.mine);
        if (dr > 0 && (foodDayRankBest == null || dr < foodDayRankBest)) {
          foodDayRankBest = dr;
          saveFoodProgress();
          tryFoodProgressGrant(true);
        }
      }
      return pack;
    }).catch(function () {
      rankBusy = false;
      if (Cap.rank.isDenied()) setRankUiVisible(false);
      return null;
    });
  }

  function fillMyRankBar(mine) {
    lastBoardMine = mine || null;
    var bar = $('myRankBar');
    if (!bar) return;
    var score = mineScoreOf(mine);
    if (rankPeriod === 'all' && bestFairAcross() > score) score = bestFairAcross();
    var rank = exactMineRank(mine);
    if (rank > 0) {
      bar.textContent = '我的排名：第 ' + rank + ' 名 · ' + formatFairScore(score);
    } else if (score > 0) {
      bar.textContent = '我的成绩：' + formatFairScore(score);
    } else {
      bar.textContent = '切一刀再来看成绩';
    }
  }

  function periodLabel(period) {
    if (period === 'day') return '日榜';
    if (period === 'week') return '周榜';
    return '总榜';
  }

  function mineNickname(mine) {
    var d = minePayload(mine);
    if (!d) return '端水侠';
    var n = (typeof d.nickname === 'string' && d.nickname.trim())
      || (typeof d.nickName === 'string' && d.nickName.trim())
      || '';
    return n || '端水侠';
  }

  /** 名次档位：越靠前越华丽；符号贴合端水，不用金银铜 */
  function rankPosterTier(rank) {
    rank = Math.floor(Number(rank) || 0);
    if (rank === 1) return { id: 1, title: PODIUM_TAGS[0], accent: '#ff6f8f', glow: true, scale: 1 };
    if (rank === 2) return { id: 2, title: PODIUM_TAGS[1], accent: '#e2b000', glow: false, scale: 0.92 };
    if (rank === 3) return { id: 3, title: PODIUM_TAGS[2], accent: '#2f9d78', glow: false, scale: 0.88 };
    if (rank >= 4 && rank <= 10) return { id: 10, title: '十强刀客', accent: '#ff9f6e', glow: false, scale: 0.82 };
    if (rank > 10) return { id: 100, title: '', accent: '#8a6352', glow: false, scale: 0.78 };
    return { id: 0, title: '我的战绩', accent: '#ff6f8f', glow: false, scale: 0.8 };
  }

  function buildRankSharePayload(mine) {
    var score = mineScoreOf(mine);
    if (rankPeriod === 'all' && bestFairAcross() > score) score = bestFairAcross();
    if (!(score > 0) && bestFairAcross() > 0) score = bestFairAcross();
    var rank = exactMineRank(mine);
    var tier = rankPosterTier(rank);
    var nick = mineNickname(mine);
    var period = periodLabel(rankPeriod);
    // 人话叙事：我在××干什么 → 拿了第×名 → 成绩是多少
    var actionLine = '我在「端水大师」里切食物';
    var rankLine = rank > 0
      ? ('拿了' + period + '第 ' + rank + ' 名')
      : ('刷出了自己的最好成绩');
    var scoreLabel = '切得均匀程度';
    var scoreHint = '把一份食物切成 8 块，越平均分数越高';
    var caption = rank > 0
      ? (actionLine + '，' + rankLine + '，均匀度 ' + formatFairScore(score) + '。你也来切一刀比比？')
      : (actionLine + '，均匀度拿到 ' + formatFairScore(score) + '。你也来试试？');
    var emotion = rank === 1
      ? '第 1 名到手了，快来围观'
      : rank > 0
        ? (rankLine + '，晒给你看')
        : '这手切功拿出来晒晒';
    return {
      toolName: '端水大师',
      period: period,
      periodKey: rankPeriod,
      rank: rank,
      actionLine: actionLine,
      rankLine: rankLine,
      score: score,
      scoreText: formatFairScore(score),
      scoreLabel: scoreLabel,
      scoreHint: scoreHint,
      nickname: nick,
      tier: tier,
      caption: caption,
      emotion: emotion,
      search: '小红书 🔍 搜索 端水大师'
    };
  }

  /** 榜海报：统一庆祝底 + App 图标 + 奖牌（不挡字）+ 人话文案 */
  var RANK_ASSET_BASE = './assets/rank-poster/';
  var rankAssetCache = {};
  var rankAssetWait = null;

  function medalKey(tier) {
    // 软萌贴纸徽章，不用金属奖牌
    if (tier.id === 1) return 'badge-1.png';
    if (tier.id === 2) return 'badge-2.png';
    if (tier.id === 3) return 'badge-3.png';
    return 'badge-n.png';
  }

  function loadRankAssets() {
    if (rankAssetWait) return rankAssetWait;
    var files = [
      'rank-bg-celebrate.jpg', 'app-icon.png',
      'badge-1.png', 'badge-2.png', 'badge-3.png', 'badge-n.png'
    ];
    rankAssetWait = Promise.all(files.map(function (name) {
      return new Promise(function (resolve) {
        if (rankAssetCache[name] && rankAssetCache[name].complete) {
          resolve(rankAssetCache[name]);
          return;
        }
        var im = new Image();
        im.onload = function () { rankAssetCache[name] = im; resolve(im); };
        im.onerror = function () { resolve(null); };
        im.src = RANK_ASSET_BASE + name;
      });
    })).then(function () { return rankAssetCache; });
    return rankAssetWait;
  }

  function drawCoverImage(c, img, x, y, w, h) {
    if (!img || !img.width) return false;
    var ir = img.width / img.height, rr = w / h;
    var sx = 0, sy = 0, sw = img.width, sh = img.height;
    if (ir > rr) { sw = img.height * rr; sx = (img.width - sw) / 2; }
    else { sh = img.width / rr; sy = (img.height - sh) / 2; }
    c.drawImage(img, sx, sy, sw, sh, x, y, w, h);
    return true;
  }

  function drawImageFit(c, img, x, y, w, h) {
    if (!img || !img.width) return false;
    var ir = img.width / img.height, rr = w / h;
    var dw = w, dh = h, dx = x, dy = y;
    if (ir > rr) { dh = w / ir; dy = y + (h - dh) / 2; }
    else { dw = h * ir; dx = x + (w - dw) / 2; }
    c.drawImage(img, dx, dy, dw, dh);
    return true;
  }

  function roundRectImage(c, img, x, y, size, radius, bw) {
    if (!img || !img.width) return;
    c.save();
    roundRect(c, x, y, size, size, radius);
    c.clip();
    drawCoverImage(c, img, x, y, size, size);
    c.restore();
    if (bw) {
      roundRect(c, x, y, size, size, radius);
      c.lineWidth = bw; c.strokeStyle = '#5b3a2e'; c.stroke();
    }
  }

  function renderRankPoster(data) {
    var W = 750, H = 1000, scale = 2;
    var cvs = document.createElement('canvas');
    cvs.width = W * scale; cvs.height = H * scale;
    var c = cvs.getContext('2d');
    c.scale(scale, scale);
    var tier = data.tier || rankPosterTier(data.rank);
    var hasRank = data.rank > 0;
    var score = +data.score || 0;
    var scoreText = data.scoreText || formatFairScore(score);
    var ink = '#5b3a2e';
    var bg = rankAssetCache['rank-bg-celebrate.jpg'];
    var icon = rankAssetCache['app-icon.png'];
    var medal = rankAssetCache[medalKey(tier)];

    // 统一庆祝背景（撒花）
    if (!drawCoverImage(c, bg, 0, 0, W, H)) {
      c.fillStyle = '#fff1e4'; c.fillRect(0, 0, W, H);
    }
    // 轻微蒙层，保字可读
    c.fillStyle = 'rgba(255,248,239,.28)';
    c.fillRect(0, 0, W, H);

    // 顶：更大圆角矩形 App 图标 + 贴纸风工具名
    var iconSize = 112;
    var toolTitle = data.toolName || '端水大师';
    roundRectImage(c, icon, 40, 36, iconSize, 28, 4);
    // stickerText 默认居中；这里按左对齐手绘一版贴纸字
    (function () {
      var tx = 40 + iconSize + 28;
      var ty = 36 + iconSize / 2 + 18;
      var size = 48;
      c.save();
      c.font = '900 ' + size + 'px "PingFang SC", "Helvetica Neue", sans-serif';
      c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.lineJoin = 'round';
      c.fillStyle = ink; c.fillText(toolTitle, tx, ty + size * 0.08);
      c.lineWidth = size * 0.22; c.strokeStyle = ink; c.strokeText(toolTitle, tx, ty + size * 0.08);
      c.lineWidth = size * 0.12; c.strokeStyle = '#fff'; c.strokeText(toolTitle, tx, ty);
      c.fillStyle = '#ff6f8f'; c.fillText(toolTitle, tx, ty);
      c.restore();
    })();

    // 奖牌
    drawImageFit(c, medal, (W - 250) / 2, 140, 250, 250);

    // 叙事文案：我在××干什么 → 拿了第×名 → 成绩
    c.textAlign = 'center';
    c.fillStyle = ink;
    c.font = '800 30px "PingFang SC", sans-serif';
    c.fillText(data.actionLine || '我在「端水大师」里切食物', W / 2, 430);

    c.font = '900 48px "PingFang SC", sans-serif';
    c.fillText(data.rankLine || (hasRank ? ('拿了' + (data.period || '总榜') + '第 ' + data.rank + ' 名') : '刷出了最好成绩'), W / 2, 495);

    c.font = '800 26px "PingFang SC", sans-serif';
    c.fillStyle = '#8a6352';
    c.fillText(data.scoreLabel || '切得均匀程度', W / 2, 545);
    var good = score >= 85;
    (function () {
      var size = 96;
      c.save();
      c.font = '900 ' + size + 'px "PingFang SC", "Helvetica Neue", sans-serif';
      while (size > 28 && c.measureText(String(scoreText)).width > W - 96) {
        size -= 2;
        c.font = '900 ' + size + 'px "PingFang SC", "Helvetica Neue", sans-serif';
      }
      c.restore();
      stickerText(c, scoreText, W / 2, 660, size, good ? '#ff2f62' : score >= 60 ? '#ff8a2b' : '#6e6688', ink);
    })();
    c.fillStyle = '#8a6352';
    c.font = '700 22px "PingFang SC", sans-serif';
    c.fillText(data.scoreHint || '把一份食物切成 8 块，越平均分数越高', W / 2, 715);

    roundRect(c, 110, 760, W - 220, 56, 16);
    c.fillStyle = ink; c.fill();
    c.fillStyle = '#fff8ef'; c.font = '800 20px "PingFang SC", sans-serif';
    c.textBaseline = 'middle';
    c.fillText(data.search || '小红书 🔍 搜索 端水大师', W / 2, 788);

    c.fillStyle = '#8a6352';
    c.font = '700 20px "PingFang SC", sans-serif';
    c.textBaseline = 'alphabetic';
    c.fillText('你也来切一刀，比比谁更均匀', W / 2, 850);

    // jpeg：大 png 挂评论草稿时，客户端常关工具却不拉起评论区
    lastRankPosterUrl = cvs.toDataURL('image/jpeg', 0.88);
    return lastRankPosterUrl;
  }

  function openRankShare() {
    var payload = buildRankSharePayload(lastBoardMine);
    if (!(payload.score > 0)) {
      toast('切一刀再来晒排名');
      return;
    }
    function show() {
      var url = renderRankPoster(payload);
      var ov = $('rankShareOv');
      var img = $('rankShareImg');
      var title = $('rankShareTitle');
      var cap = $('rankShareCaption');
      if (!ov || !img) return;
      if (rankShareCloseTimer) { clearTimeout(rankShareCloseTimer); rankShareCloseTimer = 0; }
      img.src = url;
      if (title) title.textContent = payload.emotion;
      if (cap) cap.textContent = payload.caption;
      ov.classList.remove('closing');
      ov.classList.add('show');
      ov.setAttribute('aria-hidden', 'false');
    }
    loadRankAssets().then(show).catch(show);
  }

  function closeRankShare() {
    var ov = $('rankShareOv');
    if (!ov) return;
    if (rankShareCloseTimer) { clearTimeout(rankShareCloseTimer); rankShareCloseTimer = 0; }
    ov.classList.remove('show', 'closing');
    ov.setAttribute('aria-hidden', 'true');
  }

  function rankShareText() {
    var payload = buildRankSharePayload(lastBoardMine);
    return payload.caption;
  }

  function shareRankToComment() {
    if (!lastRankPosterUrl) { openRankShare(); return; }
    var data = lastRankPosterUrl;
    if (!data) { toast('生成海报失败'); return; }
    var text = rankShareText();
    var snap = { page: 'rank', period: rankPeriod, rank: exactMineRank(lastBoardMine) };
    var mt = window.xhs && window.xhs.miniTool;
    // 评论区只走 interactionOpenApi(post_comment)，绝不走 postNote；关小工具是官方预期
    function invokeComment(payload, saveToAlbum) {
      if (Cap && typeof Cap.call === 'function') {
        return Cap.call('interactionOpenApi', { payload: payload, saveToAlbum: !!saveToAlbum });
      }
      if (mt && typeof mt.interactionOpenApi === 'function') {
        return Promise.resolve(mt.interactionOpenApi({ payload: payload, saveToAlbum: !!saveToAlbum }));
      }
      return Promise.reject(new Error('interactionOpenApi:unsupported'));
    }
    if (!(Cap && typeof Cap.call === 'function') && !(mt && typeof mt.interactionOpenApi === 'function')) {
      toast('当前预览不支持发评论，请先存图或发笔记', 2200);
      return;
    }
    var write = Cap && Cap.toTempPath ? Cap.toTempPath(data) : Promise.resolve('');
    write.then(function (path) {
      var payload = { action: 'post_comment', content: text };
      var hasMedia = !!path;
      if (hasMedia) payload.media_bean = [{ media_type: 'image', cover_image_url: path }];
      try {
        var s = JSON.stringify(snap);
        if (s && s.length <= 2048) payload.miniToolSnapshotInfo = s;
      } catch (e) {}
      return invokeComment(payload, hasMedia);
    }).then(function () { vib('light'); })
      .catch(function () { toast('拉起评论区失败，可先存图或发笔记', 2200); });
  }

  function shareRankToNote() {
    if (!lastRankPosterUrl) openRankShare();
    var data = lastRankPosterUrl;
    if (!data) { toast('生成海报失败'); return; }
    var text = rankShareText();
    var title = (function () {
      var p = buildRankSharePayload(lastBoardMine);
      var t = p.rank > 0
        ? ('端水大师' + p.period + '第' + p.rank + '名')
        : ('端水大师公平度' + p.scoreText);
      return t.slice(0, 20);
    })();
    var mt = window.xhs && window.xhs.miniTool;
    var opts = { dataUrl: data, title: title, content: text };
    // 发笔记必须走 postNote
    if (Cap && Cap.note && typeof Cap.note.post === 'function') {
      Cap.note.post(opts)
        .then(function () { vib('light'); toast('已打开发布页', 1800); })
        .catch(function (err) { toast(Cap.note.hint ? Cap.note.hint(err) : '打开发布页失败', 2200); });
      return;
    }
    if (Cap && typeof Cap.postNote === 'function') {
      Promise.resolve(Cap.postNote(opts))
        .then(function () { vib('light'); toast('已打开发布页', 1800); })
        .catch(function () { toast('打开发布页失败', 2200); });
      return;
    }
    function sendPostNote(url) {
      var payload = { title: title, content: text, pageType: 'photo_publish' };
      if (url) payload.mediaInfo = { image_resources: [{ url: url }] };
      if (Cap && typeof Cap.call === 'function') return Cap.call('postNote', payload);
      if (mt && typeof mt.postNote === 'function') return Promise.resolve(mt.postNote(payload));
      return Promise.reject(new Error('postNote:unsupported'));
    }
    if ((Cap && typeof Cap.call === 'function') || (mt && typeof mt.postNote === 'function')) {
      var write = Cap && Cap.toTempPath ? Cap.toTempPath(data) : Promise.resolve('');
      write.then(function (path) { return sendPostNote(path || data); })
        .then(function () { vib('light'); toast('已打开发布页', 1800); })
        .catch(function () { toast('打开发布页失败', 2200); });
      return;
    }
    try {
      var file = dataUrlToFile(data, '端水大师-榜战报.jpg');
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        navigator.share({ files: [file], text: text }).catch(function () {});
        return;
      }
    } catch (e) {}
    var a = document.createElement('a');
    a.href = data; a.download = '端水大师-榜战报.jpg';
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    toast('图片已保存，去小红书发布吧', 2200);
  }

  function saveRankPoster() {
    /* 无 bridge 时的浏览器兜底（有 bridge 时由 click 字面回调直接 saveImageToPhotosAlbum） */
    if (!lastRankPosterUrl) openRankShare();
    var data = lastRankPosterUrl;
    if (!data) { toast('生成海报失败'); return; }
    var a = document.createElement('a');
    a.href = data; a.download = '端水大师-榜战报.png';
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    toast('图片已生成');
  }

  function renderBoard(loading) {
    var listEl = $('boardList');
    var bar = $('myRankBar');
    if (!listEl || !bar) return;
    if (loading) {
      listEl.innerHTML = '<li class="board-empty">加载中…</li>';
      return;
    }
    if (!Cap || !Cap.rank || Cap.rank.isDenied() || (Cap.rank.isAvailable && !Cap.rank.isAvailable())) {
      listEl.innerHTML = '<li class="board-empty">排行榜暂不可用<small>需授权头像昵称；失败已降级隐藏入口</small></li>';
      bar.textContent = '授权后可上榜';
      setRankUiVisible(false);
      return;
    }
    Cap.rank.load(rankPeriod, LEADERBOARD.board, false).then(function (pack) {
      if (!pack) {
        listEl.innerHTML = '<li class="board-empty">暂时拉不到榜<small>稍后再试</small></li>';
        fillMyRankBar(null);
        return;
      }
      fillMyRankBar(pack.mine);
      var list = pack.list || [];
      if (!list.length) {
        listEl.innerHTML = '<li class="board-empty">榜上还空着<small>你来当第一刀？</small></li>';
        return;
      }
      var html = '';
      var limit = Math.min(list.length, RANK_LIST_SIZE);
      for (var i = 0; i < limit; i++) {
        var row = list[i] || {};
        var nick = (typeof row.nickname === 'string' && row.nickname.trim())
          || (typeof row.nickName === 'string' && row.nickName.trim())
          || '端水侠';
        var score = +row.score || 0;
        var pos = Math.floor(Number(row.rank) || (i + 1));
        var me = isMineRow(row, pack.mine, pos);
        var podium = (pos >= 1 && pos <= 3) ? (' podium-' + pos) : '';
        html += '<li class="' + (me ? 'me' : '') + podium + '">' +
          '<span class="rank">#' + pos + '</span>' +
          '<span class="name-cell">' +
            podiumTagHtml(pos) +
            (me ? '<span class="me-tag">我</span>' : '') +
            '<span class="name">' + escapeHtml(nick) + '</span>' +
          '</span>' +
          '<span class="score">' + formatFairScore(score) + '</span></li>';
      }
      listEl.innerHTML = html;
    }).catch(function () {
      listEl.innerHTML = '<li class="board-empty">加载失败<small>稍后再试</small></li>';
      if (Cap.rank && Cap.rank.isDenied()) setRankUiVisible(false);
    });
  }

  function rankCapabilityOk() {
    return !!(Cap && Cap.rank && !Cap.rank.isDenied() && Cap.rank.isAvailable && Cap.rank.isAvailable());
  }

  function probeRank() {
    if (!LEADERBOARD.enabled) return;
    loadRankJumpState();
    setRankUiVisible(true);
    if (!rankCapabilityOk()) return;
    function armRankUi() {
      setRankUiVisible(true);
      loadRankAssets();
      var localBest = bestFairAcross();
      if (localBest > 0) submitScore(localBest);
      loadRank(true).catch(function () {});
    }
    if (!Cap.ready) {
      armRankUi();
      return;
    }
    Cap.ready('rank').then(function (ok) {
      if (ok || rankCapabilityOk()) armRankUi();
    }).catch(function () {
      if (rankCapabilityOk()) armRankUi();
    });
  }

  /* ───────── 状态 ───────── */
  var cv = $('cv'), ctx = cv.getContext('2d');
  var W = 0, H = 0, DPR = 1, K = 1, CX = 0, CY = 0;
  var MAX_CUTS = 6, TARGET = 8;
  var qs = String(location.search || '');
  var forced = (qs.match(/food=(\w+)/) || [])[1];
  // 每种食物的配料布局固定（按食物 id 定种子），不随日期变化
  var food = FOODS[forced] || FOODS[FOOD_ORDER[0]];
  var seed = hashStr('cut-just-right:' + food.id);
  var toppings = genToppings(food, mulberry32(seed));
  var foodTop = null;
  var phase = 'start';
  var pieces = [];
  var cuts = 0;
  var T = 0;
  var wob = { amp: 1.3, x: 0, y: 0, sx: 1, sy: 1 };
  var drag = null;
  var trails = [], parts = [], floats = [];
  var weigh = null, result = null, bests = {};
  var CY_T = 0, viewS = 1;
  var safeTopPx = 0, safeBottomPx = 0;
  function readSafeArea() {
    var cs = getComputedStyle(document.documentElement);
    safeTopPx = parseFloat(cs.getPropertyValue('--safe-top')) || 0;
    safeBottomPx = parseFloat(cs.getPropertyValue('--safe-bottom')) || 0;
  }
  /** 容器顶部原生胶囊（返回 / 更多 / 分享）会盖住页面按钮，按它的下沿抬高安全区 */
  function syncTopInset() {
    if (!Cap || !Cap.window || !Cap.window.get) return;
    Promise.resolve(Cap.window.get()).then(function (res) {
      var info = res && res.safeArea ? res : (res && res.data);
      if (!info) return;
      var safe = info.safeArea || {};
      var statusH = Number(safe.top);
      if (!isFinite(statusH)) statusH = Number(info.statusBarHeight);
      if (!isFinite(statusH)) statusH = 0;

      // 菜单按钮绝对下沿（坐标为整屏绝对坐标）
      var bottom = statusH, found = false;
      var btns = info.menuButtons || {};
      if (isFinite(Number(btns.bottom))) { bottom = Math.max(bottom, Number(btns.bottom)); found = true; }
      var keys = ['back', 'me', 'share', 'more', 'close', 'expand', 'capsule'];
      for (var i = 0; i < keys.length; i++) {
        var r = btns[keys[i]];
        if (r && isFinite(Number(r.bottom))) { bottom = Math.max(bottom, Number(r.bottom)); found = true; }
      }
      // 容器内但拿不到按钮矩形：按原生胶囊常见高度兜底
      if (!found && (statusH > 0 || window.xhs)) bottom = Math.max(bottom, statusH + 44);

      var top = Math.round(bottom) + 10;
      var cur = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--safe-top')) || 0;
      if (top > cur + 0.5) {
        document.documentElement.style.setProperty('--safe-top', top + 'px');
        readSafeArea(); resize();
      }
    }).catch(function () {});
  }
  /** 游戏区上下边界（避开顶部 HUD 与底部提示/完成按钮） */
  function playArea() {
    var top = 132 + safeTopPx, bottom = H - 116 - safeBottomPx;
    if (bottom - top < 150) { var mid = H / 2; top = mid - 75; bottom = mid + 75; }
    return { top: top, bottom: bottom, cy: (top + bottom) / 2 };
  }
  /** 画面视觉中心（食物 + 砧板整体，略作等距补偿） */
  function playCenter() { return playArea().cy - food.th * K * 0.25; }
  /** 砧板 / 盘子在当前屏幕内完整显示所需的最大比例（K 的单位） */
  function fitK() {
    var area = playArea();
    var availH = area.bottom - area.top;
    var bb = polyBBox(food.poly);
    if (food.plate === 'board') {
      var kW = (W - 20) / (bb.w + 44);            // 砧板宽度
      var kH = availH / Math.max(bb.h + 62, 132); // 砧板高度（含投影）
      return Math.max(0.6, Math.min(kW, kH));
    }
    return Math.max(0.6, Math.min((W - 12) / 250, availH / 250)); // 圆盘直径
  }
  /** 开始页：食物放在标题和选择栏之间，矮屏自动缩小 */
  function startLayout() {
    var small = H < 700;
    var top = safeTopPx + (small ? 118 : 150), bottom = H - safeBottomPx - (small ? 196 : 226);
    var bb = polyBBox(food.poly), R = 100 * K;
    var ext = (food.plate === 'board' ? Math.max(bb.h + 70, 150) * K : R * 2.52) / 2;
    var s0 = Math.min(1, (bottom - top - 8) / (2 * ext));
    var e = ext * s0, cy = playCenter();
    var lo = top + e + 4, hi = bottom - e - 4;
    // 尽量与游戏区同心，避免进入游戏时整体跳动；空间紧张时退回可用区域中间
    cy = lo <= hi ? clamp(cy, lo, hi) : (top + bottom) / 2;
    return { cy: cy, s: s0 };
  }

  function newPiece(polys, x, y) {
    var c = polysCentroid(polys);
    return { polys: polys, c: c, area: polysArea(polys), x: x, y: y, vx: 0, vy: 0, s: 1, vs: 0, flash: 0, delay: 0, ts: 1 };
  }
  function resetRound() {
    var lay = phase === 'start' ? startLayout() : null;
    CY_T = lay ? lay.cy : playCenter();
    CY = CY_T; if (lay) viewS = lay.s;
    pieces = [newPiece([food.poly.slice()], CX, CY)];
    cuts = 0; trails = []; floats = []; weigh = null; result = null; drag = null;
    wob.amp = 2.2;
    updateHud(false);
  }

  function resize() {
    var oldCX = CX, oldCY = CY;
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth; H = window.innerHeight;
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    readSafeArea();
    var R = Math.min(W * 0.4, H * 0.24, 230);
    K = Math.min(R / 100, fitK());
    CX = W / 2; CY_T = phase === 'start' ? H * 0.42 : playCenter();
    if (!CY) CY = CY_T;
    // 游戏中改尺寸：食物跟着新的中心一起挪，保持和砧板对齐
    if (phase === 'play' && pieces.length) {
      var dcy = CY_T - oldCY;
      for (var i = 0; i < pieces.length; i++) { pieces[i].x += CX - oldCX; pieces[i].y += dcy; }
      CY = CY_T;
    }
    foodTop = renderFoodTop(food, toppings, K * DPR, seed);
    if (weigh) layoutWeigh();
  }

  /* ───────── HUD ───────── */
  var pieceNumEl = $('pieceNum'), knivesEl = $('knives'), hintEl = $('hint'), doneBtn = $('doneBtn');
  var toastEl = $('toast'), toastTimer = 0;
  function toast(msg, ms) {
    toastEl.textContent = msg; toastEl.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, ms || 1500);
  }
  function updateHud(bump) {
    var n = pieces.length;
    pieceNumEl.textContent = n;
    var numBox = pieceNumEl.parentNode;
    numBox.classList.toggle('good', n === TARGET);
    if (bump) { numBox.classList.remove('bump'); void numBox.offsetWidth; numBox.classList.add('bump'); }
    var html = '';
    for (var i = 0; i < MAX_CUTS; i++) html += '<span class="knife' + (i < MAX_CUTS - cuts ? '' : ' used') + '"></span>';
    knivesEl.innerHTML = html;
    doneBtn.classList.toggle('disabled', cuts === 0);
    doneBtn.classList.toggle('pulse', n === TARGET || cuts >= MAX_CUTS);
    if (cuts === 0) hintEl.textContent = '划一刀切下去，切出 8 块一样大的';
    else if (cuts >= MAX_CUTS) hintEl.textContent = '刀用完啦，点「完成」称一称';
    else if (n === TARGET) hintEl.textContent = '刚好 8 块！点「完成」称重';
    else if (n > TARGET) hintEl.textContent = '已经超过 8 块了…';
    else hintEl.textContent = '还差 ' + (TARGET - n) + ' 块 · 剩 ' + (MAX_CUTS - cuts) + ' 刀';
  }

  /* ───────── 切 ───────── */
  function toLocal(px, py) {
    return { x: (px - CX - wob.x) / (K * wob.sx), y: (py - CY - wob.y) / (K * wob.sy) };
  }
  function toScreen(lx, ly) { return { x: CX + wob.x + lx * K * wob.sx, y: CY + wob.y + ly * K * wob.sy }; }

  function doCut(a, b) {
    var la = toLocal(a.x, a.y), lb = toLocal(b.x, b.y);
    var dx = lb.x - la.x, dy = lb.y - la.y, len = Math.sqrt(dx * dx + dy * dy);
    if (len < 1e-3) return;
    var d = { x: dx / len, y: dy / len }, nrm = { x: -d.y, y: d.x };
    var next = [], splitCount = 0, born = [];
    for (var i = 0; i < pieces.length; i++) {
      var p = pieces[i], sp = splitPiece(p.polys, la, d);
      if (!sp) { next.push(p); continue; }
      splitCount++;
      for (var s = 0; s < sp.length; s++) {
        var np = newPiece(sp[s], 0, 0);
        np.x = p.x + (np.c.x - p.c.x) * K; np.y = p.y + (np.c.y - p.c.y) * K;
        var ncx = (np.c.x - la.x) * nrm.x + (np.c.y - la.y) * nrm.y;
        var sign = ncx >= 0 ? -1 : 1;
        // 左侧（side>=0）在法线反方向
        np.vx = p.vx - nrm.x * sign * 150; np.vy = p.vy - nrm.y * sign * 150;
        np.s = 0.96; np.vs = 1.2; np.flash = 1;
        next.push(np); born.push(np);
      }
    }
    var A = toScreen(la.x - d.x * 140, la.y - d.y * 140), B = toScreen(la.x + d.x * 140, la.y + d.y * 140);
    if (!splitCount) {
      SFX.whoosh();
      trails.push({ a: A, b: B, t: 0, miss: true });
      toast('切到空气啦，这刀不算');
      return;
    }
    pieces = next; cuts++;
    trails.push({ a: A, b: B, t: 0 });
    wob.amp = 4.2;
    SFX.cut(food.sound); vib('medium');
    // 奶油碎屑沿着切口
    var chord = lineSpan(food.poly, la, d);
    if (chord) {
      for (var k = 0; k < 26; k++) {
        var u = Math.random(), lx = lerp(chord[0].x, chord[1].x, u), ly = lerp(chord[0].y, chord[1].y, u);
        var sp2 = toScreen(lx, ly), side = Math.random() < 0.5 ? -1 : 1;
        parts.push({ x: sp2.x, y: sp2.y, vx: nrm.x * side * (40 + Math.random() * 90) + (Math.random() - 0.5) * 30, vy: nrm.y * side * (40 + Math.random() * 90) - 60 - Math.random() * 80,
          r: 1.6 + Math.random() * 2.6, c: food.crumbs[k % food.crumbs.length], life: 0, max: 0.5 + Math.random() * 0.4, g: 420 });
      }
    }
    // 切开后飘出新块百分比
    var cutTotal = 0;
    for (var ti = 0; ti < pieces.length; ti++) cutTotal += pieces[ti].area;
    for (var fi = 0; fi < born.length; fi++) {
      var fp = piecePct(born[fi].area, cutTotal);
      floats.push({ text: fmtPct(fp), x: born[fi].x, y: born[fi].y - 6, t: 0, fill: pctColor(fp) });
    }
    updateHud(true);
    if (pieces.length === TARGET) { setTimeout(function () { SFX.pop(880); }, 120); }
    if (cuts >= MAX_CUTS) setTimeout(function () { if (phase === 'play') toast('6 刀用完啦'); }, 300);
  }
  function chordOf(P, d) {
    // 直线与半径 100 圆的交点
    var b = P.x * d.x + P.y * d.y, c = P.x * P.x + P.y * P.y - 10000, disc = b * b - c;
    if (disc <= 0) return null;
    var s = Math.sqrt(disc);
    return [{ x: P.x + d.x * (-b - s), y: P.y + d.y * (-b - s) }, { x: P.x + d.x * (-b + s), y: P.y + d.y * (-b + s) }];
  }

  /* ───────── 评分 ───────── */
  var TIERS = [
    [97, '端水大师', '一碗水端得比天平还平'],
    [92, '人形天平', '亲戚看了都说公道'],
    [85, '稳手切糕人', '偶尔手抖，问题不大'],
    [75, '差不多先生', '差不多就行，对吧？'],
    [60, '偏心眼儿', '最大那块是留给自己的吧'],
    [0, '分蛋糕会被打的人', '建议把刀交给别人']
  ];
  function deviation(values, total) {
    // 与 8 等份比：按大小配对，缺的算 0，多的整块算误差
    var sorted = values.slice().sort(function (a, b) { return b - a; });
    var ideal = total / TARGET, dev = 0;
    for (var i = 0; i < Math.max(TARGET, sorted.length); i++) {
      var v = i < sorted.length ? sorted[i] : 0;
      dev += i < TARGET ? Math.abs(v - ideal) : v;
    }
    return dev / total;
  }
  function score() {
    var total = 0, areas = [];
    for (var i = 0; i < pieces.length; i++) { areas.push(pieces[i].area); total += pieces[i].area; }
    var vals = pieces.map(function () { return 0; }), vTotal = 0;
    for (var t = 0; t < toppings.length; t++) {
      var tp = toppings[t]; vTotal += tp.v;
      for (var j = 0; j < pieces.length; j++) if (pointInPolys(tp, pieces[j].polys)) { vals[j] += tp.v; break; }
    }
    var areaScore = Math.max(0, 1 - deviation(areas, total)) * 100;
    var topScore = vTotal ? Math.max(0, 1 - deviation(vals, vTotal) * 0.75) * 100 : areaScore;
    var fair = Math.round((areaScore * 0.8 + topScore * 0.2) * 10) / 10;
    if (pieces.length !== TARGET) fair = Math.min(fair, 59.9);
    var tier = TIERS[TIERS.length - 1];
    for (var k = 0; k < TIERS.length; k++) if (fair >= TIERS[k][0]) { tier = TIERS[k]; break; }
    var grams = areas.map(function (a) { return Math.round(a / total * food.grams); });
    var maxI = 0, minI = 0;
    for (var m = 0; m < grams.length; m++) { if (areas[m] > areas[maxI]) maxI = m; if (areas[m] < areas[minI]) minI = m; }
    var sub = tier[2], n = pieces.length;
    if (n < TARGET) sub = '只切出 ' + n + ' 块，还有 ' + (TARGET - n) + ' 个朋友在挨饿';
    else if (n > TARGET) sub = '切出 ' + n + ' 块，多出来的 ' + (n - TARGET) + ' 块谁吃？';
    return {
      fair: fair, areaScore: Math.round(areaScore * 10) / 10, topScore: Math.round(topScore * 10) / 10,
      title: tier[1], sub: sub, n: n, cuts: cuts, grams: grams, maxI: maxI, minI: minI,
      ratio: areas[minI] > 0 ? areas[maxI] / areas[minI] : 0, toppingVals: vals
    };
  }

  /* ───────── 称重 ───────── */
  function layoutWeigh() {
    var n = weigh.order.length;
    var cols = n <= 4 ? n : n <= 8 ? 4 : n <= 15 ? 5 : 6;
    var rows = Math.ceil(n / cols);
    var top = H * 0.2, bottom = H * 0.86;
    var cellW = (W - 24) / cols, cellH = Math.min((bottom - top) / rows, cellW * 1.45);
    var maxW = 0, maxH = 0;
    for (var i = 0; i < pieces.length; i++) {
      var bb = polysBBox(pieces[i].polys);
      maxW = Math.max(maxW, bb.w); maxH = Math.max(maxH, bb.h + food.th);
    }
    var sc = Math.min(cellW * 0.8 / (maxW * K), cellH * 0.55 / (maxH * K), 1);
    var y0 = (top + bottom) / 2 - rows * cellH / 2;
    weigh.scale = sc; weigh.cellW = cellW; weigh.cellH = cellH;
    for (var j = 0; j < n; j++) {
      var p = pieces[weigh.order[j]];
      var r = Math.floor(j / cols), cIdx = j % cols;
      var inRow = Math.min(cols, n - r * cols);
      var x = W / 2 + (cIdx - (inRow - 1) / 2) * cellW;
      var y = y0 + r * cellH + cellH * 0.42;
      p.tx = x; p.ty = y; p.ts = sc; p.slotY = y0 + r * cellH + cellH * 0.8;
    }
  }
  function startWeigh() {
    if (phase !== 'play' || cuts === 0) return;
    phase = 'weigh';
    result = score();
    var order = pieces.map(function (p, i) { return i; });
    order.sort(function (a, b) {
      var pa = pieces[a].c, pb = pieces[b].c;
      return Math.atan2(pa.x, -pa.y) - Math.atan2(pb.x, -pb.y);
    });
    weigh = { t: 0, order: order, landed: 0 };
    for (var i = 0; i < order.length; i++) { pieces[order[i]].delay = 0.15 + i * 0.09; pieces[order[i]].weighed = false; }
    layoutWeigh();
    $('hud').classList.add('hidden'); $('weighCap').classList.remove('hidden');
    BGM.duck(true);
    SFX.whoosh();
  }

  /* ───────── 结果卡 ───────── */
  var cardCv = $('cardCv');
  var CARD_W = 360, CARD_H = 620;
  function roundRect(c, x, y, w, h, r) {
    c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }
  function washi(c, x, y, w, h, color, rot, text, fs) {
    c.save(); c.translate(x, y); c.rotate(rot);
    c.beginPath();
    var z = 5;
    c.moveTo(-w / 2, -h / 2);
    c.lineTo(w / 2, -h / 2);
    for (var i = 0; i <= z; i++) c.lineTo(w / 2 + (i % 2 ? -3 : 0), -h / 2 + h * i / z);
    c.lineTo(-w / 2, h / 2);
    for (var j = z; j >= 0; j--) c.lineTo(-w / 2 + (j % 2 ? 3 : 0), -h / 2 + h * j / z);
    c.closePath();
    c.fillStyle = color; c.globalAlpha = 0.92; c.fill(); c.globalAlpha = 1;
    c.save(); c.clip();
    c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 3;
    for (var s = -w; s < w; s += 9) { c.beginPath(); c.moveTo(s, -h / 2); c.lineTo(s + h, h / 2); c.stroke(); }
    c.restore();
    if (text) {
      c.fillStyle = '#5b3a2e'; c.font = '800 ' + (fs || 14) + 'px "PingFang SC", sans-serif';
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, 0, 1);
    }
    c.restore();
  }
  function stickerText(c, text, x, y, size, fill, ink) {
    c.save();
    c.font = '900 ' + size + 'px "PingFang SC", "Helvetica Neue", sans-serif';
    c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.lineJoin = 'round';
    c.fillStyle = ink; c.fillText(text, x, y + size * 0.08);
    c.lineWidth = size * 0.2; c.strokeStyle = ink; c.strokeText(text, x, y + size * 0.08);
    c.lineWidth = size * 0.1; c.strokeStyle = '#fff'; c.strokeText(text, x, y);
    c.fillStyle = fill; c.fillText(text, x, y);
    c.restore();
  }
  function renderCard(scale) {
    var r = result, c = cardCv.getContext('2d');
    cardCv.width = CARD_W * scale; cardCv.height = CARD_H * scale;
    c.setTransform(scale, 0, 0, scale, 0, 0);
    // 纸
    c.fillStyle = '#fff8ef'; c.fillRect(0, 0, CARD_W, CARD_H);
    // 顶部格子布
    c.save(); c.beginPath(); c.rect(0, 0, CARD_W, 92); c.clip();
    c.fillStyle = '#ffe9e4'; c.fillRect(0, 0, CARD_W, 92);
    c.fillStyle = 'rgba(240,106,120,.28)';
    for (var gx = 0; gx < CARD_W; gx += 24) c.fillRect(gx, 0, 12, 92);
    for (var gy = 0; gy < 92; gy += 24) c.fillRect(0, gy, CARD_W, 12);
    c.restore();
    // 撕纸边
    c.fillStyle = '#fff8ef'; c.beginPath(); c.moveTo(0, 92);
    for (var tx = 0; tx <= CARD_W; tx += 12) c.lineTo(tx, 86 + ((tx / 12) % 2 ? 7 : 0));
    c.lineTo(CARD_W, 110); c.lineTo(0, 110); c.closePath(); c.fill();
    // 纸纹点点
    var rng = mulberry32(7);
    c.fillStyle = 'rgba(160,120,90,.07)';
    for (var d = 0; d < 160; d++) { c.fillRect(rng() * CARD_W, 100 + rng() * (CARD_H - 100), 1.4, 1.4); }

    washi(c, 98, 30, 150, 30, '#ffb3c4', -0.06, '端水大师', 16);
    washi(c, CARD_W - 78, 34, 118, 26, '#9fe3cc', 0.05, dateText(new Date()), 13);
    c.fillStyle = '#5b3a2e'; c.font = '700 13px "PingFang SC", sans-serif'; c.textAlign = 'center';
    c.fillText('这次切的是 · ' + food.name, CARD_W / 2, 74);

    c.fillStyle = '#8a6352'; c.font = '800 14px "PingFang SC", sans-serif';
    c.fillText('公 平 度', CARD_W / 2, 128);
    var good = r.fair >= 85;
    stickerText(c, r.fair.toFixed(1) + '%', CARD_W / 2, 192, 60, good ? '#ff6f8f' : r.fair >= 60 ? '#ff9f43' : '#8f8aa8', '#5b3a2e');

    // 称号贴纸
    c.save(); c.translate(CARD_W / 2, 230); c.rotate(-0.035);
    c.font = '900 22px "PingFang SC", sans-serif';
    var tw = c.measureText(r.title).width + 44;
    roundRect(c, -tw / 2, -20 + 4, tw, 40, 16); c.fillStyle = '#5b3a2e'; c.fill();
    roundRect(c, -tw / 2, -20, tw, 40, 16); c.fillStyle = good ? '#ffd95e' : '#c9e6ff'; c.fill();
    c.lineWidth = 2.5; c.strokeStyle = '#5b3a2e'; c.stroke();
    c.fillStyle = '#5b3a2e'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(r.title, 0, 1);
    c.restore();
    c.fillStyle = '#8a6352'; c.font = '700 13px "PingFang SC", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
    c.fillText(r.sub, CARD_W / 2, 272);

    // 碎块网格
    var areaTop = 290, areaBot = 520;
    roundRect(c, 14, areaTop - 8, CARD_W - 28, areaBot - areaTop + 16, 18);
    c.fillStyle = 'rgba(255,233,228,.65)'; c.fill();
    c.setLineDash([5, 5]); c.strokeStyle = 'rgba(91,58,46,.35)'; c.lineWidth = 1.5; c.stroke(); c.setLineDash([]);
    var n = weigh.order.length;
    var cols = n <= 4 ? n : n <= 8 ? 4 : n <= 15 ? 5 : 6;
    var rows = Math.ceil(n / cols);
    var cellW = (CARD_W - 40) / cols, cellH = (areaBot - areaTop) / rows;
    var maxW = 0, maxH = 0;
    for (var i = 0; i < pieces.length; i++) { var bb = polysBBox(pieces[i].polys); maxW = Math.max(maxW, bb.w); maxH = Math.max(maxH, bb.h + food.th); }
    var u = Math.min(cellW * 0.78 / maxW, (cellH - 26) * 0.92 / maxH);
    var top = renderFoodTop(food, toppings, u * scale, seed);
    for (var j = 0; j < n; j++) {
      var idx = weigh.order[j], p = pieces[idx];
      var row = Math.floor(j / cols), col = j % cols, inRow = Math.min(cols, n - row * cols);
      var x = CARD_W / 2 + (col - (inRow - 1) / 2) * cellW;
      var y = areaTop + row * cellH + (cellH - 24) * 0.46;
      c.save(); c.translate(x, y); c.scale(u, u); c.translate(-p.c.x, -p.c.y - food.th * 0.4);
      drawPiece(c, p.polys, food, top, { lw: 1.2 / u });
      c.restore();
      var label = r.grams[idx] + 'g', isMax = idx === r.maxI && n > 1, isMin = idx === r.minI && n > 1;
      var ly = areaTop + row * cellH + cellH - 13;
      c.font = '800 ' + (cols > 4 ? 10 : 12) + 'px "PingFang SC", sans-serif';
      var lw = c.measureText(label).width + 14;
      roundRect(c, x - lw / 2, ly - 9, lw, 18, 8);
      c.fillStyle = isMax ? '#ff7d9a' : isMin ? '#7fb4ff' : '#fff'; c.fill();
      c.lineWidth = 1.5; c.strokeStyle = '#5b3a2e'; c.stroke();
      c.fillStyle = isMax || isMin ? '#fff' : '#5b3a2e'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(label, x, ly + 0.5);
      if ((isMax || isMin) && cols <= 5) {
        c.font = '800 9px "PingFang SC", sans-serif'; c.fillStyle = isMax ? '#e2557a' : '#3f7fd9';
        c.fillText(isMax ? '最大' : '最小', x, ly - 17);
      }
    }
    // 数据条
    c.textBaseline = 'alphabetic';
    var stats = [r.cuts + ' 刀', r.n + ' 块', food.topName + ' ' + r.topScore.toFixed(0) + '%'];
    if (r.ratio && r.n > 1) stats.push('大小差 ' + r.ratio.toFixed(2) + ' 倍');
    c.font = '700 12px "PingFang SC", sans-serif'; c.fillStyle = '#5b3a2e'; c.textAlign = 'center';
    c.fillText(stats.join('  ·  '), CARD_W / 2, 552);
    // 底部
    c.strokeStyle = 'rgba(91,58,46,.3)'; c.setLineDash([4, 4]); c.beginPath(); c.moveTo(24, 570); c.lineTo(CARD_W - 24, 570); c.stroke(); c.setLineDash([]);
    c.textAlign = 'left'; c.fillStyle = '#5b3a2e'; c.font = '800 14px "PingFang SC", sans-serif';
    c.fillText('我切的' + food.short + '，你能比我公平吗？', 26, 598);
    // 印章
    c.save(); c.translate(CARD_W - 46, 592); c.rotate(-0.2);
    c.strokeStyle = '#e2557a'; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, 21, 0, Math.PI * 2); c.stroke();
    c.beginPath(); c.arc(0, 0, 17, 0, Math.PI * 2); c.stroke();
    c.fillStyle = '#e2557a'; c.font = '900 11px "PingFang SC", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('端平了', 0, 0);
    c.restore();
  }
  function showResult() {
    phase = 'result';
    $('weighCap').classList.add('hidden');
    var BTN_AREA = 108; // 底部两行紧凑按钮（分享行 + 再切行，含投影与间距）
    var safeTop = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--safe-top')) || 0;
    var safeBot = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--safe-bottom')) || 0;
    var TOP_PAD = 42 + safeTop;   // 顶部留白（含卡片投影、旋转与状态栏）
    var GAP = 20; // 卡片底边与按钮顶边空隙，避免小屏叠压
    var maxH = H - TOP_PAD - BTN_AREA - safeBot - GAP;
    var maxW = W - 40;
    var w = Math.min(maxW, maxH * CARD_W / CARD_H, 420);
    cardCv.style.width = w + 'px'; cardCv.style.height = (w * CARD_H / CARD_W) + 'px';
    var ch = w * CARD_H / CARD_W;
    var availBottom = H - BTN_AREA - safeBot - 10 - GAP;
    $('cardWrap').style.top = Math.max(TOP_PAD, (availBottom - ch) / 2) + 'px';
    renderCard(3);
    var ov = $('resultOv'); ov.classList.remove('show'); void ov.offsetWidth; ov.classList.add('show');
    var good = result.fair >= 85;
    SFX.ding(good); vib(good ? 'medium' : 'light');
    if (good) confetti();
    var prev = bests[food.id];
    var isRecord = !prev || result.fair > prev.fair;
    $('recordBadge').classList.toggle('hidden', !isRecord || result.n !== TARGET);
    if (isRecord) { bests[food.id] = { fair: result.fair, date: dateText(new Date()) }; storeSet(bests); }
    foodPlayRounds += 1;
    saveFoodProgress();
    tryFoodProgressGrant(true);
    submitScore(result.fair);
    updateBestPill();
  }
  function confetti() {
    var cols = ['#ff7d9a', '#ffd95e', '#7fd6b9', '#9fc4ff', '#ff9f6e'];
    for (var i = 0; i < 70; i++) {
      parts.push({ x: W / 2 + (Math.random() - 0.5) * 60, y: H * 0.3, vx: (Math.random() - 0.5) * 520, vy: -200 - Math.random() * 420,
        r: 3 + Math.random() * 3, c: cols[i % cols.length], life: 0, max: 1.4 + Math.random(), g: 520, rect: true, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 14 });
    }
  }
  var toolCoverDataUrl = '';
  function ensureToolCoverDataUrl(done) {
    if (toolCoverDataUrl) { if (done) done(toolCoverDataUrl); return; }
    var cover = new Image();
    cover.onload = function () {
      try {
        var c = document.createElement('canvas');
        c.width = cover.naturalWidth || 720;
        c.height = cover.naturalHeight || 960;
        c.getContext('2d').drawImage(cover, 0, 0);
        toolCoverDataUrl = c.toDataURL('image/jpeg', 0.9);
      } catch (e) { toolCoverDataUrl = ''; }
      if (done) done(toolCoverDataUrl);
    };
    cover.onerror = function () { if (done) done(''); };
    cover.src = './assets/cover.jpg';
  }
  function currentShareDataUrl() {
    if (toolCoverDataUrl) return toolCoverDataUrl;
    var img = $('xhsSharePosterImg');
    if (img && !img.hidden && img.src && img.src.indexOf('data:') === 0) return img.src;
    return '';
  }
  function saveImage() {
    /* 无 bridge 时的浏览器兜底（有 bridge 时由 click 字面回调直接 saveImageToPhotosAlbum） */
    var data = currentShareDataUrl();
    if (!data) {
      ensureToolCoverDataUrl(function (url) {
        if (!url) { toast('海报还没好'); return; }
        saveImage();
      });
      return;
    }
    var a = document.createElement('a');
    a.href = data; a.download = '端水大师-' + food.id + '.png';
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    toast('图片已生成');
  }

  function dataUrlToFile(data, name) {
    var bin = atob(data.split(',')[1]);
    var u8 = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return new File([u8], name, { type: 'image/png' });
  }
  function resultShareText() {
    var fair = result && result.fair ? result.fair.toFixed(1) : '';
    var title = result && result.title ? result.title : '';
    if (fair && title) return '我切出了 ' + fair + '% 公平度，称号「' + title + '」！来挑战端水大师🔪';
    if (fair) return '我切出了 ' + fair + '% 的公平度，来试试！';
    return '来挑战端水大师！';
  }
  function shareToComment() {
    var data;
    try { data = cardCv.toDataURL('image/png'); } catch (e) { toast('生成图片失败'); return; }
    var text = resultShareText();
    if (Cap && Cap.comment && Cap.comment.available && Cap.comment.available()) {
      Cap.comment.open({
        content: text,
        images: [data],
        snapshot: { page: 'result', fair: result && result.fair, food: food && food.id },
        saveToAlbum: true
      }).then(function () { vib('light'); })
        .catch(function () { toast('拉起评论区失败，可先保存图片或发笔记', 2200); });
      return;
    }
    var mt = window.xhs && window.xhs.miniTool;
    if (mt && typeof mt.interactionOpenApi === 'function') {
      var write = Cap && Cap.toTempPath ? Cap.toTempPath(data) : Promise.resolve('');
      write.then(function (path) {
        var payload = { action: 'post_comment', content: text };
        if (path) payload.media_bean = [{ media_type: 'image', cover_image_url: path }];
        return mt.interactionOpenApi({ payload: payload, saveToAlbum: true });
      }).then(function () { vib('light'); })
        .catch(function () { toast('拉起评论区失败，可先保存图片或发笔记', 2200); });
      return;
    }
    toast('当前预览不支持发评论，请先保存图片或发笔记', 2200);
  }
  function shareToXhs() {
    var data = currentShareDataUrl();
    var text = '端水大师 · 切成一样大，测测公平手感';
    function go(dataUrl) {
      if (!dataUrl) { toast('海报还没好'); return; }
      if (Cap && Cap.note && Cap.note.available && Cap.note.available()) {
        Cap.note.post({ dataUrl: dataUrl, title: '端水大师', content: text })
          .then(function () { vib('light'); toast('已打开发布页', 1800); })
          .catch(function (err) { toast(Cap.note.hint(err), 2200); });
        return;
      }
      var name = '端水大师-cover.jpg';
      try {
        var file = dataUrlToFile(dataUrl, name);
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          navigator.share({ files: [file], text: text }).catch(function () {});
          return;
        }
      } catch (e) {}
      var a = document.createElement('a');
      a.href = dataUrl; a.download = name;
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      toast('图片已保存，去小红书发布吧', 2200);
    }
    if (data) go(data);
    else ensureToolCoverDataUrl(go);
  }

  /* ───────── 更新 ───────── */
  function spring(p, tx, ty, ts, k, dmp, dt) {
    var ax = (tx - p.x) * k - p.vx * dmp, ay = (ty - p.y) * k - p.vy * dmp;
    p.vx += ax * dt; p.vy += ay * dt; p.x += p.vx * dt; p.y += p.vy * dt;
    var as = (ts - p.s) * k * 1.2 - p.vs * dmp;
    p.vs += as * dt; p.s += p.vs * dt;
  }
  function update(dt) {
    T += dt;
    var sl = phase === 'start' ? startLayout() : null;
    CY_T = sl ? sl.cy : playCenter();
    CY = lerp(CY, CY_T, 1 - Math.exp(-dt * 7));
    viewS = lerp(viewS, sl ? sl.s : 1, 1 - Math.exp(-dt * 7));
    wob.amp = lerp(wob.amp, 1.3, 1 - Math.exp(-dt * 2.2));
    wob.x = Math.sin(T * 2.3) * wob.amp * 1.5;
    wob.y = Math.sin(T * 1.9 + 1) * wob.amp * 1.1;
    var sq = Math.sin(T * 7.5) * 0.011 * wob.amp;
    wob.sx = 1 + sq; wob.sy = 1 - sq;

    if (phase === 'weigh' || phase === 'result') {
      if (phase === 'weigh') weigh.t += dt;
      var allLanded = true;
      for (var i = 0; i < pieces.length; i++) {
        var p = pieces[i];
        if (weigh.t < p.delay) { allLanded = false; spring(p, p.x, p.y, p.s, 120, 12, dt); continue; }
        spring(p, p.tx, p.ty, p.ts, 90, 11, dt);
        var dist = Math.abs(p.tx - p.x) + Math.abs(p.ty - p.y);
        if (!p.weighed && dist < 14) {
          p.weighed = true; p.wt = weigh.t; weigh.landed++;
          SFX.tick(weigh.landed); vib('light');
        }
        if (!p.weighed) allLanded = false;
        p.flash = Math.max(0, p.flash - dt * 3);
      }
      if (phase === 'weigh' && allLanded) {
        if (!weigh.doneAt) weigh.doneAt = weigh.t;
        if (weigh.t - weigh.doneAt > 0.9) showResult();
      }
    } else {
      var n = pieces.length, gap = n > 1 ? 3 + Math.min(n, 10) * 0.25 : 0;
      for (var j = 0; j < n; j++) {
        var q = pieces[j], cl = Math.sqrt(q.c.x * q.c.x + q.c.y * q.c.y) || 1;
        var t = toScreen(q.c.x, q.c.y);
        spring(q, t.x + q.c.x / cl * gap, t.y + q.c.y / cl * gap, 1, 170, 13, dt);
        q.flash = Math.max(0, q.flash - dt * 3.5);
      }
    }
    for (var a = trails.length - 1; a >= 0; a--) { trails[a].t += dt; if (trails[a].t > 0.45) trails.splice(a, 1); }
    for (var b = parts.length - 1; b >= 0; b--) {
      var s = parts[b]; s.life += dt;
      if (s.life > s.max) { parts.splice(b, 1); continue; }
      s.vy += s.g * dt; s.vx *= 0.985; s.x += s.vx * dt; s.y += s.vy * dt; if (s.rect) s.rot += s.vr * dt;
    }
    for (var f = floats.length - 1; f >= 0; f--) { floats[f].t += dt; if (floats[f].t > 1) floats.splice(f, 1); }
  }

  /* ───────── 绘制 ───────── */
  function drawPlate() {
    var R = 100 * K, px = CX + wob.x * 0.25, py = CY + food.th * K * 0.55 + 4;
    if (food.plate === 'board') {
      var bb = polyBBox(food.poly), bw = (bb.w + 44) * K, bh = Math.max(bb.h + 50, 120) * K, bx = px - bw / 2, by = py - bh / 2;
      ctx.fillStyle = 'rgba(110,50,40,.22)'; roundRect(ctx, bx + 4, by + 12, bw, bh, 26); ctx.fill();
      ctx.fillStyle = '#b97a45'; roundRect(ctx, bx, by + 7, bw, bh, 26); ctx.fill();
      var wg = ctx.createLinearGradient(bx, by, bx, by + bh); wg.addColorStop(0, '#f1c48d'); wg.addColorStop(1, '#dca06a');
      ctx.fillStyle = wg; roundRect(ctx, bx, by, bw, bh, 26); ctx.fill();
      ctx.lineWidth = 2.5; ctx.strokeStyle = '#5b3a2e'; ctx.stroke();
      ctx.save(); roundRect(ctx, bx, by, bw, bh, 26); ctx.clip();
      ctx.strokeStyle = 'rgba(150,90,40,.28)'; ctx.lineWidth = 1.4;
      for (var gy = 0; gy < 9; gy++) { var yy = by + 12 + gy * bh / 9; ctx.beginPath(); ctx.moveTo(bx, yy); ctx.bezierCurveTo(bx + bw * 0.3, yy - 6, bx + bw * 0.6, yy + 7, bx + bw, yy - 2); ctx.stroke(); }
      ctx.restore();
      // 把手孔
      ctx.fillStyle = '#c98d55'; ctx.beginPath(); ctx.arc(bx + bw - 22, by + 22, 7, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#5b3a2e'; ctx.lineWidth = 2; ctx.stroke();
      return;
    }
    var sh = ctx.createRadialGradient(px, py + R * 0.12, R * 0.9, px, py + R * 0.12, R * 1.38);
    sh.addColorStop(0, 'rgba(110,50,40,.28)'); sh.addColorStop(1, 'rgba(110,50,40,0)');
    ctx.fillStyle = sh; ctx.beginPath(); ctx.ellipse(px, py + R * 0.1, R * 1.4, R * 1.36, 0, 0, Math.PI * 2); ctx.fill();
    var g = ctx.createRadialGradient(px - R * 0.4, py - R * 0.5, R * 0.1, px, py, R * 1.26);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.75, '#f9f3ee'); g.addColorStop(1, '#e8dcd2');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(px, py, R * 1.24, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = 2.5; ctx.strokeStyle = '#5b3a2e'; ctx.stroke();
    ctx.strokeStyle = 'rgba(232,196,180,.9)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(px, py, R * 1.08, 0, Math.PI * 2); ctx.stroke();
    // 盘沿小圆点
    var cols = ['#ff9db2', '#7fd6b9', '#ffd95e', '#9fc4ff'];
    for (var i = 0; i < 28; i++) {
      var a = i / 28 * Math.PI * 2;
      ctx.fillStyle = cols[i % 4]; ctx.beginPath(); ctx.arc(px + Math.cos(a) * R * 1.16, py + Math.sin(a) * R * 1.16, Math.max(1.6, R * 0.022), 0, Math.PI * 2); ctx.fill();
    }
  }
  function drawPieces(list) {
    for (var i = 0; i < list.length; i++) {
      var p = list[i];
      var sx = K * wob.sx * p.s, sy = K * wob.sy * p.s;
      if (phase !== 'play' && phase !== 'start') { sx = K * p.s; sy = K * p.s; }
      ctx.save();
      ctx.translate(p.x, p.y); ctx.scale(sx, sy); ctx.translate(-p.c.x, -p.c.y);
      drawPiece(ctx, p.polys, food, foodTop, { lw: 1.4 / sx, flash: p.flash });
      ctx.restore();
    }
  }
  /** 玩法中：每块质心常驻面积占比（目标 8 等份 ≈ 12.5%） */
  function piecePct(area, total) { return total > 0 ? area / total * 100 : 0; }
  function fmtPct(pct) {
    var r = Math.round(pct * 10) / 10;
    return (Math.abs(r - Math.round(r)) < 0.05 ? Math.round(r) : r.toFixed(1)) + '%';
  }
  function pctColor(pct) {
    var d = Math.abs(pct - 100 / TARGET);
    if (d <= 1.5) return '#7fd6b9';
    if (d <= 4) return '#ffd95e';
    return '#ff8fa8';
  }
  function drawPctLabels(list) {
    if (phase !== 'play' || cuts === 0 || list.length < 2) return;
    var total = 0;
    for (var i = 0; i < list.length; i++) total += list[i].area;
    if (!total) return;
    var fs = Math.max(11, Math.min(15, 10 + K));
    for (var j = 0; j < list.length; j++) {
      var p = list[j], pct = piecePct(p.area, total), txt = fmtPct(pct);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.globalAlpha = 0.94;
      ctx.font = '900 ' + fs + 'px "SF Mono", Menlo, "PingFang SC", sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(91,58,46,.92)'; ctx.strokeText(txt, 0, 0);
      ctx.fillStyle = pctColor(pct); ctx.fillText(txt, 0, 0);
      ctx.restore();
    }
  }
  function drawScale(x, y, w, grams, shown) {
    var h = 12;
    ctx.save(); ctx.translate(x, y);
    ctx.fillStyle = 'rgba(91,58,46,.15)'; ctx.beginPath(); ctx.ellipse(0, h + 6, w * 0.55, 6, 0, 0, Math.PI * 2); ctx.fill();
    roundRect(ctx, -w * 0.42, 0, w * 0.84, h + 10, 8); ctx.fillStyle = '#ffd0dc'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#5b3a2e'; ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(0, 0, w * 0.48, 7, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    var dw = Math.min(w * 0.62, 58);
    roundRect(ctx, -dw / 2, 5, dw, 13, 4); ctx.fillStyle = '#3c4a3a'; ctx.fill();
    ctx.fillStyle = '#b9ffcf'; ctx.font = '800 ' + Math.min(11, dw / 5) + 'px "SF Mono", Menlo, monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(shown ? grams + 'g' : '---', 0, 12);
    ctx.restore();
  }
  function draw() {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, W, H);
    if (phase === 'start' || phase === 'play') {
      ctx.save();
      if (Math.abs(viewS - 1) > 0.002) { ctx.translate(CX, CY); ctx.scale(viewS, viewS); ctx.translate(-CX, -CY); }
      drawPlate();
      var list = pieces.slice().sort(function (a, b) { return a.y - b.y; });
      drawPieces(list);
      drawPctLabels(list);
      ctx.restore();
    } else {
      // 称重台
      for (var j = 0; j < weigh.order.length; j++) {
        var p = pieces[weigh.order[j]];
        var shown = p.weighed ? clamp((weigh.t - p.wt) / 0.5, 0, 1) : 0;
        var g = Math.round(result.grams[weigh.order[j]] * (phase === 'result' ? 1 : shown));
        drawScale(p.tx, p.slotY, weigh.cellW, g, p.weighed);
      }
      var list2 = weigh.order.map(function (i) { return pieces[i]; }).sort(function (a, b) { return a.y - b.y; });
      drawPieces(list2);
    }
    // 刀
    if (drag && drag.moved) {
      var a = drag.a, b = drag.b, dx = b.x - a.x, dy = b.y - a.y, len = Math.sqrt(dx * dx + dy * dy);
      if (len > 4) {
        var ux = dx / len, uy = dy / len, L = 100 * K * 1.35;
        ctx.save();
        ctx.setLineDash([7, 7]); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(91,58,46,.45)';
        ctx.beginPath(); ctx.moveTo(a.x - ux * L * 2, a.y - uy * L * 2); ctx.lineTo(a.x + ux * L * 2, a.y + uy * L * 2); ctx.stroke();
        ctx.setLineDash([]);
        ctx.lineCap = 'round';
        ctx.strokeStyle = 'rgba(255,255,255,.95)'; ctx.lineWidth = 7;
        ctx.shadowColor = 'rgba(255,125,154,.9)'; ctx.shadowBlur = 12;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        ctx.shadowBlur = 0;
        // 小刀
        ctx.translate(b.x, b.y); ctx.rotate(Math.atan2(uy, ux));
        roundRect(ctx, -30, -5, 26, 10, 4); ctx.fillStyle = '#ff8fa8'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#5b3a2e'; ctx.stroke();
        ctx.beginPath(); ctx.moveTo(-4, -6); ctx.lineTo(26, -2); ctx.quadraticCurveTo(30, 0, 26, 4); ctx.lineTo(-4, 6); ctx.closePath();
        var bg = ctx.createLinearGradient(0, -6, 0, 6); bg.addColorStop(0, '#ffffff'); bg.addColorStop(1, '#c9d3dc');
        ctx.fillStyle = bg; ctx.fill(); ctx.stroke();
        ctx.restore();
      }
    }
    for (var i = 0; i < trails.length; i++) {
      var tr = trails[i], k = tr.t / 0.45;
      ctx.save(); ctx.lineCap = 'round';
      ctx.strokeStyle = tr.miss ? 'rgba(91,58,46,' + (0.4 * (1 - k)) + ')' : 'rgba(255,255,255,' + (1 - k) + ')';
      ctx.lineWidth = (tr.miss ? 3 : 9) * (1 - k) + 1;
      if (!tr.miss) { ctx.shadowColor = 'rgba(255,125,154,.9)'; ctx.shadowBlur = 16 * (1 - k); }
      ctx.beginPath(); ctx.moveTo(tr.a.x, tr.a.y); ctx.lineTo(tr.b.x, tr.b.y); ctx.stroke();
      ctx.restore();
    }
    for (var q = 0; q < parts.length; q++) {
      var s = parts[q], al = 1 - s.life / s.max;
      ctx.globalAlpha = clamp(al * 1.4, 0, 1); ctx.fillStyle = s.c;
      if (s.rect) { ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.rot); ctx.fillRect(-s.r, -s.r * 0.5, s.r * 2, s.r); ctx.restore(); }
      else { ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill(); }
    }
    ctx.globalAlpha = 1;
    for (var f = 0; f < floats.length; f++) {
      var fl = floats[f], e = fl.t;
      ctx.save(); ctx.globalAlpha = clamp(1.6 - e * 1.6, 0, 1);
      ctx.translate(fl.x, fl.y - e * 40); var sc = e < 0.2 ? easeOutBack(e / 0.2) : 1; ctx.scale(sc, sc);
      ctx.font = '900 20px "PingFang SC", sans-serif'; ctx.textAlign = 'center'; ctx.lineJoin = 'round';
      ctx.lineWidth = 5; ctx.strokeStyle = '#5b3a2e'; ctx.strokeText(fl.text, 0, 0);
      ctx.fillStyle = fl.fill || '#ffd95e'; ctx.fillText(fl.text, 0, 0);
      ctx.restore();
    }
  }

  var last = 0;
  function frame(now) {
    var dt = last ? Math.min(0.033, (now - last) / 1000) : 0.016;
    last = now;
    update(dt); draw();
    requestAnimationFrame(frame);
  }

  /* ───────── 输入 ───────── */
  function pt(e) { return { x: e.clientX, y: e.clientY }; }
  var pointerId = null;
  cv.addEventListener('pointerdown', function (e) {
    if (phase !== 'play' || cuts >= MAX_CUTS) { if (phase === 'play') toast('刀用完啦，点「完成」'); return; }
    pointerId = e.pointerId;
    try { cv.setPointerCapture(e.pointerId); } catch (err) {}
    drag = { a: pt(e), b: pt(e), moved: false };
    audio();
  });
  cv.addEventListener('pointermove', function (e) {
    if (!drag || e.pointerId !== pointerId) return;
    drag.b = pt(e);
    var dx = drag.b.x - drag.a.x, dy = drag.b.y - drag.a.y;
    if (dx * dx + dy * dy > 64) drag.moved = true;
  });
  function endDrag(e) {
    if (!drag || e.pointerId !== pointerId) return;
    drag.b = pt(e);
    var dx = drag.b.x - drag.a.x, dy = drag.b.y - drag.a.y;
    var d = drag; drag = null; pointerId = null;
    if (dx * dx + dy * dy >= 30 * 30) doCut(d.a, d.b);
    else if (d.moved) toast('划长一点才切得动');
  }
  cv.addEventListener('pointerup', endDrag);
  cv.addEventListener('pointercancel', function () { drag = null; pointerId = null; });

  function tap(el, fn) {
    if (!el || typeof el.addEventListener !== 'function') return;
    el.addEventListener('click', function (e) { e.stopPropagation(); fn(e); });
  }
  tap($('startBtn'), function () {
    audio(); SFX.pop(700); vib('light');
    $('startOv').classList.remove('show');
    $('hud').classList.remove('hidden');
    phase = 'play'; resetRound();
  });
  tap($('resetBtn'), function () {
    if (phase !== 'play') return;
    SFX.pop(500); resetRound(); toast('重新来过');
  });
  /* 游戏内贴纸弹窗（代替原生 confirm） */
  var modalCb = null;
  function modal(title, body, okText, cancelText, cb) {
    $('modalTitle').textContent = title; $('modalBody').textContent = body;
    $('modalOk').textContent = okText; $('modalCancel').textContent = cancelText;
    modalCb = cb;
    var ov = $('modalOv'); ov.classList.remove('show'); void ov.offsetWidth; ov.classList.add('show');
    SFX.pop(480); vib('light');
  }
  function closeModal(ok) {
    $('modalOv').classList.remove('show');
    var cb = modalCb; modalCb = null;
    if (cb) cb(ok);
  }
  tap($('modalOk'), function () {
    if (pendingFoodId) {
      tryFoodProgressGrant(false);
      finishPendingFood();
    }
    closeModal(true);
  });
  tap($('modalCancel'), function () { SFX.pop(560); closeModal(false); });
  tap($('modalOv'), function (e) { if (e.target === $('modalOv')) closeModal(false); });

  tap(doneBtn, function () {
    var n = pieces.length;
    if (n < TARGET && cuts < MAX_CUTS) {
      modal('才 ' + n + ' 块，就这样称？', '还有 ' + (TARGET - n) + ' 个朋友没得吃，还剩 ' + (MAX_CUTS - cuts) + ' 刀', '就这样称', '继续切', function (ok) {
        if (ok) { SFX.pop(820); startWeigh(); }
      });
      return;
    }
    SFX.pop(820); startWeigh();
  });
  tap($('backBtn'), function () {
    if (phase !== 'play') return;
    if (cuts === 0) { SFX.pop(560); backToMenu(); return; }
    modal('切了一半，确定换一样吗？', '这一份切了 ' + cuts + ' 刀，换了就不算成绩啦', '换一样', '接着切', function (ok) {
      if (ok) { SFX.pop(560); backToMenu(); }
    });
  });
  tap($('againBtn'), function () {
    SFX.pop(700); vib('light');
    $('resultOv').classList.remove('show');
    $('hud').classList.remove('hidden');
    phase = 'play'; resetRound(); BGM.duck(false);
  });
  function openCutShare() {
    if (window.XhsAppBind) window.XhsAppBind.openShare();
  }
  tap($('commentShareBtn'), function () { SFX.pop(720); vib('light'); openCutShare(); });
  tap($('saveBtn'), function () { SFX.pop(720); vib('light'); openCutShare(); });
  tap($('shareBtn'), function () { SFX.pop(720); vib('light'); openCutShare(); });
  tap($('menuBtn'), function () { SFX.pop(560); backToMenu(); });
  tap($('muteBtn'), function () {
  var wasOff = !soundAnyOn();
    setMuted(wasOff);
    if (wasOff) SFX.pop(600);
  });
  tap($('rankBtn'), function () { SFX.pop(640); vib('light'); openBoard(); });
  tap($('boardClose'), function () { SFX.pop(520); closeBoard(); });
  tap($('boardShareBtn'), function () { SFX.pop(720); vib('light'); openRankShare(); });
  tap($('rankShareClose'), function () { SFX.pop(520); closeRankShare(); });
  tap($('rankShareComment'), function () { SFX.pop(720); vib('light'); shareRankToComment(); });
  tap($('rankShareNote'), function () { SFX.pop(720); vib('light'); shareRankToNote(); });
  /* 存相册必须写在 addEventListener('click') 字面回调里（过 JS-MEDIA-001；tap 静态扫不过） */
  (function () {
    var el = $('rankShareSave');
    if (!el || typeof el.addEventListener !== 'function') return;
    el.addEventListener('click', function () {
      SFX.pop(640); vib('light');
      if (!lastRankPosterUrl) openRankShare();
      var data = lastRankPosterUrl;
      if (!data) { toast('生成海报失败'); return; }
      var bridge = window.xhs && window.xhs.miniTool;
      if (bridge && typeof bridge.saveImageToPhotosAlbum === 'function') {
        bridge.saveImageToPhotosAlbum({
          filePath: data,
          success: function () { toast('已保存到相册'); vib('light'); },
          fail: function () { toast('保存失败，请检查相册权限后重试', 2200); }
        });
        return;
      }
      saveRankPoster();
    });
  })();
  (function () {
    var root = $('boardPeriods');
    if (!root) return;
    var btns = root.querySelectorAll('[data-period]');
    for (var i = 0; i < btns.length; i++) {
      (function (btn) {
        tap(btn, function () {
          SFX.pop(580); vib('light');
          setRankPeriod(btn.getAttribute('data-period'));
        });
      })(btns[i]);
    }
  })();

  function updateBestPill() {
    var el = $('bestPill');
    var b = bests[food.id];
    el.innerHTML = b ? food.short + '最佳 <b>' + b.fair.toFixed(1) + '%</b>' : '还没切过' + food.short + '，来第一刀';
  }

  /* ───────── 启动 ───────── */
  /* ───────── 选食物 ───────── */
  var pickerEl = $('picker');
  function buildPicker() {
    var html = '';
    for (var i = 0; i < FOOD_ORDER.length; i++) {
      var f = FOODS[FOOD_ORDER[i]];
      var locked = isFoodLocked(f.id);
      var lockCls = locked ? ' locked' : '';
      html += '<div class="food-chip' + lockCls + '" data-food="' + f.id + '"><canvas width="96" height="96"></canvas><span>' + f.short + '</span></div>';
    }
    pickerEl.innerHTML = html;
    var chips = pickerEl.querySelectorAll('.food-chip');
    for (var j = 0; j < chips.length; j++) {
      var id = chips[j].getAttribute('data-food'), ff = FOODS[id];
      var cc = chips[j].querySelector('canvas'), c2 = cc.getContext('2d');
      var tb = polyBBox(ff.poly), ts = Math.min(84 / tb.w, 76 / (tb.h + ff.th));
      var top2 = renderFoodTop(ff, genToppings(ff, mulberry32(hashStr('cut-just-right:' + id))), ts, hashStr('cut-just-right:' + id));
      c2.translate(48 - (tb.x0 + tb.x1) / 2 * ts, 46 - (tb.y0 + tb.y1 + ff.th) / 2 * ts); c2.scale(ts, ts);
      drawPiece(c2, ff.poly, ff, top2, { lw: 2 });
    }
    markPicker();
  }
  function markPicker() {
    var chips = pickerEl.querySelectorAll('.food-chip');
    for (var i = 0; i < chips.length; i++) {
      var fid = chips[i].getAttribute('data-food');
      var locked = isFoodLocked(fid);
      chips[i].classList.toggle('locked', locked);
      chips[i].classList.toggle('locked-note', locked && isFoodRareTier(fid));
      var on = fid === food.id;
      chips[i].classList.toggle('on', on);
      if (on) {
        var want = chips[i].offsetLeft - (pickerEl.clientWidth - chips[i].offsetWidth) / 2;
        if (pickerEl.scrollTo) pickerEl.scrollTo({ left: want, behavior: 'smooth' }); else pickerEl.scrollLeft = want;
      }
    }
  }
  function selectFood(id) {
    if (!FOODS[id]) return;
    food = FOODS[id];
    seed = hashStr('cut-just-right:' + food.id);
    toppings = genToppings(food, mulberry32(seed));
    K = Math.min(Math.min(W * 0.4, H * 0.24, 230) / 100, fitK());
    foodTop = renderFoodTop(food, toppings, K * DPR, seed);
    var lay = startLayout();
    CY_T = lay.cy; CY = CY_T; viewS = lay.s;
    pieces = [newPiece([food.poly.slice()], CX, CY)];
    pieces[0].s = 0.82; pieces[0].vs = 3;
    wob.amp = 4;
    $('foodTape').textContent = food.name;
    $('foodTape').className = 'washi ' + food.tape;
    markPicker(); updateBestPill();
  }
  pickerEl.addEventListener('click', function (e) {
    var t = e.target;
    while (t && t !== pickerEl && !(t.getAttribute && t.getAttribute('data-food'))) t = t.parentNode;
    if (!t || t === pickerEl) return;
    var id = t.getAttribute('data-food');
    if (isFoodLocked(id)) {
      audio(); SFX.pop(480); vib('light');
      requestFoodsUnlock(id);
      return;
    }
    audio(); SFX.pop(560 + FOOD_ORDER.indexOf(id) * 90); vib('light');
    if (id !== food.id) selectFood(id);
  });
  function backToMenu() {
    $('resultOv').classList.remove('show');
    $('hud').classList.add('hidden');
    $('startOv').classList.add('show');
    phase = 'start';
    resetRound(); BGM.duck(false);
    updateBestPill();
  }

  resize();
  $('foodTape').textContent = food.name;
  $('foodTape').className = 'washi ' + food.tape;
  loadFoodsUnlock();
  buildPicker();
  loadFoodProgress();
  function openHowToDialog() {
    var ov = $('howToOv');
    if (!ov) return;
    ov.classList.remove('closing');
    ov.classList.add('show');
    ov.setAttribute('aria-hidden', 'false');
  }
  function closeHowToDialog() {
    var ov = $('howToOv');
    if (!ov || !ov.classList.contains('show')) return;
    ov.classList.add('closing');
    ov.setAttribute('aria-hidden', 'true');
    setTimeout(function () { ov.classList.remove('show', 'closing'); }, 280);
  }
  window.xhsGetMusic = function () { return !!musicOn; };
  window.xhsSetMusic = function (on) { setMusicOn(!!on); };
  window.xhsGetSound = function () { return !!sfxOn; };
  window.xhsSetSound = function (on) { setSfxOn(!!on); };
  function paintXhsPoster(url, caption) {
    var img = $('xhsSharePosterImg');
    var ph = $('xhsSharePosterPh');
    if (img) {
      if (url) { img.src = url; img.hidden = false; }
      else { img.removeAttribute('src'); img.hidden = true; }
    }
    if (ph) ph.hidden = !!url;
    var lead = $('xhsShareLead');
    if (lead && caption) { lead.textContent = caption; lead.setAttribute('data-locked', '1'); }
  }
  window.xhsPrepShare = function () {
    var titleEl = $('xhsShareTitle');
    if (titleEl) {
      titleEl.textContent = '分享';
      titleEl.setAttribute('data-locked', '1');
    }
    var homeCap = '端水大师 · 切成一样大，测测公平手感';
    // 结算后优先晒本局战报卡；顶栏无战报时用工具封面
    var resultUrl = '';
    try {
      if (result && cardCv && cardCv.width > 0) resultUrl = cardCv.toDataURL('image/png');
    } catch (e) { resultUrl = ''; }
    if (resultUrl) {
      paintXhsPoster(resultUrl, resultShareText() || homeCap);
      return true;
    }
    if (toolCoverDataUrl) {
      paintXhsPoster(toolCoverDataUrl, homeCap);
      return true;
    }
    paintXhsPoster('./assets/cover.jpg', homeCap);
    ensureToolCoverDataUrl(function (url) {
      if (url) paintXhsPoster(url, homeCap);
    });
    return true;
  };
  ensureToolCoverDataUrl();
  tap($('btnShareNote'), shareToXhs);
  tap($('btnShareComment'), shareToComment);
  /* 存相册必须写在 addEventListener('click') 字面回调里（过 JS-MEDIA-001；tap 静态扫不过） */
  (function () {
    var el = $('btnSavePoster');
    if (!el || typeof el.addEventListener !== 'function') return;
    el.addEventListener('click', function () {
      var data = currentShareDataUrl();
      if (!data) {
        ensureToolCoverDataUrl(function () {});
        toast('海报还没好，再点一次');
        return;
      }
      var bridge = window.xhs && window.xhs.miniTool;
      if (bridge && typeof bridge.saveImageToPhotosAlbum === 'function') {
        bridge.saveImageToPhotosAlbum({
          filePath: data,
          success: function () { toast('已保存到相册'); vib('light'); },
          fail: function () { toast('保存失败，请检查相册权限后重试', 2200); }
        });
        return;
      }
      saveImage();
    });
  })();
  tap($('btnShareFriendAct'), function () {
    function go(data) {
      if (!data) { toast('海报还没好'); return; }
      var mt = window.xhs && window.xhs.miniTool;
      if (!mt || typeof mt.share !== 'function') { shareToXhs(); return; }
      var send = function (resource) {
        Promise.resolve(mt.share({ type: 'image', image_resource: resource || data }))
          .then(function () { toast('已打开分享'); })
          .catch(function () { toast('分享失败，可先存图或发笔记'); });
      };
      if (Cap && typeof Cap.toTempPath === 'function') {
        Cap.toTempPath(data).then(function (path) { send(path || data); })
          .catch(function () { send(data); });
      } else {
        send(data);
      }
    }
    var data = currentShareDataUrl();
    if (data) go(data);
    else ensureToolCoverDataUrl(go);
  });

  function bindSettingsUi() {
    // 旧 settingsSheet 保留兼容；顶栏走 XhsAppBind
    if ($('settingsMask')) tap($('settingsMask'), closeSettingsSheet);
    if ($('settingsClose')) tap($('settingsClose'), closeSettingsSheet);
    if ($('btnHowToPlay')) tap($('btnHowToPlay'), function () {
      if (window.XhsAppBind) window.XhsAppBind.openHowTo();
    });
    if ($('howToClose')) tap($('howToClose'), closeHowToDialog);
    if ($('howToOk')) tap($('howToOk'), closeHowToDialog);
    if ($('howToMask')) tap($('howToMask'), closeHowToDialog);
    if ($('swMusic')) tap($('swMusic'), function () { var next = !musicOn; setMusicOn(next); if (next && sfxOn) SFX.pop(560); });
    if ($('swSfx')) tap($('swSfx'), function () { var next = !sfxOn; setSfxOn(next); if (next) SFX.pop(600); });
  }
  function openSettingsSheet() {
    if (window.XhsAppBind) { window.XhsAppBind.openSettings(); return; }
    var sh = $('settingsSheet');
    if (!sh) return;
    syncSettingsSoundUi();
    sh.removeAttribute('hidden');
    requestAnimationFrame(function () { sh.classList.add('open'); });
  }
  function closeSettingsSheet() {
    var sh = $('settingsSheet');
    if (!sh) return;
    sh.classList.remove('open');
    setTimeout(function () { sh.setAttribute('hidden', ''); }, 280);
  }
  bindSettingsUi();

  restoreFoodsUnlock().then(function () {
    tryFoodProgressGrant(true);
    markPicker();
    if (window.XhsAppBind) window.XhsAppBind.toast = toast;
  });
  // 第一次触摸任意位置（含选食物）就解锁音频并立刻起 BGM；小红书 WebView 里 touchstart 最早
  function firstGesture() {
    audio();
    if (actx && actx.state === 'running') {
      ['touchstart', 'pointerdown', 'touchend', 'click'].forEach(function (ev) { document.removeEventListener(ev, firstGesture, true); });
    }
  }
  ['touchstart', 'pointerdown', 'touchend', 'click'].forEach(function (ev) { document.addEventListener(ev, firstGesture, true); });
  // 打开即播：不等手势，直接建 AudioContext 并 resume。容器 / 浏览器允许自动播放时立刻出声；
  // 否则保持 suspended，BGM 已排好，第一次触摸（上面的 firstGesture）瞬间接上。
  function tryAutoplay() {
    if (!musicOn || document.hidden) return;
    var a = audio();
    if (a && !a.__cjrWatch) {
      a.__cjrWatch = true;
      a.onstatechange = function () { if (a.state === 'running') { BGM.kick(); firstGesture(); } };
    }
  }
  tryAutoplay();
  window.addEventListener('load', tryAutoplay);
  window.addEventListener('pageshow', function () { tryAutoplay(); });
  window.addEventListener('focus', tryAutoplay);
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) { tryAutoplay(); }
  });
  setTimeout(tryAutoplay, 300); setTimeout(tryAutoplay, 1200);
  applySoundMix();
  resetRound();
  window.addEventListener('resize', resize);
  if (Cap && Cap.window && Cap.window.auto) { try { Cap.window.auto(); } catch (e) {} }
  syncTopInset();
  window.addEventListener('orientationchange', function () { setTimeout(function () { resize(); syncTopInset(); }, 120); });
  storeGet().then(function (b) {
    bests = b && typeof b === 'object' && typeof b.fair !== 'number' ? b : {};
    updateBestPill();
    probeRank();
    // 本地预览：?demoRankShare=1 强制开榜并弹出海报（可带 &rank=1）
    if (/(?:\?|&)demoRankShare=1(?:&|$)/.test(qs)) {
      var demoRank = Math.floor(Number((qs.match(/rank=(\d+)/) || [])[1]) || 1);
      if (demoRank < 0) demoRank = 0;
      lastBoardMine = {
        data: {
          rank: demoRank > 0 ? demoRank : 0,
          status: demoRank > 0 ? 'RANKED' : 'OVER_LIMIT',
          score: 96.8,
          nickname: '小红薯'
        }
      };
      if (!(bestFairAcross() > 0)) {
        bests.__demo = { fair: 96.8, date: dateText(new Date()) };
      }
      setRankUiVisible(true);
      setTimeout(function () {
        openBoard();
        setTimeout(openRankShare, 360);
      }, 500);
    }
  });
  updateHud(false);
  requestAnimationFrame(frame);

  window.CutJustRight = {
    submitScore: submitScore,
    LEADERBOARD: LEADERBOARD,
    openBoard: openBoard,
    openRankShare: openRankShare,
    renderRankPoster: renderRankPoster,
    _debug: { audio: function () { return { ctx: actx && actx.state, musicOn: musicOn, sfxOn: sfxOn, t: actx && actx.currentTime, loopSec: BGM.lengthSec() }; }, cut: function (a, b) { doCut(a, b); }, finish: startWeigh, state: function () { return { phase: phase, pieces: pieces.length, cuts: cuts, result: result, CX: CX, CY: CY, K: K }; } }
  };
})();

/* xhs-engage-gate:recheck-rare */
(function () {
  var EG = typeof globalThis !== 'undefined' ? globalThis.XhsEngageGate : null;
  if (!EG || typeof EG.recheckRareOnEnter !== 'function') return;
  try {
    EG.recheckRareOnEnter({
      isRareUnlocked: function () {
        try { if (typeof rareUnlocked !== 'undefined') return !!rareUnlocked; } catch (e) {}
        try { if (typeof state !== 'undefined' && state && 'rareUnlocked' in state) return !!state.rareUnlocked; } catch (e2) {}
        try { if (typeof state !== 'undefined' && state && state.gateUnlocks) return !!state.gateUnlocks.rare; } catch (e3) {}
        return false;
      },
      onRevoke: function () {
        try { if (typeof rareUnlocked !== 'undefined') rareUnlocked = false; } catch (e) {}
        try { if (typeof state !== 'undefined' && state && 'rareUnlocked' in state) state.rareUnlocked = false; } catch (e2) {}
        try { if (typeof state !== 'undefined' && state && state.gateUnlocks) state.gateUnlocks.rare = false; } catch (e3) {}
        try { if (typeof saveUnlock === 'function') saveUnlock(); } catch (e4) {}
        try { if (typeof persistUnlock === 'function') persistUnlock(); } catch (e5) {}
        try { if (typeof persistSaveState === 'function') persistSaveState(state); } catch (e6) {}
        try { if (typeof saveGateUnlocks === 'function' && state && state.gateUnlocks) saveGateUnlocks(state.gateUnlocks); } catch (e7) {}
        try { if (typeof syncUnlockUI === 'function') syncUnlockUI(); } catch (e8) {}
      }
    });
  } catch (err) {}
})();

