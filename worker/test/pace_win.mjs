/* Cửa sổ nhịp tập · lt_pace / lt_pace_seen (27/12): số liệu của cửa sổ, so với lần xem trước, mốc trong storage của DO.
   Dữ liệu bịa. Chạy: node test/pace_win.mjs */
import { createRequire } from 'module';
import { BookingCore } from '../src/booking.js';
import * as C from '../src/core.js';
import { FakeGoogle, FakeStorage, fakeServiceAccount } from './fake_google.mjs';
const require = createRequire(import.meta.url);
const { Spreadsheet, dateIn } = require('../../test/gas_env.js');

let pass = 0, fail = 0;
function ok(label, cond, extra) {
  if (cond) { pass++; console.log('  PASS  ' + label); }
  else { fail++; console.log('  FAIL  ' + label + (extra !== undefined ? '  -> ' + JSON.stringify(extra).slice(0, 600) : '')); }
}
const LA = 'America/Los_Angeles', VN = 'Asia/Ho_Chi_Minh', LT = C.LT;
const d = iso => dateIn(LA, iso), vn = (iso, hm) => dateIn(VN, iso, hm).getTime();
const add = C.addDays, J = o => JSON.stringify(o);

/* ===================== 1 · hàm thuần ===================== */
/* thứ Năm 15/10/2026: tuần đang đặt là tuần này (từ T2 12/10) */
const ctxAt = iso => C.weekCtx(vn(iso, '10:00'));
const ME = o => Object.assign({ name: 'Hoàng Đức Nam', left: 30, exp: '2026-12-20', start: '2026-07-01' }, o);
/** điểm danh: k buổi mỗi tuần, đều, từ `from` tới hôm qua của `today` */
function rhythm(name, from, today, k) {
  const out = {}, days = { 0: [], 1: [2], 2: [1, 4], 3: [1, 3, 5], 4: [1, 2, 4, 5] }[k];
  for (let x = from; x < today; x = add(x, 1)) if (days.indexOf(C.dowOf(x)) >= 0) out[name + '|' + x] = 'done';
  return out;
}
const at = (w, k) => Math.max(0, Math.round(w.left - k * w.rest / 7));

console.log('\n== paceWin: số liệu khớp thẻ nhịp gói (paceOf) ==');
{
  let n = 0, same = 0, bad = null, shown = 0;
  for (const today of ['2026-10-12', '2026-10-15', '2026-10-17', '2026-10-18'])
    for (const k of [0, 1, 2, 3, 4]) for (const left of [1, 4, 9, 16, 24, 40, 70]) for (const exp of ['2026-10-20', '2026-11-08', '2026-12-20', '2027-03-01', '']) {
      const ctx = ctxAt(today), p = ME({ left: left, exp: exp }), m = rhythm(p.name, '2026-08-01', today, k);
      const a = C.paceOf(ctx, p, m), w = C.paceWin(ctx, p, m, null);
      n++;
      if (w) shown++;
      const top = a ? a.over - Math.max(0, Math.round(a.left - LT.MAX * a.rest / 7)) : 0;
      if (!a ? w === null : top < 1 ? w === null : (w && w.kind === 'first' && w.over === Math.min(a.over, left) && w.left === a.left && w.rest === a.rest && w.still === false && !('prev' in w))) same++;
      else bad = bad || [today, k, left, exp, a, w];
    }
  ok('Lần đầu: hiện đúng khi thẻ nhịp gói hiện (và tập dày hơn còn bớt được), cùng số dư · còn · ngày (' + n + ' ca, ' + shown + ' ca hiện)', same === n && shown > 40, bad);
}
{
  const today = '2026-10-15', ctx = ctxAt(today), p = ME(), m = rhythm(p.name, '2026-08-01', today, 1);
  let w = C.paceWin(ctx, p, m, null);
  ok('4 tuần 1 buổi mỗi tuần → wk 4, n 4', w.wk === 4 && w.n === 4, w);
  m[p.name + '|' + today] = 'done';
  ok('Buổi hôm nay đã điểm danh cũng được đếm', C.paceWin(ctx, p, m, null).n === 5);
  m[p.name + '|' + add(today, -1)] = 'absent';
  ok('Buổi vắng không tính là buổi đã tập', C.paceWin(ctx, p, m, null).n === 5);
  w = C.paceWin(ctx, ME({ start: add(today, -16) }), m, null);
  ok('Gói mới 16 ngày → đếm trong 2 tuần', w && w.wk === 2, w);
  ok('Gói mới dưới 14 ngày → không mở', C.paceWin(ctx, ME({ start: add(today, -13) }), m, null) === null);
  ok('Hết buổi / không có ngày hết hạn / hạn trong tuần đang đặt → không mở', [{ left: 0 }, { exp: '' }, { exp: ctx.days[6] }].every(o => C.paceWin(ctx, ME(o), m, null) === null));
  /* nghỉ hẳn: dư = cả gói, không vượt số buổi còn lại */
  w = C.paceWin(ctx, ME({ left: 20 }), {}, null);
  ok('4 tuần không tập → n 0, dư = số buổi còn lại', w.n === 0 && w.over === 20, w);
  /* đang tập kịch trần 4 buổi mà gói vẫn quá nhiều → không nhắc */
  const full = rhythm(p.name, '2026-08-01', today, 4);
  ok('Đã tập 4 buổi mỗi tuần mà gói vẫn dư → không mở (tập dày hơn nữa cũng không được)', C.paceOf(ctx, ME({ left: 70 }), full) !== null && C.paceWin(ctx, ME({ left: 70 }), full, null) === null);
}

