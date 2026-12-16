#!/usr/bin/env bash
# Le vrai Safari d'iPhone, dans le simulateur de Xcode : le plus petit iPhone
# encore pris en charge (SE) et un iPhone ordinaire. On ouvre chaque page et
# on photographie l'écran — de la navigation seulement, rien n'est envoyé.
#
#   bash simulateur.sh https://passetemps.sn/ captures
set -euo pipefail
URL="${1%/}/"
SORTIE="${2:-captures}/iphone"
mkdir -p "$SORTIE"

# Premier appareil disponible dont le nom correspond, sur l'iOS le plus récent.
choisir() {
  xcrun simctl list devices available -j | python3 -c '
import json, re, sys
motif = re.compile(sys.argv[1])
appareils = json.load(sys.stdin)["devices"]
for runtime in sorted((r for r in appareils if "iOS" in r), reverse=True):
    for a in appareils[runtime]:
        if motif.match(a["name"]):
            print(a["udid"], a["name"].replace(" ", "-").replace("(", "").replace(")", ""))
            sys.exit()
' "$1"
}

for motif in '^iPhone SE' '^iPhone [0-9]+$'; do
  ligne=$(choisir "$motif" || true)
  if [ -z "$ligne" ]; then echo "Aucun appareil pour $motif"; continue; fi
  read -r udid nom <<<"$ligne"
  echo "→ $nom"
  xcrun simctl boot "$udid"
  xcrun simctl bootstatus "$udid" -b
  for chemin in "" hebergements/ hebergements/92/ destinations/saly/ login/; do
    page="${chemin//\//}"; page="${page:-accueil}"
    xcrun simctl openurl "$udid" "$URL$chemin"
    sleep 15
    xcrun simctl io "$udid" screenshot "$SORTIE/$nom-$page.png"
  done
  xcrun simctl shutdown "$udid"
done
