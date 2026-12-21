import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';

function bonnesDe(fichier: string): number[][] {
  const ed = JSON.parse(readFileSync(`public/data/editions/${fichier}`, 'utf8'));
  return ed.qcm.map((q: { bonnesReponses: number[] }) => q.bonnesReponses);
}

async function cocher(page: import('@playwright/test').Page, indices: number[]) {
  if (indices.length === 0) {
    await page.locator('.opt-none').click();
    return;
  }
  for (const i of indices) {
    await page.locator('.opt').filter({
      has: page.locator('.letter', { hasText: 'ABCD'[i] }),
    }).first().click();
  }
}

test.use({ viewport: { width: 390, height: 844 } });

async function pasDeDebordement(page: import('@playwright/test').Page) {
  const deborde = await page.evaluate(() =>
    document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
  expect(deborde).toBe(false);
}

async function aucunMotInterne(page: import('@playwright/test').Page) {
  const texte = await page.evaluate(() => document.body.innerText);
  expect(texte).not.toMatch(/probabilit|prototype|rattrapage/i);
}

test('refonte mobile : essentiel pas à pas, domaines, thèmes, fiche, révision, QCM', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Actualité' })).toBeVisible();
  await expect(page.getByText('20 faits à découvrir')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Commencer la lecture' })).toBeVisible();
  await expect(page.getByText('L’essentiel')).toBeVisible();
  await expect(page.getByText('1/10')).toBeVisible();
  await expect(page.getByText(/Conseil des ministres de l'AES/)).toBeVisible();
  await expect(page.getByText(/Campagne céréalière 2026/)).toHaveCount(0);
  await aucunMotInterne(page);
  await pasDeDebordement(page);
  await page.screenshot({ path: 'captures/refonte-01-accueil.png' });

  for (let i = 0; i < 9; i++) {
    await page.getByRole('button', { name: /Suivant/ }).click();
  }
  await expect(page.getByText('10/10')).toBeVisible();
  await expect(page.getByText(/G20 de Miami/)).toBeVisible();
  await expect(page.getByRole('button', { name: /Suivant/ })).toBeDisabled();
  await page.screenshot({ path: 'captures/refonte-02-essentiel.png' });

  await page.locator('.essentiel-card').click();
  await expect(page.getByText('Ce qui s’est passé')).toBeVisible();
  await aucunMotInterne(page);
  await page.getByRole('button', { name: /Retour/ }).click();
  await expect(page.getByText('L’essentiel')).toBeVisible();

  await page.getByRole('button', { name: 'Actualités', exact: true }).click();
  await expect(page.getByRole('button', { name: /Burkina Faso/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Région \/ AES/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /International/ })).toBeVisible();
  await expect(page.getByText(/CHR de Manga/)).toHaveCount(0);
  await aucunMotInterne(page);
  await pasDeDebordement(page);
  await page.screenshot({ path: 'captures/refonte-03-domaines.png' });

  await page.getByRole('button', { name: /Burkina Faso/ }).click();
  await expect(page.getByRole('heading', { name: 'Agriculture et élevage' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Santé' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Économie et finances' })).toBeVisible();
  await expect(page.getByText(/Monnaie ECO/)).toHaveCount(0);
  await aucunMotInterne(page);
  await pasDeDebordement(page);
  await page.screenshot({ path: 'captures/refonte-04-domaine-burkina.png' });

  await page.getByRole('button', { name: /Tous les domaines/ }).click();
  await page.getByPlaceholder('Rechercher un fait').fill('Manga 167');
  await expect(page.getByText('1 résultat')).toBeVisible();
  await page.getByRole('button', { name: /CHR de Manga/ }).click();
  await expect(page.getByText('Ce qui s’est passé')).toBeVisible();
  await expect(page.getByText('Pourquoi c’est important')).toBeVisible();
  await expect(page.getByText('À retenir', { exact: true })).toBeVisible();
  await expect(page.getByText('Piège possible')).toBeVisible();
  await aucunMotInterne(page);
  await expect(page.getByText(/Retiens d'abord ceci/)).toBeVisible();
  await expect(page.locator('body')).not.toContainText('**');
  await page.getByRole('button', { name: /Favori/ }).click();
  await expect(page.getByRole('button', { name: /Favori/ })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: /À revoir/ }).click();
  await expect(page.getByRole('button', { name: /À revoir/ })).toHaveAttribute('aria-pressed', 'true');
  await pasDeDebordement(page);
  await page.screenshot({ path: 'captures/refonte-05-fiche-fait.png' });

  await page.getByRole('button', { name: 'Fait suivant' }).click();
  await expect(page.getByText(/Fait \d+ sur 10 · Burkina Faso/)).toBeVisible();
  await page.getByRole('button', { name: /Précédent/ }).click();
  await expect(page.getByText(/CHR de Manga officiellement/)).toBeVisible();
  await page.getByRole('button', { name: 'Fait suivant' }).click();
  await expect(page.getByText(/Fait \d+ sur 10 · Burkina Faso/)).toBeVisible();
  await page.getByRole('button', { name: /Retour/ }).click();
  await expect(page.getByText('1 résultat')).toBeVisible();
  await page.getByRole('button', { name: 'Effacer la recherche' }).click();
  await expect(page.getByRole('button', { name: /International/ })).toBeVisible();

  await page.getByRole('button', { name: 'Réviser', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Réviser 10 cartes', exact: true })).toBeVisible();
  await expect(page.getByText(/tes ratées, tes faits à revoir/)).toBeVisible();
  await aucunMotInterne(page);
  await pasDeDebordement(page);
  await page.screenshot({ path: 'captures/refonte-06-revision.png' });

  await page.getByRole('button', { name: 'QCM', exact: true }).click();
  await aucunMotInterne(page);
  await page.getByRole('button', { name: /Test de la semaine/ }).click();
  await expect(page.getByText('Question 1/28')).toBeVisible();
  await expect(page.getByText(/campagne céréalière 2026/)).toBeVisible();
  await expect(page.getByText('Choisis toutes les réponses justes.')).toBeVisible();
  await expect(page.getByText(/bonnes réponses/)).toHaveCount(0);
  // Proposition « aucune correcte » toujours présente, ligne discrète.
  await expect(page.locator('.opt-none')).toContainText(
    "Aucune de ces réponses n'est correcte");
  await page.screenshot({ path: 'captures/qcm-aucune.png' });
  await page.screenshot({ path: 'captures/refonte-07-qcm.png' });
  const bonnes = bonnesDe('2026-12-14_20.json');
  for (let i = 0; i < 28; i++) {
    // Première volontairement incomplète (A seul, il fallait A, B et C).
    await cocher(page, i === 0 ? [0] : bonnes[i]);
    await page.getByRole('button', { name: 'Valider' }).click();
    await expect(page.getByText('Explication')).toBeVisible();
    if (i === 0) await expect(page.getByText(/Réponses justes : A/)).toBeVisible();
    await page.getByRole('button', { name: i === 27 ? 'Voir le bilan' : 'Question suivante' }).click();
  }
  await expect(page.getByText('96 %')).toBeVisible();
  await expect(page.getByText('27 sur 28')).toBeVisible();
  await pasDeDebordement(page);
  await page.screenshot({ path: 'captures/refonte-08-bilan.png' });

  await page.getByRole('button', { name: 'Retravailler les ratées maintenant' }).click();
  await expect(page.getByText('Question 1/1')).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'QCM', exact: true }).click();
  await page.getByRole('button', { name: /Reprendre le test/ }).click();
  await expect(page.getByText('Question 1/1')).toBeVisible();
  await cocher(page, [0, 1, 2]);
  await page.getByRole('button', { name: 'Valider' }).click();
  await expect(page.getByText('Bonne réponse.')).toBeVisible();
  await page.getByRole('button', { name: 'Voir le bilan' }).click();
  await expect(page.getByText('100 %')).toBeVisible();

  await page.getByRole('button', { name: 'Accueil', exact: true }).click();
  await expect(page.getByText('3 faits lus sur 20')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Continuer la lecture' })).toBeVisible();
});

test('fiche allégée ton Nebila : captures céréalière, AES, bas de fiche', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Actualités', exact: true }).click();
  await page.getByPlaceholder('Rechercher un fait').fill('céréalière');
  await page.getByRole('button', { name: /Campagne céréalière/ }).click();
  await expect(page.getByText(/Comprends d'abord le sens des chiffres/)).toBeVisible();
  await expect(page.locator('body')).not.toContainText('**');
  await aucunMotInterne(page);
  await pasDeDebordement(page);
  await page.screenshot({ path: 'captures/fiche-01-cerealiere.png' });

  await page.getByText('Piège possible').scrollIntoViewIfNeeded();
  await expect(page.getByText(/Source : Sidwaya/)).toBeVisible();
  await expect(page.getByText(/Fait \d+ sur 10 · Burkina Faso/)).toBeVisible();
  await pasDeDebordement(page);
  await page.screenshot({ path: 'captures/fiche-03-bas-de-fiche.png' });

  await page.getByRole('button', { name: /Retour/ }).click();
  await page.getByRole('button', { name: 'Effacer la recherche' }).click();
  await page.getByPlaceholder('Rechercher un fait').fill('escalier');
  await expect(page.getByText('1 résultat')).toBeVisible();
  await page.getByRole('button', { name: /Conseil des ministres de l'AES/ }).click();
  await expect(page.getByText(/Imagine un escalier à trois marches/)).toBeVisible();
  await aucunMotInterne(page);
  await pasDeDebordement(page);
  await page.screenshot({ path: 'captures/fiche-02-aes.png' });
});

test('novembre 2026 : périodes précédentes, domaines, thèmes, fiche, QCM', async ({ page }) => {
  await page.goto('/');
  // Accueil inchangé : semaine en cours, pas novembre
  await expect(page.getByText('20 faits à découvrir')).toBeVisible();
  await expect(page.getByText('Novembre 2026')).toHaveCount(0);
  await aucunMotInterne(page);

  await page.getByRole('button', { name: 'Actualités', exact: true }).click();
  await expect(page.getByText('Choisir une période')).toBeVisible();
  await expect(page.getByRole('button', { name: /Novembre 2026/ })).toBeVisible();
  await aucunMotInterne(page);
  await pasDeDebordement(page);
  await page.screenshot({ path: 'captures/nov-01-periodes-precedentes.png' });

  await page.getByRole('button', { name: /Novembre 2026/ }).click();
  await expect(page.getByText('Novembre 2026').first()).toBeVisible();
  await expect(page.getByRole('button', { name: /Burkina Faso/ })).toBeVisible();
  await expect(page.getByText(/Sport/)).toBeVisible();
  await expect(page.getByText(/Culture et société/)).toBeVisible();
  await aucunMotInterne(page);
  await pasDeDebordement(page);
  await page.screenshot({ path: 'captures/nov-02-domaines-themes.png' });

  await page.getByRole('button', { name: /Burkina Faso/ }).click();
  await expect(page.getByRole('heading', { name: 'Sport' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Culture et société' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Science et technologie' })).toBeVisible();
  await page.getByRole('button', { name: /Étalons qualifiés/ }).click();
  await expect(page.getByText(/Les Étalons ont fait le travail/)).toBeVisible();
  await expect(page.locator('body')).not.toContainText('**');
  await aucunMotInterne(page);
  await pasDeDebordement(page);
  await page.screenshot({ path: 'captures/nov-03-fiche-etalons.png' });
  await page.getByRole('button', { name: /Retour/ }).click();
  await page.getByRole('button', { name: /Tous les domaines/ }).click();

  await page.getByRole('button', { name: 'QCM', exact: true }).click();
  await expect(page.getByRole('button', { name: /Test · Novembre 2026/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Test cumulatif/ })).toBeVisible();
  await aucunMotInterne(page);
  await pasDeDebordement(page);
  await page.screenshot({ path: 'captures/nov-04-qcm.png' });

  await page.getByRole('button', { name: /Test · Novembre 2026/ }).click();
  await expect(page.getByText('Question 1/22')).toBeVisible();
  await expect(page.locator('.opt-none')).toBeVisible();
  await page.getByRole('button', { name: /Mettre en pause/ }).click();
  await page.getByRole('button', { name: /Test cumulatif/ }).click();
  await expect(page.getByText('Question 1/20')).toBeVisible();
  await aucunMotInterne(page);
});

test('octobre 2026 : périodes précédentes, domaines, thèmes, fiche, QCM', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('20 faits à découvrir')).toBeVisible();
  await expect(page.getByText('Octobre 2026')).toHaveCount(0);
  await aucunMotInterne(page);

  await page.getByRole('button', { name: 'Actualités', exact: true }).click();
  await expect(page.getByText('Choisir une période')).toBeVisible();
  await expect(page.getByRole('button', { name: /Novembre 2026/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Octobre 2026/ })).toBeVisible();
  await aucunMotInterne(page);
  await pasDeDebordement(page);
  await page.getByRole('button', { name: /Octobre 2026/ }).scrollIntoViewIfNeeded();
  await page.evaluate(() => { const el = document.scrollingElement; if (el) el.scrollTop += 420; });
  await page.screenshot({ path: 'captures/oct-01-periodes-precedentes.png' });

  await page.getByRole('button', { name: /Octobre 2026/ }).click();
  await expect(page.getByText('Octobre 2026').first()).toBeVisible();
  await expect(page.getByRole('button', { name: /Burkina Faso/ })).toBeVisible();
  await expect(page.getByText(/Agriculture et élevage/)).toBeVisible();
  await expect(page.getByText(/Social, emploi et jeunesse/)).toBeVisible();
  await aucunMotInterne(page);
  await pasDeDebordement(page);
  await page.screenshot({ path: 'captures/oct-02-domaines-themes.png' });

  await page.getByRole('button', { name: /Burkina Faso/ }).click();
  await expect(page.getByRole('heading', { name: 'Éducation' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Sport' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Santé' })).toBeVisible();
  await page.getByRole('button', { name: /Pacte NEKRE/ }).click();
  await expect(page.getByText(/NEKRE veut dire/)).toBeVisible();
  await expect(page.locator('body')).not.toContainText('**');
  await aucunMotInterne(page);
  await pasDeDebordement(page);
  await page.screenshot({ path: 'captures/oct-03-fiche-nekre.png' });
  await page.getByRole('button', { name: /Retour/ }).click();
  await page.getByRole('button', { name: /Tous les domaines/ }).click();

  await page.getByRole('button', { name: 'QCM', exact: true }).click();
  await expect(page.getByRole('button', { name: /Test · Octobre 2026/ })).toBeVisible();
  await page.getByRole('button', { name: 'Période suivante' }).click();
  await expect(page.getByRole('button', { name: /Test · Novembre 2026/ })).toBeVisible();
  await page.getByRole('button', { name: 'Période précédente' }).click();
  await expect(page.getByRole('button', { name: /Test · Octobre 2026/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Test cumulatif/ })).toBeVisible();
  await aucunMotInterne(page);
  await pasDeDebordement(page);
  await page.screenshot({ path: 'captures/oct-04-qcm.png' });

  await page.getByRole('button', { name: /Test · Octobre 2026/ }).click();
  await expect(page.getByText('Question 1/24')).toBeVisible();
  await expect(page.locator('.opt-none')).toBeVisible();
  await page.getByRole('button', { name: /Mettre en pause/ }).click();
  await page.getByRole('button', { name: /Test cumulatif/ }).click();
  await expect(page.getByText('Question 1/20')).toBeVisible();
  await aucunMotInterne(page);
});

test('vague juin-septembre 2026 : six périodes précédentes, septembre, fiche, QCM', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('20 faits à découvrir')).toBeVisible();
  await aucunMotInterne(page);

  await page.getByRole('button', { name: 'Actualités', exact: true }).click();
  await expect(page.getByText('Choisir une période')).toBeVisible();
  for (const mois of ['Novembre 2026', 'Octobre 2026', 'Septembre 2026',
    'Août 2026', 'Juillet 2026', 'Juin 2026']) {
    await expect(page.getByRole('button', { name: new RegExp(mois) })).toBeAttached();
  }
  await aucunMotInterne(page);
  await pasDeDebordement(page);
  await page.getByRole('button', { name: /Septembre 2026/ }).scrollIntoViewIfNeeded();
  await page.evaluate(() => { const el = document.scrollingElement; if (el) el.scrollTop -= 320; });
  await page.screenshot({ path: 'captures/vague1-01-periodes-precedentes.png' });

  await page.getByRole('button', { name: /Septembre 2026/ }).click();
  await expect(page.getByText('Septembre 2026').first()).toBeVisible();
  await expect(page.getByRole('button', { name: /Burkina Faso/ })).toBeVisible();
  await expect(page.getByText(/Politique et institutions/).first()).toBeVisible();
  await expect(page.getByText(/Économie et finances/).first()).toBeVisible();
  await aucunMotInterne(page);
  await pasDeDebordement(page);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: 'captures/vague1-02-septembre-domaines.png' });

  await page.getByRole('button', { name: /Burkina Faso/ }).click();
  await expect(page.getByRole('heading', { name: 'Économie et finances' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Sport' })).toBeVisible();
  await page.getByRole('button', { name: /RAFFINOR-BF/ }).click();
  await expect(page.getByText('Ce qui s’est passé')).toBeVisible();
  await expect(page.locator('body')).not.toContainText('**');
  await aucunMotInterne(page);
  await pasDeDebordement(page);
  await page.screenshot({ path: 'captures/vague1-03-fiche-raffinor.png' });
  await page.getByRole('button', { name: /Retour/ }).click();
  await page.getByRole('button', { name: /Tous les domaines/ }).click();

  await page.getByRole('button', { name: 'QCM', exact: true }).click();
  await expect(page.getByRole('button', { name: /Test · Septembre 2026/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Test cumulatif/ })).toBeVisible();
  await aucunMotInterne(page);
  await pasDeDebordement(page);
  await page.screenshot({ path: 'captures/vague1-04-qcm.png' });

  await page.getByRole('button', { name: /Test · Septembre 2026/ }).click();
  await expect(page.getByText('Question 1/28')).toBeVisible();
  await expect(page.getByText('Choisis toutes les réponses justes.')).toBeVisible();
  await expect(page.locator('.opt-none')).toContainText(
    "Aucune de ces réponses n'est correcte");
  // Exclusivité de « aucune » : elle déselectionne A-D, et inversement.
  const optA = page.locator('.opt').filter({
    has: page.locator('.letter', { hasText: 'A' }) }).first();
  const optB = page.locator('.opt').filter({
    has: page.locator('.letter', { hasText: 'B' }) }).first();
  await optA.click();
  await expect(optA).toHaveAttribute('aria-pressed', 'true');
  await page.locator('.opt-none').click();
  await expect(optA).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('.opt-none')).toHaveAttribute('aria-pressed', 'true');
  await optB.click();
  await expect(page.locator('.opt-none')).toHaveAttribute('aria-pressed', 'false');
  await optA.click();
  await expect(optA).toHaveAttribute('aria-pressed', 'true');
  await expect(optB).toHaveAttribute('aria-pressed', 'true');
  await aucunMotInterne(page);
  await pasDeDebordement(page);
  await page.screenshot({ path: 'captures/vague1-05-qcm-multi.png' });
  await page.getByRole('button', { name: 'Valider' }).click();
  await expect(page.getByText('Bonne réponse.')).toBeVisible();
  await expect(page.getByText(/A et B sont justes/)).toBeVisible();
  await page.screenshot({ path: 'captures/vague1-06-verdict-multi.png' });
  await page.getByRole('button', { name: /Mettre en pause/ }).click();
  await page.getByRole('button', { name: /Test cumulatif/ }).click();
  await expect(page.getByText('Question 1/20')).toBeVisible();
  await aucunMotInterne(page);
  await pasDeDebordement(page);
});

test('vague février-mai 2026 : dix périodes précédentes, mai, fiche, QCM', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('20 faits à découvrir')).toBeVisible();
  await aucunMotInterne(page);

  await page.getByRole('button', { name: 'Actualités', exact: true }).click();
  await expect(page.getByText('Choisir une période')).toBeVisible();
  for (const mois of ['Novembre 2026', 'Octobre 2026', 'Septembre 2026',
    'Août 2026', 'Juillet 2026', 'Juin 2026', 'Mai 2026', 'Avril 2026',
    'Mars 2026', 'Février 2026']) {
    await expect(page.getByRole('button', { name: new RegExp(mois) })).toBeAttached();
  }
  await aucunMotInterne(page);
  await pasDeDebordement(page);
  await page.getByRole('button', { name: /Février 2026/ }).scrollIntoViewIfNeeded();
  await page.evaluate(() => { const el = document.scrollingElement; if (el) el.scrollTop -= 180; });
  await page.screenshot({ path: 'captures/vague2-01-periodes-precedentes.png' });
  await page.getByRole('button', { name: /Mai 2026/ }).scrollIntoViewIfNeeded();

  await page.getByRole('button', { name: /Mai 2026/ }).click();
  await expect(page.getByText('Mai 2026').first()).toBeVisible();
  await expect(page.getByRole('button', { name: /Burkina Faso/ })).toBeVisible();
  await expect(page.getByText(/Économie et finances/).first()).toBeVisible();
  await expect(page.getByText(/Culture et société/).first()).toBeVisible();
  await aucunMotInterne(page);
  await pasDeDebordement(page);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: 'captures/vague2-02-mai-domaines.png' });

  await page.getByRole('button', { name: /Burkina Faso/ }).click();
  await expect(page.getByRole('heading', { name: 'Économie et finances' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Sport' })).toBeVisible();
  await page.getByRole('button', { name: /Diaspora Bonds/ }).click();
  await expect(page.getByText('Ce qui s’est passé')).toBeVisible();
  await expect(page.locator('body')).not.toContainText('**');
  await aucunMotInterne(page);
  await pasDeDebordement(page);
  await page.screenshot({ path: 'captures/vague2-03-fiche-diaspora-bonds.png' });
  await page.getByRole('button', { name: /Retour/ }).click();
  await page.getByRole('button', { name: /Tous les domaines/ }).click();

  await page.getByRole('button', { name: 'QCM', exact: true }).click();
  await expect(page.getByRole('button', { name: /Test · Mai 2026/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Test cumulatif/ })).toBeVisible();
  await page.getByRole('button', { name: /Test · Mai 2026/ }).click();
  await expect(page.getByText('Question 1/31')).toBeVisible();
  await expect(page.getByText('Choisis toutes les réponses justes.')).toBeVisible();
  await expect(page.locator('.opt-none')).toContainText(
    "Aucune de ces réponses n'est correcte");
  await cocher(page, bonnesDe('2026-05.json')[0]);
  await aucunMotInterne(page);
  await pasDeDebordement(page);
  await page.screenshot({ path: 'captures/vague2-04-qcm-multi.png' });
  await page.getByRole('button', { name: 'Valider' }).click();
  await expect(page.getByText('Bonne réponse.')).toBeVisible();
  await page.getByRole('button', { name: /Mettre en pause/ }).click();
  await page.getByRole('button', { name: /Test cumulatif/ }).click();
  await expect(page.getByText('Question 1/20')).toBeVisible();
  await aucunMotInterne(page);
  await pasDeDebordement(page);
});

test('vague octobre 2025-janvier 2026 : quatorze périodes précédentes, janvier, fiche, QCM', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('20 faits à découvrir')).toBeVisible();
  await aucunMotInterne(page);

  await page.getByRole('button', { name: 'Actualités', exact: true }).click();
  await expect(page.getByText('Choisir une période')).toBeVisible();
  for (const mois of ['Novembre 2026', 'Février 2026', 'Janvier 2026',
    'Décembre 2025', 'Novembre 2025', 'Octobre 2025']) {
    await expect(page.getByRole('button', { name: new RegExp(mois) })).toBeAttached();
  }
  await aucunMotInterne(page);
  await pasDeDebordement(page);
  await page.getByRole('button', { name: /Octobre 2025/ }).scrollIntoViewIfNeeded();
  await page.evaluate(() => { const el = document.scrollingElement; if (el) el.scrollTop -= 180; });
  await page.screenshot({ path: 'captures/vague3-01-periodes-precedentes.png' });

  await page.getByRole('button', { name: /Janvier 2026/ }).scrollIntoViewIfNeeded();
  await page.getByRole('button', { name: /Janvier 2026/ }).click();
  await expect(page.getByText('Janvier 2026').first()).toBeVisible();
  await expect(page.getByRole('button', { name: /Burkina Faso/ })).toBeVisible();
  await aucunMotInterne(page);
  await pasDeDebordement(page);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: 'captures/vague3-02-janvier-domaines.png' });

  await page.getByRole('button', { name: /Burkina Faso/ }).click();
  await page.getByRole('button', { name: /Dissolution des partis/ }).click();
  await expect(page.getByText('Ce qui s’est passé')).toBeVisible();
  await expect(page.locator('body')).not.toContainText('**');
  await aucunMotInterne(page);
  await pasDeDebordement(page);
  await page.screenshot({ path: 'captures/vague3-03-fiche-dissolution-partis.png' });
  await page.getByRole('button', { name: /Retour/ }).click();
  await page.getByRole('button', { name: /Tous les domaines/ }).click();

  await page.getByRole('button', { name: 'QCM', exact: true }).click();
  await expect(page.getByRole('button', { name: /Test · Janvier 2026/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Test cumulatif/ })).toBeVisible();
  await page.getByRole('button', { name: /Test · Janvier 2026/ }).click();
  await expect(page.getByText('Question 1/28')).toBeVisible();
  await expect(page.getByText('Choisis toutes les réponses justes.')).toBeVisible();
  await expect(page.locator('.opt-none')).toContainText(
    "Aucune de ces réponses n'est correcte");
  await cocher(page, bonnesDe('2026-01.json')[0]);
  await aucunMotInterne(page);
  await pasDeDebordement(page);
  await page.screenshot({ path: 'captures/vague3-04-qcm-multi.png' });
  await page.getByRole('button', { name: 'Valider' }).click();
  await expect(page.getByText('Bonne réponse.')).toBeVisible();
  await page.getByRole('button', { name: /Mettre en pause/ }).click();
  await page.getByRole('button', { name: /Test cumulatif/ }).click();
  await expect(page.getByText('Question 1/20')).toBeVisible();
  await aucunMotInterne(page);
  await pasDeDebordement(page);
});

