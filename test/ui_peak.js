/* Ca 12:00 · ca 13:00 (07/12 bỏ giờ nghỉ trưa: 15 khung liền nhau) + gói ban ngày (MEMBERS cột "Khung giờ", chủ studio chốt 31/10 "Thấp điểm" 09–15 → 01/11 "Ban ngày" 06–17) — trang thật + máy chủ giả
   của chế độ QC (qc.js = mã Worker), desktop + mobile. node test/ui_peak.js
   1. Trịnh Minh Khôi (toàn thời gian · Quyết tick 13:00): bảng đủ 15 khung, có 12:00 và 13:00, không còn dải nghỉ trưa (12 · 13 · 14
      cách nhau đều như mọi hàng), đặt T2 12:00 + T3 13:00 → sổ giả ghi "12:00" · "13:00"
   1b. Vũ Thanh Hằng (Mai không tick 13:00): ô 13:00 xám "Coach nghỉ", 12:00 · 14:00 chọn được
   2. Văn Thục Đoan (ban ngày 1:1): bảng chỉ 06 … 16 (có 13), thông báo + Gói & luật nói rõ 06:00–17:00, đặt T2 12:00 + T3 16:00
   3. Tiêu Hạ Miên (1:2 · Lâm · ban ngày): bảng như gói ban ngày 1:1 (1:2 đặt mọi khung từ 01/11)
   4. Tạ Uyển Nhi (1:2 · Lâm · toàn thời gian) đặt T4 19:00 + T5 09:00: mời ở 19:00 không có Hạ Miên, ở 09:00 có → mời được,
      Hạ Miên thấy lời mời */
'use strict';
const { chromium } = require('playwright');
const { startServer, API, backend, attach, vn } = require('./ui_harness');
const EXE = require('./pw_exe'), ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
function ok(label, cond, extra) { if (cond) { pass++; console.log('  PASS  ' + label); } else { fail++; console.log('  FAIL  ' + label + (extra !== undefined ? '  ' + JSON.stringify(extra).slice(0, 600) : '')); } }
async function waitView(page, v) { await page.waitForFunction(x => window.__lt && window.__lt.S.view === x && !document.querySelector('.page.leave-fwd,.page.leave-back'), v, { timeout: 10000 }); }

