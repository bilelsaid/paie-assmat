// Vérificateur de PDF des tests (tests/helpers/pdf-check.js) : il doit accepter les PDF de l'appli et refuser les PDF abîmés.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), path = require('path');
const E = require('../app/src/main/assets/engine.js');
global.Engine = E;
const R = require('../app/src/main/assets/recap.js');
const { checkPdf, structure, isA4 } = require('./helpers/pdf-check');
const ref = E.parseExport(fs.readFileSync(path.join(__dirname, 'fixtures', 'backup-android-1.1.0.json'), 'utf8')).data;
const good = Buffer.from(R.pdf(R.layout(R.monthModel(ref.months.find(m => m.key === 'c1|2026-09'), ref.payments, { P: ref.profile, CH: null, ST: {} }))));
const lat = (b) => b.toString('latin1'), back = (s) => Buffer.from(s, 'latin1');

test('pdf-check : un PDF de l\'appli est valide, une page, A4', () => {
  const r = checkPdf(good);
  assert.ok(r.ok, r.errors.join(' ; ')); assert.equal(r.pages, 1); assert.ok(isA4(r));
});

test('pdf-check : refuse les PDF abîmés', () => {
  const s = lat(good), i = s.indexOf('stream\n') + 7;
  const cas = {
    'sans en-tête': back(s.replace('%PDF-1', '%XYZ-1')),
    'sans %%EOF': back(s.replace('%%EOF', '')),
    'startxref faux': back(s.replace(/startxref\n\d+/, 'startxref\n12')),
    'flux tronqué': back(s.slice(0, i + 5) + s.slice(i + 15)),
    'objet manquant': back(s.replace('3 0 obj', '3 0 xxx')),
    'sans /Root': back(s.replace(/\/Root \d+ 0 R/, '')),
    'vide': Buffer.alloc(0)
  };
  for (const [nom, b] of Object.entries(cas)) assert.ok(structure(b).errors.length > 0, nom);
});
