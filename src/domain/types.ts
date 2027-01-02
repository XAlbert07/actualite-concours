export type Zone = 'burkina' | 'region' | 'international';

export const ZONE_LABEL: Record<Zone, string> = {
  burkina: 'Burkina Faso',
  region: 'Région / AES',
  international: 'International',
};

export interface Fait {
  id: string;
  zone: Zone;
  categorie: string;
  probabilite: number | null;
  /** Fait majeur ajouté dès qu'il tombe : notification dans l'app
      jusqu'à l'ouverture de la fiche. Absent = fait ordinaire. */
  majeur?: boolean;
  statut: string;
  titre: string;
  date: string;
  lieu: string;
  quoi: string;
  pourquoi: string;
  aRetenir: string;
  piege: string;
  source: { nom: string; url: string; mention: string };
}

export interface Qcm {
  id: string;
  zone: Zone;
  question: string;
  /** Exactement 4 propositions A-D. La proposition « Aucune de ces
      réponses n'est correcte » est ajoutée par l'interface sur chaque
      question, en ligne discrète sans lettre. */
  propositions: string[];
  /** Indices des propositions justes, triés, parmi 0 à 3 (A à D).
      Le nombre de justes varie : 1 le plus souvent, parfois 2, 3 ou
      4 (toutes justes). Tableau vide : aucune proposition A-D n'est
      correcte, c'est la ligne « Aucune de ces réponses n'est
      correcte » qui est la bonne réponse. */
  bonnesReponses: number[];
  explication: string;
}

export const AUCUNE_INDEX = 4;
export const AUCUNE_LABEL = "Aucune de ces réponses n'est correcte";

/** Lettres des propositions justes, par exemple « A et C ». */
export function lettresJustes(q: Qcm): string {
  const lettres = q.bonnesReponses.map((i) => 'ABCD'[i]);
  if (lettres.length === 0) return AUCUNE_LABEL;
  if (lettres.length === 1) return lettres[0];
  return `${lettres.slice(0, -1).join(', ')} et ${lettres[lettres.length - 1]}`;
}

/** Libellé complet des bonnes réponses, pour le bilan seulement :
    après une question, le verdict reste court et l'explication
    juste en dessous donne le détail, sans le répéter. */
export function libelleBonneReponse(q: Qcm): string {
  if (q.bonnesReponses.length === 0) return AUCUNE_LABEL;
  if (q.bonnesReponses.length === 4) return 'A, B, C et D : toutes les propositions sont justes';
  return q.bonnesReponses
    .map((i) => `${'ABCD'[i]} : ${q.propositions[i]}`)
    .join(' · ');
}

/** Notation sur l'ensemble exact : sélection [4] = « aucune » choisie. */
export function selectionJuste(selection: number[] | undefined, q: Qcm): boolean {
  if (!selection || selection.length === 0) return false;
  if (selection.includes(AUCUNE_INDEX)) return q.bonnesReponses.length === 0;
  const triee = [...selection].sort((a, b) => a - b);
  return triee.length === q.bonnesReponses.length
    && triee.every((v, i) => v === q.bonnesReponses[i]);
}

/** Verdict court affiché après validation. Il dit seulement si la
    réponse est juste, incomplète ou fausse : les propositions sont
    déjà coloriées et l'explication juste en dessous donne le détail.
    Ne jamais y recopier les propositions justes. */
export function verdictQcm(selection: number[] | undefined, q: Qcm): string {
  if (selectionJuste(selection, q)) {
    return q.bonnesReponses.length === 0
      ? 'Bonne réponse : aucune proposition ne convenait.'
      : 'Bonne réponse.';
  }
  const choisies = selection ?? [];
  const incomplet = choisies.length > 0
    && !choisies.includes(AUCUNE_INDEX)
    && choisies.every((i) => q.bonnesReponses.includes(i));
  return incomplet ? 'Pas tout à fait.' : 'Ce n’est pas la bonne réponse.';
}

export interface CarteRevision { recto: string; verso: string }
export interface BlocRevision { type: string; cartes: CarteRevision[] }

export type TypeEdition = 'semaine' | 'mois' | 'majeurs';

export interface Edition {
  id: string;
  type?: TypeEdition;
  titre: string;
  debut: string;
  fin: string;
  numero: number | null;
  prototype?: boolean;
  note?: string;
  essentiel: { texte: string; probabilite: number | null }[];
  faits: Fait[];
  revision: BlocRevision[];
  qcm: Qcm[];
}

export interface EditionIndex {
  id: string;
  type: TypeEdition;
  titre: string;
  debut: string;
  fin: string;
  numero: number | null;
  prototype: boolean;
  faits: number;
  qcm: number;
  fichier: string;
}

export interface DataIndex {
  maj: string;
  editions: EditionIndex[];
  totaux: { editions: number; faitsMajeurs: number; faits: number; qcm: number };
}

