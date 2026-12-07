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

  window.SapsongFX = {
    playPop, playTick, playWinChime, confetti, vibrate,
    openSpinWheel, openScratchCard, enableShake, bindHoloCards
  };
})();
