/* Cửa sổ nhịp tập (chủ studio duyệt bản mẫu + câu chữ 27/12) — trang thật (không ?qc), dữ liệu bịa.
   A · nguyên văn câu chữ của 4 mức × 5 tình huống + các câu biên (0 buổi, gói mới 2 tuần, hụt lẻ, dư 1 buổi) + câu khi chạm thử.
   B · hình: 7 cỡ màn × mọi mức × mọi tình huống × mọi lựa chọn chạm thử: chữ không đè nhau / không tràn, mặt mực đúng tỷ lệ, B0B đứng trên mặt mực.
   C · lúc nào mở, lúc nào không: đăng nhập, mở lại, đã chọn ô, phiếu đủ / thiếu buổi, máy chủ cũ, mất mạng, trả lời muộn, quay lại tab, 06:00.
   D · thao tác: nút chính theo từng màn, đóng bằng X / nền / Esc, tiêu điểm, Tab, làm mới ngầm khi đang mở, đăng xuất, giảm chuyển động, console sạch.
   E · ?qc: mã Worker thật + hội viên bịa của bảng QC (Bảo Ngân, Thục Nghi).
   Chạy: node test/ui_win.js [A|B|C|D|E] */
'use strict';
const { chromium } = require('playwright');
const { startServer } = require('./ui_harness');
const { world, win, G, vn } = require('./win_world');
const EXE = require('./pw_exe');
const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const sleep = ms => new Promise(r => setTimeout(r, ms)), sp = s => String(s).replace(/\u00a0/g, ' ');
const ONLY = (process.argv[2] || '').toUpperCase();
let pass = 0, fail = 0;
function ok(label, cond, extra) {
  if (cond) { pass++; console.log('  PASS  ' + label); }
  else { fail++; console.log('  FAIL  ' + label + (extra !== undefined ? '  ' + JSON.stringify(extra).slice(0, 900) : '')); }
}
async function until(fn, ms) { const t0 = Date.now(); while (Date.now() - t0 < (ms || 5000)) { try { if (await fn()) return true; } catch (e) { /* trang đang chuyển */ } await sleep(50); } return false; }

async function open(br, srv, be, o) {
  o = o || {};
  const mob = !o.desk, ctx = await br.newContext(Object.assign({ viewport: o.size || (mob ? { width: 393, height: 852 } : { width: 1440, height: 900 }), deviceScaleFactor: 1, isMobile: mob, hasTouch: mob }, o.rm ? { reducedMotion: 'reduce' } : {}));
  const page = await ctx.newPage(), t = { page, ctx, be, errs: [], desk: !!o.desk };
  page.on('pageerror', e => t.errs.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED|Failed to load resource/.test(m.text())) t.errs.push('console: ' + m.text()); });
  await be.attach(page);
  await page.goto(srv.url + '?tk3d=0' + (o.live ? '&live' : ''));
  return t;
}
const waitView = (t, v) => t.page.waitForFunction(x => window.__lt && window.__lt.S.view === x && !document.querySelector('.page.leave-fwd,.page.leave-back'), v, { timeout: 10000 });
async function login(t) {
  const p = t.page; await waitView(t, 'find'); await p.fill('#q', 'duc nam'); await p.waitForSelector('.rrow'); await p.locator('.rrow').first().click();
  await waitView(t, 'verify'); await p.focus('#pin'); await p.keyboard.type('0001'); await p.locator(t.desk ? '#vgo' : '#vgoM').click();
}
const isOn = t => t.page.evaluate(() => { const w = document.querySelector('#nw'); return !w.hidden && w.classList.contains('on') && window.__lt.win.on; });
const opened = (t, ms) => until(() => isOn(t), ms || 5000);
async function never(t, ms) { const t0 = Date.now(); while (Date.now() - t0 < (ms || 2200)) { if (await isOn(t)) return false; await sleep(80); } return true; }
/* chữ trên cửa sổ, dấu cách không ngắt đổi về dấu cách thường */
const read = t => t.page.evaluate(() => { const q = s => { const e = document.querySelector('#nw ' + s); return e ? e.textContent.replace(/\u00a0/g, ' ') : null; }, w = document.querySelector('#nw');
  return { h: q('.nw-hd'), n: q('.nw-num b'), tag: q('.nw-num span'), top: q('.nw-top'), s: q('.nw-say'), q: q('#nwQ'), cta: q('.nw-cta span'), mk: w.classList.contains('mark') ? q('.nw-mk') : '', plus: w.classList.contains('plus') ? q('.nw-plus') : '',
    sel: Array.from(document.querySelectorAll('#nw .nw-seg [aria-pressed=true]')).map(b => +b.dataset.k).join(), dark: w.classList.contains('dark'), band: w.classList.contains('band'), mood: window.__lt.win.m && window.__lt.win.m.mood }; });
/* mở ngay trên trang đang có, không qua mạng */
const show = (t, d, kst) => t.page.evaluate(([d, exp, ses]) => { const L = window.__lt; L.S.st.me.left = d.me || d.left; if (exp) L.S.st.me.exp = exp; const m = L.win.show(d); return m ? { lv: m.lv, pick: m.pick } : null; }, [Object.assign({}, d, { still: true }), kst]);
const expOf = g => new Date(Date.parse('2026-10-19T00:00:00Z') + (g.rest - 1) * 864e5).toISOString().slice(0, 10);

