// API des comptes, phase 1 (spec docs/specs/08-comptes-utilisateurs.md). Base : PGlite (PostgreSQL embarqué).
// Tests : TU1, TU2, TU5, TU6, TU8, TU17, TU18, TU19, plus FR-U1-15 (réinitialisation) et NFR-U1-9 (en-têtes).
const test = require('node:test');
const assert = require('node:assert');
const http = require('http');
const crypto = require('crypto');
const { PGlite } = require('@electric-sql/pglite');
const { migrate } = require('../src/db');
const { memoryMailer } = require('../src/mailer');
const { createApp } = require('../src/app');

const key = () => crypto.randomBytes(32).toString('base64url');
const H = 3600e3;

const open = [];
test.after(async () => { for (const c of open) await c().catch(() => {}); });

async function setup(over) {
  const pg = new PGlite();
  const db = { query: (s, p) => pg.query(s, p) };
  await migrate(db);
  const mailer = memoryMailer();
  const clock = { t: Date.parse('2026-12-01T10:00:00Z') };
  const app = createApp(Object.assign({ db, mailer, now: () => new Date(clock.t),
    config: { webBase: 'https://app.exemple.test', allowedOrigins: ['https://app.exemple.test', 'https://app.local'], webOrigin: 'https://app.exemple.test', trustProxy: true } }, over));
  const srv = http.createServer(app.handler);
  await new Promise(r => srv.listen(0, r));
  const base = 'http://127.0.0.1:' + srv.address().port + '/v1';
  let ip = 1;
  const call = async (method, p, body, headers) => {
    const r = await fetch(base + p, { method, headers: Object.assign({ 'content-type': 'application/json', 'x-forwarded-for': '10.0.0.' + ip }, headers || {}), body: body === undefined ? undefined : JSON.stringify(body) });
    const txt = await r.text(); let json = null; try { json = txt ? JSON.parse(txt) : null; } catch (e) { /* texte */ }
    return { status: r.status, json, headers: r.headers };
  };
  const link = (email) => { const m = mailer.last(email); return m && (m.text.match(/#([A-Za-z0-9_-]{43})/) || [])[1]; };
  // Compte actif prêt à l'emploi.
  const account = async (email, k) => {
    k = k || key();
    assert.equal((await call('POST', '/signup', { email })).status, 202); await app.idle();
    assert.equal((await call('POST', '/activate', { token: link(email), authKey: k })).status, 204);
    return k;
  };
  let closed = false;
  const close = async () => { if (closed) return; closed = true; await app.idle(); await new Promise(r => { srv.close(r); srv.closeAllConnections(); }); await pg.close(); };
  open.push(close);
  return { db, mailer, clock, app, call, link, account, setIp: (n) => { ip = n; }, close };
}

test('TU1 FR-U1-3 / LR-6 : inscription d\'une adresse connue ou inconnue, même réponse', async () => {
  const s = await setup();
  await s.account('connue@exemple.fr');
  s.clock.t += 61e3;   // le renvoi est limité à 1 par minute
  const a = await s.call('POST', '/signup', { email: 'connue@exemple.fr' });
  const b = await s.call('POST', '/signup', { email: 'inconnue@exemple.fr' });
  assert.equal(a.status, 202); assert.equal(b.status, 202);
  assert.deepEqual(a.json, b.json, 'même corps');
  await s.app.idle();
  assert.match(s.mailer.last('connue@exemple.fr').subject, /déjà un compte/);
  assert.match(s.mailer.last('inconnue@exemple.fr').subject, /active ton compte/);
  // Durée : le travail (base, e-mail) se fait après la réponse ; écart médian < 50 ms sur 20 essais.
  let n = 20;
  const ms = async (email) => { s.setIp(n++); const t = process.hrtime.bigint();await s.call('POST', '/signup', { email }); return Number(process.hrtime.bigint() - t) / 1e6; };
  const A = [], B = [];
  for (let i = 0; i < 20; i++) { A.push(await ms('connue@exemple.fr')); B.push(await ms('x' + i + '@exemple.fr')); }
  const med = (v) => v.sort((x, y) => x - y)[10];
  assert.ok(Math.abs(med(A) - med(B)) < 50, 'écart médian ' + Math.abs(med(A) - med(B)) + ' ms');
  await s.app.idle(); await s.close();
});

test('FR-U1-2 : adresse e-mail invalide refusée', async () => {
  const s = await setup();
  for (const email of ['', 'pas-un-email', 'a@b', 'x'.repeat(250) + '@exemple.fr']) assert.equal((await s.call('POST', '/signup', { email })).status, 400, email);
  assert.equal((await s.call('POST', '/signup', { email: 'Claire.Martin@Exemple.FR ' })).status, 202);
  await s.app.idle();
  assert.ok(s.mailer.last('claire.martin@exemple.fr'), 'adresse normalisée en minuscules, sans espaces');
  await s.close();
});

test('TU2 FR-U1-4 / NFR-U1-8 : lien d\'activation à usage unique, 24 h, le nouveau annule l\'ancien', async () => {
  const s = await setup();
  await s.call('POST', '/signup', { email: 'a@exemple.fr' }); await s.app.idle();
  const t1 = s.link('a@exemple.fr');
  s.clock.t += 61e3; // « Renvoyer le lien » au plus 1 par minute
  await s.call('POST', '/signup', { email: 'a@exemple.fr' }); await s.app.idle();
  const t2 = s.link('a@exemple.fr');
  assert.notEqual(t1, t2);
  assert.equal((await s.call('POST', '/token-info', { token: t1, kind: 'activate' })).status, 410, 'ancien lien sans information');
  const info = await s.call('POST', '/token-info', { token: t2, kind: 'activate' });
  assert.equal(info.status, 200); assert.equal(info.json.email, 'a@exemple.fr');
  assert.equal((await s.call('POST', '/token-info', { token: t2, kind: 'reset' })).status, 410, 'le type de lien compte');
  assert.equal((await s.call('POST', '/token-info', { token: t2, kind: 'access' })).status, 400);
  assert.equal((await s.call('POST', '/activate', { token: t1, authKey: key() })).status, 410, 'ancien lien annulé');
  assert.equal((await s.call('POST', '/activate', { token: t2, authKey: key() })).status, 204);
  assert.equal((await s.call('POST', '/activate', { token: t2, authKey: key() })).status, 410, 'lien déjà utilisé');
  // Expiration à 24 h
  await s.call('POST', '/signup', { email: 'b@exemple.fr' }); await s.app.idle();
  const t3 = s.link('b@exemple.fr');
  s.clock.t += 24 * H + 60e3;
  const r = await s.call('POST', '/activate', { token: t3, authKey: key() });
  assert.equal(r.status, 410); assert.equal(r.json.code, 'lien_invalide');
  // Renvoi limité : un second envoi en moins d'une minute n'envoie rien
  await s.call('POST', '/signup', { email: 'c@exemple.fr' }); await s.app.idle();
  const n = s.mailer.sent.length;
  await s.call('POST', '/signup', { email: 'c@exemple.fr' }); await s.app.idle();
  assert.equal(s.mailer.sent.length, n, 'pas de second e-mail en moins d\'une minute');
  await s.close();
});

test('TU5 D2 / LR-1 : la base ne garde que l\'empreinte Argon2id de la clé de connexion', async () => {
  const s = await setup();
  const k = await s.account('d@exemple.fr');
  const rows = (await s.db.query('SELECT * FROM accounts')).rows;
  assert.equal(rows.length, 1);
  assert.match(rows[0].auth_hash, /^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
  const dump = JSON.stringify((await s.db.query('SELECT * FROM accounts')).rows) + JSON.stringify((await s.db.query('SELECT * FROM tokens')).rows) + JSON.stringify((await s.db.query('SELECT * FROM audit')).rows);
  assert.ok(!dump.includes(k), 'clé de connexion absente en clair');
  assert.ok(!dump.includes(s.mailer.last('d@exemple.fr') && s.link('d@exemple.fr')), 'jeton absent en clair');
  assert.equal(rows[0].status, 'active');
  assert.ok(rows[0].enc_salt.length >= 22, 'sel de chiffrement de 128 bits');
  await s.close();
});

test('FR-U1-6 / FR-U1-8 : connexion, jeton d\'accès, rester connecté seulement si demandé', async () => {
  const s = await setup();
  const k = await s.account('e@exemple.fr');
  const a = await s.call('POST', '/login', { email: 'e@exemple.fr', authKey: k, remember: false });
  assert.equal(a.status, 200); assert.ok(a.json.access && !a.json.refresh && a.json.encSalt && a.json.email === 'e@exemple.fr');
  assert.equal(a.json.accessExpiresIn, 900);
  const me = await s.call('GET', '/me', undefined, { authorization: 'Bearer ' + a.json.access });
  assert.equal(me.status, 200); assert.equal(me.json.email, 'e@exemple.fr');
  s.clock.t += 15 * 60e3 + 1e3;
  assert.equal((await s.call('GET', '/me', undefined, { authorization: 'Bearer ' + a.json.access })).status, 401, 'accès expiré après 15 min');
  const b = await s.call('POST', '/login', { email: 'e@exemple.fr', authKey: k, remember: true });
  assert.ok(b.json.refresh, 'jeton de renouvellement si rester connecté');
  // Compte non activé : même refus qu'un mauvais mot de passe
  await s.call('POST', '/signup', { email: 'pending@exemple.fr' }); await s.app.idle();
  const p = await s.call('POST', '/login', { email: 'pending@exemple.fr', authKey: key() });
  assert.equal(p.status, 401); assert.equal(p.json.message, 'E-mail ou mot de passe incorrect');
  await s.close();
});

test('FR-U1-8 / Q3 : origine web configurée, le jeton de renouvellement part en cookie HttpOnly', async () => {
  const s = await setup();
  const k = await s.account('w@exemple.fr');
  const r = await s.call('POST', '/login', { email: 'w@exemple.fr', authKey: k, remember: true }, { origin: 'https://app.exemple.test' });
  assert.equal(r.status, 200); assert.ok(!r.json.refresh, 'pas de jeton dans le corps');
  const c = r.headers.get('set-cookie'); assert.match(c, /HttpOnly/); assert.match(c, /Secure/); assert.match(c, /SameSite=Strict/); assert.match(c, /Path=\/v1\//);
  assert.equal(r.headers.get('access-control-allow-origin'), 'https://app.exemple.test');
  const ck = c.split(';')[0];
  const f = await s.call('POST', '/refresh', {}, { origin: 'https://app.exemple.test', cookie: ck });
  assert.equal(f.status, 200); assert.ok(f.json.access);
  const x = await s.call('POST', '/login', { email: 'w@exemple.fr', authKey: k }, { origin: 'https://inconnu.test' });
  assert.equal(x.headers.get('access-control-allow-origin'), null, 'origine inconnue non autorisée');
  await s.close();
});

test('TU6 FR-U1-7 / NFR-U1-7 : limites d\'essais par compte et par IP', async () => {
  const s = await setup();
  const k = await s.account('f@exemple.fr');
  let r;
  for (let i = 1; i <= 5; i++) { s.setIp(100 + i); r = await s.call('POST', '/login', { email: 'f@exemple.fr', authKey: key() }); }
  assert.equal(r.status, 401, 'le 5e échec est encore un refus simple');
  s.setIp(120); r = await s.call('POST', '/login', { email: 'f@exemple.fr', authKey: k });
  assert.equal(r.status, 429, 'après 5 échecs, même le bon mot de passe attend'); assert.ok(r.json.retryAfter >= 60, 'délai ' + r.json.retryAfter);
  assert.match(r.json.message, /Trop d'essais, réessaie dans \d+ min/);
  s.clock.t += r.json.retryAfter * 1e3;
  r = await s.call('POST', '/login', { email: 'f@exemple.fr', authKey: key() }); assert.equal(r.status, 401);
  r = await s.call('POST', '/login', { email: 'f@exemple.fr', authKey: k }); assert.equal(r.status, 429);
  const d2 = r.json.retryAfter; assert.ok(d2 >= 2 * 60, 'délai doublé : ' + d2);
  // 25 essais au plus par 24 h et par compte
  const s2 = await setup(); const k2 = await s2.account('g@exemple.fr');
  let fails = 0, ipn = 1000;
  while (fails < 25) { s2.setIp(ipn++); const x = await s2.call('POST', '/login', { email: 'g@exemple.fr', authKey: key() }); if (x.status === 429) s2.clock.t += x.json.retryAfter * 1e3; else { assert.equal(x.status, 401); fails++; } }
  const elapsed = s2.clock.t - Date.parse('2026-12-01T10:00:00Z');
  assert.ok(elapsed < 24 * H, '25 essais tiennent en moins de 24 h (' + Math.round(elapsed / H) + ' h)');
  s2.clock.t += H + 1e3; s2.setIp(99);
  r = await s2.call('POST', '/login', { email: 'g@exemple.fr', authKey: k2 });
  assert.equal(r.status, 429, '26e essai en 24 h refusé, même avec le bon mot de passe');
  s2.clock.t += 24 * H;
  r = await s2.call('POST', '/login', { email: 'g@exemple.fr', authKey: k2 }); assert.equal(r.status, 200, 'nouvelle fenêtre de 24 h');
  // 10 connexions par IP et par heure
  const s3 = await setup(); const k3 = await s3.account('h@exemple.fr');
  s3.setIp(7);
  for (let i = 0; i < 10; i++) assert.equal((await s3.call('POST', '/login', { email: 'h@exemple.fr', authKey: k3 })).status, 200);
  r = await s3.call('POST', '/login', { email: 'h@exemple.fr', authKey: k3 }); assert.equal(r.status, 429, '11e connexion par IP en 1 h');
  // 5 inscriptions par IP et par heure
  s3.setIp(8);
  for (let i = 0; i < 5; i++) assert.equal((await s3.call('POST', '/signup', { email: 'n' + i + '@exemple.fr' })).status, 202);
  assert.equal((await s3.call('POST', '/signup', { email: 'n9@exemple.fr' })).status, 429);
  await s3.app.idle(); await s.close(); await s2.close(); await s3.close();
});

test('TU8 NFR-U1-8 : jeton de renouvellement tournant, réutilisation = famille révoquée', async () => {
  const s = await setup();
  const k = await s.account('i@exemple.fr');
  const l = await s.call('POST', '/login', { email: 'i@exemple.fr', authKey: k, remember: true });
  const r1 = await s.call('POST', '/refresh', { refresh: l.json.refresh });
  assert.equal(r1.status, 200); assert.ok(r1.json.refresh && r1.json.refresh !== l.json.refresh);
  assert.equal((await s.call('POST', '/refresh', { refresh: l.json.refresh })).status, 401, 'ancien jeton réutilisé');
  assert.equal((await s.call('POST', '/refresh', { refresh: r1.json.refresh })).status, 401, 'toute la famille est révoquée');
  // 30 jours glissants
  const l2 = await s.call('POST', '/login', { email: 'i@exemple.fr', authKey: k, remember: true });
  s.clock.t += 29 * 24 * H; const r2 = await s.call('POST', '/refresh', { refresh: l2.json.refresh }); assert.equal(r2.status, 200);
  s.clock.t += 29 * 24 * H; const r3 = await s.call('POST', '/refresh', { refresh: r2.json.refresh }); assert.equal(r3.status, 200, 'glissant');
  s.clock.t += 31 * 24 * H; assert.equal((await s.call('POST', '/refresh', { refresh: r3.json.refresh })).status, 401, 'expiré après 30 jours sans usage');
  await s.close();
});

test('FR-U1-17 : se déconnecter, se déconnecter de tous les appareils', async () => {
  const s = await setup();
  const k = await s.account('j@exemple.fr');
  const a = await s.call('POST', '/login', { email: 'j@exemple.fr', authKey: k, remember: true });
  const b = await s.call('POST', '/login', { email: 'j@exemple.fr', authKey: k, remember: true });
  assert.equal((await s.call('POST', '/logout', { refresh: a.json.refresh }, { authorization: 'Bearer ' + a.json.access })).status, 204);
  assert.equal((await s.call('GET', '/me', undefined, { authorization: 'Bearer ' + a.json.access })).status, 401);
  assert.equal((await s.call('POST', '/refresh', { refresh: a.json.refresh })).status, 401);
  assert.equal((await s.call('GET', '/me', undefined, { authorization: 'Bearer ' + b.json.access })).status, 200, 'l\'autre appareil reste connecté');
  assert.equal((await s.call('POST', '/logout-all', {}, { authorization: 'Bearer ' + b.json.access })).status, 204);
  assert.equal((await s.call('POST', '/refresh', { refresh: b.json.refresh })).status, 401);
  assert.equal((await s.call('GET', '/me', undefined, { authorization: 'Bearer ' + b.json.access })).status, 401);
  await s.close();
});

test('TU17 FR-U1-17 : changer le mot de passe, l\'ancien est refusé, e-mail d\'information', async () => {
  const s = await setup();
  const k = await s.account('k@exemple.fr'), k2 = key();
  const a = await s.call('POST', '/login', { email: 'k@exemple.fr', authKey: k });
  const auth = { authorization: 'Bearer ' + a.json.access };
  assert.equal((await s.call('POST', '/password/change', { oldAuthKey: key(), newAuthKey: k2 }, auth)).status, 401, 'ancien mot de passe faux');
  assert.equal((await s.call('POST', '/password/change', { oldAuthKey: k, newAuthKey: k2 }, auth)).status, 204);
  await s.app.idle();
  assert.match(s.mailer.last('k@exemple.fr').subject, /mot de passe a changé/);
  assert.equal((await s.call('POST', '/login', { email: 'k@exemple.fr', authKey: k })).status, 401);
  assert.equal((await s.call('POST', '/login', { email: 'k@exemple.fr', authKey: k2 })).status, 200);
  await s.close();
});

test('FR-U1-15 / LR-6 : mot de passe oublié, lien 1 h, sessions fermées', async () => {
  const s = await setup();
  const k = await s.account('l@exemple.fr');
  const a = await s.call('POST', '/login', { email: 'l@exemple.fr', authKey: k, remember: true });
  const x = await s.call('POST', '/password/forgot', { email: 'l@exemple.fr' });
  const y = await s.call('POST', '/password/forgot', { email: 'personne@exemple.fr' });
  assert.equal(x.status, 202); assert.deepEqual(x.json, y.json, 'même réponse');
  await s.app.idle();
  assert.equal(s.mailer.last('personne@exemple.fr'), undefined, 'aucun e-mail vers une adresse sans compte');
  const t = s.link('l@exemple.fr'), k2 = key();
  s.clock.t += H + 1e3;
  assert.equal((await s.call('POST', '/password/reset', { token: t, authKey: k2 })).status, 410, 'lien expiré après 1 h');
  await s.call('POST', '/password/forgot', { email: 'l@exemple.fr' }); await s.app.idle();
  const t2 = s.link('l@exemple.fr');
  assert.equal((await s.call('POST', '/password/reset', { token: t2, authKey: k2 })).status, 204);
  assert.equal((await s.call('POST', '/password/reset', { token: t2, authKey: key() })).status, 410, 'usage unique');
  assert.equal((await s.call('POST', '/refresh', { refresh: a.json.refresh })).status, 401, 'sessions fermées');
  assert.equal((await s.call('POST', '/login', { email: 'l@exemple.fr', authKey: k2 })).status, 200);
  await s.close();
});

test('TU18 FR-U1-18 / LR-9 : suppression du compte dans l\'appli et par le lien web', async () => {
  const s = await setup();
  const k = await s.account('m@exemple.fr');
  const a = await s.call('POST', '/login', { email: 'm@exemple.fr', authKey: k, remember: true });
  const auth = { authorization: 'Bearer ' + a.json.access };
  assert.equal((await s.call('DELETE', '/account', { authKey: key() }, auth)).status, 401, 'mot de passe exigé');
  assert.equal((await s.call('DELETE', '/account', { authKey: k }, auth)).status, 204);
  for (const t of ['accounts', 'tokens']) assert.equal((await s.db.query('SELECT count(*)::int n FROM ' + t)).rows[0].n, 0, t);
  assert.equal((await s.call('POST', '/signup', { email: 'm@exemple.fr' })).status, 202); await s.app.idle();
  assert.match(s.mailer.last('m@exemple.fr').subject, /active ton compte/, 'adresse de nouveau libre');
  // Par le web : demande par e-mail, puis confirmation par le lien
  const s2 = await setup(); await s2.account('n@exemple.fr');
  const q = await s2.call('POST', '/account/delete-request', { email: 'n@exemple.fr' });
  const q2 = await s2.call('POST', '/account/delete-request', { email: 'zz@exemple.fr' });
  assert.equal(q.status, 202); assert.deepEqual(q.json, q2.json);
  await s2.app.idle();
  const m = s2.mailer.last('n@exemple.fr'); assert.match(m.text, /https:\/\/app\.exemple\.test\/supprimer-mon-compte#/);
  assert.equal((await s2.call('POST', '/account/delete-confirm', { token: s2.link('n@exemple.fr') })).status, 204);
  assert.equal((await s2.db.query('SELECT count(*)::int n FROM accounts')).rows[0].n, 0);
  await s2.app.idle(); assert.match(s2.mailer.last('n@exemple.fr').subject, /compte est supprimé/);
  await s.close(); await s2.close();
});

test('TU19 : un jeton ne donne accès qu\'à son propre compte', async () => {
  const s = await setup();
  const ka = await s.account('a1@exemple.fr'), kb = await s.account('b1@exemple.fr');
  const a = await s.call('POST', '/login', { email: 'a1@exemple.fr', authKey: ka });
  const me = await s.call('GET', '/me?email=b1@exemple.fr', undefined, { authorization: 'Bearer ' + a.json.access });
  assert.equal(me.json.email, 'a1@exemple.fr', 'paramètre ignoré');
  assert.equal((await s.call('DELETE', '/account', { authKey: kb, email: 'b1@exemple.fr' }, { authorization: 'Bearer ' + a.json.access })).status, 401, 'la clé de B ne vaut pas pour A');
  assert.equal((await s.db.query('SELECT count(*)::int n FROM accounts')).rows[0].n, 2);
  for (const t of ['nope', 'Bearer ', 'Bearer abc']) assert.equal((await s.call('GET', '/me', undefined, { authorization: t })).status, 401);
  await s.close();
});

test('NFR-U1-9 et entrées : en-têtes de sécurité, corps limité, erreurs en français', async () => {
  const s = await setup();
  const r = await s.call('POST', '/signup', { email: 'o@exemple.fr' });
  assert.equal(r.headers.get('cache-control'), 'no-store');
  assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
  assert.match(r.headers.get('strict-transport-security'), /max-age=\d{7,}/);
  const big = await s.call('POST', '/signup', { email: 'x'.repeat(20000) });
  assert.equal(big.status, 413);
  assert.equal((await s.call('POST', '/activate', { token: 'x', authKey: 'trop-court' })).status, 400);
  const nf = await s.call('GET', '/inexistant'); assert.equal(nf.status, 404); assert.ok(nf.json.code && /[a-zé]/.test(nf.json.message));
  assert.equal((await s.call('GET', '/health')).status, 200);
  await s.app.idle(); await s.close();
});
