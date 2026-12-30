/* "Để B0DY kể về bạn" · lt_story (17/11): câu chuyện của CHÍNH hội viên đã xác minh, từ "nguồn câu chuyện" truyền vào máy chủ (deps.stories —
   bản thật từ 28/12: đọc thẳng các bảng đang có, phần "bản thật" dưới). Khách đang tập: ở bất kỳ đâu
   trong gói (chủ studio 29/12). Khách đã hết gói: tìm tên + 4 số cuối → state "ended", lt_story luôn trả (không asOf).
   Chỉ trường của dạng v2 ra trình duyệt · tên / tên gọi từ MEMBERS · nguồn lỗi → story null. Chạy: node test/story.mjs */
import { createRequire } from 'module';
import { BookingCore } from '../src/booking.js';
import * as C from '../src/core.js';
import { indexStory, storyFacts, isBodyweight } from '../src/story.js';
import { FakeGoogle, FakeStorage, fakeServiceAccount } from './fake_google.mjs';
import { STORIES, SAMPLE } from '../../qc-ke.js';
const require = createRequire(import.meta.url);
const { Spreadsheet, dateIn } = require('../../test/gas_env.js');
const KE = require('../../ke-core.js');

let pass = 0, fail = 0;
function ok(label, cond, extra) {
  if (cond) { pass++; console.log('  PASS  ' + label); }
  else { fail++; console.log('  FAIL  ' + label + (extra !== undefined ? '  -> ' + JSON.stringify(extra).slice(0, 500) : '')); }
}
const LA = 'America/Los_Angeles', VN = 'Asia/Ho_Chi_Minh';
const d = iso => dateIn(LA, iso);
const vn = (iso, hm) => dateIn(VN, iso, hm).getTime();
const SA = fakeServiceAccount();
const SECRET = 'bimat-chi-dung-cho-test-khong-phai-that-0123456789';
const DEV = 'devSTORYSTORYSTORY1', DEV2 = 'devSTORYSTORYSTORY2';
/* hội viên bịa (B9xx như các test khác) */
/* B901DY Đức Nam còn 20 buổi · B902DY Minh Tâm · B903DY Thu Hà còn 3 buổi · B904DY Gia Bảo hết hạn 25.10 (trong tuần 43)
   · B905DY Văn Lộc hết buổi (đã hết gói) · B906DY Ngọc Diệp hết hạn 01.10 còn 3 buổi (đã hết gói) — hội viên bịa (B9xx như các test khác) */
