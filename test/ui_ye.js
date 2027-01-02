/* Cửa sổ khách chấm điểm coach (chủ studio chốt phương án E + câu chữ 31/12) — trang thật (không ?qc), dữ liệu bịa.
   A · nguyên văn câu chữ 4 màn, 5 mức × 2 câu; không bao giờ nhắc giải thưởng / lễ trao giải.
   B · hình: 7 cỡ màn × tên ngắn, dài: không tràn, không đè; ở 393 × 852 đúng số đo Figma (289:477 · 507 · 543 · 579).
   C · hỏi tới khi khách chấm: tắt đi thì lần mở sau hỏi lại, chấm rồi thì thôi; mất mạng thì gửi lại, không gửi trùng, đăng xuất.
   D · thao tác: kéo, chạm, chạm vào B0B, bàn phím, bấm dồn, chạm nền, Esc, Tab, giảm chuyển động, console sạch.
   E · ?qc: mã Worker thật, tắt đi thì hỏi lại, điểm về đúng sheet Customer giả, chấm rồi thì thôi.
   Chạy: node test/ui_ye.js [A|B|C|D|E] · các ca chạy song song trong MỘT Chromium. */
'use strict';
const { chromium } = require('playwright');
const { startServer } = require('./ui_harness');
const { world, win, G } = require('./win_world');
const EXE = require('./pw_exe');
const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const sleep = ms => new Promise(r => setTimeout(r, ms)), ONLY = (process.argv[2] || '').toUpperCase(), eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
let pass = 0, fail = 0;
function ok(label, cond, extra) {
  if (cond) { pass++; console.log('  PASS  ' + label); }
  else { fail++; console.log('  FAIL  ' + label + (extra !== undefined ? '  ' + JSON.stringify(extra).slice(0, 700) : '')); }
}
async function until(fn, ms) { const t0 = Date.now(); while (Date.now() - t0 < (ms || 6000)) { try { if (await fn()) return true; } catch (e) { /* trang đang chuyển */ } await sleep(50); } return false; }
async function open(br, srv, be, o) {
  o = o || {};
  const mob = !o.desk, ctx = await br.newContext(Object.assign({ viewport: o.size ? { width: o.size[0], height: o.size[1] } : mob ? { width: 393, height: 852 } : { width: 1440, height: 900 }, deviceScaleFactor: 1, isMobile: mob, hasTouch: mob }, o.rm ? { reducedMotion: 'reduce' } : {}, o.nosw ? { serviceWorkers: 'block' } : {}));
  const page = await ctx.newPage(), t = { page, ctx, be, errs: [], desk: !!o.desk };
  page.on('pageerror', e => t.errs.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED|Failed to load resource/.test(m.text())) t.errs.push('console: ' + m.text()); });
  if (be) await be.attach(page);
  await page.goto(srv.url + (o.qc ? '?qc&tk3d=0' : '?tk3d=0'));
  return t;
}
const waitView = (t, v) => t.page.waitForFunction(x => window.__lt && window.__lt.S.view === x && !document.querySelector('.page.leave-fwd,.page.leave-back'), v, { timeout: 15000 });
async function login(t, q, pin) {
  const p = t.page; await waitView(t, 'find'); await p.fill('#q', q || 'duc nam'); await p.waitForSelector('.rrow'); await p.locator('.rrow').first().click();
  await waitView(t, 'verify'); await p.focus('#pin'); await p.keyboard.type(pin || '0001'); await p.locator(t.desk ? '#vgo' : '#vgoM').click();
}
const isOn = t => t.page.evaluate(() => { const w = document.querySelector('#yc'); return !!w && w.classList.contains('on'); });
const opened = (t, ms) => until(() => isOn(t), ms || 8000);
async function never(t, ms) { const t0 = Date.now(); while (Date.now() - t0 < (ms || 2600)) { if (await isOn(t)) return false; await sleep(80); } return true; }
const gone = t => until(() => t.page.evaluate(() => !document.querySelector('#yc') && !document.querySelector('#app').inert && document.querySelector('#scrim').hidden), 4000);
const scr = (t, n) => until(() => t.page.evaluate(x => { const s = document.querySelector('.yc-s'); return !!s && s.dataset.s === String(x) && !document.querySelector('.yc-w.go'); }, n), 4000);
const read = t => t.page.evaluate(() => { const q = s => { const e = document.querySelector('#yc ' + s); return e ? (e.innerText || e.textContent).replace(/\u00a0/g, ' ').replace(/\s*\n\s*/g, ' / ').trim() : null; };
  return { lb: q('.yc-lb'), h: q('h2'), tx: q('.yc-tx'), re: q('.yc-re'), b: q('.yc-b'), no: (e => e && e.textContent)(document.querySelector('#yc .yc-no b:not([data-g])')), of: q('.yc-of'), dis: (e => e && e.getAttribute('aria-disabled'))(document.querySelector('#yc .yc-b')) }; });
