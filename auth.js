/* Khóa mật khẩu dùng chung cho toàn bộ trang F88: nhập một lần, dùng chung phiên. */
(function () {
  var AUTH_KEY = 'f88_auth_session';
  var AUTH_TTL = 30 * 24 * 60 * 60 * 1000;
  var AUTH_VERSION = 3;
  var AUTH_SALT = 'f88::';
  var AUTH_SUFFIX = '::v2';
  // SHA-256 của AUTH_SALT + mật khẩu + AUTH_SUFFIX (chỉ lưu bản băm, không lưu mật khẩu).
  var AUTH_HASH = 'a19a77fe62dac751afb18a02aa11b29fba62b99d0882e5a7c9ce06996f587a8c';

  function rightRotate(value, amount) {
    return (value >>> amount) | (value << (32 - amount));
  }

  function sha256Hex(text) {
    var bytes = Array.prototype.slice.call(new TextEncoder().encode(String(text)));
    var bitLength = bytes.length * 8;
    bytes.push(0x80);
    while (bytes.length % 64 !== 56) bytes.push(0);
    var highBits = Math.floor(bitLength / 0x100000000);
    bytes.push((highBits >>> 24) & 255, (highBits >>> 16) & 255, (highBits >>> 8) & 255, highBits & 255);
    bytes.push((bitLength >>> 24) & 255, (bitLength >>> 16) & 255, (bitLength >>> 8) & 255, bitLength & 255);

    var K = [
      0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
      0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
      0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
      0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
      0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
      0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
      0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
      0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
    ];
    var H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];

    for (var offset = 0; offset < bytes.length; offset += 64) {
      var w = new Array(64);
      for (var t = 0; t < 16; t++) {
        var i = offset + t * 4;
        w[t] = ((bytes[i] << 24) | (bytes[i + 1] << 16) | (bytes[i + 2] << 8) | bytes[i + 3]) >>> 0;
      }
      for (t = 16; t < 64; t++) {
        var s0 = rightRotate(w[t - 15], 7) ^ rightRotate(w[t - 15], 18) ^ (w[t - 15] >>> 3);
        var s1 = rightRotate(w[t - 2], 17) ^ rightRotate(w[t - 2], 19) ^ (w[t - 2] >>> 10);
        w[t] = (w[t - 16] + s0 + w[t - 7] + s1) >>> 0;
      }

      var a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
      for (t = 0; t < 64; t++) {
        var S1 = rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25);
        var ch = (e & f) ^ (~e & g);
        var temp1 = (h + S1 + ch + K[t] + w[t]) >>> 0;
        var S0 = rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22);
        var maj = (a & b) ^ (a & c) ^ (b & c);
        var temp2 = (S0 + maj) >>> 0;
        h = g; g = f; f = e; e = (d + temp1) >>> 0;
        d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
      }

      H[0] = (H[0] + a) >>> 0;
      H[1] = (H[1] + b) >>> 0;
      H[2] = (H[2] + c) >>> 0;
      H[3] = (H[3] + d) >>> 0;
      H[4] = (H[4] + e) >>> 0;
      H[5] = (H[5] + f) >>> 0;
      H[6] = (H[6] + g) >>> 0;
      H[7] = (H[7] + h) >>> 0;
    }

    var hex = '';
    for (var n = 0; n < 8; n++) hex += ('00000000' + H[n].toString(16)).slice(-8);
    return hex;
  }

  var pendingCallbacks = [];
  var overlayNode = null;
  var stylesInjected = false;

  function hashInput(value) {
    return sha256Hex(AUTH_SALT + String(value == null ? '' : value) + AUTH_SUFFIX);
  }

  function readSession() {
    try {
      return JSON.parse(localStorage.getItem(AUTH_KEY) || 'null');
    } catch (error) {
      return null;
    }
  }

  function isAuthed() {
    var session = readSession();
    return !!(session && session.fp === AUTH_HASH && session.expiry && Date.now() < session.expiry);
  }

  function saveSession() {
    localStorage.setItem(AUTH_KEY, JSON.stringify({ v: AUTH_VERSION, fp: AUTH_HASH, expiry: Date.now() + AUTH_TTL }));
  }

  // Phiên cũ (24 giờ) còn hạn: nâng lên mốc 30 ngày mà không bắt nhập lại.
  function upgradeSessionIfNeeded() {
    var session = readSession();
    if (session && session.fp === AUTH_HASH && session.v !== AUTH_VERSION) saveSession();
  }

  function ensureStyles() {
    if (stylesInjected) return;
    stylesInjected = true;
    var style = document.createElement('style');
    style.id = 'f88AuthStyles';
    style.textContent = [
      'body.f88-auth-locked > *:not(#f88AuthOverlay) { visibility: hidden !important; }',
      'body.f88-auth-locked { overflow: hidden; }',
      '#f88AuthOverlay { position: fixed; inset: 0; z-index: 9999; display: none; align-items: center; justify-content: center; padding: 16px; background: #eef2f8; }',
      '#f88AuthOverlay.is-open { display: flex; }',
      '#f88AuthOverlay .f88-auth-card { width: 100%; max-width: 380px; background: #fff; border-radius: 18px; padding: 30px 24px; box-shadow: 0 22px 60px rgba(15, 23, 42, 0.22); text-align: center; font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }',
      '#f88AuthOverlay .f88-auth-title { font-size: 20px; font-weight: 800; color: #0b3d91; margin-bottom: 6px; }',
      '#f88AuthOverlay .f88-auth-sub { font-size: 13px; color: #64748b; margin-bottom: 18px; }',
      '#f88AuthOverlay .f88-auth-input { width: 100%; box-sizing: border-box; font-size: 20px; text-align: center; letter-spacing: 4px; padding: 10px 14px; border: 1.5px solid #cbd5e1; border-radius: 12px; outline: none; margin-bottom: 12px; }',
      '#f88AuthOverlay .f88-auth-input:focus { border-color: #2563eb; box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.18); }',
      '#f88AuthOverlay .f88-auth-button { width: 100%; padding: 11px 16px; font-size: 15px; font-weight: 800; color: #fff; background: #2563eb; border: 0; border-radius: 12px; cursor: pointer; }',
      '#f88AuthOverlay .f88-auth-button:active { transform: scale(0.99); }',
      '#f88AuthOverlay .f88-auth-error { display: none; color: #dc2626; font-size: 13px; font-weight: 600; margin-top: 10px; }',
      '#f88AuthOverlay .f88-auth-error.is-visible { display: block; }'
    ].join('\n');
    document.head.appendChild(style);
  }

  function hideError() {
    var errorNode = overlayNode ? overlayNode.querySelector('#f88AuthError') : null;
    if (errorNode) errorNode.classList.remove('is-visible');
  }

  function showError() {
    var errorNode = overlayNode ? overlayNode.querySelector('#f88AuthError') : null;
    if (errorNode) errorNode.classList.add('is-visible');
  }

  function buildOverlay() {
    if (overlayNode) return overlayNode;
    ensureStyles();
    overlayNode = document.createElement('div');
    overlayNode.id = 'f88AuthOverlay';
    overlayNode.innerHTML =
      '<div class="f88-auth-card">' +
        '<div class="f88-auth-title">🔐 BẢO MẬT HỆ THỐNG</div>' +
        '<div class="f88-auth-sub">Nhập mật khẩu một lần, dùng chung cho tất cả các trang.</div>' +
        '<input id="f88AuthInput" class="f88-auth-input" type="password" inputmode="numeric" autocomplete="current-password" placeholder="Nhập mật khẩu..." />' +
        '<button id="f88AuthSubmit" class="f88-auth-button" type="button">XÁC NHẬN</button>' +
        '<div id="f88AuthError" class="f88-auth-error">Mật khẩu không chính xác!</div>' +
      '</div>';
    document.body.appendChild(overlayNode);

    var input = overlayNode.querySelector('#f88AuthInput');
    var submit = overlayNode.querySelector('#f88AuthSubmit');
    if (submit) submit.addEventListener('click', function () { attemptLogin(input ? input.value : ''); });
    if (input) {
      input.addEventListener('keyup', function (event) {
        if (event.key === 'Enter') attemptLogin(input.value);
      });
    }
    return overlayNode;
  }

  function lock() {
    var node = buildOverlay();
    if (!document.body || !node) return;
    document.body.classList.add('f88-auth-locked');
    node.classList.add('is-open');
    var input = node.querySelector('#f88AuthInput');
    if (input) {
      input.value = '';
      setTimeout(function () { input.focus(); }, 60);
    }
    hideError();
  }

  function unlock() {
    if (overlayNode) overlayNode.classList.remove('is-open');
    if (document.body) document.body.classList.remove('f88-auth-locked');
  }

  function flushPending() {
    var callbacks = pendingCallbacks.slice();
    pendingCallbacks.length = 0;
    callbacks.forEach(function (callback) {
      setTimeout(callback, 0);
    });
  }

  function attemptLogin(value) {
    var typed = String(value == null ? '' : value).trim();
    if (!typed) {
      showError();
      return;
    }
    if (hashInput(typed) !== AUTH_HASH) {
      var input = overlayNode ? overlayNode.querySelector('#f88AuthInput') : null;
      if (input) {
        input.value = '';
        input.focus();
      }
      showError();
      return;
    }
    saveSession();
    unlock();
    hideError();
    if (typeof window.showToast === 'function') window.showToast('Đăng nhập thành công.', 'success');
    flushPending();
  }

  function whenReady(callback) {
    if (typeof callback !== 'function') return;
    if (isAuthed()) {
      upgradeSessionIfNeeded();
      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', function () { callback(); }, { once: true });
      } else {
        setTimeout(callback, 0);
      }
      return;
    }
    pendingCallbacks.push(callback);
    lock();
  }

  function logout() {
    localStorage.removeItem(AUTH_KEY);
    window.location.reload();
  }

  window.addEventListener('storage', function (event) {
    if (event.key !== AUTH_KEY) return;
    var locked = document.body && document.body.classList.contains('f88-auth-locked');
    if (!isAuthed() || locked) window.location.reload();
  });

  window.F88Auth = {
    isAuthed: isAuthed,
    whenReady: whenReady,
    lock: lock,
    logout: logout,
    hashInput: hashInput
  };
})();