console.log('\n== so với lần trước ==');
const REC = (day, over, o) => Object.assign({ exp: '2026-12-20', cur: { d: day, over: over, left: 40 }, prev: null, last: day }, o);
{
  const today = '2026-10-15', ctx = ctxAt(today), p = ME(), slow = rhythm(p.name, '2026-08-01', today, 1);
  const w0 = C.paceWin(ctx, p, slow, null), o = w0.over;                     /* 1 buổi mỗi tuần đều đặn */
  let w = C.paceWin(ctx, p, slow, REC(add(today, -7), o));
  ok('Số dư y nguyên sau 7 ngày, vẫn có tập → same, có ngày + số lần trước + số buổi từ hôm đó', w.kind === 'same' && w.prev === o && w.since === add(today, -7) && w.did === 1, w);
  /* bỏ buổi tuần vừa rồi → số dư tăng, tập thưa hơn nhịp chung → tệ hơn */
  const less = Object.assign({}, slow); Object.keys(less).filter(k => k.split('|')[1] > add(today, -8)).forEach(k => delete less[k]);
  w = C.paceWin(ctx, p, less, REC(add(today, -7), o));
  ok('Bỏ tập cả tuần, dư tăng → worse, did 0', w.kind === 'worse' && w.over > o && w.did === 0, w);
  /* tập dày lên → tiến bộ, và báo ngay hôm sau */
  const more = Object.assign({}, slow); [2, 3, 5].forEach(i => { more[p.name + '|' + add(today, -i)] = 'done'; });
  w = C.paceWin(ctx, p, more, REC(add(today, -7), o));
  ok('Tập thêm 3 buổi → better, dư giảm', w.kind === 'better' && w.over < o && w.over >= 1 && w.did >= 3, w);
  w = C.paceWin(ctx, p, more, REC(add(today, -3), o));
  ok('Tiến bộ sau 3 ngày (< 5 ngày) → vẫn khen ngay', w.kind === 'better' && w.since === add(today, -3), w);
  w = C.paceWin(ctx, p, less, REC(add(today, -3), o));
  ok('Tăng 1–2 buổi sau 3 ngày, không có lần trước nữa → không so (first), không báo tệ hơn', w.kind === 'first' && !('prev' in w), w);
  w = C.paceWin(ctx, p, less, REC(add(today, -3), o, { prev: { d: add(today, -12), over: o } }));
  ok('… có lần trước cách ≥ 5 ngày → so với lần đó', w.since === add(today, -12), w);
  /* số dư tăng chỉ vì một tuần cũ dày vừa ra khỏi 28 ngày, còn từ lần trước vẫn tập đều */
  const roll = rhythm(p.name, add(today, -28), today, 2);
  const wr = C.paceWin(ctx, ME({ left: 40 }), roll, null).over;
  w = C.paceWin(ctx, ME({ left: 40 }), Object.assign(roll, { [p.name + '|' + add(today, -1)]: 'done' }), REC(add(today, -7), wr - 4));
  ok('Dư tăng nhưng từ lần trước vẫn tập bằng hoặc hơn nhịp chung → không báo tệ hơn', w.kind === 'first', w);
  /* không tập buổi nào mà số dư giảm (vắng bị trừ) → không khen */
  const abs = {}; [2, 3, 5, 6].forEach(i => { abs[p.name + '|' + add(today, -i)] = 'absent'; });
  w = C.paceWin(ctx, p, abs, REC(add(today, -7), 30));
  ok('Vắng nhiều, số dư giảm mà không tập buổi nào → không khen', w && w.kind === 'first', w);
}
{
  const today = '2026-10-15', ctx = ctxAt(today), p = ME({ left: 25, exp: '2026-12-13' }), three = rhythm(p.name, '2026-08-01', today, 3);
  const rec = o => ({ exp: p.exp, cur: { d: add(today, -7), over: o, left: 30 }, prev: null, last: add(today, -7) });
  ok('(nền) tập 3 buổi mỗi tuần thì hết dư', C.paceOf(ctx, p, three) === null && C.paceWin(ctx, p, three, null) === null);
  let w = C.paceWin(ctx, p, three, rec(6));
  ok('Đang có mốc mà hết dư → ok, over 0', w && w.kind === 'ok' && w.over === 0 && w.prev === 6, w);
  ok('… đã xem → xoá mốc; mở lại không hiện nữa', C.paceSeen(ctx, p, w, rec(6)) === null && C.paceWin(ctx, p, three, null) === null);
  /* dư đúng 1 buổi: tin vui một lần */
  const one = ME({ left: 27, exp: '2026-12-13' });
  for (let l = 24; l < 40; l++) { one.left = l; const c = C.paceWin(ctx, one, three, { exp: one.exp, cur: { d: add(today, -7), over: 6, left: 60 }, prev: null, last: '2026-10-08' }); if (c && c.over === 1) break; }
  const r1 = { exp: one.exp, cur: { d: add(today, -7), over: 6, left: 60 }, prev: null, last: '2026-10-08' };
  w = C.paceWin(ctx, one, three, r1);
  const r2 = C.paceSeen(ctx, one, w, r1);
  ok('Còn dư 1 buổi → better; đã xem → mốc mới 1 buổi, mở lại không hiện', w.kind === 'better' && w.over === 1 && r2.cur.over === 1 && r2.prev.over === 6 && C.paceWin(ctx, one, three, r2) === null, [w, r2]);
}

