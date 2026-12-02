// Comptes, de bout en bout (U1 phase 1) : vraie API (server/src/app.js) sur PostgreSQL embarqué, faux service d'e-mail.
// Spec : docs/specs/08-comptes-utilisateurs.md. Tests TU3, TU7, TU9, TU10, TU20, plus FR-U1-1 à 8, 15, 17, 18 et NFR-U1-10 (partiel).
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const { PGlite } = require('../../server/node_modules/@electric-sql/pglite');
const { migrate } = require('../../server/src/db');
const { memoryMailer } = require('../../server/src/mailer');
const { createApp } = require('../../server/src/app');

const MIME = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const assets = path.join(__dirname, '..', '..', 'app', 'src', 'main', 'assets');
const PORT = 8795, U = 'http://localhost:' + PORT + '/';
let fails = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };
const PW = 'le chat dort sur le canapé', PW2 = 'trois pommes vertes au soleil';

(async () => {
  const pg = new PGlite(); const db = { query: (s, p) => pg.query(s, p) }; await migrate(db);
  const mailer = memoryMailer();
  const api = createApp({ db, mailer, config: { webBase: 'http://localhost:' + PORT, allowedOrigins: [], webOrigin: 'http://localhost:' + PORT, trustProxy: false } });
  const srv = http.createServer((q, res) => {
    if (q.url.startsWith('/v1/')) return api.handler(q, res);
    let p = q.url.split('?')[0].split('#')[0]; if (p === '/' || /^\/(activer|reinitialiser|supprimer-mon-compte)\/?$/.test(p)) p = '/index.html';
    try { res.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream', 'cache-control': 'no-cache' }); res.end(fs.readFileSync(path.join(assets, p))); } catch (e) { res.writeHead(404); res.end(); }
  });
  await new Promise(r => srv.listen(PORT, r));
  const link = async (to) => { await api.idle(); const m = mailer.last(to); return m && (m.text.match(/http:\/\/localhost:\d+\/[a-z-]+#[A-Za-z0-9_-]{43}/) || [])[0]; };
  const b = await chromium.launch(), errs = [];
  // Sections repliables (spec 10, C3) : ce parcours vérifie les contenus, il garde les sections dépliées (comportement par défaut testé dans sections.e2e.js).
  { const nc = b.newContext.bind(b); b.newContext = async (o) => { const c = await nc(o); await c.addInitScript(() => { window.PAIE_UNFOLD = true; }); return c; }; }
  const fresh = async (cfg) => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    await ctx.addInitScript((c) => { window.PAIE_CONFIG = c; }, Object.assign({ apiBase: '/v1', webCookie: true, pbkdf2Iterations: 600000 }, cfg || {}));
    const pg2 = await ctx.newPage(), reqs = [];
    pg2.on('pageerror', e => errs.push(e.message)); pg2.on('request', r => { if (r.url().includes('/v1/')) reqs.push(r.url()); });
    return { ctx, pg: pg2, reqs };
  };
  const h1 = (p) => p.textContent('#onb h1');
  const signupAndActivate = async (p, email, pw) => {
    await p.goto(U); await p.click('#a-go-signup'); await p.fill('#a-email', email); await p.click('#a-send'); await p.waitForSelector('#acv-sent');
    await p.goto(await link(email)); await p.waitForSelector('#acv-password');
    await p.fill('#a-pw1', pw); await p.fill('#a-pw2', pw); await p.click('#a-setpw'); await p.waitForSelector('#acv-login');
  };

  // TU20 / FR-U1-1 : écran Compte, « Continuer sans compte » = comportement 1.8.0 sans aucun appel réseau
  { const { ctx, pg: p, reqs } = await fresh();
    await p.goto(U); await p.waitForSelector('#acv-home');
    ok(await p.locator('#a-go-login').isVisible() && await p.locator('#a-go-signup').isVisible() && await p.locator('#a-skip').isVisible(), 'FR-U1-1 : Se connecter, Créer un compte, Continuer sans compte');
    await p.click('#a-skip'); await p.waitForSelector('#onb h2');
    ok((await p.textContent('#onb h2')).startsWith('Étape 1 sur 4'), 'TU20 : sans compte, l\'assistant habituel');
    await p.reload(); await p.waitForSelector('#onb h2');
    ok(await p.locator('#acv-home').count() === 0, 'TU20 : le choix « sans compte » est retenu');
    ok(reqs.length === 0, 'TU20 : aucun appel réseau (' + reqs.length + ')');
    await ctx.close(); }

  // Comptes désactivés (config par défaut) : rien ne change
  { const ctx = await b.newContext({ serviceWorkers: 'block' }), p = await ctx.newPage(); const reqs = []; p.on('request', r => { if (r.url().includes('/v1/')) reqs.push(1); });
    await p.goto(U); await p.waitForSelector('#onb h2');
    ok(await p.locator('#acv-home').count() === 0 && reqs.length === 0, 'Drapeau : apiBase vide, appli identique à la 1.8.0');
    await ctx.close(); }

  // TU3, FR-U1-2 à 5 : inscription, lien, deux champs avec Afficher indépendants
  { const { ctx, pg: p } = await fresh();
    await p.goto(U); await p.click('#a-go-signup');
    ok(await p.locator('#a-legal').isVisible(), 'FR-U1-2 / LR-10 : lien vers la confidentialité et les mentions légales');
    await p.click('#a-legal'); ok(/Mentions légales/.test(await p.textContent('#acv-legal')), 'LR-10 : texte affiché'); await p.click('#a-back');
    await p.fill('#a-email', 'claire@'); await p.click('#a-send');
    ok((await p.textContent('#e-a-email')) === 'Adresse e-mail invalide' && mailer.sent.length === 0, 'FR-U1-2 : e-mail mal formé, rien envoyé');
    await p.fill('#a-email', 'Claire@Exemple.fr'); await p.click('#a-send'); await p.waitForSelector('#acv-sent');
    ok(/Si cette adresse peut être utilisée, un lien vient d'y être envoyé\. Il est valable 24 h\./.test(await p.textContent('#a-msg')), 'FR-U1-3 : message neutre');
    ok(await p.locator('#a-resend').isDisabled(), 'FR-U1-3 : Renvoyer le lien attend une minute');
    const l = await link('claire@exemple.fr'); ok(/\/activer#/.test(l || ''), 'FR-U1-4 : lien /activer#jeton reçu');
    await p.goto(l); await p.waitForSelector('#acv-password');
    ok(await p.inputValue('#a-email') === 'claire@exemple.fr' && await p.getAttribute('#a-email', 'readonly') !== null, 'FR-U1-4 : écran Choisir le mot de passe, e-mail du compte');
    ok(await p.getAttribute('#a-pw1', 'autocomplete') === 'new-password', 'FR-U1-6 : autocomplete new-password');
    await p.click('#a-pw1-show');
    ok(await p.getAttribute('#a-pw1', 'type') === 'text' && await p.getAttribute('#a-pw2', 'type') === 'password', 'TU3 : Afficher bascule son seul champ');
    ok(await p.getAttribute('#a-pw1-show', 'aria-pressed') === 'true' && (await p.textContent('#a-pw1-show')) === 'Masquer', 'NFR-U1-10 : état annoncé (aria-pressed)');
    await p.click('#a-pw2-show'); await p.click('#a-pw1-show');
    ok(await p.getAttribute('#a-pw1', 'type') === 'password' && await p.getAttribute('#a-pw2', 'type') === 'text', 'TU3 : chaque champ a son bouton');
    await p.fill('#a-pw1', 'court'); await p.fill('#a-pw2', 'court'); await p.click('#a-setpw');
    ok((await p.textContent('#e-a-pw1')) === 'Au moins 12 caractères', 'FR-U1-5 : moins de 12 caractères');
    await p.fill('#a-pw1', 'motdepasse123'); await p.fill('#a-pw2', 'motdepasse123'); await p.click('#a-setpw');
    ok(/trop courant/.test(await p.textContent('#e-a-pw1')), 'FR-U1-5 : mot de passe courant');
    await p.fill('#a-pw1', PW); await p.fill('#a-pw2', PW + 'x'); await p.click('#a-setpw');
    ok((await p.textContent('#e-a-pw2')) === 'Les deux mots de passe ne sont pas identiques', 'FR-U1-5 : saisies différentes, message sous le 2e champ');
    ok(await p.getAttribute('#a-pw2', 'aria-describedby') === 'e-a-pw2', 'NFR-U1-10 : erreur liée au champ');
    const pasted = await p.evaluate((v) => { const i = document.getElementById('a-pw2'); i.value = ''; i.focus(); const d = new DataTransfer(); d.setData('text/plain', v); const ev = new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true }); return i.dispatchEvent(ev) && !ev.defaultPrevented; }, PW);
    ok(pasted, 'FR-U1-5 / CNIL § 32 : le collage n\'est pas bloqué');
    await p.fill('#a-pw2', PW);
    await p.click('#a-setpw'); await p.waitForSelector('#acv-login');
    ok(/Compte activé, connecte-toi\./.test(await p.textContent('#a-msg')) && await p.inputValue('#a-email') === 'claire@exemple.fr', 'FR-U1-5 : compte activé, connexion avec e-mail prérempli');
    ok(!/activer/.test(p.url()), 'le jeton disparaît de l\'adresse');
    await p.goto(l); await p.waitForSelector('#acv-invalid');
    ok((await p.textContent('#a-msg')) === 'Ce lien n\'est plus valable' && await p.locator('#a-again').isVisible(), 'FR-U1-4 : lien déjà utilisé');
    await ctx.close(); }

  // FR-U1-6, 7, 9 / TU9 : connexion sans « Rester connecté », première connexion, e-mail prérempli
  { const { ctx, pg: p } = await fresh();
    await p.goto(U); await p.click('#a-go-login');
    ok(await p.getAttribute('#a-pw', 'autocomplete') === 'current-password' && await p.getAttribute('#a-email', 'autocomplete') === 'email', 'FR-U1-6 : autocomplete pour le gestionnaire de mots de passe');
    ok(await p.locator('#a-remember').isVisible() && !(await p.isChecked('#a-remember')), 'FR-U1-6 : Rester connecté, décoché par défaut');
    await p.fill('#a-email', 'claire@exemple.fr'); await p.fill('#a-pw', 'un mauvais mot de passe'); await p.click('#a-login');
    await p.waitForSelector('#a-err:not([hidden])');
    ok((await p.textContent('#a-err')) === 'E-mail ou mot de passe incorrect', 'FR-U1-7 : message sans dire quel champ');
    await p.fill('#a-pw', PW); await p.click('#a-login'); await p.waitForSelector('#onb h2');
    ok((await p.textContent('#onb h2')).startsWith('Étape 1 sur 4') && await p.inputValue('#p-email') === 'claire@exemple.fr', 'TU9 / FR-U1-9 : étape Parent, e-mail du compte prérempli');
    await p.fill('#p-email', 'claire.martin@exemple.fr');
    await p.fill('#p-nom', 'Martin'); await p.fill('#p-prenom', 'Claire'); await p.click('#o-next');
    ok((await p.textContent('#onb h2')).startsWith('Étape 2 sur 4 — Second parent'), 'TU9 : puis Second parent');
    await p.click('#q-skip'); ok((await p.textContent('#onb h2')).startsWith('Étape 3 sur 4'), 'TU9 : puis Enfant');
    await p.fill('#c-nom', 'Martin'); await p.fill('#c-prenom', 'Léa'); await p.fill('#c-naissance', '2025-03-01'); await p.click('#o-next');
    await p.fill('#k-start', '2026-09-07'); await p.click('#o-next'); await p.waitForSelector('#cal');
    ok((await p.evaluate(() => DB.get('profile', 'main'))).email === 'claire.martin@exemple.fr', 'FR-U1-9 : e-mail prérempli modifiable');
    const st = await p.evaluate(async () => JSON.stringify(localStorage) + JSON.stringify(await DB.dump()));
    ok(!st.includes(PW), 'TU7 : mot de passe absent du stockage');
    await p.reload(); await p.waitForSelector('#acv-home');
    ok(true, 'TU7 / FR-U1-8 : sans Rester connecté, retour à l\'écran Compte après fermeture');
    await p.click('#a-skip'); await p.waitForSelector('#cal');
    ok(await p.locator('#onb').isHidden(), 'NFR-8 : données locales gardées, rien redemandé');
    await ctx.close(); }

  // TU7 / FR-U1-8 / FR-U1-1 : Rester connecté, redémarrage sans réseau
  { const { ctx, pg: p } = await fresh();
    await p.goto(U); await p.click('#a-go-login'); await p.fill('#a-email', 'claire@exemple.fr'); await p.fill('#a-pw', PW); await p.check('#a-remember'); await p.click('#a-login');
    await p.waitForSelector('#onb h2');
    const cookies = await ctx.cookies(); const c = cookies.find(x => x.name === 'pa_refresh');
    ok(c && c.httpOnly && c.sameSite === 'Strict', 'FR-U1-8 : jeton dans un cookie HttpOnly SameSite=Strict');
    const st = await p.evaluate(() => JSON.stringify(localStorage));
    ok(!st.includes(PW) && !st.includes(c ? c.value : 'zzz') && /claire@exemple\.fr/.test(st), 'TU7 : seul l\'e-mail est gardé en clair, ni mot de passe ni jeton');
    await p.route('**/v1/**', r => r.abort());
    await p.reload(); await p.waitForSelector('#onb h2');
    ok(await p.locator('#acv-home, #acv-login').count() === 0, 'FR-U1-1 : session gardée, l\'appli s\'ouvre sans réseau');
    await p.unroute('**/v1/**');
    await p.reload(); await p.waitForTimeout(800);
    ok(await p.locator('#acv-login').count() === 0, 'FR-U1-8 : renouvellement silencieux au démarrage');
    await ctx.close(); }

  // TU10 / FR-U1-10 : parent existant (données locales) qui crée son compte : rien n'est redemandé, e-mail ajouté
  { const { ctx, pg: p } = await fresh();
    await signupAndActivate(p, 'paul@exemple.fr', PW);
    await p.click('#a-back'); await p.click('#a-skip'); await p.waitForSelector('#onb h2');
    await p.fill('#p-nom', 'Durand'); await p.fill('#p-prenom', 'Paul'); await p.click('#o-next'); await p.click('#q-skip');
    await p.fill('#c-nom', 'Durand'); await p.fill('#c-prenom', 'Noa'); await p.fill('#c-naissance', '2025-05-01'); await p.click('#o-next');
    await p.fill('#k-start', '2026-09-07'); await p.click('#o-next'); await p.waitForSelector('#cal');
    await p.click('[data-tab=reglages]'); await p.waitForSelector('#ac-login');
    await p.click('#ac-login'); await p.fill('#a-email', 'paul@exemple.fr'); await p.fill('#a-pw', PW); await p.click('#a-login');
    await p.waitForSelector('#cal');
    ok(await p.locator('#onb').isHidden(), 'TU10 : aucune étape affichée');
    const pr = await p.evaluate(() => DB.get('profile', 'main'));
    ok(pr.email === 'paul@exemple.fr' && pr.prenom === 'Paul', 'FR-U1-10 : e-mail du compte ajouté au profil, rien d\'autre ne change');
    await ctx.close(); }

  // FR-U1-15 : mot de passe oublié, puis FR-U1-17 (changer, tout déconnecter) et FR-U1-18 (supprimer)
  { const { ctx, pg: p } = await fresh();
    await p.goto(U); await p.click('#a-go-login'); await p.fill('#a-email', 'claire@exemple.fr'); await p.click('#a-forgot');
    ok(await p.inputValue('#a-email') === 'claire@exemple.fr', 'FR-U1-15 : e-mail repris'); await p.click('#a-send'); await p.waitForSelector('#acv-sent');
    ok(/Si un compte existe pour cette adresse/.test(await p.textContent('#a-msg')), 'FR-U1-15 : message neutre');
    const l = await link('claire@exemple.fr'); ok(/\/reinitialiser#/.test(l || ''), 'FR-U1-15 : lien de réinitialisation');
    await p.goto(l); await p.waitForSelector('#acv-password');
    await p.fill('#a-pw1', PW2); await p.fill('#a-pw2', PW2); await p.click('#a-setpw'); await p.waitForSelector('#acv-login');
    ok(/Mot de passe changé/.test(await p.textContent('#a-msg')), 'FR-U1-15 : nouveau mot de passe enregistré');
    await p.fill('#a-pw', PW); await p.click('#a-login'); await p.waitForSelector('#a-err:not([hidden])');
    ok(true, 'FR-U1-15 : l\'ancien mot de passe est refusé');
    await p.fill('#a-pw', PW2); await p.check('#a-remember'); await p.click('#a-login'); await p.waitForSelector('#onb h2');
    await p.click('#q-skip').catch(() => {});
    // Données minimales pour atteindre Réglages
    await p.evaluate(async () => { await DB.put('profile', { id: 'main', nom: 'M', prenom: 'C', email: 'claire@exemple.fr' }); await DB.put('children', { id: 'e1', nom: 'M', prenom: 'L', naissance: '2025-03-01' }); await DB.put('contracts', { id: 'c1', start: '2026-09-07', taux: 5.5, indemnite: 7, hpd: 9, hsup: 2, enfantsCharge: 0 }); });
    await p.reload(); await p.waitForSelector('#cal'); await p.click('[data-tab=reglages]'); await p.waitForSelector('#ac');
    ok((await p.textContent('#ac-email')) === 'claire@exemple.fr', 'FR-U1-17 : Réglages → Compte, e-mail du compte');
    ok(/notre serveur garde seulement ton adresse e-mail/.test(await p.evaluate(() => document.getElementById('privacy').textContent)), 'LR-10 : confidentialité mise à jour');
    await p.click('#ac-pw'); await p.fill('#ac-old', 'faux mot de passe !'); await p.fill('#ac-new1', PW); await p.fill('#ac-new2', PW); await p.click('#ac-pw-ok');
    await p.waitForFunction(() => document.getElementById('e-ac-old').textContent !== '');
    ok((await p.textContent('#e-ac-old')) === 'E-mail ou mot de passe incorrect', 'FR-U1-17 : ancien mot de passe exigé');
    await p.fill('#ac-old', PW2); await p.click('#ac-pw-ok'); await p.waitForFunction(() => /Mot de passe changé/.test(document.getElementById('ac-msg').textContent));
    await api.idle(); ok(/mot de passe a changé/.test(mailer.last('claire@exemple.fr').subject), 'FR-U1-17 : e-mail d\'information');
    await p.click('#ac-out-all'); await p.waitForSelector('#acv-home');
    ok(true, 'FR-U1-17 : déconnecté de tous les appareils');
    await p.reload(); await p.waitForSelector('#acv-home');
    ok(await p.evaluate(() => !localStorage.getItem('paie.account')), 'FR-U1-17 : session oubliée sur cet appareil');
    await p.click('#a-go-login'); await p.fill('#a-email', 'claire@exemple.fr'); await p.fill('#a-pw', PW); await p.click('#a-login'); await p.waitForSelector('#cal');
    await p.click('[data-tab=reglages]'); await p.click('#ac-del'); await p.fill('#ac-delpw', PW); await p.click('#ac-del-yes'); await p.waitForSelector('#acv-done');
    ok(/sont supprimés\. Tes données restent sur ce téléphone/.test(await p.textContent('#a-msg')), 'FR-U1-18 : compte supprimé, données locales gardées');
    ok((await db.query('SELECT count(*)::int n FROM accounts WHERE email = $1', ['claire@exemple.fr'])).rows[0].n === 0, 'LR-9 : compte effacé côté serveur');
    ok((await p.evaluate(() => DB.get('profile', 'main'))).prenom === 'C', 'FR-U1-18 : profil local intact');
    await ctx.close(); }

  // FR-U1-18 : page web « supprimer mon compte » par lien e-mail
  { const { ctx, pg: p } = await fresh();
    await signupAndActivate(p, 'zoe@exemple.fr', PW);
    await p.goto(U + 'supprimer-mon-compte'); await p.waitForSelector('#acv-del');
    await p.fill('#a-email', 'zoe@exemple.fr'); await p.click('#a-send'); await p.waitForSelector('#acv-sent');
    const l = await link('zoe@exemple.fr'); ok(/\/supprimer-mon-compte#/.test(l || ''), 'FR-U1-18 : lien de confirmation par e-mail');
    await p.goto(l); await p.click('#a-delok'); await p.waitForSelector('#acv-done');
    ok((await db.query('SELECT count(*)::int n FROM accounts WHERE email = $1', ['zoe@exemple.fr'])).rows[0].n === 0, 'FR-U1-18 : compte supprimé depuis la page web');
    await ctx.close(); }

  // NFR-U1-10 (partiel, sans axe-core) : 320 px sans défilement horizontal, champs avec label, cibles ≥ 24 px
  { const { ctx, pg: p } = await fresh(); await p.setViewportSize({ width: 320, height: 700 });
    for (const v of ['#a-go-login', '#a-back', '#a-go-signup']) {
      await p.goto(U); await p.waitForSelector('#acv-home');
      if (v !== '#a-back') { await p.click(v); }
      const r = await p.evaluate(() => ({ over: document.documentElement.scrollWidth > innerWidth, lab: [...document.querySelectorAll('#onb input')].every(i => i.closest('label') && i.closest('label').textContent.trim()), small: [...document.querySelectorAll('#onb button')].filter(b => { const q = b.getBoundingClientRect(); return q.width && (q.height < 24 || q.width < 24); }).length }));
      ok(!r.over && r.lab && r.small === 0, 'NFR-U1-10 : ' + v + ' — pas de débordement, labels, cibles ≥ 24 px');
    }
    await ctx.close(); }

  ok(errs.length === 0, 'aucune erreur JS' + (errs.length ? ' : ' + errs.join(' | ') : ''));
  await b.close(); await api.idle(); srv.close(); srv.closeAllConnections(); await pg.close();
  console.log(fails ? fails + ' échec(s)' : 'tout est vert');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