test('vague juin-septembre 2025 : dix-huit périodes précédentes, septembre, fiche, QCM', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('20 faits à découvrir')).toBeVisible();
  await aucunMotInterne(page);

  await page.getByRole('button', { name: 'Actualités', exact: true }).click();
  await expect(page.getByText('Choisir une période')).toBeVisible();
  for (const mois of ['Novembre 2026', 'Octobre 2025', 'Septembre 2025',
    'Août 2025', 'Juillet 2025', 'Juin 2025']) {
    await expect(page.getByRole('button', { name: new RegExp(mois) })).toBeAttached();
  }
  await aucunMotInterne(page);
  await pasDeDebordement(page);
  await page.getByRole('button', { name: /Juin 2025/ }).scrollIntoViewIfNeeded();
  await page.evaluate(() => { const el = document.scrollingElement; if (el) el.scrollTop -= 180; });
  await page.screenshot({ path: 'captures/vague4-01-periodes-precedentes.png' });

  await page.getByRole('button', { name: /Septembre 2025/ }).scrollIntoViewIfNeeded();
  await page.getByRole('button', { name: /Septembre 2025/ }).click();
  await expect(page.getByText('Septembre 2025').first()).toBeVisible();
  await expect(page.getByRole('button', { name: /Burkina Faso/ })).toBeVisible();
  await aucunMotInterne(page);
  await pasDeDebordement(page);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: 'captures/vague4-02-septembre-domaines.png' });

  await page.getByRole('button', { name: /Burkina Faso/ }).click();
  await page.getByRole('button', { name: /Nouveau Code des personnes/ }).click();
  await expect(page.getByText('Ce qui s’est passé')).toBeVisible();
  await expect(page.locator('body')).not.toContainText('**');
  await aucunMotInterne(page);
  await pasDeDebordement(page);
  await page.screenshot({ path: 'captures/vague4-03-fiche-code-famille.png' });
  await page.getByRole('button', { name: /Retour/ }).click();
  await page.getByRole('button', { name: /Tous les domaines/ }).click();

  await page.getByRole('button', { name: 'QCM', exact: true }).click();
  await expect(page.getByRole('button', { name: /Test · Septembre 2025/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Test cumulatif/ })).toBeVisible();
  await page.getByRole('button', { name: /Test · Septembre 2025/ }).click();
  await expect(page.getByText('Question 1/29')).toBeVisible();
  await expect(page.getByText('Choisis toutes les réponses justes.')).toBeVisible();
  await expect(page.locator('.opt-none')).toContainText(
    "Aucune de ces réponses n'est correcte");
  await cocher(page, bonnesDe('2025-09.json')[0]);
  await aucunMotInterne(page);
  await pasDeDebordement(page);
  await page.screenshot({ path: 'captures/vague4-04-qcm-multi.png' });
  await page.getByRole('button', { name: 'Valider' }).click();
  await expect(page.getByText('Bonne réponse.')).toBeVisible();
  await page.getByRole('button', { name: /Mettre en pause/ }).click();
  await page.getByRole('button', { name: /Test cumulatif/ }).click();
  await expect(page.getByText('Question 1/20')).toBeVisible();
  await aucunMotInterne(page);
  await pasDeDebordement(page);
});

