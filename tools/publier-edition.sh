#!/usr/bin/env bash
# Publication hebdomadaire de l'édition du dimanche dans Actualité.
#
# Par défaut : validation locale seulement, aucun push, aucun déploiement.
# Après approbation d'Albert et mise en place GitHub/Vercel :
#   PUBLIER=1 tools/publier-edition.sh
# ajoute les données, commit et push ; Vercel redéploie automatiquement.
set -euo pipefail
cd "$(dirname "$0")/.."

echo "1/4 Validation des éditions et régénération de l'index"
npm run data

echo "2/4 Tests unitaires"
npm test

echo "3/4 Build de production"
npm run build

echo "4/4 Parcours navigateur mobile"
npm run test:e2e

if [ "${PUBLIER:-0}" != "1" ]; then
  echo "Validation locale réussie. Aucun push : relancer avec PUBLIER=1 après approbation."
  exit 0
fi

echo "Publication : commit et push des données"
git add public/data
git commit -m "Actualité : nouvelle édition hebdomadaire"
git push
echo "Poussé. Vercel redéploie ; l'application proposera la mise à jour."
