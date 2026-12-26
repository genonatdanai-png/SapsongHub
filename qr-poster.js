/* ============================================================================
 * SAPSONG HUB — Universal 1-Click Storefront QR Poster Generator (qr-poster.js)
 * Auto-mounted on all 12 business back-office admin pages via pwa-register.js
 * Features:
 *  - 1-click button in Sidebar Tools (#ss-nav-tools) & Settings tab
 *  - Auto-generates short storefront URL (https://sapsonghub.web.app/<shopId>)
 *  - 3 clean poster themes: Aura Minimal, Dark Gold, Warm Cafe
 *  - High-res 1080x1520 PNG download + clean A4/A5 print sheet
 * ============================================================================ */
(function (global) {
  'use strict';

  if (global.SapsongQRPoster) return;

  const ADMIN_MAP = {
    'admin.html':           { front: 'index.html',     label: 'ร้านอาหาร & คาเฟ่',      icon: '🍜' },
    'dimsum-admin.html':    { front: 'dimsum.html',    label: 'ร้านติ่มซำ',              icon: '🥟' },
    'egg-admin.html':       { front: 'egg.html',       label: 'ฟาร์มไข่ & ค้าส่งไข่',   icon: '🥚' },
    'franchise-admin.html': { front: 'franchise.html', label: 'คลังกลางแฟรนไชส์ B2B',   icon: '🏢' },
    'retail-admin.html':    { front: 'retail.html',    label: 'ร้านค้าปลีกออนไลน์',     icon: '🏪' },
    'pharmacy-admin.html':  { front: 'pharmacy.html',  label: 'ร้านขายยาออนไลน์',       icon: '💊' },
    'court-admin.html':     { front: 'court.html',     label: 'จองสนามกีฬาออนไลน์',     icon: '🏸' },
    'tailor-admin.html':    { front: 'tailor.html',    label: 'ร้านตัดชุด & เช่าชุด',    icon: '👗' },
    'lotto-admin.html':     { front: 'lotto.html',     label: 'แผงลอตเตอรี่ออนไลน์',    icon: '🎟️' },
    'course-admin.html':    { front: 'course.html',    label: 'คอร์สเรียนออนไลน์',      icon: '🎓' },
    'dorm-admin.html':      { front: 'dorm.html',      label: 'หอพัก & อพาร์ตเมนต์',    icon: '🏠' },
    'stock-admin.html':     { front: 'stock-admin.html', label: 'คลังสินค้า & สต็อก',   icon: '📦' },
    'salon-admin.html':     { front: 'salon.html',     label: 'เสริมสวย ทำเล็บ & คลินิก', icon: '💈' },
    'laundry-admin.html':   { front: 'laundry.html',   label: 'ซักอบรีด & รับ-ส่งผ้า',  icon: '🧺' },
    'carcare-admin.html':   { front: 'carcare.html',   label: 'คาร์แคร์ & อู่ซ่อมรถ',   icon: '🚗' },
    'pet-admin.html':       { front: 'pet.html',       label: 'อาบน้ำ-ตัดขน & โรงแรมสัตว์', icon: '🐾' },
    'resort-admin.html':    { front: 'resort.html',    label: 'รีสอร์ต & พูลวิลล่า',     icon: '🏡' },
    'repair-admin.html':    { front: 'repair.html',    label: 'ศูนย์ซ่อมมือถือ คอมฯ แอร์', icon: '🔧' },
    'gift-admin.html':      { front: 'gift.html',      label: 'ร้านดอกไม้ เค้ก & ของขวัญ', icon: '💐' },
    'fitness-admin.html':   { front: 'fitness.html',   label: 'ฟิตเนส โยคะ & ค่ายมวย',   icon: '🏋️' }
  };

  const file = (location.pathname.split('/').pop() || '').toLowerCase();
  const meta = ADMIN_MAP[file];
  if (!meta) return;

  const THEMES = {
    aura: {
      name: 'Aura ขาวครีม',
      bg: '#FBFBF9',
      card: '#FFFFFF',
      border: '#E5E7EB',
      ink: '#111111',
      muted: '#6B7280',
      accent: '#B45309',
      accentBg: '#FEF3C7',
      pillBg: '#111111',
      pillText: '#FFFFFF'
    },
    dark: {
      name: 'ดำทองพรีเมียม',
      bg: '#0F172A',
      card: '#1E293B',
      border: '#334155',
      ink: '#F8FAFC',
      muted: '#94A3B8',
      accent: '#FBBF24',
      accentBg: '#422006',
      pillBg: '#FBBF24',
      pillText: '#0F172A'
    },
    cafe: {
      name: 'ครีมอบอุ่น',
      bg: '#FFF7ED',
      card: '#FFFFFF',
      border: '#FED7AA',
      ink: '#431407',
      muted: '#9A3412',
      accent: '#EA580C',
      accentBg: '#FFEDD5',
      pillBg: '#EA580C',
      pillText: '#FFFFFF'
    }
  };

  const st = {
    theme: 'aura',
    useShortUrl: true,
    headline: 'สแกนสั่งออนไลน์ได้เลย!',
    subline: 'ไม่ต้องโหลดแอป • สั่งง่าย รอรับได้ทันที',
    note: '',
    qrLoaded: false
  };

  function getShopId() {
    const params = new URLSearchParams(location.search);
    return (params.get('shop') || params.get('id') || (file === 'admin.html' ? 'pangnawat' : 'demo')).trim().toLowerCase();
  }

  function getShopName() {
    const el = document.getElementById('nav-title') || document.getElementById('hdr-shop-name');
    const txt = el ? String(el.textContent || '').trim() : '';
    if (txt && txt !== 'กำลังโหลด...' && txt !== 'กำลังเชื่อมต่อ...') return txt.slice(0, 40);
    return getShopId().toUpperCase();
  }

  function getTargetUrl() {
    const sid = getShopId();
    if (st.useShortUrl && file !== 'stock-admin.html') {
      return `https://sapsonghub.web.app/${encodeURIComponent(sid)}`;
    }
    const base = location.href.split('?')[0].replace(/[^/]+$/, '');
    return `${base}${meta.front}?shop=${encodeURIComponent(sid)}`;
  }

  function ensureQRCodeLib() {
    return new Promise((resolve, reject) => {
      if (typeof global.QRCode === 'function') return resolve();
      const s = document.createElement('script');
      s.src = 'https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js';
      s.onload = () => resolve();
      s.onerror = () => reject(new Error('ไม่สามารถโหลดไลบรารีสร้าง QR Code ได้'));
      document.head.appendChild(s);
    });
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  async function renderPosterCanvas() {
    const cv = document.getElementById('ss-qrp-canvas');
    if (!cv) return;
    await ensureQRCodeLib();

    const W = 1080, H = 1520;
    cv.width = W;
    cv.height = H;
    const ctx = cv.getContext('2d');
    const th = THEMES[st.theme] || THEMES.aura;
    const shopName = getShopName();
    const targetUrl = getTargetUrl();

    // 1. Background
    ctx.fillStyle = th.bg;
    ctx.fillRect(0, 0, W, H);

    // Subtle top accent bar
    ctx.fillStyle = th.accent;
    ctx.fillRect(0, 0, W, 18);

    // 2. Main Poster Card
    roundRectPath(ctx, 64, 72, W - 128, H - 144, 52);
    ctx.fillStyle = th.card;
    ctx.fill();
    ctx.strokeStyle = th.border;
    ctx.lineWidth = 3;
    ctx.stroke();

    // 3. Business Badge Pill
    const badgeTxt = `${meta.icon} ${meta.label}`;
    ctx.font = '700 28px Prompt, sans-serif';
    const bw = Math.min(540, ctx.measureText(badgeTxt).width + 64);
    roundRectPath(ctx, (W - bw) / 2, 130, bw, 58, 29);
    ctx.fillStyle = th.accentBg;
    ctx.fill();
    ctx.fillStyle = th.accent;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeTxt, W / 2, 159);

    // 4. Shop Name
    ctx.fillStyle = th.ink;
    ctx.font = '800 58px Prompt, sans-serif';
    ctx.fillText(shopName, W / 2, 256, W - 200);

    // 5. Headline & Subline
    ctx.fillStyle = th.accent;
    ctx.font = '800 44px Prompt, sans-serif';
    ctx.fillText(st.headline || 'สแกนสั่งออนไลน์ได้เลย!', W / 2, 340, W - 180);

    ctx.fillStyle = th.muted;
    ctx.font = '500 28px Prompt, sans-serif';
    ctx.fillText(st.subline || 'ไม่ต้องโหลดแอป • สั่งง่าย รอรับได้ทันที', W / 2, 396, W - 180);

    // 6. Generate Local QR Canvas (zero CORS taint!)
    const tmp = document.createElement('div');
    tmp.style.cssText = 'position:fixed;left:-9999px;top:-9999px;';
    document.body.appendChild(tmp);
    new global.QRCode(tmp, {
      text: targetUrl,
      width: 560,
      height: 560,
      colorDark: '#111111',
      colorLight: '#ffffff',
      correctLevel: global.QRCode.CorrectLevel ? global.QRCode.CorrectLevel.H : 2
    });

    const qrCanvas = tmp.querySelector('canvas');
    const qrBoxSize = 620;
    const qrX = (W - qrBoxSize) / 2;
    const qrY = 460;

    // White QR frame
    roundRectPath(ctx, qrX, qrY, qrBoxSize, qrBoxSize, 40);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = th.border;
    ctx.lineWidth = 4;
    ctx.stroke();

    if (qrCanvas) {
      ctx.drawImage(qrCanvas, qrX + 30, qrY + 30, 560, 560);
    }
    tmp.remove();

    // 7. Short URL Pill
    const displayUrl = targetUrl.replace(/^https?:\/\//, '');
    ctx.font = '700 30px "Plus Jakarta Sans", Prompt, sans-serif';
    const uw = Math.min(W - 200, Math.max(480, ctx.measureText(displayUrl).width + 80));
    roundRectPath(ctx, (W - uw) / 2, 1126, uw, 68, 34);
    ctx.fillStyle = th.pillBg;
    ctx.fill();
    ctx.fillStyle = th.pillText;
    ctx.fillText(displayUrl, W / 2, 1160, uw - 40);

    // Optional Table / Branch Note
    if (st.note.trim()) {
      ctx.fillStyle = th.accent;
      ctx.font = '800 34px Prompt, sans-serif';
      ctx.fillText(st.note.trim(), W / 2, 1236, W - 200);
    }

    // 8. 3 Simple Steps Footer
    const stepY = st.note.trim() ? 1316 : 1296;
    const steps = ['1. เปิดกล้องสแกน QR', '2. เลือกเมนู / สินค้า', '3. กดสั่งได้เลย'];
    ctx.font = '600 25px Prompt, sans-serif';
    ctx.fillStyle = th.ink;
    steps.forEach((txt, i) => {
      const cx = 220 + i * 320;
      ctx.fillText(txt, cx, stepY);
    });

    // Powered by footer
    ctx.fillStyle = th.muted;
    ctx.font = '500 22px "Plus Jakarta Sans", Prompt, sans-serif';
    ctx.fillText('Powered by SAPSONG HUB', W / 2, 1405);

    const urlPreview = document.getElementById('ss-qrp-url-txt');
    if (urlPreview) urlPreview.textContent = targetUrl;
  }

  function downloadPNG() {
    const cv = document.getElementById('ss-qrp-canvas');
    if (!cv) return;
    const a = document.createElement('a');
    a.download = `QR-Poster-${getShopId()}.png`;
    a.href = cv.toDataURL('image/png');
    a.click();
  }

  function printPoster() {
    const cv = document.getElementById('ss-qrp-canvas');
    if (!cv) return;
    const dataUrl = cv.toDataURL('image/png');
    const old = document.getElementById('ss-qrp-print-sheet');
    if (old) old.remove();
    const sheet = document.createElement('div');
    sheet.id = 'ss-qrp-print-sheet';
    sheet.style.cssText = 'position:fixed;inset:0;z-index:999999;background:#fff;display:flex;align-items:center;justify-content:center;padding:12mm;';
    const img = document.createElement('img');
    img.src = dataUrl;
    img.style.cssText = 'max-width:100%;max-height:92vh;object-fit:contain;border-radius:16px;';
    sheet.appendChild(img);
    document.body.appendChild(sheet);

    const ps = document.createElement('style');
    ps.id = 'ss-qrp-print-style';
    ps.textContent = '@media print { body > *:not(#ss-qrp-print-sheet) { display:none !important; } #ss-qrp-print-sheet { position:static !important; padding:0 !important; } }';
    document.head.appendChild(ps);

    setTimeout(() => {
      window.print();
      setTimeout(() => { sheet.remove(); ps.remove(); }, 400);
    }, 150);
  }

  function openModal() {
    const old = document.getElementById('ss-qrp-modal');
    if (old) old.remove();

    const modal = document.createElement('div');
    modal.id = 'ss-qrp-modal';
    modal.className = 'no-print';
    modal.style.cssText = 'position:fixed;inset:0;z-index:99995;background:rgba(15,23,42,0.72);backdrop-filter:blur(5px);display:flex;align-items:center;justify-content:center;padding:14px;font-family:Prompt,system-ui,sans-serif;';
    modal.innerHTML = `
      <div style="background:#fff;color:#111;border-radius:26px;max-width:780px;width:100%;max-height:92vh;overflow-y:auto;padding:20px;box-shadow:0 24px 60px rgba(0,0,0,0.35);display:grid;grid-template-columns:repeat(auto-fit,minmax(270px,1fr));gap:18px;align-items:start;">
        <!-- Preview Canvas -->
        <div style="text-align:center;">
          <canvas id="ss-qrp-canvas" style="width:100%;max-width:320px;height:auto;border-radius:18px;border:1px solid #e5e7eb;box-shadow:0 10px 28px rgba(0,0,0,0.08);display:block;margin:0 auto;"></canvas>
          <div id="ss-qrp-url-txt" style="font-size:11px;color:#6b7280;margin-top:8px;word-break:break-all;font-family:monospace;"></div>
        </div>
        <!-- Controls -->
        <div style="display:flex;flex-direction:column;gap:11px;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <div style="font-weight:800;font-size:16px;">🖼️ สร้างโปสเตอร์ QR หน้าร้าน</div>
            <button id="ss-qrp-close" type="button" style="width:32px;height:32px;border-radius:99px;border:none;background:#f1f5f9;font-weight:800;cursor:pointer;">✕</button>
          </div>
          <div style="font-size:12px;font-weight:700;color:#374151;">เลือกธีมโปสเตอร์</div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;" id="ss-qrp-themes">
            <button type="button" data-th="aura" style="padding:7px 12px;border-radius:99px;border:1.5px solid #111;background:#111;color:#fff;font-size:12px;font-weight:700;cursor:pointer;font-family:inherit;">🤍 Aura ขาวครีม</button>
            <button type="button" data-th="dark" style="padding:7px 12px;border-radius:99px;border:1.5px solid #cbd5e1;background:#fff;color:#111;font-size:12px;font-weight:700;cursor:pointer;font-family:inherit;">🖤 ดำทองพรีเมียม</button>
            <button type="button" data-th="cafe" style="padding:7px 12px;border-radius:99px;border:1.5px solid #cbd5e1;background:#fff;color:#111;font-size:12px;font-weight:700;cursor:pointer;font-family:inherit;">🧡 ครีมอบอุ่น</button>
          </div>
          <div>
            <label style="display:block;font-size:11.5px;font-weight:700;color:#374151;margin-bottom:4px;">หัวข้อเชิญชวน</label>
            <input id="ss-qrp-head" type="text" value="สแกนสั่งออนไลน์ได้เลย!" style="width:100%;padding:8px 11px;border-radius:12px;border:1px solid #cbd5e1;font-size:13px;font-family:inherit;box-sizing:border-box;">
          </div>
          <div>
            <label style="display:block;font-size:11.5px;font-weight:700;color:#374151;margin-bottom:4px;">ข้อความรอง</label>
            <input id="ss-qrp-sub" type="text" value="ไม่ต้องโหลดแอป • สั่งง่าย รอรับได้ทันที" style="width:100%;padding:8px 11px;border-radius:12px;border:1px solid #cbd5e1;font-size:13px;font-family:inherit;box-sizing:border-box;">
          </div>
          <div>
            <label style="display:block;font-size:11.5px;font-weight:700;color:#374151;margin-bottom:4px;">หมายเหตุเสริม (เช่น โต๊ะ 1 / ส่งฟรี / เบอร์โทรร้าน)</label>
            <input id="ss-qrp-note" type="text" placeholder="ไม่ใส่ก็ได้ครับ" style="width:100%;padding:8px 11px;border-radius:12px;border:1px solid #cbd5e1;font-size:13px;font-family:inherit;box-sizing:border-box;">
          </div>
          <label style="display:flex;align-items:center;gap:6px;font-size:12px;font-weight:600;color:#374151;cursor:pointer;">
            <input id="ss-qrp-short" type="checkbox" checked> ใช้ลิงก์สั้นจำง่าย (sapsonghub.web.app/${getShopId()})
          </label>
          <div style="display:flex;gap:8px;padding-top:6px;">
            <button id="ss-qrp-dl" type="button" style="flex:1;padding:11px;border:none;border-radius:14px;background:#111111;color:#fff;font-weight:800;font-size:13px;cursor:pointer;font-family:inherit;">📥 บันทึกรูป PNG</button>
            <button id="ss-qrp-print" type="button" style="flex:1;padding:11px;border:1.5px solid #111111;border-radius:14px;background:#fff;color:#111111;font-weight:800;font-size:13px;cursor:pointer;font-family:inherit;">🖨️ ปริ้นโปสเตอร์</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    modal.addEventListener('click', (e) => { if (e.target === modal) modal.remove(); });
    document.getElementById('ss-qrp-close').onclick = () => modal.remove();
    document.getElementById('ss-qrp-dl').onclick = downloadPNG;
    document.getElementById('ss-qrp-print').onclick = printPoster;

    const headInp = document.getElementById('ss-qrp-head');
    const subInp = document.getElementById('ss-qrp-sub');
    const noteInp = document.getElementById('ss-qrp-note');
    const shortChk = document.getElementById('ss-qrp-short');
    const rerender = () => {
      st.headline = headInp.value;
      st.subline = subInp.value;
      st.note = noteInp.value;
      st.useShortUrl = shortChk.checked;
      renderPosterCanvas().catch(e => alert(e.message));
    };
    headInp.oninput = rerender;
    subInp.oninput = rerender;
    noteInp.oninput = rerender;
    shortChk.onchange = rerender;

    modal.querySelectorAll('#ss-qrp-themes button').forEach(btn => {
      btn.onclick = () => {
        st.theme = btn.dataset.th;
        modal.querySelectorAll('#ss-qrp-themes button').forEach(b => {
          const active = b.dataset.th === st.theme;
          b.style.background = active ? '#111' : '#fff';
          b.style.color = active ? '#fff' : '#111';
          b.style.borderColor = active ? '#111' : '#cbd5e1';
        });
        rerender();
      };
    });

    renderPosterCanvas().catch(e => alert(e.message));
  }

  function mountButtons() {
    // 1. Mount inside Sidebar Tools (#ss-nav-tools)
    const tools = document.getElementById('ss-nav-tools');
    if (tools && !document.getElementById('sapsong-btn-qr-poster')) {
      const btn = document.createElement('button');
      btn.id = 'sapsong-btn-qr-poster';
      btn.type = 'button';
      btn.textContent = '🖼️ โปสเตอร์ QR หน้าร้าน';
      btn.addEventListener('click', openModal);
      tools.appendChild(btn);
    }

    // 2. Also mount compact card inside Settings tab (#view-settings / section#tab-settings)
    const settingsBox = document.getElementById('view-settings') || document.querySelector('section#tab-settings, div#tab-settings');
    if (settingsBox && !document.getElementById('sapsong-qr-poster-card')) {
      const card = document.createElement('div');
      card.id = 'sapsong-qr-poster-card';
      card.style.cssText = 'width:100%;max-width:42rem;margin:0 0 14px 0;padding:14px 16px;border-radius:18px;background:linear-gradient(135deg,#fafaf9,#f5f5f4);border:1.5px solid #d6d3d1;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;box-sizing:border-box;font-family:Prompt,system-ui,sans-serif;';
      card.innerHTML = `
        <div style="min-width:0;flex:1;">
          <div style="font-weight:800;font-size:13px;color:#111111;">🖼️ โปสเตอร์ QR หน้าร้าน 1 คลิก</div>
          <div style="font-size:11px;color:#57534e;margin-top:2px;">สร้างภาพโปสเตอร์ QR Code ลิงก์สั้นพร้อมชื่อร้าน เซฟเป็น PNG หรือปริ้นแปะหน้าร้าน/โต๊ะได้ทันที</div>
        </div>
        <button id="sapsong-qr-poster-open" type="button" style="background:#111111;color:#fff;border:none;border-radius:12px;padding:9px 14px;font-size:12px;font-weight:800;cursor:pointer;font-family:inherit;white-space:nowrap;">🖼️ สร้างโปสเตอร์ QR</button>
      `;
      const pushCard = document.getElementById('sapsong-push-settings-card');
      if (pushCard && pushCard.parentNode === settingsBox) {
        pushCard.insertAdjacentElement('afterend', card);
      } else {
        settingsBox.prepend(card);
      }
      document.getElementById('sapsong-qr-poster-open').addEventListener('click', openModal);
    }
  }

  window.addEventListener('load', () => {
    setTimeout(mountButtons, 900);
    setTimeout(mountButtons, 2100);
  });

  global.SapsongQRPoster = { openModal, renderPosterCanvas, downloadPNG, printPoster };
})(window);
