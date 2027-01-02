import type {
  CarteStat, Edition, Etat, EvenementHistorique, Fait, ModeTest, Qcm, QcmStat, SessionCartes,
  SessionQcm, Zone,
} from './types';
import { ETAT_VIDE, ZONE_LABEL, selectionJuste } from './types';
import { COACHS, COACH_DEFAUT, nettoyerNom } from './coach';
import { avancerFsrs } from './fsrs';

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

/** Champs série d'une nouvelle session : la série en cours se reporte
    d'une session à l'autre, le record d'avant sert de seuil à battre. */
function serieSession(etat: Etat): Pick<SessionQcm, 'serieMax' | 'recordAvant' | 'recordBattuId'> {
  const serie = etat.serieQcm ?? { actuelle: 0, record: 0 };
  return {
    // Maximum atteint par une réponse de cette session ; la série
    // reportée y entre dès la première bonne réponse.
    serieMax: 0,
    recordAvant: serie.record,
    recordBattuId: null,
  };
}

/** Enregistre une réponse QCM validée dans la série personnelle.
    Juste (ensemble exact) : la série monte, le record suit.
    Fausse ou incomplète : la série repart à zéro, sans punition,
    le record et le maximum de session restent.
    À n'appeler que pour une question réellement validée : une
    question consultée via la correction complète ne passe jamais
    ici, elle ne casse ni n'augmente rien.
    Retourne vrai seulement à la question qui dépasse l'ancien
    record de la session, pour une réaction courte unique. */
export function appliquerSerieQcm(etat: Etat, questionId: string, bonne: boolean): boolean {
  if (!etat.serieQcm || typeof etat.serieQcm !== 'object') {
    etat.serieQcm = { actuelle: 0, record: 0 };
  }
  const session = etat.session;
  if (session && session.recordAvant === undefined) {
    // Ancienne session sauvée avant la série : le seuil à battre est
    // le record connu au moment de la reprise.
    session.recordAvant = etat.serieQcm.record;
    session.serieMax = session.serieMax ?? 0;
    session.recordBattuId = session.recordBattuId ?? null;
  }
  if (!bonne) {
    etat.serieQcm.actuelle = 0;
    return false;
  }
  etat.serieQcm.actuelle += 1;
  etat.serieQcm.record = Math.max(etat.serieQcm.record, etat.serieQcm.actuelle);
  if (!session) return false;
  session.serieMax = Math.max(session.serieMax ?? 0, etat.serieQcm.actuelle);
  const seuil = session.recordAvant ?? 0;
  if (seuil > 0 && etat.serieQcm.actuelle === seuil + 1 && !session.recordBattuId) {
    session.recordBattuId = questionId;
    return true;
  }
  return false;
}

let compteurHistorique = 0;
/** Ajoute une réponse réellement datée. Aucun événement n'est créé
    pour les anciennes réponses déjà comptées. */
export function ajouterHistorique(
  etat: Etat, type: EvenementHistorique['type'], refId: string,
  reussi: boolean, maintenant = new Date(),
): EvenementHistorique {
  if (!Array.isArray(etat.historique)) etat.historique = [];
  compteurHistorique += 1;
  const date = maintenant.toISOString();
  const alea = globalThis.crypto?.randomUUID?.()
    ?? `${Date.now()}-${compteurHistorique}-${Math.random().toString(36).slice(2)}`;
  const evenement = { id: `${date}-${alea}`, type, refId, reussi, date };
  etat.historique.push(evenement);
  return evenement;
}

export function estDue(stat: QcmStat | undefined, maintenant = new Date()): boolean {
  if (!stat || !stat.prochaineRevision) return false;
  return new Date(stat.prochaineRevision).getTime() <= maintenant.getTime();
}

export function questionsRatees(editions: Edition[], etat: Etat, index?: IndexCartes): Qcm[] {
  return (index?.toutesQcm ?? editions.flatMap((e) => e.qcm))
    .filter((q) => etat.qcm[q.id]?.dernierResultat === 'ko');
}

export function questionsDues(
  editions: Edition[], etat: Etat, maintenant = new Date(), index?: IndexCartes,
): Qcm[] {
  return (index?.toutesQcm ?? editions.flatMap((e) => e.qcm))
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
  editionId: string | null, rnd: () => number = Math.random, index?: IndexCartes,
): SessionQcm | null {
  let ids: string[] = [];
  let titre = '';
  if (mode === 'semaine' || mode === 'periode') {
    const ed = editions.find((e) => e.id === editionId) ?? editionSemaine(editions);
    if (!ed) return null;
    ids = ed.qcm.map((q) => q.id);
    titre = mode === 'semaine'
      ? `Test de la semaine · ${ed.titre}` : `Test · ${ed.titre}`;
    editionId = ed.id;
  } else if (mode === 'cumulatif') {
    const toutes = index?.toutesQcm ?? editions.flatMap((e) => e.qcm);
    const prioritaires = toutes.filter((q) =>
      etat.qcm[q.id]?.dernierResultat === 'ko' || estDue(etat.qcm[q.id]));
    const prioritairesSet = new Set(prioritaires);
    const reste = toutes.filter((q) => !prioritairesSet.has(q));
    const jamaisVues = reste.filter((q) => !etat.qcm[q.id]);
    const dejaVues = reste.filter((q) => etat.qcm[q.id]);
    ids = [
      ...melanger(prioritaires, rnd),
      ...melanger(jamaisVues, rnd),
      ...melanger(dejaVues, rnd),
    ].slice(0, 20).map((q) => q.id);
    titre = 'Test cumulatif · semaine et périodes précédentes';
  } else if (mode === 'ratees') {
    ids = melanger(questionsRatees(editions, etat, index), rnd).map((q) => q.id);
    titre = 'Retravailler les ratées';
  } else {
    ids = melanger(questionsDues(editions, etat, new Date(), index), rnd).map((q) => q.id);
    titre = 'Rappel espacé · questions dues';
  }
  ids = [...new Set(ids)];
  if (ids.length === 0) return null;
  return {
    mode, editionId, titre, ids, index: 0, reponses: {}, validees: [],
    demarreeLe: new Date().toISOString(), terminee: false,
    ...serieSession(etat),
  };
}

