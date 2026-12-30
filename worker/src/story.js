/**
 * "Để B0DY kể về bạn" — dữ liệu câu chuyện (dạng v2 của ke-core.js) dựng thẳng từ các bảng Google Sheets đang có. Không thêm bảng, không
 * thêm kho: máy chủ đọc lúc khách mở, giữ trong bộ nhớ vài phút, không ghi gì ngược lại.
 *   · SESSION LOG (file BA): buổi "Đã tập" — ngày, khung giờ (thường trống khi coach check-in bằng app), giờ ký app ("app 18:05 · ký: …")
 *   · Sổ đặt lịch (file Lịch tập tuần): giờ của buổi đã đặt qua trang đặt lịch (từ tuần 43)
 *   · Logbook app coach (file Customer database · mọi tab "Khách của <coach>"): SET (bài, kg, rep) · ĐO (chỉ số, giá trị) · MỤC TIÊU
 *   · "Tổng hợp bài" (cùng file): khối lượng / mức tạ từng ngày đã lưu trữ khỏi tab nóng
 * Giờ của một buổi: khung giờ → sổ đặt lịch → giờ ký app lúc check-in (thử ngược 17/11: đúng 19 / 20 người; ke-core chỉ kể "đúng một giờ"
 * khi giờ đó chiếm ≥ nửa số buổi, còn lại kể buổi sáng / trưa / chiều / tối nên lệch một giờ không làm sai câu).
 * Không bịa: giờ không rõ → null, tạ chỉ những buổi coach ghi, số đo chỉ những lần đo, hít xà không suy (logbook không biết "lần đầu" thật).
 *
 * Hàm thuần: không mạng, không đồng hồ. Dùng cho máy chủ (booking.js · storySource) và tools/ke_real.mjs (chạy cả phòng trên bản tải về).
 */
import * as C from './core.js';

const MAX_JUMP = 1.2;                                      /* số đo: hai lần liền nhau lệch quá mức này là gõ nhầm */
const MAX_KG = 500;                                        /* mức tạ / số đo gõ nhầm (6000 thay 60) không vào câu chuyện */
const numOf = v => { const n = typeof v === 'number' ? v : parseFloat(String(v == null ? '' : v).replace(',', '.')); return isFinite(n) ? n : null; };
const isoOf = v => v && typeof v === 'object' ? String(v.$d || '') : C.cellIso(v == null ? '' : v, false);   /* {$d}: bản tải về của tools */
const txt = v => String(v == null ? '' : v && typeof v === 'object' ? v.$t || v.$d || '' : v).trim();
const hourOf = v => { const m = typeof v === 'number' && v >= 0 && v < 1 ? [0, Math.floor(v * 24 + 1e-6)] : txt(v).match(/^(\d{1,2})(?:[:h]|$)/), h = m ? +m[1] : null; return h !== null && h <= 23 ? h : null; };
/** giờ ký app: "app 18:05 · ký: …" → 18 (phòng mở 05–22) */
const signOf = v => { const m = txt(v).match(/(?:^|\D)(\d{1,2}):\d{2}/), h = m ? +m[1] : null; return h !== null && h >= 5 && h <= 22 ? h : null; };

/* Bài tập bằng cân nặng cơ thể (dip, hít xà, chống đẩy…): KG = tạ treo / đeo THÊM, 0 = đúng bodyweight (chủ studio 30/12). Thời gian đầu có coach
   gõ luôn cân nặng của khách vào cột KG (67,5 · 75 · 97,5); tạ thêm cao nhất đúng nghĩa đang có là 35 kg → từ BW_WRONG trở lên coi là gõ nhầm, bỏ set đó. */
const BW_EX = /(^| )(dips?|chin ups?|pull ups?|muscle ups?|knee raises?|leg raises?|nordic|glute ham|ring|(?<!soleus )push ups?)( |$)/;
const BW_WRONG = 40;
export const isBodyweight = n => BW_EX.test(C.nameKey(n));
/* Cột "Ghi chú" của dòng SET bắt đầu bằng "Ước tính" (30/12): số thật đã mất, mức tạ do B0DY suy ra để sổ tập liền mạch. Khối lượng vẫn cộng, nhưng
   KHÔNG BAO GIỜ kể cho khách như một mức tạ đã nâng */
const isGuess = v => /^uoc tinh/.test(C.nameKey(txt(v)));
const badKg = (n, kg) => !(kg >= 0) || kg > MAX_KG || (kg >= BW_WRONG && isBodyweight(n));

/** Tab "Khách của <coach>" của file Customer database */
export const isCoachTab = title => /^khach cua /.test(C.nameKey(title));
export const isSummaryTab = title => C.nameKey(title) === 'tong hop bai';

