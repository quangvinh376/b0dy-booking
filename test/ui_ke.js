/* "Để B0DY kể về bạn" (1.9.0) — chạy trên chế độ QC (?qc · máy chủ giả = mã Worker thật · tab "Kể về bạn" giả của qc-ke.js).
   Header L3: không còn tín hiệu tuần / dãy bước · ngày giờ cạnh logo (desktop) · thẻ H4 góc phải đúng kích thước Figma, căn giữa header,
   không đè cụm trái · chấm Cam khi chưa mở · câu gợi ý lần đầu (một lần) · nút "← Phiếu" trong luồng đổi lịch.
   Hành trình: mở từ thẻ → ke.html?qc · 22 khoảnh khắc (Minh Khôi = bộ số artifact) / 18 (Diệu Linh) · câu hỏi chặn khi chưa chốt ·
   phản ứng đúng · đi tới biệt danh → nhãn thẻ = biệt danh, hết chấm · thẻ chia sẻ PNG 1080 × 1920 · PDF A4 hợp lệ (xref đúng byte) ·
   "Đặt lịch tuần 43" về trang đặt lịch · mở thẳng ke.html không có dữ liệu → về trang đặt lịch · hội viên không có câu chuyện → không thẻ ·
   "Không phải bạn?" → thẻ biến mất · 0 lỗi console / CSP · không lệnh nào ra máy chủ thật. Desktop 1440 × 900 + mobile 393 × 852.
   1.9.1: thanh truyện bấm được (tới thẳng đoạn đó, kể cả vượt câu hỏi chưa trả lời; Tiếp vẫn bắt chốt) · "Tới cuối →" chỉ sau khi đã xem
   hết một lần (theo từng câu chuyện), ẩn ở khoảnh khắc cuối · Home / End · trang thật (không ?qc): thẻ chỉ có khi máy chủ có nguồn câu chuyện.
   1.16.0 (28/12): nút toả sóng tới khi mở hành trình lần đầu, sau đó đứng yên (nhớ trên máy + máy chủ).
   1.16.2 (30/12): mức tạ luôn đi kèm số rep (100 kg × 3).
   1.16.1 (29/12): thẻ cho MỌI khách đủ dữ liệu, kể cả đang giữa gói (Hà Minh Quân) · 1.10.0 (17/11): khách ĐÃ HẾT GÓI: tìm tên + 4 số
   cuối → vào thẳng ke.html ở "Khoe thành tích", "← Tới đầu" / "Tới cuối →", màn cuối = câu kết coach + "Không phải bạn?" (đăng xuất) ·
   chưa có câu chuyện → màn "Gói tập đã kết thúc" · Back từ hành trình → màn đó + "Xem lại câu chuyện" (không tự mở lại) · mọi con số từ
   logbook có cơ sở ("Từ 8 buổi tập") · không có câu chuyện → không thẻ (Đặng Quốc Bảo).
   node test/ui_ke.js */
'use strict';
const { chromium } = require('playwright');
const fs = require('fs');
const { startServer, backend, attach, syncClock, vn, API } = require('./ui_harness');

const EXE = require('./pw_exe');
const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
function ok(label, cond, extra) {
  if (cond) { pass++; console.log('  PASS  ' + label); }
  else { fail++; console.log('  FAIL  ' + label + (extra !== undefined ? '  ' + JSON.stringify(extra).slice(0, 700) : '')); }
}
async function until(fn, ms) { const t0 = Date.now(); while (Date.now() - t0 < (ms || 5000)) { try { if (await fn()) return true; } catch (e) { /* trang đang chuyển */ } await sleep(100); } return false; }

async function open(browser, server, mobile) {
  const ctx = await browser.newContext(Object.assign(mobile ? { viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
                                                            : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 }, { acceptDownloads: true }));
  const page = await ctx.newPage(); await syncClock(page, vn('2026-10-18', '20:15'));   /* mã nhớ máy của bảng QC sống 60 ngày kể từ 18/10; ke.html so với giờ máy */
  const t = { page, ctx, errs: [], hits: 0, desk: !mobile };
  page.on('pageerror', e => t.errs.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' || /Content Security Policy|Refused to/.test(m.text())) t.errs.push(m.type() + ': ' + m.text()); });
  await page.route(API + '**', r => { t.hits++; r.abort(); });
  await page.goto(server.url + 'img/favicon.svg');
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
  await page.goto(server.url + '?qc');
  await page.waitForSelector('.qc-tab');
  return t;
}
const waitView = (page, v, ms) => page.waitForFunction(x => window.__lt && window.__lt.S.view === x && !document.querySelector('.page.leave-fwd,.page.leave-back'), v, { timeout: ms || 8000 });
async function login(t, q, pin) {
  const page = t.page;
  await waitView(page, 'find');
  await page.fill('#q', q);
  await page.waitForSelector('.rrow');
  await page.locator('.rrow').first().click();
  await waitView(page, 'verify');
  await page.focus('#pin'); await page.keyboard.type(pin);
  await page.locator(t.desk ? '#vgo' : '#vgoM').click();
}
async function notMe(t) {
  const page = t.page;
  await page.locator('[data-a="notyou"] >> visible=true').first().click();
  await waitView(page, 'find');
}
const hdGeo = page => page.evaluate(() => {
  const r = s => { const e = document.querySelector(s); if (!e || !e.getClientRects().length) return null; const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height, r: b.right, b: b.bottom }; };
  const chip = document.querySelector('#kchip'), dot = chip && chip.querySelector('.kc-dot'), cs = chip && getComputedStyle(chip), t = chip && chip.querySelector('.kc-t');
  return { hd: r('#hd'), wm: r('.wm'), clock: r('#clock'), hm: r('.hd-m'), chip: r('#kchip'), dot: dot ? r('#kchip .kc-dot') : null, tab: r('#kchip .kc-tab'), ar: r('#kchip .kc-ar'),
           label: t ? t.textContent : '', aria: chip ? chip.getAttribute('aria-label') : '', bg: cs ? cs.backgroundColor : '', font: t ? getComputedStyle(t).fontFamily + '|' + getComputedStyle(t).fontWeight + '|' + getComputedStyle(t).fontSize : '',
           old: !!document.querySelector('#sig,#steps,#stepn,#sigD,#sigM'), vw: innerWidth, back: !!document.querySelector('#hdR .hd-back') };
});