export interface Bilan {
  total: number; ok: number; ko: number; pct: number;
  mention: string; suite: string; tone: string; ratees: Qcm[];
}

export function bilanSession(session: SessionQcm, editions: Edition[], index?: IndexCartes): Bilan {
  const parId = index?.qcmParId
    ?? new Map(editions.flatMap((e) => e.qcm.map((q) => [q.id, { q, edition: e }] as const)));
  let ok = 0;
  const ratees: Qcm[] = [];
  for (const id of session.ids) {
    const q = parId.get(id)?.q;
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

export interface LigneCorrection {
  q: Qcm;
  /** Répondue et validée pendant le test, ou seulement consultée. */
  repondue: boolean;
  juste: boolean;
}

/** Correction complète d'une session : toutes les questions, dans
    l'ordre, avec leur état réel. Une question consultée sans réponse
    n'est ni juste ni ratée. */
export function correctionComplete(
  session: SessionQcm, editions: Edition[], index?: IndexCartes,
): LigneCorrection[] {
  const parId = index?.qcmParId
    ?? new Map(editions.flatMap((e) => e.qcm.map((q) => [q.id, { q, edition: e }] as const)));
  return session.ids.flatMap((id) => {
    const q = parId.get(id)?.q;
    if (!q) return [];
    const repondue = session.validees.includes(id);
    return [{ q, repondue, juste: repondue && selectionJuste(session.reponses[id], q) }];
  });
}

export interface NotificationFait { fait: Fait; edition: Edition }

/** Notifications dans l'app : faits majeurs pas encore ouverts, seulement
    depuis l'espace « Faits majeurs » de la semaine en cours ; une fois
    l'édition complète du dimanche publiée, ils n'y notifient plus.
    Un fait déjà lu ne notifie plus, même sans passage par le bandeau.
    Plus récent d'abord. */
export function notificationsNonLues(editions: Edition[], etat: Etat): NotificationFait[] {
  const vues = new Set(etat.notificationsVues ?? []);
  const lus = new Set(etat.lus);
  return editions
    .filter((edition) => (edition.type ?? 'semaine') === 'majeurs')
    .flatMap((edition) => edition.faits
      .filter((fait) => fait.majeur === true && !vues.has(fait.id) && !lus.has(fait.id))
      .map((fait) => ({ fait, edition })))
    .sort((a, b) => b.fait.date.localeCompare(a.fait.date));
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

/* ---------- QCM par thématique ----------
   Les QCM n'ont pas de thème propre dans les données : on les rattache
   au fait de leur édition dont le titre et le contenu recouvrent le
   mieux la question et son explication, puis au thème normalisé de ce
   fait. Sur les 686 QCM actuels, chacune obtient ainsi un thème de la
   taxonomie, et la somme des thèmes égale le total. */

/* Même appariement que l'origine, mais sur les mots des faits préparés
   une fois par édition : ordre de parcours, poids titre/corps et seuil
   inchangés, donc en cas d'égalité le premier fait rencontré garde
   l'avantage, exactement comme avant. */
function themeQcmPrepare(q: Qcm, faits: FaitPrepare[]): string | null {
  const mots = motsUtiles(`${q.question} ${q.explication}`);
  let meilleur: Fait | null = null;
  let meilleurScore = 0;
  for (const { fait: f, titre, corps } of faits) {
    let score = 0;
    for (const m of mots) {
      if (titre.has(m)) score += 3;
      else if (corps.has(m)) score += 1;
    }
    if (score > meilleurScore) { meilleurScore = score; meilleur = f; }
  }
  return meilleur && meilleurScore >= 3 ? themeFait(meilleur.categorie) : null;
}

export function themeQcm(q: Qcm, edition: Edition): string | null {
  return themeQcmPrepare(q, preparerFaits(edition.faits));
}

/* Fait lié et thème d'une QCM en un seul parcours : les deux règles
   d'origine partagent le même score (titre 3, corps 1, premier fait
   gardé en cas d'égalité) ; seuls les seuils diffèrent, fait net si
   score >= 9 avec avance >= 4, thème si score >= 3. */
function apparierQcmPrepare(
  q: Qcm, faits: FaitPrepare[],
): { faitId: string | null; theme: string | null } {
  const mots = motsUtiles(`${q.question} ${q.explication}`);
  let meilleur: Fait | null = null;
  let meilleurScore = 0;
  let deuxiemeScore = 0;
  for (const { fait: f, titre, corps } of faits) {
    let score = 0;
    for (const m of mots) {
      if (titre.has(m)) score += 3;
      else if (corps.has(m)) score += 1;
    }
    if (score > meilleurScore) {
      deuxiemeScore = meilleurScore;
      meilleurScore = score;
      meilleur = f;
    } else if (score > deuxiemeScore) {
      deuxiemeScore = score;
    }
  }
  return {
    faitId: meilleur && meilleurScore >= 9 && meilleurScore - deuxiemeScore >= 4
      ? meilleur.id : null,
    theme: meilleur && meilleurScore >= 3 ? themeFait(meilleur.categorie) : null,
  };
}

export interface GroupeQcmTheme { theme: string; questions: Qcm[] }

/** QCM regroupés par thème, ordre fixe de la taxonomie, seuls les
    thèmes présents. Toutes les éditions mélangées, mois récents et
    anciens ensemble. Avec le catalogue préparé au chargement, aucun
    recalcul au clic sur l'onglet QCM : on rend les groupes partagés. */
export function qcmParTheme(editions: Edition[], index?: IndexCartes): GroupeQcmTheme[] {
  if (index) return index.qcmParTheme;
  const groupes = new Map<string, Qcm[]>();
  for (const e of editions) {
    const faits = preparerFaits(e.faits);
    for (const q of e.qcm) {
      const t = themeQcmPrepare(q, faits);
      if (!t) continue;
      const groupe = groupes.get(t);
      if (groupe) groupe.push(q);
      else groupes.set(t, [q]);
    }
  }
  return THEMES
    .filter((t) => groupes.has(t))
    .map((t) => ({ theme: t, questions: groupes.get(t)! }));
}

/** Session d'un thème : ratées et dues d'abord, puis jamais vues,
    puis déjà vues, mélangées sans doublon, plafonnée à la taille
    demandée (10, 20, ou tout le thème si taille absente). */
export function construireSessionTheme(
  theme: string, editions: Edition[], etat: Etat,
  taille?: number, rnd: () => number = Math.random, index?: IndexCartes,
): SessionQcm | null {
  const groupe = qcmParTheme(editions, index).find((g) => g.theme === theme);
  if (!groupe || groupe.questions.length === 0) return null;
  const prioritaires = groupe.questions.filter((q) =>
    etat.qcm[q.id]?.dernierResultat === 'ko' || estDue(etat.qcm[q.id]));
  const reste = groupe.questions.filter((q) => !prioritaires.includes(q));
  const jamaisVues = reste.filter((q) => !etat.qcm[q.id]);
  const dejaVues = reste.filter((q) => etat.qcm[q.id]);
  let ids = [
    ...melanger(prioritaires, rnd),
    ...melanger(jamaisVues, rnd),
    ...melanger(dejaVues, rnd),
  ].map((q) => q.id);
  ids = [...new Set(ids)];
  if (taille) ids = ids.slice(0, taille);
  if (ids.length === 0) return null;
  return {
    mode: 'thematique', editionId: null, theme,
    titre: theme, ids, index: 0, reponses: {}, validees: [],
    demarreeLe: new Date().toISOString(), terminee: false,
    ...serieSession(etat),
  };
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
    ?? editionsPeriodes(editions)[0] ?? null;
}

/** Les vraies périodes affichables : semaines complètes et mois.
    L'espace « Faits majeurs » de la semaine en cours n'en fait pas
    partie : il ne remplace jamais la semaine affichée avant dimanche. */
export function editionsPeriodes(editions: Edition[]): Edition[] {
  return editions.filter((e) => (e.type ?? 'semaine') !== 'majeurs');
}

/** Les espaces « Faits majeurs » de la semaine en cours, séparés des
    périodes. Dimanche, leur contenu prend sa place dans l'édition
    complète de la semaine, sans doublon. */
export function espacesFaitsMajeurs(editions: Edition[]): Edition[] {
  return editions.filter((e) => (e.type ?? 'semaine') === 'majeurs');
}

/* ---------- Réviser : session de cartes choisie pour Albert ----------
   Les cartes des éditions n'ont pas d'identifiant de fait. On leur donne
   un identifiant stable (édition + type + empreinte du texte) pour
   l'état local, et on ne les relie à un fait que si l'appariement est
   net : score élevé et avance claire sur le deuxième fait. Sinon aucun
   lien affiché, jamais une mauvaise fiche. */

export interface CarteRef {
  id: string;
  editionId: string;
  editionTitre: string;
  type: string;
  recto: string;
  verso: string;
  faitId: string | null;
}

function empreinte(texte: string): string {
  let h = 5381;
  for (let i = 0; i < texte.length; i++) h = ((h << 5) + h + texte.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

interface FaitPrepare {
  fait: Fait;
  titre: Set<string>;
  corps: Set<string>;
}

/* Les mots d'un fait ne changent pas pendant une version des données.
   Les préparer une fois par édition évite de retokeniser les mêmes
   titres et corps pour chaque carte et chaque QCM. L'ordre de parcours,
   les poids et les seuils ci-dessous restent exactement ceux d'origine :
   en cas d'égalité, le premier fait rencontré garde l'avantage. */
function preparerFaits(faits: Fait[]): FaitPrepare[] {
  return faits.map((fait) => ({
    fait,
    titre: motsUtiles(fait.titre),
    corps: motsUtiles(`${fait.aRetenir} ${fait.quoi} ${fait.piege}`),
  }));
}

function faitCartePrepare(
  recto: string, verso: string, faits: FaitPrepare[],
): Fait | null {
  const mots = motsUtiles(`${recto} ${verso}`);
  let meilleur: Fait | null = null;
  let meilleurScore = 0;
  let deuxiemeScore = 0;
  for (const { fait: f, titre, corps } of faits) {
    let score = 0;
    for (const m of mots) {
      if (titre.has(m)) score += 3;
      else if (corps.has(m)) score += 1;
    }
    if (score > meilleurScore) {
      deuxiemeScore = meilleurScore;
      meilleurScore = score;
      meilleur = f;
    } else if (score > deuxiemeScore) {
      deuxiemeScore = score;
    }
  }
  return meilleurScore >= 9 && meilleurScore - deuxiemeScore >= 4 ? meilleur : null;
}

export function faitCarte(recto: string, verso: string, faits: Fait[]): Fait | null {
  return faitCartePrepare(recto, verso, preparerFaits(faits));
}

/** Catalogue préparé une fois pour une version des éditions, puis
    partagé par Réviser, l'onglet QCM (groupes par thème), les cartes
    dues, les faiblesses, le plan du jour et les constructions de
    session. Le reconstruire quand le tableau `editions` change suffit
    à invalider l'ancien catalogue. */
export interface IndexCartes {
  cartes: CarteRef[];
  parId: Map<string, CarteRef>;
  /** Fait lié à chaque QCM, clé `édition|qcm`, calculé avec la même
      règle d'appariement que les cartes. */
  faitParQcm: Map<string, string | null>;
  /** Thème de chaque QCM, clé `édition|qcm`, même règle et même seuil
      que themeQcm d'origine. */
  themeParQcm: Map<string, string | null>;
  /** Groupes QCM par thème prêts à afficher, ordre fixe de la
      taxonomie, questions dans l'ordre des éditions. */
  qcmParTheme: GroupeQcmTheme[];
  /** Toutes les QCM dans l'ordre des éditions, partagées par les
      compteurs ratées/dues et les sessions. */
  toutesQcm: Qcm[];
  qcmParId: Map<string, { q: Qcm; edition: Edition }>;
  faitParId: Map<string, { fait: Fait; edition: Edition }>;
}

export function preparerIndexCartes(editions: Edition[]): IndexCartes {
  const cartes: CarteRef[] = [];
  const faitParQcm = new Map<string, string | null>();
  const themeParQcm = new Map<string, string | null>();
  const groupes = new Map<string, Qcm[]>();
  const toutesQcm: Qcm[] = [];
  const qcmParId = new Map<string, { q: Qcm; edition: Edition }>();
  const faitParId = new Map<string, { fait: Fait; edition: Edition }>();
  for (const e of editions) {
    const faits = preparerFaits(e.faits);
    for (const f of e.faits) faitParId.set(f.id, { fait: f, edition: e });
    for (const b of e.revision) {
      for (const c of b.cartes) {
        cartes.push({
          id: `${e.id}|${b.type}|${empreinte(`${c.recto}${c.verso}`)}`,
          editionId: e.id,
          editionTitre: e.titre,
          type: b.type,
          recto: c.recto,
          verso: c.verso,
          faitId: faitCartePrepare(c.recto, c.verso, faits)?.id ?? null,
        });
      }
    }
    for (const q of e.qcm) {
      toutesQcm.push(q);
      qcmParId.set(q.id, { q, edition: e });
      const { faitId, theme } = apparierQcmPrepare(q, faits);
      faitParQcm.set(`${e.id}|${q.id}`, faitId);
      themeParQcm.set(`${e.id}|${q.id}`, theme);
      if (theme) {
        const groupe = groupes.get(theme);
        if (groupe) groupe.push(q);
        else groupes.set(theme, [q]);
      }
    }
  }
  return {
    cartes,
    parId: new Map(cartes.map((c) => [c.id, c])),
    faitParQcm,
    themeParQcm,
    qcmParTheme: THEMES
      .filter((t) => groupes.has(t))
      .map((t) => ({ theme: t, questions: groupes.get(t)! })),
    toutesQcm,
    qcmParId,
    faitParId,
  };
}

export function toutesCartes(editions: Edition[]): CarteRef[] {
  return preparerIndexCartes(editions).cartes;
}

export function appliquerResultatCarte(
  stat: CarteStat | undefined, su: boolean, maintenant = new Date(),
): CarteStat {
  const s: CarteStat = stat
    ? { ...stat }
    : { vues: 0, su: 0, pasEncore: 0, serie: 0, dernierResultat: null, derniereVue: null, prochaineRevision: null };
  s.vues += 1;
  if (su) { s.su += 1; s.serie += 1; s.dernierResultat = 'su'; }
  else { s.pasEncore += 1; s.serie = 0; s.dernierResultat = 'pas-encore'; }
  s.derniereVue = maintenant.toISOString();
  // État FSRS en parallèle, pour le risque d'oubli des statistiques.
  // L'échéance affichée et les sessions gardent les délais ci-dessous.
  s.fsrs = avancerFsrs(s.fsrs, su, maintenant);
  // Pas encore : revient demain. Su : s'espace, 2, 4, 7, 14 puis 30 jours.
  const delais = [2, 4, 7, 14, 30];
  const jours = su ? delais[Math.min(Math.max(s.serie - 1, 0), delais.length - 1)] : 1;
  s.prochaineRevision = new Date(maintenant.getTime() + jours * JOUR).toISOString();
  return s;
}

export function cartesDues(
  editions: Edition[], etat: Etat, maintenant = new Date(), index?: IndexCartes,
): CarteRef[] {
  return (index?.cartes ?? toutesCartes(editions)).filter((c) => {
    const s = etat.cartes[c.id];
    return !!s?.prochaineRevision
      && new Date(s.prochaineRevision).getTime() <= maintenant.getTime();
  });
}

export type ModeCartes = 'jour' | 'periode' | 'type' | 'marques' | 'refaire' | 'cible';

function faitsQcmPrioritaires(
  editions: Edition[], etat: Etat, maintenant: Date, index?: IndexCartes,
): { ratees: Set<string>; dues: Set<string> } {
  const ratees = new Set<string>();
  const dues = new Set<string>();
  for (const e of editions) {
    let faits: FaitPrepare[] | null = null;
    for (const q of e.qcm) {
      const stat = etat.qcm[q.id];
      if (!stat) continue;
      const estRatee = stat.dernierResultat === 'ko';
      const estDueQ = estDue(stat, maintenant);
      if (!estRatee && !estDueQ) continue;
      let faitId: string | null;
      if (index) {
        faitId = index.faitParQcm.get(`${e.id}|${q.id}`) ?? null;
      } else {
        faits ??= preparerFaits(e.faits);
        faitId = faitCartePrepare(q.question, q.explication, faits)?.id ?? null;
      }
      if (!faitId) continue;
      if (estRatee) ratees.add(faitId);
      if (estDueQ) dues.add(faitId);
    }
  }
  return { ratees, dues };
}

/**
 * Sélection d'une session de cartes, sans doublon.
 * Priorité réelle, dans l'ordre : cartes dues et « pas encore », faits
 * liés aux QCM ratées puis dues, faits à revoir, favoris, cartes jamais
 * vues des périodes récentes, puis le reste. Les types sont mélangés
 * (pas plus de 4 cartes du même type si d'autres existent).
 */
export function construireSessionCartes(
  editions: Edition[], etat: Etat,
  options: {
    mode: ModeCartes; editionId?: string | null; type?: string | null;
    ids?: string[]; taille?: number; maintenant?: Date; rnd?: () => number; titre?: string;
    index?: IndexCartes;
  },
): SessionCartes | null {
  const maintenant = options.maintenant ?? new Date();
  const rnd = options.rnd ?? Math.random;
  const taille = options.taille ?? 10;
  const index = options.index ?? preparerIndexCartes(editions);
  const toutes = index.cartes;
  const parId = index.parId;

  if (options.mode === 'refaire' || options.mode === 'cible') {
    const ids = [...new Set(options.ids ?? [])]
      .filter((id) => parId.has(id))
      .slice(0, options.mode === 'cible' ? taille : undefined);
    if (ids.length === 0) return null;
    return {
      titre: options.titre ?? 'Refaire les cartes pas encore sues', ids, index: 0,
      resultats: {}, demarreeLe: maintenant.toISOString(), terminee: false,
    };
  }

  let candidates = toutes;
  let titre = 'Réviser 10 cartes';
  if (options.mode === 'periode') {
    const ed = editions.find((e) => e.id === options.editionId) ?? editionSemaine(editions);
    if (!ed) return null;
    candidates = toutes.filter((c) => c.editionId === ed.id);
    titre = `Réviser · ${ed.titre}`;
  } else if (options.mode === 'type' && options.type) {
    candidates = toutes.filter((c) => c.type === options.type);
    titre = `Réviser · ${options.type}`;
  } else if (options.mode === 'marques') {
    const marques = new Set([...etat.aRevoir, ...etat.favoris]);
    candidates = toutes.filter((c) => c.faitId != null && marques.has(c.faitId));
    titre = 'Réviser · tes faits marqués';
  }
  if (candidates.length === 0) return null;

  const { ratees, dues } = faitsQcmPrioritaires(editions, etat, maintenant, index);
  const rangEdition = new Map(editions.map((e, i) => [e.id, editions.length - i]));
  const score = (c: CarteRef): number => {
    const s = etat.cartes[c.id];
    // À priorité égale, mélange réel des périodes ; légère préférence récente.
    let points = rnd() * 5 + (rangEdition.get(c.editionId) ?? 0) / 100;
    if (s?.prochaineRevision
      && new Date(s.prochaineRevision).getTime() <= maintenant.getTime()) points += 100;
    if (s?.dernierResultat === 'pas-encore') points += 80;
    if (c.faitId && ratees.has(c.faitId)) points += 60;
    if (c.faitId && dues.has(c.faitId)) points += 45;
    if (c.faitId && etat.aRevoir.includes(c.faitId)) points += 55;
    if (c.faitId && etat.favoris.includes(c.faitId)) points += 35;
    if (!s) points += 20;
    return points;
  };
  const triees = melanger(candidates, rnd)
    .map((c) => ({ c, points: score(c) }))
    .sort((a, b) => b.points - a.points)
    .map((x) => x.c);

  // Mélange des types : on évite une session d'un seul type quand la
  // matière permet de varier, sans écarter les cartes prioritaires.
  const choisies: CarteRef[] = [];
  const parType = new Map<string, number>();
  for (const c of triees) {
    if (choisies.length >= taille) break;
    if ((parType.get(c.type) ?? 0) >= 4
      && triees.some((x) => !choisies.includes(x) && (parType.get(x.type) ?? 0) < 4)) {
      continue;
    }
    choisies.push(c);
    parType.set(c.type, (parType.get(c.type) ?? 0) + 1);
  }
  for (const c of triees) {
    if (choisies.length >= Math.min(taille, triees.length)) break;
    if (!choisies.includes(c)) choisies.push(c);
  }
  const ids = [...new Set(melanger(choisies, rnd).map((c) => c.id))];
  if (ids.length === 0) return null;
  return {
    titre, ids, index: 0, resultats: {},
    demarreeLe: maintenant.toISOString(), terminee: false,
  };
}


/* ---------- Coach local : plan du jour et faiblesses ----------
   Pas d'IA, aucun réseau : des règles simples sur la progression locale
   et les fiches vérifiées. Le coach ne diagnostique rien sur une seule
   erreur, et sans données il propose un démarrage honnête. */

export function dateJour(maintenant = new Date()): string {
  const m = `${maintenant.getMonth() + 1}`.padStart(2, '0');
  const j = `${maintenant.getDate()}`.padStart(2, '0');
  return `${maintenant.getFullYear()}-${m}-${j}`;
}

export type TypeEtape = 'cartes' | 'qcm' | 'essentiel' | 'periode' | 'dimanche-faits' | 'dimanche-cartes' | 'dimanche-qcm';

export interface EtapePlan {
  id: string;
  type: TypeEtape;
  titre: string;
  detail: string;
  editionId: string | null;
  faitId: string | null;
}

export function aDesDonnees(etat: Etat): boolean {
  return etat.lus.length > 0 || etat.favoris.length > 0 || etat.aRevoir.length > 0
    || etat.testsTermines > 0
    || Object.keys(etat.qcm).length > 0 || Object.keys(etat.cartes).length > 0;
}

export function estRendezVousDimanche(maintenant = new Date()): boolean {
  const jour = maintenant.getDay();
  return jour === 0 || jour === 1; // dimanche, reprise lundi
}

/** 5 QCM de l'édition, faits lus d'abord, sans doublon. */
export function qcmRendezVousDimanche(
  editions: Edition[], etat: Etat, index?: IndexCartes,
): Qcm[] {
  const semaine = editionSemaine(editions);
  if (!semaine) return [];
  const lus = new Set(etat.lus);
  const liesLus = semaine.qcm.filter((q) => {
    const faitId = index?.faitParQcm.get(`${semaine.id}|${q.id}`);
    return faitId != null && lus.has(faitId);
  });
  const reste = semaine.qcm.filter((q) => !liesLus.includes(q));
  return [...liesLus, ...reste].slice(0, 5);
}

export function construireSessionDimanche(
  editions: Edition[], etat: Etat, index?: IndexCartes,
): SessionQcm | null {
  const semaine = editionSemaine(editions);
  const ids = qcmRendezVousDimanche(editions, etat, index).map((q) => q.id);
  if (!semaine || ids.length === 0) return null;
  return {
    mode: 'semaine', editionId: semaine.id,
    titre: 'Rendez-vous du dimanche · 5 QCM sur les faits lus',
    ids, index: 0, reponses: {}, validees: [],
    demarreeLe: new Date().toISOString(), terminee: false,
    ...serieSession(etat),
  };
}

/**
 * Plan du jour, 3 étapes maximum, dans cet ordre de priorité :
 * cartes dues ou pas encore, QCM ratées ou dues, essentiel de la
 * semaine non lu, période la moins touchée. Sans aucune donnée :
 * essentiel de la semaine puis 10 cartes, aucun faux diagnostic.
 */
export function planDuJour(
  editions: Edition[], etat: Etat, maintenant = new Date(), index?: IndexCartes,
): EtapePlan[] {
  const semaine = editionSemaine(editions);
  if (semaine && estRendezVousDimanche(maintenant)) {
    const nouveaux = semaine.faits.filter((f) => !etat.lus.includes(f.id));
    const duesDimanche = cartesDues(editions, etat, maintenant, index).length;
    const qcm = qcmRendezVousDimanche(editions, etat, index);
    return [
      {
        id: 'dimanche-faits', type: 'dimanche-faits',
        titre: 'Rendez-vous du dimanche · nouveaux faits',
        detail: nouveaux.length > 0
          ? `${nouveaux.length} fait${nouveaux.length > 1 ? 's' : ''} de la semaine à découvrir · proposé, pas obligatoire`
          : 'Tous les faits de la semaine sont lus',
        editionId: semaine.id, faitId: nouveaux[0]?.id ?? null,
      },
      {
        id: 'dimanche-cartes', type: 'dimanche-cartes',
        titre: 'Cartes dues',
        detail: duesDimanche > 0
          ? `${duesDimanche} carte${duesDimanche > 1 ? 's' : ''} due${duesDimanche > 1 ? 's' : ''} aujourd’hui`
          : 'Aucune carte due : 10 cartes pour garder la mémoire chaude',
        editionId: semaine.id, faitId: null,
      },
      {
        id: 'dimanche-qcm', type: 'dimanche-qcm',
        titre: '5 QCM sur les faits lus',
        detail: `${qcm.length} question${qcm.length > 1 ? 's' : ''} de la semaine · reprise lundi sans pénalité, série intacte`,
        editionId: semaine.id, faitId: null,
      },
    ];
  }
  const essentielNonLus = semaine
    ? semaine.essentiel
      .map((e) => faitEssentiel(e.texte, semaine.faits))
      .filter((f): f is Fait => f != null && !etat.lus.includes(f.id))
    : [];
  const etapeEssentiel: EtapePlan | null = essentielNonLus.length > 0 ? {
    id: 'essentiel', type: 'essentiel',
    titre: 'Lire l’essentiel de la semaine',
    detail: `${essentielNonLus.length} fait${essentielNonLus.length > 1 ? 's' : ''} essentiel${essentielNonLus.length > 1 ? 's' : ''} pas encore lu${essentielNonLus.length > 1 ? 's' : ''}`,
    editionId: semaine?.id ?? null, faitId: essentielNonLus[0].id,
  } : null;
  const etapeCartesDemarrage: EtapePlan = {
    id: 'cartes', type: 'cartes', titre: 'Réviser 10 cartes',
    detail: 'Dates, noms, chiffres et pièges mélangés',
    editionId: null, faitId: null,
  };

  if (!aDesDonnees(etat)) {
    return [...(etapeEssentiel ? [etapeEssentiel] : []), etapeCartesDemarrage];
  }

  const etapes: EtapePlan[] = [];
  const dues = cartesDues(editions, etat, maintenant, index).length;
  const pasEncore = Object.values(etat.cartes)
    .filter((c) => c.dernierResultat === 'pas-encore').length;
  if (dues > 0 || pasEncore > 0) {
    etapes.push({
      id: 'cartes', type: 'cartes',
      titre: dues > 0 ? 'Réviser tes cartes dues' : 'Refaire tes cartes pas encore sues',
      detail: [
        dues > 0 ? `${dues} due${dues > 1 ? 's' : ''} aujourd’hui` : null,
        pasEncore > 0 ? `${pasEncore} pas encore sue${pasEncore > 1 ? 's' : ''}` : null,
      ].filter(Boolean).join(' · '),
      editionId: null, faitId: null,
    });
  }
  const ratees = questionsRatees(editions, etat, index).length;
  const qDues = questionsDues(editions, etat, maintenant, index).length;
  if (ratees > 0 || qDues > 0) {
    etapes.push({
      id: 'qcm', type: 'qcm',
      titre: ratees > 0 ? 'Retravailler tes QCM ratées' : 'Revoir tes QCM dues',
      detail: [
        ratees > 0 ? `${ratees} ratée${ratees > 1 ? 's' : ''}` : null,
        qDues > 0 ? `${qDues} due${qDues > 1 ? 's' : ''} aujourd’hui` : null,
      ].filter(Boolean).join(' · '),
      editionId: null, faitId: null,
    });
  }
  if (etapeEssentiel) etapes.push(etapeEssentiel);
  if (etapes.length < 3) {
    const mois = editions.filter((e) => (e.type ?? 'semaine') === 'mois');
    const moinsTouchee = mois
      .map((e) => ({
        e, lus: e.faits.filter((f) => etat.lus.includes(f.id)).length,
      }))
      .filter((x) => x.e.faits.length > 0 && x.lus / x.e.faits.length < 0.5)
      .sort((a, b) => (a.lus / a.e.faits.length) - (b.lus / b.e.faits.length))[0];
    if (moinsTouchee) {
      etapes.push({
        id: `periode:${moinsTouchee.e.id}`, type: 'periode',
        titre: moinsTouchee.lus === 0
          ? `Découvrir ${moinsTouchee.e.titre}` : `Reprendre ${moinsTouchee.e.titre}`,
        detail: `${moinsTouchee.lus}/${moinsTouchee.e.faits.length} faits lus, période la moins touchée`,
        editionId: moinsTouchee.e.id, faitId: null,
      });
    }
  }
  if (etapes.length === 0) etapes.push(etapeCartesDemarrage);
  return etapes.slice(0, 3);
}

export interface Faiblesse {
  id: string;
  dimension: 'theme' | 'domaine' | 'periode' | 'type';
  cle: string;
  phrase: string;
  erreurs: number;
  tentatives: number;
  carteIds: string[];
}

/**
 * Faiblesses réelles, seuils prudents : au moins 3 erreurs, au moins
 * 5 vues et au moins 40 % d'erreurs dans le groupe. Une seule erreur
 * ne donne jamais un diagnostic. Sources : dernier résultat des QCM
 * (reliées au fait seulement si l'appariement est net) et des cartes.
 */
export function faiblesses(editions: Edition[], etat: Etat, index?: IndexCartes): Faiblesse[] {
  interface Agg { erreurs: number; tentatives: number }
  const groupes = new Map<string, Agg & { dimension: Faiblesse['dimension']; cle: string }>();
  const ajouter = (dimension: Faiblesse['dimension'], cle: string, erreur: boolean) => {
    const id = `${dimension}:${cle}`;
    const g = groupes.get(id) ?? { dimension, cle, erreurs: 0, tentatives: 0 };
    g.tentatives += 1;
    if (erreur) g.erreurs += 1;
    groupes.set(id, g);
  };
  const faitParId = new Map(
    editions.flatMap((e) => e.faits.map((f) => [f.id, { fait: f, edition: e }] as const)),
  );
  for (const e of editions) {
    let faits: FaitPrepare[] | null = null;
    for (const q of e.qcm) {
      const stat = etat.qcm[q.id];
      if (!stat || stat.vues === 0 || !stat.dernierResultat) continue;
      let fait: Fait | null;
      if (index) {
        const faitId = index.faitParQcm.get(`${e.id}|${q.id}`) ?? null;
        fait = faitId ? faitParId.get(faitId)?.fait ?? null : null;
      } else {
        faits ??= preparerFaits(e.faits);
        fait = faitCartePrepare(q.question, q.explication, faits);
      }
      if (!fait) continue;
      const erreur = stat.dernierResultat === 'ko';
      ajouter('theme', themeFait(fait.categorie), erreur);
      ajouter('domaine', ZONE_LABEL[fait.zone], erreur);
      ajouter('periode', e.titre, erreur);
    }
  }
  const cartes = index?.cartes ?? toutesCartes(editions);
  for (const c of cartes) {
    const stat = etat.cartes[c.id];
    if (!stat || stat.vues === 0 || !stat.dernierResultat) continue;
    const erreur = stat.dernierResultat === 'pas-encore';
    ajouter('type', c.type, erreur);
    ajouter('periode', c.editionTitre, erreur);
    const lie = c.faitId ? faitParId.get(c.faitId) : undefined;
    if (lie) {
      ajouter('theme', themeFait(lie.fait.categorie), erreur);
      ajouter('domaine', ZONE_LABEL[lie.fait.zone], erreur);
    }
  }

  const correspond = (f: { dimension: Faiblesse['dimension']; cle: string }, c: CarteRef): boolean => {
    if (f.dimension === 'type') return c.type === f.cle;
    if (f.dimension === 'periode') return c.editionTitre === f.cle;
    const lie = c.faitId ? faitParId.get(c.faitId) : undefined;
    if (!lie) return false;
    return f.dimension === 'theme'
      ? themeFait(lie.fait.categorie) === f.cle
      : ZONE_LABEL[lie.fait.zone] === f.cle;
  };

  return [...groupes.values()]
    .filter((g) => g.erreurs >= 3 && g.tentatives >= 5 && g.erreurs / g.tentatives >= 0.4)
    .sort((a, b) => b.erreurs - a.erreurs
      || (b.erreurs / b.tentatives) - (a.erreurs / a.tentatives))
    .slice(0, 3)
    .map((g) => {
      const candidates = cartes.filter((c) => correspond(g, c));
      const rang = (c: CarteRef): number => {
        const s = etat.cartes[c.id];
        if (s?.dernierResultat === 'pas-encore') return 0;
        if (!s) return 1;
        return 2;
      };
      const carteIds = [...candidates]
        .sort((a, b) => rang(a) - rang(b)).slice(0, 10).map((c) => c.id);
      const phrase = g.dimension === 'type'
        ? `${g.cle} : ${g.erreurs} cartes pas encore sues sur ${g.tentatives} vues.`
        : g.dimension === 'periode'
          ? `Tes erreurs se concentrent sur ${g.cle} : ${g.erreurs} sur ${g.tentatives} vues.`
          : g.dimension === 'domaine'
            ? `Tes erreurs se concentrent sur le domaine ${g.cle} : ${g.erreurs} sur ${g.tentatives} vues.`
            : `Tes erreurs se concentrent en ${g.cle} : ${g.erreurs} sur ${g.tentatives} vues.`;
      return {
        id: `${g.dimension}:${g.cle}`, dimension: g.dimension, cle: g.cle,
        phrase, erreurs: g.erreurs, tentatives: g.tentatives, carteIds,
      };
    })
    .filter((f) => f.carteIds.length > 0);
}

/** Migration de l'état local : les anciennes clés sont préservées,
    les nouvelles (cartes, sessionCartes) arrivent vides si absentes. */
export function migrerEtat(brut: unknown): Etat {
  if (!brut || typeof brut !== 'object') return structuredClone(ETAT_VIDE);
  const etat = { ...structuredClone(ETAT_VIDE), ...(brut as Partial<Etat>) };
  if (!etat.cartes || typeof etat.cartes !== 'object') etat.cartes = {};
  if (etat.sessionCartes === undefined) etat.sessionCartes = null;
  if (!etat.planJour || typeof etat.planJour !== 'object'
    || typeof etat.planJour.date !== 'string'
    || !Array.isArray(etat.planJour.faites)) etat.planJour = null;
  if (!etat.rendezVousDimanche || typeof etat.rendezVousDimanche !== 'object'
    || typeof etat.rendezVousDimanche.editionId !== 'string'
    || !Array.isArray(etat.rendezVousDimanche.faites)
    || typeof etat.rendezVousDimanche.commenceLe !== 'string') {
    etat.rendezVousDimanche = null;
  }
  if (!Array.isArray(etat.notificationsVues)) etat.notificationsVues = [];
  if (!Array.isArray(etat.notificationsTelephone)) etat.notificationsTelephone = [];
  // Série QCM : absente des anciennes progressions, elle démarre à
  // zéro sans toucher au reste. Valeurs corrompues ramenées à des
  // entiers positifs, record jamais sous la série en cours.
  const entierPositif = (v: unknown): number =>
    typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0;
  const serieBrute = (etat.serieQcm && typeof etat.serieQcm === 'object')
    ? etat.serieQcm : { actuelle: 0, record: 0 };
  etat.serieQcm = {
    actuelle: entierPositif(serieBrute.actuelle),
    record: Math.max(entierPositif(serieBrute.record), entierPositif(serieBrute.actuelle)),
  };
  if (!Array.isArray(etat.historique)) etat.historique = [];
  etat.historique = etat.historique.filter((e) => e && typeof e === 'object'
    && typeof e.id === 'string' && (e.type === 'qcm' || e.type === 'carte')
    && typeof e.refId === 'string' && typeof e.reussi === 'boolean'
    && typeof e.date === 'string' && !Number.isNaN(new Date(e.date).getTime()));
  if (!Array.isArray(etat.joursActivite)) etat.joursActivite = [];
  etat.joursActivite = [...new Set(etat.joursActivite.filter((j) => typeof j === 'string'))].sort();
  if (!COACHS.some((c) => c.id === etat.coachId)) etat.coachId = COACH_DEFAUT;
  etat.nomUtilisateur = nettoyerNom(etat.nomUtilisateur);
  if (etat.session?.reponses) {
    for (const [id, v] of Object.entries(etat.session.reponses)) {
      if (typeof v === 'number') etat.session.reponses[id] = [v];
    }
  }
  return etat;
}
