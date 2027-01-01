/* SAPSONG HUB — "SIP THEORY" Cinema Food-Effect Engine (food-effect.js v142)
 * Inspired by viral full-bleed color-morphing flavor showcase sites:
 *  1. Full-bleed color-morphing swipe hero stage (background morphs per dish!)
 *  2. Edge-to-edge giant display typography + floating 3D depth-of-field ingredients
 *  3. Large tilted floating hero product + clickable next-dish edge peek
 *  4. Localized volumetric canvas steam / chilled mist (auto-pauses offscreen)
 *  5. Bottom-center frosted color-coded flavor orb dock + kinetic flavor marquee
 *  6. Vibrant color-blocked editorial menu cards ("THE MENU") with 3D tilt + photo-orb fly-to-cart
 *  7. Respects 3 shop-owner modes: 'full' (Cinema Hero + Color Cards), 'cards' (subtle steam/tilt on white cards), 'off'
 */
(function (global) {
  'use strict';
  if (global.SapsongFoodFX) return;

  const STYLE_ID = 'sapsong-food-fx-style';

  // ================= 1. High-Detail Shaded Botanical & Culinary SVG Sprites =================
  const FLOAT_SVGS = {
    leaf: `<svg viewBox="0 0 64 64" fill="none"><defs><linearGradient id="lg1" x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse"><stop stop-color="#b7e37a"/><stop offset="0.55" stop-color="#5a943e"/><stop offset="1" stop-color="#274f1e"/></linearGradient></defs><path d="M12 52C12 24 28 10 54 10C54 36 40 52 12 52Z" fill="url(#lg1)"/><path d="M14 50C24 38 36 26 50 14" stroke="#d8f5a2" stroke-width="2" stroke-linecap="round" opacity="0.72"/><path d="M26 38L23 28M36 28L34 20M31 33L41 35" stroke="#d8f5a2" stroke-width="1.4" stroke-linecap="round" opacity="0.5"/></svg>`,
    ice: `<svg viewBox="0 0 64 64" fill="none"><defs><linearGradient id="ig1" x1="10" y1="8" x2="54" y2="56" gradientUnits="userSpaceOnUse"><stop stop-color="#ffffff" stop-opacity="0.9"/><stop offset="0.5" stop-color="#d8f3ff" stop-opacity="0.52"/><stop offset="1" stop-color="#93c5fd" stop-opacity="0.35"/></linearGradient></defs><rect x="12" y="12" width="40" height="40" rx="11" fill="url(#ig1)" stroke="rgba(255,255,255,0.75)" stroke-width="2"/><path d="M20 20H34M20 20V32" stroke="#ffffff" stroke-width="3" stroke-linecap="round" opacity="0.85"/><path d="M44 44H34" stroke="#bae6fd" stroke-width="2" stroke-linecap="round" opacity="0.6"/></svg>`,
    bean: `<svg viewBox="0 0 64 64" fill="none"><defs><linearGradient id="bg1" x1="14" y1="10" x2="50" y2="54" gradientUnits="userSpaceOnUse"><stop stop-color="#9a6440"/><stop offset="0.5" stop-color="#5c3318"/><stop offset="1" stop-color="#2b1408"/></linearGradient></defs><ellipse cx="32" cy="32" rx="18" ry="24" transform="rotate(-24 32 32)" fill="url(#bg1)" stroke="#b47b52" stroke-width="1.5" stroke-opacity="0.45"/><path d="M23 14C32 24 32 40 41 50" stroke="#1e0d04" stroke-width="3.2" stroke-linecap="round"/><path d="M21 20C23 16 27 14 31 15" stroke="#dca87e" stroke-width="2.2" stroke-linecap="round" opacity="0.55"/></svg>`,
    garlic: `<svg viewBox="0 0 64 64" fill="none"><defs><linearGradient id="gg1" x1="12" y1="14" x2="52" y2="50" gradientUnits="userSpaceOnUse"><stop stop-color="#fef08a"/><stop offset="0.55" stop-color="#d97706"/><stop offset="1" stop-color="#92400e"/></linearGradient></defs><path d="M16 36C12 22 25 12 38 14C50 16 54 30 48 42C42 52 20 50 16 36Z" fill="url(#gg1)" stroke="#fde68a" stroke-width="1.8"/><path d="M26 26C30 22 36 22 40 28" stroke="#fef9c3" stroke-width="2.2" stroke-linecap="round" opacity="0.72"/></svg>`,
    berry: `<svg viewBox="0 0 64 64" fill="none"><defs><radialGradient id="rg1" cx="35%" cy="30%" r="65%"><stop stop-color="#fb7185"/><stop offset="0.55" stop-color="#e11d48"/><stop offset="1" stop-color="#881337"/></radialGradient></defs><path d="M32 54C19 46 13 33 16 22C19 14 27 13 32 16C37 13 45 14 48 22C51 33 45 46 32 54Z" fill="url(#rg1)"/><path d="M24 14L32 19L40 14L35 9L32 13L29 9Z" fill="#4d7c0f"/><circle cx="24" cy="26" r="1.5" fill="#fde68a"/><circle cx="32" cy="30" r="1.5" fill="#fde68a"/><circle cx="39" cy="25" r="1.5" fill="#fde68a"/><circle cx="28" cy="39" r="1.5" fill="#fde68a"/><circle cx="36" cy="40" r="1.5" fill="#fde68a"/></svg>`,
    blueberry: `<svg viewBox="0 0 64 64" fill="none"><defs><radialGradient id="blg1" cx="32%" cy="28%" r="70%"><stop stop-color="#a78bfa"/><stop offset="0.5" stop-color="#4c1d95"/><stop offset="1" stop-color="#1e1b4b"/></radialGradient></defs><circle cx="32" cy="34" r="18" fill="url(#blg1)"/><ellipse cx="26" cy="26" rx="5" ry="3.2" transform="rotate(-25 26 26)" fill="#e9d5ff" opacity="0.55"/><path d="M27 17L32 21L37 17L34 14L32 16L30 14Z" fill="#312e81"/></svg>`,
    citrus: `<svg viewBox="0 0 64 64" fill="none"><circle cx="32" cy="32" r="24" fill="#facc15" stroke="#fef08a" stroke-width="3"/><circle cx="32" cy="32" r="19" fill="#f59e0b"/><g stroke="#fef9c3" stroke-width="2.2"><line x1="32" y1="13" x2="32" y2="51"/><line x1="13" y1="32" x2="51" y2="32"/><line x1="19" y1="19" x2="45" y2="45"/><line x1="45" y1="19" x2="19" y2="45"/></g><circle cx="32" cy="32" r="3.5" fill="#fef9c3"/></svg>`,
    chili: `<svg viewBox="0 0 64 64" fill="none"><defs><linearGradient id="cg1" x1="16" y1="16" x2="48" y2="52" gradientUnits="userSpaceOnUse"><stop stop-color="#f87171"/><stop offset="0.45" stop-color="#dc2626"/><stop offset="1" stop-color="#7f1d1d"/></linearGradient></defs><path d="M44 16C48 26 42 46 18 52C26 40 31 28 32 18C34 14 41 13 44 16Z" fill="url(#cg1)"/><path d="M36 16C38 11 42 9 47 10" stroke="#4d7c0f" stroke-width="3.5" stroke-linecap="round"/><path d="M38 24C37 31 33 38 27 44" stroke="#fca5a5" stroke-width="1.8" stroke-linecap="round" opacity="0.65"/></svg>`,
    petal: `<svg viewBox="0 0 64 64" fill="none"><defs><linearGradient id="pg1" x1="16" y1="10" x2="48" y2="54" gradientUnits="userSpaceOnUse"><stop stop-color="#ffe4e6"/><stop offset="0.55" stop-color="#fda4af"/><stop offset="1" stop-color="#e11d48"/></linearGradient></defs><path d="M32 10C46 18 50 38 32 54C14 38 18 18 32 10Z" fill="url(#pg1)"/><path d="M32 16V46" stroke="#fff1f2" stroke-width="1.5" opacity="0.6"/></svg>`,
    spark: `<svg viewBox="0 0 64 64" fill="none"><path d="M32 6L37 27L58 32L37 37L32 58L27 37L6 32L27 27Z" fill="#fef3c7"/></svg>`
  };

  // ================= 2. Curated "SIP THEORY" Full-Bleed Color Worlds =================
  const WORLDS = {
    matcha: {
      heroBg: 'radial-gradient(circle at 62% 45%, #82ae68 0%, #4b7540 44%, #213a1f 100%)',
      cardBg: 'linear-gradient(160deg, #699655 0%, #3d6435 55%, #20371d 100%)',
      dot: '#6ca156',
      accent: '#e8f5c8',
      ember: '217, 249, 157',
      ghost: 'MATCHA',
      tagline: 'FRESH · VIBRANT · CRAFTED',
      sprites: ['leaf', 'ice', 'leaf', 'spark', 'ice', 'leaf']
    },
    caramel: {
      heroBg: 'radial-gradient(circle at 62% 45%, #cb884c 0%, #8c5025 46%, #3c1f0e 100%)',
      cardBg: 'linear-gradient(160deg, #b8773d 0%, #7d451e 56%, #391d0c 100%)',
      dot: '#c67d3d',
      accent: '#fde6ba',
      ember: '253, 186, 116',
      ghost: 'SIGNATURE',
      tagline: 'SMOKY · RICH · IRRESISTIBLE',
      sprites: ['garlic', 'leaf', 'bean', 'spark', 'garlic', 'leaf']
    },
    berry: {
      heroBg: 'radial-gradient(circle at 62% 45%, #f9b8c9 0%, #de7796 46%, #923354 100%)',
      cardBg: 'linear-gradient(160deg, #ef9cb4 0%, #d26888 56%, #882d4d 100%)',
      dot: '#ec7c9e',
      accent: '#fff0f5',
      ember: '254, 205, 211',
      ghost: 'BERRY',
      tagline: 'SWEET · VELVETY · FRESH',
      sprites: ['berry', 'petal', 'ice', 'spark', 'berry', 'petal']
    },
    tropical: {
      heroBg: 'radial-gradient(circle at 62% 45%, #f9ce52 0%, #de8c16 46%, #854605 100%)',
      cardBg: 'linear-gradient(160deg, #eeb830 0%, #ce7b0f 56%, #7d4105 100%)',
      dot: '#f0b127',
      accent: '#fff8d6',
      ember: '254, 240, 138',
      ghost: 'TROPICAL',
      tagline: 'ZESTY · GOLDEN · REFRESHING',
      sprites: ['citrus', 'ice', 'leaf', 'spark', 'citrus', 'ice']
    },
    velvet: {
      heroBg: 'radial-gradient(circle at 62% 45%, #a37ed4 0%, #654292 46%, #2f1b4c 100%)',
      cardBg: 'linear-gradient(160deg, #8e69be 0%, #5b3b87 56%, #2d1a48 100%)',
      dot: '#8f69c2',
      accent: '#f0e6ff',
      ember: '221, 214, 254',
      ghost: 'VELVET',
      tagline: 'DREAMY · SMOOTH · ARTISAN',
      sprites: ['blueberry', 'petal', 'ice', 'spark', 'blueberry', 'ice']
    },
    mocha: {
      heroBg: 'radial-gradient(circle at 62% 45%, #654937 0%, #312118 48%, #120c09 100%)',
      cardBg: 'linear-gradient(160deg, #523b2c 0%, #2a1c14 56%, #120c09 100%)',
      dot: '#5c4131',
      accent: '#e6d3a3',
      ember: '230, 211, 163',
      ghost: 'RESERVE',
      tagline: 'DARK · BOLD · AROMATIC',
      sprites: ['bean', 'spark', 'garlic', 'bean', 'spark', 'leaf']
    },
    imperial: {
      heroBg: 'radial-gradient(circle at 62% 45%, #d65336 0%, #922819 48%, #420f09 100%)',
      cardBg: 'linear-gradient(160deg, #c2452b 0%, #832215 56%, #3e0d08 100%)',
      dot: '#c9452b',
      accent: '#fde4b0',
      ember: '253, 186, 116',
      ghost: 'IMPERIAL',
      tagline: 'HOT STEAM · BOLD FLAVOUR',
      sprites: ['chili', 'leaf', 'garlic', 'spark', 'chili', 'leaf']
    }
  };
  const WORLD_CYCLE = ['caramel', 'mocha', 'matcha', 'tropical', 'imperial', 'berry', 'velvet'];

  function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const st = document.createElement('style');
    st.id = STYLE_ID;
    st.textContent = `
      /* ================= 1. SIP THEORY Full-Bleed Color-Morphing Hero ================= */
      .sfx-hero-wrap {
        border-radius: 28px;
        overflow: hidden;
        box-shadow: 0 26px 64px -12px rgba(17, 15, 13, 0.34);
        border: 1px solid rgba(255, 255, 255, 0.16);
      }
      .sfx-hero {
        position: relative;
        min-height: 470px;
        color: #ffffff;
        overflow: hidden;
        background: #243d22;
        transition: background 0.85s cubic-bezier(0.22, 1, 0.36, 1);
      }
      .sfx-bg-layer {
        position: absolute;
        inset: 0;
        pointer-events: none;
        transition: opacity 0.72s cubic-bezier(0.22, 1, 0.36, 1);
        will-change: opacity;
      }
      .sfx-vignette {
        position: absolute;
        inset: 0;
        pointer-events: none;
        background: radial-gradient(circle at 60% 48%, transparent 22%, rgba(0, 0, 0, 0.32) 100%);
        z-index: 2;
      }
      .sfx-ghost {
        position: absolute;
        inset: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        pointer-events: none;
        user-select: none;
        font-family: "Playfair Display", Georgia, Impact, serif;
        font-size: clamp(78px, 16vw, 215px);
        font-weight: 800;
        letter-spacing: 0.06em;
        line-height: 1;
        color: rgba(255, 255, 255, 0.11);
        white-space: nowrap;
        z-index: 2;
        transition: transform 0.72s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.38s ease;
      }

      /* Floating 3D Depth-of-Field Ingredients */
      .sfx-float-layer {
        position: absolute;
        inset: 0;
        pointer-events: none;
        z-index: 4;
        overflow: hidden;
      }
      @keyframes sfxIngBob {
        0%, 100% { transform: translate3d(0, 0, 0) rotate(var(--r0, 0deg)); }
        50%      { transform: translate3d(var(--bx, 6px), var(--by, -12px), 0) rotate(var(--r1, 10deg)); }
      }
      .sfx-ing-slot {
        position: absolute;
        width: var(--sz, 54px);
        height: var(--sz, 54px);
        filter: drop-shadow(0 14px 18px rgba(0, 0, 0, 0.28)) blur(var(--bl, 0px));
        opacity: var(--op, 0.94);
        transition: transform 0.72s cubic-bezier(0.34, 1.56, 0.64, 1), opacity 0.42s ease;
        will-change: transform, opacity;
      }
      .sfx-ing-slot.entering {
        transform: translate3d(var(--ix, 60px), var(--iy, 40px), 0) scale(0.3) rotate(-35deg) !important;
        opacity: 0 !important;
        transition: none !important;
      }
      .sfx-ing-inner {
        width: 100%;
        height: 100%;
        animation: sfxIngBob var(--dur, 5.4s) ease-in-out infinite;
        animation-delay: var(--del, 0s);
      }
      .sfx-ing-inner svg { width: 100%; height: 100%; display: block; }

      /* Hero Top Bar */
      .sfx-hero-top {
        position: relative;
        z-index: 10;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 16px 22px 0;
      }
      .sfx-hero-kicker {
        font-size: 11px;
        font-weight: 800;
        letter-spacing: 0.14em;
        text-transform: uppercase;
        color: rgba(255, 255, 255, 0.88);
        text-shadow: 0 2px 10px rgba(0, 0, 0, 0.25);
      }
      .sfx-hero-pills { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
      .sfx-pill {
        border: 1px solid rgba(255, 255, 255, 0.32);
        background: rgba(15, 13, 11, 0.24);
        backdrop-filter: blur(10px);
        -webkit-backdrop-filter: blur(10px);
        color: rgba(255, 255, 255, 0.9);
        font-size: 11px;
        font-weight: 700;
        padding: 5px 11px;
        border-radius: 999px;
        cursor: pointer;
        transition: all 0.18s ease;
        white-space: nowrap;
      }
      .sfx-pill.on {
        background: #ffffff;
        color: #141311;
        border-color: #ffffff;
      }

      /* Main 2-Column Asymmetric Stage */
      .sfx-hero-grid {
        position: relative;
        z-index: 8;
        display: grid;
        grid-template-columns: 1fr;
        gap: 16px;
        align-items: center;
        padding: 12px 20px 84px;
      }
      @media (min-width: 860px) {
        .sfx-hero-grid {
          grid-template-columns: 1fr 1.12fr;
          padding: 14px 40px 86px;
          gap: 24px;
          min-height: 440px;
        }
      }
      .sfx-info { display: flex; flex-direction: column; gap: 11px; min-width: 0; order: 2; }
      @media (min-width: 860px) { .sfx-info { order: 1; } }
      .sfx-stage-col { position: relative; display: flex; justify-content: center; align-items: center; padding: 8px 0; order: 1; }
      @media (min-width: 860px) { .sfx-stage-col { order: 2; } }

      .sfx-tagline {
        font-size: 11.5px;
        font-weight: 800;
        letter-spacing: 0.14em;
        text-transform: uppercase;
        color: var(--sfx-accent, #fde6ba);
      }
      .sfx-title {
        margin: 0;
        font-size: clamp(24px, 3.4vw, 40px);
        font-weight: 800;
        line-height: 1.15;
        color: #ffffff;
        text-shadow: 0 8px 26px rgba(0, 0, 0, 0.28);
      }
      .sfx-desc {
        margin: 0;
        font-size: 13.5px;
        line-height: 1.55;
        color: rgba(255, 255, 255, 0.88);
        max-width: 440px;
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
      }
      .sfx-note-chips {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
      }
      .sfx-note-chip {
        font-size: 11px;
        font-weight: 700;
        padding: 4px 10px;
        border-radius: 999px;
        background: rgba(255, 255, 255, 0.16);
        border: 1px solid rgba(255, 255, 255, 0.26);
        backdrop-filter: blur(8px);
        color: #ffffff;
      }
      .sfx-actions {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 10px;
        padding-top: 4px;
      }
      .sfx-price {
        font-size: 32px;
        font-weight: 900;
        color: #ffffff;
        font-variant-numeric: tabular-nums;
        text-shadow: 0 4px 14px rgba(0, 0, 0, 0.24);
        margin-right: 4px;
      }
      .sfx-cta {
        border: none;
        background: #ffffff;
        color: #141311;
        font-size: 13.5px;
        font-weight: 800;
        padding: 11px 22px;
        border-radius: 999px;
        cursor: pointer;
        box-shadow: 0 14px 30px rgba(0, 0, 0, 0.28);
        transition: transform 0.16s ease, box-shadow 0.2s ease;
      }
      .sfx-cta:hover { transform: translateY(-2px); box-shadow: 0 18px 36px rgba(0, 0, 0, 0.36); }
      .sfx-cta:active { transform: scale(0.96); }
      .sfx-nav-btn {
        width: 40px;
        height: 40px;
        border-radius: 999px;
        border: 1.5px solid rgba(255, 255, 255, 0.42);
        background: rgba(0, 0, 0, 0.18);
        backdrop-filter: blur(8px);
        color: #ffffff;
        font-size: 16px;
        font-weight: 800;
        cursor: pointer;
        transition: all 0.18s ease;
      }
      .sfx-nav-btn:hover { background: #ffffff; color: #141311; }

      /* Center Hero Tilted Product Showcase + Right Edge Peek */
      .sfx-plate-stage {
        position: relative;
        width: min(336px, 70vw);
        height: min(336px, 70vw);
        perspective: 1100px;
        touch-action: pan-y;
        cursor: grab;
        z-index: 6;
      }
      .sfx-plate-stage:active { cursor: grabbing; }
      .sfx-tilt-wrap {
        position: relative;
        width: 100%;
        height: 100%;
        transform-style: preserve-3d;
        transition: transform 0.16s ease-out;
        will-change: transform;
      }
      .sfx-floor-shadow {
        position: absolute;
        left: 12%;
        right: 12%;
        bottom: -14px;
        height: 30px;
        border-radius: 50%;
        background: radial-gradient(ellipse at center, rgba(0, 0, 0, 0.56) 0%, transparent 72%);
        filter: blur(8px);
        pointer-events: none;
        transform: translateZ(-24px);
      }
      .sfx-plate-disc {
        position: relative;
        width: 100%;
        height: 100%;
        border-radius: 42% 58% 52% 48% / 48% 44% 56% 52%;
        overflow: hidden;
        border: 3px solid rgba(255, 255, 255, 0.42);
        background: rgba(0, 0, 0, 0.2);
        box-shadow: 0 32px 64px rgba(0, 0, 0, 0.42), inset 0 0 0 1px rgba(255, 255, 255, 0.2);
        transform: rotate(-4deg);
        transition: transform 0.62s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.36s ease, filter 0.36s ease, border-radius 0.8s ease;
        will-change: transform, opacity, filter;
      }
      .sfx-plate-stage:hover .sfx-plate-disc {
        border-radius: 50%;
        transform: rotate(0deg) scale(1.03);
      }
      .sfx-plate-disc.out-l { transform: translate3d(-135px, 28px, 0) rotate(-22deg) scale(0.76); opacity: 0; filter: blur(5px); }
      .sfx-plate-disc.out-r { transform: translate3d(135px, 28px, 0) rotate(22deg) scale(0.76); opacity: 0; filter: blur(5px); }
      .sfx-plate-disc.in-r  { transform: translate3d(130px, 26px, 0) rotate(18deg) scale(0.78); opacity: 0; filter: blur(4px); transition: none; }
      .sfx-plate-disc.in-l  { transform: translate3d(-130px, 26px, 0) rotate(-18deg) scale(0.78); opacity: 0; filter: blur(4px); transition: none; }
      .sfx-plate-disc img {
        width: 100%;
        height: 100%;
        object-fit: cover;
        transform: scale(1.08);
        transition: transform 0.65s cubic-bezier(0.22, 1, 0.36, 1);
        pointer-events: none;
      }
      .sfx-plate-glare {
        position: absolute;
        inset: 0;
        pointer-events: none;
        opacity: 0;
        transition: opacity 0.28s ease;
        background: radial-gradient(circle at var(--gx, 50%) var(--gy, 35%), rgba(255, 255, 255, 0.38), rgba(255, 255, 255, 0.08) 38%, transparent 66%);
        mix-blend-mode: screen;
      }
      .sfx-plate-stage:hover .sfx-plate-glare { opacity: 1; }
      .sfx-canvas {
        position: absolute;
        left: 50%;
        top: 50%;
        width: 130%;
        height: 130%;
        transform: translate(-50%, -55%);
        pointer-events: none;
        z-index: 12;
      }
      .sfx-depth-chip {
        position: absolute;
        z-index: 14;
        padding: 5px 12px;
        border-radius: 999px;
        font-size: 11px;
        font-weight: 800;
        white-space: nowrap;
        background: rgba(17, 15, 13, 0.72);
        backdrop-filter: blur(12px);
        -webkit-backdrop-filter: blur(12px);
        border: 1px solid rgba(255, 255, 255, 0.34);
        color: #ffffff;
        box-shadow: 0 12px 24px rgba(0, 0, 0, 0.3);
        transform: translateZ(38px);
        pointer-events: none;
      }

      /* Right-Edge Next Dish Peek (Exact Signature Detail from Clip!) */
      .sfx-peek-next {
        display: none;
        position: absolute;
        right: -58px;
        top: 50%;
        transform: translateY(-50%) rotate(8deg);
        width: 126px;
        height: 126px;
        border-radius: 50%;
        overflow: hidden;
        border: 2.5px solid rgba(255, 255, 255, 0.35);
        opacity: 0.62;
        filter: blur(1px);
        cursor: pointer;
        z-index: 5;
        box-shadow: 0 18px 36px rgba(0, 0, 0, 0.34);
        transition: transform 0.3s ease, opacity 0.3s ease, filter 0.3s ease;
      }
      .sfx-peek-next:hover {
        opacity: 0.96;
        filter: blur(0px);
        transform: translateY(-50%) translateX(-14px) rotate(2deg) scale(1.06);
      }
      .sfx-peek-next img { width: 100%; height: 100%; object-fit: cover; display: block; }
      @media (min-width: 1024px) { .sfx-peek-next { display: block; } }

      /* Bottom-Center Frosted Color-Coded Flavor Orb Dock */
      .sfx-dock-wrap {
        position: absolute;
        left: 0;
        right: 0;
        bottom: 16px;
        z-index: 12;
        display: flex;
        justify-content: center;
        padding: 0 14px;
        pointer-events: none;
      }
      .sfx-dock {
        pointer-events: auto;
        display: inline-flex;
        align-items: center;
        gap: 8px;
        padding: 7px 11px;
        border-radius: 999px;
        background: rgba(15, 13, 11, 0.32);
        backdrop-filter: blur(18px) saturate(160%);
        -webkit-backdrop-filter: blur(18px) saturate(160%);
        border: 1px solid rgba(255, 255, 255, 0.24);
        box-shadow: 0 12px 28px rgba(0, 0, 0, 0.28);
        max-width: 100%;
        overflow-x: auto;
        scrollbar-width: none;
      }
      .sfx-dock::-webkit-scrollbar { display: none; }
      .sfx-thumb {
        position: relative;
        width: 42px;
        height: 42px;
        border-radius: 50%;
        padding: 2.5px;
        border: 2px solid var(--orb-c, rgba(255,255,255,0.4));
        background: rgba(255, 255, 255, 0.14);
        cursor: pointer;
        flex-shrink: 0;
        transition: transform 0.26s cubic-bezier(0.34, 1.56, 0.64, 1), border-color 0.22s ease, box-shadow 0.22s ease;
      }
      .sfx-thumb img { width: 100%; height: 100%; border-radius: 50%; object-fit: cover; display: block; }
      .sfx-thumb.active {
        border-color: #ffffff;
        transform: translateY(-4px) scale(1.18);
        box-shadow: 0 8px 18px rgba(0, 0, 0, 0.34), 0 0 0 3px rgba(255, 255, 255, 0.28);
      }
      @media (max-width: 480px) {
        .sfx-dock { gap: 6px; padding: 6px 9px; }
        .sfx-thumb { width: 38px; height: 38px; }
      }

      /* Kinetic Bold Flavor Marquee Strip (Clip Frame 00:09) */
      @keyframes sfxMarqueeRun {
        0%   { transform: translate3d(0, 0, 0); }
        100% { transform: translate3d(-50%, 0, 0); }
      }
      .sfx-marquee {
        background: #12100e;
        color: #f4efe4;
        overflow: hidden;
        white-space: nowrap;
        border-top: 1px solid rgba(255, 255, 255, 0.1);
        padding: 10px 0;
      }
      .sfx-marquee-track {
        display: inline-flex;
        align-items: center;
        gap: 24px;
        will-change: transform;
        animation: sfxMarqueeRun 26s linear infinite;
      }
      .sfx-marquee:hover .sfx-marquee-track { animation-play-state: paused; }
      .sfx-mq-item {
        font-family: "Playfair Display", "Prompt", Georgia, serif;
        font-size: 13px;
        font-weight: 800;
        letter-spacing: 0.12em;
        text-transform: uppercase;
        display: inline-flex;
        align-items: center;
        gap: 20px;
      }
      .sfx-mq-dot { color: #cdbb8c; font-size: 11px; }

      /* ================= 2. Color-Blocked Editorial Menu Cards ("THE MENU") ================= */
      .sfx-card-enhanced {
        transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.28s ease, border-color 0.25s ease;
        will-change: transform;
      }
      .sfx-flavor-card {
        background: var(--sfx-card-bg) !important;
        border-color: rgba(255, 255, 255, 0.22) !important;
        color: #ffffff !important;
        box-shadow: 0 16px 34px -10px rgba(17, 15, 13, 0.28);
      }
      .sfx-flavor-card [data-sfx-media] {
        aspect-ratio: 4 / 3 !important;
        width: 100% !important;
        overflow: hidden !important;
      }
      .sfx-flavor-card [data-sfx-media] > img {
        width: 100% !important;
        height: 100% !important;
        object-fit: cover !important;
      }
      .sfx-flavor-card:hover {
        box-shadow: 0 26px 48px -10px rgba(17, 15, 13, 0.42) !important;
        border-color: rgba(255, 255, 255, 0.5) !important;
      }
      .sfx-flavor-card h3,
      .sfx-flavor-card .text-slate-800:not([data-sfx-media] *),
      .sfx-flavor-card .text-stone-900:not([data-sfx-media] *),
      .sfx-flavor-card .tabular-nums:not([data-sfx-media] *),
      .sfx-flavor-card .text-red-700:not([data-sfx-media] *),
      .sfx-flavor-card .text-rose-700:not([data-sfx-media] *),
      .sfx-flavor-card .text-orange-600:not([data-sfx-media] *) {
        color: #ffffff !important;
      }
      .sfx-flavor-card p:not(.font-bold),
      .sfx-flavor-card .text-stone-500:not([data-sfx-media] *),
      .sfx-flavor-card .text-slate-500:not([data-sfx-media] *),
      .sfx-flavor-card .text-\\[\\#6B7280\\]:not([data-sfx-media] *) {
        color: rgba(255, 255, 255, 0.84) !important;
      }
      .sfx-flavor-card button[onclick*="quickAddMenu"],
      .sfx-flavor-card button[onclick*="openModModal"],
      .sfx-flavor-card button[onclick*="openOrder"] {
        background: #ffffff !important;
        color: #141311 !important;
        box-shadow: 0 8px 18px rgba(0, 0, 0, 0.22);
      }
      .sfx-media-host {
        position: relative !important;
        overflow: hidden !important;
      }
      @keyframes sfxPlumeA {
        0%   { transform: translate3d(0, 12px, 0) scale(0.75, 0.8) rotate(-4deg); opacity: 0; }
        25%  { opacity: 0.44; }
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
        background: linear-gradient(105deg, transparent 15%, rgba(255, 255, 255, 0.34) 50%, transparent 85%);
        animation: sfxGoldSweep 4.8s ease-in-out infinite;
      }
      .sfx-card-glare {
        position: absolute;
        inset: 0;
        pointer-events: none;
        z-index: 6;
        opacity: 0;
        transition: opacity 0.24s ease;
        background: radial-gradient(circle at var(--cx, 50%) var(--cy, 40%), rgba(255, 255, 255, 0.28), transparent 60%);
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
        background: #ffffff;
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
        top: 14px;
        left: 50%;
        z-index: 99998;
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
        .sfx-ing-inner, .sfx-marquee-track, .sfx-plume, .sfx-glint, .sfx-gold-sheen { animation: none !important; }
      }
    `;
    document.head.appendChild(st);
  }

  // ================= Auto Temperature & Flavor World Detection =================
  const COLD_RE = /(เย็น|ปั่น|โซดา|น้ำแข็ง|ไอศกรีม|บิงซู|เค้ก|พุดดิ้ง|พานาคอตต้า|ชานม|ไข่มุก|มัทฉะ|สมูทตี้|น้ำผลไม้|น้ำเปล่า|น้ำอัดลม|โค้ก|เป๊ปซี่|สไปรท์|เบียร์|สลัด|ซาชิมิ|ซูชิ|ผลไม้|iced|cold|frappe|smoothie|soda|juice|shake|matcha|latte|americano|cake|bingsu|ice|salad|sashimi|sushi|dessert|bakery)/i;
  const HOT_OVERRIDE_RE = /(ร้อน|อุ่น|อบ|ย่าง|นึ่ง|ต้ม|ผัด|ทอด|ครอฟเฟิล|ก๋วยเตี๋ยว|ราเม็ง|พาสต้า|ข้าว|ซุป|สเต็ก|ติ่มซำ|ฮะเก๋า|ขนมจีบ|ซาลาเปา|กะเพรา|แกง|hot|warm|grilled|fried|steamed|soup|pasta|croffle|steak|wagyu)/i;
  const GIFT_CAKE_RE = /(เค้ก|บราวนี่|มาการอง|ขนม|ช็อกโกแลต|พาย|cake|sweet|bakery|macaron|brownie)/i;

  function detectTemp(item, systemType) {
    if (!item) return 'hot';
    if (item.fxTemp && ['hot', 'cold', 'sparkle', 'off'].includes(item.fxTemp)) return item.fxTemp;
    const text = `${item.name || ''} ${item.category || ''} ${item.station || ''} ${item.desc || ''} ${item.description || ''}`;
    if (systemType === 'gift') return GIFT_CAKE_RE.test(text) ? 'cold' : 'sparkle';
    if (item.station === 'drink') return HOT_OVERRIDE_RE.test(text) ? 'hot' : 'cold';
    if (COLD_RE.test(text) && !HOT_OVERRIDE_RE.test(text)) return 'cold';
    return 'hot';
  }

  function matchWorldRegex(t) {
    if (/(มัทฉะ|ชาเขียว|เขียว|สลัด|matcha|green tea|salad)/i.test(t)) return 'matcha';
    if (/(สตรอว์เบอร์รี|เบอร์รี|ชมพู|กุหลาบ|เค้ก|ดอกไม้|ช่อ|strawberry|berry|rose|pink|cake)/i.test(t)) return 'berry';
    if (/(มะม่วง|ยูซุ|มะนาว|น้ำผึ้ง|ส้ม|เสาวรส|แซลมอน|ลาวา|ไข่เค็ม|tropical|mango|yuzu|lemon|honey|salmon|orange)/i.test(t)) return 'tropical';
    if (/(เผือก|บลูเบอร์รี|องุ่น|อัญชัน|มันม่วง|taro|blueberry|purple|lavender|acai)/i.test(t)) return 'velvet';
    if (/(ทรัฟเฟิล|มอคค่า|ช็อกโกแลต|โกโก้|เอสเปรสโซ|truffle|mocha|chocolate|cocoa|espresso)/i.test(t)) return 'mocha';
    if (/(ติ่มซำ|ฮะเก๋า|ขนมจีบ|ต้มยำ|เผ็ด|แซ่บ|ยำ|กะเพรา|ปอเปี๊ยะ|dimsum|spicy|chili)/i.test(t)) return 'imperial';
    if (/(วากิว|คาราเมล|ครอฟเฟิล|กาแฟ|ลาเต้|อเมริกาโน่|ย่าง|ทอด|เป็ด|หมู|เนื้อ|wagyu|caramel|croffle|latte|americano|coffee|grill)/i.test(t)) return 'caramel';
    return '';
  }

  function detectWorldKey(item, idx, systemType) {
    const nameStr = String((item && item.name) || '');
    const byName = matchWorldRegex(nameStr);
    if (byName) return byName;
    const byMeta = matchWorldRegex(`${(item && item.category) || ''} ${(item && item.desc) || ''} ${(item && item.description) || ''}`);
    if (byMeta) return byMeta;
    if (systemType === 'dimsum') return ['imperial', 'caramel', 'tropical', 'mocha', 'matcha', 'berry'][idx % 6];
    if (systemType === 'gift') return ['berry', 'velvet', 'tropical', 'caramel'][idx % 4];
    return WORLD_CYCLE[idx % WORLD_CYCLE.length];
  }

  function detectGhostWord(item, world) {
    const n = String((item && item.name) || '');
    if (/วากิว|wagyu/i.test(n)) return 'WAGYU';
    if (/ทรัฟเฟิล|truffle|พาสต้า|pasta/i.test(n)) return 'TRUFFLE';
    if (/มัทฉะ|matcha/i.test(n)) return 'MATCHA';
    if (/อเมริกาโน|americano|กาแฟ|coffee/i.test(n)) return 'ESPRESSO';
    if (/แซลมอน|salmon/i.test(n)) return 'SALMON';
    if (/ครอฟเฟิล|croffle/i.test(n)) return 'CROFFLE';
    if (/ฮะเก๋า|ขนมจีบ|ซาลาเปา|ติ่มซำ|dim/i.test(n)) return 'DIM SUM';
    if (/เค้ก|cake/i.test(n)) return 'GATEAU';
    if (/กุหลาบ|ช่อ|ดอกไม้|bouquet/i.test(n)) return 'ATELIER';
    return world.ghost;
  }

  function escHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  // Positions for 6 depth-of-field floating 3D ingredients around the hero dish
  const FLOAT_SLOTS = [
    { top: '10%', left: '46%', sz: 54, bl: 0,   op: 0.94, dur: 5.1, del: 0,   bx: 8,  by: -14, r0: -12, r1: 8,   ix: 70,  iy: -45, depth: 1.3 },
    { top: '18%', right: '8%', sz: 46, bl: 1,   op: 0.88, dur: 5.8, del: 0.6, bx: -7, by: -11, r0: 14,  r1: -8,  ix: 90,  iy: -20, depth: 0.9 },
    { top: '62%', left: '44%', sz: 48, bl: 0,   op: 0.92, dur: 4.8, del: 1.1, bx: 10, by: -10, r0: 18,  r1: 2,   ix: -60, iy: 55,  depth: 1.4 },
    { top: '70%', right: '11%',sz: 52, bl: 0.5, op: 0.9,  dur: 6.1, del: 0.3, bx: -9, by: -14, r0: -16, r1: 12,  ix: 85,  iy: 60,  depth: 1.1 },
    { top: '12%', left: '8%',  sz: 40, bl: 2.5, op: 0.52, dur: 6.6, del: 1.4, bx: 6,  by: -9,  r0: -20, r1: -6,  ix: -55, iy: -40, depth: 0.5 },
    { top: '76%', left: '22%', sz: 38, bl: 2.2, op: 0.55, dur: 5.5, del: 0.9, bx: -6, by: -12, r0: 10,  r1: 24,  ix: -50, iy: 50,  depth: 0.6 }
  ];

  // ================= 3. Full-Bleed Color-Morphing Hero Instance Manager =================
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

    const kicker = options.kicker || (systemType === 'dimsum' ? 'DIM SUM • SWIPE EVERY FLAVOUR' : (systemType === 'gift' ? 'ATELIER • SIGNATURE COLLECTION' : 'SIGNATURE MENU • SWIPE EVERY FLAVOUR'));
    const ctaText = options.ctaLabel || (systemType === 'gift' ? '✨ สั่งจัดชุดนี้' : '+ สั่งจานนี้');
    const singleItem = sorted.length < 2;
    const mqRepeats = Math.max(2, Math.ceil(8 / sorted.length));
    const mqHalf = Array(mqRepeats).fill(sorted.map(it => `<span class="sfx-mq-item">${escHtml(it.name)} <span class="sfx-mq-dot">✦</span></span>`).join('')).join('');

    mountEl.innerHTML = `
      <div class="sfx-hero-wrap">
        <div class="sfx-hero">
          <div class="sfx-bg-layer sfx-bg-a"></div>
          <div class="sfx-bg-layer sfx-bg-b" style="opacity:0;"></div>
          <div class="sfx-vignette" aria-hidden="true"></div>
          <div class="sfx-ghost" aria-hidden="true">SIGNATURE</div>
          <div class="sfx-float-layer" aria-hidden="true"></div>

          <div class="sfx-hero-top">
            <span class="sfx-hero-kicker">${escHtml(kicker)}</span>
            <div class="sfx-hero-pills">
              <button type="button" class="sfx-pill on" data-sfx-act="steam">💨 ควัน/ไอเย็น</button>
              <button type="button" class="sfx-pill" data-sfx-act="auto" ${singleItem ? 'style="display:none;"' : ''}>▶ หมุนโชว์</button>
            </div>
          </div>

          <div class="sfx-hero-grid">
            <div class="sfx-info">
              <div class="sfx-tagline"></div>
              <h2 class="sfx-title"></h2>
              <p class="sfx-desc"></p>
              <div class="sfx-note-chips"></div>
              <div class="sfx-actions">
                <span class="sfx-price"></span>
                <button type="button" class="sfx-cta">${escHtml(ctaText)}</button>
                <button type="button" class="sfx-nav-btn" data-sfx-dir="-1" aria-label="ก่อนหน้า" ${singleItem ? 'style="display:none;"' : ''}>←</button>
                <button type="button" class="sfx-nav-btn" data-sfx-dir="1" aria-label="ถัดไป" ${singleItem ? 'style="display:none;"' : ''}>→</button>
              </div>
            </div>

            <div class="sfx-stage-col">
              <div class="sfx-plate-stage">
                <div class="sfx-tilt-wrap">
                  <div class="sfx-floor-shadow" aria-hidden="true"></div>
                  <div class="sfx-plate-disc">
                    <img src="${escHtml(sorted[0].image)}" alt="">
                    <div class="sfx-plate-glare"></div>
                  </div>
                  <div class="sfx-depth-chip" style="top:8px;right:-10px;"></div>
                </div>
                <canvas class="sfx-canvas" width="380" height="380" aria-hidden="true"></canvas>
              </div>
              <button type="button" class="sfx-peek-next" title="ถัดไป" aria-label="เมนูถัดไป">
                <img src="${escHtml((sorted[1] || sorted[0]).image)}" alt="">
              </button>
            </div>
          </div>

          <div class="sfx-dock-wrap" ${singleItem ? 'style="display:none;"' : ''}>
            <div class="sfx-dock"></div>
          </div>
        </div>

        <div class="sfx-marquee" aria-hidden="true">
          <div class="sfx-marquee-track">${mqHalf}${mqHalf}</div>
        </div>
      </div>
    `;

    const heroEl = mountEl.querySelector('.sfx-hero');
    const bgA = mountEl.querySelector('.sfx-bg-a');
    const bgB = mountEl.querySelector('.sfx-bg-b');
    const ghost = mountEl.querySelector('.sfx-ghost');
    const floatLayer = mountEl.querySelector('.sfx-float-layer');
    const tagEl = mountEl.querySelector('.sfx-tagline');
    const titleEl = mountEl.querySelector('.sfx-title');
    const descEl = mountEl.querySelector('.sfx-desc');
    const notesEl = mountEl.querySelector('.sfx-note-chips');
    const priceEl = mountEl.querySelector('.sfx-price');
    const ctaBtn = mountEl.querySelector('.sfx-cta');
    const dockEl = mountEl.querySelector('.sfx-dock');
    const stageEl = mountEl.querySelector('.sfx-plate-stage');
    const tiltWrap = mountEl.querySelector('.sfx-tilt-wrap');
    const discEl = mountEl.querySelector('.sfx-plate-disc');
    const imgEl = discEl.querySelector('img');
    const glareEl = discEl.querySelector('.sfx-plate-glare');
    const chipEl = mountEl.querySelector('.sfx-depth-chip');
    const peekBtn = mountEl.querySelector('.sfx-peek-next');
    const peekImg = peekBtn.querySelector('img');
    const canvas = mountEl.querySelector('.sfx-canvas');
    const ctx = canvas.getContext('2d');
    const steamBtn = mountEl.querySelector('[data-sfx-act="steam"]');
    const autoBtn = mountEl.querySelector('[data-sfx-act="auto"]');

    const inst = {
      sig,
      sorted,
      onSelect: options.onSelect,
      idx: 0,
      bgFlip: false,
      steamOn: true,
      autoOn: false,
      visible: true,
      switching: false,
      raf: 0,
      autoTimer: 0,
      obs: null
    };
    heroRegistry.set(mountEl, inst);

    // Build Color-Coded Bottom Flavor Orb Dock
    dockEl.innerHTML = sorted.map((it, i) => {
      const wk = detectWorldKey(it, i, systemType);
      const w = WORLDS[wk] || WORLDS.caramel;
      return `<button type="button" class="sfx-thumb ${i === 0 ? 'active' : ''}" data-ti="${i}" style="--orb-c:${w.dot};" title="${escHtml(it.name)}"><img src="${escHtml(it.image)}" alt="" loading="lazy"></button>`;
    }).join('');

    function renderFloatingIngredients(world, animateIn) {
      const sprites = world.sprites || WORLDS.caramel.sprites;
      const uid = Math.random().toString(36).slice(2, 6);
      floatLayer.innerHTML = FLOAT_SLOTS.map((sl, i) => {
        const key = sprites[i % sprites.length];
        const rawSvg = FLOAT_SVGS[key] || FLOAT_SVGS.spark;
        const svg = rawSvg
          .replace(/id="([a-z0-9]+)"/gi, `id="$1_${uid}_${i}"`)
          .replace(/url\(#([a-z0-9]+)\)/gi, `url(#$1_${uid}_${i})`);
        const pos = `${sl.top ? `top:${sl.top};` : ''}${sl.left ? `left:${sl.left};` : ''}${sl.right ? `right:${sl.right};` : ''}`;
        return `<div class="sfx-ing-slot ${animateIn ? 'entering' : ''}" data-depth="${sl.depth}" style="${pos}--sz:${sl.sz}px;--bl:${sl.bl}px;--op:${sl.op};--ix:${sl.ix}px;--iy:${sl.iy}px;"><div class="sfx-ing-inner" style="--dur:${sl.dur}s;--del:${sl.del}s;--bx:${sl.bx}px;--by:${sl.by}px;--r0:${sl.r0}deg;--r1:${sl.r1}deg;">${svg}</div></div>`;
      }).join('');
      if (animateIn) {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            floatLayer.querySelectorAll('.sfx-ing-slot.entering').forEach((el, i) => {
              el.style.transitionDelay = `${i * 42}ms`;
              el.classList.remove('entering');
            });
          });
        });
      }
    }

    function showSlide(nextIdx, dir) {
      const curList = inst.sorted || sorted;
      const it = curList[nextIdx];
      if (!it) return;
      const temp = detectTemp(it, systemType);
      const wk = detectWorldKey(it, nextIdx, systemType);
      const world = WORLDS[wk] || WORLDS.caramel;

      // Crossfade full-bleed background color world smoothly
      heroEl.style.setProperty('--sfx-accent', world.accent);
      if (!dir) {
        bgA.style.background = world.heroBg;
        bgA.style.opacity = '1';
        bgB.style.opacity = '0';
      } else {
        inst.bgFlip = !inst.bgFlip;
        const incoming = inst.bgFlip ? bgB : bgA;
        const outgoing = inst.bgFlip ? bgA : bgB;
        incoming.style.background = world.heroBg;
        incoming.style.opacity = '1';
        outgoing.style.opacity = '0';
      }

      ghost.textContent = detectGhostWord(it, world);
      ghost.style.transform = `translate3d(${dir * -28}px, 0, 0)`;
      setTimeout(() => { ghost.style.transform = 'translate3d(0,0,0)'; }, 60);

      tagEl.textContent = `${String(nextIdx + 1).padStart(2, '0')} / ${String(curList.length).padStart(2, '0')}  ·  ${world.tagline}`;
      titleEl.textContent = it.name || '';
      descEl.textContent = it.description || it.desc || (systemType === 'gift' ? 'จัดทำประณีตพร้อมการ์ดอวยพรและส่งถึงมือผู้รับ' : 'คัดสรรวัตถุดิบสดใหม่ ปรุงจานต่อจานพร้อมเสิร์ฟทันที');
      const chips = [
        it.category || (systemType === 'dimsum' ? 'ติ่มซำนึ่งสด' : 'เมนูซิกเนเจอร์'),
        temp === 'cold' ? '❄️ เย็นสดชื่น' : (temp === 'sparkle' ? '✨ งานจัดทำพิเศษ' : '🔥 เสิร์ฟร้อนสดใหม่'),
        it.isRecommended ? '⭐ ขายดีแนะนำ' : '✓ สั่งได้ทันที'
      ];
      notesEl.innerHTML = chips.map(c => `<span class="sfx-note-chip">${escHtml(c)}</span>`).join('');
      const pVal = Number(it.price || 0);
      priceEl.textContent = pVal > 0 ? `฿${pVal.toLocaleString()}` : '';
      chipEl.textContent = temp === 'cold' ? '❄️ เย็นฉ่ำสดชื่น' : (temp === 'sparkle' ? '✨ จัดทำพิเศษ' : '🔥 ปรุงสดร้อนๆ');
      dockEl.querySelectorAll('.sfx-thumb').forEach((b, i) => b.classList.toggle('active', i === nextIdx));

      // Update right-edge peeking next dish
      const nextDish = curList[(nextIdx + 1) % curList.length];
      if (nextDish && curList.length > 1) {
        peekImg.src = nextDish.image;
        peekBtn.style.display = '';
      } else {
        peekBtn.style.display = 'none';
      }

      renderFloatingIngredients(world, Boolean(dir));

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
      const curList = inst.sorted || sorted;
      if (inst.switching || curList.length < 2) return;
      inst.idx = (inst.idx + dir + curList.length) % curList.length;
      showSlide(inst.idx, dir);
    }

    mountEl.querySelectorAll('[data-sfx-dir]').forEach(btn => {
      btn.addEventListener('click', () => stepSlide(Number(btn.dataset.sfxDir)));
    });
    peekBtn.addEventListener('click', () => stepSlide(1));
    dockEl.querySelectorAll('.sfx-thumb').forEach(btn => {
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
        inst.autoTimer = setInterval(() => { if (inst.visible) stepSlide(1); }, 3600);
      }
    });

    // Swipe + Full-Hero 3D Mouse Parallax (Tilts Dish + Shifts Floating Ingredients!)
    let dragX = 0;
    stageEl.addEventListener('pointerdown', e => { dragX = e.clientX; });
    stageEl.addEventListener('pointerup', e => {
      const dx = e.clientX - dragX;
      if (Math.abs(dx) > 38) stepSlide(dx < 0 ? 1 : -1);
    });
    heroEl.addEventListener('pointermove', e => {
      if (e.pointerType === 'touch') return;
      const r = heroEl.getBoundingClientRect();
      const nx = ((e.clientX - r.left) / r.width) * 2 - 1;
      const ny = ((e.clientY - r.top) / r.height) * 2 - 1;
      tiltWrap.style.transform = `rotateY(${(nx * 11).toFixed(1)}deg) rotateX(${(-ny * 11).toFixed(1)}deg)`;
      glareEl.style.setProperty('--gx', `${((nx + 1) * 50).toFixed(0)}%`);
      glareEl.style.setProperty('--gy', `${((ny + 1) * 50).toFixed(0)}%`);
      floatLayer.querySelectorAll('.sfx-ing-slot').forEach(slot => {
        const d = Number(slot.dataset.depth || 1);
        slot.style.transitionDelay = '0ms';
        slot.style.transform = `translate3d(${(-nx * 18 * d).toFixed(1)}px, ${(-ny * 14 * d).toFixed(1)}px, 0)`;
      });
    });
    heroEl.addEventListener('pointerleave', () => {
      tiltWrap.style.transform = 'rotateY(0deg) rotateX(0deg)';
      floatLayer.querySelectorAll('.sfx-ing-slot').forEach(slot => {
        slot.style.transform = 'translate3d(0,0,0)';
      });
    });

    // Localized 380x380 Volumetric Steam / Chilled Mist / Bokeh Canvas (auto-pauses offscreen!)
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
          const curList = inst.sorted || sorted;
          const it = curList[inst.idx] || curList[0];
          const temp = detectTemp(it, systemType);
          const wk = detectWorldKey(it, inst.idx, systemType);
          const world = WORLDS[wk] || WORLDS.caramel;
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
                g.addColorStop(0, `rgba(224, 247, 255, ${(a * 0.95).toFixed(3)})`);
                g.addColorStop(0.55, `rgba(186, 230, 253, ${(a * 0.36).toFixed(3)})`);
                g.addColorStop(1, 'rgba(186, 230, 253, 0)');
              } else {
                g.addColorStop(0, `rgba(255, 252, 245, ${(a * 1.05).toFixed(3)})`);
                g.addColorStop(0.5, `rgba(255, 244, 224, ${(a * 0.4).toFixed(3)})`);
                g.addColorStop(1, 'rgba(255, 244, 224, 0)');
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
              ctx.fillStyle = `rgba(${world.ember}, ${a.toFixed(3)})`;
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
              eg.addColorStop(0.45, `rgba(${world.ember}, ${(a * 0.72).toFixed(3)})`);
              eg.addColorStop(1, `rgba(${world.ember}, 0)`);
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

  // ================= 4. Color-Blocked Flavor Cards + GPU Steam/Frost/3D Tilt =================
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
    const useFlavorBlocks = mode === 'full' && options.colorBlocks !== false;
    const supportsHover = global.matchMedia && global.matchMedia('(hover: hover) and (pointer: fine)').matches;
    const uniformWorldKey = options.uniformWorldKey || (systemType === 'dimsum' ? 'imperial' : (systemType === 'gift' ? 'mocha' : 'caramel'));
    const uniformCardBg = options.uniformCardBg || (WORLDS[uniformWorldKey] || WORLDS.caramel).cardBg;

    const cards = container.querySelectorAll('[data-sfx-card]');
    cards.forEach((card, i) => {
      if (card.dataset.sfxSoldout === '1') return;
      const itemIdx = card.dataset.sfxIdx !== undefined ? Number(card.dataset.sfxIdx) : i;
      const item = Array.isArray(items) ? (items[itemIdx] || items[i]) : null;
      if (!item) return;

      const temp = detectTemp(item, systemType);

      // Apply unified cohesive card color across all cards in the grid
      if (useFlavorBlocks) {
        card.classList.add('sfx-flavor-card');
        card.style.setProperty('--sfx-card-bg', uniformCardBg);
      }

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

      if (supportsHover && card.dataset.sfxTiltBound !== '1') {
        card.dataset.sfxTiltBound = '1';
        card.classList.add('sfx-card-enhanced');
        card.addEventListener('pointermove', e => {
          const r = card.getBoundingClientRect();
          if (!r.width || !r.height) return;
          const nx = ((e.clientX - r.left) / r.width) * 2 - 1;
          const ny = ((e.clientY - r.top) / r.height) * 2 - 1;
          card.style.transform = `perspective(900px) rotateY(${(nx * 5.5).toFixed(1)}deg) rotateX(${(-ny * 5.5).toFixed(1)}deg) translateY(-4px)`;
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

  // ================= 5. Real Photo-Orb Magnetic Fly-to-Cart =================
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
    orb.style.cssText = `position:fixed;left:${startX}px;top:${startY}px;width:48px;height:48px;border-radius:50%;overflow:hidden;border:2px solid #ffffff;background:#171411;box-shadow:0 0 22px rgba(255,255,255,0.65);display:flex;align-items:center;justify-content:center;font-size:20px;z-index:99988;pointer-events:none;will-change:transform,opacity;`;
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

  // ================= 6. Non-Blocking Golden Cloche & Spark Celebration =================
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
    detectWorldKey,
    mountHero,
    decorateCards,
    flyToCart,
    celebrate
  };
})(window);
