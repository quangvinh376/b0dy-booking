/* Kịch bản luật "mỗi coach một suất mỗi khung" (chủ studio chốt 18/10 11:52) và ghép lớp 1:2 (chốt 18/10 14:13: khung ghép
   09 · 11 · 15 · 17 · 19, thấy tên bạn tập, mời bạn cùng coach, dời buổi đang lẻ vào cặp không tính lượt đổi) — dùng chung cho
   test/gas_lt.js (Apps Script giả) và worker/test/parity.mjs (Apps Script + Worker, so từng phản hồi). Dữ liệu bịa của baSheets()
   trong hai file đó:
   Quyết: H. Đức Nam 1:1 · K. Thứ Một 1:1 · Ngọc Nam 1:2 · K. Cặp Một 1:2 · K. Cặp Hai 1:2
   Mai: K. Thứ Hai 1:1 · T. T. Mỹ Linh 1:2 (hết hạn 21.10) · Khải: K. Thứ Ba 1:1 · Lâm: K. Thứ Tư 1:1 · Ngọc: P. Thị Hà 1:1 (từ 21.10)
   h = { setup(now, opts), call(t, body), login(t, q, pin), logRows(t), ok(label, cond, extra), rid(), vn(iso, hm) } — call / login
   có thể đồng bộ (Apps Script giả) hoặc trả Promise (parity): mọi chỗ đều await. */
'use strict';
const { dateIn } = require('./gas_env');

/* Tab "Lịch coach" giả (mục 18): lưới giờ × T2 … CN của từng coach. on(i, h): i = 0 (T2) … 6 (CN). timeCells: ô giờ là giá trị giờ
   (như khi gõ tay "14:00" vào ô định dạng tự động) thay vì chữ. */
const HRS = [6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20], DAYS7 = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
/* lưới Lịch coach 31/10 → 07/12 (có 12:00, chưa có hàng 13:00 — giờ nghỉ trưa cũ): khối thiếu hàng 13:00 = coach nghỉ 13:00 */
const HRS_14 = [6, 7, 8, 9, 10, 11, 12, 14, 15, 16, 17, 18, 19, 20];
/* lưới Lịch coach trước 31/10 (chưa có hàng 12:00) — tab thật trước khi thêm hàng */
const HRS_OLD = [6, 7, 8, 9, 10, 11, 14, 15, 16, 17, 18, 19, 20];
const hh = h => (h < 10 ? '0' : '') + h + ':00';
function grid(name, on, timeCells, hrs) {
  return [['', name].concat(DAYS7)].concat((hrs || HRS).map(h => ['', timeCells ? dateIn('Asia/Saigon', '1899-12-30', hh(h)) : hh(h)].concat(DAYS7.map((_, i) => on(i, h)))));
}
const SCHED = [['', '— LỊCH COACH'], ['', 'Tick = coach nhận khách giờ đó'], []]
  .concat(grid('Quyết Hán', (i, h) => i === 6 ? h >= 8 && h <= 11 : i === 1 ? false : !(i === 2 && h === 6)), [[]],
          grid('Hiền Mai (giai đoạn 1)', (i, h) => i < 6 && h >= 14, true), [[]],
          [['', 'Khải Phan', 'T2', 'T3', 'T4']]);   /* hàng tiêu đề thiếu thứ → không phải lưới: Khải theo mặc định */

