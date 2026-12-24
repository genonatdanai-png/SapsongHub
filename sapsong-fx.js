/* SAPSONG HUB — Ultra-Light Zero-Lag Visual & Festival FX Engine (sapsong-fx.js v112)
 * Performance guarantee:
 *  - ZERO full-screen <canvas> loops
 *  - ZERO requestAnimationFrame loops for ambient effects
 *  - ZERO global click/pointermove/MutationObserver lag listeners
 *  - Pure GPU-composited CSS transform/opacity animations only
 * Features:
 *  1. Exact ±3-day Seasonal Festival Particles (Snow+Snowman, Songkran+WaterGun, CNY+Angpao,
 *     Loy Krathong+Krathong+Lantern, Halloween+Pumpkin+Skull, Valentine+Heart, Sakura+Petal)
 *  2. Cute Festival Hat/Sticker on Shop Logos (Santa / Witch / Red Lantern / Hibiscus / etc.)
 *  3. Pure CSS Garland / Fairy Lights under Storefront Headers
 *  4. Pure CSS Shine Sweep on Recommended / Best-Seller Menu Cards
 *  5. One-Shot Order Success Celebration (triggered once on storefront checkout)
 *  6. On-demand Spin Wheel, Scratch Card, Shake-to-Random & Audio helpers
 */
