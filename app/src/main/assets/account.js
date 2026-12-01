/* Comptes : clés, règles du mot de passe, appels à l'API, session (spec docs/specs/08-comptes-utilisateurs.md, phase 1).
   Le mot de passe ne quitte jamais l'appareil : il en dérive une clé de connexion (PBKDF2-SHA256, 600 000 itérations, D2/D3),
   seule envoyée au serveur. Rien n'est enregistré si « Rester connecté » n'est pas coché (FR-U1-8) ; le mot de passe jamais. */
(function (root) {
  'use strict';
  var CFG = root.PAIE_CONFIG || {};
  var enc = new TextEncoder();

  // LR-3 : mots de passe courants d'au moins 12 caractères (les plus courts sont déjà refusés par la longueur).
  var COMMON = ['motdepasse123', 'motdepasse1234', 'motdepasse!123', 'azertyuiop123', 'azertyuiopqsd', 'azertyuiop1234', 'qwertyuiop123', 'qwertyuiop1234',
    '123456789012', '1234567890123', '12345678910111213', '098765432112', '111111111111', '000000000000', '123123123123', 'abcdefghijkl', 'abcdef123456',
    'password1234', 'password12345', 'passwordpassword', 'iloveyou1234', 'jetaime123456', 'jetaimejetaime', 'soleil123456', 'bonjour123456', 'doudou123456',
    'chouchou1234', 'marseille1313', 'parisparis123', 'football1234', 'liverpool1234', 'princesse123', 'nicolas12345', 'motdepassemotdepasse',
    'assistantematernelle', 'paieassmat123', 'paie-assmat-123', 'pajemploi123', 'pajemploi2026', 'qazwsxedcrfv', '1q2w3e4r5t6y', 'a1b2c3d4e5f6',
    'azerty123456', 'azertyazerty', 'qwerty123456', 'qwertyqwerty', 'loveyou12345', 'monmotdepasse', 'monmotdepasse1', 'changeme1234', 'bienvenue123',
    'bienvenue1234', 'admin1234567', 'administrateur', 'utilisateur123', 'superman1234', 'chocolat1234', 'nounou123456', 'bebe12345678', 'maman1234567'];
  function sequential(s) {
    var rows = ['abcdefghijklmnopqrstuvwxyz', '0123456789', 'azertyuiop', 'qsdfghjklm', 'wxcvbn', 'qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
    return rows.some(function (r) { return (r + r).indexOf(s) >= 0 || (r + r).split('').reverse().join('').indexOf(s) >= 0; });
  }
  function checkPassword(pw) {
    var n = Array.from(pw || '').length, low = String(pw || '').toLowerCase();
    if (n < 12) return 'Au moins 12 caractères';
    if (n > 128) return '128 caractères au plus';
    if (COMMON.indexOf(low) >= 0 || /^(.)\1+$/.test(low) || /^(.{1,4})\1+$/.test(low) || sequential(low)) return 'Mot de passe trop courant, choisis-en un autre';
    return null;
  }
  var EMAIL = /^[^\s@]{1,64}@[^\s@.]+(\.[^\s@.]+)*\.[^\s@.]{2,}$/;
  var normEmail = function (e) { return String(e || '').trim().toLowerCase(); };
  var checkEmail = function (e) { e = normEmail(e); return e && e.length <= 254 && EMAIL.test(e) ? null : 'Adresse e-mail invalide'; };

  function b64url(buf) { var s = '', b = new Uint8Array(buf); for (var i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  // D2 : clé de connexion = PBKDF2(mot de passe, sel = SHA-256("paie-assmat/auth/" + e-mail en minuscules)).
  async function authKey(password, email) {
    var salt = await crypto.subtle.digest('SHA-256', enc.encode('paie-assmat/auth/' + normEmail(email)));
    var base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
    var bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: salt, iterations: CFG.pbkdf2Iterations || 600000 }, base, 256);
    return b64url(bits);
  }

  // ---- session ----
  var Plat = function () { return root.Platform || {}; };
  var access = null, accessExp = 0, email = null;
  function secret() { var s = Plat().secret; return s && s.available ? s : null; }
  function canRemember() { return !!(secret() || CFG.webCookie); }
  function saved() { try { return JSON.parse(Plat().prefs.get('account') || 'null'); } catch (e) { return null; } }
  function save(v) { Plat().prefs.set('account', v ? JSON.stringify(v) : ''); }

  function err(code, message, extra) { var e = new Error(message); e.code = code; if (extra) Object.assign(e, extra); return e; }
  async function call(method, path, body, token) {
    var ctl = root.AbortController ? new AbortController() : null, timer = ctl && setTimeout(function () { ctl.abort(); }, 15000);
    var r;
    try {
      r = await fetch(CFG.apiBase + path, { method: method, headers: Object.assign({ 'Content-Type': 'application/json' }, token ? { Authorization: 'Bearer ' + token } : {}),
        body: body === undefined ? undefined : JSON.stringify(body), credentials: CFG.webCookie ? 'include' : 'omit', signal: ctl ? ctl.signal : undefined });
    } catch (e) { throw err('reseau', 'Pas de connexion. Réessaie quand le réseau revient.'); }
    finally { if (timer) clearTimeout(timer); }
    var json = null; try { json = r.status === 204 ? null : await r.json(); } catch (e) { /* vide */ }
    if (!r.ok) throw err((json && json.code) || 'erreur', (json && json.message) || 'Erreur du serveur, réessaie plus tard.', { status: r.status, retryAfter: json && json.retryAfter });
    return json || {};
  }
  function keep(out, remember) {
    access = out.access; accessExp = Date.now() + (out.accessExpiresIn || 900) * 1000 - 30000; email = out.email || email;
    if (remember) { save({ email: email, remember: true }); if (out.refresh && secret()) return secret().save('refresh', out.refresh); }
    return Promise.resolve();
  }
  async function refresh() {
    var s = secret(), t = s ? await s.load('refresh') : null;
    if (!t && !CFG.webCookie) throw err('session', 'Session expirée, reconnecte-toi.');
    var out = await call('POST', '/refresh', t ? { refresh: t } : {});
    await keep(out, true);
    return out;
  }
  async function token() {
    if (access && Date.now() < accessExp) return access;
    if (saved()) { await refresh(); return access; }
    throw err('session', 'Session expirée, reconnecte-toi.');
  }
  async function clear() { access = null; accessExp = 0; email = null; save(null); var s = secret(); if (s) await s.clear('refresh'); }

  var A = {
    enabled: function () { return !!CFG.apiBase; },
    canRemember: canRemember,
    checkPassword: checkPassword,
    checkEmail: checkEmail,
    normEmail: normEmail,
    authKey: authKey,
    // Session gardée sur l'appareil (« Rester connecté ») : l'appli démarre sans réseau (FR-U1-1).
    restored: function () { var s = saved(); return s && s.remember ? s.email : null; },
    email: function () { return email || (saved() || {}).email || null; },
    connected: function () { return !!(access || saved()); },
    // Au démarrage : renouvelle la session en arrière-plan ; false = session refusée par le serveur (déconnecté).
    revalidate: async function () {
      if (!saved()) return true;
      try { await refresh(); return true; } catch (e) { if (e.code === 'session') { await clear(); return false; } return true; }
    },
    signup: function (e) { return call('POST', '/signup', { email: normEmail(e) }); },
    tokenInfo: function (t, kind) { return call('POST', '/token-info', { token: t, kind: kind }); },
    activate: async function (t, e, pw) { return call('POST', '/activate', { token: t, authKey: await authKey(pw, e) }); },
    login: async function (e, pw, remember) {
      remember = !!remember && canRemember();
      var out = await call('POST', '/login', { email: normEmail(e), authKey: await authKey(pw, e), remember: remember });
      await keep(out, remember);
      return { email: out.email };
    },
    forgot: function (e) { return call('POST', '/password/forgot', { email: normEmail(e) }); },
    reset: async function (t, e, pw) { return call('POST', '/password/reset', { token: t, authKey: await authKey(pw, e) }); },
    // Le mot de passe actuel est exigé : une session expirée est rouverte avec lui.
    changePassword: async function (oldPw, newPw) {
      var e = A.email(), tk; try { tk = await token(); } catch (x) { await A.login(e, oldPw, !!saved()); tk = access; }
      return call('POST', '/password/change', { oldAuthKey: await authKey(oldPw, e), newAuthKey: await authKey(newPw, e) }, tk);
    },
    deleteAccount: async function (pw) {
      var e = A.email(), tk; try { tk = await token(); } catch (x) { await A.login(e, pw, false); tk = access; }
      await call('DELETE', '/account', { authKey: await authKey(pw, e) }, tk);
      await clear();
    },
    deleteRequest: function (e) { return call('POST', '/account/delete-request', { email: normEmail(e) }); },
    deleteConfirm: function (t) { return call('POST', '/account/delete-confirm', { token: t }); },
    logout: async function () {
      var s = secret(), t = s ? await s.load('refresh') : null;
      try { await call('POST', '/logout', t ? { refresh: t } : {}, access || undefined); } catch (e) { /* hors ligne : on oublie la session ici */ }
      await clear();
    },
    logoutAll: async function () { await call('POST', '/logout-all', {}, await token()); await clear(); }
  };
  root.Account = A;
})(typeof window !== 'undefined' ? window : globalThis);
