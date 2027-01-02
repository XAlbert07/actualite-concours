import type { Edition, Etat, Fait } from './types';
import { risqueOubli } from './fsrs';
import { ZONE_LABEL } from './types';
import {
  cartesDues, editionsPeriodes, questionsDues, questionsRatees,
  themeFait, type IndexCartes,
} from './logic';

/* ---------- Statistiques Actualité ----------
   Trois questions seulement : quoi je sais, quoi j'oublie, quoi
   retravailler maintenant. Pas de note globale, pas de prédiction :
   l'actualité vieillit, une moyenne cacherait ce qui périme.
   - Oubli des cartes : FSRS (bibliothèque ts-fsrs, jamais fait main).
     L'état FSRS est enregistré à chaque résultat de carte à partir
     de cette version ; les cartes anciennes sans état FSRS comptent
     dans les dues/retard (échéance réelle déjà sauvée) mais pas dans
     le risque d'oubli, affiché avec son dénominateur mesuré.
   - Maîtrise par thème : BKT (Bayesian Knowledge Tracing, formules
     publiées) seulement à partir de 10 réponses, en bandes
     fragile / en cours / solide avec le nombre de réponses.
   - Une QCM compte juste seulement si l'ensemble exact est choisi :
     c'est déjà la règle d'enregistrement (selectionJuste), les
     compteurs ok/ko lus ici portent donc cette règle. */

const JOUR = 24 * 3600 * 1000;
export const SEUIL_REPONSES = 10;

/* ----- BKT : maîtrise par thème -----
   Paramètres publiés usuels : pInit 0,10 (déjà su avant),
   pLearn 0,15 (appris à chaque réponse), pGuess 0,10 (juste au
   hasard : faible, l'ensemble exact est exigé), pSlip 0,10
   (raté en sachant). Dès 10 réponses datées dans le groupe, BKT lit
   leur vrai ordre. Avant cela, si 10 réponses au total existent, la
   bande est une estimation rejouée depuis les compteurs ok/ko et
   libellée comme telle ; les anciennes réponses comptent dans les
   totaux, sans date ni ordre inventés. */

const BKT = { pInit: 0.1, pLearn: 0.15, pGuess: 0.1, pSlip: 0.1 };

export function bkt(reponses: boolean[]): number {
  let p = BKT.pInit;
  for (const juste of reponses) {
    const pObs = juste
      ? (p * (1 - BKT.pSlip)) / (p * (1 - BKT.pSlip) + (1 - p) * BKT.pGuess)
      : (p * BKT.pSlip) / (p * BKT.pSlip + (1 - p) * (1 - BKT.pGuess));
    p = pObs + (1 - pObs) * BKT.pLearn;
  }
  return p;
}

export type Bande = 'fragile' | 'en cours' | 'solide';

export function bandeBkt(p: number): Bande {
  return p < 0.5 ? 'fragile' : p < 0.85 ? 'en cours' : 'solide';
}

/* ----- Agrégats affichés ----- */

export interface GroupeStat {
  cle: string;
  /** Questions du groupe dans la banque. */
  totalQuestions: number;
  /** Questions distinctes répondues au moins une fois. */
  repondues: number;
  /** Réponses validées, répétitions comprises. */
  reponses: number;
  /** Réponses justes, ensemble exact seulement. */
  justes: number;
  /** Bande BKT si assez de réponses, sinon null : « pas assez ». */
  bande: Bande | null;
  /** Probabilité BKT interne, jamais affichée en pourcentage nu. */
  maitrise: number | null;
  /** Réponses QCM datées dans le groupe, vrai ordre connu. */
  reponsesDatees: number;
  /** Bande rejouée depuis les compteurs, faute de 10 réponses datées. */
  estimation: boolean;
}

export interface Statistiques {
  faitsLus: number;
  faitsTotal: number;
  qcmRepondues: number;
  qcmTotal: number;
  reponsesQcm: number;
  justesQcm: number;
  reponsesQcmDatees: number;
  resultatsCartesDates: number;
  rateesActuelles: number;
  qcmDues: number;
  serieActuelle: number;
  serieRecord: number;
  testsTermines: number;
  cartesTotal: number;
  cartesVues: number;
  cartesDues: number;
  cartesEnRetard: number;
  /** Cartes dont l'oubli est mesuré par FSRS, et parmi elles celles
      sous 70 % de rappel estimé. */
  cartesMesureesFsrs: number;
  cartesRisqueOubli: number;
  /** Prochaine échéance carte à venir, ISO, ou null. */
  prochaineEcheance: string | null;
  favoris: number;
  aRevoir: number;
  /** Faits de plus de 3 mois jamais lus. */
  anciensJamaisLus: number;
  ancienJamaisLu: { fait: Fait; edition: Edition } | null;
  parTheme: GroupeStat[];
  parDomaine: GroupeStat[];
  parPeriode: GroupeStat[];
  /** Thème fragile ou le plus faible avec assez de réponses. */
  themeAretravailler: GroupeStat | null;
}