test('vague février-mai 2025 : vingt-deux périodes précédentes, mai, fiche, QCM', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('20 faits à découvrir')).toBeVisible();
  await aucunMotInterne(page);

  await page.getByRole('button', { name: 'Actualités', exact: true }).click();
  await expect(page.getByText('Choisir une période')).toBeVisible();
  for (const mois of ['Novembre 2026', 'Juin 2025', 'Mai 2025',
    'Avril 2025', 'Mars 2025', 'Février 2025']) {
    await expect(page.getByRole('button', { name: new RegExp(mois) })).toBeAttached();
  }
  await aucunMotInterne(page);
  await pasDeDebordement(page);
  await page.getByRole('button', { name: /Février 2025/ }).scrollIntoViewIfNeeded();
  await page.evaluate(() => { const el = document.scrollingElement; if (el) el.scrollTop -= 40; });
  await page.screenshot({ path: 'captures/vague5-01-periodes-precedentes.png' });

  await page.getByRole('button', { name: /Mai 2025/ }).scrollIntoViewIfNeeded();
  await page.getByRole('button', { name: /Mai 2025/ }).click();
  await expect(page.getByText('Mai 2025').first()).toBeVisible();
  await expect(page.getByRole('button', { name: /Burkina Faso/ })).toBeVisible();
  await aucunMotInterne(page);
  await pasDeDebordement(page);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: 'captures/vague5-02-mai-domaines.png' });

  await page.getByRole('button', { name: /Burkina Faso/ }).click();
  await page.getByRole('button', { name: /Mausolée Thomas Sankara/ }).click();
  await expect(page.getByText('Ce qui s’est passé')).toBeVisible();
  await expect(page.locator('body')).not.toContainText('**');
  await aucunMotInterne(page);
  await pasDeDebordement(page);
  await page.screenshot({ path: 'captures/vague5-03-fiche-mausolee-sankara.png' });
  await page.getByRole('button', { name: /Retour/ }).click();
  await page.getByRole('button', { name: /Tous les domaines/ }).click();

  await page.getByRole('button', { name: 'QCM', exact: true }).click();
  await expect(page.getByRole('button', { name: /Test · Mai 2025/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Test cumulatif/ })).toBeVisible();
  await page.getByRole('button', { name: /Test · Mai 2025/ }).click();
  await expect(page.getByText('Question 1/30')).toBeVisible();
  await expect(page.getByText('Choisis toutes les réponses justes.')).toBeVisible();
  await expect(page.locator('.opt-none')).toContainText(
    "Aucune de ces réponses n'est correcte");
  await cocher(page, bonnesDe('2025-05.json')[0]);
  await aucunMotInterne(page);
  await pasDeDebordement(page);
  await page.screenshot({ path: 'captures/vague5-04-qcm-multi.png' });
  await page.getByRole('button', { name: 'Valider' }).click();
  await expect(page.getByText('Bonne réponse.')).toBeVisible();
  await page.getByRole('button', { name: /Mettre en pause/ }).click();
  await page.getByRole('button', { name: /Test cumulatif/ }).click();
  await expect(page.getByText('Question 1/20')).toBeVisible();
  await aucunMotInterne(page);
  await pasDeDebordement(page);
});