/** hàng thô → {at(tên cột) → số cột, rows}. must: các cột phải có; thiếu → null (bảng đã đổi cột: bỏ nguồn đó, không đoán) */
function table(rows, must) {
  const top = Math.min(rows.length, 12);
  for (let i = 0; i < top; i++) {
    const head = (rows[i] || []).map(txt);
    if (!must.every(m => head.indexOf(m) >= 0)) continue;
    return { at: k => head.indexOf(k), rows: rows.slice(i + 1) };
  }
  return null;
}

/**
 * Gom các bảng theo NGƯỜI. Khoá như máy chủ: list.alias của khách đang tập, list.ended.alias của khách đã hết gói — Mã KH trước, tên sau.
 * src: {sessionLog, coachTabs: [hàng thô của từng tab], summary} · led: dòng sổ đặt lịch đã đọc (C.logRows)
 */
export function indexStory(src, led, list) {
  const A = list.alias || {}, E = (list.ended && list.ended.alias) || {}, has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const keyOf = (code, name) => {
    const raw = txt(code);
    for (const c of [raw, raw.toUpperCase()]) { if (!c) continue; if (has(A, c)) return A[c]; if (has(E, c)) return E[c]; }
    const n = name ? '#' + C.nameKey(txt(name)) : '';
    return n ? (has(A, n) ? A[n] : has(E, n) ? E[n] : null) : null;
  };
  const by = new Map(), of = k => { let p = by.get(k); if (!p) { p = { ses: [], hour: {}, set: [], body: [], goal: [], sum: [] }; by.set(k, p); } return p; };
  const S = { by: by, stat: { log: 0, logHit: 0, lb: 0, lbHit: 0, led: 0, bad: [] } };

  const sl = table(src.sessionLog || [], ['Ngày', 'Học viên', 'Trạng thái']);
  if (!sl) S.stat.bad.push('SESSION LOG');
  else {
    const d = sl.at('Ngày'), n = sl.at('Học viên'), st = sl.at('Trạng thái'), c = sl.at('Mã KH'), h = sl.at('Khung giờ'), g = sl.at('Ký điện tử');
    sl.rows.forEach(r => {
      if (!r || txt(r[st]) !== 'Đã tập') return;
      const iso = isoOf(r[d]); if (!iso) return;
      S.stat.log++;
      const k = keyOf(c < 0 ? '' : r[c], r[n]); if (!k) return;
      S.stat.logHit++;
      of(k).ses.push({ d: iso, h: h < 0 ? null : hourOf(r[h]), s: g < 0 ? null : signOf(r[g]) });
    });
  }
  /* sổ: chỉ dòng đang "Đã đặt", bỏ dòng mô phỏng tuần 43 */
  (led || []).forEach(r => {
    if (!r.date || !(r.h >= 0) || r.st !== C.LT.ON || /^mophong/.test(String(r.rid || ''))) return;
    const k = keyOf(r.kh, r.name); if (!k) return;
    S.stat.led++;
    of(k).hour[r.date] = r.h;
  });
  /* "Tổng hợp bài" chỉ có tên khách: tên của hai người thì nhận theo tên + coach (30/12: mỗi đầu tháng app coach chuyển tháng cũ sang bảng này,
     không nhận được là khách trùng tên mất hẳn số cũ). Hai người trùng tên cùng một coach → không đoán */
  const pair = new Map(), pk = (name, coach) => C.nameKey(txt(name)) + '|' + C.coachKey(txt(coach));
  (src.coachTabs || []).forEach((rows, i) => {
    const t = table(rows || [], ['Ngày', 'Khách', 'Loại', 'Bài tập', 'KG', 'REP', 'Chỉ số', 'Giá trị']);
    if (!t) { S.stat.bad.push('Khách của #' + (i + 1)); return; }
    const d = t.at('Ngày'), n = t.at('Khách'), l = t.at('Loại'), b = t.at('Bài tập'), kg = t.at('KG'), rep = t.at('REP'), m = t.at('Chỉ số'), v = t.at('Giá trị'), c = t.at('Mã KH'), ok = t.at('Đạt'), g = t.at('Ghi chú'), o = t.at('Coach');
    t.rows.forEach(r => {
      const loai = r ? txt(r[l]) : ''; if (loai !== 'SET' && loai !== 'ĐO' && loai !== 'MỤC TIÊU') return;
      S.stat.lb++;
      const k = keyOf(c < 0 ? '' : r[c], r[n]);
      if (o >= 0 && txt(r[o])) { const q = pk(r[n], r[o]); pair.set(q, pair.has(q) && pair.get(q) !== k ? null : k); }
      if (!k) return;
      S.stat.lbHit++;
      const p = of(k);
      if (loai === 'MỤC TIÊU') { p.goal.push({ m: txt(r[m]), v: numOf(r[v]) }); return; }
      const iso = isoOf(r[d]); if (!iso) return;
      if (loai === 'SET') p.set.push({ d: iso, n: txt(r[b]), kg: numOf(r[kg]), rep: numOf(r[rep]), ok: ok < 0 || numOf(r[ok]) !== 0, est: g >= 0 && isGuess(r[g]) });
      else p.body.push({ d: iso, m: txt(r[m]), v: numOf(r[v]) });
    });
  });
  const sm = src.summary && src.summary.length ? table(src.summary, ['Ngày', 'Khách', 'Bài tập', 'KG', 'Khối lượng']) : null;   /* chỉ có tên khách */
  if (sm) {
    const d = sm.at('Ngày'), n = sm.at('Khách'), b = sm.at('Bài tập'), kg = sm.at('KG'), v = sm.at('Khối lượng'), rep = sm.at('REP'), ok = sm.at('Đạt'), o = sm.at('Coach');
    sm.rows.forEach(r => {
      const iso = r && isoOf(r[d]), k = iso && (keyOf('', r[n]) || (o >= 0 && pair.get(pk(r[n], r[o])))); if (!k) return;
      of(k).sum.push({ d: iso, n: txt(r[b]), kg: numOf(r[kg]), v: numOf(r[v]), rep: rep < 0 ? null : numOf(r[rep]), ok: ok < 0 || numOf(r[ok]) !== 0 });
    });
  } else if (src.summary && src.summary.length) S.stat.bad.push('Tổng hợp bài');
  return S;
}

