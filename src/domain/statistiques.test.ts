import { describe, expect, it } from 'vitest';
import type { Edition, Etat } from './types';
import { ETAT_VIDE } from './types';
import { ajouterHistorique, appliquerResultatCarte, migrerEtat, preparerIndexCartes } from './logic';
import { avancerFsrs, risqueOubli } from './fsrs';
import { bandeBkt, bkt, calculerStatistiques } from './statistiques';

function edition(id: string, titre: string, date: string): Edition {
  return {
    id, type: 'mois', titre, debut: date, fin: date, numero: null,
    essentiel: [],
    faits: [{
      id: `${id}-f1`, zone: 'burkina', categorie: 'Sport', probabilite: null,
      statut: 'confirme', titre: `Victoire sportive ${id}`, date, lieu: 'Ouagadougou',
      quoi: 'Une victoire sportive nette.', pourquoi: 'Elle compte.',
      aRetenir: 'Victoire sportive à retenir.', piege: 'Ne pas confondre.',
      source: { nom: 'Source', url: 'https://example.com', mention: '' },
    }],
    revision: [{
      type: 'Dates à retenir',
      cartes: [{ recto: `Victoire sportive ${id} : quelle date ?`, verso: date }],
    }],
    qcm: Array.from({ length: 12 }, (_, i) => ({
      id: `${id}-q${i}`, zone: 'burkina' as const,
      question: `Victoire sportive ${id}, question ${i} ?`,
      propositions: ['A', 'B', 'C', 'D'],
      bonnesReponses: [0],
      explication: 'Victoire sportive expliquée.',
    })),
  };
}

const editions = [edition('e1', 'Janvier 2026', '2026-01-15'), edition('e2', 'Décembre 2026', '2026-12-15')];
const index = preparerIndexCartes(editions);
const maintenant = new Date('2027-01-02T12:00:00');

function etatVide(): Etat { return structuredClone(ETAT_VIDE); }

