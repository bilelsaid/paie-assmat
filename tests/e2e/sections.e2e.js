// Sections repliables (C3) : onglets Mois, Année, Réglages repliés par défaut, titre-bouton avec chevron.
// Spec : docs/specs/10-sections-repliables.md. Test TC3-1 (sans le drapeau PAIE_UNFOLD des autres suites).
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const MIME = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const assets = path.join(__dirname, '..', '..', 'app', 'src', 'main', 'assets');
let fails = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };
const srv = http.createServer((q, res) => { let p = q.url.split('?')[0]; if (p === '/') p = '/index.html';
  try { res.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream', 'cache-control': 'no-cache' }); res.end(fs.readFileSync(path.join(assets, p))); } catch (e) { res.writeHead(404); res.end(); } });
const U = 'http://localhost:8798/';

(async () => {
  await new Promise(r => srv.listen(8798, r));
  const b = await chromium.launch(), errs = [];
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' }), p = await ctx.newPage();
  p.on('pageerror', e => errs.push(e.message));
  await p.goto(U); await p.waitForSelector('#onb h2');
  await p.fill('#p-nom', 'Martin'); await p.fill('#p-prenom', 'Claire'); await p.click('#o-next'); await p.click('#q-skip');
  await p.fill('#c-nom', 'Martin'); await p.fill('#c-prenom', 'Léa'); await p.fill('#c-naissance', '2025-03-01'); await p.click('#o-next');
  await p.fill('#k-start', '2026-09-07'); await p.click('#o-next'); await p.waitForSelector('#cal', { state: 'attached' });
  const folds = () => p.$$eval('#screen .fold', bs => bs.map(b => [b.textContent.trim(), b.getAttribute('aria-expanded')]));
  const fold = (title) => p.locator('#screen .fold', { hasText: title }).first();

  // Onglet Mois
  let f = await folds();
  const titres = f.map(x => x[0]);
  ok(['Mois', 'Calendrier du mois', 'Mois enregistrés', 'Partager le résultat', 'Calcul de la paie du mois'].every(t => titres.some(x => x.startsWith(t))) && titres.some(x => x.startsWith('Récapitulatif')),
    'FR-C3-1 : onglet Mois, panneaux et tableaux à titre repliables (' + titres.length + ')');
  ok(f.every(x => x[1] === 'false'), 'FR-C3-2 : tout est replié par défaut');
  ok(await p.locator('#cal').isHidden() && await p.locator('#pay .tr').first().isHidden() && await p.locator('#month').isHidden(), 'FR-C3-2 : seul le titre est visible');
  ok(await p.locator('#save-month').isVisible() && /Résultat/.test(await p.textContent('#result-sec h2')), 'hors périmètre : « Résultat » et le bouton Enregistrer restent visibles');
  const chev = await p.evaluate(() => { const b = document.querySelector('#screen .fold'); return getComputedStyle(b, '::after').content; });
  ok(/▸/.test(chev), 'FR-C3-2 : chevron ▸ quand replié');
  await fold('Calendrier du mois').click();
  ok(await p.locator('#cal').isVisible() && await fold('Calendrier du mois').getAttribute('aria-expanded') === 'true', 'FR-C3-3 : toucher le titre déplie le calendrier');
  ok(/▾/.test(await p.evaluate(() => getComputedStyle([...document.querySelectorAll('#screen .fold')].find(b => b.textContent.includes('Calendrier')), '::after').content)), 'FR-C3-2 : chevron ▾ quand déplié');
  await fold('Calcul de la paie du mois').click();
  ok(await p.locator('#pay .tr').first().isVisible(), 'FR-C3-3 : le tableau de calcul se déplie');
  await p.locator('#cal button.day:not([disabled])').nth(3).click();
  ok(await p.locator('#cal').isVisible() && await p.locator('#pay .tr').first().isVisible() && await fold('Calcul de la paie du mois').getAttribute('aria-expanded') === 'true', 'FR-C3-4 : recalcul après un toucher, les blocs restent dépliés');
  ok(await p.locator('#recap .tr').first().isHidden(), 'FR-C3-4 : le récapitulatif, non déplié, reste replié');
  await fold('Calendrier du mois').click(); ok(await p.locator('#cal').isHidden(), 'FR-C3-3 : toucher de nouveau replie');
  await fold('Mois enregistrés').focus(); await p.keyboard.press('Enter');
  ok(await p.locator('#hist').isVisible(), 'NFR-C3-1 : Entrée au clavier déplie');
  const size = await fold('Mois enregistrés').boundingBox(); ok(size.height >= 24, 'NFR-C3-1 : cible ≥ 24 px (' + Math.round(size.height) + ' px)');

  // Onglet Année (le tableau Total n'existe qu'avec un mois enregistré)
  await p.click('#save-month'); await p.waitForTimeout(200);
  await p.click('[data-tab=annee]'); await p.waitForSelector('#y-tot', { state: 'attached' });
  f = await folds();
  ok(f.length >= 2 && f.every(x => x[1] === 'false') && await p.locator('#y-tot .tr').first().isHidden(), 'FR-C3-1/2 : onglet Année replié (' + f.map(x => x[0]).join(' | ') + ')');
  await fold('Total').click(); ok(await p.locator('#y-tot .tr').first().isVisible(), 'FR-C3-3 : Total se déplie');

  // Onglet Réglages
  await p.click('[data-tab=reglages]'); await p.waitForSelector('#p-nom', { state: 'attached' });
  f = await folds();
  ok(['Profil du parent', 'Second parent', 'Enfant', 'Contrat et tarifs'].every(t => f.some(x => x[0].startsWith(t))) && f.every(x => x[1] === 'false'), 'FR-C3-1/2 : onglet Réglages replié');
  ok(await p.locator('#p-nom').isHidden(), 'FR-C3-2 : champs masqués');
  await fold('Profil du parent').click();
  ok(await p.locator('#p-nom').isVisible() && (await p.inputValue('#p-nom')) === 'Martin' && await p.locator('#sv-p').isVisible(), 'FR-C3-5 : contenu identique une fois déplié');

  // À saisir hors périmètre
  await p.click('[data-tab=saisir]'); await p.waitForSelector('.pj');
  ok(await p.locator('#screen .fold').count() === 0, 'hors périmètre : onglet À saisir inchangé');

  // Nouveau lancement : tout replié
  await p.reload(); await p.waitForSelector('#cal', { state: 'attached' });
  ok((await folds()).every(x => x[1] === 'false'), 'FR-C3-4 : au lancement suivant, tout est replié');

  ok(errs.length === 0, 'aucune erreur JS' + (errs.length ? ' : ' + errs.join(' | ') : ''));
  await b.close(); srv.close();
  console.log(fails ? fails + ' échec(s)' : 'tout est vert');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
