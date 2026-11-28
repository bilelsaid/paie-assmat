// Comptes, côté appli (U1 phase 1). Spec : docs/specs/08-comptes-utilisateurs.md. Tests TU4, TU7 (stockage), D2, NFR-U1-2.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), path = require('path'), vm = require('vm'), crypto = require('crypto');
const assets = path.join(__dirname, '..', 'app', 'src', 'main', 'assets');
const read = (f) => fs.readFileSync(path.join(assets, f), 'utf8');

// Charge config.js + account.js dans un bac à sable navigateur minimal, avec un faux serveur.
function load(cfg, opts) {
  opts = opts || {};
  const store = {}, secrets = {}, calls = [];
  const win = {
    PAIE_CONFIG: cfg, TextEncoder, crypto: globalThis.crypto, btoa, setTimeout, clearTimeout, AbortController,
    Platform: { prefs: { get: (k) => (k in store ? store[k] : null), set: (k, v) => { store[k] = v; } },
      secret: opts.secret ? { available: true, save: async (k, v) => { secrets[k] = v; }, load: async (k) => secrets[k] || null, clear: async (k) => { delete secrets[k]; } } : null },
    fetch: async (url, init) => {
      const body = init.body ? JSON.parse(init.body) : {}; calls.push({ url, init, body });
      const r = (opts.reply || (() => ({ status: 200, json: {} })))(url, body, init);
      return { ok: r.status < 400, status: r.status, json: async () => r.json };
    }
  };
  win.window = win; win.globalThis = win;
  vm.createContext(win);
  vm.runInContext(read('config.js'), win);
  vm.runInContext(read('account.js'), win);
  return { A: win.Account, store, secrets, calls };
}

test('TU4 FR-U1-5 / LR-3 : 12 à 128 caractères, mots de passe courants refusés, phrases acceptées', () => {
  const { A } = load({ apiBase: '/v1' });
  assert.equal(A.checkPassword('abcdefgh123'), 'Au moins 12 caractères', '11 caractères');
  assert.equal(A.checkPassword('Pomme-Cerise7'), null, '13 caractères variés');
  assert.equal(A.checkPassword('x7Kp2mQw9zLb'), null, '12 caractères');
  assert.equal(A.checkPassword('a'.repeat(64) + 'B'.repeat(64)), null, '128 caractères');
  assert.equal(A.checkPassword('a'.repeat(65) + 'B'.repeat(64)), '128 caractères au plus', '129 caractères');
  for (const p of ['motdepasse123', 'MotDePasse123', 'azertyuiop123', '123456789012', 'aaaaaaaaaaaa', 'abcabcabcabc', 'abcdefghijkl', 'qsdfghjklmqs'])
    assert.equal(A.checkPassword(p), 'Mot de passe trop courant, choisis-en un autre', p);
  assert.equal(A.checkPassword('le chat dort sur le canapé'), null, 'phrase de passe avec espaces et accents');
  assert.equal(A.checkPassword('éléphant🐘rose!'), null, 'caractères Unicode comptés un par un');
  assert.equal(A.checkEmail(' Claire@Exemple.FR '), null);
  for (const e of ['', 'claire', 'claire@exemple', 'a b@exemple.fr']) assert.equal(A.checkEmail(e), 'Adresse e-mail invalide', e);
});

test('D2 / NFR-U1-2 : clé de connexion PBKDF2-SHA256 600 000 itérations, sel tiré de l\'e-mail', async () => {
  const { A } = load({ apiBase: '/v1', pbkdf2Iterations: 600000 });
  const pw = 'le chat dort sur le canapé';
  const t0 = Date.now();
  const k = await A.authKey(pw, ' Claire@Exemple.fr');
  const ms = Date.now() - t0;
  const salt = crypto.createHash('sha256').update('paie-assmat/auth/claire@exemple.fr').digest();
  const ref = crypto.pbkdf2Sync(Buffer.from(pw, 'utf8'), salt, 600000, 32, 'sha256').toString('base64url');
  assert.equal(k, ref, 'identique au calcul de référence');
  assert.match(k, /^[A-Za-z0-9_-]{43}$/, 'format attendu par le serveur');
  assert.notEqual(await A.authKey(pw, 'autre@exemple.fr'), k, 'sel propre à chaque adresse');
  assert.ok(ms < 5000, 'dérivation ' + ms + ' ms sur ce poste (cible téléphone : TU21, manuel)');
});