test('janvier 2025, dernier mois : vingt-trois périodes précédentes, domaines, fiche, QCM', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('20 faits à découvrir')).toBeVisible();
  await aucunMotInterne(page);

  await page.getByRole('button', { name: 'Actualités', exact: true }).click();
  await expect(page.getByText('Choisir une période')).toBeVisible();
  for (const mois of ['Novembre 2026', 'Février 2025', 'Janvier 2025']) {
    await expect(page.getByRole('button', { name: new RegExp(mois) })).toBeAttached();
  }
  await aucunMotInterne(page);
  await pasDeDebordement(page);
  await page.getByRole('button', { name: /Janvier 2025/ }).scrollIntoViewIfNeeded();
  await page.evaluate(() => { const el = document.scrollingElement; if (el) el.scrollTop -= 40; });
  await page.screenshot({ path: 'captures/final-01-periodes-precedentes.png' });

  await page.getByRole('button', { name: /Janvier 2025/ }).scrollIntoViewIfNeeded();
  await page.getByRole('button', { name: /Janvier 2025/ }).click();
  await expect(page.getByText('Janvier 2025').first()).toBeVisible();
  await expect(page.getByRole('button', { name: /Burkina Faso/ })).toBeVisible();
  await aucunMotInterne(page);
  await pasDeDebordement(page);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: 'captures/final-02-janvier-domaines.png' });

  await page.getByRole('button', { name: /Burkina Faso/ }).click();
  await page.getByRole('button', { name: /Fièvre typhoïde/ }).click();
  await expect(page.getByText('Ce qui s’est passé')).toBeVisible();
  await expect(page.locator('body')).not.toContainText('**');
  await aucunMotInterne(page);
  await pasDeDebordement(page);
  await page.screenshot({ path: 'captures/final-03-fiche-typhoide.png' });
  await page.getByRole('button', { name: /Retour/ }).click();
  await page.getByRole('button', { name: /Tous les domaines/ }).click();

  await page.getByRole('button', { name: 'QCM', exact: true }).click();
  await expect(page.getByRole('button', { name: /Test · Janvier 2025/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Test cumulatif/ })).toBeVisible();
  await page.getByRole('button', { name: /Test · Janvier 2025/ }).click();
  await expect(page.getByText('Question 1/30')).toBeVisible();
  await expect(page.getByText('Choisis toutes les réponses justes.')).toBeVisible();
  await expect(page.locator('.opt-none')).toContainText(
    "Aucune de ces réponses n'est correcte");
  await cocher(page, bonnesDe('2025-01.json')[0]);
  await aucunMotInterne(page);
  await pasDeDebordement(page);
  await page.screenshot({ path: 'captures/final-04-qcm-multi.png' });
  await page.getByRole('button', { name: 'Valider' }).click();
  await expect(page.getByText('Bonne réponse.')).toBeVisible();
  await page.getByRole('button', { name: /Mettre en pause/ }).click();
  await page.getByRole('button', { name: /Test cumulatif/ }).click();
  await expect(page.getByText('Question 1/20')).toBeVisible();
  await aucunMotInterne(page);
  await pasDeDebordement(page);
});

