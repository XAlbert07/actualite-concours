import { describe, expect, it } from 'vitest';
import {
  appliquerReponse, bilanSession, construireSession, estDue, filtrerFaits,
  editionSemaine, faitEssentiel, grouperParTheme, progressionLecture, questionsDues,
  questionsRatees, themeFait,
} from './logic';
import { AUCUNE_INDEX, AUCUNE_LABEL, ETAT_VIDE, lettresJustes, libelleBonneReponse, selectionJuste, type Edition } from './types';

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
      bonnesReponses: [i % 4], explication: 'Parce que.',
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
    for (const q of ed1.qcm) s.reponses[q.id] = [...q.bonnesReponses];
    s.reponses[ed1.qcm[0].id] = [(ed1.qcm[0].bonnesReponses[0] + 1) % 4];
    const b = bilanSession(s, [ed1]);
    expect(b).toMatchObject({ total: 20, ok: 19, ko: 1, pct: 95, tone: 'excellent' });
    expect(b.ratees.map((q) => q.id)).toEqual(['e1-q0']);
  });
});

describe('réponses multiples : 0, 1, 2, 3 ou 4 justes', () => {
  it('notation sur l’ensemble exact seulement', () => {
    const ed = edition('e3', '2026-11-01', 5);
    ed.qcm[0].bonnesReponses = []; // aucune correcte
    ed.qcm[1].bonnesReponses = [1];
    ed.qcm[2].bonnesReponses = [0, 2];
    ed.qcm[3].bonnesReponses = [0, 1, 3];
    ed.qcm[4].bonnesReponses = [0, 1, 2, 3]; // toutes justes
    expect(selectionJuste([AUCUNE_INDEX], ed.qcm[0])).toBe(true);
    expect(selectionJuste([0], ed.qcm[0])).toBe(false);
    expect(selectionJuste([1], ed.qcm[1])).toBe(true);
    expect(selectionJuste([1, 2], ed.qcm[1])).toBe(false);
    expect(selectionJuste([2, 0], ed.qcm[2])).toBe(true);
    expect(selectionJuste([0], ed.qcm[2])).toBe(false);
    expect(selectionJuste([0, 2, 3], ed.qcm[2])).toBe(false);
    expect(selectionJuste([AUCUNE_INDEX], ed.qcm[2])).toBe(false);
    expect(selectionJuste([3, 0, 1], ed.qcm[3])).toBe(true);
    expect(selectionJuste([0, 1, 2, 3], ed.qcm[4])).toBe(true);
    expect(selectionJuste([0, 1, 2], ed.qcm[4])).toBe(false);
    expect(selectionJuste([], ed.qcm[1])).toBe(false);
    expect(selectionJuste(undefined, ed.qcm[1])).toBe(false);
  });
  it('bilan, ratées et libellés gèrent les ensembles', () => {
    const ed = edition('e3', '2026-11-01', 3);
    ed.qcm[0].bonnesReponses = [];
    ed.qcm[1].bonnesReponses = [0, 2];
    ed.qcm[2].bonnesReponses = [0, 1, 2, 3];
    const s = construireSession('periode', [ed], ETAT_VIDE, 'e3')!;
    s.reponses[ed.qcm[0].id] = [AUCUNE_INDEX];
    s.reponses[ed.qcm[1].id] = [0]; // incomplet : ratée
    s.reponses[ed.qcm[2].id] = [0, 1, 2, 3];
    const b = bilanSession(s, [ed]);
    expect(b).toMatchObject({ total: 3, ok: 2, ko: 1 });
    expect(b.ratees.map((q) => q.id)).toEqual([ed.qcm[1].id]);
    expect(libelleBonneReponse(ed.qcm[0])).toBe(AUCUNE_LABEL);
    expect(libelleBonneReponse(ed.qcm[1])).toBe('A : A · C : C');
    expect(libelleBonneReponse(ed.qcm[2])).toContain('toutes les propositions sont justes');
    expect(lettresJustes(ed.qcm[1])).toBe('A et C');
    expect(lettresJustes(ed.qcm[2])).toBe('A, B, C et D');
  });
});