function files() {
  const H = ['', '#', 'Tên', 'Gói', 'Số buổi', 'Loại', 'Coach', 'SĐT', 'Còn lại', 'Ngày bắt đầu', 'Ngày hết hạn', 'Mã KH', 'Khung giờ'];
  const mem = (no, name, coach, phone, code, left, exp) => ['', no, name, '24 buổi', 24, '1:1', coach, phone, left == null ? 20 : left, d('2026-08-01'), d(exp || '2027-01-01'), code, 'Toàn thời gian'];
  const ba = {
    MEMBERS: [H, mem('1', 'Hoàng Đức Nam', 'Quyết Hán', '0900000001', 'B901DY'), mem('2', 'Phạm Minh Tâm', 'Hiền Mai', '0900000002', 'B902DY'),
      mem('3', 'Lê Thu Hà', 'Quyết Hán', '0900000003', 'B903DY', 3), mem('4', 'Đỗ Gia Bảo', 'Quyết Hán', '0900000004', 'B904DY', 9, '2026-10-25'),
      mem('5', 'Vũ Văn Lộc', 'Hiền Mai', '0900000005', 'B905DY', 0), mem('6', 'Trần Ngọc Diệp', 'Quyết Hán', '0900000006', 'B906DY', 3, '2026-10-01')],
    'SESSION LOG': [['', '#', 'Ngày', 'Học viên', 'Trạng thái']], TRIAL: [['', '#', 'Ngày hẹn', 'Giờ hẹn', 'Họ tên', 'Trạng thái']],
    B0B: [['', 'LÝ DO ĐÓNG CỬA', 'NGÀY']], ' ⚙️ 2': [['', 'Sức chứa tối đa / khung', 4]]
  };
  const head = ['Mã phiếu', 'Bản', 'Tuần', 'Ngày', 'Thứ', 'Giờ', 'Hội viên', 'Tên ngắn', 'Coach', 'Loại', 'Trạng thái', 'Thao tác', 'Ghi chú', 'Lúc ghi', 'Mã yêu cầu', 'Mã KH', '_hiển thị'];
  const out = { 'Sổ đặt lịch': [[], [], [], [''].concat(head)], '_dữ liệu': [['', 4], ['', ''], [], []] };
  return { BA: new Spreadsheet('BA', LA, ba), OUT: new Spreadsheet('OUT', 'Asia/Saigon', out) };
}
/** src: Mã KH → {ver, data} | hàm (person, info) → … | null (không có nguồn — như bản thật hiện nay). Ghi lại mọi lượt hỏi nguồn. */
function world(src) {
  const clock = { now: vn('2026-10-18', '07:00') }, f = files(), fg = new FakeGoogle(f, { publicKey: SA.publicKey }), storage = new FakeStorage(), asked = [];
  const stories = src === null ? undefined : async (person, info) => {
    asked.push({ key: person.key, ended: info.ended });
    if (typeof src === 'function') return src(person, info);
    return src[person.key] || null;
  };
  const wk = new BookingCore({ storage, env: { BA_ID: 'BA', OUT_ID: 'OUT', SA_JSON: SA.saJson, LT_SECRET: SECRET }, fetch: fg.fetch, now: () => clock.now, opts: { FLUSH_MS: 1 }, log: () => {}, stories });
  return { clock, f, fg, wk, asked };
}
async function login(wk, q, pin, dev) {
  const f = await wk.api({ action: 'lt_find', q: q, dev: dev || DEV });
  const r = await wk.api({ action: 'lt_verify', id: f.results[0].id, pin: pin, remember: true, dev: dev || DEV });
  return { tok: r.tok, id: f.results[0].id };
}
const src = (data, ver) => ({ ver: ver == null ? '2026-10-18' : ver, data: data });
const story = (w, tok, dev) => w.wk.api({ action: 'lt_story', tok: tok, dev: dev || DEV });

console.log('\n== không có nguồn (chưa đặt CUST_ID) ==');
{
  const w = world(null), s = await login(w.wk, 'gia bao', '0004');
  const r = await story(w, s.tok);
  ok('Không có nguồn câu chuyện → ok, story null (trang không hiện thẻ)', r.ok === true && r.story === null, r);
}

console.log('\n== khách đang tập: ở bất kỳ đâu trong gói ==');
{
  const w = world({ B901DY: src(SAMPLE('Nam')), B904DY: src(SAMPLE('Bảo')) });
  const nam = await login(w.wk, 'duc nam', '0001'), bao = await login(w.wk, 'gia bao', '0004', DEV2), ha = await login(w.wk, 'thu ha', '0003', 'devSTORYSTORYSTORY3');
  let r = await story(w, nam.tok);
  ok('Còn 20 buổi, giữa gói, chưa đặt buổi nào → có câu chuyện, ended false', r.ok && r.story && r.story.v === 2 && r.story.sessions.length === 86 && r.ended === false && r.why === undefined, r);
  ok('… nguồn được hỏi đúng người, ended false', w.asked.length === 1 && w.asked[0].key === 'B901DY' && w.asked[0].ended === false, w.asked);
  r = await story(w, bao.tok, DEV2);
  ok('Gói hết hạn trong tuần → có câu chuyện như cũ', r.ok && r.story && r.story.sessions.length === 86 && r.ended === false, r);
  r = await story(w, ha.tok, 'devSTORYSTORYSTORY3');
  ok('Người không có dữ liệu → story null', r.ok && r.story === null, r);
}

