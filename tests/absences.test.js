// F5 : salaire mensualisé (CCN art. 109-1), déduction des absences en heures (art. 111), entretien horaire (art. 114-1).
// Spec : docs/specs/09-absences-heures.md. Tests TF1 à TF5, TF11.
const test = require('node:test');
const assert = require('node:assert');
const E = require('../app/src/main/assets/engine.js');

// Contrat de l'appli par défaut : 9 h par jour, 5 jours, 2 h en plus par mois, 5,50 € net, entretien 7 € par jour.
const S = (o) => Object.assign({ year: 2026, month: 12, rate: 5.5, indem: 7, hpd: 9, hsup: 2, start: '2026-09-07', unpaid: 0, cp: new Set(), abs: new Set(), absH: {} }, o);
const am = (h) => ({ type: 'am', hours: h });

test('TF1 FR-F5-1 : salaire mensualisé identique chaque mois, fériés et congés compris', () => {
  const nov = E.computeMonth(S({ month: 11 })), dec = E.computeMonth(S({ month: 12 }));
  assert.equal(nov.hMens, 197); assert.equal(nov.sMens, 1083.5);
  assert.equal(nov.salaire, 1083.5, 'novembre (11 novembre férié payé)');
  assert.equal(dec.salaire, 1083.5, 'décembre (25 décembre férié payé)');
  assert.equal(dec.rule, 'art111');
  const cp = E.computeMonth(S({ month: 12, cp: new Set(['2026-12-21', '2026-12-22', '2026-12-23']) }));
  assert.equal(cp.salaire, 1083.5, 'congés payés : salaire maintenu');
  let y = 0; for (let m = 1; m <= 12; m++) y += E.computeMonth(S({ year: 2027, month: m })).salaire;
  assert.equal(E.round2(y), 13002, '12 mois = 197 h × 12 × 5,50 €');
});

test('TF2 FR-F5-4 / NFR-F5-1 : exemples de la spec, au centime', () => {
  const cas = [
    [{ month: 12, absH: { '2026-12-02': am(4) } }, 209, 20.74, 1062.76],
    [{ month: 12, absH: { '2026-12-02': am(9) } }, 209, 46.66, 1036.84],
    [{ month: 12, absH: { '2026-12-02': am(9), '2026-12-03': { type: 'sans-solde', hours: 4 } } }, 209, 67.39, 1016.11],
    [{ month: 11, absH: { '2026-11-04': am(4) } }, 191, 22.69, 1060.81]
  ];
  for (const [o, hp, d, s] of cas) {
    const r = E.computeMonth(S(o));
    assert.equal(r.hPrevues, hp, JSON.stringify(o)); assert.equal(r.deduction, d, JSON.stringify(o)); assert.equal(r.salaire, s, JSON.stringify(o));
  }
  // Mois entier d'absence : plus rien à verser.
  const all = {}; for (let d = 1; d <= 31; d++) { const k = '2026-12-' + String(d).padStart(2, '0'), w = new Date(2026, 11, d).getDay(); if (w >= 1 && w <= 5) all[k] = am(9); }
  const z = E.computeMonth(S({ month: 12, absH: all }));
  assert.equal(z.salaire, 0); assert.equal(z.deduction, 1083.5); assert.equal(z.heures, 0);
  // Fiche DREETS : 40 h par semaine (5 × 8 h), 5 € brut, octobre 2021, 3 jours de 8 h.
  const dr = E.computeMonth({ year: 2021, month: 10, rate: 5, indem: 0, hpd: 8, hsup: 0, start: '2021-09-01', unpaid: 0, cp: new Set(), abs: new Set(),
    absH: { '2021-10-13': am(8), '2021-10-14': am(8), '2021-10-15': am(8) } });
  assert.equal(dr.sMens, 866.67); assert.equal(dr.hPrevues, 168); assert.equal(dr.deduction, 123.81); assert.equal(dr.salaire, 742.86);
});

test('TF3 FR-F5-5 : mois de début de contrat, les jours avant le début sont non travaillés', () => {
  const r = E.computeMonth(S({ month: 9, start: '2026-09-07' }));
  assert.equal(r.hPrevues, 200); assert.equal(r.hAbs, 36); assert.equal(r.deduction, 195.03); assert.equal(r.salaire, 888.47);
  const before = E.computeMonth(S({ month: 8, start: '2026-09-07' }));
  assert.equal(before.salaire, 0, 'mois entièrement avant le contrat'); assert.equal(before.entretien, 0);
});

