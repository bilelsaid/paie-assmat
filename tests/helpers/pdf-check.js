// Vérification d'un PDF pour les tests (F10) : `qpdf --check` quand il est installé, et dans tous les cas un contrôle
// de structure en JavaScript, pour que les tests tournent sur tout poste et en CI sans outil externe.
// Contrôles : en-tête %PDF-1.x et %%EOF, startxref pointant sur la table xref, chaque entrée « n » pointant sur
// « i 0 obj », obj/endobj appariés, longueur de chaque flux exacte, trailer (/Size, /Root vers un /Catalog),
// nombre de pages et format de la première page (/MediaBox).
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');

const hasQpdf = cp.spawnSync('qpdf', ['--version']).status === 0;

function structure(buf) {
  const s = Buffer.from(buf).toString('latin1'), errors = [], err = (m) => errors.push(m);
  if (!/^%PDF-1\.\d/.test(s)) err('en-tête %PDF-1.x absent');
  if (!/%%EOF\s*$/.test(s)) err('%%EOF final absent');
  const sx = /startxref\s+(\d+)\s+%%EOF\s*$/.exec(s);
  const xrefAt = sx ? Number(sx[1]) : -1;
  if (!sx) err('startxref absent');
  else if (s.slice(xrefAt, xrefAt + 4) !== 'xref') err('startxref ne pointe pas sur la table xref');
  let size = 0;
  if (xrefAt >= 0 && s.slice(xrefAt, xrefAt + 4) === 'xref') {
    const head = /^xref\r?\n(\d+) (\d+)\r?\n/.exec(s.slice(xrefAt));
    if (!head) err('en-tête de la table xref illisible');
    else {
      const first = Number(head[1]); size = Number(head[2]);
      let p = xrefAt + head[0].length;
      for (let i = 0; i < size; i++, p += 20) {
        const e = /^(\d{10}) (\d{5}) ([nf])/.exec(s.slice(p, p + 20));
        if (!e) { err('entrée xref ' + (first + i) + ' illisible'); break; }
        if (e[3] === 'n' && !s.startsWith((first + i) + ' 0 obj', Number(e[1]))) err('objet ' + (first + i) + ' absent à son décalage');
      }
    }
  }
  const objs = (s.match(/\d+ 0 obj\b/g) || []).length, ends = (s.match(/\bendobj\b/g) || []).length;
  if (!objs || objs !== ends) err('obj/endobj non appariés (' + objs + '/' + ends + ')');
  const re = /\/Length (\d+)[^]*?>>\s*stream\r?\n/g; let m;
  while ((m = re.exec(s))) {
    const start = re.lastIndex, endAt = start + Number(m[1]);
    if (!/^\r?\n?endstream/.test(s.slice(endAt, endAt + 12))) err('longueur de flux fausse à ' + start);
  }
  const tr = /trailer\s*<<([^]*?)>>/.exec(s);
  if (!tr) err('trailer absent');
  else {
    const sz = /\/Size (\d+)/.exec(tr[1]), root = /\/Root (\d+) 0 R/.exec(tr[1]);
    if (!sz || Number(sz[1]) !== size) err('/Size du trailer différent de la table xref');
    if (!root) err('/Root absent');
    else { const at = s.indexOf(root[1] + ' 0 obj'); if (at < 0 || !/\/Type\s*\/Catalog/.test(s.slice(at, s.indexOf('endobj', at)))) err('/Root ne désigne pas un /Catalog'); }
  }
  const pages = (s.match(/\/Type\s*\/Page(?!s)\b/g) || []).length;
  if (!pages) err('aucune page');
  const mb = /\/MediaBox\s*\[\s*0 0 ([\d.]+) ([\d.]+)\s*\]/.exec(s);
  return { errors, pages, width: mb ? Number(mb[1]) : 0, height: mb ? Number(mb[2]) : 0 };
}

// Résultat : { ok, errors, pages, width, height, qpdf: true/false/null (null = qpdf absent) }.
function checkPdf(buf) {
  const r = structure(buf);
  r.qpdf = null;
  if (hasQpdf) {
    const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'pdfc-')), 'c.pdf'); fs.writeFileSync(f, Buffer.from(buf));
    r.qpdf = cp.spawnSync('qpdf', ['--check', f]).status === 0;
    if (!r.qpdf) r.errors.push('qpdf --check en échec');
  }
  r.ok = r.errors.length === 0;
  return r;
}

const isA4 = (r) => Math.abs(r.width - 595.28) < 1 && Math.abs(r.height - 841.89) < 1;

module.exports = { checkPdf, structure, isA4, hasQpdf };
