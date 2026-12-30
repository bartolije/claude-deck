'use strict';
// node scripts/test-index.js : l'index gardé d'un lancement à l'autre redonne exactement ce que donne une lecture complète.
const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'deck-index-'));
process.env.HOME = home; // avant lib/sessions.js, qui lit ~/.claude
const dir = path.join(home, '.claude', 'projects', 'p');
const indexFile = path.join(home, 'index.json');
const file = (n) => path.join(dir, `${n}.jsonl`);
let id = 0;
const answer = (text, extra) =>
  `${JSON.stringify({ type: 'assistant', message: { id: `m${++id}`, model: 'x', content: [{ type: 'text', text }], usage: { output_tokens: id } }, timestamp: '2026-01-02T10:00:00Z', ...extra })}\n`;

// Un « lancement » : module neuf, donc caches en mémoire vides.
async function launch(useIndex = true, refresh = null) {
  delete require.cache[require.resolve('../lib/sessions.js')];
  const sessions = require('../lib/sessions.js');
  const files = (await sessions.listTranscripts()).map((x) => x.file);
  if (useIndex) await sessions.restoreDigests(indexFile, files);
  const digests = {};
  for (const f of files) digests[path.basename(f, '.jsonl')] = await sessions.transcriptDigest(f);
  if (useIndex) await sessions.saveDigests(indexFile, files);
  if (useIndex && refresh) {
    // Rafraîchissement pendant la journée : le fichier n'est pas réécrit
    const before = fs.readFileSync(indexFile, 'utf8');
    refresh();
    for (const f of files) await sessions.transcriptDigest(f);
    await sessions.saveDigests(indexFile, files);
    assert.strictEqual(fs.readFileSync(indexFile, 'utf8'), before);
  }
  return digests;
}
const check = async (what) => assert.deepStrictEqual(await launch(), await launch(false), what);
const saved = () => JSON.parse(fs.readFileSync(indexFile, 'utf8').split('\n')[1]);

(async () => {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(file('simple'), answer('bonjour é😀') + '{"type":"user"}\n' + answer('annexe', { isSidechain: true }) + answer('fin').trimEnd());
  fs.writeFileSync(file('long'), Array.from({ length: 50 }, (_, i) => answer(`${i} ${'réponse '.repeat(2000)}`)).join('')); // plus de 400 Ko
  fs.writeFileSync(file('separateur'), answer('avant') + answer('ligne\u2028coupée') + answer('après'));
  fs.writeFileSync(file('vide'), '{"type":"user"}\n');
  for (const n of ['grandi', 'tronque', 'remplace', 'date', 'supprime']) fs.writeFileSync(file(n), answer(`un ${n}`) + answer(`deux ${n}`));
  fs.utimesSync(file('date'), 1e9, 1e9);

  await check('premier lancement');
  await check('deuxième lancement');
  assert.strictEqual(Object.keys(saved()).length, 9);
  assert.doesNotMatch(fs.readFileSync(indexFile, 'utf8'), /bonjour|réponse|deux/); // aucun texte de conversation
  assert.strictEqual(fs.statSync(indexFile).mode & 0o777, 0o600);

  await launch(true, () => fs.appendFileSync(file('grandi'), answer('pendant la journée')));
  await check('relance après un rafraîchissement');

  // Les transcripts ont changé entre deux lancements
  fs.appendFileSync(file('grandi'), answer('trois'));
  fs.truncateSync(file('tronque'), 200);
  fs.writeFileSync(`${file('remplace')}.t`, answer('autre'));
  fs.renameSync(`${file('remplace')}.t`, file('remplace'));
  fs.writeFileSync(file('date'), fs.readFileSync(file('date'), 'utf8').replace('deux', 'DEUX')); // même taille, date remise
  fs.utimesSync(file('date'), 1e9, 1e9);
  fs.unlinkSync(file('supprime'));
  await check('transcripts modifiés');
  await check('transcripts modifiés, relance');
  assert.ok(!('p/supprime.jsonl' in saved()));

  // Fichier abîmé : ignoré, puis refait
  const good = fs.readFileSync(indexFile, 'utf8');
  const altered = good.replace(/"requests":\d+/g, '"requests":99');
  for (const bad of ['', '{}', 'x\n{}', good.slice(0, good.length / 2), good.replace(/^\S+/, '0.0.0'), altered]) {
    fs.writeFileSync(indexFile, bad);
    await check('index abîmé');
    assert.deepStrictEqual(saved(), JSON.parse(good.split('\n')[1]));
  }
  // … alors qu'un index à l'empreinte juste est bien utilisé
  const body = altered.split('\n')[1];
  fs.writeFileSync(indexFile, `${good.split(' ').slice(0, 2).join(' ')} ${crypto.createHash('sha1').update(body).digest('hex')}\n${body}`);
  assert.strictEqual((await launch()).long.days['2026-01-02'].requests, 99);

  // Écriture impossible : pas d'erreur, pas de fichier temporaire oublié
  fs.rmSync(indexFile);
  fs.mkdirSync(indexFile);
  await check('écriture impossible');
  assert.deepStrictEqual(fs.readdirSync(home).filter((n) => n.endsWith('.tmp')), []);
  console.log('index OK');
})()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => fs.rmSync(home, { recursive: true, force: true }));
