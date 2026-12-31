'use strict';
// node scripts/test-registry.js : des fichiers de registre inchangés donnent toujours la même liste, dans le même ordre.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'deck-registry-'));
process.env.HOME = home; // avant le chargement de sessions.js, qui en déduit ses dossiers
const { REGISTRY_DIR, readRegistry } = require('../lib/sessions.js');

(async () => {
  try {
    assert.ok(REGISTRY_DIR.startsWith(home));
    assert.deepStrictEqual(await readRegistry(), []); // dossier absent
    fs.mkdirSync(REGISTRY_DIR, { recursive: true });
    const write = (pid, text) => fs.writeFileSync(path.join(REGISTRY_DIR, `${pid}.json`), text);
    const pids = Array.from({ length: 30 }, (_, i) => 9000 + i * 71); // de 4 à 5 chiffres
    for (const pid of pids) write(pid, JSON.stringify({ pid, sessionId: `s${pid}`, pad: 'x'.repeat((pid % 7) * 20000) }));
    const read = async () => (await readRegistry()).map((e) => e.pid);
    for (let i = 0; i < 50; i++) assert.deepStrictEqual(await read(), pids);

    // Fichier surpris en pleine écriture : seule son entrée manque, puis elle reprend sa place
    write(pids[3], '{"pid":92');
    assert.deepStrictEqual(await read(), pids.filter((p) => p !== pids[3]));
    write(pids[3], JSON.stringify({ pid: pids[3], sessionId: 's' }));
    assert.deepStrictEqual(await read(), pids);
    console.log('registry OK');
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
})();
