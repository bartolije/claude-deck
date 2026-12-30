'use strict';
// node scripts/test-store.js : un config.json mal écrit ne fait jamais perdre les réglages.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Store, DEFAULT_CONFIG, writeFileAtomic } = require('../lib/store.js');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'deck-store-'));
const file = path.join(dir, 'config.json');
const read = () => fs.readFileSync(file, 'utf8');
try {
  // Premier lancement : fichier créé avec les valeurs par défaut
  assert.strictEqual(new Store(dir).configError, null);
  assert.deepStrictEqual(JSON.parse(read()), DEFAULT_CONFIG);

  fs.writeFileSync(file, '{"newSessionCommand":"perso","shortcuts":{"search":""}}');
  const store = new Store(dir);
  assert.strictEqual(store.config.newSessionCommand, 'perso');
  assert.strictEqual(store.config.shortcuts.search, '');
  assert.strictEqual(store.config.shortcuts.newSession, DEFAULT_CONFIG.shortcuts.newSession);

  // Faute de frappe pendant que l'appli tourne, fichier vide, ou autre chose qu'un objet
  for (const bad of ['{"newSessionCommand":"perso2",}', '', '[]', 'null']) {
    fs.writeFileSync(file, bad);
    assert.strictEqual(store.reloadConfig().newSessionCommand, 'perso');
    assert.ok(store.configError);
    assert.strictEqual(read(), bad); // le fichier n'est pas touché
  }

  // Illisible dès le lancement : valeurs par défaut en mémoire seulement
  fs.writeFileSync(file, '{"newSessionCommand":"perso3",}');
  const broken = new Store(dir);
  assert.strictEqual(broken.config.newSessionCommand, 'claude');
  assert.match(read(), /perso3/);
  // Un réglage changé dans l'appli garde une copie du fichier à corriger
  broken.saveConfig();
  assert.match(fs.readFileSync(`${file}.illisible`, 'utf8'), /perso3/);
  assert.strictEqual(JSON.parse(read()).newSessionCommand, 'claude');

  // Corrigé : relu normalement
  fs.writeFileSync(file, '{"newSessionCommand":"perso4"}');
  assert.strictEqual(store.reloadConfig().newSessionCommand, 'perso4');
  assert.strictEqual(store.configError, null);

  // Un lien symbolique reste un lien, sans fichier temporaire oublié
  const link = path.join(dir, 'lien.json');
  fs.symlinkSync(file, link);
  writeFileAtomic(link, '{}');
  assert.ok(fs.lstatSync(link).isSymbolicLink());
  assert.strictEqual(read(), '{}');
  assert.deepStrictEqual(fs.readdirSync(dir).filter((n) => n.endsWith('.tmp')), []);
  console.log('store OK');
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