console.log('\n== mốc: gọi lặp, cùng ngày, gia hạn ==');
{
  const today = '2026-10-15', ctx = ctxAt(today), p = ME(), m = rhythm(p.name, '2026-08-01', today, 1);
  const w = C.paceWin(ctx, p, m, null), r = C.paceSeen(ctx, p, w, null);
  ok('Lần đầu xem → mốc {exp, cur, prev null, last}', J(r) === J({ exp: p.exp, cur: { d: today, over: w.over, left: p.left }, prev: null, last: today }), r);
  ok('Ghi lần hai trong ngày → y nguyên', J(C.paceSeen(ctx, p, C.paceWin(ctx, p, m, r), r)) === J(r));
  const w2 = C.paceWin(ctx, p, m, r);
  ok('Mở lại cùng ngày → cùng nội dung, still = true', w2.still === true && J(Object.assign({}, w2, { still: false })) === J(w), w2);
  const c3 = ctxAt(add(today, 3)), r3 = C.paceSeen(c3, p, C.paceWin(c3, p, m, r), r);
  ok('3 ngày sau xem lại → giữ mốc cũ, chỉ đổi ngày mở', J(r3) === J(Object.assign({}, r, { last: add(today, 3) })), r3);
  const c7 = ctxAt(add(today, 7)), w7 = C.paceWin(c7, p, m, r3), r7 = C.paceSeen(c7, p, w7, r3);
  ok('7 ngày sau → dời mốc, lần cũ thành prev', r7.cur.d === add(today, 7) && r7.prev.d === today && r7.prev.over === w.over, r7);
  ok('… mở lại trong ngày: vẫn so với cùng lần trước, cùng loại', (x => x.kind === w7.kind && x.since === w7.since && x.over === w7.over && x.still)(C.paceWin(c7, p, m, r7)), [w7, C.paceWin(c7, p, m, r7)]);
  ok('Đổi ngày hết hạn (gia hạn, bảo lưu) → lần đầu', C.paceWin(c7, ME({ exp: '2027-01-20' }), m, r).kind === 'first');
  ok('Số buổi còn lại tăng (mua thêm) → lần đầu', C.paceWin(c7, ME({ left: 31 }), m, r).kind === 'first');
  ok('Mốc hỏng / ngày tương lai → lần đầu', [{}, { cur: null }, { exp: p.exp, cur: { d: '2027-01-01', over: 1, left: 99 } }].every(x => C.paceWin(c7, p, m, x).kind === 'first'));
  /* mốc cũ hơn 28 ngày: cần điểm danh từ ngày đó */
  const old = REC(add(today, -45), 3), days = C.winDays(ctx, old);
  ok('Mốc cách 45 ngày → đọc điểm danh đủ từ ngày đó tới hôm nay và cả tuần đang đặt', days.indexOf(add(today, -45)) >= 0 && days.indexOf(today) >= 0 && ctx.days.every(x => days.indexOf(x) >= 0) && new Set(days).size === days.length);
}