console.log('\n== khách đã hết gói: vào thẳng hành trình ==');
{
  const loc = Object.assign({ coach: 'Hiền Mai', name: 'Tên Giả Trong Dữ Liệu', call: 'X', asOf: '2026-12-31', phone: '0900000005', secret: 'x' }, SAMPLE('Lộc'), { closing: 'Hẹn Lộc ở chương sau.' });
  const w = world({ B905DY: src(loc, 'hd-2026-08') });
  const f = await w.wk.api({ action: 'lt_find', q: 'van loc', dev: DEV });
  const v = await w.wk.api({ action: 'lt_verify', id: f.results[0].id, pin: '0005', remember: true, dev: DEV });
  ok('Tìm thấy + 4 số cuối → state ended', f.results.length === 1 && v.ok && v.ended === true && !!v.tok, v);
  const r = await story(w, v.tok);
  ok('lt_story → có câu chuyện, ended: true (như khách đang tập)', r.ok && r.ended === true && r.story && r.story.sessions.length === 86, r);
  ok('… tên từ MEMBERS ("Văn Lộc"), tên gọi lạ bị bỏ, coach theo dữ liệu, code / id / ver', r.story.name === 'Văn Lộc' && r.story.call === '' && r.story.coach === 'Hiền Mai' &&
     r.story.code === 'B905DY' && r.story.id === f.results[0].id && r.story.ver === 'hd-2026-08', [r.story.name, r.story.call, r.story.coach, r.story.code, r.story.ver]);
  ok('… bỏ asOf (kể tới buổi cuối) · có câu kết · chỉ trường dạng v2 (phone / secret không ra)', !('asOf' in r.story) && r.story.closing === 'Hẹn Lộc ở chương sau.' &&
     Object.keys(r.story).sort().join(',') === 'body,call,closing,coach,code,ended,goals,id,lifts,load,name,note,pullup,room,sessions,v,ver' && r.story.ended === true, Object.keys(r.story));
  const M = KE.derive(r.story), L = KE.script(M, { state: 'ended' });
  ok('… trang dựng được: kể tới 16.10, màn cuối = câu kết', M && M.asOf === '2026-10-16' && L[L.length - 1].id === 'end', M && [M.asOf, L.map(x => x.id).slice(-2)]);
  ok('… nguồn được hỏi đúng người, đúng cờ ended', w.asked.length === 1 && w.asked[0].key === 'B905DY' && w.asked[0].ended === true, w.asked);
  const w2 = world({}), f2 = await w2.wk.api({ action: 'lt_find', q: 'ngoc diep', dev: DEV });
  const v2 = await w2.wk.api({ action: 'lt_verify', id: f2.results[0].id, pin: '0006', dev: DEV });
  const r2 = await story(w2, v2.tok);
  ok('Hết hạn còn 3 buổi, nguồn không có câu chuyện → ended, story null (trang: màn "gói đã kết thúc")', v2.ended === true && v2.me.left === 3 && r2.ok && r2.story === null && r2.ended === true, [v2, r2]);
}

console.log('\n== đúng người · dữ liệu hỏng · nguồn lỗi ==');
{
  const w = world({ B904DY: src(SAMPLE('Bảo')) }), a = await login(w.wk, 'gia bao', '0004'), b = await login(w.wk, 'minh tam', '0002', DEV2);
  let r = await story(w, b.tok, DEV2);
  ok('Hội viên khác (không có câu chuyện) → null, không thấy câu chuyện người khác', r.ok && r.story === null);
  r = await w.wk.api({ action: 'lt_story', tok: a.tok, dev: DEV2 });
  ok('Mã nhớ máy của máy khác → het_phien', r.ok === false && r.error === 'het_phien');
  r = await w.wk.api({ action: 'lt_story', dev: DEV });
  ok('Không có mã nhớ máy → het_phien', r.ok === false && r.error === 'het_phien');
  r = await w.wk.api({ action: 'lt_story', tok: a.tok });
  ok('Không có mã máy → thieu_may', r.ok === false && r.error === 'thieu_may');
  for (const [label, data] of [['dạng v1', Object.assign(SAMPLE('Bảo'), { v: 1 })], ['không phải object', '{"v":2}'], ['mảng', [SAMPLE('Bảo')]], ['null', null]]) {
    const wx = world({ B904DY: src(data) }), sx = await login(wx.wk, 'gia bao', '0004');
    const rx = await story(wx, sx.tok);
    ok('Dữ liệu ' + label + ' → null', rx.ok && rx.story === null, rx.story && Object.keys(rx.story));
  }
  const we = world(() => { throw new Error('nguon_hong'); }), se = await login(we.wk, 'gia bao', '0004');
  r = await story(we, se.tok);
  ok('Nguồn câu chuyện lỗi → ok, story null (trang không hiện thẻ, không lỗi hệ thống)', r.ok === true && r.story === null, r);
  const wv = world({ B904DY: { data: SAMPLE('Bảo') } }), sv = await login(wv.wk, 'gia bao', '0004');
  r = await story(wv, sv.tok);
  ok('Nguồn không ghi phiên bản → phiên bản = ngày bắt đầu gói (một chương / hợp đồng)', r.story && r.story.ver === '2026-08-01', r.story && r.story.ver);
  const w3 = world({ B904DY: src(Object.assign({ call: 'Gia Bảo' }, SAMPLE('Bảo'))) }), s3 = await login(w3.wk, 'gia bao', '0004');
  ok('Tên gọi trong dữ liệu là một phần của tên → giữ', (await story(w3, s3.tok)).story.call === 'Gia Bảo');
}

