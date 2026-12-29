# B0DY · Đặt lịch tập tuần

Trang đặt lịch cho hội viên B0DY Studio: https://booking.b0dy.studio (GitHub Pages, nhánh `main`, thư mục gốc).

Hội viên tìm tên (gõ tới đâu ra tới đó: vài chữ của tên đệm / tên gọi, có dấu hay không dấu đều được; gõ riêng họ không ra ai vì trang chỉ hiện chữ cái đầu của họ)
→ xác minh 4 số cuối điện thoại (nhớ máy 60 ngày) →
chọn 2–4 buổi trên bảng tuần (T2–CN) → nhận phiếu. Trong tuần: đặt muộn / thêm buổi / đổi buổi đều trước giờ tập ít nhất 12 giờ (đổi: cả buổi đang có lẫn buổi mới); đổi buổi tối đa 2 lần. Mở đặt 06:00 Chủ Nhật.
Bảng cập nhật live (1.2.0): ai đó đặt / đổi / mời xong thì mọi trang đang mở hỏi lại trong khoảng 1 giây (ô mình đang chọn vừa
bị lấy → báo ngay, trước khi bấm Đặt lịch); B0B nhìn quanh khi có thêm người mở trang, dưới chân ghi "N người đang xem" (ẩn danh).
Giờ / ngày coach nhận khách: tab `Lịch coach` (file Lịch tập tuần, ô tick từng giờ × 7 ngày) — ô ngoài lịch hiện xám "Coach nghỉ",
ngày nghỉ trọn ngày thành một khối; coach không có khối trong tab: T2–T7 đủ giờ, CN nghỉ (từ 1.1.0, chủ studio chốt 19/10).
Mỗi khung giờ mỗi coach dạy một suất (một khách 1:1, hoặc hai khách gói 1:2 của cùng coach đó); phòng tối đa `Sức chứa` suất (⚙️ 2).
Gói 1:2 đặt mọi khung như gói 1:1 (1.8.0, chủ studio bỏ luật khung ghép 09 · 11 · 15 · 17 · 19 ngày 01/11), thấy tên gọi bạn cùng coach
đang chờ, mời được một bạn vào buổi đang chờ, và dời buổi đang chờ vào cặp có sẵn không tính lượt đổi.
Nhịp gói (bật cho khách thật 05/12): hội viên đặt chậm hơn mức cần để dùng hết gói trước hạn thì thấy thẻ nhắc trên bảng tuần, và được hỏi lại
khi bấm Đặt lịch lúc còn thiếu buổi; vẫn đặt được số buổi mình chọn. Từ 1.15.0, khách tập chậm vào trang là có **cửa sổ nhịp tập** mở ra: số buổi
dư hiện thành phần mực dâng trong khung, bốn mức nặng nhẹ, so với lần xem trước (dư thêm, y như cũ, bớt dư, hết dư), chạm thử 2 · 3 · 4 buổi mỗi tuần.
Khung giờ: 15 khung liền nhau 06:00 … 20:00, không có giờ nghỉ trưa cố định (1.14.0, chủ studio 07/12: "tất cả các khung giờ đều có thể
đặt được nếu coach tick chọn" — trước đó 1.7.0 nghỉ trưa 13:00–14:00). Hội viên gói **ban ngày** (cột `Khung giờ`
của MEMBERS = "Ban ngày"; tên cũ "Thấp điểm" 09:00–15:00 đổi 01/11, máy chủ vẫn nhận) chỉ đặt từ khung 06:00 tới hết khung 16:00 (06:00–17:00) — khung 06 · 07 · 08 ·
09 · 10 · 11 · 12 · 13 · 14 · 15 · 16; "Toàn thời gian" hoặc ô trống = mọi khung. Bảng của khách ban ngày chỉ hiện các khung trong gói (cùng giờ
của buổi đã đặt trước đó, nếu có).

## Thành phần

