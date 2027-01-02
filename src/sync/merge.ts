/**
 * Fusion de la copie de secours Actualité, élément par élément.
 * Trois voies (base = dernière copie connue, local, distant) :
 * compteurs en écarts, ensembles en trois voies, série de jours
 * recalculée depuis les jours d'activité réunis (Ouagadougou),
 * record monotone par époque, fait corrigé reste lu (identifiant
 * stable). Vide n'écrase jamais pleine hors réinitialisation.
 */
import type { CarteStat, Etat, QcmStat } from '../domain/types';
import { ETAT_VIDE } from '../domain/types';
import { migrerEtat } from '../domain/logic';

export interface SyncMeta {
  serieEpoch: number;
  serieUpdatedAt: number;
  recordEpoch: number;
}

export interface SyncDoc {
  version: 1;
  app: 'actualite';
  updatedAt: number;
  resetAt: number;
  state: Etat;
  meta: SyncMeta;
}

export function jourOuaga(d = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Ouagadougou', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(d);
}

function joursDerives(etat: Etat): string[] {
  const jours = new Set<string>(etat.joursActivite ?? []);
  const ajoute = (iso: string | null | undefined) => {
    if (!iso) return;
    const d = new Date(iso);
    if (!Number.isNaN(d.getTime())) jours.add(jourOuaga(d));
  };
  Object.values(etat.qcm).forEach((s) => ajoute(s.derniereVue));
  Object.values(etat.cartes).forEach((s) => ajoute(s.derniereVue));
  if (etat.planJour?.date) jours.add(etat.planJour.date);
  return [...jours].sort();
}

/** Série de jours d'activité d'affilée, recalculée depuis les
    jours réunis. Aujourd'hui ou hier comme dernier jour : la série
    tient encore. */
export function serieJours(jours: string[], aujourdHui = jourOuaga()): number {
  const set = new Set(jours);
  const curseur = new Date(`${aujourdHui}T12:00:00Z`);
  if (!set.has(aujourdHui)) curseur.setUTCDate(curseur.getUTCDate() - 1);
  let n = 0;
  for (;;) {
    const j = curseur.toISOString().slice(0, 10);
    if (!set.has(j)) break;
    n += 1;
    curseur.setUTCDate(curseur.getUTCDate() - 1);
  }
  return n;
}

export function emptyDoc(now = Date.now()): SyncDoc {
  return {
    version: 1, app: 'actualite', updatedAt: now, resetAt: 0,
    state: structuredClone(ETAT_VIDE),
    meta: { serieEpoch: 0, serieUpdatedAt: 0, recordEpoch: 0 },
  };
}

export function docFromState(etat: Etat, base: SyncDoc | null, now = Date.now()): SyncDoc {
  const state = migrerEtat(structuredClone(etat));
  state.joursActivite = joursDerives(state);
  const meta: SyncMeta = base
    ? { ...base.meta }
    : { serieEpoch: 0, serieUpdatedAt: 0, recordEpoch: 0 };
  if (!base || state.serieQcm.actuelle !== base.state.serieQcm.actuelle
    || state.serieQcm.record !== base.state.serieQcm.record) {
    meta.serieUpdatedAt = now;
  }
  return { version: 1, app: 'actualite', updatedAt: now, resetAt: base?.resetAt ?? 0, state, meta };
}

export function docIsEmpty(doc: SyncDoc | null): boolean {
  if (!doc) return true;
  const s = doc.state;
  return s.lus.length === 0 && Object.keys(s.qcm).length === 0
    && Object.keys(s.cartes).length === 0 && s.testsTermines === 0
    && s.serieQcm.record === 0 && s.favoris.length === 0
    && (s.historique?.length ?? 0) === 0;
}

export function docCounts(doc: SyncDoc): {
  serieJours: number; record: number; faitsLus: number; qcmVues: number;
} {
  return {
    serieJours: serieJours(doc.state.joursActivite ?? []),
    record: doc.state.serieQcm.record,
    faitsLus: doc.state.lus.length,
    qcmVues: Object.values(doc.state.qcm).reduce((n, s) => n + s.vues, 0),
  };
}

const eq = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Trois voies générique : un seul côté a bougé, il gagne ;
    les deux ont bougé différemment, le document le plus récent. */
function troisVoies<T>(base: T, local: T, distant: T, localRecent: boolean): T {
  if (eq(local, distant)) return structuredClone(local);
  if (eq(local, base)) return structuredClone(distant);
  if (eq(distant, base)) return structuredClone(local);
  return structuredClone(localRecent ? local : distant);
}

function fusionEnsemble(base: string[], local: string[], distant: string[]): string[] {
  const b = new Set(base); const l = new Set(local); const d = new Set(distant);
  const out = new Set<string>();
  for (const x of l) if (d.has(x) || !b.has(x)) out.add(x);
  for (const x of d) if (!b.has(x)) out.add(x);
  return [...out];
}

function fusionCompteur(base: number, local: number, distant: number): number {
  return Math.max(0, base + (local - base) + (distant - base));
}

function fusionStat<T extends QcmStat | CarteStat>(
  base: T | undefined, local: T | undefined, distant: T | undefined,
  champs: [string, string, string],
): T | undefined {
  if (!local) return distant ? structuredClone(distant) : undefined;
  if (!distant) return structuredClone(local);
  const b = (base ?? {}) as Record<string, unknown>;
  const l = local as unknown as Record<string, unknown>;
  const d = distant as unknown as Record<string, unknown>;
  const recentLocal = String(l.derniereVue ?? '') >= String(d.derniereVue ?? '');
  const gagnant = recentLocal ? l : d;
  const out: Record<string, unknown> = { ...gagnant };
  for (const c of ['vues', ...champs]) {
    out[c] = fusionCompteur(
      Number(b[c] ?? 0), Number(l[c] ?? 0), Number(d[c] ?? 0));
  }
  out.serie = gagnant.serie;
  out.dernierResultat = gagnant.dernierResultat;
  out.derniereVue = gagnant.derniereVue;
  out.prochaineRevision = gagnant.prochaineRevision;
  return out as T;
}