console.log('\n== bản thật: đọc thẳng SESSION LOG + logbook + sổ đặt lịch (CUST_ID) ==');
{
  /* Gia Bảo (B904DY): 16 buổi T2 + T4 từ 10.08, giờ: 6 buổi có khung giờ, 9 buổi chỉ có giờ ký app, buổi cuối lấy giờ từ sổ · Minh Tâm lẫn vào giữa */
  const mk = opts => {
    const f = files(), SL = [['', '#', 'Ngày', 'Khung giờ', 'Học viên', 'Trạng thái', 'Ký điện tử', 'Mã KH']], days = [];
    for (let w = 0; w < 9; w++) for (const k of [0, 2]) { const x = C.addDays('2026-08-10', w * 7 + k); if (x <= '2026-10-14' && days.length < 16) days.push(x); }
    days.forEach((x, i) => {
      SL.push(['', '', d(x), i < 6 ? '18:00–19:00' : '', 'Đỗ Gia Bảo', 'Đã tập', i >= 6 && i < 15 ? 'app 18:0' + (i % 10) + ' · ký: Hán' : '', i % 3 ? 'B904DY' : '']);   /* thiếu mã → nối bằng tên */
      SL.push(['', '', d(x), '07:00', 'Phạm Minh Tâm', i % 2 ? 'Đã tập' : 'Vắng', '', 'B902DY']);
    });
    SL.push(['', '', d('2026-10-15'), '18:00', 'Đỗ Gia Bảo', 'Vắng', '', 'B904DY']);
    const HL = ['id', 'Ghi lúc', 'Ngày', 'Khách', 'Buổi #', 'Loại', 'Buổi tập', 'Bài tập', 'Set #', 'KG', 'REP', 'Đạt', 'Bài chính', 'Chỉ số', 'Giá trị', 'Form', 'Ghi chú', 'Coach', 'Mã KH'];
    const L = (x, ten, loai, bai, kg, rep, m, v, ma, note) => ['x', '', x, ten, '', loai, '', bai, '', kg, rep, '', '', m, v, '', note || '', 'Quyết Hán', ma];
    const T1 = [HL], T2 = [HL];
    days.slice(-6).forEach((x, i) => { T1.push(L(x, 'Đỗ Gia Bảo', 'SET', 'Back Squat (Barbell)', 40 + i * 4, 10, '', '', 'B904DY', 'đau gối trái, để ý'), L(x, 'Đỗ Gia Bảo', 'SET', 'Row', i % 2 ? 10 : 47.5, 10, '', '', 'B904DY')); });
    T1.push(L(days[0], 'Đỗ Gia Bảo', 'SET', 'Bench', 6000, 10, '', '', 'B904DY'), L('2026-08-12', 'Đỗ Gia Bảo', 'ĐO', '', '', '', 'waist', 88, 'B904DY'));
    T2.push(L('2026-10-10', 'Đỗ Gia Bảo', 'ĐO', '', '', '', 'waist', 84, 'B904DY'), L('2026-10-10', 'Phạm Minh Tâm', 'ĐO', '', '', '', 'waist', 60, 'B902DY'), L('2026-08-12', 'Đỗ Gia Bảo', 'MỤC TIÊU', '', '', '', 'waist', 82, 'B904DY'));
    const cust = { 'Khách của Quyết Hán': T1, 'Khách của Hiền Mai': opts && opts.badTab ? [['id', 'Ngày gì đó']] : T2, 'Cấu hình': [['x']], 'Tổng hợp bài': [['Ngày', 'Khách', 'Bài tập', 'KG', 'REP', 'Khối lượng'], [days[3], 'Đỗ Gia Bảo', 'Deadlift', 60, 8, 1440]] };
    const ba = {}; f.BA.getSheets().forEach(sh => { ba[sh.getName()] = sh.rows; }); ba['SESSION LOG'] = SL;
    const led = ['', 'P1', 1, '2026-W42', d(days[15]), 'T4', '18:00', 'Đỗ Gia Bảo', '', 'Quyết Hán', '1:1', 'Đã đặt', 'Đặt', '', '', 'ridthatthat', 'B904DY', ''];
    const o = {}; f.OUT.getSheets().forEach(sh => { o[sh.getName()] = sh.rows; }); o['Sổ đặt lịch'].push(led);
    const g = { BA: new Spreadsheet('BA', LA, ba), OUT: new Spreadsheet('OUT', 'Asia/Saigon', o), CUST: new Spreadsheet('CUST', 'Asia/Saigon', cust) };
    const clock = { now: vn('2026-10-18', '07:00') }, fg = new FakeGoogle(g, { publicKey: SA.publicKey }), storage = new FakeStorage(), logs = [];
    const wk = new BookingCore({ storage, env: { BA_ID: 'BA', OUT_ID: 'OUT', CUST_ID: 'CUST', SA_JSON: SA.saJson, LT_SECRET: SECRET }, fetch: (u, i) => fg.custDown && /CUST/.test(String(u)) ? Promise.resolve(new Response('x', { status: 503 })) : fg.fetch(u, i),
      now: () => clock.now, opts: { FLUSH_MS: 1, STORY_FAIL_SKIP: 0 }, log: x => logs.push(x) });
    return { clock, fg, wk, logs, days, storage };
  };
  const w = mk(), s = await login(w.wk, 'gia bao', '0004'); let r = await story(w, s.tok);
  ok('Câu chuyện dựng từ các bảng đang có', r.ok && r.story && r.story.v === 2 && r.story.sessions.length === 16, r.story && r.story.sessions);
  const st = r.story || { sessions: [], load: {}, lifts: [], body: [], goals: [] };
  ok('… chỉ buổi "Đã tập" của chính mình (nối bằng Mã KH, thiếu mã thì bằng tên), không lẫn khách khác, không tính "Vắng"', st.sessions.map(x => x[0]).join() === w.days.join(), st.sessions);
  ok('… giờ: khung giờ → sổ đặt lịch → giờ ký app', st.sessions.every(x => x[1] === 18), st.sessions.map(x => x[1]));
  ok('… tạ theo ngày từ logbook + "Tổng hợp bài"; 6000 kg gõ nhầm bị bỏ', Object.keys(st.load).length === 7 && st.load[w.days[3]] === 1440 && !st.load[w.days[0]], st.load);
  ok('… mức tạ: tên gọn, đầu → cao nhất, số buổi; bài nhảy 47,5 ↔ 10 kg bị bỏ', st.lifts.length === 1 && JSON.stringify(st.lifts[0]) === JSON.stringify({ name: 'Back Squat', from: 40, to: 60, n: 6, d0: w.days[10], fr: 10, tr: 10 }), st.lifts);
  ok('… số đo gộp từ hai tab coach (khách đổi coach)', JSON.stringify(st.body) === '[{"d":"2026-08-12","waist":88},{"d":"2026-10-10","waist":84}]', st.body);
  ok('… ghi chú nội bộ của coach KHÔNG ra trình duyệt', JSON.stringify(r).indexOf('đau gối') < 0 && JSON.stringify(r).indexOf('0900000004') < 0);
  const M = KE.derive(st); ok('… trang kể được, đủ 5 màn chính', M && M.core.length === 5, M && M.core);
  const n0 = w.fg.calls.get; await story(w, s.tok); await w.wk.idle();
  ok('Hỏi lại trong 10 phút → không đọc Google thêm cho câu chuyện', w.fg.calls.get === n0, [n0, w.fg.calls.get]);
  ok('Chưa mở lần nào → seen null', r.seen === null);
  const a1 = await w.wk.api({ action: 'lt_story_seen', tok: s.tok, dev: DEV, ver: r.story.ver }); r = await story(w, s.tok);
  ok('lt_story_seen → từ đó seen có phiên bản vừa mở', a1.ok && r.seen && r.seen.ver === r.story.ver, [a1, r.seen]);
  const s2 = await login(w.wk, 'gia bao', '0004', DEV2); r = await story(w, s2.tok, DEV2);
  ok('… trên máy khác cũng vậy (nhớ theo người)', !!r.seen && r.seen.ver === '2026-08-01', r.seen);
  ok('… mã nhớ máy sai → het_phien, không ghi gì', (await w.wk.api({ action: 'lt_story_seen', tok: 'x', dev: DEV })).error === 'het_phien');
  const h = await w.wk.api({ action: 'lt_ping', story: true });
  ok('lt_ping {story: true} → nguồn đọc được, chỉ tỉ lệ, không tên / số đếm', h.ok && JSON.stringify(h.story) === JSON.stringify({ on: true, ok: true, sessionLog: 100, logbook: 100, bad: [] }), h.story);
  ok('… lt_ping thường không kèm phần này · chưa đặt CUST_ID → on: false', (await w.wk.api({ action: 'lt_ping' })).story === undefined && (await world(null).wk.api({ action: 'lt_ping', story: true })).story.on === false);
  w.fg.custDown = true; w.clock.now += 11 * 60e3; r = await story(w, s.tok);
  ok('File Customer database lỗi → dùng bản đã đọc', r.ok && r.story && r.story.sessions.length === 16 && w.logs.some(x => x.ev === 'story_dung_ban_cu'), r);
  w.clock.now += 7 * 3600e3; r = await story(w, s.tok);
  ok('… bản cũ quá 6 giờ → story null, trang đặt lịch vẫn chạy', r.ok && r.story === null && (await w.wk.api({ action: 'lt_boot', tok: s.tok, dev: DEV })).ok, r);
  const w2 = mk({ badTab: true }), t2 = await login(w2.wk, 'gia bao', '0004'); r = await story(w2, t2.tok);
  ok('Một tab coach bị đổi cột → bỏ tab đó (có ghi nhật ký), phần còn lại vẫn kể', r.story && r.story.body.length === 1 && w2.logs.some(x => x.ev === 'story_bang_doi_cot'), [r.story && r.story.body, w2.logs]);
  const h2 = (await w2.wk.api({ action: 'lt_ping', story: true })).story;
  ok('… lt_ping {story: true} báo đúng bảng hỏng', h2.ok === false && h2.bad.length === 1, h2);
}

