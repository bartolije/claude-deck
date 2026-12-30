'use strict';
// node scripts/test-ptys.js : le prompt atteint la commande, pas le shell qui prend la suite.
const assert = require('assert');
const os = require('os');
const { PtyManager } = require('../lib/ptys.js');

const ptys = new PtyManager();
let out = '';
const finish = (err) => {
  ptys.killAll();
  if (err) console.error(err, out);
  else console.log('ptys OK');
  process.exit(err ? 1 : 0);
};
setTimeout(() => finish(new Error('délai dépassé')), 15000);
ptys.on('data', (_id, data) => {
  out += data;
  if (!/apres:\[.*\]/.test(out.replace(/apres:\[\$/g, ''))) return;
  try {
    assert.match(out, /pendant:\[secret\]/);
    assert.match(out, /apres:\[\]/);
    finish();
  } catch (err) {
    finish(err);
  }
});
const p = ptys.create({
  command: 'echo "pendant:[$DECK_PROMPT]"',
  shell: '/bin/zsh',
  env: { PATH: process.env.PATH, HOME: os.tmpdir(), TERM: 'xterm-256color', DECK_PROMPT: 'secret' },
  label: 'test',
});
ptys.write(p.id, 'echo "apres:[$DECK_PROMPT]"\r');