async function run(browser, server, mobile) {
  const tag = mobile ? 'mobile' : 'desktop';
  console.log('\n== ' + tag + ' ==');
  const t = await open(browser, server, mobile), page = t.page;

  /* chưa xác minh: góc phải trống */
  await waitView(page, 'find');
  let g = await hdGeo(page);
  ok(tag + ': header L3 — không tín hiệu tuần / dãy bước; chưa xác minh → không có thẻ', !g.old && !g.chip, g);
  if (!mobile) ok(tag + ': ngày giờ Hà Nội ngay cạnh logo (khoảng 32 px)', g.clock && g.wm && Math.abs(g.clock.x - g.wm.r - 32) <= 1, g);

  /* không có câu chuyện → không thẻ */
  await login(t, 'quoc bao', '3333');
  await waitView(page, 'book'); await sleep(1500);
  ok(tag + ': Đặng Quốc Bảo (không có câu chuyện) → không thẻ', !(await hdGeo(page)).chip);
  await notMe(t);

  /* Vũ Thanh Hằng: còn 1 buổi, có câu chuyện → thẻ có sẵn trước khi đặt, giữ nguyên sau khi đặt buổi cuối của gói */
  await login(t, 'thanh hang', '2222');
  await waitView(page, 'book'); await sleep(1500);
  ok(tag + ': Thanh Hằng (còn 1 buổi, chưa đặt) → có thẻ', !!(await hdGeo(page)).chip);
  await page.locator('#wkb .c[data-d="2026-10-24"][data-h="8"] >> visible=true').first().click();
  await page.locator(t.desk ? '#cta' : '#ctaM').click();
  await waitView(page, 'ticket', 10000);
  ok(tag + ': … đặt buổi cuối (T7 24.10 08:00) → phiếu, thẻ "Để B0DY kể về bạn" vẫn ở đó', await until(() => page.evaluate(() => !!document.querySelector('#kchip')), 4000));
  const kn = await page.evaluate(() => {
    const S = window.__lt.S, st0 = S.st, wk = Object.assign({}, st0.week, { phase: 'closed', nextNo: st0.week.no + 1 }), me = st0.me;
    const a = window.__lt.keNext();
    S.st = Object.assign({}, st0, { week: wk }); const b = window.__lt.keNext();
    S.st = Object.assign({}, st0, { week: wk, me: Object.assign({}, me, { left: 4 }) }); const c = window.__lt.keNext();
    S.st = st0; return [a.state, a.slot && a.slot.d, b.state, c.state];
  });
  ok(tag + ': … màn cuối hành trình: tuần này = phiếu đã đặt · đã đóng đặt mà buổi đã đặt dùng hết số buổi còn lại → không hứa tuần sau (còn 4 thì có)',
     kn.join() === 'booked,2026-10-24,none,later', kn);
  await notMe(t);
  ok(tag + ': … "Không phải bạn?" → thẻ rời header (mờ ra; máy test vẽ bằng CPU nên chờ tới 5 s)', await until(() => page.evaluate(() => !document.querySelector('#kchip')), 5000));

  /* Minh Khôi: có câu chuyện (bộ số artifact) */
  await login(t, 'minh khoi', '1111');
  await waitView(page, 'book');
  ok(tag + ': Minh Khôi → thẻ "Để B0DY kể về bạn" hiện ở góc phải', await until(() => page.evaluate(() => !!document.querySelector('#kchip')), 4000));
  await sleep(500);
  await until(() => page.evaluate(() => document.querySelector('#kchip').getAnimations().every(a => a.playState === 'finished')), 5000);   /* thẻ trồi vào xong mới đo */
  g = await hdGeo(page);
  const H = mobile ? 36 : 40, W = mobile ? 159 : 181, M = mobile ? 16 : 48;
  ok(tag + ': thẻ H4 — cao ' + H + ', rộng ≈ ' + W + ' (Figma), mép phải cách ' + M + ' px, giữa chiều cao header', g.chip && Math.abs(g.chip.h - H) < .5 && Math.abs(g.chip.w - W) <= 3 &&
     Math.abs(g.vw - g.chip.r - M) < 1 && Math.abs((g.chip.y + g.chip.h / 2) - (g.hd.y + g.hd.h / 2)) <= 1, g);
  ok(tag + ': khối Chàm, dải Cam ' + (mobile ? 6 : 8) + ' px, nhãn Archivo XC 800 ' + (mobile ? 18 : 20) + ' px, mũi tên ' + (mobile ? 14 : 16) + ' px',
     g.bg === 'rgb(42, 31, 168)' && g.tab && Math.round(g.tab.w) === (mobile ? 6 : 8) && /Archivo XC/.test(g.font) && g.font.indexOf('|800|' + (mobile ? 18 : 20) + 'px') > 0 && g.ar && Math.round(g.ar.w) === (mobile ? 14 : 16), g);
  ok(tag + ': chưa mở → chấm Cam ở góc trên phải (lệch ra 4 px) · nhãn đọc to có "Mới"', g.dot && Math.abs(g.dot.r - (g.chip.r + 4)) < 1 && Math.abs(g.dot.y - (g.chip.y - 4)) < 1 && /Mới$/.test(g.aria) && /33 tuần/.test(g.aria), g);
  ok(tag + ': cụm trái không chạm thẻ', g.hm && g.hm.r <= g.chip.x - 8, g);
  /* câu gợi ý lần đầu */
  ok(tag + ': câu gợi ý lần đầu sau ~1,2 s, đúng chữ, dưới thẻ', await until(() => page.evaluate(() => { const h = document.querySelector('#khint'), c = document.querySelector('#kchip'); if (!h || !c) return false; const a = h.getBoundingClientRect(), b = c.getBoundingClientRect(); return h.textContent === 'Khôi ơi, mình kể lại 33 tuần tập của bạn rồi. Bấm vào xem nhé.' && a.top >= b.bottom + 6 && a.right <= innerWidth; }), 3000));
  ok(tag + ': câu gợi ý tự tắt sau 6 giây', await until(() => page.evaluate(() => !document.querySelector('#khint')), 7500));
  await page.reload(); await page.waitForSelector('.qc-tab'); await waitView(page, 'book'); await sleep(2600);
  ok(tag + ': tải lại → không gợi ý lần nữa (mỗi hội viên / phiên bản một lần), thẻ vẫn có chấm', await page.evaluate(() => !document.querySelector('#khint') && !!document.querySelector('#kchip .kc-dot')));
  if (!mobile) {
    await page.hover('#kchip'); await sleep(400);
    const hv = await hdGeo(page);
    ok(tag + ': rê chuột → dải Cam 14 px, thẻ rộng thêm 14 px (giãn sang trái), mép phải đứng yên', Math.round(hv.tab.w) === 14 && Math.abs(hv.chip.w - (g.chip.w + 14)) <= 1 && Math.abs(hv.chip.r - g.chip.r) < .5, [hv.tab, hv.chip, g.chip]);
    await page.mouse.move(700, 500);
  }

  /* mở hành trình */
  await page.click('#kchip');
  await page.waitForURL(/\/ke\.html\?qc$/);
  await page.waitForFunction(() => window.__ke && document.querySelector('.scr.on'));
  await sleep(800);
  const k0 = await page.evaluate(() => ({ n: window.__ke.L.length, ids: window.__ke.L.map(x => x.id), cover: [...document.querySelectorAll('.scr.on h1 .ln')].map(x => x.textContent),
    lb: document.querySelector('.scr.on .lb').textContent, say: document.querySelector('.scr.on .say').textContent.replace(/ /g, ' '), segs: document.querySelectorAll('#segs button').length,
    hidden: [...document.querySelectorAll('.scr')].filter(s => !s.classList.contains('on')).every(s => s.inert && s.getAttribute('aria-hidden') === 'true') }));
  ok(tag + ': ke.html — 22 khoảnh khắc (bộ số artifact), bìa "Minh / Khôi", nhãn "33 tuần · 03.03 → 16.10"', k0.n === 22 && k0.segs === 22 && k0.cover.join('|') === 'Minh|Khôi' && k0.lb === '33 tuần · 03.03 → 16.10' &&
     k0.say === 'Để B0DY kể về 33 tuần tập luyện chăm chỉ vừa qua của Khôi nhé.' && k0.hidden, k0);
  /* thanh truyện (1.9.1): mỗi đoạn một nút · đoạn đang xem aria-current · "Tới cuối →" chỉ từ lần xem thứ hai, ẩn ở khoảnh khắc cuối */
  const bar = () => page.evaluate(() => {
    const B = [...document.querySelectorAll('#segs button')], te = document.getElementById('toend'), r = e => e.getBoundingClientRect();
    return { n: B.length, cur: B.findIndex(b => b.getAttribute('aria-current') === 'step'), done: B.filter(b => b.classList.contains('done')).length,
             toend: !te.hidden && te.getClientRects().length > 0, end: Object.keys(localStorage).filter(k => /^qc:ke_end:/.test(k)).length,
             h: B.length ? Math.round(r(B[0]).height) : 0, gap: B.length > 1 ? +(r(B[1]).left - r(B[0]).right).toFixed(2) : -1, at: window.__ke.cur(),
             te: te.hidden ? null : { r: Math.round(r(te).right), t: Math.round(r(te).top), h: Math.round(r(te).height), txt: te.textContent },
             cl: (b => ({ l: Math.round(b.left), t: Math.round(b.top) }))(r(document.getElementById('close'))), app: (b => ({ l: Math.round(b.left), r: Math.round(b.right) }))(r(document.getElementById('app'))),
             lab: B.length ? B[0].getAttribute('aria-label') + ' | ' + B[2].getAttribute('aria-label') : '',
             /* chạm sát dưới vạch đoạn 1 (đè lên nút "← Đặt lịch") vẫn là đoạn 1 */
             hitLow: B.length ? document.elementFromPoint((r(B[0]).left + r(B[0]).right) / 2, r(B[0]).bottom - 1) === B[0] : false,
             line: B.length ? +(r(B[0]).top + parseFloat(getComputedStyle(B[0]).paddingTop)).toFixed(1) : 0, top0: +parseFloat(getComputedStyle(document.getElementById('top')).paddingTop).toFixed(1) };
  });
  let b0 = await bar();
  ok(tag + ': thanh truyện = 22 nút chạm (cao 22 px, liền nhau, nằm trên nút ← Đặt lịch), đoạn 1 aria-current; lần xem đầu không có "Tới cuối →"', b0.n === 22 && b0.cur === 0 && b0.done === 1 && b0.h === 22 && b0.gap === 0 && b0.hitLow &&
     !b0.toend && b0.end === 0 && b0.line === b0.top0 && b0.lab === 'Khoảnh khắc 1 / 22: Mở đầu | Khoảnh khắc 3 / 22: Câu 1 / 4', b0);
  /* chơi hết bằng bàn phím / chạm như khách */
  /* máy test vẽ WebGL bằng CPU: B0B lớn làm khung hình chậm → đợi hết chuyển cảnh trước mỗi lần bấm, rồi đợi đã sang khoảnh khắc mới */
  const idle = () => until(() => page.evaluate(() => !window.__ke.busy()), 5000);
  const next = async () => {
    await idle(); const c = await page.evaluate(() => window.__ke.cur());
    if (mobile) await page.mouse.click(382, 300); else await page.keyboard.press('ArrowRight');   /* chạm mép phải (ngoài thẻ chia sẻ) */
    await until(() => page.evaluate(c => window.__ke.cur() !== c || !!document.querySelector('.scr.on .nudge'), c), 4000); await idle(); await sleep(150);
  };
  const curId = () => page.evaluate(() => window.__ke.L[window.__ke.cur()].id);
  await next(); ok(tag + ': → luật chơi', await curId() === 'rules');
  await page.click('.scr.on [data-next]'); await sleep(300); await idle();
  ok(tag + ': "Chơi luôn" → câu 1 / 4', (await page.textContent('.scr.on .lb')) === 'Câu 1 / 4');
  await next();
  ok(tag + ': chưa chốt → không qua được câu hỏi (rung nhắc)', await curId() === 'q' && await page.evaluate(() => !!document.querySelector('.scr.on .guess.nudge')));
  await page.locator('.scr.on .rng').fill('80'); await sleep(100);
  ok(tag + ': kéo thanh → số đoán đổi theo ("80")', (await page.textContent('.scr.on .val .num')) === '80');
  await page.click('.scr.on .guess .btn'); await sleep(2400);
  const a1 = await page.evaluate(() => ({ r: document.querySelector('.scr.on .say').textContent.replace(/ /g, ' '), n: document.querySelector('.scr.on .spill .num').textContent }));
  ok(tag + ': chốt 80 → "Suýt trúng…", số đếm tới 86', a1.r === 'Thiếu mất 6 buổi rùi. Bạn chăm chỉ hơn bạn nghĩ nhiều.' && a1.n === '86', a1);
  await next(); ok(tag + ': đồng hồ 24 giờ', await curId() === 'clock' && await page.evaluate(() => document.querySelectorAll('.scr.on .dial .w').length === 4));
  await next(); await page.click('.scr.on .opt[data-v="T4"]'); await sleep(1200);
  ok(tag + ': chọn T4 → "NHẦM TO, ĐÓ LÀ NGÀY" · Thứ Hai', await curId() === 'days' && (await page.textContent('.scr.on .lb')) === 'NHẦM TO, ĐÓ LÀ NGÀY' && (await page.textContent('.scr.on h2')) === 'Thứ Hai');
  for (const id of ['gap', 'room', 'streak']) { await next(); ok(tag + ': → ' + id, await curId() === id); }
  await next(); await page.locator('.scr.on .rng').fill('200'); await page.click('.scr.on .guess .btn'); await sleep(2500);
  ok(tag + ': chốt 200 tấn → "Sát sàn sạt…" · 214,6', await curId() === 'mtn' && /Sát sàn sạt/.test(await page.textContent('#stage .scr.on .say.dim')) && (await page.textContent('.scr.on .nu .num')) === '214,6');
  await next(); await sleep(1600);
  ok(tag + ': thanh tạ 115 kg (2 đĩa mới rơi vào, 1 đĩa trượt mỗi bên)', await page.evaluate(() => document.querySelectorAll('.scr.on .bbs .add').length === 4 && document.querySelectorAll('.scr.on .bbs .keep').length === 2 && document.querySelector('.scr.on .nu .num').textContent === '115'));
  const lf = await page.evaluate(() => { const s = document.querySelector('.scr.on'), u = s.querySelector('.nu .u'), r = u.getBoundingClientRect(), b = s.getBoundingClientRect();
    return { u: u.textContent, lb: s.querySelector('.lb').textContent.replace(/\u00a0/g, ' '), one: r.height < parseFloat(getComputedStyle(u).fontSize) * 1.5, fit: r.right <= b.right - 12, px: parseFloat(getComputedStyle(u).fontSize) }; });
  ok(tag + ': số rep đứng cạnh mức tạ — "115 kg × 3", nhãn "60 kg × 10 → 115 kg × 3", một dòng, không tràn', lf.u === 'kg × 3' && lf.lb === 'Deadlift · 60 kg × 10 → 115 kg × 3' && lf.one && lf.fit && lf.px >= 20, lf);
  await next(); await page.locator('.scr.on .rng').fill('4.2'); await sleep(100);
  ok(tag + ': ô đoán cân hiện "4,2"', (await page.textContent('.scr.on .val .num')) === '4,2');
  await page.click('.scr.on .guess .btn'); await sleep(900);
  ok(tag + ': chốt 4,2 → "Đoán sát đấy" · Giảm 4,4 kg', (await page.textContent('.scr.on .lb')) === 'Đoán sát đấy' && (await page.textContent('.scr.on .nu .num')) === '4,4');
  for (const id of ['pull', 'coach', 'lead', 'nick']) { await next(); ok(tag + ': → ' + id, await curId() === id); }
  const done = await page.evaluate(() => Object.keys(localStorage).filter(k => /^qc:ke_done:/.test(k)).map(k => localStorage.getItem(k)));
  ok(tag + ': tới biệt danh → ghi ke_done = "Người giữ hẹn" (khoá qc:)', done.length === 1 && done[0] === 'Người giữ hẹn', done);
  b0 = await bar(); ok(tag + ': lần xem đầu, giữa chừng (biệt danh) → vẫn chưa có "Tới cuối →"', !b0.toend && b0.end === 0 && b0.cur === 18 && b0.done === 19, b0);
  await next(); ok(tag + ': → bảng màu', await curId() === 'bands');
  await next(); await sleep(900);
  /* thẻ chia sẻ */
  const c0 = await page.evaluate(() => ({ chips: [...document.querySelectorAll('.scr.on .pick-c')].map(b => b.textContent + (b.classList.contains('sel') ? '*' : '')) }));
  ok(tag + ': thẻ chia sẻ — 12 chip, chọn sẵn 6 như artifact', c0.chips.join(',') === '86 buổi*,Giờ quen*,Chuỗi 6 tuần,214,6 tấn*,Deadlift*,Squat*,Bench press,Cân nặng,Vòng eo*,Vòng hông,Vòng ngực,Vòng đùi', c0);
  await page.click('.scr.on .pick-c >> nth=2'); await sleep(200);
  ok(tag + ': chọn chip thứ 7 → bỏ chip chọn sớm nhất, vẫn 6', await page.evaluate(() => document.querySelectorAll('.scr.on .pick-c.sel').length === 6 && document.querySelector('.scr.on .pick-c:nth-child(3)').classList.contains('sel')));
  if (!mobile) {
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), page.click('#saveimg')]);
    const p = await dl.path(), b = fs.readFileSync(p);
    ok(tag + ': "Lưu ảnh" → tải B0DY-nguoi-giu-hen.png, PNG 1080 × 1920', dl.suggestedFilename() === 'B0DY-nguoi-giu-hen.png' && b.slice(1, 4).toString() === 'PNG' && b.readUInt32BE(16) === 1080 && b.readUInt32BE(20) === 1920, [dl.suggestedFilename(), b.length]);
    await page.click('#printv'); await page.waitForSelector('.sheet'); await sleep(600);
    const [dp] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), page.click('.sheet .btn:not(.ghost)')]);
    const pdf = fs.readFileSync(await dp.path()), txt = pdf.toString('latin1');
    const sx = +/startxref\n(\d+)\n%%EOF\n$/.exec(txt)[1], offs = [...txt.slice(sx).matchAll(/(\d{10}) 00000 n /g)].map(m => +m[1]);
    const objOk = offs.length === 5 && offs.every((o, i) => txt.startsWith((i + 1) + ' 0 obj\n', o));
    const im = /\/Width (\d+) \/Height (\d+)[^>]*\/Length (\d+)/.exec(txt), so = txt.indexOf('stream\n', txt.indexOf('4 0 obj')) + 7;
    ok(tag + ': "Xem bản in" → "Lưu PDF" → B0DY-B801DY-ke-ve-ban.pdf, một trang A4, xref đúng byte, ảnh JPEG đủ độ dài',
       dp.suggestedFilename() === 'B0DY-B801DY-ke-ve-ban.pdf' && /^%PDF-1\.4/.test(txt) && txt.slice(sx, sx + 4) === 'xref' && objOk && /\/MediaBox \[0 0 595\.28 841\.89\]/.test(txt) &&
       im && +im[1] === 1588 && +im[2] === 2246 && pdf[so] === 0xFF && pdf[so + 1] === 0xD8 && pdf[so + +im[3] - 2] === 0xFF && pdf[so + +im[3] - 1] === 0xD9, { f: dp.suggestedFilename(), offs, im: im && im.slice(1) });
    await page.keyboard.press('Escape'); await sleep(200);
    ok(tag + ': Escape đóng bản in, tiêu điểm về nút "Xem bản in"', await page.evaluate(() => !document.querySelector('.sheet') && document.activeElement && document.activeElement.id === 'printv'));
  }
  await next();
  const nx = await page.evaluate(() => ({ lb: document.querySelector('.scr.on .lb').textContent, h: document.querySelector('.scr.on h2').textContent, btn: document.querySelector('#book').textContent,
    slot: document.querySelector('.scr.on .slot') && document.querySelector('.scr.on .slot').textContent }));
  ok(tag + ': tuần sau — "Lịch tuần sau đã mở." · ô 18:00 Thứ Hai · "Đặt lịch tuần 43"', nx.lb === 'Tuần sau · 19.10 → 25.10' && nx.h.replace(/ /g, ' ') === 'Lịch tuần sau đã mở.' && nx.btn === 'Đặt lịch tuần 43' &&
     /Thứ Hai · 19\.10/.test(nx.slot) && /18:00/.test(nx.slot) && /Coach Quyết Hán/.test(nx.slot) && /Còn 30 buổi · hết hạn 25\.10/.test(nx.slot), nx);
  b0 = await bar();
  ok(tag + ': tới khoảnh khắc cuối → ghi ke_end; ở cuối thì không có "Tới cuối →"', b0.end === 1 && b0.cur === 21 && b0.done === 22 && !b0.toend, b0);
  /* chạm một đoạn bất kỳ → tới thẳng khoảnh khắc đó */
  const seg = async k => { await idle(); const L = page.locator('#segs button').nth(k); if (mobile) await L.tap(); else await L.click(); await until(() => page.evaluate(k => window.__ke.cur() === k, k), 3000); await idle(); };
  await seg(5);
  b0 = await bar();
  ok(tag + ': chạm đoạn 6 → câu 2 / 4 (vẫn giữ đáp án T4 đã chốt), đoạn 1–6 sáng', b0.at === 5 && b0.cur === 5 && b0.done === 6 && (await page.textContent('.scr.on .lb')) === 'Câu 2 / 4' &&
     await page.evaluate(() => [...document.querySelectorAll('.scr.on .opts .opt[aria-pressed="true"]')].map(o => o.textContent).join() === 'T4'), b0);
  ok(tag + ': đã xem hết một lần → có "Tới cuối →" ở góc trên phải (cùng hàng "← Đặt lịch", cùng lề)', b0.toend && b0.te && b0.te.txt === 'Tới cuối →' && b0.te.t === b0.cl.t && b0.te.h === 44 &&
     Math.abs((b0.app.r - b0.te.r) - (b0.cl.l - b0.app.l)) <= 1, b0);
  await seg(13);
  ok(tag + ': chạm đoạn 14 → câu 4 / 4', (await page.evaluate(() => window.__ke.L[window.__ke.cur()].id)) === 'q' && (await page.textContent('.scr.on .lb')) === 'Câu 4 / 4');
  await seg(0);
  ok(tag + ': chạm đoạn 1 → về bìa', (await bar()).at === 0);
  if (mobile) await page.locator('#toend').tap(); else await page.click('#toend');
  await until(() => page.evaluate(() => window.__ke.cur() === window.__ke.L.length - 1), 3000); await idle();
  b0 = await bar();
  ok(tag + ': "Tới cuối →" → khoảnh khắc cuối, nút tự ẩn', b0.at === 21 && !b0.toend, b0);
  if (!mobile) {
    await page.keyboard.press('Home'); await until(() => page.evaluate(() => window.__ke.cur() === 0), 3000); await idle();
    const hm = (await bar()).at;
    await page.keyboard.press('End'); await until(() => page.evaluate(() => window.__ke.cur() === 21), 3000); await idle();
    ok(tag + ': phím Home → bìa · End → khoảnh khắc cuối', hm === 0 && (await bar()).at === 21, hm);
  }
  await page.click('#book');
  await page.waitForURL(u => !/ke\.html/.test(u)); await page.waitForSelector('.qc-tab'); await waitView(page, 'book');
  await sleep(600);
  g = await hdGeo(page);
  ok(tag + ': "Đặt lịch tuần 43" → về trang đặt lịch; thẻ thành "Người giữ hẹn", hết chấm', g.label === 'Người giữ hẹn' && !g.dot && /^Người giữ hẹn: xem lại/.test(g.aria), g);

  /* mở thẳng ke.html không có dữ liệu → về trang đặt lịch */
  const saved = await page.evaluate(() => sessionStorage.getItem('qc:ke_payload'));
  await page.evaluate(() => sessionStorage.removeItem('qc:ke_payload'));
  await page.goto(server.url + 'ke.html?qc');
  await page.waitForURL(u => !/ke\.html/.test(u)); await page.waitForSelector('.qc-tab');
  ok(tag + ': mở thẳng ke.html không có dữ liệu → về trang đặt lịch', /\?qc$/.test(page.url()));
  await waitView(page, 'book');

  /* "Không phải bạn?" → thẻ biến mất */
  await notMe(t);
  ok(tag + ': "Không phải bạn?" → không còn thẻ, không còn câu chuyện / dữ liệu hành trình trong phiên', await page.evaluate(() => !document.querySelector('#kchip') && !sessionStorage.getItem('qc:ke_story') && !sessionStorage.getItem('qc:ke_payload')));
  /* máy dùng chung: dữ liệu hành trình còn sót (giả lập) mà phiên đã đổi → ke.html không hiện, về trang đặt lịch */
  ok(tag + ': (dữ liệu hành trình của Minh Khôi đã có trước khi đăng xuất)', !!saved && JSON.parse(saved).story.sessions.length === 86 && JSON.parse(saved).tk.length === 16);
  await page.evaluate(v => sessionStorage.setItem('qc:ke_payload', v), saved);
  await page.goto(server.url + 'ke.html?qc');
  await page.waitForURL(u => !/ke\.html/.test(u)); await page.waitForSelector('.qc-tab');
  ok(tag + ': đã đăng xuất, mở ke.html (Tiến / gõ đường dẫn) → không hiện câu chuyện của người trước', /\?qc$/.test(page.url()));
  await waitView(page, 'find');

  /* Diệu Linh: đã đặt sẵn → phiếu; dạng câu chuyện khác */
  await login(t, 'dieu linh', '7777');
  await waitView(page, 'ticket');
  ok(tag + ': Diệu Linh (phiếu) → thẻ hiện', await until(() => page.evaluate(() => !!document.querySelector('#kchip')), 4000));
  if (mobile) await page.evaluate(() => { const h = document.querySelector('#khint'); if (h) h.remove(); });
  /* luồng đổi lịch: góc phải thành "← Phiếu" */
  await page.locator('[data-a="gochg"] >> visible=true').first().click();
  await waitView(page, 'change'); await sleep(400);
  g = await hdGeo(page);
  ok(tag + ': đổi lịch → góc phải là nút "← Phiếu", không phải thẻ', g.back && !g.chip, g);
  await page.click('#hdR .hd-back'); await waitView(page, 'ticket');
  ok(tag + ': "← Phiếu" → về phiếu, thẻ trở lại', await until(async () => !!(await hdGeo(page)).chip, 4000));
  await page.click('#kchip');
  await page.waitForURL(/\/ke\.html\?qc$/); await page.waitForFunction(() => window.__ke && document.querySelector('.scr.on'));
  const kl = await page.evaluate(() => ({ ids: window.__ke.L.map(x => x.id).join(','), last: window.__ke.L[window.__ke.L.length - 1] }));
  ok(tag + ': Diệu Linh — 18 khoảnh khắc (không số đo cơ thể / hít xà / bảng màu), cuối "Xem phiếu tuần 43" T2 07:00',
     kl.ids === 'cover,rules,q,a1,clock,pick,days,gap,room,streak,q,mtn,lift,coach,lead,nick,card,next' && kl.last.btn === 'Xem phiếu tuần 43' && kl.last.slot.time === '07:00' && /Thứ Hai · 19\.10/.test(kl.last.slot.lb), kl);
  /* câu chuyện khác (khác ke_end) → lần đầu: không có "Tới cuối →"; chạm thanh truyện vượt câu hỏi chưa trả lời */
  await sleep(600); b0 = await bar();
  ok(tag + ': Diệu Linh lần đầu → 18 đoạn, không có "Tới cuối →" (ke_end của Minh Khôi không tính)', b0.n === 18 && !b0.toend && b0.end === 1, b0);
  await seg(3);
  const ja = await page.evaluate(() => ({ id: window.__ke.L[window.__ke.cur()].id, lb: document.querySelector('.scr.on .lb').textContent, say: document.querySelector('.scr.on .say.lg').textContent }));
  ok(tag + ': chạm đoạn 4 khi chưa trả lời câu 1 → tới thẳng đáp án (không rung nhắc, không câu phản ứng)', ja.id === 'a1' && ja.lb === 'Đáp án' && ja.say === '', ja);
  await seg(2);
  if (mobile) await page.mouse.click(382, 300); else await page.keyboard.press('ArrowRight');
  await sleep(500);
  ok(tag + ': về câu 1 bằng thanh truyện, bấm Tiếp → vẫn phải chốt đáp án trước (rung nhắc)', await page.evaluate(() => window.__ke.L[window.__ke.cur()].id === 'q' && !!document.querySelector('.scr.on .guess.nudge')));
  await seg(17);
  b0 = await bar();
  ok(tag + ': chạm đoạn cuối → "Tuần sau", ghi ke_end của Diệu Linh', b0.at === 17 && b0.end === 2 && !b0.toend, b0);
  await seg(0);
  ok(tag + ': … rồi về bìa → có "Tới cuối →"', (await bar()).toend);
  await page.click('#close');
  await page.waitForURL(u => !/ke\.html/.test(u)); await page.waitForSelector('.qc-tab'); await waitView(page, 'ticket');
  ok(tag + ': "← Đặt lịch" → về phiếu', true);
  await notMe(t);

  /* Hà Minh Quân: đang giữa gói (còn 18 buổi, hạn 31.03) → có thẻ (chủ studio 29/12) */
  await login(t, 'ha minh quan', '9999');
  await waitView(page, 'book'); await sleep(1800);
  ok(tag + ': Hà Minh Quân (giữa gói, có câu chuyện) → có thẻ', !!(await hdGeo(page)).chip);
  await notMe(t);

  /* Thạch Kim Oanh: ĐÃ HẾT GÓI → vào thẳng hành trình, mở ở "Khoe thành tích" */
  await login(t, 'kim oanh', '1717');
  await page.waitForURL(/\/ke\.html\?qc$/, { timeout: 10000 });
  await page.waitForFunction(() => window.__ke && document.querySelector('.scr.on')); await idle(); await sleep(600);
  const hn = () => page.evaluate(() => { const c = document.getElementById('close'), te = document.getElementById('toend'), vis = e => !e.hidden && e.getClientRects().length > 0;
    return { at: window.__ke.L[window.__ke.cur()].id, ids: window.__ke.L.map(x => x.id).join(','), close: vis(c) ? c.textContent : null, toend: vis(te) ? te.textContent : null,
             notme: !!document.querySelector('.scr.on #notme'), back: history.length }; });
  let e0 = await hn();
  ok(tag + ': Kim Oanh (hết gói) → ke.html mở sẵn ở "Khoe thành tích", header "← Tới đầu" + "Tới cuối →"', e0.at === 'card' && e0.close === '← Tới đầu' && e0.toend === 'Tới cuối →', e0);
  ok(tag + ': … 19 khoảnh khắc (khung 28/12: thêm ngày hay tập, chuỗi dài nhất · không "Có một sự thật"), không có "Tuần sau", màn cuối là câu kết', e0.ids === 'cover,rules,q,a1,clock,pick,days,gap,streak,q,mtn,lift,q,body,coach,lead,nick,card,end', e0.ids);
  /* nút Back của trình duyệt → trang đặt lịch: màn "Gói tập đã kết thúc" có "Xem lại câu chuyện", không tự mở lại (mỗi tab một lần) */
  await page.goBack(); await page.waitForURL(u => !/ke\.html/.test(u)); await page.waitForSelector('.qc-tab');
  await waitView(page, 'ended', 10000); await sleep(1500);
  const hb = await page.evaluate(() => ({ url: location.pathname + location.search, h1: (document.querySelector('.pg-ended h1') || {}).textContent,
    re: (document.querySelector('.pg-ended [data-a="ke-replay"]') || {}).textContent, ny: !!document.querySelector('.pg-ended [data-a="notyou"]') }));
  ok(tag + ': Back từ hành trình → "Gói tập đã kết thúc." + "Xem lại câu chuyện" + "Không phải bạn?", ở lại trang đặt lịch',
     /\/\?qc$/.test(hb.url) && hb.h1 === 'Gói tập đã kết thúc.' && hb.re === 'Xem lại câu chuyện' && hb.ny, hb);
  if (mobile) await page.locator('[data-a="ke-replay"]').tap(); else await page.click('[data-a="ke-replay"]');
  await page.waitForURL(/\/ke\.html\?qc$/); await page.waitForFunction(() => window.__ke && document.querySelector('.scr.on')); await idle(); await sleep(400);
  ok(tag + ': … "Xem lại câu chuyện" → mở lại ở "Khoe thành tích"', (await hn()).at === 'card');
  await page.click('#toend'); await until(() => page.evaluate(() => window.__ke.L[window.__ke.cur()].id === 'end'), 3000); await idle();
  e0 = await hn();
  const en = await page.evaluate(() => ({ lb: document.querySelector('.scr.on .lb').textContent, qt: document.querySelector('.scr.on .qt').textContent.replace(/\u00a0/g, ' '),
    nm: (b => b ? { t: b.textContent, h: Math.round(b.getBoundingClientRect().height), in: b.getBoundingClientRect().bottom <= innerHeight } : null)(document.querySelector('.scr.on #notme')) }));
  ok(tag + ': "Tới cuối →" → câu kết coach (nguyên văn) + "Không phải bạn?" (cao ≥ 44 px, trong màn); ở cuối thì "Tới cuối →" ẩn',
     e0.at === 'end' && !e0.toend && e0.close === '← Tới đầu' && en.lb === 'Coach Quyết Hán' &&
     en.qt === '“36 buổi rồi đấy Oanh. Chương tiếp theo mình đưa squat lên 70 kg nhé, khi nào sẵn sàng thì nhắn mình.”' && en.nm && en.nm.t === 'Không phải bạn?' && en.nm.h >= 44 && en.nm.in, [e0, en]);
  await page.click('#close'); await until(() => page.evaluate(() => window.__ke.cur() === 0), 3000); await idle();
  e0 = await hn();
  ok(tag + ': "← Tới đầu" → bìa; ở bìa thì "← Tới đầu" ẩn, còn "Tới cuối →"', e0.at === 'cover' && e0.close === null && e0.toend === 'Tới cuối →', e0);
  /* cơ sở của con số: tạ chỉ từ 8 buổi coach ghi, mức tạ qua 5 buổi, số đo giữa hai lần đo */
  const bs = {};
  for (const id of ['mtn', 'lift', 'body']) {
    const k = await page.evaluate(id => window.__ke.L.findIndex(x => x.id === id), id);
    await seg(k);
    bs[id] = await page.evaluate(() => { const b = document.querySelector('.scr.on .basis'); return b ? b.textContent : null; });
  }
  ok(tag + ': cơ sở dưới con số — "Từ 8 buổi tập" · "Qua 5 buổi tập · từ 17.09" · "Đo 01.06 → 05.10"', bs.mtn === 'Từ 8 buổi tập' && bs.lift === 'Qua 5 buổi tập · từ 17.09' && bs.body === 'Đo 01.06 → 05.10', bs);
  const q4 = await page.evaluate(() => window.__ke.L.find(x => x.g === 'g4').q.replace(/\u00a0/g, ' '));
  ok(tag + ': câu hỏi tạ nói rõ chỉ tính các buổi có ghi', q4 === 'Trong 8 buổi tập có ghi số tạ, đoán xem bạn đã nâng tổng cộng bao nhiêu tấn?', q4);
  await page.click('#toend'); await until(() => page.evaluate(() => window.__ke.L[window.__ke.cur()].id === 'end'), 3000); await idle();
  if (mobile) await page.locator('#notme').tap(); else await page.click('#notme');
  await page.waitForURL(u => !/ke\.html/.test(u)); await page.waitForSelector('.qc-tab');
  await waitView(page, 'find');
  const so = await page.evaluate(() => ({ url: location.search, tok: Object.keys(localStorage).concat(Object.keys(sessionStorage)).filter(k => /^qc:(lt_tok|lt_st|ke_payload)/.test(k)) }));
  ok(tag + ': "Không phải bạn?" → đăng xuất (không còn mã nhớ máy / bản lưu / dữ liệu hành trình), về tìm tên, đường dẫn sạch "?qc"', so.url === '?qc' && so.tok.length === 0, so);
  await page.goto(server.url + 'ke.html?qc'); await page.waitForURL(u => !/ke\.html/.test(u)); await page.waitForSelector('.qc-tab');
  ok(tag + ': … mở lại ke.html sau khi đăng xuất → về trang đặt lịch', /\?qc$/.test(page.url()));
  await waitView(page, 'find');

  /* Phó Đăng Khoa: đã hết gói, chưa có câu chuyện → màn "Gói tập đã kết thúc" */
  await login(t, 'dang khoa', '1818');
  await waitView(page, 'ended', 10000); await sleep(400);
  const ek = await page.evaluate(() => ({ h1: document.querySelector('.pg-ended h1').textContent, p: document.querySelector('.pg-ended .b16').textContent, url: location.pathname + location.search, chip: !!document.querySelector('#kchip') }));
  ok(tag + ': Phó Đăng Khoa (hết gói, chưa có câu chuyện) → "Gói tập đã kết thúc." + lời cảm ơn, ở lại trang đặt lịch, không thẻ',
     ek.h1 === 'Gói tập đã kết thúc.' && ek.p === 'Cảm ơn Đăng Khoa đã tập cùng B0DY. Muốn tập tiếp, nhắn coach Khải Phan nhé.' && /\/\?qc$/.test(ek.url) && !ek.chip, ek);
  await notMe(t);
  ok(tag + ': … "Không phải bạn?" → về tìm tên', true);

  ok(tag + ': không một lệnh nào ra máy chủ thật', t.hits === 0, t.hits);
  ok(tag + ': 0 lỗi console / pageerror / CSP (trang đặt lịch + ke.html)', t.errs.length === 0, t.errs);
  await t.ctx.close();
}

