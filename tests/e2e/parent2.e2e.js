// Second parent et « ne redemander que ce qui manque » (TE1 à TE5). Spec : docs/specs/04-second-parent.md, FR-P2-1 à 12, NFR-P2-3/4/8.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const MIME = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
const assets = path.join(__dirname, '..', '..', 'app', 'src', 'main', 'assets');
const ref = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'backup-android-1.1.0.json'), 'utf8')).data;
let fails = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };
const srv = http.createServer((q, res) => { let p = q.url.split('?')[0]; if (p === '/') p = '/index.html';
  try { res.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream', 'cache-control': 'no-cache' }); res.end(fs.readFileSync(path.join(assets, p))); } catch (e) { res.writeHead(404); res.end(); } });
const U = 'http://localhost:8792/';
const h2 = (pg) => pg.textContent('#onb h2');
const profile = (pg) => pg.evaluate(() => DB.get('profile', 'main'));
(async () => {
  await new Promise(r => srv.listen(8792, r));
  const b = await chromium.launch(), errs = [];
  // Sections repliables (spec 10, C3) : ce parcours vérifie les contenus, il garde les sections dépliées (comportement par défaut testé dans sections.e2e.js).
  { const nc = b.newContext.bind(b); b.newContext = async (o) => { const c = await nc(o); await c.addInitScript(() => { window.PAIE_UNFOLD = true; }); return c; }; }
  const fresh = async () => { const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' }), pg = await ctx.newPage();
    pg.on('pageerror', e => errs.push(e.message)); await pg.goto(U); await pg.waitForSelector('#onb:not([hidden])'); return { ctx, pg }; };

  // TE1 : parcours en 4 étapes avec second parent
  { const { ctx, pg } = await fresh();
    ok((await h2(pg)) === 'Étape 1 sur 4 — Ton profil (parent employeur)' && await pg.locator('#onb .steps i').count() === 4, 'FR-P2-1 : 4 étapes');
    await pg.fill('#p-nom', 'Martin'); await pg.fill('#p-prenom', 'Claire'); await pg.fill('#p-adresse', '3 rue des Lilas'); await pg.fill('#p-cp', '75011'); await pg.fill('#p-ville', 'Paris');
    await pg.selectOption('#p-lien', 'mere'); await pg.click('#o-next');
    ok((await h2(pg)) === 'Étape 2 sur 4 — Second parent', 'FR-P2-1 : étape 2 = Second parent');
    ok(await pg.locator('#q-vivents, #onb #p-vivents').count() === 0 && await pg.locator('#q-nom, #q-prenom, #q-naissance, #q-adresse, #q-cp, #q-ville, #q-email, #q-tel, #q-lien').count() === 9, 'FR-P2-2 : mêmes champs, sans la question du foyer');
    ok(await pg.inputValue('#q-lien') === 'pere', 'FR-P2-6 : lien proposé à l\'opposé');
    ok(await pg.evaluate(() => [...document.querySelectorAll('#onb input, #onb select')].every(i => i.closest('label'))), 'NFR-P2-3 : chaque champ a son label');
    await pg.fill('#q-email', 'paul@example.org'); await pg.click('#o-next');
    ok((await pg.textContent('#e-q-nom')) === 'Nom obligatoire' && (await pg.textContent('#e-q-prenom')) === 'Prénom obligatoire', 'FR-P2-4 : un champ rempli rend nom et prénom obligatoires');
    await pg.fill('#q-nom', 'Martin'); await pg.fill('#q-prenom', 'Paul'); await pg.fill('#q-cp', '7500'); await pg.click('#o-next');
    ok((await pg.textContent('#e-q-cp')) === 'Code postal à 5 chiffres' && await pg.evaluate(() => document.activeElement.id) === 'q-cp', 'FR-P2-3 : code postal invalide, focus sur le champ');
    await pg.click('#q-same');
    ok(await pg.inputValue('#q-adresse') === '3 rue des Lilas' && await pg.inputValue('#q-cp') === '75011' && await pg.inputValue('#q-ville') === 'Paris', 'FR-P2-5 : même adresse');
    await pg.click('#o-next'); ok((await h2(pg)).startsWith('Étape 3 sur 4'), 'FR-P2-1 : étape 3');
    await pg.click('#o-prev'); ok(await pg.inputValue('#q-prenom') === 'Paul' && await pg.inputValue('#q-email') === 'paul@example.org', 'FR-P2-7 : retour sans perte');
    await pg.click('#o-next'); await pg.fill('#c-nom', 'Martin'); await pg.fill('#c-prenom', 'Léa'); await pg.fill('#c-naissance', '2025-03-01'); await pg.click('#o-next');
    await pg.fill('#k-start', '2026-09-07'); await pg.click('#o-next'); await pg.waitForSelector('#cal');
    const p = await profile(pg);
    ok(p.parent2 && p.parent2.prenom === 'Paul' && p.parent2.ville === 'Paris' && p.prenom === 'Claire', 'FR-P2-10 : parent2 enregistré dans profile');
    ok(!/(Paul|paul@example\.org)/.test(await pg.inputValue('#msg')), 'FR-P2-11 : rien du parent 2 dans le message partagé');
    await pg.reload(); await pg.waitForSelector('#cal'); ok(await pg.locator('#onb').isHidden(), 'NFR-P2-8 : rien n\'est redemandé au redémarrage');

    // TE2 : Réglages, pas d'écrasement croisé puis retrait
    await pg.click('[data-tab=reglages]');
    ok(await pg.evaluate(() => { const a = [...document.querySelectorAll('[id]')].map(e => e.id); return a.length === new Set(a).size; }), 'NFR-P2-4 : aucun id en double');
    await pg.fill('#p-tel', '06 12 34 56 78'); await pg.click('#sv-p'); await pg.waitForTimeout(200);
    ok((await profile(pg)).parent2.prenom === 'Paul', 'FR-P2-9 : enregistrer le parent 1 garde le parent 2');
    await pg.fill('#q-tel', '07 11 22 33 44'); await pg.click('#sv-q'); await pg.waitForTimeout(200);
    let q = await profile(pg); ok(q.telephone === '06 12 34 56 78' && q.parent2.telephone === '07 11 22 33 44', 'FR-P2-9 : enregistrer le parent 2 garde le parent 1');
    await pg.click('#rm-q'); await pg.click('#rm-q-yes'); await pg.waitForTimeout(200);
    q = await profile(pg); ok(!('parent2' in q) && await pg.inputValue('#q-nom') === '' && await pg.locator('#rm-q').count() === 0, 'FR-P2-8 : second parent retiré, section vide');
    await ctx.close(); }

  // TE3 : « Pas de second parent », bouton Même adresse absent sans adresse
  { const { ctx, pg } = await fresh();
    await pg.fill('#p-nom', 'Seul'); await pg.fill('#p-prenom', 'Alex'); await pg.click('#o-next');
    ok(await pg.locator('#q-same').count() === 0, 'FR-P2-5 : pas de bouton sans adresse du parent 1');
    await pg.click('#q-skip'); ok((await h2(pg)).startsWith('Étape 3 sur 4'), 'FR-P2-4 : Pas de second parent passe à l\'étape 3');
    await pg.click('#o-prev'); await pg.click('#o-next'); ok((await h2(pg)).startsWith('Étape 3 sur 4'), 'FR-P2-4 : Suivant avec tout vide passe aussi');
    await pg.fill('#c-nom', 'Seul'); await pg.fill('#c-prenom', 'Noa'); await pg.fill('#c-naissance', '2025-05-01'); await pg.click('#o-next');
    await pg.fill('#k-start', '2026-09-07'); await pg.click('#o-next'); await pg.waitForSelector('#cal');
    ok(!('parent2' in await profile(pg)), 'FR-P2-4 : rien enregistré pour le parent 2');
    await ctx.close(); }

  // TE4 : sauvegarde 1.1.0 / 1.5.0 → aucun assistant ; contrat perdu → seule l'étape contrat
  { const { ctx, pg } = await fresh();
    await pg.evaluate(async (d) => { for (const s of ['profile', 'settings']) await DB.put(s, d[s]);
      for (const s of ['children', 'contracts', 'months', 'payments']) for (const r of d[s]) await DB.put(s, r); }, ref);
    await pg.reload(); await pg.waitForSelector('#cal'); ok(await pg.locator('#onb').isHidden(), 'FR-P2-12 : profil existant, aucun assistant');
    await pg.evaluate(() => DB.del('contracts', 'c1')); await pg.reload(); await pg.waitForSelector('#onb:not([hidden])');
    ok((await h2(pg)) === 'Étape 1 sur 1 — Le contrat' && (await pg.textContent('#o-next')) === 'Terminer', 'FR-P2-12 : contrat perdu, seule l\'étape contrat');
    await pg.fill('#k-start', '2026-09-07'); await pg.click('#o-next'); await pg.waitForSelector('#cal');
    const p = await profile(pg); ok(p.nom === ref.profile.nom && p.prenom === ref.profile.prenom && !('parent2' in p), 'FR-P2-12 : profil inchangé');
    await ctx.close(); }

  // TE5 : tout perdu avec une sauvegarde connue → restauration d'abord, puis assistant complet
  { const { ctx, pg } = await fresh();
    await pg.evaluate(() => Platform.prefs.set('lastBackupAt', '2026-11-20T10:00:00Z')); await pg.reload();
    await pg.waitForSelector('#restore-first'); ok(true, 'FR-P2-12 : écran de restauration d\'abord');
    await pg.click('#restore-skip'); ok((await h2(pg)) === 'Étape 1 sur 4 — Ton profil (parent employeur)', 'FR-P2-12 : puis assistant complet');
    await ctx.close(); }

  ok(errs.length === 0, 'aucune erreur JS ' + errs.join('|'));
  await b.close(); srv.close(); process.exit(fails ? 1 : 0);
})();