/* rời trang ms rồi quay lại, không tải lại trang: giả document.visibilityState, đồng hồ nhảy theo */
const away = (t, ms) => t.page.evaluate(async ms => { let v = 'hidden'; Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => v }); document.dispatchEvent(new Event('visibilitychange')); const D = Date.now.bind(Date); Date.now = () => D() + ms; await new Promise(r => setTimeout(r, 30)); v = 'visible'; document.dispatchEvent(new Event('visibilitychange')); }, ms);
const next = async (t, n) => { await sleep(520); await t.page.evaluate(() => document.querySelector('.yc-b').click()); return scr(t, n); };
const key = (t, v) => t.page.evaluate(x => { const i = document.querySelector('.yc-sl input'); i.value = x; i.dispatchEvent(new Event('input')); }, v);
async function drag(t, v) {
  const p = t.page, b = await p.locator('.yc-sl').boundingBox(), h = await p.locator('.yc-th').boundingBox(), y = h.y + h.height / 2, x0 = h.x + h.width / 2, x = b.x + h.width / 2 + (b.width - h.width) * (v - 1) / 9;
  await p.mouse.move(x0, y); await p.mouse.down(); for (let i = 1; i <= 8; i++) { await p.mouse.move(x0 + (x - x0) * i / 8, y); await sleep(16); } await p.mouse.up();
}
const slid = t => until(() => t.page.evaluate(() => !!document.querySelector('.yc-th') && (b => Math.abs(b[0].left + b[0].width / 2 - b[1].left - b[1].width / 2) < 1)(['.yc-th', '.yc-sl'].map(q => document.querySelector(q).getBoundingClientRect()))), 5000);   /* B0B đã lăn vào chỗ */
/* mở thẳng cửa sổ trên trang tìm tên, không qua máy chủ */
async function direct(t, coach, call) {
  await t.page.waitForFunction(() => window.__lt && window.B0B);
  if (!await t.page.evaluate(() => !!window.CHAM)) { await t.page.addStyleTag({ url: 'cham.css' }); await t.page.addScriptTag({ url: 'cham.js' }); }
  await t.page.evaluate(async ([c, k]) => { await Promise.all([document.fonts.load('800 90px "Archivo XC"', 'ấ'), document.fonts.load('700 36px "Archivo C"', 'ấ')]); window.__got = null; CHAM.open({ coach: c, call: k, b0b: true, onScore: (a, b) => { window.__got = [a, b]; }, onClose() {} }); }, [coach, call]);
}
const SAY = [
  ['Mai chưa tạo được nhiều động lực cho bạn. / Cảm ơn bạn đã nói thật nhé.', null, 'Nhờ có Mai, bạn cũng chịu khó / đi tập hơn trước rồi.', 'Những hôm ngại đi tập, nhờ có Mai / mà bạn vẫn có mặt ở phòng tập đấy.', 'Được tập cùng Mai, / bạn chẳng muốn bỏ lỡ buổi nào.'],
  ['Bạn chưa thấy mình khỏe lên mấy. / Cảm ơn bạn đã nói thật nhé.', 'Có khỏe lên một chút, nhưng bạn vẫn / mong được nhiều hơn thế.', null, 'Khỏe lên trông thấy. Mức tạ hồi mới tập / giờ chắc chỉ để khởi động thôi.', 'Khỏe hơn hẳn hồi mới tập. / Đến bạn cũng phải bất ngờ về chính mình.']
];

