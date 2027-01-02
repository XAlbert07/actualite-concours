import { describe, expect, it } from 'vitest';
import type { Etat } from '../domain/types';
import { ETAT_VIDE } from '../domain/types';
import {
  docFromState, docIsEmpty, emptyDoc, mergeDocs, serieJours, type SyncDoc,
} from './merge';

function etat(patch: Partial<Etat>): Etat {
  return { ...structuredClone(ETAT_VIDE), ...patch };
}
function doc(patch: Partial<Etat>, updatedAt: number, base: SyncDoc | null = null): SyncDoc {
  return docFromState(etat(patch), base, updatedAt);
}
const stat = (vues: number, ok: number, ko: number, vue: string) => ({
  vues, ok, ko, serie: ok, dernierResultat: ko > ok ? 'ko' as const : 'ok' as const,
  derniereVue: vue, prochaineRevision: null,
});

describe('fusion copie de secours Actualité', () => {
  it('conflit deux appareils hors ligne, deux ordres, même résultat', () => {
    const base = doc({
      lus: ['f1'], joursActivite: ['2026-12-20', '2026-12-21'],
      qcm: { q1: stat(2, 2, 0, '2026-12-21T10:00:00Z') },
      serieQcm: { actuelle: 2, record: 5 },
    }, 1000);
    const local = doc({
      lus: ['f1', 'f2'], joursActivite: ['2026-12-20', '2026-12-21', '2026-12-22'],
      qcm: { q1: stat(3, 3, 0, '2026-12-22T10:00:00Z') },
      serieQcm: { actuelle: 3, record: 5 }, testsTermines: 1,
    }, 2000, base);
    const distant = doc({
      lus: ['f1', 'f3'], joursActivite: ['2026-12-20', '2026-12-21', '2026-12-23'],
      qcm: {
        q1: stat(3, 2, 1, '2026-12-23T10:00:00Z'),
        q2: stat(1, 1, 0, '2026-12-23T11:00:00Z'),
      },
      serieQcm: { actuelle: 1, record: 7 }, testsTermines: 2,
    }, 3000, base);
    const a = mergeDocs(base, local, distant);
    const b = mergeDocs(base, distant, local);
    expect(a.state.lus.sort()).toEqual(['f1', 'f2', 'f3']);
    expect(a.state.qcm.q1.vues).toBe(4); // 2 + 1 + 1, aucun doublon
    expect(a.state.qcm.q1.ok).toBe(3);
    expect(a.state.qcm.q1.ko).toBe(1);
    expect(a.state.qcm.q2.vues).toBe(1);
    expect(a.state.testsTermines).toBe(3);
    expect(a.state.serieQcm.record).toBe(7); // jamais en arrière
    expect(a.state.joursActivite).toEqual(
      ['2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23']);
    expect(b.state.lus.sort()).toEqual(a.state.lus.sort());
    expect(b.state.qcm.q1.vues).toBe(a.state.qcm.q1.vues);
    expect(b.state.serieQcm.record).toBe(7);
  });

  it('série de jours recalculée depuis les jours réunis', () => {
    expect(serieJours(['2026-12-22', '2026-12-23', '2026-12-24'], '2026-12-24')).toBe(3);
    expect(serieJours(['2026-12-22', '2026-12-23'], '2026-12-24')).toBe(2);
    expect(serieJours(['2026-12-20', '2026-12-24'], '2026-12-24')).toBe(1);
    expect(serieJours([], '2026-12-24')).toBe(0);
  });

  it('fait corrigé reste lu, favori retiré ne revient pas', () => {
    const base = doc({ lus: ['f1'], favoris: ['f1', 'f2'] }, 1000);
    const local = doc({ lus: ['f1'], favoris: ['f2'] }, 2000, base);
    const distant = doc({ lus: ['f1', 'f9'], favoris: ['f1', 'f2', 'f3'] }, 3000, base);
    const m = mergeDocs(base, local, distant);
    expect(m.state.lus).toContain('f1');
    expect(m.state.lus).toContain('f9');
    expect(m.state.favoris.sort()).toEqual(['f2', 'f3']);
  });

  it('vide ne remplace jamais pleine, réinitialisation récente oui', () => {
    const pleine = doc({ lus: ['f1'], serieQcm: { actuelle: 4, record: 9 } }, 2000);
    const vide = emptyDoc(3000);
    expect(docIsEmpty(mergeDocs(emptyDoc(0), vide, pleine))).toBe(false);
    const reset = { ...emptyDoc(4000), resetAt: 4000 };
    expect(docIsEmpty(mergeDocs(emptyDoc(0), reset, pleine))).toBe(true);
  });

  it('historique daté : union des deux appareils, aucun doublon', () => {
    const commun = { id: 'a', type: 'qcm' as const, refId: 'q1', reussi: true, date: '2027-01-02T10:00:00.000Z' };
    const base = doc({ historique: [commun] }, 1000);
    const local = doc({ historique: [commun,
      { id: 'b', type: 'carte' as const, refId: 'c1', reussi: false, date: '2027-01-02T11:00:00.000Z' }] }, 2000, base);
    const distant = doc({ historique: [commun,
      { id: 'c', type: 'qcm' as const, refId: 'q2', reussi: false, date: '2027-01-02T12:00:00.000Z' }] }, 3000, base);
    const m = mergeDocs(base, local, distant);
    expect(m.state.historique.map((e) => e.id)).toEqual(['a', 'b', 'c']);
    expect(mergeDocs(base, distant, local).state.historique.map((e) => e.id))
      .toEqual(['a', 'b', 'c']);
  });

  it('record monotone par époque', () => {
    const base = doc({ serieQcm: { actuelle: 0, record: 10 } }, 1000);
    const local = doc({ serieQcm: { actuelle: 2, record: 10 } }, 2000, base);
    const distant = doc({ serieQcm: { actuelle: 3, record: 4 } }, 3000, base);
    distant.meta.recordEpoch = 1; // époque plus haute : son record fait foi
    const m = mergeDocs(base, local, distant);
    expect(m.state.serieQcm.record).toBe(4);
    expect(m.meta.recordEpoch).toBe(1);
  });
});