(function () {
  if (window.SapsongFX) return;

  const FESTIVAL_DB_URL = 'https://sapsonghub-default-rtdb.asia-southeast1.firebasedatabase.app/sapsong_hub_config/festival.json';
  const FESTIVAL_PREF_KEY = 'sapsong_fx_festival_local_off';

  // ================= 1. Static Crisp Inline SVG Sprites (zero canvas!) =================
  function svgUri(body, vb) {
    const viewBox = vb || '0 0 36 36';
    const raw = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">${body}</svg>`;
    return `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(raw)}")`;
  }

  const SPRITES = {
    snowflake: svgUri(
      `<g fill="none" stroke="#0ea5e9" stroke-width="2.4" stroke-linecap="round">` +
      `<line x1="18" y1="3" x2="18" y2="33"/><line x1="5" y1="10.5" x2="31" y2="25.5"/><line x1="31" y1="10.5" x2="5" y2="25.5"/>` +
      `<path d="M14 7l4 4 4-4M14 29l4-4 4 4M7 16l4-2-1-4M29 20l-4 2 1 4M26 10l-1 4 4 2M10 26l1-4-4-2"/>` +
      `</g><circle cx="18" cy="18" r="3.4" fill="#fff" stroke="#38bdf8" stroke-width="2"/>`
    ),
    snowman: svgUri(
      `<circle cx="18" cy="26" r="8" fill="#fff" stroke="#38bdf8" stroke-width="1.8"/>` +
      `<circle cx="18" cy="14.5" r="6" fill="#fff" stroke="#38bdf8" stroke-width="1.8"/>` +
      `<rect x="12.5" y="19.2" width="11" height="2.7" rx="1.2" fill="#ef4444"/>` +
      `<rect x="19.8" y="20.4" width="2.4" height="5.2" rx="1" fill="#ef4444"/>` +
      `<circle cx="15.8" cy="13.8" r="1.1" fill="#0f172a"/><circle cx="20.2" cy="13.8" r="1.1" fill="#0f172a"/>` +
      `<circle cx="14.2" cy="15.8" r="1.2" fill="#f472b6" opacity=".6"/><circle cx="21.8" cy="15.8" r="1.2" fill="#f472b6" opacity=".6"/>` +
      `<polygon points="18,14.8 23.2,16 18,17" fill="#f97316"/>` +
      `<rect x="11.8" y="7.5" width="12.4" height="2" rx="1" fill="#1e293b"/>` +
      `<rect x="14" y="2.8" width="8" height="5.2" rx="1" fill="#1e293b"/>` +
      `<rect x="14" y="6.2" width="8" height="1.5" fill="#ef4444"/>`
    ),
    watergun: svgUri(
      `<rect x="6" y="7" width="15" height="7" rx="3" fill="#38bdf8" stroke="#0369a1" stroke-width="1.6"/>` +
      `<rect x="5" y="13.5" width="21" height="8" rx="3" fill="#facc15" stroke="#ca8a04" stroke-width="1.6"/>` +
      `<rect x="25.5" y="15" width="5" height="5" rx="1.2" fill="#ec4899"/>` +
      `<polygon points="8,21 14,21 12,30 6.5,29" fill="#f97316"/>` +
      `<circle cx="33" cy="17.5" r="1.7" fill="#0ea5e9"/><circle cx="34.5" cy="13.8" r="1.2" fill="#38bdf8"/>`
    ),
    droplet: svgUri(
      `<path d="M18 4 C26 14 29 20 29 24.5 A11 11 0 0 1 7 24.5 C7 20 10 14 18 4 Z" fill="#38bdf8" stroke="#0284c7" stroke-width="1.6"/>` +
      `<ellipse cx="14" cy="22.5" rx="2.2" ry="4" fill="#fff" opacity=".72" transform="rotate(-15 14 22.5)"/>`
    ),
    angpao: svgUri(
      `<rect x="8" y="4" width="20" height="28" rx="3" fill="#dc2626" stroke="#fbbf24" stroke-width="2"/>` +
      `<path d="M8.5 11.5 Q18 19.5 27.5 11.5" fill="none" stroke="#fde047" stroke-width="1.8"/>` +
      `<circle cx="18" cy="16" r="4.8" fill="#fbbf24"/>` +
      `<rect x="16.1" y="14.1" width="3.8" height="3.8" rx=".4" fill="#b91c1c"/>`
    ),
    coin: svgUri(
      `<circle cx="18" cy="18" r="11" fill="#fbbf24" stroke="#d97706" stroke-width="2.2"/>` +
      `<circle cx="18" cy="18" r="8" fill="none" stroke="#fde68a" stroke-width="1.2"/>` +
      `<rect x="14.2" y="14.2" width="7.6" height="7.6" rx="1" fill="#fffbeb" stroke="#d97706" stroke-width="1.2"/>`
    ),
    krathong: svgUri(
      `<circle cx="18" cy="10" r="8.5" fill="#fef08a" opacity=".48"/>` +
      `<polygon points="4,22 32,22 27.5,31 8.5,31" fill="#16a34a" stroke="#15803d" stroke-width="1.6"/>` +
      `<ellipse cx="10" cy="20.5" rx="3.2" ry="5" fill="#f472b6" transform="rotate(-24 10 20.5)"/>` +
      `<ellipse cx="14.5" cy="19.5" rx="3" ry="5.2" fill="#f9a8d4" transform="rotate(-10 14.5 19.5)"/>` +
      `<ellipse cx="18" cy="19" rx="3.1" ry="5.6" fill="#ec4899"/>` +
      `<ellipse cx="21.5" cy="19.5" rx="3" ry="5.2" fill="#f9a8d4" transform="rotate(10 21.5 19.5)"/>` +
      `<ellipse cx="26" cy="20.5" rx="3.2" ry="5" fill="#f472b6" transform="rotate(24 26 20.5)"/>` +
      `<rect x="16.4" y="11.5" width="3.2" height="8" rx="1" fill="#fde047"/>` +
      `<ellipse cx="18" cy="8.5" rx="2.2" ry="3.8" fill="#f97316"/>` +
      `<ellipse cx="18" cy="9.2" rx="1" ry="1.8" fill="#fef9c3"/>`
    ),
    lantern: svgUri(
      `<circle cx="18" cy="18" r="14" fill="#fde68a" opacity=".32"/>` +
      `<rect x="10.5" y="7" width="15" height="20" rx="5" fill="#f59e0b" stroke="#d97706" stroke-width="1.6"/>` +
      `<ellipse cx="18" cy="18" rx="4.5" ry="6" fill="#fef9c3" opacity=".88"/>` +
      `<rect x="13" y="25.5" width="10" height="2.4" rx="1" fill="#b45309"/>`
    ),
    pumpkin: svgUri(
      `<rect x="16" y="4" width="4" height="7" rx="1.2" fill="#16a34a"/>` +
      `<ellipse cx="12.5" cy="20.5" rx="8.2" ry="10.2" fill="#ea580c" stroke="#c2410c" stroke-width="1.4"/>` +
      `<ellipse cx="23.5" cy="20.5" rx="8.2" ry="10.2" fill="#ea580c" stroke="#c2410c" stroke-width="1.4"/>` +
      `<ellipse cx="18" cy="20.5" rx="8" ry="10.8" fill="#f97316" stroke="#c2410c" stroke-width="1.4"/>` +
      `<circle cx="14" cy="18.2" r="2.2" fill="#1e1b4b"/><circle cx="22" cy="18.2" r="2.2" fill="#1e1b4b"/>` +
      `<circle cx="13.3" cy="17.5" r=".8" fill="#fef08a"/><circle cx="21.3" cy="17.5" r=".8" fill="#fef08a"/>` +
      `<path d="M13.5 23.5 Q18 27.5 22.5 23.5" fill="none" stroke="#1e1b4b" stroke-width="2" stroke-linecap="round"/>`
    ),
    skull: svgUri(
      `<circle cx="18" cy="16" r="10.5" fill="#fff" stroke="#475569" stroke-width="1.8"/>` +
      `<rect x="11.5" y="21.5" width="13" height="8" rx="3" fill="#fff" stroke="#475569" stroke-width="1.8"/>` +
      `<rect x="12.4" y="19.5" width="11.2" height="4" fill="#fff"/>` +
      `<circle cx="14" cy="16.5" r="2.9" fill="#1e293b"/><circle cx="22" cy="16.5" r="2.9" fill="#1e293b"/>` +
      `<circle cx="13.2" cy="15.6" r="1" fill="#fff"/><circle cx="21.2" cy="15.6" r="1" fill="#fff"/>` +
      `<circle cx="10.8" cy="19.8" r="1.7" fill="#f472b6" opacity=".6"/><circle cx="25.2" cy="19.8" r="1.7" fill="#f472b6" opacity=".6"/>` +
      `<line x1="15.5" y1="24.8" x2="15.5" y2="28.8" stroke="#64748b" stroke-width="1.4"/>` +
      `<line x1="18" y1="24.8" x2="18" y2="28.8" stroke="#64748b" stroke-width="1.4"/>` +
      `<line x1="20.5" y1="24.8" x2="20.5" y2="28.8" stroke="#64748b" stroke-width="1.4"/>`
    ),
    heart: svgUri(
      `<path d="M18 30 C9 23.5 5 18 5 12.8 A7.2 7.2 0 0 1 18 8.8 A7.2 7.2 0 0 1 31 12.8 C31 18 27 23.5 18 30 Z" fill="#f472b6" stroke="#db2777" stroke-width="1.5"/>` +
      `<circle cx="12.5" cy="12" r="2" fill="#fff" opacity=".6"/>`
    ),
    petal: svgUri(
      `<ellipse cx="18" cy="18" rx="7" ry="12" fill="#f9a8d4" stroke="#ec4899" stroke-width="1.2" transform="rotate(20 18 18)"/>` +
      `<ellipse cx="16.5" cy="14" rx="2" ry="4" fill="#fdf2f8" opacity=".65" transform="rotate(20 16.5 14)"/>`
    ),
    sparkle: svgUri(
      `<polygon points="18,3 22,14 33,18 22,22 18,33 14,22 3,18 14,14" fill="#fbbf24" stroke="#d97706" stroke-width="1.3"/>`
    )
  };

  // Logo corner hats/stickers (crisp inline SVG markup — static trusted constants)
  const LOGO_HATS = {
    snow: `<svg viewBox="0 0 44 36" width="34" height="28" xmlns="http://www.w3.org/2000/svg"><path d="M6 25 C8 9 20 3 34 10 C31 15 29 19 30 25 Z" fill="#dc2626" stroke="#991b1b" stroke-width="1.5"/><path d="M33 10 Q40 12 38 19" fill="none" stroke="#dc2626" stroke-width="4.5" stroke-linecap="round"/><circle cx="38" cy="20" r="4.5" fill="#fff" stroke="#cbd5e1" stroke-width="1.2"/><rect x="3" y="23" width="29" height="7" rx="3.5" fill="#fff" stroke="#cbd5e1" stroke-width="1.2"/></svg>`,
    halloween: `<svg viewBox="0 0 44 38" width="34" height="30" xmlns="http://www.w3.org/2000/svg"><ellipse cx="22" cy="28" rx="19" ry="5.5" fill="#4c1d95" stroke="#2e1065" stroke-width="1.5"/><path d="M11 27 L21 4 L31 27 Z" fill="#6d28d9" stroke="#2e1065" stroke-width="1.5"/><path d="M13 22 Q21 25 29 22" fill="none" stroke="#f59e0b" stroke-width="4"/><rect x="18" y="20.2" width="6" height="5" rx="1" fill="#fde047" stroke="#b45309" stroke-width="1"/></svg>`,
    cny: `<svg viewBox="0 0 34 42" width="26" height="32" xmlns="http://www.w3.org/2000/svg"><line x1="17" y1="0" x2="17" y2="6" stroke="#fbbf24" stroke-width="2"/><rect x="11" y="5" width="12" height="3.5" rx="1" fill="#fbbf24"/><ellipse cx="17" cy="18" rx="12" ry="10.5" fill="#dc2626" stroke="#fbbf24" stroke-width="1.8"/><ellipse cx="17" cy="18" rx="6" ry="10" fill="none" stroke="#fde047" stroke-width="1.2"/><rect x="11" y="27.5" width="12" height="3.5" rx="1" fill="#fbbf24"/><line x1="17" y1="31" x2="17" y2="40" stroke="#ef4444" stroke-width="2.4" stroke-linecap="round"/><line x1="14" y1="31" x2="13" y2="38" stroke="#fbbf24" stroke-width="1.5" stroke-linecap="round"/><line x1="20" y1="31" x2="21" y2="38" stroke="#fbbf24" stroke-width="1.5" stroke-linecap="round"/></svg>`,
    songkran: `<svg viewBox="0 0 40 40" width="30" height="30" xmlns="http://www.w3.org/2000/svg"><circle cx="20" cy="11" r="8" fill="#fb7185" stroke="#e11d48" stroke-width="1.3"/><circle cx="29" cy="18" r="8" fill="#f43f5e" stroke="#be123c" stroke-width="1.3"/><circle cx="25.5" cy="28" r="8" fill="#fb7185" stroke="#e11d48" stroke-width="1.3"/><circle cx="14.5" cy="28" r="8" fill="#f43f5e" stroke="#be123c" stroke-width="1.3"/><circle cx="11" cy="18" r="8" fill="#fb7185" stroke="#e11d48" stroke-width="1.3"/><circle cx="20" cy="20" r="5" fill="#facc15"/><circle cx="20" cy="20" r="2.2" fill="#f97316"/></svg>`,
    valentine: `<svg viewBox="0 0 40 34" width="30" height="26" xmlns="http://www.w3.org/2000/svg"><path d="M20 29 C10 22 6 16 6 11.2 A6.8 6.8 0 0 1 20 8.5 A6.8 6.8 0 0 1 34 11.2 C34 16 30 22 20 29 Z" fill="#ec4899" stroke="#be185d" stroke-width="1.5"/><circle cx="13" cy="11" r="2" fill="#fff" opacity=".65"/></svg>`,
    loykrathong: `<svg viewBox="0 0 44 34" width="32" height="26" xmlns="http://www.w3.org/2000/svg"><ellipse cx="11" cy="20" rx="5.5" ry="9" fill="#f472b6" transform="rotate(-35 11 20)" stroke="#db2777" stroke-width="1.2"/><ellipse cx="33" cy="20" rx="5.5" ry="9" fill="#f472b6" transform="rotate(35 33 20)" stroke="#db2777" stroke-width="1.2"/><ellipse cx="16.5" cy="16" rx="5.2" ry="10" fill="#f9a8d4" transform="rotate(-14 16.5 16)" stroke="#db2777" stroke-width="1.2"/><ellipse cx="27.5" cy="16" rx="5.2" ry="10" fill="#f9a8d4" transform="rotate(14 27.5 16)" stroke="#db2777" stroke-width="1.2"/><ellipse cx="22" cy="14" rx="5.2" ry="11" fill="#ec4899" stroke="#be185d" stroke-width="1.2"/><ellipse cx="22" cy="25" rx="13" ry="3.6" fill="#16a34a" stroke="#15803d" stroke-width="1.2"/></svg>`,
    sakura: `<svg viewBox="0 0 40 40" width="28" height="28" xmlns="http://www.w3.org/2000/svg"><circle cx="20" cy="11" r="7" fill="#fbcfe8" stroke="#f472b6" stroke-width="1.2"/><circle cx="28.5" cy="17.5" r="7" fill="#f9a8d4" stroke="#ec4899" stroke-width="1.2"/><circle cx="25.5" cy="27.5" r="7" fill="#fbcfe8" stroke="#f472b6" stroke-width="1.2"/><circle cx="14.5" cy="27.5" r="7" fill="#f9a8d4" stroke="#ec4899" stroke-width="1.2"/><circle cx="11.5" cy="17.5" r="7" fill="#fbcfe8" stroke="#f472b6" stroke-width="1.2"/><circle cx="20" cy="20" r="3.8" fill="#fde047"/></svg>`
  };

  // ================= 2. Inject Ultra-Light Pure CSS Styles =================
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
      animation: fxAurora 16s ease infinite !important;
    }

    /* Zero-lag GPU Festival Particle Layer with 2-Layer Silky Wind Parallax */
    #sapsong-festival-layer {
      position: fixed;
      top: -70px;
      bottom: -70px;
      left: -40px;
      right: -40px;
      pointer-events: none !important;
      user-select: none !important;
      overflow: hidden;
      contain: layout style paint;
      z-index: 99960;
    }
    .fx-depth-far,
    .fx-depth-near {
      position: absolute;
      inset: 0;
      pointer-events: none !important;
      transform: translate3d(0, 0, 0);
      transition: transform 0.65s cubic-bezier(0.16, 1, 0.3, 1);
    }
    .fx-fl {
      position: absolute;
      top: -40px;
      background-repeat: no-repeat;
      background-position: center;
      background-size: contain;
      pointer-events: none !important;
      animation-name: fxFallDown;
      animation-timing-function: linear;
      animation-iteration-count: infinite;
    }
    .fx-fl.fx-up {
      top: auto;
      bottom: -44px;
      animation-name: fxRiseUp;
    }
    @keyframes fxFallDown {
      0%   { transform: translate3d(0, -6vh, 0) rotate(0deg); opacity: 0; }
      10%  { opacity: var(--fx-op, .92); }
      28%  { transform: translate3d(calc(var(--fx-sway, 24px) * 0.85), 26vh, 0) rotate(var(--fx-rot, 14deg)); }
      54%  { transform: translate3d(calc(var(--fx-sway, 24px) * -0.35), 55vh, 0) rotate(calc(var(--fx-rot, 14deg) * -0.4)); }
      78%  { transform: translate3d(calc(var(--fx-sway, 24px) * 0.65), 82vh, 0) rotate(var(--fx-rot, 14deg)); }
      92%  { opacity: var(--fx-op, .92); }
      100% { transform: translate3d(calc(var(--fx-sway, 24px) * -0.25), 110vh, 0) rotate(var(--fx-rot2, -14deg)); opacity: 0; }
    }
    @keyframes fxRiseUp {
      0%   { transform: translate3d(0, 6vh, 0) rotate(-4deg); opacity: 0; }
      12%  { opacity: var(--fx-op, .92); }
      35%  { transform: translate3d(calc(var(--fx-sway, 20px) * 0.8), -34vh, 0) rotate(5deg); }
      68%  { transform: translate3d(calc(var(--fx-sway, 20px) * -0.4), -72vh, 0) rotate(-4deg); }
      90%  { opacity: var(--fx-op, .92); }
      100% { transform: translate3d(calc(var(--fx-sway, 20px) * 0.35), -112vh, 0) rotate(3deg); opacity: 0; }
    }

    /* Cute Festival Logo Hat / Sticker */
    .fx-logo-hat {
      position: absolute;
      pointer-events: none !important;
      z-index: 35;
      line-height: 0;
      transform-origin: center bottom;
      animation: fxHatBob 4.2s ease-in-out infinite;
      filter: drop-shadow(0 2px 3px rgba(0, 0, 0, 0.16));
    }
    @keyframes fxHatBob {
      0%, 100% { transform: rotate(-14deg); }
      50% { transform: rotate(-8deg) translateY(-1px); }
    }

    /* Pure CSS Fairy Lights & Temple Bunting Garland under Header */
    #sapsong-fest-garland {
      position: absolute;
      left: 0;
      right: 0;
      bottom: -9px;
      height: 14px;
      pointer-events: none !important;
      overflow: hidden;
      display: flex;
      justify-content: space-around;
      align-items: flex-start;
      z-index: 41;
      border-top: 1.5px solid rgba(100, 116, 139, 0.32);
    }
    #sapsong-fest-garland.fx-garland-inside {
      bottom: 0;
      border-top: 1.5px solid rgba(255, 255, 255, 0.35);
    }
    .fx-bulb {
      width: 7px;
      height: 9px;
      margin-top: 1px;
      border-radius: 50% 50% 50% 50% / 40% 40% 60% 60%;
      animation: fxTwinkle 2.4s ease-in-out infinite;
    }
    .fx-flag {
      width: 0;
      height: 0;
      border-left: 7px solid transparent;
      border-right: 7px solid transparent;
      border-top: 11px solid var(--fg, #f43f5e);
      transform-origin: top center;
      animation: fxFlagSway 3.6s ease-in-out infinite;
    }
    .fx-scallop {
      width: 16px;
      height: 9px;
      border-radius: 0 0 10px 10px;
      border-bottom: 1.5px solid #fde047;
      background: var(--fg, #dc2626);
    }
    @keyframes fxTwinkle {
      0%, 100% { opacity: 1; }
      50% { opacity: 0.35; }
    }
    @keyframes fxFlagSway {
      0%, 100% { transform: rotate(-4deg); }
      50% { transform: rotate(4deg); }
    }

    /* Pure CSS Shine Sweep on Best-Seller / Recommended Menu Cards (ZERO JS!) */
    #recommended-scroll > div,
    #hero-carousel > div,
    .fx-shine-card {
      position: relative;
      overflow: hidden;
    }
    #recommended-scroll > div::after,
    #hero-carousel > div::after,
    .fx-shine-card::after {
      content: "";
      position: absolute;
      top: 0;
      bottom: 0;
      left: 0;
      width: 55%;
      pointer-events: none;
      background: linear-gradient(110deg, transparent 20%, rgba(255, 255, 255, 0.42) 50%, transparent 80%);
      transform: translate3d(-150%, 0, 0);
      animation: fxShineSweep 4.8s ease-in-out infinite;
    }
    @keyframes fxShineSweep {
      0%, 62% { transform: translate3d(-150%, 0, 0); }
      100% { transform: translate3d(260%, 0, 0); }
    }

    /* One-Shot Order Celebration Toast & CSS Confetti */
    @keyframes fxConfettiDrop {
      0% { transform: translate3d(0, -16px, 0) rotate(0deg); opacity: 1; }
      100% { transform: translate3d(var(--fx-dx, 0px), 92vh, 0) rotate(540deg); opacity: 0; }
    }
    .fx-confetti {
      position: fixed;
      top: -12px;
      width: 9px;
      height: 9px;
      z-index: 99999;
      pointer-events: none !important;
      border-radius: 2px;
      animation: fxConfettiDrop 2.1s ease-out forwards;
    }
    @keyframes fxCelebratePill {
      0% { opacity: 0; transform: translate(-50%, -18px) scale(0.92); }
      12% { opacity: 1; transform: translate(-50%, 0) scale(1); }
      85% { opacity: 1; transform: translate(-50%, 0) scale(1); }
      100% { opacity: 0; transform: translate(-50%, -14px) scale(0.95); }
    }
    #sapsong-order-celebrate {
      position: fixed;
      top: max(18px, env(safe-area-inset-top, 18px));
      left: 50%;
      transform: translate(-50%, 0);
      z-index: 99999;
      pointer-events: none !important;
      background: linear-gradient(135deg, #111111, #1e293b);
      color: #fff;
      border: 1.5px solid rgba(251, 191, 36, 0.7);
      border-radius: 9999px;
      padding: 10px 18px;
      box-shadow: 0 14px 36px rgba(0, 0, 0, 0.28);
      display: flex;
      align-items: center;
      gap: 10px;
      font-family: 'Prompt', system-ui, sans-serif;
      font-size: 13px;
      font-weight: 700;
      white-space: nowrap;
      max-width: calc(100vw - 24px);
      overflow: hidden;
      text-overflow: ellipsis;
      animation: fxCelebratePill 2.8s cubic-bezier(0.22, 1, 0.36, 1) forwards;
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
    @media print {
      #sapsong-festival-layer,
      #sapsong-fest-garland,
      #sapsong-order-celebrate,
      .fx-logo-hat,
      .fx-confetti { display: none !important; }
      #recommended-scroll > div::after,
      #hero-carousel > div::after,
      .fx-shine-card::after { display: none !important; }
    }
  `;
  if (document.head) document.head.appendChild(style);

  // ================= 3. Web Audio Helpers (On-demand ONLY — NO global click listener!) =================
  let audioCtx = null;
  function getCtx() {
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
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

  function confetti(customColors) {
    if (!document.body) return;
    const cols = customColors || ['#f59e0b', '#ef4444', '#10b981', '#38bdf8', '#fde047', '#ec4899'];
    const frag = document.createDocumentFragment();
    const els = [];
    for (let i = 0; i < 18; i++) {
      const c = document.createElement('div');
      c.className = 'fx-confetti';
      c.style.left = (Math.random() * 92 + 4) + 'vw';
      c.style.background = cols[i % cols.length];
      c.style.setProperty('--fx-dx', Math.round((Math.random() - 0.5) * 90) + 'px');
      c.style.animationDelay = (Math.random() * 0.25).toFixed(2) + 's';
      frag.appendChild(c);
      els.push(c);
    }
    document.body.appendChild(frag);
    setTimeout(() => els.forEach(el => el.remove()), 2450);
  }

  // No-op shim so existing callers never fail; heavy 3D tilt/MutationObserver permanently removed for zero lag
  function bindHoloCards() {
    const loginEl = document.getElementById('login-screen');
    if (loginEl && !loginEl.dataset.fxAurora) {
      loginEl.dataset.fxAurora = '1';
      loginEl.classList.add('fx-aurora-bg');
    }
  }
  window.addEventListener('load', bindHoloCards);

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
          <div style="position:absolute;top:-10px;left:50%;transform:translateX(-50%);font-size:24px;z-index:2;">🔻</div>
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
        ctx.fillText(String(pool[i].label || pool[i].name || '').slice(0, 14), r - 12, 4);
        ctx.restore();
      }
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
        const norm = (((-Math.PI / 2 - angle) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        const sector = Math.floor(norm / slice) % pool.length;
        if (sector !== lastSector) { lastSector = sector; playTick(); }
        if (t < 1) {
          requestAnimationFrame(frame);
        } else {
          spinning = false;
          pickedItem = pool[sector];
          document.getElementById('fx-wheel-res').innerText = `🎉 ได้แล้ว: ${pickedItem.label || pickedItem.name}!`;
          playWinChime();
          confetti();
          if (onSelect) document.getElementById('fx-wheel-pick').style.display = 'block';
        }
      }
      requestAnimationFrame(frame);
    }

    document.getElementById('fx-wheel-spin').addEventListener('click', spinNow);
    document.getElementById('fx-wheel-pick').addEventListener('click', () => {
      modal.remove();
      if (onSelect && pickedItem) onSelect(pickedItem);
    });
    document.getElementById('fx-wheel-close').addEventListener('click', () => modal.remove());
    modal.addEventListener('click', (e) => { if (e.target === modal) modal.remove(); });
  }

  // ================= 5. Interactive Gold Foil Scratch Card =================
  function openScratchCard(opts) {
    const title = (opts && opts.title) || '🪙 การ์ดขูดทองลุ้นโชค';
    const prizeTitle = (opts && opts.prizeTitle) || 'ยินดีด้วย!';
    const prizeDetail = (opts && opts.prizeDetail) || 'รับสิทธิ์พิเศษจากทางร้าน';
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
        <p style="font-size:11px;color:#64748b;margin:0 0 12px;">ใช้นิ้วหรือเมาส์ขูดแผ่นฟอยล์สีทองด้านล่างเพื่อเปิดรางวัล!</p>
        <div style="position:relative;width:280px;height:130px;margin:0 auto 12px;border-radius:20px;overflow:hidden;border:3px solid #f59e0b;background:linear-gradient(135deg,#fffbeb,#fef3c7);">
          <div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:12px;">
            <div style="font-size:16px;font-weight:900;color:#b45309;">${fxEsc(prizeTitle)}</div>
            <div style="font-size:12px;font-weight:700;color:#334155;margin-top:4px;word-break:break-word;">${fxEsc(prizeDetail)}</div>
          </div>
          <canvas id="fx-sc-cv" width="280" height="130" style="position:relative;z-index:2;touch-action:none;cursor:grab;display:block;"></canvas>
        </div>
        <div id="fx-sc-hint" style="font-size:11px;color:#64748b;font-weight:700;margin-bottom:10px;">ขูดเลย! ✨</div>
        <button id="fx-sc-action" type="button" style="display:none;width:100%;padding:12px;border:none;border-radius:16px;background:linear-gradient(135deg,#059669,#0d9488);color:#fff;font-weight:800;font-size:14px;cursor:pointer;font-family:inherit;">${fxEsc(actionLabel || 'ใช้สิทธิ์เลย!')}</button>
      </div>
    `;
    document.body.appendChild(modal);

    const cv = document.getElementById('fx-sc-cv');
    const ctx = cv.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 280, 130);
    grad.addColorStop(0, '#f59e0b');
    grad.addColorStop(0.5, '#fde047');
    grad.addColorStop(1, '#d97706');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 280, 130);
    ctx.fillStyle = '#78350f';
    ctx.font = 'bold 16px Prompt, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('✨ ขูดเพื่อเปิดรางวัล ✨', 140, 70);

    let drawing = false;
    let revealed = false;
    function scratchAt(x, y) {
      if (revealed) return;
      const r = cv.getBoundingClientRect();
      ctx.globalCompositeOperation = 'destination-out';
      ctx.beginPath();
      ctx.arc(x - r.left, y - r.top, 22, 0, Math.PI * 2);
      ctx.fill();
      const data = ctx.getImageData(0, 0, 280, 130).data;
      let cleared = 0, total = 0;
      for (let i = 3; i < data.length; i += 64) { total++; if (data[i] < 128) cleared++; }
      if (cleared / Math.max(1, total) > 0.42) {
        revealed = true;
        ctx.clearRect(0, 0, 280, 130);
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
    document.getElementById('fx-sc-action').addEventListener('click', () => { closeScratch(); if (onAction) onAction(); });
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

  // ================= 7. Exact ±3-Day Festival Schedule & Zero-Lag Pure CSS Themes =================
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

    if (
      isWithinDays(d, y, 12, 25, WIN) ||
      isWithinDays(d, y, 1, 1, WIN) ||
      isWithinDays(d, y + 1, 1, 1, WIN)
    ) return 'snow';

    const cny = CNY_DATES[y] || [2, 1];
    if (isWithinDays(d, y, cny[0], cny[1], WIN)) return 'cny';

    if (isWithinDays(d, y, 2, 14, WIN)) return 'valentine';

    if (isWithinDays(d, y, 4, 13, WIN) || isWithinDays(d, y, 4, 15, WIN)) return 'songkran';

    if (isWithinDays(d, y, 10, 31, WIN)) return 'halloween';

    const loy = LOY_DATES[y] || [11, 15];
    if (isWithinDays(d, y, loy[0], loy[1], WIN)) return 'loykrathong';

    return 'off';
  }

  const FESTIVAL_THEMES = {
    snow: {
      name: '❄️ หิมะตก & สโนว์แมน (คริสต์มาส / ปีใหม่)',
      direction: 'down',
      shapes: ['snowflake', 'snowflake', 'snowflake', 'snowman'],
      sizeMin: 18, sizeMax: 30, durMin: 9, durMax: 16,
      garland: 'bulbs',
      garlandColors: ['#ef4444', '#facc15', '#38bdf8', '#22c55e'],
      confettiColors: ['#38bdf8', '#ef4444', '#22c55e', '#facc15', '#e0f2fe'],
      celebrateText: 'สั่งออเดอร์สำเร็จ! สุขสันต์เทศกาลนะครับ ⛄🎁'
    },
    songkran: {
      name: '💦 สงกรานต์ (ปืนฉีดน้ำ & หยดน้ำใส)',
      direction: 'down',
      shapes: ['droplet', 'droplet', 'watergun', 'petal'],
      sizeMin: 18, sizeMax: 30, durMin: 8, durMax: 14,
      garland: 'flags',
      garlandColors: ['#0ea5e9', '#facc15', '#fb7185', '#10b981', '#a855f7'],
      confettiColors: ['#0ea5e9', '#38bdf8', '#facc15', '#fb7185', '#10b981'],
      celebrateText: 'สั่งออเดอร์สำเร็จ! สุขสันต์วันสงกรานต์ครับ 💦🌺'
    },
    valentine: {
      name: '💖 วาเลนไทน์ (หัวใจพาสเทล)',
      direction: 'down',
      shapes: ['heart', 'heart', 'petal'],
      sizeMin: 18, sizeMax: 28, durMin: 9, durMax: 15,
      garland: 'flags',
      garlandColors: ['#ec4899', '#f472b6', '#fda4af', '#fb7185'],
      confettiColors: ['#ec4899', '#f472b6', '#fda4af', '#fb7185', '#fef2f2'],
      celebrateText: 'สั่งออเดอร์สำเร็จ! สุขสันต์วันวาเลนไทน์ครับ 💖'
    },
    cny: {
      name: '🧧 ตรุษจีน (ซองอั่งเปา & เหรียญทอง)',
      direction: 'down',
      shapes: ['angpao', 'angpao', 'coin', 'petal'],
      sizeMin: 20, sizeMax: 30, durMin: 9, durMax: 15,
      garland: 'scallops',
      garlandColors: ['#dc2626', '#b91c1c', '#ef4444'],
      confettiColors: ['#dc2626', '#fbbf24', '#f59e0b', '#ef4444'],
      celebrateText: 'สั่งออเดอร์สำเร็จ! เฮงๆ รวยๆ รับตรุษจีนครับ 🧧✨'
    },
    sakura: {
      name: '🌸 ซากุระ (กลีบดอกไม้พริ้วไหว)',
      direction: 'down',
      shapes: ['petal'],
      sizeMin: 16, sizeMax: 24, durMin: 9, durMax: 15,
      garland: 'bulbs',
      garlandColors: ['#f9a8d4', '#fbcfe8', '#f472b6', '#fde68a'],
      confettiColors: ['#f9a8d4', '#fbcfe8', '#f472b6', '#fff1f2'],
      celebrateText: 'สั่งออเดอร์สำเร็จ! ขอบคุณมากนะครับ 🌸'
    },
    loykrathong: {
      name: '🏮 ลอยกระทง (กระทง & โคมลอย)',
      direction: 'up',
      shapes: ['krathong', 'lantern', 'lantern', 'sparkle'],
      sizeMin: 22, sizeMax: 32, durMin: 10, durMax: 17,
      garland: 'bulbs',
      garlandColors: ['#f59e0b', '#fde047', '#fb923c', '#f472b6'],
      confettiColors: ['#fbbf24', '#f59e0b', '#f472b6', '#fde68a'],
      celebrateText: 'สั่งออเดอร์สำเร็จ! สุขสันต์วันลอยกระทงครับ 🏮'
    },
    halloween: {
      name: '🎃 ฮาโลวีน (ฟักทอง & หัวกะโหลกน่ารัก)',
      direction: 'down',
      shapes: ['pumpkin', 'skull', 'pumpkin', 'sparkle'],
      sizeMin: 20, sizeMax: 30, durMin: 9, durMax: 15,
      garland: 'flags',
      garlandColors: ['#f97316', '#7c3aed', '#1e293b', '#f59e0b'],
      confettiColors: ['#f97316', '#a855f7', '#fbbf24', '#1e293b'],
      celebrateText: 'สั่งออเดอร์สำเร็จ! Happy Halloween 🎃👻'
    }
  };

  let activeFestMode = 'off';
  let activeFestDensity = 'normal';
  let lastCelebrateAt = 0;

  function isExcludedPage() {
    const file = (location.pathname.split('/').pop() || '').toLowerCase();
    return file === 'receipt.html' || file === 'egg-receipt.html' || file === '404.html' || file.includes('superadmin');
  }

  function clearFestivalDOM() {
    const layer = document.getElementById('sapsong-festival-layer');
    if (layer) layer.remove();
    const gar = document.getElementById('sapsong-fest-garland');
    if (gar) gar.remove();
    document.querySelectorAll('.fx-logo-hat').forEach(el => el.remove());
  }

  function mountHeaderGarland(theme) {
    const old = document.getElementById('sapsong-fest-garland');
    if (old) old.remove();
    if (!theme || !theme.garland) return;
    const file = (location.pathname.split('/').pop() || '').toLowerCase();
    // Show garland on storefronts & top-bar pages (skip sidebar-layout admin inner navs)
    if (file.includes('-rider') || file === 'rider.html' || file === 'egg-staff.html' || file === 'customer-display.html') return;
    if (document.getElementById('ss-sidebar')) return;

    const header =
      document.getElementById('lux-top-nav') ||
      document.querySelector('body > header') ||
      document.querySelector('main > header') ||
      document.querySelector('header');
    if (!header) return;

    const cs = window.getComputedStyle(header);
    if (cs.position === 'static') header.style.position = 'relative';
    const clipped = (cs.overflow === 'hidden' || cs.overflowY === 'hidden');

    const bar = document.createElement('div');
    bar.id = 'sapsong-fest-garland';
    bar.setAttribute('aria-hidden', 'true');
    bar.className = 'no-print' + (clipped ? ' fx-garland-inside' : '');

    const count = window.innerWidth < 640 ? 14 : 24;
    const cols = theme.garlandColors;
    const frag = document.createDocumentFragment();
    for (let i = 0; i < count; i++) {
      const item = document.createElement('span');
      const col = cols[i % cols.length];
      if (theme.garland === 'bulbs') {
        item.className = 'fx-bulb';
        item.style.background = col;
        item.style.boxShadow = `0 1px 4px ${col}`;
        item.style.animationDelay = ((i % 4) * 0.45).toFixed(2) + 's';
      } else if (theme.garland === 'scallops') {
        item.className = 'fx-scallop';
        item.style.setProperty('--fg', col);
      } else {
        item.className = 'fx-flag';
        item.style.setProperty('--fg', col);
        item.style.animationDelay = ((i % 5) * 0.3).toFixed(2) + 's';
      }
      frag.appendChild(item);
    }
    bar.appendChild(frag);
    header.appendChild(bar);
  }

  function mountLogoHat(mode) {
    document.querySelectorAll('.fx-logo-hat').forEach(el => el.remove());
    const hatSvg = LOGO_HATS[mode];
    if (!hatSvg) return;

    // Candidate visible shop logo elements across storefronts & admin sidebars
    const candidates = ['hdr-logo', 'shop-logo', 'nav-logo', 'shop-logo-fallback', 'shop-logo-fb'];
    const mountedHosts = new Set();

    for (let i = 0; i < candidates.length; i++) {
      let el = document.getElementById(candidates[i]);
      if (!el) continue;
      // If <img> is hidden (no custom logo uploaded), anchor to its visible emoji logo box parent
      if (el.classList.contains('hidden')) {
        if (el.parentElement && !el.parentElement.classList.contains('hidden')) {
          const pRect = el.parentElement.getBoundingClientRect();
          if (pRect.width >= 28 && pRect.height >= 28 && pRect.width <= 120 && pRect.height <= 120) {
            el = el.parentElement;
          } else {
            continue;
          }
        } else {
          continue;
        }
      }
      const rect = el.getBoundingClientRect();
      if (rect.width < 20 || rect.height < 20 || rect.width > 160) continue;

      // Walk up past overflow:hidden box (max 2 levels) so the hat is NEVER clipped
      let host = el.parentElement;
      if (!host) continue;
      const hostCs = window.getComputedStyle(host);
      if (hostCs.overflow === 'hidden' || hostCs.overflowY === 'hidden') {
        if (host.parentElement) host = host.parentElement;
      }
      if (mountedHosts.has(host)) continue;
      mountedHosts.add(host);

      const hCs = window.getComputedStyle(host);
      if (hCs.position === 'static') host.style.position = 'relative';
      const hRect = host.getBoundingClientRect();

      const hat = document.createElement('span');
      hat.className = 'fx-logo-hat no-print';
      hat.setAttribute('aria-hidden', 'true');
      hat.innerHTML = hatSvg;
      // Anchor neatly on the top-left corner of the logo
      hat.style.left = Math.round(rect.left - hRect.left - 10) + 'px';
      hat.style.top = Math.round(rect.top - hRect.top - 14) + 'px';
      host.appendChild(hat);
      // One hat per page is cleanest (header/sidebar logo)
      break;
    }
  }

  // Silky 2-Layer GPU Wind Gust: moves ONLY 2 depth layers smoothly like a gentle breeze (0% lag)
  let lastBounceAt = 0;
  let bounceResetTimer = 0;
  let windVelY = 0;
  const scrollPosMap = typeof WeakMap !== 'undefined' ? new WeakMap() : null;

  function applyScrollBounce(deltaY) {
    if (activeFestMode === 'off' || !deltaY) return;
    const now = Date.now();
    if (now - lastBounceAt < 85) return;
    const layer = document.getElementById('sapsong-festival-layer');
    if (!layer) return;
    lastBounceAt = now;

    // Smoothly blend scroll momentum into a gentle diagonal wind gust
    const clampedDelta = Math.max(-140, Math.min(140, deltaY));
    windVelY = Math.max(-44, Math.min(44, windVelY * 0.45 + clampedDelta * 0.32));
    if (Math.abs(windVelY) < 10) windVelY = (deltaY > 0 ? 12 : -12);

    const nearY = Math.round(windVelY);
    const nearX = Math.round(windVelY * 0.36); // soft diagonal breeze
    const farY = Math.round(windVelY * 0.52);  // deeper parallax lag
    const farX = Math.round(windVelY * 0.18);

    const nearEl = layer.querySelector ? layer.querySelector('.fx-depth-near') : null;
    const farEl = layer.querySelector ? layer.querySelector('.fx-depth-far') : null;
    if (nearEl && farEl) {
      nearEl.style.transition = 'transform 0.58s cubic-bezier(0.16, 1, 0.3, 1)';
      nearEl.style.transform = `translate3d(${nearX}px, ${nearY}px, 0)`;
      farEl.style.transition = 'transform 0.72s cubic-bezier(0.16, 1, 0.3, 1)';
      farEl.style.transform = `translate3d(${farX}px, ${farY}px, 0)`;
    } else {
      layer.style.transition = 'transform 0.58s cubic-bezier(0.16, 1, 0.3, 1)';
      layer.style.transform = `translate3d(${nearX}px, ${nearY}px, 0)`;
    }

    clearTimeout(bounceResetTimer);
    bounceResetTimer = setTimeout(() => {
      windVelY = 0;
      const el = document.getElementById('sapsong-festival-layer');
      if (!el) return;
      const nEl = el.querySelector ? el.querySelector('.fx-depth-near') : null;
      const fEl = el.querySelector ? el.querySelector('.fx-depth-far') : null;
      if (nEl && fEl) {
        nEl.style.transition = 'transform 1.45s cubic-bezier(0.22, 1, 0.36, 1)';
        nEl.style.transform = 'translate3d(0, 0, 0)';
        fEl.style.transition = 'transform 1.65s cubic-bezier(0.22, 1, 0.36, 1)';
        fEl.style.transform = 'translate3d(0, 0, 0)';
      } else {
        el.style.transition = 'transform 1.45s cubic-bezier(0.22, 1, 0.36, 1)';
        el.style.transform = 'translate3d(0, 0, 0)';
      }
    }, 180);
  }

  function bindFestivalScrollBounce() {
    if (window.__SAPSONG_FEST_SCROLL_BOUND__) return;
    window.__SAPSONG_FEST_SCROLL_BOUND__ = true;
    document.addEventListener('scroll', (e) => {
      if (activeFestMode === 'off') return;
      const target = e.target;
      const key = (target === document || target === document.documentElement || target === document.body) ? window : target;
      const curY = key === window ? (window.scrollY || window.pageYOffset || 0) : (target && typeof target.scrollTop === 'number' ? target.scrollTop : 0);
      if (scrollPosMap && key && typeof key === 'object') {
        const prevY = scrollPosMap.has(key) ? scrollPosMap.get(key) : curY;
        scrollPosMap.set(key, curY);
        const dy = curY - prevY;
        if (Math.abs(dy) >= 2) applyScrollBounce(dy);
      }
    }, { passive: true, capture: true });
    window.addEventListener('wheel', (e) => {
      if (activeFestMode !== 'off' && Math.abs(e.deltaY || 0) >= 6) {
        applyScrollBounce(e.deltaY);
      }
    }, { passive: true });
  }

  function stopFestivalFX() {
    activeFestMode = 'off';
    clearTimeout(bounceResetTimer);
    clearFestivalDOM();
  }

  function startFestivalFX(mode, opts) {
    if (isExcludedPage() || !document.body) return;
    try { if (localStorage.getItem(FESTIVAL_PREF_KEY) === '1' && !(opts && opts.force)) return; } catch (e) {}

    const resolved = (!mode || mode === 'auto') ? detectAutoFestival() : String(mode).toLowerCase();
    if (resolved === 'off' || !FESTIVAL_THEMES[resolved]) {
      stopFestivalFX();
      return;
    }

    activeFestMode = resolved;
    const reduced = Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    activeFestDensity = (opts && opts.density) || (reduced ? 'light' : 'normal');
    const theme = FESTIVAL_THEMES[activeFestMode];

    clearFestivalDOM();

    // Pure CSS 2-layer parallax particle container (10-26 GPU sprites max — ZERO CPU load!)
    const layer = document.createElement('div');
    layer.id = 'sapsong-festival-layer';
    layer.setAttribute('aria-hidden', 'true');
    layer.className = 'no-print';

    const farLayer = document.createElement('div');
    farLayer.className = 'fx-depth-far';
    const nearLayer = document.createElement('div');
    nearLayer.className = 'fx-depth-near';

    const isMobile = window.innerWidth < 640;
    const base = isMobile ? 10 : 16;
    const mult = activeFestDensity === 'light' ? 0.65 : (activeFestDensity === 'festive' ? 1.5 : 1);
    const count = Math.max(6, Math.min(26, Math.round(base * mult)));

    const farFrag = document.createDocumentFragment();
    const nearFrag = document.createDocumentFragment();
    for (let i = 0; i < count; i++) {
      const shape = theme.shapes[i % theme.shapes.length];
      const isBig = (shape === 'snowman' || shape === 'krathong' || shape === 'watergun' || shape === 'angpao' || shape === 'pumpkin' || shape === 'skull');
      const isNear = isBig || (i % 2 === 0);
      const sz = isBig ? (theme.sizeMax - 2) : (theme.sizeMin + Math.random() * (theme.sizeMax - theme.sizeMin - 4));
      const dur = (theme.durMin + Math.random() * (theme.durMax - theme.durMin)) * (isNear ? 1 : 1.25);
      const delay = -(Math.random() * dur); // Start spread across screen immediately

      const p = document.createElement('div');
      p.className = 'fx-fl' + (theme.direction === 'up' ? ' fx-up' : '');
      p.style.left = ((i / count) * 94 + Math.random() * 4).toFixed(1) + 'vw';
      p.style.width = Math.round(sz) + 'px';
      p.style.height = Math.round(sz) + 'px';
      p.style.backgroundImage = SPRITES[shape] || SPRITES.sparkle;
      p.style.animationDuration = dur.toFixed(2) + 's';
      p.style.animationDelay = delay.toFixed(2) + 's';
      p.style.setProperty('--fx-sway', Math.round((Math.random() > 0.5 ? 1 : -1) * (18 + Math.random() * 24)) + 'px');
      p.style.setProperty('--fx-rot', (isBig ? 7 : 18) + 'deg');
      p.style.setProperty('--fx-rot2', (isBig ? -7 : -18) + 'deg');
      p.style.setProperty('--fx-op', isBig ? '0.94' : (isNear ? '0.88' : '0.68'));
      (isNear ? nearFrag : farFrag).appendChild(p);
    }
    farLayer.appendChild(farFrag);
    nearLayer.appendChild(nearFrag);
    layer.appendChild(farLayer);
    layer.appendChild(nearLayer);
    document.body.appendChild(layer);

    mountHeaderGarland(theme);
    mountLogoHat(activeFestMode);
    bindFestivalScrollBounce();
  }

  // One-shot Order Success Celebration (pure CSS, auto-cleanup, 4s cooldown)
  function celebrateOrder(title) {
    if (!document.body || isExcludedPage()) return;
    const now = Date.now();
    if (now - lastCelebrateAt < 4000) return;
    lastCelebrateAt = now;

    const theme = FESTIVAL_THEMES[activeFestMode];
    confetti(theme ? theme.confettiColors : undefined);

    const prev = document.getElementById('sapsong-order-celebrate');
    if (prev) prev.remove();
    const pill = document.createElement('div');
    pill.id = 'sapsong-order-celebrate';
    pill.className = 'no-print';
    pill.setAttribute('role', 'status');
    const icon = document.createElement('span');
    icon.textContent = theme ? (theme.name.split(' ')[0] || '🎉') : '🎉';
    icon.style.fontSize = '18px';
    const txt = document.createElement('span');
    txt.textContent = theme ? theme.celebrateText : 'สั่งออเดอร์สำเร็จแล้ว! ขอบคุณมากครับ';
    pill.appendChild(icon);
    pill.appendChild(txt);
    document.body.appendChild(pill);
    setTimeout(() => { if (pill.parentNode) pill.remove(); }, 3000);
  }

  async function initFestivalFX() {
    if (isExcludedPage()) return;
    // Mount auto-detected ±3d theme immediately
    startFestivalFX('auto', { density: 'normal' });
    // Retry logo hat placement after async Firebase logo load (NO MutationObserver!)
    setTimeout(() => { if (activeFestMode !== 'off') { mountLogoHat(activeFestMode); mountHeaderGarland(FESTIVAL_THEMES[activeFestMode]); } }, 1200);
    setTimeout(() => { if (activeFestMode !== 'off') { mountLogoHat(activeFestMode); } }, 2800);
    try {
      const r = await fetch(FESTIVAL_DB_URL);
      const cfg = r.ok ? await r.json() : null;
      if (cfg && typeof cfg === 'object') {
        const nextMode = (!cfg.mode || cfg.mode === 'auto') ? detectAutoFestival() : String(cfg.mode).toLowerCase();
        const nextDens = cfg.density || 'normal';
        if (nextMode !== activeFestMode || nextDens !== activeFestDensity) {
          startFestivalFX(cfg.mode || 'auto', { density: nextDens });
        }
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

  let resizeTimer = 0;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (activeFestMode !== 'off') {
        mountLogoHat(activeFestMode);
        mountHeaderGarland(FESTIVAL_THEMES[activeFestMode]);
      }
    }, 250);
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => initFestivalFX());
  } else {
    initFestivalFX();
  }

  window.SapsongFX = {
    playPop, playTick, playWinChime, confetti, vibrate,
    openSpinWheel, openScratchCard, enableShake, bindHoloCards,
    startFestivalFX, stopFestivalFX, setFestivalEnabled, detectAutoFestival,
    celebrateOrder, applyScrollBounce, FESTIVAL_THEMES, LOGO_HATS, SPRITES
  };
})();
