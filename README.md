# Actualité — Concours Burkina Faso

Application sœur de Nebila Prépa : même branding, même design, même
interface. Elle reçoit chaque dimanche à 00h00 la Veille Actualité Concours
(Burkina Faso 50 %, région AES/CEDEAO/UEMOA/UA 30 %, international 20 %),
en plus du PDF envoyé sur WhatsApp.

Application en ligne : https://actualite-concours.vercel.app

PWA installable et hors ligne après la première visite. Progression
locale sur le téléphone : faits lus, favoris, faits à revoir, résultats
QCM, rappel espacé, reprise exacte d'un test en cours.

## Écrans

- **Accueil** : semaine en cours, progression de lecture, une action
  principale, essentiel pas à pas (un fait à la fois), actions
  secondaires sobres. Aucun mot interne affiché (probabilité, note,
  prototype restent dans les données, jamais à l'écran).
- **Actualités** : entrée par domaine (Burkina Faso, Région / AES,
  International), puis faits du domaine choisi groupés par thème,
  périodes datées, recherche discrète. On n'affiche jamais tout d'un coup.
- **Fiche fait** : page de lecture allégée, sans cartes empilées.
  Titre, date et lieu, Favori / À revoir en actions discrètes, sections
  séparées par l'espace, un seul bloc mis en valeur « À retenir »,
  piège en simple paragraphe, source en petite ligne, fait
  précédent/suivant en liens sobres avec position.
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
    "quoi": "Ce qui s'est passé, ton Nebila (voir règle ci-dessous).",
    "pourquoi": "Pourquoi c'est important, même ton, 1 à 3 phrases.",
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

### Ton des fiches : Nebila, sans diluer (validé par Albert le 21/12/2026)

Les champs `quoi` et `pourquoi` s'écrivent dans le ton et le style
d'explication de Nebila Prépa (fiche IPECO), jamais en ton journalistique
ni universitaire :

- On commence par l'idée simple, avec des mots de tous les jours ;
  tutoiement quand il aide (« Retiens d'abord ceci… », « ne confonds pas »).
- On explique le chiffre ou la date au lieu de l'empiler ; image ou
  astuce seulement quand elle aide vraiment à retenir.
- On distingue franchement ce qui se confond ; le piège est dit
  clairement dans `piege`, `aRetenir` reste court et mémorisable.
- Sans diluer : longueur comparable à un résumé sec, pas de remplissage.
  Date et lieu ne sont pas répétés en tête du `quoi` (ils sont sous le
  titre). Le gras `**…**` marque les chiffres et noms à retenir, il est
  rendu en vrai gras dans la fiche.
- Aucun fait, chiffre, nom, date ou lieu inventé, retiré ou modifié :
  chaque fiche réécrite est contrôlée contre les données vérifiées et
  reste cohérente avec les QCM de l'édition.
- Étalons du ton, validés par Albert sur échantillon le 21/12/2026 :
  campagne céréalière, Code de la presse et Conseil des ministres de
  l'AES de l'édition du 14 au 20/12/2026. Toute nouvelle édition naît
  directement dans ce ton et dans la forme de fiche allégée ci-dessus.

Règles vérifiées par `tools/build-index.mjs` : essentiel de 10 faits
maximum, zones connues, aucun champ de fait vide, source nommée,
probabilité entre 1 et 5, QCM avec propositions distinctes, bonne
réponse dans les propositions, explication présente, cartes complètes,
aucun id en double. Une édition invalide bloque la publication.

## Mise à jour hebdomadaire du dimanche 00h00

Le cron Veille Actualité Concours produit le PDF chaque dimanche à
00h00 (nuit du samedi au dimanche) et l'envoie sur WhatsApp. Dans le
même passage, il met à jour l'application : ce n'est pas seulement
écrire la même édition, c'est aussi mettre à jour les QCM et les tests
(20 nouveaux QCM vérifiés = test de la semaine, test cumulatif
grandissant sans doublon, révision éclair régénérée, progression,
ratées et rappels préservés, totaux signalés).

1. Écrire la nouvelle édition dans
   `public/data/editions/AAAA-MM-JJ_JJ.json` au format ci-dessus, à
   partir des mêmes faits et QCM vérifiés que le PDF, fiches rédigées
   directement dans le ton Nebila ci-dessus.
2. Lancer `tools/publier-edition.sh` : il régénère l'index, lance les
   tests unitaires, le build de production et le parcours navigateur.
   Si une étape échoue, rien n'est poussé.
3. `PUBLIER=1 tools/publier-edition.sh` (ou le push snapshot du
   connecteur GitHub) pousse sur `XAlbert07/actualite-concours`,
   branche `main` ; le projet Vercel branché dessus redéploie
   automatiquement, même en l'absence d'Albert. Vérifier le déploiement
   et la production, nouvelle édition et nouveaux QCM présents.
   L'application propose ensuite la mise à jour sur le téléphone,
   progression conservée.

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

## État

- En ligne : https://actualite-concours.vercel.app, dépôt
  `XAlbert07/actualite-concours`, redéploiement automatique Vercel à
  chaque push sur `main` (prouvé le 21/12/2026).
- Cron du dimanche 00h00 branché sur PDF WhatsApp + application +
  QCM/tests, premier passage le 27/12/2026.
- Reste : installation et test hors ligne sur le vrai téléphone
  d'Albert.