function fusionRecord<T extends QcmStat | CarteStat>(
  base: Record<string, T>, local: Record<string, T>, distant: Record<string, T>,
  champs: [string, string, string],
): Record<string, T> {
  const out: Record<string, T> = {};
  for (const id of new Set([...Object.keys(local), ...Object.keys(distant)])) {
    const s = fusionStat(base[id], local[id], distant[id], champs);
    if (s) out[id] = s;
  }
  return out;
}

export function mergeDocs(base: SyncDoc, local: SyncDoc, distant: SyncDoc): SyncDoc {
  // Réinitialisation explicite plus récente : elle gagne, seule
  // exception à « vide n'écrase jamais pleine ».
  if (local.resetAt > distant.updatedAt && docIsEmpty(local)) return structuredClone(local);
  if (distant.resetAt > local.updatedAt && docIsEmpty(distant)) return structuredClone(distant);

  const b = base.state; const l = local.state; const d = distant.state;
  const localRecent = local.updatedAt >= distant.updatedAt;
  const state = migrerEtat(structuredClone(l));

  state.lus = [...new Set([...l.lus, ...d.lus])]; // fait corrigé reste lu
  state.favoris = fusionEnsemble(b.favoris, l.favoris, d.favoris);
  state.aRevoir = fusionEnsemble(b.aRevoir, l.aRevoir, d.aRevoir);
  state.notificationsVues = [...new Set([...l.notificationsVues, ...d.notificationsVues])];
  state.notificationsTelephone = [...new Set(
    [...l.notificationsTelephone, ...d.notificationsTelephone])];
  state.joursActivite = [...new Set(
    [...(l.joursActivite ?? []), ...(d.joursActivite ?? [])])].sort();
  state.qcm = fusionRecord(b.qcm, l.qcm, d.qcm, ['ok', 'ko', 'serie']);
  state.cartes = fusionRecord(b.cartes, l.cartes, d.cartes, ['su', 'pasEncore', 'serie']);
  state.testsTermines = fusionCompteur(b.testsTermines, l.testsTermines, d.testsTermines);
  state.session = troisVoies(b.session, l.session, d.session, localRecent);
  state.sessionCartes = troisVoies(b.sessionCartes, l.sessionCartes, d.sessionCartes, localRecent);
  state.planJour = troisVoies(b.planJour, l.planJour, d.planJour, localRecent);
  state.rendezVousDimanche = troisVoies(
    b.rendezVousDimanche, l.rendezVousDimanche, d.rendezVousDimanche, localRecent);
  const historique = new Map<string, Etat['historique'][number]>();
  for (const e of [...(l.historique ?? []), ...(d.historique ?? [])]) historique.set(e.id, e);
  state.historique = [...historique.values()]
    .sort((x, y) => x.date.localeCompare(y.date) || x.id.localeCompare(y.id));
  state.derniereEditionVue = troisVoies(
    b.derniereEditionVue, l.derniereEditionVue, d.derniereEditionVue, localRecent);
  state.coachId = troisVoies(b.coachId, l.coachId, d.coachId, localRecent);
  state.nomUtilisateur = troisVoies(b.nomUtilisateur, l.nomUtilisateur, d.nomUtilisateur, localRecent);

  // Série de bonnes réponses : la plus récente gagne ; record
  // monotone dans une époque, époque plus haute gagne même plus bas.
  const meta: SyncMeta = {
    serieEpoch: Math.max(local.meta.serieEpoch, distant.meta.serieEpoch),
    serieUpdatedAt: Math.max(local.meta.serieUpdatedAt, distant.meta.serieUpdatedAt),
    recordEpoch: Math.max(local.meta.recordEpoch, distant.meta.recordEpoch),
  };
  const serieGagnante = local.meta.serieEpoch !== distant.meta.serieEpoch
    ? (local.meta.serieEpoch > distant.meta.serieEpoch ? l : d)
    : (local.meta.serieUpdatedAt >= distant.meta.serieUpdatedAt ? l : d);
  const record = local.meta.recordEpoch !== distant.meta.recordEpoch
    ? (local.meta.recordEpoch > distant.meta.recordEpoch
      ? l.serieQcm.record : d.serieQcm.record)
    : Math.max(l.serieQcm.record, d.serieQcm.record);
  state.serieQcm = {
    actuelle: serieGagnante.serieQcm.actuelle,
    record: Math.max(record, serieGagnante.serieQcm.actuelle),
  };

  // Champs inconnus futurs : trois voies générique, rien de perdu.
  const connus = new Set(Object.keys(state));
  for (const src of [l, d] as unknown as Record<string, unknown>[]) {
    for (const k of Object.keys(src)) {
      if (!connus.has(k)) {
        (state as unknown as Record<string, unknown>)[k] = troisVoies(
          (b as unknown as Record<string, unknown>)[k],
          (l as unknown as Record<string, unknown>)[k],
          (d as unknown as Record<string, unknown>)[k], localRecent);
      }
    }
  }

  return {
    version: 1, app: 'actualite',
    updatedAt: Math.max(local.updatedAt, distant.updatedAt),
    resetAt: Math.max(local.resetAt, distant.resetAt),
    state, meta,
  };
}
