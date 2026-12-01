// Charte de couleurs (C1, spec 05 : FR-C1-1, 2, 4, 5, 8, NFR-C1-3) et ambiance petite enfance (C2, spec 06 : FR-C2-1 à 7, NFR-C2-6).
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const MIME = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const assets = path.join(__dirname, '..', '..', 'app', 'src', 'main', 'assets');
const ref = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'backup-android-1.1.0.json'), 'utf8')).data;
let fails = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fails++; };
const srv = http.createServer((q, res) => { let p = q.url.split('?')[0]; if (p === '/') p = '/index.html';
  try { res.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream', 'cache-control': 'no-cache' }); res.end(fs.readFileSync(path.join(assets, p))); } catch (e) { res.writeHead(404); res.end(); } });
// Couleur calculée → #RRGGBB ; une couleur transparente (alpha 0) n'est pas une couleur visible.
const hex = (rgb) => { const n = rgb.match(/[\d.]+/g); if (n.length > 3 && Number(n[3]) === 0) return 'TRANSPARENT'; return '#' + n.slice(0, 3).map(x => Number(x).toString(16).padStart(2, '0')).join('').toUpperCase(); };
const lum = (h) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4).reduce((a, c, i) => a + c * [0.2126, 0.7152, 0.0722][i], 0);
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
(async () => {
  await new Promise(r => srv.listen(8793, r));
  const b = await chromium.launch(), errs = [];
  // Sections repliables (spec 10, C3) : ce parcours vérifie les contenus, il garde les sections dépliées (comportement par défaut testé dans sections.e2e.js).
  { const nc = b.newContext.bind(b); b.newContext = async (o) => { const c = await nc(o); await c.addInitScript(() => { window.PAIE_UNFOLD = true; }); return c; }; }
  for (const scheme of ['light', 'dark']) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', colorScheme: scheme }), pg = await ctx.newPage();
    pg.on('pageerror', e => errs.push(e.message));
    await pg.goto('http://localhost:8793/'); await pg.waitForSelector('#onb:not([hidden])');
    await pg.evaluate(async (d) => { for (const s of ['profile', 'settings']) await DB.put(s, d[s]);
      for (const s of ['children', 'contracts', 'months', 'payments']) for (const r of d[s]) await DB.put(s, r);
      await DB.put('days', { key: 'c1|2026-11-02', contractId: 'c1', date: '2026-11-02', type: 'cp' });
      await DB.put('days', { key: 'c1|2026-11-05', contractId: 'c1', date: '2026-11-05', type: 'abs' }); }, ref);
    await pg.reload(); await pg.waitForSelector('#cal');
    await pg.fill('#year', '2026'); await pg.dispatchEvent('#year', 'change'); await pg.selectOption('#month', '11');
    await pg.waitForSelector('#cal .day.cp');
    const t = scheme === 'light' ? 'clair' : 'sombre';
    const css = (sel, prop) => pg.$eval(sel, (e, p) => getComputedStyle(e)[p], prop);
    // FR-C1-1 / FR-C1-2 : fond et bouton principal
    const bg = hex(await pg.evaluate(() => getComputedStyle(document.body).backgroundColor));
    ok(bg === (scheme === 'light' ? '#FFF8F1' : '#0F1626'), `${t} FR-C1-1/2 : fond ${bg}`);
    // FR-C1-4 / NFR-C1-3 : jour CP lisible par son libellé et contour ≥ 3:1
    const cp = pg.locator('#cal .day.cp').first();
    ok(await cp.count() > 0 && (await cp.textContent()).includes('CP'), `${t} FR-C1-4 : un jour CP affiche « CP »`);
    const cpBorder = hex(await cp.evaluate(e => getComputedStyle(e).borderTopColor)), surface = hex(await css('.panel', 'backgroundColor'));
    ok(cpBorder !== 'TRANSPARENT' && ratio(cpBorder, surface) >= 3, `${t} FR-C1-4 : contour CP ${cpBorder} sur ${surface}` + (cpBorder === 'TRANSPARENT' ? '' : ` = ${ratio(cpBorder, surface).toFixed(2)}:1`));
    const hol = pg.locator('#cal .day.hol').first();
    ok(await hol.count() > 0 && (await hol.textContent()).includes('férié'), `${t} NFR-C1-3 : un jour férié affiche « férié »`);
    // FR-C1-5 : absence en sable, texte barré conservé
    const abs = pg.locator('#cal .day.abs').first();
    const absBg = hex(await abs.evaluate(e => getComputedStyle(e).backgroundColor));
    ok(absBg === (scheme === 'light' ? '#ECE6DE' : '#3A3530'), `${t} FR-C1-5 : fond absence ${absBg}`);
    ok((await abs.evaluate(e => getComputedStyle(e).textDecorationLine)).includes('line-through') && (await abs.textContent()).includes('abs'), `${t} FR-C1-5 : absence barrée et libellée`);
    // FR-C1-8 : contour de focus clavier = --focus
    await pg.focus('#save-month'); await pg.keyboard.press('Shift+Tab'); await pg.keyboard.press('Tab');
    const out = hex(await pg.evaluate(() => getComputedStyle(document.activeElement).outlineColor));
    ok(out === (scheme === 'light' ? '#2B57B8' : '#8DB1FF'), `${t} FR-C1-8 : contour de focus ${out}`);
    ok(!(await pg.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)), `${t} : pas de défilement horizontal`);
    await pg.screenshot({ path: path.join(require('os').tmpdir(), `charte-mois-${scheme}.png`), fullPage: true });

    // ---- C2 (spec 06) ----
    const C = scheme === 'light' ? { head: '#FFE6D6', ink: '#A3462B', line: '#D9703F', warm: '#FFD3BD', accent: '#3A62A8' } : { head: '#3A2B2E', ink: '#FFB599', line: '#E8916A', warm: '#7A4A38', accent: '#4A6FB5' };
    ok(hex(await css('#save-month', 'backgroundColor')) === C.accent, `${t} FR-C2-6 : bouton principal ${C.accent}`);
    ok(hex(await css('.panel h2', 'color')) === C.ink, `${t} FR-C2-2 : titre de section en --warm-ink`);
    const neutral = pg.locator('.badge:not(.ok):not(.warn):not(.bad)').first();
    ok(await neutral.count() > 0 && hex(await neutral.evaluate(e => getComputedStyle(e).backgroundColor)) === C.warm, `${t} FR-C2-4 : badge « brouillon » en --warm`);
    const rad = async (sel) => pg.$eval(sel, e => getComputedStyle(e).borderTopLeftRadius);
    ok(await rad('.panel') === '16px' && await rad('#save-month') === '999px' && await rad('#cal .day') === '12px' && await rad('#year') === '12px', `${t} FR-C2-5 : rayons carte 16, bouton 999, case 12, champ 12`);
    for (const tab of ['mois', 'saisir', 'conges', 'paiements', 'annee', 'reglages']) {
      await pg.click(`[data-tab=${tab}]`); await pg.waitForSelector('#screen header');
      const hb = hex(await css('#screen header', 'backgroundColor')), act = pg.locator('#tabs button[aria-current=page]');
      const ac = hex(await act.evaluate(e => getComputedStyle(e).color)), sh = await act.evaluate(e => getComputedStyle(e).boxShadow);
      const shc = sh.match(/rgba?\([^)]*\)/); const ok3 = shc && hex(shc[0]) === C.line;
      ok(hb === C.head && ac === C.ink && ok3, `${t} FR-C2-1/3 ${tab} : bandeau ${hb}, onglet ${ac}, barre ${shc ? hex(shc[0]) : '?'}`);
    }
    const sav = pg.locator('img.illu[src="illu-sauvegarde.svg"]');
    ok(await sav.count() === 1 && await sav.getAttribute('alt') === '' && await sav.getAttribute('aria-hidden') === 'true' && await sav.isVisible(), `${t} FR-C2-7 : illustration Sauvegarde dans Réglages`);
    await pg.click('[data-tab=annee]'); while (!(await pg.textContent('h1')).includes('2025')) { const y = Number((await pg.textContent('h1')).slice(-4)); await pg.click(y < 2025 ? '#y-next' : '#y-prev'); }
    ok(await pg.locator('img.illu[src="illu-vide.svg"]').isVisible(), `${t} FR-C2-7 : illustration de l'état vide sur Année 2025`);
    const nIllu = await pg.locator('img.illu').count();
    await pg.emulateMedia({ media: 'print' }); ok(nIllu > 0 && !(await pg.locator('img.illu').first().isVisible()), `${t} FR-C2-7 : illustrations masquées à l'impression (${nIllu} sur l'écran)`); await pg.emulateMedia({ media: 'screen' });
    await ctx.close();
  }

  // C2 : assistant et état vide de Paiements (sans mois enregistré), largeurs 360 et 1280 px
  { const ctx = await b.newContext({ viewport: { width: 360, height: 800 }, serviceWorkers: 'block' }), pg = await ctx.newPage();
    pg.on('pageerror', e => errs.push(e.message));
    await pg.goto('http://localhost:8793/'); await pg.waitForSelector('#onb:not([hidden])');
    const wb = pg.locator('#onb img.illu[src="illu-bienvenue.svg"]');
    ok(await wb.isVisible() && await wb.getAttribute('alt') === '' && await wb.getAttribute('aria-hidden') === 'true', 'FR-C2-7 : illustration Bienvenue dans l\'assistant');
    ok(hex(await pg.$eval('#onb header', e => getComputedStyle(e).backgroundColor)) === '#FFE6D6', 'FR-C2-1 : bandeau dans l\'assistant');
    await pg.evaluate(async (d) => { for (const s of ['profile', 'settings']) await DB.put(s, d[s]); for (const s of ['children', 'contracts']) for (const r of d[s]) await DB.put(s, r); }, ref);
    await pg.reload(); await pg.waitForSelector('#cal');
    await pg.click('[data-tab=paiements]');
    ok(await pg.locator('img.illu[src="illu-vide.svg"]').isVisible() && (await pg.textContent('#screen')).includes('Enregistre d\'abord un mois'), 'FR-C2-7 : illustration de l\'état vide sur Paiements');
    for (const w of [360, 1280]) { await pg.setViewportSize({ width: w, height: 800 });
      for (const tab of ['mois', 'saisir', 'conges', 'paiements', 'annee', 'reglages']) { await pg.click(`[data-tab=${tab}]`); await pg.waitForSelector('#screen header');
        ok(!(await pg.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)), `NFR-C2-6 : ${w} px, ${tab} sans défilement horizontal`); } }
    await ctx.close(); }
  ok(errs.length === 0, 'aucune erreur JS ' + errs.join('|'));
  await b.close(); srv.close(); process.exit(fails ? 1 : 0);
})();