| Thư mục / tệp | Vai trò |
|---|---|
| `index.html` · `app.css` · `app.js` | Trang (JavaScript thuần, không build). Luật khung giờ chạy cả ở trang (hiện bảng) lẫn máy chủ (quyết định). Hào quang Acid của thẻ kích cầu ghép cặp (Figma 00e): `beamMount` trong `app.js` — Web Animations chỉ transform / opacity trên compositor, 3 chu kỳ 8 s rồi đứng tĩnh |
| `b0b.js` | Linh vật B0B 1.1 (WebGL): hệ thần kinh 7 lớp — biểu cảm (lò xo tới hạn), chú ý (ngăn ưu tiên), đầu – mắt (giật mắt, bám, vi giật), cử chỉ, chớp mắt, hơi thở, bộ não (rảnh, ngủ gật, ngủ). Trang chỉ kể việc qua `B0B.emit(loại, dữ liệu)` (cầu nối `bobBridge` / `bobWatch` trong `app.js`), B0B tự phản ứng. Giảm chuyển động → tư thế tĩnh |
| `tk3d.js` | Phiếu giấy 3D (WebGL2) vẽ lại đúng phiếu DOM, xoay theo chuột / vuốt (`TK3D.rot`; không có GPU → vé DOM nghiêng bằng CSS 3D). `TK3D.snapshot(vé)` vẽ lại đúng vé đang hiện bằng canvas 2D cho "Lưu về máy" (desktop vé ngang, mobile vé dọc) |
| `ke.html` · `ke.css` · `ke.js` · `ke-core.js` · `ke-b0b.js` | **"Để B0DY kể về bạn"** (1.9.0): hành trình kể lại quá trình tập của hội viên (bản artifact 3.3 — 22 khoảnh khắc, hướng chữ C). `ke-core.js` = lõi thuần (dữ liệu → mô hình → kịch bản + mọi câu chữ; chạy cả trong Node để test) · `ke.js` = dựng trang, thẻ chia sẻ 1080 × 1920 + bản in A4 bằng canvas, PDF tự viết · `ke-b0b.js` = B0B của bản artifact. Trang đặt lịch hiện thẻ ở góc phải header cho **mọi khách đủ dữ liệu**, kể cả đang giữa gói (1.16.1), khi máy chủ có câu chuyện (`lt_story`), bấm → để dữ liệu vào sessionStorage rồi mở `ke.html` (trang này không gọi máy chủ). Thanh truyện bấm được (1.9.1), "Tới cuối →" từ lần xem thứ hai. **Khách đã hết gói** (1.10.0): tìm tên + 4 số cuối → vào thẳng `ke.html` ở "Khoe thành tích", "← Tới đầu" / "Tới cuối →", màn cuối là câu kết coach. Nút mở toả sóng tới khi khách mở lần đầu, sau đó đứng yên (1.16.0). Bật / tắt cho khách thật ở máy chủ: biến `CUST_ID` của Worker |
| `sw.js` | Service worker: mở lại trang tức thì, không bao giờ chạm vào lệnh gọi máy chủ |
| `qc.js` · `qc.css` · `qc-ke.js` | Chế độ QC (`?qc`): máy chủ giả chạy ngay trong trình duyệt bằng chính mã `worker/src`, dữ liệu giả, không gọi mạng · `qc-ke.js` = câu chuyện giả (Minh Khôi = bộ số artifact, Diệu Linh = dạng khác) |
| `worker/` | Máy chủ chính: Cloudflare Worker + Durable Object (`b0dy-booking-api`). Xem `worker/README.md` |
| `backend/LichTuan.gs` | Cùng hợp đồng API trên Apps Script (máy chủ dự phòng); parity test so từng phản hồi với Worker |
| `docs/nhat-ky.md` | Nhật ký từng bản đã phát hành. Trạng thái đang chạy và luật làm việc ở `CLAUDE.md` |
| `test/` | Test Playwright (giả máy chủ bằng chính `LichTuan.gs`), test Apps Script, test B0B |
| `tools/bang_lich_tap.py` | Dựng tab `Bảng lịch tập` theo bảng giờ của trang (requests cho `spreadsheets.batchUpdate`, xem đầu tệp) |
| `tools/lich_coach.py` | Tạo tab `Lịch coach` (5 khối coach, mặc định T2–T7 tick đủ, CN trống = đúng luật cũ) — chỉ để tạo lần đầu |
| `tools/ba_fixture.py` · `tools/ke_fixture.py` · `tools/ke_facts.mjs` · `tools/ke_real.mjs` · `tools/sim_week*.{mjs,py}` · `tools/worker_deploy_snippet.mjs` | BA xuất Excel → fixture riêng tư (`.local/`, không đẩy lên repo) · logbook + sổ → fixture, chạy "Để B0DY kể về bạn" trên cả phòng (chỉ in số đếm; `ke_facts.mjs` gọi đúng `worker/src/story.js`) · mô phỏng cả phòng đặt tuần tới theo lịch tập tuần trước (đúng luật máy chủ) + ghi / kiểm sổ · đoạn deploy Worker từ dashboard. Xem `CLAUDE.md` |

