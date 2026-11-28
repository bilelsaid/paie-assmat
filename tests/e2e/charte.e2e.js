// Charte de couleurs (TE-C1 à TE-C4). Spec : docs/specs/05-charte-couleurs.md, FR-C1-1, 2, 4, 5, 8, NFR-C1-3.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const MIME = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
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
    await ctx.close();
  }
  ok(errs.length === 0, 'aucune erreur JS ' + errs.join('|'));
  await b.close(); srv.close(); process.exit(fails ? 1 : 0);
})();
