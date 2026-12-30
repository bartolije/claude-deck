'use strict';
// node scripts/test-swap.js : exécute le vrai script de remplacement de l'appli sur de petites applis signées ad hoc.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const SWAP_SCRIPT = require('../lib/swap.js');

const deadPid = String(spawnSync('/usr/bin/true').pid);

function makeApp(app, version) {
  const contents = path.join(app, 'Contents');
  fs.mkdirSync(path.join(contents, 'MacOS'), { recursive: true });
  fs.mkdirSync(path.join(contents, 'Resources'));
  fs.copyFileSync('/usr/bin/true', path.join(contents, 'MacOS', 'deck'));
  fs.writeFileSync(path.join(contents, 'Resources', 'version.txt'), version);
  fs.writeFileSync(
    path.join(contents, 'Info.plist'),
    '<?xml version="1.0"?><plist version="1.0"><dict><key>CFBundleExecutable</key><string>deck</string><key>CFBundleIdentifier</key><string>test.deck</string><key>CFBundlePackageType</key><string>APPL</string></dict></plist>',
  );
  const r = spawnSync('/usr/bin/codesign', ['--force', '--sign', '-', app], { encoding: 'utf8' });
  assert.strictEqual(r.status, 0, r.stderr);
}

function swap(name, { damage = () => {}, requirement = '' } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'deck-swap-'));
  try {
    const target = path.join(root, name, 'Deck.app');
    const dir = path.join(root, `tmp ${name}`);
    const staged = path.join(dir, 'New.app');
    makeApp(target, 'ancienne');
    makeApp(staged, 'nouvelle');
    damage(staged);
    spawnSync('/bin/sh', ['-c', SWAP_SCRIPT, 'sh', deadPid, target, staged, '0', dir, requirement, '--x=$(touch PIEGE)'], { cwd: root, timeout: 20000 });
    assert.ok(!fs.readdirSync(root, { recursive: true }).some((f) => path.basename(f) === 'PIEGE'), `commande injectée : ${name}`);
    assert.ok(!fs.existsSync(dir), 'dossier temporaire supprimé');
    return fs.readFileSync(path.join(target, 'Contents', 'Resources', 'version.txt'), 'utf8');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

assert.strictEqual(swap('normal'), 'nouvelle');
for (const name of ['a b', '$(touch PIEGE)', '`touch PIEGE`', '"; touch PIEGE; "', "'; touch PIEGE; '", '*']) assert.strictEqual(swap(name), 'nouvelle', name);
// Fichier supprimé ou modifié pendant l'attente, appli disparue : l'ancienne version reste
assert.strictEqual(swap('efface', { damage: (a) => fs.rmSync(path.join(a, 'Contents', 'Resources', 'version.txt')) }), 'ancienne');
assert.strictEqual(swap('modifie', { damage: (a) => fs.writeFileSync(path.join(a, 'Contents', 'Resources', 'version.txt'), 'pirate') }), 'ancienne');
assert.strictEqual(swap('disparue', { damage: (a) => fs.rmSync(a, { recursive: true }) }), 'ancienne');
// Exigence de signature de l'appli installée
assert.strictEqual(swap('identite', { requirement: 'identifier "test.deck"' }), 'nouvelle');
assert.strictEqual(swap('autre', { requirement: 'identifier "autre.appli"' }), 'ancienne');
console.log('swap OK');