async function run(browser, server, mobile) {
  console.log('\n== ' + (mobile ? 'mobile 393×852' : 'desktop 1440×900') + ' ==');
  const ctx = await browser.newContext(mobile ? { viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  let hits = 0;
  await page.route(API + '**', r => { hits++; r.abort(); });
  await page.goto(server.url + '?qc'); await page.waitForSelector('.qc-tab');
  const login = async (q, pin) => {
    await waitView(page, 'find');
    await page.fill('#q', q); await page.waitForSelector('.rrow'); await page.locator('.rrow').first().click();
    await waitView(page, 'verify'); await page.focus('#pin'); await page.keyboard.type(pin);
    await page.locator(mobile ? '#vgoM' : '#vgo').click();
  };
  const signOut = async () => {
    await page.evaluate(() => { [localStorage, sessionStorage].forEach(s => Object.keys(s).filter(k => k.indexOf('qc:') === 0 && k !== 'qc:lt_dev').forEach(k => s.removeItem(k))); });
    await page.reload(); await page.waitForSelector('.qc-tab');
  };
  const flushed = async () => { for (let i = 0; i < 50; i++) { const n = await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('qcsrv:do') || '{}')).filter(k => k.indexOf('j:') === 0).length); if (!n) return; await sleep(100); } };
  const so = kh => page.evaluate(kh => { const g = JSON.parse(localStorage.getItem('qcsrv:g')), rows = g['qc-out'].find(x => x.title === 'Sổ đặt lịch').rows;
    return rows.slice(4).filter(r => r && r[16] === kh && r[3] === '2026-W43' && r[11] === 'Đã đặt').map(r => r[4] + ' ' + r[6]).sort(); }, kh);
  const cell = (d, h) => page.locator('#wkb .c[data-d="' + d + '"][data-h="' + h + '"] >> visible=true').first();
  const book = async picks => { await waitView(page, 'book'); for (const [d, h] of picks) await cell(d, h).click(); await page.locator(mobile ? '#ctaM' : '#cta').first().click(); await waitView(page, 'ticket'); await flushed(); };
  /* bảng đang hiện: giờ các hàng (data-rows), có phải bảng con, còn dải nghỉ trưa không (07/12 bỏ), khe 12→13 · 13→14 bằng khe 07→08 */
  const grid = () => page.evaluate(() => {
    const wk = document.querySelector('#wk'), day = '2026-10-19';
    const box = h => { const c = document.querySelector('#wkb .c[data-d="' + day + '"][data-h="' + h + '"]'); if (!c) return null; const r = c.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, h: r.height }; };
    const rows = (wk.getAttribute('data-rows') || '').split(',').map(Number), gap = (a, b) => { const x = box(a), y = box(b); return x && y ? +(y.top - x.bottom).toFixed(2) : null; };
    const g78 = gap(7, 8), g1213 = gap(12, 13), g1314 = gap(13, 14), h13 = box(13), h12 = box(12);
    return { rows: rows.join(','), sub: wk.classList.contains('sub'), lunch: document.querySelectorAll('#wkb .lunch, #wkb .gap').length,
             even: g78 !== null && g1213 !== null && g1314 !== null && Math.abs(g1213 - g78) < 0.6 && Math.abs(g1314 - g78) < 0.6 && !!h13 && !!h12 && Math.abs(h13.h - h12.h) < 0.6, gaps: [g78, g1213, g1314],
             tl: Array.from(document.querySelectorAll('#wkb .tl .d, #wkb .tl .m')).filter(e => getComputedStyle(e).display !== 'none').map(e => e.textContent).join(' '),
             hscroll: document.documentElement.scrollWidth > window.innerWidth + 0.5, offpeak: window.__lt.S.st.offpeak || null };
  });
  const pageText = () => page.evaluate(() => document.body.innerText);

  /* 1 · toàn thời gian: bảng đủ 15 khung */
  await login('minh khoi', '1111'); await waitView(page, 'book');
  let g = await grid();
  ok('Minh Khôi (toàn thời gian): bảng đủ 15 khung 06 … 20 liền nhau, không phải bảng con', g.rows === '6,7,8,9,10,11,12,13,14,15,16,17,18,19,20' && !g.sub && !g.offpeak, g);
  ok('… không còn dải nghỉ trưa: 12:00 → 13:00 → 14:00 cách nhau đều như mọi hàng', g.lunch === 0 && g.even && !/Nghỉ trưa/i.test(await page.evaluate(() => document.querySelector('#wk').innerText)), g);
  ok('… cột giờ có 12:00 · 13:00 · 14:00 (desktop) / 12 · 13 · 14 (mobile)', mobile ? / 12 13 14 /.test(' ' + g.tl + ' ') : /12:00 13:00 14:00/.test(g.tl), g.tl);
  ok('… không cuộn ngang', !g.hscroll, g);
  ok('… T2 12:00 là ô trống chọn được', await page.evaluate(() => { const c = document.querySelector('#wkb .c[data-d="2026-10-19"][data-h="12"]'); return !!c && c.getAttribute('aria-disabled') !== 'true' && /12:00/.test(c.getAttribute('aria-label')); }));
  ok('… T2 13:00 (Quyết tick) là ô trống chọn được', await page.evaluate(() => { const c = document.querySelector('#wkb .c[data-d="2026-10-19"][data-h="13"]'); return !!c && c.getAttribute('aria-disabled') !== 'true' && /13:00/.test(c.getAttribute('aria-label') || ''); }));
  await book([['2026-10-19', 12], ['2026-10-20', 13]]);
  ok('Đặt T2 12:00 + T3 13:00 → phiếu, sổ giả ghi "12:00" · "13:00"', JSON.stringify(await so('B801DY')) === JSON.stringify(['2026-10-19 12:00', '2026-10-20 13:00']), await so('B801DY'));
  await signOut();

  /* 1b · coach không tick 13:00 (Mai): ô 13:00 xám "Coach nghỉ", hai bên chọn được */
  await login('thanh hang', '2222'); await waitView(page, 'book');
  const c13 = await page.evaluate(() => ['12', '13', '14'].map(h => { const c = document.querySelector('#wkb .c[data-d="2026-10-19"][data-h="' + h + '"]');
    return c ? { cls: c.className, dis: c.getAttribute('aria-disabled') === 'true', lb: c.getAttribute('aria-label') || '', tx: c.textContent } : null; }));
  ok('Thanh Hằng (Mai không tick 13:00): T2 13:00 khoá, ghi "Coach nghỉ"; 12:00 · 14:00 chọn được', !!c13[1] && c13[1].dis && /Coach nghỉ/i.test(c13[1].lb + ' ' + c13[1].tx) && c13[0] && !c13[0].dis && c13[2] && !c13[2].dis, c13);
  await signOut();

  /* 2 · gói ban ngày 1:1 */
  await login('thuc doan', '1313'); await waitView(page, 'book');
  g = await grid();
  ok('Thục Đoan (ban ngày): bảng con 06 … 16 liền nhau, có 13:00 (state offpeak.hours)', g.rows === '6,7,8,9,10,11,12,13,14,15,16' && g.sub && g.offpeak && g.offpeak.hours.join(',') === '6,7,8,9,10,11,12,13,14,15,16', g);
  ok('… không còn dải nghỉ trưa, 12 → 13 → 14 cách đều', g.lunch === 0 && g.even, g);
  let tx = await pageText();
  ok('… thông báo "Gói ban ngày · 06:00–17:00." (không còn chữ "thấp điểm")', /Gói ban ngày · 06:00–17:00\./.test(tx) && !/thấp điểm/i.test(tx), tx.slice(0, 400));
  ok('… không cuộn ngang', !g.hscroll, g);
  if (mobile) {
    /* mobile: chạm thẻ thông báo → cửa sổ chi tiết (thân thông báo) → nút chữ "Gói & luật đặt lịch" */
    await page.locator('.mnt >> visible=true').first().click(); await page.waitForSelector('#sheet.on'); await sleep(300);
    const nb = await page.evaluate(() => document.querySelector('#sheet').innerText);
    ok('… cửa sổ thông báo: "Đặt ở 06:00, 07:00, 08:00, 09:00, 10:00, 11:00, 12:00, 13:00, 14:00, 15:00 hoặc 16:00."', /Đặt ở 06:00, 07:00, 08:00, 09:00, 10:00, 11:00, 12:00, 13:00, 14:00, 15:00 hoặc 16:00\./.test(nb), nb.slice(0, 300));
    await page.locator('#sheet [data-a="info"]').click();
    await page.waitForFunction(() => /Gói & luật/.test((document.querySelector('#sheetT') || {}).textContent || '')); await sleep(300);
  } else { await page.locator('#floor [data-a="info"]').click(); await page.waitForSelector('#drawer.on'); await sleep(300); }
  const info = await page.evaluate(m => document.querySelector(m ? '#sheet' : '#drawer').innerText, mobile);
  ok('… Gói & luật: dòng "Khung giờ · Ban ngày · 06:00–17:00" + luật gói ban ngày', /Khung giờ\s*Ban ngày · 06:00–17:00/i.test(info) && /Gói ban ngày đặt trong 06:00–17:00: khung 06:00, 07:00, 08:00, 09:00, 10:00, 11:00, 12:00, 13:00, 14:00, 15:00 hoặc 16:00\./.test(info) && !/thấp điểm/i.test(info), info.slice(0, 600));
  if (mobile) { await page.locator('#sheet .sh-h [data-a="closesheet"]').click(); await page.waitForFunction(() => document.querySelector('#sheet').hidden); }
  else { await page.keyboard.press('Escape'); await page.waitForFunction(() => document.querySelector('#drawer').hidden); }
  await sleep(300);
  await book([['2026-10-19', 12], ['2026-10-20', 16]]);
  ok('Đặt T2 12:00 + T3 16:00 (buổi cuối 16:00–17:00) → phiếu, sổ giả đúng 2 dòng', JSON.stringify(await so('B812DY')) === JSON.stringify(['2026-10-19 12:00', '2026-10-20 16:00']), await so('B812DY'));
  await signOut();

  /* 3 · gói 1:2 ban ngày: mọi khung trong gói (khung ghép bỏ 01/11) */
  await login('ha mien', '1414'); await waitView(page, 'book');
  g = await grid();
  ok('Hạ Miên (1:2 · ban ngày): bảng con 06 … 16 có 13:00 như gói ban ngày 1:1, không còn dải nghỉ trưa', g.rows === '6,7,8,9,10,11,12,13,14,15,16' && g.sub && g.lunch === 0 && g.even, g);
  tx = await pageText();
  ok('… thông báo "Gói 1:2 ban ngày · 06:00–17:00.", không còn chữ "khung ghép"', /Gói 1:2 ban ngày · 06:00–17:00\./.test(tx) && !/khung ghép/.test(tx), tx.slice(0, 400));
  await signOut();

  /* 4 · mời tập đôi: bạn gói ban ngày chỉ hiện ở khung trong gói của bạn ấy */
  await login('uyen nhi', '5555'); await waitView(page, 'book');
  await book([['2026-10-21', 19], ['2026-10-22', 9]]);
  await page.locator('#prLine .prl').click(); await page.waitForSelector(mobile ? '#sheet.on' : '#drawer.on'); await sleep(300);
  const host = mobile ? '#sheet' : '#drawer';
  await page.locator(host + ' [data-a="invpick"][data-d="2026-10-21"]').click(); await sleep(200);
  const o19 = await page.$$eval(host + ' .pr-opt', els => els.map(e => e.textContent));
  ok('Uyển Nhi mời ở T4 19:00: có Thục Quyên, không có Hạ Miên (ban ngày)', o19.some(x => /Thục Quyên/.test(x)) && !o19.some(x => /Hạ Miên/.test(x)), o19);
  await page.locator(host + ' [data-a="invpickoff"]').click(); await sleep(300);
  await page.locator(host + ' [data-a="invpick"][data-d="2026-10-22"]').click(); await sleep(200);
  const o9 = await page.$$eval(host + ' .pr-opt', els => els.map(e => e.textContent));
  ok('… ở T5 09:00: có Hạ Miên', o9.some(x => /Hạ Miên/.test(x)), o9);
  await page.locator(host + ' .pr-opt:has-text("Hạ Miên")').click();
  await page.locator(host + ' [data-a="invsend"]').click();
  await page.waitForFunction(() => !!document.querySelector('.toast') && /Đã mời/.test(document.querySelector('.toast').textContent), null, { timeout: 6000 }).catch(() => {});
  await flushed();
  const inv = await page.evaluate(() => { const g = JSON.parse(localStorage.getItem('qcsrv:g')), rows = g['qc-out'].find(x => x.title === 'Sổ đặt lịch').rows;
    return rows.slice(4).filter(r => r && r[16] === 'B805DY' && r[11] === 'Mời').map(r => r[4] + ' ' + r[6] + ' ' + r[13]); });
  ok('… gửi lời mời T5 09:00 → sổ giả có dòng "Mời" tới Hạ Miên', inv.length === 1 && /^2026-10-22 09:00 Mời .*B813DY$/.test(inv[0]), inv);
  await page.keyboard.press('Escape'); await sleep(300);
  await signOut();
  await login('ha mien', '1414'); await waitView(page, 'book');
  const invIn = await page.evaluate(() => (window.__lt.S.st.duo || {}).invIn || []);
  ok('Hạ Miên thấy lời mời T5 09:00 của Uyển Nhi', invIn.length === 1 && invIn[0].date === '2026-10-22' && +invIn[0].h === 9 && invIn[0].from === 'Uyển Nhi', invIn);

  ok('Không một lệnh nào ra máy chủ thật', hits === 0, hits);
  ok('0 lỗi console / pageerror', errs.length === 0, errs);
  await ctx.close();
}