type Compteur = { ok: number; ko: number; dernier: 'ok' | 'ko' | null };

function groupe(
  cle: string, totalQuestions: number, compteurs: Compteur[],
  sequenceDatee: boolean[] = [],
): GroupeStat {
  const reponses = compteurs.reduce((n, c) => n + c.ok + c.ko, 0);
  const justes = compteurs.reduce((n, c) => n + c.ok, 0);
  let maitrise: number | null = null;
  let estimation = false;
  if (sequenceDatee.length >= SEUIL_REPONSES) {
    // Vrai ordre des réponses datées seulement.
    maitrise = bkt(sequenceDatee);
  } else if (reponses >= SEUIL_REPONSES) {
    // Estimation explicite : rejeu des compteurs, dernier résultat
    // de chaque question replacé à la fin de sa propre séquence.
    estimation = true;
    const sequence: boolean[] = [];
    for (const c of compteurs) {
      const ok = c.ok - (c.dernier === 'ok' ? 1 : 0);
      const ko = c.ko - (c.dernier === 'ko' ? 1 : 0);
      for (let i = 0; i < ok; i++) sequence.push(true);
      for (let i = 0; i < ko; i++) sequence.push(false);
      if (c.dernier) sequence.push(c.dernier === 'ok');
    }
    maitrise = bkt(sequence);
  }
  return {
    cle, totalQuestions,
    repondues: compteurs.length,
    reponses, justes,
    bande: maitrise == null ? null : bandeBkt(maitrise),
    maitrise,
    reponsesDatees: sequenceDatee.length,
    estimation,
  };
}

/** Tout est lu dans le catalogue préparé au chargement (indexCartes) :
    aucun appariement QCM/fait ni carte/fait recalculé ici. */
