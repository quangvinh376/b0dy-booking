/* Khách chấm điểm coach cuối năm · lt_pace (ye) / lt_ye_seen / lt_ye: ai được hỏi, hỏi tới khi chấm, mỗi người một phiếu, phiếu lên sheet không trùng, không mất.
   Dữ liệu bịa. Chạy: node test/ye.mjs */
import { createRequire } from 'module';
import { BookingCore } from '../src/booking.js';
import * as C from '../src/core.js';
import { YE, coachCall, score, serial, doneCount, missing } from '../src/ye.js';
import { FakeGoogle, FakeStorage, fakeServiceAccount } from './fake_google.mjs';
const require = createRequire(import.meta.url);
const { Spreadsheet, dateIn } = require('../../test/gas_env.js');

let pass = 0, fail = 0;
function ok(label, cond, extra) {
  if (cond) { pass++; console.log('  PASS  ' + label); }
  else { fail++; console.log('  FAIL  ' + label + (extra !== undefined ? '  -> ' + JSON.stringify(extra).slice(0, 700) : '')); }
}
const LA = 'America/Los_Angeles', VN = 'Asia/Ho_Chi_Minh', J = o => JSON.stringify(o), add = C.addDays;
const d = iso => dateIn(LA, iso), vn = (iso, hm) => dateIn(VN, iso, hm).getTime();
const SA = fakeServiceAccount(), SECRET = 'bimat-chi-dung-cho-test-khong-phai-that-0123456789';
const DEV = 'devYEYEYEYEYEYEYEYE1', DEV2 = 'devYEYEYEYEYEYEYEYE2', TODAY = '2027-01-04';

console.log('\n== hàm thuần ==');
ok('Tên gọi coach', J(['Quyết Hán', 'Hiền Mai', 'Khải Phan', 'Lâm Nguyễn', 'Bích Ngọc', 'Văn An', 'Hiền Mai (chuyển)', 'Mai', '', 'Lê Phan'].map(coachCall)) === J(['Quyết', 'Mai', 'Khải', 'Lâm', 'Ngọc', 'An', 'Mai', 'Mai', '', 'Phan']), ['Quyết Hán', 'Hiền Mai', 'Khải Phan', 'Lâm Nguyễn', 'Bích Ngọc', 'Văn An', 'Hiền Mai (chuyển)', 'Mai', '', 'Lê Phan'].map(coachCall));
ok('Điểm chỉ nhận số nguyên 1–10', [1, 7, 10].every(v => score(v) === v) && [0, 11, -3, 7.5, '8', null, undefined, NaN, Infinity, true, [8], {}].every(v => score(v) === 0));
ok('Giờ trên sheet là giờ Việt Nam', Math.abs(serial(vn('2027-01-04', '18:30')) - (46391 + 18.5 / 24)) < 1e-6, serial(vn('2027-01-04', '18:30')));
ok('Đếm buổi: chỉ "Đã tập", đúng tên, không tính ngày tương lai', doneCount([['2027-01-01', '2027-01-02', '2027-01-03', '2027-01-09', ''], ['An  Bình', 'An Bình', 'An Bình', 'An Bình', 'An Bình'], ['Đã tập', 'Vắng', 'Đã tập', 'Đã tập', 'Đã tập']], 'An Bình', TODAY) === 2);
{
  const h = YE.HEAD.slice(), r = ['s', 'B1', 'Tên', 'Coach', 8, 9, 20, 'idA'];
  ok('Phiếu đã có trên sheet thì không thêm lại; hai phiếu trùng trong lô chỉ thêm một', J(missing(h, [['x', '', '', '', 1, 2, 3, 'idB']], [{ id: 'idA', row: r }, { id: 'idB', row: r }, { id: 'idA', row: r }])) === J([r]));
  const sw = ['Ghi chú', 'Mã phiếu'].concat(h.slice(0, 7)), m = missing(sw, [], [{ id: 'idA', row: r }])[0];
  ok('Đổi thứ tự / thêm cột trên sheet vẫn ghi đúng cột', m[0] === null && m[1] === 'idA' && m[2] === 's' && m[6] === 8 && m[7] === 9, m);
  let e = ''; try { missing(h.slice(1), [], []); } catch (x) { e = x.message; }
  ok('Mất một cột → báo lỗi, không ghi bừa', e === 'ye_doi_cot', e);
}

