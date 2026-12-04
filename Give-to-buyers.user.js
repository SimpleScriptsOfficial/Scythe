// ==UserScript==
// @name         Scythe Installer
// @namespace    https://scythe.local/install
// @version      11.4
// @description  The only Scythe file. Delete every other Scythe script.
// @updateURL    https://raw.githubusercontent.com/SimpleScriptsOfficial/Scythe/main/Give-to-buyers.user.js
// @downloadURL  https://raw.githubusercontent.com/SimpleScriptsOfficial/Scythe/main/Give-to-buyers.user.js
// @match        *://*.kour.io/*
// @match        *://kour.io/*
// @include      *kour.io*
// @connect      scythe-license.gs73xv3heb4gs.workers.dev
// @connect      *
// @run-at       document-start
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_xmlhttpRequest
// ==/UserScript==

(function () {
  'use strict';

  // Change this to your license server before you sell the loader.
  const LICENSE_URL = 'https://scythe-license.gs73xv3heb4gs.workers.dev/v1/activate';

  function installId() {
    let id = '';
    try { id = localStorage.getItem('sy-install') || ''; } catch (e) { id = ''; }
    if (!/^[a-f0-9]{32}$/.test(id)) id = String(GM_getValue('sy-install', '') || '');
    if (!/^[a-f0-9]{32}$/.test(id)) {
      id = '';
      try {
        const bytes = new Uint8Array(16);
        crypto.getRandomValues(bytes);
        for (let i = 0; i < bytes.length; i++) id += bytes[i].toString(16).padStart(2, '0');
      } catch (e) {
        while (id.length < 32) id += Math.floor(Math.random() * 16).toString(16);
      }
    }
    GM_setValue('sy-install', id);
    try { localStorage.setItem('sy-install', id); } catch (e) {}
    return id;
  }

  function inject(code) {
    if (!code || code.indexOf('__SY_EXP__') === -1) return;
    const mark = code.match(/__SY_BIND__=["']([a-f0-9]*)["']/);
    if (mark && mark[1] && mark[1] !== installId()) return;
    const slot = document.createElement('script');
    slot.textContent = 'window.__SY_SLOT="' + installId() + '"';
    (document.documentElement || document.head).appendChild(slot);
    slot.remove();
    const el = document.createElement('script');
    el.textContent = code;
    (document.documentElement || document.head).appendChild(el);
    el.remove();
  }

  try {
    const next = localStorage.getItem('sy-next-key');
    if (next) {
      localStorage.removeItem('sy-next-key');
      GM_setValue('sy-key', String(next).trim().toUpperCase());
      GM_setValue('sy-owner', '');
      GM_setValue('sy-block', '');
      GM_setValue('sy-payload', '');
      GM_setValue('sy-exp', 0);
    }
  } catch (e) {}

  const cached = GM_getValue('sy-payload', '');
  const exp = Number(GM_getValue('sy-exp', 0));
  const blocked = String(GM_getValue('sy-block', '') || '');
  let injected = false;
  if (!blocked && cached && Date.now() < exp) {
    try { localStorage.setItem('sy-ok', String(exp)); } catch (e) {}
    inject(cached);
    injected = true;
  }

  function hardFail(error) {
    return /expired|turned off|not recognized|another browser|revoked|invalid/i.test(String(error && error.message || ''));
  }

  function stopKey(error) {
    GM_setValue('sy-payload', '');
    GM_setValue('sy-exp', 0);
    GM_setValue('sy-block', error.message);
    try {
      localStorage.removeItem('sy-ok');
      localStorage.setItem('sy-key-error', error.message);
    } catch (e) {}
    if (injected) {
      location.reload();
      return;
    }
    if (document.body) ask();
    else document.addEventListener('DOMContentLoaded', ask);
    setTimeout(() => {
      const node = document.querySelector('#sy-gate small');
      if (node) node.textContent = error.message;
    }, 50);
  }

  function saveSession(data) {
    GM_setValue('sy-key', data.key || '');
    GM_setValue('sy-payload', data.payload);
    GM_setValue('sy-exp', data.exp);
    try { localStorage.setItem('sy-ok', String(data.exp || 0)); } catch (e) {}
  }

  function scriptVersion(code) {
    const match = String(code || '').match(/@version\s+(\S+)/);
    return match ? match[1] : '';
  }

  function endpoint(path) {
    return LICENSE_URL.replace(/\/v1\/activate\/?$/, path);
  }

  function friendly(message) {
    const text = String(message || '');
    if (/invalid key/i.test(text)) return 'That key was not recognized.';
    if (/already used/i.test(text)) return 'This key is already in use on another browser.';
    if (/expired/i.test(text)) return 'This key has expired.';
    if (/revoked/i.test(text)) return 'This key has been turned off.';
    if (/not the owner/i.test(text)) return 'That owner code was not recognized.';
    if (/503|unavailable|tunnel/i.test(text)) return 'The access server is offline. Try again in a moment.';
    if (/408|timeout|timed out/i.test(text)) return 'The server took too long. Leave both Terminal windows open, then try again.';
    if (/unreachable/i.test(text)) return 'Could not reach the access server.';
    if (text.length > 90) return 'Could not check the key. Try again.';
    return text;
  }

  function post(url, body, done) {
    if (LICENSE_URL.indexOf('your-server.example') !== -1) {
      done(new Error('The access address has not been set.'));
      return;
    }
    let finished = false;
    function finish(error, data) {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      done(error ? new Error(friendly(error.message)) : null, data);
    }
    const timer = setTimeout(() => finish(new Error('timed out')), 8000);
    GM_xmlhttpRequest({
      method: 'POST',
      url: url,
      headers: { 'Content-Type': 'application/json', 'bypass-tunnel-reminder': 'true' },
      data: JSON.stringify(body),
      timeout: 8000,
      onload(res) {
        let data = null;
        try { data = JSON.parse(res.responseText); } catch (e) {}
        if (!data || !data.ok || !data.payload) {
          const raw = String(res.responseText || '').replace(/\s+/g, ' ').slice(0, 90);
          finish(new Error((data && data.error) || raw || 'invalid key'));
          return;
        }
        finish(null, data);
      },
      onerror() { finish(new Error('unreachable')); },
      ontimeout() { finish(new Error('timed out')); }
    });
  }

  function activate(key, done) {
    post(endpoint('/v1/activate'), { key: key, install: installId() }, (error, data) => {
      if (error) return done(error);
      data.key = key;
      GM_setValue('sy-owner', '');
      GM_setValue('sy-block', '');
      saveSession(data);
      done(null, data);
    });
  }

  function verifyOwner(code, done) {
    post(endpoint('/v1/owner'), { code: code }, (error, data) => {
      if (error) return done(error);
      data.key = '';
      GM_setValue('sy-owner', code);
      GM_setValue('sy-block', '');
      saveSession(data);
      done(null, data);
    });
  }

  function ask() {
    if (document.getElementById('sy-gate')) return;
    const root = document.createElement('div');
    root.id = 'sy-gate';
    root.innerHTML = '<style>#sy-gate{position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;background:rgba(12,12,12,.4);font-family:Segoe UI,sans-serif;color:#161616}#sy-gate form{width:min(380px,92vw);padding:28px 26px 18px;border-radius:16px;background:#fff;box-shadow:0 18px 50px rgba(0,0,0,.18)}#sy-gate .mark{display:flex;align-items:center;gap:10px}#sy-gate svg{width:28px;height:28px;flex:0 0 auto}#sy-gate b{font-size:16px;letter-spacing:.22em}#sy-gate p{margin:14px 0 0;color:#555;font-size:14px;line-height:1.45}#sy-gate input{width:100%;box-sizing:border-box;margin-top:16px;padding:12px 12px;border-radius:10px;border:1px solid #e4e4e4;background:#fafafa;font:inherit;font-size:15px}#sy-gate button{width:100%;margin-top:10px;padding:12px;border:0;border-radius:10px;background:#161616;color:#fff;font-weight:650;cursor:pointer}#sy-gate button:disabled{opacity:.55;cursor:default}#sy-gate button.owner{margin-top:6px;background:transparent;color:#666;font-size:13px;font-weight:550}#sy-gate small{display:block;min-height:18px;margin-top:8px;color:#c62828;font-size:13px;line-height:1.35}#sy-gate .fine{margin:8px 0 0;color:#8a8a8a;font-size:12px}#sy-gate .discord{display:block;margin:16px 0 0;padding-top:14px;border-top:1px solid #eee;text-align:center;color:#161616;font-size:13px;font-weight:650;text-decoration:none}#sy-gate .discord span{display:block;margin-top:3px;color:#666;font-weight:500;font-size:12px}</style><form><div class="mark"><svg viewBox="0 0 32 32" aria-hidden="true"><path d="M10 28 L21 8" fill="none" stroke="#161616" stroke-width="2" stroke-linecap="round"/><path d="M20 9c5-.4 9-.2 11-3-2 5.5-6 7.5-11 7.2 1.6-.8 2.4-2.4 0-4.2z" fill="#161616"/></svg><b>SCYTHE</b></div><p>Paste a key. This is the only Scythe script you should have installed.</p><input name="key" autocomplete="off" spellcheck="false" placeholder="SYP-XXXX-XXXX-XXXX"><button type="submit">Continue</button><button type="button" class="owner">Owner sign in</button><button type="button" class="owner" id="sy-clear">Use a normal key</button><small></small><p class="fine">A red message means that key was refused. Delete it and paste a new one.</p><a class="discord" href="https://discord.gg/BTPheBR3GU" target="_blank" rel="noopener">Join The Discord For The Key<span>discord.gg/BTPheBR3GU</span></a></form>';
    (document.body || document.documentElement).appendChild(root);
    const form = root.querySelector('form');
    const input = form.querySelector('input');
    const err = form.querySelector('small');
    const ownerBtn = form.querySelector('.owner');
    const go = form.querySelector('button');
    const saved = GM_getValue('sy-key', '') || GM_getValue('sy-owner', '');
    if (saved) input.value = saved;
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const key = input.value.trim().toUpperCase();
      if (!key) return;
      err.textContent = 'Checking your key…';
      go.disabled = true;
      activate(key, (error) => {
        if (error) {
          err.textContent = error.message;
          go.disabled = false;
          GM_setValue('sy-key', '');
          input.value = '';
          input.focus();
          return;
        }
        root.remove();
        location.reload();
      });
    });
    const clearBtn = form.querySelector('#sy-clear');
    clearBtn.addEventListener('click', () => {
      GM_setValue('sy-owner', '');
      GM_setValue('sy-key', '');
      GM_setValue('sy-payload', '');
      GM_setValue('sy-exp', 0);
      GM_setValue('sy-block', '');
      input.value = '';
      err.textContent = 'Owner mode cleared. Paste a normal key.';
    });
    ownerBtn.addEventListener('click', () => {
      const code = input.value.trim();
      if (!code) {
        err.textContent = 'Type the owner code';
        return;
      }
      err.textContent = 'Checking owner code…';
      go.disabled = true;
      verifyOwner(code, (error) => {
        if (error) {
          err.textContent = error.message;
          go.disabled = false;
          input.focus();
          input.select();
          return;
        }
        root.remove();
        location.reload();
      });
    });
  }

  function pulse() {
    const key = String(GM_getValue('sy-key', '') || '');
    if (!key || GM_getValue('sy-owner', '')) return;
    GM_xmlhttpRequest({
      method: 'POST',
      url: endpoint('/v1/pulse'),
      headers: { 'Content-Type': 'application/json' },
      data: JSON.stringify({ key: key, install: installId() }),
      timeout: 8000,
      onload(res) {
        let data = null;
        try { data = JSON.parse(res.responseText); } catch (e) {}
        if (res.status === 403 || (data && data.ok === false)) stopKey(new Error((data && data.error) || 'turned off'));
      }
    });
  }
  setTimeout(pulse, 5000);
  setInterval(pulse, 45000);

  function ownerSignOut() {
    GM_setValue('sy-owner', '');
    GM_setValue('sy-key', '');
    GM_setValue('sy-payload', '');
    GM_setValue('sy-exp', 0);
    GM_setValue('sy-block', '');
    location.reload();
  }

  function showOwnerBar() {
    if (document.getElementById('sy-owner-bar')) return;
    const bar = document.createElement('button');
    bar.id = 'sy-owner-bar';
    bar.type = 'button';
    bar.textContent = 'Owner · Sign out';
    bar.setAttribute('style', 'position:fixed;z-index:2147483647;right:14px;bottom:14px;padding:8px 12px;border:0;border-radius:999px;background:#161616;color:#fff;font:13px/1.2 Segoe UI,sans-serif;cursor:pointer;box-shadow:0 8px 24px rgba(0,0,0,.25)');
    bar.addEventListener('click', ownerSignOut);
    (document.body || document.documentElement).appendChild(bar);
  }

  const ownerSaved = GM_getValue('sy-owner', '');
  if (ownerSaved) {
    if (document.body) showOwnerBar();
    else document.addEventListener('DOMContentLoaded', showOwnerBar);
    verifyOwner(ownerSaved, (error, data) => {
      if (error) {
        if (!hardFail(error) && Date.now() < exp && cached) return;
        GM_setValue('sy-owner', '');
        stopKey(error);
        return;
      }
      if (!(cached && scriptVersion(cached) === scriptVersion(data.payload) && Date.now() < exp)) location.reload();
    });
    return;
  }

  const storedKey = GM_getValue('sy-key', '');
  if (blocked || !storedKey) {
    if (document.body) ask();
    else document.addEventListener('DOMContentLoaded', ask);
    if (blocked) {
      setTimeout(() => {
        const node = document.querySelector('#sy-gate small');
        if (node) node.textContent = blocked;
      }, 50);
    }
    return;
  }

  activate(storedKey, (error, data) => {
    if (error) {
      if (!hardFail(error) && Date.now() < exp && cached) return;
      stopKey(error);
      return;
    }
    if (scriptVersion(data.payload) !== scriptVersion(cached)) location.reload();
  });
})();