test('TU7 FR-U1-8 : sans « Rester connecté », rien n\'est gardé ; avec, ni mot de passe ni clé', async () => {
  const pw = 'le chat dort sur le canapé';
  const reply = (url) => url.endsWith('/login') ? { status: 200, json: { access: 'A'.repeat(43), accessExpiresIn: 900, refresh: 'R'.repeat(43), email: 'c@exemple.fr', encSalt: 's' } } : { status: 204 };
  const a = load({ apiBase: '/v1' }, { secret: true, reply });
  await a.A.login('c@exemple.fr', pw, false);
  assert.equal(a.calls[0].body.remember, false);
  assert.deepEqual(a.store, {}, 'aucune préférence'); assert.deepEqual(a.secrets, {}, 'aucun secret');
  assert.equal(a.A.restored(), null);
  assert.ok(!JSON.stringify(a.calls).includes(pw), 'le mot de passe ne part pas au serveur');

  const b = load({ apiBase: '/v1' }, { secret: true, reply });
  await b.A.login('c@exemple.fr', pw, true);
  assert.equal(b.calls[0].body.remember, true);
  assert.equal(b.A.restored(), 'c@exemple.fr', 'session retrouvée au redémarrage, sans réseau');
  assert.equal(b.secrets.refresh, 'R'.repeat(43), 'jeton dans le coffre (Keystore)');
  const all = JSON.stringify(b.store) + JSON.stringify(b.secrets);
  assert.ok(!all.includes(pw) && !all.includes(b.calls[0].body.authKey), 'ni mot de passe ni clé de connexion stockés');
  assert.ok(!JSON.stringify(b.store).includes('R'.repeat(43)), 'jeton hors des préférences en clair');
  await b.A.logout();
  assert.deepEqual(b.secrets, {}); assert.equal(b.A.restored(), null, 'déconnexion : tout est oublié');

  // Sans coffre et sans cookie web, « Rester connecté » n'est pas proposé et n'est pas demandé au serveur.
  const c = load({ apiBase: '/v1' }, { reply });
  assert.equal(c.A.canRemember(), false);
  await c.A.login('c@exemple.fr', pw, true);
  assert.equal(c.calls[0].body.remember, false);
  assert.equal(load({ apiBase: '/v1', webCookie: true }, { reply }).A.canRemember(), true, 'web : cookie HttpOnly');
});

test('FR-U1-7 : erreurs du serveur transmises telles quelles, réseau absent signalé', async () => {
  const a = load({ apiBase: '/v1' }, { reply: () => ({ status: 429, json: { code: 'trop_essais', message: 'Trop d\'essais, réessaie dans 2 min', retryAfter: 120 } }) });
  await assert.rejects(a.A.login('c@exemple.fr', 'le chat dort sur le canapé', false), (e) => e.code === 'trop_essais' && e.retryAfter === 120 && /2 min/.test(e.message));
  const c =load({ apiBase: '/v1' }, { reply: () => { throw new Error('offline'); } });
  await assert.rejects(c.A.signup('c@exemple.fr'), (e) => e.code === 'reseau');
});

test('Drapeau : apiBase vide = comptes désactivés ; CSP cohérente avec l\'adresse de l\'API', () => {
  const { A } = load({ apiBase: '' });
  assert.equal(A.enabled(), false);
  const win = {}; win.window = win; vm.createContext(win); vm.runInContext(read('config.js'), win);
  const api = win.PAIE_CONFIG.apiBase;
  const csp = (read('index.html').match(/Content-Security-Policy" content="([^"]+)"/) || [])[1];
  assert.ok(csp && /default-src 'self'/.test(csp), 'CSP présente');
  if (/^https:\/\//.test(api)) assert.ok(new RegExp('connect-src [^;]*' + new URL(api).origin.replace(/\./g, '\\.')).test(csp), 'connect-src doit autoriser ' + api);
  else assert.ok(api === '' || api.startsWith('/'), 'API sur la même origine ou désactivée');
  assert.ok(!/unsafe-eval|wasm-unsafe-eval/.test(csp), 'D3 : pas d\'évaluation dynamique');
});

test('Chargement et hors ligne : config.js et account.js chargés avant app.js, pré-cachés ; l\'API jamais mise en cache', () => {
  const html = read('index.html');
  const pos = (s) => html.indexOf('<script src="' + s + '"></script>');
  assert.ok(pos('config.js') > 0 && pos('config.js') < pos('account.js') && pos('account.js') < pos('app.js') && pos('platform.js') < pos('account.js'));
  const sw = read('sw.js');
  assert.ok(/'config\.js'/.test(sw) && /'account\.js'/.test(sw), 'pré-cache');
  assert.ok(/\/v1\//.test(sw), 'le service worker laisse passer l\'API');
});

test('Coffre Android : le pont expose secretSave, secretLoad, secretClear (Keystore)', () => {
  const java = fs.readFileSync(path.join(__dirname, '..', 'app', 'src', 'main', 'java', 'com', 'bilel', 'paieassmat', 'MainActivity.java'), 'utf8');
  for (const m of ['secretSave', 'secretLoad', 'secretClear']) assert.ok(new RegExp('@JavascriptInterface\\s+public \\w+ ' + m + '\\(').test(java), m);
  assert.ok(/AndroidKeyStore/.test(java) && /AES\/GCM\/NoPadding/.test(java), 'clé AES-GCM dans le Keystore');
  const plat = read('platform.js');
  assert.ok(/secretSave/.test(plat) && /P\.secret/.test(plat));
});

test('Activation cohérente : adresse d\'API ⇔ permission INTERNET Android ; sans adresse, aucune permission réseau (spec 02 FR-8)', () => {
  const win = {}; win.window = win; vm.createContext(win); vm.runInContext(read('config.js'), win);
  const manifest = fs.readFileSync(path.join(__dirname, '..', 'app', 'src', 'main', 'AndroidManifest.xml'), 'utf8');
  const internet = /android\.permission\.INTERNET/.test(manifest);
  if (win.PAIE_CONFIG.apiBase) assert.ok(internet, 'comptes activés : ajouter <uses-permission android:name="android.permission.INTERNET"/>');
  else assert.ok(!internet, 'comptes désactivés : pas de permission réseau');
});
