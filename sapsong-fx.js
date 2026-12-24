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

  function detectAutoFestival(now) {
    const d = now || new Date();
    const m = d.getMonth() + 1; // 1..12
    const day = d.getDate();
    if (m === 12 || (m === 1 && day <= 10)) return 'snow';
    if ((m === 1 && day >= 20) || (m === 2 && day <= 10)) return 'cny';
    if (m === 2 && day >= 11 && day <= 16) return 'valentine';
    if (m === 4 && day >= 10 && day <= 18) return 'songkran';
    if ((m === 10 && day >= 25) || (m === 11 && day === 1)) return 'halloween';
    if (m === 11 && day >= 2 && day <= 30) return 'loykrathong';
    return 'off';
  }

  const FESTIVAL_THEMES = {
    snow: {
      name: '❄️ หิมะคริสต์มาส / ปีใหม่',
      direction: 'down',
      colors: ['#38bdf8', '#0ea5e9', '#60a5fa', '#7dd3fc', '#0284c7'],
      burstColors: ['#0ea5e9', '#38bdf8', '#7dd3fc', '#60a5fa', '#e0f2fe'],
      shape: 'snowflake',
      burstShape: 'ice',
      wind: 0.38,
      speedMin: 0.65,
      speedMax: 1.7,
      sizeMin: 6.5,
      sizeMax: 15
    },
    songkran: {
      name: '💦 สงกรานต์ (หยดน้ำ & ดอกคูณ)',
      direction: 'down',
      colors: ['#0284c7', '#0ea5e9', '#38bdf8', '#eab308', '#f59e0b'],
      burstColors: ['#0284c7', '#0ea5e9', '#38bdf8', '#7dd3fc', '#facc15'],
      shape: 'droplet',
      burstShape: 'droplet',
      wind: 0.22,
      speedMin: 1.1,
      speedMax: 2.4,
      sizeMin: 6,
      sizeMax: 12.5
    },
    valentine: {
      name: '💖 วาเลนไทน์ (หัวใจพาสเทล)',
      direction: 'down',
      colors: ['#ec4899', '#f43f5e', '#f472b6', '#fb7185', '#e11d48'],
      burstColors: ['#ec4899', '#f43f5e', '#f472b6', '#fb7185', '#fda4af'],
      shape: 'heart',
      burstShape: 'heart',
      wind: 0.4,
      speedMin: 0.6,
      speedMax: 1.5,
      sizeMin: 6.5,
      sizeMax: 13.5
    },
    cny: {
      name: '🧧 ตรุษจีน (ดอกเหมย & ประกายทอง)',
      direction: 'down',
      colors: ['#e11d48', '#fb7185', '#f59e0b', '#d97706', '#f43f5e'],
      burstColors: ['#f59e0b', '#fbbf24', '#ef4444', '#e11d48', '#fb7185'],
      shape: 'petal',
      burstShape: 'sparkle',
      wind: 0.55,
      speedMin: 0.7,
      speedMax: 1.6,
      sizeMin: 6.5,
      sizeMax: 12.5
    },
    sakura: {
      name: '🌸 ซากุระ (กลีบดอกไม้พริ้วไหว)',
      direction: 'down',
      colors: ['#f472b6', '#f9a8d4', '#ec4899', '#fb7185', '#fda4af'],
      burstColors: ['#ec4899', '#f472b6', '#f9a8d4', '#fbcfe8'],
      shape: 'petal',
      burstShape: 'petal',
      wind: 0.75,
      speedMin: 0.6,
      speedMax: 1.45,
      sizeMin: 6.5,
      sizeMax: 12.5
    },
    loykrathong: {
      name: '🏮 ลอยกระทง (โคมลอย & ละอองทอง)',
      direction: 'up',
      colors: ['#f59e0b', '#d97706', '#fbbf24', '#ea580c', '#fb923c'],
      burstColors: ['#f59e0b', '#fbbf24', '#ea580c', '#fde047'],
      shape: 'lantern',
      burstShape: 'sparkle',
      wind: 0.22,
      speedMin: 0.5,
      speedMax: 1.25,
      sizeMin: 7.5,
      sizeMax: 15
    },
    halloween: {
      name: '🎃 ฮาโลวีน (ใบไม้ร่วง & ดาววิบวับ)',
      direction: 'down',
      colors: ['#ea580c', '#f97316', '#9333ea', '#d97706', '#a855f7'],
      burstColors: ['#ea580c', '#9333ea', '#f59e0b', '#a855f7'],
      shape: 'sparkle',
      burstShape: 'sparkle',
      wind: 0.5,
      speedMin: 0.7,
      speedMax: 1.65,
      sizeMin: 6,
      sizeMax: 12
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
    const grad = ctx.createRadialGradient(0, 0, r * 0.15, 0, 0, r * 1.5);
    grad.addColorStop(0, '#fef9c3');
    grad.addColorStop(0.5, color);
    grad.addColorStop(1, 'rgba(251,191,36,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(-r * 0.48, -r * 0.68, r * 0.96, r * 1.25, r * 0.28) : ctx.rect(-r * 0.48, -r * 0.68, r * 0.96, r * 1.25);
    ctx.fill();
  }

  function drawFestShape(ctx, shape, r, color) {
    if (shape === 'snowflake') return drawSnowflake(ctx, r, color);
    if (shape === 'ice') return drawIceShard(ctx, r, color);
    if (shape === 'heart') return drawHeart(ctx, r, color);
    if (shape === 'petal') return drawPetal(ctx, r, color);
    if (shape === 'droplet') return drawDroplet(ctx, r, color);
    if (shape === 'lantern') return drawLantern(ctx, r, color);
    return drawSparkle(ctx, r, color);
  }

  function createFestParticle(theme, w, h, randomY) {
    const size = theme.sizeMin + Math.random() * (theme.sizeMax - theme.sizeMin);
    const speed = theme.speedMin + Math.random() * (theme.speedMax - theme.speedMin);
    const isUp = theme.direction === 'up';
    return {
      x: Math.random() * w,
      y: randomY ? Math.random() * h : (isUp ? h + size * 2 : -size * 2),
      r: size,
      vy: isUp ? -speed : speed,
      vx: (Math.random() - 0.5) * 0.6 + theme.wind * (0.4 + Math.random() * 0.6),
      wobble: Math.random() * Math.PI * 2,
      wobbleSpeed: 0.012 + Math.random() * 0.02,
      rot: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 0.03,
      alpha: 0.55 + Math.random() * 0.42,
      color: theme.colors[Math.floor(Math.random() * theme.colors.length)]
    };
  }

  function spawnClickSplash(x, y) {
    const theme = FESTIVAL_THEMES[festMode];
    if (!theme || !festClickBurst || !festCanvas) return;
    const count = festMode === 'snow' ? 14 : 11;
    // Soft frosty ring ripple on click
    festBursts.push({
      type: 'ring',
      x, y,
      r: 4,
      maxR: festMode === 'snow' ? 38 : 32,
      alpha: 0.72,
      color: theme.burstColors[0]
    });
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
      const spd = 1.6 + Math.random() * 3.4;
      const useFlake = (festMode === 'snow' && i % 3 === 0);
      festBursts.push({
        type: 'shard',
        shape: useFlake ? 'snowflake' : theme.burstShape,
        x, y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - (theme.direction === 'up' ? 1.4 : 0.9),
        gravity: theme.direction === 'up' ? -0.035 : 0.095,
        r: 3.2 + Math.random() * 4.2,
        rot: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 0.16,
        alpha: 0.96,
        decay: 0.022 + Math.random() * 0.014,
        color: theme.burstColors[Math.floor(Math.random() * theme.burstColors.length)]
      });
    }
    if (festBursts.length > 160) festBursts.splice(0, festBursts.length - 160);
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

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let W = window.innerWidth;
    let H = window.innerHeight;
    function resize() {
      if (!festCanvas || !festCtx) return;
      W = window.innerWidth;
      H = window.innerHeight;
      festCanvas.width = Math.floor(W * dpr);
      festCanvas.height = Math.floor(H * dpr);
      festCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    resize();

    const baseCount = W < 640 ? 26 : 44;
    const mult = festDensity === 'light' ? 0.6 : (festDensity === 'festive' ? 1.45 : 1);
    const targetCount = Math.max(12, Math.round(baseCount * mult));
    festParticles = [];
    for (let i = 0; i < targetCount; i++) {
      festParticles.push(createFestParticle(theme, W, H, true));
    }

    if (!festBound) {
      festBound = true;
      window.addEventListener('resize', resize);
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
      festCtx.clearRect(0, 0, W, H);

      // Ambient falling / floating festival particles
      for (let i = 0; i < festParticles.length; i++) {
        const p = festParticles[i];
        p.wobble += p.wobbleSpeed;
        p.x += p.vx + Math.sin(p.wobble) * 0.55;
        p.y += p.vy;
        p.rot += p.rotSpeed;

        if (th.direction === 'up') {
          if (p.y < -p.r * 3) festParticles[i] = createFestParticle(th, W, H, false);
        } else {
          if (p.y > H + p.r * 3) festParticles[i] = createFestParticle(th, W, H, false);
        }
        if (p.x > W + p.r * 3) p.x = -p.r * 2;
        if (p.x < -p.r * 3) p.x = W + p.r * 2;

        festCtx.save();
        festCtx.globalAlpha = p.alpha;
        festCtx.translate(p.x, p.y);
        festCtx.rotate(p.rot);
        if (th.shape === 'snowflake') {
          festCtx.shadowColor = 'rgba(56, 189, 248, 0.55)';
          festCtx.shadowBlur = 5;
        }
        drawFestShape(festCtx, th.shape, p.r, p.color);
        festCtx.restore();
      }

      // Interactive click/tap ice & sparkle splashes
      for (let i = festBursts.length - 1; i >= 0; i--) {
        const b = festBursts[i];
        if (b.type === 'ring') {
          b.r += (b.maxR - b.r) * 0.16;
          b.alpha -= 0.045;
          if (b.alpha <= 0.02) { festBursts.splice(i, 1); continue; }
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
        b.vx *= 0.96;
        b.vy = b.vy * 0.96 + b.gravity;
        b.rot += b.rotSpeed;
        b.alpha -= b.decay;
        if (b.alpha <= 0.02) { festBursts.splice(i, 1); continue; }
        festCtx.save();
        festCtx.globalAlpha = b.alpha;
        festCtx.translate(b.x, b.y);
        festCtx.rotate(b.rot);
        if (festMode === 'snow') {
          festCtx.shadowColor = 'rgba(125, 211, 252, 0.75)';
          festCtx.shadowBlur = 6;
        }
        drawFestShape(festCtx, b.shape, b.r, b.color);
        festCtx.restore();
      }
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
