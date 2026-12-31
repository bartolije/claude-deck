'use strict';
// node scripts/test-stats.js
process.env.TZ = 'Europe/Paris';
const assert = require('assert');
const { historySeries, fmtCompact } = require('../renderer/stats.js');

const label = (t) => `${new Date(t).toLocaleString('fr-FR', { weekday: 'short', hour: '2-digit', minute: '2-digit' })} — 42 %`;
const labels = (h) => historySeries(h, 'w', 0, Infinity).map((p) => p.label);

// Une année, un point toutes les 61 min : toutes les heures, toutes les minutes, les deux changements d'heure
const year = Array.from({ length: 8617 }, (_, i) => ({ t: Date.UTC(2026, 0, 1) + i * 61 * 60000, w: 42 }));
assert.strictEqual(new Set(year.map((h) => new Date(h.t).getTimezoneOffset())).size, 2);
assert.deepStrictEqual(labels(year), year.map((h) => label(h.t)));

// Mac qui change de fuseau pendant que l'appli est ouverte : le dessin suivant est à la nouvelle heure
const [avant] = labels(year);
process.env.TZ = 'America/New_York';
assert.notStrictEqual(labels(year)[0], avant);
assert.deepStrictEqual(labels(year), year.map((h) => label(h.t)));

// Points hors période ou sans valeur ignorés
assert.deepStrictEqual(historySeries([{ t: 1, w: 1 }, { t: 5, w: null }, { t: 6, w: 0 }, { t: 9, w: 1 }], 'w', 5, 8).map((p) => p.v), [0]);

for (const n of [null, 0, 999, 1234, 200000, 1.25e6, 3e9]) {
  assert.strictEqual(fmtCompact(n), new Intl.NumberFormat('fr-FR', { notation: 'compact', maximumFractionDigits: 1 }).format(n || 0));
}
console.log('stats OK');
