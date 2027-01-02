/* =====================================================================
   B0DY · Đặt lịch tập tuần — app.js (booking.b0dy.studio)
   Máy chủ: Cloudflare Worker + Durable Object (hợp đồng API giống Apps Script backend/LichTuan.gs):
     lt_boot · lt_find · lt_verify · lt_book · lt_change — POST text/plain JSON, trả JSON.
   Hiển thị ngay từ bộ nhớ máy (state lần trước) rồi cập nhật ngầm; chuyển động cùng hệ app coach
   (một vòng rAF, tween có key, line() đổi chữ tại chỗ, show() vào/ra màn).
   ===================================================================== */
(function () {
'use strict';

/* ============================== CẤU HÌNH ============================== */
var VER = '1.17.1';
var API_URL = 'https://b0dy-booking-api.little-bonus-1d87.workers.dev/';
var API_SLOW = false;                 /* true khi chạy Apps Script (chậm hơn nhiều) → nới thời gian chờ */
/* kênh live: Worker chỉ nhận từ trang thật (ALLOW_ORIGINS) → trang chạy chỗ khác (test trên máy) không nối, khỏi gõ cửa máy chủ thật.
   ?live: test kênh live với máy chủ live giả (test/ui_live.js) */
var LIVE_ORIGIN = 'https://booking.b0dy.studio';
/* chế độ QC (?qc): máy chủ giả chạy ngay trên máy (qc.js, đúng mã của Worker) với dữ liệu giả — không gọi mạng,
   bộ nhớ máy dùng tiền tố 'qc:' nên không bao giờ đọc / ghi mã nhớ máy hay lịch đã lưu của trang thật */
var QC = /[?&]qc(=|&|$)/.test(location.search);
var T_READ = API_SLOW ? 30000 : 9000, T_WRITE = API_SLOW ? 50000 : 25000;

/* như máy chủ LT.SLOTS: 15 khung 06:00 … 20:00 liền nhau — chủ studio 07/12 bỏ giờ nghỉ trưa 13:00–14:00 (coach nhận giờ nào: tab "Lịch coach") */
var SLOTS = [6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20];
var DOW = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
var DOWF = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
var OFF = 7 * 3600e3, HR = 3600e3, DAY = 864e5;
/* như máy chủ (LT.LEAD · LT.MIN · LT.MAX — test/ui_pace.js so hai bên): báo trước ≥ 12 giờ cho đặt muộn · thêm buổi · đổi lịch (buổi đang có
   lẫn buổi mới) · mời — chủ studio 05/12 hạ mốc đổi lịch 24 → 12 giờ; mỗi tuần 2–4 buổi, mọi gói (05/12 nâng lên 5 → 06/12 về lại 4) */
var LEAD = 12 * HR, WMIN = 2, WMAX = 4;
var RULES = ['Mỗi tuần đặt ' + WMIN + '–' + WMAX + ' buổi, mỗi ngày tối đa 1 buổi.', 'Mỗi khung giờ, coach dạy một suất: 1 khách 1:1, hoặc 2 khách gói 1:2 của coach đó.', 'Lịch đã đặt không thể huỷ.',
  'Đổi lịch tối đa 2 lần mỗi tuần: buổi muốn đổi và buổi mới đều phải cách hiện tại ít nhất 12 giờ.', 'Đổi sang ngày khác, hoặc giờ khác trong cùng ngày, trong cùng tuần.',
  'Không đến vẫn tính 1 buổi.', 'Lịch tuần sau mở lúc 06:00 Chủ Nhật.', 'Đặt hoặc thêm buổi trong tuần: trước buổi tập ít nhất 12 giờ.'];

/* ============================== TIỆN ÍCH ============================== */
function $(s, r) { return (r || document).querySelector(s); }
function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function pad2(n) { return (n < 10 ? '0' : '') + n; }
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
var MQ_RM = window.matchMedia('(prefers-reduced-motion: reduce)'), MQ_DESK = window.matchMedia('(min-width: 960px)'), MQ_TOUCH = window.matchMedia('(pointer: coarse)');
function rm() { return MQ_RM.matches; }
function desk() { return MQ_DESK.matches; }
/* gập dấu đúng luật máy chủ (core.js · fold): bỏ dải U+0300–U+036F, đ → d, chữ thường — để chữ gõ và chữ tô khớp trùng máy chủ */
var MARKS = new RegExp('[' + String.fromCharCode(0x300) + '-' + String.fromCharCode(0x36f) + ']', 'g');
function fold(s) { return String(s == null ? '' : s).normalize('NFD').replace(MARKS, '').replace(/[đĐ]/g, 'd').toLowerCase(); }
function words(s) { return fold(s).replace(/[^a-z0-9 ]+/g, ' ').trim().split(/\s+/).filter(Boolean); }
function cap1(s) { s = String(s || ''); return s.charAt(0).toUpperCase() + s.slice(1); }
var SEQ = 0;

/* bộ nhớ máy — Safari riêng tư có thể ném lỗi: mọi truy cập bọc try/catch */
function store(kind) {
  var P = QC ? 'qc:' : '';
  return {
    get: function (k) { try { return window[kind].getItem(P + k); } catch (e) { return null; } },
    set: function (k, v) { try { window[kind].setItem(P + k, v); return true; } catch (e) { return false; } },
    del: function (k) { try { window[kind].removeItem(P + k); } catch (e) { /* bỏ qua */ } }
  };
}
var LS = store('localStorage'), SS = store('sessionStorage');
function jget(st, k) { var v = st.get(k); if (!v) return null; try { return JSON.parse(v); } catch (e) { return null; } }
function rand(n) {
  var al = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', a = new Uint8Array(n), s = '';
  (window.crypto || window.msCrypto).getRandomValues(a);
  for (var i = 0; i < n; i++) s += al[a[i] & 63];
  return s;
}

/* ============================== THỜI GIAN (giờ Việt Nam) ============================== */
var SKEW = 0;                          /* giờ máy chủ − giờ máy này */
function now() { return Date.now() + SKEW; }
function parts(ms) { var d = new Date(ms + OFF); return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), hh: d.getUTCHours(), mi: d.getUTCMinutes(), ss: d.getUTCSeconds(), dow: d.getUTCDay() }; }
function isoP(p) { return p.y + '-' + pad2(p.m) + '-' + pad2(p.d); }
function isoOf(ms) { return isoP(parts(ms)); }
function dayMs(iso) { var a = String(iso).split('-'); return Date.UTC(+a[0], +a[1] - 1, +a[2]) - OFF; }
function addD(iso, n) { return isoOf(dayMs(iso) + n * DAY); }
function slotMs(iso, h) { return dayMs(iso) + h * HR; }
function dowOf(iso) { return parts(dayMs(iso)).dow; }
function ddmm(iso) { var a = String(iso).split('-'); return a[2] + '.' + a[1]; }
function hm(h) { return pad2(h) + ':00'; }
function dShort(iso) { return DOW[dowOf(iso)] + ' ' + ddmm(iso); }        /* "T4 21.10" */
function dFull(iso) { return DOWF[dowOf(iso)] + ' ' + ddmm(iso); }       /* "Thứ Tư 21.10" */
function yy(iso) { var a = String(iso).split('-'); return a[2] + '/' + a[1] + '/' + a[0].slice(2); }   /* "21/11/26" */
function isoWeek(iso) {
  var a = String(iso).split('-'), t = new Date(Date.UTC(+a[0], +a[1] - 1, +a[2])), day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  var y0 = Date.UTC(t.getUTCFullYear(), 0, 1);
  return { year: t.getUTCFullYear(), week: Math.ceil(((t.getTime() - y0) / DAY + 1) / 7) };
}
/* bản sao ltWeekCtx_ của máy chủ — dùng để vẽ ngay trước khi máy chủ trả lời */
function weekCtx(ms) {
  var p = parts(ms), today = isoP(p), mon, phase;
  if (p.dow === 0) { if (p.hh >= 6) { mon = addD(today, 1); phase = 'open'; } else { mon = addD(today, -6); phase = 'before'; } }
  else { mon = addD(today, 1 - p.dow); phase = 'late'; }
  var days = []; for (var i = 0; i < 6; i++) days.push(addD(mon, i));
  var sun = p.dow === 0 ? today : addD(today, 7 - p.dow), next = slotMs(sun, 6);
  if (next <= ms) next = slotMs(addD(sun, 7), 6);
  var w = isoWeek(mon), nw = isoWeek(isoOf(next + DAY));
  return { key: w.year + '-W' + pad2(w.week), no: w.week, mon: mon, days: days, phase: phase, lead: ms >= dayMs(mon), nextOpen: next, nextNo: nw.week, closed: {} };
}
/* còn khung nào trong hạn tuần này (bỏ qua chỗ trống) — như máy chủ C.anyOpen. off(ngày, giờ): coach của hội viên không nhận khách ở
   khung đó (đã đăng nhập: st.coachAt 'off'). Không có off → xét như coach chưa có lưới (T2–T7) — tuần tự dựng trên máy chỉ có T2–T7 */
function anyOpen(week, ms, off) {
  for (var i = 0; i < week.days.length; i++) {
    var d = week.days[i];
    if (week.closed && week.closed[d] !== undefined) continue;
    for (var j = 0; j < SLOTS.length; j++) {
      var h = SLOTS[j], t = slotMs(d, h);
      if (t > ms && (!week.lead || t - ms >= LEAD) && !(off ? off(d, h) : dowOf(d) === 0)) return true;
    }
  }
  return false;
}

/* ============================== CHUYỂN ĐỘNG (một vòng rAF, như app coach) ============================== */
function bez(p1x, p1y, p2x, p2y) {
  var cx = 3 * p1x, bx = 3 * (p2x - p1x) - cx, ax = 1 - cx - bx, cy = 3 * p1y, by = 3 * (p2y - p1y) - cy, ay = 1 - cy - by;
  function sx(t) { return ((ax * t + bx) * t + cx) * t; }
  function sy(t) { return ((ay * t + by) * t + cy) * t; }
  function dx(t) { return (3 * ax * t + 2 * bx) * t + cx; }
  return function (x) {
    if (x <= 0) return 0; if (x >= 1) return 1;
    var t = x, i;
    for (i = 0; i < 8; i++) { var e = sx(t) - x; if (Math.abs(e) < 1e-5) return sy(t); var d = dx(t); if (Math.abs(d) < 1e-6) break; t -= e / d; }
    var lo = 0, hi = 1; t = x;
    for (i = 0; i < 30; i++) { var v = sx(t); if (Math.abs(v - x) < 1e-5) break; if (x > v) lo = t; else hi = t; t = (lo + hi) / 2; }
    return sy(t);
  };
}
var EO = bez(.22, .85, .22, 1), EIO = bez(.65, 0, .35, 1), LIN = function (k) { return k; };
var MT = 0, TWS = [], AFS = [], MOTR = 0, MOTL = 0, INF = false;
function wake() { if (!MOTR && !INF) { MOTL = 0; MOTR = requestAnimationFrame(tick); } }
function tick(t) {
  MOTR = 0;
  var dt = MOTL ? Math.min((t - MOTL) / 1000, 0.1) : 1 / 60; MOTL = t; MT += dt;
  INF = true;
  try { runTw(); runAf(); }
  finally { INF = false; if (TWS.length || AFS.length) MOTR = requestAnimationFrame(tick); else MOTL = 0; }
}
function tw(o) {
  if (o.key) twKill(o.key);
  if (rm() && !o.keepRM) { o.set(o.to); if (o.done) o.done(); return o; }
  o.t0 = MT + (o.delay || 0); o.ease = o.ease || EO;
  if (o.delay && o.pre !== false) o.set(o.from);
  TWS.push(o); wake(); return o;
}
function twKill(key) { for (var i = TWS.length - 1; i >= 0; i--) if (TWS[i].key === key) TWS.splice(i, 1); }
function runTw() {
  for (var i = 0; i < TWS.length; i++) {
    var o = TWS[i]; if (MT < o.t0) continue;
    var k = o.dur > 0 ? Math.min(1, (MT - o.t0) / o.dur) : 1;
    o.set(o.from + (o.to - o.from) * o.ease(k));
    if (k >= 1) { var j = TWS.indexOf(o); if (j >= 0) { TWS.splice(j, 1); if (j <= i) i--; } if (o.done) o.done(); }
  }
}
function after(sec, fn, key) { if (key) afKill(key); AFS.push({ at: MT + sec, fn: fn, key: key }); wake(); }
function afKill(key) { for (var i = AFS.length - 1; i >= 0; i--) if (AFS[i].key === key) AFS.splice(i, 1); }
function runAf() { for (var i = 0; i < AFS.length; i++) { if (MT >= AFS[i].at) { var f = AFS[i].fn; AFS.splice(i, 1); i--; f(); } } }

/* chữ đổi tại chỗ: cũ tắt nhanh + trượt 7px, mới hiện từ 30 % quãng (240 ms) — y hệt line() của app coach */
function lnHTML(text, cls) { return '<span class="ln' + (cls ? ' ' + cls : '') + '"><span class="on">' + esc(text) + '</span></span>'; }
function line(host, text, dir, instant) {
  if (!host) return;
  text = String(text);
  var cur = host.querySelector(':scope>span.on');
  if (cur && cur.textContent === text) return;
  $$(':scope>span:not(.on)', host).forEach(function (s) { if (s._k) twKill(s._k); s.remove(); });
  var nu = document.createElement('span'); nu.className = 'on'; nu.textContent = text;
  if (instant || !cur || rm()) { host.textContent = ''; host.appendChild(nu); return; }
  cur.classList.remove('on'); host.appendChild(nu);
  var d = dir < 0 ? -1 : 1, old = cur;
  old._k = 'ln' + (++SEQ); nu._k = 'ln' + (++SEQ); nu.style.opacity = '0';
  tw({ key: old._k, from: 0, to: 1, dur: .24, ease: LIN, keepRM: true, set: function (v) { old.style.opacity = Math.max(0, 1 - v * 2.2); old.style.transform = 'translateY(' + (-7 * d * EO(v)).toFixed(2) + 'px)'; }, done: function () { if (old.parentNode) old.remove(); } });
  tw({ key: nu._k, from: 0, to: 1, dur: .24, ease: LIN, keepRM: true, set: function (v) { nu.style.opacity = clamp((v - 0.3) / 0.7, 0, 1); nu.style.transform = 'translateY(' + (7 * d * (1 - EO(v))).toFixed(2) + 'px)'; }, done: function () { nu.style.opacity = ''; nu.style.transform = ''; } });
}
/* mờ ra → đổi → mờ vào (110 + 110 ms); gọi chồng thì đi tiếp từ độ mờ đang hiện */
function fadeSwap(el, apply, key) {
  if (!el) { apply(); return; }
  if (rm()) { apply(); el.style.opacity = ''; return; }
  var from = el.style.opacity === '' ? 1 : +el.style.opacity;
  tw({ key: key, from: from, to: 0, dur: .11 * Math.max(from, .2), ease: LIN, set: function (v) { el.style.opacity = v; }, done: function () {
    apply(); tw({ key: key, from: 0, to: 1, dur: .11, ease: LIN, set: function (v) { el.style.opacity = v; }, done: function () { el.style.opacity = ''; } });
  } });
}
/* hiện / ẩn: vào 240 ms --eo trồi 8px · ra 180 ms --eio rồi hidden */
function presence(el, on, op) {
  if (!el) return; op = op || {};
  var key = 'pr' + (el._pk || (el._pk = ++SEQ)), k0 = el.hidden ? 0 : (el._pv != null ? el._pv : 1);
  function fx(v) { el.style.opacity = v; el.style.transform = rm() ? '' : 'translateY(' + ((1 - v) * (op.dy == null ? 8 : op.dy)).toFixed(2) + 'px)'; }
  if (op.instant || rm()) { twKill(key); el._pv = on ? 1 : 0; el.hidden = !on; el.style.opacity = ''; el.style.transform = ''; return; }
  if (on) { if (!el.hidden && k0 >= 1 && !op.force) return; el.hidden = false; } else if (el.hidden) { twKill(key); el._pv = 0; return; }
  fx(k0);
  tw({ key: key, from: k0, to: on ? 1 : 0, dur: on ? .24 : .18, delay: op.delay || 0, pre: false, ease: on ? EO : EIO,
       set: function (v) { el._pv = v; fx(v); }, done: function () { if (!on) el.hidden = true; el.style.opacity = ''; el.style.transform = ''; } });
}
/* số đếm lên / xuống (ease-out bậc 3) */
function countTo(el, from, to, dur, delay) {
  if (!el) return;
  var key = 'ct' + (el._ck || (el._ck = ++SEQ));
  if (rm() || from === to) { twKill(key); el.textContent = String(to); return; }
  tw({ key: key, from: from, to: to, dur: dur || .5, delay: delay || 0, ease: function (k) { return 1 - Math.pow(1 - k, 3); }, set: function (v) { el.textContent = String(Math.round(v)); } });
}
/* bộ số lăn cho đồng hồ đếm: mỗi chữ số đổi thì chữ cũ trượt lên, chữ mới trồi từ dưới (240 ms --eo) */
function rollHTML(str) {
  var h = '';
  for (var i = 0; i < str.length; i++) h += str[i] === ':' ? '<span class="sep">:</span>' : '<span class="dg"><span>' + str[i] + '</span></span>';
  return h;
}
function rollSet(host, str) {
  if (!host) return;
  if (host._s && host._s.length !== str.length) host._s = null;
  if (!host._s) { host.innerHTML = rollHTML(str); host._s = str; return; }
  var dgs = $$(':scope>.dg', host), di = 0;
  for (var i = 0; i < str.length; i++) {
    if (str[i] === ':') continue;
    var box = dgs[di++];
    if (host._s[i] === str[i]) continue;
    rollDigit(box, str[i]);
  }
  host._s = str;
}
function rollDigit(box, ch) {
  var old = box.lastElementChild, nu = document.createElement('span');
  nu.textContent = ch; box.appendChild(nu);
  $$(':scope>span', box).forEach(function (s) { if (s !== old && s !== nu) s.remove(); });
  if (rm()) { if (old) old.remove(); return; }
  var key = 'rd' + (box._k || (box._k = ++SEQ));
  tw({ key: key, from: 0, to: 1, dur: .24, ease: EO, set: function (v) {
    if (old) { old.style.transform = 'translateY(' + (-100 * v).toFixed(2) + '%)'; old.style.opacity = 1 - v; }
    nu.style.transform = 'translateY(' + (100 * (1 - v)).toFixed(2) + '%)'; nu.style.opacity = v;
  }, done: function () { if (old && old.parentNode) old.remove(); nu.style.transform = ''; nu.style.opacity = ''; } });
}

/* ============================== BIỂU TƯỢNG (lưới 24, nét 1,5 — từ Figma) ============================== */
var IC = {
  check: '<path d="M3 12.5L9 18.5L21 5.5"/>',
  close: '<path d="M4 4L20 20M20 4L4 20"/>',
  plus: '<path d="M12 4V20M4 12H20"/>',
  right: '<path d="M3 12H21M14 19L21 12L14 5"/>',
  left: '<path d="M21 12H3M10 19L3 12L10 5"/>',
  down: '<path d="M12 3V21M19 14L12 21L5 14"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11V16.5" stroke-linecap="round"/><path d="M12 7.6V7.9" stroke-width="1.75" stroke-linecap="round"/>',
  warn: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5V13" stroke-linecap="round"/><path d="M12 16.1V16.4" stroke-width="1.75" stroke-linecap="round"/>',
  search: '<circle cx="10" cy="10" r="7"/><path d="M15 15L21.5 21.5"/>',
  user: '<circle cx="12" cy="7.5" r="4.5"/><path d="M3.5 21C3.5 16.2 7.3 13.5 12 13.5C16.7 13.5 20.5 16.2 20.5 21"/>',
  save: '<path d="M12 3V16M6 10.5L12 16.5L18 10.5M3 21H21"/>',
  cal: '<path d="M3 11H21M8 3V8M16 3V8M3 6H21V21H3V6Z"/>',
  swap: '<path d="M3 8.5H18M14.5 12L18 8.5L14.5 5"/><path d="M21 15.5H6M9.5 19L6 15.5L9.5 12"/>',
  lock: '<path d="M8 10V7C8 4.2 9.8 2.5 12 2.5C14.2 2.5 16 4.2 16 7V10M4 10H20V21H4V10Z"/>',
  chev: '<path d="M9 4L17 12L9 20"/>',
  pair: '<circle cx="8.5" cy="12" r="5.5"/><circle cx="15.5" cy="12" r="5.5"/>'
};   /* (icon mắt của "người đang xem" nằm sẵn trong header ở index.html — cùng lưới 24, nét 1,5) */
function ico(n, cls) { return '<svg class="ic' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" aria-hidden="true">' + IC[n] + '</svg>'; }
/* ô Đầy (phòng hết suất hoặc coach bận — chủ studio 18/10: không cần nói lý do): gạch chéo X góc tới góc, giãn theo ô */
var XCELL = '<svg class="gx" viewBox="0 0 10 10" preserveAspectRatio="none" aria-hidden="true"><path d="M0 0L10 10M10 0L0 10"/></svg>';
var WM_SVG = '<svg viewBox="0 0 359 115" aria-hidden="true"><use href="#wordmark"/></svg>';

/* ============================== TRẠNG THÁI ============================== */
var S = {
  dev: '', view: 'loading', page: null,
  st: null,                 /* state đã xác minh (từ máy chủ) */
  pub: null,                /* thông tin tuần công khai (chưa xác minh) */
  q: '', results: [], sel: 0, qSeq: 0, qCache: {}, qState: 'idle', qErr: '',
  qMore: false,             /* máy chủ còn hơn 6 người khớp → nhắc gõ thêm */
  qShown: '',               /* chữ gõ (đã chuẩn hoá) của danh sách đang hiện — để tô phần khớp */
  qNeed: 0,                 /* máy chủ cũ đòi ≥ 2 chữ (phản hồi có need) → 2: không gửi lượt 1 chữ nữa */
  qSlow: false,             /* lượt tìm đầu đã chờ quá 400 ms → mới hiện "Đang tìm…" */
  qFly: '',                 /* chữ gõ đang chờ máy chủ trả lời — gõ lại đúng chữ đó (Telex: ee → ê) thì không hỏi lại */
  qHold: 0,                 /* máy chủ báo tìm quá nhiều (cham_lai) → ngừng hỏi tới mốc này (ms) */
  who: null,                /* {id, short, coach} người vừa chọn ở bước tìm tên */
  pin: '', pinShow: -1, pinErr: '', remember: true,
  picks: [], addMode: false, gone: [], sug: null,
  chg: { from: null, to: null },
  notice: null,             /* thông báo ép (lỗi gửi, vừa hết chỗ …) */
  pending: null, sending: false, net: false,
  tkVariant: 'home', moved: null,
  lastFetch: 0, refreshing: false, refreshAgain: false,
  gen: 0                    /* thế hệ state: tăng khi đăng xuất / xác minh / gửi lệnh ghi → phản hồi lt_boot cũ hơn bị bỏ */
};
function bumpGen() { S.gen++; }

/* ---------- máy · mã nhớ máy · state lưu ---------- */
function devId() {
  var d = LS.get('lt_dev');
  if (d && /^[A-Za-z0-9_-]{16,64}$/.test(d)) return d;
  d = rand(22); LS.set('lt_dev', d);
  return d;
}
var TOK = {
  get: function () {
    var t = LS.get('lt_tok'), e = +LS.get('lt_tokExp') || 0;
    if (t && e > now()) return t;
    if (t) { LS.del('lt_tok'); LS.del('lt_tokExp'); LS.del('lt_st'); }   /* mã nhớ máy đã hết hạn: bỏ luôn lịch đã lưu (dữ liệu cá nhân) */
    return SS.get('lt_tok') || '';
  },
  remembered: function () { return !!LS.get('lt_tok'); },
  set: function (tok, exp, remember) { this.clear(); if (remember) { LS.set('lt_tok', tok); LS.set('lt_tokExp', String(exp)); } else SS.set('lt_tok', tok); },
  clear: function () { LS.del('lt_tok'); LS.del('lt_tokExp'); SS.del('lt_tok'); LS.del('lt_st'); SS.del('lt_st'); }
};
function cleanSt(r) {
  var o = {}; for (var k in r) if (Object.prototype.hasOwnProperty.call(r, k) && ['ok', 'error', 'why', 'full', 'dup', 'tok', 'tokExp', 'detail', 'date', 'h'].indexOf(k) < 0) o[k] = r[k];
  return o;
}
function saveSt() { if (!S.st) return; var v = JSON.stringify({ at: now(), st: S.st }); (TOK.remembered() ? LS : SS).set('lt_st', v); }
function loadSt() { var o = jget(LS, 'lt_st') || jget(SS, 'lt_st'); return o && o.st && o.st.week ? o.st : null; }
/* lệnh ghi đang chờ (lt_pend): KHÔNG lưu mã phiên (lấy mã hiện hành lúc gửi); ghi kèm chủ lệnh (who) để máy dùng chung
   không bao giờ mở lại lệnh của người khác */
function savePend() {
  if (!S.pending) { LS.del('lt_pend'); return; }
  var p = S.pending, strip = function (x) { var b = Object.assign({}, x.body); delete b.tok; return { action: x.action, body: b, at: x.at, tries: x.tries, who: x.who }; };
  var o = strip(p); if (p.prev) o.prev = strip(p.prev);
  LS.set('lt_pend', JSON.stringify(o));
}
/* mã hội viên của state (lấy từ mã phiếu "B012DY-W43") — chỉ để so chủ lệnh chờ, không hiện ra */
function whoOf(st) { return st && st.mine && st.mine.code ? String(st.mine.code).split('-W')[0] : ''; }
/* lệnh ghi mới: mã yêu cầu mới + bản phiếu đang xem (base: máy chủ từ chối nếu phiếu đã đổi bản → không thành ghi hai lần);
   prev = lệnh trước chưa rõ kết quả (để nhận ra nếu chính nó đã vào sổ) */
function newPending(action, body, prev) {
  var p = { action: action, body: Object.assign({ rid: rid(), week: S.st.week.key, base: S.st.mine.ver }, body), at: now(), tries: 0, who: whoOf(S.st) };
  if (prev) p.prev = { action: prev.action, body: prev.body, at: prev.at, tries: prev.tries, who: prev.who };
  return p;
}

/* ============================== MÁY CHỦ ============================== */
function NetErr(kind) { this.kind = kind; }
var INFLIGHT = 0, BUSYT = 0;
function busy(d) {
  INFLIGHT = Math.max(0, INFLIGHT + d);
  var el = $('#busy'); if (!el) return;
  clearTimeout(BUSYT);
  if (INFLIGHT > 0) BUSYT = setTimeout(function () { el.classList.add('on'); }, 160);
  else el.classList.remove('on');
}
function call(action, body, tmo) {
  if (!API_URL) return Promise.reject(new NetErr('cfg'));
  var ctrl = typeof AbortController === 'function' ? new AbortController() : null, t0 = Date.now();
  var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, tmo || T_READ);
  busy(1);
  var payload = JSON.stringify(Object.assign({ action: action, dev: S.dev }, body || {}));
  var init = { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: payload, credentials: 'omit', cache: 'no-store',
               redirect: 'follow', referrerPolicy: 'no-referrer', signal: ctrl ? ctrl.signal : undefined, keepalive: action === 'lt_story_seen' || action === 'lt_ye' || action === 'lt_ye_seen' };   /* báo xong thì trang đã chuyển sang ke.html · khách chấm xong tắt trang ngay thì điểm vẫn tới */
  return (QC ? window.QCB.fetch(API_URL, init) : fetch(API_URL, init))
    .then(function (res) { if (!res.ok) throw new NetErr('http'); return res.json().catch(function () { throw new NetErr('parse'); }); })
    .then(function (j) {
      var t1 = Date.now();
      if (j && typeof j.now === 'number' && t1 - t0 < 15000) {
        var sk = j.now - (t0 + t1) / 2, jump = Math.abs(sk - SKEW) > 20000;
        SKEW = sk; LS.set('lt_skew', String(Math.round(SKEW)));
        if (jump) setTimeout(clockTick, 0);
      }
      return j;
    })
    .catch(function (e) { throw e instanceof NetErr ? e : new NetErr(e && e.name === 'AbortError' ? 'timeout' : 'net'); })
    .then(function (j) { clearTimeout(timer); busy(-1); return j; }, function (e) { clearTimeout(timer); busy(-1); throw e; });
}
function rid() { return rand(20); }

/* ============================== B0B ============================== */
var BOB = { d: null, m: null, hostD: null, hostM: null, mood: 'observe', fb: false };
var BOB_IMG = { observe: 'b0b-quan-sat', greet: 'b0b-chao', done: 'b0b-chao', doubt: 'b0b-nghi', sleep: 'b0b-ngu', alert: 'b0b-nghi' };
function bobInit() {
  BOB.hostD = $('#bobD');
  BOB.hostM = document.createElement('div'); BOB.hostM.className = 'bob bob-m'; BOB.hostM.setAttribute('aria-hidden', 'true');
  /* dựng WebGL SAU khung hình đầu (trang hiện trước, B0B mờ dần vào) và chỉ dựng bản đang thấy; bản kia dựng khi đổi cỡ màn */
  requestAnimationFrame(function () { requestAnimationFrame(function () { setTimeout(function () { bobMount(desk()); }, 0); }); });
  MQ_DESK.addEventListener && MQ_DESK.addEventListener('change', function () { bobMount(desk()); });
  /* nhìn theo con trỏ: b0b.js tự nghe pointermove trên window (một listener chung) */
}
function bobMount(isDesk) {
  var key = isDesk ? 'd' : 'm', host = isDesk ? BOB.hostD : BOB.hostM;
  if (BOB[key] || host._fb) return;
  var b = null;
  if (!BOB.fb && window.B0B && typeof window.B0B.mount === 'function') {
    try { b = window.B0B.mount(host, isDesk ? { size: 100, mood: BOB.mood } : { size: 56, markSide: 'left', mood: BOB.mood }); } catch (e) { b = null; }
  }
  if (b) BOB[key] = b;
  else {
    BOB.fb = true; host._fb = true;
    host.innerHTML = '<i class="bob-sh"></i><img class="bob-fb" alt="" src="img/' + (BOB_IMG[BOB.mood] || BOB_IMG.observe) + '.webp" decoding="async">';
  }
  host.classList.add('on');
}
function bobMood(m) {
  if (BOB.mood === m) return;
  BOB.mood = m;
  [BOB.d, BOB.m].forEach(function (b) { if (b && b.mood) try { b.mood(m); } catch (e) { /* B0B không bao giờ được làm hỏng trang */ } });
  [BOB.hostD, BOB.hostM].forEach(function (h) { var img = h && h._fb && h.querySelector('img.bob-fb'); if (img) img.src = 'img/' + (BOB_IMG[m] || BOB_IMG.observe) + '.webp'; });
}
function bobGlance(el) {
  var b = desk() ? BOB.d : BOB.m; if (!b || !el) return;
  var r = el.getBoundingClientRect();
  try { if (b.react) b.react('glance', r.left + r.width / 2, r.top + r.height / 2); } catch (e) { /* bỏ qua */ }
}
function bobReact(kind) { [BOB.d, BOB.m].forEach(function (b) { if (b && b.react) try { b.react(kind); } catch (e) { /* bỏ qua */ } }); }
function bobSlot(page) { var slot = page && page.querySelector('.bob-slot'); if (slot && BOB.hostM.parentNode !== slot) slot.appendChild(BOB.hostM); }

/* ---------- B0B · cầu nối cảm giác (v1.1): trang KỂ điều đang xảy ra, B0B tự quyết định cảm và phản ứng ----------
   Không chen vào logic đặt lịch: đọc trạng thái S 8 lần / giây + nghe sự kiện DOM ở cấp document. Lỗi ở đây không bao giờ lan ra trang. */
var BB = { v: '', from: '', nres: -1, rkey: '', first: '', pin: -1, perr: '', picks: null, chg: '', ready: false, send: false, sec: -1, hov: null, hovT: 0, notice: '', toast: false, sheet: false, tk: '' };
function bobEmit(type, data) {
  if (WIN.on || YE.on || BOB.fb || !window.B0B || typeof window.B0B.emit !== 'function') return;   /* cửa sổ nhịp tập đang mở: B0B của cửa sổ chỉ theo cửa sổ */
  try { window.B0B.emit(type, data || {}); } catch (e) { /* B0B không bao giờ được làm hỏng trang */ }
}
var BBC = null;
/* vị trí con trỏ chữ trong ô tìm (0–1 theo bề ngang ô): B0B đọc theo chữ đang gõ */
function bobCaret(inp) {
  try {
    var cs = getComputedStyle(inp), r = inp.getBoundingClientRect(); if (!r.width) return .5;
    if (!BBC) BBC = document.createElement('canvas').getContext('2d');
    BBC.font = cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
    var pos = inp.selectionStart == null ? inp.value.length : inp.selectionStart;
    var x = inp.offsetLeft + parseFloat(cs.paddingLeft || 0) + BBC.measureText(inp.value.slice(0, pos)).width;
    var host = inp.parentNode && inp.parentNode.getBoundingClientRect ? inp.parentNode.getBoundingClientRect() : r;
    return Math.max(.04, Math.min(.96, (r.left - host.left + x - inp.offsetLeft) / Math.max(1, host.width)));
  } catch (e) { return .5; }
}
function bobVisible(sel) { var a = document.querySelectorAll(sel); for (var i = 0; i < a.length; i++) { var r = a[i].getBoundingClientRect(); if (r.width && r.height) return a[i]; } return null; }
function bobBridge() {
  document.addEventListener('input', function (e) {
    var t = e.target; if (!t || t.id !== 'q') return;
    bobEmit('type', { el: t.parentNode && t.parentNode.classList && t.parentNode.classList.contains('sbox') ? t.parentNode : t, ax: bobCaret(t), space: / $/.test(t.value) });
  }, true);
  /* liếc thứ con trỏ đang trỏ (ô lịch, dòng tên, nút) — thưa ra, không giật theo từng điểm ảnh */
  document.addEventListener('pointerover', function (e) {
    if (e.pointerType !== 'mouse' || !e.target || !e.target.closest) return;
    var el = e.target.closest('#wkb .c, .rrow, .pk, .btn, .ib, .tk-fit, .pin, .chk');
    if (!el || el === BB.hov) return;
    var t = performance.now(); if (t - BB.hovT < 140) return;
    BB.hov = el; BB.hovT = t; bobEmit('hover', { el: el, ms: 700 });
  }, true);
  document.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target : null; if (!t) return;
    var c = t.closest('#wkb .c');
    if (c && (c.getAttribute('aria-disabled') === 'true' || (S.view === 'book' && S.st && S.picks.length >= maxPicks() && !c.classList.contains('sel') && !S.picks.some(function (p) { return p.date === c.dataset.d; })))) bobEmit('nope', { el: c });
    if (t.closest('[data-a="png"]')) bobEmit('save', {});
  }, true);
  window.addEventListener('offline', function () { bobEmit('offline', { el: $('#hd') }); });
  window.addEventListener('online', function () { bobEmit('online', {}); });
  setInterval(function () { try { bobWatch(); } catch (e) { /* bỏ qua */ } }, 120);
}
function bobPicksKey(a) { return a.map(function (p) { return p.date + '@' + p.h; }); }
function bobCell(k) { var x = k.split('@'); return document.querySelector('#wkb .c[data-d="' + x[0] + '"][data-h="' + x[1] + '"]'); }
function bobWatch() {
  if (!BOB.d && !BOB.m) return;
  var v = S.view, page = S.page;
  if (v !== BB.v) {
    var from = BB.v; BB.v = v; BB.nres = -1; BB.rkey = ''; BB.first = ''; BB.pin = -1; BB.perr = ''; BB.picks = null; BB.chg = ''; BB.ready = false; BB.send = false; BB.tk = '';
    var el = v === 'find' ? $('.sbox') : v === 'verify' ? $('#pins') : v === 'closed' || v === 'lock' ? $('#cdv') : page && page.querySelector('h1');
    bobEmit('screen', { view: v, el: el, ms: 1800 });
    if (from === 'find' && (v === 'verify' || v === 'lock')) bobEmit('choose', { el: $('#pins') });
    if (from === 'verify' && v !== 'find' && v !== 'lock' && v !== 'verify') bobEmit('pinok', {});
    if (v === 'lock') bobEmit('lock', {});
    if (from === 'closed' && v === 'find' && BB.sec >= 0 && BB.sec <= 3) bobEmit('open', {});
  }
  /* 01 tìm tên */
  if (v === 'find') {
    var rows = page ? page.querySelectorAll('.rrow') : [], n = S.qState === 'done' ? S.results.length : S.qState === 'none' ? 0 : -1;
    var rk = n > 0 ? S.results.map(function (x) { return x.id; }).join(',') : String(n);
    if (rk !== BB.rkey && n >= 0) {
      var first = n > 0 ? String(S.results[0].id) : '';
      BB.rkey = rk;
      /* tìm theo từng chữ gõ: người đứng đầu đổi (hoặc từ không ai → có người) thì mắt sáng lên, liếc dòng đầu;
         chỉ phần đuôi danh sách đổi thì liếc nhẹ dòng cuối — không giật mình theo từng phím */
      if (n > 0 && rows.length) {
        if (first !== BB.first) bobEmit('results', { el: rows[0], n: n, more: !!S.qMore || n >= 6, last: rows[rows.length - 1] });
        else bobEmit('hover', { el: rows[rows.length - 1], ms: 600 });
      } else if (n === 0) bobEmit('none', { el: $('.sbox') });
      BB.first = first;
    }
  }
  /* 02 xác minh: B0B quay đi khi mã đang gõ */
  if (v === 'verify') {
    var pn = (S.pin || '').length;
    if (pn !== BB.pin) { BB.pin = pn; bobEmit('pin', { n: pn, el: $('#pins') }); }
    if (S.pinErr && S.pinErr !== BB.perr) bobEmit('pinbad', {});
    BB.perr = S.pinErr || '';
  }
  /* 03 bảng tuần · đổi lịch */
  if ((v === 'book' || v === 'change') && S.st) {
    if (v === 'book') {
      var cur = bobPicksKey(S.picks), prev = BB.picks;
      if (prev) {
        var added = cur.filter(function (k) { return prev.indexOf(k) < 0; }), gone = prev.filter(function (k) { return cur.indexOf(k) < 0; });
        if (added.length) bobEmit('pick', { el: bobCell(added[added.length - 1]), n: cur.length, max: maxPicks() });
        else if (gone.length) bobEmit('unpick', { el: bobCell(gone[0]) });
      }
      BB.picks = cur;
      var ready = cur.length >= minPicks();
      if (ready && !BB.ready) bobEmit('ready', { el: bobVisible('#cta, #ctaM') });
      BB.ready = ready;
    } else {
      var ck = (S.chg.from ? S.chg.from.date + '@' + S.chg.from.h : '') + '>' + (S.chg.to ? S.chg.to.date + '@' + S.chg.to.h : '');
      if (BB.chg && ck !== BB.chg) {
        var last = S.chg.to || S.chg.from;
        if (last) bobEmit('pick', { el: bobCell(last.date + '@' + last.h), n: 0 });
        if (S.chg.from && S.chg.to) bobEmit('ready', { el: bobVisible('#cta, #ctaM') });
      }
      BB.chg = ck;
    }
    if (S.sending && !BB.send) bobEmit('send', { el: bobVisible('#cta, #ctaM') });
    if (!S.sending && BB.send) bobEmit('sent', {});
    BB.send = !!S.sending;
    /* thẻ thông báo mới hiện (sàn desktop · dòng mobile): B0B quay nhìn thẻ đúng lúc tín hiệu chạy (.sig-in, sigWatch) — thẻ cảnh báo
       thì thêm vẻ lo (như trước) */
    var ne = desk() ? $('#floor .nt.sig-in') : page && page.querySelector('#mNote .mnt.sig-in'), nk = ne ? ne.textContent : '';
    if (nk && nk !== BB.notice) bobEmit(ne.classList.contains('warn') ? 'error' : 'toast', { el: ne });
    BB.notice = nk;
  }
  /* 04 phiếu: đặt / đổi / thêm xong → nhảy mừng rồi ngắm phiếu */
  if (v === 'ticket' && S.st) {
    var tkKey = S.tkVariant + ':' + S.st.mine.ver;
    if (tkKey !== BB.tk) {
      var tk = bobVisible('#tkW, #tkT, .tk-fit');
      if (BB.tk === '' && S.tkVariant && S.tkVariant !== 'home') bobEmit('booked', { el: tk });
      else bobEmit('ticket', { el: tk, ms: 4000 });
      BB.tk = tkKey;
    }
  }
  /* màn chờ: 60 giây cuối B0B tỉnh, 10 giây cuối con ngươi Acid và đếm cùng */
  if (v === 'closed') {
    var w = S.st ? S.st.week : S.pub ? S.pub.week : null, sec = w ? Math.ceil((w.nextOpen - now()) / 1000) : -1;
    if (sec !== BB.sec) { BB.sec = sec; if (sec >= 0 && sec <= 62) bobEmit('countdown', { sec: sec, el: $('#cdv') }); }
  } else if (v !== 'find') BB.sec = -1;
  /* thông báo nổi + cửa sổ */
  var to = $('#toast'), ton = !!(to && to.classList.contains('on'));
  if (ton && !BB.toast) bobEmit('toast', { el: to });
  BB.toast = ton;
  var sh = $('#sheet'), dr = $('#drawer'), son = !!((sh && !sh.hidden && sh.classList.contains('on')) || (dr && !dr.hidden && dr.classList.contains('on')));
  if (son && !BB.sheet) bobEmit('sheet', { el: sh && !sh.hidden ? sh : dr });
  BB.sheet = son;
}

/* ============================== HEADER (L3 · chủ studio 09/11) ==============================
   Chủ studio 09/11 bỏ tín hiệu "Đang mở đặt · Tuần N" và dãy bước "01 Tên · 02 Xác minh…" (vô nghĩa với khách). Còn lại:
   trái — logo · ngày giờ Hà Nội (desktop) · "Mất kết nối" (chỉ khi đang xem bản lưu trên máy) · số người đang xem;
   phải — thẻ "Để B0DY kể về bạn" (H4, chỉ khi hội viên đã xác minh có câu chuyện) hoặc nút "← Phiếu" trong luồng đổi lịch / thêm buổi
   (thay bước "01 Phiếu" bấm được của desktop và "← Phiếu" của mobile). */
/* số người đang xem (kênh live) = trạng thái của CẢ PHÒNG → nằm trên header, sau ngày giờ (từ 09/11 không còn tín hiệu tuần) (chủ studio 21/10:
   câu cũ dưới chân B0B đè thẻ thông báo ở mobile, sát đáy màn ở desktop, và biến B0B thành một ô chữ của giao diện). Hiển thị gọn:
   icon mắt + số (chủ studio 21/10 17:05); câu đủ "N người đang xem" cho trình đọc màn hình + chú thích khi rê chuột.
   n < 2 (chỉ mình) → mờ đi rồi gỡ khỏi dòng; đổi số → số trượt theo chiều tăng / giảm */
var SIGN = { n: 0, t: 0 };
function sigCount(n) {
  var w = $('#sigN'); if (!w) return;
  var show = n >= 2, dir = n >= SIGN.n ? 1 : -1, was = SIGN.n >= 2;
  SIGN.n = n; clearTimeout(SIGN.t);
  if (show) {
    var first = !was || w.hidden;
    line($('#sigNv'), String(n), dir, first); $('#sigNs').textContent = n + ' người đang xem'; w.title = n + ' người đang xem';
    if (first) { w.hidden = false; w.classList.remove('out'); w.classList.remove('in'); void w.offsetWidth; w.classList.add('in'); }
    return;
  }
  if (w.hidden) return;
  if (rm()) { w.hidden = true; return; }
  w.classList.remove('in'); w.classList.add('out');
  SIGN.t = setTimeout(function () { if (SIGN.n < 2) { w.hidden = true; w.classList.remove('out'); } }, 220);
}
var CLOCKT = 0;
function clockTick() {
  var p = parts(now());
  var txt = 'Hà Nội · ' + DOW[p.dow] + ' ' + pad2(p.d) + '.' + pad2(p.m) + ' · ' + pad2(p.hh) + ':' + pad2(p.mi);
  var c = $('#clock'); if (c.textContent !== txt) c.textContent = txt;
  clearTimeout(CLOCKT); CLOCKT = setTimeout(clockTick, 60000 - (now() % 60000) + 50);
  nowLine();
}
function headerFor() {
  var off = $('#hdOff'); if (off) off.hidden = !S.net;
  hdRight();
}
/* góc phải header: 'back' · 'chip:<nhãn>:<đã mở>' · '' — chỉ dựng lại khi đổi */
var HDR = { key: '' };
function hdBack() { return S.view === 'change' || (S.view === 'book' && !!S.addMode); }
function hdRight() {
  var el = $('#hdR'); if (!el) return;
  var back = hdBack(), chip = !back && !!KS.M && !!S.st && (S.view === 'book' || S.view === 'ticket' || S.view === 'closed');
  var key = back ? 'back' : chip ? 'chip:' + keDone() + ':' + (keSeen() ? 1 : 0) + (keOpened() ? 1 : 0) : '';
  if (HDR.key === key) return;
  var prev = HDR.key; HDR.key = key;
  function apply() {
    if (HDR.key !== key) return;
    el.innerHTML = back ? '<button class="hd-back" type="button" data-a="back-ticket" aria-label="Quay lại phiếu">' + ico('left') + '<span>Phiếu</span></button>' : chip ? chipHTML() : '';
    if (chip && !prev) { var c = $('#kchip'); if (c && !rm()) c.classList.add('in'); }
    if (chip) keHint(); else keHintOff(true);
  }
  /* thẻ đổi nhãn tại chỗ (đã mở / biệt danh): thay ngay · đổi loại (thẻ ↔ nút Phiếu ↔ trống): mờ ra rồi vào */
  if (prev.split(':')[0] === key.split(':')[0] || !prev) apply(); else fadeSwap(el, apply, 'hdr');
}
function chipHTML() {
  var done = keDone(), seen = keSeen(), M = KS.M;
  var aria = done ? done + ': xem lại câu chuyện ' + M.W + ' tuần tập của bạn' : 'Để B0DY kể về bạn: ' + M.W + ' tuần tập của bạn' + (seen ? '' : '. Mới');
  /* chưa mở hành trình lần nào: hai vòng sóng + quầng sáng từ nút toả ra (app.css · .kchip.goi). Đã mở một lần → nút đứng yên mãi về sau */
  var goi = !keOpened();
  return '<button class="kchip' + (goi ? ' goi' : '') + '" id="kchip" type="button" data-a="ke-open" aria-label="' + esc(aria) + '">' +
    (goi ? '<span class="kc-w" aria-hidden="true"><b></b><i></i><i></i></span>' : '') + '<span class="kc-tab" aria-hidden="true"></span>' +
    '<span class="kc-t">' + esc(done || 'Để B0DY kể về bạn') + '</span>' + ico('right', 'kc-ar') + (seen ? '' : '<i class="kc-dot" aria-hidden="true"></i>') + '</button>';
}

/* ============================== "ĐỂ B0DY KỂ VỀ BẠN" (09/11 · 17/11) ==============================
   Máy chủ (lt_story) trả câu chuyện của chính hội viên đã xác minh — khách đang tập: ở bất kỳ đâu trong gói (chủ studio 29/12);
   khách đã hết gói: vào thẳng (tìm tên + 4 số cuối → vào thẳng hành trình, mở ở "Khoe thành tích"). Không có → không thẻ.
   KE.derive (ke-core.js) quyết định có đủ để kể không (≥ 12 buổi, ≥ 4 tuần). Bấm thẻ → để câu chuyện + tuần sau vào sessionStorage
   ('ke_payload') rồi mở ke.html. Bộ nhớ máy theo hội viên + phiên bản câu chuyện (id:ver): ke_seen (đã mở → hết chấm Cam) ·
   ke_done (đã tới biệt danh → nhãn thẻ = biệt danh; ke.js ghi) · ke_hint (đã hiện câu gợi ý lần đầu). Theo hội viên (id): ke_open (đã
   từng mở, dù câu chuyện nào → nút thôi toả sóng; máy chủ cũng nhớ bằng lt_story_seen → đổi máy vẫn đứng yên). */
/* Trang đã sẵn sàng; công tắc thật nằm ở MÁY CHỦ: biến CUST_ID của Worker (file Customer database). Chưa có biến → lt_story trả story null,
   không ai thấy thẻ; có biến → bật; bỏ biến → tắt, không phải đẩy lại trang. false ở đây = trang thật không hỏi lt_story (chỉ ?qc có). */
var KE_LIVE = true;
var KS = { st: null, M: null, who: '', req: null, at: 0, for: '', seen: null };
function keSid() { return KS.st ? String(KS.st.id || '') + ':' + String(KS.st.ver || '') : ''; }
function keSeen() { return !!KS.st && !!LS.get('ke_seen:' + keSid()); }
/* đã từng mở hành trình: máy này nhớ (ke_open) hoặc máy chủ báo (KS.seen) */
function keOpened() { return !!KS.st && (!!KS.seen || !!LS.get('ke_open:' + String(KS.st.id || ''))); }
/* story sắp mở → nhớ trên máy + báo máy chủ (lỗi mạng thì lần hỏi lt_story sau báo lại: keFetch) */
function keMark(story) {
  LS.set('ke_seen:' + String(story.id || '') + ':' + String(story.ver || ''), '1'); LS.set('ke_open:' + String(story.id || ''), String(story.ver || '') || '1');
  keTell(story.ver);
}
function keTell(ver) { var tok = TOK.get(); if (tok) call('lt_story_seen', { tok: tok, ver: String(ver || '') }).catch(function () { /* lần sau báo lại */ }); }
function keDone() { var v = KS.st ? LS.get('ke_done:' + keSid()) : ''; return v ? String(v).slice(0, 40) : ''; }
function keSet(story, who, seen) {
  var M = story && window.KE ? window.KE.derive(story) : null;
  KS.st = M ? story : null; KS.M = M; KS.who = who; KS.seen = seen || null;
  /* máy khác đã mở đúng câu chuyện này → máy này cũng thôi báo "mới" */
  if (M && seen && String(seen.ver || '') === String(story.ver || '')) LS.set('ke_seen:' + keSid(), '1');
  /* nhãn thẻ dùng Archivo XC (chỉ tải khi có câu chuyện): đợi phông (tối đa 1,5 s) để thẻ không nháy phông dự phòng */
  if (M && document.fonts && document.fonts.load) {
    var go2 = function () { if (KS.M === M) hdRight(); };
    Promise.race([document.fonts.load('800 20px "Archivo XC"'), new Promise(function (r) { setTimeout(r, 1500); })]).then(go2, go2);
  } else hdRight();
}
/* đăng xuất / hết phiên: bỏ câu chuyện, cả dữ liệu đã để sẵn cho ke.html (máy dùng chung: người sau không mở lại được), bỏ lượt hỏi đang bay */
function keReset() { KS.st = null; KS.M = null; KS.seen = null; KS.who = ''; KS.at = 0; KS.for = ''; KS.req = null; SS.del('ke_story'); SS.del('ke_payload'); SS.del('ke_auto'); KE_END.story = null; KE_END.req = null; keHintOff(true); hdRight(); }
/* gọi khi đã vào màn của hội viên (routeAuthed): hiện ngay bản đã có trong phiên, hỏi lại máy chủ tối đa 10 phút một lần */
/* hỏi lại ngay khi số buổi còn lại / số buổi đã đặt trong tuần đổi (vừa tập xong một buổi → câu chuyện có buổi đó, không đợi 10 phút) */
function keSig() { var st = S.st; return st ? whoOf(st) + '|' + st.week.key + '|' + (st.me && st.me.left) + '|' + (st.me && st.me.exp) + '|' + (st.mine ? st.mine.sessions.length : 0) : ''; }
function keFetch() {
  if (!QC && !KE_LIVE) return;
  var who = whoOf(S.st); if (!who || !window.KE) return;
  if (KS.who !== who) { var c = jget(SS, 'ke_story'); keSet(c && c.who === who ? c.story : null, who, c && c.who === who ? c.seen : null); }
  var sig = keSig();
  if ((KS.req && KS.req.who === who && KS.req.sig === sig) || (KS.for === sig && Date.now() - KS.at < 10 * 60e3)) return;
  var tok = TOK.get(); if (!tok) return;
  var my = KS.req = { who: who, sig: sig };
  call('lt_story', { tok: tok }).then(function (r) {
    if (KS.req !== my) return;                                       /* lượt cũ (đã đăng xuất / có lượt mới hơn) */
    KS.req = null;
    if (tok !== TOK.get() || whoOf(S.st) !== who) return;            /* đã đăng xuất / người khác vào trong lúc chờ */
    if (!r || !r.ok) return;                                         /* máy chủ chưa có lt_story (unknown_action) / lỗi: giữ như cũ */
    KS.at = Date.now(); KS.for = sig;
    var story = r.story && typeof r.story === 'object' ? r.story : null;
    if (story) SS.set('ke_story', JSON.stringify({ who: who, story: story, seen: r.seen || null })); else SS.del('ke_story');
    keSet(story, who, r.seen);
    var mine = story && r.seen === null ? LS.get('ke_open:' + String(story.id || '')) : '';
    if (mine) keTell(mine === '1' ? '' : mine);                      /* đã mở trên máy này mà máy chủ chưa biết (rớt mạng lúc chuyển trang) */
  }, function () { if (KS.req === my) KS.req = null; });
}
/* tuần sau cho khoảnh khắc cuối: open (đang mở, chưa đặt) · booked (đã đặt, buổi đầu) · later (mở 06:00 CN) · none (không đặt được) */
function keNext() {
  var st = S.st, w = st.week, me = st.me || {}, o = { coach: me.coach || '', left: me.left, exp: me.exp || '', hours: st.offpeak && st.offpeak.hours || st.slots || SLOTS };
  if (w.phase === 'open') {
    o.no = w.no; o.mon = w.mon;
    var ss = (st.mine && st.mine.sessions || []).slice().sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : a.h - b.h; });
    if (st.mode === 'ticket' && ss.length) { o.state = 'booked'; o.slot = { d: ss[0].date, h: ss[0].h }; }
    else o.state = st.mode === 'book' ? 'open' : 'none';
  } else { o.no = w.nextNo; o.mon = addD(w.mon, 7); o.state = 'later'; }
  if (o.state !== 'booked' && ((o.exp && o.exp < o.mon) || !(+me.left > 0))) o.state = 'none';
  /* tuần cuối của gói: các buổi đã đặt từ hôm nay đã dùng hết số buổi còn lại → tuần sau không còn gì để đặt (không hứa ô lịch) */
  var today = isoOf(now()), upcoming = (st.mine && st.mine.sessions || []).filter(function (s) { return s.date >= today && s.st !== 'done' && s.st !== 'absent'; }).length;
  if (o.state === 'later' && +me.left - upcoming <= 0) o.state = 'none';
  return o;
}
function keOpen() {
  if (!KS.st || !KS.M || !S.st) return;
  if (S.sending) { toast('Đang gửi lịch. Chờ một chút rồi mở nhé.'); return; }
  keMark(KS.st); keHintOff(true);
  /* tk: đuôi mã nhớ máy — ke.html chỉ mở khi máy còn đúng phiên này */
  var ok = SS.set('ke_payload', JSON.stringify({ story: KS.st, next: keNext(), nav: true, tk: String(TOK.get()).slice(-16) }));
  if (!ok) { toast('Trình duyệt đang chặn bộ nhớ tạm. Chưa mở được câu chuyện.'); hdRight(); return; }
  location.href = 'ke.html' + (QC ? '?qc' : '');
}
/* khách đã hết gói (state ended — chủ studio 17/11): hỏi câu chuyện rồi vào thẳng ke.html, mở ở "Khoe thành tích" (ke.js). Thay trang này
   trong lịch sử (location.replace): nút Lùi không quay lại một trang đặt lịch không dùng được nữa. Chưa bật (KE_LIVE) / chưa có câu
   chuyện / lỗi mạng → màn "Gói tập đã kết thúc". */
/* Màn "ended" là chỗ đứng của khách đã hết gói trên trang này: có câu chuyện → nút "Xem lại câu chuyện" + "Không phải bạn?"; chưa có →
   lời cảm ơn. Vào thẳng hành trình CHỈ MỘT LẦN mỗi phiên tab (ke_auto = đuôi mã nhớ máy): nút Lùi từ ke.html trở về màn này, không bị
   đẩy sang ke.html lần nữa (không kẹt), và ke.html không mở được thì cũng không chuyển qua lại mãi. */
var KE_END = { req: null, story: null };
function keEndOpen() {
  var tok = TOK.get(), story = KE_END.story;
  if (!tok || !story) return false;
  if (!SS.set('ke_payload', JSON.stringify({ story: story, next: { state: 'ended' }, nav: true, tk: String(tok).slice(-16) }))) return false;
  SS.set('ke_auto', String(tok).slice(-16)); keMark(story);
  location.href = 'ke.html' + (QC ? '?qc' : '');
  return true;
}
function keEnded(dir, op) {
  if (!S.st || !S.st.ended) return;
  if ((!QC && !KE_LIVE) || !window.KE) { KE_END.story = null; go('ended', dir, op); return; }
  var tok = TOK.get(); if (!tok) { go('ended', dir, op); return; }
  if (KE_END.req && KE_END.req.tok === tok) return;                   /* đang hỏi */
  if (S.view !== 'ended') go('loading', dir, op);
  var my = KE_END.req = { tok: tok }, g = S.gen;
  call('lt_story', { tok: tok }).then(function (r) {
    if (KE_END.req !== my) return;
    KE_END.req = null;
    if (g !== S.gen || tok !== TOK.get() || !S.st || !S.st.ended) return;   /* đã đăng xuất / người khác vào trong lúc chờ */
    if (r && r.ok === false && r.error === 'het_phien') { signedOut('het_phien'); return; }
    var story = r && r.ok && r.story && typeof r.story === 'object' ? r.story : null;
    KE_END.story = story && window.KE.derive(story) ? story : null;
    go('ended', 'fwd');                                              /* màn đứng (Lùi từ ke.html về đây) */
    if (KE_END.story && SS.get('ke_auto') !== String(tok).slice(-16)) keEndOpen();
  }, function () { if (KE_END.req === my) KE_END.req = null; if (g === S.gen && S.st && S.st.ended) go('ended', 'fwd'); });
}
/* câu gợi ý lần đầu: B0B nhìn thẻ, một câu dưới thẻ 6 giây (chạm đâu cũng tắt) */
var KH = { t: 0 };
function keHint() {
  if (!KS.M || keSeen() || LS.get('ke_hint:' + keSid()) || $('#khint')) return;
  clearTimeout(KH.t);
  KH.t = setTimeout(function () {
    var chip = $('#kchip'); if (!chip || keSeen() || $('#khint') || LS.get('ke_hint:' + keSid())) return;
    if ($('#app').inert) { keHint(); return; }                       /* cửa sổ (nhịp tập …) đang che trang: đợi khách đóng rồi mới gợi ý */
    LS.set('ke_hint:' + keSid(), '1');
    var tip = document.createElement('div'); tip.className = 'khint'; tip.id = 'khint'; tip.setAttribute('role', 'status');
    tip.textContent = KS.M.call + ' ơi, mình kể lại ' + KS.M.W + ' tuần tập của bạn rồi. Bấm vào xem nhé.';
    $('#hd').appendChild(tip);
    bobEmit('toast', { el: chip });
    KH.t = setTimeout(function () { keHintOff(); }, 6000);
  }, 1200);
}
function keHintOff(instant) {
  clearTimeout(KH.t);
  var t = $('#khint'); if (!t) return;
  t.removeAttribute('id');
  if (instant || rm()) { t.remove(); return; }
  t.classList.add('out'); setTimeout(function () { t.remove(); }, 200);
}
document.addEventListener('pointerdown', function () { if ($('#khint')) keHintOff(); }, true);
/* quay lại từ ke.html (bộ nhớ đệm trang / tab hiện lại): thẻ đọc lại đã mở / biệt danh */
window.addEventListener('pageshow', function (e) {
  hdRight();
  /* Lùi từ ke.html (trang lấy lại từ bộ nhớ đệm đúng lúc đang "loading" trước khi chuyển) → màn đứng của khách đã hết gói */
  if (e.persisted && S.st && S.st.ended && S.view !== 'ended') { KE_END.req = null; go('ended', 'back'); }
});
document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') hdRight(); });

/* ============================== KHUNG MÀN (vào / ra như app coach) ============================== */
function show(page, dir, instant) {
  var main = $('#main'), cur = S.page;
  if (cur && cur !== page) {
    if (instant || rm()) cur.remove();
    else {
      /* màn đang ra còn trong DOM ~230 ms: bỏ id để mọi $('#…') tìm đúng màn mới, và không cho tiêu điểm / trình đọc màn hình vào */
      $$('[id]', cur).forEach(function (e) { e.removeAttribute('id'); });
      cur.inert = true; cur.setAttribute('aria-hidden', 'true');
      cur.classList.remove('enter-fwd', 'enter-back'); void cur.offsetWidth;
      cur.classList.add(dir === 'back' ? 'leave-back' : 'leave-fwd');
      setTimeout(function () { if (cur.parentNode) cur.remove(); }, 230);
    }
  }
  main.appendChild(page);
  if (!instant && !rm()) {
    void page.offsetWidth;
    page.classList.add(dir === 'back' ? 'enter-back' : 'enter-fwd');
    setTimeout(function () { page.classList.remove('enter-fwd', 'enter-back'); }, 760);
  }
  S.page = page;
  bobSlot(page);
  if (desk()) main.scrollTop = 0; else if (window.scrollY > 0) window.scrollTo(0, 0);
}
function pageEl(cls, html) {
  var p = document.createElement('section'); p.className = 'page ' + (cls || ''); p.innerHTML = html;
  /* CSP style-src 'self' chặn thuộc tính style trong markup → bố cục tính lúc chạy (bảng giờ gói 1:2) đặt qua CSSOM */
  $$('[data-gtr]', p).forEach(function (e) { e.style.gridTemplateRows = e.getAttribute('data-gtr'); });
  $$('[data-gc]', p).forEach(function (e) { e.style.gridColumn = e.getAttribute('data-gc'); });
  $$('.wk[data-n]', p).forEach(function (e) { e.style.setProperty('--n', e.getAttribute('data-n')); });
  return p;
}

/* sàn desktop + thanh đáy mobile: đổi nội dung bằng fade-through (tắt 100 ms rồi mới vào 220 ms, trồi 8px) */
function swapRegion(el, html, instant) {
  if (!el) return;
  var key = 'rg' + el.id;
  if (el._html === html) return;
  el._html = html;
  if (instant || rm() || !el.firstElementChild) { twKill(key); el.innerHTML = html; el.style.opacity = ''; el.style.transform = ''; regionDone(el); return; }
  var from = el.style.opacity === '' ? 1 : +el.style.opacity;
  tw({ key: key, from: from, to: 0, dur: .1 * Math.max(from, .3), ease: LIN, set: function (v) { el.style.opacity = v; }, done: function () {
    el.innerHTML = el._html; regionDone(el);
    tw({ key: key, from: 0, to: 1, dur: .22, ease: EO, set: function (v) { el.style.opacity = v; el.style.transform = 'translateY(' + ((1 - v) * 8).toFixed(2) + 'px)'; }, done: function () { el.style.opacity = ''; el.style.transform = ''; } });
  } });
}
function regionDone(el) {
  if (el.id === 'mbar') { $('#app').classList.toggle('has-mbar', !!el.innerHTML.trim()); mbarSize(); }
  if (el._after) { var f = el._after; el._after = null; f(); }
}
function setFloor(html, after, instant) { var f = $('#floor'); f._after = after || null; swapRegion(f, html, instant); if (f._html === html && after && !f._after) after(); }
function setMbar(html, after, instant) { var f = $('#mbar'); f._after = after || null; swapRegion(f, html, instant); if (f._html === html && after && !f._after) after(); }
function mbarSize() { var b = $('#mbar'); $('#app').style.setProperty('--mbh', (b.offsetHeight + 16) + 'px'); }

/* ============================== ĐIỀU HƯỚNG ============================== */
function go(view, dir, op) {
  op = op || {};
  closeSheet(true); closeDrawer(true);
  if (YE.d) setTimeout(winTry, 0);                                         /* khách chưa chấm điểm, lúc nãy đang dở việc: sang màn rảnh thì hỏi */
  if (WIN.on && (view !== S.view || (view !== 'book' && view !== 'ticket'))) winClose(true);   /* làm mới ngầm vẽ lại đúng màn cũ thì cửa sổ vẫn mở */
  if (op.morph && view === 'ticket' && S.view === 'ticket' && S.page && S.page.isConnected) { morphTicket(op); return; }
  var prev = S.view; S.view = view;
  var r = VIEWS[view](op);
  show(r.page, dir || 'fwd', op.instant);
  setFloor(r.floor || '', r.floorAfter, op.instant);
  setMbar(r.mbar || '', r.mbarAfter, op.instant);
  $('#mbar').classList.toggle('mb-ke', !!r.mbarKe);   /* E01: kẻ trên thanh đáy 10 % (các thanh khác 8 %) */
  headerFor();
  bobMood(r.mood || 'observe');
  if (r.after) r.after();
  if (op.push && history.pushState) history.pushState({ v: view }, '');
  /* tiêu điểm vào màn mới (ô nhập nếu có, không thì tiêu đề) — không để rơi về <body> */
  if (prev !== view) { var f = r.page.querySelector('[data-focus]') || r.page.querySelector('h1[tabindex]'); if (f && !op.noFocus) { try { f.focus({ preventScroll: true }); } catch (e) { f.focus(); } } }
}
/* phiếu → phiếu CÙNG một tờ (Xong: "Đã đặt / thêm / đổi lịch" → "Lịch tập tuần"): tờ phiếu đứng yên — không trượt trang, không diễn lại
   vé vào, giấy 3D giữ nguyên dáng (cùng phần tử, cùng canvas). Chỉ chữ chào đổi kiểu fade-through như thanh nút đáy / sàn (tắt 100 ms →
   vào 220 ms, trồi 8 px). Khối chào đổi cao (2 dòng phụ → 1) thì phiếu trượt êm tới chỗ mới: dịch khung phiếu bằng translate (đo của tk3d
   lấy theo khung phiếu nên không lệch), giữ nguyên cỡ phiếu trừ khi không còn vừa màn */
function morphTicket(op) {
  var page = S.page, r = VIEWS.ticket(op), tx = page.querySelector('.hello-tx'), ntx = r.page.querySelector('.hello-tx');
  var st = page.querySelector('.tk-stage'), fit = page.querySelector('#tkfit');
  /* vé nào khác nội dung (desktop: bỏ "· MỚI" của phiếu đã đổi) thì thay riêng vé đó tại chỗ; là vé đang hiện → bản 3D gắn lại ngay ở
     dáng cuối (đường làm mới ngầm: không thả lỏng lại). Vé dọc mobile không đổi → giữ nguyên phần tử */
  var any = false, cur = false;
  ['W', 'T'].forEach(function (k) {
    var el = page.querySelector('#tk' + k), nel = r.page.querySelector('#tk' + k);
    if (!el || !nel || page['_tk' + k] === r.page['_tk' + k]) return;
    el.parentNode.replaceChild(nel, el); page['_tk' + k] = r.page['_tk' + k]; any = true;
    if (k === (desk() ? 'W' : 'T')) cur = true;
  });
  if (any) { tkFit(true); tkPaper(); }
  if (cur) tk3dGo({ instant: true });
  setFloor(r.floor || '', r.floorAfter);
  updatePairLine();   /* dòng nhịp gói chỉ có ở phiếu thường (home): vừa đặt xong → "Xong" thì hiện */
  setMbar(r.mbar || '', function () { if (S.view === 'ticket' && S.page === page) { tkFit(true); tkPaper(); } });
  $('#mbar').classList.toggle('mb-ke', !!r.mbarKe);
  headerFor();
  bobMood(r.mood || 'observe');
  if (op.push && history.pushState) history.pushState({ v: 'ticket' }, '');
  if (!tx || !ntx) return;
  var html = ntx.innerHTML;
  function swap() {
    var y0 = fit ? fit.getBoundingClientRect().top : 0;
    tx.innerHTML = html;
    tkFit(true);
    var h1 = tx.querySelector('h1'); if (h1) try { h1.focus({ preventScroll: true }); } catch (e) { h1.focus(); }
    var dy = fit ? y0 - fit.getBoundingClientRect().top : 0;
    if (!st || Math.abs(dy) < .5 || rm()) { tkPaper(); return; }
    st.style.transform = 'translateY(' + dy.toFixed(2) + 'px)';
    tw({ key: 'tkslide', from: dy, to: 0, dur: .36, ease: EO, set: function (v) { st.style.transform = 'translateY(' + v.toFixed(2) + 'px)'; },
         done: function () { st.style.transform = ''; tkPaper(); } });
  }
  if (rm()) { swap(); return; }
  twKill('hello');
  tw({ key: 'hello', from: 1, to: 0, dur: .1, ease: LIN, set: function (v) { tx.style.opacity = v; }, done: function () {
    if (S.page !== page) return;
    swap();
    tw({ key: 'hello', from: 0, to: 1, dur: .22, ease: EO, set: function (v) { tx.style.opacity = v; tx.style.transform = 'translateY(' + ((1 - v) * 8).toFixed(2) + 'px)'; },
         done: function () { tx.style.opacity = ''; tx.style.transform = ''; } });
  } });
}
window.addEventListener('popstate', function () {
  if (S.view === 'verify' || S.view === 'lock') { go('find', 'back'); return; }
  if (S.view === 'change' || (S.view === 'book' && S.addMode)) leaveToTicket();
});
/* rời màn thêm buổi / đổi lịch về phiếu. Lệnh chờ chưa rõ kết quả thì bỏ (máy chủ kiểm bản phiếu nên lệnh mới sau này không thể
   thành ghi hai lần) và hỏi lại lịch ngay để phiếu hiện đúng nếu chính lệnh đó đã vào sổ */
function leaveToTicket() {
  var had = !!S.pending && !S.sending;
  S.addMode = false; S.picks = []; S.gone = []; S.notice = null; S.chg = { from: null, to: null };
  if (!S.sending) { S.pending = null; savePend(); }
  go('ticket', 'back', { variant: 'home' });
  if (had) refresh(true);
}

/* ============================== MÀN CHUNG ============================== */
function helloHTML(o) {
  return '<div class="hello rs' + (o.info ? ' hello-bk' : '') + '">' +
    '<div class="hello-row"><div class="hello-tx">' +
      '<h1 tabindex="-1">' + esc(o.title) + '</h1>' +
      (o.sub ? '<p class="sub" id="hSub">' + lnHTML(o.sub, 'wrap') + '</p>' : '') +
      (o.sub2 ? '<p class="sub">' + esc(o.sub2) + '</p>' : '') +
      (o.info ? '<p class="info m"><span>' + lnHTML(o.info) + '</span><button class="ib ib-24 ib-tron" data-a="info" aria-label="Gói & luật đặt lịch">' + ico('info') + '</button></p>' : '') +
      (o.notYou ? '<div class="notyou"><button class="btn btn-chu cs" type="button" data-a="notyou"><span class="bt">Không phải bạn?</span></button></div>' : '') +
    '</div><div class="bob-slot m"></div></div>' +
  '</div>';
}
function infoBtn() { return '<button class="btn btn-chu cm" type="button" data-a="info">' + ico('info') + '<span class="bt">Gói & luật đặt lịch</span></button>'; }
function specHTML(v, k) { return '<div class="spec"><span class="v">' + esc(v) + '</span><span class="k">' + esc(k) + '</span></div>'; }
function noticeHTML(n) {
  if (!n) return '';
  var acts = (n.sugs || []).map(function (s) { return '<button class="btn btn-s btn-phu" type="button" data-a="sug" data-d="' + esc(s.date) + '" data-h="' + esc(s.h) + '">' + esc(hm(s.h)) + '</button>'; }).join('') +
    /* sàn desktop: Acid dành cho nút chốt (Đặt lịch) ở cột trái → hành động chính của thông báo dùng nút Mực */
    (n.acts || []).map(function (x) { return '<button class="btn btn-s ' + (x.main ? 'btn-toi' : 'btn-phu') + '" type="button" data-a="' + esc(x.a) + '" data-d="' + esc(x.d) + '" data-h="' + esc(x.h) + '"><span>' + esc(x.label) + '</span></button>'; }).join('');
  return '<div class="nt' + (n.tone === 'warn' ? ' warn' : '') + (n.type === 'inv' ? ' pair' : '') + (n.type === 'pace' ? ' pace' : '') + '" role="status">' + sigIco(noteIco(n)) +
    '<div class="nt-tx"><p class="nt-t">' + esc(n.title) + '</p>' + (n.body ? '<p class="nt-b">' + esc(n.body) + '</p>' : '') + '</div>' +
    (n.type === 'pace' ? paceChart(n.pace, 'pc-d') : '') +
    (acts ? '<div class="nt-act">' + acts + '</div>' : '') + '</div>';
}
function sigIco(n) { return '<span class="nt-ic">' + ico(n) + '</span>'; }
/* ô dấu thẻ thông báo: lời mời tập đôi = icon ghép (như dòng Tập đôi trên phiếu) · cảnh báo · thông tin */
function noteIco(n) { return n.icon || (n.type === 'inv' ? 'pair' : n.tone === 'warn' ? 'warn' : 'info'); }
/* ruột chung của thẻ thông báo mobile (.mnt) và dòng Tập đôi (.prl): icon · tiêu đề (+ "khi nào") · nhãn hành động · chevron.
   Mobile, thẻ có "khi nào" (lớp .w): tiêu đề dòng 1 · khi nào + nhãn dòng 2 (mono) → không bao giờ cắt mất giờ. Desktop: một dòng "… · khi nào". */
function pcIn(icon, cls, t, w, label) {
  return ico(icon) + '<span class="' + cls + '"><span class="pt">' + esc(t) + '</span>' + (w ? '<span class="pw"><span class="pw-s"> · </span>' + esc(w) + '</span>' : '') + '</span>' +
    (label ? '<span class="prl-c">' + esc(label) + '</span>' : '') + ico('chev', 'chev');
}
/* hào quang Acid (app.css + beamMount bên dưới) cho thẻ kích cầu ghép cặp 1:2: lời mời cho mình · "Mời bạn" / "Mời bạn khác"
   (chủ studio 20/10 · 21/10). Markup chỉ đánh dấu data-beam; lớp hào quang do beamMount dựng. Dải sàn desktop có lời mời: lớp .flb data-beam="strip". */
var BEAM = ' data-beam="card"', FLB = '<div class="flb" data-beam="strip" aria-hidden="true"></div>';
/* thẻ thông báo / thẻ tia chỉ bắt đầu khi THẬT SỰ được thấy (1.2.0 chạy ngay lúc thẻ vào DOM — giữa cảnh trang trượt vào — nên chủ studio
   không thấy): trang vào xong · sàn / thẻ hiện xong · không có cửa sổ, ngăn kéo che · tab đang mở → lặng SIG_BEAT ms → gắn .sig-in, B0B
   quay nhìn thẻ thông báo đúng lúc đó. Thẻ đang ẩn (thẻ mobile trên desktop…) gắn luôn. Giảm chuyển động: gắn ngay.
   (Hào quang không đợi mốc này: chạy trên compositor, bắt đầu ngay khi thẻ vào khung nhìn — viền nền kẻ cùng lúc trang trượt vào.) */
var SIG = { calm: 0 }, SIG_BEAT = 160;
function sigWatch() {
  var els = $$('#floor .nt:not(.sig-in), #mNote .mnt:not(.sig-in)'), seen = [];
  if (!els.length) return;
  els.forEach(function (e) { if (rm() || !e.getClientRects().length) e.classList.add('sig-in'); else seen.push(e); });
  if (!seen.length) return;
  var sh = $('#sheet'), dr = $('#drawer'), t = performance.now();
  var still = !document.hidden && !$('.page.enter-fwd, .page.enter-back, .page.leave-fwd, .page.leave-back') && $('#floor').style.opacity === '' &&
    sh.hidden && dr.hidden && seen.every(function (e) { return e.style.opacity === ''; });
  if (!still) { SIG.calm = 0; return; }
  if (!SIG.calm) SIG.calm = t;
  if (t - SIG.calm < SIG_BEAT) return;
  SIG.calm = 0;
  seen.forEach(function (e) { e.classList.add('sig-in'); });
  try { bobWatch(); } catch (e) { /* bỏ qua */ }
}

/* ============================== HÀO QUANG ACID ============================== */
/* Figma 00e "Hào quang Acid" (chủ studio 21/10) cho thẻ kích cầu ghép cặp 1:2. Một chu kỳ 8 s:
   · BẬT 0–1,5 s: viền nền (1 px Lá 40 %) kẻ từ giữa mép trên tách hai ngả, gặp nhau ở giữa mép dưới (0,15–1,15 s) · hào quang môi
     trường bừng lên (nhoè 40 → 22) · hai nguồn sáng Acid + Bạc hà hiện dần (0,7–1,3 s)
   · DUY TRÌ 1,5–7 s: hai nguồn sáng chạy vòng theo chiều kim đồng hồ, lệch nửa vòng, 1 vòng / 8 s, đều px/s qua cả góc · hào quang thở
     2 s / nhịp, phổ màu xoay 180° / chu kỳ
   · TẮT 7–8 s: nguồn sáng ẩn, viền nền xoá cùng chiều kẻ, hào quang tắt
   Chạy 3 chu kỳ rồi đứng ở trạng thái tĩnh: viền nền + hào quang 45 % (= giảm chuyển động). Dải sàn desktop: viền nền kẻ từ giữa thông
   báo ra hai phía · tia Acid sang trái, Bạc hà sang phải, 380 px/s, hai lượt mỗi chu kỳ · hồ sáng 640 × 128 tâm ở trên cụm nút, nằm
   DƯỚI nội dung trang (thở + co giãn ngang 8 %).
   Giữ chuẩn 1.4.0: chỉ compositor — mọi lớp vẽ MỘT lần (gradient, mặt nạ tĩnh), chuyển động là Web Animations chỉ đổi transform /
   opacity; không filter, không mix-blend-mode, không @property, không stroke-dashoffset (Figma ghi dashoffset + drop-shadow: cùng hình
   nhưng vẽ lại mỗi khung). Nhoè dựng bằng mặt nạ Gauss tính sẵn (σ = bán kính Figma / 2); bóng phát sáng 3 · 10 · 26 px = mặt nạ tổng
   3 Gauss quanh nét 1 px; nét viền nền kẻ / xoá = đoạn thẳng co giãn theo đúng đường cong cubic-bezier(.65, 0, .35, 1).
   Một đồng hồ cho mọi lớp của một hào quang: mọi animation cùng startTime = b.o, mốc trong chuỗi 3 chu kỳ nằm sẵn trong keyframe →
   dừng / chạy / đổi cỡ không bao giờ lệch nhau. Chỉ chạy khi thật sự được thấy: trong khung nhìn (IntersectionObserver) · tab đang mở ·
   không cửa sổ / ngăn kéo che (#app inert). */
var HQ = { T: 8000, N: 3, R: 4, LC: 130, LEAD: 5, LAG: 4, G: 10, AE: 14, AS: 11, AS0: 20, V: .38, LS: 150, PASS: [900, 4500], STEP: 16,
           ro: null, io: null, hold: false };
/* T: chu kỳ · N: số chu kỳ · R: bo góc thẻ · LC: dài nguồn sáng thẻ · LEAD / LAG: bóng phát sáng tràn trước mũi / sau đuôi · G: dải bóng
   mỗi phía nét (10 px — chủ studio 21/10; mốc cuối kéo về 0 cho không có mép; khớp .flb trong app.css) · AE / AS / AS0: hào quang lề 14, σ 11 (nhoè 22), lúc bật σ 20 (nhoè 40) · V / LS / PASS: dải sàn 380 px/s, đuôi 150 px,
   hai lượt bắt đầu ở 0,9 s và 4,5 s · STEP: lấy mẫu đường cong kẻ / xoá mỗi khung 60 Hz (nội suy thẳng giữa hai mẫu lệch < 1 px kể cả nửa sàn 1100 px) · hold: đang có cửa sổ / ngăn kéo che (beamHold) */
/* hai nguồn sáng: 8 nấc đầu → đuôi (Figma: 8 nét chồng cùng đầu, nấc k dài k/8, độ đục riêng) · g: màu bóng phát sáng */
var HQ_SRC = [{ c: ['#EDFF66', '#E2FF33', '#D4FF00', '#C6F500', '#B1EA00', '#98D400', '#7DB800', '#7DB800'], g: [212, 255, 0] },
              { c: ['#C9FFE6', '#9BFFD2', '#6CF8BE', '#4FF2B0', '#38E0A0', '#26C98C', '#1FB57D', '#1FB57D'], g: [79, 242, 176] }];
var HQ_OP = [1, 1, .95, .85, .7, .5, .32, .16];
/* đủ Web Animations (animate · startTime · setKeyframes · updateTiming); thiếu → trạng thái tĩnh, không lỗi */
var BM_CAN = typeof Element !== 'undefined' && typeof Element.prototype.animate === 'function' && typeof KeyframeEffect !== 'undefined' &&
  typeof KeyframeEffect.prototype.setKeyframes === 'function' && typeof AnimationEffect !== 'undefined' && typeof AnimationEffect.prototype.updateTiming === 'function';
function bmEl(tag, cls, host) { var e = document.createElement(tag); e.className = cls; if (host) host.appendChild(e); return e; }
function bmPx(v) { return Math.round(v * 100) / 100 + 'px'; }
function bmMod(a, m) { return (a % m + m) % m; }
function bmNow() { return document.timeline && document.timeline.currentTime != null ? document.timeline.currentTime : performance.now(); }
function hqHex(h) { return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; }
function hqRgba(c, a) { return 'rgba(' + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + ',' + Math.round(a * 1000) / 1000 + ')'; }
function hqR(v) { return Math.round(v * 1e4) / 1e4; }

/* ---- màu nguồn sáng ---- */
/* màu thật của từng nấc (đầu → đuôi): chỗ của nấc k chỉ còn các nét k..8 chồng lên nhau → hợp "over" từ nét dưới cùng lên */
function hqSteps(src) {
  return src.c.map(function (x, k) {
    var p = [0, 0, 0], a = 0;
    for (var j = src.c.length - 1; j >= k; j--) { var c = hqHex(src.c[j]), o = HQ_OP[j]; for (var i = 0; i < 3; i++) p[i] = c[i] * o + p[i] * (1 - o); a = o + a * (1 - o); }
    return { c: p.map(function (v) { return v / a; }), a: a };
  });
}
var HQ_ST = HQ_SRC.map(hqSteps);
/* điểm dừng dọc nguồn sáng: đuôi ở x0, mũi ở x0 + L, mốc ở giữa từng nấc (nội suy liền thay cho 8 bậc của Figma) · g: chỉ lấy độ đục */
function hqTail(st, x0, L, g) {
  var n = st.length, col = function (s) { return g ? hqRgba(g, s.a) : hqRgba(s.c, s.a); }, out = [col(st[n - 1]) + ' ' + bmPx(x0)];
  for (var k = n - 1; k >= 0; k--) out.push(col(st[k]) + ' ' + bmPx(x0 + L - (k + .5) * L / n));
  out.push(col(st[0]) + ' ' + bmPx(x0 + L));
  return out;
}
/* lõi: đuôi → mũi, mũi cắt gọn (1 px khử răng cưa) */
function hqCore(st, L, hz) { return 'linear-gradient(' + (hz ? '90deg' : '180deg') + ', ' + hqTail(st, 0, L).concat('transparent ' + bmPx(L + 1)).join(', ') + ')'; }
/* bóng phát sáng dọc nét: cùng độ đục với lõi, một màu bóng; tắt dần LAG px sau đuôi, LEAD px trước mũi */
function hqHalo(st, g, L, hz) {
  var h = HQ.LAG + L;
  return 'linear-gradient(' + (hz ? '90deg' : '180deg') + ', ' + ['transparent 0px'].concat(hqTail(st, HQ.LAG, L, g),
    [hqRgba(g, .55) + ' ' + bmPx(h + 1), hqRgba(g, .2) + ' ' + bmPx(h + 2.5), 'transparent ' + bmPx(h + HQ.LEAD)]).join(', ') + ')';
}

/* ---- đường cong · nhoè ---- */
function hqBez(x1, y1, x2, y2) {                 /* cubic-bezier(x1, y1, x2, y2): f(x) → y (chia đôi theo tham số, sai số < 1e-9) */
  var B = function (t, a, b) { var u = 1 - t; return 3 * u * u * t * a + 3 * u * t * t * b + t * t * t; };
  return function (x) {
    if (x <= 0) return 0; if (x >= 1) return 1;
    var lo = 0, hi = 1; for (var i = 0; i < 32; i++) { var m = (lo + hi) / 2; if (B(m, x1, x2) < x) lo = m; else hi = m; }
    return B((lo + hi) / 2, y1, y2);
  };
}
var HQ_IO = hqBez(.65, 0, .35, 1);
function hqInv(f, y) { if (y <= 0) return 0; if (y >= 1) return 1; var lo = 0, hi = 1; for (var i = 0; i < 32; i++) { var m = (lo + hi) / 2; if (f(m) < y) lo = m; else hi = m; } return (lo + hi) / 2; }
function hqPhi(x) {                              /* phân phối chuẩn tích luỹ (Abramowitz–Stegun 7.1.26, sai số < 1,5e-7) */
  var z = Math.abs(x) / Math.SQRT2, t = 1 / (1 + .3275911 * z);
  var y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - .284496736) * t + .254829592) * t * Math.exp(-z * z);
  return .5 * (1 + (x < 0 ? -y : y));
}
/* bóng phát sáng Figma (3 px 90 % · 10 px 50 % · 26 px 28 %, không lệch) của nét dày w (1 px — chủ studio 21/10), ở khoảng cách d tới
   tâm nét: tổng 3 Gauss */
function hqGlow(d, w) {
  var A = [.9, .5, .28], S = [1.5, 5, 13], h = (w || 1) / 2, v = 0;
  for (var i = 0; i < 3; i++) v += A[i] * (hqPhi((d + h) / S[i]) - hqPhi((d - h) / S[i]));
  return v;
}
var HQ_X = [12, 10, 8, 6, 5, 4, 3, 2, 1.5, 1, .5, 0];   /* khoảng cách tới mép nét để lấy mẫu mặt nạ bóng */
function hqA(v) { return 'rgba(0,0,0,' + Math.round(v * 1000) / 1000 + ')'; }
function hqGx(bw, x) { return x >= HQ.G ? 0 : hqGlow(bw / 2 + x, bw); }   /* mốc ngoài cùng = 0: dải bóng tắt hẳn ở mép vùng, không thành vạch */
/* mặt nạ cắt ngang dải bóng (dọc trục vuông góc nét): nét chiếm [top, top + bw], thủng đúng chỗ nét (lõi ở lớp dưới), hai bên tắt dần G px */
function hqProf(top, bw) {
  var out = [];
  HQ_X.forEach(function (x) { if (x <= HQ.G) out.push(hqA(hqGx(bw, x)) + ' ' + bmPx(top - x)); });
  out.push('transparent ' + bmPx(top), 'transparent ' + bmPx(top + bw));
  HQ_X.slice().reverse().forEach(function (x) { if (x <= HQ.G) out.push(hqA(hqGx(bw, x)) + ' ' + bmPx(top + bw + x)); });
  return out.join(', ');
}
/* mặt nạ bóng ở góc bo (theo bán kính ρ từ tâm cung): trong cung · thủng đúng vành · ngoài cung */
function hqRad(r, bw) {
  var c = r - bw / 2, out = [0, (r - bw) / 2, r - bw].map(function (p) { return hqA(hqGlow(c - p, bw)) + ' ' + bmPx(p); });
  out.push('transparent ' + bmPx(r - bw), 'transparent ' + bmPx(r));
  HQ_X.slice().reverse().forEach(function (x) { if (x <= HQ.G) out.push(hqA(hqGx(bw, x)) + ' ' + bmPx(r + x)); });
  return out.join(', ');
}
function hqMask(s, im, sz, ps) {
  s.webkitMaskImage = s.maskImage = im.join(', '); s.webkitMaskSize = s.maskSize = sz.join(', ');
  s.webkitMaskPosition = s.maskPosition = ps.join(', '); s.webkitMaskRepeat = s.maskRepeat = 'no-repeat';
}
function hqBox(el, x, y, w, h) { var s = el.style; s.left = bmPx(x); s.top = bmPx(y); s.width = bmPx(w); s.height = bmPx(h); }

/* ---- keyframe cho cả chuỗi N chu kỳ ---- */
/* fn(last) trả các mốc của MỘT chu kỳ: [t (ms trong chu kỳ, tăng dần), thuộc tính, easing của đoạn sau mốc] — chu kỳ cuối (last) kết ở trạng thái tĩnh */
function hqSeq(fn) {
  var D = HQ.T * HQ.N, out = [];
  for (var c = 0; c < HQ.N; c++) fn(c === HQ.N - 1).forEach(function (p) {
    var k = { offset: Math.max(0, Math.min(1, (c * HQ.T + p[0]) / D)), easing: p[2] || 'linear' };
    for (var x in p[1]) k[x] = p[1][x];
    out.push(k);
  });
  return out;
}
function hqAll() { return { duration: HQ.T * HQ.N, fill: 'both', easing: 'linear' }; }
function hqO(v) { return { opacity: v }; }
/* đoạn viền nền dài len, nằm ở [sa, sa + len] trên đường kẻ dài Ph: kẻ trong dr = [bắt đầu, dài] theo cubic-bezier(.65, 0, .35, 1),
   xoá cùng chiều trong er (null = chu kỳ cuối, giữ nguyên). Hiện [d, a] của đoạn = translate(σ·d) scale((a − d) / len) quanh đầu đoạn.
   Mốc đúng lúc mặt trước đi qua đầu / cuối đoạn + lấy mẫu mỗi STEP ms ở giữa → nét đi liền qua chỗ nối hai đoạn */
function hqLine(sa, len, Ph, ax, sg, dr, er) {
  len = Math.max(len, .01); Ph = Math.max(Ph, .01);
  var f = HQ_IO, tf = function (a, d) { return { transform: 'translate' + ax + '(' + bmPx(sg * d) + ') scale' + ax + '(' + hqR((a - d) / len) + ')' }; };
  var at = function (w, t) { return Math.max(0, Math.min(len, Ph * f((t - w[0]) / w[1]) - sa)); };
  var span = function (w) {
    var ta = w[0] + w[1] * hqInv(f, sa / Ph), tb = w[0] + w[1] * hqInv(f, (sa + len) / Ph), out = [ta];
    for (var t = (Math.floor(ta / HQ.STEP) + 1) * HQ.STEP; t < tb; t += HQ.STEP) out.push(t);
    out.push(tb); return out;
  };
  var p = [[0, tf(0, 0)]];
  span(dr).forEach(function (t) { p.push([t, tf(at(dr, t), 0)]); });
  if (er) { span(er).forEach(function (t) { p.push([t, tf(len, at(er, t))]); }); p.push([HQ.T, tf(len, len)]); }
  else p.push([HQ.T, tf(len, 0)]);
  return p;
}
/* nhịp chung · hào quang · hồ sáng (Figma 00e, mốc ms trong chu kỳ) */
function hqFade() { return [[0, hqO(0)], [700, hqO(0), 'ease-out'], [1300, hqO(1)], [7100, hqO(1), 'ease-in'], [7800, hqO(0)], [HQ.T, hqO(0)]]; }
function hqAura(last) {
  var io = 'ease-in-out';
  return [[0, hqO(0)], [350, hqO(0), 'ease-out'], [1250, hqO(.62), io], [1900, hqO(.5), io], [2900, hqO(.3), io], [3900, hqO(.5), io], [4900, hqO(.3), io],
          [5900, hqO(.5), io], [6600, hqO(.34), io]].concat(last ? [[7100, hqO(.45)], [HQ.T, hqO(.45)]] : [[7100, hqO(.45), 'ease-in'], [7850, hqO(0)], [HQ.T, hqO(0)]]);
}
function hqPoolO(last) {
  var io = 'ease-in-out';
  return [[0, hqO(0)], [350, hqO(0), 'ease-out'], [1500, hqO(.6), io], [2500, hqO(.4), io], [3500, hqO(.6), io], [4500, hqO(.4), io], [5500, hqO(.6), io],
          [6500, hqO(.42), io]].concat(last ? [[7100, hqO(.45)], [HQ.T, hqO(.45)]] : [[7100, hqO(.55), 'ease-in'], [7850, hqO(0)], [HQ.T, hqO(0)]]);
}
function hqSc(x, y) { return { transform: 'scale(' + hqR(x) + ',' + hqR(y) + ')' }; }
function hqPoolS(last) {
  var io = 'ease-in-out';
  return [[0, hqSc(.6, .6)], [350, hqSc(.6, .6), 'ease-out'], [1500, hqSc(1, 1), io], [4000, hqSc(1.08, 1), io]]
    .concat(last ? [[7100, hqSc(1, 1)], [HQ.T, hqSc(1, 1)]] : [[7100, hqSc(1, 1), 'ease-in'], [7850, hqSc(.8, .8)], [HQ.T, hqSc(.6, .6)]]);
}
/* phổ hào quang xoay đúng 180° / chu kỳ (22,5°/s), 2 s cuối chuỗi giảm tốc về 0 (ease-out bậc 2, vận tốc liền) → dừng ở 517,5° ≡ 157,5°
   = góc tĩnh trong app.css (.bm-ac) → hết chuỗi / giảm chuyển động trùng nhau, không giật */
function hqSpin() {
  var D = HQ.T * HQ.N, dc = 2000, w = 180 / HQ.T, t1 = D - dc;
  return [{ offset: 0, easing: 'linear', transform: 'rotate(0deg)' }, { offset: t1 / D, easing: 'cubic-bezier(.5,1,.89,1)', transform: 'rotate(' + hqR(w * t1) + 'deg)' },
          { offset: 1, easing: 'linear', transform: 'rotate(' + hqR(w * t1 + w * dc / 2) + 'deg)' }];
}
/* cửa sổ nguồn sáng trượt dọc một vùng cạnh e (chu vi P, đầu nguồn sáng xuất phát ở s0): mỗi vòng vào từ trước đầu vùng, ra hết rồi mới
   nhảy về (P > dài vùng + cửa sổ) · Lw: dài cửa sổ · Lh: phần trước mũi. Pha f của vùng nằm sẵn TRONG keyframe (đứng ở x0 lúc 0, chạm
   cuối lúc (1 − f)·T thì nhảy về đầu): mọi animation cùng một timing — KHÔNG dùng iterationStart / iterations (WebKit cũ bỏ qua
   iterationStart khi chạy trên compositor → mọi cạnh cùng pha 0, hai nguồn sáng chồng nhau) */
function hqLap(key, el, e, Lw, Lh, s0, P) {
  var ax = e.hz ? 'translateX(' : 'translateY(', f = bmMod(s0 - e.sa + Lh, P) / P, x0 = -Lw + f * P, tj = (1 - f) * HQ.T;
  var x = function (u) { return { transform: ax + bmPx(u) + ')' }; };
  return { k: key, el: el, kf: hqSeq(function () { return [[0, x(x0)], [tj, x(P - Lw)], [tj, x(-Lw)], [HQ.T, x(x0)]]; }), t: hqAll() };
}

/* ---- dựng lớp ---- */
/* thẻ: .bm (mặt thẻ Giấy 2, cắt góc bo một lần) = 6 đoạn viền nền · nắp viền nền · lõi nguồn sáng (4 vùng cạnh × 2 cửa sổ) · mặt thẻ ·
   lớp rê chuột │ .bmx (trên mặt thẻ, dưới chữ, tràn ra ngoài) = bóng phát sáng (4 vùng × 2 cửa sổ) │ .bma (dưới thẻ) = hào quang:
   .bm-as mang CẢ hai mặt nạ Gauss (giao nhau) + opacity + co giãn → MỘT lớp vẽ ngoài màn hình cho cả vùng hào quang (lồng 3 lớp tốn gấp
   ba), phổ .bm-ac xoay bên trong */
function hqCardDom(b) {
  var bm = bmEl('div', 'hq bm'), bx = bmEl('div', 'hq bmx'), ba = bmEl('div', 'hq bma'), two = function (x) { return [bmEl('i', 'bm-k', x), bmEl('i', 'bm-k', x)]; };
  b.base = [0, 1, 2, 3, 4, 5].map(function (i) { return bmEl('i', 'bm-b', bm); });
  bmEl('i', 'bm-bc', bm);
  b.cr = bmEl('i', 'bm-cr', bm);
  b.ce = [0, 1, 2, 3].map(function (i) { var x = bmEl('i', 'bm-e e' + i, b.cr); return { x: x, w: two(x) }; });
  b.sf = bmEl('i', 'bm-sf', bm); bmEl('i', 'bm-hv', bm);
  b.gw = bmEl('i', 'bm-gw', bx);
  b.ge = [0, 1, 2, 3].map(function (i) { var x = bmEl('i', 'bm-g e' + i, b.gw); return { x: x, w: two(x) }; });
  b.ba = ba; b.as = bmEl('i', 'bm-as', ba); b.ac = bmEl('i', 'bm-ac', b.as);
  b.lay = [bm, bx, ba];
  b.host.insertBefore(ba, b.host.firstChild); b.host.insertBefore(bx, ba); b.host.insertBefore(bm, bx);
}
/* dải sàn: .bm = 2 nửa viền nền · 2 phía (trái lật gương) × 2 lượt × (bóng + lõi) │ hồ sáng .flp: trong #app, trước <main> → dưới nội dung */
function hqStripDom(b) {
  var bm = bmEl('div', 'hq bm');
  b.base = [bmEl('i', 'bm-b', bm), bmEl('i', 'bm-b', bm)];
  b.cr = bmEl('i', 'bm-cr', bm);
  b.sd = [0, 1].map(function (k) { var x = bmEl('i', 'bm-sd s' + k, b.cr); return { x: x, w: [0, 1].map(function () { return [bmEl('i', 'bm-k g', x), bmEl('i', 'bm-k c', x)]; }) }; });
  b.host.appendChild(bm); b.lay = [bm];
  var app = b.host.closest('.app');
  if (app) { b.pool = bmEl('div', 'hq flp d'); app.insertBefore(b.pool, app.firstChild); b.lay.push(b.pool); }
}
/* dựng lớp cho một phần tử data-beam ("card" | "strip"). o: hào quang vừa bị thay đúng chỗ (beamScan) → {e: đã chạy (ms), done, v: đang thấy} */
function beamMount(host, o) {
  if (host._bm) return;
  $$(':scope > .hq', host).forEach(function (x) { x.remove(); });
  var strip = host.getAttribute('data-beam') === 'strip', still = rm() || !BM_CAN;
  var b = host._bm = { host: host, strip: strip, still: still, done: !!(o && o.done), e: o && !o.done ? Math.max(0, o.e || 0) : 0, o: 0, run: false,
                       vis: o ? !!o.v : !HQ.io, w: 0, h: 0, an: {}, anims: [], lay: [], t: hqSig(host) };
  if (strip) hqStripDom(b); else hqCardDom(b);
  b.lay.forEach(function (l) { l.setAttribute('aria-hidden', 'true'); l.classList.add('wait'); if (still || b.done) l.classList.add('still'); });
  beamFit(host, true);
  if (HQ.ro) HQ.ro.observe(host, { box: 'border-box' });       /* hình học đo theo border-box (box-sizing) */
  if (HQ.io) HQ.io.observe(host);
}
/* đo theo cỡ phần tử (lần đầu · khi đổi cỡ · chữ thông báo sàn đổi cỡ): hình học + keyframe; đồng hồ (startTime / currentTime) giữ nguyên */
function beamFit(host, force) {
  var b = host._bm; if (!b) return;
  /* cỡ thật (có phần lẻ), không dính transform (:active lún .985, cảnh vào trang) */
  var cs = getComputedStyle(host), w = host.getClientRects().length ? parseFloat(cs.width) || 0 : 0, h = w ? parseFloat(cs.height) || 0 : 0;
  if (!w || !h) return;
  if (!force && Math.abs(w - b.w) < .01 && Math.abs(h - b.h) < .01) return;
  b.w = w; b.h = h;
  var specs = b.strip ? hqFitStrip(b, w) : hqFitCard(b, w, h);
  b.lay.forEach(function (l) { l.classList.remove('wait'); });
  if (specs && !b.still && !b.done) hqAnimate(b, specs);
}
function hqFitCard(b, W, H) {
  var r = HQ.R, G = HQ.G, bw = parseFloat(getComputedStyle(b.sf).top) || 1.5, P = 2 * W + 2 * H - 4 * r, Ph = P / 2, Lc = HQ.LC, Lg = HQ.LAG + Lc + HQ.LEAD, specs = [];
  /* hào quang: hộp = thẻ + lề 14 + 3σ (mặt nạ Gauss tĩnh trong CSS), phổ màu vuông ≥ đường chéo để xoay không hở góc */
  var E = HQ.AE + 3 * HQ.AS, aw = W + 2 * E, ah = H + 2 * E, D = Math.ceil(Math.sqrt(aw * aw + ah * ah)) + 2;
  hqBox(b.ba, -E, -E, aw, ah); hqBox(b.ac, (aw - D) / 2, (ah - D) / 2, D, D);
  /* viền nền: 6 đoạn (trên phải · phải · dưới phải | trên trái · trái · dưới trái), cao / rộng R để vành ôm cung góc — nắp 1 px che phần trong */
  [[W / 2, 0, W / 2, r, 0, 'X', 1], [W - r, r, r, H - 2 * r, W / 2, 'Y', 1], [W / 2, H - r, W / 2, r, W / 2 + H - 2 * r, 'X', -1],
   [0, 0, W / 2, r, 0, 'X', -1], [0, r, r, H - 2 * r, W / 2, 'Y', 1], [0, H - r, W / 2, r, W / 2 + H - 2 * r, 'X', 1]].forEach(function (q, i) {
    var el = b.base[i], len = q[5] === 'X' ? q[2] : q[3];
    hqBox(el, q[0], q[1], q[2], q[3]); el.style.transformOrigin = q[6] > 0 ? 'left top' : 'right top';
    specs.push({ k: 'b' + i, el: el, kf: hqSeq(function (last) { return hqLine(q[4], len, Ph, q[5], q[6], [150, 1000], last ? null : [7000, 850]); }), t: hqAll() });
  });
  /* vùng cạnh (như 1.4.0): trên / dưới trọn bề ngang, trái / phải giữa hai góc; dưới / trái xoay 180° → bên trong luôn đi +u.
     Chu vi trải phẳng s ∈ [0, P), P = 2W + 2H − 4R, theo chiều kim đồng hồ từ góc trên trái; sa = s ở u = 0 của vùng */
  var core = [{ x: 0, y: 0, w: W, h: r, len: W, sa: 0, hz: 1 }, { x: W - r, y: r, w: r, h: H - 2 * r, len: H - 2 * r, sa: W, hz: 0 },
              { x: 0, y: H - r, w: W, h: r, len: W, sa: W + H - 2 * r, hz: 1 }, { x: 0, y: r, w: r, h: H - 2 * r, len: H - 2 * r, sa: 2 * W + H - 2 * r, hz: 0 }];
  var th = 2 * G + bw, glow = [{ x: -G, y: -G, w: W + 2 * G, h: th, len: W + 2 * G, sa: -G, hz: 1 }, { x: W - bw - G, y: r, w: th, h: H - 2 * r, len: H - 2 * r, sa: W, hz: 0 },
              { x: -G, y: H - bw - G, w: W + 2 * G, h: th, len: W + 2 * G, sa: W + H - 2 * r - G, hz: 1 }, { x: -G, y: r, w: th, h: H - 2 * r, len: H - 2 * r, sa: 2 * W + H - 2 * r, hz: 0 }];
  if (H - 2 * r < 1 || P < W + 2 * G + Lg + 2) { hqSettle(b); return null; }     /* thẻ quá nhỏ để nguồn sáng đi vòng liền → tĩnh */
  var s0 = [W / 2, W / 2 + P / 2], lin = hqProf(G, bw), rad = hqRad(r, bw), t = bmPx(G + r);
  core.forEach(function (e, i) {
    hqBox(b.ce[i].x, e.x, e.y, e.w, e.h);
    b.ce[i].w.forEach(function (w, k) {
      var s = w.style; if (e.hz) { s.width = bmPx(Lc + 1); s.height = '100%'; } else { s.height = bmPx(Lc + 1); s.width = '100%'; }
      s.backgroundImage = hqCore(HQ_ST[k], Lc, e.hz);
      specs.push(hqLap('c' + i + k, w, e, Lc + 1, 1, s0[k], P));
    });
  });
  glow.forEach(function (e, i) {
    var x = b.ge[i].x; hqBox(x, e.x, e.y, e.w, e.h);
    if (e.hz) hqMask(x.style, ['radial-gradient(circle ' + t + ' at 100% 100%, ' + rad + ')', 'linear-gradient(' + lin + ')', 'radial-gradient(circle ' + t + ' at 0% 100%, ' + rad + ')'],
                     [t + ' ' + t, bmPx(W - 2 * r) + ' 100%', t + ' ' + t], ['0 0', t + ' 0', '100% 0']);
    else hqMask(x.style, ['linear-gradient(to right, ' + lin + ')'], ['100% 100%'], ['0 0']);
    b.ge[i].w.forEach(function (w, k) {
      var s = w.style; if (e.hz) { s.width = bmPx(Lg); s.height = '100%'; } else { s.height = bmPx(Lg); s.width = '100%'; }
      s.backgroundImage = hqHalo(HQ_ST[k], HQ_SRC[k].g, Lc, e.hz);
      specs.push(hqLap('g' + i + k, w, e, Lg, HQ.LEAD, s0[k], P));
    });
  });
  /* hào quang: bật = nhoè 40 → 22 dựng bằng co lại từ cỡ có cùng đường viền 5 % của nhoè 40 · thở · xoay */
  var k5 = 1.645, sx = (W / 2 + HQ.AE + k5 * HQ.AS0) / (W / 2 + HQ.AE + k5 * HQ.AS), sy = (H / 2 + HQ.AE + k5 * HQ.AS0) / (H / 2 + HQ.AE + k5 * HQ.AS);
  var a0 = hqSc(sx, sy), a1 = hqSc(1, 1);
  specs.unshift({ k: 'ao', el: b.as, kf: hqSeq(hqAura), t: hqAll() });                 /* đứng đầu: animation mốc kết chuỗi (onfinish) */
  specs.push({ k: 'as', el: b.as, kf: hqSeq(function (last) { return [[0, a0], [350, a0, 'ease-out'], [1500, a1]].concat(last ? [[HQ.T, a1]] : [[7100, a1, 'ease-in'], [7850, a0], [HQ.T, a0]]); }), t: hqAll() },
             { k: 'ar', el: b.ac, kf: hqSpin(), t: hqAll() },
             { k: 'co', el: b.cr, kf: hqSeq(hqFade), t: hqAll() }, { k: 'go', el: b.gw, kf: hqSeq(hqFade), t: hqAll() });
  return specs;
}
/* dải sàn: m = giữa thông báo (từ mép trái biểu tượng tới hết chữ) */
function hqFitStrip(b, W) {
  var host = b.host, fl = host.parentElement, nt = fl && fl.querySelector('.nt'), ic = nt && nt.querySelector('.nt-ic'), tx = nt && nt.querySelector('.nt-tx');
  var act = nt && nt.querySelector('.nt-act'), hl = host.getBoundingClientRect().left;
  var m = ic && tx ? (ic.getBoundingClientRect().left + tx.getBoundingClientRect().right) / 2 - hl : W / 2;
  m = Math.max(0, Math.min(W, m));
  /* hồ sáng: trên cụm nút "Tập cùng · Không, cảm ơn" (chủ studio 21/10); không có nút → giữa thông báo như cũ */
  var pm = act ? (function (r) { return (r.left + r.right) / 2 - hl; })(act.getBoundingClientRect()) : m;
  /* chữ / nút đổi cỡ (phông về muộn) → đo lại m và chỗ hồ sáng */
  [tx, act].forEach(function (x, i) {
    var k = i ? 'ta' : 'tx';
    if (x && b[k] !== x) { if (b[k] && HQ.ro) HQ.ro.unobserve(b[k]); b[k] = x; x._hqHost = host; if (HQ.ro) HQ.ro.observe(x); }
  });
  var G = HQ.G, L = [m, W - m], specs = [];
  hqBox(b.base[0], 0, G, m, 1); b.base[0].style.transformOrigin = 'right top';
  hqBox(b.base[1], m, G, W - m, 1); b.base[1].style.transformOrigin = 'left top';
  [0, 1].forEach(function (k) {
    specs.push({ k: 'b' + k, el: b.base[k], kf: hqSeq(function (last) { return hqLine(0, L[k], L[k], 'X', k ? 1 : -1, [150, 1250], last ? null : [7000, 850]); }), t: hqAll() });
  });
  /* hồ sáng 680 × 190 (hai lớp radial-gradient khớp bình phương tối thiểu với "quầng 640 × 128 + lõi 300 × 56, nhoè 36" của Figma), tâm ở
     mép trên sàn ngay trên cụm nút; neo đáy → đổi cao cửa sổ không lệch */
  if (b.pool) {
    var app = b.pool.parentElement, ps = b.pool.style;
    ps.left = bmPx(fl.offsetLeft + host.offsetLeft + pm - 340); ps.bottom = bmPx(app.clientHeight - fl.offsetTop - 95);
    specs.push({ k: 'po', el: b.pool, kf: hqSeq(hqPoolO), t: hqAll() }, { k: 'ps', el: b.pool, kf: hqSeq(hqPoolS), t: hqAll() });
  }
  var Lw = [HQ.LAG + HQ.LS + HQ.LEAD, HQ.LS + 1], Lt = [HQ.LAG + HQ.LS, HQ.LS], prof = 'linear-gradient(' + hqProf(G, 1) + ')';
  b.sd.forEach(function (sd, k) {
    var s = sd.x.style; s.left = bmPx(k ? m : 0); s.width = bmPx(L[k]);
    sd.w.forEach(function (pair, p) {
      pair.forEach(function (w, j) {                /* j = 0 bóng · 1 lõi */
        var ws = w.style; ws.width = bmPx(Lw[j]);
        ws.backgroundImage = j ? hqCore(HQ_ST[k], HQ.LS, 1) : hqHalo(HQ_ST[k], HQ_SRC[k].g, HQ.LS, 1);
        if (!j) hqMask(ws, [prof], ['100% 100%'], ['0 0']);
        specs.push({ k: 'p' + k + p + j, el: w, kf: hqPass(L[k], p, Lt[j], Lw[j]), t: hqAll() });
      });
    });
    /* lượt nào còn trên sàn sau 7,85 s (sàn rất rộng) → cả phía tắt dần cùng nhịp tắt; vừa sàn thì giữ nguyên như Figma */
    var late = HQ.PASS[1] + (L[k] + HQ.LAG + HQ.LS) / HQ.V > 7850;
    specs.push({ k: 'f' + k, el: sd.x, kf: hqSeq(function () { return late ? [[0, hqO(1)], [7100, hqO(1), 'ease-in'], [7850, hqO(0)], [HQ.T, hqO(0)]] : [[0, hqO(1)], [HQ.T, hqO(1)]]; }), t: hqAll() });
  });
  return specs;
}
/* cửa sổ của lượt p trên một phía dài len: đậu ngoài vùng · từ PASS[p] đi V px/ms (mũi xuất phát ở giữa thông báo) tới khi ra hết khỏi
   phía (hoặc hết chu kỳ) rồi về đậu. Lt: vị trí mũi trong cửa sổ · Lw: dài cửa sổ */
function hqPass(len, p, Lt, Lw) {
  var park = { transform: 'translateX(' + bmPx(-Lw - 2) + ')' }, x = function (v) { return { transform: 'translateX(' + bmPx(v) + ')' }; };
  return hqSeq(function () {
    var ts = HQ.PASS[p], te = Math.min(HQ.T, ts + (len + Lt) / HQ.V);
    return [[0, park], [ts, park], [ts, x(-Lt)], [te, x(-Lt + (te - ts) * HQ.V)], [te, park], [HQ.T, park]];
  });
}

/* ---- đồng hồ ---- */
/* tạo / cập nhật animation theo spec; animation mới vào đúng đồng hồ của hào quang (đang chạy → startTime = gốc; đang dừng → đứng ở b.e) */
function hqAnimate(b, specs) {
  var fresh = [];
  specs.forEach(function (s) {
    var a = b.an[s.k];
    if (a) { a.effect.setKeyframes(s.kf); a.effect.updateTiming(s.t); return; }
    a = b.an[s.k] = s.el.animate(s.kf, s.t); b.anims.push(a); fresh.push(a);
    if (b.anims.length === 1) a.onfinish = function () { hqSettle(b); };    /* hết chuỗi N chu kỳ → trạng thái tĩnh */
  });
  if (b.run) fresh.forEach(function (a) { a.startTime = b.o; });
  else fresh.forEach(function (a) { a.pause(); a.currentTime = b.e; });
  hqSync(b);
}
/* chạy khi: không cửa sổ / ngăn kéo che · trong khung nhìn · tab đang mở. Dừng: mọi lớp đứng đúng mốc b.e; chạy tiếp: gốc mới = bây giờ − b.e */
function hqSync(b) {
  if (!b || b.done || !b.anims.length) return;
  var go = !HQ.hold && b.vis && !document.hidden, t = bmNow();
  if (go === b.run) return;
  if (go) { b.o = t - b.e; b.anims.forEach(function (a) { a.startTime = b.o; }); }
  else { b.e = t - b.o; if (b.e >= HQ.T * HQ.N) { hqSettle(b); return; } b.anims.forEach(function (a) { a.pause(); a.currentTime = b.e; }); }
  b.run = go;
}
function hqSyncAll() { $$('[data-beam]').forEach(function (h) { if (h._bm) hqSync(h._bm); }); }
function hqElapsed(b) { return b.done ? HQ.T * HQ.N : b.run ? bmNow() - b.o : b.e; }
/* hết chuỗi (hay thẻ quá nhỏ): huỷ mọi animation → lớp về CSS mặc định = trạng thái tĩnh (viền nền đủ, hào quang / hồ sáng 45 %, phổ 157,5°) */
function hqSettle(b) {
  b.done = true; b.run = false;
  b.anims.forEach(function (a) { a.onfinish = null; a.cancel(); }); b.anims = []; b.an = {};
  b.lay.forEach(function (l) { l.classList.add('still'); });
}
/* cửa sổ / ngăn kéo đang che (#app inert — appInert): mọi hào quang dừng tại chỗ (GPU không phải làm mờ lại màn che mỗi khung), đóng → chạy tiếp */
function beamHold(on) { on = !!on; if (HQ.hold === on) return; HQ.hold = on; hqSyncAll(); }
/* gỡ hẳn: huỷ animation, thôi theo dõi, bỏ hồ sáng (nằm ngoài phần tử). soft: sàn không còn dải nào thay chỗ → hồ sáng tắt dần 160 ms
   cùng nhịp sàn mờ đi (swapRegion), không tắt phụt; có dải mới thay đúng chỗ thì bỏ ngay (dải mới chạy tiếp từ đúng mốc — không chồng hai hồ) */
function hqKill(h, soft) {
  var b = h._bm; if (!b) return;
  var p = b.pool, op = p && soft && !rm() && BM_CAN ? +getComputedStyle(p).opacity : 0, tf = op ? getComputedStyle(p).transform : '';
  b.anims.forEach(function (a) { a.onfinish = null; a.cancel(); }); b.anims = []; b.an = {};
  if (HQ.ro) { HQ.ro.unobserve(h); if (b.tx) HQ.ro.unobserve(b.tx); if (b.ta) HQ.ro.unobserve(b.ta); }
  if (HQ.io) HQ.io.unobserve(h);
  if (p) {
    if (op > .01) try {
      var a = p.animate([{ opacity: op, transform: tf }, { opacity: 0, transform: tf }], { duration: 160, easing: 'ease-out', fill: 'forwards' });
      a.onfinish = a.oncancel = function () { p.remove(); };
    } catch (e) { p.remove(); }
    else p.remove();
  }
  h._bm = null;
}
/* "chỗ" của một hào quang: phần tử có id gần nhất bên trên + kiểu (vd "prLine|card" · "mNote|card" · "floor|strip") */
/* "chữ" để biết thông báo có đổi không: thẻ = chữ của chính thẻ · dải sàn (không chữ) = chữ thông báo trên sàn */
function hqSig(h) { if (h.getAttribute('data-beam') !== 'strip') return h.textContent; var n = h.parentElement && h.parentElement.querySelector('.nt'); return n ? n.textContent : ''; }
function bmSlot(h, up) { var c = h.parentElement ? h.parentElement.closest('[id]') : up && up.closest ? up.closest('[id]') : null; return (c ? c.id : '') + '|' + h.getAttribute('data-beam'); }
function beamScan(root, warm) {
  if (root.nodeType !== 1 || !root.isConnected) return;
  (root.hasAttribute('data-beam') ? [root] : []).concat($$('[data-beam]', root)).forEach(function (h) {
    var o = warm ? warm[bmSlot(h)] : null;
    /* vẽ lại đúng chỗ một hào quang (tin live, đổi trạng thái): chạy tiếp từ đúng mốc (.bm-now); chữ đổi → chữ mờ vào nhẹ (.swap), và nếu
       hào quang cũ đã đứng yên (hết 3 chu kỳ) thì đây là thông báo mới → bật lại từ đầu */
    if (o && o.t !== hqSig(h)) { h.classList.add('swap'); if (o.done) o = null; }
    if (o) h.classList.add('bm-now');
    try { beamMount(h, o); } catch (e) { /* hào quang là trang trí: lỗi của nó không bao giờ được chặn trang */ }
  });
}
/* hào quang vừa bị gỡ (vẽ lại phiếu khi tin live đổi tập đôi · thay nội dung sàn · thay dòng Tập đôi): ghi lại chỗ + mốc của nó */
function bmGone(n, from, warm, gone) {
  if (n.nodeType !== 1) return;
  (n.hasAttribute('data-beam') ? [n] : []).concat($$('[data-beam]', n)).forEach(function (h) {
    var b = h._bm; if (!b) return;
    gone.push(h);
    if (!b.still) warm[bmSlot(h, from)] = { t: b.strip ? b.t : h.textContent, e: hqElapsed(b), done: b.done, v: b.vis };   /* dải đã tách khỏi sàn: dùng chữ lưu lúc dựng */
  });
}
/* đổi chế độ giảm chuyển động khi đang mở trang → dựng lại mọi hào quang */
function beamRemountAll() {
  $$('[data-beam]').forEach(function (h) {
    var b = h._bm; if (b) { hqKill(h); b.lay.forEach(function (l) { l.remove(); }); }
    try { beamMount(h); } catch (e) { /* bỏ qua */ }
  });
}
function beamInit() {
  if (window.ResizeObserver) HQ.ro = new ResizeObserver(function (es) {
    es.forEach(function (e) { var h = e.target._hqHost || e.target; if (!h.isConnected || !h._bm) { HQ.ro.unobserve(e.target); return; } try { beamFit(h, h !== e.target); } catch (x) { /* bỏ qua */ } });
  });
  else window.addEventListener('resize', function () { $$('[data-beam]').forEach(function (h) { try { beamFit(h, true); } catch (x) { /* bỏ qua */ } }); });
  if (window.IntersectionObserver) HQ.io = new IntersectionObserver(function (es) {
    es.forEach(function (e) { var b = e.target._bm; if (!b) return; b.vis = e.isIntersecting; hqSync(b); });
  });
  document.addEventListener('visibilitychange', hqSyncAll);
  /* gỡ và thêm trong cùng một lượt (innerHTML / vẽ lại trang) đến cùng một mẻ ghi nhận → biết hào quang mới thay đúng chỗ hào quang cũ */
  new MutationObserver(function (ms) {
    var warm = {}, gone = [], i;
    ms.forEach(function (m) { for (i = 0; i < m.removedNodes.length; i++) bmGone(m.removedNodes[i], m.target, warm, gone); });
    ms.forEach(function (m) { for (i = 0; i < m.addedNodes.length; i++) beamScan(m.addedNodes[i], warm); });
    /* phần tử đã THẬT SỰ rời trang (không phải dời chỗ trong cùng mẻ): huỷ — animation trên cây đã tách vẫn giữ bộ nhớ */
    gone.forEach(function (h) { if (h._bm && !h.isConnected) hqKill(h, !document.querySelector('[data-beam="strip"]')); });
  }).observe(document.body, { childList: true, subtree: true });
  if (MQ_RM.addEventListener) MQ_RM.addEventListener('change', beamRemountAll);
  beamScan(document.body);
}
function mNoteHTML(n) {
  if (!n) return '';
  /* nhịp gói (chủ studio 04/12 13:31: điện thoại không đặt biểu đồ đầy đủ ngay bên ngoài): thẻ bản mini — dòng tiêu đề + dải ô "tuần này"
     (ô Mực = buổi đang chọn · ô Acid = còn thiếu tới "cần") + số "2 / 3 buổi". Biểu đồ đầy đủ + chú giải nằm trong cửa sổ chi tiết (chạm thẻ). */
  if (n.type === 'pace') return '<button class="mnt pcm' + (n.tone === 'warn' ? ' warn' : '') + '" type="button" data-a="note">' + ico(noteIco(n)) +
    '<span class="mnt-t">' + esc(n.mtitle || n.title) + '</span>' + ico('chev', 'chev') + paceMini(n.pace) + '</button>';
  return '<button class="mnt' + (n.tone === 'warn' ? ' warn' : '') + (n.mw ? ' w' : '') + '" type="button" data-a="note"' + (n.type === 'inv' ? BEAM : '') + '>' +
    pcIn(noteIco(n), 'mnt-t', n.mw ? n.mt : n.mtitle || n.title, n.mw, n.mw ? 'Xem' : '') + '</button>';
}
/* luật hiện trong Gói & luật: gói 1:2 thêm luật tập đôi (máy chủ cũ không gửi duo → như trước) · gói ban ngày thêm luật khung giờ */
function rulesOf() {
  var d = duoSt(), o = offSt(), op = o ? ['Gói ban ngày đặt trong ' + offRange() + ': khung ' + hoursTxt(o.hours) + '.'] : [];
  if (!d) return o ? RULES.slice(0, 2).concat(op, RULES.slice(2)) : RULES;
  var r = RULES.slice();
  return r.slice(0, 2).concat(op, [(duoAll() ? 'Gói 1:2 đặt được mọi khung' + (o ? ' trong gói' : ' như gói 1:1') : 'Gói 1:2 đặt vào các khung ghép ' + hoursTxt()) +
    '. Bạn tập cùng coach đã đặt hiện tên trên bảng.',
    'Chưa có bạn tập thì buổi vẫn diễn ra. Bạn có thể mời một bạn cùng coach; bạn ấy thấy lời mời khi mở trang đặt lịch.',
    'Dời buổi đang chờ ghép vào nhóm có sẵn sẽ không bị tính lượt đổi.']).concat(r.slice(2));
}
function rulesHTML() { return '<div class="rules"><p>Lịch đã đặt không thể huỷ.</p><p>Có thể đổi lịch tối đa 2 lần, trước 12 giờ.</p></div>'; }
var MRULE = 'Không huỷ · đổi tối đa 2 lần, trước 12 giờ';

/* ============================== MÀN: ĐANG KẾT NỐI / LỖI ============================== */
var VIEWS = {};
VIEWS.loading = function () {
  return { page: pageEl('pg-load', '<div class="ctr st"><div class="col"><div class="ttl rs"><p class="lbl">Đang mở lịch tập…</p></div></div></div>'), mood: 'observe', step: -1 };
};
VIEWS.fail = function () {
  var page = pageEl('pg-fail', '<div class="ctr st"><div class="col">' +
    '<div class="ttl-row rs"><div class="ttl"><h1 class="h56" tabindex="-1">Chưa kết nối được.</h1><p class="b16">Lỗi kết nối. Vui lòng thử lại.</p></div><div class="bob-slot m"></div></div>' +
    '<div class="rs r1"><button class="btn btn-phu" type="button" data-a="retry" data-focus>' + ico('swap') + '<span>Thử lại</span></button></div></div></div>');
  return { page: page, mood: 'doubt', step: -1 };
};
/* khách đã hết gói mà chưa có câu chuyện để kể (chủ studio 17/11 — chữ mới, chờ soát) */
VIEWS.ended = function () {
  var me = S.st && S.st.me || {}, call1 = me.call || '';
  var page = pageEl('pg-ended', '<div class="ctr st"><div class="col">' +
    '<div class="ttl-row rs"><div class="ttl"><h1 class="h56" tabindex="-1">Gói tập đã kết thúc.</h1><p class="b16">' +
    esc('Cảm ơn ' + (call1 || 'bạn') + ' đã tập cùng B0DY. Muốn tập tiếp, nhắn ' + (me.coach ? 'coach ' + me.coach : 'coach của bạn') + ' nhé.') + '</p></div><div class="bob-slot m"></div></div>' +
    (KE_END.story ? '<div class="rs r2"><button class="btn btn-chinh" type="button" data-a="ke-replay" data-focus><span class="bt">Xem lại câu chuyện</span>' + ico('right') + '</button></div>' : '') +
    '<div class="rs r3"><button class="btn btn-chu cs" type="button" data-a="notyou"><span class="bt">Không phải bạn?</span></button></div></div></div>');
  return { page: page, mood: 'observe', step: -1 };
};

/* ============================== E01 · CHƯA MỞ ĐẶT ============================== */
var CDT = 0;
VIEWS.closed = function () {
  var st = S.st, w = st ? st.week : S.pub ? S.pub.week : weekCtx(now());
  var target = w.nextOpen, p = parts(target), sunTxt = 'Chủ Nhật ' + pad2(p.d) + '.' + pad2(p.m);
  var reason = '';
  if (st && st.mode === 'closed' && w.phase !== 'before' && anyOpen(w, now(), function (d, h) { return coachAt(d, h) === 'off'; })) reason = closedReason(st);
  var title = reason ? reason.title : 'Chưa tới giờ đặt.';
  var subD = reason ? reason.body : 'Lịch tuần sau mở lúc 06:00 · ' + sunTxt + '.', subM = reason ? reason.body : 'Mở lúc 06:00 · ' + sunTxt + '.';
  /* nút nhắc: desktop nằm dưới đồng hồ (L56), mobile nằm ở thanh đáy rộng hết màn (M48) — Figma E01 */
  var remind = function (cls) { return '<button class="btn btn-phu' + cls + '" type="button" data-a="remind">' + ico('cal') + '<span>Đặt hẹn nhắc lịch</span></button>'; };
  var page = pageEl('pg-closed', '<div class="ctr st"><div class="col">' +
    '<div class="ttl-row rs"><div class="ttl"><h1 class="h56" tabindex="-1">' + esc(title) + '</h1><p class="b16"><span class="d">' + esc(subD) + '</span><span class="m">' + esc(subM) + '</span></p></div><div class="bob-slot m"></div></div>' +
    '<div class="cd rs r1"><span class="lbl">Còn lại · giờ : phút : giây</span><div class="cd-v" id="cdv" aria-live="off"></div></div>' +
    '<div class="rs r2 d">' + remind('') + '</div>' +
    (st ? '<div class="rs r3"><button class="btn btn-chu cs" type="button" data-a="notyou"><span class="bt">Không phải bạn?</span></button></div>' : '') +
    '</div></div>');
  var cdv = page.querySelector('#cdv'), zeroAt = 0;
  function tickCd() {
    clearTimeout(CDT);
    if (S.view !== 'closed' || S.page !== page) return;
    /* máy chủ đã dời giờ mở (vd cả tuần nghỉ lễ → mở tuần sau): dựng lại màn với giờ mới */
    var cw = S.st ? S.st.week : S.pub ? S.pub.week : null;
    if (cw && cw.nextOpen !== target && cw.nextOpen > now()) { go('closed', 'fwd', { instant: true, noFocus: true }); return; }
    var left = Math.max(0, target - now()), s = Math.floor(left / 1000);
    rollSet(cdv, pad2(Math.floor(s / 3600)) + ':' + pad2(Math.floor(s / 60) % 60) + ':' + pad2(s % 60));
    /* tới giờ mở: hỏi máy chủ, rồi hỏi lại mỗi 2–3,5 s (lệch ngẫu nhiên) cho tới khi máy chủ mở — lỗi mạng, máy chủ bận,
       đồng hồ máy nhanh hơn máy chủ đều không làm trang đứng ở 00:00:00. Quá 2 phút vẫn chưa mở thì thưa dần (30 s). */
    if (left <= 0) {
      if (!zeroAt) zeroAt = Date.now();
      refresh();
      CDT = setTimeout(tickCd, Date.now() - zeroAt < 120e3 ? 2000 + Math.random() * 1500 : 30e3);
      return;
    }
    zeroAt = 0;
    CDT = setTimeout(tickCd, 1000 - (now() % 1000) + 10);
  }
  return { page: page, mbar: remind(' btn-m'), mbarKe: true, mood: 'sleep', flow: 'none', step: -1,
           after: function () { clearTimeout(CDT); cdv._s = null; tickCd(); } };
};
function closedReason(st) {
  var me = st.me, w = st.week, last = w.days[w.days.length - 1];
  if (me.exp && me.exp < w.days[0]) return { title: 'Gói đã hết hạn.', body: 'Gói của bạn hết hạn ' + yy(me.exp) + '.' };
  if (me.start && me.start > last) return { title: 'Gói chưa bắt đầu.', body: 'Gói của bạn bắt đầu từ ' + dFull(me.start) + '.' };
  if (me.left <= 0) return { title: 'Gói đã hết buổi.', body: 'Gói của bạn không còn buổi để đặt.' };
  /* gói ban ngày: phòng còn khung ngoài 06:00–17:00 nên "không còn khung nào" là sai — nói đúng phần của gói. Coach không nhận
     khách ở mọi khung trong gói còn lại của tuần (tab Lịch coach) → nói là coach nghỉ, khác với kín chỗ (khách khác đã đặt) */
  var o = offSt();
  if (o) {
    var n = now(), left = 0, off = 0;
    w.days.forEach(function (d) {
      if (w.closed && w.closed[d] !== undefined) return;
      o.hours.forEach(function (h) { if (slotMs(d, h) > n) { left++; if (coachAt(d, h) === 'off') off++; } });
    });
    if (left && off === left) return { title: 'Coach nghỉ trong giờ ban ngày.', body: 'Tuần này coach của bạn không nhận khách trong ' + offRange() + '.' };
    return { title: 'Tuần này đã kín lịch.', body: 'Các khung trong gói ban ngày (' + offRange() + ') đã kín.' };
  }
  return { title: 'Tuần này đã kín lịch.', body: 'Không còn khung trống nào đặt được trong tuần.' };
}

/* ============================== 01 · TÌM TÊN (01A · 01B · E02) ============================== */
/* Gõ tới đâu ra tới đó: từ ký tự đầu tiên, đợi ngừng gõ 120 ms rồi hỏi máy chủ (luật khớp ở core.js · findRank).
   Danh sách đang hiện giữ nguyên tới khi có kết quả mới; máy chủ cũ trả need: 2 thì quay về cách cũ (≥ 2 chữ). */
var QT = 0;
var Q_IDLE = 'Gõ vài chữ trong tên của bạn, ví dụ Nam', Q_OLD = 'Gõ tên đệm và tên của bạn, ví dụ Đức Nam', Q_MORE = 'Gõ thêm để thu hẹp danh sách';
VIEWS.find = function () {
  var page = pageEl('pg-find', '<div class="ctr st"><div class="col">' +
    '<div class="ttl-row rs"><div class="ttl"><h1 class="h56">Tên của bạn là?</h1></div><div class="bob-slot m"></div></div>' +
    '<div class="find rs r1">' +
      '<label class="sbox" for="q">' + ico('search') + '<input id="q" type="text" role="combobox" aria-autocomplete="list" aria-expanded="false" inputmode="search" enterkeyhint="search" autocomplete="off" autocorrect="off" autocapitalize="words" spellcheck="false" maxlength="60" placeholder="Gõ tên của bạn" aria-label="Gõ tên của bạn" aria-controls="res" data-focus>' +
      '<button class="ib ib-32" type="button" data-a="clearq" aria-label="Xoá" hidden>' + ico('close') + '</button></label>' +
      '<p class="hint lbl" id="qhint" aria-live="polite"></p>' +
      '<div class="res" id="res" role="listbox" aria-label="Kết quả"></div>' +
      '<div class="miss" id="miss" hidden><p class="h22">Không tìm thấy tên của bạn.</p><p class="b14">Thử gõ tên gọi, ví dụ Nam, hoặc tên đệm và tên, ví dụ Đức Nam.<br>Gói đã hết hạn hoặc chưa kích hoạt sẽ không có trong danh sách.</p></div>' +
      '<p class="keys lbl d" id="keys" hidden>↑ ↓ chọn · enter mở lịch · esc xoá</p>' +
    '</div></div></div>');
  var inp = page.querySelector('#q');
  inp.value = S.q;
  inp.addEventListener('input', function () { S.q = inp.value; onQuery(); });
  inp.addEventListener('keydown', onFindKey);
  return { page: page, mood: 'observe', step: 0, after: function () { renderFind(true); if (S.q) onQuery(true); } };
};
function qKey(q) { return words(q).join(' '); }
/** kết quả của chữ gõ k (từ máy chủ hoặc bộ nhớ) lên màn */
function found(k, c) { S.results = c.results; S.qMore = c.more; S.qShown = k; S.sel = 0; S.qErr = ''; S.qState = c.results.length ? 'done' : 'none'; }
function onQuery(now) {
  clearTimeout(QT);
  var k = qKey(S.q), n = k ? k.split(' ').length : 0, btn = S.page.querySelector('[data-a="clearq"]');
  if (btn) btn.hidden = !S.q;
  /* chưa có chữ nào (hoặc máy chủ cũ cần ≥ 2 chữ): không hỏi máy chủ, bỏ mọi phản hồi đang về */
  if (!n || n < S.qNeed) { S.qSeq++; S.results = []; S.qMore = false; S.qShown = ''; S.qState = n ? 'need' : 'idle'; renderFind(); return; }
  if (S.qCache[k]) { S.qSeq++; found(k, S.qCache[k]); renderFind(); return; }
  /* gõ thêm vào cuối chữ cuối của một lượt đã "không ai khớp" → chắc chắn vẫn không ai (khớp đầu chữ / giữa chữ ≥ 2 ký tự) → khỏi hỏi */
  if (qNone(k)) { S.qSeq++; S.qCache[k] = { results: [], more: false }; found(k, S.qCache[k]); renderFind(); return; }
  if (S.qState !== 'done' && S.qState !== 'none') S.qState = 'wait';
  if (k === S.qFly) { renderFind(); return; }                                 /* đang hỏi đúng chữ này: chờ phản hồi đang về */
  if (Date.now() < S.qHold) { S.qState = 'err'; S.qErr = 'Bạn tìm hơi nhiều. Đợi vài phút rồi thử lại.'; renderFind(); return; }   /* vừa bị báo tìm quá nhiều: tạm không hỏi */
  QT = setTimeout(function () { search(k); }, now ? 0 : 120);
}
function qNone(k) {
  var w = k.split(' '), n = w.length, last = w[n - 1];
  for (var k0 in S.qCache) {
    var c = S.qCache[k0]; if (!c || c.results.length) continue;
    var v = k0.split(' '), l0 = v[n - 1];
    if (v.length !== n || last.length <= l0.length || last.indexOf(l0) !== 0 || (n === 1 && l0.length < 2)) continue;
    for (var i = 0; i < n - 1 && v[i] === w[i]; i++) { /* các chữ trước phải y hệt */ }
    if (i === n - 1) return true;
  }
  return false;
}
function search(k) {
  var seq = ++S.qSeq;
  S.qSlow = false; S.qFly = k;
  if (S.qState !== 'done' && S.qState !== 'none') S.qState = 'wait';   /* danh sách / hộp "không thấy" đang hiện giữ nguyên tới khi có kết quả mới */
  renderFind();
  setTimeout(function () { if (seq === S.qSeq && S.qState === 'wait') { S.qSlow = true; renderFind(); } }, 400);
  call('lt_find', { q: k }).then(function (r) {
    if (S.qFly === k) S.qFly = '';
    if (r && r.ok && r.need) S.qNeed = +r.need || 2;                                       /* máy chủ cũ: cần ≥ 2 chữ */
    else if (r && r.ok) S.qCache[k] = { results: r.results || [], more: !!r.more };       /* về muộn vẫn lưu: gõ lùi lại là có ngay */
    else if (r && r.error === 'cham_lai') S.qHold = Date.now() + 60e3;
    /* lượt cũ hơn lượt đang hiện thì bỏ — trừ khi đúng chữ đang gõ (gõ lại chữ đang chờ thì không hỏi lại, nhận phản hồi này) */
    if ((seq !== S.qSeq && k !== qKey(S.q)) || S.view !== 'find') return;
    if (r && r.ok && r.need) { S.results = []; S.qMore = false; S.qShown = ''; S.qErr = ''; S.qState = 'need'; }
    else if (r && r.ok) found(k, S.qCache[k]);
    else if (r && r.error === 'cham_lai') { S.qState = 'err'; S.qErr = 'Bạn tìm hơi nhiều. Đợi vài phút rồi thử lại.'; }
    else { S.qState = 'err'; S.qErr = 'Máy chủ đang bận. Thử lại sau vài giây.'; }
    renderFind();
  }, function () {
    if (S.qFly === k) S.qFly = '';
    if ((seq !== S.qSeq && k !== qKey(S.q)) || S.view !== 'find') return;
    S.qState = 'err'; S.qErr = 'Chưa kết nối được. Kiểm tra mạng rồi thử lại.'; renderFind();
  });
}
/* Cách khớp tốt nhất của các chữ gõ q vào ĐẦU các chữ của V, đúng thứ tự — chép prefixFit của máy chủ (core.js)
   để tô đúng những chữ máy chủ đã khớp. ini[j]: V[j] là chữ hiện tắt ("G." của "N. G. Bảo Linh" — chữ đầy đủ chỉ máy chủ biết)
   → chữ gõ khớp khi bắt đầu bằng chữ cái đó. Trả {last, eq, at} hoặc null. */
function prefixFit(q, V, ini) {
  var n = q.length, m = V.length, f = [], i, j, b;
  var fit = function (x, j) { return ini && ini[j] ? x.charAt(0) === V[j] : V[j].indexOf(x) === 0; };
  if (!n || n > m) return null;
  for (i = 0; i <= n; i++) { f.push([]); for (j = 0; j <= m; j++) f[i].push(i ? -1 : 0); }
  for (i = 1; i <= n; i++) {
    for (j = i; j <= m; j++) {
      b = f[i][j - 1];
      if (f[i - 1][j - 1] >= 0 && fit(q[i - 1], j - 1)) b = Math.max(b, f[i - 1][j - 1] + (V[j - 1] === q[i - 1] ? 1 : 0));
      f[i][j] = b;
    }
  }
  var last = fit(q[n - 1], m - 1) && f[n - 1][m - 1] >= 0 ? 1 : 0;
  i = last ? n - 1 : n; j = last ? m - 1 : m;
  if (f[i][j] < 0) return null;
  var at = [], eq = f[i][j] + (last && V[m - 1] === q[n - 1] ? 1 : 0);
  if (last) at[n - 1] = m - 1;
  while (i > 0) { if (f[i][j - 1] === f[i][j]) j--; else { at[i - 1] = j - 1; i--; j--; } }
  return { last: last, eq: eq, at: at };
}
/* Tô phần khớp của tên ngắn ("H. Đức Nam", "N. G. Bảo Linh") với các chữ gõ q: gập dấu TỪNG ký tự bằng fold() (tiếng Việt:
   1 ký tự → 1 ký tự) nên vị trí trên chuỗi gập trỏ đúng ký tự đang hiện; rồi khớp lại theo ba bậc của máy chủ (core.js · findRank):
   0 · liền phần cuối họ tên · 1 · đầu chữ, đúng thứ tự · 2 · giữa một chữ. Chữ hiện tắt (một chữ cái + dấu chấm: họ, và tên đệm
   của tên từ 4 chữ) khớp khi chữ gõ bắt đầu bằng chữ cái đó → tô chữ cái đó. Phần khớp bọc <span class="hit">; mọi chữ đều qua esc(). */
function hitHTML(short, q) {
  var s = String(short == null ? '' : short), f = '', at = [], hit = [], R = [], T = [], re = /[a-z0-9]+/g, i, j, c, m, x;
  for (i = 0; i < s.length; i++) { c = fold(s[i]); for (j = 0; j < c.length; j++) { f += /[a-z0-9]/.test(c[j]) ? c[j] : ' '; at.push(i); } }
  while ((m = re.exec(f))) T.push({ t: m[0], a: m.index, ini: m[0].length === 1 && s.charAt(at[m.index] + 1) === '.' });
  /* chữ hiện tắt đứng đầu là họ; phần còn lại là tên đệm + tên (V của máy chủ) */
  var fam = T.length && T[0].ini && at[T[0].a] === 0 ? T[0] : null;
  var V = fam ? T.slice(1) : T, n = q.length, off = T.length - n, ok = n >= 2 && off >= 0;
  for (i = 0; ok && i < n; i++) { x = T[off + i]; ok = x.ini ? q[i].indexOf(x.t) === 0 : i < n - 1 ? q[i] === x.t : x.t.indexOf(q[i]) === 0; }
  if (ok) for (i = 0; i < n; i++) { x = T[off + i]; R.push([x.a, x.a + (x.ini ? 1 : q[i].length)]); }
  else if ((m = prefixFit(q, V.map(function (v) { return v.t; }), V.map(function (v) { return v.ini; })))) m.at.forEach(function (k, qi) { R.push([V[k].a, V[k].a + (V[k].ini ? 1 : q[qi].length)]); });
  else if (n === 1 && q[0].length >= 2) for (i = V.length - 1; i >= 0; i--) { j = V[i].t.indexOf(q[0], 1); if (j > 0) { R.push([V[i].a + j, V[i].a + j + q[0].length]); break; } }
  R.forEach(function (r) { for (var k = r[0]; k < r[1]; k++) hit[at[k]] = 1; });
  for (i = 1; i < s.length; i++) if (hit[i - 1] && !hit[i] && fold(s[i]) === '') hit[i] = 1;   /* dấu viết rời (NFD) đi theo chữ trước */
  var h = '', a = 0;
  for (i = 1; i <= s.length; i++) {
    if (i < s.length && !hit[i] === !hit[a]) continue;
    h += hit[a] ? '<span class="hit">' + esc(s.slice(a, i)) + '</span>' : esc(s.slice(a, i));
    a = i;
  }
  return h;
}
/* Dòng kết quả theo id: gõ tiếp thì dòng còn lại giữ nguyên tại chỗ (chỉ đổi phần tô), dòng mới trồi lên, dòng hết khớp rời đi */
function findRows(res, list, first) {
  var q = S.qShown ? S.qShown.split(' ') : [], old = Object.create(null), k = 0;
  $$('.rrow', res).forEach(function (b) { old[b.dataset.id] = b; });
  list.forEach(function (x, i) {
    var b = old[x.id], nm = hitHTML(x.short, q), on = i === S.sel;
    if (b) delete old[x.id];
    else {
      b = document.createElement('button');
      b.type = 'button'; b.className = 'rrow'; b.setAttribute('role', 'option'); b.dataset.a = 'pick'; b.dataset.id = x.id;
      b.innerHTML = '<span class="nm"></span>' + ico('right');
      if (!first && !rm()) b.style.animation = 'rise .32s var(--rise) ' + (k++ * 0.04) + 's both';
    }
    var sp = b.firstChild;
    if (sp._h !== nm) { sp._h = nm; sp.innerHTML = nm; sp.classList.toggle('hl', nm.indexOf('class="hit"') >= 0); }
    b.classList.toggle('on', on); b.id = 'opt' + i; b.dataset.i = String(i); b.setAttribute('aria-selected', String(on));
    if (res.children[i] !== b) res.insertBefore(b, res.children[i] || null);
  });
  for (var id in old) old[id].remove();
}
function renderFind(first) {
  var p = S.page; if (!p || S.view !== 'find') return;
  var hint = p.querySelector('#qhint'), res = p.querySelector('#res'), miss = p.querySelector('#miss'), keys = p.querySelector('#keys');
  var st = S.qState, txt = '';
  /* đang tìm: giữ lời nhắc cũ, quá 400 ms mới hiện "Đang tìm…" (máy chủ nhanh thì không chớp chữ) */
  if (st === 'idle' || (st === 'wait' && !S.qSlow)) txt = S.qNeed ? Q_OLD : Q_IDLE;
  else if (st === 'need') txt = Q_OLD;
  else if (st === 'wait') txt = 'Đang tìm…';
  else if (st === 'err') txt = S.qErr;
  else if (st === 'done' && S.qMore) txt = Q_MORE;
  hint.textContent = txt; hint.hidden = !txt;
  var showRes = st === 'done' && S.results.length > 0;
  findRows(res, showRes ? S.results : [], first);
  /* trình đọc màn hình đọc dòng đang chọn khi bấm ↑ ↓ (tiêu điểm vẫn ở ô nhập) */
  var qi = p.querySelector('#q');
  if (qi) {
    qi.setAttribute('aria-expanded', showRes ? 'true' : 'false');
    if (showRes) qi.setAttribute('aria-activedescendant', 'opt' + S.sel); else qi.removeAttribute('aria-activedescendant');
  }
  if (st === 'none') { if (miss.hidden) presence(miss, true); bobMood('doubt'); } else { if (!miss.hidden) presence(miss, false, { instant: true }); bobMood('observe'); }
  keys.hidden = !showRes;
}
function onFindKey(e) {
  var n = S.results.length;
  if (e.key === 'ArrowDown' && n) { e.preventDefault(); S.sel = (S.sel + 1) % n; renderFind(true); }
  else if (e.key === 'ArrowUp' && n) { e.preventDefault(); S.sel = (S.sel - 1 + n) % n; renderFind(true); }
  else if (e.key === 'Enter') {
    e.preventDefault();
    var k = qKey(S.q);
    /* chỉ chọn khi danh sách đang hiện đúng là của chữ đang gõ — không thì hỏi ngay chữ đang gõ */
    if (S.qState === 'done' && n && S.qShown === k) choose(S.sel);
    else if (k && k.split(' ').length >= S.qNeed && k !== S.qFly && Date.now() >= S.qHold) { clearTimeout(QT); search(k); }
  }
  else if (e.key === 'Escape') { e.preventDefault(); S.q = ''; e.target.value = ''; onQuery(); }
}
function choose(i) {
  var x = S.results[i]; if (!x) return;
  clearTimeout(QT);
  S.who = { id: x.id, short: x.short, coach: x.coach }; S.pin = ''; S.pinErr = '';
  var lock = +LS.get('lt_lock') || 0;
  go(lock > now() ? 'lock' : 'verify', 'fwd', { push: true });
}

/* ============================== 02 · XÁC MINH · E03 KHOÁ ============================== */
function whoHTML() {
  var w = S.who || { short: '', coach: '' };
  return '<div class="who rs r1">' + ico('user') + '<div class="who-tx"><span class="h22">' + esc(w.short) + '</span><span class="lbl">Coach ' + esc(w.coach) + '</span></div>' +
    '<button class="btn btn-s btn-phu" type="button" data-a="notme">' + ico('left') + '<span>Không phải bạn?</span></button></div>';
}
VIEWS.verify = function () {
  var page = pageEl('pg-verify', '<div class="ctr st"><div class="col">' +
    '<div class="ttl-row rs"><div class="ttl"><h1 class="h56">Xác minh</h1><p class="b16">Nhập 4 số cuối điện thoại của bạn.</p></div><div class="bob-slot m"></div></div>' +
    whoHTML() +
    '<div class="pinw rs r2"><div class="pins" id="pins"><span class="pin"></span><span class="pin"></span><span class="pin"></span><span class="pin"></span>' +
      '<input id="pin" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="24" autocomplete="off" aria-label="4 số cuối điện thoại" data-focus></div>' +
      '<p class="perr" id="perr" role="alert"></p>' +
      '<label class="chk"><input type="checkbox" id="rem"' + (S.remember ? ' checked' : '') + '><span class="box"><svg viewBox="0 0 16 16"><path d="M3 8.2L6.4 11.4L13 4.6"/></svg></span><span>Ghi nhớ máy này · 60 ngày</span></label></div>' +
    '<div class="rs r3 d"><button class="btn btn-tat" type="button" id="vgo" data-a="verify" disabled><span class="wd"><span>Tiếp tục</span></span>' + ico('right') + '</button></div>' +
    '</div></div>');
  var inp = page.querySelector('#pin');
  inp.addEventListener('input', function () {
    /* gõ từng số: giữ 4 số đầu · dán cả số điện thoại (thêm nhiều số một lúc): lấy 4 số CUỐI */
    var raw = inp.value.replace(/\D+/g, ''), v = raw.length > 4 && raw.length - S.pin.length > 1 ? raw.slice(-4) : raw.slice(0, 4);
    if (v !== inp.value) inp.value = v;
    var grew = v.length > S.pin.length;
    S.pin = v; S.pinErr = '';
    S.pinShow = grew ? v.length - 1 : -1;
    renderPins();
    if (grew) after(.7, function () { S.pinShow = -1; renderPins(); }, 'pinshow');
    /* máy cảm ứng: đủ 4 số thì cất bàn phím ảo — bàn phím số iPhone không có phím Enter và che nút "Tiếp tục" ở thanh đáy */
    if (grew && v.length === 4 && MQ_TOUCH.matches) inp.blur();
  });
  inp.addEventListener('focus', renderPins); inp.addEventListener('blur', renderPins);
  inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); verify(); } });
  page.querySelector('#rem').addEventListener('change', function (e) { S.remember = e.target.checked; });
  var mb = '<button class="btn btn-m btn-tat" type="button" id="vgoM" data-a="verify" disabled><span class="wd"><span>Tiếp tục</span></span>' + ico('right') + '</button>';
  return { page: page, mbar: mb, mood: 'observe', step: 1, after: renderPins, mbarAfter: renderPins };
};
function renderPins() {
  var p = S.page; if (!p || S.view !== 'verify') return;
  var inp = p.querySelector('#pin'), foc = document.activeElement === inp;
  $$('.pin', p).forEach(function (b, i) {
    var ch = S.pin[i], cls = 'pin' + (ch ? ' fill' : '') + (foc && i === S.pin.length && i < 4 ? ' cur' : '');
    var inner = ch ? (i === S.pinShow ? '<span class="dg">' + ch + '</span>' : '<span class="dot"></span>') : '';
    if (b.className !== cls) b.className = cls;
    if (b._h !== inner) { b._h = inner; b.innerHTML = inner; }
  });
  var ok = S.pin.length === 4 && !S.sending;
  ['#vgo', '#vgoM'].forEach(function (s) {
    var b = $(s); if (!b) return;
    b.disabled = !ok; b.classList.toggle('btn-chinh', ok); b.classList.toggle('btn-tat', !ok);
  });
  var e = p.querySelector('#perr'); if (e.textContent !== S.pinErr) e.textContent = S.pinErr;
}
function verify() {
  if (S.sending || S.pin.length !== 4 || !S.who) return;
  S.sending = true; renderPins(); setBtnBusy(['#vgo', '#vgoM'], true);
  var remember = S.remember, who = S.who;
  call('lt_verify', { id: S.who.id, pin: S.pin, remember: remember }, T_READ + 6000).then(function (r) {
    S.sending = false; setBtnBusy(['#vgo', '#vgoM'], false);
    if (S.view !== 'verify' || S.who !== who) return;   /* khách đã rời màn xác minh ("Không phải bạn?") → bỏ phản hồi muộn */
    if (r && r.ok && r.auth) {
      bumpGen();
      TOK.set(r.tok, r.tokExp, remember);
      S.st = cleanSt(r); saveSt(); S.pin = ''; S.net = false; LS.del('lt_lock');
      bobReact('nod');
      routeAuthed('fwd'); WIN.fresh = true; winAsk(); yeSend(); return;
    }
    var e = r && r.error;
    if (e === 'sai_ma') { S.pin = ''; S.pinErr = 'Chưa đúng. Còn ' + r.left + ' lần thử.'; var i = $('#pin'); if (i) i.value = ''; renderPins(); shake($('#pins')); tempMood('doubt', 2.4); return; }
    if (e === 'khoa') { LS.set('lt_lock', String(r.until)); go('lock', 'fwd'); return; }
    if (e === 'khong_thay') { toast('Không còn tìm thấy hồ sơ này. Gõ lại tên của bạn.'); go('find', 'back'); return; }
    if (e === 'chua_co_sdt') { S.pinErr = 'Hồ sơ của bạn chưa có số điện thoại để xác minh.'; renderPins(); tempMood('doubt', 2.4); return; }
    S.pinErr = 'Máy chủ đang bận. Thử lại sau vài giây.'; renderPins();
  }, function () {
    S.sending = false; setBtnBusy(['#vgo', '#vgoM'], false);
    if (S.view !== 'verify' || S.who !== who) return;
    S.pinErr = 'Chưa gửi được. Kiểm tra mạng rồi thử lại.'; renderPins();
  });
}
VIEWS.lock = function () {
  var until = +LS.get('lt_lock') || (now() + 15 * 60e3);
  var page = pageEl('pg-lock', '<div class="ctr hi st"><div class="col">' +
    '<div class="ttl-row rs"><div class="ttl"><h1 class="h56" tabindex="-1">Khoá 15 phút.</h1><p class="b16">Do bạn đã nhập sai 5 lần.</p></div><div class="bob-slot m"></div></div>' +
    (S.who ? whoHTML() : '') +
    '<div class="pinw rs r2"><div class="pins">' + [0, 1, 2, 3].map(function () { return '<span class="pin lock">' + ico('lock') + '</span>'; }).join('') + '</div>' +
    '<div class="cd"><span class="lbl">Còn lại · phút : giây</span><div class="cd-v" id="cdv"></div></div>' +
    '<p class="b14">Máy này tạm khoá để giữ lịch của bạn an toàn. Vui lòng nhập lại sau 15 phút.</p></div>' +
    '</div></div>');
  var cdv = page.querySelector('#cdv');
  function tickL() {
    var left = Math.max(0, until - now()), s = Math.ceil(left / 1000);
    rollSet(cdv, pad2(Math.floor(s / 60)) + ':' + pad2(s % 60));
    clearTimeout(CDT);
    if (S.view !== 'lock') return;
    if (left <= 0) { LS.del('lt_lock'); S.q = ''; S.results = []; S.qState = 'idle'; go('find', 'back'); return; }
    CDT = setTimeout(tickL, 1000 - (now() % 1000) + 10);
  }
  return { page: page, mood: 'doubt', step: 1, after: function () { clearTimeout(CDT); cdv._s = null; tickL(); } };
};
function shake(el) { if (!el || rm()) return; el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); setTimeout(function () { el.classList.remove('shake'); }, 450); }
var MOODT = 0;
function tempMood(m, sec) { bobMood(m); clearTimeout(MOODT); MOODT = setTimeout(function () { MOODT = 0; if (BOB.mood === m) bobMood(restMood()); }, sec * 1000); }
/* tâm trạng nghỉ của B0B theo màn: đang có cảnh báo trên bảng thì nghi ngại (như Figma E04 · E06 · E09 · E11) */
function restMood() { return S.view === 'closed' ? 'sleep' : S.view === 'lock' || S.view === 'fail' ? 'doubt' : (S.view === 'book' || S.view === 'change') && S.warn ? 'doubt' : 'observe'; }
function setWarn(on) { S.warn = !!on; if (!MOODT) bobMood(restMood()); }
function setBtnBusy(sels, on) { sels.forEach(function (s) { var b = $(s); if (b) { b.classList.toggle('sending', on); b.setAttribute('aria-busy', on ? 'true' : 'false'); } }); }

/* ============================== ĐIỀU PHỐI SAU KHI XÁC MINH ============================== */
function routeAuthed(dir, op) {
  op = op || {};
  var st = S.st, w = st.week;
  S.addMode = false; S.chg = { from: null, to: null };
  if (st.ended) { keEnded(dir, op); return; }                   /* khách đã hết gói: vào thẳng hành trình (17/11) */
  keFetch();
  if (w.phase === 'before') { go('closed', dir, op); return; }
  var lp = landedOf(mineP(jget(LS, 'lt_pend'), st), st);
  if (lp) { landPending(lp); return; }
  /* lệnh chờ trong bộ nhớ chỉ lấy từ lt_pend đã kiểm (đúng chủ, đúng tuần) — không bao giờ mang lệnh của phiên trước sang */
  var p = pendingFor(st);
  S.pending = null;
  if (st.mode === 'ticket') {
    /* lệnh thêm buổi / đổi lịch chưa gửi được ở lần trước: mở lại đúng màn đó, giữ nguyên lựa chọn, chờ "Gửi lại" */
    if (p && p.action === 'lt_book' && st.limits.add > 0) {
      S.addMode = true; restorePending(p);
      go('book', dir, Object.assign({ push: true }, op)); return;
    }
    if (p && p.action === 'lt_change' && st.mine.changesLeft > 0 && sessOn(p.body.from.date)) {
      restorePending(p);
      go('change', dir, Object.assign({ push: true }, op)); return;
    }
    if (p) { S.pending = null; LS.del('lt_pend'); }
    go('ticket', dir, Object.assign({ variant: op.variant || 'home' }, op)); return;
  }
  if (st.mode === 'book') {
    if (p && p.action === 'lt_book') restorePending(p);
    else if (p) { S.pending = null; LS.del('lt_pend'); }
    go('book', dir, op); return;
  }
  go('closed', dir, op);
}
/* lệnh chờ lưu trên máy chỉ dùng cho đúng chủ của nó: máy dùng chung không bao giờ mở lại lệnh của người khác */
function mineP(p, st) { return p && p.who && p.who === whoOf(st) ? p : null; }
/* lệnh chờ (hoặc lệnh trước nó, nếu khách đã sửa lựa chọn) đã vào sổ chưa → trả lệnh đã vào sổ */
function landedOf(p, st) { if (!p) return null; if (pendLanded(p, st)) return p; if (p.prev && pendLanded(p.prev, st)) return p.prev; return null; }
/* lệnh ghi đang chờ (lt_pend) còn dùng được cho tuần này không: đúng chủ, cùng tuần, dưới 3 giờ, chưa vào sổ */
function pendingFor(st) {
  var p = jget(LS, 'lt_pend');
  if (!p) return null;
  var okShape = p.body && (p.action === 'lt_book' ? Array.isArray(p.body.picks) && p.body.picks.length : p.action === 'lt_change' ? p.body.from && p.body.to : false);
  if (!okShape || !mineP(p, st) || p.body.week !== st.week.key || now() - (p.at || 0) > 3 * 3600e3 || landedOf(p, st)) { LS.del('lt_pend'); return null; }
  return p;
}
/* máy chủ đã ghi xong nhưng phản hồi mất trên đường về: lịch máy chủ vừa trả đã chứa đúng thay đổi của lệnh chờ */
function pendLanded(p, st) {
  if (!p || !p.body || !st || !st.mine || p.body.week !== st.week.key) return false;
  var has = function (x) { return st.mine.sessions.some(function (s) { return s.date === x.date && +s.h === +x.h; }); };
  if (p.action === 'lt_book') return Array.isArray(p.body.picks) && p.body.picks.length > 0 && p.body.picks.every(has);
  if (p.action === 'lt_change') return !!(p.body.from && p.body.to) && has(p.body.to) && !has(p.body.from);
  return false;
}
function restorePending(p) {
  S.pending = p;
  S.notice = { type: 'net', tone: 'warn', tries: p.tries || 1 };
  if (p.action === 'lt_book') S.picks = p.body.picks.filter(function (x) { return S.st.week.days.indexOf(x.date) >= 0; }).map(function (x) { return { date: x.date, h: +x.h }; });
  else S.chg = { from: { date: p.body.from.date, h: +p.body.from.h }, to: { date: p.body.to.date, h: +p.body.to.h } };
}
/* lệnh chờ đã vào sổ → coi như gửi thành công: bỏ lệnh chờ, ra phiếu đúng loại (đặt / thêm / đổi) */
function landPending(p) {
  var st = S.st, variant;
  bumpGen();
  S.pending = null; savePend(); S.notice = null; S.gone = []; S.sug = null; S.picks = [];
  if (p.action === 'lt_change') { variant = 'changed'; S.moved = { from: p.body.from, to: p.body.to }; }
  else variant = st.mine.sessions.length > p.body.picks.length ? 'added' : 'booked';
  S.addMode = false; S.chg = { from: null, to: null };
  if (history.replaceState) history.replaceState({ v: 'ticket' }, '');
  go('ticket', 'fwd', { variant: variant });
}

/* ============================== LUẬT KHUNG (bản sao ltWhy_) ============================== */
function why(iso, h, lead) {
  var st = S.st, w = st.week, me = st.me;
  if (w.days.indexOf(iso) < 0) return 'ngoai_tuan';
  if (SLOTS.indexOf(h) < 0) return 'gio';
  if (w.phase === 'before') return 'dong_dat';                              /* CN 00:00–05:59: chờ 06:00 mở tuần sau (như máy chủ) */
  if (w.closed && w.closed[iso] !== undefined) return 'nghi';
  if (me.start && iso < me.start) return 'chua_bat_dau';
  if (me.exp && iso > me.exp) return 'het_han';
  if (coachAt(iso, h) === 'off') return 'coach_nghi';                       /* ngoài lịch nhận khách của coach (tab "Lịch coach") */
  if (st.duo && st.duo.duoHours.indexOf(h) < 0) return 'gio_ghep';          /* gói 1:2: chỉ các khung ghép (máy chủ cũ không gửi duo → như trước) */
  if (st.offpeak && st.offpeak.hours.indexOf(h) < 0) return 'thap_diem';     /* gói ban ngày: chỉ các khung trong gói (máy chủ gửi offpeak.hours) */
  var t = slotMs(iso, h), n = now();
  if (t <= n) return 'qua';
  if (lead && t - n < lead) return 'duoi_12h';
  var k = iso + '|' + h, co = coachAt(iso, h);
  if (co === 'join') return '';                            /* vào cặp 1:2 có sẵn của coach: không thêm suất */
  if ((st.taken[k] || 0) >= st.cap) return 'day';
  if (co === 'busy') return 'coach_ban';
  return '';
}
/* coach của chính hội viên ở khung (máy chủ tính, ltCoachAt_): '' rảnh · 'off' ngoài lịch nhận khách · 'busy' bận ·
   'join' có một khách 1:2 cùng coach, ghép được */
function coachAt(iso, h) { var c = S.st.coachAt; return (c && c[iso + '|' + h]) || ''; }
/* ngày coach của hội viên nghỉ trọn ngày (mọi khung của bảng 'off') mà hội viên không có buổi ngày đó → cả cột là khối "COACH NGHỈ",
   như cột Chủ Nhật trước khi có Lịch coach. Máy chủ cũ (tuần 6 ngày) không gửi 'off' → không có ngày nào */
function offDays() {
  var rows = gridRows();
  return S.st.week.days.filter(function (d) { return !sessOn(d) && rows.every(function (h) { return coachAt(d, h) === 'off'; }); });
}
/* ---------- gói 1:2 · ghép lớp (chủ studio chốt 18/10 14:13) — máy chủ gửi st.duo; máy chủ cũ không gửi → mọi thứ như trước ---------- */
function duoSt() { return S.st && S.st.duo ? S.st.duo : null; }
/* gói 1:2 đặt được mọi khung (chủ studio bỏ luật khung ghép 01/11: máy chủ gửi duoHours = mọi khung); máy chủ trước 01/11 gửi 5 khung ghép */
function duoAll() { var d = duoSt(); return !!d && SLOTS.every(function (h) { return d.duoHours.indexOf(h) >= 0; }); }
/* gói ban ngày (máy chủ gửi st.offpeak.hours; máy chủ cũ không gửi → mọi khung như trước) */
function offSt() { var o = S.st && S.st.offpeak; return o && Array.isArray(o.hours) && o.hours.length ? o : null; }
/* các khung hội viên đặt được theo gói: mọi khung · gói 1:2 theo duoHours (từ 01/11 mọi khung) · gói ban ngày chỉ khung trong gói (cả hai: giao nhau) */
function bookHours() {
  var d = duoSt(), o = offSt();
  return SLOTS.filter(function (h) { return (!d || d.duoHours.indexOf(h) >= 0) && (!o || o.hours.indexOf(h) >= 0); });
}
/* giờ hiện trên bảng: các khung gói đặt được (+ giờ của buổi đã đặt trước luật / trước khi đổi gói, để vẫn thấy buổi đó).
   Đủ mọi khung → trả đúng SLOTS (bảng đủ 15 hàng) */
function gridRows() {
  if (!duoSt() && !offSt()) return SLOTS;
  var on = {}; bookHours().forEach(function (h) { on[h] = 1; }); S.st.mine.sessions.forEach(function (s) { on[s.h] = 1; });
  var rows = SLOTS.filter(function (h) { return on[h]; });
  return rows.length === SLOTS.length ? SLOTS : rows;
}
function waitName(iso, h) { var d = duoSt(); return d && d.wait ? d.wait[iso + '|' + h] || '' : ''; }
function pairName(iso, h) { var d = duoSt(); return d && d.pairs ? d.pairs[iso + '|' + h] || '' : ''; }
function invFor(iso, h) { var d = duoSt(); return d && d.invIn ? d.invIn.filter(function (x) { return x.date === iso && +x.h === +h; })[0] || null : null; }
/* tên gọi = 2 chữ cuối (luật tên 18/10; máy chủ cũ còn gửi "Gia Bảo Linh" cho tên 4 chữ) */
function call2(n) { return String(n || '').trim().split(/\s+/).slice(-2).join(' '); }
function hoursTxt(hs) { hs = hs || (duoSt() || offSt() ? bookHours() : []); return hs.map(hm).join(', ').replace(/, ([^,]*)$/, ' hoặc $1'); }
/* "06:00–17:00": từ đầu khung sớm nhất tới hết khung muộn nhất của gói ban ngày */
function offRange() { var o = offSt(); return o ? hm(o.hours[0]) + '–' + hm(o.hours[o.hours.length - 1] + 1) : ''; }
/* dời buổi `from` (đang lẻ) vào khung `to` có một khách 1:2 cùng coach đang chờ → "Ghép": không tính lượt đổi, dời được trong ngày */
function pairMove(from, to) { return !!(duoSt() && from && to && coachAt(to.date, to.h) === 'join' && coachAt(from.date, from.h) === ''); }
/* hết chỗ với hội viên này (phòng đầy hoặc coach bận) — máy chủ trả het_cho cho cả hai */
function isFull(w) { return w === 'day' || w === 'coach_ban'; }
function leadBook() { return S.st.week.lead ? LEAD : 0; }
/* suất còn lại của phòng (mỗi coach một suất mỗi khung — taken đếm suất, không đếm người) */
function seatsLeft(iso, h) { return S.st.cap - (S.st.taken[iso + '|' + h] || 0); }
function sessOn(iso) { var s = S.st.mine.sessions; for (var i = 0; i < s.length; i++) if (s[i].date === iso) return s[i]; return null; }
function upcoming() { return S.st.mine.sessions.filter(function (x) { return x.st === 'on'; }); }
function freeDays(lead, skip) {
  return S.st.week.days.filter(function (d) {
    if (skip && skip[d]) return false;
    for (var i = 0; i < SLOTS.length; i++) if (!why(d, SLOTS[i], lead)) return true;
    return false;
  });
}
function maxPicks() { var l = S.st.limits; return S.addMode ? l.add : l.max; }
function minPicks() { return S.addMode ? 1 : S.st.limits.min; }
function byDate(a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : a.h - b.h; }
function numWord(n) { return ['Không', 'Một', 'Hai', 'Ba', 'Bốn'][n] || String(n); }
function closedLabel(reason) { var f = fold(reason); return /\ble\b|tet/.test(f) ? 'Nghỉ lễ' : 'Phòng nghỉ'; }

/* ============================== BẢNG TUẦN ============================== */
function gridHTML() {
  /* tuần 7 ngày (T2 → CN, từ 19/10): ngày coach nghỉ trọn ngày = khối "COACH NGHỈ" cả cột, không có ô. Máy chủ cũ gửi 6 ngày → cột CN cố định */
  var w = S.st.week, days = w.days, sun = days.length < 7 ? addD(days[0], 6) : '', off = offDays(), rows = gridRows(), sub = rows !== SLOTS;
  var h = '<div class="wk' + (sub ? ' sub' : '') + (!sub || rows.length >= 8 ? ' cmp' : '') + (sun ? ' d6' : '') + '" id="wk" data-rows="' + rows.join(',') + '" data-off="' + off.join(',') + '"' + (sub ? ' data-n="' + rows.length + '"' : '') + '><div class="wk-head" aria-hidden="true"><div></div>';
  days.forEach(function (d, i) { h += '<div class="dh" data-i="' + i + '"><span class="dh-d">' + DOW[dowOf(d)] + '</span><span class="dh-n"><span class="d">' + esc(ddmm(d)) + '</span><span class="m">' + esc(d.slice(8)) + '</span></span><i class="dh-bar"></i></div>'; });
  if (sun) h += '<div class="dh off"><span class="dh-d">CN</span><span class="dh-n"><span class="d">' + esc(ddmm(sun)) + '</span><span class="m">' + esc(sun.slice(8)) + '</span></span></div>';
  h += '</div>';
  /* bảng con (gói ban ngày chỉ khung trong gói; máy chủ trước 01/11: gói 1:2 chỉ khung ghép): đúng số hàng của bảng con */
  var tpl = sub ? ' data-gtr="repeat(' + rows.length + ',var(--rh))"' : '';
  h += '<div class="wk-body" id="wkb" role="group" aria-label="Bảng khung giờ tuần ' + esc(w.no) + '"' + tpl + '>' + (sun ? '<div class="cn" aria-hidden="true"><span>Coach<br>nghỉ</span></div>' : '');
  /* khối "COACH NGHỈ" đặt tường minh vào cột của ngày đó: ô của các ngày khác tự xếp quanh */
  off.forEach(function (d) { h += '<div class="cn" aria-hidden="true" data-gc="' + (days.indexOf(d) + 2) + '"><span>Coach<br>nghỉ</span></div>'; });
  rows.forEach(function (hr) {
    h += '<div class="tl" aria-hidden="true"><span class="d">' + hm(hr) + '</span><span class="m">' + pad2(hr) + '</span></div>';
    days.forEach(function (d) { if (off.indexOf(d) < 0) h += '<button class="c" type="button" data-d="' + esc(d) + '" data-h="' + hr + '" tabindex="-1"></button>'; });
  });
  h += '<div class="now" id="now" hidden><i></i><span></span></div></div></div>';
  return h;
}
/* bảng đang hiện dựng theo bộ giờ cũ (vd state lưu trên máy từ trước khi máy chủ có gói 1:2 / một buổi ngoài khung ghép vừa dời đi)
   → phải dựng lại cả màn, tô lại ô thôi là thiếu / thừa hàng */
function gridStale() { var wk = S.page && S.page.querySelector('#wk'); return !!wk && (wk.getAttribute('data-rows') !== gridRows().join(',') || wk.getAttribute('data-off') !== offDays().join(',')); }
function repaintBook() { if (gridStale()) go('book', 'fwd', { instant: true, noFocus: true }); else updateBook(); }
function repaintChange() { if (gridStale()) go('change', 'fwd', { instant: true, noFocus: true }); else updateChange(); }
/* mô hình ô theo màn: {cls, html, can, aria} */
function cellModel(mode) {
  var st = S.st, w = st.week, out = {}, today = isoOf(now()), lead = mode === 'chg' ? LEAD : leadBook();
  var pickBy = {}; S.picks.forEach(function (p) { pickBy[p.date] = p.h; });
  var goneBy = {}; S.gone.forEach(function (g) { goneBy[g.date + '|' + g.h] = 1; });
  var runLbl = {}, dayRun = {};
  var LBL = { duoi_12h: 'Dưới 12 giờ', het_han: 'Hết hạn', chua_bat_dau: 'Chưa bắt đầu', coach_nghi: 'Coach nghỉ' };
  /* đổi lịch: 'full' còn lượt · 'pair' hết lượt nhưng gói 1:2 còn dời được buổi đang lẻ vào cặp (không tính lượt) · 'none' */
  var cm = mode === 'chg' ? chgMode() : 'full', noChg = cm === 'none', pairOnly = cm === 'pair';
  var from = S.chg.from, to = S.chg.to;
  w.days.forEach(function (d, di) {
    var prevWhy = '', s = mode !== 'book' || S.addMode ? sessOn(d) : null;
    /* đổi lịch: ngày của buổi đang đổi — giờ khác trong ngày chọn được như ô thường (chủ studio 04/11; tính một lượt).
       Hết lượt (gói 1:2 chỉ còn Ghép) thì giữ lối cũ: trong ngày chỉ dời vào nhóm. */
    var sameDay = mode === 'chg' && !noChg && !pairOnly && !!from && !!s && from.date === d;
    gridRows().forEach(function (h) {
      var k = d + '|' + h, label = DOWF[dowOf(d)] + ' ' + ddmm(d) + ', ' + hm(h) + ', ', at = { date: d, h: h };
      var m = { cls: 'free', html: '', can: false, aria: '' };
      if (s && mode !== 'book' && !(sameDay && s.h !== h)) {
        /* màn đổi lịch / thêm buổi: ngày đã có buổi */
        if (s.h === h) {
          var pn = pairName(d, h), single = !!duoSt() && !pn;
          if (s.st === 'done') { m.cls = 'done'; m.html = ico('check') + '<span class="d">Đã tập</span>'; m.aria = label + 'đã tập'; }
          else if (s.st === 'absent') { m.cls = 'done'; m.html = '<span class="d">Vắng</span><span class="m">V</span>'; m.aria = label + 'vắng'; }
          else if (s.st === 'past') { m.cls = 'past'; m.html = '<span>' + hm(h) + '</span>'; m.aria = label + 'buổi đã qua'; }
          else if (mode === 'add') { m.cls = 'mine'; m.html = mineHTML(h, pn); m.aria = label + 'đã đặt' + (pn ? ', tập đôi cùng ' + pn : ''); }
          else if (from && from.date === d && from.h === h) { m.cls = 'moving'; m.html = '<span>' + hm(h) + '</span>'; m.can = true; m.aria = label + 'buổi đang đổi, chọn lại để bỏ'; }
          else if (noChg || (pairOnly && !single)) { m.cls = 'mine'; m.html = '<span class="d">Không thể đổi</span><span class="m">' + pad2(h) + '</span>'; m.aria = label + 'buổi của bạn, không thể đổi'; }
          else if (slotMs(d, h) - now() < LEAD) { m.cls = 'mine'; m.html = ico('lock') + '<span class="d">Dưới 12 giờ</span>'; m.aria = label + 'buổi của bạn, dưới 12 giờ nên không đổi được'; }
          else { m.cls = 'mine tm'; m.html = mineHTML(h, pn); m.can = true; m.aria = label + 'buổi của bạn' + (pn ? ', tập đôi cùng ' + pn : '') + ', chọn để ' + (pairOnly ? 'dời vào nhóm' : 'đổi'); }
        } else if (mode === 'chg' && to && to.date === d && to.h === h) {
          m.cls = 'sel pop0'; m.html = selHTML(at); m.can = true; m.aria = label + 'buổi mới, chọn lại để bỏ';
        } else if (mode === 'chg' && from && from.date === d && pairMove(from, at) && !why(d, h, LEAD)) {
          /* dời trong cùng ngày chỉ khi vào cặp đang chờ (Ghép) */
          m = joinModel(at, label); m.can = true;
        } else {
          var wq = why(d, h, lead);
          m.cls = wq === 'qua' ? 'past' : 'lock'; m.aria = label + 'đã có buổi trong ngày';
        }
        out[k] = m; return;
      }
      var wy = why(d, h, lead);
      if (mode === 'chg') {
        if (to && to.date === d && to.h === h) { m.cls = 'sel pop0'; m.html = selHTML(at); m.can = true; m.aria = label + 'buổi mới, chọn lại để bỏ'; out[k] = m; return; }
        if (wy === 'qua') { m.cls = 'past'; m.aria = label + 'đã qua'; out[k] = m; return; }
        if (noChg || !from || (s && !sameDay) || (pairOnly && !pairMove(from, at))) { m.cls = 'lock'; m.aria = label + 'không chuyển tới được'; out[k] = m; return; }
      } else {
        if (pickBy[d] === h) { m.cls = 'sel'; m.html = selHTML(at); m.can = true; m.aria = label + 'đã chọn, chọn lại để bỏ'; out[k] = m; return; }
        if (goneBy[k]) { m.cls = 'gone'; m.html = '<span class="d">Vừa hết</span><span class="m">Hết</span>'; m.aria = label + 'vừa hết chỗ'; out[k] = m; return; }
      }
      if (wy === '') {
        if (coachAt(d, h) === 'join' && waitName(d, h)) m = joinModel(at, label);
        else {
          /* vào cặp 1:2 có sẵn không chiếm thêm suất → không báo "Còn 1" */
          var left = coachAt(d, h) === 'join' ? 0 : seatsLeft(d, h);
          m.cls = 'free'; m.aria = label + (left === 1 ? 'còn 1 chỗ' : 'còn trống');
          if (left === 1) m.html = '<span class="d">Còn 1</span><span class="m">1</span>';
        }
        m.can = true;
      } else if (isFull(wy)) { m.cls = 'full'; m.html = XCELL; m.aria = label + 'đầy'; }
      else if (wy === 'qua') { m.cls = 'past'; m.aria = label + 'đã qua'; }
      else {
        m.cls = 'lock';
        var txt = wy === 'nghi' ? closedLabel(w.closed[d]) : LBL[wy];
        m.aria = label + (wy === 'nghi' ? 'phòng nghỉ' : wy === 'gio_ghep' ? 'ngoài khung ghép của gói 1:2' : String(txt || 'không chọn được').toLowerCase());
        if (txt) {
          /* phòng nghỉ / coach nghỉ: nhãn ở đầu mỗi đoạn trong ngày · hết hạn / chưa bắt đầu: một nhãn cho cả khối nhiều ngày */
          var multi = wy !== 'duoi_12h', perDay = wy === 'nghi' || wy === 'coach_nghi';
          var first = prevWhy !== wy && (!multi || perDay || !dayRun[wy] || dayRun[wy] !== di - 1);
          if (first && !(multi && runLbl[wy] && !perDay)) { m.html = '<span class="d">' + esc(txt) + '</span>'; if (multi) runLbl[wy] = true; }
          if (multi) dayRun[wy] = di;
        }
      }
      prevWhy = wy;
      out[k] = m;
    });
  });
  return out;
}
/* ô có một khách 1:2 cùng coach đang chờ ghép: "Ghép" + tên gọi người đó (desktop) · icon ghép + tên gọi 2 chữ, ≤ 2 dòng (mobile).
   Có lời mời gửi mình → chấm Acid */
function joinModel(at, label) {
  var n = waitName(at.date, at.h), iv = invFor(at.date, at.h);
  return { cls: 'free join' + (iv ? ' inv' : ''), can: false,
           html: '<span class="d jn"><span class="jk">' + ico('pair') + 'Ghép</span><span class="jt">' + esc(n) + '</span></span><span class="m jn">' + ico('pair') + '<span class="jm">' + esc(call2(n)) + '</span></span>',
           aria: label + n + ' đang chờ ghép' + (iv ? ', ' + n + ' mời bạn' : '') + ', chọn để tập đôi' };
}
/* ô đang chọn: giờ; vào cặp → thêm tên bạn (desktop) */
function selHTML(at) {
  var n = coachAt(at.date, at.h) === 'join' ? waitName(at.date, at.h) : '';
  return n ? '<span class="d jn"><span class="jk">' + hm(at.h) + '</span><span class="jt">' + esc(n) + '</span></span><span class="m">' + hm(at.h) + '</span>' : '<span>' + hm(at.h) + '</span>';
}
/* buổi của mình: giờ; đang tập đôi → thêm tên bạn (desktop) */
function mineHTML(h, pn) {
  return pn ? '<span class="d jn"><span class="jk">' + hm(h) + '</span><span class="jt">' + esc(pn) + '</span></span><span class="m">' + hm(h) + '</span>' : '<span>' + hm(h) + '</span>';
}
/* đổi lịch: 'full' còn lượt đổi · 'pair' hết lượt nhưng gói 1:2 còn dời được một buổi đang lẻ vào cặp đang chờ (Ghép, không tính lượt) · 'none' */
function chgMode() {
  if (S.st.mine.changesLeft > 0) return 'full';
  return pairFroms().length ? 'pair' : 'none';
}
/* buổi đang lẻ (≥ 12 giờ) dời được vào ít nhất một cặp đang chờ */
function pairFroms() {
  if (!duoSt()) return [];
  var w = S.st.week, hs = duoSt().duoHours;
  return changeable().filter(function (f) {
    if (coachAt(f.date, f.h) !== '') return false;
    return w.days.some(function (d) {
      if (d !== f.date && sessOn(d)) return false;
      return hs.some(function (h) { return !(d === f.date && h === f.h) && pairMove(f, { date: d, h: h }) && !why(d, h, LEAD); });
    });
  });
}
var GRIDF = { i: 0, j: 0 };     /* ô đang giữ tiêu điểm bàn phím (ngày, khung) */
function paintGrid(mode) {
  var wkb = $('#wkb'); if (!wkb || !S.st) return;
  var md = cellModel(mode), today = isoOf(now()), w = S.st.week, me = S.st.me;
  $$('.c', wkb).forEach(function (b) {
    var k = b.dataset.d + '|' + b.dataset.h, m = md[k]; if (!m) return;
    var wasSel = b.classList.contains('sel');
    var cls = 'c ' + m.cls.replace(' pop0', '');
    if (b.className.replace(' pop', '') !== cls) {
      b.className = cls;
      if (!wasSel && /\bsel\b/.test(cls) && !rm()) { b.classList.add('pop'); setTimeout(function () { b.classList.remove('pop'); }, 320); }
    }
    if (b._h !== m.html) { b._h = m.html; b.innerHTML = m.html; }
    if (m.can) b.removeAttribute('aria-disabled'); else b.setAttribute('aria-disabled', 'true');
    b.setAttribute('aria-label', m.aria);
  });
  var od = offDays();
  $$('.dh[data-i]', $('#wk')).forEach(function (el) {
    var d = w.days[+el.dataset.i], off = (w.closed && w.closed[d] !== undefined) || (me.exp && d > me.exp) || (me.start && d < me.start) || od.indexOf(d) >= 0;
    el.classList.toggle('today', d === today && w.phase !== 'open');
    el.classList.toggle('past', d < today);
    el.classList.toggle('off', !!off && d >= today);
  });
  gridFocusFix();
  nowLine();
}
function gridFocusFix() {
  var wkb = $('#wkb'); if (!wkb) return;
  var cells = $$('.c', wkb), cur = cells.filter(function (c) { return c.tabIndex === 0; })[0];
  if (cur && cur.getAttribute('aria-disabled') !== 'true') return;
  var pick = cells.filter(function (c) { return c.classList.contains('sel'); })[0] || cells.filter(function (c) { return c.getAttribute('aria-disabled') !== 'true'; })[0] || cells[0];
  cells.forEach(function (c) { c.tabIndex = c === pick ? 0 : -1; });
}
function gridKey(e) {
  var t = e.target; if (!t.classList || !t.classList.contains('c')) return;
  var rows = gridRows(), days = S.st.week.days, i = days.indexOf(t.dataset.d), j = rows.indexOf(+t.dataset.h), ni = i, nj = j;
  if (e.key === 'ArrowRight') ni = Math.min(days.length - 1, i + 1);
  else if (e.key === 'ArrowLeft') ni = Math.max(0, i - 1);
  else if (e.key === 'ArrowDown') nj = Math.min(rows.length - 1, j + 1);
  else if (e.key === 'ArrowUp') nj = Math.max(0, j - 1);
  else if (e.key === 'Home') nj = 0;
  else if (e.key === 'End') nj = rows.length - 1;
  else return;
  e.preventDefault();
  var cellAt = function (a) { return $('#wkb .c[data-d="' + days[a] + '"][data-h="' + rows[nj] + '"]'); }, nb = cellAt(ni);
  /* ngày coach nghỉ trọn ngày không có ô → đi tiếp qua cột đó */
  while (!nb && ni !== i && ni > 0 && ni < days.length - 1) { ni += ni > i ? 1 : -1; nb = cellAt(ni); }
  if (nb) { $$('#wkb .c').forEach(function (c) { c.tabIndex = -1; }); nb.tabIndex = 0; nb.focus(); }
}
/* vạch "bây giờ" trên cột hôm nay (chỉ khi tuần đang hiện chứa hôm nay) */
function nowLine() {
  var el = $('#now'), wkb = $('#wkb'); if (!el || !wkb || !S.st) return;
  var p = parts(now()), today = isoP(p), w = S.st.week, rows = gridRows();
  if (w.days.indexOf(today) < 0) { el.hidden = true; return; }
  var col = $$('.c[data-d="' + today + '"]', wkb); if (!col.length) { el.hidden = true; return; }
  /* các đoạn theo thứ tự trên bảng: mỗi hàng giờ [h, h + 1). Giờ nằm trong một đoạn → theo phút ·
     nằm ở khe giữa hai đoạn (bảng con bỏ bớt hàng: gói 1:2 / ban ngày) → giữa khe · trước đoạn đầu / sau đoạn cuối → mép đoạn đó */
  var r0 = col[0], seg = [], t = p.hh + p.mi / 60, y = null;
  rows.forEach(function (hr, k) { if (col[k]) seg.push({ a: hr, b: hr + 1, el: col[k] }); });
  for (var k = 0; k < seg.length && y === null; k++) {
    var g = seg[k], top = g.el.offsetTop;
    if (t < g.a) y = k ? (seg[k - 1].el.offsetTop + seg[k - 1].el.offsetHeight + top) / 2 : top;
    else if (t < g.b) y = top + g.el.offsetHeight * (t - g.a);
  }
  if (y === null) { var gl = seg[seg.length - 1].el; y = gl.offsetTop + gl.offsetHeight; }
  el.hidden = false;
  el.style.top = y.toFixed(1) + 'px';
  el.style.left = (r0.offsetLeft) + 'px';
  el.style.width = r0.offsetWidth + 'px';
  el.querySelector('span').textContent = pad2(p.hh) + ':' + pad2(p.mi);
}

/* ============================== THẺ BUỔI (cột trái) — FLIP khi thêm / bớt ============================== */
function cardHTML(c) {
  if (c.kind === 'add') {
    return '<button class="pk pk-add' + (c.need ? ' need' : '') + '" type="button" data-a="addhint" data-k="' + esc(c.key) + '"><span class="badge">' + ico('plus') + '</span>' +
      '<span class="pk-tx"><span class="pk-l">' + esc(c.l) + '</span><span class="pk-t">' + esc(c.t) + '</span></span></button>';
  }
  var tail = c.kind === 'sel' ? '<button class="ib ib-32 ib-tron" type="button" data-a="unpick" data-d="' + esc(c.date) + '" aria-label="Bỏ ' + esc(dFull(c.date) + ' ' + hm(c.h)) + '">' + ico('close') + '</button>'
    : c.kind === 'booked' ? ico('lock') : c.kind === 'moving' ? ico('swap') : c.kind === 'to' ? '<button class="ib ib-32 ib-tron" type="button" data-a="unto" aria-label="Bỏ buổi mới">' + ico('close') + '</button>' : '';
  /* gói 1:2: giờ + tên bạn tập đôi (đã ghép / sẽ ghép) cạnh giờ */
  var tt = c.w ? '<span class="pk-t w"><span>' + esc(c.t) + '</span><span class="pk-w">' + ico('pair') + '<span>' + esc(c.w) + '</span></span></span>' : '<span class="pk-t">' + esc(c.t) + '</span>';
  return '<div class="pk' + (c.kind === 'booked' ? ' booked' : c.kind === 'moving' ? ' moving' : '') + '" data-k="' + esc(c.key) + '"><i class="pk-bar"></i>' +
    '<span class="pk-tx"><span class="pk-l">' + esc(c.l) + '</span>' + tt + '</span>' + tail + '</div>';
}
function flipList(host, cards) {
  if (!host) return;
  var old = {}, rects = {};
  $$(':scope>[data-k]', host).forEach(function (el) { old[el.dataset.k] = el; rects[el.dataset.k] = el.getBoundingClientRect(); });
  var keys = cards.map(function (c) { return c.key; });
  /* phần tử biến mất: mờ đi tại chỗ (phủ tuyệt đối) trong lúc phần còn lại trượt về */
  Object.keys(old).forEach(function (k) {
    if (keys.indexOf(k) >= 0) return;
    var el = old[k], r = rects[k], hr = host.getBoundingClientRect();
    if (rm()) { el.remove(); return; }
    el.style.position = 'absolute'; el.style.left = '0'; el.style.right = '0'; el.style.top = (r.top - hr.top) + 'px'; el.style.pointerEvents = 'none'; el.removeAttribute('data-k');
    tw({ key: 'fx' + (++SEQ), from: 1, to: 0, dur: .16, ease: EIO, set: function (v) { el.style.opacity = v; el.style.transform = 'scale(' + (0.98 + 0.02 * v).toFixed(4) + ')'; }, done: function () { el.remove(); } });
  });
  var frag = [];
  cards.forEach(function (c) {
    var html = cardHTML(c), el = old[c.key];
    if (el && el._h === html) { frag.push(el); return; }
    var t = document.createElement('div'); t.innerHTML = html; var nu = t.firstElementChild; nu._h = html;
    if (el) { nu._was = rects[c.key]; el.remove(); }
    else nu._fresh = true;
    frag.push(nu);
  });
  frag.forEach(function (el) { host.appendChild(el); });
  frag.forEach(function (el) {
    var k = el.dataset.k, r1 = el.getBoundingClientRect(), r0 = rects[k];
    if (rm()) return;
    if (el._fresh) {
      el._fresh = false; el.style.opacity = '0';
      tw({ key: 'fl' + k, from: 0, to: 1, dur: .26, delay: .06, ease: EO, pre: false, set: function (v) { el.style.opacity = v; el.style.transform = 'translateY(' + ((1 - v) * 8).toFixed(2) + 'px)'; }, done: function () { el.style.opacity = ''; el.style.transform = ''; } });
    } else if (r0 && Math.abs(r0.top - r1.top) > 0.5) {
      var dy = r0.top - r1.top;
      tw({ key: 'fl' + k, from: 1, to: 0, dur: .32, ease: EO, set: function (v) { el.style.transform = 'translateY(' + (dy * v).toFixed(2) + 'px)'; }, done: function () { el.style.transform = ''; } });
    }
  });
}

/* ============================== THÔNG BÁO THEO TÌNH HUỐNG ============================== */
function bookNotice() {
  if (S.notice && S.notice.type === 'paceq' && S.notice.k !== paceCount()) paceqDrop();
  if (S.notice) return S.notice;
  var st = S.st, w = st.week, me = st.me, l = st.limits;
  if (S.addMode) {
    /* nhịp gói thắng thông báo Thêm buổi: khách thường tới đây từ dòng "Thêm N buổi để đúng nhịp" → thấy "2 / 3" rồi "đúng nhịp" ngay khi chọn */
    var pa = paceNotice(); if (pa) return pa;
    var n = st.mine.sessions.length, nxt = n + Math.max(1, S.picks.length);
    return { tone: 'info', title: 'Thêm buổi không tính lượt đổi.', body: 'Bớt buổi đã đặt thì không được. Phiếu sẽ lên bản ' + (st.mine.ver + 1) + ' với ' + nxt + ' buổi.',
             mtitle: l.add > 1 ? 'Đã đặt ' + n + ' buổi · thêm được ' + l.add + ' buổi.' : 'Đã đặt ' + n + ' buổi · thêm được buổi thứ ' + (n + 1) + '.' };
  }
  var iv = inviteNotice(); if (iv) return iv;
  var closedDays = w.days.filter(function (d) { return w.closed && w.closed[d] !== undefined && d >= isoOf(now()); });
  if (closedDays.length) {
    var d0 = closedDays[0], rs = String(w.closed[d0] || '').trim(), one = closedDays.length === 1;
    if (fold(rs) === 'phong nghi') rs = '';   /* máy chủ điền sẵn "Phòng nghỉ" khi bảng B0B bỏ trống lý do */
    var hol = one && rs && closedLabel(rs) === 'Nghỉ lễ';
    return { tone: 'info', title: (one ? dFull(d0) : closedDays.map(dFull).join(' và ')) + ' phòng nghỉ' + (hol ? ' ' + rs : one && rs ? ' · ' + rs : '') + '.',
             body: 'Ngày nghỉ' + (hol ? ' lễ' : '') + ' đã khoá trên bảng. Chọn ngày khác trong tuần.', mtitle: dShort(d0) + ' phòng nghỉ · chọn ngày khác.' };
  }
  var last = w.days[w.days.length - 1];
  /* hạn rơi vào tuần đang đặt (máy chủ không gửi nhịp gói, nhường chỗ này) · hạn đúng ngày cuối tuần chỉ báo khi sẽ mất buổi */
  if (expWeek(w, me, l)) {
    var lost = me.left - l.max;
    return { tone: 'warn', title: 'Gói hết hạn ' + dFull(me.exp) + '.',
             body: 'Còn ' + me.left + ' buổi, tuần này đặt tối đa ' + l.max + ' buổi trước hạn.' + (lost > 0 ? ' Gia hạn trước ' + ddmm(me.exp) + ' để không mất ' + lost + ' buổi còn lại.' : ''),
             mtitle: 'Gói hết hạn ' + dShort(me.exp) + ' · còn ' + me.left + ' buổi.' };
  }
  if (me.start && me.start > w.days[0] && me.start <= last) {
    return { tone: 'info', title: 'Gói bắt đầu từ ' + dFull(me.start) + '.', body: 'Các ngày trước đó đã khoá trên bảng.', mtitle: 'Gói bắt đầu từ ' + dShort(me.start) + '.' };
  }
  if (w.phase === 'late') {
    var first = null;
    for (var i = 0; i < w.days.length && !first; i++) for (var j = 0; j < SLOTS.length; j++) if (!why(w.days[i], SLOTS[j], LEAD)) { first = { date: w.days[i], h: SLOTS[j] }; break; }
    var fd = freeDays(LEAD).length;
    if (first) return { tone: 'info', title: 'Đặt muộn: khung cách bây giờ ít nhất 12 giờ.', body: 'Sớm nhất ' + dFull(first.date) + ' · ' + hm(first.h) + '. Còn ' + fd + ' ngày đặt được, mỗi ngày tối đa 1 buổi.',
                        mtitle: 'Đặt muộn · sớm nhất ' + dShort(first.date).split(' ')[0] + ' ' + hm(first.h) + '.' };
  }
  var pn = paceNotice(); if (pn) return pn;
  /* gói 1:2: mọi khung (từ 01/11) — thông báo nói cách tập đôi · gói ban ngày: bảng chỉ có các khung trong gói (cả hai: gói 1:2 ban ngày) ·
     máy chủ trước 01/11: gói 1:2 chỉ khung ghép */
  var op = offSt();
  if (duoSt() && duoAll()) return { tone: 'info', title: 'Gói 1:2' + (op ? ' ban ngày · ' + offRange() : ' · đặt mọi khung') + '.',
                        body: (op ? 'Đặt ở ' + hoursTxt() + '. ' : '') + 'Ô có tên là bạn cùng coach đang chờ: chọn ô đó để tập đôi.',
                        mtitle: op ? 'Gói 1:2 ban ngày · ' + offRange() + '.' : 'Gói 1:2 · chọn ô có tên để tập đôi.' };
  if (duoSt()) return { tone: 'info', title: 'Gói 1:2' + (op ? ' ban ngày' : '') + ' · tập theo khung ghép.', body: 'Đặt ở ' + hoursTxt() + '. Ô có tên là bạn cùng coach đang chờ: chọn ô đó để tập đôi.',
                        mtitle: 'Gói 1:2 · khung ghép ' + bookHours().map(pad2).join(' · ') + '.' };
  if (me.kind === '1:2') return { tone: 'info', title: 'Gói 1:2 · mỗi người tự đặt lịch.', body: 'Muốn tập cùng nhau, hai bạn chọn cùng khung giờ. Mỗi người có phiếu và lượt đổi riêng.' };
  if (op) return { tone: 'info', title: 'Gói ban ngày · ' + offRange() + '.', body: 'Đặt ở ' + hoursTxt() + '. Bảng chỉ hiện các khung trong gói của bạn.' };
  return null;
}
/* lời mời tập đôi gửi mình (sớm nhất, chưa nằm trong lựa chọn): "Tập cùng" (Acid) · "Không, cảm ơn" */
function inviteNotice() {
  var d = duoSt(); if (!d || !d.invIn || !d.invIn.length) return null;
  var x = d.invIn.filter(function (v) { return !S.picks.some(function (p) { return p.date === v.date && p.h === +v.h; }); })[0];
  if (!x) return null;
  var at = dFull(x.date) + ' · ' + hm(x.h) + ' · coach ' + S.st.me.coach;
  var mw = dShort(x.date).split(' ')[0] + ' ' + hm(x.h);
  return { tone: 'info', type: 'inv', title: x.from + ' mời bạn tập cùng.', body: at + '.', mtitle: x.from + ' mời bạn tập cùng · ' + mw, mt: x.from + ' mời bạn tập cùng', mw: mw,
           acts: [{ a: 'invok', label: 'Tập cùng', d: x.date, h: x.h, main: true }, { a: 'invno', label: 'Không, cảm ơn', d: x.date, h: x.h }],
           sheet: { title: x.from + ' mời bạn tập cùng.', body: at + '. Chọn “Tập cùng” để thêm khung này vào lịch bạn đang chọn, rồi đặt lịch như thường.' } };
}
/* ============================== NHỊP GÓI (chủ studio chốt 04/12) ==============================
   Máy chủ (paceOf · ltPaceOf_) trả `pace` khi khách đang tập chậm hơn nhịp cần để dùng hết buổi trước hạn (dư dự kiến ≥ 2 buổi):
   {rate: nhịp 28 ngày (Đã tập + Vắng) · days: số ngày tính nhịp (14–28) · need: buổi mỗi tuần ÍT NHẤT để dư dưới 2 (05/12;
   trang tính lại thành ít nhất để KHÔNG dư — paceNeed) · over: buổi
   dư nếu giữ nhịp · left · rest: còn bao nhiêu buổi / bao nhiêu ngày tới hạn · overMax: có = bậc 2 (tập tối đa WMAX buổi mỗi tuần vẫn dư ≥ 2)}. Trang nói một con số đúng lúc chọn lịch tuần: thẻ thông báo trên bảng đặt (sau lời
   mời, ngày nghỉ, gói hết hạn, gói bắt đầu, đặt muộn) mang một hàng biểu đồ — chấm = nhịp, vạch = cần, vòng = số buổi đang chọn (chạy theo
   từng lần chọn), khoảng Acid = phần còn thiếu. Chọn đủ → "Tuần này N buổi, đúng nhịp". Phiếu (bậc 1): "Thêm N buổi để đúng nhịp" →
   luồng Thêm buổi. Bậc 2 chỉ nêu con số, không có nút. Không có lời khen, không "nhắn coach".
   Bật cho khách thật 05/12 (chủ studio duyệt bản QC 1.10.2: "tiến hành cập nhật lên bản live"). PACE_LIVE false = chỉ chế độ QC (?qc). */
var PACE_LIVE = true, PACE = { w: -1 };
function paceSt() {
  var p = (QC || PACE_LIVE) && S.st ? S.st.pace : null; if (!(p && p.need > 0 && S.st.me && S.st.me.exp)) return null;
  if (p.rest > 0 && p.left > 0) p = Object.assign({}, p, { need: paceNeed(p) });
  return p;
}
/* "cần" (27/12, cùng cách tính với cửa sổ nhịp tập): số buổi mỗi tuần ÍT NHẤT để hết hạn không dư buổi nào (máy chủ gửi "cần" theo dư dưới 2).
   Tập WMAX buổi mỗi tuần mà còn dư đúng 1 thì cần = WMAX. Bậc 2 (vẫn dư ≥ 2) thì vượt WMAX, chỉ để vẽ thang biểu đồ. */
function paceNeed(p) {
  var k = WMIN, at = function (x) { return Math.round(p.left - x * p.rest / 7); };
  while (at(k) > 0 && (k < WMAX || p.overMax !== undefined)) k++;
  return k;
}
/* số buổi của tuần đang so với "cần": bảng đặt = đang chọn (+ đã đặt khi thêm buổi) · phiếu = đã đặt */
function paceCount() { var st = S.st; if (!st) return 0; return S.view === 'book' ? (S.addMode ? st.mine.sessions.length : 0) + S.picks.length : st.mine.sessions.length; }
/* nhịp hiện ra làm tròn XUỐNG 1 số lẻ: máy chủ bảo đảm nhịp < cần, làm tròn lên có thể ra đúng "cần" (2,95 → 3) — thẻ tự mâu thuẫn */
function paceFl(v) { return Math.floor(v * 10 + 1e-9) / 10; }
function paceNum(v) { return String(paceFl(v)).replace('.', ','); }
function paceWk(p) { return Math.max(2, Math.min(4, Math.floor((p.days || 28) / 7))); }
function paceNotice() {
  /* câu chữ chủ studio 04/12 23:23: câu cảnh báo nói thẳng số buổi cần đặt + điều xảy ra nếu giữ nhịp cũ */
  var p = paceSt(); if (!p) return null;
  var me = S.st.me, k = paceCount(), d = ddmm(me.exp), r = paceFl(p.rate);
  if (p.overMax !== undefined) {
    var t2 = k >= WMAX ? 'Tuần này ' + k + ' buổi, mức tối đa' : 'Bạn cần đặt đủ ' + WMAX + ' buổi để bớt buổi dư';
    return { type: 'pace', pace: p, tone: 'warn', title: t2 + '.', mtitle: t2,
      body: 'Mỗi tuần đặt tối đa ' + WMAX + ' buổi. Kể cả tập đủ ' + WMAX + ' buổi mỗi tuần, đến ' + d + ' gói của bạn vẫn sẽ hết hạn với ' + p.overMax + ' buổi dư.' };
  }
  if (k >= p.need) return { type: 'pace', pace: p, tone: 'info', icon: 'check',
    title: 'Tuần này ' + k + ' buổi, đúng nhịp.', mtitle: 'Tuần này ' + k + ' buổi, đúng nhịp',
    body: 'Còn ' + me.left + ' buổi đến ' + d + ', duy trì mỗi tuần tối thiểu ' + p.need + ' buổi để dùng hết gói.' };
  var t1 = 'Bạn cần đặt tối thiểu ' + p.need + ' buổi để tập đúng hạn';
  return { type: 'pace', pace: p, tone: 'info', title: t1 + '.', mtitle: t1,
    body: r > 0 ? paceIf(paceNum(r), d, p.over) : 'Còn ' + me.left + ' buổi đến ' + d + '. ' + paceWk(p) + ' tuần qua chưa có buổi nào.' };
}
/* "Nếu chỉ tập k buổi mỗi tuần, đến dd.mm gói của bạn sẽ hết hạn với x buổi dư." — thẻ nhịp gói và lời hỏi khi bấm Đặt dùng chung */
function paceIf(k, d, x) { return 'Nếu chỉ tập ' + k + ' buổi mỗi tuần, đến ' + d + ' gói của bạn sẽ hết hạn với ' + x + ' buổi dư.'; }
/* một hàng biểu đồ: phần tĩnh (thang, chấm, vạch, nhãn) nằm trong HTML; vòng + khoảng Acid đổi theo số buổi (paceSync) — HTML không đổi
   khi chọn thêm buổi nên thẻ không vẽ lại, chỉ hai lớp chạy (transform). Thang 0 → WMAX (bậc 2: tới "cần", vạch "Tối đa" ở WMAX). */
function paceChart(p, cls) {
  /* vị trí ngang ghi ở data-x (%) — trang chặn thuộc tính style trong HTML (CSP style-src 'self'): paceSync đặt bằng CSSOM */
  var M = Math.max(WMAX, p.need), r = Math.min(p.rate, M), P = function (v) { return (Math.min(v, M) / M * 100).toFixed(3); };
  var h = '<i class="pc-ax"></i>', i;
  for (i = 0; i <= M; i++) h += '<i class="pc-tk" data-x="' + P(i) + '"></i>';
  if (M > WMAX) h += '<i class="pc-mx" data-x="' + P(WMAX) + '"></i>';
  h += '<span class="pc-gw"><i class="pc-ac"></i></span><i class="pc-dt" data-x="' + P(r) + '"></i><span class="pc-rw"><i class="pc-rg"></i></span>' +
    '<i class="pc-nd" data-x="' + P(p.need) + '"></i><span class="pc-lt' + (p.need >= M ? ' e1' : '') + '" data-x="' + P(p.need) + '">Cần ' + p.need + '</span>';
  /* nhãn dưới: "N tuần qua" dưới chấm (sát 0 thì canh trái, bỏ nhãn 0) · 0 · đầu thang (WMAX) hoặc "Tối đa" (bậc 2) — nhãn quá gần nhau thì bỏ nhãn mốc */
  /* cửa sổ chi tiết: có chú giải giải nghĩa chấm / vòng / vạch → dưới thang chỉ ghi số 0 … M (không lặp chữ của chú giải) */
  if (cls === 'pc-s') {
    /* "cần" rất lớn (hạn sát, còn nhiều buổi): nhãn mỗi 2 / 5 nấc để không chồng nhau ở màn 320 · luôn có 0 và đầu thang */
    var stp = M <= 8 ? 1 : M <= 16 ? 2 : 5;
    for (i = 0; i <= M; i++) if (i === M || (i % stp === 0 && M - i >= stp)) h += '<span class="pc-lb" data-x="' + P(i) + '">' + i + '</span>';
  }
  else {
    var lo = r < .75, hiM = M > WMAX ? Math.abs(r - WMAX) >= 1.2 : r <= M - .75;
    h += '<span class="pc-lb' + (lo ? ' e0' : '') + '" data-x="' + (lo ? '0' : P(r)) + '">' + paceWk(p) + ' tuần qua</span>' +
      (lo ? '' : '<span class="pc-lb e0" data-x="0">0</span>') +
      (!hiM ? '' : M > WMAX ? '<span class="pc-lb" data-x="' + P(WMAX) + '">Tối đa</span>' : '<span class="pc-lb e1" data-x="100">' + M + '</span>');
  }
  return '<span class="pc' + (cls ? ' ' + cls : '') + '" role="img" data-m="' + M + '" data-r="' + r + '" data-n="' + p.need + '" data-k="' + paceWk(p) + '"><span class="pc-t">' + h + '</span></span>';
}
/* dải ô bản mini (thẻ mobile): bậc 1 = WMAX ô (ô sau "cần" chỉ hiện khi đã chọn tới) · bậc 2 = WMAX ô + một ô tách riêng cho phần vượt tối đa
   (luôn Acid). Trạng thái ô + số do paceSync đặt — HTML không đổi khi chọn thêm buổi nên thẻ không vẽ lại. */
function paceMini(p) {
  var h = '', N = WMAX + (p.need > WMAX ? 1 : 0), i;
  for (i = 0; i < N; i++) h += '<i' + (i === WMAX ? ' class="pm-cap"' : '') + '></i>';
  return '<span class="pm" data-n="' + p.need + '"><span class="pm-s" aria-hidden="true">' + h + '</span><span class="pm-l" aria-hidden="true"></span><span class="sr pm-sr"></span></span>';
}
/* chú giải dưới biểu đồ trong cửa sổ chi tiết (bậc 2 thêm vạch "Tối đa" ở WMAX) */
function paceLegend(p) {
  return '<p class="pc-lg"><span><i class="lg-dt"></i>' + paceWk(p) + ' tuần qua</span><span><i class="lg-rg"></i>Tuần này</span><span><i class="lg-nd"></i>Cần</span>' +
    (p.need > WMAX ? '<span><i class="lg-mx"></i>Tối đa</span>' : '') + '<span><i class="lg-ac"></i>Còn thiếu</span></p>';
}
/* vòng (số buổi tuần này) + khoảng Acid (từ vòng — chưa chọn thì từ chấm — tới vạch "cần"). Biểu đồ mới (thẻ vừa vẽ lại khi đổi câu)
   bắt đầu từ số buổi trước đó rồi chạy tới số mới — vòng chạm vạch thấy được cả khi câu đổi sang "đúng nhịp". */
function paceSync() {
  var els = $$('.pc'), mins = $$('.pm'); if (!els.length && !mins.length) { PACE.w = -1; return; }
  var w = paceCount(), from = PACE.w < 0 ? w : PACE.w;
  mins.forEach(function (e) {
    var n = +e.dataset.n, segs = $$('.pm-s i', e), cap = Math.min(n, WMAX);
    var set = function (x) {
      segs.forEach(function (g, i) { g.className = i === WMAX ? 'pm-cap' : i < x ? 'pm-on' : i < cap ? '' : 'pm-x'; });
    };
    if (!e._pm) { e._pm = 1; set(from); void e.offsetWidth; e.classList.add('live'); }
    set(w);
    /* bậc 2: mẫu số là WMAX (tối đa mỗi tuần, cùng câu "đặt đủ 4 buổi"); ô tách riêng vẫn cho thấy phần vượt tối đa */
    e.querySelector('.pm-l').textContent = w + ' / ' + cap + '\u00a0buổi';
    e.querySelector('.pm-sr').textContent = '. Tuần này ' + (S.view === 'book' ? 'đang chọn ' : 'đã đặt ') + w + ' buổi, ' + (n > WMAX ? 'tối đa ' : 'cần ') + cap + ' buổi.';
  });
  els.forEach(function (e) {
    var M = +e.dataset.m, r = +e.dataset.r, n = +e.dataset.n, rw = e.querySelector('.pc-rw'), gw = e.querySelector('.pc-gw'), ac = e.querySelector('.pc-ac');
    var set = function (x) {
      var a = x > 0 ? Math.min(x, M) : r;
      rw.style.transform = 'translateX(' + (Math.min(x, M) / M * 100).toFixed(3) + '%)'; rw.style.opacity = x > 0 ? '1' : '0';
      gw.style.transform = 'translateX(' + (a / M * 100).toFixed(3) + '%)'; ac.style.transform = 'scaleX(' + Math.max(0, (n - a) / M).toFixed(4) + ')';
    };
    if (!e._pc) { e._pc = 1; $$('[data-x]', e).forEach(function (x) { x.style.left = x.dataset.x + '%'; }); set(from); void e.offsetWidth; e.classList.add('live'); }
    set(w);
    e.setAttribute('aria-label', 'Nhịp ' + e.dataset.k + ' tuần qua ' + paceNum(r) + ' buổi mỗi tuần, cần ' + n + ' buổi, tuần này ' + (S.view === 'book' ? 'đang chọn ' : 'đã đặt ') + w + ' buổi.');
  });
  PACE.w = w;
}
/* dòng trên phiếu (bậc 1, mọi màn phiếu, cả ngay sau khi đặt xong): tuần này đã đặt ít hơn "cần" mà còn thêm được đủ → luồng Thêm buổi (không tính lượt đổi) */
function paceLineHTML() {
  var p = paceSt(); if (!p || p.overMax !== undefined) return '';
  var k = p.need - S.st.mine.sessions.length;
  if (k <= 0 || k > S.st.limits.add) return '';
  return '<button class="prl" type="button" data-a="goadd">' + pcIn('plus', 'prl-t', 'Thêm ' + k + ' buổi để đúng nhịp', '', '') + '</button>';
}
/* lời nhắc lần 2 (chủ studio 04/12 14:39: khách vẫn chọn ít hơn "cần" thì không có gì nhắc lại): bấm Đặt / Thêm khi tuần này còn dưới
   "cần" (bậc 2: dưới WMAX) mà còn chọn thêm được → hỏi trước khi gửi, nêu số buổi dư nếu giữ số buổi này mỗi tuần (máy chủ gửi left ·
   rest): "Chọn thêm N buổi" (chính) · "Vẫn đặt k buổi". Hỏi MỖI LẦN bấm Đặt khi còn thiếu (chủ studio 04/12 23:23: đóng cửa sổ rồi bấm
   Đặt lại mà gửi luôn là không hợp lý) — chỉ "Vẫn đặt k buổi" mới gửi. "Cần" (paceNeed) = ít nhất để không dư buổi nào → dưới "cần" thì
   giữ số buổi này luôn dư ≥ 1 (PACE_ASK).
   Desktop: ngăn kéo phải có màn che · mobile: cửa sổ chi tiết có biểu đồ. */
var PACE_ASK = 1;
LS.del('lt_pcq');   /* 1.10.1 nhớ "đã hỏi tuần này" trên máy — bỏ từ 1.10.2 */
function paceAsk() {
  var p = paceSt(); if (!p || !(p.rest > 0) || !(p.left > 0)) return null;
  var st = S.st, k = paceCount(), t2 = p.overMax !== undefined, tgt = t2 ? WMAX : p.need;
  if (k >= tgt) return null;
  var skip = {}; S.picks.forEach(function (x) { skip[x.date] = 1; }); if (S.addMode) st.mine.sessions.forEach(function (x) { skip[x.date] = 1; });
  var m = Math.min(tgt - k, maxPicks() - S.picks.length, freeDays(leadBook(), skip).length);
  if (m <= 0) return null;
  var x = Math.round(p.left - k * p.rest / 7); if (x < PACE_ASK) return null;
  var d = ddmm(st.me.exp), j = S.addMode ? S.picks.length : k;
  var title = t2 ? 'Bạn cần đặt đủ ' + WMAX + ' buổi để bớt buổi dư' : 'Bạn cần đặt tối thiểu ' + p.need + ' buổi để tập đúng hạn';
  return { type: 'paceq', pace: p, tone: 'warn', title: title + '.', mtitle: title,
           body: paceIf(k, d, x) + (t2 ? ' Tập đủ ' + WMAX + ' buổi mỗi tuần thì còn dư ' + p.overMax + ' buổi.' : ''),
           k: k, acts: [{ a: 'pcmore', label: 'Chọn thêm ' + m + ' buổi', main: true }, { a: 'pcgo', label: (S.addMode ? 'Vẫn thêm ' : 'Vẫn đặt ') + j + ' buổi' }] };
}
/* lời hỏi là một khoảnh khắc chốt → cửa sổ có màn che (bấm Đặt lần nữa không lọt qua khi chưa đọc): mobile = cửa sổ chi tiết,
   desktop = ngăn kéo phải (cùng chỗ Gói & luật / Tập đôi). Đóng mà không chọn → lời hỏi nằm lại trên sàn / thẻ, bảng giữ nguyên. */
/* lời hỏi nằm lại trên sàn / thẻ sau khi đóng — bỏ khi số buổi đổi (chọn / bỏ ô, bỏ buổi ở cột trái, bảng làm mới gỡ ô) hoặc khi
   "Chọn thêm": trả lại thông báo nó đã che (vd "… vừa có người đặt trước" kèm giờ gợi ý) */
function paceqDrop() {
  var n = S.notice; if (!n || n.type !== 'paceq') return;
  var p = n.prev; S.notice = p && !(p.type === 'gone' && !S.gone.length) ? p : null;
}
function openPaceq(n) {
  if (!desk()) { openSheet(n); return; }
  var d = $('#drawer'); LASTF = document.activeElement;
  d.innerHTML = '<div class="dr-h"><h2 id="drawerT">' + esc(n.title) + '</h2><button class="ib" type="button" data-a="closedrawer" aria-label="Đóng">' + ico('close') + '</button></div>' +
    '<div class="dr-sec"><p class="sh-b">' + esc(n.body) + '</p></div>' +
    '<div class="dr-sec sh-pc">' + paceChart(n.pace, 'pc-s') + paceLegend(n.pace) + '</div>' +
    '<div class="dr-sec"><div class="sh-two">' + n.acts.map(function (x) { return '<button class="btn btn-m ' + (x.main ? 'btn-chinh' : 'btn-phu') + '" type="button" data-a="' + esc(x.a) + '"><span>' + esc(x.label) + '</span></button>'; }).join('') + '</div></div>';
  d._pairs = false; d.classList.remove('rr'); d.classList.add('pq'); d.hidden = false; d.classList.remove('out'); void d.offsetWidth; d.classList.add('on'); scrimOn(true); appInert();
  paceSync();
  setTimeout(function () { var b = d.querySelector('[data-a="pcmore"]'); if (b) b.focus(); }, 40);
}
function noticeForErr(n) {
  /* chuẩn hoá thông báo ép (lỗi gửi …) thành {title, body, mtitle, tone, sugs} */
  if (n.type === 'net') return { tone: 'warn', title: 'Chưa gửi được. Mạng vừa ngắt.', body: 'Lịch bạn chọn vẫn còn trên máy này. Gửi lại không tạo lịch trùng · lần gửi ' + (n.tries || 1) + ' chưa được xác nhận.', mtitle: 'Chưa gửi được · mạng vừa ngắt.', resend: true };
  if (n.type === 'busy') return { tone: 'warn', title: 'Hệ thống đang bận.', body: 'Lịch bạn chọn vẫn còn trên máy này. Gửi lại sau vài giây, không tạo lịch trùng.', mtitle: 'Hệ thống đang bận · gửi lại sau vài giây.', resend: true };
  if (n.type === 'err') return { tone: 'warn', title: 'Máy chủ vừa gặp lỗi.', body: 'Lịch bạn chọn vẫn còn trên máy này. Thử gửi lại sau ít phút.', mtitle: 'Máy chủ vừa gặp lỗi · thử lại sau.', resend: true };
  return n;
}

/* ============================== 03 · ĐẶT LỊCH (03 · E04 · E06 · E07 · E08 · E10 · E11 · E12) ============================== */
VIEWS.book = function () {
  var st = S.st, me = st.me, add = S.addMode;
  PACE.w = -1;
  var sub = add ? (st.limits.add > 1 ? 'Bạn đã đặt ' + st.mine.sessions.length + ' buổi · có thể thêm ' + st.limits.add + ' buổi' : 'Bạn đã đặt ' + st.mine.sessions.length + ' buổi · có thể thêm buổi thứ ' + (st.mine.sessions.length + 1))
    : bookSub();
  var info = me.coach + ' · còn ' + me.left + ' buổi' + (me.exp ? ' · ' + yy(me.exp) : '');
  var page = pageEl('pg-book', '<div class="bk st">' +
    '<div class="side"><div class="side-top">' +
      helloHTML({ title: 'Chào ' + me.call, sub: sub, info: info, notYou: true }) +
      '<div class="m rs r1" id="mNote"></div>' +
      '<div class="grp d rs r1"><div class="grp-h"><span class="k">Đã chọn</span><span class="v">' + lnHTML('0 / 0', '') + '</span></div><div class="picks" id="pkList"></div></div>' +
      '<div class="grp d lg-d rs r2"><div class="grp-h"><span class="k">Cách đọc bảng</span></div>' + legendHTML(add ? 'add' : 'book') + '</div>' +
    '</div><div class="side-act d rs r3"><button class="btn btn-tat" type="button" id="cta" data-a="book" disabled><span class="wd"><span>Đặt lịch</span></span>' + ico('right') + '</button>' + rulesHTML() + '</div></div>' +
    '<div class="wkw rs r1">' + gridHTML() + '<div class="lg-m m">' + legendHTML(add ? 'add-m' : 'book-m') + '</div></div>' +
  '</div>');
  var mb = mbWeekHTML() + '<p class="sr" id="mbL"></p>' +
    '<button class="btn btn-m btn-tat" type="button" id="ctaM" data-a="book" disabled><span class="wd"><span>Đặt lịch</span></span>' + ico('right') + '</button><p class="mb-note" id="mbNote">' + lnHTML(MRULE) + '</p>';
  return { page: page, mbar: mb, mood: 'observe', step: add ? 1 : 2, flow: add ? 'add' : 'book', back: add,
           floorAfter: function () { updateBook(true); }, mbarAfter: function () { updateBook(true); }, after: function () { updateBook(true); } };
};
function expWeek(w, me, l) {
  var last = w.days[w.days.length - 1];
  return !!me.exp && me.exp >= w.days[0] && (me.exp < last || (me.exp === last && me.left > l.max));
}
function bookSub() {
  var st = S.st, w = st.week, me = st.me, l = st.limits;
  if (expWeek(w, me, l)) return 'Gói hết hạn ' + dFull(me.exp) + ' · đặt tối đa ' + l.max + ' buổi';
  if (w.phase === 'late') return 'Bạn chưa đặt lịch tuần này · đặt lịch muộn';
  return 'Chọn lịch bạn muốn đặt cho tuần tới';
}
/* bảng đặt lịch có ô xám (không chọn được, không phải ô X Đầy hay khung đã qua) ngoài các ngày coach nghỉ trọn ngày */
function lockCells() {
  var w = S.st && S.st.week; if (!w) return false;
  var od = offDays(), lead = leadBook();
  return w.days.some(function (d) {
    return od.indexOf(d) < 0 && gridRows().some(function (h) { var y = why(d, h, lead); return !!y && !isFull(y) && y !== 'qua'; });
  });
}
function legendHTML(kind) {
  var it = {
    trong: ['', '', 'Trống'], con1: ['', '1', 'Còn 1 chỗ'], day: ['k-day', '', 'Đầy'], chon: ['k-chon', '', 'Đã chọn'],
    khong: ['k-khoa', '', 'Không chọn được'], them: ['k-chon', '', 'Buổi thêm'], dat: ['k-dat', '', 'Đã đặt'], kbuoi: ['k-khoa', '', 'Đã có buổi'],
    toi: ['', '', 'Chuyển tới được'], kchuyen: ['k-khoa', '', 'Không chuyển được'], tap: ['k-tap', '', 'Đã tập'], dangdoi: ['k-doi', '', 'Buổi đang đổi'], moi: ['k-chon', '', 'Buổi mới'], cuaban: ['k-dat', '', 'Buổi của bạn'],
    kthe: ['k-khoa', '', 'Không thể đổi'],
    mtrong: ['', '', 'Trống'], mchon: ['k-chon', '', 'Đã chọn'], mcon1: ['', '1', 'Còn 1'], mday: ['k-day', '', 'Đầy'], mkhong: ['k-khoa', '', 'Không được'],
    mdoi: ['k-doi', '', 'Đang đổi'], mmoi: ['k-chon', '', 'Mới'], mcua: ['k-dat', '', 'Của bạn'], mtap: ['k-tap', '', 'Đã tập'], mthem: ['k-chon', '', 'Thêm'], mdat: ['k-dat', '', 'Đã đặt'],
    ghep: ['k-ghep', '', 'Ghép nhóm'], mghep: ['k-ghep', '', 'Ghép']
  };
  var duo = !!duoSt();
  /* ô gạch X = Đầy (phòng đầy hay coach bận, không nói lý do) · ô xám = không chọn được: bảng có ô xám nào (ngày nghỉ, gói chưa bắt
     đầu / hết hạn, dưới 12 giờ, coach nghỉ một phần ngày — khối "COACH NGHỈ" trọn ngày tự ghi chữ) thì luôn có mục xám (chủ studio 19/10).
     Gói 1:2: thêm ô "Ghép" (bạn cùng coach đang chờ) */
  var lock = lockCells();
  var sets = {
    book: (duo ? ['trong', 'chon', 'ghep', 'con1', 'day'] : ['trong', 'chon', 'con1', 'day']).concat(lock ? ['khong'] : []),
    'book-m': (duo ? ['mtrong', 'mchon', 'mghep', 'mday'] : ['mtrong', 'mchon', 'mcon1', 'mday']).concat(lock ? ['mkhong'] : []),
    add: duo ? ['trong', 'them', 'ghep', 'dat', 'day', 'kbuoi'] : ['trong', 'them', 'con1', 'dat', 'day', 'kbuoi'],
    'add-m': duo ? ['mtrong', 'mthem', 'mghep', 'mdat', 'mday', 'mkhong'] : ['mtrong', 'mthem', 'mcon1', 'mdat', 'mday', 'mkhong'],
    chg: duo ? ['toi', 'ghep', 'dangdoi', 'kchuyen', 'day', 'moi', 'cuaban'] : ['toi', 'dangdoi', 'kchuyen', 'day', 'moi', 'tap', 'cuaban'],
    'chg-m': duo ? ['mdoi', 'mmoi', 'mghep', 'mcua', 'mkhong', 'mday'] : ['mdoi', 'mmoi', 'mcua', 'mkhong', 'mday', 'mtap'],
    nochg: ['kthe', 'cuaban', 'tap'],
    'nochg-m': ['mcua', 'mkhong', 'mtap']
  };
  var list = sets[kind] || sets.book, cls = /-m$/.test(kind) ? '' : 'lg';
  return (cls ? '<div class="lg">' : '') + list.map(function (k) {
    var x = it[k]; return '<span class="lgi"><i class="sw ' + x[0] + '">' + (k === 'tap' || k === 'mtap' ? '<svg viewBox="0 0 10 10"><path d="M1.5 5.2L4 7.6L8.6 2.6"/></svg>'
      : k === 'ghep' || k === 'mghep' ? '<svg viewBox="0 0 24 24">' + IC.pair + '</svg>' : k === 'day' || k === 'mday' ? XCELL : esc(x[1])) + '</i>' + esc(x[2]) + '</span>';
  }).join('') + (cls ? '</div>' : '');
}
/* thanh đáy mobile · TUẦN CỦA BẠN: 7 ô thẳng hàng 7 cột ngày của bảng giờ ngay phía trên (cột giờ 22 px · khe 3 px như .wk), cùng ngôn ngữ ô
   với bảng: ngày chưa có buổi in thứ (T2…), buổi đang chọn = ô Mực có giờ, buổi đã đặt = viền Mực, buổi đang đổi = viền đứt, đã tập = Giấy 2.
   Mỗi ngày tối đa 1 buổi (luật) → một ô một ngày, 4 buổi (bố cục chứa được 5) hay 7 ngày vẫn vừa một dòng ở mọi cỡ máy. Cột giờ: đếm đã chọn / tối đa */
function mbWeekHTML() {
  var w = S.st.week, h = '<div class="mb-wk" id="mbW" aria-hidden="true"><span class="g"></span>';
  w.days.forEach(function (d) { h += '<span class="dc" data-d="' + esc(d) + '">' + DOW[dowOf(d)] + '</span>'; });
  return h + (w.days.length < 7 ? '<span class="dc cn">CN</span>' : '') + '</div>';
}
function mbWeek(map, count, say, first) {
  var wk = $('#mbW'); if (!wk) return;
  var w = S.st.week, me = S.st.me, today = isoOf(now()), g = wk.querySelector('.g'), od = offDays();
  if (g.textContent !== count) g.textContent = count;
  $$('.dc[data-d]', wk).forEach(function (c) {
    var d = c.getAttribute('data-d'), s = map[d], off = d < today || (w.closed && w.closed[d] !== undefined) || (me.exp && d > me.exp) || (me.start && d < me.start);
    /* ngày coach nghỉ trọn ngày: ô Giấy 2 như khối "COACH NGHỈ" của bảng */
    var cls = 'dc' + (s ? ' t ' + s.k : od.indexOf(d) >= 0 ? ' cn' : off ? ' off' : ''), tx = s ? s.t : DOW[dowOf(d)];
    if (c.className.replace(' pop', '') === cls && c.textContent === tx) return;
    c.className = cls; c.textContent = tx;
    if (!first && !rm()) { void c.offsetWidth; c.classList.add('pop'); clearTimeout(c._pt); c._pt = setTimeout(function () { c.classList.remove('pop'); }, 260); }
  });
  var l = $('#mbL'); if (l && l.textContent !== say) l.textContent = say;
}
function updateBook(first) {
  if (S.view !== 'book' || !S.st) return;
  var st = S.st, add = S.addMode, max = maxPicks(), min = minPicks(), n = S.picks.length;
  paintGrid(add ? 'add' : 'book');
  /* thẻ cột trái */
  var cards = [];
  if (add) st.mine.sessions.forEach(function (s) { cards.push({ key: 'b' + s.date, kind: 'booked', l: 'Đã đặt · ' + dFull(s.date), t: hm(s.h) }); });
  S.picks.forEach(function (p) { var jn = coachAt(p.date, p.h) === 'join' ? waitName(p.date, p.h) : ''; cards.push({ key: 'p' + p.date, kind: 'sel', date: p.date, h: p.h, l: add ? 'Thêm · ' + dFull(p.date) : DOWF[dowOf(p.date)] + ' · ' + ddmm(p.date), t: hm(p.h), w: jn }); });
  S.gone.forEach(function (g) { if (!S.picks.some(function (p) { return p.date === g.date; })) cards.push({ key: 'g' + g.date, kind: 'add', need: true, l: 'Chọn lại · ' + dFull(g.date), t: hm(g.h) + ' vừa hết' }); });
  if (n < max && !S.gone.length) {
    var idx = (add ? st.mine.sessions.length : 0) + n + 1, pp = paceSt();
    /* nhịp gói: buổi tuỳ chọn còn nằm trong "cần" (bậc 2: trong WMAX buổi) thì nói lý do, không nói "tuỳ chọn" */
    var opt = pp && idx <= Math.min(pp.need, WMAX) ? (pp.overMax !== undefined ? 'Để bớt dư' : 'Để đúng nhịp') : 'Tuỳ chọn';
    cards.push({ key: 'add', kind: 'add', need: n < min, l: n < min ? 'Chọn buổi ' + idx : opt, t: n < min ? (desk() ? 'Chọn một ô trống trên bảng' : 'Chạm một ô trống') : 'Thêm buổi ' + idx });
  }
  cards.sort(function (a, b) { var da = a.date || (a.key.charAt(0) === 'g' ? a.key.slice(1) : a.key.charAt(0) === 'b' ? a.key.slice(1) : 'z'), db = b.date || (b.key.charAt(0) === 'g' ? b.key.slice(1) : b.key.charAt(0) === 'b' ? b.key.slice(1) : 'z'); return da < db ? -1 : da > db ? 1 : 0; });
  flipList($('#pkList'), cards);
  /* đếm + tóm tắt */
  var shown = add ? st.mine.sessions.length + n : n, of = add ? st.mine.sessions.length + max : max;
  var lnN = S.page.querySelector('.grp-h .v .ln'); line(lnN, shown + ' / ' + of, first ? 0 : 1, first);
  var wk = {};
  if (add) st.mine.sessions.forEach(function (s) { wk[s.date] = { k: s.st === 'on' ? 'mine' : 'done', t: hm(s.h) }; });
  S.picks.forEach(function (p) { wk[p.date] = { k: 'sel', t: hm(p.h) }; });
  mbWeek(wk, shown + '/' + of, 'Đã chọn ' + shown + ' / ' + of + (n ? ': ' + S.picks.slice().sort(byDate).map(function (p) { return DOWF[dowOf(p.date)] + ' ' + hm(p.h); }).join(', ') : ''), first);
  /* nút chốt */
  var note = noticeForErr(bookNotice() || {});
  /* "Gửi lại" chỉ khi lựa chọn trên màn đúng y lệnh đã gửi (sửa lựa chọn → là lệnh mới) */
  var resend = !!(S.notice && note.resend && S.pending && S.pending.action === 'lt_book' && samePicks(S.pending.body.picks, S.picks.slice().sort(byDate)));
  var ok = resend || (n >= min && n <= max && n > 0);
  var label = resend ? 'Gửi lại' : add ? (n ? 'Thêm ' + n + ' buổi' : 'Thêm buổi') : n >= min && n > 0 ? 'Đặt lịch ' + n + ' buổi' : n === 0 ? 'Chọn ' + (min === max ? min : min + '–' + max) + ' buổi' : 'Chọn thêm ' + (min - n) + ' buổi';
  ctaSet(['#cta', '#ctaM'], label, ok, S.sending);
  /* thông báo: sàn desktop + dòng mobile */
  floorBook(note && note.title ? note : null);
  setWarn(note && note.title && note.tone === 'warn');
  var mn = $('#mNote'); if (mn) { var mh = note && note.title ? mNoteHTML(note) : ''; if (mn._h !== mh) { mn._h = mh; mn.innerHTML = mh; S.page.classList.toggle('has-note', !!mh); if (mh && !first) { presence(mn.firstElementChild, true, { force: true }); if (!desk()) announce(note.mtitle || note.title); } } }
  var mbn = $('#mbNote .ln'); if (mbn) line(mbn, resend ? 'Gửi lại không tạo lịch trùng · lần ' + (S.notice.tries || 1) + ' chưa xác nhận' : MRULE, 1, first);
  paceSync();
  headerFor();
}
/* đọc to một thông báo (mobile: dòng thông báo là nút, không tự đọc) */
function announce(msg) { var l = $('#live'); if (!l) return; l.textContent = ''; setTimeout(function () { l.textContent = msg; }, 30); }
function floorBook(n) {
  var st = S.st, me = st.me;
  var html = n ? (n.type === 'inv' ? FLB : '') + '<div class="fl">' + noticeHTML(n) + '</div>' + infoBtn()
    : '<div class="fl">' + specHTML(me.coach, 'Coach của bạn') + '<i class="spec-sep"></i>' + specHTML('Còn ' + me.left + ' buổi', 'Gói ' + (me.pkg ? me.pkg + ' · ' : '') + me.kind) +
      (me.exp ? '<i class="spec-sep"></i>' + specHTML(yy(me.exp), 'Ngày hết hạn') : '') + '</div>' + infoBtn();
  setFloor(html, paceSync);
}
function ctaSet(sels, label, ok, sending) {
  sels.forEach(function (s) {
    var b = $(s); if (!b) return;
    var wd = b.querySelector('.wd'), txt = sending ? 'Đang gửi…' : label;
    b.disabled = !ok || !!sending;
    b.classList.toggle('btn-chinh', ok); b.classList.toggle('btn-tat', !ok);
    b.classList.toggle('sending', !!sending);
    /* so với chữ ĐÍCH (wd._t), không so chữ đang hiện: lúc mờ chéo 110 ms chưa xong, chữ đang hiện vẫn là chữ cũ */
    if (wd && wd._t === undefined) wd._t = wd.textContent;
    if (wd && wd._t !== txt) {
      wd._t = txt;
      fadeSwap(wd, function () { wd.innerHTML = '<span>' + esc(wd._t) + '</span>'; }, 'cta' + s);
    }
  });
}
function onBookCell(b) {
  if (b.getAttribute('aria-disabled') === 'true') { bobGlance(b); return; }
  if (S.sending) return;
  var d = b.dataset.d, h = +b.dataset.h, i = -1;
  S.picks.forEach(function (p, k) { if (p.date === d) i = k; });
  if (i >= 0 && S.picks[i].h === h) S.picks.splice(i, 1);
  else if (i >= 0) S.picks[i] = { date: d, h: h };
  else {
    if (S.picks.length >= maxPicks()) {
      var mx = maxPicks();
      toast(S.addMode ? 'Tuần này thêm được tối đa ' + mx + ' buổi.' : 'Tối đa ' + mx + ' buổi tuần này. Bỏ một buổi để chọn ngày khác.');
      shake(S.page.querySelector('.grp-h .v')); return;
    }
    S.picks.push({ date: d, h: h });
  }
  S.picks.sort(byDate);
  S.gone = S.gone.filter(function (g) { return g.date !== d; });
  paceqDrop();
  if (S.notice && S.notice.type === 'gone' && !S.gone.length) S.notice = null;
  /* sửa lựa chọn sau một lần gửi chưa rõ kết quả: bỏ thông báo "Gửi lại" nhưng GIỮ lệnh cũ — lệnh mới sẽ mang nó theo (prev)
     để nhận ra nếu chính nó đã vào sổ; máy chủ kiểm bản phiếu nên hai lệnh không thể cùng ghi */
  if (S.notice && (S.notice.type === 'net' || S.notice.type === 'busy' || S.notice.type === 'err')) S.notice = null;
  if (S.sheetN && S.sheetN.type === 'gone') closeSheet();
  updateBook();
  bobGlance(b);
}
function submitBook(sure) {
  if (S.sending || !S.st) return;
  var picks = S.picks.slice().sort(byDate).map(function (p) { return { date: p.date, h: p.h }; });
  var p = S.pending, resend = !!(p && p.action === 'lt_book' && samePicks(p.body.picks, picks));
  if (!resend && (picks.length < minPicks() || picks.length > maxPicks())) { shake($('#cta')); shake($('#ctaM')); return; }
  /* nhịp gói: tuần này còn dưới "cần" → hỏi trước khi gửi, mỗi lần bấm (paceAsk); chỉ "Vẫn đặt k buổi" (sure) mới gửi */
  if (!resend && !sure) {
    var q = paceAsk();
    if (q) {
      var pv = S.notice && S.notice.type === 'paceq' ? S.notice.prev : S.notice;
      q.prev = pv && !noticeForErr(pv).resend ? pv : null;
      S.notice = q; updateBook(); openPaceq(q); return;
    }
  }
  if (S.notice && S.notice.type === 'paceq') S.notice = null;
  if (!resend) S.pending = newPending('lt_book', { picks: picks }, p);
  savePend();
  sendPending('book');
}
function samePicks(a, b) { if (!a || a.length !== b.length) return false; return a.every(function (x, i) { return x.date === b[i].date && +x.h === b[i].h; }); }
function sendPending(kind) {
  var p = S.pending; if (!p || S.sending) return;      /* chạm đúp "Gửi lại" → chỉ một lượt */
  S.sending = true; p.tries = (p.tries || 0) + 1; savePend();
  bumpGen();                                           /* lt_boot đang bay từ trước lệnh ghi này đều đã cũ */
  var g = S.gen;
  document.body.classList.add('is-sending');
  if (kind === 'chg') updateChange(); else updateBook();
  /* mã phiên lấy lúc gửi (lt_pend không lưu mã phiên) */
  call(p.action, Object.assign({}, p.body, { tok: TOK.get() }), T_WRITE).then(function (r) {
    if (g !== S.gen) return;                           /* khách đã đăng xuất trong lúc gửi → không mở phiếu ra, không đụng state mới */
    S.sending = false; unSending(); S.net = false;
    onWrite(r, kind, p);
  }, function () {
    if (g !== S.gen) return;
    S.sending = false; unSending(); S.net = true;
    S.notice = { type: 'net', tone: 'warn', tries: p.tries };
    tempMood('doubt', 3);
    if (kind === 'chg') updateChange(); else updateBook();
    /* có thể máy chủ đã ghi xong mà phản hồi rơi giữa đường: hỏi lại lịch sau vài giây, thấy đã vào sổ thì tự ra phiếu */
    setTimeout(function () { if (S.pending === p && !S.sending) refresh(true); }, 4000);
  });
}
function unSending() { document.body.classList.remove('is-sending'); }
window.addEventListener('online', function () { if (!S.sending && (S.net || S.pending)) refresh(true); });
function onWrite(r, kind, p) {
  if (r && r.ok) {
    bumpGen();
    S.pending = null; savePend();
    var prevChanges = S.st ? S.st.mine.changes : -1;
    S.st = cleanSt(r); saveSt(); S.notice = null; S.gone = []; S.sug = null;
    var variant = kind === 'chg' ? 'changed' : (S.addMode || (p && S.st.mine.sessions.length > p.body.picks.length)) ? 'added' : 'booked';
    /* gói 1:2 dời vào cặp (Ghép): lượt đổi không tăng, buổi mới đã có bạn tập */
    if (kind === 'chg' && p && S.st.mine.changes === prevChanges && pairName(p.body.to.date, +p.body.to.h)) variant = 'paired';
    if (kind === 'chg' && p) S.moved = { from: p.body.from, to: p.body.to };
    S.picks = []; S.addMode = false; S.chg = { from: null, to: null };
    if (history.replaceState) history.replaceState({ v: 'ticket' }, '');
    go('ticket', 'fwd', { variant: variant });
    keFetch();                                                     /* số buổi vừa đổi → hỏi lại câu chuyện */
    return;
  }
  var e = r && r.error;
  if (e === 'het_phien' || e === 'het_goi') { S.pending = null; savePend(); signedOut(e); return; }
  if (!r || e === 'he_thong_ban' || e === 'loi_he_thong' || e === 'thieu_may' || e === 'unknown_action') {
    S.notice = { type: e === 'he_thong_ban' ? 'busy' : 'err', tone: 'warn', tries: p ? p.tries : 1 };
    tempMood('doubt', 3);
    if (kind === 'chg') updateChange(); else updateBook();
    return;
  }
  /* máy chủ đã trả lời dứt khoát: lệnh này chưa ghi gì → bỏ yêu cầu chờ */
  S.pending = null; savePend();
  if (r.week) { bumpGen(); S.st = cleanSt(r); saveSt(); }
  if (e === 'ban_cu') {
    /* phiếu trên sổ đã lên bản khác kể từ lúc khách xem: thường là chính lệnh trước (mất phản hồi) đã vào sổ */
    var lp = p && p.prev && r.week && pendLanded(p.prev, S.st) ? p.prev : null;
    if (lp) { landPending(lp); return; }
    S.picks = []; S.gone = []; S.notice = null;
    toast('Lịch của bạn vừa được cập nhật. Xem lại phiếu rồi chọn tiếp.');
    routeAuthed('fwd'); return;
  }
  if (e === 'tuan_doi') { S.picks = []; S.gone = []; S.notice = null; toast('Tuần đặt lịch vừa chuyển sang tuần ' + S.st.week.no + '. Chọn lại lịch.'); routeAuthed('fwd'); return; }
  if (S.st.mode === 'ticket' && kind !== 'chg' && !S.addMode) { toast('Bạn đã có lịch tuần này.'); routeAuthed('fwd'); return; }
  if (kind === 'chg') { chgError(r); return; }
  if (e === 'het_cho') { onFull(r.full || []); return; }
  var msg = whyText(r.why, r.date, r.h);
  if (r.date) S.picks = S.picks.filter(function (x) { return !(x.date === r.date && x.h === +r.h); });
  /* bỏ mọi lựa chọn không còn hợp lệ — kể cả ngày đã có buổi khi đang thêm buổi (không thì cùng lỗi lặp lại) */
  S.picks = S.picks.filter(function (x) { var w = why(x.date, x.h, leadBook()); return (!w || isFull(w)) && !(S.addMode && sessOn(x.date)); });
  S.notice = { tone: 'warn', title: msg.title, body: msg.body };
  tempMood('doubt', 3);
  repaintBook();
}
function whyText(w, d, h) {
  var at = d ? dFull(d) + (h != null ? ' ' + hm(+h) : '') : 'Khung này';
  var M = {
    so_buoi: ['Số buổi chưa hợp lệ.', 'Tuần này đặt ' + (S.st ? S.st.limits.min + '–' + S.st.limits.max : WMIN + '–' + WMAX) + ' buổi.'],
    qua_so_buoi: ['Vượt số buổi đặt được.', 'Bớt một buổi rồi gửi lại.'],
    it_hon_toi_thieu: ['Chưa đủ số buổi tối thiểu.', 'Chọn thêm buổi rồi gửi lại.'],
    mot_ngay_mot_buoi: ['Mỗi ngày tối đa 1 buổi.', 'Chọn ngày khác cho buổi còn lại.'],
    qua: [at + ' đã qua.', 'Chọn khung khác trên bảng.'],
    duoi_12h: [at + ' chỉ còn dưới 12 giờ.', 'Đặt lịch phải trước buổi tập ít nhất 12 giờ.'],
    dong_dat: ['Lịch tuần này đã đóng.', 'Lịch tuần sau mở lúc 06:00 Chủ Nhật.'],
    nghi: [at + ' phòng nghỉ.', 'Chọn ngày khác trong tuần.'],
    het_han: ['Gói không dùng được ngày ' + (d ? ddmm(d) : 'đó') + '.', 'Gói của bạn hết hạn trước ngày này.'],
    chua_bat_dau: ['Gói chưa bắt đầu vào ngày ' + (d ? ddmm(d) : 'đó') + '.', 'Chọn ngày từ khi gói bắt đầu.'],
    gio_ghep: ['Gói 1:2 đặt ở khung ghép.', 'Chọn ' + (hoursTxt() || '09:00, 11:00, 15:00, 17:00 hoặc 19:00') + '.'],
    thap_diem: ['Gói ban ngày đặt trong ' + (offRange() || '06:00–17:00') + '.', 'Chọn ' + (hoursTxt() || '06:00, 07:00, 08:00, 09:00, 10:00, 11:00, 12:00, 13:00, 14:00, 15:00 hoặc 16:00') + '.'],
    coach_nghi: [at + ' coach nghỉ.', 'Chọn một ô trống khác trên bảng.']
  };
  var x = M[w] || ['Lịch chọn chưa hợp lệ.', 'Bảng vừa được cập nhật. Chọn lại rồi gửi.'];
  return { title: x[0], body: x[1] };
}
/* E04 · vừa hết chỗ: đánh dấu ô, gỡ khỏi lựa chọn, gợi ý 3 giờ gần nhất của ngày đó */
function onFull(full) {
  full.forEach(function (f) { f.h = +f.h; });
  S.gone = full.slice();
  S.picks = S.picks.filter(function (p) { return !full.some(function (f) { return f.date === p.date && f.h === p.h; }); });
  var f0 = full[0], sugs = [];
  if (f0) {
    var cand = SLOTS.filter(function (h) { return h !== f0.h && !why(f0.date, h, leadBook()); });
    /* gần giờ đã chọn nhất; cách đều thì ưu tiên giờ muộn hơn (đến muộn hơn dự định dễ hơn đến sớm hơn) */
    cand.sort(function (a, b) { return Math.abs(a - f0.h) - Math.abs(b - f0.h) || b - a; });
    sugs = cand.slice(0, 3).sort(function (a, b) { return a - b; }).map(function (h) { return { date: f0.date, h: h }; });
  }
  var rest = S.picks.length, names = full.map(function (f) { return dFull(f.date).split(' ').slice(0, 2).join(' ') + ' ' + hm(f.h); });
  var restTxt = rest ? (rest === 1 ? 'Buổi còn lại vẫn' : numWord(rest) + ' buổi còn lại vẫn') + ' nằm trong lựa chọn của bạn.' : '';
  var dayName = f0 ? DOWF[dowOf(f0.date)] : '';
  S.notice = { type: 'gone', tone: 'warn', title: names.join(' và ') + ' vừa có người đặt trước.',
               body: (restTxt ? restTxt + ' ' : '') + (sugs.length ? 'Chọn giờ khác cho ' + dayName + ':' : 'Chọn khung khác trên bảng.'),
               mtitle: full.map(function (f) { return dShort(f.date).split(' ')[0] + ' ' + hm(f.h); }).join(', ') + ' vừa có người đặt trước.', sugs: sugs,
               sheet: { title: names[0] + ' vừa hết chỗ.', body: 'Có người xác nhận trước bạn vài giây.' + (rest ? ' ' + S.picks.map(function (p) { return dShort(p.date).split(' ')[0] + ' ' + hm(p.h); }).join(' và ') + ' vẫn nằm trong lựa chọn của bạn.' : ''),
                        label: f0 ? 'Chọn giờ khác cho ' + dFull(f0.date) : '', later: 'Để sau, chọn trên bảng' } };
  tempMood('doubt', 3.5);
  repaintBook();
  $$('#wkb .c.gone').forEach(function (c) { if (!rm()) { c.classList.add('flash'); setTimeout(function () { c.classList.remove('flash'); }, 950); } });
  if (!desk()) openSheet(noticeForErr(S.notice));
}
function pickSug(d, h) {
  if (S.picks.length >= maxPicks()) return;
  S.picks = S.picks.filter(function (p) { return p.date !== d; });
  S.picks.push({ date: d, h: +h }); S.picks.sort(byDate);
  S.gone = S.gone.filter(function (g) { return g.date !== d; });
  if (!S.gone.length) S.notice = null;
  closeSheet();
  updateBook();
  var b = $('#wkb .c[data-d="' + d + '"][data-h="' + h + '"]'); if (b) bobGlance(b);
}

/* ============================== 05A · ĐỔI LỊCH · E09 HẾT LƯỢT ============================== */
VIEWS.change = function () {
  var st = S.st, me = st.me, cm = chgMode(), no = cm === 'none', po = cm === 'pair';
  if (!S.chg.from && !no) {
    /* chỉ một buổi dời được (tới khung đã chọn sẵn, nếu có — vd nhận lời mời tập đôi) → chọn sẵn buổi đó */
    var c = (po ? pairFroms() : changeable()).filter(function (f) { return !S.chg.to || toOk(f, S.chg.to); });
    if (c.length === 1) S.chg.from = { date: c[0].date, h: c[0].h };
  }
  var sub = no ? 'Tuần này đã dùng ' + st.mine.changes + ' / 2 lần đổi' : po ? 'Hết lượt đổi · bạn vẫn có thể dời sang nhóm khác'
    : st.week.phase === 'open' ? 'Chọn lịch bạn muốn đổi cho tuần tới' : 'Chọn lịch bạn muốn đổi cho tuần này';
  var subM = no || po ? sub : 'Chạm buổi cần đổi, rồi chạm buổi mới';
  var page = pageEl('pg-chg', '<div class="bk st">' +
    '<div class="side"><div class="side-top">' +
      helloHTML({ title: 'Chào ' + me.call, sub: desk() ? sub : subM, info: me.coach + ' · còn ' + me.left + ' buổi · còn ' + st.mine.changesLeft + ' lần đổi', notYou: true }) +
      '<div class="m rs r1" id="mNote"></div>' +
      '<div class="grp d rs r1"><div class="grp-h"><span class="k">' + (po ? 'Dời sang nhóm khác' : 'Đổi buổi') + '</span></div><p class="grp-d" id="chgD"></p><div class="picks" id="pkList"></div></div>' +
      '<div class="grp d lg-d rs r2"><div class="grp-h"><span class="k">Cách đọc bảng</span></div>' + legendHTML(no ? 'nochg' : 'chg') + '</div>' +
    '</div><div class="side-act d rs r3">' + (no ? '' : '<button class="btn btn-tat" type="button" id="cta" data-a="chgo" disabled><span class="wd"><span>Xác nhận đổi</span></span>' + ico('right') + '</button>') + rulesHTML() + '</div></div>' +
    '<div class="wkw rs r1">' + gridHTML() + '<div class="lg-m m">' + legendHTML(no ? 'nochg-m' : 'chg-m') + '</div></div>' +
  '</div>');
  var mb = mbWeekHTML() + '<p class="sr" id="mbL"></p>' +
    (no ? '' : '<button class="btn btn-m btn-tat" type="button" id="ctaM" data-a="chgo" disabled><span class="wd"><span>Xác nhận đổi</span></span>' + ico('right') + '</button><p class="mb-note" id="mbNote">' + lnHTML(MRULE) + '</p>');
  return { page: page, mbar: mb, mood: no ? 'doubt' : 'observe', step: 1, flow: 'chg', back: true,
           floorAfter: function () { updateChange(true); }, mbarAfter: function () { updateChange(true); }, after: function () { updateChange(true); } };
};
/* buổi f dời được tới khung t không: khung còn chỗ ≥ 12 giờ, ngày đó chưa có buổi khác; trong cùng ngày chỉ khi vào cặp (Ghép);
   hết lượt đổi (gói 1:2) thì chỉ vào cặp */
function toOk(f, t) {
  if (!f || !t || sameSlot(f, t) || why(t.date, t.h, LEAD)) return false;
  var pm = pairMove(f, t);
  if (t.date !== f.date && sessOn(t.date)) return false;
  return S.st.mine.changesLeft > 0 || pm;
}
function changeable() { return upcoming().filter(function (s) { return slotMs(s.date, s.h) - now() >= LEAD; }); }
function trailOf(s) {
  var mv = (S.st.mine.moves || []), chain = [{ date: s.date, h: s.h }], guard = 0, cur = { date: s.date, h: s.h };
  for (var i = mv.length - 1; i >= 0 && guard < 6; i--) {
    var m = mv[i];
    if (m.to.date === cur.date && +m.to.h === cur.h) { chain.unshift({ date: m.from.date, h: +m.from.h }); cur = { date: m.from.date, h: +m.from.h }; guard++; }
  }
  return chain.length > 1 ? chain.map(function (x) { return dShort(x.date).split(' ')[0] + ' ' + hm(x.h); }).join(' → ') : '';
}
function updateChange(first) {
  if (S.view !== 'change' || !S.st) return;
  var st = S.st, cm = chgMode(), no = cm === 'none', po = cm === 'pair', from = S.chg.from, to = S.chg.to, can = po ? pairFroms() : changeable();
  if (from && !can.some(function (c) { return sameSlot(c, from); })) { S.chg.from = from = null; if (!S.chg.keep) S.chg.to = to = null; }
  /* khung "sang" chọn trước (lời mời tập đôi) được giữ khi chưa chọn buổi "từ" */
  if (to && (from ? !toOk(from, to) : (!S.chg.keep || why(to.date, to.h, LEAD)))) { S.chg.to = to = null; S.chg.keep = false; }
  paintGrid('chg');
  var pm = pairMove(from, to), toName = to ? waitName(to.date, to.h) : '';
  var d = $('#chgD');
  var cards = [];
  if (no || !can.length) {
    if (d) d.textContent = 'Không còn buổi nào đổi được tuần này.';
    upcoming().forEach(function (s) { cards.push({ key: 'k' + s.date, kind: 'booked', l: 'Giữ nguyên · ' + dFull(s.date), t: hm(s.h) }); });
  } else {
    if (d) d.textContent = po ? (desk() ? 'Chọn buổi đang chờ ghép, rồi chọn buổi khác cũng đang được chờ ghép.' : 'Chạm buổi đang chờ ghép, rồi chạm buổi khác cũng đang được chờ ghép.') : desk() ? 'Chọn buổi cần đổi, rồi chọn buổi mới.' : 'Chạm buổi cần đổi, rồi chạm buổi mới.';
    if (from) cards.push({ key: 'f', kind: 'moving', l: 'Từ · ' + dFull(from.date), t: hm(from.h), w: pairName(from.date, from.h) });
    else cards.push({ key: 'f0', kind: 'add', need: true, l: 'Từ', t: to ? 'Chọn buổi sẽ đổi sang ' + hm(to.h) : 'Chọn buổi cần đổi trên bảng' });
    cards.push({ key: 'arr', kind: 'arrow' });
    if (to) cards.push({ key: 't', kind: 'to', l: 'Sang · ' + dFull(to.date), t: hm(to.h), w: toName && coachAt(to.date, to.h) === 'join' ? toName : '' });
    else cards.push({ key: 't0', kind: 'add', need: !!from, l: 'Sang', t: from ? (po ? 'Chọn buổi đang chờ ghép trên bảng' : 'Chọn buổi mới trên bảng') : 'Chọn sau khi có buổi cần đổi' });
  }
  renderChgCards(cards, no || !can.length);
  /* "Gửi lại" chỉ khi buổi từ / sang trên màn đúng y lệnh đã gửi */
  var resend = !!(S.notice && noticeForErr(S.notice).resend && S.pending && S.pending.action === 'lt_change' && sameSlot(S.pending.body.from, from) && sameSlot(S.pending.body.to, to));
  var ok = !!(from && to) || resend;
  ctaSet(['#cta', '#ctaM'], resend ? 'Gửi lại' : pm ? 'Dời vào nhóm' : 'Xác nhận đổi', ok, S.sending);
  /* thanh đáy mobile: dải tuần (buổi của bạn viền Mực · buổi đang đổi viền đứt · ô mới Mực). Hết lượt / không còn buổi đổi được:
     thêm dòng chú thích vết đổi (T4 18:00 → T5 19:00 → T7 18:00) — lúc đó không có nút chốt, thanh còn chỗ */
  var wk = {}, locked = no || !can.length;
  st.mine.sessions.forEach(function (s) { wk[s.date] = { k: s.st === 'on' ? 'mine' : 'done', t: hm(s.h) }; });
  if (from) wk[from.date] = { k: 'moving', t: hm(from.h) };
  if (to) wk[to.date] = { k: 'sel', t: hm(to.h) };
  var tr = locked ? upcoming().map(trailOf).filter(Boolean).join(' · ') : '';
  var cap = locked ? (no ? 'Đã đổi ' + st.mine.changes + ' / 2' : 'Không còn buổi đổi được') + (tr ? ' · ' + tr : '')
    : from ? (pm ? 'Dời ' : 'Đổi ') + DOWF[dowOf(from.date)] + ' ' + hm(from.h) + (to ? ' sang ' + DOWF[dowOf(to.date)] + ' ' + hm(to.h) : '') : to ? 'Chọn buổi sẽ dời sang ' + DOWF[dowOf(to.date)] + ' ' + hm(to.h) : 'Chọn buổi cần đổi';
  mbWeek(wk, '', cap, first);
  var mbl = $('#mbL'); if (mbl) mbl.className = locked ? 'mb-cap' : 'sr';
  var mbn = $('#mbNote .ln'); if (mbn) line(mbn, pm ? 'Dời vào nhóm không tính lượt đổi' : MRULE, 1, first);
  /* thông báo */
  var n = S.notice ? noticeForErr(S.notice) : null;
  if (!n && (no || !can.length)) {
    var up = upcoming();
    n = no ? { tone: 'warn', title: 'Hết lượt đổi tuần này.', body: (up.length === 1 ? 'Buổi ' + dFull(up[0].date).split(' ').slice(0, 2).join(' ') + ' ' + hm(up[0].h) + ' vẫn giữ.' : 'Các buổi còn lại vẫn giữ.') + ' Không đến vẫn tính 1 buổi.',
             mtitle: 'Hết lượt đổi' + (up.length === 1 ? ' · ' + dShort(up[0].date).split(' ')[0] + ' ' + hm(up[0].h) + ' vẫn giữ.' : '.') }
      : { tone: 'warn', title: 'Không còn buổi nào đổi được.', body: 'Đổi lịch phải trước buổi tập 12 giờ. Các buổi còn lại vẫn giữ.', mtitle: 'Không còn buổi nào đổi được.' };
  }
  if (!n && pm) n = { tone: 'info', title: 'Dời vào nhóm không tính lượt đổi.', body: 'Bạn sẽ tập đôi cùng ' + toName + ' · ' + dFull(to.date) + ' ' + hm(to.h) + '.', mtitle: 'Tập đôi cùng ' + toName + ' · không tính lượt đổi.' };
  if (!n && po) n = { tone: 'info', title: 'Hết lượt đổi · vẫn ghép được.', body: 'Dời một buổi đang chờ Ghép vào buổi Ghép khác sẽ không bị tính lượt đổi.', mtitle: 'Hết lượt đổi · có thể dời sang buổi Ghép.' };
  setWarn(n && n.tone === 'warn');
  setFloor(n ? '<div class="fl">' + noticeHTML(n) + '</div>' + infoBtn()
    : '<div class="fl">' + specHTML(st.me.coach, 'Coach của bạn') + '<i class="spec-sep"></i>' + specHTML('Còn ' + st.mine.changesLeft + ' lần', 'Đổi lịch tuần này') + '</div>' + infoBtn());
  var mn = $('#mNote'); if (mn) { var mh = n ? mNoteHTML(n) : ''; if (mn._h !== mh) { mn._h = mh; mn.innerHTML = mh; S.page.classList.toggle('has-note', !!mh); if (mh && !first) { presence(mn.firstElementChild, true, { force: true }); if (!desk()) announce(n.mtitle || n.title); } } }
  headerFor();
}
function renderChgCards(cards, locked) {
  var host = $('#pkList'); if (!host) return;
  var html = cards.map(function (c) {
    if (c.kind === 'arrow') return '<div class="arrow-dn" data-k="arr">' + ico('down') + '</div>';
    var h = cardHTML(c);
    if (locked && c.kind === 'booked') { var tr = trailOf({ date: c.key.slice(1), h: parseInt(c.t, 10) }); if (tr) h += '<p class="trail" data-k="tr' + c.key + '">Đã đổi · ' + esc(tr) + '</p>'; }
    return h;
  }).join('');
  if (host._h === html) return;
  host._h = html;
  if (!host.firstElementChild || rm()) { host.innerHTML = html; return; }
  /* đổi tại chỗ: thẻ có cùng key giữ nguyên, thẻ đổi nội dung mờ chéo */
  var t = document.createElement('div'); t.innerHTML = html;
  var nu = Array.prototype.slice.call(t.children), old = {};
  $$(':scope>[data-k]', host).forEach(function (e) { old[e.dataset.k] = e; });
  host.innerHTML = '';
  nu.forEach(function (e) {
    var o = old[e.dataset.k];
    if (o && o.outerHTML === e.outerHTML) { host.appendChild(o); return; }
    host.appendChild(e);
    if (!rm()) { e.style.opacity = '0'; tw({ key: 'cc' + e.dataset.k, from: 0, to: 1, dur: .24, ease: EO, set: function (v) { e.style.opacity = v; e.style.transform = 'translateY(' + ((1 - v) * 6).toFixed(2) + 'px)'; }, done: function () { e.style.opacity = ''; e.style.transform = ''; } }); }
  });
}
function onChgCell(b) {
  if (b.getAttribute('aria-disabled') === 'true') { bobGlance(b); return; }
  if (S.sending) return;
  var d = b.dataset.d, h = +b.dataset.h, s = sessOn(d), at = { date: d, h: h };
  if (s && s.h === h) {
    if (S.chg.from && sameSlot(S.chg.from, at)) { S.chg.from = null; if (!S.chg.keep) S.chg.to = null; }
    else { S.chg.from = at; if (S.chg.to && !toOk(at, S.chg.to)) { S.chg.to = null; S.chg.keep = false; } }
  } else if (S.chg.to && sameSlot(S.chg.to, at)) { S.chg.to = null; S.chg.keep = false; }
  else { S.chg.to = at; S.chg.keep = false; }
  /* sửa lựa chọn: bỏ thông báo, GIỮ lệnh chưa rõ kết quả (lệnh mới mang nó theo — xem onBookCell) */
  if (S.notice) S.notice = null;
  updateChange(); bobGlance(b);
}
function sameSlot(a, b) { return !!(a && b && a.date === b.date && +a.h === +b.h); }
function submitChange() {
  if (S.sending || !S.st) return;
  var f = S.chg.from, t = S.chg.to, p = S.pending;
  /* chỉ gửi lại lệnh cũ khi buổi từ / sang trên màn đúng y lệnh đó (khách đã chọn lại → là lệnh mới) */
  var resend = !!(p && p.action === 'lt_change' && sameSlot(p.body.from, f) && sameSlot(p.body.to, t));
  if (!resend) {
    if (!f || !t) { shake($('#cta')); shake($('#ctaM')); return; }
    S.pending = newPending('lt_change', { from: { date: f.date, h: f.h }, to: { date: t.date, h: t.h } }, p);
  }
  savePend();
  sendPending('chg');
}
function chgError(r) {
  var e = r.error;
  if (e === 'het_luot_doi') { S.chg = { from: null, to: null }; S.notice = null; go('change', 'fwd', { instant: true }); return; }
  if (e === 'het_cho') {
    var t = (r.full && r.full[0]) || S.chg.to;
    S.notice = { tone: 'warn', title: (t ? dFull(t.date).split(' ').slice(0, 2).join(' ') + ' ' + hm(+t.h) : 'Khung này') + ' vừa hết chỗ.', body: 'Có người xác nhận trước bạn vài giây. Chọn buổi khác trên bảng.', mtitle: (t ? dShort(t.date).split(' ')[0] + ' ' + hm(+t.h) : 'Khung này') + ' vừa hết chỗ.' };
    S.chg.to = null;
  } else {
    var M = { buoi_duoi_12h: ['Buổi này đã cách hiện tại dưới 12 giờ.', 'Bạn chỉ có thể đổi lịch trước buổi tập ít nhất 12 giờ.'],
              /* máy chủ cũ còn luật đổi lịch 24 giờ (Worker ≤ 14ce371 · Apps Script V45) trong lúc chuyển giao 05/12 — không nêu số giờ */
              buoi_duoi_24h: ['Buổi này đã quá gần giờ tập để đổi.', 'Chọn một buổi khác cần đổi.'],
              duoi_12h: ['Buổi mới chỉ còn cách hiện tại dưới 12 giờ.', 'Buổi mới phải cách hiện tại ít nhất 12 giờ. Vui lòng chọn buổi khác.'],
              cung_ngay: duoSt() ? ['Trong ngày chỉ dời được sang buổi đang chờ ghép.', 'Chọn buổi đang chờ Ghép trong ngày, hoặc một buổi ở ngày khác.'] : ['Chỉ có thể đổi sang ngày khác.', 'Chọn một buổi ở ngày khác trong tuần.'],
              khong_co_buoi: ['Buổi này không còn trong phiếu.', 'Bảng vừa được cập nhật. Chọn lại buổi cần đổi.'], mot_ngay_mot_buoi: ['Ngày bạn chọn đã có buổi.', 'Đăng ký tối đa 1 buổi mỗi ngày.'] };
    var x = M[r.why] || [whyText(r.why).title, whyText(r.why).body];
    S.notice = { tone: 'warn', title: x[0], body: x[1] };
    S.chg = { from: null, to: null };
  }
  tempMood('doubt', 3);
  repaintChange();
}

/* ============================== 04 · 05 · 05B · PHIẾU ============================== */
VIEWS.ticket = function (op) {
  var st = S.st, me = st.me, v = op.variant || 'home', mine = st.mine, w = st.week;
  S.tkVariant = v;
  var up = upcoming(), title, sub, sub2 = '', flow = 'chg', step = 0;
  if (v === 'booked') { title = 'Đã đặt lịch tập!'; sub = 'B0DY đã tiếp nhận lịch đặt của bạn'; flow = 'book'; step = 3; }
  else if (v === 'added') { title = 'Đã thêm buổi tập!'; sub = 'Lịch của coach ' + me.coach + ' đã cập nhật'; sub2 = 'Phiếu bản ' + (mine.ver - 1) + ' không còn hiệu lực'; flow = 'add'; step = 2; }
  else if (v === 'changed') { title = 'Đã đổi lịch tập!'; sub = 'Lịch của coach ' + me.coach + ' đã cập nhật'; sub2 = 'Phiếu bản ' + (mine.ver - 1) + ' không còn hiệu lực'; flow = 'chg'; step = 2; }
  else if (v === 'paired') {
    var pt = S.moved ? S.moved.to : null, pn = pt ? pairName(pt.date, +pt.h) : '';
    title = 'Đã ghép tập đôi!'; sub = pn ? 'Tập cùng ' + pn + ' · ' + dShort(pt.date).split(' ')[0] + ' ' + hm(+pt.h) : 'Lịch của coach ' + me.coach + ' đã cập nhật';
    sub2 = 'Không tính lượt đổi · phiếu bản ' + (mine.ver - 1) + ' không còn hiệu lực'; flow = 'chg'; step = 2;
  }
  else {
    title = 'Lịch tập tuần ' + w.no + '.';
    if (up.length) sub = 'Còn ' + up.length + ' buổi trong tuần · lượt đổi còn ' + mine.changesLeft;
    else if (st.limits.add > 0) sub = 'Không còn buổi sắp tới · thêm được tối đa ' + st.limits.add + ' buổi';
    else { var p = parts(w.nextOpen); sub = 'Tuần ' + w.no + ' đã xong · tuần ' + w.nextNo + ' mở đặt 06:00 CN ' + pad2(p.d) + '.' + pad2(p.m); }
  }
  var tkW = ticketWide(v), tkT = ticketTall(v);
  var subM2 = v === 'changed' && S.moved ? 'Bản ' + (mine.ver - 1) + ' hết hiệu lực · buổi mới ' + dShort(S.moved.to.date).split(' ')[0] + ' ' + hm(+S.moved.to.h)
    : v === 'paired' ? 'Không tính lượt đổi · bản ' + (mine.ver - 1) + ' hết hiệu lực' : sub2;
  var page = pageEl('pg-tk', '<div class="tkp st">' +
    '<div class="tkp-top">' + helloHTML({ title: title, sub: sub, notYou: true }).replace('</p>', '</p>' + (sub2 ? '<p class="sub2 d">' + esc(sub2) + '</p>' : '') + (subM2 ? '<p class="sub2 m">' + esc(subM2) + '</p>' : '')) + '</div>' +
    '<div class="prl-w rs r1" id="prLine">' + prLineHTML() + '</div>' +
    '<div class="tk-stage"><div class="tk-fit" id="tkfit">' + tkW + tkT + '</div></div>' +
  '</div>');
  page._tkW = tkW; page._tkT = tkT;   /* để "Xong" (phiếu → phiếu) biết vé nào thật sự khác */
  var calLbl = v === 'home' || v === 'booked' ? 'Thêm vào lịch' : 'Cập nhật lịch';
  /* thêm buổi theo đúng máy chủ (limits.add), kể cả khi các buổi đã đặt đều đã qua */
  var canAdd = st.limits.add > 0, canChg = up.length > 0;
  var fl, mb;
  if (v === 'home') {
    fl = '<div class="tk-act"><button class="btn btn-phu w220" type="button" data-a="png">' + ico('save') + '<span>Lưu về máy</span></button>' +
      '<button class="btn btn-phu w240" type="button" data-a="ics">' + ico('cal') + '<span>' + calLbl + '</span></button>' +
      (canAdd ? '<button class="btn btn-phu w180" type="button" data-a="goadd">' + ico('plus') + '<span>Thêm buổi</span></button>' : '') +
      (canChg ? '<button class="btn btn-toi w180" type="button" data-a="gochg"><span>Đổi buổi</span>' + ico('right') + '</button>' : '') + '</div>';
    mb = '<div class="mb-row"><button class="btn btn-s btn-phu" type="button" data-a="png">' + ico('save') + '<span>Lưu về máy</span></button><button class="btn btn-s btn-phu" type="button" data-a="ics">' + ico('cal') + '<span>' + calLbl + '</span></button></div>' +
      (canAdd || canChg ? '<div class="mb-row">' + (canAdd ? '<button class="btn btn-m btn-phu" type="button" data-a="goadd">' + ico('plus') + '<span>Thêm buổi</span></button>' : '') +
        (canChg ? '<button class="btn btn-m btn-toi" type="button" data-a="gochg"><span>Đổi buổi</span>' + ico('right') + '</button>' : '') + '</div>' : '');
  } else {
    fl = '<div class="tk-act"><button class="btn btn-phu w220" type="button" data-a="png">' + ico('save') + '<span>Lưu về máy</span></button>' +
      '<button class="btn btn-phu w240" type="button" data-a="ics">' + ico('cal') + '<span>' + calLbl + '</span></button>' +
      '<button class="btn btn-toi w180" type="button" data-a="tkdone"><span>Xong</span></button></div>';
    mb = '<div class="mb-row"><button class="btn btn-s btn-phu" type="button" data-a="png">' + ico('save') + '<span>Lưu về máy</span></button><button class="btn btn-s btn-phu" type="button" data-a="ics">' + ico('cal') + '<span>' + calLbl + '</span></button></div>' +
      '<button class="btn btn-m btn-toi" type="button" data-a="tkdone"><span>Xong</span></button>';
  }
  return { page: page, floor: fl, mbar: mb, mood: v === 'home' ? 'observe' : 'done', flow: flow, step: step,
           after: function () {
             tkFit(); tkPaper(); if (v !== 'home' && !op.instant) bobReact('nod'); if (!op.instant) animateTicket(); tk3dGo(op);
             /* phông về muộn đổi cao phiếu → đo lại cho vừa màn (mobile) */
             if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (S.view === 'ticket' && !desk()) { tkFit(); tkPaper(); } }, function () {});
           },
           /* thanh nút đáy đổi nội dung sau ~100 ms (fade-through) → cao mới của thanh mới là phần đáy thật: đo lại (mobile) */
           mbarAfter: function () { if (S.view === 'ticket' && !desk()) { tkFit(); tkPaper(); } } };
}
function tkSessions() {
  var mv = (S.tkVariant === 'changed' || S.tkVariant === 'paired') && S.moved ? S.moved.to : null;
  return S.st.mine.sessions.slice().sort(byDate).map(function (s) { return { date: s.date, h: s.h, st: s.st, fresh: !!(mv && mv.date === s.date && +mv.h === s.h) }; });
}
function tkCode() { var m = S.st.mine, a = m.code.split('-W'); return { bar: m.code + '-' + m.ver, lbl: a[0] + ' · W' + (a[1] || pad2(S.st.week.no)) + ' · Bản ' + m.ver }; }
function tkWeekLbl() { var w = S.st.week; return 'Tuần ' + w.no + ' · ' + w.days[0].slice(8) + '–' + ddmm(addD(w.days[0], 6)); }
function ticketWide() {
  var st = S.st, me = st.me, w = st.week, ss = tkSessions(), by = {}, code = tkCode();
  ss.forEach(function (s) { by[s.date + '|' + s.h] = s; });
  var g = '<div class="mg" aria-hidden="true"><span></span>';
  /* ngày tắt (Tro / Sương) = ngày coach nghỉ cả ngày mà mình không có buổi (mặc định: CN); máy chủ cũ: tuần 6 ngày + cột CN cố định */
  var d6 = w.days.length < 7, od = offDays();
  w.days.forEach(function (d) { g += '<span class="hd7' + (od.indexOf(d) >= 0 ? ' off' : '') + '">' + DOW[dowOf(d)] + '</span>'; });
  if (d6) g += '<span class="hd7 off">CN</span>';
  SLOTS.forEach(function (h) {
    g += '<span class="hr">' + pad2(h) + '</span>';
    w.days.forEach(function (d) {
      var s = by[d + '|' + h];
      if (s) { g += '<span class="mc ' + (s.st === 'on' ? 'on' : 'was') + '">' + hm(h) + '</span>'; }
      else g += '<span class="mc' + (od.indexOf(d) >= 0 ? ' off' : '') + '"></span>';
    });
    if (d6) g += '<span class="mc off"></span>';
  });
  g += '</div>';
  var list = ss.map(function (s) {
    var t = dShort(s.date) + ' · ' + (s.st === 'done' ? 'Đã tập' : s.st === 'absent' ? 'Vắng' : hm(s.h));
    return '<span class="' + (s.st === 'on' ? '' : 'was') + (s.fresh ? ' new' : '') + '">' + esc(t) + '</span>';
  }).join('');
  return '<div class="tk d" id="tkW" role="img" aria-label="' + esc(tkAria()) + '"><svg class="tk-paper" id="tkPaperW" aria-hidden="true"></svg>' +
    '<div class="tk-main"><div class="tk-l"><div><span class="tk-wm">' + WM_SVG + '</span><div class="tk-name"><span class="a">PHIẾU TẬP</span><span class="b">' + esc(tkWeekLbl().toUpperCase()) + '</span></div></div>' +
      '<div class="tk-big"><span class="num" data-n="' + esc(ss.length) + '">' + esc(ss.length) + '</span><span class="unit">BUỔI</span></div>' +
      '<div class="tk-ppl"><div class="row"><div class="kv"><span class="k">Coach</span><span class="v">' + esc(me.coach) + '</span></div><div class="kv"><span class="k">Hội viên</span><span class="v">' + esc(me.short) + '</span></div></div>' +
      '<span class="tk-pkg">GÓI ' + esc((me.pkg ? me.pkg + ' · ' : '') + me.kind) + '</span></div></div>' +
      '<i class="tk-dash"></i><div class="tk-r">' + g + '<div class="tk-list">' + list + '</div></div></div>' +
    '<div class="tk-stub"><div class="tk-stat"><div class="kv"><span class="k">Lượt đổi còn</span><span class="v big">' + esc(st.mine.changesLeft) + '</span></div><div class="kv"><span class="k">Báo trước khi đổi</span><span class="v mid">' + LEAD / HR + 'H</span></div></div>' +
      '<div class="tk-code">' + barcodeSVG(code.bar) + '<span class="lbl">' + esc(code.lbl.toUpperCase()) + '</span></div></div></div>';
}
function ticketTall() {
  var st = S.st, me = st.me, w = st.week, ss = tkSessions(), by = {}, code = tkCode();
  ss.forEach(function (s) { by[s.date] = s; });
  var row = '<div class="wk7" aria-hidden="true">', od = offDays();
  tkDays().forEach(function (d) {
    var s = by[d], off = !s && od.indexOf(d) >= 0 || w.days.indexOf(d) < 0;
    row += '<div class="d7' + (off ? ' off' : '') + '"><span class="a">' + DOW[dowOf(d)] + '</span><span class="b">' + esc(d.slice(8)) + '</span><span class="mc' + (s ? (s.st === 'on' ? ' on' : ' was') : off ? ' off' : '') + '">' + (s ? esc(hm(s.h)) : '') + '</span></div>';
  });
  row += '</div>';
  return '<div class="tkm m" id="tkT" role="img" aria-label="' + esc(tkAria()) + '"><svg class="tk-paper" id="tkPaperT" aria-hidden="true"></svg>' +
    '<div class="tkm-main"><div class="tkm-h"><span class="tk-wm">' + WM_SVG + '</span><div class="tk-name"><span class="a">PHIẾU TẬP</span><span class="b">' + esc(tkWeekLbl().toUpperCase()) + '</span></div></div>' +
      '<div class="tk-big"><span class="num" data-n="' + esc(ss.length) + '">' + esc(ss.length) + '</span><span class="unit">BUỔI</span></div>' + row +
      '<div class="tk-ppl"><div class="row"><div class="kv"><span class="k">Coach</span><span class="v">' + esc(me.coach) + '</span></div><div class="kv"><span class="k">Hội viên</span><span class="v">' + esc(me.short) + '</span></div>' +
      '<div class="kv"><span class="k">Gói</span><span class="v">' + esc((me.pkg ? me.pkg + ' · ' : '') + me.kind) + '</span></div></div></div></div>' +
    '<div class="tkm-stub"><div class="tk-stat"><div class="kv"><span class="k">Lượt đổi còn</span><span class="v big">' + esc(st.mine.changesLeft) + '</span></div><div class="kv"><span class="k">Báo trước khi đổi</span><span class="v mid">' + LEAD / HR + 'H</span></div></div>' +
      barcodeSVG(code.bar) + '<span class="lbl">' + esc(code.lbl.toUpperCase()) + '</span></div></div>';
}
/** 7 ngày của phiếu dọc / ảnh: tuần máy chủ gửi (T2–CN); máy chủ cũ gửi 6 ngày → thêm CN (luôn tắt) */
function tkDays() { var w = S.st.week; return w.days.length < 7 ? w.days.concat([addD(w.days[0], 6)]) : w.days; }
function tkAria() {
  var ss = tkSessions();
  return 'Phiếu tập ' + tkWeekLbl() + ', ' + ss.length + ' buổi: ' + ss.map(function (s) { return dFull(s.date) + ' ' + hm(s.h) + (s.st === 'done' ? ' đã tập' : ''); }).join(', ') + '. Mã ' + tkCode().lbl + '.';
}
function animateTicket() {
  if (rm()) return;
  var tk = tkCur(); if (!tk) return;
  tk.classList.remove('in'); void tk.offsetWidth; tk.classList.add('in');
  $$('.mc.on,.mc.was', tk).forEach(function (c, i) { c.style.animationDelay = (0.32 + i * 0.06) + 's'; });
  var num = tk.querySelector('.tk-big .num'); if (num) countTo(num, 0, +num.dataset.n, .6, .22);
  setTimeout(function () { tk.classList.remove('in'); $$('.mc', tk).forEach(function (c) { c.style.animationDelay = ''; }); }, 1600);
}
/* phiếu desktop 1080×392: thu nhỏ cho vừa khung */
function tkFit(keep) {
  var fit = tkQ('#tkfit'); if (!fit) return;
  if (!desk()) { tkFitM(fit, keep); return; }
  var tkm = tkQ('#tkT'); if (tkm) tkm.classList.remove('cp');
  fit.classList.remove('sc'); fit.style.removeProperty('--tkh');
  var stage = fit.parentNode, aw = stage.clientWidth, ah = stage.clientHeight - 24;
  var s = Math.max(0.5, Math.min(1, aw / 1110, ah / 420)), cur = parseFloat(fit.style.getPropertyValue('--tks'));
  if (keep && cur > 0 && cur <= s) return;   /* phiếu → phiếu: cỡ đang có vẫn vừa → giữ, không co giãn */
  fit.style.setProperty('--tks', s.toFixed(3));
}
/* chiều cao khung nhìn NHỎ (thanh công cụ Safari đang hiện): không đổi khi thanh công cụ thu / mở lúc cuộn → phiếu không co giãn theo tay cuộn */
var SVHP = null;
function svh() {
  var ih = window.innerHeight || 0;
  try {
    if (!SVHP) {
      SVHP = document.createElement('div'); var s = SVHP.style;
      s.position = 'fixed'; s.left = '0'; s.top = '0'; s.width = '0'; s.height = '100vh'; s.height = '100svh'; s.visibility = 'hidden'; s.pointerEvents = 'none';
      document.body.appendChild(SVHP);
    }
    var h = SVHP.offsetHeight; return h > 200 ? (ih ? Math.min(h, ih) : h) : ih;
  } catch (e) { return ih; }
}
/* mobile: cả phiếu dọc nằm gọn trong một màn — từ đỉnh khung phiếu tới mép trên thanh nút đáy, trang không còn cuộn. Không vừa → bớt khoảng thở
   (.cp, chữ giữ cỡ); vẫn không vừa → thu nhỏ cả phiếu (không dưới 0,8 để chữ còn đọc được; máy rất thấp thì cuộn). Đo theo bố cục
   (offsetTop, offsetHeight), không theo hình đang biến đổi (vé đang vào màn / đang nghiêng). Phần dưới phiếu = tổng padding đáy các khung
   chứa (khung phiếu → trang → main, main chừa chỗ thanh nút đáy) */
function tkFitM(fit, keep) {
  var tk = tkQ('#tkT'); if (!tk) return;
  mbarSize();
  var stage = fit.parentNode, top = parseFloat(getComputedStyle(stage).paddingTop) || 0, tail = 0, el;
  for (el = stage; el; el = el.offsetParent) top += el.offsetTop;
  for (el = stage; el && el !== document.body; el = el.parentNode) tail += parseFloat(getComputedStyle(el).paddingBottom) || 0;
  var avail = svh() - top - tail, cur = parseFloat(fit.style.getPropertyValue('--tks'));
  /* phiếu → phiếu: cỡ đang có (gọn / thu) vẫn vừa → giữ nguyên, không co giãn giữa chừng */
  if (keep && cur > 0 && (avail <= 0 || fit.offsetHeight * cur <= avail + .5)) return;
  tk.classList.remove('cp');
  var h = fit.offsetHeight;
  if (avail > 0 && h > avail) { tk.classList.add('cp'); h = fit.offsetHeight; }
  var k = avail > 0 && h > avail ? Math.max(.8, avail / h) : 1;
  fit.style.setProperty('--tks', k.toFixed(3)); fit.style.setProperty('--tkh', h + 'px'); fit.classList.toggle('sc', k < 1);
}
/* giấy phiếu: răng cưa ở mép ngoài, khuyết tròn + lỗ đục ở đường xé */
function teeth(x0, y0, x1, y1, amp, step, side) {
  var pts = [], len = Math.hypot(x1 - x0, y1 - y0), n = Math.max(2, Math.round(len / step)), ux = (x1 - x0) / len, uy = (y1 - y0) / len;
  for (var i = 1; i <= n; i++) {
    var t = i / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t;
    if (i < n && i % 2 === 1) { x += -uy * amp * side; y += ux * amp * side; }
    pts.push(x.toFixed(2) + ' ' + y.toFixed(2));
  }
  return 'L' + pts.join('L');
}
function circ(cx, cy, r) { return 'M' + (cx - r) + ' ' + cy + 'a' + r + ' ' + r + ' 0 1 0 ' + (2 * r) + ' 0a' + r + ' ' + r + ' 0 1 0 ' + (-2 * r) + ' 0Z'; }
/* khía tròn ở đường xé là cung khoét vào mép giấy (trước: hình tròn evenodd chồng lên mép → nửa ngoài phồng ra thành u giấy).
   Hình giấy ghi vào svg._tk → tk3d.js dựng mép / lỗ của bản WebGL từ đúng các số này (một nguồn duy nhất). */
function tkPaper() {
  var w = tkQ('#tkPaperW'), R = 11;
  if (w) {
    var W = 1080, H = 392, X = 800, hn = 0;
    var d = 'M4 0H' + (X - R) + 'A' + R + ' ' + R + ' 0 0 0 ' + (X + R) + ' 0H' + W + teeth(W, 0, W, H, 3.5, 4, 1) +
      'H' + (X + R) + 'A' + R + ' ' + R + ' 0 0 0 ' + (X - R) + ' ' + H + 'H4' + teeth(4, H, 4, 0, 3.5, 4, 1) + 'Z';
    for (var y = 28; y <= H - 28; y += 9) { d += circ(X, y, 2); hn++; }
    w.setAttribute('viewBox', '0 0 ' + W + ' ' + H); w.innerHTML = '<path fill-rule="evenodd" d="' + d + '"/>';
    w._tk = { v: 0, W: W, H: H, P: X, n: Math.max(2, Math.round(H / 4)), amp: 3.5, e0: 4, rn: R, rh: 2, h0: 28, hp: 9, hn: hn };
  }
  var t = tkQ('#tkPaperT'), tk = tkQ('#tkT');
  if (t && tk) {
    var main = tk.querySelector('.tkm-main'), Wt = tk.clientWidth, Ht = tk.clientHeight, Y = main.offsetHeight, hn2 = 0;
    if (Wt && Ht) {
      var d2 = 'M0 4' + teeth(0, 4, Wt, 4, 3.5, 4, -1) + 'V' + (Y - R) + 'A' + R + ' ' + R + ' 0 0 0 ' + Wt + ' ' + (Y + R) + 'V' + (Ht - 4) +
        teeth(Wt, Ht - 4, 0, Ht - 4, 3.5, 4, -1) + 'V' + (Y + R) + 'A' + R + ' ' + R + ' 0 0 0 0 ' + (Y - R) + 'Z';
      for (var x = 24; x <= Wt - 24; x += 9) { d2 += circ(x, Y, 2); hn2++; }
      t.setAttribute('viewBox', '0 0 ' + Wt + ' ' + Ht); t.innerHTML = '<path fill-rule="evenodd" d="' + d2 + '"/>';
      t._tk = { v: 1, W: Wt, H: Ht, P: Y, n: Math.max(2, Math.round(Wt / 4)), amp: 3.5, e0: 4, rn: R, rh: 2, h0: 24, hp: 9, hn: hn2 };
    }
  }
  tk3dFit();
}

/* ---------- phiếu giấy thật (tk3d.js · WebGL2) ----------
   Vé DOM vào xong (hoặc ngay khi vẽ tức thì) → bản WebGL phẳng trùng khít thay chỗ, vé DOM trong suốt (vẫn giữ role="img" + aria-label)
   → thả lỏng thành giấy 3D (0,6 s --eo, đồng hồ MT). Giảm chuyển động / làm mới ngầm khi đang hiện 3D → dáng cuối ngay, không diễn lại.
   Không có tk3d / không WebGL2 / WebGL bằng CPU / mất ngữ cảnh → vé DOM như cũ. */
/* tìm trong trang đang hiện (S.page): lúc phiếu → phiếu, trang cũ còn nằm trong DOM ~230 ms để rời màn — không được đụng vé của nó */
function tkQ(sel) { return (S.page || document).querySelector(sel); }
function tkCur() { return tkQ(desk() ? '#tkW' : '#tkT'); }
function tk3dGo(op) {
  tiltBind();
  var T = window.TK3D; if (!T) return;
  var was = T.shown() >= 1;
  afKill('tk3d'); twKill('tk3d');
  if (!T.attach(tkCur())) return;
  var fin = rm() || (op.instant && was);
  if (fin && T.booted()) { tiltHand(true); var ok0 = T.show(1, true); tiltHand(false); if (ok0) return; }
  after(op.instant || fin ? 0 : 1.1, function go1() {
    if (S.view !== 'ticket') return;
    var el = tkCur(); if (!el) return;
    if (T.el() !== el && !T.attach(el)) return;
    var r = T.ready(); if (r < 0) return;
    if (!r || tkMoving(el)) { after(.1, go1, 'tk3d'); return; }
    /* vé DOM đang được nghiêng bằng CSS: gỡ nghiêng để tk3d đo đúng vé, bản WebGL nhận lại đúng góc ngay trong cùng khung */
    tiltHand(true);
    if (fin) { T.show(1); tiltHand(false); return; }
    if (!T.show(0)) { tiltHand(false); return; }
    tiltHand(false);
    tw({ key: 'tk3d', from: 0, to: 1, dur: .6, ease: EO, set: function (v) { T.pose(v); } });
  }, 'tk3d');
}

/* ---------- cầm phiếu lên xem (v1.1): rê chuột thì phiếu nghiêng theo, nhấn giữ kéo thì xoay có đà rồi lò xo về dáng nghỉ ----------
   Thông số theo tvOS focus · model-viewer · pokemon-cards (nghiên cứu 17/10): rê ±10° ngang · ±7° dọc, lò xo ζ 0,7 (~0,45 s);
   kéo 0,32°/px (chuột) · 0,45°/px (cảm ứng), giới hạn mềm ±38° / ±24° (quá giới hạn co giãn ×0,3); thả: đà 80 ms cuối (≤ 720°/s),
   tắt dần τ 0,3 s, rồi lò xo ζ 0,78 về dáng nghỉ. Cầm lên thì giấy nhấc về phía người xem, bóng xa + nhoè ra, giấy võng theo đà.
   Cảm ứng: touch-action pan-y — vuốt dọc vẫn cuộn trang, vuốt ngang mới xoay phiếu. Vào phiếu mà chưa chạm: lắc gợi ý một lần.
   Có WebGL 3D → xoay tờ giấy thật (TK3D.rot: ánh sáng, bóng đổ theo góc); không có → nghiêng vé DOM bằng CSS 3D. Giảm chuyển động: tắt. */
var TILT = { st: null, key: '', y: 0, p: 0, vy: 0, vp: 0, ty: 0, tp: 0, l: 0, vl: 0, tl: 0, fx: 0, dvy: 0, dvp: 0, drag: null, hov: null, raf: 0, last: 0,
  mode: '', settle: 0, hint: 0, touched: false, emitT: 0, smp: [] };
function tiltLim() { return desk() ? { hy: 10, hp: 7, dy: 38, dp: 24, k: .32 } : { hy: 0, hp: 0, dy: 34, dp: 26, k: .45 }; }
/* quá giới hạn mềm: co giãn tiệm cận — không bao giờ quá giới hạn + 22° (vé không dựng cạnh / lật mặt ngược) */
function tiltRb(v, lim) { var a = Math.abs(v); return a <= lim ? v : (v < 0 ? -1 : 1) * (lim + 22 * (1 - Math.exp(-(a - lim) / 22))); }
function tiltBind() {
  var st = tkQ('.tk-stage'); if (!st || st._tilt) return;
  st._tilt = 1;
  /* cùng phiếu được vẽ lại (làm mới ngầm ~2 phút / quay lại tab) → giữ góc đang có rồi lò xo về, không lắc gợi ý lại;
     phiếu khác (đặt / đổi / thêm xong, về phiếu chính) → bắt đầu lại từ dáng nghỉ */
  var T = TILT, key = S.st && S.st.mine ? (S.st.mine.code || '') + ':' + S.st.mine.ver : '', same = !!key && key === T.key;
  tiltStop(); T.st = st; T.key = key; T.drag = null; T.mode = '';
  if (!same) { T.hov = null; T.y = T.p = T.vy = T.vp = T.l = T.vl = T.fx = T.ty = T.tp = T.tl = 0; T.touched = false; T.hint = 0; }
  /* vuốt dọc vẫn cuộn trang; giữ được chụm hai ngón phóng to (trình duyệt không hiểu pinch-zoom thì chỉ pan-y) */
  st.style.touchAction = 'pan-y pinch-zoom'; if (st.style.touchAction.indexOf('pan-y') < 0) st.style.touchAction = 'pan-y';
  st.addEventListener('pointermove', tiltMove);
  st.addEventListener('pointerdown', tiltDown);
  st.addEventListener('pointerup', tiltUp);
  st.addEventListener('pointercancel', tiltUp);
  st.addEventListener('lostpointercapture', tiltUp);   /* mất pointerup (đổi cửa sổ, hộp thoại) → không kẹt ở trạng thái kéo */
  st.addEventListener('pointerleave', function (e) { if (TILT.st === st && e.pointerType === 'mouse' && !TILT.drag) { TILT.hov = null; st.style.cursor = ''; tiltKick(); } });
  if (same) { tiltKick(); return; }
  if (!rm()) setTimeout(function () {
    if (TILT.st !== st || !st.isConnected || TILT.touched || TILT.hov || S.view !== 'ticket') return;
    TILT.hint = performance.now(); tiltKick(); bobEmit('hover', { el: tkCur(), ms: 1800 });
  }, 3600);
}
function tiltStop() { if (TILT.raf) cancelAnimationFrame(TILT.raf); TILT.raf = 0; }
/* toạ độ con trỏ trên vé (−1…1), ngoài vé → null */
function tiltIn(e) {
  var tk = tkCur(); if (!tk) return null;
  var r = tk.getBoundingClientRect(); if (!r.width || e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return null;
  return { x: (e.clientX - r.left) / r.width * 2 - 1, y: (e.clientY - r.top) / r.height * 2 - 1 };
}
function tiltMove(e) {
  var T = TILT; if (T.st !== e.currentTarget) return;   /* sự kiện của vé cũ (đang rời màn) → bỏ qua */
  if (T.drag && e.pointerId === T.drag.id) {
    if (e.pointerType === 'mouse' && !(e.buttons & 1)) { tiltUp(e); return; }   /* nút chuột đã nhả mà không có pointerup */
    var L = tiltLim(), d = T.drag, t = performance.now();
    T.y = tiltRb(d.y0 + (e.clientX - d.x) * L.k, L.dy); T.p = tiltRb(d.p0 - (e.clientY - d.y) * L.k * .8, L.dp);
    T.smp.push([t, T.y, T.p]); while (T.smp.length > 2 && t - T.smp[0][0] > 120) T.smp.shift();
    var a = T.smp[0], dt = Math.max(.016, (t - a[0]) / 1000); T.dvy = (T.y - a[1]) / dt; T.dvp = (T.p - a[2]) / dt;
    tiltKick(); return;
  }
  if (e.pointerType !== 'mouse' || rm()) return;
  T.hov = tiltIn(e); T.st.style.cursor = T.hov ? 'grab' : '';
  if (T.hov) T.touched = true;
  tiltKick();
}
function tiltDown(e) {
  var T = TILT;
  if (T.st !== e.currentTarget || rm() || e.button > 0 || T.drag || !tiltIn(e)) return;
  var t = performance.now();
  T.touched = true; T.hint = 0; T.mode = ''; T.vy = T.vp = 0;
  T.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, y0: T.y, p0: T.p }; T.smp = [[t, T.y, T.p]]; T.dvy = T.dvp = 0;
  try { T.st.setPointerCapture(e.pointerId); } catch (x) { /* bỏ qua */ }
  if (e.pointerType === 'mouse') { e.preventDefault(); T.st.style.cursor = 'grabbing'; }
  bobEmit('hover', { el: tkCur(), ms: 1400 });
  tiltKick();
}
function tiltUp(e) {
  var T = TILT; if (T.st !== e.currentTarget || !T.drag || e.pointerId !== T.drag.id) return;
  var t = performance.now(), a = T.smp[0], dt = Math.max(.016, (t - a[0]) / 1000), fresh = t - T.smp[T.smp.length - 1][0] < 90;
  /* đà lúc thả: trung bình ~80 ms cuối, tối đa 720°/s; giữ yên rồi mới thả → không có đà */
  T.vy = fresh ? Math.max(-720, Math.min(720, (T.y - a[1]) / dt)) : 0; T.vp = fresh ? Math.max(-720, Math.min(720, (T.p - a[2]) / dt)) : 0;
  T.drag = null; T.mode = 'coast';
  try { T.st.releasePointerCapture(e.pointerId); } catch (x) { /* bỏ qua */ }
  if (e.pointerType === 'mouse') { T.hov = tiltIn(e); T.st.style.cursor = T.hov ? 'grab' : ''; }
  tiltKick();
}
function tiltKick() { if (!TILT.raf && TILT.st) { TILT.last = performance.now(); TILT.raf = requestAnimationFrame(tiltTick); } }
function tiltTick(t) {
  var T = TILT; T.raf = 0;
  if (!T.st || !T.st.isConnected || S.view !== 'ticket') { tiltCss(0, 0, false); T.st = null; return; }
  var dt = Math.min(.25, Math.max(0, (t - T.last) / 1000)), L = tiltLim(); T.last = t;   /* khung chậm vẫn đúng nhịp (bước con 8 ms) */
  var n = Math.max(1, Math.ceil(dt / .008)), h = dt / n;
  for (var i = 0; i < n; i++) tiltPhys(h, L, t);
  tiltRender(L, t);
  var moving = T.drag || T.hint || T.mode === 'coast' || t < T.settle || Math.abs(T.vy) + Math.abs(T.vp) > .3 || Math.abs(T.y - T.ty) + Math.abs(T.p - T.tp) > .01 || Math.abs(T.l - T.tl) + Math.abs(T.vl) > .002 || T.fx > .002;
  if (moving) T.raf = requestAnimationFrame(tiltTick);
  else { T.y = T.ty; T.p = T.tp; tiltRender(L, t); }
}
function tiltPhys(h, L, t) {
  var T = TILT, ty = 0, tp = 0;
  if (T.hov && !T.drag) { ty = T.hov.x * L.hy; tp = -T.hov.y * L.hp; }
  if (T.hint) { var u = (t - T.hint) / 1900; if (u >= 1 || T.touched) T.hint = 0; else ty += 9 * Math.sin(Math.PI * 2 * u) * Math.pow(1 - u, 1.4); }
  T.ty = ty; T.tp = tp; T.tl = T.drag ? 1 : 0;
  if (T.drag) { T.vy = T.vp = 0; }
  else if (T.mode === 'coast') {
    var dec = Math.exp(-h / .3);
    T.vy *= dec; T.vp *= dec;
    /* quá giới hạn: tường mềm kéo về */
    var oy = Math.abs(T.y) > L.dy ? T.y - (T.y < 0 ? -L.dy : L.dy) : 0, op = Math.abs(T.p) > L.dp ? T.p - (T.p < 0 ? -L.dp : L.dp) : 0;
    T.vy -= oy * 90 * h; T.vp -= op * 90 * h;
    T.y += T.vy * h; T.p += T.vp * h;
    /* hất mạnh: chặn cứng ở giới hạn + 22°, triệt đà ở đó (không dựng cạnh, không lật) */
    var my = L.dy + 22, mp = L.dp + 22;
    if (T.y > my) { T.y = my; if (T.vy > 0) T.vy = 0; } else if (T.y < -my) { T.y = -my; if (T.vy < 0) T.vy = 0; }
    if (T.p > mp) { T.p = mp; if (T.vp > 0) T.vp = 0; } else if (T.p < -mp) { T.p = -mp; if (T.vp < 0) T.vp = 0; }
    if (Math.abs(T.vy) < 2 && Math.abs(T.vp) < 2) { T.mode = ''; T.settle = t + 240; }
  } else if (t >= T.settle) {
    var k = T.hov ? 240 : 80, c = 2 * (T.hov ? .7 : .78) * Math.sqrt(k);
    T.vy += (k * (T.ty - T.y) - c * T.vy) * h; T.y += T.vy * h;
    T.vp += (k * (T.tp - T.p) - c * T.vp) * h; T.p += T.vp * h;
  }
  var kl = 140, cl = 2 * .85 * Math.sqrt(kl);
  T.vl += (kl * (T.tl - T.l) - cl * T.vl) * h; T.l += T.vl * h;
  /* giấy võng theo đà xoay */
  var sp = Math.min(1, Math.hypot(T.drag ? T.dvy : T.vy, T.drag ? T.dvp : T.vp) / 420);
  T.fx += (sp - T.fx) * Math.min(1, h * 9);
}
function tiltRender(L, t) {
  var T = TILT, K = window.TK3D;
  if (K && K.shown && K.rot && K.shown() >= 0) { tiltCss(0, 0, false); K.rot(T.y, T.p, Math.max(0, T.l), T.fx); }
  else tiltCss(T.y, T.p, true);
  if (t - T.emitT > 100 && (T.drag || Math.abs(T.y) + Math.abs(T.p) > .4)) {
    T.emitT = t;
    bobEmit('tilt', { el: tkCur(), x: T.y / L.dy, y: T.p / L.dp, v: Math.hypot(T.drag ? T.dvy : T.vy, T.drag ? T.dvp : T.vp) / 300 });
  }
}
/* bàn giao vé DOM ↔ WebGL: gỡ nghiêng CSS trước khi tk3d đo; xong thì áp góc hiện tại cho bản WebGL ngay */
function tiltHand(before) {
  if (before) { tiltCss(0, 0, false); return; }
  var K = window.TK3D, T = TILT;
  if (K && K.shown && K.rot && K.shown() >= 0 && (T.y || T.p || T.l)) K.rot(T.y, T.p, Math.max(0, T.l), T.fx);
}
function tiltCss(y, p, on) {
  var f = tkQ('#tkfit'); if (!f) return;
  if (on && (Math.abs(y) > .01 || Math.abs(p) > .01 || TILT.drag)) {
    f.classList.add('tilt'); f.style.setProperty('--tky', y.toFixed(3) + 'deg'); f.style.setProperty('--tkp', p.toFixed(3) + 'deg');
  } else if (f.classList.contains('tilt')) { f.classList.remove('tilt'); f.style.removeProperty('--tky'); f.style.removeProperty('--tkp'); }
}
/* vé DOM còn đang vào: CSS animation đang chạy / số buổi đang đếm lên */
function tkMoving(el) {
  var num = el.querySelector('.tk-big .num');
  if (num && num.textContent !== num.getAttribute('data-n')) return true;
  try { return el.getAnimations({ subtree: true }).some(function (a) { return a.playState === 'running' || a.pending; }); } catch (e) { return false; }
}
/* khung đổi (vừa khung, xoay màn, đổi cỡ) → tk3d đo lại; đổi desktop ↔ mobile → gắn sang vé kia, giữ dáng đang có */
function tk3dFit() {
  var T = window.TK3D; if (!T || S.view !== 'ticket' || !S.page) return;
  var b = T.el(), el = tkCur();
  if (!b || !el || !S.page.contains(b)) return;   /* chưa gắn / vé của trang cũ: tk3dGo lo */
  if (b === el) { T.refit(); return; }
  var p = T.shown();
  if (T.attach(el) && p >= 0) T.show(p, true);
}

/* ---------- mã vạch Code 128B (bảng chuẩn, đã đối chiếu python-barcode) ---------- */
var C128 = ('212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 ' +
  '221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 ' +
  '231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 ' +
  '314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 ' +
  '111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 ' +
  '114131 311141 411131 211412 211214 211232 2331112').split(' ');
function code128B(text) {
  var codes = [104], sum = 104;
  for (var i = 0; i < text.length; i++) { var v = text.charCodeAt(i) - 32; if (v < 0 || v > 95) v = 0; codes.push(v); sum += v * (i + 1); }
  codes.push(sum % 103); codes.push(106);
  var bars = [], x = 0;
  codes.forEach(function (c) { var p = C128[c]; for (var j = 0; j < p.length; j++) { var w = +p[j]; if (j % 2 === 0) bars.push([x, w]); x += w; } });
  return { bars: bars, width: x };
}
function barcodeSVG(text) {
  var c = code128B(text), d = c.bars.map(function (b) { return 'M' + b[0] + ' 0h' + b[1] + 'v1h-' + b[1] + 'z'; }).join('');
  return '<svg class="bc" viewBox="0 0 ' + c.width + ' 1" preserveAspectRatio="none" aria-hidden="true"><path fill="currentColor" d="' + d + '"/></svg>';
}

/* ---------- Thêm vào lịch (.ics) ---------- */
/* gấp dòng .ics ≤ 75 byte UTF-8 (RFC 5545), cắt theo ký tự trọn vẹn (code point), không cắt giữa một chữ có dấu */
function icsText(lines) {
  return lines.map(function (l) {
    var out = '', cur = '', bytes = 0;
    for (var i = 0; i < l.length;) {
      var c = l.codePointAt(i), ch = String.fromCodePoint(c), b = c < 0x80 ? 1 : c < 0x800 ? 2 : c < 0x10000 ? 3 : 4;
      i += ch.length;
      if (bytes + b > (out ? 74 : 75)) { out += (out ? '\r\n ' : '') + cur; cur = ''; bytes = 0; }
      cur += ch; bytes += b;
    }
    return out + (out ? '\r\n ' : '') + cur;
  }).join('\r\n') + '\r\n';
}
function icsEsc(s) { return String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n'); }
function icsDate(ms) { var d = new Date(ms); return d.getUTCFullYear() + pad2(d.getUTCMonth() + 1) + pad2(d.getUTCDate()) + 'T' + pad2(d.getUTCHours()) + pad2(d.getUTCMinutes()) + pad2(d.getUTCSeconds()) + 'Z'; }
function downloadBlob(blob, name) {
  var url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = name; a.rel = 'noopener'; document.body.appendChild(a); a.click();
  setTimeout(function () { a.remove(); URL.revokeObjectURL(url); }, 4000);
}
function icsTicket() {
  var st = S.st, me = st.me, m = st.mine, stamp = icsDate(now()), code = tkCode(), L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//B0DY Studio//Lich tap tuan//VI', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:B0DY · Lịch tập'];
  function ev(s, cancel) {
    var t = slotMs(s.date, +s.h);
    L.push('BEGIN:VEVENT', 'UID:' + m.code + '-' + s.date + '-' + pad2(+s.h) + '@booking.b0dy.studio', 'DTSTAMP:' + stamp, 'SEQUENCE:' + m.ver,
      'DTSTART:' + icsDate(t), 'DTEND:' + icsDate(t + HR), 'SUMMARY:' + icsEsc('B0DY · Buổi tập với coach ' + me.coach), 'LOCATION:B0DY Studio',
      'DESCRIPTION:' + icsEsc('Phiếu ' + code.lbl + '. Đổi lịch trước 12 giờ tại booking.b0dy.studio'), 'URL:https://booking.b0dy.studio/', 'STATUS:' + (cancel ? 'CANCELLED' : 'CONFIRMED'));
    if (!cancel) L.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsEsc('B0DY · Buổi tập lúc ' + hm(+s.h)), 'TRIGGER:-PT2H', 'END:VALARM');
    L.push('END:VEVENT');
  }
  var cur = {};
  m.sessions.forEach(function (s) { cur[s.date + '|' + s.h] = 1; if (s.st === 'on') ev(s, false); });
  (m.moves || []).forEach(function (x) { if (!cur[x.from.date + '|' + (+x.from.h)] && slotMs(x.from.date, +x.from.h) > now()) ev(x.from, true); });
  L.push('END:VCALENDAR');
  downloadBlob(new Blob([icsText(L)], { type: 'text/calendar;charset=utf-8' }), 'b0dy-lich-tuan-' + st.week.no + '-ban-' + m.ver + '.ics');
  toast('Đã tạo tệp lịch. Mở tệp để thêm vào lịch của máy.');
}
function icsRemind() {
  var w = S.st ? S.st.week : S.pub ? S.pub.week : weekCtx(now()), t = w.nextOpen;
  var L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//B0DY Studio//Lich tap tuan//VI', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'BEGIN:VEVENT', 'UID:mo-dat-w' + w.nextNo + '-' + t + '@booking.b0dy.studio', 'DTSTAMP:' + icsDate(now()), 'DTSTART:' + icsDate(t), 'DTEND:' + icsDate(t + 15 * 60e3),
    'SUMMARY:' + icsEsc('B0DY · Mở đặt lịch tuần ' + w.nextNo), 'DESCRIPTION:' + icsEsc('Đặt lịch tập tuần ' + w.nextNo + ' tại booking.b0dy.studio'), 'URL:https://booking.b0dy.studio/',
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsEsc('B0DY · Mở đặt lịch tuần ' + w.nextNo), 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'];
  downloadBlob(new Blob([icsText(L)], { type: 'text/calendar;charset=utf-8' }), 'b0dy-mo-dat-tuan-' + w.nextNo + '.ics');
  toast('Đã tạo lời nhắc. Mở tệp để thêm vào lịch của máy.');
}

/* ---------- Lưu về máy (ảnh PNG của phiếu) ----------
   Ảnh = đúng vé đang hiện (desktop: vé ngang #tkW · mobile: vé dọc #tkT), dáng phẳng như vé DOM lúc đứng yên: TK3D.snapshot() (tk3d.js)
   đo bố cục vé DOM rồi vẽ lại bằng canvas 2D — chữ, ô Acid, mã vạch, chữ B0DY, mép răng cưa, khía, lỗ kim, góc nghiêng, hai lớp bóng đổ —
   không cần WebGL. Không có tk3d.js / chụp lỗi → drawTicket() bên dưới (bố cục phiếu mobile vẽ tay — chỉ còn là dự phòng). */
var WMP = null;
function wmPaths() {
  if (WMP) return WMP;
  WMP = $$('#wordmark path').map(function (p) { return new Path2D(p.getAttribute('d')); });
  return WMP;
}
function drawTicket() {
  var st = S.st, me = st.me, w = st.week, ss = tkSessions(), by = {}, code = tkCode(), K = 3, M = 28, W = 361, Hm = 300, Hs = 180, Wc = W + M * 2, Hc = Hm + Hs + M * 2;
  ss.forEach(function (s) { by[s.date] = s; });
  var cv = document.createElement('canvas'); cv.width = Wc * K; cv.height = Hc * K;
  var c = cv.getContext('2d'); c.scale(K, K);
  c.fillStyle = '#FAFAFA'; c.fillRect(0, 0, Wc, Hc);
  /* giấy + bóng */
  var pa = new Path2D(), x0 = M, y0 = M, x1 = M + W, y1 = M + Hm + Hs, Y = M + Hm;
  pa.moveTo(x0, y0 + 4);
  var i, n = Math.round(W / 4);
  for (i = 1; i <= n; i++) pa.lineTo(x0 + W * i / n, y0 + (i < n && i % 2 ? 0.5 : 4));
  pa.lineTo(x1, y1 - 4);
  for (i = 1; i <= n; i++) pa.lineTo(x1 - W * i / n, y1 - (i < n && i % 2 ? 0.5 : 4));
  pa.closePath();
  c.save(); c.shadowColor = 'rgba(10,10,10,.10)'; c.shadowBlur = 22; c.shadowOffsetY = 12; c.fillStyle = '#FAFAFA'; c.fill(pa); c.restore();
  c.save(); c.shadowColor = 'rgba(10,10,10,.08)'; c.shadowBlur = 2; c.shadowOffsetY = 1; c.fillStyle = '#FAFAFA'; c.fill(pa); c.restore();
  c.fillStyle = '#FAFAFA'; c.fill(pa);
  /* khuyết + lỗ đục */
  c.save(); c.globalCompositeOperation = 'destination-out';
  c.beginPath(); c.arc(x0, Y, 11, 0, Math.PI * 2); c.arc(x1, Y, 11, 0, Math.PI * 2); c.fill();
  for (var px = x0 + 24; px <= x1 - 24; px += 9) { c.beginPath(); c.arc(px, Y, 2, 0, Math.PI * 2); c.fill(); }
  c.restore();
  c.save(); c.globalCompositeOperation = 'destination-over'; c.fillStyle = '#FAFAFA'; c.fillRect(0, 0, Wc, Hc); c.restore();
  /* nền ảnh cùng màu giấy → khuyết + lỗ đục sẽ biến mất; tô nhẹ phần bị đục (như bóng giấy lọt qua lỗ trên màn) */
  c.save(); c.clip(pa); c.fillStyle = 'rgba(10,10,10,.09)';
  c.beginPath(); c.arc(x0, Y, 11, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.arc(x1, Y, 11, 0, Math.PI * 2); c.fill();
  for (var qx = x0 + 24; qx <= x1 - 24; qx += 9) { c.beginPath(); c.arc(qx, Y, 2, 0, Math.PI * 2); c.fill(); }
  c.restore();
  var SW = '500 {s}px "SVN-Switzer", -apple-system, sans-serif', MO = '500 {s}px "JetBrains Mono", ui-monospace, monospace';
  function font(f, s) { c.font = f.replace('{s}', s); }
  function txt(t, x, y, f, s, col, ls, al) {
    font(f, s); c.fillStyle = col || '#0A0A0A'; c.textBaseline = 'alphabetic'; c.textAlign = al || 'left';
    if ('letterSpacing' in c) { c.letterSpacing = (ls || 0) + 'px'; c.fillText(t, x, y); c.letterSpacing = '0px'; return; }
    if (!ls) { c.fillText(t, x, y); return; }
    var xx = al === 'right' ? x - (c.measureText(t).width + ls * (t.length - 1)) : al === 'center' ? x - (c.measureText(t).width + ls * (t.length - 1)) / 2 : x;
    c.textAlign = 'left';
    for (var k = 0; k < t.length; k++) { c.fillText(t[k], xx, y); xx += c.measureText(t[k]).width + ls; }
  }
  var L = x0 + 20, R = x1 - 20, top = y0 + 26;
  /* đầu phiếu */
  c.save(); c.translate(L, top); c.scale(50 / 359, 16 / 115); c.fillStyle = '#0A0A0A'; wmPaths().forEach(function (p) { c.fill(p, 'evenodd'); }); c.restore();
  txt('PHIẾU TẬP', R, top + 10, MO, 10, '#0A0A0A', 0.8, 'right');
  txt(tkWeekLbl().toUpperCase(), R, top + 25, MO, 10, '#737373', 0.8, 'right');
  /* số buổi */
  txt(String(ss.length), L - 1, top + 108, SW, 80, '#0A0A0A', -3.2);
  font(SW, 80); var nw = c.measureText(String(ss.length)).width;
  txt('BUỔI', L + nw + 6, top + 100, MO, 20, '#0A0A0A', 0);
  /* hàng tuần */
  var ry = top + 136, cw = (W - 40 - 6 * 4) / 7;
  var od = offDays();
  tkDays().forEach(function (d, k) {
    var s = by[d], cx = L + k * (cw + 4), off = !s && od.indexOf(d) >= 0 || w.days.indexOf(d) < 0;
    txt(DOW[dowOf(d)], cx + cw / 2, ry + 9, MO, 9, off ? '#B0B0B0' : '#4A4A4A', 0.5, 'center');
    txt(d.slice(8), cx + cw / 2, ry + 25, MO, 11, off ? '#B0B0B0' : '#0A0A0A', 0, 'center');
    var by0 = ry + 32;
    c.beginPath(); if (c.roundRect) c.roundRect(cx, by0, cw, 28, 2); else c.rect(cx, by0, cw, 28);
    if (off) { c.fillStyle = '#EFEFEF'; c.fill(); }
    else if (s) { c.fillStyle = s.st === 'on' ? '#B1EA00' : '#F2F2F2'; c.fill(); txt(hm(s.h), cx + cw / 2, by0 + 18, MO, 9, s.st === 'on' ? '#0A0A0A' : '#737373', 0.5, 'center'); }
    else { c.fillStyle = '#FAFAFA'; c.fill(); c.strokeStyle = 'rgba(10,10,10,.10)'; c.lineWidth = 1; c.stroke(); }
  });
  /* coach · hội viên · gói */
  var iy = ry + 78;
  [['COACH', me.coach], ['HỘI VIÊN', me.short], ['GÓI', (me.pkg ? me.pkg + ' · ' : '') + me.kind]].reduce(function (x, kv) {
    txt(kv[0], x, iy + 9, MO, 9, '#737373', 0.5); txt(kv[1], x, iy + 28, SW, 16, '#0A0A0A', -0.16);
    font(SW, 16); return x + Math.max(c.measureText(kv[1]).width, 60) + 20;
  }, L);
  /* cuống */
  var sy = Y + 20;
  txt('LƯỢT ĐỔI CÒN', L + 1, sy + 9, MO, 9, '#737373', 0.5);
  txt(String(st.mine.changesLeft), L, sy + 50, MO, 44, '#0A0A0A', -1.3);
  txt('BÁO TRƯỚC KHI ĐỔI', L + 104, sy + 9, MO, 9, '#737373', 0.5);
  txt(LEAD / HR + 'H', L + 104, sy + 38, MO, 24, '#0A0A0A', -0.7);
  var bc = code128B(code.bar), bw = R - L, unit = bw / bc.width, by1 = sy + 71;
  c.fillStyle = '#0A0A0A'; bc.bars.forEach(function (b) { c.fillRect(L + b[0] * unit, by1, b[1] * unit, 40); });
  txt(code.lbl.toUpperCase(), L, by1 + 54, MO, 9, '#4A4A4A', 0.5);
  return cv;
}
/* khoá ảnh = loại vé đang hiện (desktop / mobile) + cỡ vé + mọi dữ liệu in trên vé → đổi cỡ màn / đổi lịch / "· MỚI" → vẽ lại.
   PNGC.p: lượt vẽ đang chạy (chuẩn bị sẵn lúc rảnh) — bấm lưu giữa chừng thì chờ chung, không vẽ hai lần. */
var PNGC = { key: '', blob: null, pk: '', p: null };
function pngKey() {
  var st = S.st, m = st.mine, me = st.me, tk = tkCur();
  return [desk() ? 'd' : 'm', tk ? tk.offsetWidth + 'x' + tk.offsetHeight : '-', m.code, m.ver, m.changesLeft, tkWeekLbl(), me.coach, me.short, me.pkg, me.kind,
    tkSessions().map(function (s) { return s.date + s.h + s.st + (s.fresh ? '*' : ''); }).join(','), offDays().join(',')].join('|');
}
/* vé đang hiện → canvas (TK3D.snapshot); không được (thiếu tk3d.js, vé chưa sẵn sàng, lỗi) → bản vẽ tay cũ */
function ticketCanvas() {
  var T = window.TK3D, tk = tkCur(), cv = null;
  if (T && T.snapshot && tk) { try { cv = T.snapshot(tk); } catch (e) { cv = null; } }
  return cv || drawTicket();
}
function makePng() {
  var key = pngKey();
  if (PNGC.key === key && PNGC.blob) return Promise.resolve(PNGC.blob);
  if (PNGC.pk === key && PNGC.p) return PNGC.p;
  /* chờ đủ hai phông (canvas vẽ chữ bằng phông đã nạp; vé DOM cũng dàn lại theo phông thật) */
  var fonts = document.fonts && document.fonts.load ? Promise.all([document.fonts.load('500 16px "SVN-Switzer"'), document.fonts.load('500 16px "JetBrains Mono"')])
    .then(function () { return document.fonts.ready; }).catch(function () {}) : Promise.resolve();
  var p = fonts.then(function () {
    var k = pngKey(), cv = ticketCanvas();   /* khoá theo đúng lúc vẽ (dữ liệu / cỡ vé có thể đã đổi trong lúc chờ phông) */
    return new Promise(function (res, rej) {
      cv.toBlob(function (b) { cv.width = cv.height = 0; if (b) { PNGC.key = k; PNGC.blob = b; res(b); } else rej(new Error('png')); }, 'image/png');
    });
  });
  PNGC.pk = key; PNGC.p = p;
  function done() { if (PNGC.p === p) { PNGC.p = null; PNGC.pk = ''; } }
  p.then(done, done);
  return p;
}
function savePng() {
  var name = 'b0dy-phieu-tuan-' + S.st.week.no + '-ban-' + S.st.mine.ver + '.png';
  var ready = PNGC.key === pngKey() && PNGC.blob;
  function deliver(blob) {
    var file = typeof File === 'function' ? new File([blob], name, { type: 'image/png' }) : null;
    if (file && navigator.canShare && !desk() && navigator.canShare({ files: [file] })) {
      navigator.share({ files: [file], title: 'Phiếu tập B0DY' }).catch(function (e) { if (!e || e.name !== 'AbortError') downloadBlob(blob, name); });
    } else { downloadBlob(blob, name); toast('Đã lưu ảnh phiếu.'); }
  }
  if (ready) { deliver(PNGC.blob); return; }
  makePng().then(deliver, function () { toast('Chưa tạo được ảnh. Thử lại sau.'); });
}

/* ============================== GÓI 1:2 · TẬP ĐÔI (mời bạn · nhận lời · từ chối) ============================== */
/* Dòng "Tập đôi" trên màn phiếu: lời mời gửi mình (ưu tiên) · bạn được mình mời đã từ chối → "Mời bạn khác" (mở thẳng phần chọn người
   của buổi đó) · số buổi đang chờ bạn → "Mời bạn" · đã tập đôi cả tuần. Bấm → bảng Tập đôi */
function pairLineHTML() {
  var d = duoSt(); if (!d || !S.st) return '';
  var up = upcoming(), iv = (d.invIn || [])[0];
  if (iv) return '<button class="prl inv w" type="button" data-a="pairs"' + BEAM + '>' + pcIn('pair', 'prl-t', iv.from + ' mời bạn tập cùng', dShort(iv.date).split(' ')[0] + ' ' + hm(iv.h), 'Xem') + '</button>';
  if (!up.length) return '';
  var paired = up.filter(function (x) { return pairName(x.date, x.h); }), wait = up.filter(function (x) { return !pairName(x.date, x.h); });
  var no = wait.slice().sort(byDate).filter(function (x) { return invOutOf(x).st === 'no' && canInvite(x); })[0];
  if (no) return '<button class="prl w" type="button" data-a="pairs" data-d="' + esc(no.date) + '" data-h="' + esc(no.h) + '"' + BEAM + '>' +
    pcIn('pair', 'prl-t', declinedTxt(invOutOf(no).to), dShort(no.date).split(' ')[0] + ' ' + hm(no.h), 'Mời bạn khác') + '</button>';
  var names = []; paired.forEach(function (x) { var n = pairName(x.date, x.h); if (names.indexOf(n) < 0) names.push(n); });
  var txt = wait.length ? wait.length + ' buổi đang chờ ghép nhóm' : 'Tập đôi cả ' + paired.length + ' buổi',
    sub = wait.length ? (paired.length ? paired.length + ' buổi tập đôi' : '') : 'cùng ' + names.join(', ');
  var ask = wait.some(canInvite);
  return '<button class="prl' + (sub ? ' w' : '') + '" type="button" data-a="pairs"' + (ask ? BEAM : '') + '>' + pcIn('pair', 'prl-t', txt, sub, ask ? 'Mời bạn' : '') + '</button>';
}
/* dòng dưới tiêu đề phiếu: Tập đôi (gói 1:2) + nhịp gói */
function prLineHTML() { return pairLineHTML() + paceLineHTML(); }
function updatePairLine() {
  var el = S.view === 'ticket' && S.page ? S.page.querySelector('#prLine') : null; if (!el) return;
  var t = document.createElement('div'), c = el.cloneNode(true); t.innerHTML = prLineHTML();
  $$('.hq', c).forEach(function (x) { x.remove(); });      /* lớp hào quang + lớp chạy (swap · bm-now) do trang thêm lúc chạy — không tính khi so */
  $$('.swap, .bm-now', c).forEach(function (x) { x.classList.remove('swap', 'bm-now'); });
  if (t.innerHTML === c.innerHTML) return;                  /* so qua cùng bộ tuần tự hoá của trình duyệt — cùng nội dung: giữ nguyên thẻ, tia chạy tiếp */
  var had = !!el.firstElementChild, h0 = el.offsetHeight;
  el.innerHTML = t.innerHTML;
  /* đổi trạng thái tại chỗ: chữ mờ vào nhẹ · hào quang đang chạy thì chạy tiếp từ đúng mốc (beamScan: cùng chỗ → .bm-now) */
  if (had && el.firstElementChild) el.firstElementChild.classList.add('swap');
  if (!had !== !el.firstElementChild || el.offsetHeight !== h0) { tkFit(true); tkPaper(); }   /* dòng hiện / ẩn / xuống dòng → cao khung phiếu đổi: đo lại */
}
/* lời mời mình gửi ở buổi x: {to: tên gọi người được mời, st: 'wait' | 'no' (đã từ chối)} · chưa mời → {} */
function invOutOf(x) { var d = duoSt(), io = d && d.invOut ? d.invOut[x.date + '|' + x.h] : null; return io || {}; }
function declinedTxt(who) { return (who || 'Bạn ấy') + ' đã từ chối tham gia'; }
/* buổi đang lẻ còn mời được: khung còn tới và người khác còn đặt được (như máy chủ: lead của tuần) */
function canInvite(x) {
  var t = slotMs(x.date, x.h), n = now();
  return !!duoSt() && !pairName(x.date, x.h) && coachAt(x.date, x.h) === '' && duoSt().duoHours.indexOf(x.h) >= 0 && t > n && !(S.st.week.lead && t - n < LEAD);
}
/* bảng Tập đôi (ngăn kéo desktop · cửa sổ mobile): lời mời cho mình · từng buổi 1:2 của mình (tập đôi cùng ai / chờ / đã mời) · chọn người để mời */
function pairsHTML(isSheet) {
  var d = duoSt(), st = S.st; if (!d || !st) return '';
  var idT = isSheet ? 'sheetT' : 'drawerT', pick = S.invPick;
  var h = (isSheet ? '<div class="sh-grip" data-a="closesheet"><i></i></div>' : '') +
    '<div class="' + (isSheet ? 'sh-h' : 'dr-h') + '"><h2 id="' + idT + '">Tập đôi tuần ' + esc(st.week.no) + '</h2><button class="ib' + (isSheet ? ' ib-32' : '') + '" type="button" data-a="' + (isSheet ? 'closesheet' : 'closedrawer') + '" aria-label="Đóng">' + ico('close') + '</button></div>' +
    '<p class="pr-sub">Coach ' + esc(st.me.coach) + (duoAll() ? (offSt() ? ' · ban ngày ' + esc(offRange()) : '') : ' · khung ghép ' + esc(bookHours().map(pad2).join(' · '))) + '</p>';
  var busyA = DUO.busy ? ' disabled aria-busy="true"' : '';
  if (d.invIn && d.invIn.length) {
    h += '<div class="dr-sec"><span class="k">Lời mời cho bạn</span><div class="pr-list">' + d.invIn.map(function (x) {
      return '<div class="pr-row inv"><div class="pr-l"><span class="pr-t">' + esc(dShort(x.date) + ' · ' + hm(x.h)) + '</span><span class="pr-s">' + esc(x.from) + ' mời bạn tập cùng</span></div>' +
        '<div class="pr-a"><button class="btn btn-s ' + (pick ? 'btn-toi' : 'btn-chinh') + '" type="button" data-a="invok" data-d="' + esc(x.date) + '" data-h="' + esc(x.h) + '"' + busyA + '><span>Tập cùng</span></button>' +
        '<button class="btn btn-s btn-phu" type="button" data-a="invno" data-d="' + esc(x.date) + '" data-h="' + esc(x.h) + '"' + busyA + '><span>Không, cảm ơn</span></button></div></div>';
    }).join('') + '</div></div>';
  }
  var up = upcoming().slice().sort(byDate);
  h += '<div class="dr-sec"><span class="k">Buổi 1:2 của bạn</span><div class="pr-list">';
  if (!up.length) h += '<p class="pr-empty">Chưa có buổi nào sắp tới.</p>';
  up.forEach(function (x) {
    var pn = pairName(x.date, x.h), io = d.invOut ? d.invOut[x.date + '|' + x.h] : null, can = canInvite(x);
    var stx = pn ? 'Tập đôi cùng ' + pn : io ? (io.st === 'no' ? declinedTxt(io.to) : 'Đã mời ' + io.to + ' · chờ trả lời') : coachAt(x.date, x.h) === '' ? 'Chờ người ghép · buổi vẫn diễn ra' : 'Coach đã có lịch khác ở khung này';
    var open = pick && pick.date === x.date && +pick.h === x.h;
    h += '<div class="pr-row' + (pn ? ' on' : '') + '"><div class="pr-l"><span class="pr-t">' + esc(dShort(x.date) + ' · ' + hm(x.h)) + '</span><span class="pr-s">' + esc(stx) + '</span></div>' +
      (can && !open ? '<div class="pr-a"><button class="btn btn-s ' + (io && io.st !== 'no' ? 'btn-phu' : 'btn-toi') + '" type="button" data-a="invpick" data-d="' + esc(x.date) + '" data-h="' + esc(x.h) + '"' + busyA + '><span>' + (!io ? 'Mời bạn' : io.st === 'no' ? 'Mời bạn khác' : 'Đổi người') + '</span></button></div>' : '') + '</div>';
    if (open) {
      /* bạn gói ban ngày (máy chủ gửi hours) chỉ mời được vào khung trong gói của họ */
      var all = d.peers || [], peers = all.filter(function (q) { return !Array.isArray(q.hours) || q.hours.indexOf(x.h) >= 0; });
      h += '<div class="pr-pick"><p class="pr-q" id="prQ">Mời một bạn cùng coach tập ' + esc(dShort(x.date) + ' ' + hm(x.h)) + '</p>' +
        (peers.length ? '<div class="pr-opts" role="radiogroup" aria-labelledby="prQ">' + peers.map(function (q) {
          var on = pick.sel === q.id;
          return '<button class="pr-opt' + (on ? ' on' : '') + '" type="button" role="radio" aria-checked="' + (on ? 'true' : 'false') + '" data-a="invsel" data-id="' + esc(q.id) + '"><i class="rd"></i><span>' + esc(q.short) + '</span></button>';
        }).join('') + '</div>' : '<p class="pr-empty">' + (all.length ? 'Chưa có bạn 1:2 cùng coach tập được khung ' + hm(x.h) + '.' : 'Coach ' + esc(st.me.coach) + ' chưa có khách 1:2 nào khác.') + '</p>') +
        '<div class="pr-pa"><button class="btn btn-m btn-chinh" type="button" data-a="invsend"' + (pick.sel && !DUO.busy ? '' : ' disabled') + '><span>' + (DUO.busy ? 'Đang gửi…' : 'Gửi lời mời') + '</span></button>' +
        (io && io.st !== 'no' ? '<button class="btn btn-m btn-phu" type="button" data-a="invcancel"' + busyA + '><span>Huỷ lời mời</span></button>' : '<button class="btn btn-m btn-phu" type="button" data-a="invpickoff"><span>Để sau</span></button>') + '</div></div>';
    }
  });
  h += '</div></div><p class="pr-note">Người được mời sẽ thấy lời mời khi mở trang đặt lịch. Chưa có bạn thì buổi vẫn diễn ra. Dời một buổi đang chờ Ghép vào buổi Ghép khác sẽ không bị tính lượt đổi.</p>';
  return h;
}
var DUO = { busy: false };
/* pick: mở sẵn phần chọn người của một buổi (dòng "… đã từ chối tham gia · Mời bạn khác" trên phiếu) */
function openPairs(pick) {
  if (!duoSt()) return;
  S.invPick = pick || null;
  if (!desk()) { openSheet({ pairs: true }); return; }
  var dr = $('#drawer'); LASTF = document.activeElement;
  dr.innerHTML = pairsHTML(false); dr._pairs = true; dr.classList.remove('rr', 'pq'); dr.hidden = false; dr.classList.remove('out'); void dr.offsetWidth; dr.classList.add('on'); scrimOn(true); appInert();
  setTimeout(function () { var b = dr.querySelector('[data-a="closedrawer"]'); if (b) b.focus(); }, 40);
}
/* vẽ lại bảng Tập đôi đang mở (sau khi đổi lựa chọn / máy chủ trả state mới); giữ tiêu điểm ở nút cùng loại nếu có */
function renderPairs(focusSel) {
  var dr = $('#drawer'), sh = $('#sheet'), host = null, sheet = false;
  if (dr && !dr.hidden && dr._pairs) host = dr;
  else if (sh && !sh.hidden && S.sheetN && S.sheetN.pairs) { host = sh; sheet = true; }
  if (!host) return;
  if (!duoSt()) { if (sheet) closeSheet(true); else closeDrawer(true); return; }
  var top = host.scrollTop, keep = host.contains(document.activeElement) ? focusKey(document.activeElement) : '';
  host.classList.add('rr');                        /* vẽ lại tại chỗ: không chạy lại hiệu ứng trồi lên */
  host.innerHTML = pairsHTML(sheet);
  host.scrollTop = top;
  /* tiêu điểm: nút được chỉ định · không thì nút cùng hành động + cùng khung như trước khi vẽ lại · không thì nút đóng */
  var f = [focusSel, keep, '.sh-h [data-a],.dr-h [data-a]'].map(function (q) { return q ? host.querySelector(q) : null; }).filter(function (x) { return x && !x.disabled; })[0];
  if (f) try { f.focus({ preventScroll: true }); } catch (e) { f.focus(); }
}
function focusKey(el) {
  if (!el || !el.dataset || !el.dataset.a) return '';
  var q = function (v) { return window.CSS && CSS.escape ? CSS.escape(v) : String(v).replace(/["\\]/g, ''); };
  var s = '[data-a="' + q(el.dataset.a) + '"]';
  ['d', 'h', 'id'].forEach(function (k) { if (el.dataset[k] !== undefined) s += '[data-' + k + '="' + q(el.dataset[k]) + '"]'; });
  return s;
}
function duoErr(r) {
  var e = r && r.error, w = r && r.why;
  if (e === 'da_ghep') return 'Buổi này vừa có bạn vào tập cùng.';
  if (e === 'qua_luot_moi') return 'Tuần này bạn đã mời nhiều lần. Nhờ coach nhắn giúp nhé.';
  if (e === 'he_thong_ban' || e === 'loi_he_thong') return 'Hệ thống đang bận. Thử lại sau vài giây.';
  if (e === 'unknown_action') return 'Máy chủ chưa nhận lời mời. Thử lại sau.';
  if (w === 'nguoi_moi') return 'Không mời được người này.';
  if (w === 'duoi_12h' || w === 'qua') return 'Buổi này đã quá gần giờ tập.';
  if (w === 'dong_dat') return 'Lịch tuần này đã đóng. Lịch tuần sau mở lúc 06:00 Chủ Nhật.';
  if (w === 'khong_co_buoi') return 'Buổi này không còn trong phiếu.';
  return 'Chưa gửi được. Thử lại.';
}
/* lời mời / từ chối: lệnh ghi nhỏ, máy chủ tự bỏ qua nếu gửi lại trùng (mời lại đúng người, từ chối lần hai) → mỗi lần bấm một mã yêu cầu mới */
function duoCall(action, body, okMsg, focusSel) {
  if (DUO.busy || S.sending || !S.st) return;
  DUO.busy = true; bumpGen(); renderPairs();
  var g = S.gen;
  call(action, Object.assign({ tok: TOK.get(), rid: rid(), week: S.st.week.key }, body), T_WRITE).then(function (r) {
    DUO.busy = false;
    if (g !== S.gen) return;                              /* đã đăng xuất / gửi lệnh khác: phản hồi này cũ */
    S.net = false;
    var e = r && r.error;
    if (e === 'het_phien' || e === 'het_goi') { closeSheet(true); closeDrawer(true); signedOut(e); return; }
    if (r && r.ok) { S.invPick = null; toast(okMsg()); bobReact('nod'); }
    else toast(duoErr(r));
    if (r && r.auth && r.week) duoState(r, r.ok ? focusSel : ''); else renderPairs();
  }, function () {
    DUO.busy = false;
    if (g !== S.gen) return;
    toast('Chưa gửi được. Kiểm tra mạng rồi thử lại.');
    renderPairs();
  });
}
/* state mới sau mời / từ chối: phiếu cùng bản → chỉ vẽ lại dòng Tập đôi; còn lại đi đúng đường của một lần làm mới (đổi màn nếu cần) */
function duoState(r, focusSel) {
  var prev = S.st;
  S.lastFetch = Date.now();
  if (S.view === 'ticket' && prev && r.mode === 'ticket' && r.week.key === prev.week.key && r.mine && r.mine.ver === prev.mine.ver) { S.st = cleanSt(r); saveSt(); updatePairLine(); }
  else applyAuthed(r, true);
  renderPairs(focusSel);
}
function sendInvite(to) {
  var pk = S.invPick; if (!pk) return;
  var peer = to ? ((duoSt().peers || []).filter(function (q) { return q.id === to; })[0] || {}) : null;
  duoCall('lt_invite', { date: pk.date, h: +pk.h, to: to || '' }, function () {
    return to ? 'Đã mời ' + (peer.call || peer.short || 'bạn') + '. Bạn ấy sẽ thấy lời mời khi mở trang đặt lịch.' : 'Đã huỷ lời mời.';
  }, '[data-a="invpick"][data-d="' + pk.date + '"][data-h="' + (+pk.h) + '"]');
}
function declineInvite(d, h) {
  var iv = invFor(d, h), who = iv ? iv.from : '';
  duoCall('lt_decline', { date: d, h: +h }, function () { return who ? 'Đã báo ' + who + ' là bạn chưa tham gia được.' : 'Đã báo bạn ấy.'; });
}
/* "Tập cùng":
   · chưa có phiếu (hoặc đang thêm buổi / còn thêm được buổi mà ngày đó trống) → chọn khung đó ở bảng đặt lịch (thay lựa chọn cùng ngày)
   · ngày đó đã có buổi đang chờ, còn ≥ 12 giờ → đổi lịch, chọn sẵn buổi đó → khung mời (Ghép, không tính lượt)
   · còn lại → đổi lịch với khung mời chọn sẵn; chỉ một buổi dời được tới đó thì chọn sẵn luôn */
function acceptInvite(d, h) {
  var st = S.st; if (!st) return;
  var slot = { date: d, h: +h }, iv = invFor(d, h), nm = waitName(d, h) || (iv ? iv.from : '') || 'bạn ấy';
  var day = dShort(d).split(' ')[0], at = day + ' ' + hm(slot.h);
  closeSheet(true); closeDrawer(true);
  if (why(d, slot.h, leadBook())) { toast(at + ' không còn đặt được.'); return; }
  var same = st.mode === 'ticket' ? sessOn(d) : null;
  var add = st.mode === 'ticket' && !same && st.limits.add > 0;
  if (st.mode === 'book' || add) {
    var inAdd = S.view === 'book' && S.addMode;
    var picks = st.mode === 'book' || inAdd ? S.picks.slice() : [];
    var rp = picks.filter(function (x) { return x.date === d; })[0], mx = add ? st.limits.add : st.limits.max;
    if (rp && sameSlot(rp, slot)) { toast('Đã chọn ' + at + ' tập cùng ' + nm + '.'); return; }
    if (!rp && picks.length >= mx) { toast('Bạn đã chọn đủ ' + mx + ' buổi. Bỏ một buổi để tập cùng ' + nm + ' ' + at + '.'); return; }
    picks = picks.filter(function (x) { return x.date !== d; }); picks.push(slot); picks.sort(byDate);
    S.picks = picks; S.gone = S.gone.filter(function (x) { return x.date !== d; }); S.notice = null;
    if (add && !inAdd) { S.addMode = true; S.gone = []; go('book', 'fwd', { push: true }); }
    else if (S.view === 'book') updateBook(); else go('book', 'fwd');
    toast((rp ? 'Đã đổi ' + day + ' sang ' + hm(slot.h) : 'Đã chọn ' + at) + ' tập cùng ' + nm + '.' + (st.mode === 'book' && picks.length < st.limits.min ? ' Chọn thêm buổi rồi đặt lịch.' : ''));
    return;
  }
  if (same) {
    var free = same.st === 'on' && slotMs(same.date, same.h) - now() >= LEAD;
    if (free && toOk(same, slot)) { S.chg = { from: { date: same.date, h: same.h }, to: slot, keep: true }; S.notice = null; go('change', 'fwd', { push: true }); return; }
    toast(pairName(same.date, same.h) ? day + ' bạn đã tập đôi lúc ' + hm(same.h) + ' · mỗi ngày tối đa 1 buổi.'
      : same.st === 'on' && !free ? 'Buổi ' + day + ' ' + hm(same.h) + ' đã dưới 12 giờ nên không dời được.'
      : day + ' bạn đã có buổi ' + hm(same.h) + ' · mỗi ngày tối đa 1 buổi.');
    return;
  }
  if (why(d, slot.h, LEAD)) { toast(at + ' còn dưới 12 giờ nên không dời sang được.'); return; }
  var c = changeable().filter(function (f) { return toOk(f, slot); });
  if (!c.length) { toast(st.mine.changesLeft > 0 ? 'Không còn buổi nào dời được sang ' + at + '.' : 'Hết lượt đổi tuần này · bạn chỉ có thể dời buổi đang chờ ghép sang nhóm khác.'); return; }
  S.chg = { from: c.length === 1 ? { date: c[0].date, h: c[0].h } : null, to: slot, keep: true }; S.notice = null;
  go('change', 'fwd', { push: true });
}

/* ============================== NGĂN KÉO (desktop) · CỬA SỔ CHI TIẾT (mobile) ============================== */
var LASTF = null;
function infoHTML(isSheet) {
  var st = S.st, me = st ? st.me : null, idT = isSheet ? 'sheetT' : 'drawerT';
  var rows = me ? [['Coach', me.coach], ['Gói', (me.pkg ? me.pkg + ' · ' : '') + me.kind], ['Còn lại', me.left + ' buổi'], ['Hết hạn', me.exp ? yy(me.exp) : '—']] : [];
  if (me && offSt()) rows.splice(2, 0, ['Khung giờ', 'Ban ngày · ' + offRange()]);        /* gói ban ngày (cột "Khung giờ" của BA) */
  return (isSheet ? '<div class="sh-grip" data-a="closesheet"><i></i></div>' : '') +
    '<div class="' + (isSheet ? 'sh-h' : 'dr-h') + '"><h2 id="' + idT + '">Gói & luật đặt lịch</h2><button class="ib' + (isSheet ? ' ib-32' : '') + '" type="button" data-a="' + (isSheet ? 'closesheet' : 'closedrawer') + '" aria-label="Đóng">' + ico('close') + '</button></div>' +
    (me ? '<div class="dr-sec"><span class="k">Gói của bạn</span><div class="dr-rows">' + rows.map(function (r) { return '<div class="dr-row"><span class="k">' + esc(r[0]) + '</span><span class="v">' + esc(r[1]) + '</span></div>'; }).join('') + '</div></div>' : '') +
    (isSheet ? '' : '<div class="dr-fill"></div>') +
    '<div class="dr-sec"><span class="k">Luật đặt lịch</span>' + rulesOf().map(function (r, i) { return '<div class="rule"><span class="no">' + pad2(i + 1) + '</span><p>' + esc(r) + '</p></div>'; }).join('') + '</div>';
}
function scrimOn(on) {
  var s = $('#scrim');
  if (on) { s.classList.toggle('toi', WIN.on || YE.on); s.hidden = false; void s.offsetWidth; s.classList.add('on'); }   /* cửa sổ nhịp tập: nền tối */
  else { s.classList.remove('on'); setTimeout(function () { if (!s.classList.contains('on')) s.hidden = true; }, 330); }
}
/* ngăn kéo / cửa sổ đang mở: trang phía sau inert (Tab không ra khỏi cửa sổ, trình đọc màn hình không đọc trang sau) */
function appInert() {
  var sh = $('#sheet'), d = $('#drawer');
  $('#app').inert = !!(WIN.on || YE.on || (!sh.hidden && sh.classList.contains('on')) || (!d.hidden && d.classList.contains('on')));
  try { beamHold($('#app').inert); } catch (e) { /* hào quang là trang trí: không bao giờ chặn mở / đóng cửa sổ */ }
}
function openDrawer() {
  if (!desk()) { openSheet({ info: true }); return; }
  var d = $('#drawer'); LASTF = document.activeElement;
  d.innerHTML = infoHTML(false); d._pairs = false; d.classList.remove('rr', 'pq'); d.hidden = false; d.classList.remove('out'); void d.offsetWidth; d.classList.add('on'); scrimOn(true); appInert();
  setTimeout(function () { var b = d.querySelector('[data-a="closedrawer"]'); if (b) b.focus(); }, 40);
}
function closeDrawer(instant) {
  var d = $('#drawer'); if (d.hidden) return;
  d.classList.add('out'); d.classList.remove('on'); scrimOn(false); appInert();
  setTimeout(function () { if (!d.classList.contains('on')) { d.hidden = true; d.classList.remove('out'); } }, instant ? 0 : 260);
  if (LASTF && LASTF.focus && !instant) try { LASTF.focus({ preventScroll: true }); } catch (e) { /* bỏ qua */ }
}
function sheetHTML(n) {
  if (n.info) return infoHTML(true);
  if (n.pairs) return pairsHTML(true);
  var sx = n.sheet || { title: n.title, body: n.body };
  /* nút chữ cuối cửa sổ: lời hẹn riêng (E04) · "Đóng" khi đang chờ gửi lại · còn lại dẫn sang Gói & luật (dòng gói trên màn bị thông báo thay chỗ) */
  var tail = sx.later ? '<button class="btn btn-chu cm" type="button" data-a="closesheet"><span class="bt">' + esc(sx.later) + '</span></button>'
    : n.resend ? '<button class="btn btn-chu cm" type="button" data-a="closesheet"><span class="bt">Đóng</span></button>'
    : '<button class="btn btn-chu cm" type="button" data-a="info">' + ico('info') + '<span class="bt">Gói & luật đặt lịch</span></button>';
  return '<div class="sh-grip" data-a="closesheet"><i></i></div><div class="sh-h"><h2 id="sheetT">' + esc(sx.title) + '</h2><button class="ib ib-32" type="button" data-a="closesheet" aria-label="Đóng">' + ico('close') + '</button></div>' +
    (sx.body ? '<p class="sh-b">' + esc(sx.body) + '</p>' : '') +
    (n.type === 'pace' || n.type === 'paceq' ? '<div class="sh-pc">' + paceChart(n.pace, 'pc-s') + paceLegend(n.pace) + '</div>' : '') +
    (n.sugs && n.sugs.length ? '<div class="sh-act"><span class="lbl">' + esc(sx.label || '') + '</span><div class="row">' + n.sugs.map(function (s) { return '<button class="btn btn-m btn-phu" type="button" data-a="sug" data-d="' + esc(s.date) + '" data-h="' + esc(s.h) + '">' + esc(hm(s.h)) + '</button>'; }).join('') + '</div></div>' : '') +
    (n.resend ? '<button class="btn btn-m btn-chinh" type="button" data-a="resend"><span>Gửi lại</span>' + ico('right') + '</button>' : '') +
    (n.acts && n.acts.length ? '<div class="sh-two">' + n.acts.map(function (x) { return '<button class="btn btn-m ' + (x.main ? 'btn-chinh' : 'btn-phu') + '" type="button" data-a="' + esc(x.a) + '" data-d="' + esc(x.d) + '" data-h="' + esc(x.h) + '"><span>' + esc(x.label) + '</span></button>'; }).join('') + '</div>' : '') +
    (n.type === 'paceq' ? '' : '<div>' + tail + '</div>');
}
function sheetFocus(sh) { var b = sh.querySelector('.sh-h [data-a="closesheet"]'); if (b) try { b.focus({ preventScroll: true }); } catch (e) { b.focus(); } }
function openSheet(n) {
  var sh = $('#sheet'), open = !sh.hidden && sh.classList.contains('on');
  S.sheetN = n;
  if (open) {   /* đang mở: đổi nội dung tại chỗ (mờ chéo), giữ màn che */
    fadeSwap(sh, function () { sh.innerHTML = sheetHTML(n); paceSync(); sheetFocus(sh); }, 'sheet');
    return;
  }
  LASTF = document.activeElement;
  sh.innerHTML = sheetHTML(n);
  paceSync();
  sh.hidden = false; sh.classList.remove('out', 'drag'); sh.style.transform = ''; void sh.offsetWidth; sh.classList.add('on'); scrimOn(true); appInert();
  setTimeout(function () { sheetFocus(sh); }, 40);
}
function closeSheet(instant) {
  var sh = $('#sheet'); if (sh.hidden) return;
  S.sheetN = null;
  sh.classList.add('out'); sh.classList.remove('on'); sh.style.transform = ''; scrimOn(false); appInert();
  setTimeout(function () { if (!sh.classList.contains('on')) { sh.hidden = true; sh.classList.remove('out'); } }, instant ? 0 : 260);
  if (LASTF && LASTF.focus && !instant && document.contains(LASTF)) try { LASTF.focus({ preventScroll: true }); } catch (e) { /* bỏ qua */ }
}
/* kéo cửa sổ xuống để đóng */
(function () {
  var sh = $('#sheet'), y0 = 0, dy = 0, t0 = 0, drag = false;
  sh.addEventListener('pointerdown', function (e) { if (sh.scrollTop > 0 || e.target.closest('button:not(.sh-grip)')) return; y0 = e.clientY; dy = 0; t0 = performance.now(); drag = true; });
  sh.addEventListener('pointermove', function (e) { if (!drag) return; dy = Math.max(0, e.clientY - y0); if (dy > 4) { sh.classList.add('drag'); sh.style.transform = 'translateY(' + dy + 'px)'; } });
  function end() { if (!drag) return; drag = false; sh.classList.remove('drag'); var v = dy / Math.max(1, performance.now() - t0); if (dy > 90 || v > .6) closeSheet(); else sh.style.transform = ''; }
  sh.addEventListener('pointerup', end); sh.addEventListener('pointercancel', end);
})();

/* ============================== CỬA SỔ NHỊP TẬP (chủ studio duyệt bản mẫu + câu chữ 27/12) ==============================
   Khách đang tập chậm mở trang → cửa sổ "mực dâng": khung = số buổi còn lại, phần Mực = số buổi dư nếu giữ nhịp cũ, B0B đứng trên mặt mực.
   Máy chủ (lt_pace · worker/src/core.js · paceWin) quyết định có mở không và so với lần xem trước; trang tính mức độ, câu chữ, hình.
     · mức: Hơi chậm (dư dưới 25 % số buổi còn lại) · Chậm (25–60 %) · Quá chậm (trên 60 %) · Không kịp nữa (tập WMAX buổi mỗi tuần vẫn dư ≥ 2)
     · kind: first · worse · same · better · ok (hết dư, hiện một lần) · still: hôm nay đã mở rồi → đứng yên ở kết quả, không diễn lại
   Mở mỗi lần vào trang (đăng nhập, mở lại, quay lại tab sau ≥ WIN_AWAY), chỉ trên bảng đặt chưa chọn gì hoặc phiếu thường, không che việc
   đang làm (lệnh chờ gửi, ngăn kéo đang mở). Đã đặt đủ số buổi cần của tuần → không mở, trừ tin vui chưa báo.
   Không có dữ liệu (mất mạng, Apps Script, máy chủ cũ trả unknown_action) → không có cửa sổ, trang như trước. Lỗi ở đây không chạm tới đặt lịch. */
var WIN_LATE = 6000, WIN_AWAY = 30 * 60e3, WIN_IN = 420, NBSP = '\u00a0';
var WIN = { on: false, d: null, q: 0, t0: 0, fresh: false, away: 0, openT: 0, m: null, k: 0, pv: false, y: 0, H: 0, lim: 0, tagA: 0, tagB: 0, raf: 0, end: null, tm: [], bob: null, back: null };
var WIN_KIND = { first: 1, worse: 1, same: 1, better: 1, ok: 1 };
/* hỏi máy chủ; trả lời muộn / của phiên khác thì bỏ */
function winAsk() {
  var tok = TOK.get(), q = ++WIN.q;
  WIN.d = null; YE.d = null; WIN.t0 = Date.now();
  if (API_SLOW || !tok) return;
  call('lt_pace', { tok: tok }).then(function (r) {
    if (q !== WIN.q || tok !== TOK.get()) return;
    WIN.d = r && r.ok ? r.win || null : null;
    YE.d = YE.ask = r && r.ok && r.ye && r.ye.coach ? r.ye : null;
    winTry();
  }, function () {                                                        /* không có dữ liệu thì không có cửa sổ nhịp tập; khách chưa chấm điểm thì vẫn hỏi */
    if (q === WIN.q && tok === TOK.get() && YE.ask) { YE.d = YE.ask; winTry(); }
  });
}
/* đủ hai thứ: dữ liệu cửa sổ + state vừa lấy từ máy chủ (không mở theo bản lưu trên máy, có thể đã cũ) */
function winTry() {
  if (YE.on || YE.wait) return;
  if (YE.d) { yeTry(); return; }                                          /* cửa sổ chấm điểm coach đi trước; khách tắt đi thì cửa sổ nhịp tập mở tiếp */
  var d = WIN.d;
  if (!d || !WIN.fresh || WIN.on) return;
  if (document.visibilityState !== 'visible') return;                     /* tab đang ẩn: giữ lại, hiện ra rồi mới mở */
  var m = Date.now() - WIN.t0 > WIN_LATE || !winOk() ? null : winModel(d);
  if (!m) { WIN.d = null; return; }
  clearTimeout(WIN.openT);
  WIN.openT = setTimeout(function () {                                    /* chờ màn dưới vào xong */
    if (WIN.d !== d || WIN.on) return;
    WIN.d = null;
    m = winOk() && winModel(d);                                           /* tính lại: khách có thể vừa chọn buổi / state vừa đổi */
    if (m) try { winOpen(m); } catch (e) { winClose(true); }
  }, WIN_IN);
}
function winOk() {
  if (!S.st || !S.st.me || !S.st.me.exp || S.sending || S.pending || S.st.week.phase === 'before' || openModal()) return false;
  return S.view === 'book' ? !S.addMode && !S.picks.length : S.view === 'ticket' && S.tkVariant === 'home';
}
/** Số liệu + câu chữ của cửa sổ; null = không mở. */
function winModel(d) {
  /* L = số buổi còn từ đầu tuần đang đặt (gồm buổi tuần này đã tập), chỉ để tính · T = số buổi còn đúng như mọi chỗ khác trên trang, để hiện */
  var L = +d.left, R = +d.rest, T = Math.min(L, +S.st.me.left > 0 ? +S.st.me.left : L), over = Math.min(T, Math.round(+d.over)), ks = [], k;
  if (!WIN_KIND[d.kind] || !(L > 0) || !(R > 0) || !(over >= 0) || !(d.wk >= 2) || !(d.n >= 0)) return null;
  if (d.kind !== 'first' && (!(d.prev >= 0) || !/^\d{4}-\d\d-\d\d$/.test(d.since) || !(d.did >= 0))) return null;
  var at = function (x) { return Math.max(0, Math.min(T, Math.round(L - x * R / 7))); };
  for (k = WMIN; k <= WMAX; k++) ks.push(k);
  var hit = ks.filter(function (x) { return at(x) === 0; })[0];           /* chọn sẵn: ít buổi nhất mỗi tuần để số buổi dư bằng 0 */
  var m = { c: d.kind, left: T, calc: L, wk: R / 7, over: over, at: at, ks: ks, pick: hit || WMAX, late: !hit, still: !!d.still, exp: S.st.me.exp, prev: null };
  if (m.c === 'ok' && (m.late || over)) return null;
  var have = S.view === 'ticket' ? S.st.mine.sessions.length : 0;
  if (have >= m.pick && (m.still || (m.c !== 'better' && m.c !== 'ok'))) return null;
  var r = over / T;
  m.lv = at(WMAX) >= 2 ? 3 : r > .6 ? 2 : r >= .25 ? 1 : 0;
  winText(m, d);
  m.dark = m.c !== 'ok' && (m.lv >= 2 || (m.c === 'worse' && m.lv === 1)) && !(m.c === 'better' && m.lv === 2);   /* tiến bộ: chân màn sáng lại trước khi hết chậm */
  return m;
}
/* "_" giữ một cụm nghĩa trên cùng một dòng */
function giu(t) { return t.replace(/_/g, NBSP); }
function winB(n) { return n + NBSP + 'buổi'; }
function winLoss(v) {
  var f = Math.floor(v), d = v - f;
  return d < .15 ? winB(f) : d <= .6 ? 'hơn ' + winB(f) : d < .85 ? 'gần ' + winB(f + 1) : winB(f + 1);
}
/* câu chữ chủ studio duyệt 27/12. Buổi chưa mất thật thì không viết như đã bị trừ: "sẽ mất", "hụt mất", "không kịp tập", "giữ lại được";
   số buổi gọi là "buổi dư". Tiêu đề = chuyện đang xảy ra · số lớn = dư bao nhiêu · câu dưới = vì sao, còn cách nào. Mỗi ý nói một lần. */
function winText(m, d) {
  var c = m.c, lv = m.lv, n = d.n, x = Math.abs(m.over - d.prev), save = m.over - m.at(WMAX);
  var keep = giu((lv ? 'Nhưng_nếu' : 'Nếu') + '_tập dày_lên từ_tuần_này, bạn_vẫn giữ_lại_được ') + winB(save) + '.';
  if (c === 'first') {
    var none = n === 0, wk = d.wk + NBSP + 'tuần qua bạn ';
    m.h = giu(none && d.wk > 2 ? 'Lâu_rồi chưa_thấy_bạn đi_tập.' : ['Dạo này bạn tập hơi thưa.', 'Cứ_đà_này, bạn_không_kịp tập_hết_gói.',
      'Cứ_đà_này, bạn_sẽ_mất ' + (m.over / m.left >= .85 ? 'gần_hết.' : 'quá_nửa.'), 'Bạn_không_kịp tập_hết_gói nữa_rồi.'][lv]);
    if (lv === 0 && !m.at(WMAX)) m.s = wk + 'tập được ' + winB(n) + ', ' + giu('thêm_chút_nữa là_kịp.');
    else {
      var v = m.over / m.wk, w = 1; while (v * w < .75 && w < 9) w++;
      m.s = wk + (none ? giu('chưa_tập_buổi_nào') : (lv ? 'mới ' : '') + 'tập được ' + winB(n)) + '. ' +
        (lv === 3 || lv === 0 ? keep : giu(w > 1 ? 'Tính_ra_cứ ' + w + '_tuần bạn hụt_mất ' : 'Tính_ra_mỗi_tuần bạn hụt_mất ') + winLoss(v * w) + '.');
    }
    m.mood = ['curious', 'doubt', 'worry', 'alert'][lv];
    return;
  }
  var since = 'Từ hôm ' + ddmm(d.since) + ' đến giờ bạn ';
  m.prev = Math.round(d.prev);
  if (c === 'worse') {
    m.h = lv > 1 ? 'Càng để lâu, càng mất nhiều.' : 'Lại thêm ' + winB(x) + ' không kịp tập.';
    m.s = since + (d.did ? 'mới tập được ' + winB(d.did) : giu('chưa_tập_buổi_nào')) + (lv > 1 ? ', lại thêm ' + winB(x) + ' không kịp tập.' : '.');
    m.mood = lv > 1 ? 'alert' : 'worry';
  } else if (c === 'same') {
    m.h = giu('Vẫn_y_như lần_trước.');
    m.s = since + 'tập được ' + winB(d.did) + ', chỉ vừa đủ để không mất thêm.'; m.mood = 'doubt';
  } else if (c === 'better') {
    /* giữ nhịp từ lần trước tới hạn thì còn dư mấy buổi (ít nhất tính trên một tuần, không vượt mức tối đa mỗi tuần) */
    var days = Math.max(7, Math.round((dayMs(isoOf(now())) - dayMs(d.since)) / DAY)), end = m.at(Math.min(WMAX, d.did * 7 / days));
    m.h = 'Bạn vừa giữ lại được ' + winB(x) + '.';
    m.s = since + 'đã tập được ' + winB(d.did) + '. ' + (end <= 0 ? giu('Cứ chăm thế này là không_mất buổi_nào_nữa.') : m.late ? giu('Cứ chăm thế này thì còn giữ_được_thêm.') : 'Thêm chút nữa là kịp.');
    m.mood = 'proud';
  } else {
    m.h = 'Giờ thì kịp rồi.';
    m.s = since + 'đã tập được ' + winB(d.did) + '. Cứ giữ mỗi tuần ' + winB(m.pick) + ' là được.'; m.mood = 'done';
  }
}
/* câu trả lời khi khách chạm thử một nhịp khác */
function winTrial(m, k) {
  var n = m.at(k), early = Math.floor(m.wk - m.calc / k), each = 'Mỗi tuần tập ' + winB(k);
  if (n === 0) return ['Thế này là kịp.', k > m.pick && early > 0 ? each + ' thì tập hết gói trước hạn ' + early + NBSP + 'tuần.' : each + giu(' là không_mất_buổi_nào.')];
  if (n > m.over) return ['Thế này càng không kịp.', each + ' thì dư tới ' + winB(n) + '.'];
  if (k === WMAX) return ['Thế này là mất ít nhất.', each + ' thì chỉ còn dư ' + winB(n) + '.'];
  return ['Thế này vẫn không kịp.', each + ' thì vẫn dư ' + winB(n) + '.'];
}
/* nút chính theo việc làm được ngay trên màn dưới: bảng đặt → chọn lịch · phiếu còn thiếu → Thêm buổi · không thêm được nữa → xem lịch */
function winAct(k) {
  var st = S.st, n, can;
  if (S.view === 'book') { can = Math.min(st.limits.max, freeDays(leadBook()).length); return { go: '', t: k <= can ? 'Đặt lịch ' + winB(k) : 'Đặt lịch tuần này' }; }
  var skip = {}; st.mine.sessions.forEach(function (x) { skip[x.date] = 1; });
  n = k - st.mine.sessions.length; can = Math.min(st.limits.add, freeDays(leadBook(), skip).length);
  return n > 0 && can > 0 ? { go: 'goadd', t: 'Thêm ' + winB(Math.min(n, can)) } : { go: '', t: 'Xem lịch tuần này' };
}
function winLay(m, id) {
  return '<span class="nw-top">Còn ' + m.left + ' buổi</span><h2 class="nw-hd"' + (id ? ' id="nwT" tabindex="-1"' : '') + '>' + esc(m.h) + '</h2>' +
    '<div class="nw-num" aria-hidden="true"><b>0</b><span></span></div>';
}
function winOpen(m) {
  var w = $('#nw'), book = S.view === 'book';
  clearTimeout(w._t); winStop();
  WIN.m = m; WIN.k = m.pick; WIN.pv = false; WIN.on = true; WIN.back = document.activeElement;
  w.className = 'nw'; w.style.clipPath = '';
  w.innerHTML = '<div class="nw-ves" data-a="winskip"><i class="nw-band"></i><div class="nw-la">' + winLay(m, 1) + '</div><div class="nw-la nw-lb" aria-hidden="true">' + winLay(m, 0) + '</div>' +
      '<i class="nw-prev"></i><span class="nw-mk"></span><span class="nw-plus" aria-hidden="true"></span><div class="nw-bob" aria-hidden="true"></div>' +
      '<button class="nw-x" type="button" data-a="winx" aria-label="Đóng">' + ico('close') + '</button></div>' +
    '<div class="nw-pan"><p class="sr" id="nwN">' + esc(m.over + ' buổi dư khi hết hạn ' + ddmm(m.exp) + '.') + '</p><p class="nw-say" id="nwS">' + esc(m.s) + '</p>' +
      (m.c === 'ok' ? '' : '<div class="nw-ask"><span id="nwQ"></span><div class="nw-seg" role="group" aria-labelledby="nwQ">' +
        m.ks.map(function (k) { return '<button type="button" data-a="wink" data-k="' + k + '" aria-pressed="false">' + winB(k) + '</button>'; }).join('') + '</div></div>') +
      '<button class="nw-cta" type="button" data-a="wingo"><span></span>' + ico('right') + '</button><p class="sr" id="nwV" aria-live="polite"></p></div>';
  w.hidden = false; w._book = book;
  scrimOn(true); appInert(); winCta(); winBob(true);
  winTag(false); winFit();
  if (m.still || rm()) winRest();
  else { winPut(m.prev === null ? 0 : m.prev); if (m.prev === null) winTag(isoOf(now())); winMood('observe'); }
  void w.offsetWidth; w.classList.add('on');
  var h = $('#nwT'); setTimeout(function () { if (WIN.m === m && WIN.on) try { h.focus({ preventScroll: true }); } catch (e) { h.focus(); } }, 40);
  if (!m.still && !rm()) winPlay(m);
  var tok = TOK.get(); if (tok) call('lt_pace_seen', { tok: tok }).catch(function () { /* lần mở sau coi như chưa xem */ });
}
/* hình ở kết quả cuối, không chuyển động (mở lại trong ngày · giảm chuyển động · chạm để bỏ qua) */
function winRest() {
  var m = WIN.m; winTag(false); winPut(m.over);
  if (m.prev !== null) winMark(m.prev, 'lần trước ' + m.prev);
  winDone();
}
function winDone() {
  var m = WIN.m, w = $('#nw'); if (!m) return;
  winMood(m.mood); w.classList.toggle('dark', m.dark);
  if (m.prev !== null && m.prev > m.over) w.classList.add('band');
  if (winPlus()) { w.querySelector('.nw-plus').textContent = '+' + (m.over - m.prev); w.classList.add('plus'); }
}
/* "+N" nằm trong phần Mực ngay dưới mặt; mực quá thấp thì thôi (tiêu đề đã nói con số đó) */
function winPlus() { return WIN.m.c === 'worse' && !WIN.pv && WIN.H - winTop(WIN.m.over) >= 36; }
function winLater(f, ms) { WIN.tm.push(setTimeout(f, ms)); }
function winPlay(m) {
  var w = $('#nw'), t0 = dayMs(isoOf(now())), t1 = dayMs(m.exp);
  if (m.prev === null) {
    /* lần đầu: tua thời gian từ hôm nay tới ngày hết hạn, mỗi tuần mực dâng một nấc */
    var W = Math.max(1, Math.round(m.wk)), mid = false;
    winLater(function () {
      winRun([1300, 1900, 2600, 2400][m.lv], function (p) {
        var x = p * W, i = Math.floor(x), q = p >= 1 ? 1 : (i + 1 - Math.pow(1 - (x - i), 3)) / W;
        winPut(m.over * q); winTag(p >= 1 ? false : isoOf(t0 + (t1 - t0) * p));
        if (p > .45 && m.lv > 0 && !mid) { mid = true; winMood('curious'); }
      }, winDone);
    }, 580);
    return;
  }
  winLater(function () { winMark(m.prev, 'lần trước ' + m.prev); }, 380);
  if (m.c === 'same') { winLater(function () { winRun(1500, function (p) { winPut(m.over - Math.sin(p * Math.PI) * .9); }, winDone); }, 880); return; }
  winLater(function () {
    var d = Math.abs(m.over - m.prev), up = m.c === 'worse', n = Math.min(d, 8);
    if (!up) w.classList.add('band');
    winRun(500 + n * 260, function (p) {
      var x = p * n, i = Math.floor(x), q = !up ? EIO(p) : p >= 1 ? 1 : (i + 1 - Math.pow(1 - (x - i), 3)) / n;
      winPut(m.prev + (m.over - m.prev) * q);
    }, winDone);
  }, 1080);
}
/* một vòng rAF riêng; WIN.end() = nhảy ngay tới kết quả */
function winRun(ms, f, done) {
  cancelAnimationFrame(WIN.raf);
  WIN.end = function () { cancelAnimationFrame(WIN.raf); WIN.end = null; f(1); if (done) done(); };
  if (rm()) { WIN.end(); return; }
  var t0 = performance.now();
  var step = function (t) { var p = clamp((t - t0) / ms, 0, 1); if (!WIN.end) return; if (p >= 1) { WIN.end(); return; } f(p); WIN.raf = requestAnimationFrame(step); };
  WIN.raf = requestAnimationFrame(step);
}
function winStop() { WIN.tm.forEach(clearTimeout); WIN.tm = []; cancelAnimationFrame(WIN.raf); WIN.end = null; }
/* ---- hình: v = số buổi dư đang hiện, mặt mực = v / số buổi còn lại. Mặt mực không bao giờ chạm tiêu đề: màn thấp thì co cả thang ---- */
function winFit() {
  var w = $('#nw'), v = w.querySelector('.nw-ves'), h = w.querySelector('.nw-hd'), x = w.querySelector('.nw-x'), b = w.querySelector('.nw-bob');
  WIN.H = v.clientHeight; WIN.W = v.clientWidth;
  WIN.lim = Math.max(h.offsetTop + h.offsetHeight + 14, x.offsetTop + x.offsetHeight + b.offsetHeight);
  if (WIN.lim > WIN.H * .8) WIN.lim = WIN.H * .8;
  var n = w.querySelector('.nw-num'), t = n.querySelector('span');
  WIN.tagA = n.offsetTop + t.offsetTop - 4; WIN.tagB = WIN.tagA + t.offsetHeight + 5;   /* dải của dòng chữ dưới số lớn */
}
function winTop(v) {
  var m = WIN.m, H = WIN.H, max = Math.max(m.over, m.prev || 0, WIN.pv ? m.at(WIN.k) : 0, 1);
  if (v <= 0) return H;
  var at = function (x) { return x <= 0 ? H : Math.max(WIN.lim, H * (1 - Math.max(.05, x / m.left * Math.min(1, (H - WIN.lim) / (H * max / m.left))))); };
  /* mực dừng ở số nguyên: không dừng cắt ngang dòng chữ dưới số lớn, lệch lên / xuống mép gần hơn (vài px). Giữa hai số nguyên thì nội suy, mực chạy vẫn liền */
  var off = function (x) { var y = at(x); return y > WIN.tagA && y < WIN.tagB ? (y - WIN.tagA < WIN.tagB - y ? WIN.tagA : WIN.tagB) - y : 0; };
  var a = Math.floor(v), f = v - a;
  return at(v) + (f ? off(a) * (1 - f) + off(a + 1) * f : off(a));
}
function winPut(v) {
  WIN.y = v;
  var w = $('#nw'), m = WIN.m, y = winTop(v), n = String(Math.round(v)), px = y.toFixed(1) + 'px';
  w.querySelector('.nw-lb').style.clipPath = 'inset(' + px + ' 0 0 0)';
  w.querySelector('.nw-bob').style.transform = 'translateY(' + px + ')';
  w.querySelector('.nw-plus').style.transform = 'translateY(' + px + ')';
  $$('.nw-num b', w).forEach(function (e) { if (e.textContent !== n) e.textContent = n; });
  if (m.prev !== null && m.prev > m.over && !WIN.pv) { var p = winTop(m.prev); w.querySelector('.nw-band').style.transform = 'translateY(' + p.toFixed(1) + 'px) scaleY(' + (Math.max(0, y - p) / 100).toFixed(4) + ')'; }
}
/* dòng dưới số lớn: đang tua ngày thì ghi ngày đang tua, tới nơi thì ghi ngày hết hạn */
function winTag(iso) {
  var t = iso ? 'buổi dư đến ' + ddmm(iso) : 'buổi dư khi hết hạn ' + ddmm(WIN.m.exp);
  $$('.nw-num span', $('#nw')).forEach(function (e) { if (e.textContent !== t) e.textContent = t; });
}
/* vạch "lần trước" / "hiện tại": đặt chữ ở chỗ không đè số lớn, tiêu đề, B0B, nút đóng */
function winMark(v, txt) {
  var w = $('#nw'), m = WIN.m, y = winTop(v), goal = WIN.pv ? m.at(WIN.k) : m.over, yo = winTop(goal), eq = v === goal;
  var ln = w.querySelector('.nw-prev'), mk = w.querySelector('.nw-mk'), o = w.querySelector('.nw-ves').getBoundingClientRect();
  mk.textContent = txt;
  var b = w.querySelector('.nw-la .nw-num b'), was = b.textContent; b.textContent = String(goal);
  var box = function (e) { var r = e.getBoundingClientRect(); return { l: r.left - o.left, t: r.top - o.top, r: r.right - o.left, b: r.bottom - o.top }; };
  var nb = box(b), W = WIN.W, bw = w.querySelector('.nw-bob').offsetWidth, br = W - parseFloat(getComputedStyle(w.querySelector('.nw-bob')).right);
  var obs = [nb, box(w.querySelector('.nw-la .nw-num span')), box(w.querySelector('.nw-la .nw-hd')), box(w.querySelector('.nw-x')), { l: br - bw - 6, r: br + 6, t: yo - bw, b: yo }];
  b.textContent = was;
  if (winPlus()) obs.push({ l: W - 70, r: W, t: yo + 8, b: yo + 36 });
  /* thử lần lượt: cạnh B0B, sát mép phải, cạnh số lớn × ngay trên / dưới vạch, trên / dưới cả vạch lẫn mặt mực, trên dòng chữ dưới số lớn;
     lấy chỗ ít đè nhất, gần vạch nhất */
  var mw = mk.offsetWidth, mh = mk.offsetHeight, up = y - 6 - mh, best = null;
  [W - 24 - mw, br - bw - 14 - mw, nb.r + 12].forEach(function (l, i) {
    (eq ? [up, y + 6] : [y + 6, up]).concat([Math.min(y, yo) - 6 - mh, Math.max(y, yo) + 6, obs[1].t - 4 - mh]).forEach(function (tp, j) {
      var q = { l: l, r: l + mw, t: tp, b: tp + mh }, bad = [.2, 0, .4][i] + j * .1 + Math.max(0, Math.abs(tp + mh / 2 - y) - 14) * .5;
      obs.forEach(function (x) { bad += Math.max(0, Math.min(q.r, x.r) - Math.max(q.l, x.l)) * Math.max(0, Math.min(q.b, x.b) - Math.max(q.t, x.t)); });
      if (q.t < 0 || q.b > WIN.H || q.l < 0 || q.r > W) bad += 4000;
      if (yo > q.t - 2 && yo < q.b + 2) bad += 1000;                      /* chữ nằm vắt qua mặt mực: nửa đen nửa trắng */
      if (!best || bad < best.bad) best = { q: q, bad: bad };
    });
  });
  mk.style.transform = 'translate(' + best.q.l.toFixed(1) + 'px,' + best.q.t.toFixed(1) + 'px)';
  mk.classList.toggle('neg', best.q.t >= yo - 1);
  ln.classList.toggle('neg', y > yo + 1);
  /* vạch chạy ngang cả khung, trừ khi cắt ngang số lớn */
  ln.style.left = y > nb.t - 4 && y < nb.b + 34 ? Math.max(nb.r, obs[1].r) + 12 + 'px' : '0px';
  ln.style.right = winPlus() && y > yo + 8 && y < yo + 36 ? '64px' : '0px';   /* sát mặt mực: chừa chỗ cho "+N" */
  ln.style.transform = 'translateY(' + y.toFixed(1) + 'px)';
  WIN.mk = [v, txt]; w.classList.add('mark'); w.classList.toggle('eq', eq);
}
function winMood(id) {
  if (WIN.bob) try { WIN.bob.mood(id); } catch (e) { /* trang trí */ }
  var i = $('#nw img'); if (i) i.src = 'img/' + ({ proud: 'b0b-chao', done: 'b0b-chao', doubt: 'b0b-nghi', worry: 'b0b-nghi', alert: 'b0b-nghi' }[id] || 'b0b-quan-sat') + '.webp';
}
/* B0B riêng của cửa sổ; B0B nền nghỉ vẽ trong lúc cửa sổ mở */
function winBob(on) {
  [BOB.d, BOB.m].forEach(function (b) { if (b) try { if (on) b.pause(); else b.resume(); } catch (e) { /* trang trí */ } });
  if (WIN.bob) { try { WIN.bob.destroy(); } catch (e) { /* trang trí */ } WIN.bob = null; }
  if (!on) return;
  var h = $('#nw .nw-bob');
  if (!BOB.fb && window.B0B && typeof window.B0B.mount === 'function') try { WIN.bob = window.B0B.mount(h, { mood: 'observe', track: true, floor: false, markSide: 'left' }); } catch (e) { WIN.bob = null; }
  if (!WIN.bob) h.innerHTML = '<img alt="" src="img/b0b-quan-sat.webp" decoding="async">';
}
function winCta() {
  var w = $('#nw'), q = $('#nwQ');
  w.querySelector('.nw-cta span').textContent = winAct(WIN.k).t;
  if (q) q.textContent = WIN.pv ? 'Nếu mỗi tuần tập' : WIN.m.late ? 'Để mất ít nhất, mỗi tuần cần tập' : 'Để không mất buổi nào, mỗi tuần cần tập';
  $$('.nw-seg button', w).forEach(function (b) { b.setAttribute('aria-pressed', String(+b.dataset.k === WIN.k)); });
}
/* chọn sẵn chỉ là lời khuyên: số lớn vẫn là số buổi dư theo nhịp hiện tại. Chạm một nhịp thì mực chạy theo nhịp đó, chạm lại thì trở về */
function winPick(k) {
  var m = WIN.m, w = $('#nw'); if (!m || !WIN.on) return;
  if (WIN.end) WIN.end();
  winStop(); winTag(false);
  if (WIN.pv && WIN.k === k) { WIN.pv = false; WIN.k = m.pick; } else { WIN.pv = true; WIN.k = k; }
  winCta(); w.classList.remove('band', 'plus', 'mark');
  var t = WIN.pv ? winTrial(m, k) : [m.h, m.s], from = WIN.y, to = WIN.pv ? m.at(k) : m.over, s = $('#nwS');
  $$('.nw-hd', w).forEach(function (e) { e.textContent = t[0]; });
  if (s.textContent !== t[1]) { s.textContent = t[1]; s.classList.remove('nw-sw'); void s.offsetWidth; s.classList.add('nw-sw'); }
  $('#nwV').textContent = t[0] + ' ' + t[1];
  winFit();
  if (WIN.pv && to !== m.over) winMark(m.over, 'hiện tại ' + m.over); else if (!WIN.pv && m.prev !== null) winMark(m.prev, 'lần trước ' + m.prev);
  winRun(620, function (p) { winPut(from + (to - from) * EIO(p)); }, function () { if (WIN.pv) winMood(to === 0 ? 'proud' : 'doubt'); else winDone(); });
}
/* cho test/ui_win.js: dựng cửa sổ từ dữ liệu bịa ngay trên màn đang mở */
WIN.show = function (d) { var m; winClose(true); m = winModel(d); if (m) winOpen(m); return m; };
function winSize() { if (!WIN.on) return; winFit(); winPut(WIN.y); if ($('#nw').classList.contains('mark') && WIN.mk) winMark(WIN.mk[0], WIN.mk[1]); }
/* đóng: thu về đúng thẻ nhịp gói trên màn dưới (có thì thu, không thì mờ đi) — khách thấy con số nằm lại ở đâu.
   now = true: gỡ ngay (đổi màn, đăng xuất) */
function winClose(now) {
  var w = $('#nw'); if (!WIN.on) return;
  winStop(); WIN.on = false; WIN.m = null;
  var tg = now ? null : $$('#mNote .pcm,#floor .nt,#prLine .prl').filter(function (e) { return e.getClientRects().length && (!e.matches('.nt') || e.querySelector('.pc')); })[0], r = tg && tg.getBoundingClientRect(), o = w.getBoundingClientRect();
  w.classList.remove('on');
  if (r && r.width && r.bottom > 0 && r.top < window.innerHeight && !rm()) {
    var c = function (v) { return v.toFixed(1) + 'px'; };
    w.classList.add('off');
    /* cửa sổ desktop nhỏ hơn màn: thẻ nằm ngoài khung thì thu về mép gần nhất */
    var t = clamp(r.top - o.top, 0, o.height), b = clamp(o.bottom - r.bottom, 0, o.height - t), l = clamp(r.left - o.left, 0, o.width), rr = clamp(o.right - r.right, 0, o.width - l);
    w.style.clipPath = 'inset(' + c(t) + ' ' + c(rr) + ' ' + c(b) + ' ' + c(l) + ' round 4px)';
  } else w.classList.add('far');
  scrimOn(false); appInert();
  var end = function () { if (WIN.on) return; winBob(false); w.hidden = true; w.innerHTML = ''; w.className = 'nw'; w.style.clipPath = ''; };
  clearTimeout(w._t); if (now || rm()) end(); else w._t = setTimeout(end, 500);
  if (now) return;
  var f = WIN.back; WIN.back = null;
  if (!f || f === document.body || !f.isConnected || f.closest('#nw')) f = S.page && S.page.querySelector('h1[tabindex]');
  if (f) try { f.focus({ preventScroll: true }); } catch (e) { /* bỏ qua */ }
}

/* ============================== KHÁCH CHẤM ĐIỂM COACH (cuối năm, chủ studio 31/12) ==============================
   Hai câu hỏi, HỎI TỚI KHI KHÁCH CHẤM (chủ studio 02/01/2027: "bất kỳ khách nào chưa chấm điểm thì cứ mỗi lần họ mở booking lên sẽ đều hiển thị lại"),
   mỗi khách một phiếu. Máy chủ (lt_pace trả thêm `ye`) nói ai chưa chấm. Một lần mở = tải trang, hoặc quay lại trang sau khi rời đi từ YE_AWAY (bản cài
   trên màn hình chính không tải lại khi mở lên). Khách đang chọn buổi dở thì đợi xong việc rồi mới hỏi, không bỏ lượt. Tắt đi mà đang tập chậm thì cửa sổ
   nhịp tập mở tiếp, để khách mãi chưa chấm vẫn được nhắc. lt_ye_seen chỉ ghi lần đầu thấy. Cửa sổ nằm riêng ở cham.js + cham.css, chỉ tải khi cần. Điểm ghi vào máy trước rồi mới gửi (lt_ye): mất mạng thì gửi lại khi có mạng
   hoặc lần mở sau, máy chủ chỉ nhận phiếu đầu tiên. Không tải được / lỗi → không có cửa sổ, trang như thường. */
var YE_AWAY = 2000, YE = { on: false, d: null, ask: null, h: null, wait: false, load: null, back: null, busy: {}, tries: 0 };
function yeRec() { var r = jget(LS, 'lt_ye'), w = whoOf(S.st); return r && w && r.who === w ? r : null; }
function yeLoad() {
  if (YE.load) return YE.load;
  var file = function (tag, set) { return new Promise(function (ok, no) { var e = document.createElement(tag); set(e); e.onload = ok; e.onerror = function () { e.remove(); no(new Error('tai')); }; document.head.appendChild(e); }); };
  var font = function (f) { return document.fonts && document.fonts.load ? document.fonts.load(f, 'Bạn thế nào? 0') : null; };
  YE.load = Promise.all([
    file('link', function (e) { e.rel = 'stylesheet'; e.href = 'cham.css?v=' + VER; }).then(function () { return Promise.race([Promise.all([font('800 92px "Archivo XC"'), font('700 36px "Archivo C"')]), new Promise(function (r) { setTimeout(r, 3000); })]); }),
    file('script', function (e) { e.src = 'cham.js?v=' + VER; })
  ]);
  YE.load.catch(function () { YE.load = null; });
  return YE.load;
}
function yeOk() {
  if (!S.st || !S.st.me || S.st.ended || S.sending || S.pending || openModal()) return false;
  return S.view === 'book' ? !S.addMode && !S.picks.length : S.view === 'ticket' ? S.tkVariant === 'home' : S.view === 'closed';
}
function yeTry() {
  var d = YE.d;
  if (!d || !WIN.fresh || WIN.on || YE.on || YE.wait || document.visibilityState !== 'visible') return;
  var no = function () { YE.wait = false; if (YE.d === d) YE.d = null; winTry(); };
  if ((yeRec() || {}).a) { YE.ask = null; no(); return; }                  /* máy này đã chấm, điểm đang đợi gửi */
  if (!yeOk()) return;                                                    /* đang dở việc: giữ lại, xong việc (go) hoặc lượt làm mới sau thì hỏi */
  YE.wait = true;
  yeLoad().then(function () {
    setTimeout(function () {                                               /* chờ màn dưới vào xong */
      YE.wait = false;
      if (YE.d !== d || YE.on || WIN.on || document.visibilityState !== 'visible') return;
      if (!yeOk()) return;
      YE.d = null;
      try { yeOpen(d); } catch (e) { yeClose(); }
    }, WIN_IN);
  }, no);
}
function yeOpen(d) {
  YE.back = document.activeElement; YE.on = true;
  YE.h = window.CHAM.open({ coach: d.coach, call: S.st.me.call, b0b: !BOB.fb,
    onScore: function (a, b) { YE.ask = WIN.d = null; yeNote({ a: a, b: b }); yeSend(); },                    /* chấm xong: lượt này không mở thêm cửa sổ nào */
    onClose: function () { yeEnd(); if (WIN.d) { WIN.t0 = Date.now(); winTry(); } } });
  scrimOn(true); appInert(); yeBob(false);
  yeNote({}); yeSend();
}
function yeBob(on) { [BOB.d, BOB.m].forEach(function (b) { if (b) try { b[on ? 'resume' : 'pause'](); } catch (e) { /* bỏ qua */ } }); }   /* B0B của trang nằm sau màn che: nghỉ vẽ, dành GPU cho cửa sổ */
function yeEnd() {
  YE.on = false; YE.h = null; scrimOn(false); appInert(); yeBob(true);
  var f = YE.back; YE.back = null;
  if (!f || f === document.body || !f.isConnected) f = S.page && S.page.querySelector('h1[tabindex]');
  if (f) try { f.focus({ preventScroll: true }); } catch (e) { /* bỏ qua */ }
}
function yeClose() { YE.d = YE.ask = WIN.d = null; if (YE.h) YE.h.close(true); else if (YE.on) yeEnd(); }
/* lt_ye trên máy: {who, a, b, ok} · ok 0 chưa báo gì · 1 máy chủ biết đã thấy · 2 máy chủ đã nhận điểm */
function yeNote(x) { var who = whoOf(S.st); if (who) LS.set('lt_ye', JSON.stringify(Object.assign({ who: who, ok: 0 }, yeRec(), x))); }
function yeSend() {
  var r = yeRec(), tok = TOK.get(), step = r && r.a ? 2 : 1;
  if (!r || !tok || r.ok >= step || YE.busy[step]) return;
  YE.busy[step] = true;
  call(step === 2 ? 'lt_ye' : 'lt_ye_seen', step === 2 ? { tok: tok, a: r.a, b: r.b } : { tok: tok }, T_WRITE).then(function (j) {
    YE.busy[step] = false;
    if (!j || (!j.ok && !/^(tat|khong_hop_le|het_goi|unknown_action)$/.test(j.error))) { yeAgain(); return; }
    var x = yeRec(); if (x && x.ok < step) yeNote({ ok: step });
  }, function () { YE.busy[step] = false; yeAgain(); });
}
function yeAgain() { if (YE.tries++ < 6) setTimeout(yeSend, 4000 * YE.tries); }        /* còn mở trang thì thử lại thưa dần; hết lượt thì đợi lần mở sau */
window.addEventListener('online', function () { YE.tries = 0; yeSend(); });

/* ============================== TOAST ============================== */
var TOASTT = 0;
function toast(msg) {
  var t = $('#toast');
  /* chỉ #live đọc to (toast không mang role=status nữa → không đọc hai lần) */
  if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; t.setAttribute('aria-hidden', 'true'); document.body.appendChild(t); }
  t.innerHTML = ico('info') + '<span>' + esc(msg) + '</span>';
  t.classList.remove('on'); void t.offsetWidth; t.classList.add('on');
  announce(msg);
  clearTimeout(TOASTT); TOASTT = setTimeout(function () { t.classList.remove('on'); }, 3200);
}

/* ============================== HÀNH ĐỘNG ============================== */
function signedOut(why) {
  bumpGen();                                       /* mọi phản hồi đang bay của phiên này đều bỏ (không hiện lại phiếu người trước) */
  yeClose();
  TOK.clear(); S.st = null; S.picks = []; S.gone = []; S.notice = null; S.pending = null; savePend(); S.addMode = false; keReset();
  S.chg = { from: null, to: null }; S.moved = null; S.sending = false; unSending();
  S.who = null; S.pin = ''; S.q = ''; S.results = []; S.qState = 'idle';
  if (why === 'het_goi') toast('Gói của bạn đã hết hoặc chưa kích hoạt.');
  else if (why === 'het_phien') toast('Phiên đã hết hạn. Xác minh lại để tiếp tục.');
  var w = S.pub ? S.pub.week : weekCtx(now());
  go(w.phase === 'before' || (S.pub && S.pub.open === false) ? 'closed' : 'find', 'back');
}
var ACT = {
  notyou: function () { signedOut(''); },
  'ke-replay': function () { if (!keEndOpen()) toast('Trình duyệt đang chặn bộ nhớ tạm. Chưa mở được câu chuyện.'); },
  info: openDrawer, closedrawer: function () { closeDrawer(); }, closesheet: function () { closeSheet(); },
  note: function () { var n = S.view === 'change' ? currentChgNotice() : noticeForErr(bookNotice() || {}); if (n && n.title) openSheet(n); },
  clearq: function () { S.q = ''; var i = $('#q'); if (i) { i.value = ''; i.focus(); } onQuery(); },
  pick: function (b) { choose(+b.dataset.i); },
  notme: function () { S.pin = ''; S.pinErr = ''; go('find', 'back'); },
  verify: verify,
  /* nút chốt luôn đi qua submit…: lựa chọn trên màn đúng y lệnh chờ → gửi lại cùng mã; khác → lệnh mới (mang lệnh cũ theo) */
  book: function () { submitBook(); },
  pcmore: function () { if (S.sending) return; paceqDrop(); closeSheet(); closeDrawer(); updateBook(); },
  pcgo: function () {
    if (S.sending) return;
    var n = S.notice; closeSheet(true); closeDrawer(true);
    /* số buổi đã đổi từ lúc hỏi (bỏ buổi ở cột trái, bảng làm mới gỡ ô): không gửi theo câu cũ — hỏi lại theo số mới (đủ "cần" thì gửi) */
    if (!n || n.type !== 'paceq' || n.k !== paceCount()) { paceqDrop(); submitBook(); return; }
    submitBook(true);
  },
  resend: function () { closeSheet(); if (S.view === 'change') submitChange(); else submitBook(); },
  unpick: function (b) {
    if (S.sending) return;                         /* đang gửi: không sửa lựa chọn (lệnh đang bay là lựa chọn cũ) */
    var d = b.dataset.d; S.picks = S.picks.filter(function (p) { return p.date !== d; });
    if (S.notice && noticeForErr(S.notice).resend) S.notice = null;
    updateBook();
  },
  addhint: function (b) {
    if (S.view === 'change') return;
    b.classList.remove('pulse'); void b.offsetWidth; b.classList.add('pulse');
    var free = $$('#wkb .c.free:not([aria-disabled])')[0]; if (free) { $$('#wkb .c').forEach(function (c) { c.tabIndex = -1; }); free.tabIndex = 0; free.focus(); }
  },
  sug: function (b) { if (S.sending) return; pickSug(b.dataset.d, +b.dataset.h); },
  chgo: function () { submitChange(); },
  unto: function () { if (S.sending) return; S.chg.to = null; if (S.notice) S.notice = null; updateChange(); },
  png: savePng, ics: icsTicket, remind: icsRemind,
  tkdone: function () { S.moved = null; bobMood('observe'); go('ticket', 'fwd', { variant: 'home', morph: true }); },
  goadd: function () { S.addMode = true; S.picks = []; S.gone = []; S.notice = null; go('book', 'fwd', { push: true }); },
  gochg: function () { S.chg = { from: null, to: null }; S.notice = null; go('change', 'fwd', { push: true }); },
  'back-ticket': function () { if (S.sending) return; if (S.view === 'change' || (S.view === 'book' && S.addMode)) leaveToTicket(); },
  'ke-open': keOpen,
  retry: function () { refresh(); },
  /* gói 1:2 · tập đôi */
  pairs: function (b) { openPairs(b.dataset.d ? { date: b.dataset.d, h: +b.dataset.h, sel: '' } : null); },
  invpick: function (b) { if (DUO.busy) return; S.invPick = { date: b.dataset.d, h: +b.dataset.h, sel: '' }; renderPairs('.pr-opt'); },
  invpickoff: function () { S.invPick = null; renderPairs('[data-a="invpick"]'); },
  invsel: function (b) { if (!S.invPick || DUO.busy) return; S.invPick.sel = b.dataset.id; renderPairs('.pr-opt[data-id="' + b.dataset.id + '"]'); },
  invsend: function () { if (S.invPick && S.invPick.sel) sendInvite(S.invPick.sel); },
  invcancel: function () { if (S.invPick) sendInvite(''); },
  invok: function (b) { if (DUO.busy || S.sending) return; acceptInvite(b.dataset.d, +b.dataset.h); },
  invno: function (b) { if (DUO.busy || S.sending) return; closeSheet(true); declineInvite(b.dataset.d, +b.dataset.h); },
  /* cửa sổ nhịp tập */
  winx: function () { winClose(); },
  wink: function (b) { winPick(+b.dataset.k); },
  winskip: function () { if (WIN.pv) { if (WIN.end) WIN.end(); } else if (WIN.on && (WIN.end || WIN.tm.length)) { winStop(); winRest(); } },
  wingo: function () { if (!WIN.on) return; var a = winAct(WIN.k).go; winClose(); if (a) ACT[a](); }
};
function currentChgNotice() {
  if (S.notice) return noticeForErr(S.notice);
  var no = S.st.mine.changesLeft <= 0, up = upcoming();
  return no ? { tone: 'warn', title: 'Hết lượt đổi tuần này.', body: (up.length === 1 ? 'Buổi ' + dFull(up[0].date).split(' ').slice(0, 2).join(' ') + ' ' + hm(up[0].h) + ' vẫn giữ.' : 'Các buổi còn lại vẫn giữ.') + ' Không đến vẫn tính 1 buổi.' }
    : { tone: 'warn', title: 'Không còn buổi nào đổi được.', body: 'Đổi lịch phải trước buổi tập 12 giờ. Các buổi còn lại vẫn giữ.' };
}
document.addEventListener('click', function (e) {
  var c = e.target.closest && e.target.closest('#wkb .c');
  if (c) { if (S.view === 'book') onBookCell(c); else if (S.view === 'change') onChgCell(c); return; }
  var t = e.target.closest && e.target.closest('[data-a]');
  if (!t || t.disabled) return;
  var f = ACT[t.dataset.a]; if (f) { e.preventDefault(); f(t, e); }
});
/* cửa sổ (aria-modal) đang mở: Tab / Shift+Tab xoay vòng trong cửa sổ, không ra trang sau */
function openModal() {
  var sh = $('#sheet'), d = $('#drawer');
  if (WIN.on) return $('#nw');
  if (YE.on) return YE.h ? YE.h.el : document.body;
  return !sh.hidden && sh.classList.contains('on') ? sh : !d.hidden && d.classList.contains('on') ? d : null;
}
function trapTab(e, m) {
  var f = $$('button:not([disabled]),[href],input:not([disabled]),[tabindex]:not([tabindex="-1"])', m).filter(function (x) { return x.offsetParent !== null; });
  if (!f.length) { e.preventDefault(); return; }
  var a = document.activeElement, first = f[0], last = f[f.length - 1];
  if (e.shiftKey ? (a === first || f.indexOf(a) < 0) : (a === last || !m.contains(a))) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
}
document.addEventListener('keydown', function (e) {
  if (e.key === 'Tab') { var md = openModal(); if (md) { trapTab(e, md); return; } }
  if (WIN.on) { if (e.key === 'Escape') winClose(); return; }
  if (YE.on) { if (e.key === 'Escape' && YE.h) YE.h.close(); return; }
  if (e.key === 'Escape') {
    if (!$('#sheet').hidden) { closeSheet(); return; }
    if (!$('#drawer').hidden) { closeDrawer(); return; }
    if (S.view === 'change' || (S.view === 'book' && S.addMode)) { ACT['back-ticket'](); return; }
  }
  /* nhóm chọn bạn để mời (radiogroup): mũi tên chuyển + chọn người kế tiếp */
  if (/^Arrow(Left|Right|Up|Down)$/.test(e.key) && e.target.classList && e.target.classList.contains('pr-opt')) {
    var os = $$('.pr-opt', e.target.parentNode), i = os.indexOf(e.target), n = os[(i + (/Right|Down/.test(e.key) ? 1 : os.length - 1)) % os.length];
    e.preventDefault(); if (n && n !== e.target) ACT.invsel(n); return;
  }
  gridKey(e);
});
$('#scrim').addEventListener('click', function () { if (YE.on) return; closeSheet(); closeDrawer(); winClose(); });   /* cửa sổ chấm điểm: lỡ chạm ra ngoài thì không đóng, chỉ × hoặc Esc mới đóng */

/* ============================== LÀM MỚI · KHỞI ĐỘNG ============================== */
function applyPublic(r) {
  S.pub = r;
  var closed = r.week.phase === 'before' || r.open === false;
  if (closed) { if (S.view !== 'closed') go('closed', 'fwd'); else headerFor(); return; }
  if (S.view === 'loading' || S.view === 'closed' || S.view === 'fail') go('find', 'fwd');
  else headerFor();
}
function applyAuthed(r, quiet) {
  var prevView = S.view, prevMode = S.st && S.st.mode, prevWeek = S.st && S.st.week.key, prevTk = S.st && !S.st.ended ? tkSig(S.st) : '';
  S.st = cleanSt(r); saveSt();
  var st = S.st;
  if (!st.ended) keFetch();                                        /* số buổi đổi từ máy khác / live → hỏi lại câu chuyện */
  /* khách đã hết gói: không có lịch để vẽ — đang ở màn hết gói thì giữ, còn lại đi theo routeAuthed (vào hành trình) */
  if (st.ended) { if (prevView !== 'ended') routeAuthed('fwd'); else headerFor(); return; }
  if (prevView === 'ended') { routeAuthed('fwd'); return; }          /* vừa gia hạn: về đặt lịch như thường */
  renderPairs();                                   /* bảng Tập đôi đang mở: lời mời / bạn tập mới */
  if (prevWeek && prevWeek !== st.week.key) { S.picks = []; S.gone = []; S.notice = null; S.pending = null; savePend(); routeAuthed('fwd'); return; }
  /* lệnh chờ của lần gửi trước (mất phản hồi) — hoặc lệnh trước nó mà khách đã sửa lựa chọn — đã nằm trong sổ → xong */
  var lp = !S.sending && landedOf(S.pending, st);
  if (lp) { landPending(lp); return; }
  if (prevView === 'loading' || prevView === 'fail' || prevView === 'find' || prevView === 'verify') { routeAuthed('fwd'); return; }
  if (st.week.phase === 'before') { if (prevView !== 'closed') go('closed', 'fwd'); return; }
  if (prevView === 'book') {
    if (st.mode === 'book' && !S.addMode) { dropInvalid(); repaintBook(); return; }
    if (S.addMode && st.mode === 'ticket') {
      dropInvalid();
      if (st.limits.add > 0) { repaintBook(); return; }
      S.addMode = false; go('ticket', 'fwd', { variant: 'home' }); return;
    }
    if (st.mode === 'ticket') { S.picks = []; toast('Bạn đã có lịch tuần này.'); go('ticket', 'fwd', { variant: 'home' }); return; }
    go('closed', 'fwd'); return;
  }
  if (prevView === 'change') { if (st.mode === 'ticket') { repaintChange(); return; } routeAuthed('fwd'); return; }
  if (prevView === 'ticket') {
    if (st.mode !== 'ticket') { routeAuthed('fwd'); return; }
    /* lượt làm mới lặng (2 phút một lần · tin live do người khác đặt) mà phiếu của mình không đổi → giữ nguyên vé, chỉ cập nhật dòng Tập đôi */
    if (quiet && prevTk === tkSig(st)) { updatePairLine(); headerFor(); return; }   /* header: vd hết "Mất kết nối" sau lượt hỏi lại thành công */
    if (!quiet) go('ticket', 'fwd', { variant: S.tkVariant, instant: true });
    else { var v = S.tkVariant; var html = S.page && S.page.querySelector('#tkfit'); if (html) { go('ticket', 'fwd', { variant: v, instant: true, noFocus: true }); } }
    return;
  }
  if (prevView === 'closed') { if (st.mode === 'book' || st.mode === 'ticket') routeAuthed('fwd'); else headerFor(); return; }
  routeAuthed('fwd');
}
/* những gì vé đang hiện dựa vào: phiếu, hồ sơ, tập đôi, tuần, ngày coach nghỉ */
function tkSig(st) { try { return JSON.stringify([st.mine, st.me, st.duo || null, st.week.key, st.week.phase, st.week.closed || {}]) + '|' + offDays().join(','); } catch (e) { return ''; } }
function dropInvalid() {
  var lead = leadBook(), gone = [];
  S.picks = S.picks.filter(function (p) {
    var w = why(p.date, p.h, lead);
    if (isFull(w)) { gone.push({ date: p.date, h: p.h }); return false; }
    return !w && (!S.addMode || !sessOn(p.date));
  });
  if (gone.length) onFull(gone);
}
function refresh(quiet) {
  /* đang có một lượt hỏi: nhớ lại để hỏi thêm MỘT lần ngay sau đó (lượt đang bay có thể đã cũ — vd lúc 06:00 CN) */
  if (S.refreshing) { S.refreshAgain = S.refreshAgain === 'loud' || !quiet ? 'loud' : 'quiet'; return; }
  S.refreshing = true;
  var tok = TOK.get(), g = S.gen;
  function done() {
    S.refreshing = false;
    if (S.refreshAgain) { var q = S.refreshAgain !== 'loud'; S.refreshAgain = false; setTimeout(function () { refresh(q); }, 0); }
  }
  return call('lt_boot', tok ? { tok: tok } : {}).then(function (r) {
    done();
    /* trong lúc chờ đã đăng xuất / xác minh / gửi lệnh ghi → phản hồi này đã cũ: bỏ, không đè state mới hơn */
    if (g !== S.gen || tok !== TOK.get()) { if (S.view === 'loading') setTimeout(function () { refresh(true); }, 0); return; }
    S.lastFetch = Date.now(); S.net = false;
    if (!r || !r.ok) { if (S.view === 'loading') go('fail'); return; }
    if (r.auth) { applyAuthed(r, quiet); WIN.fresh = true; if (WIN.on) winCta(); else winTry(); yeSend(); return; }
    if (tok || S.st) {
      var keepWho = r.why === 'het_phien' || r.why === 'het_goi';
      yeClose(); bumpGen(); TOK.clear(); S.st = null; S.picks = []; S.addMode = false; S.pending = null; S.notice = null; keReset();
      if (keepWho) toast(r.why === 'het_goi' ? 'Gói của bạn đã hết hoặc chưa kích hoạt.' : 'Phiên đã hết hạn. Xác minh lại để tiếp tục.');
      S.pub = r;
      go(r.week.phase === 'before' || r.open === false ? 'closed' : 'find', 'back');
      return;
    }
    applyPublic(r);
  }, function () {
    done();
    if (g !== S.gen) return;
    if (S.view === 'loading') { go('fail'); return; }
    S.net = true; headerFor();   /* đang xem bản lưu trên máy: header báo Mất kết nối cho tới lần làm mới kế tiếp thành công */
  });
}
/* ============================== KÊNH LIVE (1.2.0 · chủ studio duyệt 19/10, "mức 1") ==============================
   Máy chủ báo qua MỘT WebSocket (worker/src/live.js): {t:'bump'} = phòng vừa đổi (ai đó vừa đặt / đổi / mời…, hay sheet vừa sửa) →
   hỏi lại state của mình như một lượt làm mới thường (ai thấy gì vẫn do lt_boot quyết — tin live không mang dữ liệu hội viên) ·
   {t:'n', n} = số máy đang mở trang (ẩn danh) → "N người đang xem" trong tín hiệu header; thêm người → B0B nhìn quanh rồi nhìn về con số.
   Chỉ nối khi tab đang hiện (ẩn tab → đóng; hiện lại → nối lại, rồi hỏi lại vì có thể đã lỡ tin). Một lần nối chỉ tính là thông khi
   nhận được "hi" của máy chủ (nối được rồi bị đóng ngay vẫn là hỏng — không nối lại dồn dập). Máy chủ cũ / Apps Script không có kênh:
   hỏng LIVE_TRIES lần liền → thôi cho tới lần hiện tab sau; trang vẫn tự hỏi 2 phút một lần như trước.
   QC: máy chủ giả đẩy tin thẳng vào liveMsg (qc.js · QCB.live), không mở kết nối thật. */
var LIVE = { ws: null, fails: 0, seen: false, retryT: 0, pingT: 0, bumpT: 0, n: 0, bobAt: 0 };
var LIVE_BACKOFF = [1000, 3000, 8000, 20000], LIVE_TRIES = 4, LIVE_PING = 30000, LIVE_BOB_GAP = 20000;
function liveUrl() { return API_URL.replace(/^http/, 'ws').replace(/\/+$/, '') + '/live?dev=' + encodeURIComponent(S.dev); }
function liveStart() {
  if (QC) { if (window.QCB && window.QCB.live) window.QCB.live.on(liveMsg); return; }
  if (API_SLOW || !window.WebSocket || (location.origin !== LIVE_ORIGIN && !/[?&]live(=|&|$)/.test(location.search))) return;
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') { LIVE.fails = 0; liveOpen(); } else liveClose(); });
  window.addEventListener('online', function () { LIVE.fails = 0; liveOpen(); });
  liveOpen();
}
function liveOpen() {
  if (LIVE.ws || document.visibilityState !== 'visible' || LIVE.fails >= LIVE_TRIES) return;
  clearTimeout(LIVE.retryT);
  var ws, up = false;
  try { ws = new WebSocket(liveUrl()); } catch (e) { LIVE.fails++; liveRetry(); return; }
  LIVE.ws = ws;
  ws.onopen = function () { clearInterval(LIVE.pingT); LIVE.pingT = setInterval(function () { try { ws.send('ping'); } catch (e) { /* onclose lo */ } }, LIVE_PING); };
  ws.onmessage = function (e) {
    var m = null; try { m = JSON.parse(e.data); } catch (x) { return; }                 /* 'pong' không phải JSON → bỏ */
    if (!m || typeof m !== 'object' || LIVE.ws !== ws) return;
    if (m.t === 'hi') { up = true; LIVE.fails = 0; }
    liveMsg(m);
  };
  ws.onclose = function () {
    if (LIVE.ws !== ws) return;
    LIVE.ws = null; clearInterval(LIVE.pingT);
    if (!up) LIVE.fails++;
    liveCount(0); liveRetry();
  };
}
function liveRetry() {
  clearTimeout(LIVE.retryT);
  if (document.visibilityState !== 'visible' || LIVE.fails >= LIVE_TRIES) return;
  LIVE.retryT = setTimeout(liveOpen, LIVE_BACKOFF[Math.min(LIVE.fails, LIVE_BACKOFF.length - 1)]);
}
function liveClose() {
  clearTimeout(LIVE.retryT); clearInterval(LIVE.pingT);
  var ws = LIVE.ws; LIVE.ws = null;
  if (ws) try { ws.close(1000, 'an'); } catch (e) { /* bỏ qua */ }
  liveCount(0);
}
function liveMsg(m) {
  if (m.t === 'hi') { if (LIVE.seen) liveBump(); LIVE.seen = true; liveCount(m.n); }   /* nối lại: có thể đã lỡ tin trong lúc rớt → hỏi lại */
  else if (m.t === 'bump') liveBump();
  else if (m.t === 'n') liveCount(m.n);
}
/* phòng vừa đổi → hỏi lại (gom các tin dồn dập; lệch ngẫu nhiên tới 0,45 s để không phải mọi máy cùng hỏi một lúc) */
function liveBump() {
  clearTimeout(LIVE.bumpT);
  LIVE.bumpT = setTimeout(function () {
    if (document.visibilityState !== 'visible' || !S.st || S.sending || DUO.busy) return;     /* đang gửi: phản hồi của lệnh đó mang state mới */
    if (S.view === 'book' || S.view === 'change' || S.view === 'ticket') refresh(true);
  }, 250 + Math.random() * 450);
}
/* số người đang xem (cả mình): ≥ 2 → hiện trong tín hiệu header. Tăng lên (cách nhau ≥ 20 s) → B0B — linh vật đứng NGOÀI giao diện, người
   dẫn đường — nhìn quanh như thấy có thêm người, rồi quay sang nhìn đúng con số trên header: dẫn mắt người dùng tới đó, KHÔNG tự đọc số */
function liveCount(n) {
  n = Math.max(0, +n || 0);
  var prev = LIVE.n; LIVE.n = n;
  sigCount(n);
  if (n >= 2 && n > prev && Date.now() - LIVE.bobAt > LIVE_BOB_GAP) { LIVE.bobAt = Date.now(); bobEmit('viewers', { n: n, el: $('#sigN') }); }
}
function boot() {
  S.dev = devId();
  /* ke.html · "Không phải bạn?" của khách đã hết gói → ?out: đăng xuất như nút cùng tên (mã nhớ máy, bản lưu, lệnh chờ, câu chuyện) */
  if (/[?&]out(=|&|$)/.test(location.search)) {
    TOK.clear(); S.pending = null; savePend(); keReset();
    history.replaceState && history.replaceState(null, '', location.pathname + (QC ? '?qc' : ''));
  }
  SKEW = +LS.get('lt_skew') || 0;
  if (!QC && Math.abs(SKEW) > 7 * DAY) SKEW = 0;      /* QC: đồng hồ giả có thể lệch giờ thật bao nhiêu cũng được */
  var hd = $('#hd'); var b = document.createElement('i'); b.className = 'busy'; b.id = 'busy'; hd.appendChild(b);
  bobInit();
  bobBridge();
  clockTick();
  history.replaceState && history.replaceState({ v: 'root' }, '');
  var tok = TOK.get(), cached = tok ? loadSt() : null, ctx = weekCtx(now());
  if (tok && cached && cached.week.key === ctx.key && cached.week.phase === ctx.phase) { S.st = cached; routeAuthed('fwd', { instant: true }); }
  else if (!tok) {
    if (ctx.phase === 'before' || !anyOpen(ctx, now())) go('closed', 'fwd', { instant: true });
    else go('find', 'fwd', { instant: true, noFocus: !desk() });
  } else go('loading', 'fwd', { instant: true });
  winAsk(); refresh(true);
  liveStart();
  /* làm mới khi quay lại trang · mỗi 2 phút khi đang mở bảng (kênh live thông thì đây chỉ còn là lưới an toàn) */
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState !== 'visible') { WIN.away = Date.now(); return; }
    clockTick();
    /* cửa sổ nhịp tập: rời trang đủ lâu rồi quay lại = một lần vào mới; tải trang lúc tab đang ẩn → giờ mới mở */
    if (S.st && !WIN.on && !YE.on && WIN.away && Date.now() - WIN.away >= WIN_AWAY) { WIN.fresh = false; winAsk(); }
    else {
      if (S.st && !YE.on && !YE.d && YE.ask && WIN.away && Date.now() - WIN.away >= YE_AWAY) YE.d = YE.ask;    /* chưa chấm điểm: mở lại trang là hỏi lại */
      if (WIN.d || YE.d) { WIN.t0 = Date.now(); winTry(); }
    }
    if (Date.now() - S.lastFetch > 45000 && !S.sending) refresh(true);
  });
  setInterval(function () {
    if (document.visibilityState !== 'visible' || S.sending) return;
    if ((S.view === 'book' || S.view === 'change' || S.view === 'ticket') && Date.now() - S.lastFetch > 110000) refresh(true);
    if (S.view === 'book') updateBook(); else if (S.view === 'change') updateChange();
  }, 30000);
  setInterval(sigWatch, 80);
  try { beamInit(); } catch (e) { /* hào quang là trang trí: lỗi của nó không chặn khởi động trang */ }
  window.addEventListener('resize', function () { winSize(); tkFit(); nowLine(); if (S.view === 'ticket') tkPaper(); mbarSize(); });
  if (window.ResizeObserver) new ResizeObserver(mbarSize).observe($('#mbar'));
  MQ_DESK.addEventListener && MQ_DESK.addEventListener('change', function () { if (S.view === 'ticket') { tkFit(); tkPaper(); } bobSlot(S.page); });
  /* chuẩn bị sẵn ảnh phiếu khi rảnh để nút "Lưu về máy" mở bảng chia sẻ ngay trong cú chạm.
     Không chen vào lúc vé còn đang vào màn / giấy 3D đang thả lỏng (vẽ ảnh 3× tốn vài chục ms) → để nhịp 4 s sau */
  setInterval(function () {
    var el = S.view === 'ticket' && S.st ? tkCur() : null;
    if (el && !TWS.length && !tkMoving(el) && !TILT.raf && !TILT.drag && PNGC.key !== pngKey()) makePng().catch(function () {});
  }, 4000);
}
window.__lt = { S: S, ver: VER, keNext: function () { return keNext(); }, code128B: code128B, why: function (d, h, l) { return why(d, h, l); }, weekCtx: weekCtx, win: WIN, tilt: TILT, tiltKick: function () { tiltKick(); } };
/* QC: nạp máy chủ giả (qc.js — module) + bảng QC rồi mới khởi động; đặt đồng hồ trang theo đồng hồ giả trước khi vẽ màn đầu.
   Không nạp được thì báo lỗi, KHÔNG bao giờ lui về máy chủ thật. */
function qcStart() {
  var done = false;
  function fail() {
    if (done) return; done = true;
    $('#main').innerHTML = '<div class="ctr st"><div class="col"><div class="ttl"><h1 class="h56">Không mở được chế độ QC.</h1><p class="b16">Tải lại trang để thử lại.</p></div></div></div>';
  }
  var css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'qc.css?v=' + VER; document.head.appendChild(css);
  var s = document.createElement('script'); s.type = 'module'; s.src = 'qc.js?v=' + VER;
  s.onerror = fail;
  s.onload = function () {
    var q = window.QCB;
    if (!q || !q.ready) { fail(); return; }
    q.ready.then(function (r) { if (done) return; done = true; LS.set('lt_skew', String(Math.round(r.skew))); boot(); }, fail);
  };
  document.head.appendChild(s);
}
if (QC) qcStart(); else boot();
/* mở lại trang tức thì: service worker giữ sẵn tệp tĩnh (sw.js) — đăng ký sau khi trang đã tải xong, không tranh băng thông */
(function () {
  if (!('serviceWorker' in navigator) || !window.isSecureContext) return;
  function reg() { try { navigator.serviceWorker.register('sw.js', { scope: './' }).catch(function () { /* không có cũng chạy bình thường */ }); } catch (e) { /* bỏ qua */ } }
  if (document.readyState === 'complete') reg(); else window.addEventListener('load', reg);
})();
})();
