'use strict';
// node scripts/test-updater.js : l'analyse anticipée par macOS vient après toutes les vérifications, et son échec ne
// change rien à la mise à jour. Commandes système et réseau simulés.
const assert = require('assert');
const childProcess = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
const readFileSync = fs.readFileSync;
fs.readFileSync = (f, ...a) => (String(f).endsWith('update-public-key.pem') ? publicKey.export({ type: 'spki', format: 'pem' }) : readFileSync(f, ...a));

const zip = Buffer.from('archive');
let answers; // réponses de la mise à jour simulée
let calls;
let updater;
const identity = 'identifier "test.deck" and certificate leaf = H"00"';
childProcess.execFile = (cmd, args, options, cb) => {
  const name = path.basename(cmd);
  const step = name === 'codesign' ? (args[0] === '-d' ? 'identité' : args.some((a) => a.startsWith('-R=')) ? 'même identité' : 'signature') : name;
  calls.push({ step, cmd, args, options, staged: updater.staged });
  if (name === 'ditto') fs.mkdirSync(path.join(args[3], 'Deck.app'));
  if (answers.failing === step) return cb(new Error('échec simulé'), '', '');
  if (name === 'PlistBuddy') return cb(null, args[1].endsWith('Identifier') ? 'test.deck' : '9.9.9', '');
  return cb(null, step === 'identité' ? `designated => ${identity}\n` : '', '');
};
const electron = {
  app: { isPackaged: true, getVersion: () => '1.0.0' },
  net: { fetch: async (url) => new Response(url.endsWith('latest.json') ? JSON.stringify(answers.manifest) : zip) },
};
require('module')._load = ((load) => (id, ...a) => (id === 'electron' ? electron : load(id, ...a)))(require('module')._load);

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'deck-updater-'));
os.tmpdir = () => root;
Object.defineProperty(process, 'execPath', { value: path.join(root, 'Deck.app', 'Contents', 'MacOS', 'Deck') });
const { Updater } = require('../lib/updater.js');

async function update({ failing, sha256 = crypto.createHash('sha256').update(zip).digest('hex'), badSignature } = {}) {
  const payload = Buffer.from(JSON.stringify({ version: '9.9.9', bundleId: 'test.deck', assets: { [process.arch]: { file: 'deck.zip', sha256, size: zip.length } } }));
  const signature = crypto.sign(null, badSignature ? Buffer.from('autre') : payload, privateKey);
  answers = { failing, manifest: { payload: payload.toString('base64'), signature: signature.toString('base64') } };
  calls = [];
  updater = new Updater({ isEnabled: () => true });
  const { status } = await updater.check();
  return { status, staged: updater.staged, steps: calls.map((c) => c.step), scan: calls.find((c) => c.step === 'gktool') };
}

(async () => {
  const ok = await update();
  assert.strictEqual(ok.status, 'ready');
  assert.deepStrictEqual(ok.steps.slice(-5), ['signature', 'identité', 'même identité', 'xattr', 'gktool']);
  assert.strictEqual(ok.scan.cmd, '/usr/bin/gktool'); // outil d'Apple : rien de l'archive n'est exécuté
  assert.deepStrictEqual(ok.scan.args, ['scan', ok.staged.app]);
  assert.deepStrictEqual(ok.scan.options.env, {});
  assert.ok(ok.scan.options.timeout <= 30000);
  assert.strictEqual(ok.scan.staged, ok.staged); // quitter pendant l'analyse installe quand même la mise à jour

  // gktool absent (macOS 13), en échec ou trop long : mise à jour prête comme sans lui
  const failed = await update({ failing: 'gktool' });
  assert.strictEqual(failed.status, 'ready');
  assert.ok(failed.staged);

  // Mise à jour refusée : jamais analysée, jamais prête
  for (const bad of [{ badSignature: true }, { sha256: '0'.repeat(64) }, { failing: 'signature' }, { failing: 'même identité' }]) {
    const r = await update(bad);
    assert.strictEqual(r.status, 'error', JSON.stringify(bad));
    assert.strictEqual(r.scan, undefined, JSON.stringify(bad));
    assert.strictEqual(r.staged, null);
  }
  console.log('updater OK');
})()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => fs.rmSync(root, { recursive: true, force: true }));
