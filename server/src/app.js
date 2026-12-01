'use strict';
/* API des comptes Paie Assmat, phase 1 (spec docs/specs/08-comptes-utilisateurs.md, section « Modèle de données et API »).
   Le serveur ne reçoit jamais le mot de passe : l'appli envoie une clé de connexion dérivée (D2), dont il garde l'empreinte Argon2id.
   Toutes les routes lisent le compte depuis le jeton seul, jamais depuis un paramètre (TU19). */
const S = require('./secrets');
const { T } = require('./mailer');

const MIN = 60e3, H = 3600e3, D = 24 * H;
const TTL = { access: 15 * MIN, refresh: 30 * D, activate: D, reset: H, delete: H };   // NFR-U1-8
const LIMITS = { loginPerIp: 10, mailPerIp: 5, ipWindow: H, failFree: 5, failMax: 25, failWindow: D, firstDelay: 64e3, maxDelay: H, resend: MIN }; // NFR-U1-7
const MAX_BODY = 16 * 1024;
const EMAIL = /^[^\s@]{1,64}@[^\s@.]+(\.[^\s@.]+)*\.[^\s@.]{2,}$/;
const MSG = {
  signup: 'Si cette adresse peut être utilisée, un lien vient d\'y être envoyé. Il est valable 24 h.',
  forgot: 'Si un compte existe pour cette adresse, un lien vient d\'y être envoyé. Il est valable 1 h.',
  deleteRequest: 'Si un compte existe pour cette adresse, un lien de confirmation vient d\'y être envoyé. Il est valable 1 h.'
};

class HttpError extends Error { constructor(status, code, message, extra) { super(message); this.status = status; this.code = code; this.extra = extra; } }
const bad = () => new HttpError(400, 'requete_invalide', 'Requête invalide.');
const denied = () => new HttpError(401, 'identifiants', 'E-mail ou mot de passe incorrect');
const expired = () => new HttpError(401, 'session', 'Session expirée, reconnecte-toi.');
const gone = () => new HttpError(410, 'lien_invalide', 'Ce lien n\'est plus valable');
const tooMany = (sec) => new HttpError(429, 'trop_essais', 'Trop d\'essais, réessaie dans ' + Math.max(1, Math.ceil(sec / 60)) + ' min', { retryAfter: Math.ceil(sec) });