export function calculerStatistiques(
  editions: Edition[], etat: Etat, index: IndexCartes,
  maintenant = new Date(),
): Statistiques {
  const lus = new Set(etat.lus);
  const faitsLus = [...index.faitParId.keys()].filter((id) => lus.has(id)).length;

  // Compteurs QCM par thème (catalogue), domaine (zone du fait lié,
  // sinon zone de la question) et période (édition).
  const evenementsQcm = [...(etat.historique ?? [])]
    .filter((e) => e.type === 'qcm')
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  const sequenceQuestions = (ids: string[]) => {
    const ensemble = new Set(ids);
    return evenementsQcm.filter((e) => ensemble.has(e.refId)).map((e) => e.reussi);
  };
  const parTheme = index.qcmParTheme.map((g) => groupe(
    g.theme, g.questions.length,
    g.questions.flatMap((q) => {
      const s = etat.qcm[q.id];
      return s && s.vues > 0 ? [{ ok: s.ok, ko: s.ko, dernier: s.dernierResultat }] : [];
    }),
    sequenceQuestions(g.questions.map((q) => q.id)),
  ));
  const compteursDomaine = new Map<string, { total: number; ids: string[]; c: Compteur[] }>();
  const compteursPeriode = new Map<string, { total: number; ids: string[]; c: Compteur[] }>();
  for (const e of editions) {
    const periode = compteursPeriode.get(e.titre) ?? { total: 0, ids: [], c: [] };
    compteursPeriode.set(e.titre, periode);
    for (const q of e.qcm) {
      periode.total += 1;
      const faitId = index.faitParQcm.get(`${e.id}|${q.id}`);
      const lie = faitId ? index.faitParId.get(faitId) : undefined;
      const domaine = ZONE_LABEL[lie?.fait.zone ?? q.zone];
      const dom = compteursDomaine.get(domaine) ?? { total: 0, ids: [], c: [] };
      compteursDomaine.set(domaine, dom);
      dom.total += 1;
      dom.ids.push(q.id);
      periode.ids.push(q.id);
      const s = etat.qcm[q.id];
      if (s && s.vues > 0) {
        const c = { ok: s.ok, ko: s.ko, dernier: s.dernierResultat };
        dom.c.push(c);
        periode.c.push(c);
      }
    }
  }
  const parDomaine = [...compteursDomaine.entries()]
    .map(([cle, v]) => groupe(cle, v.total, v.c, sequenceQuestions(v.ids)));
  const periodes = editionsPeriodes(editions);
  const parPeriode = periodes
    .map((e) => {
      const v = compteursPeriode.get(e.titre) ?? { total: 0, ids: [], c: [] };
      return groupe(e.titre, v.total, v.c, sequenceQuestions(v.ids));
    })
    .filter((g) => g.totalQuestions > 0);

  // Cartes : dues et retard sur l'échéance réelle sauvée, risque
  // d'oubli FSRS sur les cartes mesurées seulement.
  const dues = cartesDues(editions, etat, maintenant, index);
  let cartesVues = 0;
  let cartesEnRetard = 0;
  let cartesMesureesFsrs = 0;
  let cartesRisqueOubli = 0;
  let prochaineEcheance: string | null = null;
  for (const carte of index.cartes) {
    const s = etat.cartes[carte.id];
    if (!s || s.vues === 0) continue;
    cartesVues += 1;
    if (s.prochaineRevision) {
      const t = new Date(s.prochaineRevision).getTime();
      if (t < maintenant.getTime() - JOUR) cartesEnRetard += 1;
      if (t > maintenant.getTime()
        && (!prochaineEcheance || s.prochaineRevision < prochaineEcheance)) {
        prochaineEcheance = s.prochaineRevision;
      }
    }
    const rappel = risqueOubli(s, maintenant);
    if (rappel != null) {
      cartesMesureesFsrs += 1;
      if (rappel < 0.7) cartesRisqueOubli += 1;
    }
  }

  // Ancienneté : faits de plus de 3 mois jamais lus, le plus ancien
  // d'abord pour l'action « relire ».
  const seuilAncien = maintenant.getTime() - 90 * JOUR;
  let anciensJamaisLus = 0;
  let ancienJamaisLu: Statistiques['ancienJamaisLu'] = null;
  for (const { fait, edition } of index.faitParId.values()) {
    if (lus.has(fait.id)) continue;
    if (new Date(`${fait.date}T12:00:00`).getTime() >= seuilAncien) continue;
    anciensJamaisLus += 1;
    if (!ancienJamaisLu || fait.date < ancienJamaisLu.fait.date) {
      ancienJamaisLu = { fait, edition };
    }
  }

  const statsQcm = index.toutesQcm
    .map((q) => etat.qcm[q.id])
    .filter((s) => s && s.vues > 0);
  const themesMesures = parTheme.filter((g) => g.maitrise != null && g.bande !== 'solide');
  const themeAretravailler = themesMesures.length
    ? [...themesMesures].sort((a, b) => (a.maitrise ?? 1) - (b.maitrise ?? 1))[0]
    : null;

  return {
    faitsLus,
    faitsTotal: index.faitParId.size,
    qcmRepondues: statsQcm.length,
    qcmTotal: index.toutesQcm.length,
    reponsesQcm: statsQcm.reduce((n, s) => n + s.ok + s.ko, 0),
    justesQcm: statsQcm.reduce((n, s) => n + s.ok, 0),
    reponsesQcmDatees: evenementsQcm.length,
    resultatsCartesDates: (etat.historique ?? []).filter((e) => e.type === 'carte').length,
    rateesActuelles: questionsRatees(editions, etat, index).length,
    qcmDues: questionsDues(editions, etat, maintenant, index).length,
    serieActuelle: etat.serieQcm?.actuelle ?? 0,
    serieRecord: etat.serieQcm?.record ?? 0,
    testsTermines: etat.testsTermines,
    cartesTotal: index.cartes.length,
    cartesVues,
    cartesDues: dues.length,
    cartesEnRetard,
    cartesMesureesFsrs,
    cartesRisqueOubli,
    prochaineEcheance,
    favoris: etat.favoris.filter((id) => index.faitParId.has(id)).length,
    aRevoir: etat.aRevoir.filter((id) => index.faitParId.has(id)).length,
    anciensJamaisLus,
    ancienJamaisLu,
    parTheme, parDomaine, parPeriode,
    themeAretravailler,
  };
}

/** Thème d'un fait, pour les libellés coach cohérents avec les barres. */
export function themeDuFait(fait: Fait): string {
  return themeFait(fait.categorie);
}
