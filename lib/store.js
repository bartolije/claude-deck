'use strict';
// Réglages (config.json, éditable à la main) et état persistant (state.json) dans le dossier userData.

const fs = require('fs');
const path = require('path');

const DEFAULT_CONFIG = {
  // Commande d'une nouvelle session, tapée dans un zsh de login interactif : un alias de ton .zshrc
  // fonctionne (par exemple un alias qui fait cd dans ton dossier de travail puis lance claude avec tes options).
  newSessionCommand: 'claude',
  // {cwd} et {sessionId} sont remplacés (cwd protégé par des quotes shell).
  newSessionInFolderCommand: 'cd {cwd} && claude',
  resumeCommand: 'cd {cwd} && claude --resume {sessionId}',
  attachCommand: 'claude attach {id}',
  shell: process.env.SHELL || '/bin/zsh',
  closedSessionsDays: 3,
  staleAfterHours: 6,
  notifications: true,
  notificationSound: true,
  showTray: true, // compteur dans la barre des menus
  showDockBadge: true,
  showBackgroundAgents: true,
  // Comme le profil « Basic » de Terminal.app : SF Mono 11, interligne 1.
  fontFamily: '"SF Mono", Menlo, Monaco, monospace',
  fontSize: 11,
  lineHeight: 1,
  // Molette dans Claude plein écran : 1 = autant d'événements que Terminal.app, 2 et 3 = plus rapide.
  scrollSpeed: 1,
  // auto = ton réglage Claude Code (/tui) ; classic = historique du terminal et barre de défilement ;
  // fullscreen = rendu plein écran forcé. S'applique aux sessions lancées ensuite.
  claudeDisplay: 'auto',
  // Tickets et merge requests cliquables (⌘-clic) : {key} = PROJ-1234, {n} = 8045. Vide = désactivé.
  jiraUrl: '',
  jiraKeys: '', // préfixes de projets Jira, séparés par des virgules (PROJ, OPS)
  mergeRequestUrl: '',
  // Recherche et installation des nouvelles versions publiées sur GitHub.
  autoUpdate: true,
  // « Nouvelle demande » : la première règle dont le motif (expression régulière) correspond au prompt gagne.
  // Sinon sonnet · medium. head : ne regarder que les 200 premiers caractères.
  routes: [
    // Les demandes qui commencent par une petite tâche passent avant le reste (« rappelle-moi l'audit »).
    { label: 'petite tâche', match: "^\\s*(rappelle|pense a|reformule|traduis|corrige (ce|cette|mon|ma) (mail|texte|message|phrase))", model: 'haiku', effort: 'low' },
    { label: 'conception lourde', match: '\\b(audit|architecture|migration|refonte)', model: 'opus', effort: 'xhigh', head: true },
    { label: 'sensible', match: 'reprise de donnees|(sql|script) de correction|\\bincident|non reproduit|reproduire|anonymis|suppression de donnees|chiffres.*client', model: 'opus', effort: 'high', head: true },
    { label: 'développement', match: '\\bmr\\b|merge request|refactor|evolution|implemente|developpe', model: 'sonnet', effort: 'high' },
    { label: 'ticket ou correctif', match: 'ticket|\\bbug|corrige|\\bfix|rapport|analyse', model: 'sonnet', effort: 'medium' },
    { label: 'recherche', match: 'requete|\\bsql\\b|combien|cherche|trouve|\\bliste', model: 'sonnet', effort: 'low' },
  ],
  // Raccourcis des menus (format des accélérateurs Electron ; vide = désactivé).
  shortcuts: {
    newSession: 'CmdOrCtrl+T',
    routedSession: 'CmdOrCtrl+N',
    newSessionInFolder: 'CmdOrCtrl+Shift+T',
    search: 'CmdOrCtrl+F',
    nextAttention: 'CmdOrCtrl+J',
    nextSession: 'CmdOrCtrl+Shift+]',
    prevSession: 'CmdOrCtrl+Shift+[',
    archive: 'Control+Command+A',
    stats: 'CmdOrCtrl+Shift+U',
    closeSession: 'CmdOrCtrl+W',
    settings: 'CmdOrCtrl+,',
  },
  // Raccourci global : affiche ou masque Claude Deck depuis n'importe quelle appli (vide = désactivé).
  globalShortcut: '',
};

// Écrit à côté puis renomme : une coupure en pleine écriture ne laisse jamais un fichier tronqué.
function writeFileAtomic(file, text) {
  const target = fs.existsSync(file) ? fs.realpathSync(file) : file; // garde un éventuel lien symbolique
  const tmp = `${target}.tmp`;
  fs.writeFileSync(tmp, text, { flush: true });
  fs.renameSync(tmp, target);
}

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

class Store {
  constructor(dir) {
    fs.mkdirSync(dir, { recursive: true });
    this.configFile = path.join(dir, 'config.json');
    this.stateFile = path.join(dir, 'state.json');
    this.firstRun = !fs.existsSync(this.stateFile);
    this.configError = null; // config.json illisible : message d'erreur
    this.config = this._loadConfig();
    this.state = { seen: {}, archived: {}, lastOpen: [], bounds: null, collapsed: {}, ...(readJson(this.stateFile) || {}) };
    this.state.archived = this.state.archived || {};
    this._saveTimer = null;
  }

  _loadConfig() {
    let user = {};
    this.configError = null;
    if (!fs.existsSync(this.configFile)) {
      writeFileAtomic(this.configFile, `${JSON.stringify(DEFAULT_CONFIG, null, 2)}\n`);
    } else {
      try {
        user = JSON.parse(fs.readFileSync(this.configFile, 'utf8'));
        if (!user || typeof user !== 'object' || Array.isArray(user)) throw new Error('un objet { … } est attendu');
      } catch (err) {
        // Faute de frappe : on ne touche pas au fichier, les réglages en mémoire restent valables.
        this.configError = err.message;
        if (this.config) return this.config;
        user = {};
      }
    }
    const config = { ...DEFAULT_CONFIG, ...user };
    config.shortcuts = { ...DEFAULT_CONFIG.shortcuts, ...(user.shortcuts || {}) };
    return config;
  }

  saveConfig() {
    // Un réglage changé dans l'appli va remplacer un fichier illisible : on en garde une copie à corriger.
    if (this.configError) fs.copyFileSync(this.configFile, `${this.configFile}.illisible`);
    writeFileAtomic(this.configFile, `${JSON.stringify(this.config, null, 2)}\n`);
    this.configError = null;
  }

  reloadConfig() {
    this.config = this._loadConfig();
    return this.config;
  }

  saveState() {
    clearTimeout(this._saveTimer);
    this._saveTimer = setTimeout(() => this.saveStateNow(), 500);
  }

  saveStateNow() {
    clearTimeout(this._saveTimer);
    // On ne garde la trace de lecture que pour les sessions des 30 derniers jours.
    const cutoff = Date.now() - 30 * 86400000;
    for (const [k, v] of Object.entries(this.state.seen)) if (v < cutoff) delete this.state.seen[k];
    // Au-delà de 30 jours, Claude Code a supprimé le transcript : l'archivage n'a plus d'objet.
    for (const [k, v] of Object.entries(this.state.archived)) if (v < cutoff) delete this.state.archived[k];
    writeFileAtomic(this.stateFile, JSON.stringify(this.state));
  }
}

module.exports = { Store, DEFAULT_CONFIG, writeFileAtomic };
