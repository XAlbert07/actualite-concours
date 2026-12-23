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
- **Actualités** : entrée par domaine géographique (Burkina Faso,
  Région / AES, International), puis faits du domaine choisi groupés
  par thème (taxonomie ci-dessous, seuls les thèmes présents dans la
  période s'affichent), recherche discrète, et entrée sobre
  « Périodes précédentes » vers les éditions mensuelles des mois
  passés (ex. Novembre 2026). On n'affiche jamais tout d'un coup.
  L'accueil reste centré sur la semaine en cours.
- **Fiche fait** : page de lecture allégée, sans cartes empilées.
  Titre, date et lieu, Favori / À revoir en actions discrètes, sections
  séparées par l'espace, un seul bloc mis en valeur « À retenir »,
  piège en simple paragraphe, source en petite ligne, fait
  précédent/suivant en liens sobres avec position.
- **Réviser** : révision éclair en cartes dates / noms et fonctions /
  chiffres / pièges, révélation au toucher, mélange, faits marqués.
- **QCM** : test de la semaine, test de la période choisie pour une
  édition mensuelle (ex. test de novembre 2026), test cumulatif
  semaine + périodes précédentes (20 questions, dues et ratées
  d'abord), retravailler les ratées, rappel
  espacé (ratée le lendemain, réussie après 1, 3, 7, 14 jours).
  Bilan graphique à la fin, comme Nebila. Série et record personnels
  (maquette locale 22/12/2026, en attente de validation) : une ligne
  sobre « Série 7 · Record 12 » pendant la session, record visible à
  l'entrée QCM, réaction courte et coach au bilan quand l'ancien
  record est dépassé, série la plus longue de la session au bilan.
  La série suit toutes les sessions, une juste exige l'ensemble
  exact, une fausse la casse sans punition ni « Série 0 » affiché,
  une question consultée via la correction complète ne la touche pas.
  Aucun badge, point ni confetti.
  Chaque question affiche en plus, en ligne discrète sans lettre,
  « Aucune de ces réponses n'est correcte » (voir règle QCM ci-dessous).

## Thèmes : taxonomie stable et complète (21/12/2026)

Burkina Faso / Région-AES / International sont les **domaines
géographiques**. À l'intérieur, les faits portent un thème de cette
taxonomie, dans cet ordre fixe ; seuls les thèmes présents dans la
période s'affichent, pour ne pas charger l'œil :

Politique et institutions · Sécurité et défense · Diplomatie ·
Économie et finances · Agriculture et élevage · Santé · Éducation ·
Culture et société · Sport · Médias, droit et justice ·
Environnement · Science et technologie · Social, emploi et jeunesse.

La sélection hebdomadaire et mensuelle cherche activement dans **tous**
ces thèmes, pas seulement institutions/économie/santé : politique,
culture, société, sport, éducation, environnement et social comptent
quand le fait peut tomber au concours. Le champ `categorie` d'un fait
porte le thème exact. Les anciennes catégories libres de l'édition du
14 au 20/12/2026 sont mappées vers cette taxonomie dans
`src/domain/logic.ts` (`themeFait`), sans changer les faits ; une
catégorie inconnue retombe proprement sur son nom nettoyé.

## Données : une édition JSON par semaine, une par mois passé

Édition hebdomadaire : `type: "semaine"`. Édition mensuelle d'une
période précédente : `type: "mois"`, titre « Novembre 2026 »,
faits selon la matière trouvée (ordre de grandeur 12 à 15, jamais un
nombre figé), essentiel de 6 faits maximum, QCM en nombre variable
(voir règle ci-dessous), même ton Nebila,
même répartition Burkina 50 % / région 30 % / international 20 %,
sélection dans tous les thèmes ci-dessus. Elle apparaît sous
« Périodes précédentes » dans Actualités, avec son test de période,
sa révision éclair, et elle entre dans le test cumulatif. La
progression locale n'est jamais réinitialisée.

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
    "categorie": "Agriculture et élevage",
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
    "bonnesReponses": [0, 2],
    "explication": "A et C sont justes : … B et D sont fausses : …"
  }]
}
```

### Faits et QCM : nombres variables, réponses multiples (21/12/2026)

Règle d'Albert, valable pour chaque semaine et chaque mois :

- **Aucun nombre figé.** Le nombre de faits varie selon la matière
  réellement trouvée et vérifiée ; on ne remplit pas pour atteindre
  un quota, on ne coupe pas un fait majeur pour rentrer dans un quota.
- **Les QCM ne sont pas obligés d'égaler le nombre de faits.** Un fait
  majeur crée plusieurs QCM de types différents : date, nom/fonction,
  chiffre, lieu, pourquoi, piège/confusion. Le total QCM d'une édition
  est donc en général supérieur au nombre de faits, et différent d'une
  édition à l'autre.
- **« Aucune de ces réponses n'est correcte » toujours présente.**
  Chaque QCM porte exactement 4 propositions A-D dans les données ;
  l'interface ajoute cette proposition en ligne discrète sans lettre,
  comme Nebila Prépa. Elle est exclusive : la choisir déselectionne
  A-D, cocher une proposition la déselectionne.
- **Le nombre de propositions justes varie** (correction d'Albert :
  « parfois deux réponses justes, parfois trois, parfois toutes sont
  justes »). `bonnesReponses` liste les indices justes triés :
  `[]` = aucune correcte, `[1]` = une juste, `[0, 2]` = deux justes,
  `[0, 1, 3]` = trois justes, `[0, 1, 2, 3]` = toutes justes.
  Proportions cibles par édition, sans rigidité mécanique : majorité
  à 1 juste, environ 20 à 25 % à 2 justes, environ 8 à 12 % à
  3 justes, au moins une « toutes justes » quand la matière le
  permet, environ 15 à 20 % « aucune correcte ». Consigne affichée :
  « Choisis toutes les réponses justes », sans révéler combien il y
  en a. Notation sur l'ensemble exact seulement.
- Audit proposition par proposition : chaque proposition est
  clairement vraie ou clairement fausse depuis la fiche/source, sans
  discussion ; on ne force jamais une question ambiguë pour un quota,
  on réécrit les propositions. L'explication nomme les lettres
  justes et réfute les fausses. Combinaisons équilibrées, pas de
  schéma devinable, aucun QCM inventé hors des fiches et sources.
- **Verdict court, explication unique** (correction d'Albert le
  21/12/2026) : après validation, le bandeau dit seulement
  « Bonne réponse. », « Pas tout à fait. » (réponse incomplète) ou
  « Ce n'est pas la bonne réponse. ». Il ne recopie jamais les
  propositions justes : elles sont déjà coloriées et le bloc
  « Explication » juste en dessous donne le détail une seule fois.
  Le libellé complet des réponses justes reste réservé au bilan.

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
probabilité entre 1 et 5, QCM avec exactement 4 propositions A-D
distinctes, `bonnesReponses` indices 0 à 3 triés sans doublon,
répartition réelle des cas 0/1/2/3/4 justes dans les proportions
ci-dessus, questions
sans doublon, explication présente, cartes complètes, aucun id en
double. Une édition invalide bloque la publication.

## Mise à jour hebdomadaire du dimanche 00h00

Le cron Veille Actualité Concours produit le PDF chaque dimanche à
00h00 (nuit du samedi au dimanche) et l'envoie sur WhatsApp. Dans le
même passage, il met à jour l'application : ce n'est pas seulement
écrire la même édition, c'est aussi mettre à jour les QCM et les tests
(nouveaux QCM vérifiés en nombre variable selon la matière, plusieurs
par fait majeur, réponses multiples 0/1/2/3/4 justes dans les
proportions ci-dessus = test de la semaine, test cumulatif
grandissant sans doublon, révision éclair régénérée, progression,
ratées et rappels préservés, totaux signalés).

1. Écrire la nouvelle édition dans
   `public/data/editions/AAAA-MM-JJ_JJ.json` au format ci-dessus, à
   partir des mêmes faits et QCM vérifiés que le PDF, fiches rédigées
   directement dans le ton Nebila ci-dessus. Si un espace « Faits
   majeurs » de cette semaine existe déjà (type "majeurs"), le
   transformer en édition complète (type "semaine") en gardant
   identifiants, fiches, QCM et cartes déjà présents, sans doublon :
   jamais une seconde édition pour la même semaine.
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

## Faits majeurs et notification dans l'app

Règle d'Albert du 21/12/2026 au soir, précisée le même soir : un fait
majeur est ajouté à l'application dès qu'il tombe, sans attendre le
dimanche, avec notification WhatsApp et notification dans l'app. Mais
il ne remplace ni n'écrase jamais la semaine complète affichée. Il
existe dès maintenant dans un endroit séparé, « Faits majeurs ·
semaine du … au … », de la semaine en cours : la notification dans
l'app y conduit, la fiche et ses QCM y sont accessibles, et la semaine
précédente complète reste la période affichée par défaut tant que
dimanche n'est pas arrivé.

Dans les données, cet espace est un fichier d'édition de
`"type": "majeurs"` (même format, mêmes identifiants de faits et de
QCM que ceux qu'aura l'édition complète), et chaque fait majeur porte
`"majeur": true`. Il ne compte pas comme une édition dans les totaux,
mais ses faits et QCM comptent. À l'ouverture ou à l'actualisation,
l'app affiche un bandeau « Nouveau fait majeur » avec titre et date,
un badge sur Actualités ; le bandeau conduit à l'espace Faits majeurs,
l'ouverture de la fiche marque la notification comme vue, conservée
localement, hors ligne compris. L'entrée « Faits majeurs · semaine
en cours » reste visible dans Actualités même après lecture.

Dimanche 00h00, le fait prend sa place dans l'édition complète de sa
semaine sans doublon : on transforme le fichier `"type": "majeurs"`
en `"type": "semaine"` avec le titre « Semaine du … au … », on garde
les identifiants, fiches, QCM et cartes déjà présents, on ajoute les
autres faits de la semaine et l'essentiel complet. On ne crée jamais
une seconde édition pour la même semaine.

Notifications du téléphone : le bouton « Activer les notifications »
vit dans l'écran du coach, juste après le champ prénom, avec l'état
clair (activées, refusées, non disponibles), sans jamais forcer. Si
l'autorisation est accordée, une notification locale part aussi quand
l'app ouverte détecte la nouveauté, une seule fois par fait, et son
clic conduit à l'espace Faits majeurs. Limite honnête : sans serveur
d'envoi push, aucune notification ne peut arriver app fermée ; le
bandeau dans l'app, lui, attend toujours à l'ouverture.

Formulation à appliquer dans le contrôle quotidien des alertes
majeures : « Si événement majeur confirmé et nouveau : ajoute-le
immédiatement à l'espace "Faits majeurs" de la semaine en cours
(fichier type "majeurs", fait portant "majeur": true, fiche et QCM),
sans créer ni écraser l'édition complète affichée ; déploie et
vérifie en production ; envoie la notification WhatsApp avec les
nouveaux totaux. Dimanche, l'édition complète transforme cet espace
en semaine complète en gardant identifiants, fiches et QCM, sans
doublon. »

## Navigation et correction complète (21/12/2026 soir)

Mêmes corrections que Nebila Prépa, adaptées : chaque écran est une
route complète (onglet, période, domaine, fiche, session, défilement)
dans l'historique du téléphone. Le bouton retour recule d'un niveau
à la fois (fiche, domaine, domaines, accueil) et ne sort que depuis
l'accueil. Chaque onglet garde sa place au retour. Une mise à jour
mémorise la place exacte avant le rechargement et rouvre au même
endroit ; une réouverture ordinaire repart de l'accueil.

Actualité n'a pas de mode libre/guidé/strict : dans un test QCM, le
bouton discret « Voir la correction complète », avec confirmation,
ouvre directement la correction globale de toutes les questions.
Les questions sans réponse sont « consultées » : ni justes ni
fausses, aucune statistique, ratée ou échéance de révision touchée,
le plan du jour du coach n'est pas coché par une consultation.

## Commandes

```sh
npm run data       # valider les éditions + régénérer l'index
npm run validate:data # valider les données seules (totaux, thèmes, QCM), sans rien régénérer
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
- Maquette desktop en local (22/12/2026, en attente de validation,
  rien déployé) : à partir de 1024 px, navigation à gauche, accueil
  deux colonnes, domaines en trois, thèmes/périodes/QCM en deux,
  fiche et QCM centrés, Réviser au clavier (Espace, flèches). Le
  mobile est prouvé inchangé au pixel sur 7 écrans 390×844.