console.log('\n== mô phỏng 26 tuần: mở bất kỳ ngày nào, lệnh ghi lặp, không tự mâu thuẫn ==');
{
  let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  let shows = 0, bad = null, kinds = {};
  for (let man = 0; man < 60; man++) {
    const p = ME({ left: 20 + Math.floor(rnd() * 60), start: '2026-01-01', exp: add('2026-06-01', 60 + Math.floor(rnd() * 150)) }), m = {};
    let rec = null, rate = rnd() * .5;
    for (let day = '2026-05-01'; day < '2026-11-01' && p.left > 0; day = add(day, 1)) {
      if (rnd() < .04) rate = rnd() * .55;
      if (rnd() < rate) { m[p.name + '|' + day] = rnd() < .12 ? 'absent' : 'done'; p.left--; }
      if (rnd() > .3) continue;
      const ctx = ctxAt(day), mk = {}; C.winDays(ctx, rec).forEach(x => { const k = p.name + '|' + x; if (m[k] && x <= day) mk[k] = m[k]; });
      const w = C.paceWin(ctx, p, mk, rec), pc = C.paceOf(ctx, p, mk);
      if (!w) continue;
      shows++; kinds[w.kind] = (kinds[w.kind] || 0) + 1;
      const chk = (w.over >= 2 ? pc && Math.min(pc.over, p.left) === w.over : w.kind === 'better' || w.kind === 'ok') &&
        (w.kind === 'first' ? !('prev' in w) : w.since < day && w.did >= 0) && (w.kind === 'worse' ? w.over > w.prev : w.kind === 'better' ? w.over < w.prev && w.over > 0 && w.did > 0 : w.kind === 'same' ? w.over === w.prev : w.kind === 'ok' ? w.over === 0 && w.prev > 0 : true) &&
        w.over <= w.left && w.n >= 0 && w.n <= 7 * w.wk && (w.over < 2 || w.over - at(w, 4) >= 1);
      if (!chk) bad = bad || [day, w, pc, rec];
      const nx = C.paceSeen(ctx, p, w, rec), again = C.paceWin(ctx, p, mk, nx);
      if (w.over >= 2 ? J(again) !== J(Object.assign({}, w, { still: true })) : again !== null) bad = bad || ['mở lại', day, w, again, rec, nx];
      if (nx && J(C.paceSeen(ctx, p, w, nx)) !== J(nx)) bad = bad || ['ghi lặp', day, nx];
      rec = nx;
    }
  }
  ok(shows + ' lượt mở (' + J(kinds) + '): số khớp thẻ nhịp gói, đúng loại, mở lại trong ngày không đổi, ghi lặp không đổi', !bad && shows > 500 && Object.keys(kinds).length === 5, bad);
}