/* ===================== qua lệnh API ===================== */
const HEAD = ['', '#', 'Tên', 'Gói', 'Số buổi', 'Loại', 'Coach', 'SĐT', 'Còn lại', 'Ngày bắt đầu', 'Ngày hết hạn', 'Mã KH', 'Khung giờ'];
const mem = (no, name, phone, code, left, coach, exp) => ['', no, name, '48 buổi', 48, '1:1', coach || 'Hiền Mai', phone, left, d('2026-07-01'), d(exp || '2027-04-20'), code, 'Toàn thời gian'];
const LOGH = ['', '#', 'Ngày', 'Học viên', 'Trạng thái', 'Mã KH'];
const ses = (name, n, code) => Array.from({ length: n }, (_, i) => [add(TODAY, -3 * i - 1), name, code || '']);
function world(members, sessions, o) {
  o = o || {};
  const clock = { now: vn(TODAY, '10:00') }, logs = [];
  const f = {
    BA: new Spreadsheet('BA', LA, { MEMBERS: [HEAD].concat(members), 'SESSION LOG': [LOGH].concat(sessions.map((x, i) => ['', i + 1, d(x[0]), x[1], 'Đã tập', x[2]])), TRIAL: [['', '#', 'Ngày hẹn', 'Giờ hẹn', 'Họ tên', 'Trạng thái']], B0B: [['', 'LÝ DO ĐÓNG CỬA', 'NGÀY']], ' ⚙️ 2': [['', 'Sức chứa tối đa / khung', 4]] }),
    OUT: new Spreadsheet('OUT', 'Asia/Saigon', { 'Sổ đặt lịch': [[], [], [], [''].concat(C.LT.LOG_HEAD)], '_dữ liệu': [['', 4], ['', ''], [], []] }),
    YE: new Spreadsheet('YE', VN, { Customer: [YE.HEAD.slice()], Coach: [['Truyền Lửa', 'Vì sao chọn', 'Mát Tay', 'Vì sao chọn']] }),
    CUST: new Spreadsheet('CUST', VN, { 'Khách của Hiền Mai': [['Ngày', 'Khách', 'Loại', 'Bài tập', 'KG', 'REP', 'Chỉ số', 'Giá trị', 'Mã KH']] })
  };
  const fg = new FakeGoogle(f, { publicKey: SA.publicKey }), storage = new FakeStorage();
  const env = Object.assign({ BA_ID: 'BA', OUT_ID: 'OUT', YE_ID: 'YE', CUST_ID: 'CUST', SA_JSON: SA.saJson, LT_SECRET: SECRET }, o.env);
  const mk = () => new BookingCore({ storage, env, fetch: fg.fetch, now: () => clock.now, opts: Object.assign({ FLUSH_MS: 1, BACKOFF: [20], AFTER_TIMEOUT: 60, WRITE_MS: 60 }, o.opts), log: x => logs.push(x) });
  const w = { clock, f, fg, storage, env, logs, wk: mk(), restart: async () => { w.wk = mk(); await w.wk.init(); } };
  w.rows = () => f.YE.getSheetByName('Customer').rows.slice(1).filter(r => r.some(x => x !== '' && x != null));
  w.members = async m => { f.BA.getSheetByName('MEMBERS').rows = [HEAD].concat(m); await w.wk.loadBA(); };
  return w;
}
async function login(w, name, pin, dev) {
  const r = await w.wk.api({ action: 'lt_find', q: name, dev: dev || DEV });
  for (const x of r.results) { const v = await w.wk.api({ action: 'lt_verify', id: x.id, pin: pin, remember: true, dev: dev || DEV }); if (v.ok) return v.tok; }
  return null;
}
const api = (w, a, tok, more, dev) => w.wk.api(Object.assign({ action: a, tok: tok, dev: dev || DEV }, more));
const N1 = 'Hoàng Đức Nam', N2 = 'Phạm Minh Tâm', N3 = 'Trịnh Gia Bảo', NX = 'Lương Ngọc Khuê';

