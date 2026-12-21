#!/usr/bin/env node
/**
 * Valide les éditions hebdomadaires et régénère public/data/index.json.
 *
 * Ajout d'une édition (chaque dimanche, voir README) :
 *   1. Déposer public/data/editions/AAAA-MM-JJ_JJ.json au format documenté.
 *   2. Lancer `npm run data` : validation + index régénéré.
 *   3. `npm test && npm run build`, puis push et redéploiement.
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const editionsDir = join(root, 'public/data/editions');
const ZONES = ['burkina', 'region', 'international'];
const errors = [];
const err = (m) => errors.push(m);

function checkEdition(ed, file) {
  for (const k of ['id', 'titre', 'debut', 'fin']) {
    if (!ed[k]) err(`${file} : champ « ${k} » manquant`);
  }
  if (!Array.isArray(ed.essentiel) || ed.essentiel.length === 0 || ed.essentiel.length > 10) {
    err(`${file} : essentiel doit contenir 1 à 10 faits`);
  }
  if (!Array.isArray(ed.faits) || ed.faits.length === 0) err(`${file} : aucun fait`);
  if (!Array.isArray(ed.qcm) || ed.qcm.length === 0) err(`${file} : aucun QCM`);
  if (ed.type != null && !['semaine', 'mois', 'majeurs'].includes(ed.type)) {
    err(`${file} : type d'édition inconnu « ${ed.type} »`);
  }
  const ids = new Set();
  for (const f of ed.faits ?? []) {
    if (ids.has(f.id)) err(`${file} : id de fait en double ${f.id}`);
    ids.add(f.id);
    if (!ZONES.includes(f.zone)) err(`${file} : zone inconnue « ${f.zone} » (${f.id})`);
    for (const k of ['titre', 'date', 'lieu', 'quoi', 'pourquoi', 'aRetenir', 'piege']) {
      if (!f[k] || !String(f[k]).trim()) err(`${file} : fait ${f.id}, champ « ${k} » vide`);
    }
    if (!f.source?.nom) err(`${file} : fait ${f.id}, source sans nom`);
    if (f.majeur != null && typeof f.majeur !== 'boolean') {
      err(`${file} : fait ${f.id}, majeur doit être vrai ou faux`);
    }
    if (f.probabilite != null && (f.probabilite < 1 || f.probabilite > 5)) {
      err(`${file} : fait ${f.id}, probabilité hors 1-5`);
    }
  }
  for (const q of ed.qcm ?? []) {
    if (ids.has(q.id)) err(`${file} : id de QCM en double ${q.id}`);
    ids.add(q.id);
    if (!ZONES.includes(q.zone)) err(`${file} : QCM ${q.id}, zone inconnue`);
    if (!q.question?.trim()) err(`${file} : QCM ${q.id}, question vide`);
    if (!Array.isArray(q.propositions) || q.propositions.length !== 4) {
      err(`${file} : QCM ${q.id}, il faut exactement 4 propositions A-D `
        + `(la proposition « Aucune de ces réponses n'est correcte » est ajoutée par l'interface)`);
    }
    if (new Set(q.propositions).size !== q.propositions.length) {
      err(`${file} : QCM ${q.id}, propositions en double`);
    }
    // bonnesReponses : indices triés des propositions justes (0-3).
    // Le nombre de justes varie : 0 (aucune correcte), 1, 2, 3 ou 4
    // (toutes justes). Tableau vide = « Aucune de ces réponses n'est
    // correcte » est la bonne réponse.
    const br = q.bonnesReponses;
    if (!Array.isArray(br) || br.length > 4
      || br.some((v) => !Number.isInteger(v) || v < 0 || v > 3)
      || new Set(br).size !== br.length
      || [...br].sort((a, b) => a - b).join() !== br.join()) {
      err(`${file} : QCM ${q.id}, bonnesReponses invalide (indices 0-3 triés, sans doublon)`);
    }
    if ('bonneReponse' in q) {
      err(`${file} : QCM ${q.id}, ancien champ bonneReponse à migrer en bonnesReponses`);
    }
    if (!q.explication?.trim()) err(`${file} : QCM ${q.id}, explication vide`);
  }
  const questions = (ed.qcm ?? []).map((q) => q.question?.trim().toLowerCase());
  if (new Set(questions).size !== questions.length) {
    err(`${file} : questions QCM en double`);
  }
  // La proposition « aucune » doit être parfois la bonne réponse
  // (environ 15 à 20 % des QCM), jamais décorative ni envahissante.
  // Répartition des cas 0/1/2/3/4 justes : majorité à 1, part réelle
  // à 2 (environ 20-25 %), quelques 3 (environ 8-12 %), au moins une
  // « toutes justes » quand la matière le permet, « aucune » 15-20 %.
  const cas = [0, 0, 0, 0, 0];
  for (const q of ed.qcm ?? []) {
    if (Array.isArray(q.bonnesReponses)) cas[q.bonnesReponses.length] += 1;
  }
  const n = ed.qcm?.length ?? 0;
  const part = (k) => (n ? cas[k] / n : 0);
  if (n >= 10) {
    if (part(0) < 0.08 || part(0) > 0.3) {
      err(`${file} : ${cas[0]} QCM « aucune correcte » sur ${n}, hors règle (environ 15 à 20 %)`);
    }
    if (part(1) < 0.3 || part(1) > 0.75) {
      err(`${file} : ${cas[1]} QCM à 1 juste sur ${n}, la majorité doit rester à 1 juste sans être exclusive`);
    }
    if (part(2) < 0.1 || part(2) > 0.4) {
      err(`${file} : ${cas[2]} QCM à 2 justes sur ${n}, hors règle (environ 20 à 25 %)`);
    }
    if (cas[3] === 0 || part(3) > 0.25) {
      err(`${file} : ${cas[3]} QCM à 3 justes sur ${n}, hors règle (environ 8 à 12 %)`);
    }
    if (cas[4] === 0) {
      err(`${file} : aucun QCM « toutes justes », il en faut au moins un quand la matière le permet`);
    }
  }
  for (const bloc of ed.revision ?? []) {
    if (!bloc.type || !Array.isArray(bloc.cartes)) err(`${file} : bloc de révision invalide`);
    for (const c of bloc.cartes ?? []) {
      if (!c.recto?.trim() || !c.verso?.trim()) err(`${file} : carte de révision incomplète (${bloc.type})`);
    }
  }
}

const files = readdirSync(editionsDir).filter((f) => f.endsWith('.json')).sort();
if (files.length === 0) err('Aucune édition dans public/data/editions/');
const editions = files.map((file) => {
  const ed = JSON.parse(readFileSync(join(editionsDir, file), 'utf8'));
  checkEdition(ed, file);
  return {
    id: ed.id, type: ed.type ?? 'semaine', titre: ed.titre, debut: ed.debut, fin: ed.fin,
    numero: ed.numero ?? null, prototype: !!ed.prototype,
    faits: ed.faits?.length ?? 0, qcm: ed.qcm?.length ?? 0,
    fichier: `/data/editions/${file}`,
  };
}).sort((a, b) => b.debut.localeCompare(a.debut));

const seen = new Set();
for (const e of editions) {
  if (seen.has(e.id)) err(`Édition en double : ${e.id}`);
  seen.add(e.id);
}
// Aucun id de fait ou de QCM en double entre éditions : la progression
// locale et le test cumulatif reposent sur des ids uniques.
const idsGlobaux = new Set();
for (const file of files) {
  const ed = JSON.parse(readFileSync(join(editionsDir, file), 'utf8'));
  for (const item of [...(ed.faits ?? []), ...(ed.qcm ?? [])]) {
    if (idsGlobaux.has(item.id)) err(`Id en double entre éditions : ${item.id}`);
    idsGlobaux.add(item.id);
  }
}

if (errors.length) {
  console.error('Validation des éditions échouée :');
  for (const e of errors) console.error(' -', e);
  process.exit(1);
}

const index = {
  maj: new Date().toISOString(),
  editions,
  totaux: {
    // Un espace « Faits majeurs » de la semaine en cours n'est pas une
    // édition complète : il ne compte pas dans les éditions, mais ses
    // faits et QCM existent déjà et comptent dans les totaux.
    editions: editions.filter((e) => e.type !== 'majeurs').length,
    faitsMajeurs: editions.filter((e) => e.type === 'majeurs').length,
    faits: editions.reduce((a, e) => a + e.faits, 0),
    qcm: editions.reduce((a, e) => a + e.qcm, 0),
  },
};
writeFileSync(join(root, 'public/data/index.json'), JSON.stringify(index, null, 2) + '\n');
console.log(`Index régénéré : ${index.totaux.editions} édition(s), ${index.totaux.faitsMajeurs} espace(s) faits majeurs, ${index.totaux.faits} faits, ${index.totaux.qcm} QCM.`);