/* ── Giao thoa (máy chủ giả = LichTuan.gs, dữ liệu riêng từng kịch bản): khách ban ngày của Bích Ngọc khi coach bận / nghỉ chính các
   khung trong gói, khi vừa bị người khác lấy khung, khi có buổi cũ ngoài gói ── */
const GT = { no: '981', name: 'Khách Giờ Thấp', coach: 'Bích Ngọc', phone: '0900000081', code: 'B981DY', tier: 'Ban ngày' };
const NG = { no: '982', name: 'Khách Ngọc Gấp', coach: 'Bích Ngọc', phone: '0900000082', code: 'B982DY' };
const THU = { '2026-10-19': 'T2', '2026-10-20': 'T3', '2026-10-21': 'T4', '2026-10-22': 'T5', '2026-10-23': 'T6', '2026-10-24': 'T7', '2026-10-25': 'CN' };
let rn = 0;
const srow = (kh, name, short, date, h) => [kh + '-W43', 1, '2026-W43', date, THU[date], (h < 10 ? '0' : '') + h + ':00', name, short, 'Bích Ngọc', '1:1', 'Đã đặt', 'Đặt', '',
  '2026-10-18 06:30:00', 'riduipeak' + String(++rn).padStart(4, '0'), kh, short + ' · BN'];