async function A(br, srv) {
  const t = await open(br, srv, world(null, { ye: { coach: 'Mai' } })); await login(t); ok('A · đăng nhập xong thì cửa sổ mở', await opened(t));
  const all = []; let r = await read(t); all.push(r);
  ok('A · màn 1', eq([r.lb, r.h, r.tx, r.b], ['ĐÁNH GIÁ COACH', 'Bạn thấy / coach Mai / thế nào?', 'Mình chỉ có hai câu hỏi thôi. / Bạn cứ chấm thật lòng nhé, / mình không mách coach đâu hihi.', 'Chấm điểm luôn']), r);
  for (const [n, lb, h] of [[2, 'CÂU 1 / 2', 'Coach Mai có tạo được / động lực để bạn đi tập / đều đặn không?'], [3, 'CÂU 2 / 2', 'Từ hồi tập cùng Mai, / bạn thấy mình khỏe lên / nhiều không?']]) {
    await next(t, n); r = await read(t);
    ok('A · màn ' + n + ' lúc chưa chấm', eq([r.lb, r.h, r.no, r.of, r.re, r.b, r.dis], [lb, h, '?', '/ 10', 'Bạn kéo mình tới số điểm / bạn thấy đúng nhé.', 'Chốt điểm', 'true']), r);
    for (let v = 1; v <= 10; v++) { await key(t, v); await sleep(30); r = await read(t); all.push(r); const w = SAY[n - 2][Math.floor((v - 1) / 2)]; ok('A · câu ' + (n - 1) + ' · ' + v + ' điểm', r.no === String(v) && r.b === 'Chốt ' + v + ' điểm' && r.dis === 'false' && (w ? r.re === w : !!r.re), r); }
  }
  await next(t, 4); r = await read(t); all.push(r);
  ok('A · màn 4', eq([r.lb, r.h, r.tx, r.b], ['', 'Cảm ơn / Đức Nam / rất nhiều!', 'Điểm của bạn được tính chung / với điểm của các khách khác, nên Mai / không biết bạn đã chấm bao nhiêu đâu.', 'Về trang đặt lịch']), r);
  const txt = JSON.stringify(all); ok('A · không nhắc giải thưởng, lễ trao giải; không có gạch ngang dài', !/giải|trao|thưởng|Truyền Lửa|Mát Tay|\u2014/i.test(txt));
  ok('A · console sạch', !t.errs.length, t.errs); await t.ctx.close();
}