console.log('\n== ai được hỏi ==');
{
  const w = world([mem('1', N1, '0900000001', 'B901DY', 30), mem('2', N2, '0900000002', 'B902DY', 30, 'Khải Phan'), mem('3', N3, '0900000003', 'B903DY', 0, '', '2026-12-01')],
    ses(N1, 8).concat(ses(N2, 7), ses(N3, 30)));
  const a = await login(w, 'duc nam', '0001'), b = await login(w, 'minh tam', '0002'), c = await login(w, 'gia bao', '0003');
  let r = await api(w, 'lt_pace', a);
  ok('Đủ 8 buổi → ye {coach}, kèm win như cũ', r.ok && J(r.ye) === J({ coach: 'Mai' }) && 'win' in r, r);
  ok('Không lộ tên khách, mã, SĐT, họ tên đầy đủ của coach', !/B90|0900|Nam|Hiền/.test(J(r)), r);
  r = await api(w, 'lt_pace', b);
  ok('Mới 7 buổi → chưa hỏi, không có trường ye', r.ok && !('ye' in r), r);
  w.f.BA.getSheetByName('SESSION LOG').rows.push(['', 99, d(TODAY), N2, 'Đã tập', '']); await w.wk.loadMarks();
  r = await api(w, 'lt_pace', b);
  ok('Tập thêm buổi thứ 8 → được hỏi, đúng coach', J(r.ye) === J({ coach: 'Khải' }), r);
  r = await api(w, 'lt_pace', c);
  ok('Khách đã hết gói không được hỏi', r.error === 'het_goi', r);
  r = await api(w, 'lt_pace', 'x.y');
  ok('Mã nhớ máy sai → het_phien', r.error === 'het_phien');
  r = await w.wk.api({ action: 'lt_ye', tok: a, dev: DEV2, a: 8, b: 8 });
  ok('Mã của máy khác không chấm được', r.error === 'het_phien' && !w.rows().length, r);
  for (const bad of [{}, { a: 8 }, { a: 0, b: 5 }, { a: 11, b: 5 }, { a: 7.5, b: 5 }, { a: '8', b: 5 }]) r = r.why === 'x' ? r : await api(w, 'lt_ye', a, bad), r = r.error === 'khong_hop_le' ? { why: '' } : { why: 'x', bad };
  ok('Điểm sai → khong_hop_le, không ghi gì', r.why === '' && !w.storage.keys('y').length && !w.rows().length, r);
}
{
  const m = [mem('1', N1, '0900000001', 'B901DY', 30)], w = world(m, ses(N1, 20), { env: { YE_ID: '' } }), a = await login(w, 'duc nam', '0001');
  let r = await api(w, 'lt_pace', a);
  ok('Không có YE_ID → tắt: không hỏi, lệnh trả tat', r.ok && !('ye' in r) && (await api(w, 'lt_ye', a, { a: 8, b: 8 })).error === 'tat' && (await api(w, 'lt_ye_seen', a)).error === 'tat' && !w.storage.keys('y').length, r);
  ok('lt_ping {ye} khi tắt', J((await w.wk.api({ action: 'lt_ping', ye: true })).ye) === J({ on: false }));
  const e = world(m, ses(N1, 20), { env: { YE_END: '2027-01-03' } }), t = await login(e, 'duc nam', '0001');
  ok('Qua ngày YE_END → thôi hỏi', !('ye' in await api(e, 'lt_pace', t)));
  ok('… phiếu gửi muộn vẫn nhận', (await api(e, 'lt_ye', t, { a: 9, b: 8 })).ok);
  const f = world(m, ses(N1, 20), { env: { YE_END: TODAY } });
  ok('Đúng ngày YE_END → vẫn hỏi', 'ye' in await api(f, 'lt_pace', await login(f, 'duc nam', '0001')));
}
{
  /* hai người trùng họ tên: đếm theo Mã KH, mỗi người một phiếu riêng */
  const w = world([mem('1', NX, '0900000011', 'B911DY', 30), mem('2', NX, '0900000022', 'B922DY', 30, 'Văn An')], ses(NX, 9, 'B911DY').concat(ses(NX, 3, 'B922DY')));
  const a = await login(w, 'ngoc khue', '0011'), b = await login(w, 'ngoc khue', '0022');
  ok('Trùng tên: người 9 buổi được hỏi, người 3 buổi thì chưa', a && b && 'ye' in await api(w, 'lt_pace', a) && !('ye' in await api(w, 'lt_pace', b)));
  await api(w, 'lt_ye', a, { a: 10, b: 9 }); await w.wk.idle();
  ok('Phiếu ghi đúng mã, đúng số buổi', w.rows().length === 1 && w.rows()[0][1] === 'B911DY' && w.rows()[0][6] === 9, w.rows());
}

