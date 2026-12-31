'use strict';
// node scripts/test-pty-write.js : un programme qui ne lit pas son entrée n'occupe pas le processeur,
// et reçoit tout, dans l'ordre, quand il se remet à lire.
const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const { PtyManager } = require('../lib/ptys.js');

let writes = 0;
const { write } = fs;
fs.write = (...args) => {
  writes++;
  return write(...args);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const parts = ['é漢😀'.repeat(600), 'b'.repeat(3000), '\u001b[200~collé\u001b[201~'];
const text = parts.join('');
const sha = crypto.createHash('sha1').update(text).digest('hex');

const ptys = new PtyManager();
let out = '';
ptys.on('data', (_id, data) => (out += data));
const seen = async (s) => {
  while (!out.includes(s)) await sleep(5);
};
const open = (then) =>
  ptys.create({
    command: `stty raw -echo; echo PRET; ${then}`,
    shell: '/bin/zsh',
    env: { PATH: '/usr/bin:/bin', HOME: os.tmpdir(), TERM: 'xterm-256color' },
    label: 'test',
  });

async function main() {
  const a = open(`sleep 0.6; head -c ${Buffer.byteLength(text)} | shasum`);
  await seen('PRET');
  for (const p of parts) ptys.write(a.id, p);
  await sleep(100);
  writes = 0;
  await sleep(300);
  assert.ok(writes > 0, 'le programme devait encore bloquer les écritures');
  assert.ok(writes < 500, `${writes} tentatives en 300 ms`);
  await seen(sha);

  // Fermé pendant qu'une écriture attend : plus aucune tentative sur un descripteur qui peut resservir.
  out = '';
  const b = open('sleep 5');
  await seen('PRET');
  ptys.write(b.id, text);
  await sleep(500); // assez pour que la prochaine tentative soit à plus de 5 ms
  const exit = new Promise((r) => ptys.on('exit', (id) => id === b.id && r()));
  ptys.kill(b.id);
  await exit;
  writes = 0;
  await sleep(120);
  assert.strictEqual(writes, 0, 'écriture après la fermeture');
}

const finish = (err) => {
  ptys.killAll();
  if (err) console.error(err, out);
  else console.log('pty-write OK');
  process.exit(err ? 1 : 0);
};
setTimeout(() => finish(new Error('délai dépassé')), 15000);
main().then(() => finish(), finish);
