# Nhật ký phiên bản · b0dy-booking

Nhật ký này chuyển nguyên văn từ mục "Đang ở đâu" của `CLAUDE.md` ngày 22/12/2026, để `CLAUDE.md` chỉ còn trạng thái hiện tại và luật.
Mục mới nhất ở trên cùng. Khi một mục cũ khác `CLAUDE.md` hoặc khác mã thì mã đúng, rồi tới `CLAUDE.md`.

Mỗi lần phát hành, thêm một mục ở đầu danh sách gồm: số bản và giờ lên live · yêu cầu của chủ studio (trích lời) · đã đổi gì và vì sao ·
kết quả test · commit, etag Worker, version Apps Script. Viết câu đủ ý, để người đọc sau một tháng vẫn hiểu.
Repo công khai: luật 1 của `CLAUDE.md` áp dụng cho cả tệp này.

- **1.17.1 · HỎI CHẤM ĐIỂM TỚI KHI KHÁCH CHẤM · LIVE 02/01/2027 22:29** (Worker 22:10) (chủ studio 02/01/2027 21:57: "đảm bảo cho tôi rằng bất kỳ khách nào chưa chấm điểm
  thì cứ mỗi lần họ mở booking lên sẽ đều hiển thị lại yêu cầu chấm điểm, tôi vừa test thì thấy nếu lỡ tắt đi sẽ không hiển thị lại nữa"). Thay luật "thấy một lần là hết lượt" của 1.17.0.
  - **Nguyên nhân:** 1.17.0 cố ý ghi "đã hỏi" ngay lúc cửa sổ hiện ra, ở cả máy chủ (`y:<id băm>`) lẫn máy khách (`lt_ye`), nên bấm × là mất lượt.
  - **Máy chủ:** `yeFor` chỉ thôi hỏi khi khoá `y:` đã có điểm. Khách đã lỡ tắt từ 31/12 được hỏi lại, không phải sửa dữ liệu. Vẫn mỗi khách một phiếu.
  - **Trang:** mở trang là hỏi; quay lại app sau khi rời từ 2 giây (`YE_AWAY`) cũng hỏi lại, kể cả lúc mất mạng. Khách đang chọn buổi dở thì đợi tới khi xong. Bỏ giới hạn "máy chủ trả lời
    muộn quá 12 giây thì thôi". Khách tập chậm: tắt cửa sổ chấm điểm thì cửa sổ nhịp tập mở tiếp, chấm xong thì cửa sổ nhịp tập để lần vào sau.
  - **Giữ nguyên:** chữ trong cửa sổ, chỉ hỏi khách còn gói đã tập từ 8 buổi, hạn hết 09/01/2027.
  Test: Worker 8 bộ đạt (`ye` 51) · `gas_lt` 472 · `ke_core` 3.794 · `ui_ye` 100 (thêm 27) · mọi bộ giao diện và 23 bộ `rv_*` đạt, 0 lỗi. `b0b_check` không chạy lại vì `b0b.js` không đổi.
  Trang và Worker cùng mã `4f5fd1e`. Worker etag `1fdb241599`, version `89672b9c`, `lt_ping {ye, story}` 3/3 `ok`, sổ chờ 0; lùi về `d3dad533`. Trang: 8 tệp khớp SHA-256 trên booking.b0dy.studio.
  Cùng tối, chủ studio cấp quyền Workers Scripts Write cho connector Cloudflare, cách dùng ghi ở `CLAUDE.md`.
- **1.17.0 · KHÁCH CHẤM ĐIỂM COACH CUỐI NĂM · LIVE 31/12/2026 22:07** (trang 19:05) (chủ studio 31/12/2026 13:05: chọn phương án E, "đây thuần túy là phần đánh giá chất lượng nhân sự, nên từ phía khách không cần phải biết đến lễ trao giải" ·
  17:36: "wording đã tốt, bây giờ chúng ta sẽ cần đẩy lên bản live … mỗi user cũng sẽ chỉ có 1 lần tương tác duy nhất" · 17:37: "code thật chính xác UI và các interaction liên quan … chất lượng phải luôn luôn là top-notch").
  Cửa sổ bốn màn theo Figma "Bầu chọn coach 2026" (phương án E): lời mời, hai câu hỏi thang 1–10 với B0B lăn theo ngón tay, lời cảm ơn đáp theo điểm.
  - **Ai được hỏi:** khách còn gói, đã tập từ 8 buổi (`YE.MIN`), chưa từng thấy cửa sổ. Khách ít buổi hơn thì đợi tới khi đủ, vì câu "khỏe lên nhiều không" hỏi sớm sẽ thiệt cho coach.
  - **Đúng một lần:** máy chủ ghi `y:<id băm>` ngay lúc cửa sổ hiện ra, nên bấm ×, thoát giữa chừng hay đổi máy đều không mở lại. Mất mạng lúc chốt điểm thì điểm nằm trong máy (`lt_ye`) và tự gửi khi có mạng.
  - **Đường ghi:** `lt_ye` → storage của DO (`yq:<id băm>`) → tab `Customer` của file `[B0DY Studio] YE Feedbacks`. Đọc cột "Mã phiếu" trước khi ghi nên không bao giờ trùng dòng; Google lỗi thì giữ lại, thử lại theo alarm.
  - **Công tắc:** biến `YE_ID`. Trang 1.17.0 gặp Worker cũ thì không có gì hiện ra. Đang hiện cửa sổ này thì cửa sổ nhịp tập đợi lần vào sau.
  - **Tệp mới:** `cham.js` + `cham.css` (chỉ tải khi cần), `worker/src/ye.js`. `b0b.js` 1.2.0 thêm hai chất liệu `paper` và `matte`. QC: mục "Khách chấm điểm coach".
  Test: Worker 8 bộ đạt (`ye` 48) · `ui_ye` 73 · `ke_core` 3.794 · các bộ giao diện khác đều đạt, `b0b_check` 29/31 (hai ca trượt là nhiễu máy test đã biết, bản cũ cũng trượt y hệt).
  Trang `0204de3`, 8 tệp khớp SHA-256 trên booking.b0dy.studio. Worker etag `7a57b7d6e7`, version `9be0e1b4`, 7 biến, cron chạy mỗi phút; `lt_ping {ye, story}` đều `ok`, sổ chờ 0. Lùi: version `400eeef4`, hoặc chỉ tắt cửa sổ bằng cách bỏ biến `YE_ID`.
  22:21 chủ studio chốt hạn "tới thứ bảy tuần sau" → biến `YE_END` = 2027-01-09 (tính cả ngày đó), Worker version `d3dad533` lúc 22:22, mã chạy không đổi. Chủ studio cũng duyệt hai câu mới: "Bạn kéo mình tới số điểm bạn thấy đúng nhé." và "Chốt điểm".
- **Worker · MỖI SET CHỈ CÓ MỘT SỐ · LIVE 30/12/2026 16:39, trang vẫn 1.16.2** (chủ studio 30/12 16:35: "không cần thiết phải ghi ước tính, đừng làm phức tạp thêm vấn đề lên" · 16:36:
  "chỉ tồn tại 1 số duy nhất, đó là số mà bạn đã dùng logic để tính toán ra một cách hợp lý").
  Xoá mọi dấu của đợt sửa ở cột Ghi chú trên Customer database (174 ô, so lại từng ô: không đụng số nào khác). Bỏ luật "Ước tính" của `8db3b43` (mục ngay dưới), giữ phần ghép hai khách
  trùng tên. `src/story.js` nay chỉ khác bản `5f058f7` ở phần ghép đó.
  So trước và sau trên dữ liệu thật: 13 trong 344 mức tạ đổi, chỉ đổi số buổi, số rep của mức đầu hoặc thêm bài giữ mức; không mức tạ nào đổi số kg cao nhất, và mọi mức cao nhất đều là
  set coach đã ghi. Journey 70 / 70 khách khớp, 344 / 344 mức tạ có trên file, số tấn 64 / 64; app coach 958 bài, 2.662 dòng khớp; lượt lưu trữ 1/1 giả lập: không mức tạ nào đổi số kg.
  Test: 8 bộ của Worker đạt hết, `story` 58. Commit `3fb4f60`, etag `9f13d56090`, version `400eeef4`; lùi về `72882067`. Sau deploy: `lt_ping` 3/3, logbook và SESSION LOG 100%, `lt_boot` đạt.
- **Worker · SỐ ƯỚC TÍNH KHÔNG THÀNH THÀNH TÍCH · HAI KHÁCH TRÙNG TÊN · LIVE khoảng 16:20 ngày 30/12/2026, trang vẫn 1.16.2** (chủ studio 30/12 15:46: "Tôi giao toàn quyền cho bạn update dữ liệu,
  miễn là nó khớp với logic tập luyện và thăng tiến hợp lý tới mức tạ x reps cao nhất họ đang đạt" · 15:47: "make sure cho tôi tất cả mọi thứ đều được QC ở mức độ cao nhất").
  Dữ liệu trên Customer database được sửa thẳng: 236 dòng, trong đó 100 dòng là số ước tính, cột Ghi chú mở đầu bằng "Ước tính 30/12". Số gốc và lý do từng dòng giữ ở kho file riêng của dự án.
  1. `8db3b43`: dòng "Ước tính" vẫn tính vào số tấn, nhưng không làm mức đầu hay mức cao nhất. Dòng `Tổng hợp bài` cùng ngày, cùng bài với một dòng ước tính cũng vậy.
  2. `af92c22`: `Tổng hợp bài` chỉ có tên và coach. Hai khách trùng tên trước đây bị bỏ hết phần đã lưu trữ; nay ghép theo tên + coach. Tìm ra nhờ chạy thử lượt lưu trữ tự động ngày 1/1
  bằng `Archive.gs` thật: không sửa thì hai khách đó mất số tháng 11 khỏi hành trình (một người từ 62 tấn còn 15 tấn).
  Kiểm trên bản xuất cuối cùng của file: 70 / 70 khách khớp qua máy chủ giả; 342 / 342 mức tạ có đúng một set đo thật trên file, không mức nào lấy từ số ước tính; 64 / 64 khách khớp số tấn;
  mở `ke.html` thật cho cả 70 khách, đi hết 1.018 màn: 52 / 52 màn mức tạ đúng số, không màn trống, không lỗi trang. Sau lượt lưu trữ 1/1 giả lập: số tấn 70 / 70 không đổi, không mức tạ nào đổi số kg.
  App coach (mã thật, dữ liệu thật, chạy ở máy test): 957 bài và 2.658 dòng "Hiệu suất tập" khớp file. 235 số gốc đã sửa: không số nào còn ở file hay hai app.
  Test: 8 bộ của Worker đạt hết, `story` 63 (thêm 7). etag `aa83beb0da`, version `72882067`; lùi về `2e5670d7`. Sau deploy: `lt_ping` 3/3, logbook và SESSION LOG 100%, nhật ký Worker không lỗi.
- **1.16.2 · MỨC TẠ ĐI KÈM SỐ REP · BÀI BODYWEIGHT · LIVE 30/12/2026 15:35** (chủ studio 30/12 14:55: "2 thứ này không thể tách rời nhau … 100kg x 3" ·
  "mức tạ = 0 chính là mức bodyweight, và cứ thêm tạ vào thì mới tăng mức tạ lên").
  Mức cao nhất = set Đạt nặng nhất, bằng tạ thì lấy số rep nhiều nhất (cùng luật "Hiệu suất tập" của app coach). Trường mới của mỗi mức tạ: `fr` · `tr` (rep của mức đầu ·
  mức cao nhất), `bw`. Hiện ở màn mức tạ ("100 kg × 3"), nhãn ("80 kg × 5 → 100 kg × 3"), bảng màu, chỉ số trên thẻ chia sẻ, bản in. Thiếu số rep thì hiện như cũ.
  Bài bodyweight (dip, hít xà, chống đẩy…): KG là tạ treo thêm. Set ghi từ 40 kg trở lên là coach gõ cả cân nặng của khách → bỏ khỏi mức tạ và số tấn
  (`BW_WRONG` ở `worker/src/story.js`; tạ thêm cao nhất đúng nghĩa đang có là 35 kg). Bài bodyweight không làm bài chính: hình thanh tạ và "gấp đôi hồi mới tập" tính
  trên tạ thêm sẽ sai.
  Trên dữ liệu thật: 65 / 857 set bodyweight ghi sai (63 của một coach, 29.09 → 16.11), số tấn của 12 khách từng bị cộng dư; 50 / 69 khách có màn mức tạ, tất cả đều
  có số rep; 2 khách mất màn mức tạ vì bài tiến bộ duy nhất là dip.
  Cùng ngày, chủ studio cho phép sửa số liệu: 37 set và 3 dòng tổng hợp bodyweight ghi nhầm đã sửa thẳng trên file (số gốc giữ ở kho file riêng của dự án), hai mức
  chống đẩy "0 → 20" không có thật biến mất khỏi hành trình. Các chỗ chỉ nghi ngờ thì chưa sửa, chờ coach xác nhận.
  Kiểm: toàn bộ test Worker, `ke_core` và 38 bộ giao diện đạt (`ui_win` trượt một phép đo thời gian ở lần đầu, chạy riêng lại 135/135); dữ liệu thật qua máy chủ giả
  69/69 khớp. Commit `5f058f7`, etag Worker `6561efa472`, version `2e5670d7`; lùi về `3292173e` (1.16.1). Sau deploy: 8 tệp trang khớp băm, `lt_ping` 3/3, không lỗi.
- **1.16.1 · HÀNH TRÌNH CHO MỌI KHÁCH ĐỦ DỮ LIỆU · LIVE 29/12/2026 14:59** (chủ studio 29/12 14:29: "mở cho mọi khách đủ dữ liệu", thay quyết định 17/11 "chỉ ở tuần
  cuối của gói").
  Máy chủ: `lt_story` không còn xét tuần cuối, bỏ hàm `lastWeek`. Đủ dữ liệu hay chưa vẫn do trang xét (`KE.derive`: ≥ 12 buổi, ≥ 4 tuần), chưa đủ thì
  không có nút. Trên dữ liệu 28/12: 43 trong 54 khách đang tập sẽ thấy nút, 26 trong 27 khách đã hết gói xem được.
  Trang: câu gợi ý dưới nút đợi khách đóng cửa sổ nhịp tập rồi mới hiện. Trước đây hai thứ hiếm khi gặp nhau, nay khách tập chậm cũng có nút.
  Câu chữ hành trình không đổi: rà lại thì không câu nào viết riêng cho người sắp hết gói.
  Trang: commit `afa95de`, 6/6 tệp đúng SHA-256. Worker cùng commit, etag `9642053dca`, 6 binding giữ nguyên; bản lùi là `9a1850a5` (1.16.0).
  Kiểm sau deploy: `lt_ping {story:true}` khớp 100% cả SESSION LOG lẫn logbook, lượt đầu 3,0 giây, lượt sau 0,1 giây.
  Test: story 47, parity 524, concurrency 37, robust 86, http 13, live 25, pace_win 58, realdata 18, ke_core 3789, gas_lt 472, 38 bộ trên trình duyệt đạt hết.
  Nhật ký 20 giờ trước đó có 2 lỗi "Network connection lost" ở lịch chạy mỗi phút (00:52 và 01:02 giờ Việt Nam 29/12), tự khỏi ở phút sau, không dính hành trình.
- **1.16.0 · BẬT "ĐỂ B0DY KỂ VỀ BẠN" · LIVE 28/12 21:17** (28/12 13:00: "viết lại khung theo hướng này … chỉ thay đổi ở cấu trúc … thẩm mỹ và
  trải nghiệm phải được giữ"; 28/12 15:28: "không cần phải tạo thêm nơi để lưu dữ liệu mà có thể pull trực tiếp data từ các file sẵn có" · "animation cho
  nút … tỏa ra sóng hoặc phát sáng kiểu pulsing … chỉ xuất hiện khi người dùng chưa bấm vào xem journey bao giờ").
  Khung: 5 màn chính (giờ, ngày, nhịp tuần, số tạ, mức tạ tiến bộ); số đo, mục tiêu, lời coach là phần thêm, có dữ liệu mới hiện. Design và animation giữ
  nguyên: 22 màn của bộ số mẫu trùng từng điểm ảnh với bản cũ.
  Dữ liệu: `worker/src/story.js` + `storyFromSheets` đọc thẳng SESSION LOG, Customer database (biến mới `CUST_ID`), sổ đặt lịch. Service account của Worker
  vốn đã có quyền ở cả ba file nên không phải chia sẻ gì thêm. Chạy cả phòng trên bản tải về ngày 28/12 qua đúng đường máy chủ: mọi câu chuyện giống
  bản dựng rời. Lượt đọc đầu 1,95 MB, tính dưới 50 ms CPU, sau đó 10 phút mới đọc lại.
  Nút: hai vòng sóng Cam + quầng sáng + dải Cam đập theo nhịp tim, chu kỳ 3,2 giây, chỉ transform / opacity. Mở hành trình lần đầu thì tắt hẳn, máy chủ nhớ
  theo người (`lt_story_seen`) nên đổi máy vẫn tắt. Sang hợp đồng mới chỉ có chấm Cam. Tạm dừng khi có cửa sổ che trang, khi rê chuột, khi giảm chuyển động.
  Khách đã hết gói (từ nhánh 1.10.x): tìm tên + 4 số cuối thì vào thẳng hành trình. Phần này cần cả Worker lẫn Apps Script lên cùng đợt.
  Gộp `main` 1.15.1 vào nhánh: khách QC hết gói đổi số thành B816DY, B817DY; `WORLD_V` 13.
  Test 28/12 (đủ bộ, một lần): ke_core 3789 · gas_lt 472 · parity 524 · concurrency 37 · robust 86 · http 13 · live 25 · story 50 · pace_win 58 · realdata 18 ·
  ui_ke 173 · ui_states 121 · ui_qc 84 · ui_win 135 · ui_pace 140 · ui_peak 75 · ui_notice 110 · ui_live 28 · ui_duo 48 · ui_png 95 · ui_tk3d 81 · ui_smoke 24 ·
  ui_sw 8 · rv_* 23 bộ PASS. `b0b_check` 29/31, hai ca nhiễu đã biết.
  Deploy (chủ studio chọn "Bật luôn hôm nay" 28/12 21:14): `main` `9b15cf9`, Pages success 21:15:41, 12 tệp SHA-256 khớp. Worker 21:17, etag `ad88587a27`, thêm
  biến `CUST_ID`; bản trước là version `e9facd6f`. `lt_ping {story: true}` trên bản thật: đọc được cả ba file, SESSION LOG 100 %, logbook 100 %, lượt đầu
  2,4 giây, lượt sau dưới 0,2 giây. Nhật ký Worker 25 phút quanh lúc deploy không có lỗi. Apps Script chưa đổi (V48).
- **1.15.1 · CỬA SỔ NHỊP TẬP TÁCH KHỎI NỀN · LIVE 27/12 13:20** (chủ studio 27/12 12:50: "tương phản với nền đang hơi yếu nên khi cửa sổ bật lên, mặc dù
  nền đã được blur, nhưng trông nó vẫn đang khá lẫn vào nhau … khiến cho cửa sổ thực sự nổi lên tách ra khỏi nền").
  Chỉ trang, máy chủ không đổi. Màn che sau cửa sổ (`.scrim.toi`, bật trong `scrimOn` khi `WIN.on`) đổi từ giấy 60 % sang mực 55 %, mờ 6 px lên 14 px, bóng
  đổ đậm hơn. Mực 55 % cho nền xám giữa #767676: cửa sổ giấy và cửa sổ mực đều tách khỏi nền chừng 4,3 lần (45 % thì cửa sổ giấy yếu, 68 % thì cửa sổ mực
  chìm). Ngăn kéo và cửa sổ khác giữ màn che sáng. Điện thoại không đổi vì cửa sổ phủ kín màn.
  Test: `ui_win` thêm 2 ca (đo tương phản trên ảnh chụp bốn cạnh cửa sổ · ngăn kéo mở sau đó không dính nền tối). Kết quả: ui_win 135 và mọi bộ
  giao diện khác như 1.15.0 (ui_* 13 bộ, rv_* 23 bộ PASS); máy chủ không đổi tệp nào nên lấy kết quả của 1.15.0.
  Deploy: commit `bbd1e59` thẳng lên `main`, Pages success 13:20:17, 8 tệp SHA-256 khớp raw. Kiểm trang thật ở `?qc`: `__lt.ver` 1.15.1, bộ đệm SW `lt-1.15.1` khớp
  commit, cửa sổ tự mở trên nền `rgba(10,10,10,.55)` mờ 14 px.
  Trang đang mở sẵn từ trước khi deploy chạy bản cũ tới khi tải lại (chủ studio gặp lúc 12:46 với 1.15.0): nhật ký Worker có `lt_verify` mà không có
  `lt_pace` đi kèm là bản cũ.
- **1.15.0 · CỬA SỔ NHỊP TẬP · LIVE 27/12 12:37** (chủ studio 25/12: "ngay khi khách tập chậm đăng nhập vào app booking, ngay lập tức sẽ có 1 UI cửa
  sổ hiện lên để warning về tình hình tập chậm và dư buổi … được mở mỗi lần khách truy cập … nếu tệ hơn thì cửa sổ sẽ cần có sự warning mạnh mẽ hơn
  nữa … nếu khách có cải thiện thì sẽ có sự khích lệ"; 27/12 11:00 duyệt bản mẫu + câu chữ: "vẫn nên dùng từ buổi dư … còn lại tất cả mọi thứ đã ổn
  thỏa … code và đẩy lên bản live asap").
  Trang: `#nw` + khối "CỬA SỔ NHỊP TẬP" trong `app.js`, `.nw*` trong `app.css`. Khung = số buổi còn lại, phần Mực = buổi dư nếu giữ nhịp 28 ngày
  qua, B0B đứng trên mặt mực. Bốn mức: Hơi chậm (dư dưới 25 % số buổi còn lại) · Chậm (25 – 60 %) · Quá chậm (trên 60 %) · Không kịp nữa (tập 4
  buổi mỗi tuần vẫn dư ≥ 2). Năm tình huống: lần đầu · dư thêm · y như lần trước · bớt dư · hết dư (báo một lần). Hàng "mỗi tuần cần tập" chọn sẵn số
  buổi ít nhất để dư bằng 0, chạm số khác thì mực chạy theo. Nút chính: Đặt lịch / Thêm N buổi / Xem lịch tuần này. Mở khi đăng nhập, khi mở lại
  trang, khi quay lại tab sau 30 phút; mở lại trong ngày thì đứng yên ở kết quả. Không mở khi: đã đặt đủ buổi cần của tuần (trừ tin vui), đang chọn dở
  ô lịch, có lệnh chờ gửi, máy chủ trả lời muộn hơn 6 giây, mất mạng. Đóng thì thu về thẻ nhịp gói.
  Máy chủ (chỉ Worker): `lt_pace` · `lt_pace_seen`, mốc lần xem trước nằm trong storage của DO (`p:`), không ghi Google Sheets. Apps Script dự phòng
  không đổi (V48), chạy đường đó thì không có cửa sổ.
  Đổi kèm để hai nơi nói cùng một số: "cần" của thẻ nhịp gói, lời hỏi khi bấm Đặt và dòng "Thêm N buổi để đúng nhịp" nay là số buổi ít nhất để KHÔNG dư
  buổi nào (`paceNeed`), trước là để dư dưới 2.
  Đo trên dữ liệu thật (chỉ đếm, 25/12): 19 khách sẽ thấy cửa sổ, chia theo bốn mức 6 · 5 · 3 · 5. Đổi cách tính "cần" chỉ đụng 1 khách (bậc 2, 6 → 7,
  chỉ là thang biểu đồ).
  Bẫy đã gặp: lớp CSS ngắn `.pw` trùng dòng giờ của thẻ mời tập cùng 1:2 (giờ biến mất khỏi thẻ), nên đổi hết sang `nw…`; `ui_win` nay so tên lớp
  của cửa sổ với toàn bộ `app.css`. Số "Còn N buổi" phải lấy từ `me.left`, không lấy số tính từ đầu tuần.
  Khung test: từ 17/12 (60 ngày sau kịch bản 18/10) mã nhớ máy trong test bị coi là hết hạn, nên `ui_states` E11, `rv_exports`, `ui_ke` trượt cả trên mã
  1.14.0. `ui_harness.js` · `syncClock` giữ đồng hồ trang bằng đồng hồ máy chủ giả; `attach`, `rv_common.open2` và `ui_ke` dùng chung.
  Test: `pace_win` 58 (mới) · `gas_lt` 467 · parity 520 · concurrency 37 · robust 86 · http 13 · live 25 · story 37 · realdata 17 · `ke_core` 3115 ·
  `ui_win` 133 (mới, A – E) · ui_pace 140 · ui_states 121 · ui_qc 84 · ui_duo 48 · ui_live 28 · ui_notice 110 · ui_smoke 24 · ui_sw 8 · ui_peak 75 ·
  ui_ke 126 · ui_tk3d 81 · ui_png 95 · rv_* PASS (b0b.js không đổi → không chạy `b0b_check`).
  Deploy (Worker trước, trang sau): commit `1fc18b9` đẩy nhánh `claude/v1-15-0`, 25 tệp SHA-256 khớp raw → Worker qua Claude in Chrome
  (`tools/worker_deploy_snippet.mjs 1fc18b9`, 7 module SHA khớp) `OK etag=41e87c210f`, 5 binding, cron `* * * * *` → `lt_ping` pending 0, `lastError`
  rỗng · `lt_pace` · `lt_pace_seen` không mã → `het_phien` · `lt_boot` 7 ngày · `lt_find` 'zqxj' → `[]` · máy đang đăng nhập sẵn: `lt_pace` đọc dữ liệu
  thật, trả "không mở" (khách tập đúng nhịp) → `main` fast-forward 12:36:58, Pages success 12:37:43. Kiểm trang thật: 7 tệp trong bộ đệm SW
  `lt-1.15.0` SHA-256 khớp commit, `__lt.ver` 1.15.0, không lỗi console của trang. `?qc` trên tên miền thật, bằng phiên QC lưu sẵn trên máy: cửa sổ tự
  mở, chạm thử, nút chính, đóng, tải lại trong ngày thì đứng yên, Escape đều đúng.
  Trong 10 phút đầu sau deploy, trình duyệt có thể giữ `index.html` cũ mà nhận `app.js` mới (GitHub Pages cho nhớ 10 phút): không có `#nw` nên không có cửa
  sổ, mọi thứ khác chạy đúng.
- **1.14.0 · MỞ KHUNG 13:00, BỎ GIỜ NGHỈ TRƯA — LIVE 07/12 ~00:58** (chủ studio 07/12 00:04: "ý tôi là khung 13:00 - 14:00 / nói chung
  là tất cả các khung giờ đều có thể đặt được nếu coach tick chọn, không còn giờ nghỉ trưa nữa" + lời 06/12 22:26 "để mặc định các coach
  còn lại đều nghỉ … chỉ riêng Quyết tick nhận khách"). Máy chủ (`core.js` · `LichTuan.gs`, parity): `LT.SLOTS` 06 … 20 liền nhau = **15
  khung** (thêm 13) · `OFF_HOURS` (gói Ban ngày) 06 … 16 có 13 · `DUO_HOURS` = `SLOTS`. Khung nào nhận khách hoàn toàn theo ô tick
  `Lịch coach` (khối thiếu hàng 13:00 = coach nghỉ 13:00; coach không có khối = T2–T7 mọi khung, CN nghỉ). Trang: `SLOTS` có 13, bỏ
  `LUNCH` / `.lunch` / khe chiều (lưới 15 hàng đều, `--rh` chia 15), vạch "bây giờ" không còn đoạn nghỉ trưa, phiếu không còn khe 14:00,
  chữ dự phòng Ban ngày có 13:00. QC: Mai không tick 13:00 (như tab thật), `WORLD_V` 12. `tools/lich_coach.py` · `bang_lich_tap.py` ·
  `sim_week.mjs` theo 15 khung.
  Sheets (chủ studio đồng ý "Đồng ý cả hai"): **`Lịch coach`** — lần sửa 12:00 lúc 22:35 (hiểu nhầm) trả về như trước (Quyết bỏ tick 12:00,
  Khải tick lại T7 · CN 12:00, đọc ngược khớp) · chèn hàng 13:00 vào cả 5 khối: Quyết tick T2–CN (7 ô true), Mai · Khải · Lâm · Ngọc bỏ
  tick (28 ô false), bỏ vạch nghỉ trưa; tab 97 hàng. Chủ studio muốn Quyết nghỉ CN 13:00 thì tự bỏ tick ô đó. **`Bảng lịch tập`** dựng lại
  bằng script: một khối lưới 15 khung (không còn dải "NGHỈ TRƯA"), **186 hàng × 42 cột · 8 quy tắc · 30 ô gộp**, Theo coach 10 ô con /
  ngày (tab thật đã là 10, script trước ghi 8 — nay script theo tab), quy tắc "Theo coach" ngày đã qua `ROW()-103`, bảng cờ `$AD$8:$AP$96`,
  H2 giữ 07.12. Đối chiếu tuần 50 với sổ (xuất xlsx, script chỉ đếm): 104 buổi · 105 khung × 7 ngày đúng chữ + cờ (10 ô lẻ đỏ), 35 coach ×
  ngày Theo coach đúng chữ + cờ, 0 ô lỗi; khác duy nhất là thứ tự hai tên trong ô cặp 1:2 (cách Sheets xếp chữ có dấu, 5 + 5 ô) · J2:P2
  104 · 36 · 0 · 16, nhãn giờ 06:00 … 20:00 có 13:00. **BA `⚙️ 2`!C29** "Số khung tối đa / ngày" 14 → **15** (C30 = 75).
  Test: `gas_lt` 467 (`coach_cases` 28 mới: 13:00 theo Lịch coach — Quyết tick → đặt T2 / CN 13:00, cùng coach cùng khung → `het_cho`,
  khối thiếu hàng 13 / bỏ tick → `coach_nghi`, coach không khối → T2–T7 mở, 1:2 ban ngày 13:00 vào nhóm) · parity 520 (1228 lượt giống hệt)
  · concurrency 37 · robust 86 · http 13 · live 25 · story 37 · realdata 17 · `ke_core` 3115 · ui_peak 75 (15 hàng đều, Mai thấy T2 13:00
  "Coach nghỉ") · ui_states 121 · ui_qc 84 · ui_duo 48 · ui_live 28 · ui_notice 110 · ui_smoke 24 · ui_sw 8 · ui_ke 126 · ui_pace 140 ·
  ui_tk3d 81 · ui_png 95 · rv_* PASS (b0b.js không đổi → không chạy `b0b_check`).
  Deploy (Worker → trang → Apps Script → Lịch coach; tới khi Lịch coach có hàng 13:00 thì 13:00 là "nghỉ" với mọi coach — an toàn): commit
  `c849bd9` (22 tệp SHA-256 khớp raw) → Worker qua Claude in Chrome (`tools/worker_deploy_snippet.mjs c849bd9`) `OK etag=4807d43b9f` →
  `main` · Pages success 00:55:32 · Apps Script **V48** 00:58 (ID giữ; LichTuan.gs SHA `92d32232…`; mô tả đã gõ + đọc lại trước Deploy —
  chuỗi chính xác không chép vào đây). Kiểm sau cùng (trang thật, máy đăng nhập sẵn — khách của Mai): `slots` 15 khung có 13, lưới có hàng
  13:00, không `.lunch`, `coachAt` 13:00 = 'off' cả 7 ngày (Mai không tick) — đúng; sổ tuần 50 có lượt ghi 00:55 sau Worker mới.

- **1.13.0 · TỐI ĐA VỀ LẠI 4 BUỔI / TUẦN — LIVE 06/12 ~21:02** (chủ studio 06/12 20:27: "giảm số lượng buổi có thể đặt xuống thành 4
  buổi như ban đầu, áp dụng cho toàn bộ"). Chỉ đổi số tối đa; mốc 12 giờ của 1.12.0 (đặt, đổi, "Ghép", lời mời) GIỮ NGUYÊN. Máy chủ
  (`core.js` · `LichTuan.gs`, parity): `LT.MAX` 5 → **4** (mọi gói, cả 1:2, ban ngày; vẫn tự hạ theo số buổi còn / số ngày mở). Phiếu đã có
  5 buổi (nếu có) vẫn giữ: `limits.add` = 0, thêm → `qua_so_buoi`, đổi lịch vẫn được (test `coach_cases` 26d). Trang: `WMAX` 4, luật
  "Mỗi tuần đặt 2–4 buổi", nút "Chọn 2–4 buổi", nhịp gói theo `LT.MAX` (thang biểu đồ 0 … 4, dải mini bậc 2 = 4 ô + ô vượt, câu bậc 2 "Bạn
  cần đặt đủ 4 buổi để bớt buổi dư" — câu đã duyệt, chỉ số đổi). QC: Đàm Thục Nghi còn 19 buổi (bậc 2: cần 5, tập 4 buổi / tuần vẫn dư 3),
  `WORLD_V` 11. Dữ liệu thật (sổ tuần 50 đang mở, chỉ đếm, đếm lại sau deploy): 91 buổi · 31 hội viên, phân bố {1: 1 · 2: 6 · 3: 18 · 4: 6}
  → chưa ai đặt 5 buổi.
  Test: `gas_lt` 449 · parity 502 (1184 lượt giống hệt) · concurrency 37 · robust 86 · http 13 · live 25 · story 37 · realdata 17 · `ke_core`
  3115 · ui_pace 140 (hằng số trang = máy chủ, MAX 4) · ui_states 121 · ui_qc 84 · ui_duo 48 · ui_live 28 · ui_notice 110 · ui_smoke 24 ·
  ui_sw 8 · ui_peak 71 · ui_ke 126 · ui_tk3d 81 · ui_png 95 (phiếu 4 buổi = tối đa, "12H") · rv_* PASS (b0b.js không đổi → không chạy
  `b0b_check`).
  Deploy (Worker trước, trang sau): commit `2040212` đẩy nhánh `claude/v1-13-0` (16 tệp SHA-256 khớp raw) → Worker qua Claude in Chrome
  (tab dash, `tools/worker_deploy_snippet.mjs 2040212`, 7 module SHA khớp) `OK etag=eefc36f5d4`, 5 binding, cron `* * * * *` → `lt_ping`
  pending 0, `lastError` rỗng · `lt_boot` tuần 50 7 ngày · `lt_find` 'zqxj' → `[]` (kèm `dev`) → `main` fast-forward 20:58 · Pages success
  20:59:03 · trang thật index · app.js · app.css · sw.js · ke.html · qc.js khớp commit, 5 thẻ `?v=1.13.0` (index) + 4 (ke.html), `__lt.ver`
  1.13.0, bộ đệm SW chỉ `lt-1.13.0`, máy đang đăng nhập sẵn hiện "Chọn 2–4 buổi" (Worker mới), không lỗi console của trang · Apps Script
  **V47** 21:02 "Lich tap tuan (booking.b0dy.studio) - toi da ve lai 4 buoi + giu moc 12h, 06/12" (ID giữ; LichTuan.gs SHA `31489be7…` cả
  sau khi tải lại, Code.gs / Discord.gs không đổi; ô mô tả: ctrl+a không chọn được chuỗi cũ → dùng End, shift+Home, Backspace rồi đọc lại
  giá trị) → `/exec` `lt_boot` tuần 50 · `lt_find` 'zqxj' → `[]`.

- ~~**`Lịch coach` · khung 12:00**~~ (ĐÃ TRẢ VỀ 07/12 — chủ studio nhầm, ý là 13:00; xem 1.14.0) **(06/12 ~22:35, chủ studio 22:26: "mở khung 12:00 … để mặc định các coach còn lại đều nghỉ vào khung 12:00,
  chỉ riêng Quyết tick nhận khách khung đó")**: chỉ sửa sheet, không đổi mã. 12:00 đã là khung thường từ 1.7.0 (31/10), nhận khách theo ô
  tick; trước khi sửa mọi coach bỏ tick 12:00 (trừ Khải T7 · CN) nên trên trang trông như giờ nghỉ. Nay: Quyết 12:00 tick T2–CN (C16:I16,
  giống hàng 11:00 của Quyết), Khải bỏ tick T7 · CN (C48:I48), Mai · Lâm · Ngọc giữ bỏ tick. Đọc ngược `userEnteredValue`: 7 ô boolValue true
  + 28 ô false, ô tick (BOOLEAN) còn nguyên. Sổ tuần 49 · 50 (chỉ đếm): 0 buổi lúc 12:00 → không buổi nào bị ảnh hưởng. Lúc đó nghỉ trưa
  cố định trong mã còn là 13:00–14:00 — 1.14.0 bỏ.

- **Câu chữ đã duyệt hết (05/12 21:50)**: chủ studio soát doc claude.ai "B0DY Booking · Câu chữ chờ duyệt (05.12)" (artifact
  `FF9MqMBuFhtGeSNMZ7T9Pm`, 80 câu chép đúng từ code 1.12.0): "tôi thấy ổn rồi, không có vấn đề gì" → mọi câu trong doc coi như đã duyệt:
  nhịp gói bậc 2 + phần chung (nhãn biểu đồ, chú giải, đọc to, "Để đúng nhịp", "Thêm N buổi để đúng nhịp", "Vẫn thêm"), câu đổi 05/12 (5
  buổi · 12 giờ, câu tạm chuyển giao), câu viết sau đợt soát UX writing 23/10 (gói Ban ngày, 1:2 mọi khung, đổi giờ trong ngày), câu hành
  trình "Để B0DY kể về bạn" ngoài artifact. Mốc so: chữ của `app.js` tại `3ec8ef4` (1.6.2). Duyệt chữ hành trình KHÔNG phải bật live
  (`KE_LIVE` vẫn chờ chủ studio chốt lúc kể). Các ghi chú "chờ soát" trong mục cũ dưới đây đã hết hiệu lực.

- **1.12.0 · TỐI ĐA 5 BUỔI / TUẦN + ĐỔI LỊCH CHỈ CẦN TRƯỚC 12 GIỜ — LIVE 05/12 ~17:07** (tối đa 5 đã về lại 4 ở 1.13.0; mốc
  12 giờ còn hiệu lực) (chủ studio 05/12 15:53: "Nâng giới hạn số buổi có
  thể đặt từ 4 lên thành 5 buổi, áp dụng cho toàn bộ" · "Giảm thời gian có thể sửa lịch từ trước 24h xuống còn trước 12h, vậy là giờ các
  mốc thời gian của đặt lịch và sửa lịch đều chỉ cần trước 12h" · "Audit kỹ toàn site"). Máy chủ (`core.js` · `LichTuan.gs`, parity):
  `LT.MAX` 4 → **5** (mọi gói, cả 1:2, ban ngày; vẫn tự hạ theo số buổi còn / số ngày mở) · bỏ `LT.CHG_LEAD` — buổi đang có lẫn khung mới
  đều `LT.LEAD` 12 giờ (kể cả dời vào nhóm 1:2 "Ghép", nhận lời mời) · mã lỗi `buoi_duoi_24h` → **`buoi_duoi_12h`** · nhịp gói bậc 2 theo
  `LT.MAX`: `over4` → **`overMax`** (= dư khi tập 5 buổi / tuần, có khi cần > 5). Trang: `WMAX` 5, `LEAD` 12 giờ (ô "Dưới 12 giờ",
  `changeable`, lời mời), luật "Mỗi tuần đặt 2–5 buổi" · "Đổi lịch tối đa 2 lần mỗi tuần: buổi muốn đổi và buổi mới đều phải cách hiện tại
  ít nhất 12 giờ." · phiếu (DOM + PNG dự phòng) **"Báo trước khi đổi 12H"** (rà soát bắt được: phiếu còn ghi cứng "24H") · ICS · dòng mobile
  "Không huỷ · đổi tối đa 2 lần, trước 12 giờ" · nhịp gói: thang biểu đồ 0 … 5, dải mini bậc 2 = 5 ô + ô vượt, câu bậc 2 "Bạn cần đặt đủ 5
  buổi để bớt buổi dư" (chủ studio duyệt 05/12 21:50) · vẫn hiểu `buoi_duoi_24h` của máy chủ cũ lúc chuyển giao ("Buổi này đã quá gần
  giờ tập để đổi."). QC: Đàm Thục Nghi còn 23 buổi (vẫn bậc 2: cần 6, tập 5 buổi / tuần vẫn dư 3), `WORLD_V` 10.
  Dữ liệu thật (BA 05/12, chỉ đếm, tuần 50): 51 hội viên còn hiệu lực, 48 còn ≥ 5 buổi; nhịp gói 15 người = 14 bậc 1 + 1 bậc 2 (cần 3: 10 ·
  4: 3 · 5: 1 · 6: 1) — 1 khách từ bậc 2 sang bậc 1.
  Rà soát độc lập (agent riêng): không lỗi logic; đã thêm mã lỗi cũ lúc chuyển giao + test "Ghép" mốc 12 giờ + sửa chú thích cũ
  (`tools/sim_week.mjs`, chữ test QC Bảo Ngân). Còn để ngỏ (chủ studio chọn chữ nếu muốn): tuần chỉ mở được ít ngày hơn "cần" (coach nhận
  ít ngày) → thẻ vẫn ghi "cần N" dù tuần đó tối đa < N (lời hỏi không ép — `maxPicks` chặn); trang 1.11.0 còn trong bộ đệm gặp Worker mới
  vài phút: khách bậc 2 thấy như bậc 1 (thiếu `over4`), không lỗi.
  Test: `gas_lt` 444 (mục 26 tối đa 5 buổi mọi gói · 27 "Ghép" mốc 12 giờ · 19 đổi lịch 12 giờ · 25q bậc 2 cần 6) · parity 497 (1170 lượt
  giống hệt) · concurrency 37 · robust 86 · http 13 · live 25 · story 37 · realdata 17 · ui_pace 140 (hằng số trang = máy chủ) · ui_states
  121 (E12: T3 06:59 buổi còn 12 giờ 01 đổi được, 07:01 khoá "Dưới 12 giờ") · ui_qc 84 · ui_duo 48 · ui_live 28 · ui_notice 110 · ui_smoke
  24 · ui_sw 8 · ui_peak 71 · ui_ke 126 · ui_tk3d 88 · ui_png 111 (phiếu 5 buổi desktop + mobile, "12H") · rv_* PASS · `b0b_check` 29/31
  (Idle fps + cảnh báo GL ReadPixels của máy test, b0b.js không đổi). Kiểm bằng mắt: phiếu 5 buổi (HTML · PNG · 3D), cột trái 5 thẻ ở
  1440 × 900 · 1366 × 768 · 1280 × 720 · 1024 × 768 · 960 × 700 (cỡ thấp: cột chính cuộn như lưới), mobile 320 / 393, Gói & luật.
  Deploy (Worker trước, trang sau): commit `4a19562` đẩy nhánh `claude/v1-12-0` trước (20 tệp SHA-256 khớp raw) → Worker qua Claude in
  Chrome (tab dash, `tools/worker_deploy_snippet.mjs 4a19562`, 7 module SHA khớp) `OK etag=d6d48f1781`, 5 binding, cron `* * * * *` → `main`
  fast-forward 17:03:51 · Pages success 17:04:27 · `lt_ping` pending 0, `lastError` rỗng · `lt_boot` tuần 49 7 ngày · `lt_find` 'zqxj' → `[]`
  (kèm `dev`) · trang thật index · app.js · app.css · sw.js · ke.html · qc.js khớp commit, 5 thẻ `?v=1.12.0` (index) + 4 (ke.html), `__lt.ver`
  1.12.0, bộ đệm SW chỉ `lt-1.12.0`, phiếu đang mở trên Chrome chủ studio ghi "12H", không lỗi console của trang · Apps Script **V46** 17:07
  "Lich tap tuan (booking.b0dy.studio) - toi da 5 buoi + doi lich 12h, 05/12" (ID giữ; LichTuan.gs SHA `6a5de2d6…` cả sau khi tải lại, Code.gs
  / Discord.gs không đổi) → `/exec` `lt_boot` tuần 49 · `lt_find` 'zqxj' → `[]`.

- **1.11.0 · NHỊP GÓI LIVE 05/12 ~15:48** (chủ studio 05/12 09:49: "tiến hành cập nhật lên bản live và QC toàn diện, đảm bảo tính năng
  hoạt động chính xác không có bất kỳ bug nào xảy ra"; 15:42 "tiến hành thực hiện nốt những thứ chưa làm xong"). `PACE_LIVE = true` + Worker
  `14ce371` gửi `pace` → khách thật thấy thẻ / lời hỏi nhịp gói. Thứ tự lần này: trang trước (11:01, an toàn — Worker cũ không gửi `pace`), rồi
  Worker, rồi Apps Script. Câu chữ bậc 2 (em viết): chủ studio duyệt 05/12 21:50.
  QC 05/12 tìm ra + sửa: (a) **"cần" = số buổi mỗi tuần ÍT NHẤT để dư dưới 2** (cùng ngưỡng thẻ; `paceOf` / `ltPaceOf_`, parity), không dưới
  `LT.MIN` 2; bậc 2 khi cần > 4 (over4 = dư(4) ≥ 2). Trước: làm tròn lên (left × 7 ÷ ngày) → ca biên (10 buổi / 34 ngày: "cần 3" nhưng 2 buổi
  dư 0) chọn dưới "cần" mà KHÔNG có lời nhắc, trái luật 23:23. Dữ liệu thật (BA 05/12, chỉ đếm): 51 hội viên còn hiệu lực, tuần 50 có 15 thấy
  nhịp gói (13 bậc 1 · 2 bậc 2), cách cũ có 1 khách gặp đúng lỗi này; tên SESSION LOG ↔ MEMBERS khớp chính xác 51/51 (không lệch dấu / hoa).
  (b) Rà soát độc lập (agent riêng): lời hỏi cũ khi số buổi đổi (bỏ buổi ở cột trái / bảng làm mới gỡ ô → "Vẫn đặt 3 buổi" gửi 2) → lời hỏi
  mang `k`, tự bỏ khi `paceCount()` đổi (`paceqDrop`, trả lại thông báo nó che), `pcgo` hỏi lại nếu số đổi · nhịp hiện ra làm tròn XUỐNG
  (`paceFl`: 2,95 → 2,9, không ra đúng "cần") · hạn đúng CN cuối tuần đang đặt mà còn > đặt được: không có thông báo nào (máy chủ nhường,
  trang chỉ báo khi hạn < ngày cuối) → `expWeek` báo "Gói hết hạn" khi sẽ mất buổi · bậc 2 mini "w / 4 buổi" (cùng câu "đặt đủ 4 buổi") ·
  nbsp số + "buổi" (nút, dòng phiếu, "4 tuần qua") · thang số dài (cần 9+) nhãn mỗi 2 / 5 nấc · tiêu đề cửa sổ mobile `text-wrap:balance`.
  Không sửa (ghi lại): tiêu điểm sau "Chọn thêm" về nút Đặt (Enter hỏi lại — đúng luật) · khớp tên điểm danh vẫn theo chuỗi (dữ liệu thật 0 lệch).
  Test: `gas_lt` 423 (`coach_cases` 25 n · o · p mới: cần 2 thay 3 · cần 4 bậc 1 thay bậc 2 · cần không dưới 2; j cần 10 thay 11) · parity 476
  (1113 lượt giống hệt) · concurrency 37 · robust 86 · http 13 · live 25 · story 37 · realdata 17 (BA 05/12) · `ke_core` 3115 · ui_pace 136
  (mới: trang thật không `?qc` + Apps Script giả — thẻ, dưới ngưỡng không hỏi, hỏi lại mỗi lần, "Vẫn đặt"; lời hỏi cũ; hạn CN; nhịp 2,95) ·
  ui_states 119 (E07 / E09 cho khách có lịch sử đủ nhịp: có thẻ nhịp gói thì dòng gói mobile nhường chỗ) · ui_qc 84 · ui_duo 48 · ui_live 28 ·
  ui_notice 110 · ui_smoke 24 · ui_sw 8 · ui_peak 71 · ui_ke 126 · ui_tk3d 81 · ui_png 93 · rv_* PASS (`rv_a11y2` như E09) · `b0b_check` 30/31
  (cảnh báo GL ReadPixels của máy test, b0b.js không đổi). `ui_harness` xuất `mark()` (dòng SESSION LOG bịa).
  Deploy: trang `main` `14ce371` (13 tệp SHA-256 khớp raw tại commit) · Pages success 11:01:06 05/12 · Worker `14ce371` ~15:45 qua Claude in
  Chrome (tab dash, `tools/worker_deploy_snippet.mjs 14ce371` — 7 module SHA khớp): `OK etag=2577c6f51c`, 5 binding (DO `BOOK` · `ALLOW_ORIGINS`
  · `BA_ID` · `OUT_ID` · secret `SA_JSON`), cron `* * * * *` → `lt_ping` pending 0, `lastError` rỗng · `lt_boot` tuần 49 7 ngày · `lt_find`
  'zqxj' → `[]` (cả hai lượt kèm `dev` — thiếu `dev` máy chủ trả `thieu_may`) · Apps Script **V45** 15:47 "Lich tap tuan (booking.b0dy.studio)
  - nhip goi live, 05/12" (ID giữ `AKfycbxyoH2Ipok…qGYnqdA`; LichTuan.gs thay từ raw `14ce371`, SHA `c73b5f66…` cả sau khi tải lại, Code.gs /
  Discord.gs không đổi; ô mô tả của New version điền sẵn chuỗi cũ — chọn hết rồi gõ, đọc lại giá trị trước khi bấm Deploy) → `/exec`
  `lt_boot` tuần 49 · `lt_find` 'zqxj' → `[]` · trang thật (tab booking.b0dy.studio, fetch no-store) index · app.js · app.css · sw.js · ke.html
  · qc.js · ke.js · ke-core.js khớp commit, 5 thẻ `?v=1.11.0` (index) + 4 (ke.html), `__lt.ver` 1.11.0, bộ đệm SW chỉ `lt-1.11.0`, không lỗi
  console của trang.

- **1.10.2 · nhịp gói: CÂU CHỮ MỚI + CẢNH BÁO HIỆN LẠI MỖI LẦN BẤM ĐẶT, CHỈ Ở QC** (chủ studio 04/12 23:23: "Wording đang rất tối nghĩa" ·
  đóng cửa sổ cảnh báo rồi bấm "Đặt lịch" mà đặt luôn 2 buổi là không hợp lý → cảnh báo hiện lại mỗi lần bấm Đặt khi chưa đủ buổi). Bỏ
  "hỏi một lần mỗi tuần" (LS `lt_pcq`, trang tự xoá khoá cũ): chỉ "Vẫn đặt k buổi" (`pcgo` → `submitBook(true)`) mới gửi. Câu chữ (bậc 1,
  chủ studio đọc từng câu): thẻ khi thiếu "Bạn cần đặt tối thiểu 3 buổi để tập đúng hạn." · thân "Nếu chỉ tập 2 buổi mỗi tuần, đến 24.12 gói
  của bạn sẽ hết hạn với 7 buổi dư." (số = nhịp 28 ngày; nhịp 0 giữ "Còn L buổi đến dd.mm. N tuần qua chưa có buổi nào.") · đủ: "Tuần này 3
  buổi, đúng nhịp." (giữ) + "Còn 26 buổi đến 24.12, duy trì mỗi tuần tối thiểu 3 buổi để dùng hết gói." · lời hỏi: cùng tiêu đề + "Nếu chỉ
  tập k buổi …" (k = số buổi tuần này). Bậc 2 em viết cùng giọng (chờ soát): thẻ "Bạn cần đặt đủ 4 buổi để bớt buổi dư." · "Mỗi tuần đặt tối
  đa 4 buổi. Kể cả tập đủ 4 buổi mỗi tuần, đến 15.11 gói của bạn vẫn sẽ hết hạn với 3 buổi dư." · chọn đủ 4: "Tuần này 4 buổi, mức tối
  đa." · lời hỏi: "Nếu chỉ tập 3 buổi mỗi tuần, … 7 buổi dư. Tập đủ 4 buổi mỗi tuần thì còn dư 3 buổi." Thẻ mini mobile nay 2 dòng tiêu
  đề (83 px ở 393 và 320). Ngăn kéo desktop: tiêu đề `text-wrap:balance`. Máy chủ không đổi (Worker `1ce87d6`, Apps Script V44).
  Test: ui_pace 98 (thêm: đóng rồi bấm Đặt → hỏi lại · lần thứ ba vẫn hỏi · bỏ chọn về 2 rồi bấm Đặt → hỏi · "Vẫn đặt 2 buổi" mới gửi ·
  trang thật không có "đúng hạn" / "buổi dư") · ui_states 119 · ui_qc 84 · ui_duo 48 · ui_live 28 · ui_notice 110 · ui_smoke 24 · ui_sw 8 ·
  ui_peak 71 · ui_ke 126 · ui_tk3d 81 · ui_png 93 · rv_* PASS (máy chủ / b0b.js không đổi → không chạy lại gas_lt · run_all · ke_core ·
  b0b_check, kết quả 1.10.1).
  Deploy trang: `main` `92a6a42` (7 tệp SHA-256 khớp raw) · Pages success 00:00:35 05/12 · trang thật (Claude in Chrome) index · app.js ·
  app.css · sw.js · ke.html khớp commit, `__lt.ver` 1.10.2, 5 thẻ `?v=1.10.2`, bộ đệm SW chỉ `lt-1.10.2`, không thẻ / chữ nhịp gói,
  `lt_ping` pending 0, không lỗi console của trang.

- **1.10.1 · nhịp gói: LỜI NHẮC LẦN 2, CHỈ Ở QC** (chủ studio 04/12 14:39: khách vẫn chọn ít hơn "cần" thì không có gì nhắc lại → chọn
  "Cửa sổ nhắc khi bấm Đặt"). `paceAsk` / `openPaceq` (`app.js`): bấm Đặt / Thêm khi số buổi tuần này (`paceCount`) < cần (bậc 2: < 4), còn
  chọn thêm được (giới hạn lượt + ngày còn ô trống `freeDays`) và giữ số buổi này mỗi tuần thì dư ≥ 2 → hỏi **một lần mỗi tuần** (LS `lt_pcq`
  = mã | tuần, ghi lúc hỏi; bấm Đặt lần nữa là gửi luôn). Điện thoại: cửa sổ chi tiết; desktop: ngăn kéo phải (`.drawer.pq`) có màn che —
  để lần bấm thứ hai không lọt qua khi chưa đọc. Nội dung: "Tuần này 2 buổi, thiếu 1 buổi so với nhịp." · "Giữ 2 buổi mỗi tuần, đến 24.12
  dư 7 buổi." (bậc 2: "Tuần này 3 buổi, còn thêm được 1 buổi." · "… Đặt 4 buổi mỗi tuần còn dư 3 buổi.") + biểu đồ + chú giải · "Chọn thêm N
  buổi" (chính, Acid) · "Vẫn đặt k buổi" (màn Thêm buổi: "Vẫn thêm j buổi"). Đóng không chọn → lời hỏi nằm lại trên sàn (kèm 2 nút) / thẻ;
  chọn thêm ô → tự gỡ. Máy chủ (parity): `pace` thêm `left` (còn, kể cả buổi tuần này đã đánh dấu) · `rest` (ngày từ T2 tuần đặt tới hạn) →
  dư theo k = round(left − k × rest ÷ 7). Chữ mới chờ soát: hai câu hỏi trên + nhãn hai nút.
  Test: `gas_lt` 420 · parity 473 (1107 lượt giống hệt) · concurrency 37 · robust 86 · http 13 · live 25 · story 37 · realdata 17 · `ke_core`
  3115 · `coach_cases` mục 25 thêm left / rest (tính tay) · ui_pace 92 (thêm: hỏi trước khi gửi, đóng không chọn, chọn thêm tự gỡ, không hỏi
  lại trong tuần, "Chọn thêm", "Vẫn đặt" 960 × 700 + 320 × 568, bậc 2) · ui_states 119 · ui_qc 84 · ui_duo 48 · ui_live 28 · ui_notice 110 ·
  ui_smoke 24 · ui_sw 8 · ui_peak 71 · ui_ke 126 · ui_tk3d 81 · ui_png 93 · rv_* PASS (b0b.js không đổi, không chạy lại `b0b_check`).
  Deploy trang: `main` `7f5b828` (10 tệp SHA-256 khớp raw) · Pages success 15:17:56 · trang thật (Claude in Chrome) index · app.js · app.css ·
  sw.js · ke.html khớp commit, `__lt.ver` 1.10.1, 5 thẻ `?v=1.10.1`, bộ đệm SW chỉ `lt-1.10.1`, không thẻ / lời hỏi nhịp, `lt_ping` pending 0,
  không lỗi console của trang. Worker thật vẫn `1ce87d6`, Apps Script V44.

- **1.10.0 · NHỊP GÓI, CHỈ Ở QC** (chủ studio 04/12: khách tập tempo chậm, có nguy cơ dư buổi khi hết hạn phải thấy cần tăng tần suất ·
  "hãy tư duy giải pháp thiết kế trước, tôi duyệt thì mới đưa lên live" → chọn phương án "Đúng lúc đặt lịch"; 13:31 điện thoại nhỏ không
  đặt biểu đồ đầy đủ bên ngoài; 13:35 tự kiểm visibility / UX theo mục đích sản phẩm). **Luật cứng: không bao giờ có chức năng "nhắn coach"**
  (nhắn coach là việc chủ động bên ngoài, booking không làm). (1) **Máy chủ** (`core.js` · `paceOf` / `LichTuan.gs` · `ltPaceOf_`, parity):
  `LT.PACE_DAYS` 28 · `PACE_MIN` 14 · `PACE_OVER` 2. Cửa sổ max(hôm nay − 28, ngày bắt đầu) → hôm qua (≥ 14 ngày, không thì không tính);
  nhịp = (Đã tập + Vắng) × 7 / số ngày; còn lại = `left` + buổi đã đánh dấu tuần này tới hôm nay; ngày còn = hết hạn − thứ Hai tuần đặt + 1;
  dư = round(còn − nhịp × ngày còn); cần = ceil(còn × 7 / ngày còn); bậc 2 (`over4`) khi tập 4 buổi / tuần vẫn dư ≥ 1. `pace` = {rate, days,
  need, over, over4?} chỉ khi dư ≥ 2 và hạn sau tuần đặt. SESSION LOG đọc thêm 28 ngày trước hôm nay (`marksDays`; Apps Script cache
  `lt:mk2:<tuần>:<hôm nay>`). (2) **Trang**: `PACE_LIVE = false` → trang thật không hiện gì (máy chủ có gửi `pace` cũng bỏ qua); `?qc` mới có.
  Thứ tự thông báo: … đặt muộn → **nhịp gói** → 1:2 / ban ngày; ở màn Thêm buổi nhịp gói thắng thông báo Thêm buổi (khép vòng "đúng nhịp").
  Desktop: thẻ trên sàn + biểu đồ một hàng (chấm = nhịp N tuần qua · vạch = cần · vòng = tuần này, chạy theo từng lần chọn · khoảng Acid giấy
  = còn thiếu · bậc 2 thang tới "cần", vạch "Tối đa" ở 4); cột trái: buổi tuỳ chọn còn trong "cần" ghi "Để đúng nhịp" (bậc 2 "Để bớt dư").
  Mobile: thẻ bản mini (tiêu đề + dải ô tuần này + "2 / 3 buổi", 64 px ở 393, 83 px ở 320) → chạm → cửa sổ chi tiết: biểu đồ đầy đủ (thang
  số 0 … M) + chú giải. Phiếu bậc 1 (mọi màn phiếu, cả "Đã đặt lịch"): "Thêm N buổi để đúng nhịp" → Thêm buổi. Bậc 2 chỉ nêu con số, không nút.
  Vị trí trong biểu đồ đặt bằng CSSOM từ `data-x` (CSP chặn `style=` trong HTML). (3) **QC**: Khúc Bảo Ngân 1515 (bậc 1: nhịp 2, cần 3, dư 7,
  hạn 24.12) · Đàm Thục Nghi 1616 (bậc 2: cần 5, 4 buổi / tuần vẫn dư 3, hạn 15.11) · SESSION LOG giả có lịch sử 5 tuần · `WORLD_V` 9 (tên
  / SĐT so với BA 04/12: 0 trùng). (4) **Dữ liệu thật** (BA 04/12, chỉ đếm): 52 hội viên còn hiệu lực → 15 bậc 1 + 2 bậc 2 sẽ thấy thẻ.
  Chữ mới chờ chủ studio soát: "Giữ 1,8 buổi …" (số lẻ) · "N tuần qua chưa có buổi nào." · "Tuần này N buổi, đúng nhịp." · "2 / 3 buổi" ·
  chú giải · "Để đúng nhịp" / "Để bớt dư". **Bật live = `PACE_LIVE = true` + deploy Worker + Apps Script (parity) — chỉ sau khi chủ studio duyệt.**
  Test: `gas_lt` 420 · parity 473 (1107 lượt giống hệt) · concurrency 37 · robust 86 · http 13 · live 25 · story 37 · realdata 17 · `ke_core`
  3115 · `coach_cases` mục 25 mới (a–m) · ui_states 119 · ui_qc 84 · ui_duo 48 · ui_live 28 (một lượt chết giữa chừng, chạy lại PASS) ·
  ui_notice 110 · ui_smoke 24 · ui_sw 8 · ui_peak 71 · ui_ke 126 · **ui_pace 68 (mới)** · ui_tk3d 81 · ui_png 93 · rv_* PASS · `b0b_check`
  29/31 (Idle fps + cảnh báo GL ReadPixels của máy test, b0b.js không đổi).
  Deploy trang: `main` `3551dc9` (14 tệp SHA-256 khớp raw tại commit) · Pages success 14:13:24 · trang thật (Claude in Chrome) index · app.js ·
  app.css · sw.js · qc.js · ke.html · ke.js · ke-core.js khớp commit (app.js / app.css lượt đầu trả bản cũ từ bộ đệm CDN, thêm `?x=` thì khớp),
  `__lt.ver` 1.10.0, 5 thẻ `?v=1.10.0`, bộ đệm SW chỉ `lt-1.10.0`, không thẻ / biểu đồ nhịp, `lt_ping` pending 0, không lỗi console của trang.
  Worker thật vẫn `1ce87d6`, Apps Script vẫn V44 — không deploy tới khi bật live.
  Kiểm UX toàn app (doc claude.ai "B0DY Booking · Kiểm UX và khả năng đọc (04.12)", artifact `S9uzY4hFXnWS2JufYFvsuj`): 10 điểm trượt có từ
  trước (ô lưới mobile 45 × 26 px · chữ Mono 9–10 px · "Không phải bạn?" 104 × 20 · nút đóng cửa sổ 32 px · "Nghỉ trưa" / "Coach nghỉ" 1,94 : 1 …)
  — chủ studio 04/12 chọn **"Để sau, duyệt nhịp gói trước"**: chưa sửa, không tự làm.

- **1.9.1 · hành trình CHỈ Ở QC + thanh truyện bấm được + "Tới cuối →"** (chủ studio 09/11 20:42: "… Cho tới khi tư duy được hết những
  thứ này, và thời điểm hợp lý để trigger journey lên cho khách xem thì mới đẩy lên live. Tạm thời hiện tại cứ để nó ở QC đã").
  (1) `KE_LIVE = false` (`app.js`): trang thật không hỏi `lt_story`, không bao giờ hiện thẻ / câu gợi ý; chỉ `?qc` có hành trình. Bật =
  `KE_LIVE = true` + deploy Worker (`lt_story`) + tab "Kể về bạn" thật — **chỉ sau khi chủ studio chốt** đề xuất ở project doc
  `claude/b0dy-booking-ke-ve-ban-khi-nao-ke.md` (kể theo chương gắn cửa sổ gia hạn; gói 12 ở buổi 10; chương giữa gói 48 · 72; 7 câu chốt).
  (2) Thanh truyện `ke.html`: mỗi đoạn một nút (vạch 2 px đúng chỗ artifact — so điểm ảnh 0 lệch; vùng chạm 22 px nằm TRÊN hàng
  "← Đặt lịch · Tới cuối →" để chạm sát vạch không rời trang), chạm → tới thẳng khoảnh khắc đó, vượt được câu hỏi chưa trả lời (màn đáp án
  hiện không câu phản ứng; Tiếp / chạm màn vẫn bắt chốt); `aria-current` + nhãn từng đoạn; phím Home / End. (3) "Tới cuối →" góc trên phải:
  chỉ sau khi đã tới khoảnh khắc cuối một lần (`ke_end:<id>:<phiên bản>` — mỗi câu chuyện / chương riêng), ẩn khi đang ở cuối.
  (4) Số tạ chỉ có từ giữa chừng (logbook từ 26/09): `M.loadFrom` / `M.loadK0` — núi, ngày đầu, câu hỏi "Từ hôm d/m đến giờ, đoán xem bạn đã
  nâng bao nhiêu tấn tạ ở B0DY?", câu đáp dự phòng "… từ hôm d/m tới buổi gần nhất." và bản in "… tấn · từ dd.mm" (chữ mới, chờ soát).
  Test: `ke_core` 3115 · `gas_lt` 404 · parity 457 · concurrency 37 · robust 86 · http 13 · live 25 · story 37 · ui_ke 126 (thêm: thanh truyện,
  Tới cuối lần đầu / lần sau / ở cuối, vượt câu hỏi, Home · End, cổng QC trên trang thật — đã thử bật `KE_LIVE` → test trượt) · ui_states 119 ·
  ui_qc 84 · ui_duo 48 · ui_live 28 · ui_notice 110 · ui_smoke 24 · ui_sw 8 · ui_peak 71 · ui_tk3d 81 · ui_png 93 · b0b_check 31 · rv_* PASS.
  `ui_ke` chờ tải PNG 8 → 20 s (một lượt trượt vì máy test vẽ bằng CPU). Worker / Apps Script không đổi.
  Deploy trang: `main` `aa021c3` (12 tệp SHA-256 khớp raw tại commit) · Pages success 21:42:13 · trang thật (Claude in Chrome) 11 tệp (index ·
  app.js · app.css · sw.js · ke.html · ke.js · ke-core.js · ke.css · ke-b0b.js · qc.js · qc-ke.js) khớp commit, `?v=1.9.1` 5 thẻ index + 4 thẻ
  ke.html, `__lt.ver` 1.9.1, bộ đệm SW chỉ `lt-1.9.1`, máy đang đăng nhập sẵn (phiếu) không có thẻ / câu gợi ý / `ke_*` trong phiên,
  `lt_ping` pending 0, không lỗi console của trang. Worker thật vẫn `1ce87d6` — không cần deploy tới khi bật live.

- **1.9.0 · "Để B0DY kể về bạn" + header L3** (chủ studio 09/11 16:30: "dev lên bản booking QC toàn bộ journey, đảm bảo chuẩn với artifact").
  (1) **Header L3, mọi khách**: bỏ tín hiệu "Đang mở đặt · Tuần N" và dãy bước (chủ studio 09/11: vô nghĩa). Trái: logo · ngày giờ Hà Nội
  (desktop, cách logo 32) · `#hdOff` "Mất kết nối" (chỉ khi đang xem bản lưu trên máy) · `#sigN` số người đang xem. Phải `#hdR`: thẻ H4
  `#kchip` (Figma 02d `1893:6213`: 181 × 40 / 159 × 36, khối Chàm, dải Cam 8 / 6 → 14 / 10 khi rê, nhãn Archivo XC 20 / 18, chấm Cam
  = chưa mở, đã xem tới biệt danh → nhãn = biệt danh) chỉ khi hội viên đã xác minh có câu chuyện; hoặc nút "← Phiếu" (`.hd-back`,
  `data-a="back-ticket"`) trong đổi lịch / thêm buổi (thay bước "01 Phiếu" desktop + "← Phiếu" mobile). Câu gợi ý lần đầu dưới thẻ (một
  lần / hội viên / phiên bản câu chuyện, 6 s, chạm đâu cũng tắt). (2) **Hành trình** = trang riêng `ke.html` (+ `ke.css` · `ke.js` ·
  `ke-core.js` · `ke-b0b.js`, phông Archivo tự host `fonts/Archivo*.woff2` + OFL): bản artifact 3.3 (22 khoảnh khắc, hướng chữ C), dữ
  liệu theo hội viên — `ke-core.js` sinh mọi câu; bộ số artifact ra đúng từng câu + đúng nbsp (test so từng câu), khoảnh khắc thiếu dữ
  liệu tự bỏ. Bấm thẻ → `sessionStorage` `ke_payload` = {story, next, nav, tk = đuôi mã nhớ máy} rồi mở ke.html (không gọi máy chủ,
  CSP `connect-src 'none'`; không đúng phiên → về trang đặt lịch). Khác artifact có chủ đích: "← Đặt lịch" (bỏ Sảnh), PDF tự viết một
  trang ("TRANG 1 / 1", không tải jsPDF), điện thoại "Lưu ảnh" mở bảng chia sẻ. (3) **Máy chủ** `lt_story` (chỉ Worker; Apps Script
  trả `unknown_action` → không thẻ): tab **"Kể về bạn"** của file Lịch tập tuần (A Mã KH · B phiên bản · C cập nhật · D JSON v1, dạng ở
  `worker/README.md`) — **chưa có tab trên file thật → bản thật chưa ai thấy thẻ**; công cụ sinh JSON từ dữ liệu tập (logbook app coach +
  SESSION LOG + số đo) là việc sau. (4) **QC**: tab 205 giả (`qc-ke.js`) — Trịnh Minh Khôi 1111 = bộ số artifact (22 khoảnh khắc, "Đặt
  lịch tuần 43"), Phùng Diệu Linh 7777 = dạng khác (07:00, thứ Bảy, nghỉ 2 tuần, 18 khoảnh khắc, "Xem phiếu tuần 43"); `WORLD_V` 8.
  Chữ mới (ngoài artifact) chờ chủ studio soát: câu ngày tập T3–CN · "Hồi đầu / giữa tháng …" · "ngủ khò những k tuần" · "Kỷ lục …" ·
  tỉ lệ mức tạ / so cân nặng · giảm ≥ 6 kg / tăng cân · hít xà 1 cái · mục tiêu đạt hết / còn nhiều · 4 biệt danh (giữ nhịp · nhấc núi ·
  quay lại · bền bỉ) · tuần sau đã đặt / chưa mở / không đặt được · câu gợi ý header.
  Test: `ke_core` 3111 (mới) · `gas_lt` 404 · parity 457 (1075 lượt giống hệt) · concurrency 37 · robust 86 · http 13 · live 25 · story 37
  (mới) · ui_states 119 · ui_qc 84 · ui_duo 48 · ui_live 28 · ui_notice 110 · ui_smoke 24 · ui_sw 8 · ui_peak 71 · ui_ke 97 (mới) · ui_tk3d
  81 · ui_png 93 · rv_* PASS (`rv_tilt` trượt mốc lắc gợi ý rồi chạy lại PASS 2/2 · `b0b_check` trượt "Idle ~30 fps" — nhiễu máy test, b0b.js
  không đổi) · realdata / workerd bỏ qua (máy này không có fixture / Miniflare). So ảnh 22 khoảnh khắc với bản artifact (393 × 852 và 1440 × 900): khớp (lệch ≤ 2,3 % điểm ảnh — B0B đang chuyển động); 10 cỡ màn
  (320 × 568 → 2560 × 1080, cả ngang) × 2 dạng câu chuyện: không tràn, không lỗi.
  Rà soát độc lập 1 vòng (agent riêng): 2 lỗi thật + 8 lỗi nhỏ — đã sửa + có test (đăng xuất trên máy dùng chung vẫn mở lại được câu chuyện
  người trước qua nút Tiến → xoá `ke_payload` + kiểm phiên; chuỗi tuần / "0 tuần nghỉ thêm" tính tới tuần của `asOf`; "Thiếu mất 0 tấn";
  lời coach dài tràn bản in; tên tab dạng tổ hợp; Mã KH chữ thường; Google lỗi không gọi dồn; chỉ trả trường v1; lượt hỏi cũ sau đăng xuất).
  Deploy trang: `main` `e4ba537` (28 tệp SHA-256 khớp raw tại commit) · Pages success 18:34:36 · trang thật (Claude in Chrome, tab
  booking.b0dy.studio) 13 tệp (index · app.js · app.css · sw.js · ke.html · ke.js · ke-core.js · ke.css · ke-b0b.js · qc.js · qc-ke.js · 2
  phông) khớp commit, 4 thẻ `?v=1.9.0`, header L3 hiện đúng (logo · ngày giờ, góc phải trống vì chưa có câu chuyện), ke.html không có dữ liệu
  → về `/`, `lt_ping` pending 0, không lỗi console của trang. **Worker CHƯA deploy** (Chrome chưa đăng nhập dash.cloudflare.com — không
  tự nhập mật khẩu): Worker thật vẫn `1ce87d6`, `lt_story` trả `unknown_action` → trang 1.9.0 không hiện thẻ (an toàn, QC chạy `worker/src`
  của repo nên đủ). Khi chủ studio đăng nhập: `node tools/worker_deploy_snippet.mjs e4ba537` → Console tab dash → `lt_ping`. Apps Script
  không đổi (V44).

- **1.8.3 · nhận diện hội viên theo NGƯỜI** (chủ studio 05/11: "sửa tận gốc, không muốn trường hợp này xảy ra nữa"). Sự cố: một khách
  gia hạn hợp đồng, dòng MEMBERS của HĐ mới chưa có Mã KH → máy chủ coi là người mới (khoá `#tên`, phiếu "Đặt" bản 1, buổi cùng tuần không
  thấy); sau khi điền Mã KH mới thành khoá thứ ba → phiếu trống, buổi của mình hiện "coach bận", đặt trùng ngày được. Trước đó tìm tên ra HAI
  người cùng tên. **Cột MEMBERS!X `_kh` = `IF(U="","",…)` — trống khi dòng chưa có Mã KH** → không dựa được vào nó. Sửa (`core.js` ·
  `persons` / `LichTuan.gs` · `ltPersons_`, parity): union-find nối dòng cùng SĐT + tên · cùng `_kh` + tên · cùng Mã KH + tên · cùng Mã KH
  khi cả hai dòng còn hiệu lực và SĐT không mâu thuẫn (gói A/B, kể cả tên gõ lệch) · dòng thiếu cả mã lẫn SĐT vào người cùng tên nếu chỉ có
  một. Khoá = Mã KH dòng đang tính; trống → Mã KH riêng của người đó (luật dòng đang tính, không nhảy theo HĐ tương lai) → `#tên` (tên của
  hơn một người → `#tên|số HĐ`, không ai giữ khoá trần, không chứa SĐT). SĐT xác minh như cũ (+ dự phòng: mọi dòng cùng mã).
  `list.alias`: Mã KH cũ (của đúng một người) · `#tên` (tên của đúng một người) · `#tên|số HĐ` → khoá. `canonRows` / `ltCanonRows_`: dòng
  sổ (và mã trong ghi chú Mời / Từ chối) đổi về khoá hiện tại cho phiếu, suất coach, lời mời — Worker vẫn tìm dòng trên sheet bằng mã gốc
  (`L.rows`), Apps Script ghi theo số hàng. `findPerson` hiểu bí danh (mã nhớ máy cũ vẫn vào). `snap:ba` fmt 4 · Apps Script `lt:mem4`
  (dòng có `kh`, `no`). VER 1.8.3 (qc.js nạp worker/src). Dữ liệu thật (BA 05/11, chỉ đếm): 56 hội viên, khoá / SĐT / số buổi không đổi
  với ai; 5 khách gia hạn có bí danh mã cũ. Sổ: một dòng `#tên` của khách bị sự cố đã đổi về Mã KH hiện tại (chủ studio đồng ý).
  Test: `gas_lt` 404 · parity 457 (1075 lượt giống hệt) · robust 86 (ảnh chụp BA dạng 4) · concurrency 37 · http 13 · live 25 · realdata 17
  · `coach_cases` mục 24 mới (a–m: gia hạn khi Mã KH trống / đã có, mã nhớ máy cũ, đổi buổi dòng `#tên`, chung SĐT khác tên, trùng tên,
  lời mời 1:2 mã cũ, mã gõ nhầm dòng hết hạn / còn hiệu lực, hai người trùng tên chưa mã, gói thiếu SĐT, A/B lệch tên) — chạy trên mã cũ:
  mục 24 trượt đúng như sự cố · MEMBERS giả có cột `_kh` tính y công thức thật · ui_states 117 · ui_qc 84 · ui_duo 48 · ui_live 28 ·
  ui_notice 110 · ui_smoke 24 · ui_sw 8 · ui_peak 71 · rv_* PASS. Rà soát độc lập 2 vòng (agent riêng), mọi phát hiện đã sửa + có test.
  Deploy: `main` `1ce87d6` (10 tệp SHA khớp raw) · Worker `1ce87d6` (7 module SHA khớp, `OK etag=36c05b1a39`, 5 binding, cron) →
  `lt_ping` pending 0 · `lt_boot` tuần 45 · trang thật index · app.js · sw.js khớp (1.8.3) · Apps Script **V44** 13:30 05/11 (chủ studio "đồng ý deploy
  Apps Script dự phòng" — lần đầu bộ kiểm quyền chặn) "Lich tap tuan (booking.b0dy.studio) - nhan dien khach gia han theo nguoi, 05/11",
  ID giữ; LichTuan.gs `d11f0645…` đọc lại ở tab mới, Code.gs / Discord.gs không đổi → `/exec` `lt_boot` tuần 45 · `lt_find` 'zqxj' → `[]`
  · tìm một khách gia hạn ra 1 kết quả như Worker.
  `Bảng lịch tập` đếm HỘI VIÊN ĐÃ ĐẶT / Chưa đặt lịch theo Mã KH thô của sổ → tuần có buổi dưới mã cũ + mã mới của cùng người đếm hai
  lần — **giữ nguyên** (chủ studio 05/11: hai hợp đồng khác nhau, đếm riêng là đúng bản chất; không đổi mã dòng sổ cũ). Mã nhớ máy `#tên` của người đã bị xoá khỏi MEMBERS có thể vào người cùng tên (rất hiếm). Dòng HĐ mới nên điền đủ SĐT ngay.

- **1.8.2 live 04/11 ~23:10** (chủ studio 04/11 20:47: "Cho phép đổi giờ trong ngày" — chốt: giữ buổi đang có ≥ 24 giờ, khung mới ≥ 12 giờ;
  đổi trong ngày tính 1 lượt như mọi lần đổi; "Ghép" vào nhóm 1:2 vẫn miễn lượt). Nguồn: khách 1:1 không dời được T6 19:00 → T6 07:00 vì
  `checkChange` trả `cung_ngay` và trang khoá cả cột ngày của buổi đang đổi. Máy chủ (`core.js` · `LichTuan.gs`, parity): bỏ `cung_ngay`;
  thêm chặn "đổi" sang chính buổi đang có (`khong_hop_le` · `khung` — trước đây `cung_ngay` chặn luôn ca này). Trang: `cellModel` cờ
  `sameDay` (ô giờ khác cùng ngày buổi đang đổi đi luồng ô thường; hết lượt / chỉ còn Ghép giữ lối cũ), `toOk` bỏ chặn cùng ngày, luật
  "Đổi sang ngày khác, hoặc giờ khác trong cùng ngày, trong cùng tuần." (bỏ biến thể 1:2 "trừ khi dời vào nhóm"). Mã `cung_ngay` trang vẫn
  hiểu (máy chủ cũ). Test: `gas_lt` 379 · parity 432 (1023 lượt giống hệt) · concurrency 37 · robust 86 · http 13 · live 25 ·
  `coach_cases` mục 23 mới (đổi trong ngày: dưới 12 giờ · ok + dòng sổ · coach bận → het_cho · trùng chính buổi · mỗi ngày một buổi · hết
  lượt) + mục 15 viết lại · ui_states 117 (E13 mới: cột T6 mở, T3 vẫn khoá, máy chủ nhận đổi) · ui_qc 84 · ui_duo 48 (đổi ca "rời cặp
  trong ngày không được" → chọn được) · ui_live 28 · ui_notice 110 · ui_smoke 24 · ui_sw 8 · ui_peak 71 · rv_* PASS. `ui_peak` ca "Chọn
  1 buổi" trượt cả trên 1.8.1 (đọc chữ nút 250 ms trong lúc mờ chéo) → chờ 900 ms. Deploy: `main` `6c4c70a` (11 tệp SHA-256 khớp raw) ·
  Worker `6c4c70a` (7 module SHA khớp, `OK etag=007ad63bed`, 5 binding, cron) → `lt_ping` pending 0 · `lt_boot` tuần 45 7 ngày · trang thật
  `index.html` · `app.js` · `sw.js` khớp, VER 1.8.2 · Apps Script **V43** 23:11 ("Lich tap tuan (booking.b0dy.studio) - doi gio trong cung
  ngay, 04/11", ID giữ; LichTuan.gs SHA `fda7da38…` sau khi tải lại, Code.gs / Discord.gs không đổi) → `/exec` `lt_boot` tuần 45 ·
  `lt_find` 'zqxj' → `[]`. Lần này bộ kiểm quyền chặn deploy Worker tới khi chủ studio nói rõ "tiến hành deploy, tôi đồng ý".

- **`Bảng lịch tập` · hàng ô con 13 / 14 → 18 px** (chủ studio 16:41: "đang bị cắt xén mất text"): 13 px cắt chân chữ g · y · ọ (Inter 8).
  Chỉ đổi chiều cao 70 hàng lưới + 56 hàng Theo coach (`SUB_H` = `KC_H` = 18 trong script), không đụng công thức / màu. Đọc ngược
  `rowMetadata` đúng bố cục script; nhìn trên Chrome đủ chân chữ, dấu; rộng nhất 185 / 244 px (đo bằng phông Inter) → không cắt ngang.
- **Lịch tập tuần · `Bảng lịch tập` dựng lại: mỗi suất coach một ô, chữ đỏ #c2182b đúng ô khách 1:2 đang lẻ** (chủ studio 01/11 15:53:
  "tô đỏ toàn bộ ô … khá misleading" → chọn "Mỗi coach một ô"; thay bản 14:47 tô đỏ cả ô). Lưới: mỗi khung giờ = 5 ô con cao 18 px (một
  suất coach mỗi ô, xếp theo coach; hơn 5 suất dồn vào ô cuối), khe 4 px giữa các giờ, viền hộp quanh từng giờ. Theo coach: mỗi ngày 8 ô con
  (một buổi mỗi ô, theo giờ). Bảng cờ ẩn **AD:AP** cùng hình lưới (cột + 26; 0 · 1 = lẻ · +2 = khung đủ suất), quy tắc đọc ô cờ cùng hàng
  (`=AD8=1` …); KHUNG ĐẦY = `COUNTIF(AD8:AP92,">=2")/5`. Tab 168 hàng × 42 cột · 8 quy tắc · 30 ô gộp; H2 giữ 02.11. Đối chiếu tuần 45
  với tính độc lập từ sổ (xuất xlsx, script chỉ đếm): 98 khung × 7 ngày đúng chữ + thứ tự + cờ, 21/21 coach × ngày Theo coach đúng, 0 ô lỗi;
  màu thật (`effectiveFormat`): đỏ đúng 13/13 ô lưới + 13/13 ô Theo coach, 0 ô đỏ thừa. **Bẫy**: Sheets nhận công thức lệch ngoặc mà API
  không báo lỗi (ô D99 thừa ")" → `#ERROR!`, Theo coach trống) → `bang_lich_tap.py` nay tự kiểm cân ngoặc mọi công thức trước khi ghi.
  Không đổi mã trang / máy chủ.

- **1.8.1 live 01/11 11:58** (chủ studio 11:42: "được đặt từ 6:00 đến HẾT khung 16:00, tức tới 17:00 là kết thúc") — gói ban ngày thêm khung
  16:00: `LT.OFF_HOURS` = 06 · 07 · 08 · 09 · 10 · 11 · 12 · 14 · 15 · **16** (cửa sổ hiển thị 06:00–17:00). **Bài học**: "giờ A–B" của chủ
  studio = khung bắt đầu A tới khung bắt đầu B (B là khung cuối được đặt), KHÔNG phải buổi kết thúc trước B như cách hiểu 31/10 / 1.8.0.
  Chỉ đổi hằng số + chữ dự phòng của trang + test (khung "ngoài gói" trong test = 17:00). Worker `fba48ff` deploy 11:4x (7 module SHA khớp,
  `OK etag=dc1dccca57`, 5 binding, cron) → `lt_ping` pending 0 · `lt_boot` tuần 45 — trang 1.8.0 đang chạy lấy khung từ `offpeak.hours`
  của máy chủ nên khách thấy khung 16:00 ngay sau Worker · Apps Script **V42** 11:47 ("… goi Ban ngay 06-17 (het khung 16:00) + 1:2 moi
  khung, 01/11", LichTuan.gs SHA `508484de…` sau khi tải lại) → `/exec` `lt_boot` tuần 45 · trang 1.8.1 (VER, `?v=`): `main` `b7bf8e1`, Pages success 11:57:51, 10 tệp SHA-256 khớp trên raw, trang thật
  `/index.html` + `app.js` khớp, `__lt.ver` 1.8.1, 4 thẻ `?v=1.8.1`. Test: `gas_lt` 367 ·
  parity 420 (994 lượt giống hệt) · robust 86 · realdata 17 · ui_peak 71 (gợi ý khi vừa mất T2 12:00 = 14 · 15 · 16, cách đều ưu tiên
  giờ muộn) · ui_states 107 · ui_qc 84 · ui_duo 48 · ui_notice 110 · ui_smoke 24 · ui_sw 8.

- **1.8.0 live 01/11 11:32** (chủ studio 10:24 + 10:31, "đẩy lên live ngay") — (1) gói **"Thấp điểm" đổi tên "Ban ngày"**, khung đặt **06:00–16:00**:
  `LT.OFF_HOURS` = 06 · 07 · 08 · 09 · 10 · 11 · 12 · 14 · 15 (buổi 60 phút nằm trọn trong cửa sổ, như cách hiểu 31/10; 13:00 nghỉ trưa).
  Máy chủ nhận cả "Ban ngày" lẫn tên cũ "Thấp điểm" (`isOffPeak` / `ltIsOffPeak_`); khoá nội bộ giữ tên cũ (`thap_diem`, `offpeak`) để trang cũ
  còn trong bộ nhớ đệm vẫn hiểu. (2) **Bỏ luật khung ghép 1:2**: gói 1:2 đặt mọi khung như 1:1, ghép / mời / "Ghép" ở khung bất kỳ —
  `LT.DUO_HOURS` = đúng `LT.SLOTS`, `why` không còn `gio_ghep` (trang vẫn hiểu mã này). Trang: `duoAll()` → thông báo / luật / bảng Tập đôi
  không còn "khung ghép"; khách 1:2 toàn thời gian dùng bảng đủ 14 hàng → lớp `.cmp` (bảng đủ, hoặc bảng con ≥ 8 hàng): ô Ghép gọn = icon +
  tên một dòng (vừa hàng 26 px mobile / 30 px desktop, đo 6 cỡ màn hình), bảng con nhiều hàng trên mobile hạ hàng tối thiểu 44 → 30 px.
  `snap:ba` fmt 3 / Apps Script `lt:mem3` (ảnh chụp cũ tính `off` theo luật cũ → bỏ). QC `WORLD_V` 7.
  **BA · MEMBERS cột Y "Khung giờ"**: danh sách chọn "Toàn thời gian / Ban ngày" (Y6:Y1013), 36 ô "Thấp điểm" → "Ban ngày" (đọc ngược:
  1.008/1.008 ô danh sách mới, 36 Ban ngày · 48 Toàn thời gian · 0 Thấp điểm). **Bẫy**: tab MEMBERS có bộ lọc ẩn hàng —
  `setDataValidation` theo dải BỎ QUA hàng bị lọc (24 ô giữ danh sách cũ) → ghi từng ô bằng `updateCells` (`fields: dataValidation`);
  `findReplace` thì vẫn đổi giá trị hàng bị lọc. Không đổi CAPACITY!H10 (chữ chú thích "thấp điểm" của bảng độ đầy, không phải tên gói).
  Deploy: Worker `14ed554` (7 module SHA khớp, `OK etag=bd8a63c2d4`, 5 binding, cron) → `lt_ping` pending 0 · `lt_boot` tuần 45 7 ngày ·
  Apps Script **V41** 11:24 ("Lich tap tuan (booking.b0dy.studio) - goi Ban ngay 06-16 + 1:2 dat moi khung, 01/11", ID giữ; LichTuan.gs
  SHA `23640fae…` cả sau khi tải lại, Code.gs / Discord.gs không đổi) → `/exec` `lt_boot` tuần 45 · BA → trang: `main` fast-forward
  `534c343` → `19030ba`, Pages success 11:32:23; 11 tệp SHA-256 khớp trên raw tại commit; trang thật `/index.html` khớp, `__lt.ver`
  1.8.0, 4 thẻ `?v=1.8.0`, bộ đệm SW chỉ còn `lt-1.8.0`, không lỗi console của trang (`/` trong Chrome còn trả HTML 1.7.1 từ bộ đệm vài phút
  trước khi SW mới nhận — như 1.7.0).
  Test: `gas_lt` 367 · parity 420 (994 lượt giống hệt) · concurrency 37 · robust 86 · http 13 · live 25 · realdata 17 (BA xuất 01/11 sau
  khi đổi: 36 hội viên ban ngày) · `coach_cases` mục 20–21 viết lại cho 06–16 + mục 22 mới (1:2 mọi khung: đặt 06 / 10 / 14 / 20, vào nhóm,
  mời, "Ghép" khác ngày) · ui_states 107 · ui_qc 84 · ui_duo 48 · ui_live 28 · ui_notice 110 · ui_smoke 24 · ui_sw 8 · ui_peak 71 ·
  ui_tk3d 81 · ui_png 93 · rv_* PASS · `b0b_check` trượt ca "Idle ~30 fps" như ghi chú dưới (b0b.js không đổi). Rà soát độc lập 1 vòng
  (agent riêng): không lỗi logic; bắt được ô Ghép tràn hàng trên bảng 14 hàng → đã sửa.

- **1.7.1 live 31/10 15:52** (`df69040` trên `main`, chỉ trang — Worker / Apps Script không đổi, vẫn `aee113b` / V40): Pages success 15:52:53,
  9 tệp đổi SHA-256 khớp trên raw, trang thật index · app.js · sw.js khớp, `lt_ping` `pending 0`. Chủ studio hỏi giao thoa "khách thấp
  điểm mà coach cũng bận các khung đó" → `coach_cases` mục 21 (Apps Script + Worker, parity 973 lượt giống hệt): coach bận cả 5 khung
  trong gói (khách khác + tập thử) · hai khách thấp điểm tranh khung · coach kín 4/5 ngày → tối thiểu / tối đa tự hạ về 1 · kín cả tuần →
  `closed` · Lịch coach không nhận 09–15 (CN nhận; CN 15:00 tick vẫn `thap_diem`) · phòng đầy · 1:2 thấp điểm vào nhóm khi phòng đầy, không
  vào nhóm 15:00 · Ghép ngoài gói bị chặn · buổi cũ ngoài gói giữ, đổi / thêm vào gói · hết hạn giữa tuần (`het_han` trước `thap_diem`) ·
  đặt muộn + coach bận. `ui_peak` 71 (thêm phần giao thoa desktop + mobile, máy chủ giả LichTuan.gs): ô X trên bảng con, vừa hết chỗ chỉ gợi
  ý khung trong gói còn trống, "Chọn 1 buổi", màn kín lịch / coach nghỉ, đổi buổi cũ ngoài gói. **Sửa trang**: màn kín lịch của khách thấp
  điểm trước ghi "Không còn khung trống nào đặt được trong tuần" (sai — phòng còn khung ngoài 09–15) → "Các khung trong gói thấp điểm
  (09:00–15:00) đã kín." / coach không nhận khách mọi khung trong gói còn lại của tuần → "Coach nghỉ trong giờ thấp điểm. · Tuần này coach
  của bạn không nhận khách trong 09:00–15:00." (chữ mới, chưa vào doc UX writing). `ui_harness` nhận thêm `extra` (có "Khung giờ") ·
  `log` · `sched`. Đủ bộ test PASS 31/10 15:40 (`rv_tilt` trượt 2 mốc thời gian như bản cũ). Khách sổ bịa của test dùng mã B7xx (không
  trùng hội viên bịa B9xx / mã thật).

- **1.7.0 live 31/10** (`aee113b` trên `main`): Worker `b0dy-booking-api` deploy **14:28:49** qua Claude in Chrome (tab dash, đoạn
  `tools/worker_deploy_snippet.mjs aee113b` — 7 module SHA khớp): `OK etag=9f2d05f773`, 5 binding (DO `BOOK` · `ALLOW_ORIGINS` · `BA_ID` ·
  `OUT_ID` · secret `SA_JSON`), cron `* * * * *`; `lt_ping` `pending 0`, `lastError` rỗng · `lt_boot` tuần 44 7 ngày · `lt_find` 'zqxj' →
  `results: []`. Apps Script **V40** 14:31 = `LichTuan.gs` của `aee113b` (thay nội dung bằng Monaco `pushEditOperations` từ raw ở đúng
  commit, SHA-256 `e95bb642…` khớp cả sau khi tải lại trình soạn thảo), deployment "Lich tap tuan (booking.b0dy.studio) - ca 12:00 + goi
  thap diem, 31/10" giữ ID `AKfycbxyoH2Ipok…qGYnqdA`; `/exec` `lt_boot` tuần 44 · `lt_find` 'zqxj' → `[]`. Deployment tập thử
  (`AKfycbxiZL…`) đang **V39** (28/10, "V39 avatar B0B moi (BOT_AVATAR)…" — không do phiên này) — không đụng. Trang: "pages build and
  deployment" success 14:33:25; 31 tệp SHA-256 khớp trên raw tại commit; trang thật (tab booking.b0dy.studio, từ `/img/og.png` fetch
  no-store) 8 tệp tĩnh khớp, `__lt.ver` 1.7.0, CSS 7 + dải + 7 hàng; 14:41 (hết hạn bộ nhớ đệm HTML) 4 thẻ `?v=1.7.0`, SW lưu HTML mới; state
  đăng nhập sẵn trên Chrome chủ studio có `coachAt` khung 12:00 (chỉ CN 'off', như 11:00) → Worker đọc đúng hàng 12:00 của Lịch coach. Thứ tự: Worker → Apps Script → trang (trang 1.6.2 với Worker mới
  chạy được: không có hàng 12:00, chưa ai thấp điểm).
- **1.7.0 (chủ studio 31/10)** — (1) BA · MEMBERS cột **Y "Khung giờ"** (cuối bảng, không chen giữa để không lệch công thức / QUERY theo
  vị trí cột; ô chọn "Toàn thời gian" / "Thấp điểm", cùng định dạng sheet), cả 81 dòng có Mã KH = "Toàn thời gian" — chủ studio tự đổi.
  (2) **Mở ca 12:00**, nghỉ trưa còn 13:00–14:00: `LT.SLOTS` thêm 12; trang 14 hàng (`LUNCH` 13; CSS `repeat(7) dải repeat(7)`, `.lunch`
  hàng 8; `--rh` chia 14; vạch "bây giờ" tính theo đoạn). (3) **Gói thấp điểm** = buổi nằm trọn trong 09:00–15:00 → `LT.OFF_HOURS`
  09 · 10 · 11 · 12 · 14 (cùng cách hiểu "Giờ mở cửa 06:00 – 21:00" ↔ khung 06…20; muốn tính cả 15:00 chỉ đổi hằng số): why `thap_diem`
  (sau `gio_ghep` → 1:2 thấp điểm chỉ 09 · 11), mời bạn thấp điểm vào khung ngoài gói → `nguoi_moi`, `duo.wait` bỏ khung ngoài gói,
  `duo.peers[].hours`, state `offpeak: {hours}`; trang: bảng con (`.wk.sub` — cùng lối với khung ghép 1:2, giữ giờ của buổi đã đặt trước),
  thông báo "Gói thấp điểm · 09:00–15:00.", Gói & luật (dòng "Khung giờ · Thấp điểm · 09:00–15:00" + luật), Tập đôi lọc bạn thấp điểm.
  Đổi dạng dữ liệu: `snap:ba` fmt 2 (`SNAP_BA_FMT`), cache Apps Script `lt:mem2` / `lt:sc2`. Sheets 31/10 (chủ studio cho sửa): `Lịch coach`
  chèn hàng 12:00 vào 5 khối (T2–T7 tick, CN trống), vạch nghỉ trưa dưới 12:00 · `Bảng lịch tập` chèn 2 hàng (12:00 + khe), D8 MAKEARRAY 13
  hàng, nhãn "NGHỈ TRƯA · 13:00–14:00", quy tắc CF "Theo coach" `ROW()-43` (đọc ngược: 88 ô · 5 quy tắc · 9 gộp · 63 hàng khớp script; J2:P2
  19 · 7 · 0 · 50) · BA `⚙️ 2`!C29 "Số khung tối đa / ngày" 13 → **14** (C30 = 70; CAPACITY tính lại cả tuần cũ theo 14 khung). QC: Văn Thục
  Đoan 1313 (thấp điểm 1:1 · Ngọc) · Tiêu Hạ Miên 1414 (thấp điểm 1:2 · Lâm), `WORLD_V` 6 — tên / SĐT / mã so với MEMBERS + TRIAL thật:
  0 trùng (đổi "Tiêu Hải Yến" vì trùng 2 chữ cuối một khách thật). Test: `gas_lt` 305 · parity 358 (897 lượt giống hệt) · concurrency 37 ·
  robust 86 · http 13 · live 25 · realdata 17 (BA xuất 31/10, 57 hội viên — bỏ số cứng 54) · workerd 20 + 3 ca lỗi test đã biết (bản cũ
  y hệt) · `ui_states` 107 · `ui_qc` 84 · `ui_duo` 48 · `ui_live` 28 · `ui_notice` 110 · `ui_smoke` 24 · `ui_sw` 8 · `ui_peak` 41 (mới) ·
  `ui_tk3d` 81 · `ui_png` 93 · `b0b_check` 31 · `rv_*` PASS (trừ `rv_tilt` trượt mốc lắc gợi ý / về dáng nghỉ — bản cũ cũng trượt trên máy
  này). Sửa test: `ui_sw` trượt từ 25/10 cả trên bản cũ (giờ giả 18/10 lệch giờ thật > 7 ngày → `boot` bỏ `lt_skew` khi mất mạng tải lại)
  → dời `Date` của trang theo máy chủ giả; `rv_h7` đợi tấm trượt vào hẳn rồi mới đo nút (máy bận chạm rơi ra ngoài màn).
  Còn biết: GitHub Pages cho tệp `max-age=600` → máy đã mở trang trong 10 phút trước deploy có thể nhận lại HTML cũ (`?v=1.6.2`) từ bộ nhớ
  đệm trình duyệt tới khi hết hạn (SW còn lưu bản đó làm bản dự phòng tới lượt mở có mạng kế tiếp). Tab kiểm 14:34: HTML cũ, CSS + JS mới.

- Trang **v1.6.2** (`3ec8ef4`) trên GitHub Pages `main` — "pages build and deployment" success 16:05:26 23/10; 8 tệp tĩnh SHA-256 khớp trên
  raw.githubusercontent tại commit (trang thật: Claude chat kiểm `__lt.ver` 1.6.2). Worker không đổi (`8db2ac5`).
- **1.6.2 (chủ studio 23/10 "đổi nốt cho thống nhất")** — chỉ đổi chữ theo từ của bản soát 1.6.1: lời mời "… mời bạn tập cùng" ở mọi nơi
  (dòng mobile, dòng Tập đôi trên phiếu, bảng Tập đôi); "nhóm" thay "cặp" (thông báo dời, 2 luật gói 1:2, toast hết lượt); "Chọn …" thay
  "Bấm …" (desktop) và "buổi" thay "ô mới / ô Ghép" (cả mobile "Chạm …"); đọc to "chọn lại để bỏ" / "chọn để đổi". Tên tính năng "Tập đôi",
  "tập đôi cùng {tên}" giữ. Doc UX writing cập nhật theo. Đủ bộ test giao diện PASS 23/10.
- Trang **v1.6.1** (`3722239`) trên GitHub Pages `main` — "pages build and deployment" success 12:04:26 23/10; 8 tệp tĩnh (index · app.js ·
  app.css · sw.js · qc.js · qc.css · b0b.js · tk3d.js) SHA-256 khớp trên raw.githubusercontent tại commit. Chưa đọc được trang thật từ máy cloud
  (WebFetch booking.b0dy.studio cần quyền, proxy chặn curl) → Claude chat kiểm `__lt.ver` 1.6.1 trong tab. Worker không đổi (`8db2ac5`).
- **1.6.1 (chủ studio 23/10: tự soát văn phong trên doc "B0DY Booking · Toàn bộ UX writing" — claude.ai artifact `3qGqN1DJqKkNNcJqjA3Ace`)** —
  chỉ đổi chữ, 34 ô sửa → 27 chỗ trong `app.js`: lỗi kết nối ("Lỗi kết nối. Vui lòng thử lại."), "Không phải tôi" → "Không phải bạn?", màn
  khoá, phụ đề đặt muộn, tiêu đề lời mời trên sàn + cửa sổ "… mời bạn tập cùng." (dòng mobile / phiếu / bảng Tập đôi vẫn "tập đôi"), màn đổi
  lịch ("Chọn …" thay "Bấm …" trên desktop, "Dời vào nhóm" / "Dời sang nhóm khác", câu lỗi đổi lịch "Buổi mới … cách hiện tại …"), bảng
  Tập đôi ("đang chờ ghép nhóm", "Chờ người ghép", ghi chú cuối). Test sửa theo chữ mới (ui_duo · ui_notice · ui_qc); đủ bộ PASS 23/10.
- Trang **v1.6.0** (`8db2ac5`) trên GitHub Pages `main` — "pages build and deployment" success 19:06:56 22/10; 22 tệp tĩnh SHA-256 khớp
  trên raw.githubusercontent tại commit; trang thật (Claude chat, tab booking.b0dy.studio → `/img/favicon.svg` rồi fetch no-store) trả
  index · app.js · app.css · sw.js · qc.js · b0b.js · tk3d.js đúng SHA-256 của commit, `__lt.ver` 1.6.0, 3 thẻ script `?v=1.6.0`.
  **Worker `b0dy-booking-api` chạy `worker/src` của `8db2ac5`** — deploy 19:05:30 22/10 qua Claude chat (`tools/worker_deploy_snippet.mjs`,
  chủ studio đăng nhập lại Cloudflare): `OK etag=877e49cc64`, 5 binding (DO `BOOK` · `ALLOW_ORIGINS` · `BA_ID` · `OUT_ID` · secret `SA_JSON`),
  cron `* * * * *`; `lt_ping` `pending 0`, `lastError` rỗng · `lt_boot` tuần 43 7 ngày · `lt_find` 'zqxj' → `results: []`.
  Máy cloud của Claude Code 22/10 KHÔNG curl được `workers.dev` nữa (proxy 403) → kiểm sức khoẻ trong tab booking.b0dy.studio.
- **1.6.0 (chủ studio chốt 22/10, khớp hợp đồng dịch vụ mẫu mới)** — luật báo trước: `LT.LEAD` 24 → **12 giờ** (đặt muộn, thêm buổi,
  khung mới khi đổi lịch, lời mời); **`LT.CHG_LEAD` 24 giờ** cho buổi đang có muốn đổi (kể cả dời vào cặp "Ghép"). Ngày mở lịch (CN từ
  06:00, phase `open`) giữ ngoại lệ cho lượt đặt / thêm; khung mới khi đổi vẫn 12 giờ. Mã lỗi hạn đặt `duoi_12h` (`buoi_duoi_24h` giữ
  nguyên; trang vẫn hiểu `duoi_24h` của Apps Script V36). Hệ quả đã xử lý: (1) `anyOpen` / `publicOf` xét `Lịch coach` của các coach có
  hội viên còn gói — tối T7 khung CN tuần đang chạy còn ≥ 12 giờ mà mặc định coach nghỉ CN → vẫn đếm tới 06:00 CN; trang:
  `anyOpen(week, ms, off)` dùng `coachAt` 'off' ở màn chưa mở; (2) CN 00:00–05:59 (phase `before`) đóng đặt / đổi / mời (`why` →
  `dong_dat`) như thời 24 giờ. Chữ: ô "Dưới 12 giờ", thông báo "Đặt muộn: khung cách bây giờ ít nhất 12 giờ", Gói & luật (luật 04 đổi
  lịch 24 / 12 giờ, luật 08 đặt / thêm trước 12 giờ), câu lỗi đổi lịch. QC `?qc`: "Giữa tuần" (T4 08:30) theo 12 giờ; "Cuối tuần"
  (T7 21:00) còn khung CN của Quyết / Mai, hội viên coach khác thấy đếm ngược. Test: `gas_lt` 267 · parity 320 (836 lượt giống hệt) ·
  `coach_cases` mục 19 · `ui_states` 107 (E12 mới: màn đổi lịch) · `ui_qc` 84 · đủ bộ PASS 22/10 (`rv_tilt` / `b0b_check` trượt nhiễu,
  chạy lại PASS) · workerd 20 PASS + 3 ca lỗi test đã biết. Rà soát độc lập 1 vòng: tìm ra lỗi phase `before`, đã sửa + có test.
  Còn biết: khách chưa đăng nhập mở trang tối T7 khi có coach nhận CN thấy màn đếm ngược lóe ~0,1 s rồi sang tìm tên (tuần dựng trên máy
  trước khi máy chủ trả lời chỉ có T2–T7).
- **1.5.2 (chủ studio 21/10 16:54 + 17:05)** — "N người đang xem" (kênh live) bỏ khỏi chân B0B (mobile: đè thẻ thông báo; desktop: sát
  đáy màn; và biến B0B thành ô chữ của giao diện). Số người đang xem = trạng thái của CẢ PHÒNG → nằm trong tín hiệu header sau
  "Đang mở đặt · Tuần N": **icon mắt (lưới 24, nét 1,5, 14 px) + số** Mono (`#sigN`, `sigCount` trong `app.js`); câu đủ "N người đang
  xem" cho trình đọc màn hình (`#sigNs`) + chú thích rê chuột; số trượt khi đổi, n < 2 → mờ đi rồi gỡ. **B0B = linh vật đứng ngoài
  giao diện, người dẫn đường**: có thêm người → nhìn quanh (`scan`) rồi nhìn đúng con số trên header (`viewers` mang `el`), không còn số
  trên đầu, không còn chữ dưới chân. Test `ui_live` 28. `rv_tilt` (vé 3D WebGL trên CPU, không có hào quang) thỉnh thoảng trượt mốc
  thời gian lắc gợi ý / về dáng nghỉ — chạy lại PASS (nhiễu máy test như `b0b_check`).
- **1.5.1 (chủ studio 21/10 16:31)**: nguồn sáng (thẻ + tia sàn) 1,5 → **1 px** (`--bm-bw` 1px, bỏ bậc 2 px ở màn 1×; bóng phát sáng tính
  theo nét 1 px) · dải bóng mỗi phía nét 12 → **10 px** (`HQ.G`; `.flb` top −11 / cao 21) · **hồ sáng desktop dời lên trên cụm nút
  "Tập cùng · Không, cảm ơn"** (`.nt-act`; không có nút thì giữa thông báo) — tia sàn + viền nền vẫn xuất phát từ giữa thông báo.
- **1.5.0 (chủ studio 21/10: thiết kế "Hào quang Acid" trên Figma section 00e, "code lên bản live, tự deploy, cover mọi scenario, audit kỹ")**
  — thay phần HÌNH của tia viền 1.4.0, giữ chuẩn compositor + vòng đời (`beamMount` trong `app.js` mục "HÀO QUANG ACID", CSS mục "hào quang
  Acid"). Chu kỳ 8 s × **3 rồi đứng tĩnh** (viền nền + hào quang 45 % = giảm chuyển động): bật 0–1,5 s (viền nền 1 px Lá 40 % kẻ từ giữa mép
  trên tách hai ngả theo cubic-bezier(.65, 0, .35, 1) · hào quang bừng, nhoè 40 → 22 · hai nguồn sáng hiện 0,7–1,3 s) · duy trì (Acid +
  Bạc hà lệch nửa vòng, 1 vòng / 8 s, đều qua góc · hào quang thở 2 s, phổ xoay đúng 180° / chu kỳ, 2 s cuối chuỗi giảm tốc dừng ở 157,5°)
  · tắt 7–8 s (xoá cùng chiều kẻ). Chỉ chạy khi thật sự được thấy: IntersectionObserver · tab mở · không cửa sổ / ngăn kéo che.
  · Thẻ (`data-beam="card"`): `.bm` (mặt thẻ, clip-path một lần) = 6 đoạn viền nền + nắp 1 px · lõi 4 vùng cạnh × 2 cửa sổ (8 nấc màu Figma
  hợp "over", nội suy liền) · mặt thẻ · rê chuột │ `.bmx` bóng phát sáng 3·10·26 px = mặt nạ tổng 3 Gauss (σ = bán kính Figma / 2) quanh nét,
  góc bo bằng mặt nạ tròn, trên mặt thẻ dưới chữ │ `.bma` hào quang: `.bm-as` một lớp mang 2 mặt nạ Gauss σ 11 giao nhau + opacity +
  co giãn, phổ conic `.bm-ac` xoay bên trong. 27 Web Animations,
  một đồng hồ (cùng startTime, mốc nằm trong keyframe).
  · Sàn desktop (`.flb data-beam="strip"`, hộp trùm đường kẻ ±10 px từ 1.5.1): viền nền Lá 45 % kẻ từ giữa thông báo ra · tia Acid trái / Bạc hà
  phải 380 px/s, đuôi 150, lượt 0,9 s + 4,5 s (sàn rất rộng → phía đó tắt dần 7,1–7,85 s) · hồ sáng `.flp` (2 radial-gradient khớp bình
  phương tối thiểu với quầng 640 × 128 + lõi, nhoè 36 — sai số trung bình 0,2 %) nằm trong `#app` TRƯỚC `<main>` → dưới nội dung trang,
  tâm ở mép trên sàn (1.5.0 giữa thông báo → 1.5.1 trên cụm nút), neo đáy. 14 Web Animations.
  · Vòng đời giữ của 1.4.0: vẽ lại đúng chỗ → chạy tiếp từ đúng mốc (`.bm-now`), chữ mờ vào (`.swap`); mới thêm: đã đứng tĩnh mà chữ đổi
  (thông báo mới) → bật lại từ đầu; đổi cỡ → setKeyframes, đồng hồ giữ nguyên; huỷ sạch khi gỡ (cả hồ sáng nằm ngoài sàn).
  · Không filter / mix-blend-mode / @property / stroke-dashoffset (Figma ghi dashoffset + drop-shadow: vẽ lại mỗi khung). Bỏ
  `licenses/border-beam.txt` (không còn dùng màu / mã của gói). Loại B chờ chủ studio xem trên iPhone thật (máy cloud không tải được WebKit):
  độ đậm hào quang trên mobile, bóng phát sáng, tốc độ tia sàn.
  · Rà soát độc lập (agent riêng, 2 vòng) → đã sửa: WebKit cũ bỏ qua `iterationStart` trên compositor (hai nguồn sáng sẽ chồng nhau trên
  iPhone) → pha nằm sẵn trong keyframe, MỌI animation cùng timing {24 s, 1 lượt}; dải sàn so "thông báo đổi chưa" theo chữ thông báo trên
  sàn; hồ sáng chỉ vẽ nửa trên (clip-path) + tắt dần 160 ms khi dải bị gỡ; hào quang gộp 2 mặt nạ + opacity vào một lớp.
  · Đo (Chromium headless, swiftshader = vẽ bằng CPU): 0 Paint; khi hào quang chạy ~36 khung/s ở mobile 3× (1.4.0 ~54) vì cả vùng hào quang
  ghép lại mỗi khung — trên GPU thật không đáng kể, và hết 24 s thì 0 chi phí (1.4.0 chạy vô hạn). Test `ui_notice` 110 · `ui_duo` 48
  (đủ bộ test PASS 21/10 16:05).
- **1.4.0 (20/10)** — tia viền chỉ compositor (thay CSS sinh từ gói 1.3.x: `@property` vẽ lại mỗi khung, ~22 khung/s) · mặt thẻ thống nhất
  (`.mnt` = `.prl`, `pcIn`): nền Giấy 2, KHÔNG viền Mực ở mọi trạng thái (cảnh báo nhận ra bằng icon Mực), bo 4, icon ghép, chữ 16 ở x = 46;
  mobile thẻ có giờ (.w): tiêu đề dòng 1, giờ + nhãn dòng 2 (mono); rê chuột: lớp phủ `.bm-hv`, bấm lún .985. `.sig-in` / B0B nhìn thẻ giữ
  như 1.2.1 (chỉ #floor .nt · #mNote .mnt).
- **1.2.0 (chủ studio 19/10)**: (1) từ chối lời mời → người mời thấy "<tên> đã từ chối tham gia" + nút "Mời bạn khác" (bảng Tập đôi +
  dòng Tập đôi trên phiếu, bấm mở thẳng phần chọn bạn) · (2) thẻ thông báo "tín hiệu đến" (thay bằng tia viền ở 1.3.x → 1.4.0);
  B0B quay nhìn thẻ mới · (3) **kênh live mức 1**: WebSocket vào DO (`worker/src/live.js`), bảng tự cập nhật ~1 s
  sau mỗi lượt đặt / đổi / mời của người khác (sửa tay trên sheet ≤ 1 phút), ô đang chọn bị lấy → báo trước khi bấm, B0B nhìn quanh +
  "N người đang xem" (ẩn danh, theo mã máy). Trang chỉ nối từ booking.b0dy.studio. Chi phí Cloudflare (bảng giá 19/10): mở kết nối =
  1 request, tin gửi đi miễn phí, tin nhận 20:1 — vài chục khách nằm gọn trong 1 triệu request / 400.000 GB-s có sẵn của gói Paid.
- **1.1.0 (chủ studio chốt 19/10)**: ô X không chữ (= coach không nhận vì đã bận), ô xám giữ như cũ, chú thích luôn có mục xám khi bảng
  có ô xám. Giờ / ngày coach nhận khách = tab `Lịch coach` (713, file Lịch tập tuần): ô tick từng giờ × T2–CN, ô ngoài lịch xám
  "Coach nghỉ", ngày nghỉ trọn ngày = một khối cả cột; CN đặt được nếu coach tick. Tab tạo 19/10, **mặc định = luật cũ** (T2–T7 đủ,
  CN trống) → hội viên chưa thấy gì khác cho tới khi chủ studio sửa ô tick (hiệu lực sau 1–2 phút). `Bảng lịch tập` dựng lại 19/10:
  7 cột + hàng CN ở "Theo coach" + ô H2 "Xem tuần" (đọc ngược: 122 buổi · 46 hội viên · 0 khung đầy · 10 chưa đặt, giống trước khi dựng).
- **Sức chứa 5 suất / khung** (5 coach: 5 khách 1:1 hay 10 khách 1:2) — ô dữ liệu BA `' ⚙️ 2'!C27` (đổi 18/10), không phải mã;
  `LT.CAP` = 4 chỉ là dự phòng khi không đọc được ô đó. Thế giới giả `?qc` vẫn sức chứa 4 (`qc.js` · cfg + BUSY).
- **`Sổ đặt lịch` tuần 43 (19–24/10) là dữ liệu MÔ PHỎNG**: 120 dòng, Mã yêu cầu `mophong43-001…046`, ghi chú "Mô phỏng · …"
  (tên ngắn trên các dòng này còn kiểu cũ). Xoá trước khi dùng thật. Khôi phục bản trước: Lịch sử phiên bản (trước 17:19 18/10).
- Chủ studio đã quyết (18/10): giữ tối thiểu 2 buổi; buổi 1:2 lẻ giờ cao điểm: chưa làm, đo sau tuần 44. Tìm tên không đổi
  (gõ tên đệm hiện tắt vẫn ra). Khách 1:2 của Lâm → Ngọc: chủ studio tự đổi trong BA. Tuần 44 chạy thử nội bộ, ra mắt chính thức tháng 11.
- **Apps Script dự phòng V38** (22/10 19:34, chủ studio "sửa cả appscript, không cần hỏi tôi duyệt" — từ 31/10 là **V40**, mục 1.7.0): project "B0DY Booking API"
  (`1QjIkBPOj3s7DiJF2iFNDAmcBZxi8m7qBVgPLSfXg9juzaxy3daCZ2jRe`), tệp LichTuan.gs = repo `8db2ac5` (SHA-256 `6cf7706f…`, đọc lại sau khi
  tải lại trình soạn thảo; Code.gs · Discord.gs không đổi; 0 tên hàm trùng). Deployment **"Lich tap tuan (booking.b0dy.studio) - luat 12/24 gio,
  22/10"** giữ ID `AKfycbxyoH2Ipok…qGYnqdA` (V37 19:31 lỡ để trống mô tả → V38 cùng mã, có tên). Deployment tập thử "V35 cot Ghi chu…"
  (`AKfycbxiZL…`) vẫn Version 35. Kiểm (chỉ đọc, từ tab booking.b0dy.studio): `lt_find` 'zqxj' → `results: []` không còn `need` (V36 trả
  `need: 2`) · `lt_boot` tuần 43 7 ngày. Trang vẫn chạy Worker; chỉ chuyển sang Apps Script khi Worker hỏng hẳn (mục Máy chủ).

