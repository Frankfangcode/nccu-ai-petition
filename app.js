(() => {
  'use strict';
  const cfg = window.PETITION;
  const $ = id => document.getElementById(id);
  const steps = { info: $('step-info'), sign: $('step-sign'), done: $('step-done') };
  const fields = ['name', 'sid', 'dept', 'email', 'phone'];
  const INK = '#1e36d4', YOU = '#ffe04a', PRINT = '#16248f';
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const data = {};
  let step = 'info';
  // 同一次填寫共用一個代碼：網路斷線重按送出時，不會被當成重複簽署
  const token = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2);

  /* ================= 筆：海報上的字跡和簽名區用同一支筆畫 ================= */
  const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  function paint(c, s, color, from) {
    c.strokeStyle = c.fillStyle = color; c.lineCap = c.lineJoin = 'round';
    if (s.length === 1) { c.beginPath(); c.arc(s[0].x, s[0].y, s[0].r * 1.2, 0, 7); c.fill(); return; }
    for (let i = Math.max(1, from || 1); i < s.length; i++) {
      const p = s[i - 1], q = s[i], a = i === 1 ? p : mid(s[i - 2], p), b = i === s.length - 1 ? q : mid(p, q);
      c.lineWidth = p.r + q.r;
      c.beginPath(); c.moveTo(a.x, a.y); c.quadraticCurveTo(p.x, p.y, b.x, b.y); c.stroke();
    }
  }

  /* ================= 海報：30 筆字跡排成「AI.」，照筆順一筆一筆寫 =================
     A 的左腿、右腿、橫線共 20 筆，I 9 筆，句點 1 筆，剛好是 30 人 */
  const PITCH = .56, COLS = 7.95, ROWS = 8 * PITCH + .6;
  const slots = (() => {
    const off = r => .5 + (r - 1) * .245, mid = 2.7, out = [[mid, 0]];
    for (let r = 1; r <= 8; r++) out.push([mid - off(r), r]);
    for (let r = 1; r <= 8; r++) out.push([mid + off(r), r]);
    for (const k of [-1, 0, 1]) out.push([mid + k * off(6) / 2, 6]);
    for (let r = 0; r <= 8; r++) out.push([6.35, r]);
    out.push([7.42, 8]);
    return out;
  })();
  const tight = i => i >= 17 && i <= 19 ? .84 : 1; // 橫線中間三筆比較擠，縮小一點
  const wall = $('wall'), marks = $('marks'), next = $('next');
  let cell = 0, count = null, mine = null, raf = 0;

  /* 把控制點連成順的筆畫，轉彎慢、直線快，所以粗細會變 */
  function curve(ctrl) {
    const out = [], P = i => ctrl[Math.max(0, Math.min(ctrl.length - 1, i))];
    for (let i = 0; i < ctrl.length - 1; i++) {
      const [a, b, c, d] = [P(i - 1), P(i), P(i + 1), P(i + 2)], n = Math.max(5, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / .022));
      for (let k = i ? 1 : 0; k <= n; k++) {
        const t = k / n, t2 = t * t, t3 = t2 * t;
        const f = j => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t3);
        out.push({ x: f(0), y: f(1) });
      }
    }
    const n = out.length;
    out.forEach((p, i) => {
      const q = out[Math.min(n - 1, i + 2)], o = out[Math.max(0, i - 2)], turn = Math.abs(Math.atan2((p.x - o.x) * (q.y - p.y) - (p.y - o.y) * (q.x - p.x), (p.x - o.x) * (q.x - p.x) + (p.y - o.y) * (q.y - p.y)));
      p.r = .024 + Math.min(.011, turn * .02) - (i > n - 6 ? (i - n + 6) * .002 : 0);
    });
    return out;
  }
  /* 每個位置一筆自己的字跡：兩三團草書連筆。形狀是程式畫的，不是任何人的真簽名 */
  const knots = [
    [[-1, -.17], [.7, -.22], [-.55, -.03], [.75, -.06], [-.35, .19], [1, .1]],
    [[-.8, -.2], [.7, -.21], [-.05, -.06], [.12, .2], [-.6, .13], [-.3, -.02], [1, -.04]],
    [[-.7, -.17], [-.62, .15], [-.5, -.13], [.75, -.19], [.5, .12], [-.4, .15], [1.05, .12]],
    [[.15, -.26], [-.35, -.02], [-1, .2], [-.15, -.04], [.4, .1], [1.1, .19]],
    [[-.05, -.25], [-.75, .09], [.45, .21], [.5, -.12], [-.7, .2], [-.9, -.03], [1.1, -.06]],
    [[-.8, .06], [.05, -.27], [-.2, -.12], [-.05, .22], [.45, .02], [.6, .13], [1.1, .02]],
    [[-1, -.08], [-.55, .16], [-.15, -.2], [.12, .15], [.5, -.12], [.7, .1], [1.1, -.02]],
    [[-.9, -.14], [.3, -.2], [.75, -.02], [-.1, .08], [-.75, .2], [.1, -.02], [1.1, .16]]
  ];
  function scribble(k) {
    let s = (k * 7919 + 4243) % 233280;
    const rnd = (a, b) => { s = (s * 9301 + 49297) % 233280; return a + (b - a) * s / 233280; };
    for (let i = 0; i < 6; i++) rnd(0, 1);
    const n = k % 4 === 2 ? 2 : 3, w = n === 2 ? .2 : .135, out = [];
    let q = Math.floor(rnd(0, knots.length));
    for (let i = 0; i < n; i++) {
      const cx = n === 2 ? -.25 + i * .47 : -.33 + i * .325, tall = rnd(.86, 1.12) * (i ? .94 : 1.06), lean = rnd(.04, .12);
      let c = knots[q].map(([x, y]) => [cx + x * w + rnd(-.012, .012) - y * lean, y * tall + rnd(-.014, .014)]);
      const last = out[out.length - 1];
      // 有時候跟前一團連在一起寫
      if (last && rnd(0, 1) < .55) out[out.length - 1] = last.concat(c); else out.push(c);
      q = (q + 1 + Math.floor(rnd(0, knots.length - 1))) % knots.length;
    }
    if (k % 6 === 4) out.push([[.4, .23], [-.05, .235], [-.4, .27]]);
    else if (k % 5 === 3) { const l = out[out.length - 1]; l.push([.42, rnd(-.02, .06)], [.52, rnd(-.12, -.04)]); }
    return out.map(curve);
  }
  const shapes = slots.map((_, i) => scribble(i));
  const at = i => ({ x: (slots[i][0]) * cell, y: (slots[i][1] * PITCH + .3) * cell });
  function stamp(c, i, color, o = {}) {
    const p = at(i), size = (o.size || 1) * tight(i), bold = (o.bold || 1) / tight(i);
    c.save(); c.translate(o.x == null ? p.x : o.x, o.y == null ? p.y : o.y); c.rotate(((i * 37) % 9 - 4) * .012);
    let left = o.upto == null ? Infinity : o.upto;
    for (const st of shapes[i]) {
      if (left <= 0) break;
      const pts = st.slice(0, Math.max(1, Math.min(st.length, left))).map(q => ({ x: q.x * cell * size, y: q.y * cell * size, r: Math.max(.55, q.r * cell * size * bold) }));
      paint(c, pts, color); left -= st.length;
    }
    c.restore();
  }
  const inkOf = i => shapes[i].reduce((n, st) => n + st.length, 0);

  function setup(canvas, w, h) {
    const d = Math.min(window.devicePixelRatio || 1, 3);
    canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
    canvas.width = Math.round(w * d); canvas.height = Math.round(h * d);
    const c = canvas.getContext('2d'); c.setTransform(d, 0, 0, d, 0, 0); return c;
  }
  function drawWall(shown) {
    const w = wall.clientWidth;
    if (!w) return;
    cell = w / COLS;
    const c = setup(marks, w, cell * ROWS), n = shown == null ? (count || 0) : shown;
    slots.forEach((_, i) => { if (mine !== i) stamp(c, i, i < n ? '#fff' : 'rgba(255,255,255,.2)', { bold: i < n ? 1.12 : .8 }); });
  }

  /* 下一個空位：黃色那一筆反覆寫給你看 */
  function inviteLoop() {
    cancelAnimationFrame(raf);
    const i = count;
    next.hidden = count == null || i >= slots.length || step === 'done';
    if (next.hidden || !cell) return;
    const w = cell * 1.5, h = cell * 1.1, c = setup(next, w, h), p = at(i), total = inkOf(i);
    next.style.left = p.x - w / 2 + 'px'; next.style.top = p.y - h / 2 + 'px';
    const draw = (upto, alpha) => { c.clearRect(0, 0, w, h); c.globalAlpha = alpha; stamp(c, i, YOU, { x: w / 2, y: h / 2, size: 1.12, bold: 1.35, upto }); c.globalAlpha = 1; };
    if (still) { draw(total, 1); return; }
    const t0 = performance.now();
    (function frame(now) {
      const t = (now - t0) % 3600, p = Math.min(1, t / 1200), e = p < .5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
      draw(Math.round(e * total), t > 3200 ? Math.max(0, 1 - (t - 3200) / 300) : 1);
      raf = requestAnimationFrame(frame);
    })(t0);
  }

  function say(n) {
    const left = cfg.goal - n;
    $('tally').textContent = !n ? `需要 ${cfg.goal} 人簽名` : left > 0 ? `已經 ${n} 人，還差 ${left} 人` : `已經 ${n} 人簽名`;
    $('rule').textContent = !n ? '才能向學校申請成立' : left > 0 ? `滿 ${cfg.goal} 人才能申請成立` : `達到 ${cfg.goal} 人門檻，還是可以加入`;
    $('you').hidden = n >= slots.length || step === 'done';
  }
  function reveal(n) {
    count = n; say(n);
    const total = Math.min(n, slots.length);
    if (still || !total) { drawWall(); inviteLoop(); return; }
    const t0 = performance.now(), gap = Math.min(45, 700 / total);
    (function frame(now) {
      const k = Math.min(total, Math.ceil((now - t0) / gap));
      drawWall(k);
      if (k < total) requestAnimationFrame(frame); else inviteLoop();
    })(t0 + 1);
  }
  new ResizeObserver(() => { drawWall(); inviteLoop(); }).observe(wall);
  document.addEventListener('visibilitychange', () => document.hidden ? cancelAnimationFrame(raf) : inviteLoop());
  if (cfg.endpoint) fetch(cfg.endpoint).then(r => r.json()).then(r => { if (r.ok && step !== 'done') reveal(r.count); }).catch(() => {});
  if (cfg.charterUrl) { $('charter-link').href = cfg.charterUrl; $('charter').hidden = false; }

  /* ================= 換步驟 ================= */
  function go(name, push) {
    step = name;
    document.documentElement.dataset.step = name;
    for (const k in steps) steps[k].hidden = k !== name;
    document.querySelector('meta[name="theme-color"]').content = name === 'sign' ? '#ffffff' : INK;
    window.scrollTo(0, 0);
    if (name === 'sign') resize();
    if (push) history.pushState({ step: name }, '');
  }
  window.addEventListener('popstate', e => {
    if (step === 'done') return;
    go(e.state && e.state.step === 'sign' && data.name ? 'sign' : 'info');
  });

  /* ================= 第一步：資料 ================= */
  $('sid').addEventListener('blur', () => {
    const v = $('sid').value.normalize('NFKC').trim();
    if (/^\d{3}[0-9a-z]{6}$/i.test(v) && !$('email').value) $('email').value = v.toLowerCase() + '@g.nccu.edu.tw';
  });
  fields.forEach(f => $(f).addEventListener('input', () => {
    const row = $(f).closest('.field');
    if (row.classList.contains('bad')) { row.classList.remove('bad'); $('info-error').textContent = ''; }
  }));
  $('years').addEventListener('change', () => { if ($('years').classList.contains('bad')) { $('years').classList.remove('bad'); $('info-error').textContent = ''; } });
  function check() {
    const v = {};
    fields.forEach(f => { v[f] = $(f).value.normalize('NFKC').trim(); });
    v.sid = v.sid.toUpperCase().replace(/\s/g, '');
    v.phone = v.phone.replace(/^\+886[\s-]?/, '0');
    v.year = steps.info.elements.year.value;
    let bad = '', msg = '';
    $('years').classList.toggle('bad', !v.year);
    if (!v.year) {
      $('info-error').textContent = '請選你申請上 AI 學程雙主修的學年度。';
      fields.forEach(f => $(f).closest('.field').classList.remove('bad'));
      $('years').querySelector('input').focus();
      return null;
    }
    if (!v.name) [bad, msg] = ['name', '請填姓名。'];
    else if (!/^\d{3}[0-9A-Z]{6}$/.test(v.sid)) [bad, msg] = ['sid', v.sid ? '學號應該是 9 碼，請再看一下。' : '請填學號。'];
    else if (!v.dept) [bad, msg] = ['dept', '請填系級，例如「資管三乙」。'];
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email)) [bad, msg] = ['email', v.email ? 'Email 格式不對，請再看一下。' : '請填 Email。'];
    fields.forEach(f => $(f).closest('.field').classList.toggle('bad', f === bad));
    $('info-error').textContent = msg;
    if (bad) { $(bad).focus(); return null; }
    return v;
  }
  steps.info.addEventListener('submit', e => {
    e.preventDefault();
    const v = check();
    if (!v) return;
    Object.assign(data, v);
    $('who').textContent = `${v.dept} ${v.name}`;
    $('sign-error').textContent = '';
    if (document.activeElement) document.activeElement.blur();
    go('sign', true);
    $('sign-title').focus({ preventScroll: true });
  });
  $('back').addEventListener('click', () => history.back());

  /* ================= 第二步：簽名 ================= */
  const canvas = $('canvas'), ctx = canvas.getContext('2d');
  let strokes = [], cur = null, w = 0, h = 0;
  function resize() {
    const r = canvas.getBoundingClientRect();
    if (!r.width) return;
    // 轉向或視窗改變時，把已經簽的筆畫等比例搬過去
    if (w && (r.width !== w || r.height !== h)) {
      const k = Math.min(r.width / w, r.height / h), dx = (r.width - w * k) / 2, dy = (r.height - h * k) / 2;
      strokes.forEach(s => s.forEach(p => { p.x = p.x * k + dx; p.y = p.y * k + dy; p.r *= k; }));
    }
    w = r.width; h = r.height;
    const d = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.round(w * d); canvas.height = Math.round(h * d);
    ctx.setTransform(d, 0, 0, d, 0, 0);
    strokes.forEach(s => paint(ctx, s, INK));
  }
  window.addEventListener('resize', () => { if (step === 'sign') resize(); });
  function point(e) {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top, t: e.timeStamp, r: 2.1 };
  }
  canvas.addEventListener('pointerdown', e => {
    if (cur || btn.classList.contains('busy') || (e.pointerType === 'mouse' && e.button !== 0)) return;
    e.preventDefault();
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* 舊瀏覽器 */ }
    cur = { id: e.pointerId, s: [point(e)] };
    strokes.push(cur.s); paint(ctx, cur.s, INK);
    $('hint').hidden = true;
  });
  canvas.addEventListener('pointermove', e => {
    if (!cur || e.pointerId !== cur.id) return;
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
    (evs.length ? evs : [e]).forEach(ev => {
      const p = point(ev), l = cur.s[cur.s.length - 1], dist = Math.hypot(p.x - l.x, p.y - l.y);
      if (dist < 1.2) return;
      // 寫得快筆畫細，寫得慢筆畫粗
      p.r = l.r * .72 + Math.max(1.2, 2.7 - dist / Math.max(1, p.t - l.t) * .9) * .28;
      cur.s.push(p); paint(ctx, cur.s, INK, cur.s.length - 1);
    });
  });
  const up = e => {
    if (!cur || e.pointerId !== cur.id) return;
    cur = null;
    $('clear').hidden = false;
    btn.disabled = inkLength() < 60;
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('touchmove', e => e.preventDefault(), { passive: false });
  const inkLength = () => strokes.reduce((n, s) => n + s.reduce((m, p, i) => i ? m + Math.hypot(p.x - s[i - 1].x, p.y - s[i - 1].y) : 0, 0), 0);
  $('clear').addEventListener('click', () => {
    strokes = []; cur = null;
    ctx.clearRect(0, 0, w, h);
    $('hint').hidden = false; $('clear').hidden = true; btn.disabled = true;
    $('sign-error').textContent = '';
  });

  function bounds() {
    const all = strokes.flat(), xs = all.map(p => p.x), ys = all.map(p => p.y);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), pad = 6 + Math.max(x1 - x0, y1 - y0) * .04;
    return { x: x0 - pad, y: y0 - pad, w: x1 - x0 + pad * 2, h: y1 - y0 + pad * 2 };
  }
  /* 裁掉空白，輸出透明底 PNG；試算表一格上限 5 萬字元，太大就縮小重出 */
  function exportSignature(color, limit, minR) {
    const b = bounds(), ink = minR ? strokes.map(q => q.map(p => ({ ...p, r: Math.max(p.r, minR) }))) : strokes;
    let max = 560, url;
    do {
      const k = Math.min(max / b.w, (max * .45) / b.h, 3), c = document.createElement('canvas');
      c.width = Math.ceil(b.w * k); c.height = Math.ceil(b.h * k);
      const g = c.getContext('2d');
      g.scale(k, k); g.translate(-b.x, -b.y);
      ink.forEach(q => paint(g, q, color));
      url = c.toDataURL('image/png');
      max *= .8;
    } while (limit && url.length > limit && max > 120);
    return url;
  }

  /* ================= 送出 ================= */
  const messages = {
    duplicate: '這個學號已經連署過了，不用再簽一次。如果不是你簽的，請跟傳連結給你的籌備同學說。',
    year: '還沒選雙主修學年度，請按「改資料」檢查。',
    sid: '學號格式不對，請按「改資料」檢查。',
    email: 'Email 格式不對，請按「改資料」檢查。',
    missing: '姓名或系級沒有填到，請按「改資料」檢查。',
    signature: '簽名沒有讀到，請重寫一次。',
    busy: '同時送出的人比較多，請過幾秒再按一次「送出連署」。',
    full: '連署名額已滿，請跟傳連結給你的籌備同學說。'
  };
  const btn = $('submit'), label = btn.querySelector('span');
  btn.addEventListener('click', async () => {
    const err = $('sign-error');
    err.textContent = '';
    if (!cfg.endpoint) { err.textContent = '連署還沒開放，請晚點再來。'; return; }
    btn.disabled = $('clear').disabled = $('back').disabled = true;
    btn.classList.add('busy'); label.textContent = '送出中';
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 45000);
    try {
      const res = await fetch(cfg.endpoint, {
        method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ ...data, sig: exportSignature(PRINT, 45000), token }), signal: stop.signal
      });
      const r = await res.json();
      if (r.ok) return finish(r);
      err.textContent = messages[r.error] || '沒有送出成功，請再按一次「送出連署」。';
    } catch (e) {
      err.textContent = '網路不穩，沒有送出成功。你的簽名還在，請再按一次「送出連署」。';
    } finally {
      clearTimeout(timer);
      btn.disabled = $('clear').disabled = $('back').disabled = false;
      btn.classList.remove('busy'); label.textContent = '送出連署';
    }
  });

  /* 簽名從簽名區原地變黃，飛進海報上自己的那一格 */
  function finish(r) {
    const b = bounds(), pr = canvas.getBoundingClientRect(), left = cfg.goal - r.count;
    const start = { x: pr.left + b.x, y: pr.top + b.y, w: b.w };
    mine = r.no <= slots.length ? r.no - 1 : null;
    count = r.count;
    $('done-title').textContent = `你是第 ${r.no} 筆`;
    $('done-more').textContent = left > 0 ? `還差 ${left} 人，幫忙把連結傳給其他雙主修同學` : '已經達到門檻，還是歡迎更多同學加入';
    $('record').textContent = `${data.name}　${data.dept}　${data.sid}`;
    history.replaceState({ step: 'done' }, '');
    go('done');
    say(r.count); drawWall(); inviteLoop();
    // 第 31 人之後，簽在「AI」右邊句點上方的空位
    const c = mine != null ? { ...at(mine), w: cell * (tight(mine) < 1 ? .82 : 1.26), h: cell * .82 } : { x: cell * 7.46, y: cell * 2.1, w: cell * .9, h: cell * 2 };
    const k = Math.min(c.w / b.w, c.h / b.h), fw = b.w * k, fh = b.h * k, fx = c.x - fw / 2, fy = c.y - fh / 2;
    const W = wall.clientWidth, H = marks.clientHeight, fly = document.createElement('div');
    fly.className = 'fly';
    Object.assign(fly.style, { left: fx / W * 100 + '%', top: fy / H * 100 + '%', width: fw / W * 100 + '%' });
    // 縮小之後筆畫會變細，所以準備一張筆畫加粗的，邊飛邊換
    const thin = new Image(), bold = new Image();
    thin.src = exportSignature(YOU); bold.src = exportSignature(YOU, 0, Math.max(1.05, cell * .031) / k);
    bold.alt = `${data.name} 的簽名`; thin.alt = '';
    fly.append(bold, thin); wall.appendChild(fly);
    const wr = wall.getBoundingClientRect();
    if (still || !fly.animate) thin.remove();
    else {
      const from = `translate(${start.x - wr.left - fx}px, ${start.y - wr.top - fy}px) scale(${start.w / fw})`, time = { duration: 1500, fill: 'both' };
      fly.animate([{ transform: from }, { transform: from, offset: .36, easing: 'cubic-bezier(.4,.14,.3,1)' }, { transform: 'none' }], time);
      bold.animate([{ opacity: 0 }, { opacity: 0, offset: .5 }, { opacity: 1, offset: .82 }, { opacity: 1 }], time);
      thin.animate([{ opacity: 1 }, { opacity: 1, offset: .6 }, { opacity: 0, offset: .92 }, { opacity: 0 }], time);
      [...steps.done.children].forEach((el, i) => el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 420, delay: 1100 + i * 70, fill: 'backwards', easing: 'cubic-bezier(0,0,.3,1)' }));
    }
    $('done-title').focus({ preventScroll: true });
  }

  $('share').addEventListener('click', async () => {
    const url = location.href.split(/[?#]/)[0], text = '人工智慧應用學士學位學程系學會成立連署，需要 30 位同學，用手機簽名一分鐘就好：';
    if (navigator.share) {
      try { await navigator.share({ title: document.title, text, url }); } catch (e) { /* 使用者取消 */ }
      return;
    }
    try { await navigator.clipboard.writeText(text + url); $('share-note').textContent = '連結已複製，貼到聊天室就可以了'; }
    catch (e) { $('share-note').textContent = url; }
  });

  if (history.state) history.replaceState(null, '');
})();
