/* Nhịp gói (chủ studio chốt 04/12) — chạy trên chế độ QC (?qc · máy chủ giả = mã Worker thật · SESSION LOG giả có lịch sử tập 5 tuần).
   Khúc Bảo Ngân 1515 (bậc 1: nhịp 2, cần 3, dư 7, hạn 24.12) · Đàm Thục Nghi 1616 (bậc 2: cần 5, tập 4 buổi mỗi tuần vẫn dư 3, hạn 15.11).
   Kiểm: desktop — thẻ thông báo trên sàn + biểu đồ một hàng · chấm / vạch / vòng / khoảng Acid đúng vị trí · vòng chạy theo số buổi đang
   chọn mà thẻ không vẽ lại · thẻ buổi tuỳ chọn cột trái nói lý do ("Để đúng nhịp" · "Để bớt dư"). Mobile (13:31: không đặt biểu đồ đầy đủ
   bên ngoài) — thẻ bản mini: tiêu đề + dải ô tuần này + "2 / 3 buổi" (đổi theo từng lần chọn, thẻ không vẽ lại); chạm → cửa sổ chi tiết có
   biểu đồ đầy đủ (thang số 0 … M) + chú giải. Chọn đủ → "Tuần này 3 buổi, đúng nhịp" · bỏ chọn → về câu cũ · bậc 2 chỉ nêu con số (không
   nút), chọn 4 vẫn còn phần thiếu · phiếu (bậc 1, cả màn "Đã đặt lịch"): "Thêm 1 buổi để đúng nhịp" → luồng Thêm buổi · thêm đủ → dòng biến
   mất · bậc 2: phiếu không có dòng · số và "buổi" dính nhau (nbsp) · hội viên khác không có thẻ · đặt muộn (giữa tuần) thắng nhịp gói ·
   trang thật (không ?qc, nhịp gói bật cho khách thật 05/12) + Apps Script giả: thẻ, lời hỏi, "Vẫn đặt", dưới ngưỡng không hỏi · 0 lỗi console / CSP.
   Lời nhắc lần 2: bấm Đặt khi còn thiếu → cửa sổ hỏi; đóng rồi bấm Đặt lại → hỏi lại MỖI lần (chủ studio 04/12 23:23), chỉ "Vẫn đặt k
   buổi" mới gửi. Câu chữ 23:23: "Bạn cần đặt tối thiểu 3 buổi để tập đúng hạn." · "Nếu chỉ tập 2 buổi mỗi tuần, đến 24.12 gói của bạn sẽ
   hết hạn với 7 buổi dư." · "Còn 26 buổi đến 24.12, duy trì mỗi tuần tối thiểu 3 buổi để dùng hết gói."
   Rà soát 05/12: lời hỏi cũ khi số buổi đổi (không gửi theo câu cũ) · nhịp hiện ra làm tròn xuống · hạn đúng CN cuối tuần → "Gói hết hạn" ·
   bậc 2 mini "w / 4 buổi" · nbsp số + "buổi" ở nút / dòng phiếu / "4 tuần qua".
   05/12 chiều: đổi lịch 24 → 12 giờ (+ tối đa 5 buổi, 06/12 về lại 4) — hằng số trang (LEAD · WMIN · WMAX) phải bằng máy chủ (LT).
   node test/ui_pace.js */
'use strict';
const { chromium } = require('playwright');
const { startServer, backend, attach, vn, API } = require('./ui_harness');

const EXE = require('./pw_exe');
const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
function ok(label, cond, extra) {
  if (cond) { pass++; console.log('  PASS  ' + label); }
  else { fail++; console.log('  FAIL  ' + label + (extra !== undefined ? '  ' + JSON.stringify(extra).slice(0, 700) : '')); }
}
async function until(fn, ms) { const t0 = Date.now(); while (Date.now() - t0 < (ms || 6000)) { try { if (await fn()) return true; } catch (e) { /* trang đang chuyển */ } await sleep(100); } return false; }

