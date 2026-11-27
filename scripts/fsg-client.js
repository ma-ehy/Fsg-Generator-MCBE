// minecraft-fsg.com: seeds come from the server, which logs them and gives each one a code (admins only).
// If the server can't be reached, no seed is given.
// A cooldown answer (429) never falls back: that would let anyone skip the server.
window.FSG = (function () {
  const LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname);
  const API = LOCAL ? location.origin : 'https://api.minecraft-fsg.com';
  const SHEET_URL = 'https://script.google.com/macros/s/AKfycbxMxZ9zStBmy6ERJk1ne6_-zH8eOEce5ISf_wcWYmq2tHYhrwKmNSaYZ_LzDYEHQn3mIQ/exec';
  const ROOT = new URL('..', document.currentScript.src).href;   // site root, from /scripts/fsg-client.js
  const TIMEOUT_MS = 6000;

  function timezone() {
    try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { return ''; }
  }

  // Dual-write period: keep the Google Sheet as before. The server says when to stop ("sheet": false).
  function sheetWanted() { try { return localStorage.getItem('fsgSheet') !== '0'; } catch (e) { return true; } }
  function rememberSheet(flag) { try { localStorage.setItem('fsgSheet', flag ? '1' : '0'); } catch (e) {} }
  function sheetLog(seed, filterType) {
    if (!sheetWanted()) return;
    try {
      fetch(SHEET_URL, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ seed: String(seed), filterType: filterType, timestamp: new Date().toISOString(),
          userAgent: navigator.userAgent, timezone: timezone() }) }).catch(function () {});
    } catch (e) {}
  }

  // Every seed comes from the server (owner, 27 Nov): no local list, no offline seeds.
  // If the server cannot be reached the button does nothing and the page stays as it was.
  function prefetch() {}

  function offline() { throw new Error('FSG server unreachable'); }

  // -> {seed, code, verified:true, issued} | {wait: seconds}; throws when the server cannot be reached
  async function issue(filterType) {
    let response;
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(function () { ctrl.abort(); }, TIMEOUT_MS);
      // text/plain keeps this a "simple" CORS request: no preflight round trip.
      response = await fetch(API + '/api/v1/seed', { method: 'POST', signal: ctrl.signal, cache: 'no-store',
        headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ filter: filterType, tz: timezone() }) });
      clearTimeout(timer);
    } catch (e) {
      return offline(filterType);
    }
    if (response.status === 429) {
      let wait = Number(response.headers.get('Retry-After')) || 10;
      try { wait = (await response.json()).retryAfter || wait; } catch (e) {}
      return { wait: Math.max(1, Math.ceil(wait)) };
    }
    if (!response.ok) return offline(filterType);
    let data;
    try { data = await response.json(); } catch (e) { return offline(filterType); }
    rememberSheet(data.sheet !== false);
    if (data.sheet !== false) sheetLog(data.seed, filterType);
    return { seed: String(data.seed), code: data.code, issued: data.issued, verified: true, filter: filterType };
  }

  // The page looks exactly like the old static site (owner, 27 Nov): nothing is shown under the seed.
  // The server still logs every seed with its code; the code is only for the admins.
  function showBadge() {}
  function hideBadge() {}

  return { issue: issue, showBadge: showBadge, hideBadge: hideBadge, prefetch: prefetch, api: API, root: ROOT };
})();
