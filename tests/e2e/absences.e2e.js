// F5 de bout en bout : absence en heures, déduction art. 111, entretien horaire, Pajemploi, ancienne règle.
// Spec : docs/specs/09-absences-heures.md. Tests TF6 à TF10, TF12, TF13 (partie e2e).
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const MIME = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const assets = path.join(__dirname, '..', '..', 'app', 'src', 'main', 'assets');
let fails = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };
const srv = http.createServer((q, res) => { let p = q.url.split('?')[0]; if (p === '/') p = '/index.html';
  try { res.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream', 'cache-control': 'no-cache' }); res.end(fs.readFileSync(path.join(assets, p))); } catch (e) { res.writeHead(404); res.end(); } });
const U = 'http://localhost:8796/';
const norm = (s) => s.replace(/[  ]/g, ' ');

(async () => {
  await new Promise(r => srv.listen(8796, r));
  const b = await chromium.launch(), errs = [];
  // Sections repliables (spec 10, C3) : ce parcours vérifie les contenus, il garde les sections dépliées (comportement par défaut testé dans sections.e2e.js).
  { const nc = b.newContext.bind(b); b.newContext = async (o) => { const c = await nc(o); await c.addInitScript(() => { window.PAIE_UNFOLD = true; }); return c; }; }
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' }), p = await ctx.newPage();
  p.on('pageerror', e => errs.push(e.message));
  await p.goto(U); await p.waitForSelector('#onb h2');
  await p.fill('#p-nom', 'Martin'); await p.fill('#p-prenom', 'Claire'); await p.click('#o-next'); await p.click('#q-skip');
  await p.fill('#c-nom', 'Martin'); await p.fill('#c-prenom', 'Léa'); await p.fill('#c-naissance', '2025-03-01'); await p.click('#o-next');
  await p.fill('#k-start', '2026-09-07'); await p.click('#o-next'); await p.waitForSelector('#cal');
  const goMonth = async (y, m) => { await p.fill('#year', String(y)); await p.selectOption('#month', String(m)); await p.waitForTimeout(100); };
  const pay = async () => norm(await p.textContent('#pay'));
  const day = (n) => p.locator('#cal button.day').nth(n - 1);

  // TF1 / FR-F5-1 : salaire mensualisé
  await goMonth(2026, 12);
  ok(/Salaire mensualisé\s*197 h × 5,50 € = 1 083,50 €/.test(await pay()) && /Salaire net\s*1 083,50 €/.test(await pay()), 'FR-F5-1 : décembre 2026 = 1 083,50 € (25 décembre payé)');
  await goMonth(2026, 11); ok(/Salaire net\s*1 083,50 €/.test(await pay()), 'FR-F5-1 : novembre 2026 = 1 083,50 €');
  ok(await p.locator('#unp-l').isHidden(), 'FR-F5-10 : plus de champ « jours non rémunérés » sans ancienne saisie');

  // TF6 / FR-F5-2 : matinée en 3 touchers (mode, jour, Matinée) + saisie de 4 h
  await goMonth(2026, 12);
  await p.click('#mode-h'); ok(await p.getAttribute('#mode-h', 'aria-pressed') === 'true', 'FR-F5-2 : mode Absence en heures');
  await day(2).click(); await p.waitForSelector('#ab:not([hidden]) #ab-t');
  ok(await p.evaluate(() => document.activeElement.id) === 'ab-t', 'NFR-F5-5 : focus sur le type');
  ok((await p.inputValue('#ab-t')) === 'am' && await p.locator('#ab-t option').count() === 3, 'FR-F5-3 : 3 types, assistante maternelle par défaut');
  await p.click('#ab [data-h]:nth-child(2)'); ok((await p.inputValue('#ab-h')) === '4.5', 'FR-F5-2 : Matinée = moitié de 9 h');
  await p.fill('#ab-h', '4'); await p.click('#ab-ok');
  ok(/4 h/.test(await day(2).textContent()) && /absence 4 h/.test(await day(2).getAttribute('aria-label')), 'FR-F5-2 : badge « 4 h » sur le 2');
  ok(await p.evaluate(() => document.activeElement.textContent.trim().startsWith('2')), 'NFR-F5-5 : focus rendu au jour');
  let t = await pay();
  ok(/1 083,50 € × 4 h ÷ 209 h = 20,74 €/.test(t) && /Salaire net\s*1 062,76 €/.test(t), 'FR-F5-4 / FR-F5-8 : déduction 20,74 €, salaire 1 062,76 €');
  ok(/Indemnité d'entretien\s*150,89 €/.test(t), 'FR-F5-6 : entretien 21 × 7 € + 3,89 € = 150,89 €');
  ok(/Absence de l'assistante maternelle \(non payée\), 4 h/.test(t) && /article|articles 109-1, 111/.test(t), 'FR-F5-8 : liste des absences et lien vers la convention');
  ok(/Absences non payées : 4 h \(20,74 €\)/.test(norm(await p.inputValue('#msg'))), 'FR-F5-12 : message partagé');

  // Erreurs, férié, congé, Échap
  await day(3).click(); await p.fill('#ab-h', '0'); await p.click('#ab-ok');
  ok((await p.textContent('#e-ab-h')) === 'Entre 0,25 h et 9 h', 'FR-F5-2 : 0 h refusé');
  await p.fill('#ab-h', '10'); await p.click('#ab-ok'); ok((await p.textContent('#e-ab-h')) === 'Entre 0,25 h et 9 h', 'FR-F5-2 : 10 h refusé');
  await p.keyboard.press('Escape'); ok(await p.locator('#ab').isHidden(), 'NFR-F5-5 : Échap ferme le panneau');
  await day(25).click(); ok((await p.textContent('#ab-msg')) === 'Jour férié', 'FR-F5-11 : jour férié');
  await p.click('#mode-cp'); await day(22).click(); await p.click('#mode-h'); await day(22).click();
  ok((await p.textContent('#ab-msg')) === 'Ce jour est déjà un congé', 'FR-F5-11 : congé payé');
  t = await pay(); ok(/Salaire net\s*1 062,76 €/.test(t), 'FR-F5-1 : le congé ne change pas le salaire');

  // TF7 / FR-F5-7 : Pajemploi
  await p.click('[data-tab=saisir]'); await p.waitForSelector('.pj');
  const pj = norm(await p.textContent('#screen'));
  ok(/Jours d'activité\s*21/.test(pj) && /Nombre d'heures normales\s*193/.test(pj) && /Salaire net \(€\)\s*1 062,76/.test(pj) && /entretien \(€\)\s*143,89/.test(pj),
    'FR-F5-7 : 21 jours (congé du 22 exclu), 193 h, 1 062,76 €, entretien 143,89 €');
  await p.click('[data-tab=mois]'); await p.waitForSelector('#cal');

  // Persistance
  await p.reload(); await p.waitForSelector('#cal'); await goMonth(2026, 12);
  ok(/4 h/.test(await day(2).textContent()), 'données : absence en heures gardée après redémarrage');
  ok((await p.evaluate(() => DB.all('days'))).some(d => d.date === '2026-12-02' && d.type === 'am' && d.hours === 4), 'données : enregistrée dans le store days (type am, 4 h)');
  await p.click('#save-month'); await p.waitForTimeout(200);
  const rec = await p.evaluate(() => DB.get('months', 'c1|2026-12'));
  ok(rec.rule === 'art111' && rec.deduction === 20.74 && rec.hPrevues === 209 && rec.absH.length === 1, 'FR-F5-9 : mois enregistré avec la nouvelle règle');

  // TF9 / FR-F5-9 : mois enregistré avec l'ancienne règle
  await p.evaluate(async () => { await DB.put('months', { key: 'c1|2026-11', contractId: 'c1', year: 2026, month: 11, rate: 5.5, indem: 7, hpd: 9, hsup: 2, unpaid: 0, cp: [], abs: [], mensu: 20, heures: 182, salaire: 1001, accueil: 20, entretien: 140, total: 1141, cpOuvres: 0, cpo: 0, status: 'declare', copied: {} }); });
  await p.reload(); await p.waitForSelector('#cal'); await goMonth(2026, 11);
  ok(/enregistré avec l'ancienne règle \(1 141,00 €\)\. Le recalculer donne 1 223,50 €/.test(norm(await p.textContent('#old-rule'))), 'FR-F5-9 : ancien et nouveau montant affichés');
  ok((await p.evaluate(() => DB.get('months', 'c1|2026-11'))).total === 1141, 'N6 : montant enregistré inchangé tant qu\'on ne recalcule pas');
  await p.click('#old-keep'); ok((await p.textContent('#old-rule')) === '', 'FR-F5-9 : Garder');
  await p.reload(); await p.waitForSelector('#cal'); await goMonth(2026, 11); await p.click('#old-redo'); await p.waitForTimeout(200);
  const nov = await p.evaluate(() => DB.get('months', 'c1|2026-11'));
  ok(nov.rule === 'art111' && nov.total === 1223.5 && nov.status === 'declare', 'FR-F5-9 : Recalculer applique la nouvelle règle');

  // TF10 / FR-F5-10 : ancien nombre de jours non rémunérés
  await p.evaluate(async () => { await DB.put('months', { key: 'c1|2026-10', contractId: 'c1', year: 2026, month: 10, rate: 5.5, indem: 7, hpd: 9, hsup: 2, unpaid: 2, cp: [], abs: [], mensu: 20, heures: 182, salaire: 1001, accueil: 22, entretien: 154, total: 1155, cpOuvres: 0, cpo: 0, status: 'brouillon', copied: {} }); });
  await p.reload(); await p.waitForSelector('#cal'); await goMonth(2026, 10);
  t = await pay();
  ok(await p.locator('#unp-l').isVisible() && /Heures d'absence non payées\s*18 h/.test(t), 'FR-F5-10 : 2 jours non datés = 18 h d\'absence');

  // FR-F5-13 (2.1.1) : absence non autorisée la veille du 25 décembre, le férié est déduit (art. 47-2)
  await goMonth(2026, 12); await p.click('#mode-h'); await day(24).click(); await p.waitForSelector('#ab-auth');
  ok(!(await p.isChecked('#ab-auth')), 'FR-F5-13 : absence de l\'assistante maternelle non autorisée par défaut');
  await p.selectOption('#ab-t', 'sans-solde'); ok(await p.isChecked('#ab-auth'), 'FR-F5-13 : congé sans solde autorisé par défaut');
  await p.selectOption('#ab-t', 'am'); await p.click('#ab-ok');
  t = await pay();
  ok(/Fériés non payés \(art\. 47-2\)\s*25\/12\/2026/.test(t) && /1 083,50 € × 22 h ÷ 209 h = 114,05 €/.test(t), 'FR-F5-13 : 25 décembre déduit (4 h + 9 h + 9 h = 22 h)');
  await day(24).click(); await p.check('#ab-auth'); await p.click('#ab-ok');
  t = await pay();
  ok(await p.locator('#fer-np').count() === 0 && /1 083,50 € × 13 h ÷ 209 h = 67,39 €/.test(t), 'FR-F5-13 : absence autorisée, le 25 reste payé');
  ok((await p.evaluate(() => DB.all('days'))).some(d => d.date === '2026-12-24' && d.auth === true), 'FR-F5-13 : autorisation enregistrée');

  // FR-F5-14 (2.2.0) : congés au-delà des droits acquis non payés, sauf anticipation accordée (onglet Congés)
  await goMonth(2026, 10); await p.click('#mode-cp'); await p.fill('#leave-from', '2026-10-19'); await p.fill('#leave-n', '5'); await p.click('#leave-add');
  t = await pay();
  ok(/Congés au-delà des droits \(non payés\)\s*23\/10\/2026/.test(t) && /1 083,50 € × 27 h ÷ 200 h/.test(t), 'FR-F5-14 : le 23 octobre, 5e jour de congé pour 4 acquis, est déduit (9 h + 18 h d\'ancienne saisie)');
  await p.clock.setFixedTime(new Date('2026-10-30T10:00:00'));
  await p.click('[data-tab=conges]'); await p.waitForSelector('#lv-ex');
  ok(await p.isChecked('#lv-ant0'), 'FR-F5-14 : « non payés » par défaut');
  await p.check('#lv-ant1'); await p.waitForSelector('#lv-ant1:checked');
  ok((await p.evaluate(() => DB.all('leave_years'))).some(l => l.key === 'c1|2026' && l.anticip === true), 'FR-F5-14 : anticipation enregistrée pour la période 2026-2027');
  await p.click('[data-tab=mois]'); await p.waitForSelector('#cal'); await goMonth(2026, 10);
  ok(await p.locator('#cp-np').count() === 0 && /1 083,50 € × 18 h ÷ 200 h/.test(await pay()), 'FR-F5-14 : anticipation accordée, le congé n\'est plus déduit (reste l\'ancienne saisie)');

  // TF20 / FR-F5-15 (2.2.1) : bouton i, formule avec les chiffres du mois et lien vers la convention
  await goMonth(2026, 11); await p.click('#mode-h'); await day(4).click(); await p.fill('#ab-h', '3'); await p.click('#ab-ok');
  ok(await p.locator('#pay button.info').count() === 3 && await p.getAttribute('#i-hp', 'aria-expanded') === 'false' && await p.locator('#t-hp').isHidden(), 'FR-F5-15 : 3 boutons i, formules masquées');
  ok(await p.getAttribute('#i-hp', 'aria-label') === 'Comment c\'est calculé ?', 'FR-F5-15 : nom accessible');
  await p.click('#i-hp');
  ok(await p.locator('#t-hp').isVisible() && await p.getAttribute('#i-hp', 'aria-expanded') === 'true' && /21 jours × 9 h \+ 2 h = 191 h/.test(norm(await p.textContent('#t-hp'))), 'FR-F5-15 : heures prévues = 21 jours × 9 h + 2 h = 191 h');
  ok(/KALIARTI000043942296$/.test(await p.getAttribute('#t-hp a', 'href')) && (await p.textContent('#t-hp a')) === 'Article 111 – Déduction des périodes d\'absence', 'FR-F5-15 : nom de l\'article 111 en lien direct vers Légifrance');
  await p.click('#i-ded'); ok(/1 083,50 € × 3 h ÷ 191 h = 17,02 €/.test(norm(await p.textContent('#t-ded'))), 'FR-F5-15 : déduction = 1 083,50 € × 3 h ÷ 191 h = 17,02 €');
  await p.click('#i-hn'); const hn = norm(await p.textContent('#t-hn'));
  const hnLinks = await p.$$eval('#t-hn a', as => as.map(a => [a.textContent, a.getAttribute('href')]));
  ok(/197 h − 3 h = 194 h/.test(hn) && hnLinks.length === 2 && /^Article 109-1 – /.test(hnLinks[0][0]) && /KALIARTI000043942289$/.test(hnLinks[0][1]) && /KALIARTI000043942296$/.test(hnLinks[1][1]), 'FR-F5-15 : heures normales = 197 h − 3 h = 194 h, liens vers les articles 109-1 et 111');
  await p.click('#i-hp'); ok(await p.locator('#t-hp').isHidden() && await p.locator('#t-ded').isVisible(), 'FR-F5-15 : chaque bouton bascule son seul texte');

  // TF13 / NFR-F5-5 : 320 px
  await p.setViewportSize({ width: 320, height: 700 }); await goMonth(2026, 12); await p.click('#mode-h'); await day(2).click();
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'NFR-F5-5 : 320 px sans défilement horizontal');
  ok(await p.evaluate(() => [...document.querySelectorAll('#ab input, #ab select')].every(i => i.closest('label'))), 'NFR-F5-5 : champs du panneau nommés');

  ok(errs.length === 0, 'aucune erreur JS' + (errs.length ? ' : ' + errs.join(' | ') : ''));
  await b.close(); srv.close();
  console.log(fails ? fails + ' échec(s)' : 'tout est vert');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