export interface QcmStat {
  vues: number;
  ok: number;
  ko: number;
  serie: number;
  dernierResultat: 'ok' | 'ko' | null;
  derniereVue: string | null;
  prochaineRevision: string | null;
}

export type ModeTest = 'semaine' | 'periode' | 'cumulatif' | 'ratees' | 'rappel' | 'thematique';

/** Série de bonnes réponses QCM d'affilée, toutes sessions confondues.
    Une réponse juste compte seulement si l'ensemble exact est choisi ;
    une question consultée sans réponse ne touche ni la série ni le
    record. Aucune punition quand la série se casse : elle repart à
    zéro, le record reste. */
export interface SerieQcm {
  actuelle: number;
  record: number;
}

export interface SessionQcm {
  mode: ModeTest;
  editionId: string | null;
  titre: string;
  ids: string[];
  index: number;
  /** Sélection par question : indices A-D cochés, ou [4] pour
      « Aucune de ces réponses n'est correcte » (exclusive). */
  reponses: Record<string, number[]>;
  validees: string[];
  demarreeLe: string;
  terminee: boolean;
  /** Correction complète consultée sans tout répondre : les questions
      non validées ne comptent ni juste ni fausse, aucune statistique
      ni échéance de révision n'est touchée pour elles. */
  consultation?: boolean;
  /** Thème choisi pour une session par thématique. */
  theme?: string;
  /** Plus longue série atteinte pendant cette session, série reportée
      d'une session précédente comprise. Absent sur les anciennes
      sessions sauvées avant la série : lu comme 0. */
  serieMax?: number;
  /** Record personnel au démarrage de la session : sert à ne fêter
      qu'une fois le dépassement de l'ancien record. */
  recordAvant?: number;
  /** Question où l'ancien record a été dépassé, pour la réaction
      courte et le bilan. Null si pas encore battu dans la session. */
  recordBattuId?: string | null;
}

export interface CarteStat {
  /** État FSRS (ts-fsrs) pour le risque d'oubli, enregistré à chaque
      résultat depuis la page statistiques. Absent sur les anciennes
      progressions : ces cartes ne comptent pas dans le risque mesuré. */
  fsrs?: import('./fsrs').EtatFsrs;
  vues: number;
  su: number;
  pasEncore: number;
  serie: number;
  dernierResultat: 'su' | 'pas-encore' | null;
  derniereVue: string | null;
  prochaineRevision: string | null;
}

export interface SessionCartes {
  titre: string;
  ids: string[];
  index: number;
  resultats: Record<string, boolean>;
  demarreeLe: string;
  terminee: boolean;
}

export interface EvenementHistorique {
  id: string;
  type: 'qcm' | 'carte';
  refId: string;
  /** QCM juste (ensemble exact) ou carte sue. */
  reussi: boolean;
  date: string;
}

export interface PlanJour {
  /** Date locale AAAA-MM-JJ du plan. */
  date: string;
  /** Étapes cochées, par identifiant d'étape stable. */
  faites: string[];
}

export interface RendezVousDimanche {
  editionId: string;
  faites: string[];
  commenceLe: string;
}

export interface Etat {
  lus: string[];
  favoris: string[];
  aRevoir: string[];
  qcm: Record<string, QcmStat>;
  cartes: Record<string, CarteStat>;
  session: SessionQcm | null;
  /** Série et record personnels QCM, persistés sur le téléphone. */
  serieQcm: SerieQcm;
  sessionCartes: SessionCartes | null;
  planJour: PlanJour | null;
  /** Réponses datées depuis cette version. Les anciennes réponses
      restent dans les compteurs, sans date inventée. */
  historique: EvenementHistorique[];
  rendezVousDimanche: RendezVousDimanche | null;
  testsTermines: number;
  derniereEditionVue: string | null;
  /** Personnage coach 3D choisi (catalogue domain/coach.ts). */
  /** Faits majeurs dont la notification a été ouverte dans l'app. */
  notificationsVues: string[];
  /** Faits majeurs déjà signalés par une notification du téléphone,
      pour ne jamais notifier deux fois le même fait. */
  notificationsTelephone: string[];
  coachId: string;
  /** Jours d'activité AAAA-MM-JJ (Ouagadougou), pour la série de jours. */
  joursActivite?: string[];
  /** Nom que le coach utilise pour appeler l'utilisateur. Vide = neutre. */
  nomUtilisateur: string;
}

export const ETAT_VIDE: Etat = {
  lus: [], favoris: [], aRevoir: [], qcm: {}, cartes: {}, session: null,
  serieQcm: { actuelle: 0, record: 0 },
  sessionCartes: null, planJour: null, historique: [], rendezVousDimanche: null, testsTermines: 0, derniereEditionVue: null,
  notificationsVues: [], notificationsTelephone: [],
  coachId: 'robo', nomUtilisateur: '', joursActivite: [],
};