console.log('\n== Mức tạ kèm số rep · bài bodyweight ==');
{
  const H = ['Ngày', 'Khách', 'Loại', 'Bài tập', 'KG', 'REP', 'Đạt', 'Chỉ số', 'Giá trị', 'Mã KH'], D = ['2026-09-01', '2026-09-08', '2026-09-15', '2026-09-22'];
  const ses = [['Ngày', 'Khung giờ', 'Học viên', 'Trạng thái', 'Ký điện tử', 'Mã KH']].concat(D.map(x => [x, '18:00', 'Đỗ Gia Bảo', 'Đã tập', '', 'B904DY']));
  const L = [{ key: 'k', name: 'Đỗ Gia Bảo', codes: ['B904DY'] }]; L.alias = { B904DY: 'k', ['#' + C.nameKey('Đỗ Gia Bảo')]: 'k' };
  const run = (sets, sum) => { const S = indexStory({ sessionLog: ses, coachTabs: [[H].concat(sets.map(s => [D[s[0]], 'Đỗ Gia Bảo', 'SET', s[1], s[2], s[3], s[4] === undefined ? 1 : s[4], '', '', 'B904DY']))], summary: sum || [] }, [], L);
    return storyFacts('k', S, '2026-10-01', false) || {}; };
  const one = (r, n) => (r.lifts || []).find(l => l.name === n);
  let r = run([[0, 'Deadlift', 60, 8], [0, 'Deadlift', 60, 10], [1, 'Deadlift', 80, 5], [2, 'Deadlift', 100, 2], [2, 'Deadlift', 100, 3], [3, 'Deadlift', 100, 1]]), l = one(r, 'Deadlift');
  ok('mức cao nhất đi với số rep NHIỀU NHẤT đã làm ở mức đó (100 kg × 3), mức đầu cũng vậy (60 kg × 10)', l && l.from === 60 && l.fr === 10 && l.to === 100 && l.tr === 3, l);
  r = run([[0, 'Deadlift', 60, 8], [1, 'Deadlift', 80, 5], [2, 'Deadlift', 90, 3], [2, 'Deadlift', 110, 3, 0]]); l = one(r, 'Deadlift');
  ok('… set Chưa đạt (110 kg) không phải mức tạ cao nhất', l && l.to === 90 && l.tr === 3, l);
  r = run([[2, 'Deadlift', 80, 5], [3, 'Deadlift', 90, 4]], [['Ngày', 'Khách', 'Bài tập', 'KG', 'REP', 'Đạt', 'Khối lượng'], [D[0], 'Đỗ Gia Bảo', 'Deadlift', 60, 12, 1, 1440]]); l = one(r, 'Deadlift');
  ok('… ngày đã lưu trữ ("Tổng hợp bài") cũng có số rep', l && l.from === 60 && l.fr === 12 && l.to === 90 && l.tr === 4 && l.n === 3, l);
  r = run([[0, 'Dip', 67.5, 5], [0, 'Dip', 72.5, 3], [1, 'Dip', 0, 12], [2, 'Dip', 5, 10], [3, 'Dip', 20, 6], [3, 'Dip', 20, 8]]); l = one(r, 'Dip');
  ok('dip: gõ cả cân nặng (67,5 · 72,5) bị bỏ, 0 = bodyweight, tạ thêm cao nhất 20 kg × 8', l && l.from === 0 && l.fr === 12 && l.to === 20 && l.tr === 8 && l.n === 3 && l.bw === true, l);
  ok('… số tấn chỉ tính tạ thêm', JSON.stringify(r.load) === JSON.stringify({ [D[2]]: 50, [D[3]]: 280 }), r.load);
  r = run([[0, 'Push-Up', 0, 10], [1, 'Push-Up', 0, 12], [2, 'Push-Up', 0, 15]]); ok('… chỉ tập bodyweight, chưa treo tạ → không có mức tạ để kể', !one(r, 'Push-Up'), r.lifts);
  r = run([[0, 'BB Back Squat', 60, 5], [1, 'BB Back Squat', 0, 5], [2, 'BB Back Squat', 70, 5], [3, 'BB Back Squat', 80, 5]]); l = one(r, 'BB Back Squat');
  ok('… bài tạ thường: 0 kg vẫn là chưa ghi, 80 kg không bị coi là gõ nhầm', l && l.n === 3 && l.to === 80 && !l.bw, l);
  r = run([], [['Ngày', 'Khách', 'Bài tập', 'KG', 'REP', 'Đạt', 'Khối lượng'], [D[0], 'Đỗ Gia Bảo', 'Chin-Up (Wide Pronated Grip)', 85, 3, 1, 7755]]);
  ok('… số gõ nhầm trong "Tổng hợp bài" cũng không vào số tấn', !Object.keys(r.load || {}).length, r.load);
  /* 30/12: dòng coach gõ mất số, B0DY điền số ước tính (Ghi chú "Ước tính …"): số tấn vẫn cộng, mức tạ thì không kể */
  const est = (sets, sum) => { const S = indexStory({ sessionLog: ses, coachTabs: [[H.concat('Ghi chú')].concat(sets.map(s => [D[s[0]], 'Đỗ Gia Bảo', 'SET', s[1], s[2], s[3], 1, '', '', 'B904DY', s[4] || '']))], summary: sum || [] }, [], L);
    return storyFacts('k', S, '2026-10-01', false) || {}; };
  r = est([[0, 'Row', 20, 10, 'Ước tính 30/12: số gốc 57,5'], [1, 'Row', 40, 8], [2, 'Row', 45, 8, 'đổi tay nắm'], [3, 'Row', 50, 6, 'Sửa 30/12: gõ thừa']]); l = one(r, 'Row');
  ok('dòng "Ước tính" không bao giờ là mức tạ đầu, ghi chú khác vẫn tính (40 kg × 8 → 50 kg × 6)', l && l.from === 40 && l.fr === 8 && l.to === 50 && l.tr === 6 && l.n === 3 && l.d0 === D[1], l);
  ok('… số tấn vẫn cộng dòng ước tính', r.load[D[0]] === 200 && r.load[D[1]] === 320, r.load);
  r = est([[0, 'Row', 40, 8], [1, 'Row', 42.5, 8], [2, 'Row', 45, 8], [3, 'Row', 60, 6, 'ƯỚC TÍNH 30/12']]); l = one(r, 'Row');
  ok('… cũng không bao giờ là mức cao nhất', l && l.to === 45 && l.n === 3, l);
  r = est([[0, 'Row', 40, 8], [1, 'Row', 42.5, 8], [2, 'Row', 60, 8, 'Ước tính 30/12']]); ok('… còn dưới 3 buổi ghi thật → không kể bài đó', !one(r, 'Row'), r.lifts);
  r = est([[0, 'Row', 30, 8, 'Ước tính 30/12'], [1, 'Row', 40, 8], [2, 'Row', 42.5, 8], [3, 'Row', 45, 8]], [['Ngày', 'Khách', 'Bài tập', 'KG', 'REP', 'Đạt', 'Khối lượng'], [D[0], 'Đỗ Gia Bảo', 'Row', 30, 8, 1, 720]]); l = one(r, 'Row');
  ok('… "Tổng hợp bài" chép lại dòng ước tính đó cũng không thành mức tạ', l && l.from === 40 && l.n === 3 && r.load[D[0]] === 720, [l, r.load]);
  /* 30/12: hai khách trùng tên, khác coach — "Tổng hợp bài" chỉ có tên + coach (đầu tháng app coach chuyển tháng cũ sang đó) */
  const L2 = [{ key: 'k1', name: 'Đỗ Gia Bảo' }]; L2.alias = { B904DY: 'k1' }; Object.defineProperty(L2, 'ended', { value: Object.defineProperty([], 'alias', { value: { B907DY: 'k2' } }) });
  const H2 = H.concat('Coach'), tab = (ma, co, kg) => [H2].concat([2, 3].map(i => [D[i], 'Đỗ Gia Bảo', 'SET', 'Row', kg + i, 8, 1, '', '', ma, co]));
  const HS = ['Ngày', 'Khách', 'Bài tập', 'KG', 'REP', 'Đạt', 'Khối lượng', 'Coach'], sum2 = [HS, [D[0], 'Đỗ Gia Bảo', 'Row', 30, 8, 1, 240, 'Quyết Hán'], [D[0], 'Đỗ Gia Bảo', 'Row', 10, 8, 1, 80, 'Hiền Mai (thử việc)'], [D[1], 'Đỗ Gia Bảo', 'Row', 99, 8, 1, 792, 'Bích Ngọc']];
  const two = (t1, t2) => { const S = indexStory({ sessionLog: [ses[0]].concat(D.map(x => [x, '18:00', 'Đỗ Gia Bảo', 'Đã tập', '', 'B904DY']), D.map(x => [x, '19:00', 'Đỗ Gia Bảo', 'Đã tập', '', 'B907DY'])), coachTabs: [t1, t2], summary: sum2 }, [], L2); return ['k1', 'k2'].map(k => storyFacts(k, S, '2026-10-01', false)); };
  let q = two(tab('B904DY', 'Quyết Hán', 40), tab('B907DY', 'Hiền Mai', 15));
  ok('hai khách trùng tên khác coach: số đã lưu trữ về đúng từng người, coach lạ thì bỏ', one(q[0], 'Row') && one(q[0], 'Row').from === 30 && q[0].load[D[0]] === 240 && one(q[1], 'Row') && one(q[1], 'Row').from === 10 && q[1].load[D[0]] === 80 && !q[0].load[D[1]] && !q[1].load[D[1]], q.map(x => [x.lifts, x.load]));
  q = two(tab('B904DY', 'Quyết Hán', 40), tab('B907DY', 'Quyết Hán', 15));
  ok('… trùng cả coach → không đoán, không cộng cho ai', !q[0].load[D[0]] && !q[1].load[D[0]], q.map(x => x.load));
  ok('nhận bài bodyweight theo tên', ['Dip', 'Push-Up', 'Incline Push-Up', 'Weighted Push-Up', 'Chin-Up (Medium Neutral Grip)', 'Pull-Up', 'Hanging Leg Raise', 'Ring Push-Up', 'Nordic Hamstring Curl'].every(isBodyweight) &&
     !['Soleus Push-Up', 'BB Back Squat', 'Lat Pulldown (Neutral Grip)', 'DB Bulgarian Split Squat', 'Johnson Calf Raise', 'Spoto Press'].some(isBodyweight));
}

console.log('\n== QC: dữ liệu giả hợp lệ ==');
{
  Object.keys(STORIES).forEach(k => {
    ok('QC ' + k + ' · dạng v2, kể được', STORIES[k][2].v === 2 && !!KE.derive(Object.assign({ name: 'Tên Thử', coach: 'Coach' }, STORIES[k][2])));
  });
}

console.log('\n' + pass + ' PASS, ' + fail + ' FAIL');
process.exit(fail ? 1 : 0);