const OVER = () => {
  const e = document.querySelector('#yc'), r = e.getBoundingClientRect(), o = [];
  if (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight) o.push('khung ra ngoài màn');
  e.querySelectorAll('h2 span,.yc-tx,.yc-tx span,.yc-re,.yc-b,.yc-lo,.yc-hi,.yc-of span,.yc-lb,.yc-x svg').forEach(x => { const b = x.getBoundingClientRect(); if (b.width && (b.left < r.left - 1 || b.right > r.right + 1 || b.top < r.top - 1 || b.bottom > r.bottom + 1)) o.push('tràn ' + (x.className.baseVal || x.className || x.textContent) + ' ' + [b.left - r.left, r.right - b.right, b.top - r.top, r.bottom - b.bottom].map(Math.round)); });
  const hit = (a, b) => { const A = e.querySelector(a), B = e.querySelector(b); if (!A || !B) return; const p = A.getBoundingClientRect(), q = B.getBoundingClientRect(); if (!(p.right <= q.left || q.right <= p.left || p.bottom <= q.top + 1 || q.bottom <= p.top + 1)) o.push(a + ' đè ' + b); };
  hit('.yc-re', '.yc-th'); hit('.yc-re', '.yc-of'); hit('.yc-lo', '.yc-b'); hit('.yc-q', '.yc-no'); hit('.yc-tx', '.yc-b'); hit('h2', '.yc-tx'); hit('.yc-of', '.yc-sl'); hit('h2', '.yc-x svg');
  const re = e.querySelector('.yc-re'); if (re && re.offsetHeight > parseFloat(getComputedStyle(re).lineHeight) * 3.2) o.push('câu đáp quá ba dòng');
  return o;
};
async function Bsize(br, srv, size, names) {
  const t = await open(br, srv, world(null, {}), { size: size, desk: size[0] >= 960, rm: true }), bad = [];
  for (const [c, k] of names) {
    await direct(t, c, k); await sleep(60);
    const chk = async w => { const o = await t.page.evaluate(OVER); if (o.length) bad.push([c, k, w, o]); };
    await chk('1');
    for (const n of [2, 3]) { await t.page.evaluate(() => document.querySelector('.yc-b').click()); await scr(t, n); await chk(n + '?'); for (const v of [1, 3, 5, 7, 10]) { await key(t, v); await sleep(20); await chk(n + ':' + v); } }
    await t.page.evaluate(() => document.querySelector('.yc-b').click()); await scr(t, 4); await chk('4');
    await t.page.evaluate(() => document.querySelector('.yc-b').click()); await until(() => t.page.evaluate(() => !document.querySelector('#yc')), 3000);
  }
  ok('B · ' + size.join(' × ') + ' · ' + names.length + ' cặp tên × 14 trạng thái: không tràn, không đè', !bad.length, bad.slice(0, 4)); await t.ctx.close();
}
async function Bfig(br, srv) {
  const t = await open(br, srv, world(null, {}), { rm: true }); await direct(t, 'Mai', 'Minh Anh'); await sleep(400);
  const box = s => t.page.evaluate(q => { const r = document.querySelector('#yc' + (q ? ' ' + q : '')).getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(v => Math.round(v * 10) / 10); }, s);
  const near = (a, b, d) => a.every((v, i) => b[i] === null || Math.abs(v - b[i]) <= (d || 1));
  let g = [await box(''), await box('.yc-bars i'), await box('.yc-x svg'), await box('.yc-t'), await box('.yc-bob'), await box('.yc-b')];
  ok('B · Figma 289:477 (màn 1)', near(g[0], [12, 48, 369, 756], .1) && near(g[1], [32, 64, 80, 2]) && near(g[2], [349, 82, 12, 12]) && near(g[3], [32, 132, null, 264]) && near(g[4], [31.5, 500, 330, 330]) && near(g[5], [32, 732, 329, 52]), g);
  await t.page.evaluate(() => document.querySelector('.yc-b').click()); await scr(t, 2); await key(t, 8); await sleep(200);
  g = [await box('.yc-q'), await box('.yc-no'), await box('.yc-of'), await box('.yc-re'), await box('.yc-tr'), await box('.yc-th'), await box('.yc-lo')];
  ok('B · Figma 289:507 (câu 1, 8 điểm)', near(g[0], [32, 132, null, 117]) && near(g[1], [28, 274, null, 250]) && near(g[2], [null, 472, null, 44]) && near(g[3], [32, 544, null, 50]) && near(g[4], [32, 647, 329, 6]) && near(g[5], [238, 618, 64, 64], 1.2) && near(g[6], [32, 692, null, 13]), g);
  await t.page.evaluate(() => document.querySelector('.yc-b').click()); await scr(t, 3); await key(t, 7); await t.page.evaluate(() => document.querySelector('.yc-b').click()); await scr(t, 4); g = await box('.yc-bob');
  ok('B · Figma 289:579 (màn 4)', near(g, [31.5, 518, 330, 330]), g); ok('B · điểm trả về đúng hai số', eq(await t.page.evaluate(() => window.__got), [8, 7])); await t.ctx.close();
}

