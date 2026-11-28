// Release GitHub (RT1 à RT6). Spec : docs/specs/07-release-github.md, FR-R1-n / NFR-R1-n.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), path = require('path'), os = require('os');
const root = path.join(__dirname, '..');
const wf = fs.readFileSync(path.join(root, '.github', 'workflows', 'build-apk.yml'), 'utf8').replace(/\r/g, '');

// Découpe des jobs : chaque job commence par deux espaces + nom + « : » sous « jobs: ».
function jobs() { const body = wf.split(/^jobs:\n/m)[1] || ''; const out = {}; let cur = null;
  for (const l of body.split('\n')) { const m = l.match(/^  ([a-z][\w-]*):\s*$/); if (m) { cur = m[1]; out[cur] = ''; } else if (cur) out[cur] += l + '\n'; }
  return out; }
const J = jobs();
const prepPath = path.join(root, 'scripts', 'release-prep.js');
const prep = () => require(prepPath);

test('RT1 FR-R1-1 / NFR-R1-6 : déclenchement inchangé (push, manuel) et job release réservé aux étiquettes v*', () => {
  assert.ok(/^on:\n  push:\n  workflow_dispatch:\n/m.test(wf), 'les déclencheurs push (branches et étiquettes) et workflow_dispatch restent');
  assert.deepEqual(Object.keys(J), ['test', 'build', 'release']);
  assert.ok(/^    if: startsWith\(github\.ref, 'refs\/tags\/v'\)$/m.test(J.release), 'release seulement sur refs/tags/v*');
  assert.ok(/^    needs: build$/m.test(J.release));
  assert.ok(!/startsWith\(github\.ref/.test(J.test + J.build), 'test et build tournent toujours');
});

test('RT2 NFR-R1-3 : contents: write seulement sur le job release, lecture ailleurs', () => {
  assert.ok(/^permissions:\n  contents: read$/m.test(wf), 'permissions globales en lecture');
  assert.ok(/^    permissions:\n      contents: write$/m.test(J.release));
  assert.ok(!/contents: write/.test(J.test + J.build));
  assert.ok(!/secrets\./.test(J.release), 'le job release ne voit pas les secrets de signature');
});

test('RT3 FR-R1-3 : l\'APK transmis à la publication n\'existe qu\'avec la clé réelle', () => {
  const step = J.build.split('      - ').find(s => /name: apk-release/.test(s));
  assert.ok(step, 'artefact interne apk-release');
  assert.ok(/if: env\.SIGNING == 'real'/.test(step) && /retention-days: 1/.test(step) && /app-release\.apk/.test(step));
  assert.ok(/apksigner" verify/.test(J.build), 'vérification de signature conservée');
});

test('RT4 FR-R1-4 / FR-R1-5 / FR-R1-6 : publication par gh, nom fixe, empreinte, sans écrasement', () => {
  const r = J.release;
  assert.ok(/name: apk-release/.test(r) && /actions\/download-artifact@v4/.test(r));
  assert.ok(/node scripts\/release-prep\.js "\$GITHUB_REF_NAME"/.test(r), 'contrôle de version et notes avant publication');
  assert.ok(/sha256sum paie-assmat\.apk > paie-assmat\.apk\.sha256/.test(r));
  assert.ok(/gh release create "\$GITHUB_REF_NAME" --verify-tag --latest --title "Paie Assmat \$V"/.test(r));
  assert.ok(/"paie-assmat\.apk#Paie Assmat \$V \(Android\)" paie-assmat\.apk\.sha256/.test(r));
  assert.ok(!/--clobber|gh release (upload|edit|delete)/.test(r), 'jamais d\'écrasement');
  assert.ok(!/uses: (?!actions\/)/.test(r), 'aucune action tierce dans le job qui écrit');
});

function fakeRepo(app, gradle, readme) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'rel-'));
  fs.mkdirSync(path.join(d, 'app', 'src', 'main', 'assets'), { recursive: true });
  fs.writeFileSync(path.join(d, 'app', 'src', 'main', 'assets', 'platform.js'), `  var APP_VERSION = '${app}';\n`);
  fs.writeFileSync(path.join(d, 'app', 'build.gradle'), `        versionName "${gradle}"\n`);
  fs.writeFileSync(path.join(d, 'README.md'), readme || '# X\n');
  return d;
}

test('RT5 FR-R1-2 : l\'étiquette doit égaler APP_VERSION et versionName', () => {
  const { checkVersion } = prep();
  assert.equal(checkVersion('v1.8.0', fakeRepo('1.8.0', '1.8.0')), '1.8.0');
  assert.throws(() => checkVersion('v1.9.0', fakeRepo('1.8.0', '1.8.0')), /étiquette v1\.9\.0 ≠ version 1\.8\.0/);
  assert.throws(() => checkVersion('v1.8.0', fakeRepo('1.8.0', '1.7.0')), /build\.gradle/);
  assert.throws(() => checkVersion('1.8.0', fakeRepo('1.8.0', '1.8.0')), /vX\.Y\.Z/);
  assert.throws(() => checkVersion('v1.8', fakeRepo('1.8.0', '1.8.0')), /vX\.Y\.Z/);
  // le dépôt réel est cohérent
  const v = fs.readFileSync(path.join(root, 'app', 'src', 'main', 'assets', 'platform.js'), 'utf8').match(/APP_VERSION = '([^']+)'/)[1];
  assert.equal(checkVersion('v' + v, root), v);
});

test('RT6 FR-R1-4 : notes = section « ## Version X.Y.Z » du README + mode d\'installation', () => {
  const { notes } = prep();
  const readme = '# Paie\n\nIntro.\n\n## Version 1.8.0 — ambiance\nLigne A.\nLigne B.\n\n## Version 1.7.0 — charte\nAncienne.\n';
  const n = notes(readme, '1.8.0');
  assert.ok(n.startsWith('## Version 1.8.0 — ambiance\nLigne A.\nLigne B.\n'));
  assert.ok(!n.includes('1.7.0') && !n.includes('Ancienne') && !n.includes('Intro'));
  assert.ok(n.includes('https://github.com/bilelsaid/paie-assmat/releases/latest/download/paie-assmat.apk'));
  const steps = n.split('\n').filter(l => /^[123]\. /.test(l));
  assert.equal(steps.length, 3, 'mode d\'installation en 3 étapes');
  assert.ok(/sauvegarde/i.test(steps[0]));
  assert.throws(() => notes(readme, '2.0.0'), /README.*Version 2\.0\.0/);
  // le README réel contient la section de la version courante
  const v = fs.readFileSync(path.join(root, 'app', 'src', 'main', 'assets', 'platform.js'), 'utf8').match(/APP_VERSION = '([^']+)'/)[1];
  assert.ok(notes(fs.readFileSync(path.join(root, 'README.md'), 'utf8'), v).startsWith('## Version ' + v));
});

test('RT7 FR-R1-7 : le README donne le lien fixe, le rappel de sauvegarde et la commande de publication', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
  assert.ok(readme.includes('https://github.com/bilelsaid/paie-assmat/releases/latest/download/paie-assmat.apk'));
  assert.ok(/git tag v\d+\.\d+\.\d+/.test(readme) && /git push origin v\d+\.\d+\.\d+/.test(readme));
  assert.ok(/Exporter \(JSON\)/.test(readme.split('## Version')[0]), 'rappel de sauvegarde avant la mise à jour');
  assert.ok(!/## Obtenir l'APK sans rien installer \(GitHub\)/.test(readme), 'ancienne section remplacée');
});
