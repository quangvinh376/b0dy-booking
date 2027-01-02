/* =====================================================================
   Cửa sổ khách chấm điểm coach (cuối năm) — mỗi khách một phiếu, hỏi tới khi khách chấm. Chủ studio chọn phương án E + duyệt câu chữ 31/12.
   app.js quyết định LÚC NÀO mở (máy chủ trả `ye` trong lt_pace) và gửi điểm; tệp này chỉ dựng cửa sổ và chuyển động.
     window.CHAM.open({coach: 'Mai', call: 'Minh Anh', b0b: true, onScore(a, b), onClose()}) → {el, close(now), size()}
   Bốn màn: 1 mở · 2 câu 1 (cam) · 3 câu 2 (giấy) · 4 cảm ơn (acid). B0B chính là núm kéo: lăn thật theo ngón tay (góc = quãng đường ÷ bán kính),
   thả tay thì về đúng số nguyên gần nhất và đứng thẳng lại. Chưa kéo thì chưa có điểm nào chọn sẵn (không mớm điểm cho khách).
   Với khách đây thuần tuý là đánh giá coach: KHÔNG nhắc giải thưởng hay lễ trao giải.
   ===================================================================== */
(function () {
  'use strict';
  var RMQ = window.matchMedia('(prefers-reduced-motion: reduce)'), NB = '\u00a0', FAR = 2e9;
  var COL = { 1: '#2A1FA8', 2: '#FF5B1A', 3: '#FAFAFA', 4: '#D4FF00' };
  /* năm mức điểm: 1–2 · 3–4 · 5–6 · 7–8 · 9–10 */
  var MOOD = ['worry', 'doubt', 'observe', 'curious', 'proud'];
  var SAY = [null, [
    '{c} chưa tạo được nhiều động lực cho_bạn.\nCảm ơn bạn đã nói thật nhé.',
    'Cũng có đôi lúc, nhưng phần lớn\nvẫn là bạn tự nhắc mình đi_tập.',
    'Nhờ có {c}, bạn cũng chịu khó\nđi tập hơn trước rồi.',
    'Những hôm ngại đi tập, nhờ có {c}\nmà bạn vẫn có mặt ở phòng tập đấy.',
    'Được tập cùng {c},\nbạn chẳng muốn bỏ lỡ buổi nào.'
  ], [
    'Bạn chưa thấy mình khỏe lên mấy.\nCảm ơn bạn đã nói thật nhé.',
    'Có khỏe lên một chút, nhưng bạn vẫn\nmong được nhiều hơn thế.',
    'Khỏe lên kha khá rồi, leo cầu thang\ncũng đỡ mệt hơn trước.',
    'Khỏe lên trông thấy. Mức tạ hồi mới tập\ngiờ chắc chỉ để khởi động thôi.',
    'Khỏe hơn hẳn hồi mới tập.\nĐến bạn cũng phải bất ngờ về chính_mình.'
  ]];
  var ASK = 'Bạn kéo mình tới số điểm\nbạn thấy đúng nhé.';
  var QUES = [null, ['Coach {c} có tạo được', 'động lực để bạn đi tập', 'đều đặn không?'], ['Từ hồi tập cùng {c},', 'bạn thấy mình khỏe lên', 'nhiều không?']];

  function rm() { return RMQ.matches; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function lines(a, cls, d0) { return a.map(function (t, i) { return '<span class="' + cls + ' d' + (d0 + i) + '">' + esc(t) + '</span>'; }).join(''); }
  /* lò xo tới hạn: tới đích êm, không vọt, đúng với mọi nhịp khung */
  function spring(s, to, dt, w) { var x = s.x - to, e = Math.exp(-w * dt), a = s.v + w * x; s.x = to + (x + a * dt) * e; s.v = (s.v - w * a * dt) * e; }

  function open(o) {
    var C = String(o.coach), N = String(o.call || '').replace(/ /g, NB), DEAD = false, SC = 0, BUSY = false, K = 1, T = [];
    var fill = function (t) { return t.replace(/\{c\}/g, C).replace(/_/g, NB); };
    var score = [0, 0, 0], big = null, thumb = null, Q = null;

    var el = document.createElement('section');
    el.className = 'yc'; el.id = 'yc'; el.dataset.m = '1';
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'ycT');
    el.innerHTML = '<div class="yc-bars" aria-hidden="true"><i></i><i></i><i></i><i></i></div><span class="yc-lb"></span>' +
      '<button class="yc-x" type="button" aria-label="Đóng"><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M0 0L12 12M12 0L0 12"/></svg></button>' +
      '<div class="yc-w" aria-hidden="true"></div><p class="sr" aria-live="polite"></p>';
    var bars = el.querySelectorAll('.yc-bars i'), lab = el.querySelector('.yc-lb'), wipe = el.querySelector('.yc-w'), live = el.querySelector('p.sr');
    function later(fn, ms) { T.push(setTimeout(function () { if (!DEAD) fn(); }, ms)); }

    /* ---------- cỡ: 369 × 756, thu nhỏ đều khi màn thấp hoặc hẹp; điện thoại rộng hơn thì khung rộng theo ---------- */
    function size() {
      if (DEAD) return;
      var pr = getComputedStyle(probe), vw = window.innerWidth, vh = window.innerHeight, st = parseFloat(pr.paddingTop) || 0, sb = parseFloat(pr.paddingBottom) || 0;
      var ls = vh < 480 && vw > vh * 1.25, availH = vh - Math.max(12, st) - Math.max(12, sb), W, H;
      if (ls) { W = Math.min(vw - 24 - 2 * Math.max(parseFloat(pr.paddingLeft) || 0, parseFloat(pr.paddingRight) || 0), 760); H = Math.min(availH, 420); K = Math.min(H / 420, W / 700); }
      else { W = Math.min(vw - 24, vw < 600 ? 420 : 369); H = Math.min(availH, 756 * W / 369); if (vw >= 600) W = Math.min(W, Math.max(320, 369 * H / 756)); K = Math.min(W / 369, H / 756); }
      W = Math.round(W); H = Math.round(H);
      el.classList.toggle('ls', ls);
      el.style.setProperty('--k', K.toFixed(4) + 'px');
      el.style.width = W + 'px'; el.style.height = H + 'px';
      el.style.left = Math.round((vw - W) / 2) + 'px';
      el.style.top = Math.round(Math.max(st, 12) + (availH - H) / 2) + 'px';
      fit(); if (Q) Q.size();
    }
    /* tên dài hơn "Mai" / "Minh Anh": cả khối chữ co lại vừa bề ngang, không bao giờ xuống dòng giữa chừng */
    function fit() {
      Array.prototype.forEach.call(el.querySelectorAll('.yc-t,.yc-q'), function (h) {
        h.style.setProperty('--f', '1');
        var room = (el.classList.contains('ls') ? el.clientWidth / 2 - 24 * K : el.clientWidth - 38 * K), w = h.offsetWidth;   /* khối co theo dòng dài nhất */
        if (w > room) h.style.setProperty('--f', (Math.floor(room / w * 1000) / 1000).toFixed(3));
      });
    }

    /* ---------- B0B ---------- */
    function mount(host, op) {
      if (o.b0b && window.B0B && typeof window.B0B.mount === 'function') try { return window.B0B.mount(host, Object.assign({ actor: true, track: false, floor: false }, op)); } catch (e) { /* xuống ảnh */ }
      host.innerHTML = '<img alt="" src="img/b0b-' + (op.mood === 'glad' ? 'chao' : 'quan-sat') + '.webp" decoding="async">';
      return null;
    }
    function bob(b, fn, a, c, d) { if (b) try { b[fn](a, c, d); } catch (e) { /* B0B không bao giờ được chặn khách chấm điểm */ } }
    var bigHost = document.createElement('div'); bigHost.className = 'yc-bob p'; bigHost.setAttribute('aria-hidden', 'true');
    var thHost = document.createElement('div'); thHost.className = 'yc-th'; thHost.setAttribute('aria-hidden', 'true'); thHost.appendChild(document.createElement('div'));

    /* ---------- dựng màn ---------- */
    function paint(n) {
      var old = el.querySelector('.yc-s'), s = document.createElement('div'), h, b;
      if (Q) { Q.stop(); Q = null; }
      SC = n; s.className = 'yc-s'; s.dataset.s = n;
      if (n === 1) s.innerHTML = '<h2 class="yc-t" id="ycT" tabindex="-1">' + lines(['Bạn thấy', 'coach' + NB + C, 'thế nào?'], 'r', 1) + '</h2>' +
        '<p class="yc-tx">' + lines(['Mình chỉ có hai câu hỏi thôi.', 'Bạn cứ chấm thật lòng nhé,', 'mình không mách coach đâu hihi.'], 'u', 4) + '</p>' +
        '<button class="yc-b u d6" type="button">Chấm điểm luôn</button>';
      else if (n === 4) s.innerHTML = '<h2 class="yc-t" id="ycT" tabindex="-1">' + lines(['Cảm ơn', N, 'rất nhiều!'].filter(Boolean), 'r', 1) + '</h2>' +
        '<p class="yc-tx u d5">' + ['Điểm của bạn được tính chung', 'với điểm của các khách khác, nên ' + C, 'không biết bạn đã chấm bao nhiêu đâu.'].map(esc).join('<br>') + '</p>' +
        '<button class="yc-b u d6" type="button">Về trang đặt lịch</button>';
      else s.innerHTML = '<h2 class="yc-q" id="ycT" tabindex="-1">' + lines(QUES[n - 1].map(fill), 'u', 1) + '</h2>' +
        '<div class="yc-no r d3" aria-hidden="true"><b>?</b></div><div class="yc-of" aria-hidden="true"><span class="f d5">/ 10</span></div>' +
        '<p class="yc-re" aria-hidden="true"></p>' +
        '<div class="yc-sl"><div class="yc-tr l d3" aria-hidden="true"><i></i></div><input type="range" min="1" max="10" step="1" value="5" aria-labelledby="ycT" aria-valuetext="Chưa chấm. Kéo sang trái hoặc phải để chọn từ 1 tới 10."></div>' +
        '<span class="yc-lo f d5" aria-hidden="true">1</span><span class="yc-hi f d5" aria-hidden="true">10</span>' +
        '<button class="yc-b u d6" type="button" aria-disabled="true">Chốt điểm</button>';
      if (old) old.remove();
      el.insertBefore(s, wipe);
      el.dataset.m = n;
      lab.textContent = ['', 'Đánh giá coach', 'Câu 1 / 2', 'Câu 2 / 2', ''][n];
      Array.prototype.forEach.call(bars, function (x, i) { x.classList.toggle('on', i < n); });
      b = s.querySelector('.yc-b');
      if (n === 1 || n === 4) {
        s.insertBefore(bigHost, b);
        if (n === 4) { bob(big, 'skin', 'matte'); bob(big, 'mood', 'glad'); bob(big, 'look', null); if (!big) bigHost.firstChild.src = 'img/b0b-chao.webp'; bob(big, 'resume'); later(function () { bob(big, 'react', 'hello'); }, rm() ? 0 : 900); }
      } else { bob(big, 'pause'); Q = question(n - 1, s, b); }
      b.addEventListener('click', function () { next(n); });
      fit(); if (Q) Q.size();
      h = s.querySelector('h2'); setTimeout(function () { if (!DEAD && SC === n) try { h.focus({ preventScroll: true }); } catch (e) { h.focus(); } }, n === 1 ? 40 : 0);
    }
    function next(n) {
      if (BUSY || DEAD || SC !== n) return;
      if (n === 4) { close(); return; }
      if (n > 1 && !score[n - 1]) { Q.nudge(); return; }
      if (n === 3) try { o.onScore(score[1], score[2]); } catch (e) { /* gửi điểm là việc của trang, không chặn màn cảm ơn */ }
      if (rm()) { paint(n + 1); return; }
      BUSY = true;
      if (n === 1) bob(big, 'react', 'nod');
      if (Q) Q.lock();
      wipe.style.background = COL[n + 1]; wipe.classList.remove('go'); void wipe.offsetWidth; wipe.classList.add('go');
      later(function () { paint(n + 1); wipe.classList.remove('go'); }, 290);
      later(function () { BUSY = false; }, 480);
    }

    /* ---------- thang điểm: B0B là núm kéo ---------- */
    function question(q, root, btn) {
      var sl = root.querySelector('.yc-sl'), fi = root.querySelector('.yc-tr i'), inp = root.querySelector('input'), no = root.querySelector('.yc-no'), of = root.querySelector('.yc-of'), re = root.querySelector('.yc-re');
      var val = 0, band = -1, wd = {}, ghost = null, L = 0, R = 1, lock = false, stopped = false;
      var p = { x: rm() ? .5 : -.42, v: 0 }, off = { x: 0, v: 0 }, to = .5, offTo = null, drag = null, raf = 0, last = 0, warm = false, seen = -1;
      var face = thHost.firstChild;
      sl.appendChild(thHost);
      bob(thumb, 'mood', 'observe'); bob(thumb, 'spin', 0); bob(thumb, 'resume');
      setSay(ASK);
      if (!rm()) re.classList.add('u', 'd4');

      function roll(x) { return x * L / R * 180 / Math.PI; }                    /* lăn không trượt: cung = quãng đường */
      function put() {
        thHost.style.transform = 'translate3d(' + (p.x * L).toFixed(2) + 'px,0,0)';
        fi.style.transform = val ? 'translateX(' + ((clamp((p.x * L + R) / (L + 2 * R), 0, 1) - 1) * 100).toFixed(3) + '%)' : '';
        if (!rm()) { var a = roll(p.x) + off.x; if (thumb) bob(thumb, 'spin', a); else face.style.rotate = a.toFixed(1) + 'deg'; }
      }
      function tick(t) {
        raf = 0; if (stopped) return;
        var dt = Math.min(.05, last ? (t - last) / 1000 : .016); last = t;
        if (drag) { p.v = 0; p.x += (to - p.x) * (1 - Math.exp(-dt * 60)); if (Math.abs(to - p.x) * L < .1) p.x = to; }    /* bám sát ngón tay, chỉ gọt răng cưa của cảm ứng 60 Hz */
        else spring(p, to, dt, warm ? 15 : 5.2);
        if (offTo !== null) spring(off, offTo, dt, 9);
        put();
        var rest = !drag && Math.abs(to - p.x) * L < .05 && Math.abs(p.v) * L < 1 && (offTo === null || (Math.abs(off.x - offTo) < .1 && Math.abs(off.v) < 1));
        if (rest) { p.x = to; p.v = 0; if (offTo !== null) { off.x = offTo % 360; off.v = 0; offTo = null; } put(); last = 0; return; }
        raf = requestAnimationFrame(tick);
      }
      function run() { if (rm()) { p.x = to; put(); return; } if (!raf && !stopped) raf = requestAnimationFrame(tick); }
      /* đích mới: chọn trước góc sao cho tới nơi thì B0B đứng thẳng */
      function goTo(x) { to = clamp(x, 0, 1); var r = roll(to) + off.x; off.v = 0; offTo = off.x + (Math.round(r / 360) * 360 - r); run(); }

      function setSay(t) {
        re.classList.remove('fl'); re.textContent = t;
        if (re.offsetHeight > parseFloat(getComputedStyle(re).lineHeight) * 2.2) re.classList.add('fl');   /* tên dài làm dòng tràn: bỏ ngắt dòng cố định, để tự xuống dòng */
      }
      function setVal(v, quiet) {
        if (v === val) return;
        var up = v > val, first = !val, cur = no.querySelector('b:not([data-g])'), nw, b = Math.floor((v - 1) / 2);
        val = v; score[q] = v; inp.value = v;
        if (ghost) { ghost.remove(); ghost = null; }
        if (!rm() && cur.animate) {
          nw = document.createElement('b'); nw.textContent = v; no.appendChild(nw);
          cur.dataset.g = '1'; ghost = cur;
          var g = cur, d = first ? 0 : up ? 1 : -1;
          g.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateY(' + (-9 * d) + '%)', opacity: 0 }], { duration: 110, easing: 'ease-out', fill: 'forwards' }).onfinish = function () { g.remove(); if (ghost === g) ghost = null; };
          nw.animate([{ transform: first ? 'scale(.94)' : 'translateY(' + (12 * d) + '%)', opacity: first ? 0 : .2 }, { transform: 'none', opacity: 1 }], { duration: first ? 260 : 190, easing: 'cubic-bezier(.2,0,0,1)' });
        } else cur.textContent = v;
        place();
        btn.textContent = 'Chốt ' + v + ' điểm'; if (first) btn.setAttribute('aria-disabled', 'false');
        var say = fill(SAY[q][b]);
        if (b !== band) { band = b; re.classList.remove('yc-nw', 'u', 'd4'); setSay(say); void re.offsetWidth; re.classList.add('yc-nw'); bob(thumb, 'mood', MOOD[b]); }
        inp.setAttribute('aria-valuetext', v + ' trên 10. ' + say.replace(/\s+/g, ' '));
        if (!quiet) bob(thumb, 'attend', no, 700, 4);
      }
      function place() { of.style.transform = 'translateX(' + ((wd[val || '?'] || 0) + 11 * K).toFixed(1) + 'px)'; }
      function size() {
        L = sl.clientWidth - thHost.offsetWidth; R = thHost.offsetWidth / 2;
        var m = document.createElement('b'); m.className = 'yc-m'; m.style.visibility = 'hidden'; no.appendChild(m);
        ['?', 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].forEach(function (x) { m.textContent = x; wd[x] = m.getBoundingClientRect().width; });
        m.remove();
        of.style.transition = 'none'; place(); void of.offsetWidth; of.style.transition = '';
        put();
      }

      function at(cx) { var r = sl.getBoundingClientRect(); return (cx - r.left - R) / L; }
      function pick(x) { var s = clamp(x, 0, 1) * 9; if (!val || Math.abs(s - (val - 1)) > .56) setVal(Math.round(s) + 1); }      /* ,56: đứng giữa hai số không nhấp nháy */
      function down(e) {
        if (lock || BUSY || drag || (e.button && e.pointerType === 'mouse')) return;
        e.preventDefault(); warm = true;
        try { sl.setPointerCapture(e.pointerId); } catch (x) { /* con trỏ đã nhả */ }
        var r = thHost.getBoundingClientRect(), on = Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2)) <= r.width * .62;
        drag = { id: e.pointerId, dx: on ? p.x - at(e.clientX) : 0, x0: e.clientX, on: on, moved: false };
        offTo = null; off.v = 0;
        if (on) { to = p.x; thHost.classList.add('gr'); } else { to = clamp(at(e.clientX), 0, 1); pick(to); drag = null; tap = e.pointerId; goTo((val - 1) / 9); }
        run();
      }
      var tap = null;      /* chạm vào thanh: B0B lăn tới đó; vẫn giữ tay kéo tiếp thì bám tay luôn */
      function move(e) {
        if (lock) return;
        if (!drag && tap === e.pointerId && Math.abs(at(e.clientX) - to) * L > 6) { drag = { id: tap, dx: 0, x0: e.clientX, on: false, moved: true }; tap = null; offTo = null; off.v = 0; thHost.classList.add('gr'); }
        if (!drag || drag.id !== e.pointerId) return;
        if (!drag.moved) { if (Math.abs(e.clientX - drag.x0) < 3) return; drag.moved = true; }
        to = clamp(at(e.clientX) + drag.dx, 0, 1); pick(to); run();
      }
      function up(e) {
        if (tap === e.pointerId) tap = null;
        if (!drag || drag.id !== e.pointerId) return;
        var d = drag; drag = null; thHost.classList.remove('gr');
        if (!d.moved) { bob(thumb, 'react', val ? 'hello' : 'wiggle'); goTo(val ? (val - 1) / 9 : .5); return; }     /* chỉ chạm vào B0B: chưa phải chấm điểm */
        settle();
      }
      function settle() {
        goTo((val - 1) / 9);
        live.textContent = '';
        if (seen !== val) { seen = val; bob(thumb, 'react', val >= 9 ? 'hello' : val <= 2 ? 'sigh' : 'count'); }
      }
      sl.addEventListener('pointerdown', down); sl.addEventListener('pointermove', move); sl.addEventListener('pointerup', up); sl.addEventListener('pointercancel', up);
      inp.addEventListener('input', function () { if (lock) { inp.value = val || 5; return; } warm = true; setVal(+inp.value); goTo((val - 1) / 9); });      /* bàn phím · VoiceOver */

      if (!rm()) later(function () { if (Q && Q.root === root) { goTo(.5); later(hint, 2600); } }, 260);
      else run();
      /* khách chưa biết B0B kéo được: nhích sang hai bên một lần */
      function hint() { if (stopped || warm || val) return; bob(thumb, 'look', .7, 0, 420); goTo(.56); later(function () { if (stopped || warm || val) return; bob(thumb, 'look', -.7, 0, 420); goTo(.44); later(function () { if (!stopped && !warm && !val) { goTo(.5); bob(thumb, 'look', 0, -.5, 1200); } }, 420); }, 420); }
      return {
        root: root, size: size,
        lock: function () { lock = true; inp.disabled = true; },
        stop: function () { stopped = true; if (raf) cancelAnimationFrame(raf); raf = 0; bob(thumb, 'pause'); },
        nudge: function () { warm = false; bob(thumb, 'react', 'wiggle'); re.classList.remove('yc-nw', 'u', 'd4'); void re.offsetWidth; re.classList.add('yc-nw'); live.textContent = ''; live.textContent = ASK.replace(/\s+/g, ' '); },
        val: function () { return val; }
      };
    }

    /* ---------- mở · đóng ---------- */
    var probe = document.createElement('div'); probe.className = 'yc-p'; document.body.appendChild(probe);
    function close(now) {
      if (DEAD) return; DEAD = true;
      T.forEach(clearTimeout); if (Q) Q.stop();
      window.removeEventListener('resize', size); probe.remove();
      el.classList.remove('on'); el.classList.add('off');
      var end = function () { [big, thumb].forEach(function (b) { bob(b, 'destroy'); }); el.remove(); };
      if (now || rm()) end(); else setTimeout(end, 280);
      try { o.onClose(); } catch (e) { /* bỏ qua */ }
    }
    el.querySelector('.yc-x').addEventListener('click', function () { close(); });
    document.body.appendChild(el);
    size(); paint(1);
    big = mount(bigHost, { mood: 'observe', skin: 'paper' });
    bob(big, 'look', 0, -1, FAR);                                                  /* nhìn lên câu hỏi */
    window.addEventListener('resize', size);
    void el.offsetWidth; el.classList.add('on');
    later(function () { thumb = mount(thHost.firstChild, { mood: 'observe', skin: 'matte' }); bob(thumb, 'pause'); if (Q) { bob(thumb, 'resume'); Q.size(); } }, rm() ? 0 : 1300);      /* dựng núm sau khi màn mở đã vào xong */
    /* lâu lâu liếc xuống nút rồi lại nhìn lên */
    (function peek(ms) { later(function () { if (SC !== 1) return; bob(big, 'attend', el.querySelector('.yc-b'), 1000, 5); peek(7000); }, ms); })(4200);
    return { el: el, size: size, close: close, state: function () { return { s: SC, k: K, score: score.slice(1), busy: BUSY, val: Q ? Q.val() : 0 }; } };
  }
  window.CHAM = { open: open };
})();