const C = {
  async 'hỏi tới khi chấm'(br, srv, T) {
    const be = world(null, { ye: { coach: 'Mai' } }), t = await open(br, srv, be), p = t.page, shut = async () => { await sleep(300); await p.locator('.yc-x').click(); return gone(t); }; await login(t);
    ok(T + 'mở, máy chủ được báo đã thấy', await opened(t) && await until(() => be.yeSeen === 1)); ok(T + 'bấm × thì đóng sạch', await shut());
    ok(T + 'đóng rồi thì yên, không tự bật lại trong lúc đang xem', await never(t, 2200));
    for (let i = 1; i <= 3; i++) { await p.reload(); await waitView(t, 'book'); ok(T + 'mở lại trang lần ' + i + ' → hỏi lại', await opened(t)); if (i < 3) await shut(); }
    await sleep(300); await p.keyboard.press('Escape'); await gone(t); await away(t, 3000); ok(T + 'rời trang rồi quay lại (bản cài trên màn hình chính, không tải lại) → hỏi lại, không đợi mạng', await opened(t, 2500)); await shut();
    await away(t, 300); ok(T + 'chớp qua dưới 2 giây → không bật', await never(t, 1200)); ok(T + 'chỉ báo đã thấy một lần, chưa gửi điểm nào', be.yeSeen === 1 && be.yeGot.length === 0, [be.yeSeen, be.yeGot]);
    be.paceFail = true; await away(t, 31 * 60e3); ok(T + 'vắng 31 phút, quay lại đúng lúc rớt mạng → vẫn hỏi', await opened(t, 4000)); be.paceFail = false;
    await next(t, 2); await key(t, 8); await shut(); await p.reload(); await waitView(t, 'book'); ok(T + 'chấm dở một câu rồi tắt → hỏi lại từ đầu', await opened(t) && (await read(t)).lb === 'ĐÁNH GIÁ COACH' && be.yeGot.length === 0);
    await next(t, 2); await key(t, 8); await next(t, 3); await key(t, 9); await next(t, 4); ok(T + 'chấm xong → một phiếu', await until(() => eq(be.yeGot, [[8, 9]])), be.yeGot); await sleep(500); await p.evaluate(() => document.querySelector('.yc-b').click()); await gone(t);
    await away(t, 5000); ok(T + 'chấm rồi: quay lại trang không hỏi', await never(t, 1200)); await p.reload(); await waitView(t, 'book'); ok(T + '… mở lại trang cũng không', await never(t, 2000)); ok(T + 'console sạch', !t.errs.length, t.errs); await t.ctx.close();
  },
  async 'máy đã lỡ tắt từ bản 1.17.0'(br, srv, T) {
    const be = world(null, { ye: { coach: 'Mai' } }), t = await open(br, srv, be), p = t.page; await login(t); await opened(t); await sleep(300); await p.locator('.yc-x').click(); await gone(t);
    const r = await p.evaluate(() => { const r = JSON.parse(localStorage.getItem('lt_ye')); localStorage.setItem('lt_ye', JSON.stringify({ who: r.who, ok: 1 })); return r; }); await p.reload(); await waitView(t, 'book');
    ok(T + 'máy nhớ "đã thấy" mà chưa có điểm → vẫn hỏi', await opened(t) && !!r.who, r); await t.ctx.close();
  },
  async 'đang chọn buổi dở'(br, srv, T) {
    const be = world(null, { ye: { coach: 'Mai' } }); be.paceDelay = 4000; const t = await open(br, srv, be, { desk: true }), p = t.page; await login(t); await waitView(t, 'book'); await sleep(500);
    for (const [d, h] of [['2026-10-19', 18], ['2026-10-21', 18]]) await p.locator('#wkb .c[data-d="' + d + '"][data-h="' + h + '"]').click();
    ok(T + 'khách đang chọn buổi → không chen ngang', await never(t, 3500) && await p.evaluate(() => window.__lt.S.picks.length === 2));
    await p.locator('#cta').click(); await waitView(t, 'ticket'); ok(T + 'vừa đặt xong, đang xem phiếu → vẫn chưa hỏi', await never(t, 1500));
    await p.locator('[data-a="tkdone"]:visible').first().click(); ok(T + 'bấm Xong → hỏi, không mất lượt', await opened(t, 4000)); ok(T + 'console sạch', !t.errs.length, t.errs); await t.ctx.close();
  },
  async 'cùng cửa sổ nhịp tập'(br, srv, T) {
    const be = world(win(G[1], 'worse'), { ye: { coach: 'Mai' } }), t = await open(br, srv, be), p = t.page; await login(t); await opened(t); await sleep(700);
    ok(T + 'chấm điểm đi trước, không mở chồng', await p.evaluate(() => document.querySelector('#nw').hidden && !window.__lt.win.on && document.querySelector('#app').inert));
    await p.locator('.yc-x').click(); ok(T + 'khách tắt đi → cửa sổ nhịp tập mở tiếp, nền tối, trang sau khoá', await until(() => p.evaluate(() => window.__lt.win.on && !document.querySelector('#yc') && document.querySelector('#scrim').classList.contains('toi') && !document.querySelector('#scrim').hidden && document.querySelector('#app').inert), 5000) && be.seen === 1, be.seen);
    await sleep(1200); ok(T + '… vẫn đứng đó', await p.evaluate(() => window.__lt.win.on)); await p.reload(); await waitView(t, 'book'); await opened(t); await next(t, 2); await key(t, 7); await next(t, 3); await key(t, 7); await next(t, 4); await sleep(500); await p.evaluate(() => document.querySelector('.yc-b').click()); await gone(t);
    ok(T + 'chấm xong → lượt này thôi, không mở thêm cửa sổ', await sleep(1500).then(() => p.evaluate(() => !window.__lt.win.on))); await p.reload(); await waitView(t, 'book'); ok(T + 'lần vào sau: chỉ còn cửa sổ nhịp tập', await until(() => p.evaluate(() => window.__lt.win.on), 6000) && !await isOn(t)); ok(T + 'console sạch', !t.errs.length, t.errs); await t.ctx.close();
  },
  async 'chấm trọn'(br, srv, T) {
    const be = world(null, { ye: { coach: 'Quyết' } }), t = await open(br, srv, be, { desk: true }); await login(t); await opened(t); await next(t, 2); await slid(t); await drag(t, 9); await next(t, 3); await slid(t); await drag(t, 4); await next(t, 4);
    ok(T + 'gửi đúng một phiếu [9, 4]', await until(() => be.yeGot.length === 1) && eq(be.yeGot, [[9, 4]]), be.yeGot);
    await sleep(500); await t.page.locator('.yc-b').click(); ok(T + 'về trang đặt lịch', await gone(t)); await t.page.reload(); await waitView(t, 'book'); ok(T + 'mở lại: im', await never(t, 1800)); ok(T + 'không gửi thêm', be.yeGot.length === 1 && be.yeSeen === 1, [be.yeGot, be.yeSeen]); await t.ctx.close();
  },
  async 'mất mạng'(br, srv, T) {
    const be = world(null, { ye: { coach: 'Mai' } }), t = await open(br, srv, be); await login(t); await opened(t); be.yeFail = true; await next(t, 2); await key(t, 10); await next(t, 3); await key(t, 6); await next(t, 4);
    ok(T + 'vẫn cảm ơn khách, điểm giữ trên máy', be.yeGot.length === 0 && eq(await t.page.evaluate(() => { const r = JSON.parse(localStorage.getItem('lt_ye')); return [r.a, r.b, r.ok < 2]; }), [10, 6, true]));
    await sleep(500); await t.page.evaluate(() => document.querySelector('.yc-b').click()); await gone(t); be.yeFail = false; await t.page.reload(); await waitView(t, 'book');
    ok(T + 'lần mở sau gửi nốt', await until(() => be.yeGot.length === 1) && eq(be.yeGot[0], [10, 6]), be.yeGot); ok(T + 'không hỏi lại', await never(t, 1500));
    ok(T + 'máy ghi nhớ đã nhận', await until(() => t.page.evaluate(() => JSON.parse(localStorage.getItem('lt_ye')).ok === 2))); await t.ctx.close();
  },
  async 'có mạng lại'(br, srv, T) {
    const be = world(null, { ye: { coach: 'Mai' } }), t = await open(br, srv, be); await login(t); await opened(t); be.yeFail = true; await next(t, 2); await key(t, 3); await next(t, 3); await key(t, 5); await next(t, 4); await sleep(300); be.yeFail = false;
    await t.page.evaluate(() => window.dispatchEvent(new Event('online'))); ok(T + 'gửi ngay khi có mạng', await until(() => be.yeGot.length === 1, 3000) && eq(be.yeGot[0], [3, 5]), be.yeGot); await sleep(600); ok(T + 'không trùng', be.yeGot.length === 1); await t.ctx.close();
  },
  async 'không được hỏi'(br, srv, T) {
    const be = world(null, {}), t = await open(br, srv, be); await login(t); await waitView(t, 'book'); ok(T + 'khách chưa tới lượt: không có gì, không tải cham.js', await never(t) && await t.page.evaluate(() => !window.CHAM && !document.querySelector('script[src*=cham]'))); await t.ctx.close();
  },
  async 'đăng xuất giữa chừng'(br, srv, T) {
    const be = world(null, { ye: { coach: 'Mai' } }), t = await open(br, srv, be); await login(t); await opened(t); await sleep(300);
    be.env.ltDoPost_ = (f => b => b.action === 'lt_boot' ? f({ action: 'lt_boot', dev: b.dev, tok: 'hong' }) : f(b))(be.env.ltDoPost_);      /* phiên hết hạn / đăng xuất từ nơi khác */
    await t.page.evaluate(() => { const D = Date.now; Date.now = () => D() + 60000; document.dispatchEvent(new Event('visibilitychange')); });
    await waitView(t, 'find'); ok(T + 'cửa sổ đóng theo', await gone(t)); ok(T + 'console sạch', !t.errs.length, t.errs); await t.ctx.close();
  },
  async 'tệp cửa sổ không tải được'(br, srv, T) {
    const be = world(win(G[1], 'worse'), { ye: { coach: 'Mai' } }), t = await open(br, srv, be, { nosw: true }); await t.page.route('**/cham.js*', r => r.abort()); await login(t);
    ok(T + 'trang chạy như thường, cửa sổ nhịp tập thay chỗ', await until(() => t.page.evaluate(() => window.__lt.win.on), 7000)); ok(T + 'chưa mất lượt', be.yeSeen === 0); await t.ctx.close();
  }
};