async function partA(br, srv) {
  console.log('\n== A · câu chữ (nguyên văn) ==');
  /* tên lớp nw-* chỉ sống trong khối của cửa sổ (bản đầu dùng pw, trùng dòng giờ của thẻ mời tập cùng → giờ biến mất khỏi thẻ) */
  const fs = require('fs'), path = require('path'), rd = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), js = rd('app.js'), c0 = rd('app.css');
  const j0 = js.indexOf('CỬA SỔ NHỊP TẬP (chủ studio'), j1 = js.indexOf('= TOAST ='), k0 = c0.indexOf('cửa sổ nhịp tập ("mực dâng"'), k1 = c0.indexOf('/* ---------- ', k0 + 10);
  const rest = js.slice(0, j0) + js.slice(j1) + c0.slice(0, k0) + c0.slice(k1) + ['qc.js', 'qc.css', 'qc-ke.js', 'ke.js', 'ke.css', 'b0b.js', 'tk3d.js'].map(rd).join(''), used = (rest.match(/(?:class="[^"]*|classList[^)]*|\.)\bnw(?:-[a-z]+)?\b/g) || []).filter(x => x !== '.nw' || !/#nw/.test(x));
  ok('Tên lớp nw / nw-* không dùng ở đâu ngoài khối của cửa sổ', j0 > 0 && j1 > j0 && k0 > 0 && k1 > k0 && !used.length && (js.match(/nw-/g) || []).length > 20, [j0, j1, k0, k1, used.slice(0, 5)]);
  const be = world(null), t = await open(br, srv, be); await login(t); await waitView(t, 'book'); await sleep(500);
  const T = [
    /* mức, tình huống, tiêu đề, câu dưới, dòng hỏi, vạch, chân màn đen */
    [0, 'first', 'Dạo này bạn tập hơi thưa.', '4 tuần qua bạn tập được 10 buổi, thêm chút nữa là kịp.', 3, '', false],
    [1, 'first', 'Cứ đà này, bạn không kịp tập hết gói.', '4 tuần qua bạn mới tập được 5 buổi. Tính ra mỗi tuần bạn hụt mất 1 buổi.', 3, '', false],
    [2, 'first', 'Cứ đà này, bạn sẽ mất quá nửa.', '4 tuần qua bạn mới tập được 4 buổi. Tính ra mỗi tuần bạn hụt mất gần 2 buổi.', 3, '', true],
    [3, 'first', 'Bạn không kịp tập hết gói nữa rồi.', '4 tuần qua bạn mới tập được 6 buổi. Nhưng nếu tập dày lên từ tuần này, bạn vẫn giữ lại được 13 buổi.', 4, '', true],
    [0, 'worse', 'Lại thêm 2 buổi không kịp tập.', 'Từ hôm 06.10 đến giờ bạn mới tập được 1 buổi.', 3, 'lần trước 2', false],
    [1, 'worse', 'Lại thêm 3 buổi không kịp tập.', 'Từ hôm 06.10 đến giờ bạn mới tập được 1 buổi.', 3, 'lần trước 7', true],
    [2, 'worse', 'Càng để lâu, càng mất nhiều.', 'Từ hôm 06.10 đến giờ bạn mới tập được 1 buổi, lại thêm 5 buổi không kịp tập.', 3, 'lần trước 14', true],
    [3, 'worse', 'Càng để lâu, càng mất nhiều.', 'Từ hôm 06.10 đến giờ bạn mới tập được 1 buổi, lại thêm 4 buổi không kịp tập.', 4, 'lần trước 14', true],
    [0, 'same', 'Vẫn y như lần trước.', 'Từ hôm 06.10 đến giờ bạn tập được 2 buổi, chỉ vừa đủ để không mất thêm.', 3, 'lần trước 4', false],
    [1, 'same', 'Vẫn y như lần trước.', 'Từ hôm 06.10 đến giờ bạn tập được 2 buổi, chỉ vừa đủ để không mất thêm.', 3, 'lần trước 10', false],
    [2, 'same', 'Vẫn y như lần trước.', 'Từ hôm 06.10 đến giờ bạn tập được 2 buổi, chỉ vừa đủ để không mất thêm.', 3, 'lần trước 19', true],
    [3, 'same', 'Vẫn y như lần trước.', 'Từ hôm 06.10 đến giờ bạn tập được 2 buổi, chỉ vừa đủ để không mất thêm.', 4, 'lần trước 18', true],
    [0, 'better', 'Bạn vừa giữ lại được 3 buổi.', 'Từ hôm 06.10 đến giờ bạn đã tập được 5 buổi. Cứ chăm thế này là không mất buổi nào nữa.', 3, 'lần trước 7', false],
    [1, 'better', 'Bạn vừa giữ lại được 4 buổi.', 'Từ hôm 06.10 đến giờ bạn đã tập được 5 buổi. Cứ chăm thế này là không mất buổi nào nữa.', 3, 'lần trước 14', false],
    [2, 'better', 'Bạn vừa giữ lại được 6 buổi.', 'Từ hôm 06.10 đến giờ bạn đã tập được 4 buổi. Thêm chút nữa là kịp.', 3, 'lần trước 25', false],
    [3, 'better', 'Bạn vừa giữ lại được 5 buổi.', 'Từ hôm 06.10 đến giờ bạn đã tập được 5 buổi. Cứ chăm thế này thì còn giữ được thêm.', 4, 'lần trước 23', true]
  ];
  const lvN = ['Hơi chậm', 'Chậm', 'Quá chậm', 'Không kịp nữa'];
  for (const [lv, kind, h, s, pick, mk, dark] of T) {
    const g = G[lv], d = win(g, kind), m = await show(t, d, expOf(g)), r = await read(t), ed = expOf(g).slice(8) + '.' + expOf(g).slice(5, 7);
    const want = { h, s, n: String(d.over), tag: 'buổi dư khi hết hạn ' + ed, top: 'Còn ' + g.left + ' buổi', q: lv === 3 ? 'Để mất ít nhất, mỗi tuần cần tập' : 'Để không mất buổi nào, mỗi tuần cần tập', cta: 'Đặt lịch ' + pick + ' buổi', mk, dark, sel: String(pick) };
    const bad = Object.keys(want).filter(k => r[k] !== want[k]).map(k => [k, r[k], want[k]]);
    ok(lvN[lv] + ' · ' + kind + ' → "' + h + '"', m && m.lv === lv && m.pick === pick && !bad.length && (kind !== 'worse' || r.plus === '+' + g.d) && r.band === (kind === 'better'), [m, bad, r.plus]);
  }
  const one = async (label, g, kind, more, want) => { const d = win(g, kind, more), m = await show(t, d, expOf(g)), r = m && await read(t); const bad = m ? Object.keys(want).filter(k => r[k] !== want[k]).map(k => [k, r[k], want[k]]) : ['không mở']; ok(label, !bad.length, bad); };
  await one('Hết dư → "Giờ thì kịp rồi." · số 0 · không có hàng chọn', G[1], 'ok', { left: 22, rest: 66 }, { h: 'Giờ thì kịp rồi.', s: 'Từ hôm 06.10 đến giờ bạn đã tập được 6 buổi. Cứ giữ mỗi tuần 3 buổi là được.', n: '0', q: null, cta: 'Đặt lịch 3 buổi', dark: false, mood: 'done' });
  await one('4 tuần không tập buổi nào → "Lâu rồi chưa thấy bạn đi tập."', { left: 20, rest: 70, n: 0 }, 'first', {}, { h: 'Lâu rồi chưa thấy bạn đi tập.', s: '4 tuần qua bạn chưa tập buổi nào. Tính ra mỗi tuần bạn hụt mất 2 buổi.', n: '20', dark: true });
  await one('Không tập buổi nào, tập tối đa cũng không kịp', { left: 30, rest: 35, n: 0 }, 'first', {}, { h: 'Lâu rồi chưa thấy bạn đi tập.', s: '4 tuần qua bạn chưa tập buổi nào. Nhưng nếu tập dày lên từ tuần này, bạn vẫn giữ lại được 20 buổi.' });
  await one('Gói mới 2 tuần, chưa tập', { left: 24, rest: 94, n: 0, wk: 2 }, 'first', {}, { h: 'Cứ đà này, bạn sẽ mất gần hết.', s: '2 tuần qua bạn chưa tập buổi nào. Tính ra mỗi tuần bạn hụt mất gần 2 buổi.' });
  await one('Dư gần hết gói → "gần hết"', { left: 30, rest: 90, n: 1, over: 27 }, 'first', {}, { h: 'Cứ đà này, bạn sẽ mất gần hết.', s: '4 tuần qua bạn mới tập được 1 buổi. Tính ra mỗi tuần bạn hụt mất 2 buổi.' });
  await one('Hụt dưới 1 buổi mỗi tuần → tính theo mấy tuần', { left: 10, rest: 60, n: 3, over: 3 }, 'first', {}, { h: 'Cứ đà này, bạn không kịp tập hết gói.', s: '4 tuần qua bạn mới tập được 3 buổi. Tính ra cứ 3 tuần bạn hụt mất 1 buổi.' });
  await one('Hụt lẻ → "hơn"', { left: 24, rest: 56, n: 6, over: 11 }, 'first', {}, { s: '4 tuần qua bạn mới tập được 6 buổi. Tính ra mỗi tuần bạn hụt mất hơn 1 buổi.' });
  await one('Dư nhẹ nhưng tập tối đa vẫn dư 1 → không hứa "là kịp"', { left: 37, rest: 63, n: 13, over: 8 }, 'first', {}, { h: 'Dạo này bạn tập hơi thưa.', s: '4 tuần qua bạn tập được 13 buổi. Nếu tập dày lên từ tuần này, bạn vẫn giữ lại được 7 buổi.', q: 'Để mất ít nhất, mỗi tuần cần tập', sel: '4' });
  await one('Tệ hơn mà không tập buổi nào', G[1], 'worse', { did: 0 }, { h: 'Lại thêm 3 buổi không kịp tập.', s: 'Từ hôm 06.10 đến giờ bạn chưa tập buổi nào.' });
  await one('Tệ hơn ở mức nặng mà không tập buổi nào', G[2], 'worse', { did: 0 }, { s: 'Từ hôm 06.10 đến giờ bạn chưa tập buổi nào, lại thêm 5 buổi không kịp tập.' });
  await one('Tiến bộ, còn dư đúng 1 buổi', { left: 26, rest: 63, n: 11, over: 1, d: 2 }, 'better', { prev: 4, did: 4 }, { h: 'Bạn vừa giữ lại được 3 buổi.', n: '1', s: 'Từ hôm 06.10 đến giờ bạn đã tập được 4 buổi. Thêm chút nữa là kịp.' });
  await one('Giữa tuần, tuần này đã tập 3 buổi: "Còn 23 buổi" như mọi chỗ khác trên trang, số dư và số chọn sẵn vẫn tính từ đầu tuần', { left: 26, rest: 63, n: 10 }, 'first', { me: 23 }, { top: 'Còn 23 buổi', n: '4', sel: '3', h: 'Dạo này bạn tập hơi thưa.' });
  await one('Giữa tuần, gói gần hết: số dư không bao giờ vượt số buổi còn', { left: 8, rest: 20, n: 0, over: 8 }, 'first', { me: 6 }, { top: 'Còn 6 buổi', n: '6' });
  /* chạm thử */
  const tap = async k => { await t.page.locator('#nw .nw-seg button[data-k="' + k + '"]').click(); await sleep(750); return read(t); };
  await show(t, win(G[1], 'first'), expOf(G[1]));
  let r = await tap(2);
  ok('Chậm · chạm 2 buổi', r.h === 'Thế này vẫn không kịp.' && r.s === 'Mỗi tuần tập 2 buổi thì vẫn dư 3 buổi.' && r.n === '3' && r.q === 'Nếu mỗi tuần tập' && r.cta === 'Đặt lịch 2 buổi' && r.mk === 'hiện tại 10' && r.sel === '2', r);
  r = await tap(4);
  ok('Chậm · chạm 4 buổi', r.h === 'Thế này là kịp.' && r.s === 'Mỗi tuần tập 4 buổi thì tập hết gói trước hạn 3 tuần.' && r.n === '0' && r.cta === 'Đặt lịch 4 buổi', r);
  r = await tap(3);
  ok('Chậm · chạm 3 buổi', r.h === 'Thế này là kịp.' && r.s === 'Mỗi tuần tập 3 buổi là không mất buổi nào.' && r.n === '0', r);
  r = await tap(3);
  ok('Chạm lại nhịp đang thử → trở về màn đầu', r.h === 'Cứ đà này, bạn không kịp tập hết gói.' && r.n === '10' && r.q === 'Để không mất buổi nào, mỗi tuần cần tập' && r.mk === '' && r.sel === '3', r);
  await show(t, win(G[3], 'first'), expOf(G[3])); r = await tap(4);
  ok('Không kịp nữa · chạm 4 buổi', r.h === 'Thế này là mất ít nhất.' && r.s === 'Mỗi tuần tập 4 buổi thì chỉ còn dư 5 buổi.' && r.n === '5', r);
  await show(t, win(G[0], 'first'), expOf(G[0])); r = await tap(2);
  ok('Hơi chậm · chạm 2 buổi (ít hơn nhịp đang tập)', r.h === 'Thế này càng không kịp.' && r.s === 'Mỗi tuần tập 2 buổi thì dư tới 8 buổi.' && r.n === '8', r);
  await show(t, win(G[1], 'better'), expOf(G[1])); await tap(2); r = await tap(2);
  ok('Tiến bộ · thử rồi trở về: vạch "lần trước" và dải xanh hiện lại', r.mk === 'lần trước 14' && r.band && r.n === '10', r);
  await show(t, win(G[2], 'worse'), expOf(G[2])); await tap(3); r = await tap(3);
  ok('Tệ hơn · thử rồi trở về: "+5" và vạch hiện lại', r.mk === 'lần trước 14' && r.plus === '+5' && r.dark, r);
  /* dữ liệu lạ → không mở, không lỗi */
  const junk = await t.page.evaluate(() => [{}, { kind: 'x', left: 1, rest: 1, over: 0, wk: 4, n: 1 }, { kind: 'first', left: 'a', rest: 9, over: 3, wk: 4, n: 1 }, { kind: 'worse', left: 9, rest: 60, over: 3, wk: 4, n: 1 }, { kind: 'better', left: 9, rest: 60, over: 3, wk: 4, n: 1, prev: 5, did: 2, since: '<b>' }, { kind: 'ok', left: 60, rest: 30, over: 0, wk: 4, n: 1, prev: 5, did: 2, since: '2026-10-06' }].map(d => window.__lt.win.show(d)));
  ok('Dữ liệu thiếu / sai → không mở, không lỗi', junk.every(x => x === null) && !(await isOn(t)), junk);
  ok('A · console sạch', !t.errs.length, t.errs); await t.ctx.close();
}