test('TF4 FR-F5-6 : entretien par heure de présence, au moins 2,65 € un jour travaillé', () => {
  const day = (h, extra) => E.computeMonth(S(Object.assign({ month: 12, absH: h == null ? {} : { '2026-12-02': am(9 - h) } }, extra || {})));
  const base = day(null).entretien;                       // 22 jours d'accueil × 7 € (25 décembre exclu)
  assert.equal(base, 154);
  assert.equal(E.round2(base - day(5).entretien), E.round2(7 - 3.89), '5 h de présence = 3,89 €');
  assert.equal(E.round2(base - day(2).entretien), E.round2(7 - 2.65), '2 h de présence = 2,65 € (minimum)');
  assert.equal(E.round2(base - day(0).entretien), 7, 'journée entière d\'absence = 0 €');
  assert.equal(day(0).accueil, 21, 'jour sans présence : pas un jour d\'activité');
  const cp = E.computeMonth(S({ month: 12, cp: new Set(['2026-12-02']) }));
  assert.equal(E.round2(base - cp.entretien), 7, 'congé : 0 €');
  const tiny = E.computeMonth(S({ month: 12, indem: 2, absH: {} }));
  assert.equal(tiny.entretien, E.round2(22 * 2.65), 'jamais moins de 2,65 € par jour travaillé');
});

test('TF5 FR-F5-3 : absence de l\'enfant payée, entretien au prorata', () => {
  const r = E.computeMonth(S({ month: 12, absH: { '2026-12-02': { type: 'abs', hours: 4 } } }));
  assert.equal(r.salaire, 1083.5, 'salaire inchangé'); assert.equal(r.hAbs, 0);
  assert.equal(E.round2(154 - r.entretien), E.round2(7 - 3.89), 'entretien de 5 h de présence');
  const full = E.computeMonth(S({ month: 12, abs: new Set(['2026-12-02']) }));
  assert.equal(full.salaire, 1083.5); assert.equal(E.round2(154 - full.entretien), 7);
});

test('FR-F5-7 : valeurs Pajemploi (heures, jours d\'activité)', () => {
  const r = E.computeMonth(S({ month: 12, absH: { '2026-12-02': am(4) } }));
  assert.equal(r.heures, 193, 'heures = 197 − 4'); assert.equal(r.mensu, 22, 'jours avec présence'); assert.equal(r.total, E.round2(r.salaire + r.entretien));
});

test('FR-F5-10 : ancien nombre de jours non rémunérés = heures d\'absence non datées', () => {
  const r = E.computeMonth(S({ month: 12, unpaid: 2 }));
  assert.equal(r.hAbs, 18); assert.equal(r.deduction, E.round2(1083.5 * 18 / 209)); assert.equal(r.entretien, 154, 'sans date : entretien inchangé');
});

test('FR-F5-9 : l\'ancienne règle reste disponible pour les mois enregistrés avant la 2.1.0', () => {
  const r = E.computeMonth(S({ month: 11, rule: 'jours' }));
  assert.equal(r.heures, 182); assert.equal(r.salaire, 1001); assert.equal(r.rule, 'jours');
});

test('TF11 NFR-F5-7 : sauvegarde en schéma 3, schéma 2 relu, absences en heures conservées', () => {
  const data = { days: [{ key: 'c1|2026-12-02', contractId: 'c1', date: '2026-12-02', type: 'am', hours: 4 }] };
  const ex = E.buildExport(data, '2026-12-01T00:00:00Z');
  assert.equal(ex.schemaVersion, 3);
  const back = E.parseExport(JSON.stringify(ex));
  assert.ok(back.ok); assert.deepEqual(back.data.days, data.days);
  assert.ok(E.parseExport(JSON.stringify(Object.assign({}, ex, { schemaVersion: 2 }))).ok, 'schéma 2 accepté');
  assert.ok(!E.parseExport(JSON.stringify(Object.assign({}, ex, { schemaVersion: 4 }))).ok, 'schéma plus récent refusé');
});

// FR-F5-13 (2.1.1) : jour férié payé si l'assistante maternelle a travaillé le dernier jour de travail avant et le premier après,
// sauf absence autorisée à l'avance (CCN socle commun, art. 47-2) ; le 1er mai toujours payé (art. 47-1).
const nonAuth = { type: 'am', hours: 9, auth: false };
test('TF15 FR-F5-13 : absence non autorisée la veille ou le lendemain, le férié est déduit', () => {
  const veille = E.computeMonth(S({ month: 12, absH: { '2026-12-24': nonAuth } }));
  assert.equal(veille.hAbs, 18, '24 décembre + 25 décembre'); assert.equal(veille.deduction, 93.32); assert.deepEqual(veille.feriesNonPayes, ['2026-12-25']);
  const lendemain = E.computeMonth(S({ month: 12, absH: { '2026-12-28': nonAuth } }));
  assert.equal(lendemain.hAbs, 18, 'premier jour de travail après le 25 : lundi 28 (week-end sauté)');
  assert.equal(lendemain.heures, 179, 'Pajemploi : 197 − 18');
});