async function open(browser, server, mobile, scen) {
  const ctx = await browser.newContext(mobile ? { viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
                                              : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const t = { page, ctx, errs: [], hits: 0, desk: !mobile };
  page.on('pageerror', e => t.errs.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') t.errs.push('console: ' + m.text()); });
  await page.route(API + '**', r => { t.hits++; r.abort(); });
  await page.goto(server.url + 'img/favicon.svg');
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
  await page.goto(server.url + '?qc&tk3d=0');
  await page.waitForSelector('.qc-tab');
  if (scen) {
    await page.click('.qc-tab'); await page.waitForSelector('#qcp:not([hidden])');
    await Promise.all([page.waitForEvent('load'), page.click('#qcp [data-qc="scn"][data-k="' + scen + '"]')]);
    await page.waitForSelector('.qc-tab'); await sleep(300);
  }
  return t;
}
const view = page => page.evaluate(() => window.__lt.S.view);
async function waitView(page, v, ms) { await page.waitForFunction(x => window.__lt && window.__lt.S.view === x && !document.querySelector('.page.leave-fwd,.page.leave-back'), v, { timeout: ms || 8000 }); }
async function login(t, q, pin) {
  const page = t.page;
  await waitView(page, 'find');
  await page.fill('#q', q);
  await page.waitForSelector('.rrow');
  await page.locator('.rrow').first().click();
  await waitView(page, 'verify');
  await page.focus('#pin');
  await page.keyboard.type(pin);
  await page.locator(t.desk ? '#vgo' : '#vgoM').click();
  if (pin === '1515' || pin === '1616') t.win = await shutWin(page);
}
/** khách chậm: cửa sổ nhịp tập (27/12) mở ngay sau khi đăng nhập → ghi lại tiêu đề rồi đóng (cửa sổ có bộ kiểm riêng: ui_win.js) */
async function shutWin(page) {
  await page.waitForFunction(() => window.__lt.win.on, null, { timeout: 5000 });
  const h = await page.evaluate(() => document.querySelector('#nwT').textContent.replace(/\u00a0/g, ' '));
  await page.keyboard.press('Escape'); await page.waitForFunction(() => document.querySelector('#nw').hidden, null, { timeout: 3000 });
  return h;
}
async function signOut(page) {
  await page.evaluate(() => { [localStorage, sessionStorage].forEach(s => Object.keys(s).filter(k => k.indexOf('qc:') === 0 && k !== 'qc:lt_dev').forEach(k => s.removeItem(k))); });
  await page.reload(); await page.waitForSelector('.qc-tab');
}
const pick = async (t, d, h) => { await t.page.locator('#wkb .c[data-d="' + d + '"][data-h="' + h + '"] >> visible=true').first().click(); await sleep(150); };

/** biểu đồ đang hiện (desktop: sàn · mobile: cửa sổ chi tiết): vị trí theo % chiều rộng thang, đo bằng hình thật (getBoundingClientRect) */
async function chart(t, sel) {
  return t.page.evaluate(sel => {
    const e = document.querySelector(sel);
    if (!e) return null;
    const tr = e.querySelector('.pc-t').getBoundingClientRect(), x = el => { const r = el.getBoundingClientRect(); return Math.round((r.left + r.width / 2 - tr.left) / tr.width * 1000) / 10; };
    const ac = e.querySelector('.pc-ac').getBoundingClientRect(), rg = e.querySelector('.pc-rw');
    return { dot: x(e.querySelector('.pc-dt')), need: x(e.querySelector('.pc-nd')), ring: x(e.querySelector('.pc-rg')), ringOn: getComputedStyle(rg).opacity === '1',
             gap0: Math.round((ac.left - tr.left) / tr.width * 1000) / 10, gapW: Math.round(ac.width / tr.width * 1000) / 10,
             mx: e.querySelector('.pc-mx') ? x(e.querySelector('.pc-mx')) : null,
             labels: Array.from(e.querySelectorAll('.pc-lt,.pc-lb')).map(l => l.textContent.replace(/\u00a0/g, ' ')), aria: e.getAttribute('aria-label'),
             lg: Array.from(document.querySelectorAll('#sheet .pc-lg span')).map(l => l.textContent.replace(/\u00a0/g, ' ')).join('|') };
  }, sel || (t.desk ? '#floor .pc' : '#sheet .pc'));
}
/** thẻ mobile bản mini: lớp từng ô ('' = Acid còn thiếu · on = đã chọn · x = ẩn · cap = ô vượt tối đa) + số + câu đọc to; null nếu có biểu đồ đầy đủ ngoài thẻ */
async function mini(t) {
  return t.page.evaluate(() => {
    const e = document.querySelector('#mNote .pm');
    if (!e || document.querySelector('#mNote .pc')) return null;
    const vis = Array.from(e.querySelectorAll('.pm-s i')).map(i => i.className.replace('pm-', '') + (getComputedStyle(i).display === 'none' ? '-' : ''));
    return { segs: vis.join(','), l: e.querySelector('.pm-l').textContent.replace(/\u00a0/g, ' '), nb: /\u00a0buổi$/.test(e.querySelector('.pm-l').textContent), sr: e.querySelector('.pm-sr').textContent, h: Math.round(document.querySelector('#mNote .mnt').getBoundingClientRect().height) };
  });
}
/** lời hỏi lần 2 (ngăn kéo desktop · cửa sổ chi tiết mobile) + trạng thái: còn ở bảng đặt, số buổi đã gửi */
async function ask(t) {
  return t.page.evaluate(desk => {
    const h = document.querySelector(desk ? '#drawer' : '#sheet'), on = !!(h && !h.hidden && h.classList.contains('on'));
    const sp = x => (x || '').replace(/\u00a0/g, ' '), L = window.__lt.S;
    return { open: on, view: L.view, n: L.st.mine.sessions.length, picks: L.picks.length,
             t: on ? sp(h.querySelector('h2').textContent) : '', b: on ? sp((h.querySelector('.sh-b') || {}).textContent) : '',
             chart: !!(on && h.querySelector('.pc')), main: on ? ((h.querySelector('.btn-chinh') || {}).textContent || '') : '',
             btns: on ? Array.from(h.querySelectorAll('[data-a="pcmore"],[data-a="pcgo"]')).map(b => sp(b.textContent)).join('|') : '',
             nb: on ? Array.from(h.querySelectorAll('[data-a="pcmore"],[data-a="pcgo"]')).every(b => /\d\u00a0buổi$/.test(b.textContent)) : false };
  }, t.desk);
}
const closeAsk = t => t.page.locator(t.desk ? '#drawer [data-a="closedrawer"]' : '#sheet .sh-h [data-a="closesheet"]').click();
const pkText = page => page.evaluate(() => (document.querySelector('#pkList') || {}).textContent || '');
const near = (a, b) => Math.abs(a - b) <= 1.2;
async function note(t) {
  return t.page.evaluate(desk => {
    const sp = x => x && x.replace(/\u00a0/g, ' ');
    if (desk) { const n = document.querySelector('#floor .nt'); return n ? { t: sp(n.querySelector('.nt-t').textContent), raw: n.querySelector('.nt-t').textContent, b: sp((n.querySelector('.nt-b') || {}).textContent), warn: n.classList.contains('warn'), btn: !!n.querySelector('button'), ic: n.querySelector('.nt-ic path') && n.querySelector('.nt-ic path').getAttribute('d') } : null; }
    const n = document.querySelector('#mNote .mnt'), ic = n && n.querySelector(':scope>.ic path, .pcw-r>.ic path');
    return n ? { t: sp(n.querySelector('.mnt-t').textContent), raw: n.querySelector('.mnt-t').textContent, warn: n.classList.contains('warn'), ic: ic && ic.getAttribute('d') } : null;
  }, t.desk);
}
const CHECK = 'M3 12.5L9 18.5L21 5.5';

async function tier1(browser, server, mobile) {
  console.log('\n== bậc 1 · Khúc Bảo Ngân · ' + (mobile ? 'mobile 393 × 852' : 'desktop 1440 × 900') + ' ==');
  const t = await open(browser, server, mobile), page = t.page;
  await login(t, 'bao ngan', '1515');
  await waitView(page, 'book'); await sleep(900);
  let n = await note(t), c, m;
  ok('thẻ nhịp gói: "Bạn cần đặt tối thiểu 3 buổi để tập đúng hạn"', n && n.t === (mobile ? 'Bạn cần đặt tối thiểu 3 buổi để tập đúng hạn' : 'Bạn cần đặt tối thiểu 3 buổi để tập đúng hạn.') && !n.warn, n);
  ok('số và "buổi" dính nhau (nbsp): "3\\u00a0buổi"', n && n.raw.indexOf('3 buổi') > 0, n && n.raw);
  if (!mobile) {
    c = await chart(t);
    ok('thân: "Nếu chỉ tập 2 buổi mỗi tuần, đến 24.12 gói của bạn sẽ hết hạn với 7 buổi dư." · không nút trong thẻ', n.b === 'Nếu chỉ tập 2 buổi mỗi tuần, đến 24.12 gói của bạn sẽ hết hạn với 7 buổi dư.' && !n.btn, n);
    ok('biểu đồ: chấm 2 (50 %) · vạch cần 3 (75 %) · chưa có vòng · khoảng Acid 50 → 75 %', c && near(c.dot, 50) && near(c.need, 75) && !c.ringOn && near(c.gap0, 50) && near(c.gapW, 25), c);
    ok('nhãn: Cần 3 · 4 tuần qua · 0 · 4', c && c.labels.join('|') === 'Cần 3|4 tuần qua|0|4', c && c.labels);
  } else {
    m = await mini(t);
    ok('mobile: thẻ bản mini (không biểu đồ đầy đủ bên ngoài) · 3 ô Acid còn thiếu, ô thứ 4 ẩn · "0 / 3 buổi"', m && m.segs === ',,,x-' && m.l === '0 / 3 buổi', m);
    ok('mobile: thẻ mini gọn (tiêu đề tối đa 2 dòng, ≤ 88 px) · đọc to "… đang chọn 0 buổi, cần 3 buổi."', m && m.h <= 88 && /đang chọn 0 buổi, cần 3 buổi\.$/.test(m.sr), m);
  }
  const sel0 = t.desk ? '#floor .pc' : '#mNote .pm', el0 = await page.evaluateHandle(s => document.querySelector(s), sel0);
  await pick(t, '2026-10-20', 19); await sleep(500);
  if (!mobile) {
    c = await chart(t);
    ok('chọn 1: vòng ở 1 (25 %), khoảng Acid từ vòng tới vạch (25 → 75 %)', near(c.ring, 25) && c.ringOn && near(c.gap0, 25) && near(c.gapW, 50), c);
  } else {
    m = await mini(t);
    ok('chọn 1: ô 1 Mực, 2 ô Acid · "1 / 3 buổi"', m && m.segs === 'on,,,x-' && m.l === '1 / 3 buổi', m);
  }
  await pick(t, '2026-10-23', 19); await sleep(500);
  n = await note(t);
  if (!mobile) {
    c = await chart(t);
    ok('chọn 2: vòng trùng chấm (50 %), còn khoảng Acid 50 → 75 %, câu giữ nguyên', near(c.ring, 50) && near(c.gap0, 50) && near(c.gapW, 25) && /^Bạn cần đặt tối thiểu 3 buổi để tập đúng hạn/.test(n.t), [c, n]);
    ok('đọc to: "… tuần này đang chọn 2 buổi."', /cần 3 buổi, tuần này đang chọn 2 buổi\.$/.test(c.aria), c.aria);
    const pk = await pkText(page);
    ok('cột trái: buổi thứ 3 ghi "Để đúng nhịp" (không "Tuỳ chọn")', /Để đúng nhịp/.test(pk) && !/Tuỳ chọn/.test(pk), pk);
  } else {
    m = await mini(t);
    ok('chọn 2: 2 ô Mực, 1 ô Acid · "2 / 3 buổi" · câu giữ nguyên', m && m.segs === 'on,on,,x-' && m.l === '2 / 3 buổi' && /^Bạn cần đặt tối thiểu 3 buổi để tập đúng hạn/.test(n.t), [m, n]);
  }
  ok('chọn thêm buổi không vẽ lại thẻ (cùng phần tử ' + (mobile ? 'dải ô' : 'biểu đồ') + ')', await page.evaluate(o => o.a === document.querySelector(o.s), { a: el0, s: sel0 }));
  if (mobile) {
    await page.locator('#mNote .mnt').click();
    await page.waitForSelector('#sheet.on'); await sleep(400);
    const sh = await page.evaluate(() => ({ t: document.querySelector('#sheetT').textContent.replace(/ /g, ' '), b: ((document.querySelector('#sheet .sh-b') || {}).textContent || '').replace(/ /g, ' ') }));
    ok('chạm thẻ → cửa sổ chi tiết: "Bạn cần đặt tối thiểu 3 buổi để tập đúng hạn." + "Nếu chỉ tập 2 buổi mỗi tuần, đến 24.12 gói của bạn sẽ hết hạn với 7 buổi dư."', sh.t === 'Bạn cần đặt tối thiểu 3 buổi để tập đúng hạn.' && sh.b === 'Nếu chỉ tập 2 buổi mỗi tuần, đến 24.12 gói của bạn sẽ hết hạn với 7 buổi dư.', sh);
    c = await chart(t);
    ok('cửa sổ chi tiết: biểu đồ đầy đủ · chấm 2 (50 %) · vòng 2 (50 %) · vạch cần 3 (75 %) · khoảng Acid 50 → 75 %', c && near(c.dot, 50) && near(c.ring, 50) && c.ringOn && near(c.need, 75) && near(c.gapW, 25), c);
    ok('cửa sổ chi tiết: thang số (Cần 3 · 0 1 2 3 4) + chú giải "4 tuần qua · Tuần này · Cần · Còn thiếu"', c && c.labels.join('|') === 'Cần 3|0|1|2|3|4' && c.lg === '4 tuần qua|Tuần này|Cần|Còn thiếu', c);
    await page.locator('#sheet [data-a="closesheet"] >> visible=true').first().click(); await sleep(400);
  }
  await pick(t, '2026-10-21', 19); await sleep(900);
  n = await note(t);
  ok('chọn đủ 3: "Tuần này 3 buổi, đúng nhịp" · icon dấu tích', n && n.t === (mobile ? 'Tuần này 3 buổi, đúng nhịp' : 'Tuần này 3 buổi, đúng nhịp.') && n.ic === CHECK, n);
  if (!mobile) {
    c = await chart(t);
    ok('chọn đủ 3: vòng chạm vạch (75 %), hết khoảng Acid', near(c.ring, 75) && c.gapW < 0.5, c);
    ok('thân khi đủ: "Còn 26 buổi đến 24.12, duy trì mỗi tuần tối thiểu 3 buổi để dùng hết gói."', n.b === 'Còn 26 buổi đến 24.12, duy trì mỗi tuần tối thiểu 3 buổi để dùng hết gói.', n);
    const pk = await pkText(page);
    ok('cột trái: buổi thứ 4 lại là "Tuỳ chọn" (đã đủ nhịp)', /Tuỳ chọn/.test(pk) && !/Để đúng nhịp/.test(pk), pk);
  } else {
    m = await mini(t);
    ok('chọn đủ 3: 3 ô Mực, hết ô Acid · "3 / 3 buổi"', m && m.segs === 'on,on,on,x-' && m.l === '3 / 3 buổi', m);
  }
  await pick(t, '2026-10-21', 19); await sleep(900);
  n = await note(t);
  if (!mobile) { c = await chart(t); ok('bỏ chọn về 2: câu cũ + khoảng Acid trở lại', /^Bạn cần đặt tối thiểu 3 buổi để tập đúng hạn/.test(n.t) && near(c.gapW, 25) && near(c.ring, 50), [n, c]); }
  else { m = await mini(t); ok('bỏ chọn về 2: câu cũ + ô Acid trở lại', /^Bạn cần đặt tối thiểu 3 buổi để tập đúng hạn/.test(n.t) && m && m.segs === 'on,on,,x-', [n, m]); }
  /* lời nhắc lần 2 (chủ studio 04/12 14:39): bấm Đặt khi mới 2 / 3 buổi → hỏi trước khi gửi · 23:23: hỏi lại MỖI lần bấm Đặt khi còn
     thiếu (đóng cửa sổ rồi bấm Đặt không được gửi luôn) — chỉ "Vẫn đặt 2 buổi" mới gửi */
  const cta = () => page.locator(t.desk ? '#cta' : '#ctaM').click();
  await cta(); await sleep(800);
  let q = await ask(t);
  ok('bấm Đặt với 2 / 3 buổi: hỏi lại trước khi gửi (' + (mobile ? 'cửa sổ chi tiết' : 'ngăn kéo có màn che') + '), chưa gửi gì', q.open && q.view === 'book' && q.n === 0 && q.picks === 2, q);
  ok('lời hỏi: "Bạn cần đặt tối thiểu 3 buổi để tập đúng hạn." · "Nếu chỉ tập 2 buổi mỗi tuần, đến 24.12 gói của bạn sẽ hết hạn với 7 buổi dư." · có biểu đồ',
     q.t === 'Bạn cần đặt tối thiểu 3 buổi để tập đúng hạn.' && q.b === 'Nếu chỉ tập 2 buổi mỗi tuần, đến 24.12 gói của bạn sẽ hết hạn với 7 buổi dư.' && q.chart, q);
  ok('nút: "Chọn thêm 1 buổi" (chính, Acid) · "Vẫn đặt 2 buổi" · số và "buổi" dính nhau (nbsp)', q.btns === 'Chọn thêm 1 buổi|Vẫn đặt 2 buổi' && q.main.replace(/\u00a0/g, ' ') === 'Chọn thêm 1 buổi' && q.nb, q);
  await closeAsk(t); await sleep(600);
  n = await note(t); q = await ask(t);
  ok('đóng không chọn: lời hỏi nằm lại trên ' + (mobile ? 'thẻ' : 'sàn') + (mobile ? '' : ' (kèm hai nút)') + ' (cảnh báo), vẫn 2 buổi đang chọn, chưa gửi',
     !q.open && n && /^Bạn cần đặt tối thiểu 3 buổi để tập đúng hạn/.test(n.t) && n.warn && (mobile || n.btn) && q.picks === 2 && q.n === 0, [n, q]);
  await cta(); await sleep(800);
  q = await ask(t);
  ok('đóng rồi bấm Đặt lần nữa: lời hỏi hiện lại, chưa gửi', q.open && q.view === 'book' && q.n === 0 && q.picks === 2 && q.t === 'Bạn cần đặt tối thiểu 3 buổi để tập đúng hạn.', q);
  await closeAsk(t); await sleep(600);
  await cta(); await sleep(800);
  q = await ask(t);
  ok('bấm Đặt lần thứ ba: vẫn hỏi, vẫn chưa gửi', q.open && q.n === 0 && q.picks === 2, q);
  await closeAsk(t); await sleep(600);
  await pick(t, '2026-10-21', 19); await sleep(800);
  n = await note(t);
  ok('chọn thêm một ô: lời hỏi tự gỡ → "Tuần này 3 buổi, đúng nhịp"', n && /^Tuần này 3 buổi, đúng nhịp/.test(n.t), n);
  await pick(t, '2026-10-21', 19); await sleep(800);
  await cta(); await sleep(800);
  q = await ask(t);
  ok('bỏ chọn về 2 rồi bấm Đặt: hỏi lại', q.open && q.n === 0 && q.picks === 2, q);
  /* "Vẫn đặt 2 buổi" → màn "Đã đặt lịch" có dòng "Thêm 1 buổi để đúng nhịp" · "Xong" → phiếu thường vẫn có */
  await page.locator((t.desk ? '#drawer' : '#sheet') + ' [data-a="pcgo"]').click();
  await waitView(page, 'ticket'); await sleep(900);
  ok('"Vẫn đặt 2 buổi": gửi 2 buổi', await page.evaluate(() => window.__lt.S.st.mine.sessions.length === 2));
  const ln0 = await page.evaluate(() => { const b = document.querySelector('#prLine .prl'); return b ? { t: b.textContent.replace(/\u00a0/g, ' '), nb: /1\u00a0buổi/.test(b.textContent), a: b.dataset.a, v: window.__lt.S.tkVariant } : null; });
  ok('vừa đặt 2 buổi (màn "Đã đặt lịch"): "Thêm 1 buổi để đúng nhịp"', ln0 && ln0.t === 'Thêm 1 buổi để đúng nhịp' && ln0.nb && ln0.a === 'goadd' && ln0.v !== 'home', ln0);
  await page.locator('[data-a="tkdone"] >> visible=true').first().click(); await sleep(1200);
  const ln = await page.evaluate(() => { const b = document.querySelector('#prLine .prl'); return b ? { t: b.textContent.replace(/\u00a0/g, ' '), a: b.dataset.a } : null; });
  ok('phiếu thường: "Thêm 1 buổi để đúng nhịp" → luồng Thêm buổi', ln && ln.t === 'Thêm 1 buổi để đúng nhịp' && ln.a === 'goadd', ln);
  await page.locator('#prLine .prl').click();
  await waitView(page, 'book'); await sleep(600);
  ok('bấm dòng → màn Thêm buổi', await page.evaluate(() => window.__lt.S.addMode === true));
  n = await note(t);
  ok('Thêm buổi: thẻ nhịp gói thay thông báo Thêm buổi', n && /^Bạn cần đặt tối thiểu 3 buổi để tập đúng hạn/.test(n.t), n);
  if (mobile) { m = await mini(t); ok('Thêm buổi: dải ô tính cả buổi đã đặt · "2 / 3 buổi"', m && m.segs === 'on,on,,x-' && m.l === '2 / 3 buổi' && /đang chọn 2 buổi/.test(m.sr), m); }
  else { const pk = await pkText(page); ok('Thêm buổi: cột trái "Chọn buổi 3" (buổi bắt buộc của luồng thêm)', /Chọn buổi 3/.test(pk), pk); }
  await pick(t, '2026-10-21', 19); await sleep(900);
  n = await note(t);
  ok('Thêm buổi chọn 1: "Tuần này 3 buổi, đúng nhịp"', n && /^Tuần này 3 buổi, đúng nhịp/.test(n.t) && n.ic === CHECK, n);
  await page.locator(t.desk ? '#cta' : '#ctaM').click();
  await waitView(page, 'ticket'); await sleep(900);
  const ln1 = await page.evaluate(() => document.querySelector('#prLine').textContent);
  ok('đã thêm đủ 3 buổi (màn vừa thêm): không còn dòng nhịp', ln1 === '', ln1);
  await page.locator('[data-a="tkdone"] >> visible=true').first().click(); await sleep(1200);
  const ln2 = await page.evaluate(() => document.querySelector('#prLine').textContent);
  ok('phiếu thường: không còn dòng nhịp', ln2 === '', ln2);
  ok('không lệnh nào ra máy chủ thật · 0 lỗi console / CSP', t.hits === 0 && t.errs.length === 0, t.errs);
  await t.ctx.close();
}

async function tier2(browser, server, mobile) {
  console.log('\n== bậc 2 · Đàm Thục Nghi · ' + (mobile ? 'mobile' : 'desktop') + ' ==');
  const t = await open(browser, server, mobile), page = t.page;
  await login(t, 'thuc nghi', '1616');
  await waitView(page, 'book'); await sleep(900);
  let n = await note(t), c, m;
  ok('thẻ bậc 2: "Bạn cần đặt đủ 4 buổi để bớt buổi dư" · cảnh báo', n && n.t === (mobile ? 'Bạn cần đặt đủ 4 buổi để bớt buổi dư' : 'Bạn cần đặt đủ 4 buổi để bớt buổi dư.') && n.warn, n);
  if (!mobile) {
    c = await chart(t);
    ok('thân: "Mỗi tuần đặt tối đa 4 buổi. Kể cả tập đủ 4 buổi mỗi tuần, đến 15.11 gói của bạn vẫn sẽ hết hạn với 3 buổi dư." · không nút', n.b === 'Mỗi tuần đặt tối đa 4 buổi. Kể cả tập đủ 4 buổi mỗi tuần, đến 15.11 gói của bạn vẫn sẽ hết hạn với 3 buổi dư.' && !n.btn, n);
    ok('thang tới 5: chấm 2,5 (50 %) · vạch "Tối đa" 4 (80 %) · cần 5 (100 %)', c && near(c.dot, 50) && near(c.mx, 80) && near(c.need, 100), c);
    ok('nhãn: Cần 5 · 4 tuần qua · 0 · Tối đa', c && c.labels.join('|') === 'Cần 5|4 tuần qua|0|Tối đa', c && c.labels);
  } else {
    m = await mini(t);
    ok('mobile mini: 4 ô Acid + ô tách riêng phần vượt tối đa · "0 / 4 buổi" (cùng câu "đặt đủ 4 buổi") · đọc to "tối đa 4 buổi"', m && m.segs === ',,,,cap' && m.l === '0 / 4 buổi' && m.nb && /đang chọn 0 buổi, tối đa 4 buổi\.$/.test(m.sr), m);
  }
  for (const d of ['2026-10-19', '2026-10-21']) await pick(t, d, 19);
  await sleep(500);
  if (!mobile) { const pk = await pkText(page); ok('cột trái: buổi thứ 3 ghi "Để bớt dư"', /Để bớt dư/.test(pk) && !/Tuỳ chọn/.test(pk), pk); }
  for (const d of ['2026-10-23', '2026-10-24']) await pick(t, d, 19);
  await sleep(900);
  n = await note(t);
  if (!mobile) {
    c = await chart(t);
    ok('chọn 4: "Tuần này 4 buổi, mức tối đa." (không có "đúng nhịp") · vẫn cảnh báo · vòng ở Tối đa (80 %) · còn khoảng Acid 80 → 100 %', n.t === 'Tuần này 4 buổi, mức tối đa.' && n.warn && n.b === 'Mỗi tuần đặt tối đa 4 buổi. Kể cả tập đủ 4 buổi mỗi tuần, đến 15.11 gói của bạn vẫn sẽ hết hạn với 3 buổi dư.' && near(c.ring, 80) && near(c.gapW, 20), [n, c]);
  } else {
    m = await mini(t);
    ok('chọn 4: "Tuần này 4 buổi, mức tối đa" · 4 ô Mực + ô vượt tối đa vẫn Acid · "4 / 4 buổi"', n.t === 'Tuần này 4 buổi, mức tối đa' && n.warn && m && m.segs === 'on,on,on,on,cap' && m.l === '4 / 4 buổi', [n, m]);
    await page.locator('#mNote .mnt').click();
    await page.waitForSelector('#sheet.on'); await sleep(400);
    c = await chart(t);
    ok('cửa sổ chi tiết bậc 2: thang 0 … 5 · vạch Tối đa 80 % · vòng 80 % · chú giải có "Tối đa"', c && c.labels.join('|') === 'Cần 5|0|1|2|3|4|5' && near(c.mx, 80) && near(c.ring, 80) && near(c.gapW, 20) && c.lg === '4 tuần qua|Tuần này|Cần|Tối đa|Còn thiếu', c);
    await page.locator('#sheet [data-a="closesheet"] >> visible=true').first().click(); await sleep(400);
  }
  /* lời nhắc lần 2 bậc 2: còn 3 buổi (dưới tối đa 4) → hỏi · "Chọn thêm 1 buổi" → về bảng */
  await pick(t, '2026-10-24', 19); await sleep(500);
  await page.locator(t.desk ? '#cta' : '#ctaM').click(); await sleep(800);
  let q = await ask(t);
  ok('bậc 2 · bấm Đặt với 3 buổi: hỏi "Bạn cần đặt đủ 4 buổi để bớt buổi dư." · "Nếu chỉ tập 3 buổi mỗi tuần, đến 15.11 gói của bạn sẽ hết hạn với 7 buổi dư. Tập đủ 4 buổi mỗi tuần thì còn dư 3 buổi."',
     q.open && q.n === 0 && q.t === 'Bạn cần đặt đủ 4 buổi để bớt buổi dư.' && q.b === 'Nếu chỉ tập 3 buổi mỗi tuần, đến 15.11 gói của bạn sẽ hết hạn với 7 buổi dư. Tập đủ 4 buổi mỗi tuần thì còn dư 3 buổi.' && q.btns === 'Chọn thêm 1 buổi|Vẫn đặt 3 buổi', q);
  await page.locator((t.desk ? '#drawer' : '#sheet') + ' [data-a="pcmore"]').click(); await sleep(700);
  n = await note(t); q = await ask(t);
  ok('"Chọn thêm 1 buổi": đóng lời hỏi, về thẻ nhịp bậc 2, vẫn 3 buổi đang chọn, chưa gửi', !q.open && q.view === 'book' && q.picks === 3 && q.n === 0 && /^Bạn cần đặt đủ 4 buổi để bớt buổi dư/.test(n.t) && (mobile || !n.btn), [n, q]);
  await pick(t, '2026-10-24', 19); await sleep(500);
  await page.locator(t.desk ? '#cta' : '#ctaM').click();
  await waitView(page, 'ticket'); await sleep(800);
  ok('chọn đủ 4 rồi bấm Đặt: gửi luôn (đã đủ tối đa, không hỏi)', await page.evaluate(() => window.__lt.S.st.mine.sessions.length === 4));
  ok('màn "Đã đặt lịch" bậc 2: không có dòng nhịp', await page.evaluate(() => document.querySelector('#prLine').textContent === ''));
  await page.locator('[data-a="tkdone"] >> visible=true').first().click(); await sleep(1200);
  ok('phiếu bậc 2: không có dòng nhịp', await page.evaluate(() => document.querySelector('#prLine').textContent === ''));
  ok('không lệnh nào ra máy chủ thật · 0 lỗi console / CSP', t.hits === 0 && t.errs.length === 0, t.errs);
  await t.ctx.close();
}

/* "Vẫn đặt 2 buổi": gửi đúng 2 buổi → màn "Đã đặt lịch" + dòng "Thêm 1 buổi để đúng nhịp" */
async function askGo(browser, server, mobile) {
  console.log('\n== lời nhắc lần 2 · "Vẫn đặt" · ' + (mobile ? 'mobile 320 × 568' : 'desktop 960 × 700') + ' ==');
  const t = await open(browser, server, mobile), page = t.page;
  if (mobile) await page.setViewportSize({ width: 320, height: 568 }); else await page.setViewportSize({ width: 960, height: 700 });
  await login(t, 'bao ngan', '1515');
  await waitView(page, 'book'); await sleep(900);
  await pick(t, '2026-10-20', 19); await pick(t, '2026-10-23', 19);
  await page.locator(t.desk ? '#cta' : '#ctaM').click(); await sleep(800);
  let q = await ask(t);
  const fit = await page.evaluate(desk => { const h = document.querySelector(desk ? '#drawer' : '#sheet'); const b = h.querySelector('[data-a="pcgo"]').getBoundingClientRect(); return { sw: document.documentElement.scrollWidth, vw: innerWidth, bottom: Math.round(b.bottom), vh: innerHeight, bh: Math.round(b.height) }; }, t.desk);
  ok('lời hỏi vừa màn (nút trong màn, cao ≥ 44 px, không tràn ngang)', q.open && fit.sw === fit.vw && fit.bottom <= fit.vh && fit.bh >= 44, fit);
  await page.locator((t.desk ? '#drawer' : '#sheet') + ' [data-a="pcgo"]').click();
  await waitView(page, 'ticket'); await sleep(900);
  const r = await page.evaluate(() => ({ n: window.__lt.S.st.mine.sessions.length, ln: ((document.querySelector('#prLine .prl') || {}).textContent || '').replace(/\u00a0/g, ' '), dr: !document.querySelector('#drawer.on,#sheet.on') }));
  ok('"Vẫn đặt 2 buổi": gửi 2 buổi → màn "Đã đặt lịch" có "Thêm 1 buổi để đúng nhịp", lời hỏi đã đóng', r.n === 2 && r.ln === 'Thêm 1 buổi để đúng nhịp' && r.dr, r);
  ok('không lệnh nào ra máy chủ thật · 0 lỗi console / CSP', t.hits === 0 && t.errs.length === 0, t.errs);
  await t.ctx.close();
}

async function others(browser, server) {
  console.log('\n== hội viên khác · thứ tự thông báo ==');
  let t = await open(browser, server, false), page = t.page;
  /* nhịp hiện ra làm tròn XUỐNG (rà soát 05/12): 2,95 → "2,9" (làm tròn thường ra "3" = đúng "cần 3", thẻ tự mâu thuẫn) */
  await login(t, 'bao ngan', '1515');
  await waitView(page, 'book'); await sleep(700);
  await page.evaluate(() => { window.__lt.S.st.pace.rate = 2.95; });
  await pick(t, '2026-10-20', 19); await pick(t, '2026-10-20', 19); await sleep(700);
  let nr = await note(t);
  ok('nhịp 2,95 / cần 3: "Nếu chỉ tập 2,9 buổi mỗi tuần …" (không phải 3)', nr && /^Nếu chỉ tập 2,9 buổi mỗi tuần/.test(nr.b), nr);
  await signOut(page);
  await login(t, 'minh khoi', '1111');
  await waitView(page, 'book'); await sleep(900);
  ok('Trịnh Minh Khôi (đủ nhịp): không có thẻ nhịp, không biểu đồ', await page.evaluate(() => !document.querySelector('.pc') && !(window.__lt.S.st || {}).pace));
  await signOut(page);
  await login(t, 'bao ngan', '1515');
  await waitView(page, 'ticket').catch(() => {});
  await t.ctx.close();
  /* giữa tuần (T4 21.10 08:30, đặt muộn): thông báo đặt muộn đứng trước nhịp gói */
  t = await open(browser, server, false, 'giua'); page = t.page;
  await login(t, 'bao ngan', '1515');
  await waitView(page, 'book'); await sleep(900);
  const n = await note(t);
  ok('giữa tuần: thông báo "Đặt muộn …" thắng nhịp gói (máy chủ vẫn gửi pace)', n && /^Đặt muộn/.test(n.t) && await page.evaluate(() => !!window.__lt.S.st.pace && !document.querySelector('.pc')), n);
  ok('0 lỗi console / CSP', t.errs.length === 0, t.errs);
  await t.ctx.close();
}

/* trang thật (không ?qc) — nhịp gói BẬT cho khách thật (05/12) · máy chủ = Apps Script giả (LichTuan.gs thật): kiểm trọn vòng phía dự phòng.
   Hoàng Đức Nam (901): còn 10 buổi, hạn 21.11, chưa tập buổi nào trong 28 ngày.
   (a) CN 18.10: 34 ngày tới hạn → cần 2 (2 buổi mỗi tuần dư 0,29 → 0; làm tròn lên cũ ra 3) → thẻ, chọn 2 "đúng nhịp", gửi luôn, phiếu không còn dòng.
   (b) CN 01.11: 20 ngày tới hạn → máy chủ gửi 3 (dư 1,43, dưới 2), trang nói 4 (27/12: ít nhất để dư 0, như cửa sổ nhịp tập) · giữ 2 buổi dư 4 → bấm Đặt hỏi, đóng rồi bấm lại vẫn hỏi, "Vẫn đặt 2 buổi" mới gửi. */
async function live(browser, server, mobile) {
  console.log('\n== trang thật (không ?qc) · nhịp gói bật · Apps Script · ' + (mobile ? 'mobile 393 × 852' : 'desktop 1440 × 900') + ' ==');
  for (const [day, cut] of [['2026-10-18', 'a'], ['2026-11-01', 'b']]) {
    const be = backend(vn(day, '07:00'));
    const ctx = await browser.newContext(mobile ? { viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage(), errs = [], got = [], t = { page, desk: !mobile };
    page.on('pageerror', e => errs.push('pageerror: ' + e.message));
    page.on('console', m => { if (m.type() === 'error') errs.push(m.type() + ': ' + m.text()); });
    page.on('response', async r => { if (r.url().indexOf(API) === 0 && r.request().method() === 'POST') { try { const j = await r.json(); if (j.pace) got.push(j.pace); } catch (e) { /* bỏ qua */ } } });
    await attach(page, be);
    await page.goto(server.url);
    await page.waitForSelector('.pg-find');
    await page.fill('#q', 'duc nam'); await page.waitForSelector('.rrow'); await page.locator('.rrow').first().click();
    await page.waitForSelector('.pg-verify'); await page.focus('#pin'); await page.keyboard.type('0001'); await page.locator(mobile ? '#vgoM' : '#vgo').click();
    await page.waitForSelector('.pg-book'); await sleep(1500);
    const v = await page.evaluate(() => ({ qc: !!document.querySelector('.qc-tab'), ver: window.__lt.ver }));
    ok(cut + ': trang thật (không có bảng QC)', !v.qc, v);
    let n = await note(t);
    if (cut === 'a') {
      ok('a: Apps Script gửi pace {rate 0, days 28, need 2, over 10, left 10, rest 34}', got.length > 0 && JSON.stringify(got[0]) === JSON.stringify({ rate: 0, days: 28, need: 2, over: 10, left: 10, rest: 34 }), got[0]);
      ok('a: thẻ "Bạn cần đặt tối thiểu 2 buổi để tập đúng hạn"', n && n.t === (mobile ? 'Bạn cần đặt tối thiểu 2 buổi để tập đúng hạn' : 'Bạn cần đặt tối thiểu 2 buổi để tập đúng hạn.') && !n.warn, n);
      if (!mobile) {
        ok('a: thân "Còn 10 buổi đến 21.11. 4 tuần qua chưa có buổi nào." · có biểu đồ', n.b === 'Còn 10 buổi đến 21.11. 4 tuần qua chưa có buổi nào.' && await page.evaluate(() => !!document.querySelector('#floor .pc')), n);
      } else {
        const m = await mini(t);
        ok('a: mobile thẻ mini "0 / 2 buổi"', m && m.l === '0 / 2 buổi', m);
      }
      await pick(t, '2026-10-20', 19); await pick(t, '2026-10-23', 19); await sleep(900);
      n = await note(t);
      ok('a: chọn 2 → "Tuần này 2 buổi, đúng nhịp"', n && /^Tuần này 2 buổi, đúng nhịp/.test(n.t), n);
      await page.locator(mobile ? '#ctaM' : '#cta').click();
      await page.waitForSelector('.pg-tk'); await sleep(900);
      const r = await page.evaluate(() => ({ n: window.__lt.S.st.mine.sessions.length, ln: ((document.querySelector('#prLine .prl') || {}).textContent || '').replace(/\u00a0/g, ' '), dr: !document.querySelector('#drawer.on,#sheet.on') }));
      ok('a: đủ "cần" → bấm Đặt gửi luôn, không hỏi · phiếu không có dòng nhịp', r.n === 2 && r.dr && r.ln === '', r);
      ok('a: sổ (Apps Script) có đúng 2 dòng của Đức Nam', be.rows().filter(x => x[2] === 'B901DY' || x.indexOf('B901DY') >= 0).length === 2, be.rows().length);
    } else {
      ok('b: Apps Script gửi pace {rate 0, days 28, need 3, over 10, left 10, rest 20}', got.length > 0 && JSON.stringify(got[0]) === JSON.stringify({ rate: 0, days: 28, need: 3, over: 10, left: 10, rest: 20 }), got[0]);
      ok('b: thẻ "Bạn cần đặt tối thiểu 4 buổi để tập đúng hạn" (3 buổi còn dư 1)', n && /^Bạn cần đặt tối thiểu 4 buổi để tập đúng hạn/.test(n.t), n);
      await pick(t, '2026-11-03', 19); await pick(t, '2026-11-05', 19); await sleep(500);
      const cta = () => page.locator(mobile ? '#ctaM' : '#cta').click();
      await cta(); await sleep(800);
      let q = await ask(t);
      ok('b: bấm Đặt 2 / 4 buổi → hỏi · "Nếu chỉ tập 2 buổi mỗi tuần, đến 21.11 gói của bạn sẽ hết hạn với 4 buổi dư." · "Chọn thêm 2 buổi|Vẫn đặt 2 buổi"',
         q.open && q.n === 0 && q.t === 'Bạn cần đặt tối thiểu 4 buổi để tập đúng hạn.' && q.b === 'Nếu chỉ tập 2 buổi mỗi tuần, đến 21.11 gói của bạn sẽ hết hạn với 4 buổi dư.' && q.btns === 'Chọn thêm 2 buổi|Vẫn đặt 2 buổi' && q.chart, q);
      await closeAsk(t); await sleep(600);
      await cta(); await sleep(800);
      q = await ask(t);
      ok('b: đóng rồi bấm Đặt lại → hỏi lại, chưa gửi (sổ trống)', q.open && q.n === 0 && be.rows().length === 0, [q, be.rows().length]);
      await page.locator((mobile ? '#sheet' : '#drawer') + ' [data-a="pcgo"]').click();
      await page.waitForSelector('.pg-tk'); await sleep(900);
      const r = await page.evaluate(() => ({ n: window.__lt.S.st.mine.sessions.length, ln: ((document.querySelector('#prLine .prl') || {}).textContent || '').replace(/\u00a0/g, ' ') }));
      ok('b: "Vẫn đặt 2 buổi" → gửi 2 buổi · phiếu "Thêm 2 buổi để đúng nhịp"', r.n === 2 && r.ln === 'Thêm 2 buổi để đúng nhịp' && be.rows().length === 2, [r, be.rows().length]);
    }
    ok(cut + ': 0 lỗi console', errs.length === 0, errs);
    await ctx.close();
  }
}

/* lời hỏi cũ khi số buổi đổi (rà soát 05/12): bậc 2 (đích 4) · chọn 3 → hỏi (3) · (1) bảng làm mới gỡ một ô khi cửa sổ đang mở → "Vẫn đặt 3
   buổi" KHÔNG gửi 2 buổi theo câu cũ mà hỏi lại theo 2 · (2) đóng rồi bỏ một buổi ở cột trái → lời hỏi cũ trên sàn biến mất, bấm Đặt hỏi theo số mới */
async function stale(browser, server) {
  console.log('\n== lời hỏi cũ khi số buổi đổi · bậc 2 · desktop ==');
  const t = await open(browser, server, false), page = t.page;
  await login(t, 'thuc nghi', '1616');
  await waitView(page, 'book'); await sleep(900);
  for (const d of ['2026-10-19', '2026-10-21', '2026-10-23']) await pick(t, d, 19);
  await sleep(400);
  await page.locator('#cta').click(); await sleep(800);
  let q = await ask(t);
  ok('chọn 3 → hỏi "Nếu chỉ tập 3 buổi …" · "Vẫn đặt 3 buổi"', q.open && /^Nếu chỉ tập 3 buổi/.test(q.b) && /Vẫn đặt 3 buổi$/.test(q.btns), q);
  await page.evaluate(() => { window.__lt.S.picks.pop(); });   /* như bảng làm mới gỡ một ô (dropInvalid) khi cửa sổ đang mở */
  await page.locator('#drawer [data-a="pcgo"]').click(); await sleep(900);
  q = await ask(t);
  ok('(1) số buổi đổi khi đang hỏi → "Vẫn đặt" không gửi theo câu cũ, hỏi lại theo 2 buổi', q.open && q.n === 0 && q.picks === 2 && /^Nếu chỉ tập 2 buổi/.test(q.b) && /Vẫn đặt 2 buổi$/.test(q.btns), q);
  await page.locator('#drawer [data-a="pcmore"]').click(); await sleep(700);
  await pick(t, '2026-10-24', 19); await sleep(400);
  await page.locator('#cta').click(); await sleep(800);
  await closeAsk(t); await sleep(600);
  let n = await note(t);
  ok('đóng lời hỏi (3 buổi): lời hỏi nằm lại trên sàn kèm hai nút', n && n.btn && /^Bạn cần đặt đủ 4 buổi/.test(n.t), n);
  await page.locator('#app [data-a="unpick"][data-d="2026-10-24"]').first().click(); await sleep(800);
  n = await note(t);
  ok('(2) bỏ một buổi ở cột trái → lời hỏi cũ (3 buổi) biến mất khỏi sàn, về thẻ nhịp gói không nút', n && !n.btn && !/Vẫn đặt 3/.test(JSON.stringify(n)), n);
  await page.locator('#cta').click(); await sleep(800);
  q = await ask(t);
  ok('(2) bấm Đặt: hỏi theo 2 buổi, chưa gửi', q.open && q.n === 0 && /^Nếu chỉ tập 2 buổi/.test(q.b), q);
  ok('0 lỗi console / CSP', t.hits === 0 && t.errs.length === 0, t.errs);
  await t.ctx.close();
}

/* hạn đúng CN cuối tuần đang đặt, còn nhiều buổi hơn đặt được (rà soát 05/12): máy chủ không gửi nhịp gói (nhường thông báo hết hạn) →
   trang phải báo "Gói hết hạn" (trước chỉ báo khi hạn TRƯỚC ngày cuối tuần → khách không thấy gì). Lê Mỹ Ngọc 904: còn 30, hạn CN 28.02.27. */
async function expSun(browser, server) {
  console.log('\n== hạn đúng CN cuối tuần · trang thật + Apps Script ==');
  const be = backend(vn('2027-02-21', '07:00'));
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } }), page = await ctx.newPage(), errs = [], got = [];
  page.on('pageerror', e => errs.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errs.push(m.type() + ': ' + m.text()); });
  page.on('response', async r => { if (r.url().indexOf(API) === 0 && r.request().method() === 'POST') { try { const j = await r.json(); if (j.me) got.push(j); } catch (e) { /* bỏ qua */ } } });
  await attach(page, be);
  await page.goto(server.url);
  await page.waitForSelector('.pg-find');
  await page.fill('#q', 'my ngoc'); await page.waitForSelector('.rrow'); await page.locator('.rrow').first().click();
  await page.waitForSelector('.pg-verify'); await page.focus('#pin'); await page.keyboard.type('0004'); await page.click('#vgo');
  await page.waitForSelector('.pg-book'); await sleep(1200);
  const n = await note({ page, desk: true }), sub = await page.evaluate(() => (document.querySelector('#hSub') || {}).textContent || '');
  ok('máy chủ không gửi nhịp gói (hạn trong tuần đang đặt)', got.length > 0 && got[got.length - 1].pace === undefined && got[got.length - 1].me.exp === '2027-02-28', got.length && got[got.length - 1].me);
  ok('thông báo "Gói hết hạn … 28.02." · "… không mất 26 buổi còn lại."', n && /^Gói hết hạn .*28\.02\.$/.test(n.t) && /không mất 26 buổi còn lại\.$/.test(n.b), n);
  ok('dòng phụ: "Gói hết hạn … · đặt tối đa 4 buổi"', /^Gói hết hạn .*· đặt tối đa 4 buổi$/.test(sub.replace(/ /g, ' ')), sub);
  ok('0 lỗi console', errs.length === 0, errs);
  await ctx.close();
}

/* hằng số trang = máy chủ (mọi mốc 12 giờ từ 05/12 · tối đa 4 buổi — 05/12 nâng lên 5, 06/12 về lại 4): trang tự tính "Dưới 12 giờ" / giới hạn dự phòng / nhịp gói bậc 2 */
async function consts() {
  console.log('\n== hằng số trang = máy chủ ==');
  const { LT } = await import(require('url').pathToFileURL(require('path').join(__dirname, '..', 'worker', 'src', 'core.js')).href);
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'app.js'), 'utf8');
  const m = /\nvar LEAD = (\d+) \* HR, WMIN = (\d+), WMAX = (\d+);/.exec(src);
  ok('app.js LEAD = LT.LEAD (12 giờ) · WMIN = LT.MIN (2) · WMAX = LT.MAX (4)', !!m && +m[1] * 3600e3 === LT.LEAD && LT.LEAD === 12 * 3600e3 && +m[2] === LT.MIN && +m[3] === LT.MAX && LT.MAX === 4, [m && m.slice(1), LT.LEAD, LT.MIN, LT.MAX]);
  ok('máy chủ không còn mốc đổi lịch riêng (CHG_LEAD)', LT.CHG_LEAD === undefined);
  ok('trang vẫn hiểu mã buoi_duoi_24h của máy chủ cũ (lúc chuyển giao) bằng câu không nêu số giờ', /buoi_duoi_24h: \['Buổi này đã quá gần giờ tập để đổi\.', 'Chọn một buổi khác cần đổi\.'\]/.test(src));
  const gas = require('fs').readFileSync(require('path').join(__dirname, '..', 'backend', 'LichTuan.gs'), 'utf8');
  ok('Apps Script: LEAD 12 giờ · MIN 2 · MAX 4 · không CHG_LEAD', /LEAD: 12 \* 3600e3,/.test(gas) && /MIN: 2, MAX: 4,/.test(gas) && !/CHG_LEAD/.test(gas));
}

(async () => {
  await consts();
  const server = await startServer();
  const browser = await chromium.launch({ executablePath: EXE, args: ARGS });
  try {
    await tier1(browser, server, false);
    await tier1(browser, server, true);
    await tier2(browser, server, false);
    await tier2(browser, server, true);
    await askGo(browser, server, false);
    await askGo(browser, server, true);
    await others(browser, server);
    await live(browser, server, false);
    await live(browser, server, true);
    await stale(browser, server);
    await expSun(browser, server);
  } catch (e) { fail++; console.log('  FAIL  lỗi chạy test: ' + (e && e.stack || e)); }
  await browser.close();
  server.close && server.close();
  console.log('\n' + pass + ' PASS, ' + fail + ' FAIL');
  process.exit(fail ? 1 : 0);
})();