describe('statistiques Actualité', () => {
  it('cas vide : dénominateurs réels, aucune bande, anciens jamais lus comptés', () => {
    const s = calculerStatistiques(editions, etatVide(), index, maintenant);
    expect(s.faitsTotal).toBe(2);
    expect(s.faitsLus).toBe(0);
    expect(s.qcmTotal).toBe(24);
    expect(s.qcmRepondues).toBe(0);
    expect(s.cartesTotal).toBe(2);
    expect(s.cartesDues).toBe(0);
    expect(s.cartesMesureesFsrs).toBe(0);
    expect(s.anciensJamaisLus).toBe(1); // janvier 2026, plus de 3 mois
    expect(s.ancienJamaisLu?.fait.id).toBe('e1-f1');
    expect(s.parTheme.every((g) => g.bande === null)).toBe(true);
    expect(s.themeAretravailler).toBeNull();
  });

  it('peu de réponses : pas de bande sous 10 réponses', () => {
    const etat = etatVide();
    for (let i = 0; i < 5; i++) {
      etat.qcm[`e2-q${i}`] = {
        vues: 1, ok: 1, ko: 0, serie: 1, dernierResultat: 'ok',
        derniereVue: '2027-01-01T10:00:00.000Z', prochaineRevision: null,
      };
    }
    const s = calculerStatistiques(editions, etat, index, maintenant);
    expect(s.qcmRepondues).toBe(5);
    expect(s.justesQcm).toBe(5);
    expect(s.reponsesQcm).toBe(5);
    expect(s.parTheme.every((g) => g.bande === null)).toBe(true);
  });

  it('plein : BKT thème, dues, retard, risque FSRS, prochaine échéance', () => {
    const etat = etatVide();
    etat.lus = ['e2-f1'];
    // 12 réponses dans le thème Sport : 9 justes, 3 ratées.
    for (let i = 0; i < 12; i++) {
      const juste = i < 9;
      etat.qcm[`e2-q${i}`] = {
        vues: 1, ok: juste ? 1 : 0, ko: juste ? 0 : 1,
        serie: juste ? 1 : 0, dernierResultat: juste ? 'ok' : 'ko',
        derniereVue: '2027-01-01T10:00:00.000Z',
        prochaineRevision: juste ? '2027-01-05T10:00:00.000Z' : '2027-01-02T10:00:00.000Z',
      };
    }
    // Carte due en retard, avec état FSRS ancien : risque d'oubli.
    let stat = appliquerResultatCarte(undefined, true, new Date('2026-11-01T10:00:00'));
    stat = { ...stat, prochaineRevision: '2026-12-20T10:00:00.000Z' };
    etat.cartes[index.cartes[0].id] = stat;
    // Carte vue récemment, échéance future : prochaine échéance.
    const recente = appliquerResultatCarte(undefined, true, new Date('2027-01-02T10:00:00'));
    etat.cartes[index.cartes[1].id] = recente;

    const s = calculerStatistiques(editions, etat, index, maintenant);
    expect(s.faitsLus).toBe(1);
    expect(s.qcmRepondues).toBe(12);
    expect(s.justesQcm).toBe(9);
    expect(s.rateesActuelles).toBe(3);
    expect(s.qcmDues).toBe(3);
    const sport = s.parTheme.find((g) => g.cle === 'Sport');
    expect(sport?.reponses).toBe(12);
    expect(sport?.justes).toBe(9);
    expect(sport?.bande).not.toBeNull();
    expect(sport?.bande).toBe('solide');
    expect(sport?.estimation).toBe(true); // anciennes réponses sans date
    expect(sport?.reponsesDatees).toBe(0);
    expect(s.themeAretravailler).toBeNull(); // solide : rien à retravailler
    expect(s.cartesVues).toBe(2);
    expect(s.cartesDues).toBe(1);
    expect(s.cartesEnRetard).toBe(1);
    expect(s.cartesMesureesFsrs).toBe(2);
    expect(s.cartesRisqueOubli).toBe(1);
    expect(s.prochaineEcheance).toBe(recente.prochaineRevision);
    expect(s.anciensJamaisLus).toBe(1);
  });

  it('BKT : valeurs recalculées à la main, bandes', () => {
    // p0=0,10 ; juste : obs=0,09/(0,09+0,09)=0,5 ; appris 0,5+0,5*0,15=0,575
    expect(bkt([true])).toBeCloseTo(0.575, 10);
    // raté : obs=0,01/(0,01+0,81)=0,012195 ; appris +0,15 du reste
    expect(bkt([false])).toBeCloseTo(0.012195 + (1 - 0.012195) * 0.15, 6);
    expect(bkt(Array(10).fill(true))).toBeGreaterThan(0.99);
    expect(bkt(Array(10).fill(false))).toBeLessThan(0.2);
    expect(bandeBkt(0.3)).toBe('fragile');
    expect(bandeBkt(0.6)).toBe('en cours');
    expect(bandeBkt(0.9)).toBe('solide');
  });

  it('FSRS ts-fsrs : rappel décroît avec le temps, pas encore plus faible', () => {
    const su = { fsrs: avancerFsrs(undefined, true, new Date('2026-12-01T10:00:00')) } as never;
    const pasEncore = { fsrs: avancerFsrs(undefined, false, new Date('2026-12-01T10:00:00')) } as never;
    const tot = risqueOubli(su, new Date('2026-12-02T10:00:00'))!;
    const tard = risqueOubli(su, new Date('2027-01-31T10:00:00'))!;
    expect(tot).toBeGreaterThan(tard);
    expect(tard).toBeLessThan(0.7);
    expect(risqueOubli(pasEncore, new Date('2026-12-31T10:00:00'))!)
      .toBeLessThan(risqueOubli(su, new Date('2026-12-31T10:00:00'))!);
    expect(risqueOubli(undefined)).toBeNull();
  });

  it('historique daté : vrai ordre lu, estimation retirée dès 10 datées', () => {
    const fabriquer = (sequence: boolean[]) => {
      const etat = etatVide();
      sequence.forEach((juste, i) => {
        const id = `e2-q${i % 12}`;
        const avant = etat.qcm[id] ?? {
          vues: 0, ok: 0, ko: 0, serie: 0, dernierResultat: null,
          derniereVue: null, prochaineRevision: null,
        };
        avant.vues += 1;
        if (juste) avant.ok += 1; else avant.ko += 1;
        avant.dernierResultat = juste ? 'ok' : 'ko';
        etat.qcm[id] = avant;
        ajouterHistorique(etat, 'qcm', id, juste,
          new Date(Date.UTC(2027, 0, 2, 10, i)));
      });
      return calculerStatistiques(editions, etat, index, maintenant)
        .parTheme.find((g) => g.cle === 'Sport')!;
    };
    const tot = fabriquer([true, true, true, true, true, false, false, false, false, false]);
    const tard = fabriquer([false, false, false, false, false, true, true, true, true, true]);
    expect(tot.reponses).toBe(10);
    expect(tard.reponses).toBe(10);
    expect(tot.justes).toBe(tard.justes);
    expect(tot.reponsesDatees).toBe(10);
    expect(tot.estimation).toBe(false);
    expect(tard.maitrise!).toBeGreaterThan(tot.maitrise!);
    // Migration : anciennes réponses gardées, aucun événement inventé.
    const ancien = migrerEtat({ lus: ['e1-f1'], qcm: { 'e2-q0': { vues: 3, ok: 2, ko: 1 } } });
    expect(ancien.historique).toEqual([]);
    expect(ancien.qcm['e2-q0'].ok).toBe(2);
    expect(migrerEtat({ historique: [{ id: 'x', type: 'qcm', refId: 'q', reussi: true, date: 'pas-une-date' }] }).historique).toEqual([]);
  });

  it('ne modifie ni progression ni état', () => {
    const etat = etatVide();
    etat.lus = ['e1-f1'];
    const avant = JSON.stringify(etat);
    calculerStatistiques(editions, etat, index, maintenant);
    expect(JSON.stringify(etat)).toBe(avant);
  });
});