/* ===================== 2 · qua lệnh API ===================== */
const SA = fakeServiceAccount(), SECRET = 'bimat-chi-dung-cho-test-khong-phai-that-0123456789';
const DEV = 'devPACEPACEPACEPACE1', DEV2 = 'devPACEPACEPACEPACE2';
const HEAD = ['', '#', 'Tên', 'Gói', 'Số buổi', 'Loại', 'Coach', 'SĐT', 'Còn lại', 'Ngày bắt đầu', 'Ngày hết hạn', 'Mã KH', 'Khung giờ'];
const mem = (no, name, phone, code, left, start, exp) => ['', no, name, '48 buổi', 48, '1:1', 'Quyết Hán', phone, left, d(start), d(exp), code, 'Toàn thời gian'];
const LOGH = ['', '#', 'Ngày', 'Học viên', 'Trạng thái'];
const logOf = m => [LOGH].concat(Object.keys(m).sort((a, b) => a.split('|')[1] < b.split('|')[1] ? -1 : 1).map((k, i) => ['', i + 1, d(k.split('|')[1]), k.split('|')[0], m[k] === 'done' ? 'Đã tập' : 'Vắng']));
function world(members, marks, now) {
  const clock = { now: now };
  const ba = { MEMBERS: [HEAD].concat(members), 'SESSION LOG': logOf(marks), TRIAL: [['', '#', 'Ngày hẹn', 'Giờ hẹn', 'Họ tên', 'Trạng thái']], B0B: [['', 'LÝ DO ĐÓNG CỬA', 'NGÀY']], ' ⚙️ 2': [['', 'Sức chứa tối đa / khung', 4]] };
  const head = ['Mã phiếu', 'Bản', 'Tuần', 'Ngày', 'Thứ', 'Giờ', 'Hội viên', 'Tên ngắn', 'Coach', 'Loại', 'Trạng thái', 'Thao tác', 'Ghi chú', 'Lúc ghi', 'Mã yêu cầu', 'Mã KH', '_hiển thị'];
  const f = { BA: new Spreadsheet('BA', LA, ba), OUT: new Spreadsheet('OUT', 'Asia/Saigon', { 'Sổ đặt lịch': [[], [], [], [''].concat(head)], '_dữ liệu': [['', 4], ['', ''], [], []] }) };
  const fg = new FakeGoogle(f, { publicKey: SA.publicKey }), storage = new FakeStorage(), mk = () => new BookingCore({ storage, env: { BA_ID: 'BA', OUT_ID: 'OUT', SA_JSON: SA.saJson, LT_SECRET: SECRET }, fetch: fg.fetch, now: () => clock.now, opts: { FLUSH_MS: 1 }, log: () => {} });
  const w = { clock, f, fg, storage, wk: mk(), restart() { w.wk = mk(); } };
  w.set = async (m2, mem2) => {                              /* sửa BA như ngoài đời rồi cho máy chủ đọc lại */
    if (m2) f.BA.getSheetByName('SESSION LOG').rows = logOf(m2);
    if (mem2) f.BA.getSheetByName('MEMBERS').rows = [HEAD].concat(mem2);
    await w.wk.loadBA(); await w.wk.loadMarks();
  };
  return w;
}
async function login(w, q, pin, dev) {
  const f = await w.wk.api({ action: 'lt_find', q: q, dev: dev || DEV });
  const r = await w.wk.api({ action: 'lt_verify', id: f.results[0].id, pin: pin, remember: true, dev: dev || DEV });
  return { tok: r.tok, st: r };
}
const pace = (w, tok, dev) => w.wk.api({ action: 'lt_pace', tok: tok, dev: dev || DEV });
const seen = (w, tok, dev, more) => w.wk.api(Object.assign({ action: 'lt_pace_seen', tok: tok, dev: dev || DEV }, more));

