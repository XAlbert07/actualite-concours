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
  /** 0 à 3 : proposition A à D. 4 (AUCUNE_INDEX) : aucune des
      propositions A-D n'est correcte. */
  bonneReponse: number;
  explication: string;
}

export const AUCUNE_INDEX = 4;
export const AUCUNE_LABEL = "Aucune de ces réponses n'est correcte";

/** Libellé complet de la bonne réponse, bilan et verdict compris. */
export function libelleBonneReponse(q: Qcm): string {
  if (q.bonneReponse === AUCUNE_INDEX) return AUCUNE_LABEL;
  return `${'ABCD'[q.bonneReponse]} : ${q.propositions[q.bonneReponse]}`;
}

export interface CarteRevision { recto: string; verso: string }
export interface BlocRevision { type: string; cartes: CarteRevision[] }

export type TypeEdition = 'semaine' | 'mois';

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
  totaux: { editions: number; faits: number; qcm: number };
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

export type ModeTest = 'semaine' | 'periode' | 'cumulatif' | 'ratees' | 'rappel';

export interface SessionQcm {
  mode: ModeTest;
  editionId: string | null;
  titre: string;
  ids: string[];
  index: number;
  reponses: Record<string, number>;
  validees: string[];
  demarreeLe: string;
  terminee: boolean;
}

export interface Etat {
  lus: string[];
  favoris: string[];
  aRevoir: string[];
  qcm: Record<string, QcmStat>;
  session: SessionQcm | null;
  testsTermines: number;
  derniereEditionVue: string | null;
}

export const ETAT_VIDE: Etat = {
  lus: [], favoris: [], aRevoir: [], qcm: {}, session: null,
  testsTermines: 0, derniereEditionVue: null,
};