const MET = { weight: 'kg', waist: 'waist', hip: 'hip', chest: 'chest', thigh: 'thigh', arm: 'arm', fat: 'fat', muscle: 'muscle' };
const GOAL = { weight: ['Cân nặng', 'kg'], waist: ['Vòng eo', 'cm'], hip: ['Vòng hông', 'cm'], chest: ['Vòng ngực', 'cm'], thigh: ['Vòng đùi', 'cm'], arm: ['Vòng tay', 'cm'] };
/** tên bài gọn cho thẻ: bỏ phần trong ngoặc, dài quá 30 thì cắt ở ranh giới từ */
const short = n => { const t = n.replace(/\s*\([^)]*\)?/g, '').trim() || n; return t.length <= 30 ? t : t.slice(0, 31).replace(/\s+\S*$/, ''); };

/** Câu chuyện v2 của một người. S: indexStory · today: ngày VN hôm nay. null: chưa có buổi "Đã tập" nào. */
export function storyFacts(key, S, today, ended) {
  const p = S.by.get(key), raw = p ? p.ses.filter(x => x.d <= today) : [];
  if (!raw.length) return null;
  /* giờ từ sổ đặt lịch / giờ ký chỉ lấp cho ngày có ĐÚNG MỘT buổi (hai buổi cùng ngày mà lấp cùng một giờ → máy kể gộp làm một) */
  const perDay = {}; raw.forEach(x => { perDay[x.d] = (perDay[x.d] || 0) + 1; });
  const sessions = raw.map(x => [x.d, x.h !== null ? x.h : perDay[x.d] !== 1 ? null : p.hour[x.d] !== undefined ? p.hour[x.d] : x.s])
    .sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0);
  /* tạ theo ngày: Σ kg × rep. Tab nóng vẫn giữ vài set của ngày đã lưu trữ → mỗi (ngày, bài) lấy số LỚN hơn của hai nguồn, không cộng trùng */
  const vol = {}, ex = {}, guess = {};
  const put = (d, n, v, src) => { const x = vol[d] || (vol[d] = {}), y = x[n] || (x[n] = { hot: 0, sum: 0 }); y[src] += v; };
  /* set cao nhất của một bài trong ngày — cùng luật "Hiệu suất tập" của app coach: chỉ set Đạt, nặng hơn thắng, bằng tạ thì nhiều rep hơn. Set 0 kg chỉ
     tính cho bài bodyweight (0 = chưa treo thêm tạ) */
  const better = (a, b) => !b || a.kg > b.kg || (a.kg === b.kg && (a.rep || 0) > (b.rep || 0));
  const lift = o => {
    if (!o.n || !o.ok || !(o.kg > 0 || (o.kg === 0 && isBodyweight(o.n)))) return;
    const e = ex[o.n] || (ex[o.n] = {}), x = { kg: o.kg, rep: o.rep > 0 && o.rep <= 200 ? Math.round(o.rep) : null }; if (better(x, e[o.d])) e[o.d] = x;
  };
  p.set.forEach(o => {
    if (o.d > today || badKg(o.n, o.kg)) return;
    if (o.kg > 0 && o.rep > 0 && o.rep <= 200) put(o.d, o.n, o.kg * o.rep, 'hot');
    if (o.est) guess[o.d + '|' + o.n] = 1; else lift(o);
  });
  p.sum.forEach(o => { if (o.d > today || badKg(o.n, o.kg)) return; if (o.v > 0) put(o.d, o.n, o.v, 'sum'); if (!guess[o.d + '|' + o.n]) lift(o); });
  const load = {};
  Object.keys(vol).forEach(d => { const t = Object.keys(vol[d]).reduce((a, n) => a + Math.max(vol[d][n].hot, vol[d][n].sum), 0); if (t > 0) load[d] = Math.round(t); });
  /* mức tạ: bài có ≥ 3 ngày ghi kg — ngày đầu → mức CAO NHẤT đã lên tới (buổi gần nhất hay là buổi nhẹ), n = số buổi có ghi bài đó. Mức tạ luôn đi
     kèm số rep (chủ studio 30/12): fr = rep của mức đầu, tr = rep nhiều nhất từng làm ở mức cao nhất. bw: bài bodyweight, KG là tạ thêm. Hai
     buổi liền nhau lệch quá 2 lần (47,5 ↔ 10 kg) → coach ghi hai máy / set khởi động dưới cùng tên bài: bỏ bài đó. Hai bài trùng tên sau
     khi rút gọn → giữ bài nặng hơn */
  const byName = {};
  Object.keys(ex).forEach(n => {
    const ds = Object.keys(ex[n]).sort(), s = ds.map(d => ex[n][d]), v = s.map(x => x.kg), bw = isBodyweight(n); if (ds.length < 3) return;
    if (!bw && v.some((x, i) => i && Math.max(x, v[i - 1]) > 2 * Math.min(x, v[i - 1]))) return;
    const top = s.reduce((a, x) => better(x, a) ? x : a, null); if (!(top.kg > 0)) return;
    const l = { name: short(n), from: v[0], to: top.kg, n: ds.length, d0: ds[0] }, o = byName[l.name];
    if (s[0].rep) l.fr = s[0].rep;
    if (top.rep) l.tr = top.rep;
    if (bw) l.bw = true;
    if (!o || l.to > o.to || (l.to === o.to && (l.tr || 0) > (o.tr || 0))) byName[l.name] = l;
  });
  /* số đo: mỗi ngày đo một bản ghi */
  const bd = {};
  p.body.forEach(o => { const f = MET[o.m]; if (!f || o.d > today || !(o.v > 0) || o.v > MAX_KG) return; (bd[o.d] || (bd[o.d] = { d: o.d }))[f] = o.v; });
  /* hai lần đo liền nhau của cùng một số lệch quá 20 % (vòng hông 63 → 92 cm) → một lần đo đã gõ nhầm, không biết lần nào: bỏ cả số đó,
     không kể cho khách một thay đổi không có thật */
  Object.values(MET).forEach(f => {
    const v = Object.keys(bd).sort().map(d => bd[d][f]).filter(x => x > 0);
    if (v.some((x, i) => i && Math.max(x, v[i - 1]) > MAX_JUMP * Math.min(x, v[i - 1]))) Object.keys(bd).forEach(d => { delete bd[d][f]; });
  });
  const body = Object.keys(bd).sort().map(d => bd[d]).filter(b => Object.keys(b).length > 1);
  /* mục tiêu số đo: đạt khi lần đo gần nhất đã tới mục tiêu (theo hướng từ lần đo đầu) */
  const goals = p.goal.map(o => {
    const g = GOAL[o.m], f = MET[o.m]; if (!g || !(o.v > 0)) return null;
    const vals = body.filter(b => b[f] > 0), a = vals[0] && vals[0][f], z = vals.length > 1 ? vals[vals.length - 1][f] : null;
    const done = a != null && z != null && (o.v < a ? z <= o.v : o.v > a ? z >= o.v : false);
    return { t: g[0] + ' ' + String(o.v).replace('.', ',') + ' ' + g[1], done: done, f: f, target: o.v };
  }).filter(Boolean);
  const out = { v: 2, sessions: sessions, load: load, lifts: Object.values(byName), body: body, goals: goals };
  if (!ended) out.asOf = today;
  return out;
}
