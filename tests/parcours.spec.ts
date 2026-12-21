import { expect, test } from '@playwright/test';

async function pasDeDebordement(page: import('@playwright/test').Page) {
  const deborde = await page.evaluate(() =>
    document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
  expect(deborde).toBe(false);
}

test('parcours complet : accueil, période, fiche, révision, QCM, bilan, ratées', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Actualité' })).toBeVisible();
  await expect(page.getByText('L’essentiel de la semaine')).toBeVisible();
  await expect(page.getByText(/AES à Ouagadougou/)).toBeVisible();
  await pasDeDebordement(page);
  await page.screenshot({ path: 'captures/01-accueil.png', fullPage: true });

  // Actualités : filtre zone + recherche
  await page.getByRole('button', { name: 'Actualités', exact: true }).click();
  await expect(page.getByText('20 faits')).toBeVisible();
  await page.getByRole('button', { name: 'Burkina Faso', exact: true }).click();
  await expect(page.getByText('10 faits')).toBeVisible();
  await page.getByPlaceholder(/Chercher un nom/).fill('Manga 167');
  await expect(page.getByRole('heading', { name: /^1 fait/ })).toBeVisible();
  await pasDeDebordement(page);
  await page.screenshot({ path: 'captures/02-actualites.png', fullPage: true });

  // Fiche fait complète + favori
  await page.getByRole('button', { name: /CHR de Manga/ }).click();
  await expect(page.getByText('Ce qui s’est passé')).toBeVisible();
  await expect(page.getByText('Pourquoi c’est important')).toBeVisible();
  await expect(page.getByText('À retenir pour le concours')).toBeVisible();
  await expect(page.getByText('Piège possible')).toBeVisible();
  await page.getByRole('button', { name: 'Mettre en favori' }).click();
  await expect(page.getByRole('button', { name: 'Favori', exact: true })).toBeVisible();
  await pasDeDebordement(page);
  await page.screenshot({ path: 'captures/03-fiche-fait.png', fullPage: true });
  await page.getByRole('button', { name: 'Retour à la liste' }).click();

  // Révision éclair : révélation + suivante + autre type
  await page.getByRole('button', { name: 'Réviser', exact: true }).click();
  await expect(page.getByText(/Dates à retenir · carte 1\/12/)).toBeVisible();
  await page.getByRole('button', { name: 'Révéler la réponse' }).click();
  await expect(page.getByText(/Première consultation diplomatique AES–Iran, Niamey/)).toBeVisible();
  await page.getByRole('button', { name: 'Suivante', exact: true }).click();
  await expect(page.getByText(/carte 2\/12/)).toBeVisible();
  await page.getByRole('button', { name: 'Pièges et confusions' }).click();
  await expect(page.getByText(/Pièges et confusions · carte 1\/8/)).toBeVisible();
  await pasDeDebordement(page);
  await page.screenshot({ path: 'captures/04-revision-eclair.png', fullPage: true });

  // QCM semaine : 20 questions, 1 ratée volontaire (Q1), bilan 95 %
  await page.getByRole('button', { name: 'QCM', exact: true }).click();
  await page.getByRole('button', { name: /Test de la semaine/ }).click();
  await expect(page.getByText('Question 1/20')).toBeVisible();
  await expect(page.getByText(/production céréalière provisoire/)).toBeVisible();
  // aucun score pendant la session
  await expect(page.getByText(/bonnes réponses/)).toHaveCount(0);
  await page.screenshot({ path: 'captures/05-qcm.png', fullPage: true });
  const bonnes = ['B', 'C', 'C', 'B', 'C', 'A', 'C', 'B', 'C', 'A',
    'C', 'A', 'D', 'B', 'B', 'C', 'C', 'B', 'B', 'B'];
  for (let i = 0; i < 20; i++) {
    const lettre = i === 0 ? 'A' : bonnes[i]; // Q1 volontairement ratée
    await page.locator('.opt').filter({ has: page.locator('.letter', { hasText: lettre }) }).first().click();
    await page.getByRole('button', { name: 'Valider' }).click();
    await expect(page.getByText('Explication')).toBeVisible();
    if (i === 0) await expect(page.getByText(/La bonne réponse est B/)).toBeVisible();
    await page.getByRole('button', { name: i === 19 ? 'Voir le bilan' : 'Question suivante' }).click();
  }
  await expect(page.getByText('95 %')).toBeVisible();
  await expect(page.getByText('19/20 bonnes réponses')).toBeVisible();
  await expect(page.getByText('Questions ratées')).toBeVisible();
  await pasDeDebordement(page);
  await page.screenshot({ path: 'captures/06-bilan.png', fullPage: true });

  // Ratées : 1 question, reprise exacte après rechargement
  await page.getByRole('button', { name: 'Retravailler les ratées maintenant' }).click();
  await expect(page.getByText('Question 1/1')).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'QCM', exact: true }).click();
  await page.getByRole('button', { name: /Reprendre le test en cours/ }).click();
  await expect(page.getByText('Question 1/1')).toBeVisible();
  await page.locator('.opt').filter({ has: page.locator('.letter', { hasText: 'B' }) }).first().click();
  await page.getByRole('button', { name: 'Valider' }).click();
  await expect(page.getByText('Bonne réponse.')).toBeVisible();
  await page.getByRole('button', { name: 'Voir le bilan' }).click();
  await expect(page.getByText('100 %')).toBeVisible();

  // Progression lecture persistante sur l'accueil
  await page.getByRole('button', { name: 'Accueil', exact: true }).click();
  await expect(page.getByText(/Lecture : 1\/20 faits/)).toBeVisible();
});
