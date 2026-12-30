'use strict';
// node scripts/test-router.js
const assert = require('assert');
const { routePrompt } = require('../renderer/router.js');
const { DEFAULT_CONFIG } = require('../lib/store.js');

const route = (p, rules = DEFAULT_CONFIG.routes) => {
  const r = routePrompt(p, rules);
  return `${r.model} ${r.effort}`;
};

assert.strictEqual(route('Rappelle-moi de finir l’audit demain'), 'haiku low');
assert.strictEqual(route('corrige ce mail pour le client'), 'haiku low');
assert.strictEqual(route('Fais un AUDIT du dépôt'), 'opus xhigh');
assert.strictEqual(route('prépare la reprise de données d’un client'), 'opus high');
assert.strictEqual(route('écris le SQL de correction'), 'opus high');
assert.strictEqual(route('développe l’évolution de l’API'), 'sonnet high');
assert.strictEqual(route('analyse le ticket PROJ-12'), 'sonnet medium');
assert.strictEqual(route('corrige le bug du tarificateur'), 'sonnet medium');
assert.strictEqual(route('combien de contrats en base ?'), 'sonnet low');
assert.strictEqual(route('bonjour'), 'sonnet medium'); // aucune règle
// Les règles Opus ne regardent que le début du message
assert.strictEqual(route(`combien de lignes ? ${'x'.repeat(200)} audit`), 'sonnet low');
// config.json édité à la main : les règles cassées sont ignorées
assert.strictEqual(route('x', [null, { match: '(', model: 'opus', effort: 'low' }, { match: 'x', model: 'gpt', effort: 'low' }]), 'sonnet medium');
assert.strictEqual(route('x', 'pas une liste'), 'sonnet medium');
// Les classes en majuscule (\S, \D…) gardent leur sens, casse et accents restent ignorés
const perso = (match) => [{ match, model: 'opus', effort: 'low' }];
assert.strictEqual(route('  bonjour', perso('^\\S+')), 'sonnet medium');
assert.strictEqual(route('123', perso('\\D')), 'sonnet medium');
assert.strictEqual(route('vérifie l’ÉVOLUTION', perso('Évolution')), 'opus low');
console.log('router OK');