console.log('\n== hỏi tới khi chấm, mỗi người một phiếu ==');
{
  const M = left => [mem('1', N1, '0900000001', 'B901DY', left)], w = world(M(30), ses(N1, 12)), a = await login(w, 'duc nam', '0001'), a2 = await login(w, 'duc nam', '0001', DEV2);
  ok('Hỏi lại khi cửa sổ chưa kịp hiện ra → vẫn được hỏi', 'ye' in await api(w, 'lt_pace', a) && 'ye' in await api(w, 'lt_pace', a));
  ok('lt_ye_seen → ok', (await api(w, 'lt_ye_seen', a)).ok);
  ok('… thấy mà chưa chấm → lần vào sau vẫn hỏi, máy khác cũng vậy', J((await api(w, 'lt_pace', a)).ye) === J({ coach: 'Mai' }) && 'ye' in await api(w, 'lt_pace', a2, {}, DEV2));
  await w.restart(); w.clock.now += 3 * 864e5;
  ok('… máy chủ khởi động lại, ba ngày sau → vẫn hỏi; mốc lần đầu thấy giữ nguyên', 'ye' in await api(w, 'lt_pace', a) && (await api(w, 'lt_ye_seen', a)).ok && w.clock.now - w.storage.m.get(w.storage.keys('y:')[0]).at >= 3 * 864e5 - 6e4);
  ok('… gia hạn sang Mã KH mới mà chưa chấm → vẫn hỏi', await (async () => { await w.members([mem('1', N1, '0900000001', 'B901DY', 0, '', '2026-12-30'), mem('9', N1, '0900000001', 'B999DY', 48)]); const y = 'ye' in await api(w, 'lt_pace', a); await w.members(M(30)); return y; })());
  ok('… chỉ mới thấy, chưa có dòng nào trên sheet', !w.rows().length);
  let r = await api(w, 'lt_ye', a, { a: 8, b: 7 }); await w.wk.idle();
  const row = w.rows()[0];
  ok('Chấm xong → một dòng đúng cột', r.ok && !r.dup && w.rows().length === 1 && Math.abs(row[0] - serial(w.clock.now)) < 1e-6 && J(row.slice(1, 7)) === J(['B901DY', N1, 'Hiền Mai', 8, 7, 12]) && String(row[7]).length > 8, row);
  ok('… từ đó không hỏi nữa, máy khác cũng không', !('ye' in await api(w, 'lt_pace', a)) && !('ye' in await api(w, 'lt_pace', a2, {}, DEV2)));
  r = await api(w, 'lt_ye', a, { a: 1, b: 1 }); const r2 = await api(w, 'lt_ye', a2, { a: 2, b: 2 }, DEV2); await w.wk.idle();
  ok('Gửi lại, đổi điểm, gửi từ máy khác → giữ phiếu đầu', r.ok && r.dup && r2.dup && w.rows().length === 1 && w.rows()[0][4] === 8, w.rows());
  await api(w, 'lt_ye_seen', a);
  ok('lt_ye_seen tới muộn không xoá điểm', w.storage.m.get(w.storage.keys('y:')[0]).a === 8);
  await w.restart();
  ok('Máy chủ khởi động lại → vẫn nhớ', !('ye' in await api(w, 'lt_pace', a)));
  await w.members([mem('1', N1, '0900000001', 'B901DY', 0, '', '2026-12-30'), mem('9', N1, '0900000001', 'B999DY', 48)]);
  ok('Gia hạn sang Mã KH mới → vẫn là người đó, không hỏi lại', !('ye' in await api(w, 'lt_pace', a)) && (await api(w, 'lt_ye', a, { a: 3, b: 3 })).dup, await api(w, 'lt_pace', a));
  w.clock.now += 200 * 864e5; await w.wk.purge();
  ok('Dọn bộ nhớ sau 200 ngày không xoá mốc', w.storage.keys('y:').length === 1);
}
{
  const w = world([mem('1', N1, '0900000001', 'B901DY', 30)], ses(N1, 12)), a = await login(w, 'duc nam', '0001');
  const rs = await Promise.all([api(w, 'lt_ye_seen', a), api(w, 'lt_ye', a, { a: 6, b: 6 }), api(w, 'lt_ye', a, { a: 6, b: 6 }), api(w, 'lt_ye_seen', a), api(w, 'lt_ye', a, { a: 6, b: 6 })]);
  await w.wk.idle();
  ok('Năm lệnh cùng lúc → một phiếu, điểm còn nguyên', rs.every(r => r.ok) && rs.filter(r => r.dup).length === 2 && w.rows().length === 1 && w.storage.m.get(w.storage.keys('y:')[0]).a === 6, [rs, w.rows()]);
}

