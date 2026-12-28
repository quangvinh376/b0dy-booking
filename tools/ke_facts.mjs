/* Bản tải về (tools/ba_fixture.py · tools/ke_fixture.py) → đúng hàm mà máy chủ dùng để dựng câu chuyện (worker/src/story.js).
   Dùng cho tools/ke_real.mjs. Ở đây chỉ đổi dạng bảng, không có luật nào. */
import * as C from '../worker/src/core.js';
import { indexStory, storyFacts } from '../worker/src/story.js';

/** sources: {sessionLog: hàng thô, logbook: {tab: {head, rows}}, summary: {head, rows}, ledger: {head, rows}} */
export function indexSources(sources, list) {
  const raw = t => t && t.head ? [t.head].concat(t.rows) : [], lg = sources.ledger || { head: [], rows: [] };
  const at = k => lg.head.findIndex(x => String(x || '').trim() === k), cell = v => v && typeof v === 'object' ? v.$d || v.$t || '' : v == null ? '' : v;
  const led = lg.rows.map(r => ({ date: C.cellIso(cell(r[at('Ngày')]), true), h: parseInt(String(cell(r[at('Giờ')])), 10), name: String(r[at('Hội viên')] || ''), kh: String(r[at('Mã KH')] || ''),
    st: String(r[at('Trạng thái')] || '').trim().normalize('NFC'), rid: String(r[at('Mã yêu cầu')] || '') }));
  return indexStory({ sessionLog: sources.sessionLog, coachTabs: Object.keys(sources.logbook || {}).map(t => raw(sources.logbook[t])), summary: raw(sources.summary) }, led, list);
}
export function factsFor(person, S, opts) { return storyFacts(person.key, S, opts.today, opts.ended); }