test('période cliquée en bas de liste : arrivée en haut, mois toujours visible', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Actualités', exact: true }).click();

  // Descendre tout en bas des périodes précédentes, cliquer janvier 2025.
  const janvier = page.getByRole('button', { name: /Janvier 2025/ });
  await janvier.scrollIntoViewIfNeeded();
  const avant = await page.evaluate(() => window.scrollY);
  expect(avant).toBeGreaterThan(800);
  await janvier.click();

  // Arrivée immédiate en haut : titre de la période visible sans remonter.
  await expect(page.locator('.periode-title')).toHaveText('Janvier 2025');
  const arrivee = await page.evaluate(() => {
    const r = document.querySelector('.periode-title')!.getBoundingClientRect();
    return { scrollY: window.scrollY, top: r.top, bottom: r.bottom };
  });
  expect(arrivee.scrollY).toBeLessThan(5);
  expect(arrivee.top).toBeGreaterThanOrEqual(0);
  expect(arrivee.bottom).toBeLessThan(844);
  await aucunMotInterne(page);
  await pasDeDebordement(page);
  await page.screenshot({ path: 'captures/ajust-periode-01-arrivee-haut.png' });

  // Défiler dans la période : le mois reste visible en haut de l'écran.
  await page.evaluate(() => window.scrollTo(0, 900));
  await page.waitForTimeout(150);
  const defile = await page.evaluate(() => {
    const r = document.querySelector('.periode-head-collant')!.getBoundingClientRect();
    return { top: r.top, bottom: r.bottom };
  });
  expect(defile.top).toBeLessThanOrEqual(1);
  expect(defile.bottom).toBeGreaterThan(30);
  await expect(page.locator('.periode-title')).toHaveText('Janvier 2025');
  await pasDeDebordement(page);
  await page.screenshot({ path: 'captures/ajust-periode-02-defile-mois-visible.png' });

  // Entrer dans un domaine depuis le bas : arrivée en haut, mois toujours là.
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.getByRole('button', { name: /Burkina Faso/ }).click();
  const domaine = await page.evaluate(() => window.scrollY);
  expect(domaine).toBeLessThan(5);
  await expect(page.locator('.periode-title')).toHaveText('Janvier 2025');
  await page.evaluate(() => window.scrollTo(0, 700));
  await page.waitForTimeout(150);
  const defileDomaine = await page.evaluate(() => {
    const r = document.querySelector('.periode-head-collant')!.getBoundingClientRect();
    return { top: r.top, bottom: r.bottom };
  });
  expect(defileDomaine.top).toBeLessThanOrEqual(1);
  expect(defileDomaine.bottom).toBeGreaterThan(30);
  await pasDeDebordement(page);
  await page.screenshot({ path: 'captures/ajust-periode-03-domaine-defile.png' });

  // Ouvrir une fiche depuis le bas du domaine, revenir : on retrouve sa place.
  const fait = page.locator('.fait-row').last();
  await fait.scrollIntoViewIfNeeded();
  const positionAvant = await page.evaluate(() => window.scrollY);
  await fait.click();
  await expect(page.getByText('Ce qui s’est passé')).toBeVisible();
  await page.getByRole('button', { name: /Retour/ }).click();
  await page.waitForTimeout(200);
  const positionApres = await page.evaluate(() => window.scrollY);
  expect(Math.abs(positionApres - positionAvant)).toBeLessThan(80);
  await expect(page.locator('.periode-title')).toHaveText('Janvier 2025');

  // Retour à tous les domaines : en haut, période visible.
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.getByRole('button', { name: /Tous les domaines/ }).click();
  const retour = await page.evaluate(() => window.scrollY);
  expect(retour).toBeLessThan(5);
  await expect(page.locator('.periode-title')).toHaveText('Janvier 2025');
  await aucunMotInterne(page);
  await pasDeDebordement(page);
});