test('TF16 FR-F5-13 : absence autorisée, partielle, congé payé ou absence de l\'enfant, le férié reste payé', () => {
  const cas = [
    [{ '2026-12-24': { type: 'am', hours: 9, auth: true } }, new Set(), 9],
    [{ '2026-12-24': { type: 'am', hours: 4, auth: false } }, new Set(), 4],
    [{ '2026-12-24': { type: 'sans-solde', hours: 9 } }, new Set(), 9],      // congé sans solde : autorisé par défaut
    [{ '2026-12-24': { type: 'abs', hours: 9 } }, new Set(), 0],
    [{}, new Set(['2026-12-24']), 0]
  ];
  for (const [absH, cp, h] of cas) {
    const r = E.computeMonth(S({ month: 12, absH, cp }));
    assert.equal(r.hAbs, h, JSON.stringify(absH) + [...cp]); assert.deepEqual(r.feriesNonPayes, []);
  }
  const am = E.computeMonth(S({ month: 12, absH: { '2026-12-24': { type: 'am', hours: 9 } } }));
  assert.equal(am.hAbs, 18, 'absence de l\'assistante maternelle sans précision : non autorisée');
});

test('TF17 FR-F5-13 : veille dans le mois précédent ; le 1er mai toujours payé', () => {
  const jan = E.computeMonth(S({ year: 2027, month: 1, absH: { '2026-12-31': nonAuth } }));
  assert.equal(jan.hPrevues, 191); assert.equal(jan.hAbs, 9, '1er janvier déduit en janvier'); assert.equal(jan.deduction, 51.05);
  const mai = E.computeMonth(S({ year: 2026, month: 5, start: '2026-01-05', absH: { '2026-04-30': nonAuth, '2026-05-04': nonAuth } }));
  assert.equal(mai.hAbs, 9, 'seule l\'absence du 4 mai ; le 1er mai reste payé'); assert.deepEqual(mai.feriesNonPayes, []);
  const debut = E.computeMonth(S({ year: 2026, month: 11, start: '2026-11-12' }));
  assert.deepEqual(debut.feriesNonPayes, [], 'férié avant le début du contrat : pas concerné');
});

// FR-F5-14 (2.2.0) : congé payé pris au-delà des droits acquis à sa date = non payé, sauf anticipation accordée (art. 109-1).
const oct = ['2026-10-19', '2026-10-20', '2026-10-21', '2026-10-22', '2026-10-23'];
const leave = (o) => Object.assign({ mode: 'prorata', enfants: 0, periods: {} }, o);
test('TF18 FR-F5-14 : le 5e jour de congé, au-delà des 4 jours acquis, est déduit', () => {
  const r = E.computeMonth(S({ month: 10, cp: new Set(oct), leave: leave() }));
  assert.deepEqual(r.cpNonPayes, ['2026-10-23']);
  assert.equal(r.hPrevues, 200); assert.equal(r.hAbs, 9); assert.equal(r.deduction, 48.76); assert.equal(r.salaire, 1034.74);
  assert.equal(r.heures, 188, 'Pajemploi : 197 − 9');
  const sansLeave = E.computeMonth(S({ month: 10, cp: new Set(oct) }));
  assert.equal(sansLeave.hAbs, 0, 'sans contexte de congés, aucune déduction (compatibilité)');
});

test('TF19 FR-F5-14 : anticipation accordée, droits suffisants ou correction : rien n\'est déduit', () => {
  const anti = E.computeMonth(S({ month: 10, cp: new Set(oct), leave: leave({ periods: { 2026: { anticip: true } } }) }));
  assert.equal(anti.hAbs, 0); assert.deepEqual(anti.cpNonPayes, []);
  const dans = E.computeMonth(S({ month: 10, cp: new Set(oct.slice(0, 3)), leave: leave() }));
  assert.equal(dans.hAbs, 0, '3 jours de congé dans les 4 jours acquis');
  const corr = E.computeMonth(S({ month: 10, cp: new Set(oct), leave: leave({ periods: { 2026: { correction: 2 } } }) }));
  assert.equal(corr.hAbs, 0, 'correction manuelle +2 jours');
  const sam = E.computeMonth(S({ month: 10, cp: new Set(['2026-10-15', '2026-10-16', '2026-10-19', '2026-10-20']), leave: leave() }));
  assert.deepEqual(sam.cpNonPayes, ['2026-10-20'], 'le samedi 17 consomme un droit sans être déduit ; le 20 est le 5e CPO');
});