function createApp(opts) {
  const db = opts.db, mailer = opts.mailer, now = opts.now || (() => new Date());
  const cfg = Object.assign({ webBase: '', allowedOrigins: [], webOrigin: '', trustProxy: false }, opts.config || {});
  const pending = new Set();
  let dummyHash = null;   // empreinte factice : même coût de vérification pour une adresse inconnue
  const ready = S.hashKey(S.randomToken()).then(h => { dummyHash = h; });

  const q = (sql, p) => db.query(sql, p);
  const at = (ms) => new Date(now().getTime() + ms);
  const defer = (fn) => { const p = Promise.resolve().then(fn).catch(e => { if (opts.onError) opts.onError(e); }).finally(() => pending.delete(p)); pending.add(p); };
  const idle = async () => { while (pending.size) await Promise.all([...pending]); };
  const audit = (accountId, event, ip) => q('INSERT INTO audit(account_id, event, ip, at) VALUES ($1,$2,$3,$4)', [accountId, event, ip, now()]);
  const mail = (to, m) => mailer.send({ to, subject: m.subject, text: m.text });
  const link = (page, token) => cfg.webBase + '/' + page + '#' + token;
  const normEmail = (e) => (typeof e === 'string' ? e.trim().toLowerCase() : '');
  const checkEmail = (e) => { if (!e || e.length > 254 || !EMAIL.test(e)) throw new HttpError(400, 'email_invalide', 'Adresse e-mail invalide'); return e; };
  const checkKey = (k) => { if (typeof k !== 'string' || !S.AUTH_KEY.test(k)) throw bad(); return k; };

  // ---- limites d'essais (table attempts) ----
  async function getAttempt(key, windowMs) {
    const r = (await q('SELECT count, window_start, blocked_until FROM attempts WHERE key = $1', [key])).rows[0];
    if (!r || now() - new Date(r.window_start) >= windowMs) return { count: 0, window_start: now(), blocked_until: null };
    return r;
  }
  const putAttempt = (key, a) => q('INSERT INTO attempts(key, count, window_start, blocked_until) VALUES ($1,$2,$3,$4) ' +
    'ON CONFLICT (key) DO UPDATE SET count = $2, window_start = $3, blocked_until = $4', [key, a.count, a.window_start, a.blocked_until]);
  async function hitIp(kind, ip, max) {   // compte chaque demande ; au-delà de max dans l'heure : 429
    const key = kind + ':' + ip, a = await getAttempt(key, LIMITS.ipWindow);
    if (a.count >= max) throw tooMany((new Date(a.window_start).getTime() + LIMITS.ipWindow - now()) / 1e3);
    a.count++; await putAttempt(key, a);
  }

  // ---- jetons ----
  async function issue(accountId, kind, family) {
    const t = S.randomToken();
    await q('INSERT INTO tokens(account_id, kind, hash, family, created_at, expires_at) VALUES ($1,$2,$3,$4,$5,$6)', [accountId, kind, S.sha256(t), family || null, now(), at(TTL[kind])]);
    return t;
  }
  async function findToken(token, kind) {
    if (typeof token !== 'string' || token.length < 20 || token.length > 100) return null;
    return (await q('SELECT t.*, a.email, a.status FROM tokens t JOIN accounts a ON a.id = t.account_id WHERE t.hash = $1 AND t.kind = $2', [S.sha256(token), kind])).rows[0] || null;
  }
  const usable = (t) => t && !t.used_at && new Date(t.expires_at) > now();
  async function session(accountId, remember, family) {
    family = family || (remember ? (await q('SELECT gen_random_uuid() AS f')).rows[0].f : null);
    const out = { access: await issue(accountId, 'access', family), accessExpiresIn: TTL.access / 1e3 };
    if (remember) out.refresh = await issue(accountId, 'refresh', family);
    return out;
  }
  async function authed(req) {
    const m = /^Bearer ([A-Za-z0-9_-]{20,100})$/.exec(req.headers.authorization || '');
    const t = m && await findToken(m[1], 'access');
    if (!t || new Date(t.expires_at) <= now()) throw expired();
    return { id: t.account_id, email: t.email, tokenId: t.id };
  }
  async function verifyAccountKey(accountId, authKey) {
    const a = (await q('SELECT auth_hash FROM accounts WHERE id = $1', [accountId])).rows[0];
    if (!a || !a.auth_hash || !(await S.verifyKey(a.auth_hash, checkKey(authKey)))) throw denied();
  }

  // ---- cookie web (Q3) ----
  const isWeb = (req) => cfg.webOrigin && req.headers.origin === cfg.webOrigin;
  const cookieRefresh = (req) => { const m = /(?:^|;\s*)pa_refresh=([A-Za-z0-9_-]+)/.exec(req.headers.cookie || ''); return m ? m[1] : null; };
  function deliver(req, res, out) {
    if (out.refresh && isWeb(req)) {
      res.setHeader('Set-Cookie', 'pa_refresh=' + out.refresh + '; HttpOnly; Secure; SameSite=Strict; Path=/v1/; Max-Age=' + TTL.refresh / 1e3);
      delete out.refresh;
    }
    return out;
  }

  // ---- routes ----
  const routes = {
    'GET /health': async () => [200, { ok: true }],

    // FR-U1-2, FR-U1-3 : même réponse et même délai, que l'adresse ait un compte ou non ; le travail se fait après la réponse.
    'POST /signup': async (req, body, ip) => {
      const email = checkEmail(normEmail(body.email));
      await hitIp('ip-mail', ip, LIMITS.mailPerIp);
      defer(async () => {
        const last = await getAttempt('resend:' + email, LIMITS.resend);
        if (last.count > 0) return;   // « Renvoyer le lien » : au plus 1 par minute
        await putAttempt('resend:' + email, { count: 1, window_start: now(), blocked_until: null });
        let a = (await q('SELECT id, status FROM accounts WHERE email = $1', [email])).rows[0];
        if (a && a.status === 'active') { await mail(email, T.already()); return; }
        if (!a) a = (await q('INSERT INTO accounts(email, enc_salt, status, created_at) VALUES ($1,$2,\'pending\',$3) RETURNING id', [email, S.randomSalt(), now()])).rows[0];
        await q('DELETE FROM tokens WHERE account_id = $1 AND kind = \'activate\'', [a.id]);
        const t = await issue(a.id, 'activate');
        await audit(a.id, 'signup', ip);
        await mail(email, T.activate(link('activer', t)));
      });
      return [202, { message: MSG.signup }];
    },

    // Écran ouvert par un lien : l'appli a besoin de l'e-mail pour dériver la clé de connexion (D2), sans le mettre dans l'URL.
    'POST /token-info': async (req, body) => {
      if (['activate', 'reset', 'delete'].indexOf(body.kind) < 0) throw bad();
      const t = await findToken(body.token, body.kind);
      if (!usable(t) || (body.kind === 'activate' && t.status !== 'pending')) throw gone();
      return [200, { email: t.email }];
    },

    // FR-U1-4, FR-U1-5 : lien à usage unique, 24 h ; le compte devient actif avec l'empreinte de la clé de connexion.
    'POST /activate': async (req, body, ip) => {
      const authKey = checkKey(body.authKey);
      const t = await findToken(body.token, 'activate');
      if (!usable(t) || t.status !== 'pending') throw gone();
      const hash = await S.hashKey(authKey);
      await q('UPDATE accounts SET auth_hash = $2, status = \'active\', activated_at = $3 WHERE id = $1', [t.account_id, hash, now()]);
      await q('UPDATE tokens SET used_at = $2 WHERE id = $1', [t.id, now()]);
      await q('DELETE FROM tokens WHERE account_id = $1 AND kind = \'activate\' AND id <> $2', [t.account_id, t.id]);
      await audit(t.account_id, 'activate', ip);
      return [204];
    },

    // FR-U1-6 à 8 : connexion ; FR-U1-7 / NFR-U1-7 : limites d'essais.
    'POST /login': async (req, body, ip) => {
      const email = normEmail(body.email), authKey = checkKey(body.authKey);
      await hitIp('ip-login', ip, LIMITS.loginPerIp);
      const key = 'acct:' + email, a = await getAttempt(key, LIMITS.failWindow);
      if (a.blocked_until && new Date(a.blocked_until) > now()) throw tooMany((new Date(a.blocked_until) - now()) / 1e3);
      if (a.count >= LIMITS.failMax) throw tooMany((new Date(a.window_start).getTime() + LIMITS.failWindow - now()) / 1e3);
      await ready;
      const acc = EMAIL.test(email) ? (await q('SELECT id, auth_hash, status, enc_salt FROM accounts WHERE email = $1', [email])).rows[0] : null;
      const okKey = await S.verifyKey(acc && acc.status === 'active' && acc.auth_hash ? acc.auth_hash : dummyHash, authKey);
      if (!okKey || !acc || acc.status !== 'active') {
        a.count++;
        if (a.count >= LIMITS.failFree) a.blocked_until = at(Math.min(LIMITS.maxDelay, LIMITS.firstDelay * 2 ** (a.count - LIMITS.failFree)));
        await putAttempt(key, a);
        if (acc) await audit(acc.id, 'login_fail', ip);
        throw denied();
      }
      await q('DELETE FROM attempts WHERE key = $1', [key]);
      if (S.needsRehash(acc.auth_hash)) await q('UPDATE accounts SET auth_hash = $2 WHERE id = $1', [acc.id, await S.hashKey(authKey)]);
      await q('UPDATE accounts SET last_seen_at = $2 WHERE id = $1', [acc.id, now()]);
      await q('DELETE FROM tokens WHERE account_id = $1 AND expires_at < $2', [acc.id, at(-D)]);
      await audit(acc.id, 'login', ip);
      const out = await session(acc.id, body.remember === true);
      return [200, Object.assign(out, { email, encSalt: acc.enc_salt })];
    },

    // NFR-U1-8 : renouvellement tournant ; un jeton réutilisé révoque toute sa famille.
    'POST /refresh': async (req, body, ip, res) => {
      const t = await findToken(body.refresh || cookieRefresh(req), 'refresh');
      if (!t) throw expired();
      if (t.used_at) { await q('DELETE FROM tokens WHERE family = $1', [t.family]); await audit(t.account_id, 'refresh_reuse', ip); throw expired(); }
      if (new Date(t.expires_at) <= now()) throw expired();
      await q('UPDATE tokens SET used_at = $2 WHERE id = $1', [t.id, now()]);
      await q('UPDATE accounts SET last_seen_at = $2 WHERE id = $1', [t.account_id, now()]);
      const enc = (await q('SELECT enc_salt FROM accounts WHERE id = $1', [t.account_id])).rows[0];
      const out = await session(t.account_id, true, t.family);
      return [200, Object.assign(out, { email: t.email, encSalt: enc.enc_salt })];
    },

    'GET /me': async (req) => { const u = await authed(req); return [200, { email: u.email }]; },

    'POST /logout': async (req, body, ip, res) => {
      const m = /^Bearer ([A-Za-z0-9_-]{20,100})$/.exec(req.headers.authorization || '');
      if (m) await q('DELETE FROM tokens WHERE hash = $1 AND kind = \'access\'', [S.sha256(m[1])]);
      const t = await findToken(body.refresh || cookieRefresh(req), 'refresh');
      if (t && t.family) await q('DELETE FROM tokens WHERE family = $1', [t.family]);
      if (isWeb(req)) res.setHeader('Set-Cookie', 'pa_refresh=; HttpOnly; Secure; SameSite=Strict; Path=/v1/; Max-Age=0');
      return [204];
    },

    'POST /logout-all': async (req, body, ip) => {
      const u = await authed(req);
      await q('DELETE FROM tokens WHERE account_id = $1 AND kind IN (\'access\', \'refresh\')', [u.id]);
      await audit(u.id, 'logout_all', ip);
      return [204];
    },

    // FR-U1-15 : même réponse que le compte existe ou non ; lien 1 h.
    'POST /password/forgot': async (req, body, ip) => {
      const email = checkEmail(normEmail(body.email));
      await hitIp('ip-mail', ip, LIMITS.mailPerIp);
      defer(async () => {
        const a = (await q('SELECT id FROM accounts WHERE email = $1 AND status = \'active\'', [email])).rows[0];
        if (!a) return;
        await q('DELETE FROM tokens WHERE account_id = $1 AND kind = \'reset\'', [a.id]);
        await mail(email, T.reset(link('reinitialiser', await issue(a.id, 'reset'))));
        await audit(a.id, 'reset_request', ip);
      });
      return [202, { message: MSG.forgot }];
    },

    'POST /password/reset': async (req, body, ip) => {
      const authKey = checkKey(body.authKey);
      const t = await findToken(body.token, 'reset');
      if (!usable(t)) throw gone();
      await q('UPDATE accounts SET auth_hash = $2 WHERE id = $1', [t.account_id, await S.hashKey(authKey)]);
      await q('UPDATE tokens SET used_at = $2 WHERE id = $1', [t.id, now()]);
      await q('DELETE FROM tokens WHERE account_id = $1 AND kind IN (\'access\', \'refresh\')', [t.account_id]);
      await q('DELETE FROM attempts WHERE key = $1', ['acct:' + t.email]);
      await audit(t.account_id, 'password_reset', ip);
      defer(() => mail(t.email, T.changed()));
      return [204];
    },

    // FR-U1-17 : l'ancien mot de passe est exigé ; e-mail d'information.
    'POST /password/change': async (req, body, ip) => {
      const u = await authed(req);
      const next = checkKey(body.newAuthKey);
      await verifyAccountKey(u.id, body.oldAuthKey);
      await q('UPDATE accounts SET auth_hash = $2 WHERE id = $1', [u.id, await S.hashKey(next)]);
      await audit(u.id, 'password_change', ip);
      defer(() => mail(u.email, T.changed()));
      return [204];
    },

    // FR-U1-18 : suppression dans l'appli (mot de passe exigé) ; tout est effacé (cascade), seul le journal reste.
    'DELETE /account': async (req, body, ip) => {
      const u = await authed(req);
      await verifyAccountKey(u.id, body.authKey);
      await q('DELETE FROM accounts WHERE id = $1', [u.id]);
      await q('DELETE FROM attempts WHERE key = ANY($1)', [['acct:' + u.email, 'resend:' + u.email]]);
      await audit(u.id, 'account_delete', ip);
      defer(() => mail(u.email, T.deleted()));
      return [204];
    },

    // FR-U1-18 : page web « supprimer mon compte », par lien e-mail.
    'POST /account/delete-request': async (req, body, ip) => {
      const email = checkEmail(normEmail(body.email));
      await hitIp('ip-mail', ip, LIMITS.mailPerIp);
      defer(async () => {
        const a = (await q('SELECT id FROM accounts WHERE email = $1 AND status = \'active\'', [email])).rows[0];
        if (!a) return;
        await q('DELETE FROM tokens WHERE account_id = $1 AND kind = \'delete\'', [a.id]);
        await mail(email, T.deleteLink(link('supprimer-mon-compte', await issue(a.id, 'delete'))));
      });
      return [202, { message: MSG.deleteRequest }];
    },

    'POST /account/delete-confirm': async (req, body, ip) => {
      const t = await findToken(body.token, 'delete');
      if (!usable(t)) throw gone();
      await q('DELETE FROM accounts WHERE id = $1', [t.account_id]);
      await q('DELETE FROM attempts WHERE key = ANY($1)', [['acct:' + t.email, 'resend:' + t.email]]);
      await audit(t.account_id, 'account_delete', ip);
      defer(() => mail(t.email, T.deleted()));
      return [204];
    }
  };

  // ---- HTTP ----
  function headers(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');   // NFR-U1-9
    const o = req.headers.origin;
    if (o && cfg.allowedOrigins.includes(o)) {
      res.setHeader('Access-Control-Allow-Origin', o);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Vary', 'Origin');
    }
  }
  function send(res, status, obj) {
    if (obj === undefined) { res.statusCode = status; res.end(); return; }
    res.statusCode = status; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.end(JSON.stringify(obj));
  }
  function readBody(req) {
    return new Promise((resolve, reject) => {
      let size = 0, over = false; const chunks = [];
      req.on('data', c => { size += c.length; if (size > MAX_BODY) { over = true; chunks.length = 0; } else chunks.push(c); });
      req.on('end', () => { if (over) return reject(new HttpError(413, 'trop_gros', 'Requête trop volumineuse.')); const s = Buffer.concat(chunks).toString('utf8'); if (!s) return resolve({}); try { const j = JSON.parse(s); resolve(j && typeof j === 'object' && !Array.isArray(j) ? j : {}); } catch (e) { reject(bad()); } });
      req.on('error', reject);
    });
  }
  const clientIp = (req) => (cfg.trustProxy && String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()) || req.socket.remoteAddress || '';

  async function handler(req, res) {
    headers(req, res);
    try {
      const path = (req.url || '').split('?')[0];
      if (req.method === 'OPTIONS') {
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
        res.setHeader('Access-Control-Max-Age', '600');
        return send(res, 204);
      }
      const route = path.startsWith('/v1/') && routes[req.method + ' ' + path.slice(3)];
      if (!route) throw new HttpError(404, 'introuvable', 'Adresse inconnue.');
      const body = req.method === 'GET' ? {} : await readBody(req);
      const [status, obj] = await route(req, body, clientIp(req), res);
      const out = obj && obj.refresh !== undefined ? deliver(req, res, obj) : obj;
      send(res, status, out);
    } catch (e) {
      if (e instanceof HttpError) return send(res, e.status, Object.assign({ code: e.code, message: e.message }, e.extra || {}));
      if (opts.onError) opts.onError(e);
      send(res, 500, { code: 'erreur', message: 'Erreur du serveur, réessaie plus tard.' });
    }
  }

  return { handler, idle, ready };
}

module.exports = { createApp, TTL, LIMITS };
