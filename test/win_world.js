/* Máy chủ giả cho test cửa sổ nhịp tập (ui_win.js): state thật của LichTuan.gs (dữ liệu bịa), thay số buổi còn / hạn / nhịp gói theo ca thử,
   tự trả lt_pace · lt_pace_seen (Apps Script không có hai lệnh này). Phép tính pace ở đây chép paceOf của máy chủ. */
'use strict';
const { backend, attach, vn, API } = require('./ui_harness');
const DAY = 864e5, MON = '2026-10-19';
const addD = (iso, n) => new Date(Date.parse(iso + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10);
const HDR = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Content-Type': 'application/json' };
/* bốn khách mẫu của bản mẫu đã duyệt: còn · ngày tới hạn · số buổi đã tập 4 tuần qua · (lần trước lệch bao nhiêu) */
const G = [{ left: 26, rest: 63, n: 10, d: 2 }, { left: 22, rest: 66, n: 5, d: 3 }, { left: 31, rest: 81, n: 4, d: 5 }, { left: 25, rest: 35, n: 6, d: 4 }];
/** dữ liệu lt_pace: g = {left, rest, n, wk?, over?}, kind, more = trường ghi đè (me = số buổi còn trên trang khi tuần này đã tập vài buổi) */
function win(g, kind, more) {
  const over = g.over !== undefined ? g.over : Math.round(g.left - g.n * g.rest / 28), o = { kind: kind, over: over, left: g.left, rest: g.rest, wk: g.wk || 4, n: g.n, still: false };
  if (kind !== 'first') { o.since = '2026-10-06'; o.did = { worse: 1, same: 2, better: Math.min(5, g.n), ok: 6 }[kind]; o.prev = { worse: over - g.d, same: over, better: Math.min(g.left, over + g.d + 1), ok: 6 }[kind]; if (kind === 'ok') o.over = 0; }
  return Object.assign(o, more);
}
function paceOf(w) {
  if (w.over < 2) return null;
  const at = k => Math.round(w.left - k * w.rest / 7); let need = 2; while (at(need) >= 2) need++;
  const p = { rate: Math.round(w.n * 700 / 28) / 100, days: 28, need: need, over: w.over, left: w.left, rest: w.rest }; if (need > 4) p.overMax = at(4); return p;
}
/** be.w = dữ liệu cửa sổ (null = máy chủ nói không mở · 'cu' = máy chủ cũ, lệnh lạ) · opt.at: mốc giờ · opt.log: phiếu có sẵn · opt.ye: {coach} = khách được hỏi chấm điểm coach */
function world(w, opt) {
  opt = opt || {};
  const be = backend(opt.at || vn('2026-10-18', '07:00'), opt);
  be.w = w; be.ye = opt.ye || null; be.yeGot = []; be.yeSeen = 0; be.yeFail = false; be.seen = 0; be.paceDelay = 0; be.acts = [];
  const real = be.env.ltDoPost_;
  be.env = Object.assign({}, be.env, { ltDoPost_: b => {
    const r = real(b);
    if (r && r.me && be.w && be.w !== 'cu') { r.me.left = be.w.me || be.w.left; r.me.exp = addD(MON, be.w.rest - 1); r.pace = paceOf(be.w); if (!r.pace) delete r.pace; }
    return r;
  } });
  be.attach = async page => {
    await attach(page, be);
    await page.route(API + '**', async route => {
      let b = {}; try { b = JSON.parse(route.request().postData() || '{}'); } catch (e) { /* trống */ }
      be.acts.push(b.action);
      /* cửa sổ chấm điểm coach: như ye.js của máy chủ (hỏi tới khi chấm, phiếu đầu tiên thắng) */
      if (b.action === 'lt_ye' || b.action === 'lt_ye_seen') {
        if (be.yeFail) { await route.abort('failed'); return; }
        const dup = b.action === 'lt_ye' && be.yeGot.length > 0;
        if (b.action === 'lt_ye_seen') be.yeSeen++; else { be.ye = null; if (!dup) be.yeGot.push([b.a, b.b]); }
        await route.fulfill({ status: 200, headers: HDR, body: JSON.stringify(dup ? { ok: true, now: be.clock.now, dup: true } : { ok: true, now: be.clock.now }) }); return;
      }
      if (be.w === 'cu' || (b.action !== 'lt_pace' && b.action !== 'lt_pace_seen')) { await route.fallback(); return; }
      if (b.action === 'lt_pace_seen') { be.seen++; if (be.w && be.stick !== false) be.w = be.w.kind === 'ok' ? null : Object.assign({}, be.w, { still: true }); }
      else if (be.paceDelay) await new Promise(r => setTimeout(r, be.paceDelay));
      if (be.paceFail) { await route.abort('failed'); return; }
      await route.fulfill({ status: 200, headers: HDR, body: JSON.stringify(b.action === 'lt_pace' ? Object.assign({ ok: true, now: be.clock.now, win: be.w }, be.ye ? { ye: be.ye } : null) : { ok: true, now: be.clock.now }) });
    });
  };
  return be;
}
module.exports = { world, win, G, addD, MON, vn };