console.log('\n== Google Sheets lỗi: không mất, không trùng ==');
for (const mode of ['before', 'after', 'status500', 'timeout', 'timeout_drop']) {
  const w = world([mem('1', N1, '0900000001', 'B901DY', 30)], ses(N1, 12)), a = await login(w, 'duc nam', '0001');
  w.fg.failWrite = mode;
  const r = await api(w, 'lt_ye', a, { a: 9, b: 10 }); await w.wk.idle();
  ok(mode + ': khách vẫn nhận ok ngay, phiếu còn trong hàng chờ', r.ok && w.storage.keys('yq:').length === 1, r);
  if (mode === 'after') await w.restart();                     /* DO bị dọn khỏi RAM giữa chừng */
  await new Promise(x => setTimeout(x, 320));
  await w.wk.tick();
  ok(mode + ': cron đưa lên đúng một dòng, hết hàng chờ', w.rows().length === 1 && w.rows()[0][4] === 9 && w.rows()[0][5] === 10 && !w.storage.keys('yq:').length, [w.rows(), w.storage.keys('yq:')]);
}
{
  const w = world([mem('1', N1, '0900000001', 'B901DY', 30), mem('2', N2, '0900000002', 'B902DY', 30, 'Khải Phan')], ses(N1, 12).concat(ses(N2, 12)));
  const a = await login(w, 'duc nam', '0001'), b = await login(w, 'minh tam', '0002');
  const sh = w.f.YE.getSheetByName('Customer'); sh.rows[0] = ['đổi hết tiêu đề'];
  await api(w, 'lt_ye', a, { a: 5, b: 5 }); w.clock.now += 1000; await api(w, 'lt_ye', b, { a: 6, b: 6 }); await w.wk.idle();
  let p = await w.wk.api({ action: 'lt_ping', ye: true });
  ok('Sheet bị đổi cột → không ghi bừa, lt_ping báo lỗi', sh.rows.length === 1 && p.ye.on && !p.ye.ok && w.storage.keys('yq:').length === 2, p);
  sh.rows[0] = YE.HEAD.slice(); await new Promise(x => setTimeout(x, 40)); await w.wk.tick();
  ok('Sửa lại tiêu đề → cả hai phiếu lên, đúng thứ tự chấm', J(w.rows().map(x => x[4])) === '[5,6]' && !w.storage.keys('yq:').length, w.rows());
  p = await w.wk.api({ action: 'lt_ping', ye: true });
  ok('lt_ping {ye} → on, ok, không còn chờ', J(p.ye) === J({ on: true, ok: true, wait: 0 }), p);
  const n = w.fg.calls.get; await w.wk.tick();
  ok('Không còn phiếu chờ → cron không gọi thêm file điểm', w.fg.calls.get - n <= 3 && !w.wk.yeWait);
  ok('Sheet Coach không bị đụng tới', w.f.YE.getSheetByName('Coach').rows.length === 1);
}

console.log('\n' + pass + ' đạt · ' + fail + ' trượt');
process.exit(fail ? 1 : 0);