console.log('\n== lt_pace · lt_pace_seen ==');
{
  const A = 'Hoàng Đức Nam', B = 'Phạm Minh Tâm', today = '2026-10-15';
  const members = (la, ea) => [mem('1', A, '0900000001', 'B901DY', la, '2026-07-01', ea || '2026-12-20'), mem('2', B, '0900000002', 'B902DY', 20, '2026-07-01', '2026-12-20')];
  const base = Object.assign(rhythm(A, '2026-08-01', today, 1), rhythm(B, '2026-08-01', today, 3));
  const w = world(members(30), base, vn(today, '10:00'));
  const a = await login(w, 'duc nam', '0001'), b = await login(w, 'minh tam', '0002', DEV2);
  let r = await pace(w, a.tok);
  ok('Khách chậm → win, số khớp thẻ nhịp gói của state', r.ok && r.win && r.win.kind === 'first' && r.win.over === a.st.pace.over && r.win.left === a.st.pace.left && r.win.rest === a.st.pace.rest, [r, a.st.pace]);
  ok('Chỉ có số và ngày: không tên, không mã, không SĐT', Object.keys(r.win).sort().join() === 'kind,left,n,over,rest,still,wk' && !/B90|0900|Nam/.test(J(r)), r);
  ok('Đọc nhiều lần không ghi gì', w.storage.keys('p:').length === 0 && (await pace(w, a.tok)).win.still === false && w.storage.keys('p:').length === 0);
  ok('Khách đúng nhịp → win null, xem cũng không ghi mốc', (await pace(w, b.tok, DEV2)).win === null && (await seen(w, b.tok, DEV2)).ok && w.storage.keys('p:').length === 0);
  r = await seen(w, a.tok, DEV, { over: 0, win: { kind: 'ok' }, d: '2020-01-01' });
  const keys = w.storage.keys('p:'), rec = await w.storage.get(keys[0]);
  ok('Đã xem → một mốc, số do máy chủ tự tính (bỏ qua số trình duyệt gửi)', r.ok && keys.length === 1 && rec.cur.over === a.st.pace.over && rec.cur.d === today && rec.last === today, rec);
  ok('Khoá và nội dung mốc không có tên / mã / SĐT', !/B901|Nam|0900/.test(keys[0] + J(rec)), [keys, rec]);
  const wr = w.storage.writes; await seen(w, a.tok); await seen(w, a.tok);
  ok('Gửi lại lệnh ghi → không ghi thêm', w.storage.writes === wr && J(await w.storage.get(keys[0])) === J(rec));
  ok('Mở lại cùng ngày → still', (await pace(w, a.tok)).win.still === true);
  /* máy khác của cùng khách thấy cùng mốc */
  const a2 = await login(w, 'duc nam', '0001', DEV2);
  ok('Đăng nhập máy khác → vẫn nhớ lần xem trước', (await pace(w, a2.tok, DEV2)).win.still === true);

  /* 8 ngày sau, bỏ tập */
  w.clock.now = vn('2026-10-23', '10:00'); await w.set();
  r = await pace(w, a.tok);
  ok('8 ngày sau không tập → worse, so với ngày 15.10', r.win.kind === 'worse' && r.win.since === today && r.win.prev === rec.cur.over && r.win.did === 0 && r.win.still === false, r.win);
  await seen(w, a.tok);
  w.restart();                                              /* DO bị dọn khỏi RAM: mốc nằm ở storage */
  r = await pace(w, a.tok);
  ok('Máy chủ khởi động lại → mốc còn nguyên', r.win.kind === 'worse' && r.win.still === true && r.win.since === today, r.win);

  /* tập lại đều → tiến bộ → hết dư → im */
  const m2 = Object.assign({}, base); ['24', '25', '26', '27', '28'].forEach(x => { m2[A + '|2026-10-' + x] = 'done'; });
  w.clock.now = vn('2026-10-29', '10:00'); await w.set(m2, members(25));
  r = await pace(w, a.tok);
  ok('Tập 5 buổi trong 6 ngày → better, đếm đúng 5 buổi từ 23.10', r.win.kind === 'better' && r.win.did === 5 && r.win.since === '2026-10-23' && r.win.over < r.win.prev, r.win);
  await seen(w, a.tok);
  const m3 = Object.assign({}, m2); for (let x = '2026-10-29'; x < '2026-11-12'; x = add(x, 1)) if (C.dowOf(x) !== 0) m3[A + '|' + x] = 'done';
  w.clock.now = vn('2026-11-12', '10:00'); await w.set(m3, members(13));
  r = await pace(w, a.tok);
  ok('Tập dày tới khi hết dư → ok', r.win && r.win.kind === 'ok' && r.win.over === 0, r.win);
  await seen(w, a.tok);
  ok('Đã báo tin vui → xoá mốc, không hiện lại', w.storage.keys('p:').length === 0 && (await pace(w, a.tok)).win === null);

  /* gia hạn giữa chừng */
  w.clock.now = vn('2026-11-12', '11:00'); await w.set(base, members(30)); await seen(w, a.tok);
  ok('(nền) có mốc mới', w.storage.keys('p:').length === 1);
  w.clock.now = vn('2026-11-20', '10:00'); await w.set(base, members(54, '2027-05-20'));
  r = await pace(w, a.tok);
  ok('Gia hạn (thêm buổi, hạn mới) → coi như lần đầu, không nói "tệ hơn"', r.win && r.win.kind === 'first' && !('prev' in r.win), r.win);
}