/* chạy trong trang: đo mọi khối chữ + hình của cửa sổ, trả danh sách lỗi hình */
function measure() {
  const w = document.querySelector('#nw'), q = s => w.querySelector(s), out = [], W = window.__lt.win, m = W.m, vb = q('.nw-ves').getBoundingClientRect();
  const R = e => { const r = document.createRange(); r.selectNodeContents(e); const a = Array.from(r.getClientRects()).filter(x => x.width > 1); return a.length ? { l: Math.min(...a.map(x => x.left)), t: Math.min(...a.map(x => x.top)), r: Math.max(...a.map(x => x.right)), b: Math.max(...a.map(x => x.bottom)) } : null; };
  const B = e => { const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; };
  const n = q('.nw-la .nw-num b'), fs = parseFloat(getComputedStyle(n).fontSize), nb = B(n), y = parseFloat(q('.nw-bob').style.transform.match(/translateY\(([\d.]+)px/)[1]) + vb.top;
  /* phần nhìn thấy của chữ số: từ đỉnh tới chân số, không tính khoảng trống của dòng */
  const boxes = { top: R(q('.nw-la .nw-top')), hd: R(q('.nw-la .nw-hd')), so: { l: nb.l, r: nb.r, t: nb.b - fs * .8, b: nb.b - fs * .04 }, tag: R(q('.nw-la .nw-num span')), x: B(q('.nw-x svg')), bob: B(q('.nw-bob')) };
  if (w.classList.contains('mark')) boxes.mk = R(q('.nw-mk'));
  if (w.classList.contains('plus')) boxes.plus = R(q('.nw-plus'));
  const ks = Object.keys(boxes).filter(k => boxes[k]);
  ks.forEach((a, i) => ks.slice(i + 1).forEach(b => { const p = boxes[a], c = boxes[b], ox = Math.min(p.r, c.r) - Math.max(p.l, c.l), oy = Math.min(p.b, c.b) - Math.max(p.t, c.t); if (ox > 1.5 && oy > 2.5) out.push(a + ' đè ' + b + ' ' + ox.toFixed(0) + '×' + oy.toFixed(0)); }));
  ks.forEach(k => { const p = boxes[k]; if (p.l < vb.left - 3 || p.r > vb.right + 1 || p.t < vb.top - 1 || p.b > vb.bottom + 1.5) out.push(k + ' tràn khung'); });
  if (Math.abs(boxes.bob.b - y - 1) > 2) out.push('B0B không đứng trên mặt mực');
  const inkTop = parseFloat(q('.nw-lb').style.clipPath.match(/inset\(([\d.]+)px/)[1]) + vb.top; if (Math.abs(inkTop - y) > .6) out.push('mặt mực lệch B0B');
  if (inkTop < boxes.hd.b + 6) out.push('mực chạm tiêu đề');
  { const tb = B(q('.nw-la .nw-num span')); if (inkTop < vb.bottom - 1 && inkTop > tb.t + 1 && inkTop < tb.b - 2) out.push('mực cắt ngang dòng chữ dưới số lớn'); }
  if (boxes.mk) { const on = q('.nw-mk').classList.contains('neg'), mid = (boxes.mk.t + boxes.mk.b) / 2; if (on !== mid > inkTop) out.push('chữ vạch sai màu'); if (boxes.mk.t < inkTop - 1 && boxes.mk.b > inkTop + 1) out.push('chữ vạch vắt qua mặt mực'); }
  const goal = W.pv ? m.at(W.k) : m.over; if (+n.textContent !== goal) out.push('số ' + n.textContent + ' ≠ ' + goal);
  /* phần dưới: không tràn ngang, nút chạm đủ lớn, nằm trọn trong màn */
  const pan = q('.nw-pan'), c = B(q('.nw-cta')); if (pan.scrollWidth > pan.clientWidth + 1) out.push('chân màn tràn ngang');
  if (pan.scrollHeight > pan.clientHeight + 1) out.push('chân màn phải cuộn');
  if (c.b > innerHeight || c.r > innerWidth || c.b - c.t < 44) out.push('nút chính ngoài màn');
  w.querySelectorAll('.nw-seg button').forEach(b => { const r = R(b), o = B(b); if (r.l < o.l + 2 || r.r > o.r - 2 || o.b - o.t < 44) out.push('nút chọn chật'); });
  if (R(q('.nw-cta span')).r - R(q('.nw-cta span')).l > c.r - c.l - 60) out.push('nhãn nút chính chật');
  /* câu trả lời + dòng hỏi: đúng phông chữ thường, đủ rộng, nằm trong chân màn, không đè nhau (27/12: lớp "sw" trùng tên ô chú giải làm câu trả lời vỡ khi chạm thử) */
  const say = q('.nw-say'), sb = B(say), sr = R(say), pb = B(pan), qr = q('#nwQ') && R(q('#nwQ')), sc = getComputedStyle(say), cc = getComputedStyle(q('.nw-cta')), face = f => f.split(',')[0];
  if (face(sc.fontFamily) !== face(cc.fontFamily) || sc.textTransform !== 'none' || parseFloat(sc.fontSize) < 14) out.push('câu trả lời sai kiểu chữ');
  if (sb.r - sb.l < (c.r - c.l) * .9 || sr.l < pb.l + 10 || sr.r > pb.r - 10 || sr.t < pb.t || sr.b > c.t) out.push('câu trả lời sai chỗ');
  if (sr.b - sr.t > parseFloat(sc.lineHeight) * 4 + 2) out.push('câu trả lời quá 4 dòng');
  if (qr && qr.t < sr.b - 2) out.push('câu trả lời đè dòng hỏi');
  if (+sc.opacity < .99) out.push('câu trả lời mờ');
  const fr = B(w); if (fr.l < 0 || fr.t < 0 || fr.r > innerWidth || fr.b > innerHeight) out.push('cửa sổ ngoài màn');
  return out;
}
async function partB(br, srv) {
  console.log('\n== B · hình trên mọi cỡ màn ==');
  const SIZES = [['393 × 852', 393, 852], ['360 × 640', 360, 640], ['320 × 568', 320, 568], ['430 × 932', 430, 932], ['820 × 1180', 820, 1180], ['844 × 390 (ngang)', 844, 390], ['1440 × 900', 1440, 900, 1], ['1280 × 720', 1280, 720, 1], ['960 × 600', 960, 600, 1]];
  /* khách: 4 mẫu + các ca biên của dữ liệu thật (số nhỏ, số lớn, 3 chữ số không có) */
  const GS = G.concat([{ left: 6, rest: 25, n: 5, over: 2, d: 1 }, { left: 70, rest: 160, n: 9, over: 32, d: 20 }, { left: 41, rest: 120, n: 2, over: 33, d: 4 }, { left: 65, rest: 84, n: 10, over: 20, d: 12 }, { left: 12, rest: 40, n: 3, over: 8, d: 7 }, { left: 44, rest: 140, n: 7, over: 11, d: 1 }, { left: 20, rest: 70, n: 0, d: 1 }, { left: 53, rest: 130, n: 11, over: 2, d: 1 }]);
  const KS = ['first', 'worse', 'same', 'better', 'ok'];
  for (const [name, w, h, desk] of SIZES) {
    const be = world(null), t = await open(br, srv, be, { desk: !!desk, size: { width: w, height: h }, rm: true }); await login(t); await waitView(t, 'book'); await sleep(300);
    const res = await t.page.evaluate(([src, GS, KS, w]) => {
      const measure = eval('(' + src + ')'), bad = {}; let n = 0, opened = 0; const L = window.__lt, add = (k, v) => v.forEach(x => { const key = x.replace(/\d+×\d+/, ''); (bad[key] = bad[key] || []).push(k + ' ' + x); });
      GS.forEach((g, gi) => KS.forEach(kind => {
        const over = kind === 'ok' ? 0 : g.over !== undefined ? g.over : Math.round(g.left - g.n * g.rest / 28), d = { kind, over, left: g.left, rest: g.rest, wk: 4, n: g.n, still: true, since: '2026-10-06', did: Math.max(1, g.n), prev: kind === 'worse' ? Math.max(0, over - g.d) : kind === 'same' ? over : Math.min(g.left, over + g.d + 1) };
        if (kind === 'first') { delete d.since; delete d.prev; }
        L.S.st.me.left = g.left; L.S.st.me.exp = new Date(Date.UTC(2026, 9, 19) + (g.rest - 1) * 864e5).toISOString().slice(0, 10);
        const m = L.win.show(d); if (!m) return; opened++;
        document.querySelector('#nw').getAnimations({ subtree: true }).forEach(a => a.finish());
        add(gi + kind, measure()); n++;
        [2, 3, 4].forEach(k => { const b = document.querySelector('#nw .nw-seg button[data-k="' + k + '"]'); if (!b) return; b.click(); document.querySelector('#nw').getAnimations({ subtree: true }).forEach(a => a.finish()); add(gi + kind + ' thử ' + k, measure()); n++; });
      }));
      return { n, opened, bad };
    }, [measure.toString(), GS, KS]);
    ok(name + ': ' + res.opened + ' cửa sổ, ' + res.n + ' trạng thái, không khối nào đè nhau / tràn / sai chỗ', res.opened >= 50 && !Object.keys(res.bad).length, Object.fromEntries(Object.entries(res.bad).map(([k, v]) => [k, v.length + ': ' + v.slice(0, 5).join(' | ')])));
    if (name === '393 × 852') { const c = await t.page.evaluate('document.querySelector("#nwS").classList.add("sw");(' + measure.toString() + ')()'); ok('phép đo bắt được câu trả lời bị vỡ (thử gắn lớp "sw")', c.some(x => /câu trả lời/.test(x)), c); }
    /* tên lớp không được trùng hai chiều (27/12: bản đầu dùng .pw, trùng dòng giờ của thẻ mời tập cùng): kiểu của cửa sổ chỉ chạm phần tử trong
       cửa sổ · phần tử trong cửa sổ chỉ nhận kiểu của chính nó + kiểu chung (thẻ, .ic, .sr, focus) */
    const css = await t.page.evaluate(() => {
      const L = window.__lt, W = document.querySelector('#nw'), out = [];
      L.win.show({ kind: 'worse', over: 19, left: 31, rest: 81, wk: 4, n: 4, prev: 14, since: '2026-10-06', did: 1, still: true }); document.querySelector('#nw [data-k="2"]').click();
      ['on', 'off', 'far', 'dark', 'mark', 'eq', 'band', 'plus'].forEach(c => W.classList.add(c)); document.querySelectorAll('#nw .nw-mk,#nw .nw-prev').forEach(e => e.classList.add('neg'));
      const ins = Array.from(W.querySelectorAll('*')).concat(W), walk = rs => Array.from(rs).forEach(r => {
        if (r.cssRules && !r.selectorText) { walk(r.cssRules); return; } if (!r.selectorText) return;
        r.selectorText.split(',').forEach(q => { const base = q.replace(/::[\w-]+/g, '').trim(); if (!base) return; const mine = /\.nw\b|\.nw-/.test(q);
          try { if (mine) { if (Array.from(document.querySelectorAll(base)).some(e => !W.contains(e))) out.push('ra ngoài: ' + q); }
            else if (/\./.test(base) && ins.some(e => !e.closest('.nw-bob *') && e.matches(base)) && !/^(\.ic|\.sr)$/.test(base)) out.push('lọt vào: ' + q); } catch (e) { /* bộ chọn lạ */ } }); });
      Array.from(document.styleSheets).forEach(x => { try { walk(x.cssRules); } catch (e) { /* tệp ngoài */ } });
      const other = Array.from(document.querySelectorAll('[class*="nw"]')).filter(e => !W.contains(e)).length; return { out, other };
    });
    ok(name + ' · tên lớp của cửa sổ không trùng với chỗ nào khác trên trang', !css.out.length && !css.other, css);
    ok(name + ' · console sạch', !t.errs.length, t.errs.slice(0, 3)); await t.ctx.close();
  }
}

/** đặt sẵn n buổi bằng chính API giả rồi mở trang với mã nhớ máy còn trên máy */
async function withTicket(br, srv, w, n, o) {
  const be = world(w, o), t = await open(br, srv, be, o); await login(t); await opened(t); await t.page.keyboard.press('Escape');
  const dev = await t.page.evaluate(() => localStorage.getItem('lt_dev')), tok = await t.page.evaluate(() => localStorage.getItem('lt_tok'));
  const r = be.env.ltDoPost_({ action: 'lt_book', tok, dev, rid: 'ridTICKETwin' + n + 'abcdef', week: '2026-W43', picks: [['2026-10-20', 19], ['2026-10-22', 19], ['2026-10-23', 19], ['2026-10-24', 10]].slice(0, n).map(x => ({ date: x[0], h: x[1] })) });
  if (!r.ok) throw new Error('đặt sẵn: ' + JSON.stringify(r).slice(0, 200));
  be.w = Object.assign({}, w); await t.page.reload(); return t;
}
async function partC(br, srv) {
  console.log('\n== C · lúc nào mở ==');
  const W = win(G[1], 'first');
  let be = world(W), t = await open(br, srv, be), r;
  ok('Màn tìm tên (chưa đăng nhập) → không hỏi, không mở', (await waitView(t, 'find'), await never(t, 900)) && be.acts.indexOf('lt_pace') < 0, be.acts);
  await login(t);
  ok('Đăng nhập xong → mở', await opened(t)); await sleep(300);
  ok('Báo máy chủ "đã xem" đúng một lần', be.seen === 1, be.seen);
  ok('Trang sau bị khoá (inert), có màn che', await t.page.evaluate(() => document.querySelector('#app').inert && document.querySelector('#scrim').classList.contains('on')));
  await t.page.keyboard.press('Escape'); await sleep(700);
  ok('Đóng → gỡ sạch: ẩn, hết màn che, trang dùng lại được', await t.page.evaluate(() => { const w = document.querySelector('#nw'), s = document.querySelector('#scrim'); return w.hidden && !w.innerHTML && s.hidden && !document.querySelector('#app').inert && !window.__lt.win.on; }));
  ok('Đóng rồi không tự mở lại', await never(t, 1500));
  await t.page.reload();
  ok('Tải lại trang cùng ngày → mở, đứng yên ở kết quả ngay', await opened(t) && (r = await read(t)).n === '10' && r.tag === 'buổi dư khi hết hạn 23.12', r);
  await t.page.keyboard.press('Escape'); await sleep(600);
  /* quay lại tab */
  const away = async ms => { await t.page.evaluate(ms => { const D = Date.now; Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); window.__now = D; const o = window.__off = (window.__off || 0) + ms; Date.now = () => D() + ms; Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }, ms); };
  let n0 = be.acts.filter(a => a === 'lt_pace').length;
  await away(5 * 60e3);
  ok('Rời tab 5 phút rồi quay lại → không mở lại', await never(t, 1500) && be.acts.filter(a => a === 'lt_pace').length === n0);
  await away(31 * 60e3);
  ok('Rời tab 31 phút rồi quay lại → mở', await opened(t)); await t.page.keyboard.press('Escape'); await sleep(600);
  /* đã chọn ô */
  await t.page.locator('#wkb .c.free:not([aria-disabled]) >> visible=true').first().click(); await sleep(300);
  await away(31 * 60e3);
  ok('Đang chọn dở ô lịch → không chen vào, lựa chọn còn nguyên', await never(t, 1800) && (await t.page.evaluate(() => window.__lt.S.picks.length)) === 1);
  ok('C1 · console sạch', !t.errs.length, t.errs); await t.ctx.close();

  for (const [label, w, setup] of [['Máy chủ nói không mở (khách đúng nhịp)', null], ['Máy chủ cũ / Apps Script (lệnh lạ)', 'cu'], ['Mất mạng riêng lệnh này', W, b => { b.paceFail = true; }], ['Trả lời muộn 7 giây', W, b => { b.paceDelay = 7000; }]]) {
    be = world(w); if (setup) setup(be); t = await open(br, srv, be); await login(t); await waitView(t, 'book');
    const quiet = await never(t, label.indexOf('muộn') > 0 ? 8500 : 1800), alive = await t.page.evaluate(() => window.__lt.S.view === 'book' && !document.querySelector('#app').inert);
    ok(label + ' → không có cửa sổ, đặt lịch bình thường', quiet && alive && !t.errs.length, [quiet, alive, t.errs]); await t.ctx.close();
  }
  /* phiếu */
  t = await withTicket(br, srv, Object.assign({}, W, { still: false }), 2);
  ok('Đã đặt 2 / cần 3 → vẫn mở trên phiếu, nút "Thêm 1 buổi"', await opened(t) && (r = await read(t)).cta === 'Thêm 1 buổi' && await t.page.evaluate(() => window.__lt.S.view) === 'ticket', r);
  await t.page.locator('#nw .nw-seg button[data-k="4"]').click(); r = await read(t);
  ok('… chạm 4 buổi → "Thêm 2 buổi" · chạm 2 buổi → "Xem lịch tuần này"', r.cta === 'Thêm 2 buổi' && (await t.page.locator('#nw .nw-seg button[data-k="2"]').click(), (r = await read(t)).cta) === 'Xem lịch tuần này', r);
  await t.page.locator('#nw .nw-seg button[data-k="2"]').click(); await sleep(700); await t.page.locator('#nw .nw-cta').click(); await waitView(t, 'book'); await sleep(700);
  ok('… bấm "Thêm 1 buổi" → màn Thêm buổi, cửa sổ đã gỡ', await t.page.evaluate(() => window.__lt.S.addMode && document.querySelector('#nw').hidden && !document.querySelector('#app').inert && document.querySelector('#scrim').hidden));
  ok('C phiếu · console sạch', !t.errs.length, t.errs); await t.ctx.close();
  t = await withTicket(br, srv, W, 3); await waitView(t, 'ticket');
  ok('Đã đặt đủ 3 / cần 3 → không mở', await never(t, 2000));
  t.be.w = win(G[1], 'better'); await t.page.reload();
  ok('Đã đặt đủ nhưng vừa tiến bộ → mở một lần để báo tin vui, nút "Xem lịch tuần này"', await opened(t) && (r = await read(t)).cta === 'Xem lịch tuần này' && r.h === 'Bạn vừa giữ lại được 4 buổi.', r);
  await t.page.locator('#nw .nw-cta').click(); await sleep(700);
  ok('… bấm nút → về phiếu', await t.page.evaluate(() => window.__lt.S.view === 'ticket' && document.querySelector('#nw').hidden));
  await t.page.reload(); await waitView(t, 'ticket');
  ok('… mở lại cùng ngày → không hiện nữa', await never(t, 2000)); await t.ctx.close();
  /* trước 06:00 Chủ Nhật */
  be = world(W, { at: vn('2026-10-18', '05:59') }); t = await open(br, srv, be); await sleep(900);
  ok('05:59 Chủ Nhật, màn chờ mở đặt → không mở', await t.page.evaluate(() => window.__lt.S.view) === 'closed' && await never(t, 800)); await t.ctx.close();
}

/* tương phản (WCAG) của màu trung bình một vùng màn hình với Giấy #FAFAFA và Mực #0A0A0A */
async function contrast(p, clip) {
  const img = (await p.screenshot({ clip, type: 'png' })).toString('base64');
  return p.evaluate(async b64 => {
    const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode();
    const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d'); x.drawImage(im, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height).data, s = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) for (let j = 0; j < 3; j++) s[j] += d[i + j];
    const lum = v => { const f = v.map(q => { q /= 255; return q <= .04045 ? q / 12.92 : Math.pow((q + .055) / 1.055, 2.4); }); return .2126 * f[0] + .7152 * f[1] + .0722 * f[2]; };
    const rgb = s.map(v => v / (d.length / 4)), L = lum(rgb), r = (a, b) => +((Math.max(a, b) + .05) / (Math.min(a, b) + .05)).toFixed(2);
    return { rgb: rgb.map(Math.round).join(), giay: r(L, lum([250, 250, 250])), muc: r(L, lum([10, 10, 10])) };
  }, img);
}
async function partD(br, srv) {
  console.log('\n== D · thao tác ==');
  const W = win(G[1], 'first');
  for (const desk of [false, true]) {
    const nm = desk ? 'desktop' : 'mobile', be = world(W), t = await open(br, srv, be, { desk, live: true }), p = t.page; let r;
    await login(t); await opened(t);
    /* diễn: số chạy từ 0 lên, ngày chạy tới hạn */
    const seq = []; const t0 = Date.now(); while (Date.now() - t0 < 3600) { const x = await read(t); if (!seq.length || seq[seq.length - 1][0] !== +x.n || seq[seq.length - 1][1] !== x.tag) seq.push([+x.n, x.tag]); await sleep(40); }
    const up = seq.every((x, i) => !i || x[0] >= seq[i - 1][0]);
    ok(nm + ': lần đầu, số đếm từ 0 lên 10 không lùi, ngày chạy tới hạn', up && seq[0][0] === 0 && seq[0][1] === 'buổi dư đến 18.10' && seq[seq.length - 1][0] === 10 && seq[seq.length - 1][1] === 'buổi dư khi hết hạn 23.12' && seq.length > 8, seq.map(x => x.join(' ')));
    ok(nm + ': tiêu điểm ở tiêu đề cửa sổ, tên + mô tả cho trình đọc', await p.evaluate(() => { const w = document.querySelector('#nw'); return document.activeElement.id === 'nwT' && w.getAttribute('aria-modal') === 'true' && w.getAttribute('aria-labelledby') === 'nwT' && document.querySelector('#nwN').textContent.replace(/\u00a0/g, ' ') === '10 buổi dư khi hết hạn 23.12.' && !!document.querySelector('#nwS').textContent; }));
    const inside = []; for (let i = 0; i < 7; i++) { await p.keyboard.press('Tab'); inside.push(await p.evaluate(() => !!document.activeElement.closest('#nw') && (document.activeElement.dataset.a + (document.activeElement.dataset.k || '')))); }
    ok(nm + ': Tab xoay vòng trong cửa sổ (đóng → 2 · 3 · 4 → nút chính → đóng)', inside.join() === 'winx,wink2,wink3,wink4,wingo,winx,wink2', inside);
    /* nền sau cửa sổ (chủ studio 27/12: cửa sổ phải tách hẳn khỏi nền): đo trên ảnh chụp, bốn dải sát bốn cạnh cửa sổ */
    if (desk) {
      const bx = await p.evaluate(() => { const r = document.querySelector('#nw').getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }), cr = [];
      for (const c of [[bx[0] - 26, bx[1], 20, bx[3] - bx[1]], [bx[2] + 6, bx[1], 20, bx[3] - bx[1]], [bx[0], bx[1] - 26, bx[2] - bx[0], 20], [bx[0], bx[3] + 6, bx[2] - bx[0], 20]])
        cr.push(await contrast(p, { x: c[0], y: c[1], width: c[2], height: c[3] }));
      ok(nm + ': nền sát bốn cạnh tối hẳn: tương phản ≥ 3 lần với cả cửa sổ giấy lẫn cửa sổ mực', cr.every(x => x.giay >= 3 && x.muc >= 3), cr);
    }
    await p.evaluate(() => document.querySelector('#nwT').focus()); await p.keyboard.press('Shift+Tab');
    ok(nm + ': Shift+Tab từ tiêu đề → nút cuối, không ra ngoài', await p.evaluate(() => document.activeElement.dataset.a) === 'wingo');
    await p.keyboard.press('ArrowDown'); await p.keyboard.press('5');
    /* làm mới ngầm khi đang mở */
    const b0 = be.acts.filter(a => a === 'lt_boot').length; be.liveSend({ t: 'bump', r: 5 });
    await until(() => be.acts.filter(a => a === 'lt_boot').length > b0, 3000); await sleep(500);
    ok(nm + ': người khác vừa đặt → trang dưới làm mới, cửa sổ vẫn mở, vẫn khoá trang', be.acts.filter(a => a === 'lt_boot').length > b0 && await isOn(t) && await p.evaluate(() => document.querySelector('#app').inert));
    /* đóng bằng nền (desktop) / X (mobile) */
    if (desk) await p.mouse.click(40, 450); else await p.locator('#nw .nw-x').click();
    await sleep(120); const tg = await p.evaluate(() => document.querySelector('#nw').className + '|' + document.querySelector('#nw').style.clipPath); await sleep(700);
    ok(nm + ': đóng bằng ' + (desk ? 'chạm nền' : 'nút X') + ' → thu về thẻ nhịp gói rồi gỡ', /off/.test(tg) && /inset\((?!0px 0px 0px 0px)/.test(tg) && await p.evaluate(() => document.querySelector('#nw').hidden), tg);
    ok(nm + ': đóng xong tiêu điểm về trang, không rơi vào khoảng trống', await p.evaluate(() => document.activeElement !== document.body && !!document.activeElement.closest('#app')), await p.evaluate(() => document.activeElement.outerHTML.slice(0, 120)));
    ok(nm + ': thẻ nhịp gói dưới nền nói cùng con số ("tối thiểu 3 buổi")', /tối thiểu 3 buổi/.test(sp(await p.evaluate(d => document.querySelector(d ? '#floor .nt-t' : '#mNote .mnt-t').textContent, desk)))); 
    /* ngăn kéo / cửa sổ khác giữ nền sáng như cũ */
    if (desk) {
      await p.locator('[data-a="info"] >> visible=true').first().click(); await sleep(500);
      ok(nm + ': mở "Gói & luật đặt lịch" sau đó → nền sáng như cũ, không dính nền tối', await p.evaluate(() => { const s = document.querySelector('#scrim'); return s.classList.contains('on') && !s.classList.contains('toi') && getComputedStyle(s).backgroundColor === 'rgba(250, 250, 250, 0.6)'; }));
      await p.keyboard.press('Escape'); await sleep(500);
    }
    /* đặt lịch trọn vòng sau khi bấm nút chính */
    await p.reload(); await opened(t); await p.locator('#nw .nw-cta').click(); await sleep(700);
    ok(nm + ': "Đặt lịch 3 buổi" → bảng đặt, chưa chọn gì', await p.evaluate(() => window.__lt.S.view === 'book' && !window.__lt.S.picks.length && document.querySelector('#nw').hidden));
    for (const d of ['2026-10-20', '2026-10-22', '2026-10-23']) { await p.locator('#wkb .c[data-d="' + d + '"][data-h="19"] >> visible=true').first().click(); await sleep(120); }
    await p.locator(desk ? '#cta' : '#ctaM').click(); await waitView(t, 'ticket'); await sleep(500);
    ok(nm + ': đặt 3 buổi xong như thường, không hỏi lại, không cửa sổ', await p.evaluate(() => window.__lt.S.st.mine.sessions.length) === 3 && !(await isOn(t)) && be.rows().length === 3, be.rows().length);
    ok(nm + ' · console sạch', !t.errs.length, t.errs); await t.ctx.close();
  }
  {
    /* chạm khung để bỏ qua phần diễn · bấm chọn lúc đang diễn · thao tác dồn dập */
    const be = world(W), t = await open(br, srv, be), p = t.page; await login(t); await opened(t); await sleep(150);
    await p.mouse.click(120, 260); await sleep(60); let r = await read(t);
    ok('Chạm khung khi đang diễn → tới ngay kết quả', r.n === '10' && r.tag === 'buổi dư khi hết hạn 23.12', r);
    be.w = win(G[2], 'worse'); await p.reload(); await opened(t); await sleep(700);
    await p.locator('#nw .nw-seg button[data-k="2"]').click(); await sleep(800); r = await read(t);
    ok('Bấm chọn khi đang diễn → dừng diễn, ra đúng số của nhịp đó', r.n === '8' && r.sel === '2' && r.plus === '' && r.mk === 'hiện tại 19', r);
    let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 40; i++) { const b = p.locator('#nw .nw-seg button').nth(Math.floor(rnd() * 3)); await b.click(); if (rnd() < .3) await p.mouse.click(120, 260); await sleep(rnd() * 90); }
    await sleep(900); r = await read(t); const st = await p.evaluate(() => { const w = window.__lt.win; return [w.pv ? w.m.at(w.k) : w.m.over, String(w.k)]; });
    ok('40 lần bấm dồn dập → số cuối khớp lựa chọn cuối', +r.n === st[0] && r.sel === st[1], [r, st]);
    /* xoay máy khi đang mở */
    await p.setViewportSize({ width: 852, height: 393 }); await sleep(300); let bad = await p.evaluate('(' + measure.toString() + ')()');
    await p.setViewportSize({ width: 393, height: 852 }); await sleep(300); bad = bad.concat(await p.evaluate('(' + measure.toString() + ')()'));
    ok('Xoay ngang rồi dọc khi đang mở → hình xếp lại đúng', !bad.length, bad);
    /* đăng xuất từ nơi khác: phiên hết hạn trong lúc cửa sổ mở */
    be.env.ltDoPost_ = (f => b => b.action === 'lt_boot' ? f({ action: 'lt_boot', dev: b.dev, tok: 'hong' }) : f(b))(be.env.ltDoPost_);
    await p.evaluate(() => window.dispatchEvent(new Event('focus'))); be.w = null; await p.evaluate(() => { const D = Date.now; Date.now = () => D() + 60000; document.dispatchEvent(new Event('visibilitychange')); });
    await waitView(t, 'find'); await sleep(300);
    ok('Phiên hết hạn khi cửa sổ đang mở → về màn tìm tên, cửa sổ gỡ sạch', await p.evaluate(() => document.querySelector('#nw').hidden && !document.querySelector('#app').inert && !window.__lt.win.on));
    ok('D thao tác · console sạch', !t.errs.length, t.errs); await t.ctx.close();
  }
  {
    const be = world(win(G[1], 'worse')), t = await open(br, srv, be, { rm: true }); await login(t); await opened(t); await sleep(120); const r = await read(t);
    ok('Giảm chuyển động → hiện thẳng kết quả, không đếm', r.n === '10' && r.plus === '+3' && r.mk === 'lần trước 7' && r.dark, r);
    await t.page.keyboard.press('Escape'); await sleep(60);
    ok('… đóng là gỡ ngay', await t.page.evaluate(() => document.querySelector('#nw').hidden)); ok('… console sạch', !t.errs.length, t.errs); await t.ctx.close();
  }
}
/* ?qc: máy chủ giả trong trang chạy đúng mã Worker (paceWin / paceSeen thật) với hội viên bịa của bảng QC */
async function partE(br, srv) {
  console.log('\n== E · mã Worker thật (?qc) ==');
  for (const [desk, q, pin, want] of [[false, 'bao ngan', '1515', { over: 7, lv: 1, pick: 3, h: 'Cứ đà này, bạn không kịp tập hết gói.' }], [true, 'thuc nghi', '1616', { lv: 3, pick: 4, h: 'Bạn không kịp tập hết gói nữa rồi.' }]]) {
    const ctx = await br.newContext(desk ? { viewport: { width: 1440, height: 900 } } : { viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true }), page = await ctx.newPage(), t = { page, ctx, errs: [], desk };
    page.on('pageerror', e => t.errs.push('pageerror: ' + e.message)); page.on('console', m => { if (m.type() === 'error') t.errs.push(m.text()); });
    await page.goto(srv.url + '?qc&tk3d=0'); await page.waitForSelector('.qc-tab'); await waitView(t, 'find');
    await page.fill('#q', q); await page.waitForSelector('.rrow'); await page.locator('.rrow').first().click(); await waitView(t, 'verify'); await page.focus('#pin'); await page.keyboard.type(pin); await page.locator(desk ? '#vgo' : '#vgoM').click();
    ok(q + ': đăng nhập → cửa sổ mở', await opened(t)); await sleep(4200);
    let r = await read(t); const m = await page.evaluate(() => { const m = window.__lt.win.m, p = window.__lt.S.st.pace; return { c: m.c, lv: m.lv, over: m.over, pick: m.pick, still: m.still, p: p && p.over }; });
    ok(q + ': lần đầu · đúng mức, đúng số chọn sẵn, số buổi dư = số trên thẻ nhịp gói', m.c === 'first' && !m.still && m.lv === want.lv && m.pick === want.pick && (want.over === undefined || m.over === want.over) && m.over === m.p && r.h === want.h && +r.n === m.over, [m, r]);
    ok(q + ': hình đúng chỗ', !(r = await page.evaluate('(' + measure.toString() + ')()')).length, r);
    await page.keyboard.press('Escape'); await sleep(500); await page.reload();
    ok(q + ': tải lại → mở lại, đứng yên (máy chủ nhớ hôm nay đã xem)', await opened(t) && await page.evaluate(() => window.__lt.win.m.still && window.__lt.win.m.c === 'first'));
    ok(q + ' · console sạch', !t.errs.length, t.errs); await ctx.close();
  }
}
(async () => {
  const srv = await startServer(), br = await chromium.launch({ executablePath: EXE, args: ARGS });
  try { for (const [k, f] of [['A', partA], ['B', partB], ['C', partC], ['D', partD], ['E', partE]]) if (!ONLY || ONLY === k) await f(br, srv); }
  catch (e) { fail++; console.log('  FAIL  test dừng giữa chừng: ' + e.stack); }
  await br.close(); srv.srv.close();
  console.log('\n' + pass + ' PASS, ' + fail + ' FAIL'); process.exit(fail ? 1 : 0);
})();
