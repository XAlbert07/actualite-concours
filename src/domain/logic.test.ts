import { describe, expect, it } from 'vitest';
import {
  appliquerReponse, bilanSession, construireSession, estDue, filtrerFaits,
  progressionLecture, questionsDues, questionsRatees,
} from './logic';
import { ETAT_VIDE, type Edition } from './types';

function edition(id: string, debut: string, nq: number): Edition {
  return {
    id, titre: `Semaine ${id}`, debut, fin: debut, numero: null,
    essentiel: [{ texte: 'x', probabilite: 5 }],
    faits: [{
      id: `${id}-f1`, zone: 'burkina', categorie: 'Santé', probabilite: 5,
      statut: 'Réalisé', titre: 'Hôpital de Manga', date: debut, lieu: 'Manga',
      quoi: 'Inauguration, 167 lits opérationnels.', pourquoi: 'p',
      aRetenir: '167 lits', piege: '300 prévus',
      source: { nom: 'AIB', url: '', mention: '' },
    }],
    revision: [],
    qcm: Array.from({ length: nq }, (_, i) => ({
      id: `${id}-q${i}`, zone: 'burkina' as const,
      question: `Question ${i} ?`, propositions: ['A', 'B', 'C', 'D'],
      bonneReponse: i % 4, explication: 'Parce que.',
    })),
  };
}

const ed1 = edition('e1', '2026-12-14', 20);
const ed2 = edition('e2', '2026-12-21', 20);

describe('filtrerFaits', () => {
  it('filtre par zone et recherche sans accents, nom et chiffre', () => {
    expect(filtrerFaits(ed1.faits, 'burkina', 'manga 167')).toHaveLength(1);
    expect(filtrerFaits(ed1.faits, 'region', '')).toHaveLength(0);
    expect(filtrerFaits(ed1.faits, 'toutes', 'hopital')).toHaveLength(1);
    expect(filtrerFaits(ed1.faits, 'toutes', 'inexistant')).toHaveLength(0);
  });
});

describe('rappel espacé', () => {
  it('ratée : due le lendemain, série remise à zéro', () => {
    const t = new Date('2026-12-21T10:00:00Z');
    const s = appliquerReponse(undefined, false, t);
    expect(s.serie).toBe(0);
    expect(estDue(s, new Date('2026-12-22T09:00:00Z'))).toBe(false);
    expect(estDue(s, new Date('2026-12-22T11:00:00Z'))).toBe(true);
  });
  it('réussies en série : échéances 1, 3, 7 jours', () => {
    const t = new Date('2026-12-21T10:00:00Z');
    let s = appliquerReponse(undefined, true, t);
    expect(s.prochaineRevision).toBe('2026-12-22T10:00:00.000Z');
    s = appliquerReponse(s, true, t);
    expect(s.prochaineRevision).toBe('2026-12-24T10:00:00.000Z');
    s = appliquerReponse(s, true, t);
    expect(s.prochaineRevision).toBe('2026-12-28T10:00:00.000Z');
  });
});

describe('construireSession', () => {
  it('semaine : ordre de l’édition, sans doublon', () => {
    const s = construireSession('semaine', [ed1], ETAT_VIDE, 'e1');
    expect(s?.ids).toHaveLength(20);
    expect(new Set(s?.ids).size).toBe(20);
    expect(s?.ids[0]).toBe('e1-q0');
  });
  it('cumulatif : plafonné à 20, ratées prioritaires, sans doublon', () => {
    const etat = structuredClone(ETAT_VIDE);
    etat.qcm['e2-q7'] = appliquerReponse(undefined, false);
    const s = construireSession('cumulatif', [ed2, ed1], etat, null, () => 0.5);
    expect(s?.ids).toHaveLength(20);
    expect(new Set(s?.ids).size).toBe(20);
    expect(s?.ids).toContain('e2-q7');
  });
  it('ratées et rappel : null quand rien à retravailler', () => {
    expect(construireSession('ratees', [ed1], ETAT_VIDE, null)).toBeNull();
    expect(construireSession('rappel', [ed1], ETAT_VIDE, null)).toBeNull();
    expect(questionsRatees([ed1], ETAT_VIDE)).toHaveLength(0);
    expect(questionsDues([ed1], ETAT_VIDE)).toHaveLength(0);
  });
});

describe('bilanSession', () => {
  it('compte justes et ratées, mention selon le résultat', () => {
    const s = construireSession('semaine', [ed1], ETAT_VIDE, 'e1')!;
    for (const q of ed1.qcm) s.reponses[q.id] = q.bonneReponse;
    s.reponses[ed1.qcm[0].id] = (ed1.qcm[0].bonneReponse + 1) % 4;
    const b = bilanSession(s, [ed1]);
    expect(b).toMatchObject({ total: 20, ok: 19, ko: 1, pct: 95, tone: 'excellent' });
    expect(b.ratees.map((q) => q.id)).toEqual(['e1-q0']);
  });
});

describe('progressionLecture', () => {
  it('compte les faits lus de l’édition', () => {
    const etat = { ...ETAT_VIDE, lus: ['e1-f1'] };
    expect(progressionLecture(ed1, etat)).toEqual({ lus: 1, total: 1, pct: 100 });
  });
});