const D = {
  async 'thao tác tay'(br, srv, T) {
    const be = world(null, { ye: { coach: 'Mai' } }), t = await open(br, srv, be), p = t.page; await login(t); await opened(t); await sleep(700);
    await p.mouse.click(196, 20); await sleep(300); ok(T + 'chạm ra ngoài: không đóng', await isOn(t));
    await next(t, 2); await slid(t); await p.evaluate(() => document.querySelector('.yc-b').click()); await sleep(450); let r = await read(t); ok(T + 'chưa chấm mà bấm Chốt: ở nguyên, nhắc lại', r.lb === 'CÂU 1 / 2' && r.no === '?', r);
    const h = await p.locator('.yc-th').boundingBox(); await p.mouse.click(h.x + 32, h.y + 32); await sleep(250); r = await read(t); ok(T + 'chạm vào B0B: không tự thành điểm', r.no === '?', r);
    await drag(t, 8); await sleep(900); r = await read(t); let q = await p.evaluate(() => { const s = document.querySelector('.yc-sl').getBoundingClientRect(), b = document.querySelector('.yc-th').getBoundingClientRect(), f = document.querySelector('.yc-tr i').getBoundingClientRect(); return [(b.left - s.left) / (s.width - b.width) * 9 + 1, f.right - b.left - b.width / 2]; });
    ok(T + 'kéo tới 8: B0B dừng đúng nấc, vệt đen tới giữa B0B', r.no === '8' && Math.abs(q[0] - 8) < .02 && Math.abs(q[1]) < 1.5, [r.no, q]);
    const s = await p.locator('.yc-sl').boundingBox(); await p.mouse.click(s.x + 34, s.y + 37); await sleep(900); r = await read(t); ok(T + 'chạm vào thanh: lăn về 1', r.no === '1', r);
    for (let i = 0; i < 5; i++) await p.evaluate(() => document.querySelector('.yc-b').click()); await sleep(900); r = await read(t); ok(T + 'bấm Chốt dồn: chỉ sang một màn', r.lb === 'CÂU 2 / 2' && r.no === '?', r);
    await p.keyboard.press('Escape'); ok(T + 'Esc đóng', await gone(t)); ok(T + 'console sạch', !t.errs.length, t.errs); await t.ctx.close();
  },
  async 'bàn phím'(br, srv, T) {
    const be = world(null, { ye: { coach: 'Mai' } }), t = await open(br, srv, be, { desk: true }), p = t.page; await login(t); await opened(t); await sleep(600);
    ok(T + 'tiêu điểm ở tiêu đề', await p.evaluate(() => document.activeElement.id === 'ycT')); const seen = []; for (let i = 0; i < 5; i++) { await p.keyboard.press('Tab'); seen.push(await p.evaluate(() => !!document.activeElement.closest('#yc'))); } ok(T + 'Tab không ra khỏi cửa sổ', seen.every(Boolean), seen);
    await p.locator('.yc-b').focus(); await p.keyboard.press('Enter'); await scr(t, 2); await p.locator('.yc-sl input').focus(); await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight'); await sleep(200); let r = await read(t);
    ok(T + 'mũi tên chọn điểm', r.no === '7', r); ok(T + 'trình đọc màn hình nghe được điểm', /^7 trên 10\. /.test(await p.evaluate(() => document.querySelector('.yc-sl input').getAttribute('aria-valuetext')))); await t.ctx.close();
  },
  async 'giảm chuyển động'(br, srv, T) {
    const be = world(null, { ye: { coach: 'Mai' } }), t = await open(br, srv, be, { rm: true }); await login(t); await opened(t); for (const [n, v] of [[2, 0], [3, 5], [4, 6]]) { if (v) { await drag(t, v); await sleep(80); } await next(t, n); }
    ok(T + 'đi trọn bốn màn', await until(() => eq(be.yeGot, [[5, 6]])), be.yeGot); ok(T + 'console sạch', !t.errs.length, t.errs); await t.ctx.close();
  }
};

