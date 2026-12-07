/**
 * SAPSONG HUB — Free Background Web Push Worker (Cloudflare Workers)
 * ⚠️ IMPORTANT: Paste this file ONLY into Cloudflare Workers (https://dash.cloudflare.com)
 *    DO NOT upload this file to a public GitHub repository (contains VAPID private key).
 */

const DB_BASE = 'https://sapsonghub-default-rtdb.asia-southeast1.firebasedatabase.app';
const VAPID_SUBJECT = 'mailto:admingeno@ss.com';
const VAPID_PUBLIC_KEY = 'BKn_c8KfwJGrwzykLMtbensCm7mmkDGSLotlUYooiTKtFD9Cmy-UNv-hPQWz4kQirH3AwONgu7xaNWUTyqnxJoI';
const VAPID_PRIVATE_JWK = {
  kty: 'EC',
  crv: 'P-256',
  x: 'qf9zwp_AkavDPKQsy1t6ewKbuaaQMZIui2VRiiiJMq0',
  y: 'FD9Cmy-UNv-hPQWz4kQirH3AwONgu7xaNWUTyqnxJoI',
  d: 'Ha2v3QwAkFCNQPDEmTIODsIHFPt3Rit_jyaLoP2tuOI'
};

function b64url(bytes) {
  let str = '';
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  for (let i = 0; i < arr.length; i++) str += String.fromCharCode(arr[i]);
  return btoa(str).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function b64urlJson(obj) {
  return b64url(new TextEncoder().encode(JSON.stringify(obj)));
}

async function createVapidAuthHeader(endpoint) {
  const aud = new URL(endpoint).origin;
  const header = b64urlJson({ typ: 'JWT', alg: 'ES256' });
  const payload = b64urlJson({
    aud,
    exp: Math.floor(Date.now() / 1000) + 12 * 3600,
    sub: VAPID_SUBJECT
  });
  const unsigned = `${header}.${payload}`;
  const key = await crypto.subtle.importKey(
    'jwk',
    VAPID_PRIVATE_JWK,
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    key,
    new TextEncoder().encode(unsigned)
  );
  const jwt = `${unsigned}.${b64url(sig)}`;
  return `vapid t=${jwt}, k=${VAPID_PUBLIC_KEY}`;
}

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type'
};

export default {
  async fetch(request) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }
    if (request.method !== 'POST') {
      return new Response('SAPSONG HUB Push Worker Ready', { status: 200, headers: CORS_HEADERS });
    }

    try {
      const body = await request.json();
      const shopId = String(body.shopId || '').trim().toLowerCase();
      if (!shopId) {
        return new Response(JSON.stringify({ ok: false, error: 'Missing shopId' }), {
          status: 400, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' }
        });
      }

      // Fetch all subscribed admin/rider endpoints for this shop
      const subRes = await fetch(`${DB_BASE}/push_subscriptions/${encodeURIComponent(shopId)}.json`);
      const subs = (await subRes.json()) || {};
      const entries = Object.entries(subs);

      let sent = 0, failed = 0;
      await Promise.all(entries.map(async ([devId, sub]) => {
        if (!sub || !sub.endpoint) return;
        try {
          const authHeader = await createVapidAuthHeader(sub.endpoint);
          const pushRes = await fetch(sub.endpoint, {
            method: 'POST',
            headers: {
              'TTL': '60',
              'Urgency': 'high',
              'Content-Length': '0',
              'Authorization': authHeader
            }
          });
          if (pushRes.status >= 200 && pushRes.status < 300) {
            sent++;
          } else {
            failed++;
          }
        } catch (e) {
          failed++;
        }
      }));

      return new Response(JSON.stringify({ ok: true, shopId, sent, failed }), {
        status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' }
      });
    } catch (err) {
      return new Response(JSON.stringify({ ok: false, error: String(err) }), {
        status: 500, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' }
      });
    }
  }
};
