import { createEmptyCard, fsrs, Rating, type Card } from 'ts-fsrs';
import type { CarteStat } from './types';

/* Oubli des cartes : FSRS, bibliothèque ts-fsrs, jamais fait main.
   L'état est enregistré à chaque résultat de carte ; les cartes
   anciennes sans état comptent dans les dues/retard (échéance réelle
   déjà sauvée) mais pas dans le risque d'oubli mesuré. */

export interface EtatFsrs {
  due: string;
  stability: number;
  difficulty: number;
  scheduledDays: number;
  reps: number;
  lapses: number;
  learningSteps: number;
  state: number;
  lastReview: string | null;
}

const planificateur = fsrs({ enable_fuzz: false });

function versCarte(e: EtatFsrs): Card {
  return {
    due: new Date(e.due),
    stability: e.stability,
    difficulty: e.difficulty,
    scheduled_days: e.scheduledDays,
    reps: e.reps,
    lapses: e.lapses,
    learning_steps: e.learningSteps,
    state: e.state as Card['state'],
    last_review: e.lastReview ? new Date(e.lastReview) : undefined,
  };
}

function depuisCarte(c: Card): EtatFsrs {
  return {
    due: c.due.toISOString(),
    stability: c.stability,
    difficulty: c.difficulty,
    scheduledDays: c.scheduled_days,
    reps: c.reps,
    lapses: c.lapses,
    learningSteps: c.learning_steps,
    state: c.state,
    lastReview: c.last_review ? c.last_review.toISOString() : null,
  };
}

/** Avance l'état FSRS d'une carte : « Je sais » = Good, « Pas encore »
    = Again. Sans état antérieur, la carte démarre à ce résultat. */
export function avancerFsrs(
  precedent: EtatFsrs | undefined, su: boolean, maintenant = new Date(),
): EtatFsrs {
  const carte = precedent ? versCarte(precedent) : createEmptyCard(maintenant);
  const { card } = planificateur.next(
    carte, maintenant, su ? Rating.Good : Rating.Again);
  return depuisCarte(card);
}

/** Probabilité estimée de se rappeler la carte maintenant (0 à 1),
    courbe d'oubli FSRS. Null si la carte n'a pas d'état FSRS. */
export function risqueOubli(
  stat: CarteStat | undefined, maintenant = new Date(),
): number | null {
  if (!stat?.fsrs || stat.fsrs.reps === 0) return null;
  return planificateur.retrievability(versCarte(stat.fsrs), maintenant);
}

