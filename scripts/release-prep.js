#!/usr/bin/env node
/* Préparation d'une Release GitHub (spec docs/specs/07-release-github.md, FR-R1-2 et FR-R1-4).
   Usage (CI) : node scripts/release-prep.js vX.Y.Z  -> vérifie la version, écrit notes.md, affiche X.Y.Z.
   Échoue (code 1) si l'étiquette ne correspond pas à APP_VERSION et à versionName, ou si le README n'a pas la section. */
'use strict';
const fs = require('fs'), path = require('path');
const LINK = 'https://github.com/bilelsaid/paie-assmat/releases/latest/download/paie-assmat.apk';

function checkVersion(tag, root) {
  const m = /^v(\d+\.\d+\.\d+)$/.exec(String(tag));
  if (!m) throw new Error('étiquette « ' + tag + ' » : format attendu vX.Y.Z');
  const v = m[1];
  const app = (fs.readFileSync(path.join(root, 'app', 'src', 'main', 'assets', 'platform.js'), 'utf8').match(/APP_VERSION = '([^']+)'/) || [])[1];
  const gradle = (fs.readFileSync(path.join(root, 'app', 'build.gradle'), 'utf8').match(/versionName "([^"]+)"/) || [])[1];
  if (app !== v) throw new Error('étiquette ' + tag + ' ≠ version ' + app + ' (platform.js)');
  if (gradle !== v) throw new Error('étiquette ' + tag + ' ≠ version ' + gradle + ' (build.gradle)');
  return v;
}

function notes(readme, v) {
  const lines = readme.replace(/\r/g, '').split('\n'), head = '## Version ' + v;
  const start = lines.findIndex(l => l === head || l.startsWith(head + ' '));
  if (start < 0) throw new Error('README : section « ## Version ' + v + ' » introuvable');
  let end = lines.findIndex((l, i) => i > start && /^## /.test(l)); if (end < 0) end = lines.length;
  const section = lines.slice(start, end).join('\n').trimEnd();
  return section + '\n\n### Installer sur le téléphone\n\n' +
    '1. Dans l\'appli, Réglages → Sauvegarde et restauration → **Exporter (JSON)**, et garde le fichier.\n' +
    '2. Télécharge **paie-assmat.apk** ci-dessous (lien fixe : ' + LINK + ').\n' +
    '3. Ouvre le fichier et installe. Si le téléphone refuse la mise à jour, désinstalle l\'ancienne version, installe, puis Réglages → **Importer…** ta sauvegarde.\n';
}

module.exports = { checkVersion, notes, LINK };

if (require.main === module) {
  try {
    const root = path.join(__dirname, '..'), v = checkVersion(process.argv[2], root);
    fs.writeFileSync('notes.md', notes(fs.readFileSync(path.join(root, 'README.md'), 'utf8'), v));
    process.stdout.write(v + '\n');
  } catch (e) { process.stderr.write('Release refusée : ' + e.message + '\n'); process.exit(1); }
}