describe('progressionLecture', () => {
  it('compte les faits lus de l’édition', () => {
    const etat = { ...ETAT_VIDE, lus: ['e1-f1'] };
    expect(progressionLecture(ed1, etat)).toEqual({ lus: 1, total: 1, pct: 100 });
  });
});

describe('themeFait', () => {
  it('normalise les catégories incohérentes en thèmes stables', () => {
    expect(themeFait('Aes / Institutions')).toBe('Politique et institutions');
    expect(themeFait('Finances Publiques')).toBe('Économie et finances');
    expect(themeFait('Budget')).toBe('Économie et finances');
    expect(themeFait('Santé / Régions')).toBe('Santé');
    expect(themeFait('Mémoire / Culture')).toBe('Culture et société');
    expect(themeFait('Aes / Diplomatie')).toBe('Diplomatie');
    expect(themeFait('Onu / Maintien De La Paix')).toBe('Sécurité et défense');
    expect(themeFait('Médias / Droit')).toBe('Médias, droit et justice');
    expect(themeFait('Agriculture')).toBe('Agriculture et élevage');
    expect(themeFait('Sport')).toBe('Sport');
    expect(themeFait('Éducation')).toBe('Éducation');
    expect(themeFait('Environnement')).toBe('Environnement');
    expect(themeFait('Science et technologie')).toBe('Science et technologie');
    expect(themeFait('Social, emploi et jeunesse')).toBe('Social, emploi et jeunesse');
    expect(themeFait('Politique et institutions')).toBe('Politique et institutions');
  });
  it('retombe proprement sur une catégorie inconnue', () => {
    expect(themeFait('tourisme')).toBe('Culture et société');
    expect(themeFait('hôtellerie')).toBe('Hôtellerie');
    expect(themeFait('')).toBe('Autres faits');
  });
  it('groupe les faits par thème dans un ordre stable', () => {
    const groupes = grouperParTheme([
      { ...ed1.faits[0], id: 'a', categorie: 'Santé' },
      { ...ed1.faits[0], id: 'b', categorie: 'Agriculture' },
      { ...ed1.faits[0], id: 'c', categorie: 'Santé / Régions' },
    ]);
    expect(groupes.map((g) => g.theme)).toEqual(['Agriculture et élevage', 'Santé']);
    expect(groupes[1].faits.map((f) => f.id)).toEqual(['a', 'c']);
  });
});

describe('faitEssentiel', () => {
  it('relie une phrase d’essentiel au fait correspondant', () => {
    const faits = [
      { ...ed1.faits[0], id: 'manga', titre: 'CHR de Manga officiellement inauguré' },
      { ...ed1.faits[0], id: 'eco', titre: 'Monnaie ECO : pas de billets en 2027' },
    ];
    expect(faitEssentiel('Manga : hôpital inauguré, 167 lits.', faits)?.id).toBe('manga');
    expect(faitEssentiel('Monnaie ECO : billets envisagés vers 2030.', faits)?.id).toBe('eco');
    expect(faitEssentiel('Sujet sans rapport aucun.', faits)).toBeNull();
  });
});

describe('périodes précédentes', () => {
  it('la semaine en cours reste l’édition de type semaine', () => {
    const mois = { ...edition('2026-11', '2026-11-01', 15), type: 'mois' as const, titre: 'Novembre 2026' };
    expect(editionSemaine([ed1, mois])?.id).toBe('e1');
    expect(editionSemaine([mois])?.id).toBe('2026-11');
  });
  it('test de période : QCM du mois, cumulatif semaine + mois', () => {
    const mois = { ...edition('2026-11', '2026-11-01', 15), type: 'mois' as const, titre: 'Novembre 2026' };
    const s = construireSession('periode', [ed1, mois], ETAT_VIDE, '2026-11');
    expect(s?.ids).toHaveLength(15);
    expect(s?.titre).toContain('Novembre 2026');
    const c = construireSession('cumulatif', [ed1, mois], ETAT_VIDE, null, () => 0.5);
    expect(c?.ids).toHaveLength(20);
    expect(new Set(c?.ids).size).toBe(20);
  });
});