test('bouton période actif visible : juin 2026 cliqué ne reste plus silencieux', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Actualités', exact: true }).click();
  await expect(page.getByText('Choisir une période')).toBeVisible();

  // Au départ, un seul bouton actif : la semaine en cours, reconnaissable.
  await expect(page.locator('.periode-row.on')).toHaveCount(1);
  await expect(page.locator('.periode-row.on')).toContainText('Semaine du 14 au 20 décembre 2026');
  await expect(page.locator('.periode-row.on')).toContainText('Période affichée');
  await expect(page.locator('.periode-row.on .periode-check')).toBeVisible();

  // Cliquer juin 2026 dans la liste : actif tout de suite, arrivée en haut.
  const juin = page.locator('.periode-row', { hasText: 'Juin 2026' });
  await juin.scrollIntoViewIfNeeded();
  await expect(juin).toHaveAttribute('aria-pressed', 'false');
  await juin.click();
  await expect(page.locator('.periode-title')).toHaveText('Juin 2026');
  expect(await page.evaluate(() => window.scrollY)).toBeLessThan(5);

  // Redescendre à la liste : juin 2026 est toujours là, visiblement actif.
  await juin.scrollIntoViewIfNeeded();
  await expect(juin).toHaveClass(/(^|\s)on(\s|$)/);
  await expect(juin).toHaveAttribute('aria-pressed', 'true');
  await expect(juin).toHaveAttribute('aria-current', 'true');
  await expect(juin).toContainText('Période affichée');
  await expect(juin.locator('.periode-check')).toBeVisible();
  await expect(page.locator('.periode-row.on')).toHaveCount(1);
  const fond = await juin.evaluate((el) => getComputedStyle(el).backgroundImage);
  expect(fond).toContain('linear-gradient');
  await aucunMotInterne(page);
  await pasDeDebordement(page);
  await page.screenshot({ path: 'captures/ajust-periode-04-juin-actif.png' });

  // Cliquer un autre mois : l'actif se déplace, toujours un seul.
  const mai = page.locator('.periode-row', { hasText: 'Mai 2026' });
  await mai.scrollIntoViewIfNeeded();
  await mai.click();
  await expect(page.locator('.periode-title')).toHaveText('Mai 2026');
  expect(await page.evaluate(() => window.scrollY)).toBeLessThan(5);
  await mai.scrollIntoViewIfNeeded();
  await expect(mai).toHaveClass(/(^|\s)on(\s|$)/);
  await expect(mai).toHaveAttribute('aria-pressed', 'true');
  await expect(juin).not.toHaveClass(/(^|\s)on(\s|$)/);
  await expect(juin).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('.periode-row.on')).toHaveCount(1);
  await pasDeDebordement(page);
  await page.screenshot({ path: 'captures/ajust-periode-05-mai-actif.png' });

  // Défiler dans la période : le mois reste collé en haut.
  await page.evaluate(() => window.scrollTo(0, 900));
  await page.waitForTimeout(150);
  const collant = await page.evaluate(() => {
    const r = document.querySelector('.periode-head-collant')!.getBoundingClientRect();
    return { top: r.top, bottom: r.bottom };
  });
  expect(collant.top).toBeLessThanOrEqual(1);
  expect(collant.bottom).toBeGreaterThan(30);
  await expect(page.locator('.periode-title')).toHaveText('Mai 2026');
  await aucunMotInterne(page);
  await pasDeDebordement(page);
  await page.screenshot({ path: 'captures/ajust-periode-06-defile-mois-visible.png' });
});


