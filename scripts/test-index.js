'use strict';
// node scripts/test-index.js [lancements] [graine] : l'index gardé d'un lancement à l'autre redonne exactement ce que
// donne une lecture complète, sur des cas choisis puis sur des transcripts et un index modifiés au hasard.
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

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Un « lancement » : module neuf, donc caches en mémoire vides.
async function launch(useIndex = true, beforeSave = () => {}) {
  await sleep(2); // ce qui vient d'être modifié l'a été avant ce lancement
  delete require.cache[require.resolve('../lib/sessions.js')];
  module.children.length = 0; // sinon chaque module, avec ses caches, resterait en mémoire
  const sessions = require('../lib/sessions.js');
  const files = (await sessions.listTranscripts()).map((x) => x.file).sort();
  if (useIndex) await sessions.restoreDigests(indexFile, files);
  const digests = {};
  for (const f of files) digests[path.basename(f, '.jsonl')] = await sessions.transcriptDigest(f);
  beforeSave();
  if (useIndex) await sessions.saveDigests(indexFile, files);
  return digests;
}
const check = async (what) => assert.deepStrictEqual(await launch(), await launch(false), what);
const saved = () => JSON.parse(fs.readFileSync(indexFile, 'utf8').split('\n')[1]);

// Lancements en série, avec entre deux des changements tirés au hasard (même graine = mêmes changements).
async function random(launches, seed) {
  const rnd = (n) => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) >>> 8) % n;
  const pick = (list) => list[rnd(list.length)];
  const names = 'abcdefgh'.split('').map((n) => file(`hasard-${n}`));
  const line = () => {
    const text = `secret ${pick(['é😀', 'mot\u2028coupé', 'ligne\nligne', 'x'])} ${rnd(1000)} ${'à'.repeat(pick([0, 9, 900, 90000]))}`;
    const usage = { output_tokens: rnd(10), input_tokens: rnd(10) };
    const content = pick([[{ type: 'text', text }], [{ type: 'text', text }, { type: 'tool_use', input: { type: 'text', text } }, { type: 'text', text: 'secret bis' }], [{ type: 'tool_use' }], text, []]);
    const message = { id: `r${rnd(500)}`, model: pick(['x', 'x', 'x', '<synthetic>']), content, usage };
    const d = { type: pick(['assistant', 'assistant', 'assistant', 'user']), isSidechain: !rnd(6), message, timestamp: new Date(1.75e12 + rnd(1e6) * 1e3).toISOString() };
    return JSON.stringify(d) + pick(['\n', '\n', '\n', '\r\n']);
  };
  const lines = (n) => Array.from({ length: 1 + rnd(n) }, line).join('');
  const old = (f, data) => (fs.writeFileSync(f, data), fs.utimesSync(f, 1e9, 1e9));
  const changes = [
    (f) => fs.appendFileSync(f, lines(3)),
    (f) => fs.appendFileSync(f, Buffer.from(line()).subarray(0, 1 + rnd(400))), // ligne pas terminée, parfois au milieu d'un caractère
    (f) => fs.appendFileSync(f, line().trimEnd()),
    (f) => fs.truncateSync(f, rnd(fs.statSync(f).size + 1)),
    (f) => fs.writeFileSync(f, fs.readFileSync(f, 'latin1').split('\n').filter(() => rnd(5)).join('\n'), 'latin1'), // lignes retirées
    (f) => (fs.writeFileSync(`${f}.t`, lines(6)), fs.renameSync(`${f}.t`, f)),
    (f) => old(f, fs.readFileSync(f)), // date remise, contenu identique
    (f) => old(f, Buffer.from(fs.readFileSync(f, 'latin1').replace(/_tokens":\d/g, () => `_tokens":${rnd(10)}`).replace(/secret/g, () => pick(['secret', 'SECRET'])), 'latin1')), // même taille, même date
    (f) => fs.unlinkSync(f),
  ];
  const change = () => {
    const f = pick(names);
    if (fs.existsSync(f)) pick(changes)(f);
    else fs.writeFileSync(f, lines(12));
  };
  let backup = Buffer.alloc(0);
  const damages = [
    (b) => b.subarray(0, rnd(b.length + 1)),
    (b) => ((b[rnd(b.length || 1)] ^= 1 << rnd(8)), b),
    () => backup, // ancien index remis en place
    (b) => (backup = b),
  ];
  const zone = process.env.TZ;
  for (let i = 0; i < launches; i++) {
    for (let k = rnd(4); k > 0; k--) change();
    if (!rnd(4) && fs.existsSync(indexFile)) fs.writeFileSync(indexFile, pick(damages)(fs.readFileSync(indexFile)));
    if (!rnd(20)) process.env.TZ = pick(['Asia/Tokyo', 'America/New_York', 'Europe/Paris']);
    const restored = await Promise.all(rnd(8) ? [launch()] : [launch(), launch()]); // parfois deux instances à la fois
    const full = await launch(false);
    for (const r of restored) assert.deepStrictEqual(r, full, `lancement ${i}`);
    if (!rnd(4)) await launch(true, change);
    assert.doesNotMatch(fs.readFileSync(indexFile, 'utf8'), /secret/i);
  }
  if (zone === undefined) delete process.env.TZ;
  else process.env.TZ = zone;
}

(async () => {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(file('simple'), answer('bonjour é😀') + '{"type":"user"}\n' + answer('annexe', { isSidechain: true }) + answer('fin').trimEnd());
  fs.writeFileSync(file('long'), Array.from({ length: 50 }, (_, i) => answer(`${i} ${'réponse '.repeat(2000)}`)).join(`{"type":"user","t":"${'x'.repeat(90000)}"}\n`)); // plus de 400 Ko de texte
  fs.writeFileSync(file('separateur'), answer('avant') + answer('ligne\u2028coupée') + answer('après'));
  fs.writeFileSync(file('vide'), '{"type":"user"}\n');
  fs.writeFileSync(file('grosse-ligne'), answer('avant') + `{"type":"user","t":"${'x'.repeat(3e6)}"}\n` + answer('après')); // plus grande qu'un bloc lu
  for (const n of ['grandi', 'tronque', 'remplace', 'date', 'supprime']) fs.writeFileSync(file(n), answer(`un ${n}`) + answer(`deux ${n}`));
  fs.utimesSync(file('date'), 1e9, 1e9);

  await check('premier lancement');
  await check('deuxième lancement');
  assert.strictEqual(Object.keys(saved()).length, 10);
  assert.doesNotMatch(fs.readFileSync(indexFile, 'utf8'), /bonjour|réponse|deux/); // aucun texte de conversation
  assert.strictEqual(fs.statSync(indexFile).mode & 0o777, 0o600);

  // Réécrit entre la lecture et l'enregistrement, taille et date identiques : pas gardé
  fs.appendFileSync(file('grandi'), answer('trois'));
  fs.utimesSync(file('grandi'), 1e9, 1e9);
  await launch(true, () => {
    fs.writeFileSync(file('grandi'), fs.readFileSync(file('grandi'), 'utf8').replace(/"output_tokens":\d/g, '"output_tokens":9'));
    fs.utimesSync(file('grandi'), 1e9, 1e9);
  });
  await check('modifié pendant le lancement');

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
  // … alors qu'un index à l'empreinte juste est bien utilisé, sauf autre version, autre fuseau ou mauvaises positions
  const [version, zone] = good.split(' ');
  const forged = async (body, v = version, z = zone) => {
    fs.writeFileSync(indexFile, `${v} ${z} ${crypto.createHash('sha1').update(body).digest('hex')}\n${body}`);
    return (await launch()).long;
  };
  const altered99 = altered.split('\n')[1];
  const { long } = await launch(false);
  assert.strictEqual((await forged(altered99)).days['2026-01-02'].requests, 99);
  assert.deepStrictEqual(await forged(altered99, '0.0.0'), long);
  assert.deepStrictEqual(await forged(altered99, version, 'Autre/Zone'), long);
  const recs = JSON.parse(altered99);
  recs['p/long.jsonl'].spans.splice(-2);
  assert.deepStrictEqual(await forged(JSON.stringify(recs)), long);

  // Écriture impossible : pas d'erreur, pas de fichier temporaire oublié
  fs.rmSync(indexFile);
  fs.mkdirSync(indexFile);
  await check('écriture impossible');
  assert.deepStrictEqual(fs.readdirSync(home).filter((n) => n.endsWith('.tmp')), []);
  fs.rmdirSync(indexFile);

  await random(Number(process.argv[2]) || 150, Number(process.argv[3]) || 1);
  console.log('index OK');
})()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => fs.rmSync(home, { recursive: true, force: true }));
