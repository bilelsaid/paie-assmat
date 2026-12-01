// Second parent et « ne redemander que ce qui manque » (TS1 à TS7). Spec : docs/specs/04-second-parent.md, FR-P2-n / NFR-P2-n.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), path = require('path');
const E = require('../app/src/main/assets/engine.js');
global.Engine = E;
const R = require('../app/src/main/assets/recap.js');
const fixture = fs.readFileSync(path.join(__dirname, 'fixtures', 'backup-android-1.1.0.json'), 'utf8');
const ref = E.parseExport(fixture).data;
const today = '2026-11-27';
const Q = { nom: 'Lemoine', prenom: 'Barnabé', naissance: '1983-07-14', adresse: '8 impasse des Tilleuls', codePostal: '69003', ville: 'Lyon', email: 'p2@example.org', telephone: '07 11 22 33 44', lien: 'pere' };

test('TS1 FR-P2-4 : parent 2 entièrement vide = aucune erreur (étape facultative)', () => {
  assert.deepEqual(E.validateParent2({}, today), {});
  assert.deepEqual(E.validateParent2({ nom: '', prenom: ' ', email: '', telephone: '', codePostal: '', ville: '', adresse: '', naissance: '', lien: '' }, today), {});
  assert.deepEqual(E.validateParent2(null, today), {});
  // FR-P2-6 : le lien pré-rempli seul ne rend pas l'étape obligatoire
  assert.deepEqual(E.validateParent2({ lien: 'mere' }, today), {});
  assert.ok(E.parent2Empty({ lien: 'mere' }));
  assert.ok(!E.parent2Empty({ ville: 'Lyon' }));
});

test('TS2 FR-P2-4 : un seul champ rempli rend nom et prénom obligatoires', () => {
  assert.deepEqual(Object.keys(E.validateParent2({ email: 'a@b.fr' }, today)).sort(), ['nom', 'prenom']);
});

test('TS3 FR-P2-3 : mêmes règles que le parent 1, sans la question du foyer', () => {
  const e = E.validateParent2({ nom: 'A', prenom: 'B', codePostal: '7500', email: 'x', telephone: '123', naissance: '2030-01-01', vivents: 'peut-être' }, today);
  assert.equal(e.codePostal, 'Code postal à 5 chiffres');
  assert.ok(e.email && e.telephone && e.naissance);
  assert.equal(e.vivents, undefined);
  assert.deepEqual(E.validateParent2(Q, today), {});
});

test('TS4 FR-P2-12 / NFR-P2-8 : missingSteps ne renvoie que les étapes manquantes', () => {
  const P = ref.profile, CH = ref.children[0], C = ref.contracts[0];
  assert.ok(P && CH && C, 'fixture complète');
  // tout présent (profil 1.5.0 sans parent2) : aucun écran de saisie
  assert.equal(P.parent2, undefined);
  assert.deepEqual(E.missingSteps(P, CH, C, today), []);
  assert.deepEqual(E.missingSteps(Object.assign({}, P, { parent2: Q }), CH, C, today), []);
  // enfant manquant
  assert.deepEqual(E.missingSteps(P, null, C, today), ['child']);
  // contrat manquant
  assert.deepEqual(E.missingSteps(P, CH, null, today), ['contract']);
  // tout manquant : les 4 étapes, second parent juste après le premier
  assert.deepEqual(E.missingSteps(null, null, null, today), ['parent', 'parent2', 'child', 'contract']);
  // reprise partielle : prénom perdu, taux illisible
  assert.deepEqual(E.missingSteps(Object.assign({}, P, { prenom: '' }), CH, Object.assign({}, C, { taux: NaN }), today), ['parent', 'parent2', 'contract']);
});

test('TS5 FR-P2-10 / NFR-P2-5 : sauvegarde 1.1.0 importée sans créer de parent2, aller-retour avec parent2', () => {
  const old = E.parseExport(fixture);
  assert.ok(old.ok);
  assert.ok(!('parent2' in old.data.profile));
  const data = Object.assign({}, old.data, { profile: Object.assign({}, old.data.profile, { parent2: Q }) });
  const ex = E.buildExport(data, '2026-11-27T10:00:00Z');
  assert.equal(ex.schemaVersion, 3, 'schéma 3 depuis la 2.1.0 (spec 09, D5) ; parent2 inchangé');
  const back = E.parseExport(JSON.stringify(ex));
  assert.ok(back.ok);
  assert.deepEqual(back.data.profile.parent2, Q);
});

test('TS6 FR-P2-11 : aucune donnée du parent 2 dans les récapitulatifs mois et année', () => {
  const P = Object.assign({}, ref.profile, { nannyName: 'Mme Dupont', parent2: Q });
  const ctx = { P, CH: ref.children[0], ST: { shareChild: true } };
  const sep = ref.months.find(m => m.key === 'c1|2026-09');
  const y = E.yearSummary(ref.months, ref.payments, 2026, '2026-09-07');
  for (const ops of [R.layout(R.monthModel(sep, ref.payments, ctx)), R.layout(R.yearModel(y, ctx))]) {
    const s = JSON.stringify(ops);
    for (const v of ['Lemoine', 'Barnabé', '1983', 'Tilleuls', '69003', 'Lyon', 'p2@example.org', '07 11 22 33 44'])
      assert.ok(!s.includes(v), 'fuite : ' + v);
    assert.ok(s.includes('Mme Dupont'), 'le récapitulatif est bien généré avec le profil');
  }
});

test('TS7 NFR-P2-5 : parent2 ne change pas le schéma ; schéma 3 depuis la 2.1.0 (spec 09, D5)', () => {
  assert.equal(E.SCHEMA_VERSION, 3);
});
