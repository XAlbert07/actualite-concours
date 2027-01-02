/* Captures + mesures page statistiques, progression simulée sur
   données réelles publiées. Usage : node tools/captures-stats.mjs <url> */
import { chromium } from 'playwright';
import { createEmptyCard, fsrs, Rating } from 'ts-fsrs';
import { mkdirSync } from 'node:fs';

const BASE = process.argv[2] || 'http://localhost:4173';
const SUPABASE = 'https://suyjcqavkuwlmyilgzdb.supabase.co';
const CLE = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InN1eWpjcWF2a3V3bG15aWxnemRiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTgwMDQ3NzAsImV4cCI6MjExMzU4MDc3MH0.A-9isgQ6Ye-4JOPsBT_Q4O-wLWPHiii-p6lzYe4xnMk';

const res = await fetch(
  `${SUPABASE}/rest/v1/version_courante_publique?select=numero,empreinte,charge`,
  { headers: { apikey: CLE, 'Accept-Profile': 'admin_contenu' } });
const [ligne] = await res.json();
const bin = Buffer.from(ligne.charge.charge_gzip_base64, 'base64');
const fichiers = JSON.parse(await new Response(
  new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'))).text());
const index = fichiers['data/index.json'];
const editions = index.editions.map((e) => fichiers[e.fichier.replace(/^\//, '')]);
const faits = editions.flatMap((e) => e.faits);
const qcms = editions.flatMap((e) => e.qcm);
function empreinte(texte) {
  let h = 5381;
  for (let i = 0; i < texte.length; i++) h = ((h << 5) + h + texte.charCodeAt(i)) >>> 0;
  return h.toString(36);
}
const cartes = editions.flatMap((e) => e.revision.flatMap((b) => b.cartes.map((c) => ({
  id: `${e.id}|${b.type}|${empreinte(`${c.recto}${c.verso}`)}`,
}))));
console.log(`publication n°${ligne.numero} : ${faits.length} faits, ${qcms.length} QCM, ${cartes.length} cartes`);

const planificateur = fsrs({ enable_fuzz: false });
function etatFsrs(su, date) {
  const { card } = planificateur.next(createEmptyCard(date), date, su ? Rating.Good : Rating.Again);
  return {
    due: card.due.toISOString(), stability: card.stability, difficulty: card.difficulty,
    scheduledDays: card.scheduled_days, reps: card.reps, lapses: card.lapses,
    learningSteps: card.learning_steps, state: card.state,
    lastReview: card.last_review ? card.last_review.toISOString() : null,
  };
}
const JOUR = 24 * 3600 * 1000;
const maintenant = Date.now();
function etatPlein() {
  const qcm = {};
  qcms.slice(0, 520).forEach((q, i) => {
    const juste = i % 10 < 7;
    qcm[q.id] = {
      vues: 2, ok: juste ? 2 : 0, ko: juste ? 0 : 2, serie: juste ? 2 : 0,
      dernierResultat: juste ? 'ok' : 'ko',
      derniereVue: new Date(maintenant - 2 * JOUR).toISOString(),
      prochaineRevision: new Date(maintenant + (juste ? 5 : -1) * JOUR).toISOString(),
    };
  });
  const cartesEtat = {};
  cartes.slice(0, 620).forEach((c, i) => {
    const date = new Date(maintenant - (i % 45) * JOUR);
    const su = i % 10 < 8;
    cartesEtat[c.id] = {
      vues: 1, su: su ? 1 : 0, pasEncore: su ? 0 : 1, serie: su ? 1 : 0,
      dernierResultat: su ? 'su' : 'pas-encore',
      derniereVue: date.toISOString(),
      prochaineRevision: new Date(maintenant + ((i % 20) - 8) * JOUR).toISOString(),
      fsrs: etatFsrs(su, date),
    };
  });
  return {
    lus: faits.slice(0, 310).map((f) => f.id),
    favoris: faits.slice(0, 12).map((f) => f.id),
    aRevoir: faits.slice(20, 29).map((f) => f.id),
    qcm, cartes: cartesEtat, session: null,
    serieQcm: { actuelle: 6, record: 14 },
    sessionCartes: null, planJour: null, testsTermines: 23,
    derniereEditionVue: null, notificationsVues: [], notificationsTelephone: [],
    coachId: 'robo', nomUtilisateur: 'Albert', joursActivite: [],
  };
}
function etatPeu() {
  const e = etatPlein();
  e.lus = faits.slice(0, 8).map((f) => f.id);
  e.qcm = Object.fromEntries(Object.entries(e.qcm).slice(0, 6));
  e.cartes = Object.fromEntries(Object.entries(e.cartes).slice(0, 4));
  e.serieQcm = { actuelle: 2, record: 2 };
  e.testsTermines = 1;
  return e;
}

mkdirSync('captures-stats', { recursive: true });
const navigateur = await chromium.launch();
async function scenario(nom, etat, viewport) {
  const contexte = await navigateur.newContext({ viewport });
  const page = await contexte.newPage();
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.evaluate((e) => {
    localStorage.setItem('actualite-concours-etat-v1', JSON.stringify(e));
  }, etat);
  await page.reload({ waitUntil: 'networkidle' });
  const ms = await page.evaluate(async () => {
    const bouton = [...document.querySelectorAll('nav.bottom button')]
      .find((b) => b.textContent.includes('Statistiques'));
    const debut = performance.now();
    bouton.click();
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    return performance.now() - debut;
  });
  await page.getByText('Quoi je sais').waitFor();
  const avant = await page.evaluate(() => localStorage.getItem('actualite-concours-etat-v1'));
  await page.screenshot({ path: `captures-stats/${nom}.png`, fullPage: false });
  await page.screenshot({ path: `captures-stats/${nom}-pleine.png`, fullPage: true });
  const texte = await page.locator('main').innerText();
  console.log(`\n=== ${nom} (${viewport.width}x${viewport.height}) clic Statistiques ${ms.toFixed(1)} ms ===`);
  console.log(texte.split('\n').slice(0, 42).join('\n'));
  const apres = JSON.parse(avant);
  const copie = JSON.parse(JSON.stringify(etat));
  delete apres.joursActivite; delete copie.joursActivite; delete apres.planJour; delete copie.planJour; // plan du jour créé par l'accueil, existant
  const cles = Object.keys(copie).filter(
    (k) => JSON.stringify(apres[k]) !== JSON.stringify(copie[k]));
  console.log('progression inchangée après affichage :',
    cles.length === 0, cles.length ? `(clés bougées : ${cles.join(', ')})` : '');
  await contexte.close();
  return ms;
}
await scenario('mobile-plein', etatPlein(), { width: 390, height: 844 });
await scenario('desktop-plein', etatPlein(), { width: 1440, height: 900 });
await scenario('mobile-peu', etatPeu(), { width: 390, height: 844 });
await scenario('mobile-vide', {
  lus: [], favoris: [], aRevoir: [], qcm: {}, cartes: {}, session: null,
  serieQcm: { actuelle: 0, record: 0 }, sessionCartes: null, planJour: null,
  testsTermines: 0, derniereEditionVue: null, notificationsVues: [],
  notificationsTelephone: [], coachId: 'robo', nomUtilisateur: '', joursActivite: [],
}, { width: 390, height: 844 });
await navigateur.close();
