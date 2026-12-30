'use strict';
// Script détaché qui remplace l'appli une fois celle-ci quittée.
// $1 pid à attendre, $2 appli installée, $3 nouvelle appli, $4 relancer (1/0), $5 dossier temporaire,
// $6 exigence de signature (vide si ad hoc), puis les arguments de relance.
// macOS supprime les fichiers temporaires inutilisés depuis 3 jours : la nouvelle appli a pu être vérifiée puis
// abîmée pendant qu'elle attendait. On la revérifie donc juste avant l'échange ; en cas de doute, l'ancienne reste.
module.exports = [
  'pid="$1"; target="$2"; staged="$3"; relaunch="$4"; dir="$5"; requirement="$6"; shift 6',
  'while kill -0 "$pid" 2>/dev/null; do sleep 0.2; done',
  'if /usr/bin/codesign --verify --deep --strict ${requirement:+"-R=$requirement"} "$staged" 2>/dev/null && mv "$target" "$dir/previous.app"; then',
  '  mv "$staged" "$target" || mv "$dir/previous.app" "$target"',
  'fi',
  // Si même le retour arrière a échoué, previous.app est la seule copie : on la garde.
  'if [ -e "$target" ]; then rm -rf "$dir"; fi',
  'if [ "$relaunch" = 1 ]; then /usr/bin/open -n "$target" --args "$@"; fi',
].join('\n');
