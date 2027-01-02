import { describe, expect, it } from 'vitest';
import {
  appliquerReponse, appliquerResultatCarte, appliquerSerieQcm, bilanSession, cartesDues,
  construireSession, construireSessionCartes, construireSessionDimanche, construireSessionTheme, correctionComplete, dateJour, estDue, faiblesses, filtrerFaits,
  editionSemaine, editionsPeriodes, espacesFaitsMajeurs, faitCarte, faitEssentiel, grouperParTheme, migrerEtat,
  notificationsNonLues, planDuJour, preparerIndexCartes, progressionLecture, qcmParTheme, questionsDues, questionsRatees, themeFait, themeQcm, toutesCartes,
} from './logic';
import { AUCUNE_INDEX, AUCUNE_LABEL, ETAT_VIDE, lettresJustes, libelleBonneReponse, selectionJuste, verdictQcm, type Edition } from './types';
import { COACHS, appel, nettoyerNom, personnageCoach, salutation } from './coach';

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

describe('QCM par thématique', () => {
  it('rattache chaque QCM au thème de son fait et compte sans doublon', () => {
    const ed = edition('et', '2026-12-14', 3);
    for (const q of ed.qcm) {
      q.question = 'Combien de lits opérationnels à l’hôpital de Manga ?';
      q.explication = '167 lits opérationnels à Manga.';
    }
    expect(themeQcm(ed.qcm[0], ed)).toBe('Santé');
    const groupes = qcmParTheme([ed]);
    expect(groupes).toEqual([{ theme: 'Santé', questions: ed.qcm }]);
  });
  it('session thème : taille respectée, ratée prioritaire, sans doublon', () => {
    const ed = edition('et', '2026-12-14', 20);
    for (const q of ed.qcm) {
      q.question = 'Combien de lits opérationnels à l’hôpital de Manga ?';
      q.explication = '167 lits opérationnels à Manga.';
    }
    const etat = structuredClone(ETAT_VIDE);
    etat.qcm['et-q7'] = appliquerReponse(undefined, false);
    const s = construireSessionTheme('Santé', [ed], etat, 10, () => 0.5)!;
    expect(s.mode).toBe('thematique');
    expect(s.theme).toBe('Santé');
    expect(s.ids).toHaveLength(10);
    expect(new Set(s.ids).size).toBe(10);
    expect(s.ids[0]).toBe('et-q7');
    expect(construireSessionTheme('Sport', [ed], etat, 10)).toBeNull();
  });
  it('catalogue partagé : groupes, thèmes, sessions, bilan et correction identiques', () => {
    const ed = edition('et', '2026-12-14', 20);
    for (const q of ed.qcm) {
      q.question = 'Combien de lits opérationnels à l’hôpital de Manga ?';
      q.explication = '167 lits opérationnels à Manga.';
    }
    const etat = structuredClone(ETAT_VIDE);
    etat.qcm['et-q7'] = appliquerReponse(undefined, false, new Date('2026-12-20T10:00:00Z'));
    etat.serieQcm = { actuelle: 2, record: 5 };
    const index = preparerIndexCartes([ed]);
    expect(index.qcmParTheme).toEqual(qcmParTheme([ed]));
    expect(qcmParTheme([ed], index)).toBe(index.qcmParTheme);
    expect(index.themeParQcm.get('et|et-q0')).toBe(themeQcm(ed.qcm[0], ed));
    expect(index.toutesQcm).toEqual(ed.qcm);
    expect(index.qcmParId.get('et-q0')).toEqual({ q: ed.qcm[0], edition: ed });
    expect(questionsRatees([ed], etat, index)).toEqual(questionsRatees([ed], etat));
    expect(questionsDues([ed], etat, new Date('2026-12-22T10:00:00Z'), index))
      .toEqual(questionsDues([ed], etat, new Date('2026-12-22T10:00:00Z')));
    const sansDate = (s: ReturnType<typeof construireSession>) => {
      if (!s) return null;
      const { demarreeLe: _ignore, ...reste } = s;
      return reste;
    };
    for (const mode of ['semaine', 'periode', 'cumulatif', 'ratees', 'rappel'] as const) {
      expect(sansDate(construireSession(mode, [ed], structuredClone(etat), 'et', () => 0.42, index)))
        .toEqual(sansDate(construireSession(mode, [ed], structuredClone(etat), 'et', () => 0.42)));
    }
    expect(sansDate(construireSessionTheme('Santé', [ed], structuredClone(etat), 10, () => 0.42, index)))
      .toEqual(sansDate(construireSessionTheme('Santé', [ed], structuredClone(etat), 10, () => 0.42)));
    const session = construireSession('cumulatif', [ed], structuredClone(etat), null, () => 0.42, index)!;
    session.reponses[session.ids[0]] = [...ed.qcm.find((q) => q.id === session.ids[0])!.bonnesReponses];
    session.validees = [session.ids[0]];
    expect(bilanSession(session, [ed], index)).toEqual(bilanSession(session, [ed]));
    expect(correctionComplete(session, [ed], index)).toEqual(correctionComplete(session, [ed]));
  });
  it('catalogue partagé : égalité de thème, premier fait gardé', () => {
    const ed = edition('egalite-theme', '2026-12-14', 1);
    ed.faits = [
      { ...ed.faits[0], id: 'premier', categorie: 'Santé', titre: 'Hôpital Manga 167 lits' },
      { ...ed.faits[0], id: 'second', categorie: 'Sport', titre: 'Hôpital Manga 167 lits' },
    ];
    ed.qcm[0].question = 'Hôpital Manga 167 lits ?';
    ed.qcm[0].explication = 'Hôpital Manga 167 lits opérationnels.';
    const index = preparerIndexCartes([ed]);
    expect(themeQcm(ed.qcm[0], ed)).toBe('Santé');
    expect(index.themeParQcm.get('egalite-theme|egalite-theme-q0')).toBe('Santé');
    expect(index.qcmParTheme.map((g) => g.theme)).toEqual(['Santé']);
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

describe('correctionComplete', () => {
  it('consultée sans réponse : ni juste ni ratée, ordre conservé', () => {
    const s = construireSession('semaine', [ed1], ETAT_VIDE, 'e1')!;
    const q0 = ed1.qcm[0];
    s.reponses[q0.id] = [...q0.bonnesReponses];
    s.validees = [q0.id];
    s.consultation = true; s.terminee = true;
    const lignes = correctionComplete(s, [ed1]);
    expect(lignes).toHaveLength(20);
    expect(lignes[0]).toMatchObject({ repondue: true, juste: true });
    expect(lignes[1]).toMatchObject({ repondue: false, juste: false });
  });
});

describe('série et record QCM', () => {
  it('monte sur les justes, casse sans punition, record conservé', () => {
    const etat = structuredClone(ETAT_VIDE);
    etat.session = construireSession('semaine', [ed1], etat, 'e1');
    expect(etat.session).toMatchObject({ serieMax: 0, recordAvant: 0, recordBattuId: null });
    // Première série : le record se construit, pas de fête à chaque pas.
    expect(appliquerSerieQcm(etat, 'e1-q0', true)).toBe(false);
    expect(appliquerSerieQcm(etat, 'e1-q1', true)).toBe(false);
    expect(appliquerSerieQcm(etat, 'e1-q2', true)).toBe(false);
    expect(etat.serieQcm).toEqual({ actuelle: 3, record: 3 });
    expect(etat.session?.serieMax).toBe(3);
    // Fausse : série à zéro, record et maximum de session intacts.
    expect(appliquerSerieQcm(etat, 'e1-q3', false)).toBe(false);
    expect(etat.serieQcm).toEqual({ actuelle: 0, record: 3 });
    expect(etat.session?.serieMax).toBe(3);
  });
  it('se reporte d’une session à l’autre, record battu une seule fois', () => {
    const etat = structuredClone(ETAT_VIDE);
    etat.serieQcm = { actuelle: 2, record: 3 };
    etat.session = construireSession('cumulatif', [ed1], etat, null, () => 0.5);
    expect(etat.session?.recordAvant).toBe(3);
    // 3 : égalité avec l'ancien record, pas encore battu.
    expect(appliquerSerieQcm(etat, 'a', true)).toBe(false);
    expect(etat.session?.serieMax).toBe(3);
    // 4 : dépassement, réaction unique sur cette question.
    expect(appliquerSerieQcm(etat, 'b', true)).toBe(true);
    expect(etat.session?.recordBattuId).toBe('b');
    // 5 : le record monte encore, sans refêter.
    expect(appliquerSerieQcm(etat, 'c', true)).toBe(false);
    expect(etat.serieQcm).toEqual({ actuelle: 5, record: 5 });
    expect(etat.session?.serieMax).toBe(5);
  });
  it('session thématique et ratées portent aussi la série', () => {
    const ed = edition('es', '2026-12-14', 5);
    for (const q of ed.qcm) {
      q.question = 'Combien de lits opérationnels à l’hôpital de Manga ?';
      q.explication = '167 lits opérationnels à Manga.';
    }
    const etat = structuredClone(ETAT_VIDE);
    etat.serieQcm = { actuelle: 1, record: 4 };
    etat.qcm['es-q0'] = appliquerReponse(undefined, false);
    const theme = construireSessionTheme('Santé', [ed], etat, 5, () => 0.5)!;
    expect(theme).toMatchObject({ serieMax: 0, recordAvant: 4, recordBattuId: null });
    const ratees = construireSession('ratees', [ed], etat, null, () => 0.5)!;
    expect(ratees).toMatchObject({ serieMax: 0, recordAvant: 4, recordBattuId: null });
  });
  it('migration : ancienne progression intacte, série à zéro, valeurs nettoyées', () => {
    const ancien = migrerEtat({ lus: ['x'], testsTermines: 3, qcm: { a: { vues: 1 } } });
    expect(ancien.serieQcm).toEqual({ actuelle: 0, record: 0 });
    expect(ancien.lus).toEqual(['x']);
    expect(ancien.testsTermines).toBe(3);
    expect(migrerEtat({ serieQcm: { actuelle: 7, record: 12 } }).serieQcm)
      .toEqual({ actuelle: 7, record: 12 });
    expect(migrerEtat({ serieQcm: { actuelle: -2, record: 'x' } }).serieQcm)
      .toEqual({ actuelle: 0, record: 0 });
    expect(migrerEtat({ serieQcm: { actuelle: 5, record: 3 } }).serieQcm)
      .toEqual({ actuelle: 5, record: 5 });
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
  it('le verdict reste court, sans recopier les propositions', () => {
    const ed = edition('e4', '2026-11-01', 3);
    ed.qcm[0].bonnesReponses = [];
    ed.qcm[1].bonnesReponses = [0, 1, 2];
    ed.qcm[2].bonnesReponses = [1];
    // Juste, y compris « aucune ».
    expect(verdictQcm([AUCUNE_INDEX], ed.qcm[0]))
      .toBe('Bonne réponse : aucune proposition ne convenait.');
    expect(verdictQcm([0, 1, 2], ed.qcm[1])).toBe('Bonne réponse.');
    // Incomplet : que des propositions justes, mais pas toutes.
    expect(verdictQcm([2], ed.qcm[1])).toBe('Pas tout à fait.');
    expect(verdictQcm([0, 2], ed.qcm[1])).toBe('Pas tout à fait.');
    // Faux : proposition fausse choisie, seule ou mélangée, ou « aucune » à tort.
    expect(verdictQcm([3], ed.qcm[1])).toBe('Ce n’est pas la bonne réponse.');
    expect(verdictQcm([1, 3], ed.qcm[1])).toBe('Ce n’est pas la bonne réponse.');
    expect(verdictQcm([0], ed.qcm[0])).toBe('Ce n’est pas la bonne réponse.');
    expect(verdictQcm([AUCUNE_INDEX], ed.qcm[2]))
      .toBe('Ce n’est pas la bonne réponse.');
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


describe('Réviser : cartes, sélection, espacement, migration', () => {
  function editionCartes(id: string, debut: string): Edition {
    const types = ['Dates à retenir', 'Noms et fonctions', 'Chiffres à retenir', 'Pièges et confusions'];
    return {
      id, titre: `Période ${id}`, debut, fin: debut, numero: null, type: 'mois',
      essentiel: [],
      faits: [{
        id: `${id}-f1`, zone: 'burkina', categorie: 'Santé', probabilite: 5,
        statut: 'Réalisé', titre: `Hôpital de Manga ${id}`, date: debut, lieu: 'Manga',
        quoi: `Inauguration hôpital Manga ${id}, 167 lits opérationnels.`, pourquoi: 'p',
        aRetenir: `Hôpital Manga ${id} : 167 lits`, piege: '300 lits prévus, pas opérationnels',
        source: { nom: 'AIB', url: '', mention: '' },
      }],
      revision: types.map((type) => ({
        type,
        cartes: Array.from({ length: 4 }, (_, i) => ({
          recto: `${type} ${id} carte ${i} hôpital Manga`,
          verso: `Réponse ${id} ${i} : hôpital Manga 167 lits opérationnels`,
        })),
      })),
      qcm: [{
        id: `${id}-q0`, zone: 'burkina' as const,
        question: `Hôpital Manga ${id} : combien de lits opérationnels ?`,
        propositions: ['167', '300', '100', '50'], bonnesReponses: [0],
        explication: `Hôpital Manga ${id} : 167 lits opérationnels, 300 prévus.`,
      }],
    };
  }
  const edA = editionCartes('a', '2026-12-01');
  const edB = editionCartes('b', '2026-11-01');
  const t = new Date('2026-12-21T10:00:00Z');

  it('espacement : pas encore demain, su 2 puis 4 puis 7 jours', () => {
    const ko = appliquerResultatCarte(undefined, false, t);
    expect(ko.dernierResultat).toBe('pas-encore');
    expect(ko.prochaineRevision).toBe('2026-12-22T10:00:00.000Z');
    let s = appliquerResultatCarte(undefined, true, t);
    expect(s.prochaineRevision).toBe('2026-12-23T10:00:00.000Z');
    s = appliquerResultatCarte(s, true, t);
    expect(s.prochaineRevision).toBe('2026-12-25T10:00:00.000Z');
    s = appliquerResultatCarte(s, true, t);
    expect(s.prochaineRevision).toBe('2026-12-28T10:00:00.000Z');
    expect(appliquerResultatCarte(s, false, t).serie).toBe(0);
  });

  it('session du jour : 10 cartes sans doublon, types mélangés, prioritaires dedans', () => {
    const etat = structuredClone(ETAT_VIDE);
    const toutes = toutesCartes([edA, edB]);
    const due = toutes.find((c) => c.editionId === 'b')!;
    etat.cartes[due.id] = {
      ...appliquerResultatCarte(undefined, false, new Date('2026-12-19T10:00:00Z')),
    };
    etat.aRevoir = ['b-f1'];
    etat.qcm['b-q0'] = appliquerReponse(undefined, false, t);
    const s = construireSessionCartes([edA, edB], etat, {
      mode: 'jour', maintenant: t, rnd: () => 0.42,
    })!;
    expect(s.ids).toHaveLength(10);
    expect(new Set(s.ids).size).toBe(10);
    expect(s.ids).toContain(due.id);
    const types = s.ids.map((id) => toutes.find((c) => c.id === id)!.type);
    expect(new Set(types).size).toBeGreaterThan(1);
    expect(Math.max(...[...new Set(types)].map(
      (ty) => types.filter((x) => x === ty).length))).toBeLessThanOrEqual(4);
    expect(cartesDues([edA, edB], etat, t).map((c) => c.id)).toContain(due.id);
  });

  it('modes période, type, marques et refaire', () => {
    const etat = structuredClone(ETAT_VIDE);
    etat.favoris = ['a-f1'];
    const toutes = toutesCartes([edA, edB]);
    const periode = construireSessionCartes([edA, edB], etat, {
      mode: 'periode', editionId: 'b', maintenant: t, rnd: () => 0.42,
    })!;
    expect(periode.ids.every(
      (id) => toutes.find((c) => c.id === id)!.editionId === 'b')).toBe(true);
    const type = construireSessionCartes([edA, edB], etat, {
      mode: 'type', type: 'Pièges et confusions', maintenant: t, rnd: () => 0.42,
    })!;
    expect(type.ids).toHaveLength(8);
    expect(type.ids.every(
      (id) => toutes.find((c) => c.id === id)!.type === 'Pièges et confusions')).toBe(true);
    const marques = construireSessionCartes([edA, edB], etat, {
      mode: 'marques', maintenant: t, rnd: () => 0.42,
    })!;
    expect(marques.ids.length).toBeGreaterThan(0);
    expect(marques.ids.every(
      (id) => toutes.find((c) => c.id === id)!.faitId === 'a-f1')).toBe(true);
    const refaire = construireSessionCartes([edA, edB], etat, {
      mode: 'refaire', ids: [toutes[0].id, toutes[0].id, 'inexistante'], maintenant: t,
    })!;
    expect(refaire.ids).toEqual([toutes[0].id]);
  });

  it('lien carte-fait seulement si appariement net', () => {
    expect(faitCarte('Hôpital Manga a, 167 lits', '167 lits opérationnels', edA.faits)?.id)
      .toBe('a-f1');
    expect(faitCarte('Sujet sans rapport', 'Rien ici', edA.faits)).toBeNull();
  });

  it('index partagé : mêmes cartes, dues, faiblesses et session que le calcul direct', () => {
    const etat = structuredClone(ETAT_VIDE);
    const toutes = toutesCartes([edA, edB]);
    toutes.slice(0, 12).forEach((c, i) => {
      etat.cartes[c.id] = appliquerResultatCarte(
        undefined, i >= 8, new Date('2026-12-19T10:00:00Z'));
    });
    etat.qcm['a-q0'] = appliquerReponse(undefined, false, t);
    etat.qcm['b-q0'] = appliquerReponse(undefined, false, t);
    etat.aRevoir = ['b-f1'];
    const index = preparerIndexCartes([edA, edB]);
    expect(index.cartes).toEqual(toutes);
    expect([...index.parId.values()]).toEqual(toutes);
    expect(index.faitParQcm.get('a|a-q0')).toBe('a-f1');
    expect(cartesDues([edA, edB], etat, t, index))
      .toEqual(cartesDues([edA, edB], etat, t));
    expect(faiblesses([edA, edB], etat, index))
      .toEqual(faiblesses([edA, edB], etat));
    expect(planDuJour([edA, edB], etat, t, index))
      .toEqual(planDuJour([edA, edB], etat, t));
    const sessionIndex = construireSessionCartes([edA, edB], etat, {
      mode: 'jour', maintenant: t, rnd: () => 0.42, index,
    });
    const sessionDirecte = construireSessionCartes([edA, edB], etat, {
      mode: 'jour', maintenant: t, rnd: () => 0.42,
    });
    expect(sessionIndex).toEqual(sessionDirecte);
  });

  it('index partagé : égalité d’appariement, premier fait gardé, édition vide', () => {
    const fait = (id: string) => ({
      ...edA.faits[0], id, titre: 'Hôpital Manga 167 lits',
      quoi: 'Hôpital Manga 167 lits opérationnels',
      aRetenir: 'Hôpital Manga 167 lits', piege: '300 prévus',
    });
    const edEgalite: Edition = {
      ...edA, id: 'egalite', faits: [fait('premier'), fait('second')],
      revision: [{
        type: 'Dates à retenir',
        cartes: [{ recto: 'Hôpital Manga 167 lits', verso: '167 lits opérationnels' }],
      }],
      qcm: [{
        id: 'egalite-q0', zone: 'burkina', question: 'Hôpital Manga 167 lits ?',
        propositions: ['167', '300', '100', '50'], bonnesReponses: [0],
        explication: 'Hôpital Manga 167 lits opérationnels.',
      }],
    };
    // Scores strictement égaux : écart 0 < 4, aucun lien, comme avant.
    const index = preparerIndexCartes([edEgalite]);
    expect(index.cartes[0].faitId).toBeNull();
    expect(index.faitParQcm.get('egalite|egalite-q0')).toBeNull();
    expect(faitCarte('Hôpital Manga 167 lits', '167 lits opérationnels', edEgalite.faits))
      .toBeNull();

    const vide: Edition = { ...edA, id: 'vide', faits: [], qcm: [], revision: [] };
    const indexVide = preparerIndexCartes([vide]);
    expect(indexVide.cartes).toEqual([]);
    expect(indexVide.parId.size).toBe(0);
    expect(indexVide.faitParQcm.size).toBe(0);
    expect(indexVide.themeParQcm.size).toBe(0);
    expect(indexVide.qcmParTheme).toEqual([]);
    expect(indexVide.toutesQcm).toEqual([]);
    expect(indexVide.qcmParId.size).toBe(0);
    expect(indexVide.faitParId.size).toBe(0);
    expect(qcmParTheme([vide], indexVide)).toEqual([]);
    expect(construireSessionTheme('Santé', [vide], structuredClone(ETAT_VIDE), 10, Math.random, indexVide))
      .toBeNull();
    expect(cartesDues([vide], structuredClone(ETAT_VIDE), t, indexVide)).toEqual([]);
    expect(faiblesses([vide], structuredClone(ETAT_VIDE), indexVide)).toEqual([]);
    expect(construireSessionCartes([vide], structuredClone(ETAT_VIDE), {
      mode: 'jour', maintenant: t, index: indexVide,
    })).toBeNull();
  });

  it('migration : ancien état préservé, cartes ajoutées vides', () => {
    const ancien = {
      lus: ['x'], favoris: ['y'], aRevoir: [], testsTermines: 3,
      qcm: { q1: appliquerReponse(undefined, true, t) },
      session: {
        mode: 'semaine', editionId: 'e1', titre: 'T', ids: ['q1'], index: 0,
        reponses: { q1: 2 }, validees: [], demarreeLe: t.toISOString(), terminee: false,
      },
      derniereEditionVue: 'e1',
    };
    const migre = migrerEtat(ancien);
    expect(migre.lus).toEqual(['x']);
    expect(migre.favoris).toEqual(['y']);
    expect(migre.testsTermines).toBe(3);
    expect(migre.qcm.q1.ok).toBe(1);
    expect(migre.session?.reponses.q1).toEqual([2]);
    expect(migre.cartes).toEqual({});
    expect(migre.sessionCartes).toBeNull();
    expect(migrerEtat(null).cartes).toEqual({});
  });
});

describe('Coach local : plan du jour et faiblesses', () => {
  function editionCoach(id: string, debut: string, type: 'semaine' | 'mois'): Edition {
    const types = ['Dates à retenir', 'Noms et fonctions', 'Chiffres à retenir', 'Pièges et confusions'];
    return {
      id, titre: type === 'semaine' ? `Semaine ${id}` : `Mois ${id}`,
      debut, fin: debut, numero: null, type,
      essentiel: [{ texte: 'Hôpital de Manga inauguré, 167 lits.', probabilite: 5 }],
      faits: [{
        id: `${id}-f1`, zone: 'burkina', categorie: 'Santé', probabilite: 5,
        statut: 'Réalisé', titre: `Hôpital de Manga ${id}`, date: debut, lieu: 'Manga',
        quoi: `Inauguration hôpital Manga ${id}, 167 lits opérationnels.`, pourquoi: 'p',
        aRetenir: `Hôpital Manga ${id} : 167 lits`, piege: '300 lits prévus',
        source: { nom: 'AIB', url: '', mention: '' },
      }],
      revision: types.map((t) => ({
        type: t,
        cartes: Array.from({ length: 4 }, (_, i) => ({
          recto: `${t} ${id} carte ${i} hôpital Manga`,
          verso: `Réponse ${id} ${i} : hôpital Manga 167 lits opérationnels`,
        })),
      })),
      qcm: [{
        id: `${id}-q0`, zone: 'burkina' as const,
        question: `Hôpital Manga ${id} : combien de lits opérationnels ?`,
        propositions: ['167', '300', '100', '50'], bonnesReponses: [0],
        explication: `Hôpital Manga ${id} : 167 lits opérationnels, 300 prévus.`,
      }],
    };
  }
  const sem = editionCoach('sem', '2026-12-14', 'semaine');
  const mois = editionCoach('mois', '2026-11-01', 'mois');
  const t = new Date('2026-12-22T10:00:00'); // mardi : plan ordinaire

  it('sans données : démarrage honnête, essentiel puis 10 cartes', () => {
    const plan = planDuJour([sem, mois], structuredClone(ETAT_VIDE), t);
    expect(plan.map((e) => e.type)).toEqual(['essentiel', 'cartes']);
    expect(plan[0].faitId).toBe('sem-f1');
    expect(faiblesses([sem, mois], structuredClone(ETAT_VIDE))).toEqual([]);
  });

  it('avec données : cartes dues, QCM ratées, essentiel, 3 étapes max', () => {
    const etat = structuredClone(ETAT_VIDE);
    const carte = toutesCartes([sem, mois])[0];
    etat.cartes[carte.id] = appliquerResultatCarte(
      undefined, false, new Date('2026-12-19T10:00:00'));
    etat.qcm['sem-q0'] = appliquerReponse(undefined, false, t);
    const plan = planDuJour([sem, mois], etat, t);
    expect(plan.map((e) => e.type)).toEqual(['cartes', 'qcm', 'essentiel']);
    expect(plan[0].detail).toContain('due');
    expect(plan[1].detail).toContain('1 ratée');
  });

  it('période peu touchée quand le reste est fait', () => {
    const etat = structuredClone(ETAT_VIDE);
    etat.lus = ['sem-f1'];
    const plan = planDuJour([sem, mois], etat, t);
    expect(plan).toHaveLength(1);
    expect(plan[0]).toMatchObject({ type: 'periode', editionId: 'mois' });
    expect(plan[0].detail).toContain('0/1 faits lus');
  });

  it('rendez-vous dimanche intégré, reprise lundi, 5 QCM faits lus', () => {
    const etat = structuredClone(ETAT_VIDE);
    etat.lus = ['sem-f1'];
    const dimanche = new Date('2026-12-20T10:00:00');
    const lundi = new Date('2026-12-21T10:00:00');
    for (const quand of [dimanche, lundi]) {
      const plan = planDuJour([sem, mois], etat, quand);
      expect(plan.map((e) => e.type)).toEqual(
        ['dimanche-faits', 'dimanche-cartes', 'dimanche-qcm']);
      expect(plan[2].detail).toContain('sans pénalité');
    }
    const session = construireSessionDimanche([sem, mois], etat)!;
    expect(session.ids).toEqual(['sem-q0']);
    expect(session.titre).toContain('5 QCM');
    const migre = migrerEtat({ rendezVousDimanche: {
      editionId: 'sem', faites: ['dimanche-faits'], commenceLe: dimanche.toISOString(),
    } });
    expect(migre.rendezVousDimanche?.faites).toEqual(['dimanche-faits']);
  });

  it('faiblesses : seuils prudents, pas de diagnostic sur 1 erreur', () => {
    const etat = structuredClone(ETAT_VIDE);
    const dates = toutesCartes([sem, mois])
      .filter((c) => c.type === 'Dates à retenir');
    etat.cartes[dates[0].id] = appliquerResultatCarte(undefined, false, t);
    expect(faiblesses([sem, mois], etat)).toEqual([]);
    // 4 pas encore sur 6 vues en Dates : diagnostic, session ciblée.
    dates.slice(0, 6).forEach((c, i) => {
      etat.cartes[c.id] = appliquerResultatCarte(undefined, i >= 4, t);
    });
    const f = faiblesses([sem, mois], etat);
    const datesF = f.find((x) => x.dimension === 'type' && x.cle === 'Dates à retenir');
    expect(datesF).toMatchObject({ erreurs: 4, tentatives: 6 });
    expect(datesF!.phrase).toContain('4 cartes pas encore sues sur 6 vues');
    expect(datesF!.carteIds.length).toBeGreaterThan(0);
    const session = construireSessionCartes([sem, mois], etat, {
      mode: 'cible', ids: datesF!.carteIds, titre: 'Retravailler · Dates à retenir',
      maintenant: t,
    })!;
    expect(session.titre).toBe('Retravailler · Dates à retenir');
    expect(session.ids.length).toBeLessThanOrEqual(10);
  });

  it('migration : planJour ajouté, ancien état préservé', () => {
    const migre = migrerEtat({ lus: ['x'], testsTermines: 2 });
    expect(migre.lus).toEqual(['x']);
    expect(migre.planJour).toBeNull();
    const avecPlan = migrerEtat({
      lus: [], planJour: { date: dateJour(t), faites: ['cartes'] },
    });
    expect(avecPlan.planJour).toEqual({ date: dateJour(t), faites: ['cartes'] });
    expect(migrerEtat({ planJour: { date: 3 } }).planJour).toBeNull();
  });
});


describe('coachs 3D et prénom', () => {
  it('catalogue : robot, au moins 2 hommes et 2 femmes, fichiers distincts', () => {
    expect(COACHS.filter((c) => c.type === 'robot')).toHaveLength(1);
    expect(COACHS.filter((c) => c.type === 'homme').length).toBeGreaterThanOrEqual(2);
    expect(COACHS.filter((c) => c.type === 'femme').length).toBeGreaterThanOrEqual(2);
    expect(new Set(COACHS.map((c) => c.fichier)).size).toBe(COACHS.length);
    for (const c of COACHS) {
      expect(c.clips.idle).toBeTruthy();
      expect(c.clips.marche).toBeTruthy();
      expect(c.clips.celebration).toBeTruthy();
    }
    expect(personnageCoach('aicha').type).toBe('femme');
    expect(personnageCoach('inconnu').id).toBe('robo');
    expect(personnageCoach(null).id).toBe('robo');
  });

  it('prénom : nettoyage doux, longueur bornée, aucun caractère bizarre', () => {
    expect(nettoyerNom('  Albert  ')).toBe('Albert');
    expect(nettoyerNom('Aïcha-Mariam')).toBe('Aïcha-Mariam');
    expect(nettoyerNom("N'Diaye")).toBe("N'Diaye");
    expect(nettoyerNom('<script>Albert123')).toBe('scriptAlbert');
    expect(nettoyerNom('a'.repeat(40))).toHaveLength(24);
    expect(nettoyerNom(42)).toBe('');
    expect(nettoyerNom('')).toBe('');
  });

  it('bulles : prénom utilisé, neutre sans prénom inventé', () => {
    expect(salutation('Albert')).toBe('Salut Albert.');
    expect(salutation('')).toBe('Salut.');
    expect(appel('Albert')).toBe(', Albert');
    expect(appel('')).toBe('');
  });

  it('migration : coach et prénom ajoutés, invalides corrigés, progression préservée', () => {
    const ancien = migrerEtat({ lus: ['x'], testsTermines: 3 });
    expect(ancien.coachId).toBe('robo');
    expect(ancien.nomUtilisateur).toBe('');
    expect(ancien.lus).toEqual(['x']);
    const choisi = migrerEtat({ coachId: 'fatou', nomUtilisateur: '  Albert ' });
    expect(choisi.coachId).toBe('fatou');
    expect(choisi.nomUtilisateur).toBe('Albert');
    const invalide = migrerEtat({ coachId: 'personne', nomUtilisateur: 12 });
    expect(invalide.coachId).toBe('robo');
    expect(invalide.nomUtilisateur).toBe('');
  });
});


describe('notifications fait majeur', () => {
  it('majeur non lu notifie, ordinaire non, vue ou lu éteint', () => {
    const ed = structuredClone(ed2);
    ed.type = 'majeurs';
    ed.faits[0].majeur = true;
    const ordinaire = structuredClone(ed1);
    const etat = structuredClone(ETAT_VIDE);
    expect(notificationsNonLues([ed, ordinaire], etat).map((n) => n.fait.id))
      .toEqual(['e2-f1']);
    etat.notificationsVues = ['e2-f1'];
    expect(notificationsNonLues([ed], etat)).toHaveLength(0);
    etat.notificationsVues = [];
    etat.lus = ['e2-f1'];
    expect(notificationsNonLues([ed], etat)).toHaveLength(0);
    // Édition complète du dimanche : le champ majeur conservé ne
    // renotifie pas, l'espace séparé n'existe plus.
    const semaine = structuredClone(ed);
    semaine.type = 'semaine';
    expect(notificationsNonLues([semaine], structuredClone(ETAT_VIDE))).toHaveLength(0);
  });
  it('migration : listes de notifications ajoutées, progression préservée', () => {
    const migre = migrerEtat({ lus: ['x'] });
    expect(migre.notificationsVues).toEqual([]);
    expect(migre.notificationsTelephone).toEqual([]);
    expect(migre.lus).toEqual(['x']);
    expect(migrerEtat({ notificationsVues: 'non' }).notificationsVues).toEqual([]);
  });
});

describe('faits majeurs séparés de la semaine affichée', () => {
  it('l’espace majeurs en tête ne remplace pas la semaine complète', () => {
    const majeurs = structuredClone(ed2);
    majeurs.type = 'majeurs';
    majeurs.titre = 'Faits majeurs · semaine en cours';
    const semaine = structuredClone(ed1);
    semaine.type = 'semaine';
    const editions = [majeurs, semaine];
    expect(editionSemaine(editions)?.id).toBe(semaine.id);
    expect(editionsPeriodes(editions).map((e) => e.id)).toEqual([semaine.id]);
    expect(espacesFaitsMajeurs(editions).map((e) => e.id)).toEqual([majeurs.id]);
  });
});