/* trang thật (không ?qc). Công tắc ở máy chủ: chưa có nguồn câu chuyện (Worker chưa đặt CUST_ID, hoặc Apps Script dự phòng không có lệnh
   lt_story) → không ai thấy thẻ, không lỗi. Có nguồn → thẻ hiện, toả sóng tới khi mở lần đầu; máy chủ nhớ theo người. */
async function gate(browser, server) {
  console.log('\n== trang thật (không ?qc) ==');
  const { SAMPLE } = await import('../qc-ke.js');
  const go = async (opt) => {
    const t = backend(vn('2026-10-18', '20:15'));
    const ctx = await browser.newContext(Object.assign({ viewport: { width: 1440, height: 900 } }, opt.rm ? { reducedMotion: 'reduce' } : {})), page = await ctx.newPage(), errs = [], told = [];
    page.on('pageerror', e => errs.push('pageerror: ' + e.message));
    page.on('console', m => { if (m.type() === 'error') errs.push(m.type() + ': ' + m.text()); });
    await attach(page, t);
    let seen = opt.seen || null;
    await page.route(API + '**', async r => {
      let b = {}; try { b = JSON.parse(r.request().postData() || '{}'); } catch (e) { /* GET */ }
      const send = o => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(o) });
      if (b.action === 'lt_story') { t.calls.push('lt_story'); return send(opt.story ? { ok: true, story: opt.story, ended: false, seen: seen } : opt.story === null ? { ok: true, story: null, ended: false } : { ok: false, error: 'unknown_action' }); }
      if (b.action === 'lt_story_seen') { told.push(b.ver); if (opt.drop && told.length === 1) return r.abort(); seen = { at: 1, ver: b.ver }; return send({ ok: true }); }
      return r.fallback();
    });
    const login = async () => {
      await page.goto(server.url); await page.waitForSelector('.pg-find');
      await page.fill('#q', 'duc nam'); await page.waitForSelector('.rrow'); await page.locator('.rrow').first().click();
      await page.waitForSelector('.pg-verify'); await page.keyboard.type('0001'); await page.click('#vgo'); await page.waitForSelector('.pg-book');
    };
    await login();
    return { t, ctx, page, errs, told, login };
  };
  const look = page => page.evaluate(() => { const k = document.querySelector('#kchip'), w = k && k.querySelector('.kc-w');
    return { ke: !!window.KE, chip: !!k, goi: !!k && k.classList.contains('goi'), hint: !!document.querySelector('#khint'), dot: !!k && !!k.querySelector('.kc-dot'), wave: !!w && getComputedStyle(w).display !== 'none',
      run: k ? k.getAnimations({ subtree: true }).filter(a => a.playState === 'running' && a.effect.getTiming().iterations === Infinity).map(a => a.animationName).sort().join() : '',
      prop: k ? Array.from(new Set(k.getAnimations({ subtree: true }).filter(a => a.effect.getTiming().iterations === Infinity).flatMap(a => a.effect.getKeyframes().flatMap(f => Object.keys(f))))).filter(x => !/^(offset|easing|composite|computedOffset)$/.test(x)).sort().join() : '',
      over: document.documentElement.scrollWidth - innerWidth, ver: window.__lt && window.__lt.ver, ss: Object.keys(sessionStorage).filter(k => /ke_/.test(k)) }; });
  for (const [label, story] of [['máy chủ chưa đặt nguồn (story null)', null], ['máy chủ không có lệnh lt_story (Apps Script dự phòng)', undefined]]) {
    const w = await go({ story }); await sleep(1500); const g = await look(w.page);
    ok('trang thật · ' + label + ' → không thẻ, không gợi ý, không lưu gì của hành trình', g.ke && !g.chip && !g.hint && g.ss.length === 0 && w.t.calls.indexOf('lt_story') >= 0, Object.assign(g, { calls: w.t.calls }));
    ok('… VER 1.17.1 · 0 lỗi console', g.ver === '1.17.1' && w.errs.length === 0, [g.ver, w.errs]);
    await w.ctx.close();
  }
  const story = Object.assign({ name: 'Đức Nam', call: '', coach: 'Quyết Hán', code: 'B901DY', id: 'idbam01', ver: '2026-08-01' }, SAMPLE('Nam')); delete story.closing;
  const chip = async p => { await p.waitForSelector('#kchip', { timeout: 6000 }); await sleep(700); return look(p); };
  const w = await go({ story, drop: true }); let g = await chip(w.page);
  ok('chưa mở lần nào → nút toả sóng: 2 vòng sóng + quầng sáng + dải Cam đập, lặp mãi', g.goi && g.wave && g.dot && g.run === 'kcQuang,kcSong,kcSong,kcTim', g);
  ok('… chỉ chạy bằng transform + opacity, không làm trang tràn ngang', g.prop === 'opacity,transform' && g.over <= 0, [g.prop, g.over]);
  await w.page.evaluate(() => { document.querySelector('#app').inert = true; }); await sleep(100);
  ok('… có cửa sổ che trang → sóng tạm dừng; đóng cửa sổ → chạy tiếp', (await look(w.page)).run === '' && await w.page.evaluate(() => { document.querySelector('#app').inert = false; return true; }) && (await look(w.page)).run !== '');
  await w.page.reload(); g = await chip(w.page);
  ok('… tải lại mà chưa bấm → vẫn toả sóng', g.goi && g.run !== '', g);
  await w.page.click('#kchip'); await w.page.waitForURL(/ke\.html/); await w.page.waitForFunction(() => window.__ke, null, { timeout: 8000 });
  ok('bấm mở → báo máy chủ kèm phiên bản câu chuyện', await until(() => w.told.length === 1 && w.told[0] === '2026-08-01', 3000), w.told);
  await w.page.goBack(); g = await chip(w.page);
  ok('… quay lại → nút đứng yên như cũ: không sóng, không chấm, không animation nào', g.chip && !g.goi && !g.wave && !g.dot && g.run === '', g);
  await w.page.evaluate(() => sessionStorage.clear()); await w.page.reload(); await w.page.waitForSelector('.pg-find,.pg-book');
  if (await w.page.$('.pg-find')) await w.login();
  g = await chip(w.page);
  ok('… lần vào sau → vẫn đứng yên · lần báo bị rớt mạng được báo lại', !g.goi && g.run === '' && await until(() => w.told.length === 2, 3000), [g, w.told]);
  ok('… 0 lỗi console (trừ lượt cố ý làm rớt mạng)', w.errs.filter(e => !/ERR_FAILED/.test(e)).length === 0, w.errs);
  await w.ctx.close();
  let x = await go({ story, seen: { at: 1, ver: '2026-08-01' } }); g = await chip(x.page);
  ok('máy khác, người này đã mở rồi → nút đứng yên ngay từ đầu, không chấm, không gợi ý', g.chip && !g.goi && !g.dot && !g.hint && g.run === '', g); await x.ctx.close();
  x = await go({ story, seen: { at: 1, ver: '2026-02-01' } }); g = await chip(x.page);
  ok('sang hợp đồng mới (chương mới), đã từng mở chương trước → có chấm "mới" nhưng nút đứng yên', g.chip && !g.goi && g.dot && g.run === '', g); await x.ctx.close();
  x = await go({ story }); await x.page.waitForSelector('#kchip', { timeout: 6000 }); await x.page.evaluate(() => { document.querySelector('#app').inert = true; }); await sleep(2600);
  ok('cửa sổ nhịp tập đang che trang → câu gợi ý chưa hiện, chưa tính là đã gợi ý', await x.page.evaluate(() => !document.querySelector('#khint') && !Object.keys(localStorage).some(k => /ke_hint/.test(k))));
  await x.page.evaluate(() => { document.querySelector('#app').inert = false; });
  ok('… đóng cửa sổ → gợi ý hiện', await until(() => x.page.evaluate(() => !!document.querySelector('#khint')), 4000)); await x.ctx.close();
  x = await go({ story, rm: true }); g = await chip(x.page);
  ok('máy bật giảm chuyển động → nút đứng yên, vẫn có chấm báo mới', g.chip && !g.wave && g.dot && g.run === '', g); await x.ctx.close();
}

