'use strict';
// node scripts/test-digest.js : un transcript lu en plusieurs fois donne exactement le même résultat que lu d'un coup.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

let bytes = 0;
let onRead = null; // appelé une fois, juste après la prochaine lecture de contenu
const open = fs.promises.open;
fs.promises.open = async (...args) => {
  const fh = await open(...args);
  const read = fh.read.bind(fh);
  fh.read = async (...a) => {
    const r = await read(...a);
    bytes += r.bytesRead;
    if (onRead && r.bytesRead > 64 * 1024) {
      onRead();
      onRead = null;
    }
    return r;
  };
  return fh;
};
const load = () => {
  delete require.cache[require.resolve('../lib/sessions.js')];
  return require('../lib/sessions.js');
};

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'deck-digest-'));
const f = path.join(dir, 's.jsonl');
const answer = (id, text, more) =>
  JSON.stringify({ type: 'assistant', message: { id, content: [{ type: 'text', text }], usage: { input_tokens: 2, output_tokens: 7 } }, timestamp: '2026-12-20T10:00:00Z', ...more });
const tool = (n) => JSON.stringify({ type: 'user', message: { content: 'x'.repeat(n) } });
const requests = (d) => Object.values(d.days).reduce((n, v) => n + v.requests, 0);

(async () => {
  const { transcriptDigest: digest, recheckDigests } = load();
  const same = async (tag) => {
    const d = await digest(f);
    assert.deepStrictEqual(d, await load().transcriptDigest(f), tag);
    return d;
  };
  const step = (tag, data) => {
    fs.appendFileSync(f, data);
    return same(tag);
  };

  fs.writeFileSync(f, '');
  assert.deepStrictEqual(await same('fichier vide'), { answers: '', days: {} });
  const first = await step('première lecture', `${answer('m1', 'un')}\n${tool(3e6)}\n${answer('m1', 'deux')}\n${answer('s1', 'agent', { isSidechain: true })}\n`);
  assert.strictEqual(first.answers, 'un\ndeux\n');
  assert.deepStrictEqual(Object.values(first.days), [{ requests: 2, output: 14, input: 4 }]);

  // Seule la suite est lue
  fs.appendFileSync(f, `${answer('m2', 'trois')}\n`);
  bytes = 0;
  assert.strictEqual((await digest(f)).answers, 'un\ndeux\ntrois\n');
  assert.ok(bytes < 200 * 1024, `${bytes} octets lus`);
  assert.strictEqual(first.answers, 'un\ndeux\n'); // le résultat déjà rendu ne bouge pas
  await same('ajout');

  await step('réponse déjà comptée', `${answer('m1', 'encore')}\n`);
  const half = Buffer.from(answer('m3', 'éé'));
  const cut = half.indexOf(0xc3) + 1;
  await step('coupé au milieu d’un caractère', half.subarray(0, cut));
  await step('fin de la ligne', Buffer.concat([half.subarray(cut), Buffer.from('\n')]));
  await step('ligne complète sans retour', answer('m4', 'sans retour'));
  await step('autre chose sur la même ligne', `${answer('m5', 'collé')}\n`);
  const odd = await step('séparateur U+2028', `${answer('m6', 'a\u2028b')}\n`);
  assert.ok(!odd.answers.includes('a\u2028b')); // ligne ignorée, comme avant
  const long = await step('plus de 400 Ko', `${answer('m7', 'y'.repeat(390000))}\n${answer('m8', 'z'.repeat(30000))}\n`);
  assert.ok(long.answers.length === 400 * 1024 && long.answers.endsWith('z\n')); // la fin est gardée

  // Deux lectures en même temps
  fs.appendFileSync(f, `${answer('m9', 'neuf')}\n`);
  const [a, b] = await Promise.all([digest(f), digest(f)]);
  assert.deepStrictEqual(a, b);
  await step('après deux lectures en même temps', `${answer('m10', 'dix')}\n`);

  // Claude Code retire une ligne puis continue : le fichier finit plus long qu'avant
  const lines = fs.readFileSync(f, 'utf8').split('\n');
  fs.writeFileSync(f, lines.filter((l) => !l.includes('"m9"')).join('\n'));
  await step('ligne retirée', `${answer('m11', 'onze'.repeat(200))}\n`);
  fs.truncateSync(f, 1000);
  await same('tronqué');
  await step('regrandi', `\n${answer('m12', 'douze')}\n`);
  fs.writeFileSync(f, `${answer('n1', 'autre')}\n${tool(1e5)}\n`);
  await same('réécrit');
  fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace('autre', 'AUTRE'));
  await same('réécrit, même taille');
  fs.writeFileSync(`${f}.t`, `${fs.readFileSync(f, 'utf8').replace('AUTRE', 'Autre')}${answer('n2', 'suite')}\n`);
  fs.renameSync(`${f}.t`, f);
  await same('remplacé par un autre fichier, même fin');

  // Caractère à cheval sur deux blocs de lecture de 1 Mo
  for (const n of [0, 1]) {
    fs.writeFileSync(f, `${tool(2 ** 20 - 500 + n)}\n${answer(`b${n}`, 'é'.repeat(1000))}\n`);
    assert.strictEqual((await same('à cheval sur deux blocs')).answers, `${'é'.repeat(1000)}\n`);
  }

  // Le fichier grandit, ou est réécrit, pendant qu'il est lu
  const write = (id) => fs.writeFileSync(f, `${answer(id, id)}\n${tool(3e6)}\n${answer('fin', 'fin')}\n${tool(200)}\n`);
  write('p1');
  onRead = () => fs.appendFileSync(f, `${answer('p2', 'pendant')}\n`);
  await digest(f);
  assert.strictEqual(requests(await same('grandi pendant la lecture')), 3);
  write('q1');
  onRead = () => write('q2-plus-long');
  await digest(f);
  await step('réécrit pendant la lecture', `${answer('q3', 'suite')}\n`);

  // Modifié sur place, à longueur égale et loin de la fin : invisible, mais relu en entier au bout de 10 minutes
  fs.writeFileSync(f, `${answer('r1', 'avant')}\n${tool(1e5)}\n`);
  await digest(f);
  fs.writeFileSync(f, `${answer('r1', 'APRES')}\n${tool(1e5)}\n${answer('r2', 'suite')}\n`);
  await digest(f);
  await recheckDigests();
  assert.strictEqual((await digest(f)).answers, 'avant\nsuite\n');
  const now = Date.now;
  Date.now = () => now() + 11 * 60 * 1000;
  await recheckDigests();
  Date.now = now;
  assert.strictEqual((await same('relecture complète')).answers, 'APRES\nsuite\n');

  // Suite d'opérations au hasard, toujours la même
  let seed = 1;
  const rand = (n) => (seed = (seed * 48271) % 2147483647) % n;
  fs.writeFileSync(f, '');
  for (let i = 0; i < 400; i++) {
    const op = rand(20);
    const lines = fs.readFileSync(f, 'utf8').split('\n');
    if (op === 0) fs.truncateSync(f, rand(fs.statSync(f).size + 1));
    else if (op === 1) fs.writeFileSync(f, lines.filter((_, n) => n !== lines.length - 2 - rand(5)).join('\n'));
    const line = Buffer.from(`${rand(4) ? answer(`h${rand(200)}`, 'é€😀'.repeat(rand(300)), { isSidechain: !rand(5) }) : tool(rand(40000))}\n`);
    fs.appendFileSync(f, op < 5 ? line.subarray(0, rand(line.length)) : line); // parfois une ligne coupée n'importe où
    await same(`au hasard, étape ${i}`);
  }

  fs.unlinkSync(f);
  assert.deepStrictEqual(await same('supprimé'), { answers: '', days: {} });
  console.log('digest OK');
})()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => fs.rmSync(dir, { recursive: true, force: true }));