async function coachCases(h) {
  const { setup, call, login, logRows, ok, rid, vn } = h;
  const W = '2026-W43';
  const book = (t, s, picks) => call(t, { action: 'lt_book', tok: s.tok, rid: rid(), week: W, picks: picks.map(p => ({ date: p[0], h: p[1] })) });
  const change = (t, s, from, to) => call(t, { action: 'lt_change', tok: s.tok, rid: rid(), week: W, from: { date: from[0], h: from[1] }, to: { date: to[0], h: to[1] } });
  const invite = (t, s, slot, id, r0) => call(t, { action: 'lt_invite', tok: s.tok, rid: r0 || rid(), week: W, date: slot[0], h: slot[1], to: id });
  const decline = (t, s, slot) => call(t, { action: 'lt_decline', tok: s.tok, rid: rid(), week: W, date: slot[0], h: slot[1] });
  const boot = async (t, s) => { const b = await call(t, { action: 'lt_boot', tok: s.tok }); b.tok = s.tok; return b; };
  const at = (r, k) => (r.coachAt || {})[k];
  const rowsAt = (t, date, hh) => logRows(t).filter(x => x[4] === date && x[6] === (hh < 10 ? '0' : '') + hh + ':00' && x[11] === 'Đã đặt');
  const fullOnly = (r, date, hh) => r.ok === false && r.error === 'het_cho' && Array.isArray(r.full) && r.full.length === 1 && r.full[0].date === date && r.full[0].h === hh;
  const duo = r => r.duo || {};
  const peer = (r, short) => ((duo(r).peers || []).find(p => p.short === short) || {}).id;
  const inv = r => JSON.stringify(duo(r).invIn || []);
  const rowsOf = (t, kh, st) => logRows(t).filter(x => x[16] === kh && (!st || x[11] === st));

  console.log('\n== 13. Mỗi coach một suất mỗi khung · ghép 1:2 cùng coach (luật 18/10) ==');
  {
    const t = await setup(vn('2026-10-18', '07:00'));
    /* A · 1:1 trùng coach */
    const nam = await login(t, 'duc nam', '0001');
    let r = await book(t, nam, [['2026-10-19', 6], ['2026-10-21', 18]]);
    ok('H. Đức Nam (Quyết · 1:1) đặt T2 06:00 + T4 18:00', r.ok, r.error || r.why);
    ok('… khung của chính mình không bị đánh dấu coach bận; state có coachAt (đối tượng)', r.coachAt && typeof r.coachAt === 'object' && !at(r, '2026-10-19|6'), r.coachAt);
    ok('… khách 1:1 không có phần gói 1:2 (duo)', !('duo' in r), Object.keys(r));
    const mot = await login(t, 'thu mot', '0021');
    ok('K. Thứ Một (cùng coach Quyết · 1:1) thấy T2 06:00 "busy", phòng mới 1 suất', at(mot, '2026-10-19|6') === 'busy' && mot.taken['2026-10-19|6'] === 1, [mot.coachAt, mot.taken]);
    ok('… coachAt chỉ nói về coach của chính hội viên, không lộ tên ai', JSON.stringify(mot.coachAt).indexOf('Nam') < 0 && Object.values(mot.coachAt).every(v => v === 'busy' || v === 'join' || v === 'off'), mot.coachAt);
    r = await book(t, mot, [['2026-10-19', 6], ['2026-10-23', 6]]);
    ok('… chọn T2 06:00 + T6 06:00 → het_cho chỉ ra đúng khung coach bận', fullOnly(r, '2026-10-19', 6), r);
    ok('… không ghi buổi T6 nào (tất cả hoặc không)', logRows(t).filter(x => x[16] === 'B921DY').length === 0);
    const hai = await login(t, 'thu hai', '0022');
    ok('K. Thứ Hai (coach khác · Mai) không bị chặn ở T2 06:00', !at(hai, '2026-10-19|6'), hai.coachAt);
    r = await book(t, hai, [['2026-10-19', 6], ['2026-10-20', 6]]);
    ok('… đặt T2 06:00 → ok, phòng 2 suất (2 coach)', r.ok && r.taken['2026-10-19|6'] === 2, r.error || r.why);

    /* B · 1:2 cùng coach ghép cặp (khung ghép 11:00) */
    const nn = await login(t, 'ngoc nam', '0002');
    ok('Ngọc Nam (Quyết · 1:2) thấy T2 06:00 "busy" (Quyết đang dạy 1:1, nhóm 1:2 không vào)', at(nn, '2026-10-19|6') === 'busy', nn.coachAt);
    ok('… state gói 1:2: duoHours = mọi khung (bỏ khung ghép 01/11)', JSON.stringify(duo(nn).duoHours) === '[6,7,8,9,10,11,12,13,14,15,16,17,18,19,20]', duo(nn).duoHours);
    r = await book(t, nn, [['2026-10-20', 11], ['2026-10-23', 11]]);
    ok('Ngọc Nam đặt T3 11:00 + T6 11:00 một mình → ok, mỗi khung 1 suất', r.ok && r.taken['2026-10-20|11'] === 1 && r.taken['2026-10-23|11'] === 1, r.error || r.why);
    const c1 = await login(t, 'cap mot', '0025');
    ok('K. Cặp Một (Quyết · 1:2) thấy T3 11:00 "join" + tên người đang chờ (Ngọc Nam)', at(c1, '2026-10-20|11') === 'join' && duo(c1).wait['2026-10-20|11'] === 'Ngọc Nam', [c1.coachAt, duo(c1).wait]);
    r = await book(t, c1, [['2026-10-20', 11], ['2026-10-21', 11]]);
    ok('… ghép vào T3 11:00 → ok, cặp vẫn 1 suất (2 người), thấy tên bạn tập', r.ok && r.taken['2026-10-20|11'] === 1 && rowsAt(t, '2026-10-20', 11).length === 2 && duo(r).pairs['2026-10-20|11'] === 'Ngọc Nam', r.error || r.why || duo(r));
    const c2 = await login(t, 'cap hai', '0026');
    ok('Cặp T3 11:00 đã đủ 2 → khách 1:2 thứ ba (K. Cặp Hai) thấy "busy", không có tên chờ', at(c2, '2026-10-20|11') === 'busy' && !duo(c2).wait['2026-10-20|11'], [c2.coachAt, duo(c2).wait]);
    r = await book(t, c2, [['2026-10-20', 11], ['2026-10-22', 11]]);
    ok('… chọn T3 11:00 → het_cho', fullOnly(r, '2026-10-20', 11), r);
    const mot2 = await boot(t, mot);
    ok('K. Thứ Một (1:1) thấy T6 11:00 "busy": Quyết có một khách 1:2 ở đó, khách 1:1 không ghép vào nhóm 1:2', at(mot2, '2026-10-23|11') === 'busy', mot2.coachAt);
    const linh = await login(t, 'my linh', '0003');
    ok('T. T. Mỹ Linh (1:2 · Mai) không ghép với nhóm của Quyết: T3 11:00 không "join", không thấy tên khách của Quyết', !at(linh, '2026-10-20|11') && !Object.keys(duo(linh).wait || {}).length, [linh.coachAt, duo(linh).wait]);
    r = await book(t, linh, [['2026-10-20', 11], ['2026-10-21', 11]]);
    ok('… đặt T3 11:00 → ok, phòng 2 suất (nhóm Quyết + Mai)', r.ok && r.taken['2026-10-20|11'] === 2, r.error || r.why);

    /* C · phòng đủ 4 coach: khách 1:2 vẫn vào nhóm có sẵn của coach mình */
    r = await book(t, c2, [['2026-10-22', 9], ['2026-10-23', 9]]);
    ok('K. Cặp Hai (Quyết · 1:2) đặt T5 09:00 + T6 09:00 → ok', r.ok, r.error || r.why);
    const hai2 = await boot(t, hai);
    r = await book(t, hai2, [['2026-10-22', 9]]);
    ok('K. Thứ Hai (Mai) thêm T5 09:00 → ok', r.ok, r.error || r.why);
    const ba = await login(t, 'thu ba', '0023');
    r = await book(t, ba, [['2026-10-22', 9], ['2026-10-23', 10]]);
    ok('K. Thứ Ba (Khải) đặt T5 09:00 → ok', r.ok, r.error || r.why);
    const tu = await login(t, 'thu tu', '0024');
    r = await book(t, tu, [['2026-10-22', 9], ['2026-10-23', 11]]);
    ok('K. Thứ Tư (Lâm) đặt T5 09:00 → ok, phòng 4 suất = đầy', r.ok && r.taken['2026-10-22|9'] === 4, r.error || r.why);
    const ha = await login(t, 'thi ha', '0007');
    ok('P. Thị Hà (Ngọc) thấy T5 09:00 đầy', ha.taken['2026-10-22|9'] === 4 && !at(ha, '2026-10-22|9'), [ha.taken['2026-10-22|9'], ha.coachAt]);
    r = await book(t, ha, [['2026-10-22', 9], ['2026-10-23', 8]]);
    ok('… chọn T5 09:00 → het_cho (phòng đầy)', fullOnly(r, '2026-10-22', 9), r);
    const c1b = await boot(t, c1);
    ok('K. Cặp Một (Quyết · 1:2) thấy T5 09:00 "join" dù phòng đầy', at(c1b, '2026-10-22|9') === 'join' && c1b.taken['2026-10-22|9'] === 4, [c1b.coachAt, c1b.taken['2026-10-22|9']]);
    r = await book(t, c1b, [['2026-10-22', 9]]);
    ok('… thêm T5 09:00 → ok: 4 coach, 5 người, vẫn 4 suất', r.ok && r.taken['2026-10-22|9'] === 4 && rowsAt(t, '2026-10-22', 9).length === 5, r.error || r.why);
    const nn2 = await boot(t, nn);
    ok('Ngọc Nam (Quyết · 1:2) thấy T5 09:00 "busy" (cặp đã đủ)', at(nn2, '2026-10-22|9') === 'busy', nn2.coachAt);
    r = await book(t, nn2, [['2026-10-22', 9]]);
    ok('… thêm T5 09:00 → het_cho', fullOnly(r, '2026-10-22', 9), r);

    /* D · đổi lịch theo cùng luật */
    r = await book(t, mot2, [['2026-10-19', 7], ['2026-10-21', 8]]);
    ok('K. Thứ Một đặt T2 07:00 + T4 08:00 → ok', r.ok, r.error || r.why);
    r = await change(t, mot2, ['2026-10-21', 8], ['2026-10-23', 11]);
    ok('K. Thứ Một (1:1) đổi T4 08:00 → T6 11:00 (Quyết có khách 1:2) → het_cho, không ghi', fullOnly(r, '2026-10-23', 11) && logRows(t).filter(x => x[16] === 'B921DY').length === 2, r);
    r = await change(t, nn2, ['2026-10-23', 11], ['2026-10-21', 11]);
    ok('Ngọc Nam (1:2) dời T6 11:00 (đang lẻ) → T4 11:00 (K. Cặp Một 1:2 đang một mình) → ok, ghép thành cặp, phòng T4 11:00 hai suất (cặp Quyết + Mai)',
       r.ok && r.taken['2026-10-21|11'] === 2 && r.taken['2026-10-23|11'] === 1 && duo(r).pairs['2026-10-21|11'] === 'Cặp Một', r.error || r.why || [r.taken, duo(r).pairs]);
    ok('… là "Ghép": không tính lượt đổi (còn 2), phiếu lên bản 2', r.ok && r.mine.changes === 0 && r.mine.changesLeft === 2 && r.mine.ver === 2, r.mine);
    const gh = rowsOf(t, 'B902DY').filter(x => x[4] === '2026-10-21' || x[4] === '2026-10-23');
    ok('… sổ: dòng mới "Ghép" + "Ghép từ T6 23.10 · 11:00", dòng cũ "Đã đổi" + "Ghép sang T4 21.10 · 11:00"',
       gh.some(x => x[11] === 'Đã đặt' && x[12] === 'Ghép' && x[13] === 'Ghép từ T6 23.10 · 11:00') && gh.some(x => x[11] === 'Đã đổi' && x[13] === 'Ghép sang T4 21.10 · 11:00'), gh.map(x => [x[4], x[11], x[12], x[13]]));
    const mot3 = await boot(t, mot2);
    ok('Quyết rời T6 11:00 → K. Thứ Một thấy T6 11:00 rảnh', !at(mot3, '2026-10-23|11'), mot3.coachAt);
    r = await change(t, mot3, ['2026-10-21', 8], ['2026-10-23', 11]);
    ok('… đổi T4 08:00 → T6 11:00 → ok', r.ok && r.mine.sessions.some(x => x.date === '2026-10-23' && x.h === 11), r.error || r.why);
    const lim = await boot(t, c2);
    ok('Giới hạn số ngày tính theo luật mới: K. Cặp Hai (đã có T5 · T6) còn thêm được 2 buổi (tối đa 4)', lim.limits.add === 2, lim.limits);
  }

  console.log('\n== 14. Sổ lệch luật (dòng ghi trước luật / sửa tay) · tên coach lệch dấu, hoa thường, hậu tố ==');
  {
    const row = (code, name, short, coach, kind, kh, r) => [code, 1, W, '2026-10-23', 'T6', '20:00', name, short, coach, kind, 'Đã đặt', 'Đặt', '', '2026-10-18 06:30:00', r, kh, short + ' · QH'];
    const t = await setup(vn('2026-10-18', '07:00'), { log: [
      row('B901DY-W43', 'Hoàng Đức Nam', 'H. Đức Nam', 'Quyết Hán', '1:1', 'B901DY', 'ridlegacy0001'),
      row('B921DY-W43', 'Khách Thứ Một', 'K. Thứ Một', 'quyet han', '1:1', 'B921DY', 'ridlegacy0002'),
      row('B902DY-W43', 'Ninh Ngọc Nam', 'Ngọc Nam', 'Quyết Hán (giai đoạn 2)', '1:2', 'B902DY', 'ridlegacy0003')] });
    const c1 = await login(t, 'cap mot', '0025');
    ok('Quyết có 2 khách 1:1 + 1 khách 1:2 cùng T6 20:00 (sổ lệch luật) → tính đủ 3 suất, không coi là một', c1.taken['2026-10-23|20'] === 3, c1.taken);
    ok('… "quyet han" / "Quyết Hán (giai đoạn 2)" là cùng coach Quyết → khách 1:2 của Quyết thấy "busy", không "join"', at(c1, '2026-10-23|20') === 'busy', c1.coachAt);
    const hai = await login(t, 'thu hai', '0022');
    let r = await book(t, hai, [['2026-10-23', 20], ['2026-10-22', 20]]);
    ok('K. Thứ Hai (Mai) vào suất cuối T6 20:00 → ok, phòng 4 suất', r.ok && r.taken['2026-10-23|20'] === 4, r.error || r.why);
    const ba = await login(t, 'thu ba', '0023');
    r = await book(t, ba, [['2026-10-23', 20], ['2026-10-22', 20]]);
    ok('K. Thứ Ba (Khải) chọn T6 20:00 → het_cho (không bao giờ nhét thêm người)', fullOnly(r, '2026-10-23', 20), r);
  }

  console.log('\n== 15. Ghép lớp 1:2: khung ghép · tên bạn tập · mời / từ chối · dời vào cặp không tính lượt đổi (chốt 18/10 14:13) ==');
  {
    const t = await setup(vn('2026-10-18', '07:00'));
    const nn = await login(t, 'ngoc nam', '0002'), mot = await login(t, 'thu mot', '0021'), linh = await login(t, 'my linh', '0003');
    ok('Danh sách mời của Ngọc Nam = hai khách 1:2 khác của Quyết, xếp theo tên ngắn, chỉ id + tên (không Mã KH)',
       JSON.stringify((duo(nn).peers || []).map(p => p.short)) === '["K. Cặp Hai","K. Cặp Một"]' && duo(nn).peers.every(p => /^[A-Za-z0-9_-]{18}$/.test(p.id) && !('key' in p) && p.call) &&
       JSON.stringify(nn).indexOf('B925DY') < 0 && JSON.stringify(nn).indexOf('B926DY') < 0, duo(nn).peers);
    ok('Khách 1:1 không có danh sách / tên khách 1:2 nào', !('duo' in mot), Object.keys(mot));
    ok('Mỹ Linh (1:2 · Mai) không thấy khách 1:2 của Quyết trong danh sách mời', JSON.stringify(duo(linh).peers) === '[]', duo(linh).peers);
    let r = await book(t, nn, [['2026-10-20', 15], ['2026-10-22', 15]]);
    ok('Ngọc Nam đặt T3 15:00 + T5 15:00 (một mình) → ok, chưa có cặp, chưa mời ai', r.ok && !Object.keys(duo(r).pairs).length && !Object.keys(duo(r).invOut).length, r.error || r.why || duo(r));
    const c1id = peer(r, 'K. Cặp Một'), c2id = peer(r, 'K. Cặp Hai');
    let c2 = await login(t, 'cap hai', '0026');
    ok('K. Cặp Hai thấy tên người đang chờ ghép ở T3 15:00 và T5 15:00, chưa có lời mời', duo(c2).wait['2026-10-20|15'] === 'Ngọc Nam' && duo(c2).wait['2026-10-22|15'] === 'Ngọc Nam' && inv(c2) === '[]', duo(c2));
    ok('… và chỉ khung còn tới: không hiện tên ở khung đã qua / của coach khác', Object.keys(duo(c2).wait).length === 2, duo(c2).wait);

    /* mời */
    r = await invite(t, nn, ['2026-10-20', 15], c1id);
    ok('Ngọc Nam mời K. Cặp Một vào T3 15:00 → ok, phiếu giữ bản 1, thấy "đã mời Cặp Một · chờ"', r.ok && r.mine.ver === 1 && JSON.stringify(duo(r).invOut['2026-10-20|15']) === '{"to":"Cặp Một","st":"wait"}', r.error || r.why || duo(r).invOut);
    let mv = rowsOf(t, 'B902DY', 'Mời');
    ok('… sổ: một dòng "Mời" ở T3 15:00, ghi chú "Mời K. Cặp Một · B925DY", không phải buổi tập', mv.length === 1 && mv[0][4] === '2026-10-20' && mv[0][6] === '15:00' && mv[0][12] === 'Mời' && mv[0][13] === 'Mời K. Cặp Một · B925DY', mv);
    r = await invite(t, nn, ['2026-10-20', 15], c1id);
    ok('… mời lại đúng người đang được mời → ok, không ghi thêm dòng', r.ok && rowsOf(t, 'B902DY', 'Mời').length === 1, rowsOf(t, 'B902DY', 'Mời').length);
    let c1 = await login(t, 'cap mot', '0025');
    ok('K. Cặp Một mở trang → thấy lời mời của Ngọc Nam ở T3 15:00', inv(c1) === '[{"date":"2026-10-20","h":15,"from":"Ngọc Nam"}]', duo(c1).invIn);
    c2 = await boot(t, c2);
    ok('K. Cặp Hai không thấy lời mời gửi người khác', inv(c2) === '[]', duo(c2).invIn);
    const f = await call(t, { action: 'lt_find', q: 'thu mot' }), motId = f.results && f.results[0] && f.results[0].id;
    r = await invite(t, nn, ['2026-10-20', 15], motId);
    ok('Mời khách 1:1 (K. Thứ Một, id lấy từ tìm tên) → khong_hop_le nguoi_moi', r.ok === false && r.error === 'khong_hop_le' && r.why === 'nguoi_moi', r.error || r.why);
    r = await invite(t, nn, ['2026-10-20', 15], 'khongcoaiCoIdNay123');
    ok('Mời id không tồn tại → khong_hop_le nguoi_moi', r.ok === false && r.why === 'nguoi_moi', r);
    r = await invite(t, nn, ['2026-10-21', 15], c1id);
    ok('Mời ở khung mình không có buổi → khong_co_buoi', r.ok === false && r.why === 'khong_co_buoi', r.why);
    r = await invite(t, nn, ['2026-10-20', 21], c1id);
    ok('Mời ở 21:00 (không phải khung) → khung', r.ok === false && r.why === 'khung', r.why);
    r = await invite(t, nn, ['2026-10-20', 16], c1id);
    ok('Mời ở khung mình không có buổi (T3 16:00) → khong_co_buoi', r.ok === false && r.why === 'khong_co_buoi', r.why);
    r = await invite(t, mot, ['2026-10-20', 15], c1id);
    ok('Khách 1:1 gửi lời mời → khong_hop_le goi', r.ok === false && r.why === 'goi', r.why);

    /* từ chối · mời lại · đổi người · huỷ */
    r = await decline(t, c1, ['2026-10-20', 15]);
    ok('K. Cặp Một bấm "Không, cảm ơn" → ok, lời mời biến mất', r.ok && inv(r) === '[]', r.error || r.why || duo(r).invIn);
    const dv = rowsOf(t, 'B925DY', 'Từ chối');
    ok('… sổ: dòng "Từ chối" của Cặp Một ở T3 15:00, ghi chú nhắc người mời + Mã KH của họ', dv.length === 1 && dv[0][4] === '2026-10-20' && dv[0][6] === '15:00' && dv[0][12] === 'Từ chối' && /^Từ chối lời mời của .\. Ngọc Nam · B902DY$/.test(dv[0][13]), dv);
    r = await decline(t, c1, ['2026-10-20', 15]);
    ok('… bấm lại → ok, không ghi thêm', r.ok && rowsOf(t, 'B925DY', 'Từ chối').length === 1);
    let nnb = await boot(t, nn);
    ok('Ngọc Nam thấy Cặp Một không tham gia (st "no") để mời người khác', JSON.stringify(duo(nnb).invOut['2026-10-20|15']) === '{"to":"Cặp Một","st":"no"}', duo(nnb).invOut);
    r = await invite(t, nn, ['2026-10-20', 15], c1id);
    c1 = await boot(t, c1);
    ok('Mời lại Cặp Một sau khi bị từ chối → ghi dòng mới, Cặp Một thấy lại lời mời', r.ok && rowsOf(t, 'B902DY', 'Mời').length === 2 && inv(c1).indexOf('"h":15') > 0, [rowsOf(t, 'B902DY', 'Mời').length, duo(c1).invIn]);
    r = await invite(t, nn, ['2026-10-20', 15], c2id);
    c1 = await boot(t, c1); c2 = await boot(t, c2);
    ok('Đổi sang mời Cặp Hai → Cặp Một hết thấy, Cặp Hai thấy lời mời', r.ok && duo(r).invOut['2026-10-20|15'].to === 'Cặp Hai' && inv(c1) === '[]' && inv(c2) === '[{"date":"2026-10-20","h":15,"from":"Ngọc Nam"}]', [duo(c1).invIn, duo(c2).invIn]);
    r = await invite(t, nn, ['2026-10-20', 15], '');
    c2 = await boot(t, c2);
    const hm = rowsOf(t, 'B902DY', 'Mời');
    ok('Huỷ lời mời → dòng "Huỷ mời", Cặp Hai hết thấy', r.ok && hm[hm.length - 1][13] === 'Huỷ mời' && inv(c2) === '[]' && !duo(r).invOut['2026-10-20|15'], [hm.map(x => x[13]), duo(c2).invIn]);
    r = await invite(t, nn, ['2026-10-20', 15], '');
    ok('… huỷ khi không còn mời ai → ok, không ghi thêm', r.ok && rowsOf(t, 'B902DY', 'Mời').length === hm.length);

    /* nhận lời bằng cách đặt */
    await invite(t, nn, ['2026-10-20', 15], c2id);
    c2 = await boot(t, c2);
    r = await book(t, c2, [['2026-10-20', 15], ['2026-10-21', 17]]);
    ok('Cặp Hai nhận lời: đặt T3 15:00 + T4 17:00 → ok, thấy tập đôi cùng Ngọc Nam, lời mời tự hết', r.ok && duo(r).pairs['2026-10-20|15'] === 'Ngọc Nam' && inv(r) === '[]', r.error || r.why || duo(r));
    nnb = await boot(t, nn);
    ok('Ngọc Nam thấy tập đôi cùng Cặp Hai ở T3 15:00, không còn "đã mời"', duo(nnb).pairs['2026-10-20|15'] === 'Cặp Hai' && !duo(nnb).invOut['2026-10-20|15'], duo(nnb));
    r = await invite(t, nn, ['2026-10-20', 15], c1id);
    ok('Mời ở buổi đã có cặp → da_ghep', r.ok === false && r.error === 'da_ghep', r.error);

    /* dời buổi đang lẻ vào cặp: trong cùng ngày, không tính lượt đổi, kể cả khi đã hết lượt */
    r = await book(t, c1, [['2026-10-22', 17], ['2026-10-23', 17]]);
    ok('Cặp Một đặt T5 17:00 + T6 17:00 (một mình) → ok', r.ok, r.error || r.why);
    ok('… thấy Ngọc Nam đang chờ ở T5 15:00 (cùng ngày)', duo(r).wait['2026-10-22|15'] === 'Ngọc Nam', duo(r).wait);
    c1 = Object.assign(r, { tok: c1.tok });
    r = await change(t, c1, ['2026-10-22', 17], ['2026-10-22', 15]);
    ok('Cặp Một dời T5 17:00 → T5 15:00 (cùng ngày, vào cặp với Ngọc Nam) → ok, "Ghép", còn 2 lượt đổi', r.ok && r.mine.changesLeft === 2 && duo(r).pairs['2026-10-22|15'] === 'Ngọc Nam' && rowsOf(t, 'B925DY').some(x => x[12] === 'Ghép' && x[13] === 'Ghép từ T5 22.10 · 17:00'), r.error || r.why || r.mine);
    r = await change(t, c1, ['2026-10-23', 17], ['2026-10-19', 17]);
    ok('Cặp Một đổi thường T6 17:00 → T2 17:00 (khung trống) → "Đổi", còn 1 lượt', r.ok && r.mine.changesLeft === 1, r.error || r.why);
    r = await change(t, c1, ['2026-10-19', 17], ['2026-10-19', 19]);
    ok('… đổi thường trong cùng ngày (T2 17:00 → T2 19:00, không phải vào cặp; được từ 04/11) → "Đổi", hết lượt đổi', r.ok && r.mine.changesLeft === 0 &&
       rowsOf(t, 'B925DY').some(x => x[12] === 'Đổi' && x[13] === 'Đổi từ T2 19.10 · 17:00'), r.error || r.why);
    r = await change(t, c1, ['2026-10-19', 19], ['2026-10-21', 19]);
    ok('Hết lượt: đổi thường T2 19:00 → T4 19:00 → het_luot_doi', r.ok === false && r.error === 'het_luot_doi', r.error);
    r = await change(t, c1, ['2026-10-19', 19], ['2026-10-19', 10]);
    ok('Hết lượt: đổi trong ngày vào khung không có ai chờ ghép (không phải vào cặp) → het_luot_doi', r.ok === false && r.error === 'het_luot_doi', r.error || r.why);
    r = await change(t, c1, ['2026-10-19', 19], ['2026-10-21', 17]);
    ok('Hết lượt vẫn dời được buổi đang lẻ vào cặp: T2 19:00 → T4 17:00 (Cặp Hai đang chờ) → ok, vẫn 0 lượt, thấy tập đôi cùng Cặp Hai',
       r.ok && r.mine.changesLeft === 0 && r.mine.changes === 2 && duo(r).pairs['2026-10-21|17'] === 'Cặp Hai', r.error || r.why || r.mine);
    /* rời một cặp để vào cặp khác: tính lượt đổi như thường */
    c2 = await boot(t, c2);
    r = await change(t, c2, ['2026-10-20', 15], ['2026-10-19', 15]);
    ok('Cặp Hai rời cặp T3 15:00 sang T2 15:00 (trống) → "Đổi", còn 1 lượt', r.ok && r.mine.changesLeft === 1 && !rowsOf(t, 'B926DY').some(x => x[12] === 'Ghép'), r.error || r.why);
    const c2x = r;
    nnb = await boot(t, nn);
    ok('… Ngọc Nam ở T3 15:00 thành lẻ (không còn tên bạn), Cặp Hai đang chờ ở T2 15:00', !duo(nnb).pairs['2026-10-20|15'] && duo(nnb).wait['2026-10-19|15'] === 'Cặp Hai', duo(nnb));
    ok('… lời mời Ngọc Nam gửi Cặp Hai ở T3 15:00 đã xong (Cặp Hai đã vào rồi rời đi): Ngọc Nam không còn "đã mời", Cặp Hai không thấy lại lời mời',
       !duo(nnb).invOut['2026-10-20|15'] && inv(c2x).indexOf('"date":"2026-10-20"') < 0, [duo(nnb).invOut, duo(c2x).invIn]);
    r = await decline(t, c2, ['2026-10-20', 15]);
    ok('… Cặp Hai bấm "Không, cảm ơn" với lời mời đã xong → ok, không ghi dòng "Từ chối"', r.ok && !rowsOf(t, 'B926DY', 'Từ chối').length, rowsOf(t, 'B926DY', 'Từ chối').length);
    r = await invite(t, nn, ['2026-10-20', 15], c2id);
    c2 = await boot(t, c2);
    ok('… Ngọc Nam mời lại Cặp Hai → dòng "Mời" mới, "đã mời Cặp Hai · chờ", Cặp Hai thấy lại lời mời',
       r.ok && JSON.stringify(duo(r).invOut['2026-10-20|15']) === '{"to":"Cặp Hai","st":"wait"}' && inv(c2).indexOf('{"date":"2026-10-20","h":15,"from":"Ngọc Nam"}') >= 0, [duo(r).invOut, duo(c2).invIn]);
    r = await change(t, nnb, ['2026-10-22', 15], ['2026-10-19', 15]);
    ok('Ngọc Nam dời buổi ĐANG TẬP ĐÔI (T5 15:00 cùng Cặp Một) vào cặp chờ T2 15:00 → "Đổi" (tính lượt), không phải "Ghép"', r.ok && r.mine.changesLeft === 1 && duo(r).pairs['2026-10-19|15'] === 'Cặp Hai' &&
       rowsOf(t, 'B902DY').filter(x => x[12] === 'Đổi').length === 1, r.error || r.why || r.mine);
  }

  console.log('\n== 16. Lời mời cũ không sống lại · dưới 12 giờ · giới hạn số lần mời ==');
  {
    const t = await setup(vn('2026-10-18', '07:00'));
    const nn = await login(t, 'ngoc nam', '0002');
    let r = await book(t, nn, [['2026-10-20', 15], ['2026-10-22', 15]]);
    const c1id = peer(r, 'K. Cặp Một'), c2id = peer(r, 'K. Cặp Hai');
    let c1 = await login(t, 'cap mot', '0025');
    r = await invite(t, nn, ['2026-10-20', 15], c1id);
    c1 = await boot(t, c1);
    ok('Ngọc Nam mời Cặp Một ở T3 15:00 → Cặp Một thấy lời mời', r.ok && inv(c1).indexOf('"h":15') > 0, duo(c1).invIn);
    r = await change(t, nn, ['2026-10-20', 15], ['2026-10-21', 15]);
    c1 = await boot(t, c1);
    ok('Ngọc Nam dời khỏi T3 15:00 → lời mời hết hiệu lực', r.ok && inv(c1) === '[]', duo(c1).invIn);
    r = await change(t, nn, ['2026-10-21', 15], ['2026-10-20', 15]);
    c1 = await boot(t, c1);
    ok('… dời về lại T3 15:00 → lời mời cũ KHÔNG sống lại (ghi trước lượt đặt hiện tại)', r.ok && inv(c1) === '[]' && !duo(r).invOut['2026-10-20|15'], [duo(c1).invIn, duo(r).invOut]);
    r = await invite(t, nn, ['2026-10-20', 15], c1id);
    c1 = await boot(t, c1);
    ok('… mời lại → Cặp Một thấy lời mời mới', r.ok && inv(c1).indexOf('"h":15') > 0, duo(c1).invIn);
    /* giới hạn: 20 dòng mời + từ chối / hội viên / tuần — đổi qua lại hai người cho tới đủ 20 dòng, lần sau bị chặn */
    let n = rowsOf(t, 'B902DY', 'Mời').length;
    for (let i = 0; n < 20 && i < 40; i++) { await invite(t, nn, ['2026-10-22', 15], i % 2 ? c1id : c2id); n = rowsOf(t, 'B902DY', 'Mời').length; }
    const lastNote = rowsOf(t, 'B902DY', 'Mời').slice(-1)[0][13];
    r = await invite(t, nn, ['2026-10-22', 15], lastNote.indexOf('B925DY') > 0 ? c2id : c1id);
    ok('Mời / đổi người tới 20 lần trong tuần → lần sau qua_luot_moi, không ghi thêm', n === 20 && r.ok === false && r.error === 'qua_luot_moi' && rowsOf(t, 'B902DY', 'Mời').length === 20, [n, r.error]);
    /* dưới 12 giờ (đặt muộn) */
    const t2 = await setup(vn('2026-10-19', '10:00'));
    const nn2 = await login(t2, 'ngoc nam', '0002');
    r = await book(t2, nn2, [['2026-10-20', 11], ['2026-10-21', 9]]);
    ok('T2 10:00 đặt muộn T3 11:00 + T4 09:00 → ok', r.ok, r.error || r.why);
    const c1id2 = peer(r, 'K. Cặp Một');
    t2.clock.now = vn('2026-10-19', '12:00');
    r = await invite(t2, nn2, ['2026-10-20', 11], c1id2);
    ok('T2 12:00 mời vào T3 11:00 (còn 23 giờ, luật cũ 24 giờ chặn) → ok', r.ok, r.error || r.why);
    t2.clock.now = vn('2026-10-19', '23:30');
    r = await invite(t2, nn2, ['2026-10-20', 11], c1id2);
    ok('T2 23:30 mời ở T3 11:00 (còn 11 giờ 30) → duoi_12h', r.ok === false && r.why === 'duoi_12h', r.why);
  }

  console.log('\n== 17. Khách tập thử đã có coach tiếp nhận chiếm suất của coach đó (chốt 18/10) ==');
  {
    const tr = (no, date, hh, st, coach) => ['', no, date, hh, 'Khách Thử ' + no, '09111111' + no, '', st, coach];
    const t = await setup(vn('2026-10-18', '07:00'), { trials: [
      tr('11', '2026-10-21', '20:00', 'Chờ xác nhận', 'Quyết Hán'),
      tr('12', '2026-10-22', '09:00', 'Chờ xác nhận', 'quyet han (giai đoạn 2)'),
      tr('13', '2026-10-23', '07:00', 'Đã hủy', 'Quyết Hán'),
      tr('14', '2026-10-23', '06:00', 'Chờ xác nhận', '')
    ] });
    let nam = await login(t, 'duc nam', '0001');
    ok('H. Đức Nam (Quyết · 1:1) thấy T4 20:00 "busy" — Quyết nhận khách tập thử, phòng 1 suất', at(nam, '2026-10-21|20') === 'busy' && nam.taken['2026-10-21|20'] === 1, [nam.coachAt, nam.taken]);
    ok('… dòng tập thử đã huỷ (T6 07:00) không chiếm gì', !at(nam, '2026-10-23|7') && !nam.taken['2026-10-23|7'], [nam.coachAt, nam.taken]);
    ok('… tập thử chưa giao coach (T6 06:00): một suất riêng như trước, không làm coach nào bận', !at(nam, '2026-10-23|6') && nam.taken['2026-10-23|6'] === 1, [nam.coachAt, nam.taken]);
    let r = await book(t, nam, [['2026-10-21', 20], ['2026-10-23', 20]]);
    ok('… chọn T4 20:00 + T6 20:00 → het_cho chỉ ra T4 20:00, không ghi dòng nào', fullOnly(r, '2026-10-21', 20) && rowsOf(t, 'B901DY').length === 0, r);
    r = await book(t, nam, [['2026-10-20', 20], ['2026-10-23', 20]]);
    ok('… đặt T3 20:00 + T6 20:00 → ok', r.ok, r.error || r.why);
    nam = await boot(t, nam);
    r = await change(t, nam, ['2026-10-20', 20], ['2026-10-21', 20]);
    ok('… đổi T3 20:00 → T4 20:00 (giờ tập thử của Quyết) → het_cho, không ghi thêm dòng', fullOnly(r, '2026-10-21', 20) && rowsOf(t, 'B901DY').length === 2, r);
    const hai = await login(t, 'thu hai', '0022');
    ok('K. Thứ Hai (coach Mai) không bị chặn ở T4 20:00', !at(hai, '2026-10-21|20'), hai.coachAt);
    r = await book(t, hai, [['2026-10-21', 20], ['2026-10-22', 20]]);
    ok('… đặt T4 20:00 → ok, phòng 2 suất (tập thử của Quyết + Mai)', r.ok && r.taken['2026-10-21|20'] === 2, r.error || r.why);
    r = await book(t, await login(t, 'thu ba', '0023'), [['2026-10-21', 20], ['2026-10-23', 10]]);
    ok('K. Thứ Ba (Khải) đặt T4 20:00 → ok, 3 suất', r.ok && r.taken['2026-10-21|20'] === 3, r.error || r.why);
    r = await book(t, await login(t, 'thu tu', '0024'), [['2026-10-21', 20], ['2026-10-23', 11]]);
    ok('K. Thứ Tư (Lâm) đặt T4 20:00 → ok, 4 suất = đầy (khách tập thử tính đúng một suất)', r.ok && r.taken['2026-10-21|20'] === 4, r.error || r.why);
    const nn = await login(t, 'ngoc nam', '0002');
    ok('Ngọc Nam (Quyết · 1:2) thấy T5 09:00 "busy" (coach ghi chữ thường + hậu tố vẫn là Quyết), không có ai "chờ ghép" ở đó', at(nn, '2026-10-22|9') === 'busy' && !duo(nn).wait['2026-10-22|9'], [nn.coachAt, duo(nn).wait]);
    ok('… state không mang gì của khách tập thử', JSON.stringify(nn).indexOf('Thử 1') < 0 && JSON.stringify(nn).indexOf('09111111') < 0);
    r = await book(t, nn, [['2026-10-22', 9], ['2026-10-23', 9]]);
    ok('… chọn T5 09:00 + T6 09:00 → het_cho chỉ ra T5 09:00 (khách tập thử không phải bạn ghép)', fullOnly(r, '2026-10-22', 9), r);
    r = await decline(t, nn, ['2026-10-22', 9]);
    ok('… "Từ chối" ở T5 09:00 → không có lời mời nào, không ghi', r.ok && rowsOf(t, 'B902DY', 'Từ chối').length === 0, r);
  }

  console.log('\n== 18. Lịch nhận khách của coach (tab "Lịch coach") · Chủ Nhật đặt được (chốt 19/10) ==');
  {
    const t = await setup(vn('2026-10-18', '07:00'), { sched: SCHED });
    let nam = await login(t, 'duc nam', '0001');
    ok('H. Đức Nam (Quyết): T3 cả ngày "off", T4 06:00 "off", T4 07:00 nhận', at(nam, '2026-10-20|6') === 'off' && at(nam, '2026-10-20|18') === 'off' &&
       at(nam, '2026-10-21|6') === 'off' && !at(nam, '2026-10-21|7'), nam.coachAt);
    ok('… tuần T2 → CN 25.10; Quyết nhận CN 08–11, ngoài giờ đó "off"', nam.week.days.length === 7 && nam.week.days[6] === '2026-10-25' &&
       at(nam, '2026-10-25|6') === 'off' && !at(nam, '2026-10-25|8') && !at(nam, '2026-10-25|11') && at(nam, '2026-10-25|14') === 'off', [nam.week.days, nam.coachAt]);
    let r = await book(t, nam, [['2026-10-20', 18], ['2026-10-22', 18]]);
    ok('… chọn T3 18:00 (coach nghỉ) → khong_hop_le · coach_nghi, không ghi dòng nào', r.ok === false && r.error === 'khong_hop_le' && r.why === 'coach_nghi' && rowsOf(t, 'B901DY').length === 0, r);
    r = await book(t, nam, [['2026-10-19', 18], ['2026-10-25', 9]]);
    ok('… đặt T2 18:00 + CN 09:00 → ok, dòng sổ CN 25.10 ghi thứ "CN"', r.ok && rowsAt(t, '2026-10-25', 9).length === 1 && rowsAt(t, '2026-10-25', 9)[0][5] === 'CN', r.error || r.why);
    nam = await boot(t, nam);
    r = await change(t, nam, ['2026-10-19', 18], ['2026-10-20', 19]);
    ok('… đổi T2 18:00 → T3 19:00 (coach nghỉ) → coach_nghi, không ghi thêm dòng', r.ok === false && r.why === 'coach_nghi' && rowsOf(t, 'B901DY').length === 2, r);
    r = await change(t, nam, ['2026-10-19', 18], ['2026-10-21', 7]);
    ok('… đổi T2 18:00 → T4 07:00 → ok, còn 1 lượt đổi', r.ok && r.mine.changesLeft === 1, r.error || r.why);
    const hai = await login(t, 'thu hai', '0022');
    ok('K. Thứ Hai (Mai · lưới "Hiền Mai (giai đoạn 1)", ô giờ là giá trị giờ): sáng "off", chiều nhận, CN cả ngày "off"',
       at(hai, '2026-10-19|6') === 'off' && at(hai, '2026-10-19|11') === 'off' && !at(hai, '2026-10-19|14') && at(hai, '2026-10-25|14') === 'off', hai.coachAt);
    r = await book(t, hai, [['2026-10-19', 6], ['2026-10-20', 14]]);
    ok('… chọn T2 06:00 → coach_nghi', r.ok === false && r.why === 'coach_nghi', r);
    const ba = await login(t, 'thu ba', '0023');
    ok('K. Thứ Ba (Khải · không có lưới hợp lệ — hàng tiêu đề thiếu thứ): T2–T7 nhận đủ, CN "off" như trước khi có tab',
       !at(ba, '2026-10-20|6') && !at(ba, '2026-10-24|20') && at(ba, '2026-10-25|8') === 'off', ba.coachAt);
    r = await book(t, ba, [['2026-10-25', 8], ['2026-10-20', 6]]);
    ok('… chọn CN 08:00 → coach_nghi', r.ok === false && r.why === 'coach_nghi', r);
    const nn = await login(t, 'ngoc nam', '0002');
    ok('Ngọc Nam (Quyết · 1:2): CN 11:00 là khung ghép coach nhận, T3 09:00 "off"', !at(nn, '2026-10-25|11') && at(nn, '2026-10-20|9') === 'off', nn.coachAt);
    r = await book(t, nn, [['2026-10-25', 11], ['2026-10-22', 9]]);
    ok('… đặt CN 11:00 + T5 09:00 → ok', r.ok && rowsAt(t, '2026-10-25', 11).length === 1, r.error || r.why);
  }

  console.log('\n== 19. Báo trước ≥ 12 giờ: đặt mới / thêm buổi / đổi lịch — cả buổi đang có lẫn khung mới (05/12; 22/10 buổi đang có ≥ 24 giờ) ==');
  {
    const t = await setup(vn('2026-10-18', '07:00'));
    let nam = await login(t, 'duc nam', '0001');
    let r = await book(t, nam, [['2026-10-19', 18], ['2026-10-22', 18], ['2026-10-23', 18]]);
    ok('CN 07:00 đặt T2 18:00 · T5 18:00 · T6 18:00 → ok', r.ok, r.error || r.why);
    t.clock.now = vn('2026-10-20', '20:00');
    nam = await boot(t, nam);
    ok('T3 20:00: còn thêm được 1 buổi (tối đa 4; cũng chỉ còn T4 — T7 phòng nghỉ, CN coach nghỉ)', nam.limits.add === 1, nam.limits);
    r = await book(t, nam, [['2026-10-21', 7]]);
    ok('Thêm T4 07:00 (11 giờ nữa) → duoi_12h, kèm đúng khung, không ghi', r.ok === false && r.why === 'duoi_12h' && r.date === '2026-10-21' && r.h === 7 && rowsOf(t, 'B901DY').length === 3, [r.why, r.date, r.h]);
    r = await change(t, nam, ['2026-10-23', 18], ['2026-10-21', 10]);
    ok('Đổi T6 18:00 (46 giờ) → T4 10:00 (14 giờ) → ok, còn 1 lượt', r.ok && r.mine.changesLeft === 1 && r.mine.sessions.some(x => x.date === '2026-10-21' && x.h === 10), r.error || r.why);
    t.clock.now = vn('2026-10-20', '22:01');
    r = await change(t, nam, ['2026-10-21', 10], ['2026-10-23', 9]);
    ok('T3 22:01 đổi T4 10:00 (còn 11 giờ 59 phút) → buoi_duoi_12h dù khung mới hợp lệ, không ghi, vẫn còn 1 lượt', r.ok === false && r.why === 'buoi_duoi_12h' && rowsOf(t, 'B901DY').length === 4 && (await boot(t, nam)).mine.changesLeft === 1, [r.ok, r.why]);
    t.clock.now = vn('2026-10-21', '18:00');
    r = await change(t, nam, ['2026-10-22', 18], ['2026-10-23', 9]);
    ok('T4 18:00 đổi T5 18:00 (24 giờ) → T6 09:00 → ok, hết lượt', r.ok && r.mine.changesLeft === 0, r.error || r.why);
    r = await book(t, nam, [['2026-10-22', 6]]);
    ok('Thêm T5 06:00 (đúng 12 giờ) → ok, đủ 4 buổi', r.ok && r.mine.sessions.length === 4, r.error || r.why);
  }
  {
    /* 05/12: buổi đang có chỉ cần còn ≥ 12 giờ (trước là 24 giờ) — đúng mốc 12 giờ đổi được, kể cả đổi giờ trong cùng ngày */
    const t = await setup(vn('2026-10-18', '07:00'));
    let nam = await login(t, 'duc nam', '0001');
    let r = await book(t, nam, [['2026-10-20', 18], ['2026-10-22', 18], ['2026-10-23', 18]]);
    ok('CN 07:00 đặt T3 18:00 · T5 18:00 · T6 18:00 → ok', r.ok, r.error || r.why);
    t.clock.now = vn('2026-10-20', '06:01');
    nam = await boot(t, nam);
    r = await change(t, nam, ['2026-10-20', 18], ['2026-10-21', 9]);
    ok('T3 06:01 đổi T3 18:00 (còn 11 giờ 59 phút) → buoi_duoi_12h, không ghi', r.ok === false && r.why === 'buoi_duoi_12h' && rowsOf(t, 'B901DY').length === 3, [r.ok, r.why]);
    t.clock.now = vn('2026-10-22', '06:00');
    nam = await boot(t, nam);
    r = await change(t, nam, ['2026-10-22', 18], ['2026-10-22', 20]);
    ok('T5 06:00 đổi T5 18:00 (đúng 12 giờ — luật 24 giờ cũ chặn) → T5 20:00 (14 giờ, cùng ngày) → ok, còn 1 lượt, sổ ghi Đổi',
       r.ok && r.mine.changesLeft === 1 && r.mine.sessions.some(x => x.date === '2026-10-22' && x.h === 20) && rowsOf(t, 'B901DY').some(x => x[4] === '2026-10-22' && x[6] === '18:00' && x[11] === 'Đã đổi'), r.error || r.why);
    r = await change(t, nam, ['2026-10-23', 18], ['2026-10-22', 19]);
    ok('… đổi T6 18:00 sang T5 19:00 (ngày đã có buổi) → mot_ngay_mot_buoi', r.ok === false && r.why === 'mot_ngay_mot_buoi', r.why);
  }
  {
    /* ngày mở lịch (CN sau 06:00, phase open): lượt đặt cho tuần mới không áp dụng 12 giờ; đổi lịch vẫn theo 12 giờ (buổi đang có lẫn khung mới) */
    const t = await setup(vn('2026-10-18', '20:00'));
    const nam = await login(t, 'duc nam', '0001');
    ok('CN 20:00 → phase open, không cần báo trước', nam.week.phase === 'open' && nam.week.lead === false, nam.week);
    let r = await book(t, nam, [['2026-10-20', 6], ['2026-10-21', 18]]);
    ok('Đặt T3 06:00 + T4 18:00 trong ngày mở lịch → ok', r.ok, r.error || r.why);
    r = await change(t, nam, ['2026-10-21', 18], ['2026-10-19', 7]);
    ok('Đổi T4 18:00 sang T2 07:00 (11 giờ — khung mới theo 12 giờ, kể cả ngày mở lịch) → duoi_12h, không ghi', r.ok === false && r.why === 'duoi_12h' && rowsOf(t, 'B901DY').length === 2, r.why);
    r = await book(t, nam, [['2026-10-19', 6]]);
    ok('Thêm T2 06:00 (10 giờ nữa) trong ngày mở lịch → ok (không áp dụng 12 giờ)', r.ok, r.error || r.why);
    r = await change(t, nam, ['2026-10-19', 6], ['2026-10-22', 9]);
    ok('Đổi T2 06:00 (còn 10 giờ) → buoi_duoi_12h', r.ok === false && r.why === 'buoi_duoi_12h', r.why);
  }
  {
    /* màn công khai: "còn khung đặt được" xét lịch nhận khách của coach — tối T7, khung CN của tuần đang chạy còn ≥ 12 giờ */
    let t = await setup(vn('2026-10-17', '22:40'), { sched: SCHED });
    let r = await call(t, { action: 'lt_boot' });
    ok('T7 17.10 22:40, Quyết nhận CN 08–11 → open=true (CN 11:00 còn 12 giờ 20)', r.ok && r.auth === false && r.open === true, r.open);
    const nam = await login(t, 'duc nam', '0001');
    ok('… H. Đức Nam (Quyết) → đặt được 1 buổi CN 18.10 (10:40 / 11:00)', nam.mode === 'book' && nam.limits.max === 1, [nam.mode, nam.limits]);
    const ba = await login(t, 'thu ba', '0023');
    ok('… K. Thứ Ba (Khải, CN nghỉ) → mode closed', ba.mode === 'closed' && ba.limits.max === 0, [ba.mode, ba.limits]);
    t.clock.now = vn('2026-10-17', '23:01');
    r = await call(t, { action: 'lt_boot' });
    ok('T7 23:01 → CN 11:00 chỉ còn 11 giờ 59 → open=false (đếm tới 06:00 CN)', r.ok && r.auth === false && r.open === false, r.open);
    t = await setup(vn('2026-10-17', '22:40'));
    r = await call(t, { action: 'lt_boot' });
    ok('Không có Lịch coach (mọi coach CN nghỉ) → T7 22:40 open=false dù CN còn ≥ 12 giờ', r.ok && r.open === false, r.open);
  }
  {
    /* CN 00:00–05:59 (phase 'before'): tuần đang chạy đóng đặt dù khung chiều CN còn ≥ 12 giờ — trang hiện đếm ngược tới 06:00 */
    const ALL = [['', '— LỊCH COACH'], []].concat(grid('Quyết Hán', () => true));
    const t = await setup(vn('2026-10-17', '22:00'), { sched: ALL });
    let nam = await login(t, 'duc nam', '0001');
    const b42 = (s, d, hh) => call(t, { action: 'lt_book', tok: s.tok, rid: rid(), week: '2026-W42', picks: [{ date: d, h: hh }] });
    let r = await b42(nam, '2026-10-18', 17);
    ok('T7 22:00, Quyết nhận CN cả ngày → đặt CN 18.10 17:00 (19 giờ nữa) → ok', r.ok, r.error || r.why);
    t.clock.now = vn('2026-10-18', '02:00');
    r = await call(t, { action: 'lt_boot' });
    ok('CN 02:00 (phase before) → open=false dù CN 17:00–20:00 còn ≥ 12 giờ', r.ok && r.week.phase === 'before' && r.open === false, [r.week && r.week.phase, r.open]);
    const mot = await login(t, 'thu mot', '0021');
    ok('… K. Thứ Một (Quyết, chưa đặt) → mode closed', mot.mode === 'closed' && mot.limits.max === 0, [mot.mode, mot.limits]);
    r = await b42(mot, '2026-10-18', 19);
    ok('… đặt CN 19:00 → khong_hop_le · dong_dat, không ghi', r.ok === false && r.why === 'dong_dat' && rowsOf(t, 'B921DY').length === 0, r.why);
    nam = await boot(t, nam);
    ok('… H. Đức Nam vẫn thấy phiếu (buổi CN 17:00), không thêm được', nam.mode === 'ticket' && nam.limits.add === 0, [nam.mode, nam.limits]);
  }

  console.log('\n== 20. Ca 12:00 · ca 13:00 (07/12 bỏ nghỉ trưa) · gói ban ngày chỉ đặt 06:00 → hết khung 16:00 (31/10 "Thấp điểm" 09–15 → 01/11 "Ban ngày" 06–17) ==');
  /* hội viên bịa thêm: [số, họ tên, coach, SĐT, Mã KH, loại, khung giờ] — cột "Khung giờ" của MEMBERS */
  const OFFM = [['931', 'Khách Thấp Điểm', 'Bích Ngọc', '0900000031', 'B931DY', '1:1', 'Ban ngày'],
                ['932', 'Khách Chữ Thường', 'Khải Phan', '0900000032', 'B932DY', '1:1', '  bAN   NGÀY '],
                ['933', 'Khách Toàn Thời', 'Lâm Nguyễn', '0900000033', 'B933DY', '1:1', 'Toàn thời gian'],
                ['934', 'Khách Đôi Thấp', 'Quyết Hán', '0900000034', 'B934DY', '1:2', 'Thấp điểm']   /* tên cũ trước 01/11 vẫn nhận */,
                ['935', 'Khách Gõ Sai', 'Hiền Mai', '0900000035', 'B935DY', '1:1', 'Ban ngày 6-16']];
  const OFF_H = '[6,7,8,9,10,11,12,13,14,15,16]';
  {
    const t = await setup(vn('2026-10-18', '07:00'), { members: OFFM });
    /* A · ca 12:00 */
    const nam = await login(t, 'duc nam', '0001');
    ok('Khung giờ trả cho trang: 15 khung 06:00 … 20:00, có 12:00 và 13:00 (07/12 bỏ nghỉ trưa)', JSON.stringify(nam.slots) === '[6,7,8,9,10,11,12,13,14,15,16,17,18,19,20]', nam.slots);
    ok('Ô "Khung giờ" trống → toàn thời gian: không có offpeak', !('offpeak' in nam), Object.keys(nam));
    let r = await book(t, nam, [['2026-10-19', 12], ['2026-10-21', 12]]);
    ok('H. Đức Nam đặt T2 12:00 + T4 12:00 → ok, sổ ghi giờ "12:00"', r.ok && rowsAt(t, '2026-10-19', 12).length === 1 && rowsAt(t, '2026-10-21', 12).length === 1, r.error || r.why);
    const mot = await login(t, 'thu mot', '0021');
    ok('K. Thứ Một (cùng coach Quyết) thấy T2 12:00 "busy" — ca 12:00 tính suất coach như mọi khung', at(mot, '2026-10-19|12') === 'busy' && mot.taken['2026-10-19|12'] === 1, [at(mot, '2026-10-19|12'), mot.taken['2026-10-19|12']]);
    r = await book(t, mot, [['2026-10-20', 21], ['2026-10-22', 18]]);
    ok('Khung 21:00 (ngoài giờ mở cửa) → khung', r.ok === false && r.why === 'khung', r.why);
    r = await book(t, mot, [['2026-10-20', 13], ['2026-10-22', 18]]);
    ok('K. Thứ Một đặt T3 13:00 (07/12 bỏ nghỉ trưa; Quyết chưa có lưới Lịch coach → T2–T7 nhận mọi khung) + T5 18:00 → ok, sổ ghi giờ "13:00"', r.ok && rowsAt(t, '2026-10-20', 13).length === 1, r.error || r.why);
    ok('… H. Đức Nam (cùng coach Quyết) thấy T3 13:00 "busy"', at(await boot(t, nam), '2026-10-20|13') === 'busy');

    /* B · gói ban ngày 1:1 */
    const td = await login(t, 'thap diem', '0031');
    ok('K. Thấp Điểm ("Ban ngày") → state có offpeak.hours = 06 · 07 · 08 · 09 · 10 · 11 · 12 · 13 · 14 · 15 · 16', td.offpeak && JSON.stringify(td.offpeak.hours) === OFF_H, td.offpeak);
    ok('… giờ ngoài gói không nằm trong coachAt (trang tự ẩn hàng theo offpeak.hours) — chỉ có CN "off" (Ngọc mặc định nghỉ CN)', Object.keys(td.coachAt || {}).every(k => k.indexOf('2026-10-25|') === 0 && td.coachAt[k] === 'off'), td.coachAt);
    ok('… mode book, tối thiểu 2 / tối đa 4 (6 ngày T2–T7 đều có khung trong gói — chặn ở mức tối đa 4 buổi / tuần)', td.mode === 'book' && td.limits.min === 2 && td.limits.max === 4, [td.mode, td.limits]);
    r = await book(t, td, [['2026-10-19', 17], ['2026-10-20', 9]]);
    ok('… chọn T2 17:00 (ngoài 06:00–17:00) → khong_hop_le · thap_diem, chỉ ra đúng khung', r.ok === false && r.why === 'thap_diem' && r.date === '2026-10-19' && r.h === 17, r);
    r = await book(t, td, [['2026-10-19', 20], ['2026-10-20', 9]]);
    ok('… T2 20:00 (buổi tối) → thap_diem', r.ok === false && r.why === 'thap_diem' && r.h === 20, r);
    ok('… không ghi dòng nào', rowsOf(t, 'B931DY').length === 0);
    r = await book(t, td, [['2026-10-19', 6], ['2026-10-21', 16], ['2026-10-23', 12]]);
    ok('… T2 06:00 (buổi đầu) + T4 16:00 (buổi cuối 16:00–17:00) + T6 12:00 → ok', r.ok && rowsOf(t, 'B931DY', 'Đã đặt').length === 3, r.error || r.why);
    r = await change(t, td, ['2026-10-21', 16], ['2026-10-22', 17]);
    ok('… đổi T4 16:00 → T5 17:00 → thap_diem, không ghi', r.ok === false && r.why === 'thap_diem' && rowsOf(t, 'B931DY', 'Đã đặt').length === 3, r.why);
    r = await change(t, td, ['2026-10-21', 16], ['2026-10-22', 8]);
    ok('… đổi T4 16:00 → T5 08:00 → ok (còn 1 lượt)', r.ok && r.mine.changesLeft === 1, r.error || r.why);
    const ct = await login(t, 'chu thuong', '0032');
    ok('"  bAN   NGÀY " (hoa thường, khoảng trắng thừa) → vẫn là gói ban ngày', ct.offpeak && JSON.stringify(ct.offpeak.hours) === OFF_H, ct.offpeak);
    const tt = await login(t, 'toan thoi', '0033');
    ok('"Toàn thời gian" → không có offpeak', !('offpeak' in tt), Object.keys(tt));
    r = await book(t, tt, [['2026-10-19', 6], ['2026-10-20', 20]]);
    ok('… đặt T2 06:00 + T3 20:00 → ok', r.ok, r.error || r.why);
    const gs = await login(t, 'go sai', '0035');
    ok('Giá trị lạ ("Ban ngày 6-16") → toàn thời gian (chỉ đúng "Ban ngày" / "Thấp điểm" mới giới hạn)', !('offpeak' in gs), gs.offpeak);

    /* C · gói 1:2 ban ngày (ô ghi tên cũ "Thấp điểm"): mọi khung trong 06:00–17:00 (khung ghép bỏ 01/11) */
    const dt = await login(t, 'doi thap', '0034');
    ok('K. Đôi Thấp (Quyết · 1:2 · "Thấp điểm" = tên cũ của ban ngày) → duo.duoHours mọi khung + offpeak.hours', JSON.stringify(duo(dt).duoHours) === '[6,7,8,9,10,11,12,13,14,15,16,17,18,19,20]' && dt.offpeak && JSON.stringify(dt.offpeak.hours) === OFF_H, [duo(dt).duoHours, dt.offpeak]);
    r = await book(t, dt, [['2026-10-19', 17], ['2026-10-20', 9]]);
    ok('… T2 17:00 (ngoài gói ban ngày) → thap_diem', r.ok === false && r.why === 'thap_diem' && r.h === 17, r);
    const nn = await login(t, 'ngoc nam', '0002');
    r = await book(t, nn, [['2026-10-22', 17], ['2026-10-23', 9]]);
    ok('Ngọc Nam (Quyết · 1:2 · toàn thời gian) đặt T5 17:00 + T6 09:00, đều một mình → ok', r.ok, r.error || r.why);
    const pDT = (duo(r).peers || []).find(x => x.short === 'K. Đôi Thấp'), pC1 = (duo(r).peers || []).find(x => x.short === 'K. Cặp Một');
    ok('… danh sách mời: K. Đôi Thấp mang khung giờ gói (hours), K. Cặp Một không — không lộ Mã KH', pDT && JSON.stringify(pDT.hours) === OFF_H && pC1 && !('hours' in pC1) && !('key' in pDT) && !!pDT.id, [pDT, pC1]);
    const dt2 = await boot(t, dt);
    ok('K. Đôi Thấp không thấy chờ ghép ở T5 17:00 (ngoài gói), thấy ở T6 09:00', !duo(dt2).wait['2026-10-22|17'] && duo(dt2).wait['2026-10-23|9'] === 'Ngọc Nam', duo(dt2).wait);
    const c1 = await login(t, 'cap mot', '0025');
    ok('K. Cặp Một (toàn thời gian) thấy cả hai khung chờ ghép', duo(c1).wait['2026-10-22|17'] === 'Ngọc Nam' && duo(c1).wait['2026-10-23|9'] === 'Ngọc Nam', duo(c1).wait);
    r = await invite(t, nn, ['2026-10-22', 17], pDT.id);
    ok('Ngọc Nam mời K. Đôi Thấp vào T5 17:00 (ngoài gói của bạn ấy) → khong_hop_le · nguoi_moi, không ghi dòng Mời', r.ok === false && r.why === 'nguoi_moi' && rowsOf(t, 'B902DY', 'Mời').length === 0, r);
    r = await invite(t, nn, ['2026-10-23', 9], pDT.id);
    ok('… mời vào T6 09:00 (trong gói) → ok, một dòng Mời', r.ok && rowsOf(t, 'B902DY', 'Mời').length === 1, r.error || r.why);
    const dt3 = await boot(t, dt);
    ok('K. Đôi Thấp thấy lời mời T6 09:00', JSON.stringify(duo(dt3).invIn) === JSON.stringify([{ date: '2026-10-23', h: 9, from: 'Ngọc Nam' }]), duo(dt3).invIn);
    r = await book(t, dt, [['2026-10-23', 9], ['2026-10-20', 11]]);
    ok('… nhận: đặt T6 09:00 (vào nhóm) + T3 11:00 → ok, tập đôi cùng Ngọc Nam', r.ok && duo(r).pairs['2026-10-23|9'] === 'Ngọc Nam', r.error || r.why || duo(r));
  }
  {
    /* D · Lịch coach: lưới cũ chưa có hàng 12:00 → coach không nhận 12:00 (Coach nghỉ) cho tới khi thêm hàng · lưới có 12:00 bỏ tick */
    const SC = [['', '— LỊCH COACH'], []]
      .concat(grid('Quyết Hán', (i, h) => i < 6, false, HRS_OLD), [[]],
              grid('Bích Ngọc', (i, h) => i < 6 && h !== 12), [[]],
              grid('Hiền Mai', (i, h) => i < 6));
    const t = await setup(vn('2026-10-18', '07:00'), { members: OFFM, sched: SC });
    const nam = await login(t, 'duc nam', '0001');
    ok('Quyết (lưới cũ, chưa có hàng 12:00) → 12:00 T2–T7 "off", 11:00 / 14:00 vẫn nhận', ['19', '20', '21', '22', '23', '24'].every(dd => at(nam, '2026-10-' + dd + '|12') === 'off') && !at(nam, '2026-10-19|11') && !at(nam, '2026-10-19|14'), nam.coachAt);
    let r = await book(t, nam, [['2026-10-19', 12], ['2026-10-21', 18]]);
    ok('… đặt T2 12:00 → coach_nghi', r.ok === false && r.why === 'coach_nghi', r.why);
    const td = await login(t, 'thap diem', '0031');
    ok('Bích Ngọc bỏ tick 12:00 → K. Thấp Điểm thấy 12:00 "off", 09–11 · 14 nhận', at(td, '2026-10-19|12') === 'off' && !at(td, '2026-10-19|9') && !at(td, '2026-10-19|14'), td.coachAt);
    r = await book(t, td, [['2026-10-19', 12], ['2026-10-20', 9]]);
    ok('… đặt T2 12:00 → coach_nghi (lịch coach xét trước gói)', r.ok === false && r.why === 'coach_nghi', r.why);
    const hai = await login(t, 'thu hai', '0022');
    ok('Hiền Mai (lưới có 12:00, tick T2–T7) → 12:00 nhận, CN nghỉ', !at(hai, '2026-10-19|12') && at(hai, '2026-10-25|12') === 'off', [at(hai, '2026-10-19|12'), at(hai, '2026-10-25|12')]);
    r = await book(t, hai, [['2026-10-19', 12], ['2026-10-20', 12]]);
    ok('… đặt T2 12:00 + T3 12:00 → ok', r.ok, r.error || r.why);
  }
  {
    /* E · giữa tuần (đặt muộn 12 giờ) — gói ban ngày: khung sớm nhất đặt được phải nằm trong gói */
    const t = await setup(vn('2026-10-21', '20:30'), { members: OFFM });
    const td = await login(t, 'thap diem', '0031');
    ok('T4 21.10 20:30 → K. Thấp Điểm đặt muộn: còn T5 · T6 (khung trong gói ≥ 12 giờ: T5 09:00 trở đi; T7 24.10 phòng nghỉ)', td.mode === 'book' && td.limits.max === 2, [td.mode, td.limits]);
    let r = await book(t, td, [['2026-10-22', 8], ['2026-10-23', 9]]);
    ok('… T5 08:00 (trong gói, 11 giờ 30 nữa) → duoi_12h', r.ok === false && r.why === 'duoi_12h' && r.h === 8, r);
    r = await book(t, td, [['2026-10-22', 17], ['2026-10-23', 9]]);
    ok('… T5 17:00 → thap_diem', r.ok === false && r.why === 'thap_diem' && r.h === 17, r);
    r = await book(t, td, [['2026-10-22', 9], ['2026-10-23', 15]]);
    ok('… T5 09:00 (12 giờ 30 nữa) + T6 15:00 → ok', r.ok, r.error || r.why);
    /* thứ tự lý do: ngoài gói xét trước "dưới 12 giờ" (T5 17:00 lúc T5 06:30 — vừa ngoài gói vừa dưới 12 giờ) */
    const t2 = await setup(vn('2026-10-22', '06:30'), { members: OFFM });
    const td2 = await login(t2, 'thap diem', '0031');
    r = await book(t2, td2, [['2026-10-22', 17], ['2026-10-23', 9]]);
    ok('… T5 06:30: chọn T5 17:00 (ngoài gói, 10 giờ 30 nữa) → thap_diem (ngoài gói xét trước "dưới 12 giờ")', r.ok === false && r.why === 'thap_diem' && r.h === 17, r);
  }

  console.log('\n== 21. Giao thoa: gói ban ngày × coach bận (khách khác / tập thử) · phòng đầy · số ngày còn lại · Lịch coach · ghép 1:2 · buổi cũ ngoài gói · hết hạn · đặt muộn ==');
  /* thêm 3 khách của Bích Ngọc: 1 toàn thời gian (so sánh) · 1 ban ngày nữa (tranh khung) · 1 ban ngày hết hạn T4 21.10 */
  const OFF2 = OFFM.concat([['936', 'Khách Ngọc Đủ', 'Bích Ngọc', '0900000036', 'B936DY', '1:1', 'Toàn thời gian'],
                            ['938', 'Khách Thấp Hai', 'Bích Ngọc', '0900000038', 'B938DY', '1:1', 'Ban ngày'],
                            ['939', 'Khách Hạn Ngắn', 'Bích Ngọc', '0900000039', 'B939DY', '1:1', 'Ban ngày', '2026-10-21']]);
  const D2T = { '2026-10-19': 'T2', '2026-10-20': 'T3', '2026-10-21': 'T4', '2026-10-22': 'T5', '2026-10-23': 'T6', '2026-10-24': 'T7', '2026-10-25': 'CN' };
  const OFFH = [6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16];
  let rn = 0;
  /* dòng sổ ghi sẵn (17 cột B..R) của một khách: kh · tên · tên ngắn · coach · loại · ngày · giờ */
  const srow = (kh, name, short, coach, kind, date, h) => [kh + '-W43', 1, W, date, D2T[date], (h < 10 ? '0' : '') + h + ':00', name, short, coach, kind,
    'Đã đặt', 'Đặt', '', '2026-10-18 06:30:00', 'ridgiaothoa' + String(++rn).padStart(4, '0'), kh, short + ' · X'];
  /* khách bịa chỉ có trên sổ (không có trong MEMBERS) — như khách cũ của coach: mỗi khung một người khác */
  const other = (n, coach, kind, date, h) => srow('B7' + n + 'DY', 'Khách Sổ ' + n, 'K. Sổ ' + n, coach, kind, date, h);
  /* Ngọc bận cả 11 khung trong gói (06 … 16) của các ngày `days` */
  const ngocBusy = days => { const out = []; days.forEach((d, i) => OFFH.forEach((h, j) => out.push(other(100 + i * 10 + j, 'Bích Ngọc', '1:1', d, h)))); return out; };
  const busyAll = (s, d) => OFFH.every(h => at(s, d + '|' + h) === 'busy');
  {
    /* A · coach bận cả 11 khung trong gói của T2: 10 khung do khách khác của Ngọc đã đặt, 12:00 do khách tập thử Ngọc nhận */
    const t = await setup(vn('2026-10-18', '07:00'), { members: OFF2,
      log: [other(51, 'Bích Ngọc', '1:1', '2026-10-19', 9), other(52, 'Bích Ngọc', '1:1', '2026-10-19', 10), other(53, 'Bích Ngọc', '1:1', '2026-10-19', 11),
            other(54, 'Bích Ngọc', '1:1', '2026-10-19', 14), other(55, 'Bích Ngọc', '1:1', '2026-10-19', 6), other(56, 'Bích Ngọc', '1:1', '2026-10-19', 7),
            other(57, 'Bích Ngọc', '1:1', '2026-10-19', 8), other(58, 'Bích Ngọc', '1:1', '2026-10-19', 15), other(59, 'Bích Ngọc', '1:1', '2026-10-19', 16),
            other(60, 'Bích Ngọc', '1:1', '2026-10-19', 13)],
      trials: [['', '21', '2026-10-19', '12:00', 'Khách Thử 21', '0911111121', '', 'Chờ xác nhận', 'Bích Ngọc']] });
    const td = await login(t, 'thap diem', '0031');
    ok('A · K. Thấp Điểm (Ngọc · ban ngày): T2 06 … 16 đều "busy" (khách khác + tập thử 12:00)', busyAll(td, '2026-10-19'), td.coachAt);
    ok('… T2 không còn khung trong gói → không tính là ngày đặt được: tối đa 4 (T3–T6; T7 phòng nghỉ, CN Ngọc nghỉ), tối thiểu 2', td.mode === 'book' && td.limits.min === 2 && td.limits.max === 4, td.limits);
    let r = await book(t, td, [['2026-10-19', 12], ['2026-10-20', 9]]);
    ok('… chọn T2 12:00 (tập thử chiếm) + T3 09:00 → het_cho chỉ ra T2 12:00, không ghi dòng nào', fullOnly(r, '2026-10-19', 12) && rowsOf(t, 'B931DY').length === 0, r);
    r = await book(t, td, [['2026-10-19', 17], ['2026-10-20', 9]]);
    ok('… chọn T2 17:00 (coach rảnh nhưng ngoài gói) → thap_diem, không phải het_cho', r.ok === false && r.why === 'thap_diem' && r.h === 17, r);
    const nd = await login(t, 'ngoc du', '0036');
    ok('K. Ngọc Đủ (cùng coach · toàn thời gian): T2 vẫn là ngày đặt được (còn khung ngoài 06–17) → tối đa 4 (5 ngày T2–T6 đặt được)', nd.limits.max === 4 && !at(nd, '2026-10-19|17'), [nd.limits, at(nd, '2026-10-19|17')]);
    r = await book(t, nd, [['2026-10-19', 17], ['2026-10-20', 9]]);
    ok('… đặt T2 17:00 + T3 09:00 → ok', r.ok, r.error || r.why);
    const td2 = await boot(t, td);
    ok('K. Thấp Điểm thấy T3 09:00 "busy" (Ngọc Đủ vừa đặt), T3 10:00 trống', at(td2, '2026-10-20|9') === 'busy' && !at(td2, '2026-10-20|10'), td2.coachAt);
    r = await book(t, td2, [['2026-10-20', 9], ['2026-10-21', 9]]);
    ok('… chọn T3 09:00 → het_cho chỉ ra T3 09:00', fullOnly(r, '2026-10-20', 9), r);
    r = await book(t, td2, [['2026-10-20', 10], ['2026-10-21', 9]]);
    ok('… T3 10:00 + T4 09:00 → ok, 2 dòng', r.ok && rowsOf(t, 'B931DY', 'Đã đặt').length === 2, r.error || r.why);
    const th = await login(t, 'thap hai', '0038');
    r = await book(t, th, [['2026-10-21', 9], ['2026-10-22', 12]]);
    ok('K. Thấp Hai (Ngọc · ban ngày) tranh T4 09:00 với K. Thấp Điểm → het_cho chỉ ra T4 09:00 (mỗi coach một suất)', fullOnly(r, '2026-10-21', 9), r);
    r = await book(t, th, [['2026-10-21', 10], ['2026-10-22', 12]]);
    ok('… T4 10:00 + T5 12:00 → ok', r.ok, r.error || r.why);
  }
  {
    /* B · Ngọc kín cả 11 khung trong gói T2–T5 → khách ban ngày chỉ còn T6: tối thiểu / tối đa còn 1 */
    const t = await setup(vn('2026-10-18', '07:00'), { members: OFF2, log: ngocBusy(['2026-10-19', '2026-10-20', '2026-10-21', '2026-10-22']) });
    const td = await login(t, 'thap diem', '0031');
    ok('B · K. Thấp Điểm: T2–T5 kín trong gói, chỉ còn T6 → tối thiểu 1, tối đa 1, mode book', td.mode === 'book' && td.limits.min === 1 && td.limits.max === 1, [td.mode, td.limits]);
    const nd = await login(t, 'ngoc du', '0036');
    ok('… K. Ngọc Đủ (cùng coach · toàn thời gian) vẫn tối thiểu 2 / tối đa 4 (khung ngoài 06–17 còn trống ở cả T2–T6)', nd.limits.min === 2 && nd.limits.max === 4, nd.limits);
    let r = await book(t, td, [['2026-10-23', 9], ['2026-10-22', 17]]);
    ok('… chọn T6 09:00 + T5 17:00 → thap_diem ở T5 17:00', r.ok === false && r.why === 'thap_diem' && r.date === '2026-10-22' && r.h === 17, r);
    r = await book(t, td, [['2026-10-23', 9], ['2026-10-21', 10]]);
    ok('… chọn 2 buổi khi tối đa 1 → qua_so_buoi (trang không cho chọn quá)', r.ok === false && r.why === 'qua_so_buoi', [r.error, r.why]);
    r = await book(t, td, [['2026-10-22', 9]]);
    ok('… chọn T5 09:00 (coach bận) → het_cho chỉ ra T5 09:00', fullOnly(r, '2026-10-22', 9), [r.error, r.why, r.full]);
    r = await book(t, td, [['2026-10-23', 9]]);
    ok('… đặt một buổi T6 09:00 → ok (đủ tối thiểu 1)', r.ok && rowsOf(t, 'B931DY', 'Đã đặt').length === 1, r.error || r.why);
    ok('… phiếu: không thêm được buổi nào (hết ngày còn khung trong gói)', r.ok && r.mode === 'ticket' && r.limits.add === 0, r.limits);
    const th = await login(t, 'thap hai', '0038');
    ok('K. Thấp Hai: T6 09:00 "busy", còn T6 06 · 07 · 08 · 10 · 11 · 12 · 13 · 14 · 15 · 16 → tối thiểu 1 / tối đa 1', at(th, '2026-10-23|9') === 'busy' && th.limits.min === 1 && th.limits.max === 1, [at(th, '2026-10-23|9'), th.limits]);
    r = await book(t, th, [['2026-10-23', 9]]);
    ok('… chọn T6 09:00 → het_cho', fullOnly(r, '2026-10-23', 9), r);
    r = await book(t, th, [['2026-10-23', 14]]);
    ok('… T6 14:00 → ok', r.ok, r.error || r.why);
  }
  {
    /* C · Ngọc kín cả 11 khung trong gói T2–T6 → khách ban ngày của Ngọc không còn gì: mode closed; khách toàn thời gian vẫn đặt */
    const t = await setup(vn('2026-10-18', '07:00'), { members: OFF2, log: ngocBusy(['2026-10-19', '2026-10-20', '2026-10-21', '2026-10-22', '2026-10-23']) });
    const td = await login(t, 'thap diem', '0031');
    ok('C · K. Thấp Điểm: mọi khung trong gói đều kín → mode closed, tối đa 0; vẫn có offpeak để trang nói đúng lý do', td.mode === 'closed' && td.limits.max === 0 && td.offpeak && OFFH.every(h => busyAll(td, '2026-10-19')), [td.mode, td.limits]);
    let r = await book(t, td, [['2026-10-23', 9]]);
    ok('… gửi thẳng T6 09:00 (coach bận) → không ghi: tối đa 0 nên báo qua_so_buoi', r.ok === false && r.why === 'qua_so_buoi' && rowsOf(t, 'B931DY').length === 0, [r.error, r.why]);
    r = await book(t, td, [['2026-10-23', 17]]);
    ok('… gửi thẳng T6 17:00 (coach rảnh, ngoài gói) → thap_diem', r.ok === false && r.why === 'thap_diem', r);
    const nd = await login(t, 'ngoc du', '0036');
    ok('… K. Ngọc Đủ (toàn thời gian) mode book, tối đa 4', nd.mode === 'book' && nd.limits.max === 4, [nd.mode, nd.limits]);
  }
  {
    /* D · Lịch coach: Ngọc không nhận khách 06:00–17:00 ở T2–T7 (chỉ chiều tối) · CN nhận 06 → 17 */
    const SC = [['', '— LỊCH COACH'], []].concat(grid('Bích Ngọc', (i, h) => i < 6 ? h >= 17 : h <= 17));
    const t = await setup(vn('2026-10-18', '07:00'), { members: OFF2, sched: SC });
    const td = await login(t, 'thap diem', '0031');
    ok('D · K. Thấp Điểm: T2–T6 06 … 16 đều "off" (coach không nhận), CN trong gói nhận', ['19', '20', '21', '22', '23'].every(dd => OFFH.every(h => at(td, '2026-10-' + dd + '|' + h) === 'off')) && OFFH.every(h => !at(td, '2026-10-25|' + h)), td.coachAt);
    ok('… chỉ còn CN → tối thiểu 1 / tối đa 1', td.mode === 'book' && td.limits.min === 1 && td.limits.max === 1, [td.mode, td.limits]);
    let r = await book(t, td, [['2026-10-19', 9]]);
    ok('… T2 09:00 → coach_nghi (lịch coach xét trước gói)', r.ok === false && r.why === 'coach_nghi', r.why);
    r = await book(t, td, [['2026-10-25', 17]]);
    ok('… CN 17:00 (coach có tick nhưng ngoài gói) → thap_diem', r.ok === false && r.why === 'thap_diem', r.why);
    r = await book(t, td, [['2026-10-25', 16]]);
    ok('… CN 16:00 (khung cuối của gói) → ok', r.ok, r.error || r.why);
    const nd = await login(t, 'ngoc du', '0036');
    r = await book(t, nd, [['2026-10-19', 17], ['2026-10-20', 18]]);
    ok('K. Ngọc Đủ (toàn thời gian) đặt T2 17:00 + T3 18:00 → ok', r.ok, r.error || r.why);
    const SC2 = [['', '— LỊCH COACH'], []].concat(grid('Bích Ngọc', (i, h) => i < 6 && h >= 17));
    const t2 = await setup(vn('2026-10-18', '07:00'), { members: OFF2, sched: SC2 });
    const td2 = await login(t2, 'thap diem', '0031');
    ok('… Ngọc không nhận 06–17 cả tuần (CN nghỉ) → K. Thấp Điểm mode closed, tối đa 0', td2.mode === 'closed' && td2.limits.max === 0, [td2.mode, td2.limits]);
  }
  {
    /* E · phòng đầy · gói 1:2 ban ngày vào nhóm có sẵn */
    const q = (kh, name, short, date, h) => srow(kh, name, short, 'Quyết Hán', '1:2', date, h);
    const t = await setup(vn('2026-10-18', '07:00'), { members: OFF2, log: [
      other(71, 'Quyết Hán', '1:1', '2026-10-20', 10), other(72, 'Hiền Mai', '1:1', '2026-10-20', 10), other(73, 'Khải Phan', '1:1', '2026-10-20', 10), other(74, 'Lâm Nguyễn', '1:1', '2026-10-20', 10),
      other(75, 'Hiền Mai', '1:1', '2026-10-20', 11), other(76, 'Khải Phan', '1:1', '2026-10-20', 11), other(77, 'Lâm Nguyễn', '1:1', '2026-10-20', 11),
      q('B902DY', 'Ninh Ngọc Nam', 'Ngọc Nam', '2026-10-20', 11), q('B925DY', 'Khách Cặp Một', 'K. Cặp Một', '2026-10-20', 17),
      q('B925DY', 'Khách Cặp Một', 'K. Cặp Một', '2026-10-22', 17), q('B926DY', 'Khách Cặp Hai', 'K. Cặp Hai', '2026-10-22', 11)] });
    const td = await login(t, 'thap diem', '0031');
    ok('E · T3 10:00 phòng đủ 4 suất (4 coach khác) — K. Thấp Điểm thấy đầy, coach của mình rảnh', td.taken['2026-10-20|10'] === 4 && !at(td, '2026-10-20|10'), [td.taken['2026-10-20|10'], at(td, '2026-10-20|10')]);
    let r = await book(t, td, [['2026-10-20', 10], ['2026-10-21', 9]]);
    ok('… chọn T3 10:00 → het_cho (phòng đầy)', fullOnly(r, '2026-10-20', 10), r);
    const dt = await login(t, 'doi thap', '0034');
    ok('K. Đôi Thấp (Quyết · 1:2 · ban ngày): T3 11:00 phòng đầy nhưng "join" (Ngọc Nam chờ) → có trong danh sách chờ', dt.taken['2026-10-20|11'] === 4 && at(dt, '2026-10-20|11') === 'join' && duo(dt).wait['2026-10-20|11'] === 'Ngọc Nam', [dt.taken['2026-10-20|11'], at(dt, '2026-10-20|11'), duo(dt).wait]);
    ok('… T3 17:00 K. Cặp Một chờ ("join" trong coachAt) nhưng ngoài gói → không nằm trong danh sách chờ', at(dt, '2026-10-20|17') === 'join' && !duo(dt).wait['2026-10-20|17'], duo(dt).wait);
    r = await book(t, dt, [['2026-10-20', 17], ['2026-10-21', 9]]);
    ok('… chọn T3 17:00 → thap_diem (không được vào nhóm ngoài gói)', r.ok === false && r.why === 'thap_diem' && r.h === 17, r);
    r = await book(t, dt, [['2026-10-20', 11], ['2026-10-21', 9]]);
    ok('… T3 11:00 (vào nhóm khi phòng đầy) + T4 09:00 → ok, tập đôi cùng Ngọc Nam, phòng T3 11:00 vẫn 4 suất', r.ok && duo(r).pairs['2026-10-20|11'] === 'Ngọc Nam' && r.taken['2026-10-20|11'] === 4, r.error || r.why || [duo(r).pairs, r.taken]);
    /* F · đổi lịch / ghép: T4 09:00 đang lẻ → T5 17:00 (nhóm chờ, ngoài gói) bị chặn kể cả kiểu "Ghép"; → T5 11:00 (nhóm chờ, trong gói) là Ghép */
    r = await change(t, dt, ['2026-10-21', 9], ['2026-10-22', 17]);
    ok('F · K. Đôi Thấp dời T4 09:00 → T5 17:00 (K. Cặp Một chờ) → thap_diem, không ghi', r.ok === false && r.why === 'thap_diem' && rowsOf(t, 'B934DY', 'Đã đặt').length === 2, r);
    r = await change(t, dt, ['2026-10-21', 9], ['2026-10-22', 11]);
    ok('… dời T4 09:00 → T5 11:00 (K. Cặp Hai chờ) → ok, là "Ghép" (không tính lượt đổi)', r.ok && duo(r).pairs['2026-10-22|11'] === 'Cặp Hai' && r.mine.changes === 0 && r.mine.changesLeft === 2, r.error || r.why || [duo(r).pairs, r.mine]);
  }
  {
    /* G · buổi đặt TRƯỚC khi chuyển sang gói ban ngày (T2 18:00, T3 17:00) vẫn giữ; đổi / thêm phải vào khung trong gói */
    const mine = (date, h) => srow('B931DY', 'Khách Thấp Điểm', 'K. Thấp Điểm', 'Bích Ngọc', '1:1', date, h);
    const t = await setup(vn('2026-10-18', '07:00'), { members: OFF2, log: [mine('2026-10-19', 18), mine('2026-10-20', 17)] });
    const td = await login(t, 'thap diem', '0031');
    ok('G · K. Thấp Điểm có sẵn T2 18:00 + T3 17:00 (ngoài gói) → mode ticket, 2 buổi vẫn còn', td.mode === 'ticket' && JSON.stringify(td.mine.sessions.map(s => s.date + ' ' + s.h)) === JSON.stringify(['2026-10-19 18', '2026-10-20 17']), td.mine.sessions);
    ok('… thêm được 2 (T4 · T5 · T6 còn khung trong gói, tối đa 4 buổi)', td.limits.add === 2, td.limits);
    let r = await change(t, td, ['2026-10-19', 18], ['2026-10-21', 17]);
    ok('… đổi T2 18:00 → T4 17:00 → thap_diem', r.ok === false && r.why === 'thap_diem', r);
    r = await change(t, td, ['2026-10-19', 18], ['2026-10-21', 10]);
    ok('… đổi T2 18:00 → T4 10:00 → ok', r.ok && JSON.stringify(r.mine.sessions.map(s => s.date + ' ' + s.h)) === JSON.stringify(['2026-10-20 17', '2026-10-21 10']), r.error || r.why || r.mine.sessions);
    r = await book(t, td, [['2026-10-22', 17]]);
    ok('… thêm T5 17:00 → thap_diem', r.ok === false && r.why === 'thap_diem', r);
    r = await book(t, td, [['2026-10-22', 15]]);
    ok('… thêm T5 15:00 → ok, 3 buổi (T3 17:00 ngoài gói vẫn giữ)', r.ok && r.mine.sessions.length === 3 && r.mine.sessions.some(s => s.h === 17), r.error || r.why || r.mine.sessions);
  }
  {
    /* H · gói ban ngày hết hạn T4 21.10: hết hạn xét trước gói · I · đặt muộn giữa tuần + coach bận đúng khung sớm nhất */
    const t = await setup(vn('2026-10-18', '07:00'), { members: OFF2 });
    const hn = await login(t, 'han ngan', '0039');
    ok('H · K. Hạn Ngắn (ban ngày, hết hạn T4 21.10) → tối đa 3 (T2–T4)', hn.mode === 'book' && hn.limits.max === 3 && hn.offpeak, [hn.mode, hn.limits]);
    let r = await book(t, hn, [['2026-10-22', 17], ['2026-10-19', 9]]);
    ok('… T5 17:00 (sau hạn và ngoài gói) → het_han (hết hạn xét trước)', r.ok === false && r.why === 'het_han' && r.date === '2026-10-22', r);
    r = await book(t, hn, [['2026-10-19', 17], ['2026-10-20', 9]]);
    ok('… T2 17:00 → thap_diem', r.ok === false && r.why === 'thap_diem', r);
    r = await book(t, hn, [['2026-10-19', 9], ['2026-10-21', 14]]);
    ok('… T2 09:00 + T4 14:00 (ngày cuối của gói) → ok', r.ok, r.error || r.why);
    const t2 = await setup(vn('2026-10-21', '20:30'), { members: OFF2, log: [other(81, 'Bích Ngọc', '1:1', '2026-10-22', 9)] });
    const td = await login(t2, 'thap diem', '0031');
    ok('I · T4 20:30: K. Thấp Điểm còn T5 · T6 (T5 09:00 coach bận, T5 10:00 vẫn ≥ 12 giờ)', td.limits.max === 2 && at(td, '2026-10-22|9') === 'busy', [td.limits, at(td, '2026-10-22|9')]);
    r = await book(t2, td, [['2026-10-22', 9], ['2026-10-23', 9]]);
    ok('… T5 09:00 → het_cho', fullOnly(r, '2026-10-22', 9), r);
    r = await book(t2, td, [['2026-10-22', 10], ['2026-10-23', 9]]);
    ok('… T5 10:00 + T6 09:00 → ok', r.ok, r.error || r.why);
  }

  console.log('\n== 22. Gói 1:2 đặt mọi khung như gói 1:1 (chủ studio bỏ khung ghép 01/11) · ghép / mời ở khung bất kỳ ==');
  {
    const t = await setup(vn('2026-10-18', '07:00'));
    const nn = await login(t, 'ngoc nam', '0002');
    let r = await book(t, nn, [['2026-10-19', 10], ['2026-10-20', 14], ['2026-10-21', 6], ['2026-10-23', 20]]);
    ok('Ngọc Nam (Quyết · 1:2) đặt T2 10:00 + T3 14:00 + T4 06:00 + T6 20:00 (trước 01/11 đều ngoài khung ghép) → ok, 4 dòng, mỗi khung 1 suất',
       r.ok && rowsOf(t, 'B902DY', 'Đã đặt').length === 4 && r.taken['2026-10-19|10'] === 1 && r.taken['2026-10-20|14'] === 1, r.error || r.why);
    const nam = await login(t, 'duc nam', '0001');
    ok('H. Đức Nam (Quyết · 1:1) thấy T2 10:00 "busy" (coach đang có nhóm 1:2), không có danh sách / tên khách 1:2', at(nam, '2026-10-19|10') === 'busy' && !('duo' in nam), [at(nam, '2026-10-19|10'), Object.keys(nam)]);
    let c1 = await login(t, 'cap mot', '0025');
    ok('K. Cặp Một (Quyết · 1:2) thấy T2 10:00 · T3 14:00 · T4 06:00 · T6 20:00 "join" + tên Ngọc Nam đang chờ',
       ['2026-10-19|10', '2026-10-20|14', '2026-10-21|6', '2026-10-23|20'].every(k => at(c1, k) === 'join' && duo(c1).wait[k] === 'Ngọc Nam'), [c1.coachAt, duo(c1).wait]);
    r = await book(t, c1, [['2026-10-19', 10], ['2026-10-22', 12]]);
    ok('… đặt T2 10:00 (vào nhóm) + T5 12:00 → ok, tập đôi cùng Ngọc Nam, phòng T2 10:00 vẫn 1 suất', r.ok && duo(r).pairs['2026-10-19|10'] === 'Ngọc Nam' && r.taken['2026-10-19|10'] === 1, r.error || r.why || duo(r));
    const c2id = peer(r, 'K. Cặp Hai');
    r = await invite(t, nn, ['2026-10-20', 14], c2id);
    ok('Ngọc Nam mời K. Cặp Hai vào T3 14:00 → ok, một dòng Mời', r.ok && rowsOf(t, 'B902DY', 'Mời').length === 1, r.error || r.why);
    let c2 = await login(t, 'cap hai', '0026');
    ok('K. Cặp Hai thấy lời mời T3 14:00', inv(c2) === '[{"date":"2026-10-20","h":14,"from":"Ngọc Nam"}]', duo(c2).invIn);
    r = await book(t, c2, [['2026-10-20', 14], ['2026-10-22', 8]]);
    ok('… nhận: đặt T3 14:00 + T5 08:00 → ok, tập đôi cùng Ngọc Nam', r.ok && duo(r).pairs['2026-10-20|14'] === 'Ngọc Nam', r.error || r.why || duo(r));
    c1 = await boot(t, c1);
    r = await change(t, c1, ['2026-10-22', 12], ['2026-10-23', 20]);
    ok('K. Cặp Một dời T5 12:00 (đang lẻ) → T6 20:00 (Ngọc Nam chờ) → "Ghép", không tính lượt đổi', r.ok && duo(r).pairs['2026-10-23|20'] === 'Ngọc Nam' && r.mine.changesLeft === 2, r.error || r.why || r.mine);
    const mot = await login(t, 'thu mot', '0021');
    r = await book(t, mot, [['2026-10-21', 6], ['2026-10-22', 7]]);
    ok('K. Thứ Một (Quyết · 1:1) chọn T4 06:00 (Quyết có nhóm 1:2) → het_cho chỉ ra T4 06:00', fullOnly(r, '2026-10-21', 6), r);
  }

  console.log('\n== 23. Đổi giờ trong cùng ngày (chủ studio 04/11): buổi đang có ≥ 24 giờ, khung mới ≥ 12 giờ, tính một lượt như mọi lần đổi ==');
  {
    const t = await setup(vn('2026-10-18', '07:00'));
    let nam = await login(t, 'duc nam', '0001');
    let r = await book(t, nam, [['2026-10-21', 20], ['2026-10-22', 19], ['2026-10-23', 18]]);
    ok('H. Đức Nam (Quyết · 1:1) đặt T4 20:00 · T5 19:00 · T6 18:00 → ok', r.ok, r.error || r.why);
    const mot = await login(t, 'thu mot', '0021');
    r = await book(t, mot, [['2026-10-22', 7], ['2026-10-23', 10]]);
    ok('K. Thứ Một (cùng coach Quyết) đặt T5 07:00 · T6 10:00 → ok', r.ok, r.error || r.why);
    t.clock.now = vn('2026-10-20', '19:30');
    nam = await boot(t, nam);
    const n0 = rowsOf(t, 'B901DY').length;
    r = await change(t, nam, ['2026-10-21', 20], ['2026-10-21', 7]);
    ok('T3 19:30 · đổi T4 20:00 (24,5 giờ) → T4 07:00 (11,5 giờ) cùng ngày → duoi_12h, không ghi', r.ok === false && r.why === 'duoi_12h' && rowsOf(t, 'B901DY').length === n0, r.why);
    r = await change(t, nam, ['2026-10-21', 20], ['2026-10-21', 8]);
    ok('… → T4 08:00 (12,5 giờ) → ok, "Đổi", bản 2, còn 1 lượt',
       r.ok && r.mine.ver === 2 && r.mine.changesLeft === 1 && r.mine.sessions.some(x => x.date === '2026-10-21' && x.h === 8) && !r.mine.sessions.some(x => x.date === '2026-10-21' && x.h === 20), r.error || r.why || r.mine);
    const rs = rowsOf(t, 'B901DY'), old = rs.find(x => x[4] === '2026-10-21' && x[6] === '20:00'), nw = rs.find(x => x[4] === '2026-10-21' && x[6] === '08:00');
    ok('… dòng cũ "Đã đổi" + "Đổi sang T4 21.10 · 08:00"; dòng mới "Đã đặt" · "Đổi" + "Đổi từ T4 21.10 · 20:00"',
       !!(old && nw) && old[11] === 'Đã đổi' && old[13] === 'Đổi sang T4 21.10 · 08:00' && nw[11] === 'Đã đặt' && nw[12] === 'Đổi' && nw[13] === 'Đổi từ T4 21.10 · 20:00', [old, nw]);
    ok('… phòng: T4 20:00 trống, T4 08:00 một suất', !(r.taken['2026-10-21|20'] > 0) && r.taken['2026-10-21|8'] === 1, [r.taken['2026-10-21|20'], r.taken['2026-10-21|8']]);
    const mot2 = await boot(t, mot);
    ok('… K. Thứ Một thấy T4 08:00 "busy", T4 20:00 rảnh', at(mot2, '2026-10-21|8') === 'busy' && !at(mot2, '2026-10-21|20'), [at(mot2, '2026-10-21|8'), at(mot2, '2026-10-21|20')]);
    const n1 = rowsOf(t, 'B901DY').length;
    r = await change(t, nam, ['2026-10-22', 19], ['2026-10-22', 19]);
    ok('"Đổi" T5 19:00 sang chính T5 19:00 → khong_hop_le · khung, không ghi', r.ok === false && r.why === 'khung' && rowsOf(t, 'B901DY').length === n1, [r.error, r.why]);
    r = await change(t, nam, ['2026-10-22', 19], ['2026-10-22', 7]);
    ok('Đổi T5 19:00 → T5 07:00 (Quyết đang dạy K. Thứ Một) → het_cho chỉ ra T5 07:00, không ghi', fullOnly(r, '2026-10-22', 7) && rowsOf(t, 'B901DY').length === n1, r.error || r.why);
    r = await change(t, nam, ['2026-10-22', 19], ['2026-10-21', 10]);
    ok('Đổi T5 19:00 → T4 10:00 (T4 đã có buổi 08:00) → mot_ngay_mot_buoi', r.ok === false && r.why === 'mot_ngay_mot_buoi', r.why);
    r = await change(t, nam, ['2026-10-22', 19], ['2026-10-22', 9]);
    ok('Đổi T5 19:00 → T5 09:00 → ok, hết lượt', r.ok && r.mine.changesLeft === 0 && r.mine.sessions.some(x => x.date === '2026-10-22' && x.h === 9), r.error || r.why);
    r = await change(t, nam, ['2026-10-22', 9], ['2026-10-22', 10]);
    ok('Hết lượt: đổi trong ngày T5 09:00 → T5 10:00 → het_luot_doi', r.ok === false && r.error === 'het_luot_doi', r.error);
    t.clock.now = vn('2026-10-22', '10:00');
    const nam2 = await boot(t, nam);
    ok('T5 10:00 · phiếu: T4 08:00 (Đổi) · T5 09:00 (Đổi) · T6 18:00, 0 lượt', nam2.mine.changesLeft === 0 && nam2.mine.sessions.map(x => x.date.slice(8) + '|' + x.h).join(',') === '21|8,22|9,23|18', nam2.mine.sessions);
  }

  console.log('\n== 24. Khách gia hạn: một NGƯỜI qua nhiều hợp đồng (Mã KH mới, ô Mã KH trống) · mã cũ / #tên cũ trên sổ · chung SĐT khác tên (chủ studio 05/11) ==');
  {
    /* [số, tên, coach, SĐT, Mã KH, loại, khung giờ, hết hạn, bắt đầu, _kh (trống = tự tính theo SĐT), còn lại] — tên bịa */
    const OLD = (left) => ['941', 'Khách Gia Hạn', 'Bích Ngọc', '0900000041', 'B941DY', '1:1', '', '2026-11-30', '2026-08-01', undefined, left];
    const NEW = (code) => ['951', 'Khách Gia Hạn', 'Bích Ngọc', '0900000041', code, '1:1', '', '2027-03-01', '2026-10-21', undefined, 48];
    /* ba thế giới dùng chung khoá ký mã nhớ máy (giả) → mã nhớ máy cấp ở thế giới trước còn dùng được ở thế giới sau */
    const P = { BA_ID: 'BA', LT_OUT_ID: 'OUT', LT_SECRET: 'giahan-test-secret-0123456789abcdef' };
    const srow = (code, date, dow, hh, kh, act, ver, r) => [code, ver || 1, W, date, dow, hh, 'Khách Gia Hạn', 'K. Gia Hạn', 'Bích Ngọc', '1:1', 'Đã đặt', act || 'Đặt', '', '2026-10-18 08:00:00', r, kh, 'K. Gia Hạn · BN'];

    /* a · HĐ cũ còn 1 buổi + HĐ mới đã ký (bắt đầu 21.10), dòng HĐ mới chưa có Mã KH */
    let t = await setup(vn('2026-10-18', '07:00'), { props: P, members: [OLD(1), NEW('')] });
    let f = await call(t, { action: 'lt_find', q: 'gia han' });
    ok('a · tìm "gia han" → MỘT người (trước: hai dòng "K. Gia Hạn" — còn 1 buổi và còn 48 buổi)', f.ok && f.results.length === 1, f.results);
    let s = await login(t, 'gia han', '0041');
    ok('… khoá = Mã KH B941DY (dòng HĐ mới chưa có mã), còn 49 buổi → đặt tối đa 4', s.ok && s.mine.code === 'B941DY-W43' && s.limits.max === 4, [s.mine && s.mine.code, s.limits]);
    let r = await book(t, s, [['2026-10-19', 18], ['2026-10-21', 18]]);
    ok('… đặt T2 18:00 + T4 18:00 → ok, sổ ghi Mã KH B941DY', r.ok && rowsOf(t, 'B941DY', 'Đã đặt').length === 2, r.error || r.why);
    const tokOld = s.tok;

    /* b · HĐ cũ hết buổi (tập xong T2), dòng HĐ mới vẫn chưa có Mã KH: vẫn là người cũ, không thành "#tên" */
    t = await setup(vn('2026-10-19', '20:00'), { props: P, members: [OLD(0), NEW('')], log: [
      srow('B941DY-W43', '2026-10-19', 'T2', '18:00', 'B941DY', 'Đặt', 1, 'ridgiahan0001'),
      srow('B941DY-W43', '2026-10-21', 'T4', '18:00', 'B941DY', 'Đặt', 1, 'ridgiahan0001')] });
    s = await call(t, { action: 'lt_boot', tok: tokOld }); s.tok = tokOld;
    ok('b · mã nhớ máy cũ vẫn vào được · khoá vẫn B941DY (không "#khach gia han") · phiếu có 2 buổi đã đặt', s.ok && s.auth === true && s.mine.code === 'B941DY-W43' && s.mine.sessions.length === 2, s.mine || s.error);
    ok('… buổi T4 18:00 của chính mình không hiện "coach bận"', !at(s, '2026-10-21|18'), s.coachAt);
    r = await book(t, s, [['2026-10-21', 10]]);
    ok('… thêm T4 10:00 (ngày đã có buổi) → mot_ngay_mot_buoi', r.ok === false && r.why === 'mot_ngay_mot_buoi', r.why);
    r = await book(t, s, [['2026-10-23', 18]]);
    const rb = rowsOf(t, 'B941DY', 'Đã đặt');
    ok('… thêm T6 18:00 → ok, "Thêm" bản 2 cùng phiếu B941DY-W43 (trước: "#khach gia han" "Đặt" bản 1)', r.ok && rb.length === 3 && rb[2][12] === 'Thêm' && rb[2][2] === 2 && rb[2][1] === 'B941DY-W43', rb.map(x => [x[1], x[2], x[12]]));

    /* c · Mã KH mới đã điền (B951DY); sổ còn dòng mã cũ B941DY và dòng "#khach gia han" do máy chủ cũ ghi */
    t = await setup(vn('2026-10-19', '20:00'), { props: P, members: [OLD(0), NEW('B951DY')], log: [
      srow('B941DY-W43', '2026-10-19', 'T2', '18:00', 'B941DY', 'Đặt', 1, 'ridgiahan0001'),
      srow('B941DY-W43', '2026-10-21', 'T4', '18:00', 'B941DY', 'Đặt', 1, 'ridgiahan0001'),
      srow('#khach gia han-W43', '2026-10-23', 'T6', '18:00', '#khach gia han', 'Đặt', 1, 'ridgiahan0002')] });
    f = await call(t, { action: 'lt_find', q: 'gia han' });
    ok('c · tìm "gia han" → một người', f.ok && f.results.length === 1, f.results);
    s = await call(t, { action: 'lt_boot', tok: tokOld }); s.tok = tokOld;
    ok('… mã nhớ máy (cấp khi còn là B941DY) → người B951DY · phiếu B951DY-W43 gồm cả 3 buổi (mã cũ + #tên cũ)',
       s.ok && s.auth === true && s.mine.code === 'B951DY-W43' && s.mine.sessions.map(x => x.date.slice(8) + '|' + x.h).join(',') === '19|18,21|18,23|18', s.mine || s.error);
    ok('… không buổi nào của chính mình hiện "coach bận"', !at(s, '2026-10-21|18') && !at(s, '2026-10-23|18'), s.coachAt);
    ok('… còn thêm được đúng 1 buổi (tối đa 4; cũng chỉ còn T5: T3 trước ngày bắt đầu HĐ mới 21.10, T7 nghỉ lễ, CN coach nghỉ)', s.limits.add === 1, s.limits);
    r = await change(t, s, ['2026-10-23', 18], ['2026-10-23', 10]);
    const rc = logRows(t).filter(x => x[4] === '2026-10-23');
    ok('… đổi buổi "#tên" cũ T6 18:00 → T6 10:00 → ok: dòng cũ (giữ mã "#khach gia han") thành "Đã đổi", dòng mới mã B951DY',
       r.ok && rc.some(x => x[16] === '#khach gia han' && x[11] === 'Đã đổi') && rc.some(x => x[16] === 'B951DY' && x[11] === 'Đã đặt' && x[12] === 'Đổi' && x[1] === 'B951DY-W43'), rc.map(x => [x[1], x[6], x[11], x[12], x[16]]));
    r = await book(t, s, [['2026-10-22', 18]]);
    ok('… thêm T5 18:00 → ok (buổi thứ 4), sổ ghi B951DY', r.ok && r.mine.sessions.length === 4 && rowsOf(t, 'B951DY', 'Đã đặt').some(x => x[4] === '2026-10-22'), r.error || r.why);
    r = await book(t, s, [['2026-10-20', 18]]);
    ok('… thêm buổi thứ 5 → bị chặn (mọi buổi mã cũ đều được tính)', r.ok === false, [r.error, r.why]);

    /* d · cùng SĐT khác tên (người nhà dùng chung số) → hai người, không gộp */
    t = await setup(vn('2026-10-18', '07:00'), { members: [
      ['961', 'Khách Bố Một', 'Quyết Hán', '0900000061', 'B961DY'], ['962', 'Khách Con Một', 'Quyết Hán', '0900000061', 'B962DY']] });
    const fb = await call(t, { action: 'lt_find', q: 'bo mot' }), fc = await call(t, { action: 'lt_find', q: 'con mot' });
    s = await login(t, 'con mot', '0061');
    ok('d · chung SĐT khác tên (_kh như nhau) → hai người riêng: "Bố Một" và "Con Một" mỗi người một kết quả, phiếu Con Một là B962DY',
       fb.results.length === 1 && fc.results.length === 1 && fb.results[0].id !== fc.results[0].id && s.ok && s.mine.code === 'B962DY-W43', [fb.results.length, fc.results.length, s.mine && s.mine.code]);

    /* e · "#tên" cũ mà hai người cùng tên → không đoán là của ai */
    t = await setup(vn('2026-10-18', '07:00'), { members: [
      ['971', 'Khách Trùng Tên', 'Hiền Mai', '0900000071', 'B971DY'], ['972', 'Khách Trùng Tên', 'Khải Phan', '0900000072', 'B972DY']],
      log: [[ '#khach trung ten-W43', 1, W, '2026-10-20', 'T3', '19:00', 'Khách Trùng Tên', 'K. Trùng Tên', 'Hiền Mai', '1:1', 'Đã đặt', 'Đặt', '', '2026-10-18 06:30:00', 'ridtrungten01', '#khach trung ten', 'K. Trùng Tên · HM']] });
    f = await call(t, { action: 'lt_find', q: 'trung ten' });
    const s1 = await call(t, { action: 'lt_verify', id: f.results[0].id, pin: '0071', remember: true }), s2 = await call(t, { action: 'lt_verify', id: f.results[1].id, pin: '0072', remember: true });
    ok('e · "#khach trung ten" khi có hai người cùng tên → không gán cho ai (cả hai phiếu trống), khung vẫn tính 1 suất',
       f.results.length === 2 && s1.ok && s2.ok && s1.mine.sessions.length === 0 && s2.mine.sessions.length === 0 && s1.taken['2026-10-20|19'] === 1, [f.results.length, s1.mine && s1.mine.sessions, s2.mine && s2.mine.sessions, s1.taken]);

    /* f · gói 1:2 gia hạn: lời mời ghi Mã KH cũ vẫn tới đúng người */
    t = await setup(vn('2026-10-18', '07:00'), { members: [
      ['981', 'Khách Đôi Cũ', 'Quyết Hán', '0900000081', 'B981DY', '1:2', '', '2026-11-30', '2026-08-01', undefined, 0],
      ['982', 'Khách Đôi Cũ', 'Quyết Hán', '0900000081', 'B982DY', '1:2', '', '2027-03-01', '2026-10-01', undefined, 48]],
      log: [[ 'B902DY-W43', 1, W, '2026-10-20', 'T3', '15:00', 'Ninh Ngọc Nam', 'N. Ngọc Nam', 'Quyết Hán', '1:2', 'Đã đặt', 'Đặt', '', '2026-10-18 06:30:00', 'riddoicu00001', 'B902DY', 'N. Ngọc Nam · QH'],
            [ 'B902DY-W43', 1, W, '2026-10-20', 'T3', '15:00', 'Ninh Ngọc Nam', 'N. Ngọc Nam', 'Quyết Hán', '1:2', 'Mời', 'Mời', 'Mời K. Đôi Cũ · B981DY', '2026-10-18 06:31:00', 'riddoicu00002', 'B902DY', 'N. Ngọc Nam · QH']] });
    s = await login(t, 'doi cu', '0081');
    ok('f · khách 1:2 gia hạn (B981DY → B982DY) thấy lời mời ghi mã cũ: T3 15:00 từ Ngọc Nam', s.ok && s.mine.code === 'B982DY-W43' && inv(s) === '[{"date":"2026-10-20","h":15,"from":"Ngọc Nam"}]', [s.mine && s.mine.code, duo(s).invIn]);

    /* g · Mã KH gõ nhầm ở dòng cũ đã hết hạn của người khác tên → không gộp hai người (rà soát độc lập 05/11) */
    t = await setup(vn('2026-10-18', '07:00'), { members: [
      ['991', 'Khách An Một', 'Hiền Mai', '0900000091', 'B991DY'],
      ['992A', 'Khách Bình Hai', 'Khải Phan', '0900000092', 'B991DY', '1:1', '', '2026-09-30', '2026-06-01', undefined, 0],   /* gõ nhầm mã của An */
      ['992B', 'Khách Bình Hai', 'Khải Phan', '0900000092', 'B992DY', '1:1', '', '2027-03-01', '2026-10-01', undefined, 30]] });
    const sa = await login(t, 'an mot', '0091'), sb = await login(t, 'binh hai', '0092');
    ok('g · An (B991DY) và Bình (dòng cũ hết hạn lỡ ghi B991DY, dòng mới B992DY) vẫn là hai người, mỗi người vào đúng phiếu của mình',
       sa.ok && sb.ok && sa.mine.code === 'B991DY-W43' && sb.mine.code === 'B992DY-W43' && sa.limits.max === 4 && sb.limits.max === 4, [sa.error || sa.mine.code, sb.error || sb.mine.code, sa.limits, sb.limits]);

    /* h · hai người cùng tên đều chưa có Mã KH (khác SĐT) → hai khoá khác nhau, không chứa SĐT */
    t = await setup(vn('2026-10-18', '07:00'), { members: [
      ['993', 'Khách Chưa Mã', 'Lâm Nguyễn', '0900000093', ''], ['994', 'Khách Chưa Mã', 'Lâm Nguyễn', '0900000094', '']] });
    f = await call(t, { action: 'lt_find', q: 'chua ma' });
    const h1 = await call(t, { action: 'lt_verify', id: f.results[0].id, pin: '0093', remember: true });
    const h2 = await call(t, { action: 'lt_verify', id: f.results[1].id, pin: '0094', remember: true });
    const hk = [h1, h2].map(x => x.ok ? x.mine.code : (x.error || '?'));
    ok('h · hai người cùng tên chưa có Mã KH → hai phiếu khác khoá (#tên và #tên|số HĐ), không lộ SĐT', f.results.length === 2 && h1.ok && h2.ok && hk[0] !== hk[1] &&
       hk.every(k => k.indexOf('#khach chua ma') === 0 && !/0900000/.test(k)), hk);

    /* i · dòng đang tính chưa có Mã KH + HĐ cũ đã có mã + HĐ tương lai đã có mã → khoá là mã HĐ đã bắt đầu, không nhảy theo HĐ tương lai */
    t = await setup(vn('2026-10-18', '07:00'), { members: [
      ['995A', 'Khách Ba Hợp', 'Quyết Hán', '0900000095', 'B995DY', '1:1', '', '2026-12-31', '2026-06-01', undefined, 0],
      ['995B', 'Khách Ba Hợp', 'Quyết Hán', '0900000095', '', '1:1', '', '2027-01-31', '2026-10-01', undefined, 10],
      ['996', 'Khách Ba Hợp', 'Quyết Hán', '0900000095', 'B996DY', '1:1', '', '2027-06-30', '2026-12-01', undefined, 48]] });
    f = await call(t, { action: 'lt_find', q: 'ba hop' });
    s = await login(t, 'ba hop', '0095');
    ok('i · ba hợp đồng một người → một kết quả tìm tên, khoá B995DY (HĐ đã bắt đầu, không phải HĐ tương lai B996DY)', f.results.length === 1 && s.ok && s.mine.code === 'B995DY-W43', [f.results.length, s.error || s.mine.code]);

    /* j · hai người cùng tên đều chưa có Mã KH: không ai giữ khoá #tên trần; người A hết gói thì mã nhớ máy của A không vào phiếu của B */
    const PJ = { BA_ID: 'BA', LT_OUT_ID: 'OUT', LT_SECRET: 'trungten-test-secret-0123456789abcd' };
    const J = (left81) => [['981J', 'Khách Hai Tên', 'Lâm Nguyễn', '0900000181', '', '1:1', '', '2027-01-01', '2026-08-01', undefined, left81],
                           ['982J', 'Khách Hai Tên', 'Lâm Nguyễn', '0900000182', '', '1:1', '', '2027-01-01', '2026-08-01', undefined, 5]];
    t = await setup(vn('2026-10-18', '07:00'), { props: PJ, members: J(5) });
    f = await call(t, { action: 'lt_find', q: 'hai ten' });
    const j1 = await call(t, { action: 'lt_verify', id: f.results[0].id, pin: '0181', remember: true }), j2 = await call(t, { action: 'lt_verify', id: f.results[1].id, pin: '0182', remember: true });
    const jt = j1.ok ? j1 : j2, jk = [j1, j2].map(x => x.ok ? x.mine.code : '?');
    ok('j · hai người cùng tên chưa có mã → khoá "#khach hai ten|981J" và "#khach hai ten|982J" (không ai giữ khoá trần)',
       jk.slice().sort().join(',') === '#khach hai ten|981J-W43,#khach hai ten|982J-W43', jk);
    t = await setup(vn('2026-10-18', '07:00'), { props: PJ, members: J(0) });
    s = await call(t, { action: 'lt_boot', tok: (j1.ok && j1.mine.code.indexOf('981J') > 0 ? j1 : j2).tok });
    ok('… người 981J hết gói → mã nhớ máy của 981J chỉ mở state "hết gói" của chính 981J, không vào phiếu của 982J', s.ok && s.ended === true && !s.mine, [s.auth, s.ended, s.mine && s.mine.code, s.error || s.why]);

    /* k · khách mới chưa có Mã KH: gói A có SĐT, gói B để trống SĐT → một người, xác minh bằng SĐT gói A */
    t = await setup(vn('2026-10-18', '07:00'), { members: [
      ['983A', 'Khách Thiếu Số', 'Hiền Mai', '0900000183', '', '1:1', '', '2027-01-01', '2026-08-01', undefined, 3],
      ['983B', 'Khách Thiếu Số', 'Hiền Mai', '', '', '1:1', '', '2027-01-01', '2026-10-01', undefined, 20]] });
    f = await call(t, { action: 'lt_find', q: 'thieu so' });
    s = await login(t, 'thieu so', '0183');
    ok('k · gói B chưa mã + thiếu SĐT nối vào gói A cùng tên → một người, đăng nhập bằng 4 số của gói A', f.results.length === 1 && s.ok && s.mine.code === '#khach thieu so-W43', [f.results.length, s.error || s.mine.code]);

    /* l · gói A/B cùng mã nhưng tên gõ lệch; gói A đã hết, gói B thiếu SĐT → vẫn xác minh bằng SĐT của mã đó */
    t = await setup(vn('2026-10-18', '07:00'), { members: [
      ['984A', 'Khách Lệch Tên', 'Khải Phan', '0900000184', 'B984DY', '1:1', '', '2027-01-01', '2026-08-01', undefined, 0],
      ['984B', 'Khách Lệch Tênn', 'Khải Phan', '', 'B984DY', '1:1', '', '2027-01-01', '2026-10-01', undefined, 20]] });
    f = await call(t, { action: 'lt_find', q: 'lech tenn' });
    s = await call(t, { action: 'lt_verify', id: f.results[0] && f.results[0].id, pin: '0184', remember: true });
    ok('l · gói A hết, gói B (tên lệch, không SĐT) → vẫn đăng nhập bằng SĐT của mã B984DY', s.ok && s.mine.code === 'B984DY-W43', s.error || s.mine.code);

    /* m · Mã KH gõ nhầm ở dòng CÒN hiệu lực của người khác (khác SĐT) → không gộp lan; An giữ mã của mình */
    t = await setup(vn('2026-10-18', '07:00'), { members: [
      ['985', 'Khách An Ba', 'Hiền Mai', '0900000185', 'B985DY'],
      ['986A', 'Khách Bình Ba', 'Khải Phan', '0900000186', 'B985DY', '1:1', '', '2027-01-01', '2026-06-01', undefined, 2],   /* gõ nhầm mã của An */
      ['986B', 'Khách Bình Ba', 'Khải Phan', '0900000186', 'B986DY', '1:1', '', '2027-03-01', '2026-10-01', undefined, 30]] });
    const ma = await login(t, 'an ba', '0185'), mb = await login(t, 'binh ba', '0186');
    ok('m · An (B985DY) và Bình (một dòng còn hiệu lực lỡ ghi B985DY) → hai người: An giữ B985DY, Bình B986DY',
       ma.ok && mb.ok && ma.mine.code === 'B985DY-W43' && mb.mine.code === 'B986DY-W43', [ma.error || ma.mine.code, mb.error || mb.mine.code]);
  }

  console.log('\n== 25. Nhịp gói (chủ studio chốt 04/12): nhịp 28 ngày (Đã tập + Vắng) · tuần còn lại từ thứ Hai tuần đang đặt · cần / dư / bậc 2 ==');
  {
    /* dòng SESSION LOG bịa: [ngày, họ tên, trạng thái] — cột như tab thật (Ngày · Học viên · Trạng thái) */
    const LA = 'America/Los_Angeles';
    const mk = (iso, name, st) => ['', '', dateIn(LA, iso), '', '', 'Khải Phan', '', name, '', '1:1', '', st || 'Đã tập', '', '', '', 0];
    /* T3 + T6 trong 28 ngày trước CN 18.10 (20.09 – 17.10): 8 buổi → nhịp 2 buổi / tuần */
    const TF = ['2026-09-22', '2026-09-25', '2026-09-29', '2026-10-02', '2026-10-06', '2026-10-09', '2026-10-13', '2026-10-16'];
    const two = name => TF.map(x => mk(x, name));
    const same = (a, b) => JSON.stringify(a === undefined ? null : a) === JSON.stringify(b);
    const members = [
      ['952', 'Khách Nhịp Chậm', 'Khải Phan', '0900000252', 'B952DY', '1:1', '', '2026-12-24', '2026-07-01', undefined, 26],
      ['953', 'Khách Không Kịp', 'Khải Phan', '0900000253', 'B953DY', '1:1', '', '2026-11-15', '2026-07-01', undefined, 19],
      ['954', 'Khách Đủ Nhịp', 'Khải Phan', '0900000254', 'B954DY', '1:1', '', '2027-01-01', '2026-07-01', undefined, 20],
      ['955', 'Khách Ngưỡng Hai', 'Khải Phan', '0900000255', 'B955DY', '1:1', '', '2027-01-01', '2026-07-01', undefined, 23],
      ['956', 'Khách Ngưỡng Một', 'Khải Phan', '0900000256', 'B956DY', '1:1', '', '2027-01-01', '2026-07-01', undefined, 22],
      ['957', 'Khách Có Vắng', 'Khải Phan', '0900000257', 'B957DY', '1:1', '', '2026-12-24', '2026-07-01', undefined, 26],
      ['958', 'Khách Mười Bốn', 'Khải Phan', '0900000258', 'B958DY', '1:1', '', '2027-01-01', '2026-10-04', undefined, 30],
      ['959', 'Khách Mười Hai', 'Khải Phan', '0900000259', 'B959DY', '1:1', '', '2027-01-01', '2026-10-06', undefined, 30],
      ['942', 'Khách Hạn Cuối', 'Khải Phan', '0900000242', 'B942DY', '1:1', '', '2026-10-25', '2026-07-01', undefined, 12],
      ['943', 'Khách Hạn Sau', 'Khải Phan', '0900000243', 'B943DY', '1:1', '', '2026-10-26', '2026-07-01', undefined, 12],
      /* gói A/B cùng người: còn 10 + 16 = 26, hạn xa nhất 24.12, bắt đầu sớm nhất 01.07 → như Khách Nhịp Chậm */
      ['944A', 'Khách Hai Gói', 'Khải Phan', '0900000244', 'B944DY', '1:1', '', '2026-11-30', '2026-07-01', undefined, 10],
      ['944B', 'Khách Hai Gói', 'Khải Phan', '0900000244', 'B944DY', '1:1', '', '2026-12-24', '2026-10-01', undefined, 16],
      /* n · o: "cần" = số buổi mỗi tuần ít nhất để dư dưới 2 (05/12) — hai ca làm tròn lên cũ ra số khác */
      ['960', 'Khách Ngưỡng Cần', 'Khải Phan', '0900000260', 'B960DY', '1:1', '', '2026-11-21', '2026-07-01', undefined, 10],
      ['961', 'Khách Biên Bốn', 'Khải Phan', '0900000261', 'B961DY', '1:1', '', '2026-11-02', '2026-07-01', undefined, 10],
      ['962', 'Khách Cần Một', 'Khải Phan', '0900000262', 'B962DY', '1:1', '', '2026-12-20', '2026-07-01', undefined, 10],
      /* q · như b nhưng còn 23 buổi (cần 6, xa hơn mức tối đa) */
      ['963', 'Khách Vượt Trần', 'Khải Phan', '0900000263', 'B963DY', '1:1', '', '2026-11-15', '2026-07-01', undefined, 23]];
    const marks = [].concat(two('Khách Nhịp Chậm'), two('Khách Không Kịp'), [mk('2026-09-21', 'Khách Không Kịp'), mk('2026-10-14', 'Khách Không Kịp')],
      two('Khách Vượt Trần'), [mk('2026-09-21', 'Khách Vượt Trần'), mk('2026-10-14', 'Khách Vượt Trần')],
      two('Khách Đủ Nhịp'), two('Khách Ngưỡng Hai'), two('Khách Ngưỡng Một'),
      /* Có Vắng: 6 Đã tập + 2 Vắng (trừ gói, tính vào nhịp) · dòng ngoài 28 ngày, dòng trạng thái khác, dòng trùng ngày không tính thêm */
      TF.slice(0, 6).map(x => mk(x, 'Khách Có Vắng')), TF.slice(6).map(x => mk(x, 'Khách Có Vắng', 'Vắng')),
      [mk('2026-09-19', 'Khách Có Vắng'), mk('2026-10-17', 'Khách Có Vắng', 'Coach huỷ'), mk('2026-10-16', 'Khách Có Vắng')],
      ['2026-10-06', '2026-10-09', '2026-10-13', '2026-10-16'].map(x => mk(x, 'Khách Mười Bốn')), ['2026-10-06', '2026-10-09', '2026-10-13', '2026-10-16'].map(x => mk(x, 'Khách Mười Hai')),
      two('Khách Hai Gói'), [mk('2026-10-20', 'Khách Nhịp Chậm')], ['2026-09-23', '2026-10-01', '2026-10-08'].map(x => mk(x, 'Khách Cần Một')));
    let t = await setup(vn('2026-10-18', '07:00'), { members: members, marks: marks });
    /* a · 26 buổi, hạn 24.12 (67 ngày từ T2 19.10 = 9,57 tuần), nhịp 2 → cần 3, dư 26 − 2 × 9,57 = 6,86 → 7.
       left · rest = số buổi còn + số ngày tới hạn (trang tính "giữ k buổi mỗi tuần thì dư" ở lời nhắc lần 2) */
    let s = await login(t, 'nhip cham', '0252');
    ok('a · bậc 1: nhịp 2 (8 buổi / 28 ngày), cần 3, dư 7', s.ok && same(s.pace, { rate: 2, days: 28, need: 3, over: 7, left: 26, rest: 67 }), s.pace || s.error);
    /* b · 19 buổi, hạn 15.11 (28 ngày = 4 tuần), nhịp 2,5 (10 buổi) → dư 9; 4 buổi mỗi tuần dư 19 − 16 = 3 · 5 buổi dư −1 → cần 5 > tối đa 4
       → bậc 2, overMax 3 (05/12 – 06/12, khi tối đa là 5: cần đúng bằng mức tối đa → bậc 1) */
    s = await login(t, 'khong kip', '0253');
    ok('b · bậc 2: cần 5 (> tối đa 4), dư 9, tập đủ 4 buổi mỗi tuần vẫn dư 3', s.ok && same(s.pace, { rate: 2.5, days: 28, need: 5, over: 9, left: 19, rest: 28, overMax: 3 }), s.pace || s.error);
    /* q · 23 buổi, cùng hạn + nhịp với b: dư 23 − 10 = 13 · 4 buổi mỗi tuần dư 23 − 16 = 7 · 5 buổi dư 3 · 6 buổi dư −1 → cần 6 → bậc 2, overMax 7 */
    s = await login(t, 'vuot tran', '0263');
    ok('q · bậc 2: cần 6, dư 13, tập đủ 4 buổi mỗi tuần vẫn dư 7', s.ok && same(s.pace, { rate: 2.5, days: 28, need: 6, over: 13, left: 23, rest: 28, overMax: 7 }), s.pace || s.error);
    s = await login(t, 'du nhip', '0254');
    ok('c · đủ nhịp (20 buổi, 10,7 tuần, nhịp 2 → dư −1,4) → không có pace', s.ok && s.pace === undefined, s.pace || s.error);
    s = await login(t, 'nguong hai', '0255');
    ok('d · dư 1,57 → làm tròn 2 → có nhắc (ngưỡng 2)', s.ok && same(s.pace, { rate: 2, days: 28, need: 3, over: 2, left: 23, rest: 75 }), s.pace || s.error);
    s = await login(t, 'nguong mot', '0256');
    ok('e · dư 0,57 → làm tròn 1 → không nhắc', s.ok && s.pace === undefined, s.pace || s.error);
    s = await login(t, 'co vang', '0257');
    ok('f · Vắng tính vào nhịp; ngoài 28 ngày, "Coach huỷ", hai dòng cùng ngày không tính thêm → như a', s.ok && same(s.pace, { rate: 2, days: 28, need: 3, over: 7, left: 26, rest: 67 }), s.pace || s.error);
    s = await login(t, 'muoi bon', '0258');
    ok('g · gói bắt đầu 04.10 (14 ngày dữ liệu, 4 buổi) → nhịp 2, cần 3, dư 30 − 2 × 10,71 = 8,57 → 9', s.ok && same(s.pace, { rate: 2, days: 14, need: 3, over: 9, left: 30, rest: 75 }), s.pace || s.error);
    s = await login(t, 'muoi hai', '0259');
    ok('h · gói bắt đầu 06.10 (12 ngày < 14) → chưa tính nhịp', s.ok && s.pace === undefined, s.pace || s.error);
    s = await login(t, 'han cuoi', '0242');
    ok('i · hết hạn CN 25.10 (trong tuần đang đặt) → nhường thông báo "Gói hết hạn", không có pace', s.ok && s.pace === undefined, s.pace || s.error);
    s = await login(t, 'han sau', '0243');
    /* j · cần = ít nhất k để round(12 − 8k ÷ 7) < 2: k 9 → 12 − 10,29 = 1,71 → 2 (còn nhắc) · k 10 → 0,57 → 1 → cần 10 (làm tròn lên cũ ra 11) */
    ok('j · hết hạn T2 26.10 (8 ngày từ T2 19.10, nhịp 0) → bậc 2: cần 10, dư 12, tập tối đa 4 buổi mỗi tuần vẫn dư 12 − 4,57 = 7,43 → 7', s.ok && same(s.pace, { rate: 0, days: 28, need: 10, over: 12, left: 12, rest: 8, overMax: 7 }), s.pace || s.error);
    s = await login(t, 'hai goi', '0244');
    ok('k · gói A/B cùng người: còn 10 + 16, hạn xa nhất 24.12 → như a', s.ok && same(s.pace, { rate: 2, days: 28, need: 3, over: 7, left: 26, rest: 67 }), s.pace || s.error);
    /* n · 10 buổi, hạn 21.11 (34 ngày = 4,86 tuần), nhịp 0: 1 buổi / tuần dư 10 − 4,86 = 5,14 → 5 · 2 buổi dư 0,29 → 0 → cần 2
       (làm tròn lên cũ: ⌈10 × 7 ÷ 34⌉ = 3 — chọn 2 buổi thì không có lời nhắc vì dư 0, lệch với "cần 3" trên thẻ) */
    s = await login(t, 'nguong can', '0260');
    ok('n · cần 2 (không phải ⌈2,06⌉ = 3): chọn đủ 2 là đúng hạn, dư 0', s.ok && same(s.pace, { rate: 0, days: 28, need: 2, over: 10, left: 10, rest: 34 }), s.pace || s.error);
    /* o · 10 buổi, hạn 02.11 (15 ngày = 2,14 tuần), nhịp 0: 3 buổi dư 10 − 6,43 = 3,57 → 4 · 4 buổi dư 1,43 → 1 → cần 4, BẬC 1 (4 buổi đúng hạn)
       (cũ: cần ⌈4,67⌉ = 5 + dư 4 buổi = 1 ≥ 1 → bậc 2 "tập đủ 4 buổi vẫn dư 1") */
    s = await login(t, 'bien bon', '0261');
    ok('o · cần 4, bậc 1 (4 buổi mỗi tuần dư 1, dưới ngưỡng) — không có overMax', s.ok && same(s.pace, { rate: 0, days: 28, need: 4, over: 10, left: 10, rest: 15 }), s.pace || s.error);
    /* p · 10 buổi, hạn 20.12 (63 ngày = 9 tuần), 3 buổi / 28 ngày (nhịp 0,75): dư 10 − 6,75 = 3,25 → 3 · 1 buổi mỗi tuần dư 1 (< 2) → cần 1,
       nhưng mỗi tuần đặt ít nhất 2 buổi → cần 2 (thẻ không nói "tối thiểu 1 buổi") */
    s = await login(t, 'can mot', '0262');
    ok('p · cần không dưới 2 (tối thiểu mỗi lượt đặt): nhịp 0,75, dư 3, cần 2', s.ok && same(s.pace, { rate: 0.75, days: 28, need: 2, over: 3, left: 10, rest: 63 }), s.pace || s.error);
    /* l · lượt ghi trả state có pace như lượt xem; đặt đủ 3 buổi không đổi số (trang tự so số buổi tuần này với "cần") */
    s = await login(t, 'nhip cham', '0252');
    let r = await book(t, s, [['2026-10-20', 18], ['2026-10-22', 18], ['2026-10-23', 18]]);
    ok('l · đặt 3 buổi: phản hồi ghi vẫn mang pace (cần 3) — máy chủ không trừ buổi chưa tập', r.ok && same(r.pace, { rate: 2, days: 28, need: 3, over: 7, left: 26, rest: 67 }), r.pace || r.error);
    r = await boot(t, s);
    ok('l · mở lại trang: pace giống hệt', r.ok && same(r.pace, { rate: 2, days: 28, need: 3, over: 7, left: 26, rest: 67 }), r.pace || r.error);
    /* m · T4 21.10 10:00 (đặt muộn): cửa sổ 23.09 – 20.10 có 8 buổi (kể cả T3 20.10); buổi trong tuần đã trừ gói cộng lại vào "còn" từ T2:
       26 + 1 = 27 → dư 27 − 2 × 9,57 = 7,86 → 8; cần 3 (2 buổi dư 8 · 3 buổi dư −1,7) */
    t.clock.now = vn('2026-10-21', '10:00');
    s = await login(t, 'du nhip', '0254');
    ok('m · giữa tuần: Khách Đủ Nhịp — cửa sổ 23.09 – 20.10 chỉ còn 7 buổi (nhịp 1,75), dư 20 − 1,75 × 10,71 = 1,25 → không nhắc', s.ok && s.pace === undefined, s.pace || s.error);
    s = await login(t, 'nhip cham', '0252');
    ok('m · giữa tuần: buổi T3 20.10 đã trừ gói được cộng lại (còn 27 từ T2) → nhịp 2, cần 3, dư 8', s.ok && same(s.pace, { rate: 2, days: 28, need: 3, over: 8, left: 27, rest: 67 }), s.pace || s.error);
    s = await login(t, 'duc nam', '0001');
    ok('m · Hoàng Đức Nam: 1 buổi (T2 19.10) trong 28 ngày, còn 20 + 1 → nhịp 0,25, dư 21 − 0,25 × 10,71 = 18,3 → 18, cần 2 (1 buổi dư 10,3 · 2 buổi dư −0,4)', s.ok && same(s.pace, { rate: 0.25, days: 28, need: 2, over: 18, left: 21, rest: 75 }), s.pace || s.error);
  }

  console.log('\n== 26. Tối đa 4 buổi / tuần cho mọi gói (05/12 nâng lên 5 → chủ studio 06/12 đưa về 4) ==');
  /* Quyết nhận thêm CN 08–11 → 6 ngày đặt được (T2–T6 · CN; T7 nghỉ lễ): mức chặn là LT.MAX, không phải số ngày */
  const S5 = [['', '— LỊCH COACH'], ['', 'Tick = coach nhận khách giờ đó'], []].concat(grid('Quyết Hán', (i, h) => i === 6 ? h >= 8 && h <= 11 : true));
  const D5 = ['2026-10-19', '2026-10-20', '2026-10-21', '2026-10-22', '2026-10-23'];
  {
    const t = await setup(vn('2026-10-18', '07:00'), { sched: S5 });
    const nam = await login(t, 'duc nam', '0001');
    ok('a · H. Đức Nam (1:1 · Quyết): 6 ngày đặt được → tối thiểu 2 / tối đa 4', nam.mode === 'book' && nam.limits.min === 2 && nam.limits.max === 4, nam.limits);
    let r = await book(t, nam, D5.map(d => [d, 18]));
    ok('… chọn 5 buổi ở 5 ngày (khung nào cũng hợp lệ) → so_buoi, không ghi', r.ok === false && r.why === 'so_buoi' && rowsOf(t, 'B901DY').length === 0, [r.error, r.why]);
    r = await book(t, nam, D5.slice(0, 4).map(d => [d, 18]));
    ok('… đặt 4 buổi T2–T5 18:00 → ok, phiếu 4 buổi, sổ 4 dòng "Đặt" bản 1', r.ok && r.mine.sessions.length === 4 && rowsOf(t, 'B901DY', 'Đã đặt').length === 4 && rowsOf(t, 'B901DY').every(x => x[12] === 'Đặt' && x[2] === 1), r.error || r.why);
    ok('… đủ 4 buổi → thêm được 0 dù T6 · CN còn khung trống', r.limits.add === 0 && r.mode === 'ticket', r.limits);
    r = await book(t, nam, [['2026-10-25', 9]]);
    ok('… gửi thẳng thêm CN 09:00 (ngày trống, khung hợp lệ) → qua_so_buoi, không ghi', r.ok === false && r.why === 'qua_so_buoi' && rowsOf(t, 'B901DY').length === 4, [r.error, r.why]);
    r = await change(t, nam, ['2026-10-22', 18], ['2026-10-25', 9]);
    ok('… đủ 4 buổi vẫn đổi được: T5 18:00 → CN 09:00 → ok, vẫn 4 buổi, còn 1 lượt', r.ok && r.mine.sessions.length === 4 && r.mine.changesLeft === 1 && r.mine.sessions.some(x => x.date === '2026-10-25' && x.h === 9), r.error || r.why);
    /* b · gói 1:2 cùng luật (chủ studio: "áp dụng cho toàn bộ") */
    const nn = await login(t, 'ngoc nam', '0002');
    ok('b · Ninh Ngọc Nam (1:2 · Quyết, còn 12): tối đa 4', nn.mode === 'book' && nn.limits.min === 2 && nn.limits.max === 4, nn.limits);
    r = await book(t, nn, D5.map(d => [d, 10]));
    ok('… chọn 5 buổi → so_buoi, không ghi', r.ok === false && r.why === 'so_buoi' && rowsOf(t, 'B902DY').length === 0, [r.error, r.why]);
    r = await book(t, nn, D5.slice(0, 4).map(d => [d, 10]));
    ok('… đặt 4 buổi T2–T5 10:00 → ok, 4 dòng "Đã đặt"', r.ok && r.mine.sessions.length === 4 && rowsOf(t, 'B902DY', 'Đã đặt').length === 4, r.error || r.why);
    /* c · còn ít buổi hơn mức tối đa: chặn theo số buổi còn */
    const hung = await login(t, 'van hung', '0006');
    ok('c · Đỗ Văn Hưng còn 1 buổi → tối đa 1', hung.limits.max === 1 && hung.limits.min === 1, hung.limits);
  }
  {
    /* d · đã đặt 5 buổi trong lúc tối đa còn là 5 (05/12 17:07 – 06/12): giữ nguyên cả 5 buổi, không thêm được, vẫn đổi được */
    const mine = (date, h) => srow('B901DY', 'Hoàng Đức Nam', 'H. Đức Nam', 'Quyết Hán', '1:1', date, h);
    const t = await setup(vn('2026-10-18', '09:00'), { sched: S5, log: D5.map(d => mine(d, 18)) });
    const nam = await login(t, 'duc nam', '0001');
    ok('d · H. Đức Nam có sẵn 5 buổi T2–T6 18:00 → mode ticket, đủ 5 buổi, thêm được 0', nam.mode === 'ticket' && nam.mine.sessions.length === 5 && nam.limits.add === 0, [nam.mode, nam.mine && nam.mine.sessions.length, nam.limits]);
    let r = await book(t, nam, [['2026-10-25', 9]]);
    ok('… gửi thêm CN 09:00 → qua_so_buoi, không ghi', r.ok === false && r.why === 'qua_so_buoi' && rowsOf(t, 'B901DY').length === 5, [r.error, r.why]);
    r = await change(t, nam, ['2026-10-23', 18], ['2026-10-25', 9]);
    ok('… đổi T6 18:00 → CN 09:00 → ok, vẫn 5 buổi, còn 1 lượt', r.ok && r.mine.sessions.length === 5 && r.mine.changesLeft === 1 && r.mine.sessions.some(x => x.date === '2026-10-25' && x.h === 9), r.error || r.why);
  }

  console.log('\n== 27. Dời vào nhóm 1:2 ("Ghép") theo mốc 12 giờ (05/12; trước: buổi đang có ≥ 24 giờ) ==');
  {
    const t = await setup(vn('2026-10-18', '07:00'));
    const nn = await login(t, 'ngoc nam', '0002');
    let c1 = await login(t, 'cap mot', '0025');
    let r = await book(t, nn, [['2026-10-21', 15], ['2026-10-22', 15]]);
    ok('Ngọc Nam (1:2 · Quyết) đặt T4 15:00 + T5 15:00 (chờ ghép)', r.ok, r.error || r.why);
    r = await book(t, c1, [['2026-10-20', 19], ['2026-10-23', 17]]);
    ok('K. Cặp Một (1:2 · Quyết) đặt T3 19:00 + T6 17:00 (một mình)', r.ok, r.error || r.why);
    c1 = Object.assign(r, { tok: c1.tok });
    const n0 = rowsOf(t, 'B925DY').length;
    t.clock.now = vn('2026-10-20', '07:01');
    r = await change(t, c1, ['2026-10-20', 19], ['2026-10-21', 15]);
    ok('T3 07:01: dời T3 19:00 (còn 11 giờ 59) vào nhóm T4 15:00 → buoi_duoi_12h, không ghi', r.ok === false && r.error === 'khong_hop_le' && r.why === 'buoi_duoi_12h' && rowsOf(t, 'B925DY').length === n0, [r.error, r.why]);
    t.clock.now = vn('2026-10-20', '07:00');
    r = await change(t, c1, ['2026-10-20', 19], ['2026-10-21', 15]);
    ok('T3 07:00: dời T3 19:00 (còn đúng 12 giờ — luật cũ 24 giờ chặn) vào nhóm T4 15:00 → ok, "Ghép", còn 2 lượt đổi',
       r.ok && duo(r).pairs['2026-10-21|15'] === 'Ngọc Nam' && r.mine.changesLeft === 2 && rowsOf(t, 'B925DY').some(x => x[12] === 'Ghép' && x[13] === 'Ghép từ T3 20.10 · 19:00'), r.error || r.why || r.mine);
    t.clock.now = vn('2026-10-22', '03:01');
    r = await change(t, c1, ['2026-10-23', 17], ['2026-10-22', 15]);
    ok('T5 03:01: dời T6 17:00 vào nhóm T5 15:00 (khung mới còn 11 giờ 59) → duoi_12h, không ghi', r.ok === false && r.why === 'duoi_12h' && !rowsOf(t, 'B925DY').some(x => x[4] === '2026-10-22'), [r.error, r.why]);
    t.clock.now = vn('2026-10-22', '03:00');
    r = await change(t, c1, ['2026-10-23', 17], ['2026-10-22', 15]);
    ok('T5 03:00: cùng lượt dời (khung mới còn đúng 12 giờ) → ok, "Ghép"', r.ok && duo(r).pairs['2026-10-22|15'] === 'Ngọc Nam' && r.mine.changesLeft === 2, r.error || r.why || r.mine);
  }

  console.log('\n== 28. Khung 13:00 theo Lịch coach (07/12 bỏ nghỉ trưa: "tất cả các khung giờ đều có thể đặt được nếu coach tick chọn") ==');
  /* như tab thật sau 07/12: Quyết tick 13:00 cả tuần (CN chỉ 08–11 + 13) · Ngọc khối cũ chưa có hàng 13:00 (= nghỉ) · Khải có hàng 13:00
     bỏ tick · Mai, Lâm không có khối (mặc định T2–T7 mọi khung, CN nghỉ) */
  const S13 = [['', '— LỊCH COACH'], ['', 'Tick = coach nhận khách giờ đó'], []]
    .concat(grid('Quyết Hán', (i, h) => i === 6 ? (h >= 8 && h <= 11) || h === 13 : true), [[]],
            grid('Bích Ngọc', i => i < 6, false, HRS_14), [[]],
            grid('Khải Phan', (i, h) => i < 6 && h !== 13));
  {
    const t = await setup(vn('2026-10-18', '07:00'), { members: OFFM, sched: S13 });
    const nam = await login(t, 'duc nam', '0001');
    ok('a · H. Đức Nam (1:1 · Quyết tick 13:00): T2 13:00 · CN 13:00 rảnh, CN 12:00 "off"', at(nam, '2026-10-19|13') === undefined && at(nam, '2026-10-25|13') === undefined && at(nam, '2026-10-25|12') === 'off',
       [at(nam, '2026-10-19|13'), at(nam, '2026-10-25|13'), at(nam, '2026-10-25|12')]);
    let r = await book(t, nam, [['2026-10-19', 13], ['2026-10-25', 13]]);
    ok('… đặt T2 13:00 + CN 13:00 → ok, sổ ghi giờ "13:00"', r.ok && rowsAt(t, '2026-10-19', 13).length === 1 && rowsAt(t, '2026-10-25', 13).length === 1, r.error || r.why);
    const mot = await login(t, 'thu mot', '0021');
    ok('… K. Thứ Một (cùng coach Quyết) thấy T2 13:00 "busy", phòng đếm 1', at(mot, '2026-10-19|13') === 'busy' && mot.taken['2026-10-19|13'] === 1, [at(mot, '2026-10-19|13'), mot.taken['2026-10-19|13']]);
    r = await book(t, mot, [['2026-10-19', 13], ['2026-10-21', 18]]);
    ok('… K. Thứ Một chọn T2 13:00 → het_cho (coach bận), không ghi', fullOnly(r, '2026-10-19', 13) && rowsAt(t, '2026-10-19', 13).length === 1, [r.error, r.why, r.full]);
    const td = await login(t, 'thap diem', '0031');
    ok('b · K. Thấp Điểm (ban ngày · Ngọc, khối chưa có hàng 13:00): 13:00 "off" cả T2–T7, 12:00 · 14:00 rảnh',
       ['2026-10-19', '2026-10-20', '2026-10-21', '2026-10-22', '2026-10-23', '2026-10-24'].every(d => at(td, d + '|13') === 'off') && at(td, '2026-10-19|12') === undefined && at(td, '2026-10-19|14') === undefined,
       [at(td, '2026-10-19|13'), at(td, '2026-10-19|12'), at(td, '2026-10-19|14')]);
    r = await book(t, td, [['2026-10-19', 13], ['2026-10-20', 14]]);
    ok('… gửi thẳng T2 13:00 → coach_nghi, không ghi', r.ok === false && r.why === 'coach_nghi' && rowsOf(t, 'B931DY').length === 0, [r.error, r.why]);
    r = await book(t, td, [['2026-10-19', 12], ['2026-10-20', 14]]);
    ok('… T2 12:00 + T3 14:00 → ok', r.ok && rowsOf(t, 'B931DY', 'Đã đặt').length === 2, r.error || r.why);
    const ct = await login(t, 'chu thuong', '0032');
    ok('c · K. Chữ Thường (ban ngày · Khải, hàng 13:00 bỏ tick): 13:00 "off", 12:00 rảnh', at(ct, '2026-10-21|13') === 'off' && at(ct, '2026-10-21|12') === undefined, [at(ct, '2026-10-21|13'), at(ct, '2026-10-21|12')]);
    r = await book(t, ct, [['2026-10-21', 13], ['2026-10-22', 9]]);
    ok('… gửi thẳng T4 13:00 → coach_nghi, không ghi', r.ok === false && r.why === 'coach_nghi' && rowsOf(t, 'B932DY').length === 0, [r.error, r.why]);
    const tt = await login(t, 'toan thoi', '0033');
    ok('d · K. Toàn Thời (Lâm, không có khối → mặc định): T2–T7 13:00 rảnh, CN 13:00 "off"', at(tt, '2026-10-24|13') === undefined && at(tt, '2026-10-25|13') === 'off', [at(tt, '2026-10-24|13'), at(tt, '2026-10-25|13')]);
    const dt = await login(t, 'doi thap', '0034');
    ok('e · K. Đôi Thấp (1:2 · ban ngày · Quyết): 13:00 trong gói ban ngày, offpeak.hours có 13', dt.offpeak && JSON.stringify(dt.offpeak.hours) === OFF_H && at(dt, '2026-10-20|13') === undefined, [dt.offpeak, at(dt, '2026-10-20|13')]);
    r = await book(t, dt, [['2026-10-20', 13], ['2026-10-22', 10]]);
    ok('… đặt T3 13:00 + T5 10:00 → ok (chờ ghép)', r.ok && rowsAt(t, '2026-10-20', 13).length === 1, r.error || r.why);
    const nn = await login(t, 'ngoc nam', '0002');
    ok('… Ninh Ngọc Nam (1:2 · Quyết) thấy T3 13:00 "join"', at(nn, '2026-10-20|13') === 'join', at(nn, '2026-10-20|13'));
    r = await book(t, nn, [['2026-10-20', 13], ['2026-10-23', 18]]);
    ok('… vào nhóm T3 13:00 → ok, cặp "Đôi Thấp", phòng vẫn đếm 1 suất', r.ok && duo(r).pairs['2026-10-20|13'] === 'Đôi Thấp' && r.taken['2026-10-20|13'] === 1 && rowsAt(t, '2026-10-20', 13).length === 2, r.error || r.why || duo(r).pairs);
  }
}

module.exports = { coachCases };
