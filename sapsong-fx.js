/* SAPSONG HUB — All-in-One Visual & Audio Effects Engine (sapsong-fx.js)
 * Includes:
 * 1. Micro-Sound FX (Web Audio API) + Haptic Vibration
 * 2. 3D Holographic Tilt & Cursor Spotlight Glow on cards
 * 3. Aurora Animated Mesh Background on login & hero panels
 * 4. Interactive Canvas Spin Wheel with tick sound & confetti
 * 5. Interactive Gold Foil Scratch Card (finger/mouse rub)
 * 6. Shake-to-Random (DeviceMotionEvent)
 */
(function () {
  if (window.SapsongFX) return;

  // ================= 1. Inject FX CSS =================
  const style = document.createElement('style');
  style.id = 'sapsong-fx-style';
  style.textContent = `
    @keyframes fxAurora {
      0% { background-position: 0% 50%; }
      50% { background-position: 100% 50%; }
      100% { background-position: 0% 50%; }
    }
    .fx-aurora-bg {
      background: linear-gradient(-45deg, #0f172a, #1e1b4b, #312e81, #7c2d12, #0f172a) !important;
      background-size: 300% 300% !important;
      animation: fxAurora 14s ease infinite !important;
    }
    .fx-holo-card {
      position: relative;
      transform-style: preserve-3d;
      transition: transform 0.16s ease-out, box-shadow 0.2s ease-out;
      will-change: transform;
    }
    .fx-holo-card::after {
      content: "";
      position: absolute;
      inset: 0;
      border-radius: inherit;
      pointer-events: none;
      opacity: 0;
      transition: opacity 0.25s ease;
      background: radial-gradient(280px circle at var(--fx-mx, 50%) var(--fx-my, 50%), rgba(251, 191, 36, 0.24), rgba(56, 189, 248, 0.10) 45%, transparent 72%);
    }
    .fx-holo-card:hover::after { opacity: 1; }
    @keyframes fxConfettiDrop {
      0% { transform: translateY(-16px) rotate(0deg); opacity: 1; }
      100% { transform: translateY(100vh) rotate(720deg); opacity: 0; }
    }
    .fx-confetti {
      position: fixed; top: -12px; width: 10px; height: 10px; z-index: 99999;
      pointer-events: none; border-radius: 2px;
      animation: fxConfettiDrop 2.1s ease-out forwards;
    }
    .fx-modal-bg {
      position: fixed; inset: 0; z-index: 99995;
      background: rgba(15, 23, 42, 0.78); backdrop-filter: blur(6px);
      display: flex; align-items: center; justify-content: center; padding: 16px;
      font-family: 'Prompt', system-ui, sans-serif;
    }
    .fx-modal-card {
      width: 100%; max-width: 390px; background: #fff; color: #0f172a;
      border-radius: 28px; padding: 20px; text-align: center;
      box-shadow: 0 25px 60px rgba(0,0,0,0.45);
      animation: fxPopIn 0.28s cubic-bezier(0.22, 1, 0.36, 1);
    }
    @keyframes fxPopIn {
      from { opacity: 0; transform: scale(0.9) translateY(16px); }
      to { opacity: 1; transform: scale(1) translateY(0); }
    }
  `;
  if (document.head) document.head.appendChild(style);

  // ================= 2. Web Audio Micro-Sound FX + Haptic =================
  let audioCtx = null;
  function getCtx() {
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      return audioCtx;
    } catch (e) { return null; }
  }

  function vibrate(pattern) {
    try { if (navigator.vibrate) navigator.vibrate(pattern); } catch (e) {}
  }

  function playPop() {
    const ctx = getCtx();
    if (!ctx) return;
    try {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(520, ctx.currentTime);
      o.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.06);
      g.gain.setValueAtTime(0.08, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.07);
      o.connect(g); g.connect(ctx.destination);
      o.start(); o.stop(ctx.currentTime + 0.075);
    } catch (e) {}
    vibrate(14);
  }

  function playTick() {
    const ctx = getCtx();
    if (!ctx) return;
    try {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(980, ctx.currentTime);
      o.frequency.exponentialRampToValueAtTime(340, ctx.currentTime + 0.028);
      g.gain.setValueAtTime(0.09, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.03);
      o.connect(g); g.connect(ctx.destination);
      o.start(); o.stop(ctx.currentTime + 0.035);
    } catch (e) {}
  }

  function playWinChime() {
    const ctx = getCtx();
    if (!ctx) return;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      try {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sine';
        const t = ctx.currentTime + i * 0.075;
        o.frequency.setValueAtTime(freq, t);
        g.gain.setValueAtTime(0.11, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
        o.connect(g); g.connect(ctx.destination);
        o.start(t); o.stop(t + 0.3);
      } catch (e) {}
    });
    vibrate([35, 50, 75]);
  }

  function confetti() {
    const cols = ['#f59e0b', '#ef4444', '#10b981', '#38bdf8', '#fde047', '#ec4899'];
    for (let i = 0; i < 32; i++) {
      const c = document.createElement('div');
      c.className = 'fx-confetti';
      c.style.left = (Math.random() * 94 + 3) + 'vw';
      c.style.background = cols[i % cols.length];
      c.style.animationDelay = (Math.random() * 0.35) + 's';
      document.body.appendChild(c);
      setTimeout(() => c.remove(), 2400);
    }
  }

  // Soft pop sound on primary CTA buttons (debounced, non-intrusive)
  document.addEventListener('click', (e) => {
    const btn = e.target && e.target.closest && e.target.closest('button');
    if (btn && !btn.disabled && !btn.dataset.noPop) {
      playPop();
    }
  }, true);

  // ================= 3. 3D Holographic Tilt & Cursor Spotlight Glow =================
  const TILT_SELECTOR = '.ticket-card, .adm-card, .stat-card, .card';
  function bindHoloCards() {
    document.querySelectorAll(TILT_SELECTOR).forEach(el => {
      if (el.dataset.fxHoloBound) return;
      el.dataset.fxHoloBound = '1';
      el.classList.add('fx-holo-card');
      el.addEventListener('pointermove', (e) => {
        if (e.pointerType !== 'mouse') return;
        const r = el.getBoundingClientRect();
        const x = e.clientX - r.left;
        const y = e.clientY - r.top;
        el.style.setProperty('--fx-mx', x + 'px');
        el.style.setProperty('--fx-my', y + 'px');
        if (el.classList.contains('ticket-card')) {
          const rx = ((y / r.height) - 0.5) * -8;
          const ry = ((x / r.width) - 0.5) * 8;
          el.style.transform = `perspective(700px) rotateX(${rx.toFixed(1)}deg) rotateY(${ry.toFixed(1)}deg)`;
        }
      });
      el.addEventListener('pointerleave', () => {
        if (el.classList.contains('ticket-card')) el.style.transform = '';
      });
    });

    // Apply Aurora animated mesh to login screen if present
    const loginEl = document.getElementById('login-screen');
    if (loginEl && !loginEl.dataset.fxAurora) {
      loginEl.dataset.fxAurora = '1';
      loginEl.classList.add('fx-aurora-bg');
    }
  }

  let holoDebounce = null;
  window.addEventListener('load', () => {
    bindHoloCards();
    if (typeof MutationObserver !== 'undefined' && document.body) {
      new MutationObserver(() => {
        clearTimeout(holoDebounce);
        holoDebounce = setTimeout(bindHoloCards, 150);
      }).observe(document.body, { childList: true, subtree: true });
    }
  });

  const fxEsc = (s) => (window.escapeHtml ? window.escapeHtml(s) : String(s || '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])));

  // ================= 4. Interactive Canvas Spin Wheel =================
  function openSpinWheel(items, opts) {
    if (!Array.isArray(items) || items.length === 0) return alert('ยังไม่มีรายการให้หมุนสุ่มครับ');
    const pool = items.slice(0, 12);
    const title = (opts && opts.title) || '🎡 วงล้อสุ่มเมนู "กินอะไรดี?"';
    const actionLabel = (opts && opts.actionLabel) || '🍽️ สั่งเมนูนี้เลย!';
    const onSelect = opts && opts.onSelect;

    const existing = document.getElementById('fx-wheel-modal');
    if (existing) existing.remove();

    const modal = document.createElement('div');
    modal.id = 'fx-wheel-modal';
    modal.className = 'fx-modal-bg';
    modal.innerHTML = `
      <div class="fx-modal-card" style="position:relative;">
        <button id="fx-wheel-close" type="button" style="position:absolute;top:14px;right:14px;width:32px;height:32px;border-radius:99px;border:none;background:#f1f5f9;font-weight:800;cursor:pointer;">✕</button>
        <h3 style="font-size:17px;font-weight:800;margin:0 0 4px;">${fxEsc(title)}</h3>
        <p style="font-size:11px;color:#64748b;margin:0 0 12px;">กดหมุนวงล้อ (หรือเขย่ามือถือ) เพื่อสุ่มเลือกให้คุณ!</p>
        <div style="position:relative;display:inline-block;margin:4px auto;">
          <div style="position:absolute;top:-10px;left:50%;transform:translateX(-50%);font-size:24px;z-index:2;filter:drop-shadow(0 2px 3px rgba(0,0,0,0.3));">🔻</div>
          <canvas id="fx-wheel-cv" width="280" height="280" style="border-radius:999px;box-shadow:0 12px 30px rgba(15,23,42,0.22);border:5px solid #f59e0b;"></canvas>
        </div>
        <div id="fx-wheel-res" style="min-height:44px;margin:10px 0 12px;font-size:14px;font-weight:800;color:#b45309;">พร้อมแล้วกดหมุนได้เลย!</div>
        <div style="display:flex;gap:8px;">
          <button id="fx-wheel-spin" type="button" style="flex:1;padding:12px;border:none;border-radius:16px;background:linear-gradient(135deg,#f59e0b,#ea580c);color:#fff;font-weight:800;font-size:14px;cursor:pointer;font-family:inherit;">🎡 หมุนวงล้อ!</button>
          <button id="fx-wheel-pick" type="button" style="display:none;flex:1;padding:12px;border:none;border-radius:16px;background:linear-gradient(135deg,#059669,#0d9488);color:#fff;font-weight:800;font-size:14px;cursor:pointer;font-family:inherit;">${actionLabel}</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    const cv = document.getElementById('fx-wheel-cv');
    const ctx = cv.getContext('2d');
    const palette = ['#ef4444', '#f59e0b', '#10b981', '#0ea5e9', '#8b5cf6', '#ec4899', '#f97316', '#14b8a6'];
    const slice = (Math.PI * 2) / pool.length;
    let angle = 0;
    let spinning = false;
    let pickedItem = null;

    function drawWheel() {
      ctx.clearRect(0, 0, 280, 280);
      const cx = 140, cy = 140, r = 136;
      for (let i = 0; i < pool.length; i++) {
        const a0 = angle + i * slice;
        const a1 = a0 + slice;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, r, a0, a1);
        ctx.closePath();
        ctx.fillStyle = palette[i % palette.length];
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(a0 + slice / 2);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 12px Prompt, sans-serif';
        ctx.textAlign = 'right';
        const label = String(pool[i].label || pool[i].name || '').slice(0, 14);
        ctx.fillText(label, r - 12, 4);
        ctx.restore();
      }
      // Center hub
      ctx.beginPath();
      ctx.arc(cx, cy, 20, 0, Math.PI * 2);
      ctx.fillStyle = '#0f172a';
      ctx.fill();
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    drawWheel();

    function spinNow() {
      if (spinning) return;
      spinning = true;
      pickedItem = null;
      document.getElementById('fx-wheel-pick').style.display = 'none';
      document.getElementById('fx-wheel-res').innerText = '✨ กำลังหมุนเสี่ยงทาย...';

      const targetExtra = Math.PI * 2 * (5 + Math.random() * 3) + Math.random() * Math.PI * 2;
      const startAngle = angle;
      const duration = 3400;
      const startTime = performance.now();
      let lastSector = -1;

      function frame(now) {
        const t = Math.min(1, (now - startTime) / duration);
        const ease = 1 - Math.pow(1 - t, 3.2);
        angle = startAngle + targetExtra * ease;
        drawWheel();

        // Pointer is at top (-Math.PI/2)
        const norm = (((-Math.PI / 2 - angle) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        const sector = Math.floor(norm / slice) % pool.length;
        if (sector !== lastSector) {
          lastSector = sector;
          playTick();
        }

        if (t < 1) {
          requestAnimationFrame(frame);
        } else {
          spinning = false;
          pickedItem = pool[sector];
          playWinChime();
          confetti();
          document.getElementById('fx-wheel-res').innerText = `🎉 ได้เมนู: ${pickedItem.label || pickedItem.name}${pickedItem.price ? ` (${Number(pickedItem.price).toLocaleString()} ฿)` : ''}`;
          if (onSelect) document.getElementById('fx-wheel-pick').style.display = 'block';
        }
      }
      requestAnimationFrame(frame);
    }

    document.getElementById('fx-wheel-spin').addEventListener('click', spinNow);
    document.getElementById('fx-wheel-pick').addEventListener('click', () => {
      modal.remove();
      if (pickedItem && onSelect) onSelect(pickedItem);
    });
    document.getElementById('fx-wheel-close').addEventListener('click', () => modal.remove());
    modal.addEventListener('click', (e) => { if (e.target === modal) modal.remove(); });
  }

  // ================= 5. Gold Foil Scratch Card =================
  function openScratchCard(opts) {
    const title = (opts && opts.title) || '🪙 บัตรขูดฟอยล์ทองลุ้นโชค!';
    const subtitle = (opts && opts.subtitle) || 'ใช้นิ้วหรือเมาส์ถูขูดแผ่นทองด้านล่าง';
    const rewardMain = (opts && opts.rewardMain) || 'โชคดี!';
    const rewardSub = (opts && opts.rewardSub) || '';
    const actionLabel = (opts && opts.actionLabel) || '';
    const onAction = opts && opts.onAction;

    const existing = document.getElementById('fx-scratch-modal');
    if (existing) existing.remove();

    const modal = document.createElement('div');
    modal.id = 'fx-scratch-modal';
    modal.className = 'fx-modal-bg';
    modal.innerHTML = `
      <div class="fx-modal-card" style="position:relative;">
        <button id="fx-sc-close" type="button" style="position:absolute;top:14px;right:14px;width:32px;height:32px;border-radius:99px;border:none;background:#f1f5f9;font-weight:800;cursor:pointer;">✕</button>
        <h3 style="font-size:17px;font-weight:800;margin:0 0 4px;">${fxEsc(title)}</h3>
        <p style="font-size:11px;color:#64748b;margin:0 0 14px;">${fxEsc(subtitle)}</p>
        <div style="position:relative;width:300px;height:150px;margin:0 auto;border-radius:20px;overflow:hidden;border:3px solid #f59e0b;background:linear-gradient(135deg,#fffbeb,#fef3c7);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:12px;user-select:none;">
          <div style="font-size:26px;font-weight:900;color:#b45309;letter-spacing:2px;font-family:monospace;">${fxEsc(rewardMain)}</div>
          <div style="font-size:12px;font-weight:700;color:#334155;margin-top:4px;">${fxEsc(rewardSub)}</div>
          <canvas id="fx-sc-cv" width="300" height="150" style="position:absolute;inset:0;width:300px;height:150px;touch-action:none;cursor:pointer;"></canvas>
        </div>
        <div id="fx-sc-hint" style="font-size:12px;font-weight:700;color:#94a3b8;margin-top:10px;">👆 ถูขูดแผ่นทองเพื่อเปิดรางวัล</div>
        <button id="fx-sc-action" type="button" style="display:none;width:100%;margin-top:12px;padding:12px;border:none;border-radius:16px;background:linear-gradient(135deg,#059669,#0d9488);color:#fff;font-weight:800;font-size:14px;cursor:pointer;font-family:inherit;">${actionLabel || 'ตกลง'}</button>
      </div>
    `;
    document.body.appendChild(modal);

    const cv = document.getElementById('fx-sc-cv');
    const ctx = cv.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 300, 150);
    grad.addColorStop(0, '#d97706');
    grad.addColorStop(0.5, '#fde047');
    grad.addColorStop(1, '#b45309');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 300, 150);
    ctx.fillStyle = 'rgba(120, 53, 15, 0.78)';
    ctx.font = 'bold 18px Prompt, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('✨ ถูขูดตรงนี้เลย! ✨', 150, 82);

    let drawing = false;
    let revealed = false;
    let scratchHits = 0;

    function scratchAt(clientX, clientY) {
      const r = cv.getBoundingClientRect();
      const x = ((clientX - r.left) / r.width) * cv.width;
      const y = ((clientY - r.top) / r.height) * cv.height;
      ctx.globalCompositeOperation = 'destination-out';
      ctx.beginPath();
      ctx.arc(x, y, 22, 0, Math.PI * 2);
      ctx.fill();
      scratchHits++;
      if (scratchHits % 4 === 0) vibrate(8);
      if (!revealed && scratchHits >= 18) {
        revealed = true;
        ctx.clearRect(0, 0, 300, 150);
        playWinChime();
        confetti();
        document.getElementById('fx-sc-hint').innerText = '🎉 เปิดรางวัลสำเร็จ!';
        document.getElementById('fx-sc-hint').style.color = '#059669';
        if (actionLabel || onAction) document.getElementById('fx-sc-action').style.display = 'block';
      }
    }

    const onUp = () => { drawing = false; };
    const closeScratch = () => { window.removeEventListener('pointerup', onUp); modal.remove(); };
    cv.addEventListener('pointerdown', (e) => { drawing = true; scratchAt(e.clientX, e.clientY); });
    cv.addEventListener('pointermove', (e) => { if (drawing) scratchAt(e.clientX, e.clientY); });
    window.addEventListener('pointerup', onUp);

    document.getElementById('fx-sc-action').addEventListener('click', () => {
      closeScratch();
      if (onAction) onAction();
    });
    document.getElementById('fx-sc-close').addEventListener('click', closeScratch);
    modal.addEventListener('click', (e) => { if (e.target === modal) closeScratch(); });
  }

  // ================= 6. Shake-to-Random (Mobile Motion) =================
  let shakeCallback = null;
  let lastShakeAt = 0;
  function enableShake(cb) {
    shakeCallback = cb;
    if (window.__SAPSONG_SHAKE_BOUND__) return;
    window.__SAPSONG_SHAKE_BOUND__ = true;
    window.addEventListener('devicemotion', (e) => {
      if (!shakeCallback) return;
      const acc = e.accelerationIncludingGravity;
      if (!acc) return;
      const mag = Math.abs(acc.x || 0) + Math.abs(acc.y || 0) + Math.abs(acc.z || 0);
      if (mag > 32 && Date.now() - lastShakeAt > 2000) {
        lastShakeAt = Date.now();
        playTick();
        vibrate(40);
        shakeCallback();
      }
    });
  }

  // ================= 7. Seasonal Festival FX + Interactive Click Ice/Sparkle Splash =================
  const FESTIVAL_DB_URL = 'https://sapsonghub-default-rtdb.asia-southeast1.firebasedatabase.app/sapsong_hub_config/festival.json';
  const FESTIVAL_PREF_KEY = 'sapsong_fx_festival_local_off';

  // Exact festival dates (±3 days window around each festival, incl. 2025-2030 Thai/Lunar dates)
  const CNY_DATES = { 2025: [1, 29], 2026: [2, 17], 2027: [2, 6], 2028: [1, 26], 2029: [2, 13], 2030: [2, 3] };
  const LOY_DATES = { 2025: [11, 5], 2026: [11, 24], 2027: [11, 13], 2028: [11, 1], 2029: [11, 20], 2030: [11, 9] };

  function isWithinDays(dateObj, targetYear, targetMonth, targetDay, plusMinusDays) {
    const cur = Date.UTC(dateObj.getFullYear(), dateObj.getMonth(), dateObj.getDate());
    const tgt = Date.UTC(targetYear, targetMonth - 1, targetDay);
    return Math.abs(cur - tgt) <= plusMinusDays * 86400000;
  }

  function detectAutoFestival(now) {
    const d = now || new Date();
    const y = d.getFullYear();
    const WIN = 3; // ±3 days around each festival date

    // Christmas (Dec 25 ±3) & New Year (Jan 1 ±3 across year boundary)
    if (
      isWithinDays(d, y, 12, 25, WIN) ||
      isWithinDays(d, y, 1, 1, WIN) ||
      isWithinDays(d, y + 1, 1, 1, WIN)
    ) return 'snow';

    // Chinese New Year (±3)
    const cny = CNY_DATES[y] || [2, 1];
    if (isWithinDays(d, y, cny[0], cny[1], WIN)) return 'cny';

    // Valentine's Day (Feb 14 ±3)
    if (isWithinDays(d, y, 2, 14, WIN)) return 'valentine';

    // Songkran (Apr 13–15, ±3 days -> Apr 10–18)
    if (
      isWithinDays(d, y, 4, 13, WIN) ||
      isWithinDays(d, y, 4, 15, WIN)
    ) return 'songkran';

    // Halloween (Oct 31 ±3)
    if (isWithinDays(d, y, 10, 31, WIN)) return 'halloween';

    // Loy Krathong (±3)
    const loy = LOY_DATES[y] || [11, 15];
    if (isWithinDays(d, y, loy[0], loy[1], WIN)) return 'loykrathong';

    return 'off';
  }

  const FESTIVAL_THEMES = {
    snow: {
      name: '❄️ หิมะตก & สโนว์แมน (คริสต์มาส / ปีใหม่)',
      direction: 'down',
      colors: ['#38bdf8', '#0ea5e9', '#60a5fa', '#7dd3fc', '#0284c7'],
      burstColors: ['#0ea5e9', '#38bdf8', '#7dd3fc', '#60a5fa', '#e0f2fe'],
      shapes: ['snowflake', 'snowflake', 'snowflake', 'snowman'],
      burstShape: 'ice',
      wind: 0.36,
      speedMin: 0.65,
      speedMax: 1.65,
      sizeMin: 7,
      sizeMax: 15.5
    },
    songkran: {
      name: '💦 สงกรานต์ (ปืนฉีดน้ำ & หยดน้ำใส)',
      direction: 'down',
      colors: ['#0284c7', '#0ea5e9', '#38bdf8', '#eab308', '#f59e0b'],
      burstColors: ['#0284c7', '#0ea5e9', '#38bdf8', '#7dd3fc', '#facc15'],
      shapes: ['droplet', 'droplet', 'watergun', 'petal'],
      burstShape: 'droplet',
      wind: 0.24,
      speedMin: 1.0,
      speedMax: 2.2,
      sizeMin: 7,
      sizeMax: 14
    },
    valentine: {
      name: '💖 วาเลนไทน์ (หัวใจพาสเทล)',
      direction: 'down',
      colors: ['#ec4899', '#f43f5e', '#f472b6', '#fb7185', '#e11d48'],
      burstColors: ['#ec4899', '#f43f5e', '#f472b6', '#fb7185', '#fda4af'],
      shapes: ['heart', 'heart', 'petal'],
      burstShape: 'heart',
      wind: 0.4,
      speedMin: 0.6,
      speedMax: 1.5,
      sizeMin: 7,
      sizeMax: 14
    },
    cny: {
      name: '🧧 ตรุษจีน (ซองอั่งเปา & เหรียญทอง)',
      direction: 'down',
      colors: ['#dc2626', '#ef4444', '#f59e0b', '#fbbf24', '#e11d48'],
      burstColors: ['#f59e0b', '#fbbf24', '#ef4444', '#dc2626', '#fde047'],
      shapes: ['angpao', 'angpao', 'coin', 'petal'],
      burstShape: 'coin',
      wind: 0.45,
      speedMin: 0.65,
      speedMax: 1.55,
      sizeMin: 8,
      sizeMax: 15
    },
    sakura: {
      name: '🌸 ซากุระ (กลีบดอกไม้พริ้วไหว)',
      direction: 'down',
      colors: ['#f472b6', '#f9a8d4', '#ec4899', '#fb7185', '#fda4af'],
      burstColors: ['#ec4899', '#f472b6', '#f9a8d4', '#fbcfe8'],
      shapes: ['petal'],
      burstShape: 'petal',
      wind: 0.75,
      speedMin: 0.6,
      speedMax: 1.45,
      sizeMin: 6.5,
      sizeMax: 12.5
    },
    loykrathong: {
      name: '🏮 ลอยกระทง (กระทง & โคมลอย)',
      direction: 'up',
      colors: ['#f59e0b', '#d97706', '#fbbf24', '#ea580c', '#fb923c'],
      burstColors: ['#f59e0b', '#fbbf24', '#ea580c', '#fde047'],
      shapes: ['krathong', 'lantern', 'lantern', 'sparkle'],
      burstShape: 'sparkle',
      wind: 0.22,
      speedMin: 0.5,
      speedMax: 1.2,
      sizeMin: 8.5,
      sizeMax: 16
    },
    halloween: {
      name: '🎃 ฮาโลวีน (ฟักทอง & หัวกะโหลกน่ารัก)',
      direction: 'down',
      colors: ['#ea580c', '#f97316', '#9333ea', '#d97706', '#a855f7'],
      burstColors: ['#f97316', '#9333ea', '#fbbf24', '#a855f7'],
      shapes: ['pumpkin', 'skull', 'pumpkin', 'sparkle'],
      burstShape: 'sparkle',
      wind: 0.45,
      speedMin: 0.65,
      speedMax: 1.55,
      sizeMin: 8.5,
      sizeMax: 15.5
    }
  };

  let festCanvas = null;
  let festCtx = null;
  let festRaf = 0;
  let festMode = 'off';
  let festClickBurst = true;
  let festDensity = 'normal';
  let festParticles = [];
  let festBursts = [];
  let festBound = false;
  let festW = 0;
  let festH = 0;
  let lastSplashAt = 0;
  const MAX_BURSTS = 45;

  function drawSnowflake(ctx, r, color) {
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = Math.max(1.3, r * 0.16);
    ctx.lineCap = 'round';
    if (r < 7.5) {
      // Cute frosted snow puff visible on both white & dark themes
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.52, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = color;
      ctx.stroke();
      return;
    }
    for (let i = 0; i < 6; i++) {
      ctx.save();
      ctx.rotate((Math.PI / 3) * i);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -r);
      ctx.moveTo(0, -r * 0.52);
      ctx.lineTo(r * 0.3, -r * 0.78);
      ctx.moveTo(0, -r * 0.52);
      ctx.lineTo(-r * 0.3, -r * 0.78);
      ctx.stroke();
      ctx.restore();
    }
    // Bright frosty center dot
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(1.6, r * 0.18), 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.stroke();
  }

  function drawIceShard(ctx, r, color) {
    ctx.fillStyle = color;
    ctx.strokeStyle = '#0284c7';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.35);
    ctx.lineTo(r * 0.68, 0);
    ctx.lineTo(0, r * 1.35);
    ctx.lineTo(-r * 0.68, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // White crystal highlight
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.85);
    ctx.lineTo(r * 0.3, 0);
    ctx.lineTo(0, r * 0.2);
    ctx.lineTo(-r * 0.3, 0);
    ctx.closePath();
    ctx.fill();
  }

  function drawHeart(ctx, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    const s = r * 0.62;
    ctx.moveTo(0, s * 0.9);
    ctx.bezierCurveTo(-s * 1.6, -s * 0.2, -s * 0.9, -s * 1.5, 0, -s * 0.55);
    ctx.bezierCurveTo(s * 0.9, -s * 1.5, s * 1.6, -s * 0.2, 0, s * 0.9);
    ctx.closePath();
    ctx.fill();
  }

  function drawPetal(ctx, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.52, r * 0.92, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawDroplet(ctx, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.bezierCurveTo(r * 0.8, -r * 0.1, r * 0.75, r * 0.85, 0, r * 0.85);
    ctx.bezierCurveTo(-r * 0.75, r * 0.85, -r * 0.8, -r * 0.1, 0, -r);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.beginPath();
    ctx.arc(-r * 0.22, r * 0.15, r * 0.2, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawSparkle(ctx, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const rad = i % 2 === 0 ? r : r * 0.35;
      const a = (Math.PI / 4) * i;
      if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
      else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
    }
    ctx.closePath();
    ctx.fill();
  }

  function drawLantern(ctx, r, color) {
    // Fast flat glow (no per-frame createRadialGradient to prevent lag)
    ctx.fillStyle = 'rgba(254, 240, 138, 0.32)';
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(-r * 0.48, -r * 0.68, r * 0.96, r * 1.25, r * 0.28) : ctx.rect(-r * 0.48, -r * 0.68, r * 0.96, r * 1.25);
    ctx.fill();
    ctx.fillStyle = '#fef9c3';
    ctx.beginPath();
    ctx.arc(0, r * 0.1, r * 0.22, 0, Math.PI * 2);
    ctx.fill();
  }

  // Cute Kawaii Snowman (ตุ๊กตาสโนว์แมนน้อยหมวกดำ + ผ้าพันคอแดง + จมูกแครอท)
  function drawSnowman(ctx, r) {
    const s = r * 1.05;
    // Lower body
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, s * 0.42, s * 0.52, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    // Head
    ctx.beginPath();
    ctx.arc(0, -s * 0.28, s * 0.38, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    // Red scarf
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(-s * 0.34, s * 0.02, s * 0.68, s * 0.16);
    ctx.fillRect(s * 0.12, s * 0.08, s * 0.15, s * 0.32);
    // Cute eyes
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(-s * 0.13, -s * 0.32, Math.max(1.2, s * 0.07), 0, Math.PI * 2);
    ctx.arc(s * 0.13, -s * 0.32, Math.max(1.2, s * 0.07), 0, Math.PI * 2);
    ctx.fill();
    // Rosy cheeks
    ctx.fillStyle = 'rgba(244,114,182,0.55)';
    ctx.beginPath();
    ctx.arc(-s * 0.22, -s * 0.22, s * 0.075, 0, Math.PI * 2);
    ctx.arc(s * 0.22, -s * 0.22, s * 0.075, 0, Math.PI * 2);
    ctx.fill();
    // Carrot nose
    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.26);
    ctx.lineTo(s * 0.26, -s * 0.2);
    ctx.lineTo(0, -s * 0.14);
    ctx.closePath();
    ctx.fill();
    // Tiny cute hat
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(-s * 0.36, -s * 0.65, s * 0.72, s * 0.1);
    ctx.fillRect(-s * 0.24, -s * 0.96, s * 0.48, s * 0.32);
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(-s * 0.24, -s * 0.73, s * 0.48, s * 0.08);
  }

  // Cute Water Gun (ปืนฉีดน้ำสงกรานต์สีสดใส)
  function drawWaterGun(ctx, r) {
    const s = r * 1.1;
    // Water tank on top
    ctx.fillStyle = '#38bdf8';
    ctx.strokeStyle = '#0369a1';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(-s * 0.55, -s * 0.58, s * 0.75, s * 0.36, s * 0.16) : ctx.rect(-s * 0.55, -s * 0.58, s * 0.75, s * 0.36);
    ctx.fill(); ctx.stroke();
    // Main gun body (bright yellow/pink)
    ctx.fillStyle = '#facc15';
    ctx.strokeStyle = '#ca8a04';
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(-s * 0.65, -s * 0.26, s * 1.15, s * 0.42, s * 0.14) : ctx.rect(-s * 0.65, -s * 0.26, s * 1.15, s * 0.42);
    ctx.fill(); ctx.stroke();
    // Nozzle (coral/pink)
    ctx.fillStyle = '#ec4899';
    ctx.fillRect(s * 0.48, -s * 0.18, s * 0.28, s * 0.24);
    // Handle
    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.moveTo(-s * 0.45, s * 0.14);
    ctx.lineTo(-s * 0.12, s * 0.14);
    ctx.lineTo(-s * 0.24, s * 0.62);
    ctx.lineTo(-s * 0.56, s * 0.58);
    ctx.closePath();
    ctx.fill();
    // Cute water squirt drops from nozzle
    ctx.fillStyle = '#0ea5e9';
    ctx.beginPath();
    ctx.arc(s * 0.92, -s * 0.06, s * 0.1, 0, Math.PI * 2);
    ctx.arc(s * 1.12, -s * 0.12, s * 0.07, 0, Math.PI * 2);
    ctx.fill();
  }

  // Cute Red Envelope / Angpao (ซองอั่งเปาตรุษจีนสีแดง-ทอง)
  function drawAngpao(ctx, r) {
    const w = r * 1.25, h = r * 1.65;
    // Envelope body
    ctx.fillStyle = '#dc2626';
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(-w / 2, -h / 2, w, h, r * 0.2) : ctx.rect(-w / 2, -h / 2, w, h);
    ctx.fill(); ctx.stroke();
    // Top flap curve
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-w / 2, -h * 0.24);
    ctx.quadraticCurveTo(0, h * 0.08, w / 2, -h * 0.24);
    ctx.stroke();
    // Golden seal / lucky diamond in center
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(0, -h * 0.02, r * 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#b91c1c';
    ctx.fillRect(-r * 0.1, -h * 0.02 - r * 0.1, r * 0.2, r * 0.2);
  }

  // Cute Gold Coin (เหรียญทองตรุษจีน)
  function drawCoin(ctx, r) {
    ctx.fillStyle = '#fbbf24';
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.68, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fffbeb';
    ctx.fillRect(-r * 0.2, -r * 0.2, r * 0.4, r * 0.4);
  }

  // Cute Krathong (กระทงใบตอง + ดอกบัวชมพู + เทียนเรืองแสง)
  function drawKrathong(ctx, r) {
    const s = r * 1.1;
    // Fast flat candle glow (zero GC pressure)
    ctx.fillStyle = 'rgba(254, 240, 138, 0.35)';
    ctx.beginPath();
    ctx.arc(0, -s * 0.65, s * 0.72, 0, Math.PI * 2);
    ctx.fill();
    // Green banana leaf base
    ctx.fillStyle = '#16a34a';
    ctx.strokeStyle = '#15803d';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-s * 0.85, s * 0.05);
    ctx.lineTo(s * 0.85, s * 0.05);
    ctx.lineTo(s * 0.6, s * 0.52);
    ctx.lineTo(-s * 0.6, s * 0.52);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    // Lotus petals (pink)
    ctx.fillStyle = '#f472b6';
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.ellipse(i * s * 0.25, -s * 0.04, s * 0.16, s * 0.28, i * 0.22, 0, Math.PI * 2);
      ctx.fill();
    }
    // Candle stick
    ctx.fillStyle = '#fde047';
    ctx.fillRect(-s * 0.08, -s * 0.52, s * 0.16, s * 0.45);
    // Flame
    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.ellipse(0, -s * 0.68, s * 0.11, s * 0.19, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fef9c3';
    ctx.beginPath();
    ctx.ellipse(0, -s * 0.64, s * 0.05, s * 0.1, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Cute Kawaii Pumpkin / น้ำเต้าฟักทองฮาโลวีน
  function drawPumpkin(ctx, r) {
    const s = r * 1.05;
    // Green stem
    ctx.fillStyle = '#16a34a';
    ctx.fillRect(-s * 0.12, -s * 0.92, s * 0.24, s * 0.34);
    // Pumpkin ribs (cute rounded orange)
    ctx.fillStyle = '#f97316';
    ctx.strokeStyle = '#c2410c';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.ellipse(-s * 0.32, s * 0.05, s * 0.44, s * 0.64, 0, 0, Math.PI * 2);
    ctx.ellipse(s * 0.32, s * 0.05, s * 0.44, s * 0.64, 0, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fb923c';
    ctx.beginPath();
    ctx.ellipse(0, s * 0.06, s * 0.44, s * 0.66, 0, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    // Cute eyes + rosy cheeks + happy smile
    ctx.fillStyle = '#1e1b4b';
    ctx.beginPath();
    ctx.arc(-s * 0.22, -s * 0.05, Math.max(1.4, s * 0.1), 0, Math.PI * 2);
    ctx.arc(s * 0.22, -s * 0.05, Math.max(1.4, s * 0.1), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(-s * 0.25, -s * 0.08, s * 0.04, 0, Math.PI * 2);
    ctx.arc(s * 0.19, -s * 0.08, s * 0.04, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1e1b4b';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, s * 0.12, s * 0.22, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  }

  // Cute Kawaii Skull (หัวกะโหลกน้อยน่ารักแก้มชมพู)
  function drawSkull(ctx, r) {
    const s = r * 1.02;
    // Skull cranium
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, -s * 0.12, s * 0.62, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    // Cute jaw
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(-s * 0.36, s * 0.26, s * 0.72, s * 0.38, s * 0.14) : ctx.rect(-s * 0.36, s * 0.26, s * 0.72, s * 0.38);
    ctx.fill(); ctx.stroke();
    // Cover seam
    ctx.fillRect(-s * 0.33, s * 0.16, s * 0.66, s * 0.16);
    // Big kawaii eyes
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(-s * 0.24, -s * 0.08, s * 0.16, 0, Math.PI * 2);
    ctx.arc(s * 0.24, -s * 0.08, s * 0.16, 0, Math.PI * 2);
    ctx.fill();
    // Eye sparkles
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-s * 0.28, -s * 0.13, s * 0.055, 0, Math.PI * 2);
    ctx.arc(s * 0.2, -s * 0.13, s * 0.055, 0, Math.PI * 2);
    ctx.fill();
    // Rosy cheeks
    ctx.fillStyle = 'rgba(244,114,182,0.55)';
    ctx.beginPath();
    ctx.arc(-s * 0.42, s * 0.08, s * 0.09, 0, Math.PI * 2);
    ctx.arc(s * 0.42, s * 0.08, s * 0.09, 0, Math.PI * 2);
    ctx.fill();
    // Tiny cute teeth lines
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-s * 0.12, s * 0.42); ctx.lineTo(-s * 0.12, s * 0.62);
    ctx.moveTo(s * 0.12, s * 0.42); ctx.lineTo(s * 0.12, s * 0.62);
    ctx.stroke();
  }

  function drawFestShape(ctx, shape, r, color) {
    if (shape === 'snowflake') return drawSnowflake(ctx, r, color);
    if (shape === 'snowman') return drawSnowman(ctx, r);
    if (shape === 'ice') return drawIceShard(ctx, r, color);
    if (shape === 'watergun') return drawWaterGun(ctx, r);
    if (shape === 'angpao') return drawAngpao(ctx, r);
    if (shape === 'coin') return drawCoin(ctx, r);
    if (shape === 'krathong') return drawKrathong(ctx, r);
    if (shape === 'pumpkin') return drawPumpkin(ctx, r);
    if (shape === 'skull') return drawSkull(ctx, r);
    if (shape === 'heart') return drawHeart(ctx, r, color);
    if (shape === 'petal') return drawPetal(ctx, r, color);
    if (shape === 'droplet') return drawDroplet(ctx, r, color);
    if (shape === 'lantern') return drawLantern(ctx, r, color);
    return drawSparkle(ctx, r, color);
  }

  function createFestParticle(theme, w, h, randomY) {
    const pool = theme.shapes || [theme.shape || 'sparkle'];
    const shape = pool[Math.floor(Math.random() * pool.length)];
    const isUpright = (shape === 'snowman' || shape === 'krathong' || shape === 'pumpkin' || shape === 'skull' || shape === 'watergun' || shape === 'angpao');
    const size = theme.sizeMin + Math.random() * (theme.sizeMax - theme.sizeMin);
    const speed = theme.speedMin + Math.random() * (theme.speedMax - theme.speedMin);
    const isUp = theme.direction === 'up';
    return {
      shape,
      isUpright,
      x: Math.random() * w,
      y: randomY ? Math.random() * h : (isUp ? h + size * 2 : -size * 2),
      r: isUpright ? Math.max(size, 11) : size,
      vy: isUp ? -speed : speed,
      vx: (Math.random() - 0.5) * 0.6 + theme.wind * (0.4 + Math.random() * 0.6),
      wobble: Math.random() * Math.PI * 2,
      wobbleSpeed: 0.012 + Math.random() * 0.02,
      rot: isUpright ? (Math.random() - 0.5) * 0.35 : Math.random() * Math.PI * 2,
      rotSpeed: isUpright ? (Math.random() - 0.5) * 0.008 : (Math.random() - 0.5) * 0.03,
      alpha: isUpright ? 0.92 : (0.6 + Math.random() * 0.38),
      color: theme.colors[Math.floor(Math.random() * theme.colors.length)]
    };
  }

  function spawnClickSplash(x, y) {
    const theme = FESTIVAL_THEMES[festMode];
    if (!theme || !festClickBurst || !festCanvas) return;
    const now = performance.now ? performance.now() : Date.now();
    // Throttle rapid clicks/taps so spamming never freezes the UI
    if (now - lastSplashAt < 90) return;
    lastSplashAt = now;

    const count = festMode === 'snow' ? 9 : 8;
    // Soft frosty ring ripple on click
    festBursts.push({
      type: 'ring',
      x, y,
      r: 4,
      maxR: festMode === 'snow' ? 36 : 30,
      alpha: 0.72,
      color: theme.burstColors[0]
    });
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
      const spd = 1.6 + Math.random() * 3.2;
      const useFlake = (festMode === 'snow' && i % 3 === 0);
      festBursts.push({
        type: 'shard',
        shape: useFlake ? 'snowflake' : theme.burstShape,
        x, y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - (theme.direction === 'up' ? 1.4 : 0.9),
        gravity: theme.direction === 'up' ? -0.035 : 0.1,
        r: 3.4 + Math.random() * 3.8,
        rot: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 0.16,
        alpha: 0.96,
        decay: 0.028 + Math.random() * 0.015,
        color: theme.burstColors[Math.floor(Math.random() * theme.burstColors.length)]
      });
    }
    // Hard cap active burst particles to guarantee smooth 60fps even on rapid tapping
    if (festBursts.length > MAX_BURSTS) festBursts.splice(0, festBursts.length - MAX_BURSTS);
  }

  function resizeFestivalCanvas() {
    if (!festCanvas || !festCtx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    festW = window.innerWidth;
    festH = window.innerHeight;
    festCanvas.width = Math.floor(festW * dpr);
    festCanvas.height = Math.floor(festH * dpr);
    festCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function stopFestivalFX() {
    if (festRaf) { cancelAnimationFrame(festRaf); festRaf = 0; }
    festMode = 'off';
    festParticles = [];
    festBursts = [];
    if (festCanvas) { festCanvas.remove(); festCanvas = null; festCtx = null; }
  }

  function startFestivalFX(mode, opts) {
    const file = (location.pathname.split('/').pop() || '').toLowerCase();
    if (file === 'receipt.html' || file === 'egg-receipt.html' || file === '404.html') return;
    if (!document.body) return;
    try { if (localStorage.getItem(FESTIVAL_PREF_KEY) === '1' && !(opts && opts.force)) return; } catch (e) {}

    const resolved = (!mode || mode === 'auto') ? detectAutoFestival() : String(mode).toLowerCase();
    if (resolved === 'off' || !FESTIVAL_THEMES[resolved]) {
      stopFestivalFX();
      return;
    }

    const reducedMotion = Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    festMode = resolved;
    festClickBurst = opts && typeof opts.clickBurst === 'boolean' ? opts.clickBurst : true;
    festDensity = (opts && opts.density) || (reducedMotion ? 'light' : 'normal');
    const theme = FESTIVAL_THEMES[festMode];

    if (!document.getElementById('sapsong-fest-print-style') && document.head) {
      const ps = document.createElement('style');
      ps.id = 'sapsong-fest-print-style';
      ps.textContent = '@media print { #sapsong-festival-canvas { display: none !important; } }';
      document.head.appendChild(ps);
    }

    if (!festCanvas) {
      festCanvas = document.createElement('canvas');
      festCanvas.id = 'sapsong-festival-canvas';
      festCanvas.className = 'no-print';
      festCanvas.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:99980;';
      document.body.appendChild(festCanvas);
      festCtx = festCanvas.getContext('2d');
    }

    resizeFestivalCanvas();

    const baseCount = festW < 640 ? 22 : 38;
    const mult = festDensity === 'light' ? 0.6 : (festDensity === 'festive' ? 1.35 : 1);
    const targetCount = Math.max(12, Math.round(baseCount * mult));
    festParticles = [];
    for (let i = 0; i < targetCount; i++) {
      festParticles.push(createFestParticle(theme, festW, festH, true));
    }

    if (!festBound) {
      festBound = true;
      window.addEventListener('resize', resizeFestivalCanvas);
      document.addEventListener('pointerdown', (e) => {
        if (festMode !== 'off' && festClickBurst && typeof e.clientX === 'number') {
          spawnClickSplash(e.clientX, e.clientY);
        }
      }, { passive: true });
    }

    if (festRaf) cancelAnimationFrame(festRaf);
    function tick() {
      festRaf = requestAnimationFrame(tick);
      if (document.hidden || !festCtx) return;
      const th = FESTIVAL_THEMES[festMode];
      if (!th) return;
      try {
        festCtx.clearRect(0, 0, festW, festH);

        // Ambient falling / floating festival particles (ZERO shadowBlur for silky 60fps!)
        for (let i = 0; i < festParticles.length; i++) {
          const p = festParticles[i];
          p.wobble += p.wobbleSpeed;
          p.x += p.vx + Math.sin(p.wobble) * 0.55;
          p.y += p.vy;
          p.rot += p.rotSpeed;
          if (p.isUpright && Math.abs(p.rot) > 0.38) p.rotSpeed = -p.rotSpeed;

          if (th.direction === 'up') {
            if (p.y < -p.r * 3) festParticles[i] = createFestParticle(th, festW, festH, false);
          } else {
            if (p.y > festH + p.r * 3) festParticles[i] = createFestParticle(th, festW, festH, false);
          }
          if (p.x > festW + p.r * 3) p.x = -p.r * 2;
          if (p.x < -p.r * 3) p.x = festW + p.r * 2;

          festCtx.save();
          festCtx.globalAlpha = p.alpha;
          festCtx.translate(p.x, p.y);
          festCtx.rotate(p.rot);
          drawFestShape(festCtx, p.shape, p.r, p.color);
          festCtx.restore();
        }

        // Interactive click/tap ice & sparkle splashes (ZERO shadowBlur, hard-capped)
        for (let i = festBursts.length - 1; i >= 0; i--) {
          const b = festBursts[i];
          if (b.type === 'ring') {
            b.r += (b.maxR - b.r) * 0.2;
            b.alpha -= 0.055;
            if (b.alpha <= 0.03) { festBursts.splice(i, 1); continue; }
            festCtx.save();
            festCtx.globalAlpha = b.alpha;
            festCtx.strokeStyle = b.color;
            festCtx.lineWidth = 2;
            festCtx.beginPath();
            festCtx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
            festCtx.stroke();
            festCtx.restore();
            continue;
          }
          b.x += b.vx;
          b.y += b.vy;
          b.vx *= 0.95;
          b.vy = b.vy * 0.95 + b.gravity;
          b.rot += b.rotSpeed;
          b.alpha -= b.decay;
          if (b.alpha <= 0.03) { festBursts.splice(i, 1); continue; }
          festCtx.save();
          festCtx.globalAlpha = b.alpha;
          festCtx.translate(b.x, b.y);
          festCtx.rotate(b.rot);
          drawFestShape(festCtx, b.shape, b.r, b.color);
          festCtx.restore();
        }
      } catch (e) {}
    }
    tick();
  }

  async function initFestivalFX() {
    // Start auto-detected seasonal effect immediately for zero visual delay
    startFestivalFX('auto', { clickBurst: true, density: 'normal' });
    try {
      const r = await fetch(FESTIVAL_DB_URL);
      const cfg = r.ok ? await r.json() : null;
      if (cfg && typeof cfg === 'object') {
        startFestivalFX(cfg.mode || 'auto', {
          clickBurst: cfg.clickBurst !== false,
          density: cfg.density || 'normal'
        });
      }
    } catch (e) {}
  }

  function setFestivalEnabled(enabled) {
    try {
      if (enabled) localStorage.removeItem(FESTIVAL_PREF_KEY);
      else localStorage.setItem(FESTIVAL_PREF_KEY, '1');
    } catch (e) {}
    if (enabled) initFestivalFX();
    else stopFestivalFX();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => initFestivalFX());
  } else {
    initFestivalFX();
  }

  window.SapsongFX = {
    playPop, playTick, playWinChime, confetti, vibrate,
    openSpinWheel, openScratchCard, enableShake, bindHoloCards,
    startFestivalFX, stopFestivalFX, setFestivalEnabled, detectAutoFestival,
    FESTIVAL_THEMES
  };
})();
