#!/usr/bin/env node
/**
 * Validation des données Actualité Concours, sans dépendance.
 *
 * Usage : npm run validate:data [dossier-editions]
 * Par défaut, lit public/data/editions/. Le dossier optionnel sert à
 * vérifier une copie (par exemple volontairement cassée) sans toucher
 * aux données réelles.
 *
 * Règles (README du dépôt, qui fait foi) :
 * - JSON valides, identifiants de faits et QCM uniques, toutes éditions
 *   confondues.
 * - Chaque QCM : question non vide, exactement 4 propositions A-D
 *   distinctes et non vides. La proposition « Aucune de ces réponses
 *   n'est correcte » est ajoutée par l'interface, elle ne doit donc pas
 *   figurer dans les données. bonnesReponses : indices 0 à 3 triés,
 *   sans doublon, donc 0 à 4 bonnes réponses. Explication non vide, ne
 *   commençant pas par un verdict répété du type « C est juste ».
 * - Chaque fait : titre, date, thème de la taxonomie des 13 thèmes du
 *   README (les anciennes catégories libres sont normalisées comme
 *   dans src/domain/logic.ts, themeFait), fiche non vide.
 * - Totaux recalculés faits/QCM et comptes QCM par thème affichés ; les
 *   QCM n'ont pas de thème propre dans les données, ils sont rattachés
 *   au fait le plus proche de leur édition, comme themeQcm dans
 *   src/domain/logic.ts. La somme des comptes par thème doit égaler
 *   le total des QCM.
 * Échec : code de sortie non nul, messages précis fichier + identifiant.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const editionsDir = process.argv[2]
  ? resolve(process.argv[2])
  : join(root, 'public/data/editions');

const THEMES = [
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
];
const AUCUNE = "Aucune de ces réponses n'est correcte";
const VERDICT = /^[A-D](\s*,\s*[A-D]|\s+et\s+[A-D])*\s+(est|sont)\s+justes?\b/;

const errors = [];
const err = (m) => errors.push(m);
const sansAccents = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const nonVide = (v) => typeof v === 'string' && v.trim().length > 0;

// Normalisation des anciennes catégories libres, même logique que
// themeFait dans src/domain/logic.ts. Renvoie null si le thème
// normalisé sort de la taxonomie des 13 thèmes.
function themeFait(categorie) {
  if (!nonVide(categorie)) return null;
  const c = sansAccents(categorie);
  const exact = THEMES.find((t) => sansAccents(t) === c);
  if (exact) return exact;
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
  return null;
}

const MOTS_VIDES = new Set([
  'avec', 'dans', 'pour', 'plus', 'sont', 'cette', 'leur', 'leurs', 'entre',
  'apres', 'avant', 'chez', 'vers', 'sous', 'sans', 'depuis', 'alors',
  'concours', 'probabilite', 'annonce', 'annoncee', 'confirme', 'confirmee',
]);
function motsUtiles(texte) {
  return new Set(
    sansAccents(texte ?? '').replace(/[^a-z0-9 ]/g, ' ').split(/\s+/)
      .filter((m) => m.length >= 3 && !MOTS_VIDES.has(m)),
  );
}
// Rattachement d'un QCM au thème du fait le plus proche, même logique
// que themeQcm dans src/domain/logic.ts.
function themeQcm(q, edition) {
  const mots = motsUtiles(`${q.question} ${q.explication}`);
  let meilleur = null;
  let meilleurScore = 0;
  for (const f of edition.faits ?? []) {
    const titre = motsUtiles(f.titre);
    const corps = motsUtiles(`${f.aRetenir} ${f.quoi} ${f.piege}`);
    let score = 0;
    for (const m of mots) {
      if (titre.has(m)) score += 3;
      else if (corps.has(m)) score += 1;
    }
    if (score > meilleurScore) { meilleurScore = score; meilleur = f; }
  }
  return meilleur && meilleurScore >= 3 ? themeFait(meilleur.categorie) : null;
}

let files;
try {
  files = readdirSync(editionsDir).filter((f) => f.endsWith('.json')).sort();
} catch {
  console.error(`Dossier d'éditions introuvable : ${editionsDir}`);
  process.exit(1);
}
if (files.length === 0) err(`Aucune édition JSON dans ${editionsDir}`);

const idsGlobaux = new Map();
let totalFaits = 0;
let totalQcm = 0;
const qcmParTheme = new Map(THEMES.map((t) => [t, 0]));

for (const file of files) {
  let ed;
  try {
    ed = JSON.parse(readFileSync(join(editionsDir, file), 'utf8'));
  } catch (e) {
    err(`${file} : JSON invalide (${e.message})`);
    continue;
  }
  if (!Array.isArray(ed.faits)) err(`${file} : champ « faits » absent ou non tableau`);
  if (!Array.isArray(ed.qcm)) err(`${file} : champ « qcm » absent ou non tableau`);

  for (const f of ed.faits ?? []) {
    totalFaits += 1;
    if (!nonVide(f.id)) { err(`${file} : fait sans identifiant`); continue; }
    if (idsGlobaux.has(f.id)) err(`${file} : identifiant en double ${f.id} (déjà dans ${idsGlobaux.get(f.id)})`);
    idsGlobaux.set(f.id, file);
    if (!nonVide(f.titre)) err(`${file} : fait ${f.id}, titre vide`);
    if (!nonVide(f.date) || !/^\d{4}-\d{2}-\d{2}$/.test(f.date.trim())) {
      err(`${file} : fait ${f.id}, date absente ou hors format AAAA-MM-JJ (« ${f.date} »)`);
    }
    if (!themeFait(f.categorie)) {
      err(`${file} : fait ${f.id}, thème « ${f.categorie} » hors des 13 thèmes du README`);
    }
    for (const k of ['quoi', 'pourquoi', 'aRetenir']) {
      if (!nonVide(f[k])) err(`${file} : fait ${f.id}, fiche incomplète, champ « ${k} » vide`);
    }
  }

  for (const q of ed.qcm ?? []) {
    totalQcm += 1;
    if (!nonVide(q.id)) { err(`${file} : QCM sans identifiant`); continue; }
    if (idsGlobaux.has(q.id)) err(`${file} : identifiant en double ${q.id} (déjà dans ${idsGlobaux.get(q.id)})`);
    idsGlobaux.set(q.id, file);
    if (!nonVide(q.question)) err(`${file} : QCM ${q.id}, question vide`);
    if (!Array.isArray(q.propositions) || q.propositions.length !== 4) {
      err(`${file} : QCM ${q.id}, il faut exactement 4 propositions A-D dans les données `
        + `(« ${AUCUNE} » est ajoutée par l'interface)`);
    } else {
      if (q.propositions.some((p) => !nonVide(p))) {
        err(`${file} : QCM ${q.id}, proposition vide`);
      }
      if (new Set(q.propositions.map((p) => String(p).trim())).size !== 4) {
        err(`${file} : QCM ${q.id}, propositions en double`);
      }
      if (q.propositions.some((p) => sansAccents(p).trim() === sansAccents(AUCUNE))) {
        err(`${file} : QCM ${q.id}, « ${AUCUNE} » ne doit pas figurer dans les données, `
          + `l'interface l'ajoute`);
      }
    }
    const br = q.bonnesReponses;
    if (!Array.isArray(br) || br.length > 4
      || br.some((v) => !Number.isInteger(v) || v < 0 || v > 3)
      || new Set(br).size !== br.length
      || [...br].sort((a, b) => a - b).join() !== br.join()) {
      err(`${file} : QCM ${q.id}, bonnesReponses invalide (0 à 4 indices 0-3 triés, sans doublon)`);
    }
    if (!nonVide(q.explication)) {
      err(`${file} : QCM ${q.id}, explication vide`);
    } else if (VERDICT.test(q.explication.trim())) {
      err(`${file} : QCM ${q.id}, explication commençant par un verdict répété `
        + `(« ${q.explication.trim().slice(0, 40)}… »), donner directement la raison`);
    }
    const theme = themeQcm(q, ed);
    if (!theme) {
      err(`${file} : QCM ${q.id}, aucun thème rattachable (fait le plus proche introuvable)`);
    } else {
      qcmParTheme.set(theme, qcmParTheme.get(theme) + 1);
    }
  }
}

const sommeThemes = [...qcmParTheme.values()].reduce((a, b) => a + b, 0);
if (sommeThemes !== totalQcm) {
  err(`Somme des QCM par thème (${sommeThemes}) différente du total QCM (${totalQcm})`);
}

console.log(`Éditions lues : ${files.length}`);
console.log(`Totaux recalculés : ${totalFaits} faits, ${totalQcm} QCM`);
console.log('QCM par thème :');
for (const t of THEMES) console.log(`  ${t} : ${qcmParTheme.get(t)}`);
console.log(`  Somme des thèmes : ${sommeThemes}`);

if (errors.length) {
  console.error(`\nValidation des données échouée (${errors.length} erreur(s)) :`);
  for (const e of errors) console.error(' -', e);
  process.exit(1);
}
console.log('\nValidation des données OK.');
