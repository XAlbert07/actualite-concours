import type { Edition, Etat, Fait, ModeTest, Qcm, QcmStat, SessionQcm, Zone } from './types';
import { selectionJuste } from './types';

export function fmtDate(iso: string): string {
  const d = new Date(iso + 'T12:00:00');
  return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
}
export function fmtDateCourt(iso: string): string {
  const d = new Date(iso + 'T12:00:00');
  return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
}
export function moisLabel(iso: string): string {
  const d = new Date(iso + 'T12:00:00');
  const s = d.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function sansAccents(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

export function filtrerFaits(faits: Fait[], zone: Zone | 'toutes', recherche: string): Fait[] {
  const q = sansAccents(recherche.trim());
  return faits.filter((f) => {
    if (zone !== 'toutes' && f.zone !== zone) return false;
    if (!q) return true;
    const hay = sansAccents([
      f.titre, f.categorie, f.lieu, f.date, fmtDate(f.date), f.quoi,
      f.pourquoi, f.aRetenir, f.piege, f.source.nom,
    ].join(' '));
    return q.split(/\s+/).every((mot) => hay.includes(mot));
  });
}

export function melanger<T>(arr: T[], rnd: () => number = Math.random): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const JOUR = 24 * 3600 * 1000;
/** Rappel espacé simple : ratée demain, puis 1, 3, 7, 14 jours selon la série. */
export function prochaineEcheance(stat: QcmStat, maintenant: Date): string {
  if (stat.dernierResultat === 'ko') return new Date(maintenant.getTime() + JOUR).toISOString();
  const delais = [1, 3, 7, 14, 30];
  const j = delais[Math.min(Math.max(stat.serie - 1, 0), delais.length - 1)];
  return new Date(maintenant.getTime() + j * JOUR).toISOString();
}

export function appliquerReponse(
  stat: QcmStat | undefined, bonne: boolean, maintenant = new Date(),
): QcmStat {
  const s: QcmStat = stat
    ? { ...stat }
    : { vues: 0, ok: 0, ko: 0, serie: 0, dernierResultat: null, derniereVue: null, prochaineRevision: null };
  s.vues += 1;
  if (bonne) { s.ok += 1; s.serie += 1; s.dernierResultat = 'ok'; }
  else { s.ko += 1; s.serie = 0; s.dernierResultat = 'ko'; }
  s.derniereVue = maintenant.toISOString();
  s.prochaineRevision = prochaineEcheance(s, maintenant);
  return s;
}

export function estDue(stat: QcmStat | undefined, maintenant = new Date()): boolean {
  if (!stat || !stat.prochaineRevision) return false;
  return new Date(stat.prochaineRevision).getTime() <= maintenant.getTime();
}

export function questionsRatees(editions: Edition[], etat: Etat): Qcm[] {
  return editions.flatMap((e) => e.qcm)
    .filter((q) => etat.qcm[q.id]?.dernierResultat === 'ko');
}

export function questionsDues(editions: Edition[], etat: Etat, maintenant = new Date()): Qcm[] {
  return editions.flatMap((e) => e.qcm)
    .filter((q) => estDue(etat.qcm[q.id], maintenant));
}

/**
 * Construit une session sans doublon.
 * - semaine : les QCM de l'édition choisie, dans l'ordre du PDF.
 * - cumulatif : toutes les éditions, dues et ratées d'abord, puis le reste
 *   mélangé, plafonné à 20 questions.
 * - ratees / rappel : uniquement les questions concernées, mélangées.
 */
export function construireSession(
  mode: ModeTest, editions: Edition[], etat: Etat,
  editionId: string | null, rnd: () => number = Math.random,
): SessionQcm | null {
  let ids: string[] = [];
  let titre = '';
  if (mode === 'semaine' || mode === 'periode') {
    const ed = editions.find((e) => e.id === editionId) ?? editions[0];
    if (!ed) return null;
    ids = ed.qcm.map((q) => q.id);
    titre = mode === 'semaine'
      ? `Test de la semaine · ${ed.titre}` : `Test · ${ed.titre}`;
    editionId = ed.id;
  } else if (mode === 'cumulatif') {
    const toutes = editions.flatMap((e) => e.qcm);
    const prioritaires = toutes.filter((q) =>
      etat.qcm[q.id]?.dernierResultat === 'ko' || estDue(etat.qcm[q.id]));
    const reste = toutes.filter((q) => !prioritaires.includes(q));
    const jamaisVues = reste.filter((q) => !etat.qcm[q.id]);
    const dejaVues = reste.filter((q) => etat.qcm[q.id]);
    ids = [
      ...melanger(prioritaires, rnd),
      ...melanger(jamaisVues, rnd),
      ...melanger(dejaVues, rnd),
    ].slice(0, 20).map((q) => q.id);
    titre = 'Test cumulatif · semaine et périodes précédentes';
  } else if (mode === 'ratees') {
    ids = melanger(questionsRatees(editions, etat), rnd).map((q) => q.id);
    titre = 'Retravailler les ratées';
  } else {
    ids = melanger(questionsDues(editions, etat), rnd).map((q) => q.id);
    titre = 'Rappel espacé · questions dues';
  }
  ids = [...new Set(ids)];
  if (ids.length === 0) return null;
  return {
    mode, editionId, titre, ids, index: 0, reponses: {}, validees: [],
    demarreeLe: new Date().toISOString(), terminee: false,
  };
}

export interface Bilan {
  total: number; ok: number; ko: number; pct: number;
  mention: string; suite: string; tone: string; ratees: Qcm[];
}

export function bilanSession(session: SessionQcm, editions: Edition[]): Bilan {
  const parId = new Map(editions.flatMap((e) => e.qcm).map((q) => [q.id, q]));
  let ok = 0;
  const ratees: Qcm[] = [];
  for (const id of session.ids) {
    const q = parId.get(id);
    if (!q) continue;
    if (selectionJuste(session.reponses[id], q)) ok += 1;
    else ratees.push(q);
  }
  const total = session.ids.length;
  const pct = total ? Math.round((ok / total) * 100) : 0;
  let mention: string, suite: string, tone: string;
  if (pct >= 90) { mention = 'Excellent, c’est ancré.'; suite = 'Ces faits sont solides. Le rappel espacé les ramènera plus tard pour vérifier.'; tone = 'excellent'; }
  else if (pct >= 75) { mention = 'Très bien, presque tout est retenu.'; suite = 'Retravaille les quelques ratées, puis passe à la semaine suivante.'; tone = 'tres-bien'; }
  else if (pct >= 60) { mention = 'Bien, la base est là.'; suite = 'Relis les fiches des questions ratées, surtout les pièges, puis refais les ratées.'; tone = 'bien'; }
  else if (pct >= 40) { mention = 'En progrès, l’effort compte.'; suite = 'Reprends la révision éclair dates, noms et chiffres, puis retravailler les ratées.'; tone = 'en-progres'; }
  else { mention = 'C’est un début, on construit.'; suite = 'Relis l’essentiel et les fiches faits de la semaine, puis refais le test.'; tone = 'debut'; }
  return { total, ok, ko: total - ok, pct, mention, suite, tone, ratees };
}

export function progressionLecture(edition: Edition, etat: Etat): { lus: number; total: number; pct: number } {
  const lus = edition.faits.filter((f) => etat.lus.includes(f.id)).length;
  const total = edition.faits.length;
  return { lus, total, pct: total ? Math.round((lus / total) * 100) : 0 };
}

/* ---------- Thèmes d'affichage ----------
   Les catégories des éditions sont libres et parfois incohérentes en casse
   (« Aes / Institutions », « Finances Publiques »…). L'interface regroupe
   les faits par thème normalisé, sans changer le format JSON : une
   catégorie inconnue retombe sur son propre nom nettoyé. */

/* Taxonomie stable et complète des thèmes (validée avec Albert le
   21/12/2026) : Burkina Faso / Région-AES / International sont les
   domaines géographiques ; à l'intérieur, ces thèmes couvrent toute
   l'actualité concours. Seuls les thèmes présents dans la période
   s'affichent, dans cet ordre fixe. Les anciennes catégories libres
   sont mappées ici ; une catégorie inconnue retombe sur son nom nettoyé. */
export const THEMES = [
  'Politique et institutions',
  'Sécurité et défense',
  'Diplomatie',
  'Économie et finances',
  'Agriculture et élevage',
  'Santé',
  'Éducation',
  'Culture et société',
  'Sport',
  'Médias, droit et justice',
  'Environnement',
  'Science et technologie',
  'Social, emploi et jeunesse',
] as const;

const THEME_ORDER: string[] = [...THEMES];

const ACRONYMES = new Set(['aes', 'cedeao', 'uemoa', 'onu', 'unesco', 'bce', 'g20', 'bceao', 'hcbe', 'chr', 'chru', 'chu']);

function nettoyerCategorie(categorie: string): string {
  const morceaux = categorie.split('/').map((m) => m.trim()).filter(Boolean);
  const nettoye = morceaux.map((m) => m.split(/\s+/).map((mot) => {
    const bas = sansAccents(mot);
    if (ACRONYMES.has(bas)) return mot.toUpperCase();
    return mot.charAt(0).toUpperCase() + mot.slice(1).toLowerCase();
  }).join(' ')).join(' · ');
  return nettoye || 'Autres faits';
}

export function themeFait(categorie: string): string {
  const c = sansAccents(categorie);
  if (THEMES.some((t) => sansAccents(t) === c)) {
    return THEMES.find((t) => sansAccents(t) === c)!;
  }
  if (/securite(?! alimentaire)|defense|armee|militaire|maintien de la paix|terroris|gendarmerie|police/.test(c)) return 'Sécurité et défense';
  if (/sante|hopital|medical|vaccin|epidemie|maladie/.test(c)) return 'Santé';
  if (/education|ecole|universite|enseignement|formation|examen|concours|recherche/.test(c)) return 'Éducation';
  if (/sport|football|athletisme|olympique|marathon|can\b|coupe/.test(c)) return 'Sport';
  if (/environnement|climat|cop\d|foret|eau\b|energie renouvelable|pollution/.test(c)) return 'Environnement';
  if (/science|technologie|numerique|espace|satellite|intelligence artificielle|innovation/.test(c)) return 'Science et technologie';
  if (/social|emploi|jeunesse|travail|fonction publique|protection sociale|femmes|enfance/.test(c)) return 'Social, emploi et jeunesse';
  if (/agriculture|rural|elevage|peche|agro|securite alimentaire|souverainete alimentaire/.test(c)) return 'Agriculture et élevage';
  if (/culture|memoire|diaspora|unesco|societe|religion|cinema|musique|patrimoine|tourisme/.test(c)) return 'Culture et société';
  if (/medias|presse|droit|justice|judiciaire|loi\b|code\b/.test(c)) return 'Médias, droit et justice';
  if (/diplomatie|onu|g20|international|sommet|cooperation/.test(c)) return 'Diplomatie';
  if (/finances|budget|monnaie|economie|bce|uemoa|commerce|industrie|energie|transport|mines|banque|fiscal/.test(c)) return 'Économie et finances';
  if (/institutions|cedeao|aes|gouvernement|politique|election|constitution|assemblee|conseil des ministres/.test(c)) return 'Politique et institutions';
  return nettoyerCategorie(categorie);
}

export interface GroupeTheme { theme: string; faits: Fait[] }

export function grouperParTheme(faits: Fait[]): GroupeTheme[] {
  const groupes = new Map<string, Fait[]>();
  for (const f of faits) {
    const t = themeFait(f.categorie);
    groupes.set(t, [...(groupes.get(t) ?? []), f]);
  }
  return [...groupes.entries()]
    .map(([theme, fs]) => ({ theme, faits: fs }))
    .sort((a, b) => {
      const ia = THEME_ORDER.indexOf(a.theme);
      const ib = THEME_ORDER.indexOf(b.theme);
      if (ia !== -1 || ib !== -1) return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
      return a.theme.localeCompare(b.theme, 'fr');
    });
}

/* ---------- Essentiel : relier chaque point au fait correspondant ----------
   L'essentiel d'une édition est une liste de phrases sans identifiant de
   fait. On relie chaque phrase au fait le plus proche par recouvrement de
   mots (titre pondéré), pour afficher le titre court et la phrase
   « à retenir » du fait, et ouvrir sa fiche au toucher. Aucun mot interne
   de la phrase d'origine n'est affiché. */

const MOTS_VIDES = new Set([
  'avec', 'dans', 'pour', 'plus', 'sont', 'cette', 'leur', 'leurs', 'entre',
  'apres', 'avant', 'chez', 'vers', 'sous', 'sans', 'depuis', 'alors',
  'concours', 'probabilite', 'annonce', 'annoncee', 'confirme', 'confirmee',
]);

function motsUtiles(texte: string): Set<string> {
  return new Set(
    sansAccents(texte).replace(/[^a-z0-9 ]/g, ' ').split(/\s+/)
      .filter((m) => m.length >= 3 && !MOTS_VIDES.has(m)),
  );
}

export function faitEssentiel(texte: string, faits: Fait[]): Fait | null {
  const mots = motsUtiles(texte);
  let meilleur: Fait | null = null;
  let meilleurScore = 0;
  for (const f of faits) {
    const titre = motsUtiles(f.titre);
    const corps = motsUtiles(`${f.aRetenir} ${f.quoi}`);
    let score = 0;
    for (const m of mots) {
      if (titre.has(m)) score += 3;
      else if (corps.has(m)) score += 1;
    }
    if (score > meilleurScore) { meilleurScore = score; meilleur = f; }
  }
  return meilleurScore >= 3 ? meilleur : null;
}

/** L'édition de la semaine en cours : la plus récente de type semaine,
    sinon la plus récente tout court. Les éditions mensuelles des
    périodes précédentes ne prennent jamais sa place à l'accueil. */
export function editionSemaine(editions: Edition[]): Edition | null {
  return editions.find((e) => (e.type ?? 'semaine') === 'semaine')
    ?? editions[0] ?? null;
}