const other = (n, date, h) => srow('B7' + n + 'DY', 'Khách Sổ ' + n, 'K. Sổ ' + n, date, h);
const OFFH = [6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16], WD = ['2026-10-19', '2026-10-20', '2026-10-21', '2026-10-22', '2026-10-23'];
const D7 = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'], HRS = [6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20];
const schedNgoc = on => [['', '— LỊCH COACH'], [], ['', 'Bích Ngọc'].concat(D7)].concat(HRS.map(h => ['', (h < 10 ? '0' : '') + h + ':00'].concat(D7.map((_, i) => on(i, h)))));

async function runMix(browser, server, mobile) {
  console.log('\n== giao thoa · ' + (mobile ? 'mobile 393×852' : 'desktop 1440×900') + ' ==');
  const errs = [];
  const open = async opt => {
    const t = backend(vn('2026-10-18', '07:00'), Object.assign({ extra: [GT, NG], closures: [['24/10/26', 'Nghỉ lễ thử']] }, opt));
    const ctx = await browser.newContext(mobile ? { viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    page.on('pageerror', e => errs.push('pageerror: ' + e.message));
    page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
    await attach(page, t); await page.goto(server.url); await page.waitForSelector('#q');
    await page.fill('#q', 'gio thap'); await page.waitForSelector('.rrow'); await page.locator('.rrow').first().click();
    await page.waitForSelector('#pin'); await page.focus('#pin'); await page.keyboard.type('0081');
    await page.locator(mobile ? '#vgoM' : '#vgo').click();
    return { t, ctx, page };
  };
  const st = page => page.evaluate(() => { const S = window.__lt.S, wk = document.querySelector('#wk');
    return { view: S.view, rows: wk ? wk.getAttribute('data-rows') : '', mode: S.st && S.st.mode, limits: S.st && S.st.limits }; });
  const cls = (page, d, h) => page.evaluate(k => { const c = document.querySelector('#wkb .c[data-d="' + k[0] + '"][data-h="' + k[1] + '"]'); return c ? c.className + (c.getAttribute('aria-disabled') === 'true' ? ' dis' : '') : null; }, [d, h]);

  /* 1 · coach bận 4 / 11 khung trong gói của T2 (09 · 10 · 11 · 13) → ô X trên bảng con; vừa bị lấy T2 12:00 → chỉ gợi ý khung trong gói còn trống */
  {
    const { t, ctx, page } = await open({ log: [other(51, '2026-10-19', 9), other(52, '2026-10-19', 10), other(53, '2026-10-19', 11), other(54, '2026-10-19', 13)] });
    await waitView(page, 'book');
    let s = await st(page);
    ok('Giờ Thấp (Ngọc · ban ngày): bảng con 06 … 16 có 13:00', s.rows === '6,7,8,9,10,11,12,13,14,15,16', s);
    const c = await Promise.all([9, 10, 11, 13, 12, 14, 15, 6].map(h => cls(page, '2026-10-19', h)));
    ok('… T2 09 · 10 · 11 · 13 (coach bận) là ô X, T2 12 · 14 · 15 · 06 chọn được', c.slice(0, 4).every(x => /\bfull\b/.test(x)) && c.slice(4).every(x => x !== null && !/\bfull\b|dis/.test(x)), c);
    await page.locator('#wkb .c[data-d="2026-10-19"][data-h="12"] >> visible=true').first().click();
    await page.locator('#wkb .c[data-d="2026-10-20"][data-h="9"] >> visible=true').first().click();
    /* khách khác của Ngọc lấy T2 12:00 ngay trước khi Giờ Thấp bấm đặt */
    const f = t.env.ltDoPost_({ action: 'lt_find', q: 'ngoc gap', dev: 'uipeakDEV0000000000001' });
    const v = t.env.ltDoPost_({ action: 'lt_verify', id: f.results[0].id, pin: '0082', remember: true, dev: 'uipeakDEV0000000000001' });
    const b = t.env.ltDoPost_({ action: 'lt_book', tok: v.tok, dev: 'uipeakDEV0000000000001', rid: 'uipeakrid0001', week: '2026-W43', picks: [{ date: '2026-10-19', h: 12 }, { date: '2026-10-21', h: 6 }] });
    ok('… (khách khác của Ngọc đặt T2 12:00 trước)', b.ok, b.error);
    await page.locator(mobile ? '#ctaM' : '#cta').first().click();
    await page.waitForFunction(() => window.__lt.S.notice && window.__lt.S.notice.type === 'gone', null, { timeout: 8000 });
    const sugs = await page.evaluate(() => window.__lt.S.notice.sugs);
    ok('… bấm đặt → "vừa có người đặt trước": gợi ý 3 khung trong gói còn trống gần nhất (14:00 · 15:00 · 16:00, cách đều thì ưu tiên giờ muộn), không gợi ý 13:00 (gần hơn nhưng coach bận) / 17:00 (ngoài gói) / 09–11 (coach bận), 16:00 thắng 08:00 cùng cách 4 giờ', JSON.stringify(sugs) === JSON.stringify([{ date: '2026-10-19', h: 14 }, { date: '2026-10-19', h: 15 }, { date: '2026-10-19', h: 16 }]), sugs);
    await page.waitForSelector('[data-a="sug"] >> visible=true', { timeout: 5000 }); await sleep(300);
    const sb = await page.$$eval('[data-a="sug"]', els => els.filter(e => e.offsetParent).map(e => e.textContent));
    ok('… nút gợi ý trên màn: "14:00" · "15:00" · "16:00"', JSON.stringify(sb) === JSON.stringify(['14:00', '15:00', '16:00']), sb);
    await page.locator('[data-a="sug"][data-h="14"] >> visible=true').first().click(); await sleep(400);
    await page.locator(mobile ? '#ctaM' : '#cta').first().click(); await waitView(page, 'ticket');
    const rows = t.rows().filter(r => r[16] === 'B981DY' && r[11] === 'Đã đặt').map(r => r[4] + ' ' + r[6]).sort();
    ok('… chọn 14:00 rồi đặt → phiếu, sổ: T2 14:00 + T3 09:00', JSON.stringify(rows) === JSON.stringify(['2026-10-19 14:00', '2026-10-20 09:00']), rows);
    await ctx.close();
  }
  /* 2 · Ngọc kín cả 11 khung trong gói T2–T5 → còn T6: tối thiểu / tối đa 1, đặt được một buổi */
  {
    const log = []; WD.slice(0, 4).forEach((d, i) => OFFH.forEach((h, j) => log.push(other(100 + i * 10 + j, d, h))));
    const { t, ctx, page } = await open({ log });
    await waitView(page, 'book');
    const s = await st(page);
    ok('Ngọc kín T2–T5 trong gói → Giờ Thấp còn T6: tối thiểu 1 / tối đa 1', s.limits && s.limits.min === 1 && s.limits.max === 1, s.limits);
    await sleep(900);   /* chữ nút đổi kiểu mờ chéo: đọc sớm 250 ms là đọc chữ cũ (trượt cả trên 1.8.1, 04/11) */
    const cta0 = await page.locator((mobile ? '#ctaM' : '#cta') + ' >> visible=true').first().textContent();
    await page.locator('#wkb .c[data-d="2026-10-23"][data-h="11"] >> visible=true').first().click(); await sleep(900);
    const cta1 = await page.locator((mobile ? '#ctaM' : '#cta') + ' >> visible=true').first().textContent();
    ok('… nút chốt: "Chọn 1 buổi" → chọn T6 11:00 → "Đặt lịch 1 buổi"', /Chọn 1 buổi/.test(cta0) && /Đặt lịch 1 buổi/.test(cta1), [cta0, cta1]);
    await page.locator(mobile ? '#ctaM' : '#cta').first().click(); await waitView(page, 'ticket');
    ok('… đặt → phiếu, sổ đúng 1 dòng T6 11:00', JSON.stringify(t.rows().filter(r => r[16] === 'B981DY' && r[11] === 'Đã đặt').map(r => r[4] + ' ' + r[6])) === JSON.stringify(['2026-10-23 11:00']));
    await ctx.close();
  }
  /* 3 · Ngọc kín cả 11 khung trong gói T2–T6 → màn "kín lịch" nói đúng gói ban ngày (phòng vẫn còn khung khác) */
  {
    const log = []; WD.forEach((d, i) => OFFH.forEach((h, j) => log.push(other(100 + i * 10 + j, d, h))));
    const { ctx, page } = await open({ log });
    await waitView(page, 'closed');
    const tx = await page.evaluate(() => document.querySelector('.pg-closed').innerText);
    ok('Ngọc kín mọi khung trong gói cả tuần → màn "Tuần này đã kín lịch." + "Các khung trong gói ban ngày (06:00–17:00) đã kín."', /Tuần này đã kín lịch\./.test(tx) && /Các khung trong gói ban ngày \(06:00–17:00\) đã kín\./.test(tx) && !/Không còn khung trống nào/.test(tx), tx.slice(0, 300));
    await ctx.close();
  }
  /* 4 · Lịch coach: Ngọc không nhận khách 06–17 (T2–T7 chỉ chiều tối, CN nghỉ) → màn nói coach nghỉ, không nói "kín" */
  {
    const { ctx, page } = await open({ sched: schedNgoc((i, h) => i < 6 && h >= 17) });
    await waitView(page, 'closed');
    const tx = await page.evaluate(() => document.querySelector('.pg-closed').innerText);
    ok('Ngọc không nhận 06:00–17:00 cả tuần → "Coach nghỉ trong giờ ban ngày." + "Tuần này coach của bạn không nhận khách trong 06:00–17:00."', /Coach nghỉ trong giờ ban ngày\./.test(tx) && /Tuần này coach của bạn không nhận khách trong 06:00–17:00\./.test(tx) && !/kín lịch/.test(tx), tx.slice(0, 300));
    await ctx.close();
  }
  /* 5 · buổi đặt trước khi chuyển sang gói ban ngày (T2 18:00, T3 17:00): phiếu giữ, bảng đổi lịch có thêm 2 hàng đó, dời được vào gói */
  {
    const mine = (date, h) => srow('B981DY', 'Khách Giờ Thấp', 'K. Giờ Thấp', date, h);
    const { t, ctx, page } = await open({ log: [mine('2026-10-19', 18), mine('2026-10-20', 17)] });
    await waitView(page, 'ticket');
    await page.waitForSelector('[data-a="gochg"] >> visible=true'); await sleep(400);
    await page.locator('[data-a="gochg"] >> visible=true').first().click(); await waitView(page, 'change');
    let s = await st(page);
    ok('Buổi cũ ngoài gói (T2 18:00, T3 17:00) → bảng đổi lịch: 06 … 16 · 17 · 18 (không có 19–20)', s.rows === '6,7,8,9,10,11,12,13,14,15,16,17,18', s);
    const own = await Promise.all([cls(page, '2026-10-19', 18), cls(page, '2026-10-20', 17)]);
    ok('… hai buổi đó hiện đúng ô của mình', own.every(x => x !== null && !/\bfull\b/.test(x)), own);
    const from = await page.evaluate(() => window.__lt.S.chg && window.__lt.S.chg.from);
    if (!from || from.date !== '2026-10-19') { await page.locator('#wkb .c[data-d="2026-10-19"][data-h="18"] >> visible=true').first().click(); await sleep(250); }
    await page.locator('#wkb .c[data-d="2026-10-21"][data-h="10"] >> visible=true').first().click(); await sleep(250);
    await page.locator(mobile ? '#ctaM' : '#cta').first().click(); await waitView(page, 'ticket');
    const rows = t.rows().filter(r => r[16] === 'B981DY' && r[11] === 'Đã đặt').map(r => r[4] + ' ' + r[6]).sort();
    ok('… dời T2 18:00 → T4 10:00 → sổ: T3 17:00 + T4 10:00', JSON.stringify(rows) === JSON.stringify(['2026-10-20 17:00', '2026-10-21 10:00']), rows);
    await ctx.close();
  }
  ok('0 lỗi console / pageerror (giao thoa)', errs.length === 0, errs);
}

(async () => {
  const browser = await chromium.launch({ executablePath: EXE, args: ARGS });
  const server = await startServer();
  try { await run(browser, server, false); await run(browser, server, true); await runMix(browser, server, false); await runMix(browser, server, true); }
  catch (e) { fail++; console.log('  FAIL  ngoại lệ: ' + (e && e.stack || e)); }
  await browser.close(); server.srv.close();
  console.log('\n' + pass + ' PASS, ' + fail + ' FAIL');
  process.exit(fail ? 1 : 0);
})();
