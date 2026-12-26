/* ============================================================================
 * SAPSONG HUB — Google Drive 2-Way Backup & Restore Module (v100)
 * File: superadmin-gdrive-backup.js
 * Mounted inside superadmin.html (Ops Center -> สำรอง & กู้คืน HUB)
 *
 * Features:
 *  - Uses Google Identity Services (GIS) OAuth Token Client (drive.file scope)
 *    so SuperAdmin Firebase Auth (admingeno@ss.com) stays signed in!
 *  - 2 Backup Modes:
 *      1) Fast (.json.gz): strips large Base64 images (>2 KB), keeps 30 latest
 *      2) Full (.json.gz): includes all product/slip images, keeps 8 latest
 *  - Auto-prunes old backups in Google Drive folder `SAPSONG_HUB_Backups`
 *  - 1-Click Restore from any Drive backup directly back to Firebase RTDB
 *    (writes per-node cleanly, never root ref().update())
 *  - Ready-to-copy 24/7 Google Apps Script for unattended daily/weekly backups
 * ============================================================================ */
(function (global) {
  'use strict';

  if (global.SapsongGDriveBackup) return;

  const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
  const FOLDER_NAME = 'SAPSONG_HUB_Backups';
  const MAX_FAST_FILES = 30;
  const MAX_FULL_FILES = 8;
  const AUTO_KEY = 'sapsong_gdrive_auto_24h';
  const LAST_AUTO_KEY = 'sapsong_gdrive_last_auto_ts';

  const BACKUP_NODES = [
    'sapsong_hub_shops',
    'sapsong_hub_config',
    'sapsong_hub_agents',
    'sapsong_hub_ledger',
    'sapsong_hub_renewals',
    'sapsong_hub_tickets',
    'sapsong_hub_banned_ips',
    'shops_data',
    'courses_data',
    'dorms_data',
    'stocks_data',
    'courts_data',
    'tailors_data',
    'lottos_data',
    'dimsums_data',
    'retails_data',
    'pharmacys_data',
    'eggs_data',
    'franchises_data',
    'salons_data',
    'laundrys_data',
    'carcares_data',
    'pets_data',
    'resorts_data',
    'repairs_data',
    'gifts_data',
    'fitness_data'
  ];

  const st = {
    mountId: 'sapsong-gdrive-backup-mount',
    clientId: '',
    accessToken: '',
    tokenExpiry: 0,
    folderId: '',
    files: [],
    busy: false,
    statusText: '',
    gisLoaded: false,
    tokenClient: null,
    autoDaily: true,
    lastBackupAt: 0
  };

  try { st.autoDaily = localStorage.getItem(AUTO_KEY) !== '0'; } catch (_) {}

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }

  function getDb() { return firebase.database(); }

  function toast(msg) {
    if (typeof global.showToast === 'function') global.showToast(msg);
    else alert(msg);
  }

  function logAudit(action, detail) {
    if (global.SapsongHubPro && typeof global.SapsongHubPro.logAudit === 'function') {
      global.SapsongHubPro.logAudit(action, 'GoogleDrive', detail);
    }
  }

  function fmtBytes(bytes) {
    const b = Number(bytes || 0);
    if (b < 1024) return `${b} B`;
    if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
    return `${(b / (1024 * 1024)).toFixed(2)} MB`;
  }

  function fmtStamp() {
    const d = new Date();
    const p = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}`;
  }

  function stripLargeImages(obj) {
    if (typeof obj === 'string') {
      if (obj.startsWith('data:image/') && obj.length > 2048) return '__STRIPPED_IMAGE__';
      return obj;
    }
    if (Array.isArray(obj)) return obj.map(stripLargeImages);
    if (obj && typeof obj === 'object') {
      const out = {};
      for (const k of Object.keys(obj)) out[k] = stripLargeImages(obj[k]);
      return out;
    }
    return obj;
  }

  async function compressToGzipBlob(jsonStr) {
    if (typeof CompressionStream === 'function') {
      const stream = new Blob([jsonStr], { type: 'application/json' }).stream().pipeThrough(new CompressionStream('gzip'));
      const buf = await new Response(stream).arrayBuffer();
      return { blob: new Blob([buf], { type: 'application/gzip' }), ext: '.json.gz', mime: 'application/gzip' };
    }
    return { blob: new Blob([jsonStr], { type: 'application/json;charset=utf-8' }), ext: '.json', mime: 'application/json' };
  }

  async function decompressBackupResponse(res, filename) {
    const buf = await res.arrayBuffer();
    const u8 = new Uint8Array(buf);
    const isGzip = (u8.length >= 2 && u8[0] === 0x1f && u8[1] === 0x8b) || String(filename || '').endsWith('.gz');
    if (isGzip) {
      if (typeof DecompressionStream !== 'function') {
        throw new Error('เบราว์เซอร์นี้ไม่รองรับการแตกไฟล์ .gz กรุณาเปิดผ่าน Chrome / Edge / Safari รุ่นล่าสุดครับ');
      }
      const ds = new Blob([u8]).stream().pipeThrough(new DecompressionStream('gzip'));
      const text = await new Response(ds).text();
      return JSON.parse(text);
    }
    const text = new TextDecoder('utf-8').decode(u8);
    return JSON.parse(text);
  }

  function loadGisScript() {
    return new Promise((resolve, reject) => {
      if (global.google && global.google.accounts && global.google.accounts.oauth2) {
        st.gisLoaded = true;
        return resolve();
      }
      const existing = document.querySelector('script[src*="accounts.google.com/gsi/client"]');
      if (existing) {
        existing.addEventListener('load', () => { st.gisLoaded = true; resolve(); });
        existing.addEventListener('error', () => reject(new Error('โหลด Google Identity Services ไม่สำเร็จ')));
        return;
      }
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client';
      s.async = true;
      s.defer = true;
      s.onload = () => { st.gisLoaded = true; resolve(); };
      s.onerror = () => reject(new Error('โหลด Google Identity Services ไม่สำเร็จ'));
      document.head.appendChild(s);
    });
  }

  function isTokenValid() {
    return Boolean(st.accessToken && Date.now() < st.tokenExpiry - 60000);
  }

  async function driveFetch(url, opts) {
    if (!isTokenValid()) throw new Error('ยังไม่ได้เชื่อมต่อ Google Drive หรือเซสชันหมดอายุ กรุณากดเชื่อมต่อใหม่ครับ');
    const headers = Object.assign({ Authorization: 'Bearer ' + st.accessToken }, (opts && opts.headers) || {});
    const res = await fetch(url, Object.assign({}, opts, { headers }));
    if (res.status === 401) {
      st.accessToken = '';
      st.tokenExpiry = 0;
      render();
      throw new Error('สิทธิ์ Google Drive หมดอายุ กรุณากด "เชื่อมต่อ Google Drive" ใหม่อีกครั้งครับ');
    }
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      throw new Error(`Google Drive API Error (${res.status}): ${txt.slice(0, 180)}`);
    }
    return res;
  }

  async function ensureBackupFolder() {
    if (st.folderId) return st.folderId;
    const q = encodeURIComponent(`name='${FOLDER_NAME}' and mimeType='application/vnd.google-apps.folder' and trashed=false`);
    const r = await driveFetch(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)&pageSize=5`);
    const j = await r.json();
    if (j.files && j.files.length > 0) {
      st.folderId = j.files[0].id;
      return st.folderId;
    }
    const cr = await driveFetch('https://www.googleapis.com/drive/v3/files?fields=id', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: FOLDER_NAME, mimeType: 'application/vnd.google-apps.folder' })
    });
    const cj = await cr.json();
    st.folderId = cj.id;
    return st.folderId;
  }

  async function refreshDriveFiles() {
    if (!isTokenValid()) return;
    const fid = await ensureBackupFolder();
    const q = encodeURIComponent(`'${fid}' in parents and trashed=false`);
    const r = await driveFetch(`https://www.googleapis.com/drive/v3/files?q=${q}&orderBy=createdTime desc&pageSize=60&fields=files(id,name,size,createdTime,mimeType)`);
    const j = await r.json();
    st.files = Array.isArray(j.files) ? j.files : [];
    render();
  }

  async function pruneOldDriveFiles(prefix, maxKeep) {
    const matched = st.files
      .filter(f => String(f.name || '').startsWith(prefix))
      .sort((a, b) => String(b.createdTime || '').localeCompare(String(a.createdTime || '')));
    const toDelete = matched.slice(maxKeep);
    let deleted = 0;
    for (const f of toDelete) {
      try {
        await driveFetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(f.id)}`, { method: 'DELETE' });
        deleted++;
      } catch (_) {}
    }
    return deleted;
  }

  async function saveClientId() {
    const inp = document.getElementById('gd-client-id-inp');
    const val = String((inp && inp.value) || '').trim();
    if (!val || !val.includes('.apps.googleusercontent.com')) {
      return alert('กรุณากรอก Google OAuth Web Client ID ที่ลงท้ายด้วย .apps.googleusercontent.com ครับ');
    }
    await getDb().ref('sapsong_hub_config/gdriveClientId').set(val);
    st.clientId = val;
    st.tokenClient = null;
    toast('✅ บันทึก Google Drive Client ID เรียบร้อย');
    render();
  }

  async function connectDrive() {
    if (st.busy) return;
    const inp = document.getElementById('gd-client-id-inp');
    const cid = String((inp && inp.value) || st.clientId || '').trim();
    if (!cid || !cid.includes('.apps.googleusercontent.com')) {
      return alert('กรุณากรอก Google OAuth Web Client ID (จาก Google Cloud Console → Credentials → Web client) ก่อนกดเชื่อมต่อครับ');
    }
    if (cid !== st.clientId) {
      st.clientId = cid;
      getDb().ref('sapsong_hub_config/gdriveClientId').set(cid).catch(() => {});
    }
    st.busy = true;
    st.statusText = '⏳ กำลังเชื่อมต่อ Google Drive...';
    render();
    try {
      await loadGisScript();
      await new Promise((resolve, reject) => {
        st.tokenClient = global.google.accounts.oauth2.initTokenClient({
          client_id: st.clientId,
          scope: DRIVE_SCOPE,
          callback: (resp) => {
            if (resp && resp.error) {
              return reject(new Error(resp.error_description || resp.error));
            }
            st.accessToken = resp.access_token || '';
            st.tokenExpiry = Date.now() + Number(resp.expires_in || 3500) * 1000;
            resolve();
          }
        });
        st.tokenClient.requestAccessToken({ prompt: st.accessToken ? '' : 'consent' });
      });
      await ensureBackupFolder();
      await refreshDriveFiles();
      st.statusText = `✅ เชื่อมต่อ Google Drive แล้ว (โฟลเดอร์ ${FOLDER_NAME})`;
      toast('✅ เชื่อมต่อ Google Drive สำเร็จ!');
      if (st.autoDaily) checkAndRunAutoBackup();
    } catch (err) {
      st.statusText = '❌ เชื่อมต่อไม่สำเร็จ: ' + (err.message || err);
      toast('❌ เชื่อมต่อ Google Drive ไม่สำเร็จ: ' + (err.message || err));
    } finally {
      st.busy = false;
      render();
    }
  }

  async function runDriveBackup(mode) {
    if (st.busy) return;
    if (!isTokenValid()) {
      return alert('กรุณากดปุ่ม "🔌 เชื่อมต่อ Google Drive" ก่อนเริ่มสำรองข้อมูลครับ');
    }
    const isFull = mode === 'full';
    st.busy = true;
    st.statusText = isFull
      ? '⏳ กำลังดึงข้อมูล + รูปภาพทั้งหมดจาก Firebase...'
      : '⏳ กำลังดึงข้อมูลแบบเร็ว (ไม่รวมรูป Base64)...';
    render();

    try {
      const db = getDb();
      const snaps = await Promise.all(BACKUP_NODES.map(n => db.ref(n).once('value').then(s => [n, s.val()]).catch(() => [n, null])));
      const nodesData = {};
      let nodeCount = 0;
      for (const [name, val] of snaps) {
        if (val != null) {
          nodesData[name] = isFull ? val : stripLargeImages(val);
          nodeCount++;
        }
      }

      const payload = {
        app: 'SAPSONG_HUB_GDRIVE_BACKUP',
        version: 2,
        mode: isFull ? 'full' : 'fast',
        exportedAt: new Date().toISOString(),
        nodeCount,
        nodes: nodesData
      };

      st.statusText = '⏳ กำลังบีบอัดไฟล์ (.json.gz) และอัปโหลดขึ้น Google Drive...';
      render();

      const jsonStr = JSON.stringify(payload);
      const { blob, ext, mime } = await compressToGzipBlob(jsonStr);
      const fid = await ensureBackupFolder();
      const prefix = isFull ? 'sapsong-full-' : 'sapsong-fast-';
      const filename = `${prefix}${fmtStamp()}${ext}`;

      const boundary = '-------sapsonghub_' + Date.now();
      const metaPart = JSON.stringify({ name: filename, parents: [fid], mimeType: mime });
      const bodyBlob = new Blob([
        `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metaPart}\r\n`,
        `--${boundary}\r\nContent-Type: ${mime}\r\n\r\n`,
        blob,
        `\r\n--${boundary}--`
      ]);

      await driveFetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,size', {
        method: 'POST',
        headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
        body: bodyBlob
      });

      await refreshDriveFiles();
      const pruned = await pruneOldDriveFiles(prefix, isFull ? MAX_FULL_FILES : MAX_FAST_FILES);
      if (pruned > 0) await refreshDriveFiles();

      const nowTs = Date.now();
      st.lastBackupAt = nowTs;
      try { localStorage.setItem(LAST_AUTO_KEY, String(nowTs)); } catch (_) {}
      try { getDb().ref('sapsong_hub_config/lastGDriveBackupAt').set(nowTs); } catch (_) {}
      renderBackupReminderBanner();
      logAudit(isFull ? 'แบ็คอัพ Full ขึ้น Google Drive' : 'แบ็คอัพ Fast ขึ้น Google Drive', `${filename} (${fmtBytes(blob.size)})`);
      st.statusText = `✅ สำรอง "${filename}" (${fmtBytes(blob.size)}) ขึ้น Google Drive เรียบร้อย${pruned ? ` • ลบไฟล์เก่าเกินกำหนด ${pruned} ไฟล์` : ''}`;
      toast(`✅ สำรองข้อมูลขึ้น Google Drive แล้ว (${fmtBytes(blob.size)})`);
    } catch (err) {
      st.statusText = '❌ แบ็คอัพไม่สำเร็จ: ' + (err.message || err);
      toast('❌ แบ็คอัพไม่สำเร็จ: ' + (err.message || err));
    } finally {
      st.busy = false;
      render();
    }
  }

  async function restoreFromDrive(fileId, fileName) {
    if (st.busy || !fileId) return;
    if (!isTokenValid()) return alert('กรุณาเชื่อมต่อ Google Drive ก่อนครับ');
    const isFast = String(fileName || '').startsWith('sapsong-fast-');
    const warn = isFast
      ? '⚠️ หมายเหตุ: ไฟล์นี้เป็นโหมด "Fast" (ไม่มีรูปภาพ Base64 เดิม) หากต้องการกู้คืนพร้อมรูปสลิป/สินค้า ให้เลือกไฟล์ "sapsong-full-..." แทนครับ\n\n'
      : '';
    if (!confirm(`${warn}ยืนยันดึงไฟล์ "${fileName}" จาก Google Drive มากู้คืนทับข้อมูลใน Firebase?\n(ระบบจะเขียนเฉพาะโหนดที่มีอยู่ในไฟล์สำรองนี้)`)) return;

    st.busy = true;
    st.statusText = `⏳ กำลังดาวน์โหลดและแตกไฟล์ "${fileName}"...`;
    render();
    try {
      const res = await driveFetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`);
      const parsed = await decompressBackupResponse(res, fileName);

      // Support both v2 ({ nodes: {...} }) and legacy v1 ({ sapsong_hub_shops: ... })
      const nodesObj = (parsed && parsed.nodes && typeof parsed.nodes === 'object') ? parsed.nodes : parsed;
      const validKeys = BACKUP_NODES.filter(k => nodesObj && nodesObj[k] && typeof nodesObj[k] === 'object');
      if (!validKeys.length) throw new Error('ไม่พบโครงสร้างข้อมูล SAPSONG HUB ในไฟล์สำรองนี้');

      const shopCount = nodesObj.sapsong_hub_shops ? Object.keys(nodesObj.sapsong_hub_shops).length : 0;
      if (!confirm(`ยืนยันขั้นสุดท้าย: กู้คืนทั้งหมด ${validKeys.length} โหนด (รวมรายชื่อร้าน ${shopCount} ร้าน) จากวันที่ ${parsed.exportedAt || fileName}?`)) {
        st.statusText = 'ยกเลิกการกู้คืนแล้ว';
        return;
      }

      st.statusText = `⏳ กำลังกู้คืนข้อมูล ${validKeys.length} โหนดลง Firebase...`;
      render();
      const db = getDb();
      for (const k of validKeys) {
        await db.ref(k).set(nodesObj[k]);
      }
      logAudit('กู้คืนข้อมูลจาก Google Drive', `${fileName} (${validKeys.length} โหนด)`);
      st.statusText = `✅ กู้คืนข้อมูลจาก "${fileName}" สำเร็จ (${validKeys.length} โหนด)`;
      toast('✅ กู้คืนข้อมูลจาก Google Drive เรียบร้อยแล้ว!');
    } catch (err) {
      st.statusText = '❌ กู้คืนไม่สำเร็จ: ' + (err.message || err);
      toast('❌ กู้คืนไม่สำเร็จ: ' + (err.message || err));
    } finally {
      st.busy = false;
      render();
    }
  }

  async function downloadDriveFile(fileId, fileName) {
    if (!isTokenValid()) return alert('กรุณาเชื่อมต่อ Google Drive ก่อนครับ');
    try {
      const res = await driveFetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName || 'sapsong-backup.json.gz';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch (err) {
      toast('❌ ดาวน์โหลดไม่สำเร็จ: ' + (err.message || err));
    }
  }

  async function deleteDriveFile(fileId, fileName) {
    if (st.busy || !isTokenValid()) return;
    if (!confirm(`ยืนยันลบไฟล์สำรอง "${fileName}" ออกจาก Google Drive?`)) return;
    st.busy = true;
    render();
    try {
      await driveFetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`, { method: 'DELETE' });
      await refreshDriveFiles();
      toast(`🗑️ ลบไฟล์ "${fileName}" แล้ว`);
    } catch (err) {
      toast('❌ ลบไม่สำเร็จ: ' + (err.message || err));
    } finally {
      st.busy = false;
      render();
    }
  }

  function toggleAutoDaily(checked) {
    st.autoDaily = Boolean(checked);
    try { localStorage.setItem(AUTO_KEY, st.autoDaily ? '1' : '0'); } catch (_) {}
    toast(st.autoDaily ? '✅ เปิด Auto-Backup ทุก 24 ชม. (เมื่อเปิด SuperAdmin และเชื่อมต่อ Drive)' : 'ปิด Auto-Backup ในเบราว์เซอร์แล้ว');
  }

  function checkAndRunAutoBackup() {
    if (!st.autoDaily || !isTokenValid() || st.busy) return;
    let lastTs = 0;
    try { lastTs = Number(localStorage.getItem(LAST_AUTO_KEY) || 0); } catch (_) {}
    if (Date.now() - lastTs >= 24 * 60 * 60 * 1000) {
      runDriveBackup('fast');
    }
  }

  function getAppsScriptCode() {
    return `/**
 * SAPSONG HUB — 24/7 Auto Backup Firebase Realtime Database -> Google Drive
 * 1) เปิด https://script.google.com -> New project -> วางโค้ดนี้แทนที่ทั้งหมด
 * 2) กด ⚙️ Project Settings -> Script Properties -> เพิ่ม 2 ค่า:
 *      SUPERADMIN_EMAIL    = admingeno@ss.com
 *      SUPERADMIN_PASSWORD = (รหัสผ่าน SuperAdmin ของคุณ)
 * 3) กด Run ฟังก์ชัน setupTriggers() 1 ครั้งเพื่ออนุญาตสิทธิ์และตั้งเวลาอัตโนมัติ:
 *      - แบ็คอัพแบบเร็ว (Fast, .json.gz) ทุกวัน 02:00 น. (เก็บ 30 ไฟล์ล่าสุด ลบเก่าอัตโนมัติ)
 *      - แบ็คอัพแบบเต็ม (Full, .json.gz) ทุกวันอาทิตย์ 03:00 น. (เก็บ 8 ไฟล์ล่าสุด ลบเก่าอัตโนมัติ)
 */
const FIREBASE_API_KEY = 'AIzaSyAhtvwqgAP-5-ITl1TIopqIWEFrZ2deQtg';
const FIREBASE_DB_URL  = 'https://sapsonghub-default-rtdb.asia-southeast1.firebasedatabase.app';
const FOLDER_NAME      = 'SAPSONG_HUB_Backups';
const MAX_FAST_FILES   = 30;
const MAX_FULL_FILES   = 8;

const BACKUP_NODES = [
  'sapsong_hub_shops','sapsong_hub_config','sapsong_hub_agents','sapsong_hub_ledger',
  'sapsong_hub_renewals','sapsong_hub_tickets','sapsong_hub_banned_ips','shops_data','courses_data','dorms_data','stocks_data',
  'courts_data','tailors_data','lottos_data','dimsums_data','retails_data',
  'pharmacys_data','eggs_data','franchises_data','salons_data','laundrys_data','carcares_data',
  'pets_data','resorts_data','repairs_data','gifts_data','fitness_data'
];

function setupTriggers() {
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('runDailyFastBackup').timeBased().everyDays(1).atHour(2).create();
  ScriptApp.newTrigger('runWeeklyFullBackup').timeBased().onWeekDay(ScriptApp.WeekDay.SUNDAY).atHour(3).create();
  Logger.log('✅ ตั้งเวลาแบ็คอัพอัตโนมัติเรียบร้อย (Fast ทุกวัน 02:00 + Full ทุกวันอาทิตย์ 03:00)');
}

function testBackupNow()       { executeBackup('fast'); }

function runDailyFastBackup()  { executeBackup('fast'); }
function runWeeklyFullBackup() { executeBackup('full'); }

function getFirebaseIdToken_() {
  const props = PropertiesService.getScriptProperties();
  const email = props.getProperty('SUPERADMIN_EMAIL');
  const password = props.getProperty('SUPERADMIN_PASSWORD');
  if (!email || !password) throw new Error('กรุณาตั้งค่า SUPERADMIN_EMAIL และ SUPERADMIN_PASSWORD ใน Script Properties ก่อนครับ');
  const res = UrlFetchApp.fetch(
    'https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=' + FIREBASE_API_KEY,
    { method: 'post', contentType: 'application/json', headers: { 'Referer': 'https://sapsonghub.web.app/' }, payload: JSON.stringify({ email, password, returnSecureToken: true }), muteHttpExceptions: true }
  );
  const data = JSON.parse(res.getContentText());
  if (!data.idToken) throw new Error('ล็อกอิน Firebase ไม่สำเร็จ');
  return data.idToken;
}

function stripLargeImages_(obj) {
  if (typeof obj === 'string') return (obj.indexOf('data:image/') === 0 && obj.length > 2048) ? '__STRIPPED_IMAGE__' : obj;
  if (Array.isArray(obj)) return obj.map(stripLargeImages_);
  if (obj && typeof obj === 'object') {
    const out = {};
    Object.keys(obj).forEach(k => { out[k] = stripLargeImages_(obj[k]); });
    return out;
  }
  return obj;
}

function getOrCreateFolder_() {
  const it = DriveApp.getFoldersByName(FOLDER_NAME);
  return it.hasNext() ? it.next() : DriveApp.createFolder(FOLDER_NAME);
}

function executeBackup(mode) {
  const isFull = mode === 'full';
  const idToken = getFirebaseIdToken_();
  const nodes = {};
  let nodeCount = 0;

  BACKUP_NODES.forEach(n => {
    const r = UrlFetchApp.fetch(FIREBASE_DB_URL + '/' + n + '.json?auth=' + encodeURIComponent(idToken), { muteHttpExceptions: true });
    if (r.getResponseCode() === 200) {
      const val = JSON.parse(r.getContentText());
      if (val !== null) {
        nodes[n] = isFull ? val : stripLargeImages_(val);
        nodeCount++;
      }
    }
  });

  const payload = {
    app: 'SAPSONG_HUB_GDRIVE_BACKUP',
    version: 2,
    mode: isFull ? 'full' : 'fast',
    exportedAt: new Date().toISOString(),
    nodeCount: nodeCount,
    nodes: nodes
  };

  const stamp = Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyyy-MM-dd_HHmm');
  const prefix = isFull ? 'sapsong-full-' : 'sapsong-fast-';
  const rawBlob = Utilities.newBlob(JSON.stringify(payload), 'application/json', prefix + stamp + '.json');
  const gzBlob = Utilities.gzip(rawBlob, prefix + stamp + '.json.gz');

  const folder = getOrCreateFolder_();
  folder.createFile(gzBlob);
  pruneOldFiles_(folder, prefix, isFull ? MAX_FULL_FILES : MAX_FAST_FILES);
  Logger.log('✅ Saved ' + prefix + stamp + '.json.gz (' + gzBlob.getBytes().length + ' bytes)');
}

function pruneOldFiles_(folder, prefix, maxKeep) {
  const list = [];
  const it = folder.getFiles();
  while (it.hasNext()) {
    const f = it.next();
    if (f.getName().indexOf(prefix) === 0) list.push(f);
  }
  list.sort((a, b) => b.getDateCreated().getTime() - a.getDateCreated().getTime());
  list.slice(maxKeep).forEach(f => f.setTrashed(true));
}`;
  }

  function openAppsScriptModal() {
    let modal = document.getElementById('gd-apps-script-modal');
    if (modal) modal.remove();
    modal = document.createElement('div');
    modal.id = 'gd-apps-script-modal';
    modal.style.cssText = 'position:fixed;inset:0;z-index:120000;background:rgba(0,0,0,.55);backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;padding:16px;font-family:Prompt,sans-serif;';
    modal.innerHTML = `
      <div style="background:#fff;border-radius:24px;max-width:680px;width:100%;max-height:90vh;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 25px 60px rgba(0,0,0,.28);" onclick="event.stopPropagation()">
        <div style="padding:16px 20px;border-bottom:1px solid rgba(0,0,0,.08);display:flex;justify-content:space-between;align-items:center;">
          <div>
            <div style="font-weight:800;font-size:15px;">🤖 สคริปต์แบ็คอัพอัตโนมัติ 24 ชม. (Google Apps Script — ฟรี)</div>
            <div style="font-size:11.5px;color:#6B7280;">รันอัตโนมัติทุกวันตี 2 (Fast เก็บ 30 ไฟล์) + วันอาทิตย์ตี 3 (Full เก็บ 8 ไฟล์) แม้ปิดคอมแล้ว</div>
          </div>
          <button type="button" onclick="document.getElementById('gd-apps-script-modal').remove()" style="border:none;background:none;font-size:22px;cursor:pointer;color:#6B7280;">&times;</button>
        </div>
        <div style="padding:16px 20px;overflow-y:auto;space-y:10px;font-size:12px;">
          <ol style="margin:0 0 12px 18px;padding:0;line-height:1.7;color:#374151;">
            <li>เปิด <a href="https://script.google.com" target="_blank" rel="noopener" style="color:#0284c7;font-weight:700;text-decoration:underline;">script.google.com</a> → กด <b>New project</b> แล้ววางโค้ดด้านล่างแทนที่ทั้งหมด</li>
            <li>กด ⚙️ <b>Project Settings</b> → <b>Script Properties</b> → เพิ่ม 2 ค่า: <code>SUPERADMIN_EMAIL</code> (<code>admingeno@ss.com</code>) และ <code>SUPERADMIN_PASSWORD</code></li>
            <li>กลับหน้าโค้ด เลือกฟังก์ชัน <b><code>setupTriggers</code></b> แล้วกด <b>Run</b> 1 ครั้งเพื่ออนุญาตสิทธิ์ Google Drive — เสร็จเรียบร้อย!</li>
          </ol>
          <textarea id="gd-gas-code" readonly rows="14" style="width:100%;font-family:monospace;font-size:11px;padding:12px;border-radius:14px;border:1px solid rgba(0,0,0,.12);background:#0f172a;color:#e2e8f0;box-sizing:border-box;"></textarea>
        </div>
        <div style="padding:12px 20px;border-top:1px solid rgba(0,0,0,.08);display:flex;gap:8px;justify-content:flex-end;">
          <button type="button" onclick="window.SapsongGDriveBackup.copyAppsScript()" class="sap-btn sap-btn-ink">📋 คัดลอกโค้ดทั้งหมด</button>
          <button type="button" onclick="document.getElementById('gd-apps-script-modal').remove()" class="sap-btn">ปิด</button>
        </div>
      </div>
    `;
    modal.addEventListener('click', () => modal.remove());
    document.body.appendChild(modal);
    const ta = document.getElementById('gd-gas-code');
    if (ta) ta.value = getAppsScriptCode();
  }

  function copyAppsScript() {
    const code = getAppsScriptCode();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(code).then(() => toast('✅ คัดลอกโค้ด Google Apps Script แล้ว!'));
    }
  }

  function render(mountId) {
    if (mountId) st.mountId = mountId;
    const el = document.getElementById(st.mountId);
    if (!el) return;
    const connected = isTokenValid();

    el.innerHTML = `
      <div class="sap-panel" style="space-y:12px;">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap;margin-bottom:10px;">
          <div>
            <div style="font-size:14px;font-weight:800;">☁️ แบ็คอัพ &amp; กู้คืนผ่าน Google Drive (ไป–กลับ 2 ทาง)</div>
            <div style="font-size:11.5px;color:#6B7280;margin-top:2px;">
              โฟลเดอร์ <b>${FOLDER_NAME}</b> • บีบอัด <code>.json.gz</code> • โหมด Fast เก็บ ${MAX_FAST_FILES} วันล่าสุด / โหมด Full เก็บ ${MAX_FULL_FILES} ไฟล์ล่าสุด (ลบไฟล์เก่าอัตโนมัติ)
            </div>
          </div>
          <span style="padding:4px 11px;border-radius:999px;font-size:11px;font-weight:800;${connected ? 'background:#dcfce7;color:#166534;' : 'background:#f3f4f6;color:#4b5563;'}">
            ${connected ? '🟢 เชื่อมต่อ Drive แล้ว' : '⚪ ยังไม่ได้เชื่อมต่อ'}
          </span>
        </div>

        <!-- OAuth Client ID Config -->
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px;">
          <input id="gd-client-id-inp" type="text" value="${esc(st.clientId)}" placeholder="วาง Google OAuth Web Client ID (...apps.googleusercontent.com)"
            style="flex:1;min-width:240px;padding:8px 12px;border-radius:12px;border:1px solid rgba(0,0,0,.12);font-size:12px;font-family:monospace;background:#F7F7F5;">
          <button type="button" class="sap-btn" onclick="window.SapsongGDriveBackup.saveClientId()">💾 บันทึก Client ID</button>
          <button type="button" class="sap-btn sap-btn-ink" ${st.busy ? 'disabled' : ''} onclick="window.SapsongGDriveBackup.connectDrive()">
            ${connected ? '🔄 รีเฟรช Drive' : '🔌 เชื่อมต่อ Google Drive'}
          </button>
        </div>

        <!-- Action Buttons -->
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px;">
          <button type="button" class="sap-btn sap-btn-ink" ${(!connected || st.busy) ? 'disabled style="opacity:.5;cursor:not-allowed;"' : ''} onclick="window.SapsongGDriveBackup.runDriveBackup('fast')">
            ⚡ แบ็คอัพแบบเร็วขึ้น Drive (Fast)
          </button>
          <button type="button" class="sap-btn" ${(!connected || st.busy) ? 'disabled style="opacity:.5;cursor:not-allowed;"' : ''} onclick="window.SapsongGDriveBackup.runDriveBackup('full')">
            📦 แบ็คอัพแบบเต็มรวมรูป (Full)
          </button>
          <button type="button" class="sap-btn" onclick="window.SapsongGDriveBackup.openAppsScriptModal()">
            🤖 ตั้งเวลาอัตโนมัติ 24 ชม. (Apps Script)
          </button>
          <label style="display:inline-flex;align-items:center;gap:6px;font-size:11.5px;font-weight:700;color:#374151;cursor:pointer;margin-left:auto;">
            <input type="checkbox" ${st.autoDaily ? 'checked' : ''} onchange="window.SapsongGDriveBackup.toggleAutoDaily(this.checked)">
            Auto-Backup ทุก 24 ชม. (เมื่อเปิดหน้านี้)
          </label>
        </div>

        ${st.statusText ? `<div style="font-size:12px;font-weight:700;padding:8px 12px;border-radius:12px;background:#F7F7F5;margin-bottom:10px;">${esc(st.statusText)}</div>` : ''}

        <!-- Files List in Google Drive -->
        ${connected ? `
          <div style="border-top:1px solid rgba(0,0,0,.08);padding-top:10px;">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
              <div style="font-size:12.5px;font-weight:800;">📂 ไฟล์สำรองใน Google Drive (${st.files.length} ไฟล์)</div>
              <button type="button" class="sap-btn" style="padding:4px 10px;font-size:11px;" onclick="window.SapsongGDriveBackup.refreshDriveFiles()">🔄 โหลดรายการใหม่</button>
            </div>
            ${st.files.length === 0
              ? `<div style="text-align:center;padding:18px;font-size:12px;color:#6B7280;background:#F7F7F5;border-radius:14px;">ยังไม่มีไฟล์สำรองในโฟลเดอร์ ${FOLDER_NAME} • กดปุ่มแบ็คอัพด้านบนเพื่อสร้างไฟล์แรกได้เลย</div>`
              : `<div style="display:flex;flex-direction:column;gap:6px;max-height:320px;overflow-y:auto;">
                  ${st.files.map(f => {
                    const isFull = String(f.name || '').startsWith('sapsong-full-');
                    const when = f.createdTime ? new Date(f.createdTime).toLocaleString('th-TH', { dateStyle: 'short', timeStyle: 'short' }) : '-';
                    return `
                      <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;padding:9px 12px;border-radius:14px;background:#F7F7F5;border:1px solid rgba(0,0,0,.06);font-size:12px;">
                        <div style="min-width:0;">
                          <div style="font-weight:800;display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                            <span style="padding:2px 8px;border-radius:999px;font-size:10px;font-weight:800;${isFull ? 'background:#fef3c7;color:#92400e;' : 'background:#e0f2fe;color:#075985;'}">${isFull ? '📦 FULL' : '⚡ FAST'}</span>
                            <span style="font-family:monospace;">${esc(f.name)}</span>
                          </div>
                          <div style="font-size:11px;color:#6B7280;margin-top:2px;">📅 ${esc(when)} • ขนาด ${esc(fmtBytes(f.size))}</div>
                        </div>
                        <div style="display:flex;gap:6px;flex-wrap:wrap;">
                          <button type="button" class="sap-btn sap-btn-ink" style="padding:5px 11px;font-size:11px;" ${st.busy ? 'disabled' : ''} onclick="window.SapsongGDriveBackup.restoreFromDrive('${esc(f.id)}','${esc(f.name)}')">♻️ กู้คืนกลับเข้า Firebase</button>
                          <button type="button" class="sap-btn" style="padding:5px 10px;font-size:11px;" onclick="window.SapsongGDriveBackup.downloadDriveFile('${esc(f.id)}','${esc(f.name)}')">⬇️</button>
                          <button type="button" class="sap-btn" style="padding:5px 10px;font-size:11px;color:#be123c;" ${st.busy ? 'disabled' : ''} onclick="window.SapsongGDriveBackup.deleteDriveFile('${esc(f.id)}','${esc(f.name)}')">🗑️</button>
                        </div>
                      </div>
                    `;
                  }).join('')}
                </div>`}
          </div>
        ` : ''}
      </div>
    `;
  }

  function renderBackupReminderBanner() {
    const dash = document.getElementById('mainDashboard');
    if (!dash) return;
    const old = document.getElementById('sapsong-gdrive-reminder-bar');
    const localTs = Number((() => { try { return localStorage.getItem(LAST_AUTO_KEY); } catch (_) { return 0; } })() || 0);
    const lastTs = Math.max(Number(st.lastBackupAt || 0), localTs);
    const SEVEN_DAYS = 7 * 86400000;
    const overdue = !lastTs || (Date.now() - lastTs > SEVEN_DAYS);
    if (!overdue) {
      if (old) old.remove();
      return;
    }
    const daysAgo = lastTs ? Math.floor((Date.now() - lastTs) / 86400000) : 0;
    const msg = lastTs
      ? `☁️ แจ้งเตือนสำรองข้อมูล: แบ็คอัพ Google Drive ล่าสุดผ่านมา ${daysAgo} วันแล้ว (แนะนำสำรองอัตโนมัติทุกวัน)`
      : '☁️ แจ้งเตือนสำรองข้อมูล: ยังไม่เคยตั้งค่าแบ็คอัพ Google Drive — กดเชื่อมต่อหรือเปิด Auto-Backup 24 ชม. ได้เลย';

    const bar = old || document.createElement('div');
    bar.id = 'sapsong-gdrive-reminder-bar';
    bar.style.cssText = 'margin:0 0 14px 0;padding:12px 16px;border-radius:18px;background:linear-gradient(135deg,#eff6ff,#e0f2fe);border:1.5px solid #7dd3fc;color:#0c4a6e;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;font-family:Prompt,system-ui,sans-serif;font-size:12.5px;';
    bar.innerHTML = `
      <div style="font-weight:700;flex:1;min-width:220px;">${esc(msg)}</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button type="button" onclick="if(typeof switchHubSection==='function')switchHubSection('ops');setTimeout(()=>window.SapsongGDriveBackup&&window.SapsongGDriveBackup.connectDrive(),350)" style="background:#0f172a;color:#fff;border:none;border-radius:12px;padding:7px 13px;font-size:12px;font-weight:800;cursor:pointer;font-family:inherit;">⚡ เชื่อมต่อ &amp; แบ็คอัพทันที</button>
        <button type="button" onclick="window.SapsongGDriveBackup&&window.SapsongGDriveBackup.openAppsScriptModal()" style="background:#fff;color:#0369a1;border:1.5px solid #38bdf8;border-radius:12px;padding:6px 12px;font-size:12px;font-weight:800;cursor:pointer;font-family:inherit;">🤖 ตั้งเวลาอัตโนมัติ 24 ชม.</button>
      </div>
    `;
    if (!old) dash.prepend(bar);
  }

  function initConfigListener() {
    const iv = setInterval(() => {
      if (typeof firebase !== 'undefined' && firebase.auth && firebase.database) {
        clearInterval(iv);
        firebase.auth().onAuthStateChanged(user => {
          if (user && user.email === 'admingeno@ss.com') {
            getDb().ref('sapsong_hub_config/gdriveClientId').on('value', s => {
              st.clientId = String(s.val() || '').trim();
              render();
            });
            getDb().ref('sapsong_hub_config/lastGDriveBackupAt').on('value', s => {
              st.lastBackupAt = Number(s.val() || 0);
              renderBackupReminderBanner();
            });
          }
        });
      }
    }, 350);
  }

  initConfigListener();

  global.SapsongGDriveBackup = {
    render,
    saveClientId,
    connectDrive,
    refreshDriveFiles,
    runDriveBackup,
    restoreFromDrive,
    downloadDriveFile,
    deleteDriveFile,
    toggleAutoDaily,
    openAppsScriptModal,
    copyAppsScript
  };
})(window);
