/* SAPSONG HUB — Universal Aura Bistro Storefront Theme Engine (v76)
 * Applies the Aura Bistro Luxury Minimalist UI (#FBFBF9 warm canvas, #111111 ink,
 * #B45309 accent, hairline borders, Plus Jakarta Sans + Prompt, tabular-nums,
 * glass sticky bars, right slide-over drawers on iPad/Windows/Mac, Ctrl+K & Esc)
 * across ALL customer storefront pages without removing any DOM IDs or functions.
 */
(function () {
  'use strict';

  if (window.__sapsongAuraStorefrontLoaded) return;
  window.__sapsongAuraStorefrontLoaded = true;

  const page = (location.pathname.split('/').pop() || '').toLowerCase();
  const STICKY_HEADER_PAGES = new Set(['dimsum.html', 'retail.html', 'pharmacy.html', 'lotto.html']);
  const HERO_HEADER_PAGES = new Set(['egg.html', 'course.html', 'court.html', 'dorm.html', 'tailor.html']);

  if (!STICKY_HEADER_PAGES.has(page) && !HERO_HEADER_PAGES.has(page)) return;

  // Load Plus Jakarta Sans font for crisp Latin & tabular numerals
  if (!document.querySelector('link[href*="Plus+Jakarta+Sans"]')) {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = 'https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap';
    document.head.appendChild(link);
  }

  // Update theme-color meta to Aura warm alabaster
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) metaTheme.setAttribute('content', '#FBFBF9');

  const isStickyHdr = STICKY_HEADER_PAGES.has(page);

  const css = `
    :root {
      --aura-warm: #FBFBF9;
      --aura-surface: #FFFFFF;
      --aura-ink: #111111;
      --aura-muted: #6B7280;
      --aura-accent: #B45309;
      --aura-hairline: rgba(0, 0, 0, 0.08);
    }

    body.aura-storefront {
      background: #FBFBF9 !important;
      color: #111111 !important;
      font-family: 'Prompt', 'Plus Jakarta Sans', sans-serif !important;
      -webkit-font-smoothing: antialiased;
      -moz-osx-font-smoothing: grayscale;
    }

    body.aura-storefront ::selection {
      background: #111111;
      color: #ffffff;
    }

    /* Tabular numerals for prices, totals, badges, and timers */
    body.aura-storefront [id*="total"],
    body.aura-storefront [id*="price"],
    body.aura-storefront [id*="qty"],
    body.aura-storefront [id*="badge"],
    body.aura-storefront [id*="count"],
    body.aura-storefront .font-mono {
      font-family: 'Plus Jakarta Sans', 'Prompt', sans-serif;
      font-variant-numeric: tabular-nums;
      font-feature-settings: "tnum";
    }

    /* Hairline refinement on white surface cards */
    body.aura-storefront main .bg-white,
    body.aura-storefront .bg-white.rounded-2xl,
    body.aura-storefront .bg-white.rounded-3xl {
      border: 1px solid rgba(0, 0, 0, 0.08) !important;
      box-shadow: none !important;
      transition: border-color 0.18s ease, transform 0.18s ease;
    }
    body.aura-storefront main .bg-white:hover {
      border-color: rgba(0, 0, 0, 0.16);
    }

    /* Clean inputs & search bars */
    body.aura-storefront input[type="text"],
    body.aura-storefront input[type="search"],
    body.aura-storefront input[type="tel"],
    body.aura-storefront input[type="number"],
    body.aura-storefront select,
    body.aura-storefront textarea {
      background-color: #FFFFFF;
      border-color: rgba(0, 0, 0, 0.10) !important;
      color: #111111;
    }
    body.aura-storefront input:focus,
    body.aura-storefront select:focus,
    body.aura-storefront textarea:focus {
      border-color: #111111 !important;
      box-shadow: 0 0 0 3px rgba(17, 17, 17, 0.06) !important;
    }

    /* Sticky Glassmorphism Top Bar (dimsum, retail, pharmacy, lotto) */
    ${isStickyHdr ? `
    body.aura-storefront > header:first-of-type {
      background: rgba(251, 251, 249, 0.88) !important;
      background-image: none !important;
      backdrop-filter: blur(18px);
      -webkit-backdrop-filter: blur(18px);
      color: #111111 !important;
      border-bottom: 1px solid rgba(0, 0, 0, 0.08) !important;
      box-shadow: none !important;
    }
    body.aura-storefront > header:first-of-type h1,
    body.aura-storefront > header:first-of-type h2,
    body.aura-storefront > header:first-of-type .text-white {
      color: #111111 !important;
    }
    body.aura-storefront > header:first-of-type p,
    body.aura-storefront > header:first-of-type .text-teal-100,
    body.aura-storefront > header:first-of-type .text-sky-100,
    body.aura-storefront > header:first-of-type .text-amber-100,
    body.aura-storefront > header:first-of-type .text-amber-200,
    body.aura-storefront > header:first-of-type .text-red-100,
    body.aura-storefront > header:first-of-type .text-slate-300 {
      color: #6B7280 !important;
    }
    body.aura-storefront > header:first-of-type button,
    body.aura-storefront > header:first-of-type a {
      background-color: #FFFFFF !important;
      color: #111111 !important;
      border: 1px solid rgba(0, 0, 0, 0.10) !important;
      box-shadow: none !important;
    }
    body.aura-storefront > header:first-of-type button:hover,
    body.aura-storefront > header:first-of-type a:hover {
      background-color: rgba(0, 0, 0, 0.04) !important;
    }
    body.aura-storefront > header:first-of-type button[id*="track"],
    body.aura-storefront > header:first-of-type button[id*="cart"],
    body.aura-storefront > header:first-of-type button.bg-amber-400 {
      background-color: #111111 !important;
      color: #FFFFFF !important;
      border-color: #111111 !important;
    }
    body.aura-storefront > header:first-of-type button[id*="track"] *,
    body.aura-storefront > header:first-of-type button[id*="cart"] * {
      color: #FFFFFF !important;
    }
    ` : `
    /* Editorial Compact White Hero Card (egg, course, court, dorm, tailor) */
    body.aura-storefront > header:first-of-type {
      background: #FFFFFF !important;
      background-image: none !important;
      color: #111111 !important;
      max-width: 72rem;
      margin: 14px auto 0 auto;
      border-radius: 1.75rem;
      border: 1px solid rgba(0, 0, 0, 0.08) !important;
      box-shadow: none !important;
      position: relative;
      overflow: hidden;
    }
    body.aura-storefront > header:first-of-type::before {
      content: '';
      position: absolute;
      top: 0; left: 0; right: 0;
      height: 5px;
      background: linear-gradient(90deg, #111111, #B45309, #059669);
      z-index: 5;
    }
    body.aura-storefront > header:first-of-type > div[class*="bg-gradient"],
    body.aura-storefront > header:first-of-type .blur-3xl,
    body.aura-storefront > header:first-of-type .hero-pattern {
      display: none !important;
    }
    body.aura-storefront > header:first-of-type h1,
    body.aura-storefront > header:first-of-type h2,
    body.aura-storefront > header:first-of-type .text-white {
      color: #111111 !important;
      text-shadow: none !important;
    }
    body.aura-storefront > header:first-of-type p,
    body.aura-storefront > header:first-of-type span[class*="text-white/"],
    body.aura-storefront > header:first-of-type [class*="text-amber-100"],
    body.aura-storefront > header:first-of-type [class*="text-sky-100"],
    body.aura-storefront > header:first-of-type [class*="text-emerald-100"],
    body.aura-storefront > header:first-of-type [class*="text-indigo-100"] {
      color: #6B7280 !important;
    }
    body.aura-storefront > header:first-of-type button,
    body.aura-storefront > header:first-of-type a {
      background-color: #FBFBF9 !important;
      color: #111111 !important;
      border: 1px solid rgba(0, 0, 0, 0.10) !important;
    }
    body.aura-storefront > header:first-of-type button:hover,
    body.aura-storefront > header:first-of-type a:hover {
      background-color: #111111 !important;
      color: #FFFFFF !important;
    }
    body.aura-storefront > main[class*="-mt-"] {
      margin-top: 14px !important;
    }
    `}

    /* Mobile Overlap Guards across all 9 storefronts */
    body.aura-storefront > main {
      position: relative;
      z-index: 10;
      padding-bottom: max(104px, calc(84px + env(safe-area-inset-bottom, 0px))) !important;
    }
    body.aura-storefront > header:first-of-type {
      z-index: 35 !important;
    }
    body.aura-storefront > header:first-of-type > div {
      flex-wrap: wrap;
      row-gap: 6px;
    }
    body.aura-storefront #floating-cart-bar,
    body.aura-storefront #cart-bar,
    body.aura-storefront #floating-book-bar {
      z-index: 42 !important;
      left: 12px !important;
      right: 12px !important;
      transform: none !important;
      margin-left: auto !important;
      margin-right: auto !important;
      max-width: 28rem !important;
      padding-bottom: env(safe-area-inset-bottom, 0px);
    }

    /* Unified Obsidian Floating Cart / Book Pill */
    body.aura-storefront #floating-cart-bar > button,
    body.aura-storefront #cart-bar > button,
    body.aura-storefront #floating-book-bar > button {
      background: #111111 !important;
      background-image: none !important;
      color: #FFFFFF !important;
      border: 1px solid rgba(255, 255, 255, 0.12) !important;
      border-radius: 9999px !important;
      box-shadow: 0 18px 36px rgba(17, 17, 17, 0.25) !important;
    }

    /* Right Slide-over Drawers on iPad / Windows / Mac for Cart, Checkout & Tracking Modals */
    @keyframes auraDrawerRight {
      from { transform: translateX(48px); opacity: 0; }
      to { transform: translateX(0); opacity: 1; }
    }
    @media (min-width: 640px) {
      body.aura-storefront #checkout-modal,
      body.aura-storefront #cart-modal,
      body.aura-storefront #track-modal,
      body.aura-storefront #my-bookings-modal,
      body.aura-storefront #account-modal,
      body.aura-storefront #vault-modal,
      body.aura-storefront #bill-modal,
      body.aura-storefront #order-modal,
      body.aura-storefront #buy-modal {
        justify-content: flex-end !important;
        align-items: stretch !important;
        padding: 0 !important;
        background: rgba(17, 17, 17, 0.45) !important;
      }
      body.aura-storefront #checkout-modal:not(.hidden) > div,
      body.aura-storefront #cart-modal:not(.hidden) > div,
      body.aura-storefront #track-modal:not(.hidden) > div,
      body.aura-storefront #my-bookings-modal:not(.hidden) > div,
      body.aura-storefront #account-modal:not(.hidden) > div,
      body.aura-storefront #vault-modal:not(.hidden) > div,
      body.aura-storefront #bill-modal:not(.hidden) > div,
      body.aura-storefront #order-modal:not(.hidden) > div,
      body.aura-storefront #buy-modal:not(.hidden) > div {
        max-width: 460px !important;
        width: 100% !important;
        height: 100vh !important;
        max-height: 100vh !important;
        border-radius: 1.75rem 0 0 1.75rem !important;
        border-left: 1px solid rgba(0, 0, 0, 0.08) !important;
        animation: auraDrawerRight 0.22s cubic-bezier(0.16, 1, 0.3, 1) both;
      }
    }

    @media (max-width: 639px) {
      body.aura-storefront > header:first-of-type {
        ${!isStickyHdr ? 'margin: 10px 12px 0 12px; border-radius: 1.5rem;' : ''}
      }
    }
  `;

  function applyAura() {
    if (!document.getElementById('sapsong-aura-storefront-css')) {
      const st = document.createElement('style');
      st.id = 'sapsong-aura-storefront-css';
      st.textContent = css;
      document.head.appendChild(st);
    }
    if (document.body) {
      document.body.classList.add('aura-storefront');
    }
  }

  // Desktop/iPad Keyboard Shortcuts: Ctrl+K / Cmd+K (search) & Escape (close modals)
  document.addEventListener('keydown', function (e) {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      const searchEl =
        document.getElementById('menu-search') ||
        document.getElementById('search-input') ||
        document.getElementById('search-course') ||
        document.getElementById('search-catalog');
      if (searchEl) {
        e.preventDefault();
        searchEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setTimeout(() => searchEl.focus(), 140);
      }
    } else if (e.key === 'Escape') {
      const modalIds = [
        'checkout-modal', 'cart-modal', 'track-modal', 'my-bookings-modal',
        'account-modal', 'vault-modal', 'bill-modal', 'order-modal', 'buy-modal',
        'mod-modal', 'pick-modal', 'call-modal', 'img-zoom-modal', 'open-match-modal',
        'ticket-modal', 'repair-modal', 'pay-modal', 'student-auth-modal', 'content-modal', 'auth-modal'
      ];
      modalIds.forEach(id => {
        const el = document.getElementById(id);
        if (el && !el.classList.contains('hidden')) el.classList.add('hidden');
      });
    }
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', applyAura);
  } else {
    applyAura();
  }
})();
