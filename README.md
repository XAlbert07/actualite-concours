# Actualité — Concours Burkina Faso

Application sœur de Nebila Prépa : même branding, même design, même
interface. Elle reçoit chaque dimanche soir la Veille Actualité Concours
(Burkina Faso 50 %, région AES/CEDEAO/UEMOA/UA 30 %, international 20 %),
en plus du PDF envoyé sur WhatsApp.

Application en ligne : https://actualite-concours.vercel.app

PWA installable et hors ligne après la première visite. Progression
locale sur le téléphone : faits lus, favoris, faits à revoir, résultats
QCM, rappel espacé, reprise exacte d'un test en cours.

## Écrans

- **Accueil** : semaine en cours, essentiel en 10 faits, progression de
  lecture, QCM dus, ratées, périodes, faits marqués.
- **Actualités** : éditions hebdomadaires datées, navigation semaine par
  semaine regroupée par mois, filtres Burkina / Région-AES /
  International, recherche par mot, nom, lieu, date ou chiffre.
- **Fiche fait** : titre, date, lieu, statut, probabilité concours, ce
  qui s'est passé, pourquoi c'est important, à retenir, piège possible,
  source cliquable, favori et à revoir.
- **Réviser** : révision éclair en cartes dates / noms et fonctions /
  chiffres / pièges, révélation au toucher, mélange, faits marqués.
- **QCM** : test de la semaine, test cumulatif toutes éditions (20
  questions, dues et ratées d'abord), retravailler les ratées, rappel
  espacé (ratée le lendemain, réussie après 1, 3, 7, 14 jours).
  Aucun score pendant la session, bilan graphique à la fin, comme Nebila.

## Données : une édition JSON par semaine

Les éditions vivent dans `public/data/editions/AAAA-MM-JJ_JJ.json`.
`public/data/index.json` est régénéré par `npm run data`, qui valide
chaque édition avant de l'accepter.

Format d'une édition :

```json
{
  "id": "2026-12-21_27",
  "titre": "Semaine du 21 au 27 décembre 2026",
  "debut": "2026-12-21",
  "fin": "2026-12-27",
  "numero": 2,
  "note": "Note libre affichée en tête de période, optionnelle.",
  "essentiel": [{ "texte": "…", "probabilite": 5 }],
  "faits": [{
    "id": "2026-12-21_27-f01",
    "zone": "burkina",
    "categorie": "Agriculture",
    "probabilite": 5,
    "statut": "Confirmé",
    "titre": "…",
    "date": "2026-12-22",
    "lieu": "Ouagadougou",
    "quoi": "Ce qui s'est passé, 3 à 5 lignes simples.",
    "pourquoi": "Pourquoi c'est important pour le concours.",
    "aRetenir": "Dates, noms, chiffres à mémoriser.",
    "piege": "Confusion possible à éviter.",
    "source": { "nom": "AIB", "url": "https://…", "mention": "…" }
  }],
  "revision": [
    { "type": "Dates à retenir",
      "cartes": [{ "recto": "22 déc. 2026", "verso": "…" }] },
    { "type": "Noms et fonctions", "cartes": [] },
    { "type": "Chiffres à retenir", "cartes": [] },
    { "type": "Pièges et confusions", "cartes": [] }
  ],
  "qcm": [{
    "id": "2026-12-21_27-q01",
    "zone": "burkina",
    "question": "… ?",
    "propositions": ["…", "…", "…", "…"],
    "bonneReponse": 1,
    "explication": "Explication simple, alignée sur la bonne réponse."
  }]
}
```

Règles vérifiées par `tools/build-index.mjs` : essentiel de 10 faits
maximum, zones connues, aucun champ de fait vide, source nommée,
probabilité entre 1 et 5, QCM avec propositions distinctes, bonne
réponse dans les propositions, explication présente, cartes complètes,
aucun id en double. Une édition invalide bloque la publication.

## Mise à jour hebdomadaire du dimanche

Le cron Veille Actualité Concours produit déjà le PDF du dimanche soir.
Pour publier aussi dans l'application, dans le même passage :

1. Écrire la nouvelle édition dans
   `public/data/editions/AAAA-MM-JJ_JJ.json` au format ci-dessus, à
   partir des mêmes faits et QCM vérifiés que le PDF.
2. Lancer `tools/publier-edition.sh` : il régénère l'index, lance les
   tests unitaires, le build de production et le parcours navigateur.
   Si une étape échoue, rien n'est poussé.
3. Après approbation d'Albert et mise en place GitHub/Vercel :
   `PUBLIER=1 tools/publier-edition.sh` ajoute les données, commit,
   push ; Vercel redéploie automatiquement. L'application propose
   ensuite la mise à jour sur le téléphone, progression conservée.

Sans `PUBLIER=1`, le script ne fait que valider localement : aucun push,
aucun déploiement.

## Commandes

```sh
npm run data       # valider les éditions + régénérer l'index
npm test           # tests unitaires logique QCM / rappel / filtres
npm run build      # build de production (index + types + Vite + SW)
npm run test:e2e   # parcours mobile complet avec captures
npm run dev        # développement local
npm run preview    # prévisualiser le build
```

## Reste à mettre en place avec Albert

- Dépôt GitHub de l'application et projet Vercel, sur son approbation.
- Brancher le cron du dimanche sur l'étape 2 puis 3 ci-dessus.
- Première installation sur son téléphone et test hors ligne réel.