async function E(br, srv) {
  const t = await open(br, srv, null, { qc: true, desk: true }), p = t.page; await waitView(t, 'find'); await sleep(300);
  await p.locator('.qc-tab').click(); await p.locator('[data-qc="ye"]').click(); await p.waitForLoadState(); await waitView(t, 'find');
  await login(t, 'khuc bao ngan', '1515'); ok('E · mã Worker thật: khách đủ buổi được hỏi, đúng tên coach', await opened(t, 12000) && /coach Ngọc/.test((await read(t)).h));
  await sleep(300); await p.locator('.yc-x').click(); await gone(t); await p.reload(); await waitView(t, 'book'); ok('E · tắt đi rồi mở lại trang → máy chủ thật vẫn hỏi', await opened(t, 12000));
  await next(t, 2); await key(t, 9); await next(t, 3); await key(t, 8); await next(t, 4); await sleep(500); await p.evaluate(() => document.querySelector('.yc-b').click()); await gone(t);
  const rows = () => p.evaluate(() => { for (const k in localStorage) { const v = localStorage.getItem(k); if (v && v.indexOf('"qc-ye"') > 0) return JSON.parse(v)['qc-ye'][0].rows; } return null; });
  await until(async () => (await rows()).length === 2, 5000); const r = await rows(); ok('E · đúng một dòng trên sheet Customer: khách, coach, hai điểm, số buổi', r && r.length === 2 && eq(r[1].slice(2, 6), ['Khúc Bảo Ngân', 'Bích Ngọc', 9, 8]) && r[1][6] >= 8, r);
  await p.reload(); await waitView(t, 'book'); ok('E · chấm rồi, mở lại trang: không hỏi nữa', await never(t)); ok('E · console sạch', !t.errs.length, t.errs); await t.ctx.close();
}