Dữ liệu vào: file BA (MEMBERS, TRIAL, B0B, ⚙️ 2, SESSION LOG) + tab `Lịch coach` của sheet *[B0DY Studio] Lịch tập tuần*.
Dữ liệu ra (cùng sheet đó): tab `Sổ đặt lịch` (mỗi buổi một dòng) và `Bảng lịch tập` (bảng tuần T2–CN cho coach, tự tính;
ô H2 "Xem tuần" chọn ngày để xem tuần khác, xoá ô = tuần này; mỗi suất coach một ô, khách 1:2 chưa có người ghép cùng → chữ đỏ).

Repo công khai: không có PIN, khoá, số điện thoại hay dữ liệu hội viên thật. Test chỉ dùng dữ liệu bịa.

## Test

Mức test (chạy bộ nào khi đổi tệp nào) và lệnh chạy đủ bộ: `CLAUDE.md`, mục "Test". Dưới đây là từng bộ kiểm gì.

```bash
npm i playwright   # một lần; Chromium có sẵn trong máy test
node test/gas_lt.js                 # luật + Apps Script
node test/ui_states.js              # trạng thái biên trên giao diện (E01–E12, desktop + mobile)
node test/ui_qc.js                  # chế độ QC: kịch bản, hội viên thử, gây lỗi, không gọi mạng, không chạm bộ nhớ trang thật
node test/ui_duo.js                 # gói 1:2: nhận lời mời bằng dời trong ngày, Ghép khác ngày, rời cặp tính lượt, từ chối → "Mời bạn khác"
node test/ui_live.js                # kênh live: người khác đặt → bảng tự cập nhật, ô đang chọn bị lấy, "N người đang xem", nối lại / lui
node test/ui_notice.js              # thẻ thông báo + tia viền thẻ ghép cặp: chỉ compositor (0 Paint), đi đều liền qua góc, nối pha khi vẽ lại, cửa sổ che → dừng tại chỗ, mặt thẻ thống nhất
node test/ke_core.js                # "Để B0DY kể về bạn": bộ số artifact ra đúng từng câu + nbsp như artifact, dữ liệu dạng khác / ngẫu nhiên không hỏng
node test/ui_ke.js                  # thẻ header (kích thước Figma, chấm, gợi ý), hành trình QC từ đầu tới cuối, ảnh PNG, PDF, quay về
node test/ui_peak.js                # 15 khung 06:00–20:00 + gói Ban ngày: bảng chỉ hiện khung trong gói
node test/ui_pace.js                # nhịp gói, lịch sử tập giả 5 tuần
node test/ui_win.js                 # cửa sổ nhịp tập: A câu chữ · B hình trên 9 cỡ màn · C lúc nào mở · D thao tác · E mã Worker thật
node test/ui_smoke.js && node test/ui_sw.js && node test/ui_tk3d.js all && node test/ui_png.js all && node test/b0b_check.js
node test/rv_h6_rid_discard.js      # … và các rv_*.js: tái hiện lỗi đã sửa (mất phản hồi, máy dùng chung, 06:00, …)
node test/rv_find_dynamic.js        # tìm tên gõ tới đâu ra tới đó: tô phần khớp, more, giữ danh sách khi chờ, máy chủ cũ (need: 2)
node test/rv_tilt.js                # phiếu xoay: góc luôn ≤ giới hạn + 22°, lắc gợi ý một lần, mất pointerup không kẹt
(cd worker && node test/run_all.mjs)
```

## Chế độ QC

`https://booking.b0dy.studio/?qc` — thử mọi luồng mà không chạm lịch thật. `qc.js` nạp `worker/src/booking.js` + `core.js`
(đúng mã đang chạy trên Worker) với Google Sheets giả và Durable Object giả trong `localStorage` (`qcsrv:*`); mọi khoá của
trang mang tiền tố `qc:` nên không đọc / ghi mã nhớ máy thật. Nút "QC · Dữ liệu giả" ở mép trên: đồng hồ giả + 4 kịch bản,
hội viên thử (mã = 4 số cuối SĐT giả), gây lỗi một lần (mất phản hồi, mất mạng, khung vừa bị giữ, máy chủ bận), kênh live giả
("Người khác vừa đặt một khung" — ưu tiên khung đang chọn · "Thêm 2 người đang xem"), sổ đặt lịch giả,
Thoát QC (xoá mọi khoá `qc:` / `qcsrv:`). Không nạp được `qc.js` → báo lỗi, không bao giờ lui về máy chủ thật.

## Deploy trang

Mỗi lần đổi tệp tĩnh: tăng `VER` trong `app.js` **và** `sw.js`, cùng `?v=` trong `index.html` (5 thẻ) **và** `ke.html` (4 thẻ). Đẩy lên `main`,
so SHA-256 tệp trên raw.githubusercontent.com với bản đã test.
