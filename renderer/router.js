'use strict';
// Propose un modèle et un effort d'après le prompt : la première règle qui correspond gagne.
// Les règles sont dans config.json (clé routes) ; les motifs ignorent la casse et les accents.

const ROUTE_MODELS = ['haiku', 'sonnet', 'opus', 'fable'];
const ROUTE_EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'];

// Pas de toLowerCase : dans un motif, il changerait \S en \s, \D en \d…
const plain = (s) => String(s).normalize('NFD').replace(/\p{M}/gu, '');

// head : la règle ne regarde que le début du message (un mot cité plus loin ne fait pas monter de gamme).
const HEAD = 200;

function routePrompt(prompt, rules) {
  const text = plain(prompt);
  for (const r of Array.isArray(rules) ? rules : []) {
    if (!r || !r.match || !ROUTE_MODELS.includes(r.model) || !ROUTE_EFFORTS.includes(r.effort)) continue;
    try {
      if (new RegExp(plain(r.match), 'i').test(r.head ? text.slice(0, HEAD) : text)) return { model: r.model, effort: r.effort, label: String(r.label || r.match) };
    } catch {
      // motif invalide dans config.json : on passe à la règle suivante
    }
  }
  return { model: 'sonnet', effort: 'medium', label: 'par défaut' };
}

if (typeof module !== 'undefined') module.exports = { routePrompt, ROUTE_MODELS, ROUTE_EFFORTS };