(async () => {
  const srv = await startServer(), br = await chromium.launch({ executablePath: EXE, args: ARGS }), jobs = [], on = k => !ONLY || ONLY === k;
  const N = [['Mai', 'Minh Anh'], ['Quyết', 'Nguyệt Quỳnh'], ['Ngọc', 'An'], ['Khải', 'Phương Trinh'], ['Lâm', '']];
  if (on('A')) jobs.push(() => A(br, srv));
  if (on('B')) { jobs.push(() => Bfig(br, srv)); [[393, 852], [393, 660], [375, 553], [320, 568], [430, 932], [852, 393], [667, 375], [820, 1180], [1440, 900]].forEach(s => jobs.push(() => Bsize(br, srv, s, N))); }
  if (on('C')) Object.keys(C).forEach(k => jobs.push(() => C[k](br, srv, 'C · ' + k + ' · ')));
  if (on('D')) Object.keys(D).forEach(k => jobs.push(() => D[k](br, srv, 'D · ' + k + ' · ')));
  if (on('E')) jobs.push(() => E(br, srv));
  const lane = async () => { while (jobs.length) { const j = jobs.shift(); try { await j(); } catch (e) { ok('ca chạy hết', false, String(e && e.stack || e)); } } };
  await Promise.all([lane(), lane(), lane()]);
  await br.close(); if (srv.close) srv.close();
  console.log('\n' + pass + ' đạt · ' + fail + ' trượt'); process.exit(fail ? 1 : 0);
})();
