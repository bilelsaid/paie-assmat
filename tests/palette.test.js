// Charte de couleurs (TC1 à TC6). Spec : docs/specs/05-charte-couleurs.md, FR-C1-n / NFR-C1-n.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), path = require('path');
const assets = path.join(__dirname, '..', 'app', 'src', 'main', 'assets');
const css = fs.readFileSync(path.join(assets, 'style.css'), 'utf8');

// Blocs de variables : clair, sombre (préférence système), sombre (data-theme).
function block(re) { const m = css.match(re); assert.ok(m, 'bloc introuvable : ' + re); const o = {}; for (const v of m[1].matchAll(/--([a-z-]+)\s*:\s*(#[0-9A-Fa-f]{6})/g)) o[v[1]] = v[2].toUpperCase(); return o; }
const light = block(/^:root\{([^}]*)\}/m);
const darkPref = block(/@media \(prefers-color-scheme: dark\)\{\s*:root:not\(\[data-theme="light"\]\)\{([^}]*)\}/);
const darkAttr = block(/:root\[data-theme="dark"\]\{([^}]*)\}/);

function lum(h) { return [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4).reduce((a, c, i) => a + c * [0.2126, 0.7152, 0.0722][i], 0); }
function ratio(a, b) { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }

// Palette de référence : spec 05 (C1), modifiée par la spec 06 (C2) pour --accent, et complétée par --head, --warm-ink, --warm-line.
const REF = {
  light: { bg: '#FFF8F1', surface: '#FFFFFF', ink: '#14213D', muted: '#545E78', line: '#7E879D', accent: '#3A62A8', 'accent-ink': '#FFFFFF', focus: '#2B57B8', go: '#2E6B47', 'go-ink': '#FFFFFF',
    cp: '#FFE07A', 'on-cp': '#14213D', hol: '#FFC48A', 'on-hol': '#14213D', sat: '#CFE5FA', sun: '#F8D2DA', abs: '#ECE6DE', total: '#F3E9DD', warm: '#FFD3BD', err: '#B3261E', 'err-ink': '#FFFFFF',
    head: '#FFE6D6', 'warm-ink': '#A3462B', 'warm-line': '#D9703F' },
  dark: { bg: '#0F1626', surface: '#172036', ink: '#E8ECF5', muted: '#A3AEC6', line: '#6E7A99', accent: '#4A6FB5', 'accent-ink': '#FFFFFF', focus: '#8DB1FF', go: '#347A4E', 'go-ink': '#FFFFFF',
    cp: '#E8CF6A', 'on-cp': '#1B1700', hol: '#E9A877', 'on-hol': '#1B1400', sat: '#2C4A6B', sun: '#6B3A4A', abs: '#3A3530', total: '#2A2F45', warm: '#7A4A38', err: '#FF8A80', 'err-ink': '#2A0500',
    head: '#3A2B2E', 'warm-ink': '#FFB599', 'warm-line': '#E8916A' }
};
// Paires contrôlées : [premier plan, fond, seuil].
const PAIRS = [
  ['ink', 'bg', 4.5], ['ink', 'surface', 4.5], ['muted', 'surface', 4.5], ['muted', 'bg', 4.5],
  ['accent-ink', 'accent', 4.5], ['go-ink', 'go', 4.5], ['focus', 'surface', 4.5], ['focus', 'bg', 3],
  ['line', 'surface', 3], ['line', 'bg', 3],
  ['on-cp', 'cp', 4.5], ['on-hol', 'hol', 4.5], ['ink', 'sat', 4.5], ['ink', 'sun', 4.5], ['muted', 'abs', 4.5], ['ink', 'total', 4.5], ['ink', 'warm', 4.5],
  ['err', 'surface', 4.5], ['err-ink', 'err', 4.5],
  // C2 (spec 06)
  ['accent', 'bg', 3], ['ink', 'head', 4.5], ['muted', 'head', 4.5], ['warm-ink', 'surface', 4.5], ['warm-ink', 'bg', 4.5], ['warm-line', 'surface', 3]
];

test('TC7 FR-C2-5 : variables de rayon (cartes 16, champs 12, cases 12, pilule 999)', () => {
  const r = {}; for (const v of css.match(/^:root\{([^}]*)\}/m)[1].matchAll(/--(r-[a-z]+)\s*:\s*(\d+)px/g)) r[v[1]] = Number(v[2]);
  assert.deepEqual(r, { 'r-card': 16, 'r-field': 12, 'r-day': 12, 'r-pill': 999 });
});

test('TC8 FR-C2-7 / FR-C2-8 / NFR-C2-3 / NFR-C2-5 : 3 illustrations locales, légères, sans script, pré-cachées', () => {
  const names = ['illu-bienvenue.svg', 'illu-vide.svg', 'illu-sauvegarde.svg'];
  const sw = fs.readFileSync(path.join(assets, 'sw.js'), 'utf8');
  let total = 0;
  for (const n of names) {
    const p = path.join(assets, n); assert.ok(fs.existsSync(p), 'manquant : ' + n);
    const s = fs.readFileSync(p, 'utf8'); const size = Buffer.byteLength(s.replace(/\r/g, '')); total += size;
    assert.ok(size <= 1536, n + ' : ' + size + ' octets > 1,5 Ko');
    assert.ok(/^<svg[^>]*viewBox=/.test(s.trim()) && !/<svg[^>]*\s(width|height)=/.test(s), n + ' : viewBox sans dimensions fixes');
    for (const bad of [/<script/i, /href\s*=\s*["']https?:/i, /<text/i, /<style/i, /@import/i, /\son[a-z]+\s*=/i]) assert.ok(!bad.test(s), n + ' contient ' + bad);
    assert.ok(sw.includes("'" + n + "'"), n + ' absent de FILES dans sw.js');
  }
  assert.ok(total <= 4096, 'total ' + total + ' octets > 4 Ko');
});

test('TC1 FR-C1-1 / FR-C1-2 : les variables ont les valeurs de la palette de référence (clair et sombre)', () => {
  for (const [k, v] of Object.entries(REF.light)) assert.equal(light[k], v, 'clair --' + k);
  for (const [k, v] of Object.entries(REF.dark)) assert.equal(darkPref[k], v, 'sombre --' + k);
});

test('TC2 NFR-C1-1 / NFR-C1-2 / NFR-C1-7 : chaque paire atteint son seuil WCAG, en clair et en sombre', () => {
  const fails = [];
  for (const [name, p] of [['clair', light], ['sombre', darkPref]]) for (const [a, b, t] of PAIRS) {
    assert.ok(p[a] && p[b], name + ' : variable manquante --' + (p[a] ? b : a));
    const r = ratio(p[a], p[b]); if (r < t) fails.push(`${name} --${a}/--${b} ${r.toFixed(2)}:1 < ${t}:1`);
  }
  assert.deepEqual(fails, []);
});

test('TC3 D3 : les deux blocs sombres (préférence système et data-theme) sont identiques', () => {
  assert.deepEqual(darkAttr, darkPref);
});

test('TC4 FR-C1-3 : aucune couleur écrite en dur hors des blocs de variables et du style d\'impression', () => {
  const rest = css.replace(/^:root\{[^}]*\}/m, '').replace(/@media \(prefers-color-scheme: dark\)\{\s*:root:not\(\[data-theme="light"\]\)\{[^}]*\}\s*\}/, '')
    .replace(/:root\[data-theme="dark"\]\{[^}]*\}/, '').replace(/@media print\{[\s\S]*$/, '');
  const hex = rest.match(/#[0-9A-Fa-f]{3,8}\b/g) || [];
  assert.deepEqual(hex, []);
  assert.ok(!/\bcolor\s*:\s*(?:#|rgb|white|black)|background\s*:\s*(?:#|rgb|white|black)/i.test(rest), 'couleur nommée ou rgb hors variables');
});

test('TC5 FR-C1-4 / FR-C1-8 : case CP avec contour, focus clavier sur --focus', () => {
  assert.ok(!/\.day\.cp\{[^}]*border-color\s*:\s*transparent/.test(css), '.day.cp ne doit plus masquer sa bordure');
  assert.ok(/\.day\{[^}]*border:1px solid var\(--line\)/.test(css), 'les cases ont un contour --line');
  const fv = css.match(/button:focus-visible,[^{]*\{([^}]*)\}/);
  assert.ok(fv && /var\(--focus\)/.test(fv[1]) && !/var\(--accent\)/.test(fv[1]), 'le contour de focus utilise --focus');
});

test('TC6 FR-C1-7 : manifeste, theme-color et icône Android suivent la palette', () => {
  const man = JSON.parse(fs.readFileSync(path.join(assets, 'manifest.webmanifest'), 'utf8'));
  assert.equal(man.background_color.toUpperCase(), '#FFF8F1');
  assert.equal(man.theme_color.toUpperCase(), '#1F3864');
  assert.ok(/<meta name="theme-color" content="#1F3864">/i.test(fs.readFileSync(path.join(assets, 'index.html'), 'utf8')));
  const ic = fs.readFileSync(path.join(__dirname, '..', 'app', 'src', 'main', 'res', 'drawable', 'ic_launcher.xml'), 'utf8').toUpperCase();
  for (const c of ['#1F3864', '#2E6B47', '#FFE07A', '#CFE5FA', '#F8D2DA', '#FFC48A', '#ECE6DE']) assert.ok(ic.includes(c), 'icône : ' + c);
  for (const c of ['#548235', '#FFC000', '#BDD7EE', '#F4B6B6', '#FFE45C', '#E3E6EC']) assert.ok(!ic.includes(c), 'icône, ancienne couleur : ' + c);
});
