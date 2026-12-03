#!/bin/bash
# Installe les fonctions Firebase de Foyer à deux (notifications + accès de Claude) depuis Google Cloud Shell.
# Lancement : curl -sL alcor-cyber.github.io/maison-a-deux/go | bash
P=foyer-a-deux
say(){ printf '\n\033[1;32m== %s\033[0m\n' "$1"; }
oops(){ printf '\n\033[1;31m!! %s\033[0m\n' "$1"; exit 1; }
# the whole script is read first, then runs with the keyboard as input (so questions can be answered)
main(){
  cd ~ || exit 1
  say "1/5 Téléchargement des fichiers"
  if [ -d maison-a-deux/.git ]; then (cd maison-a-deux && git pull -q) || oops "Téléchargement impossible"; else git clone -q https://github.com/alcor-cyber/maison-a-deux.git || oops "Téléchargement impossible"; fi
  cd maison-a-deux/firebase || oops "Dossier firebase introuvable"
  say "2/5 Installation des outils (1 à 3 minutes)"
  (cd functions && npm install --no-audit --no-fund --loglevel=error) || oops "npm install a échoué"
  command -v firebase >/dev/null || npm install -g firebase-tools --no-audit --no-fund --loglevel=error || oops "Installation de firebase-tools impossible"
  gcloud config set project $P >/dev/null 2>&1
  firebase projects:list >/dev/null 2>&1 || { say "Connexion à Firebase : ouvrez le lien qui va s'afficher, choisissez votre compte, puis recopiez le code ici"; firebase login --no-localhost || oops "Connexion refusée"; }
  say "3/5 Votre clé secrète pour Claude"
  echo "Inventez une clé : au moins 20 caractères, sans espace (par exemple quatre mots collés et un nombre)."
  echo "Notez-la, vous la retaperez dans Claude juste après."
  while :; do
    printf 'Clé : '; read -r KEY
    [ ${#KEY} -ge 20 ] && [[ "$KEY" != *" "* ]] && break
    echo "Trop courte ou avec un espace, recommencez."
  done
  T=$(mktemp); printf %s "$KEY" > "$T"; firebase functions:secrets:set CLAUDE_KEY --data-file="$T" --project $P --force; R=$?; rm -f "$T"; [ $R = 0 ] || oops "Enregistrement de la clé impossible"
  echo "Clé enregistrée chez Firebase."
  say "4/5 Installation des fonctions (3 à 6 minutes)"
  if ! firebase deploy --only functions --project $P --force --non-interactive; then
    echo "Premier essai raté (souvent le temps que Google active ses services). Nouvel essai dans 90 secondes…"
    sleep 90
    firebase deploy --only functions --project $P --force --non-interactive || oops "L'installation a échoué : envoyez une capture d'écran à Claude"
  fi
  say "5/5 Terminé !"
  echo "Dites à Claude : « c'est installé ». Il vous demandera la même clé dans une fenêtre sécurisée."
}
main < /dev/tty; exit $?
