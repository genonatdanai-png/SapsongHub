/* SAPSONG HUB — Cinema Food-Effect Engine (food-effect.js v137)
 * Reusable across Restaurant (index.html), Dim Sum (dimsum.html), and Gift/Cake (gift.html).
 * Performance guarantees:
 *  - Hero 3D Orbital Canvas (380x380) auto-pauses via IntersectionObserver when off-screen
 *  - Menu card effects (steam, chilled frost, golden sparkle, sheen, 3D glare) are 100% GPU CSS
 *  - Non-blocking golden celebration toast never obscures checkout/receipt/QR modals
 *  - Supports 3 shop-owner modes: 'full' (Hero 3D + all cards), 'cards' (cards only), 'off'
 */
(function (global) {
  'use strict';
  if (global.SapsongFoodFX) return;

  const STYLE_ID = 'sapsong-food-fx-style';

  function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const st = document.createElement('style');
    st.id = STYLE_ID;
    st.textContent = `
      /* ================= 1. Cinema 3D Orbital Hero Showcase ================= */
      .sfx-hero {
        position: relative;
        border-radius: 26px;
        background: #100e0c;
        border: 1px solid rgba(205, 187, 140, 0.28);
        color: #f8f5ee;
        overflow: hidden;
        box-shadow: 0 22px 52px rgba(17, 15, 13, 0.26);
      }
      .sfx-glow-a,
      .sfx-glow-b {
        position: absolute;
        border-radius: 50%;
        pointer-events: none;
        filter: blur(72px);
        transition: background 0.85s cubic-bezier(0.22, 1, 0.36, 1);
        will-change: background;
      }
      .sfx-glow-a { width: 420px; height: 420px; top: -110px; right: -40px; opacity: 0.46; }
      .sfx-glow-b { width: 320px; height: 320px; bottom: -120px; left: -30px; opacity: 0.26; }
      .sfx-ghost {
        position: absolute;
        inset: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        pointer-events: none;
        user-select: none;
        font-family: Georgia, "Times New Roman", serif;
        font-size: clamp(54px, 11vw, 138px);
        font-weight: 700;
        letter-spacing: 0.14em;
        color: rgba(255, 250, 240, 0.045);
        white-space: nowrap;
        transition: transform 0.65s cubic-bezier(0.22, 1, 0.36, 1);
      }
      .sfx-hero-top {
        position: relative;
        z-index: 6;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 14px 20px 0;
      }
      .sfx-hero-kicker {
        font-size: 11px;
        font-weight: 700;
        letter-spacing: 0.12em;
        text-transform: uppercase;
        color: #cdbb8c;
      }
      .sfx-hero-pills {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 6px;
      }
      .sfx-pill {
        border: 1px solid rgba(205, 187, 140, 0.28);
        background: rgba(255, 254, 250, 0.06);
        color: rgba(248, 245, 238, 0.78);
        font-size: 11px;
        font-weight: 600;
        padding: 4px 10px;
        border-radius: 999px;
        cursor: pointer;
        transition: all 0.18s ease;
        white-space: nowrap;
      }
      .sfx-pill.on {
        border-color: #cdbb8c;
        background: rgba(205, 187, 140, 0.2);
        color: #fffefa;
      }
      .sfx-hero-grid {
        position: relative;
        z-index: 5;
        display: grid;
        grid-template-columns: 1fr;
        gap: 20px;
        align-items: center;
        padding: 14px 20px 22px;
      }
      @media (min-width: 860px) {
        .sfx-hero-grid {
          grid-template-columns: 1.05fr 0.95fr;
          padding: 16px 32px 28px;
          gap: 28px;
        }
      }
      .sfx-info { display: flex; flex-direction: column; gap: 12px; min-width: 0; order: 2; }
      @media (min-width: 860px) { .sfx-info { order: 1; } }
      .sfx-stage-col { display: flex; justify-content: center; align-items: center; padding: 10px 0; order: 1; }
      @media (min-width: 860px) { .sfx-stage-col { order: 2; } }

      .sfx-badges { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
      .sfx-idx-pill {
        font-family: Georgia, serif;
        font-size: 11px;
        font-weight: 700;
        letter-spacing: 0.08em;
        color: #cdbb8c;
        padding: 3px 9px;
        border-radius: 999px;
        border: 1px solid rgba(205, 187, 140, 0.42);
        background: rgba(205, 187, 140, 0.1);
      }
      .sfx-tag-pill {
        font-size: 11px;
        font-weight: 600;
        color: #f4ece0;
        padding: 3px 10px;
        border-radius: 999px;
        background: rgba(255, 255, 255, 0.1);
      }
      .sfx-title {
        margin: 0;
        font-size: clamp(20px, 2.7vw, 30px);
        font-weight: 700;
        line-height: 1.24;
        color: #fffefa;
      }
      .sfx-desc {
        margin: 0;
        font-size: 13px;
        line-height: 1.55;
        color: #c7bfb2;
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
      }
      .sfx-actions {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 10px;
        padding-top: 2px;
      }
      .sfx-price {
        font-size: 26px;
        font-weight: 800;
        color: #cdbb8c;
        font-variant-numeric: tabular-nums;
        margin-right: 4px;
      }
      .sfx-cta {
        border: none;
        background: #cdbb8c;
        color: #110f0d;
        font-size: 13px;
        font-weight: 800;
        padding: 10px 20px;
        border-radius: 999px;
        cursor: pointer;
        box-shadow: 0 10px 24px rgba(0, 0, 0, 0.35);
        transition: transform 0.15s ease, background 0.18s ease;
      }
      .sfx-cta:hover { background: #e1d2a7; }
      .sfx-cta:active { transform: scale(0.96); }
      .sfx-nav-btn {
        width: 38px;
        height: 38px;
        border-radius: 999px;
        border: 1px solid rgba(205, 187, 140, 0.36);
        background: rgba(255, 255, 255, 0.06);
        color: #f8f5ee;
        font-size: 15px;
        font-weight: 700;
        cursor: pointer;
        transition: all 0.18s ease;
      }
      .sfx-nav-btn:hover { background: #cdbb8c; color: #110f0d; }

      .sfx-thumbs {
        display: flex;
        align-items: center;
        gap: 9px;
        overflow-x: auto;
        padding: 4px 2px;
        scrollbar-width: none;
      }
      .sfx-thumbs::-webkit-scrollbar { display: none; }
      .sfx-thumb {
        width: 46px;
        height: 46px;
        border-radius: 50%;
        padding: 2px;
        border: 1.5px solid rgba(205, 187, 140, 0.25);
        background: rgba(255, 255, 255, 0.04);
        cursor: pointer;
        flex-shrink: 0;
        transition: transform 0.22s ease, border-color 0.22s ease, box-shadow 0.22s ease;
      }
      @media (max-width: 480px) {
        .sfx-thumbs { gap: 7px; }
        .sfx-thumb { width: 41px; height: 41px; }
      }
      .sfx-thumb img { width: 100%; height: 100%; border-radius: 50%; object-fit: cover; display: block; }
      .sfx-thumb.active {
        border-color: #cdbb8c;
        transform: scale(1.14);
        box-shadow: 0 0 0 3px rgba(205, 187, 140, 0.24);
      }

      /* 3D Orbital Floating Plate */
      .sfx-plate-stage {
        position: relative;
        width: min(296px, 66vw);
        height: min(296px, 66vw);
        perspective: 1000px;
        touch-action: pan-y;
        cursor: grab;
      }
      .sfx-plate-stage:active { cursor: grabbing; }
      @keyframes sfxOrbitSpin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
      .sfx-orbit-ring {
        position: absolute;
        inset: -14px;
        border-radius: 50%;
        border: 1px dashed rgba(205, 187, 140, 0.34);
        pointer-events: none;
        animation: sfxOrbitSpin 44s linear infinite;
      }
      .sfx-orbit-ring::before,
      .sfx-orbit-ring::after {
        content: "";
        position: absolute;
        width: 6px;
        height: 6px;
        border-radius: 50%;
        background: #cdbb8c;
        box-shadow: 0 0 10px #cdbb8c;
      }
      .sfx-orbit-ring::before { top: -3px; left: 50%; transform: translateX(-50%); }
      .sfx-orbit-ring::after  { bottom: -3px; left: 50%; transform: translateX(-50%); opacity: 0.5; }

      .sfx-tilt-wrap {
        position: relative;
        width: 100%;
        height: 100%;
        transform-style: preserve-3d;
        transition: transform 0.16s ease-out;
        will-change: transform;
      }
      .sfx-plate-shadow {
        position: absolute;
        inset: 12px;
        border-radius: 50%;
        box-shadow: 0 34px 56px rgba(0, 0, 0, 0.68), 0 10px 20px rgba(0, 0, 0, 0.48);
        pointer-events: none;
        transform: translateZ(-18px);
      }
      .sfx-plate-disc {
        position: relative;
        width: 100%;
        height: 100%;
        border-radius: 50%;
        overflow: hidden;
        border: 2.5px solid rgba(205, 187, 140, 0.56);
        background: #181411;
        transition: transform 0.58s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.36s ease, filter 0.36s ease;
        will-change: transform, opacity, filter;
      }
      .sfx-plate-disc.out-l { transform: translate3d(-96px, 28px, 0) rotate(-34deg) scale(0.76); opacity: 0; filter: blur(4px); }
      .sfx-plate-disc.out-r { transform: translate3d(96px, 28px, 0) rotate(34deg) scale(0.76); opacity: 0; filter: blur(4px); }
      .sfx-plate-disc.in-r  { transform: translate3d(92px, 26px, 0) rotate(32deg) scale(0.78); opacity: 0; filter: blur(4px); transition: none; }
      .sfx-plate-disc.in-l  { transform: translate3d(-92px, 26px, 0) rotate(-32deg) scale(0.78); opacity: 0; filter: blur(4px); transition: none; }
      .sfx-plate-disc img {
        width: 100%;
        height: 100%;
        object-fit: cover;
        transform: scale(1.1);
        transition: transform 0.65s cubic-bezier(0.22, 1, 0.36, 1);
        pointer-events: none;
      }
      .sfx-plate-stage:hover .sfx-plate-disc img { transform: scale(1.15); }
      .sfx-plate-glare {
        position: absolute;
        inset: 0;
        border-radius: 50%;
        pointer-events: none;
        opacity: 0;
        transition: opacity 0.28s ease;
        background: radial-gradient(circle at var(--gx, 50%) var(--gy, 35%), rgba(255, 250, 238, 0.34), rgba(255, 245, 220, 0.08) 38%, transparent 66%);
        mix-blend-mode: screen;
      }
      .sfx-plate-stage:hover .sfx-plate-glare { opacity: 1; }
      .sfx-canvas {
        position: absolute;
        left: 50%;
        top: 50%;
        width: 134%;
        height: 134%;
        transform: translate(-50%, -56%);
        pointer-events: none;
        z-index: 12;
      }
      .sfx-depth-chip {
        position: absolute;
        z-index: 14;
        padding: 4px 10px;
        border-radius: 999px;
        font-size: 11px;
        font-weight: 600;
        white-space: nowrap;
        background: rgba(17, 15, 13, 0.8);
        backdrop-filter: blur(10px);
        -webkit-backdrop-filter: blur(10px);
        border: 1px solid rgba(205, 187, 140, 0.44);
        color: #f6efe2;
        box-shadow: 0 10px 22px rgba(0, 0, 0, 0.38);
        transform: translateZ(36px);
        pointer-events: none;
      }

      /* ================= 2. Card-Level Pure GPU Food Effects (Zero-Lag) ================= */
      .sfx-card-enhanced {
        transition: transform 0.22s ease-out, box-shadow 0.28s ease, border-color 0.25s ease;
        will-change: transform;
      }
      .sfx-media-host {
        position: relative !important;
        overflow: hidden !important;
      }
      @keyframes sfxPlumeA {
        0%   { transform: translate3d(0, 12px, 0) scale(0.75, 0.8) rotate(-4deg); opacity: 0; }
        25%  { opacity: 0.42; }
        65%  { transform: translate3d(10px, -24px, 0) scale(1.16, 1.14) rotate(5deg); opacity: 0.24; }
        100% { transform: translate3d(-7px, -54px, 0) scale(1.44, 1.28) rotate(-4deg); opacity: 0; }
      }
      @keyframes sfxPlumeB {
        0%   { transform: translate3d(0, 14px, 0) scale(0.8, 0.75) rotate(5deg); opacity: 0; }
        28%  { opacity: 0.36; }
        62%  { transform: translate3d(-12px, -22px, 0) scale(1.14, 1.1) rotate(-5deg); opacity: 0.2; }
        100% { transform: translate3d(8px, -50px, 0) scale(1.38, 1.24) rotate(4deg); opacity: 0; }
      }
      .sfx-steam-wrap {
        position: absolute;
        inset: 0;
        pointer-events: none;
        overflow: hidden;
        z-index: 4;
      }
      .sfx-plume {
        position: absolute;
        bottom: 14%;
        width: 38px;
        height: 70px;
        border-radius: 50%;
        filter: blur(11px);
        background: radial-gradient(ellipse at center, rgba(255, 251, 242, 0.68) 0%, rgba(255, 242, 220, 0.22) 56%, transparent 80%);
        mix-blend-mode: screen;
        animation: sfxPlumeA 3.5s ease-out infinite;
      }
      .sfx-plume.p1 { left: 26%; }
      .sfx-plume.p2 { left: 46%; width: 46px; animation: sfxPlumeB 4.1s ease-out 1.1s infinite; }
      .sfx-plume.p3 { left: 62%; width: 34px; animation: sfxPlumeA 3.3s ease-out 2.0s infinite; }

      @keyframes sfxGlint {
        0%, 100% { transform: scale(0.45) rotate(0deg); opacity: 0.18; }
        50%      { transform: scale(1.22) rotate(45deg); opacity: 0.94; }
      }
      .sfx-glint {
        position: absolute;
        width: 15px;
        height: 15px;
        pointer-events: none;
        animation: sfxGlint 2.5s ease-in-out infinite;
      }
      .sfx-glint.cold { filter: drop-shadow(0 0 6px rgba(186, 230, 253, 0.92)); }
      .sfx-glint.gold { filter: drop-shadow(0 0 6px rgba(230, 211, 163, 0.95)); }

      @keyframes sfxGoldSweep {
        0%, 66% { transform: translate3d(-160%, 0, 0) skewX(-22deg); }
        100%    { transform: translate3d(280%, 0, 0) skewX(-22deg); }
      }
      .sfx-gold-sheen {
        position: absolute;
        inset: 0;
        width: 44%;
        pointer-events: none;
        z-index: 5;
        background: linear-gradient(105deg, transparent 15%, rgba(205, 187, 140, 0.32) 50%, transparent 85%);
        animation: sfxGoldSweep 4.8s ease-in-out infinite;
      }
      .sfx-card-glare {
        position: absolute;
        inset: 0;
        pointer-events: none;
        z-index: 6;
        opacity: 0;
        transition: opacity 0.24s ease;
        background: radial-gradient(circle at var(--cx, 50%) var(--cy, 40%), rgba(255, 250, 236, 0.26), transparent 60%);
        mix-blend-mode: screen;
      }
      .sfx-card-enhanced:hover .sfx-card-glare { opacity: 1; }

      /* ================= 3. Photo-Orb Fly-to-Cart & Gold Celebration ================= */
      @keyframes sfxTrailFade {
        0%   { transform: scale(1); opacity: 0.9; }
        100% { transform: scale(0.1) translateY(-10px); opacity: 0; }
      }
      .sfx-trail {
        position: fixed;
        width: 6px;
        height: 6px;
        border-radius: 50%;
        background: #e6d3a3;
        box-shadow: 0 0 10px #cdbb8c;
        pointer-events: none;
        z-index: 99985;
        animation: sfxTrailFade 0.42s ease-out forwards;
      }
      @keyframes sfxPricePop {
        0%   { transform: translate3d(0, 0, 0) scale(0.82); opacity: 0; }
        24%  { transform: translate3d(0, -12px, 0) scale(1.06); opacity: 1; }
        100% { transform: translate3d(0, -46px, 0) scale(0.94); opacity: 0; }
      }
      .sfx-price-pop {
        position: fixed;
        z-index: 99990;
        pointer-events: none;
        padding: 3px 11px;
        border-radius: 999px;
        background: rgba(17, 15, 13, 0.92);
        border: 1px solid #cdbb8c;
        color: #e6d3a3;
        font-size: 12px;
        font-weight: 700;
        box-shadow: 0 10px 22px rgba(0, 0, 0, 0.35);
        animation: sfxPricePop 0.78s cubic-bezier(0.16, 1, 0.3, 1) forwards;
      }
      @keyframes sfxGoldBurst {
        0%   { transform: translate3d(0, 0, 0) scale(1); opacity: 1; }
        100% { transform: translate3d(var(--bx), var(--by), 0) scale(0.15) rotate(220deg); opacity: 0; }
      }
      .sfx-gold-spark {
        position: fixed;
        z-index: 99992;
        pointer-events: none;
        width: 7px;
        height: 7px;
        border-radius: 50%;
        background: radial-gradient(circle, #fffbeb, #cdbb8c);
        box-shadow: 0 0 10px #cdbb8c;
        animation: sfxGoldBurst 0.95s cubic-bezier(0.16, 1, 0.3, 1) forwards;
      }
      @keyframes sfxBannerIn {
        0%   { transform: translate3d(-50%, -22px, 0) scale(0.92); opacity: 0; }
        14%  { transform: translate3d(-50%, 0, 0) scale(1); opacity: 1; }
        84%  { transform: translate3d(-50%, 0, 0) scale(1); opacity: 1; }
        100% { transform: translate3d(-50%, -18px, 0) scale(0.95); opacity: 0; }
      }
      .sfx-celebrate-banner {
        position: fixed;
        top: 72px;
        left: 50%;
        z-index: 99995;
        pointer-events: none;
        display: flex;
        align-items: center;
        gap: 11px;
        padding: 10px 18px 10px 12px;
        border-radius: 999px;
        background: rgba(17, 15, 13, 0.94);
        border: 1.5px solid #cdbb8c;
        color: #fffefa;
        box-shadow: 0 18px 40px rgba(0, 0, 0, 0.45);
        max-width: min(92vw, 420px);
        animation: sfxBannerIn 2.8s cubic-bezier(0.22, 1, 0.36, 1) forwards;
      }
      .sfx-celebrate-thumb {
        width: 36px;
        height: 36px;
        border-radius: 50%;
        overflow: hidden;
        border: 1.5px solid #cdbb8c;
        background: #3a4534;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 16px;
        flex-shrink: 0;
      }
      .sfx-celebrate-thumb img { width: 100%; height: 100%; object-fit: cover; }
      @keyframes sfxBarBounce {
        0%, 100% { transform: scale(1); }
        40% { transform: scale(1.045); }
        72% { transform: scale(0.98); }
      }
      .sfx-bar-bounce { animation: sfxBarBounce 0.36s cubic-bezier(0.22, 1, 0.36, 1); }
      @media (prefers-reduced-motion: reduce) {
        .sfx-orbit-ring, .sfx-plume, .sfx-glint, .sfx-gold-sheen { animation: none !important; }
      }
    `;
    document.head.appendChild(st);
  }

  // ================= Auto Temperature / Vibe Detection =================
  const COLD_RE = /(เย็น|ปั่น|โซดา|น้ำแข็ง|ไอศกรีม|บิงซู|เค้ก|พุดดิ้ง|พานาคอตต้า|ชานม|ไข่มุก|มัทฉะ|สมูทตี้|น้ำผลไม้|น้ำเปล่า|น้ำอัดลม|โค้ก|เป๊ปซี่|สไปรท์|เบียร์|สลัด|ซาชิมิ|ซูชิ|ผลไม้|iced|cold|frappe|smoothie|soda|juice|shake|matcha|latte|americano|cake|bingsu|ice|salad|sashimi|sushi|dessert|bakery)/i;
  const HOT_OVERRIDE_RE = /(ร้อน|อุ่น|อบ|ย่าง|นึ่ง|ต้ม|ผัด|ทอด|ครอฟเฟิล|ก๋วยเตี๋ยว|ราเม็ง|พาสต้า|ข้าว|ซุป|สเต็ก|ติ่มซำ|ฮะเก๋า|ขนมจีบ|ซาลาเปา|กะเพรา|แกง|hot|warm|grilled|fried|steamed|soup|pasta|croffle|steak|wagyu)/i;
  const GIFT_CAKE_RE = /(เค้ก|บราวนี่|มาการอง|ขนม|ช็อกโกแลต|พาย|cake|sweet|bakery|macaron|brownie)/i;

  function detectTemp(item, systemType) {
    if (!item) return 'hot';
    if (item.fxTemp && ['hot', 'cold', 'sparkle', 'off'].includes(item.fxTemp)) {
      return item.fxTemp;
    }
    const text = `${item.name || ''} ${item.category || ''} ${item.station || ''} ${item.desc || ''} ${item.description || ''}`;
    if (systemType === 'gift') {
      return GIFT_CAKE_RE.test(text) ? 'cold' : 'sparkle';
    }
    if (item.station === 'drink') {
      return HOT_OVERRIDE_RE.test(text) ? 'hot' : 'cold';
    }
    if (COLD_RE.test(text) && !HOT_OVERRIDE_RE.test(text)) {
      return 'cold';
    }
    return 'hot';
  }

  function moodForTemp(temp, idx) {
    if (temp === 'cold') {
      return idx % 2 === 0
        ? {
            glowA: 'radial-gradient(circle, #15803d 0%, #14532d 48%, transparent 72%)',
            glowB: 'radial-gradient(circle, #38bdf8 0%, #0b261c 55%, transparent 75%)',
            ember: '186, 230, 253',
            chip: '❄️ เย็นสดชื่น',
            ghost: 'CHILLED'
          }
        : {
            glowA: 'radial-gradient(circle, #9f1239 0%, #4c0519 48%, transparent 72%)',
            glowB: 'radial-gradient(circle, #fda4af 0%, #2b0b15 55%, transparent 75%)',
            ember: '253, 164, 175',
            chip: '❄️ หวานเย็นละมุน',
            ghost: 'ARTISAN'
          };
    }
    if (temp === 'sparkle') {
      return {
        glowA: 'radial-gradient(circle, #9d174d 0%, #4c0519 48%, transparent 72%)',
        glowB: 'radial-gradient(circle, #cdbb8c 0%, #291810 55%, transparent 75%)',
        ember: '230, 211, 163',
        chip: '✨ จัดทำพิเศษ',
        ghost: 'ATELIER'
      };
    }
    return idx % 2 === 0
      ? {
          glowA: 'radial-gradient(circle, #b45309 0%, #7c2d12 46%, transparent 72%)',
          glowB: 'radial-gradient(circle, #cdbb8c 0%, #451a03 55%, transparent 75%)',
          ember: '251, 146, 60',
          chip: '🔥 ปรุงสดร้อนๆ',
          ghost: 'SIGNATURE'
        }
      : {
          glowA: 'radial-gradient(circle, #a17c42 0%, #573e1d 48%, transparent 72%)',
          glowB: 'radial-gradient(circle, #e6d3a3 0%, #291f14 55%, transparent 75%)',
          ember: '230, 211, 163',
          chip: '✨ เชฟแนะนำ',
          ghost: 'CHEF PICK'
        };
  }

  function escHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  // ================= Hero 3D Orbital Instance Manager =================
  const heroRegistry = new Map();

  function destroyHero(mountEl) {
    const prev = heroRegistry.get(mountEl);
    if (!prev) return;
    if (prev.raf) cancelAnimationFrame(prev.raf);
    if (prev.autoTimer) clearInterval(prev.autoTimer);
    if (prev.obs) prev.obs.disconnect();
    heroRegistry.delete(mountEl);
  }

  function mountHero(mountElOrSelector, rawItems, opts) {
    injectStyles();
    const mountEl = typeof mountElOrSelector === 'string'
      ? document.querySelector(mountElOrSelector)
      : mountElOrSelector;
    if (!mountEl) return;

    const options = opts || {};
    const mode = options.mode || 'full';
    const systemType = options.systemType || 'food';

    if (mode !== 'full') {
      destroyHero(mountEl);
      mountEl.innerHTML = '';
      mountEl.classList.add('hidden');
      return;
    }

    // Pick dishes with valid images (prioritize recommended first, cap at 10 for clean orbit strip)
    const withImg = (Array.isArray(rawItems) ? rawItems : [])
      .filter(it => it && it.image && it.available !== false && it.isAvailable !== false && it.soldOut !== true && it.active !== false);
    const sorted = [
      ...withImg.filter(it => it.isRecommended),
      ...withImg.filter(it => !it.isRecommended)
    ].slice(0, 10);

    if (!sorted.length) {
      destroyHero(mountEl);
      mountEl.innerHTML = '';
      mountEl.classList.add('hidden');
      return;
    }

    // Skip full DOM rebuild if identical signature already mounted (still refresh live items + onSelect)
    const sig = sorted.map(it => `${it.name}|${it.price}|${it.image}|${it.fxTemp || ''}`).join(';;') + '|' + systemType;
    const existing = heroRegistry.get(mountEl);
    if (existing && existing.sig === sig) {
      existing.sorted = sorted;
      existing.onSelect = options.onSelect;
      mountEl.classList.remove('hidden');
      return;
    }

    destroyHero(mountEl);
    mountEl.classList.remove('hidden');

    const kicker = options.kicker || (systemType === 'dimsum' ? 'DIM SUM • CINEMA STEAM' : (systemType === 'gift' ? 'ATELIER • SIGNATURE GIFT' : 'CHEF SPOTLIGHT • LIVE FX'));
    const ctaText = options.ctaLabel || (systemType === 'gift' ? '✨ สั่งจัดชุดนี้' : '+ สั่งจานนี้');

    mountEl.innerHTML = `
      <div class="sfx-hero">
        <div class="sfx-glow-a"></div>
        <div class="sfx-glow-b"></div>
        <div class="sfx-ghost" aria-hidden="true">SIGNATURE</div>
        <div class="sfx-hero-top">
          <span class="sfx-hero-kicker">${escHtml(kicker)}</span>
          <div class="sfx-hero-pills">
            <button type="button" class="sfx-pill on" data-sfx-act="steam">💨 ควัน/ไอเย็น</button>
            <button type="button" class="sfx-pill" data-sfx-act="auto">▶ หมุนโชว์</button>
          </div>
        </div>
        <div class="sfx-hero-grid">
          <div class="sfx-info">
            <div class="sfx-badges">
              <span class="sfx-idx-pill">01 / ${String(sorted.length).padStart(2, '0')}</span>
              <span class="sfx-tag-pill"></span>
            </div>
            <h2 class="sfx-title"></h2>
            <p class="sfx-desc"></p>
            <div class="sfx-actions">
              <span class="sfx-price"></span>
              <button type="button" class="sfx-cta">${escHtml(ctaText)}</button>
              <button type="button" class="sfx-nav-btn" data-sfx-dir="-1" aria-label="ก่อนหน้า">←</button>
              <button type="button" class="sfx-nav-btn" data-sfx-dir="1" aria-label="ถัดไป">→</button>
            </div>
            <div class="sfx-thumbs"></div>
          </div>
          <div class="sfx-stage-col">
            <div class="sfx-plate-stage">
              <div class="sfx-orbit-ring" aria-hidden="true"></div>
              <div class="sfx-tilt-wrap">
                <div class="sfx-plate-shadow" aria-hidden="true"></div>
                <div class="sfx-plate-disc">
                  <img src="${escHtml(sorted[0].image)}" alt="">
                  <div class="sfx-plate-glare"></div>
                </div>
                <div class="sfx-depth-chip" style="top:6px;right:-8px;"></div>
              </div>
              <canvas class="sfx-canvas" width="380" height="380" aria-hidden="true"></canvas>
            </div>
          </div>
        </div>
      </div>
    `;

    const glowA = mountEl.querySelector('.sfx-glow-a');
    const glowB = mountEl.querySelector('.sfx-glow-b');
    const ghost = mountEl.querySelector('.sfx-ghost');
    const idxPill = mountEl.querySelector('.sfx-idx-pill');
    const tagPill = mountEl.querySelector('.sfx-tag-pill');
    const titleEl = mountEl.querySelector('.sfx-title');
    const descEl = mountEl.querySelector('.sfx-desc');
    const priceEl = mountEl.querySelector('.sfx-price');
    const ctaBtn = mountEl.querySelector('.sfx-cta');
    const thumbsEl = mountEl.querySelector('.sfx-thumbs');
    const stageEl = mountEl.querySelector('.sfx-plate-stage');
    const tiltWrap = mountEl.querySelector('.sfx-tilt-wrap');
    const discEl = mountEl.querySelector('.sfx-plate-disc');
    const imgEl = discEl.querySelector('img');
    const glareEl = discEl.querySelector('.sfx-plate-glare');
    const chipEl = mountEl.querySelector('.sfx-depth-chip');
    const canvas = mountEl.querySelector('.sfx-canvas');
    const ctx = canvas.getContext('2d');
    const steamBtn = mountEl.querySelector('[data-sfx-act="steam"]');
    const autoBtn = mountEl.querySelector('[data-sfx-act="auto"]');

    const inst = {
      sig,
      sorted,
      onSelect: options.onSelect,
      idx: 0,
      steamOn: true,
      autoOn: false,
      visible: true,
      switching: false,
      raf: 0,
      autoTimer: 0,
      obs: null
    };
    heroRegistry.set(mountEl, inst);

    thumbsEl.innerHTML = sorted.map((it, i) => `
      <button type="button" class="sfx-thumb ${i === 0 ? 'active' : ''}" data-ti="${i}" title="${escHtml(it.name)}">
        <img src="${escHtml(it.image)}" alt="" loading="lazy">
      </button>
    `).join('');

    function showSlide(nextIdx, dir) {
      const it = sorted[nextIdx];
      if (!it) return;
      const temp = detectTemp(it, systemType);
      const mood = moodForTemp(temp, nextIdx);

      glowA.style.background = mood.glowA;
      glowB.style.background = mood.glowB;
      ghost.textContent = mood.ghost;
      ghost.style.transform = `translate3d(${dir * -18}px, 0, 0)`;
      setTimeout(() => { ghost.style.transform = 'translate3d(0,0,0)'; }, 60);

      idxPill.textContent = `${String(nextIdx + 1).padStart(2, '0')} / ${String(sorted.length).padStart(2, '0')}`;
      tagPill.textContent = it.category || (it.isRecommended ? '✨ เมนูแนะนำ' : mood.chip);
      titleEl.textContent = it.name || '';
      descEl.textContent = it.description || it.desc || (systemType === 'gift' ? 'จัดทำประณีตพร้อมการ์ดอวยพรและส่งถึงมือผู้รับ' : 'ปรุงสดใหม่พร้อมเสิร์ฟทันทีจากครัว');
      const pVal = Number(it.price || 0);
      priceEl.textContent = pVal > 0 ? `฿${pVal.toLocaleString()}` : '';
      chipEl.textContent = mood.chip;
      thumbsEl.querySelectorAll('.sfx-thumb').forEach((b, i) => b.classList.toggle('active', i === nextIdx));

      if (!dir) {
        imgEl.src = it.image;
        imgEl.alt = it.name || '';
        return;
      }
      inst.switching = true;
      const outC = dir > 0 ? 'out-l' : 'out-r';
      const inC = dir > 0 ? 'in-r' : 'in-l';
      discEl.classList.add(outC);
      setTimeout(() => {
        imgEl.src = it.image;
        imgEl.alt = it.name || '';
        discEl.classList.remove(outC);
        discEl.classList.add(inC);
        void discEl.offsetWidth;
        requestAnimationFrame(() => {
          discEl.classList.remove(inC);
          inst.switching = false;
        });
      }, 240);
    }

    function stepSlide(dir) {
      if (inst.switching || sorted.length < 2) return;
      inst.idx = (inst.idx + dir + sorted.length) % sorted.length;
      showSlide(inst.idx, dir);
    }

    mountEl.querySelectorAll('[data-sfx-dir]').forEach(btn => {
      btn.addEventListener('click', () => stepSlide(Number(btn.dataset.sfxDir)));
    });
    thumbsEl.querySelectorAll('.sfx-thumb').forEach(btn => {
      btn.addEventListener('click', () => {
        const t = Number(btn.dataset.ti);
        if (inst.switching || t === inst.idx) return;
        const dir = t > inst.idx ? 1 : -1;
        inst.idx = t;
        showSlide(t, dir);
      });
    });
    ctaBtn.addEventListener('click', () => {
      const curList = inst.sorted || sorted;
      const it = curList[inst.idx];
      if (it && typeof inst.onSelect === 'function') {
        inst.onSelect(it, ctaBtn, discEl);
      }
    });
    steamBtn.addEventListener('click', () => {
      inst.steamOn = !inst.steamOn;
      steamBtn.classList.toggle('on', inst.steamOn);
      if (!inst.steamOn && ctx) ctx.clearRect(0, 0, 380, 380);
    });
    autoBtn.addEventListener('click', () => {
      inst.autoOn = !inst.autoOn;
      autoBtn.classList.toggle('on', inst.autoOn);
      autoBtn.textContent = inst.autoOn ? '⏸ หยุดหมุน' : '▶ หมุนโชว์';
      clearInterval(inst.autoTimer);
      if (inst.autoOn && sorted.length > 1) {
        inst.autoTimer = setInterval(() => { if (inst.visible) stepSlide(1); }, 3800);
      }
    });

    // Swipe + 3D Mouse Tilt on Plate Stage
    let dragX = 0;
    stageEl.addEventListener('pointerdown', e => { dragX = e.clientX; });
    stageEl.addEventListener('pointerup', e => {
      const dx = e.clientX - dragX;
      if (Math.abs(dx) > 40) stepSlide(dx < 0 ? 1 : -1);
    });
    stageEl.addEventListener('pointermove', e => {
      if (e.pointerType === 'touch') return;
      const r = stageEl.getBoundingClientRect();
      const nx = ((e.clientX - r.left) / r.width) * 2 - 1;
      const ny = ((e.clientY - r.top) / r.height) * 2 - 1;
      tiltWrap.style.transform = `rotateY(${(nx * 12).toFixed(1)}deg) rotateX(${(-ny * 12).toFixed(1)}deg)`;
      glareEl.style.setProperty('--gx', `${((nx + 1) * 50).toFixed(0)}%`);
      glareEl.style.setProperty('--gy', `${((ny + 1) * 50).toFixed(0)}%`);
    });
    stageEl.addEventListener('pointerleave', () => {
      tiltWrap.style.transform = 'rotateY(0deg) rotateX(0deg)';
    });

    // Localized 380x380 Volumetric Steam / Cold Mist / Sparkle Canvas (auto-pauses offscreen!)
    const CW = 380, CH = 380;
    const puffs = [], sparks = [];
    function initPuff(p, randY) {
      p.x = CW * 0.5 + (Math.random() - 0.5) * 102;
      p.y = randY ? (CH * 0.16 + Math.random() * CH * 0.48) : (CH * 0.58 + Math.random() * 36);
      p.r = 18 + Math.random() * 20;
      p.grow = 0.24 + Math.random() * 0.28;
      p.vy = 0.38 + Math.random() * 0.48;
      p.phase = Math.random() * Math.PI * 2;
      p.freq = 0.013 + Math.random() * 0.012;
      p.amp = 0.32 + Math.random() * 0.45;
      p.life = randY ? Math.random() : 0;
      p.maxAlpha = 0.15 + Math.random() * 0.13;
    }
    function initSpark(s, randY) {
      s.x = CW * 0.5 + (Math.random() - 0.5) * 210;
      s.y = randY ? (Math.random() * CH) : (CH * 0.72 + Math.random() * 76);
      s.r = 1.5 + Math.random() * 2.8;
      s.vy = 0.32 + Math.random() * 0.65;
      s.vx = (Math.random() - 0.5) * 0.3;
      s.phase = Math.random() * Math.PI * 2;
      s.life = randY ? Math.random() : 0;
    }
    for (let i = 0; i < 20; i++) { const p = {}; initPuff(p, true); puffs.push(p); }
    for (let i = 0; i < 12; i++) { const s = {}; initSpark(s, true); sparks.push(s); }

    const reduceMotion = global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches;

    function tick(ts) {
      if (!inst.visible || !heroRegistry.has(mountEl)) {
        inst.raf = 0;
        return;
      }
      if (ctx) {
        ctx.clearRect(0, 0, CW, CH);
        if (inst.steamOn && !reduceMotion) {
          const it = sorted[inst.idx] || sorted[0];
          const temp = detectTemp(it, systemType);
          const mood = moodForTemp(temp, inst.idx);
          const isCold = temp === 'cold';
          const isSparkle = temp === 'sparkle';

          if (!isSparkle) {
            ctx.save();
            ctx.globalCompositeOperation = 'screen';
            for (let i = 0; i < puffs.length; i++) {
              const p = puffs[i];
              p.life += 0.0056;
              if (isCold) {
                p.y += p.vy * 0.28;
                p.x += Math.cos(ts * 0.001 + p.phase) * p.amp * 0.8;
              } else {
                p.y -= p.vy * 0.95;
                p.x += Math.sin(p.y * p.freq + p.phase) * p.amp;
              }
              p.r += p.grow;
              if (p.life >= 1 || p.y < 16 || p.y > CH - 18) {
                initPuff(p, false);
                if (isCold) p.y = CH * 0.34 + Math.random() * 68;
              }
              const a = Math.sin(Math.min(1, p.life) * Math.PI) * p.maxAlpha;
              if (a <= 0.003) continue;
              const g = ctx.createRadialGradient(p.x, p.y, p.r * 0.06, p.x, p.y, p.r);
              if (isCold) {
                g.addColorStop(0, `rgba(218, 245, 255, ${(a * 0.95).toFixed(3)})`);
                g.addColorStop(0.55, `rgba(186, 230, 253, ${(a * 0.36).toFixed(3)})`);
                g.addColorStop(1, 'rgba(186, 230, 253, 0)');
              } else {
                g.addColorStop(0, `rgba(255, 251, 242, ${(a * 1.05).toFixed(3)})`);
                g.addColorStop(0.5, `rgba(255, 240, 215, ${(a * 0.4).toFixed(3)})`);
                g.addColorStop(1, 'rgba(255, 240, 215, 0)');
              }
              ctx.fillStyle = g;
              ctx.beginPath();
              ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.restore();
          }

          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          for (let i = 0; i < sparks.length; i++) {
            const s = sparks[i];
            s.life += 0.0068;
            s.y -= s.vy * (isCold || isSparkle ? 0.32 : 0.85);
            s.x += s.vx + Math.sin(ts * 0.002 + s.phase) * 0.36;
            if (s.life >= 1 || s.y < 14) initSpark(s, false);
            const tw = 0.45 + 0.55 * Math.sin(ts * 0.0055 + s.phase * 3);
            const a = Math.sin(Math.min(1, s.life) * Math.PI) * tw * 0.85;
            if (isCold || isSparkle) {
              ctx.fillStyle = `rgba(${mood.ember}, ${a.toFixed(3)})`;
              const sz = s.r * 2.3;
              ctx.beginPath();
              ctx.moveTo(s.x, s.y - sz);
              ctx.lineTo(s.x + sz * 0.28, s.y - sz * 0.28);
              ctx.lineTo(s.x + sz, s.y);
              ctx.lineTo(s.x + sz * 0.28, s.y + sz * 0.28);
              ctx.lineTo(s.x, s.y + sz);
              ctx.lineTo(s.x - sz * 0.28, s.y + sz * 0.28);
              ctx.lineTo(s.x - sz, s.y);
              ctx.lineTo(s.x - sz * 0.28, s.y - sz * 0.28);
              ctx.closePath();
              ctx.fill();
            } else {
              const eg = ctx.createRadialGradient(s.x, s.y, 0.2, s.x, s.y, s.r * 2.5);
              eg.addColorStop(0, `rgba(255, 251, 235, ${a.toFixed(3)})`);
              eg.addColorStop(0.45, `rgba(${mood.ember}, ${(a * 0.72).toFixed(3)})`);
              eg.addColorStop(1, `rgba(${mood.ember}, 0)`);
              ctx.fillStyle = eg;
              ctx.beginPath();
              ctx.arc(s.x, s.y, s.r * 2.5, 0, Math.PI * 2);
              ctx.fill();
            }
          }
          ctx.restore();
        }
      }
      inst.raf = requestAnimationFrame(tick);
    }

    if ('IntersectionObserver' in global) {
      inst.obs = new IntersectionObserver(entries => {
        const on = entries.some(e => e.isIntersecting);
        inst.visible = on;
        if (on && !inst.raf) inst.raf = requestAnimationFrame(tick);
      }, { threshold: 0.05 });
      inst.obs.observe(mountEl);
    }

    showSlide(0, 0);
    inst.raf = requestAnimationFrame(tick);
  }

  // ================= 2. Card-Level Enhancement for EVERY Menu Card =================
  function decorateCards(containerOrSelector, items, opts) {
    injectStyles();
    const container = typeof containerOrSelector === 'string'
      ? document.querySelector(containerOrSelector)
      : containerOrSelector;
    if (!container) return;

    const options = opts || {};
    const mode = options.mode || 'full';
    if (mode === 'off') return;
    const systemType = options.systemType || 'food';
    const supportsHover = global.matchMedia && global.matchMedia('(hover: hover) and (pointer: fine)').matches;

    const cards = container.querySelectorAll('[data-sfx-card]');
    cards.forEach((card, i) => {
      if (card.dataset.sfxSoldout === '1') return;
      const itemIdx = card.dataset.sfxIdx !== undefined ? Number(card.dataset.sfxIdx) : i;
      const item = Array.isArray(items) ? (items[itemIdx] || items[i]) : null;
      if (!item) return;

      const temp = detectTemp(item, systemType);
      const media = card.querySelector('[data-sfx-media]') || card.querySelector('img')?.parentElement;
      if (media && !media.querySelector('.sfx-steam-wrap') && temp !== 'off') {
        media.classList.add('sfx-media-host');
        const wrap = document.createElement('div');
        wrap.className = 'sfx-steam-wrap';
        wrap.setAttribute('aria-hidden', 'true');
        if (temp === 'hot') {
          wrap.innerHTML = '<span class="sfx-plume p1"></span><span class="sfx-plume p2"></span><span class="sfx-plume p3"></span>';
        } else if (temp === 'cold') {
          wrap.innerHTML =
            '<svg class="sfx-glint cold" style="top:16%;right:18%;" viewBox="0 0 24 24"><path d="M12 2L14 10L22 12L14 14L12 22L10 14L2 12L10 10Z" fill="#e0f2fe"/></svg>' +
            '<svg class="sfx-glint cold" style="top:44%;left:18%;animation-delay:0.95s;" viewBox="0 0 24 24"><path d="M12 2L14 10L22 12L14 14L12 22L10 14L2 12L10 10Z" fill="#bae6fd"/></svg>';
        } else if (temp === 'sparkle') {
          wrap.innerHTML =
            '<svg class="sfx-glint gold" style="top:16%;right:18%;" viewBox="0 0 24 24"><path d="M12 2L14 10L22 12L14 14L12 22L10 14L2 12L10 10Z" fill="#fef3c7"/></svg>' +
            '<svg class="sfx-glint gold" style="bottom:22%;left:18%;animation-delay:1.1s;" viewBox="0 0 24 24"><path d="M12 2L14 10L22 12L14 14L12 22L10 14L2 12L10 10Z" fill="#e6d3a3"/></svg>';
        }
        media.appendChild(wrap);

        if (item.isRecommended || item.best || i < 2) {
          const sheen = document.createElement('div');
          sheen.className = 'sfx-gold-sheen';
          sheen.setAttribute('aria-hidden', 'true');
          media.appendChild(sheen);
        }

        if (supportsHover && !media.querySelector('.sfx-card-glare')) {
          const glare = document.createElement('div');
          glare.className = 'sfx-card-glare';
          glare.setAttribute('aria-hidden', 'true');
          media.appendChild(glare);
        }
      }

      // Desktop smooth 3D tilt + glare (zero listener duplication)
      if (supportsHover && card.dataset.sfxTiltBound !== '1') {
        card.dataset.sfxTiltBound = '1';
        card.classList.add('sfx-card-enhanced');
        card.addEventListener('pointermove', e => {
          const r = card.getBoundingClientRect();
          if (!r.width || !r.height) return;
          const nx = ((e.clientX - r.left) / r.width) * 2 - 1;
          const ny = ((e.clientY - r.top) / r.height) * 2 - 1;
          card.style.transform = `perspective(900px) rotateY(${(nx * 5.5).toFixed(1)}deg) rotateX(${(-ny * 5.5).toFixed(1)}deg) translateY(-3px)`;
          const g = card.querySelector('.sfx-card-glare');
          if (g) {
            g.style.setProperty('--cx', `${((nx + 1) * 50).toFixed(0)}%`);
            g.style.setProperty('--cy', `${((ny + 1) * 50).toFixed(0)}%`);
          }
        });
        card.addEventListener('pointerleave', () => {
          card.style.transform = '';
        });
      }
    });
  }

  // ================= 3. Real Photo-Orb Magnetic Fly-to-Cart =================
  function flyToCart(opts) {
    injectStyles();
    const o = opts || {};
    if (o.mode === 'off') return false;
    const fromRect = o.fromEl && o.fromEl.getBoundingClientRect
      ? o.fromEl.getBoundingClientRect()
      : { left: global.innerWidth * 0.5, top: global.innerHeight * 0.45, width: 20, height: 20 };
    const targetEl = typeof o.targetEl === 'string' ? document.querySelector(o.targetEl) : o.targetEl;
    const toRect = targetEl && targetEl.getBoundingClientRect && targetEl.offsetParent !== null
      ? targetEl.getBoundingClientRect()
      : { left: global.innerWidth * 0.25, top: global.innerHeight - 44, width: 44, height: 44 };

    const startX = fromRect.left + fromRect.width / 2 - 24;
    const startY = fromRect.top + fromRect.height / 2 - 24;
    const endX = toRect.left + Math.min(48, toRect.width / 2) - 24;
    const endY = toRect.top + toRect.height / 2 - 24;

    if (Number(o.price || 0) > 0) {
      const pop = document.createElement('div');
      pop.className = 'sfx-price-pop';
      pop.textContent = `+฿${Number(o.price).toLocaleString()}`;
      pop.style.left = `${Math.max(12, Math.min(global.innerWidth - 88, startX))}px`;
      pop.style.top = `${Math.max(24, startY - 6)}px`;
      document.body.appendChild(pop);
      setTimeout(() => pop.remove(), 800);
    }

    const orb = document.createElement('div');
    orb.style.cssText = `position:fixed;left:${startX}px;top:${startY}px;width:48px;height:48px;border-radius:50%;overflow:hidden;border:2px solid #cdbb8c;background:#171411;box-shadow:0 0 20px rgba(205,187,140,0.72);display:flex;align-items:center;justify-content:center;font-size:20px;z-index:99988;pointer-events:none;will-change:transform,opacity;`;
    if (o.image) {
      const img = document.createElement('img');
      img.src = o.image;
      img.alt = '';
      img.style.cssText = 'width:100%;height:100%;object-fit:cover;display:block;';
      orb.appendChild(img);
    } else {
      orb.textContent = o.fallbackEmoji || '🍽️';
    }
    document.body.appendChild(orb);

    const peakY = Math.min(startY, endY) - 96;
    const cx = (startX + endX) * 0.5 + (startX < endX ? -32 : 32);
    const dur = 540;
    const t0 = performance.now();
    let lastTrail = 0;

    function step(now) {
      const t = Math.min(1, (now - t0) / dur);
      const e = 1 - Math.pow(1 - t, 3);
      const x = (1 - e) * (1 - e) * startX + 2 * (1 - e) * e * cx + e * e * endX;
      const y = (1 - e) * (1 - e) * startY + 2 * (1 - e) * e * peakY + e * e * endY;
      const sc = 1.08 - e * 0.62;
      orb.style.transform = `translate3d(${(x - startX).toFixed(1)}px, ${(y - startY).toFixed(1)}px, 0) scale(${sc.toFixed(2)}) rotate(${(e * 38).toFixed(0)}deg)`;
      orb.style.opacity = String(1 - Math.max(0, (t - 0.84) / 0.16));

      if (now - lastTrail > 40 && t < 0.88) {
        lastTrail = now;
        const dot = document.createElement('span');
        dot.className = 'sfx-trail';
        dot.style.left = `${(x + 21).toFixed(0)}px`;
        dot.style.top = `${(y + 21).toFixed(0)}px`;
        document.body.appendChild(dot);
        setTimeout(() => dot.remove(), 440);
      }

      if (t < 1) {
        requestAnimationFrame(step);
      } else {
        orb.remove();
        if (targetEl) {
          targetEl.classList.remove('sfx-bar-bounce');
          void targetEl.offsetWidth;
          targetEl.classList.add('sfx-bar-bounce');
        }
      }
    }
    requestAnimationFrame(step);
    return true;
  }

  // ================= 4. Non-Blocking Golden Cloche & Spark Celebration =================
  function celebrate(opts) {
    injectStyles();
    const o = opts || {};
    if (o.mode === 'off') return;
    const cx = global.innerWidth / 2;
    const cy = Math.min(260, global.innerHeight * 0.32);
    for (let i = 0; i < 20; i++) {
      const sp = document.createElement('span');
      sp.className = 'sfx-gold-spark';
      const angle = (Math.PI * 2 * i) / 20 + (Math.random() - 0.5) * 0.25;
      const dist = 56 + Math.random() * 120;
      sp.style.left = `${cx}px`;
      sp.style.top = `${cy}px`;
      sp.style.setProperty('--bx', `${(Math.cos(angle) * dist).toFixed(0)}px`);
      sp.style.setProperty('--by', `${(Math.sin(angle) * dist).toFixed(0)}px`);
      document.body.appendChild(sp);
      setTimeout(() => sp.remove(), 980);
    }

    const banner = document.createElement('div');
    banner.className = 'sfx-celebrate-banner';
    banner.innerHTML = `
      <div class="sfx-celebrate-thumb">${o.image ? `<img src="${escHtml(o.image)}" alt="">` : (o.emoji || '🍽️')}</div>
      <div style="min-width:0;line-height:1.3;">
        <div style="font-size:12.5px;font-weight:800;color:#cdbb8c;">${escHtml(o.title || 'เชฟรับออเดอร์แล้ว!')}</div>
        <div style="font-size:11px;color:#e4d9c4;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escHtml(o.subtitle || 'กำลังปรุงร้อนๆ ส่งตรงถึงคุณครับ')}</div>
      </div>
    `;
    document.body.appendChild(banner);
    setTimeout(() => banner.remove(), 2900);
  }

  global.SapsongFoodFX = {
    detectTemp,
    mountHero,
    decorateCards,
    flyToCart,
    celebrate
  };
})(window);
