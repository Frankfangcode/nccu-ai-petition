(() => {
  'use strict';
  const cfg = window.PETITION;
  const $ = id => document.getElementById(id);
  const steps = { info: $('step-info'), sign: $('step-sign'), done: $('step-done') };
  const fields = ['name', 'sid', 'dept', 'email', 'phone'];
  const data = {};
  // 同一次填寫共用一個代碼：網路斷線重按送出時，不會被當成重複簽署
  const token = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2);

  /* ---------- 進度 ---------- */
  const mini = $('mini');
  for (let i = 0; i < 30; i++) mini.appendChild(document.createElement('i'));
  function showCount(n) {
    [...mini.children].forEach((c, i) => c.classList.toggle('on', i < n));
    if (!n) return;
    const t = $('tally'), left = cfg.goal - n;
    t.innerHTML = left > 0
      ? `已有 <strong>${n}</strong> 人連署，<br>還差 <strong>${left}</strong> 人。`
      : `已有 <strong>${n}</strong> 人連署，<br>達到 ${cfg.goal} 人門檻，仍可加入。`;
  }
  if (cfg.endpoint) {
    fetch(cfg.endpoint).then(r => r.json()).then(r => { if (r.ok) showCount(r.count); }).catch(() => {});
  }
  if (cfg.charterUrl) { $('charter-link').href = cfg.charterUrl; $('charter').hidden = false; }

  /* ---------- 切換步驟 ---------- */
  function go(name, push) {
    for (const k in steps) steps[k].hidden = k !== name;
    document.querySelector('.head').hidden = name === 'sign';
    window.scrollTo(0, 0);
    if (name === 'sign') resize();
    if (push) history.pushState({ step: name }, '');
  }
  window.addEventListener('popstate', e => {
    if (!steps.done.hidden) return;
    go(e.state && e.state.step === 'sign' && data.name ? 'sign' : 'info');
  });

  /* ---------- 第一步：資料 ---------- */
  $('sid').addEventListener('blur', () => {
    const v = $('sid').value.trim();
    if (/^\d{3}[0-9a-z]{6}$/i.test(v) && !$('email').value) $('email').value = v.toLowerCase() + '@g.nccu.edu.tw';
  });
  fields.forEach(f => $(f).addEventListener('input', () => {
    const row = $(f).closest('.field');
    if (row.classList.contains('bad')) { row.classList.remove('bad'); $('info-error').textContent = ''; }
  }));

  function check() {
    const v = {};
    fields.forEach(f => { v[f] = $(f).value.normalize('NFKC').trim(); });
    v.sid = v.sid.toUpperCase().replace(/\s/g, '');
    v.phone = v.phone.replace(/^\+886[\s-]?/, '0');
    let bad = '', msg = '';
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
    $('pad-who').textContent = `${v.dept}　${v.name}`;
    $('sign-error').textContent = '';
    if (document.activeElement) document.activeElement.blur();
    go('sign', true);
  });
  $('back').addEventListener('click', () => history.back());

  /* ---------- 第二步：簽名 ---------- */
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
    ctx.clearRect(0, 0, w, h);
    strokes.forEach(s => paint(ctx, s));
  }
  window.addEventListener('resize', () => { if (!steps.sign.hidden) resize(); });

  function segment(c, a, b, m0, m1) {
    c.lineWidth = a.r + b.r;
    c.beginPath(); c.moveTo(m0.x, m0.y); c.quadraticCurveTo(a.x, a.y, m1.x, m1.y); c.stroke();
  }
  const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  function paint(c, s, from) {
    c.strokeStyle = c.fillStyle = '#14234f'; c.lineCap = c.lineJoin = 'round';
    if (s.length === 1) { c.beginPath(); c.arc(s[0].x, s[0].y, s[0].r * 1.2, 0, 7); c.fill(); return; }
    for (let i = Math.max(1, from || 1); i < s.length; i++) {
      const p = s[i - 1], q = s[i], pp = s[i - 2] || p;
      segment(c, p, q, i === 1 ? p : mid(pp, p), mid(p, q));
    }
  }
  function point(e) {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top, t: e.timeStamp, r: 1.7 };
  }
  canvas.addEventListener('pointerdown', e => {
    if (cur || (e.pointerType === 'mouse' && e.button !== 0)) return;
    e.preventDefault();
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* 舊瀏覽器 */ }
    cur = { id: e.pointerId, s: [point(e)] };
    strokes.push(cur.s); paint(ctx, cur.s);
    $('hint').hidden = true;
  });
  canvas.addEventListener('pointermove', e => {
    if (!cur || e.pointerId !== cur.id) return;
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
    (evs.length ? evs : [e]).forEach(ev => {
      const p = point(ev), l = cur.s[cur.s.length - 1], dist = Math.hypot(p.x - l.x, p.y - l.y);
      if (dist < 1.2) return;
      // 寫得快筆畫細，寫得慢筆畫粗
      const speed = dist / Math.max(1, p.t - l.t);
      p.r = l.r * .7 + Math.max(.9, 2.1 - speed * .75) * .3;
      cur.s.push(p); paint(ctx, cur.s, cur.s.length - 1);
    });
  });
  const up = e => {
    if (!cur || e.pointerId !== cur.id) return;
    cur = null;
    $('clear').disabled = false;
    $('submit').disabled = inkLength() < 60;
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('touchmove', e => e.preventDefault(), { passive: false });

  function inkLength() {
    let n = 0;
    strokes.forEach(s => { for (let i = 1; i < s.length; i++) n += Math.hypot(s[i].x - s[i - 1].x, s[i].y - s[i - 1].y); });
    return n;
  }
  function clearPad() {
    strokes = []; cur = null;
    ctx.clearRect(0, 0, w, h);
    $('hint').hidden = false; $('clear').disabled = true; $('submit').disabled = true;
    $('sign-error').textContent = '';
  }
  $('clear').addEventListener('click', clearPad);

  /* 裁掉空白，輸出透明底 PNG；試算表一格上限 5 萬字元，太大就縮小重出 */
  function exportSignature() {
    const all = strokes.flat(), pad = 6;
    const x0 = Math.min(...all.map(p => p.x)) - pad, x1 = Math.max(...all.map(p => p.x)) + pad;
    const y0 = Math.min(...all.map(p => p.y)) - pad, y1 = Math.max(...all.map(p => p.y)) + pad;
    let max = 560, url;
    do {
      const k = Math.min(max / (x1 - x0), (max * .45) / (y1 - y0), 3);
      const c = document.createElement('canvas');
      c.width = Math.ceil((x1 - x0) * k); c.height = Math.ceil((y1 - y0) * k);
      const g = c.getContext('2d');
      g.scale(k, k); g.translate(-x0, -y0);
      strokes.forEach(s => paint(g, s));
      url = c.toDataURL('image/png');
      max *= .8;
    } while (url.length > 45000 && max > 120);
    return url;
  }

  /* ---------- 送出 ---------- */
  const messages = {
    duplicate: '這個學號已經連署過了，不用再簽一次。如果不是你簽的，請跟傳連結給你的籌備同學說。',
    sid: '學號格式不對，請按「回去改資料」檢查。',
    email: 'Email 格式不對，請按「回去改資料」檢查。',
    missing: '姓名或系級沒有填到，請按「回去改資料」檢查。',
    signature: '簽名沒有讀到，請清除後重簽一次。',
    busy: '同時送出的人比較多，請過幾秒再按一次「送出連署」。',
    full: '連署名額已滿，請跟傳連結給你的籌備同學說。'
  };
  const btn = $('submit');
  btn.addEventListener('click', async () => {
    const err = $('sign-error');
    err.textContent = '';
    if (!cfg.endpoint) { err.textContent = '連署還沒開放，請晚點再來。'; return; }
    const sig = exportSignature();
    btn.disabled = $('clear').disabled = $('back').disabled = true;
    btn.textContent = '送出中…';
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 45000);
    try {
      const res = await fetch(cfg.endpoint, {
        method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ ...data, sig, token }), signal: stop.signal
      });
      const r = await res.json();
      if (r.ok) return finish(r, sig);
      err.textContent = messages[r.error] || '沒有送出成功，請再按一次「送出連署」。';
    } catch (e) {
      err.textContent = '網路不穩，沒有送出成功。你的簽名還在，請再按一次「送出連署」。';
    } finally {
      clearTimeout(timer);
      btn.disabled = $('clear').disabled = $('back').disabled = false;
      btn.textContent = '送出連署';
    }
  });

  function finish(r, sig) {
    showCount(r.count);
    $('d-no').textContent = r.no; $('d-dept').textContent = data.dept; $('d-sid').textContent = data.sid;
    const img = new Image(); img.alt = `${data.name} 的簽名`; img.src = sig;
    $('d-sig').replaceChildren(img);
    $('done-text').textContent = `${data.name}，你的簽名已經填進連署書第 ${r.no} 格，可以關掉這個頁面了。`;
    history.replaceState({ step: 'done' }, '');
    go('done');
    $('done-title').focus({ preventScroll: true });
  }

  $('share').addEventListener('click', async () => {
    const url = location.href.split(/[?#]/)[0], text = '人工智慧應用學士學位學程系學會成立連署，用手機簽名一分鐘就好：';
    if (navigator.share) {
      try { await navigator.share({ title: document.title, text, url }); } catch (e) { /* 使用者取消 */ }
      return;
    }
    try { await navigator.clipboard.writeText(text + url); $('share-note').textContent = '連結已複製，貼到聊天室就可以了。'; }
    catch (e) { $('share-note').textContent = url; }
  });

  if (history.state) history.replaceState(null, '');
})();