console.log('\n== quyền và lỗi ==');
{
  const A = 'Hoàng Đức Nam', today = '2026-10-15', w = world([mem('1', A, '0900000001', 'B901DY', 30, '2026-07-01', '2026-12-20')], rhythm(A, '2026-08-01', today, 1), vn(today, '10:00'));
  const a = await login(w, 'duc nam', '0001');
  for (const act of ['lt_pace', 'lt_pace_seen']) {
    const g = p => w.wk.api(Object.assign({ action: act }, p));
    ok(act + ' · không có mã máy → thieu_may', (await g({ tok: a.tok })).error === 'thieu_may');
    ok(act + ' · không có mã nhớ máy / của máy khác / hỏng → het_phien', (await g({ dev: DEV })).error === 'het_phien' && (await g({ dev: DEV2, tok: a.tok })).error === 'het_phien' && (await g({ dev: DEV, tok: a.tok + 'x' })).error === 'het_phien');
  }
  ok('Các lượt bị từ chối không ghi gì', w.storage.keys('p:').length === 0);
  w.f.BA.getSheetByName('MEMBERS').rows = [HEAD]; await w.wk.loadBA();
  const e = await pace(w, a.tok);
  ok('Hội viên không còn trong MEMBERS → không có cửa sổ', e.win === undefined && (e.error === 'het_goi' || e.error === 'loi_he_thong'), e);
}

console.log('\n== không đụng luồng đặt lịch · dọn mốc cũ ==');
{
  const A = 'Hoàng Đức Nam', today = '2026-10-15', w = world([mem('1', A, '0900000001', 'B901DY', 30, '2026-07-01', '2026-12-20')], rhythm(A, '2026-08-01', today, 1), vn(today, '10:00'));
  const a = await login(w, 'duc nam', '0001');
  const s1 = await w.wk.api({ action: 'lt_boot', tok: a.tok, dev: DEV });
  await pace(w, a.tok); await seen(w, a.tok);
  const s2 = await w.wk.api({ action: 'lt_boot', tok: a.tok, dev: DEV });
  ok('State của trang trước và sau khi xem cửa sổ giống hệt', J(s1) === J(s2));
  ok('Không ghi dòng nào vào sổ / BA, không có lệnh chờ ghi', w.f.OUT.getSheetByName('Sổ đặt lịch').rows.length === 4 && w.storage.keys('j:').length === 0);
  await w.storage.put('p:cu', { exp: '2026-01-01', cur: { d: '2026-05-01', over: 3, left: 9 }, prev: null, last: '2026-05-01' }); await w.storage.put('p:hong', { x: 1 });
  await w.wk.purge();
  ok('Dọn kho: bỏ mốc quá 120 ngày và mốc hỏng, giữ mốc đang dùng', w.storage.keys('p:').length === 1 && !(await w.storage.get('p:cu')) && !(await w.storage.get('p:hong')), w.storage.keys('p:'));
  ok('Lệnh lạ vẫn trả unknown_action (trang gặp máy chủ cũ thì không mở cửa sổ)', (await w.wk.api({ action: 'lt_pace_x', dev: DEV })).error === 'unknown_action');
}

console.log('\n' + pass + ' PASS, ' + fail + ' FAIL');
process.exit(fail ? 1 : 0);