(async () => {
  const browser = await chromium.launch({ executablePath: EXE, args: ARGS });
  /* bộ QC chạy đồng hồ giả tuần 18/10/2026, còn ke.html xét hạn mã nhớ máy bằng đồng hồ thật → sau 18/10 mã bị coi là hết hạn và trang
     quay về trang đặt lịch: đưa đồng hồ của ke.html về đúng ngày giả đó */
  const mk = browser.newContext.bind(browser);
  browser.newContext = async o => {
    const c = await mk(o);
    await c.addInitScript(() => {
      if (!/ke\.html$/.test(location.pathname)) return;
      const R = Date, off = R.parse('2026-10-18T06:00:00+07:00') - R.now();
      window.Date = class extends R { constructor(...a) { if (a.length) super(...a); else super(R.now() + off); } static now() { return R.now() + off; } };
    });
    return c;
  };
  const server = await startServer();
  const only = process.argv[2];   /* gate | desktop | mobile — trống = cả ba */
  try { if (!only || only === 'gate') await gate(browser, server); if (!only || only === 'desktop') await run(browser, server, false); if (!only || only === 'mobile') await run(browser, server, true); }
  catch (e) { fail++; console.log('  FAIL  lỗi chạy test: ' + (e && e.stack || e)); }
  await browser.close(); server.srv.close();
  console.log('\n' + pass + ' PASS, ' + fail + ' FAIL');
  process.exit(fail ? 1 : 0);
})();
