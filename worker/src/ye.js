/**
 * Khách chấm điểm coach cuối năm (chủ studio 31/12/2026): cửa sổ hai câu hỏi trên trang đặt lịch, HỎI TỚI KHI KHÁCH CHẤM,
 * mỗi khách đúng một phiếu.
 *
 *  · Điểm về sheet "Customer" của file "[B0DY Studio] YE Feedbacks" (biến YE_ID; bỏ biến = tắt, không phải đổi trang).
 *  · Ai được hỏi: khách còn gói, đã tập từ MIN buổi trở lên, CHƯA CHẤM. Thấy mà tắt đi thì lần vào sau hỏi lại (chủ studio 02/01/2027).
 *    Khách chưa đủ buổi thì đợi tới khi đủ.
 *    YE_END (tuỳ chọn, "yyyy-MM-dd", tính cả ngày đó): qua ngày này thì thôi hỏi, điểm gửi muộn vẫn nhận.
 *  · Đã chấm hay chưa do máy chủ nhớ theo NGƯỜI, trên mọi máy: storage của Durable Object, khoá "y:<id băm>" = {at: lần đầu thấy, t, a, b: điểm}.
 *    Chỉ có `at` mà chưa có điểm = đã thấy, chưa chấm → vẫn hỏi.
 *  · Trang không bao giờ nhắc giải thưởng hay lễ trao giải: với khách, đây thuần tuý là đánh giá coach.
 *
 * Tệp này chỉ có hàm thuần; phần storage và Google Sheets ở booking.js (apiYe · yeFlush).
 */
import * as C from './core.js';

export const YE = {
  MIN: 8,                                            // số buổi "Đã tập" ít nhất để chấm được coach
  TAB: 'Customer',
  HEAD: ['Thời gian', 'Mã KH', 'Khách', 'Coach', 'Động lực (1–10)', 'Khỏe lên (1–10)', 'Số buổi đã tập', 'Mã phiếu'],
  ID: 7                                              // cột "Mã phiếu": id băm của khách, để không bao giờ ghi trùng
};

/* Tên coach ghép từ hai chữ, có người chữ sau là HỌ (Khải Phan → gọi "Khải"), có người chữ sau là tên (Hiền Mai → gọi "Mai") */
const HO = ['nguyen', 'tran', 'le', 'pham', 'hoang', 'huynh', 'phan', 'vu', 'vo', 'dang', 'bui', 'do', 'ho', 'ngo', 'duong', 'ly', 'dinh', 'truong', 'trinh', 'han'];
/** Tên gọi coach trong câu: "coach Mai", "nhờ có Khải". */
export function coachCall(name) {
  const w = C.coachName(name).split(/\s+/).filter(Boolean), z = w.length - 1;
  if (z < 1) return w[0] || '';
  return HO.indexOf(C.nameKey(w[z])) >= 0 && HO.indexOf(C.nameKey(w[0])) < 0 ? w[0] : w[z];
}
/** Điểm hợp lệ: số nguyên 1–10. */
export function score(v) { return typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 10 ? v : 0; }
/** Mốc giờ → số ngày của Google Sheets, theo giờ Việt Nam. */
export function serial(ms) { return Math.round((ms + 7 * 3600e3) / 864e5 * 86400 + 25569 * 86400) / 86400; }
/** Số buổi "Đã tập" của một người trong điểm danh cả phòng (cột ngày · tên · trạng thái của SESSION LOG), tính tới hôm nay. */
export function doneCount(cols, name, today) {
  const D = cols[0] || [], N = cols[1] || [], S = cols[2] || [], k = String(name || '').replace(/\s+/g, ' ').trim();
  let n = 0;
  for (let i = 0; i < N.length; i++) {
    if (!N[i] || String(N[i]).replace(/\s+/g, ' ').trim() !== k || C.nameKey(S[i] == null ? '' : S[i]) !== 'da tap') continue;
    const d = C.cellIso(D[i] == null ? '' : D[i], false);
    if (d && d <= today) n++;
  }
  return n;
}
/**
 * Các dòng còn thiếu trên sheet. head: hàng tiêu đề thật (chủ studio đổi thứ tự cột vẫn ghi đúng) · rows: các hàng đang có ·
 * list: [{id, row: 8 ô theo YE.HEAD}]. Thiếu cột nào trong tiêu đề thì ném lỗi, không đoán.
 */
export function missing(head, rows, list) {
  const at = YE.HEAD.map(h => head.map(x => String(x == null ? '' : x).trim()).indexOf(h));
  if (at.some(i => i < 0)) throw new Error('ye_doi_cot');
  const have = new Set(rows.map(r => String((r || [])[at[YE.ID]] || ''))), out = [];
  list.forEach(e => {
    if (have.has(e.id)) return;
    have.add(e.id);
    const a = new Array(Math.max.apply(null, at) + 1).fill(null);
    e.row.forEach((v, i) => { a[at[i]] = v; });
    out.push(a);
  });
  return out;
}