test('maquette Réviser : 10 cartes, Je sais / Pas encore, bilan, refaire, modes', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Commencer la lecture' }))
    .toBeVisible({ timeout: 20_000 });
  await page.getByRole('button', { name: 'Réviser', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Réviser 10 cartes', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Réviser' })).toBeVisible();
  await expect(page.getByText(/10 cartes choisies pour toi/)).toBeVisible();
  await expect(page.getByText('Choisir autrement')).toBeVisible();
  await expect(page.getByRole('button', { name: /Dates à retenir/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Pièges et confusions/ })).toBeVisible();
  await expect(page.getByText('Réviser une période')).toBeVisible();
  await aucunMotInterne(page);
  await pasDeDebordement(page);
  await page.screenshot({ path: 'captures/reviser-maquette-01-accueil.png' });

  // Session du jour : carte une à la fois, type et période visibles.
  await page.getByRole('button', { name: 'Réviser 10 cartes', exact: true }).click();
  await expect(page.getByText('Carte 1/10')).toBeVisible();
  await expect(page.locator('.flash-type')).toContainText(/Dates|Noms|Chiffres|Pièges/);
  await expect(page.getByText(/Réponds dans ta tête/)).toBeVisible();
  await aucunMotInterne(page);
  await pasDeDebordement(page);
  await page.screenshot({ path: 'captures/reviser-maquette-02-carte.png' });

  // Révélation puis grands boutons Je sais / Pas encore.
  await page.getByRole('button', { name: 'Révéler la réponse' }).click();
  await expect(page.locator('.flash-verso')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Pas encore', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Je sais', exact: true })).toBeVisible();
  await pasDeDebordement(page);
  await page.screenshot({ path: 'captures/reviser-maquette-03-revelee.png' });

  // 3 pas encore, 7 je sais, jusqu'au bilan.
  for (let i = 0; i < 10; i++) {
    if (i > 0) await page.getByRole('button', { name: 'Révéler la réponse' }).click();
    await page.getByRole('button', {
      name: i < 3 ? 'Pas encore' : 'Je sais', exact: true,
    }).click();
  }
  await expect(page.getByText('Je sais : 7')).toBeVisible();
  await expect(page.getByText('Pas encore : 3')).toBeVisible();
  await expect(page.getByText('À retravailler')).toBeVisible();
  await aucunMotInterne(page);
  await pasDeDebordement(page);
  await page.screenshot({ path: 'captures/reviser-maquette-04-bilan.png' });

  // Refaire seulement les pas encore.
  await page.getByRole('button', { name: 'Refaire les 3 pas encore' }).click();
  await expect(page.getByText('Carte 1/3')).toBeVisible();
  await page.waitForTimeout(500);
  for (let i = 0; i < 3; i++) {
    await page.locator('.flash-card').click();
    await page.getByRole('button', { name: 'Je sais', exact: true }).click();
  }
  await expect(page.getByText('Tout est su. Beau travail.')).toBeVisible();
  await expect(page.getByText('Pas encore : 0')).toBeVisible();
  await page.getByRole('button', { name: 'Retour à Réviser' }).click();

  // Mode type, pause, reprise après rechargement (session persistante).
  await page.getByRole('button', { name: /Pièges et confusions/ }).click();
  await expect(page.getByText('Carte 1/10')).toBeVisible();
  await expect(page.locator('.flash-type')).toContainText('Pièges et confusions');
  await page.getByRole('button', { name: /Mettre en pause/ }).click();
  await expect(page.getByRole('button', { name: /Reprendre la session/ })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Réviser', exact: true }).click();
  await page.getByRole('button', { name: /Reprendre la session/ }).click();
  await expect(page.getByText('Carte 1/10')).toBeVisible();
  await page.getByRole('button', { name: /Mettre en pause/ }).click();

  // Mode période choisie.
  await page.getByRole('button', { name: /Réviser 10 cartes · Semaine/ }).click();
  await expect(page.getByText('Carte 1/10')).toBeVisible();
  await expect(page.locator('.flash-type')).toContainText('Semaine du 14 au 20 décembre 2026');
  await aucunMotInterne(page);
  await pasDeDebordement(page);
});
