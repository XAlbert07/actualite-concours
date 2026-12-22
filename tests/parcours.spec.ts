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
  const info = await page.evaluate(() => {
    const w = document.documentElement.clientWidth;
    const fautifs: string[] = [];
    document.querySelectorAll('*').forEach((e) => {
      const r = e.getBoundingClientRect();
      if (r.right > w + 1 || r.left < -1) {
        fautifs.push(`${e.tagName}.${e.className} ${Math.round(r.left)}..${Math.round(r.right)}`);
      }
    });
    return { sw: document.documentElement.scrollWidth, w, fautifs: fautifs.slice(0, 8) };
  });
  expect(info.sw, `débordement: ${JSON.stringify(info)}`).toBeLessThanOrEqual(info.w + 1);
}

async function aucunMotInterne(page: import('@playwright/test').Page) {
  const texte = await page.evaluate(() => document.body.innerText);
  expect(texte).not.toMatch(/probabilit|prototype|rattrapage/i);
}

test('refonte mobile : essentiel pas à pas, domaines, thèmes, fiche, révision, QCM', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Actualité' })).toBeVisible();
  await expect(page.getByText('20 faits à découvrir')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Commencer la lecture' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'L’essentiel' })).toBeVisible();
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
  await expect(page.getByRole('heading', { name: 'L’essentiel' })).toBeVisible();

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
  await expect(page.getByRole('heading', { name: 'À retenir' })).toBeVisible();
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
    if (i === 0) {
      // Verdict court seulement : le détail est dans l'explication,
      // pas répété dans le bandeau.
      await expect(page.locator('.verdict')).toHaveText(/Pas tout à fait\./);
      await expect(page.locator('.verdict')).not.toContainText('Réponses justes');
      await expect(page.locator('.verdict')).not.toContainText('5 815 127');
      await page.waitForTimeout(450);
      await page.locator('.verdict').scrollIntoViewIfNeeded();
      await page.screenshot({ path: 'captures/verdict-court.png' });
    }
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
  await expect(page.locator('.flash-hint')).toBeVisible();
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
    await page.waitForTimeout(1300); // réaction du coach 3D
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
    await page.waitForTimeout(1300); // réaction du coach 3D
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

test('coach local : plan du jour, faiblesses, session ciblée, aide fiche et QCM', async ({ page }) => {
  test.setTimeout(120_000);
  // État local semé : 4 cartes Dates pas encore dues, 2 sues, 3 QCM ratées.
  const empreinte = (texte: string) => {
    let h = 5381;
    for (let i = 0; i < texte.length; i++) h = ((h << 5) + h + texte.charCodeAt(i)) >>> 0;
    return h.toString(36);
  };
  const index = JSON.parse(readFileSync('public/data/index.json', 'utf8'));
  const cartes: Record<string, unknown> = {};
  let nDates = 0;
  for (const e of index.editions) {
    const ed = JSON.parse(readFileSync(`public${e.fichier}`, 'utf8'));
    for (const b of ed.revision) {
      if (b.type !== 'Dates à retenir') continue;
      for (const c of b.cartes) {
        if (nDates >= 6) break;
        const id = `${ed.id}|${b.type}|${empreinte(`${c.recto}${c.verso}`)}`;
        const pasEncore = nDates < 4;
        cartes[id] = {
          vues: 1, su: pasEncore ? 0 : 1, pasEncore: pasEncore ? 1 : 0,
          serie: pasEncore ? 0 : 1,
          dernierResultat: pasEncore ? 'pas-encore' : 'su',
          derniereVue: '2026-12-19T10:00:00.000Z',
          prochaineRevision: pasEncore ? '2026-12-20T10:00:00.000Z' : '2027-01-20T10:00:00.000Z',
        };
        nDates += 1;
      }
    }
  }
  const semaine = JSON.parse(readFileSync('public/data/editions/2026-12-14_20.json', 'utf8'));
  const qcm: Record<string, unknown> = {};
  for (const q of semaine.qcm.slice(0, 3)) {
    qcm[q.id] = {
      vues: 1, ok: 0, ko: 1, serie: 0, dernierResultat: 'ko',
      derniereVue: '2026-12-20T10:00:00.000Z',
      prochaineRevision: '2026-12-21T10:00:00.000Z',
    };
  }
  await page.addInitScript((etat) => {
    localStorage.setItem('actualite-concours-etat-v1', JSON.stringify(etat));
  }, {
    lus: [], favoris: [], aRevoir: [], qcm, cartes, session: null,
    sessionCartes: null, planJour: null, testsTermines: 1, derniereEditionVue: null,
  });

  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Aujourd’hui' })).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('.coach-etape .action-title').first()).toHaveText('Réviser tes cartes dues');
  await expect(page.getByText(/4 dues aujourd’hui/)).toBeVisible();
  await expect(page.getByText('Retravailler tes QCM ratées')).toBeVisible();
  await expect(page.getByText('Lire l’essentiel de la semaine')).toBeVisible();
  await aucunMotInterne(page);
  await pasDeDebordement(page);
  await page.locator('.coach').scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'captures/coach-01-aujourdhui.png' });

  // Commencer le plan : première étape, session de cartes.
  await page.getByRole('button', { name: 'Commencer le plan' }).click();
  await expect(page.getByText('Carte 1/10')).toBeVisible();
  await page.getByRole('button', { name: /Mettre en pause/ }).click();

  // Faiblesses réelles dans Réviser, session ciblée Dates.
  await expect(page.getByText('Tes points à retravailler')).toBeVisible();
  await expect(page.getByText(/Dates à retenir : 4 cartes pas encore sues sur 6 vues/)).toBeVisible();
  await aucunMotInterne(page);
  await pasDeDebordement(page);
  await page.getByText('Tes points à retravailler').scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'captures/coach-02-faiblesses.png' });
  await page.getByRole('button', { name: /Session ciblée/ }).first().click();
  await expect(page.getByText(/Carte 1\//)).toBeVisible();
  await expect(page.locator('.flash-type')).toContainText('Dates à retenir');
  await page.getByRole('button', { name: /Mettre en pause/ }).click();

  // Aide sur une fiche : uniquement les champs vérifiés.
  await page.getByRole('button', { name: 'Accueil', exact: true }).click();
  await page.locator('.essentiel-card').click();
  await expect(page.getByRole('button', { name: 'Explique simplement' })).toBeVisible();
  await page.getByRole('button', { name: 'Le piège', exact: true }).click();
  await expect(page.locator('.aide-panneau')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Le piège', exact: true }))
    .toHaveAttribute('aria-pressed', 'true');
  await aucunMotInterne(page);
  await pasDeDebordement(page);
  await page.screenshot({ path: 'captures/coach-03-aide-fiche.png' });
  await page.getByRole('button', { name: 'À retenir', exact: true }).click();
  await expect(page.locator('.aide-panneau')).toBeVisible();
  await page.getByRole('button', { name: /Retour/ }).click();

  // Aide après correction QCM.
  await page.getByRole('button', { name: 'QCM', exact: true }).click();
  await page.getByRole('button', { name: /Test de la semaine/ }).click();
  await cocher(page, [0]);
  await page.getByRole('button', { name: 'Valider' }).click();
  await expect(page.getByText('Explication')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Explique simplement' })).toBeVisible();
  await page.getByRole('button', { name: 'À retenir', exact: true }).click();
  await expect(page.locator('.aide-panneau')).toBeVisible();
  await aucunMotInterne(page);
  await pasDeDebordement(page);
  await page.screenshot({ path: 'captures/coach-04-aide-qcm.png' });
});


test('coach 3D interactif : arrivée, salut, toucher, réactions, bilan', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Aujourd’hui' })).toBeVisible({ timeout: 20_000 });
  const coach = page.locator('.coach .coach3d');
  await page.waitForSelector('.coach .coach3d');
  await page.evaluate(() => document.querySelector('.coach .coach3d')
    ?.scrollIntoView({ block: 'center' }));
  await expect(coach).toHaveAttribute('data-coach3d', 'pret', { timeout: 20_000 });
  await expect(coach.locator('canvas')).toBeVisible();
  await expect(coach.locator('.coach3d-bulle')).toContainText(/Salut\.|Aujourd’hui/);
  // Il arrive en marchant, puis salue.
  await expect.poll(async () => coach.getAttribute('data-clip'),
    { timeout: 10_000 }).toMatch(/Walking|Wave|ThumbsUp|Idle/);
  await page.waitForTimeout(1800);
  await page.screenshot({ path: 'captures/coach3d-01-arrivee-salut.png' });
  // Toucher le coach : phrase suivante, réaction.
  const avant = await coach.locator('.coach3d-bulle').innerText();
  await coach.getByRole('button', { name: /Toucher Robo/ }).click();
  await expect(coach.locator('.coach3d-bulle')).not.toHaveText(avant);
  await page.screenshot({ path: 'captures/coach3d-02-toucher-conseil.png' });
  await aucunMotInterne(page);
  await pasDeDebordement(page);

  // Réviser : encouragement, réaction Pas encore puis Je sais, bilan dansé.
  await page.getByRole('button', { name: 'Réviser', exact: true }).click();
  await page.getByRole('button', { name: 'Réviser 10 cartes', exact: true }).click();
  const petit = page.locator('.coach3d-petit');
  await expect(petit).toHaveAttribute('data-coach3d', 'pret', { timeout: 20_000 });
  await expect(petit.locator('.coach3d-bulle')).toContainText(/Réponds dans ta tête/);
  await page.screenshot({ path: 'captures/coach3d-03-reviser-encourage.png' });
  await page.getByRole('button', { name: 'Révéler la réponse' }).click();
  await page.getByRole('button', { name: 'Pas encore', exact: true }).click();
  await expect(petit.locator('.coach3d-bulle')).toContainText(/Pas grave/);
  await page.screenshot({ path: 'captures/coach3d-04-pas-encore.png' });
  await page.waitForTimeout(1300);
  await page.getByRole('button', { name: 'Révéler la réponse' }).click();
  await page.getByRole('button', { name: 'Je sais', exact: true }).click();
  await expect(petit.locator('.coach3d-bulle')).toContainText(/c’est su/);
  await page.screenshot({ path: 'captures/coach3d-05-je-sais.png' });
  await page.waitForTimeout(1300);
  for (let i = 2; i < 10; i++) {
    await page.getByRole('button', { name: 'Révéler la réponse' }).click();
    await page.getByRole('button', { name: 'Je sais', exact: true }).click();
    await page.waitForTimeout(1300);
  }
  const bilan = page.locator('.coach3d-grand').first();
  await expect(bilan).toHaveAttribute('data-coach3d', 'pret', { timeout: 20_000 });
  await expect(bilan.locator('.coach3d-bulle')).toContainText(/9 sues sur 10|Tout est su/);
  await expect.poll(async () => bilan.getAttribute('data-clip'),
    { timeout: 10_000 }).toMatch(/Dance|Idle/);
  await page.screenshot({ path: 'captures/coach3d-06-bilan.png' });
  await aucunMotInterne(page);
  await pasDeDebordement(page);
});


test('choix du coach : robot, femme, prénom, homme, persistance, Réviser', async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto('/');
  await page.waitForSelector('.coach .coach3d');
  await page.evaluate(() => document.querySelector('.coach .coach3d')
    ?.scrollIntoView({ block: 'center' }));
  const coach = page.locator('.coach .coach3d');
  await expect(coach).toHaveAttribute('data-personnage', 'robo');
  await expect(coach).toHaveAttribute('data-coach3d', 'pret', { timeout: 20_000 });
  // Sans prénom : salut neutre, aucun nom inventé, invitation discrète.
  await expect(coach.locator('.coach3d-bulle')).toContainText(/Salut\./);
  await page.getByRole('button', { name: /Dis-moi ton prénom/ }).click();
  await expect(page.getByRole('heading', { name: 'Choisir ton coach' })).toBeVisible();
  await expect(page.getByText('Robo est ton coach actuel.')).toBeVisible();
  await page.screenshot({ path: 'captures/coach-choix-01-personnages.png' });

  // Aperçu femme puis choix : état actif impossible à manquer.
  await page.locator('.coach-row', { hasText: 'Aïcha' }).click();
  const apercu = page.locator('.coach3d-grand').first();
  await expect(apercu).toHaveAttribute('data-personnage', 'aicha');
  await expect(apercu).toHaveAttribute('data-coach3d', 'pret', { timeout: 20_000 });
  await expect(apercu.locator('.coach3d-bulle')).toContainText(/Moi, c’est Aïcha/);
  await page.waitForTimeout(2200);
  await page.screenshot({ path: 'captures/coach-choix-02-aicha-apercu.png' });
  await page.getByRole('button', { name: 'Choisir Aïcha comme coach' }).click();
  await expect(page.getByText('Aïcha est ton coach actuel.')).toBeVisible();
  await expect(page.locator('.coach-row.on', { hasText: 'Aïcha' }))
    .toHaveAttribute('aria-current', 'true');

  // Prénom : saisi, enregistré, utilisé dans la bulle.
  await page.getByLabel(/Comment le coach doit t’appeler/).fill('Albert');
  await page.getByLabel(/Comment le coach doit t’appeler/).scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollBy(0, 220));
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'captures/coach-choix-03-prenom.png' });
  await pasDeDebordement(page);
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByText(/t’appellera Albert/)).toBeVisible();
  await expect(apercu.locator('.coach3d-bulle')).toContainText(/Salut Albert/);

  // Retour accueil : Aïcha salue Albert, plan inchangé.
  await page.getByRole('button', { name: /Retour/ }).click();
  await page.evaluate(() => document.querySelector('.coach .coach3d')
    ?.scrollIntoView({ block: 'center' }));
  await expect(coach).toHaveAttribute('data-personnage', 'aicha');
  await expect(coach).toHaveAttribute('data-coach3d', 'pret', { timeout: 20_000 });
  await expect(coach.locator('.coach3d-bulle')).toContainText(/Salut Albert/);
  await page.waitForTimeout(2200);
  await page.evaluate(() => document.querySelector('.coach .coach3d')
    ?.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'captures/coach-choix-04-aicha-accueil.png' });

  // Rechargement : choix et prénom conservés.
  await page.reload();
  await page.waitForSelector('.coach .coach3d');
  await page.evaluate(() => document.querySelector('.coach .coach3d')
    ?.scrollIntoView({ block: 'center' }));
  await expect(coach).toHaveAttribute('data-personnage', 'aicha');
  await expect(coach.locator('.coach3d-bulle')).toContainText(/Salut Albert/);

  // Changement vers un homme depuis Réviser.
  await page.getByRole('button', { name: 'Réviser', exact: true }).click();
  await page.getByRole('button', { name: /Ton coach : Aïcha/ }).click();
  await page.locator('.coach-row', { hasText: 'Issa' }).click();
  await expect(apercu).toHaveAttribute('data-personnage', 'issa');
  await expect(apercu).toHaveAttribute('data-coach3d', 'pret', { timeout: 20_000 });
  await page.getByRole('button', { name: 'Choisir Issa comme coach' }).click();
  await expect(page.getByText('Issa est ton coach actuel.')).toBeVisible();
  await page.getByRole('button', { name: /Retour/ }).click();

  // Session Réviser : Issa réagit et utilise le prénom.
  await page.getByRole('button', { name: 'Réviser 10 cartes', exact: true }).click();
  const petit = page.locator('.coach3d-petit');
  await expect(petit).toHaveAttribute('data-personnage', 'issa');
  await expect(petit).toHaveAttribute('data-coach3d', 'pret', { timeout: 20_000 });
  await expect(petit.locator('.coach3d-bulle')).toContainText(/Albert/);
  await page.screenshot({ path: 'captures/coach-choix-05-issa-reviser.png' });
  await page.getByRole('button', { name: 'Révéler la réponse' }).click();
  await page.getByRole('button', { name: 'Je sais', exact: true }).click();
  await expect(petit.locator('.coach3d-bulle')).toContainText(/Oui, Albert/);
  await aucunMotInterne(page);
  await pasDeDebordement(page);
});

test('faits majeurs séparés : semaine 14-20 affichée, notification, fiche ONU, bouton prénom', async ({ page }) => {
  // Permission notifications « pas encore demandée », comme sur un vrai téléphone.
  await page.addInitScript(() => {
    Object.defineProperty(window, 'Notification', {
      value: {
        permission: 'default',
        requestPermission: async () => 'granted',
      },
    });
  });
  await page.goto('/');
  // La semaine complète 14-20 reste affichée, pas écrasée par le fait majeur.
  await expect(page.getByText('Cette semaine')).toBeVisible();
  await expect(page.getByRole('heading', { name: /14 au 20 décembre 2026/ })).toBeVisible();
  await expect(page.getByText('20 faits à découvrir')).toBeVisible();
  const bandeau = page.locator('.notif-majeur-item');
  await expect(bandeau).toBeVisible();
  await expect(bandeau).toContainText('Nouveau fait majeur');
  await expect(bandeau).toContainText('21 décembre 2026');
  await expect(bandeau).toContainText('Catherine Pollard');
  await expect(bandeau).toContainText('Voir les faits majeurs');
  await expect(page.locator('.nav-badge')).toHaveText('1');
  await aucunMotInterne(page);
  await pasDeDebordement(page);
  await page.screenshot({ path: 'captures/faits-majeurs-01-accueil-semaine-14-20.png' });
  await page.screenshot({ path: 'captures/notification-majeur-avant.png' });

  // La notification conduit à l'endroit séparé Faits majeurs.
  await bandeau.click();
  await expect(page.getByRole('heading', {
    name: 'Faits majeurs · semaine du 21 au 27 décembre 2026',
  })).toBeVisible();
  await expect(page.getByRole('button', { name: /Catherine Pollard/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Tester ces faits en QCM · 5 questions/ })).toBeVisible();
  await aucunMotInterne(page);
  await pasDeDebordement(page);
  await page.screenshot({ path: 'captures/faits-majeurs-02-espace-semaine-en-cours.png' });

  // Fiche ONU depuis Faits majeurs, retour au même endroit.
  await page.getByRole('button', { name: /ONU : Catherine Pollard/ }).click();
  await expect(page.getByText('Ce qui s’est passé')).toBeVisible();
  await expect(page.getByText(/Catherine Pollard/).first()).toBeVisible();
  await aucunMotInterne(page);
  await pasDeDebordement(page);
  await page.screenshot({ path: 'captures/faits-majeurs-03-fiche-onu.png' });
  await page.getByRole('button', { name: /Retour/ }).click();
  await expect(page.getByRole('heading', {
    name: 'Faits majeurs · semaine du 21 au 27 décembre 2026',
  })).toBeVisible();
  await expect(page.locator('.nav-badge')).toHaveCount(0);

  // Retour Actualités : période 14-20 toujours affichée, entrée majeurs séparée.
  await page.getByRole('button', { name: /Actualités/ }).first().click();
  await expect(page.locator('.periode-title')).toContainText('Semaine du 14 au 20 décembre 2026');
  await expect(page.getByRole('button', {
    name: /Faits majeurs · semaine du 21 au 27 décembre 2026/,
  })).toBeVisible();
  await expect(page.locator('.periode-row.on')).toContainText('Semaine du 14 au 20 décembre 2026');
  await expect(page.locator('.periode-list')).not.toContainText('Faits majeurs');
  await page.screenshot({ path: 'captures/notification-majeur-apres.png' });

  // Bouton notification près du prénom, sans forcer.
  await page.getByRole('button', { name: 'Accueil', exact: true }).click();
  await page.getByRole('button', { name: /Changer de coach/ }).scrollIntoViewIfNeeded();
  await page.getByRole('button', { name: /Changer de coach/ }).click();
  await page.getByLabel(/Comment le coach doit t’appeler/).scrollIntoViewIfNeeded();
  await expect(page.getByText('Ton prénom')).toBeVisible();
  await expect(page.getByText('Notifications du téléphone')).toBeVisible();
  await expect(page.getByRole('button', { name: /Activer les notifications/ })).toBeVisible();
  await aucunMotInterne(page);
  await pasDeDebordement(page);
  await page.screenshot({ path: 'captures/faits-majeurs-04-bouton-notification-prenom.png' });
  await page.getByRole('button', { name: /Activer les notifications/ }).click();
  await expect(page.getByText('Notifications activées sur ce téléphone.')).toBeVisible();

  // Rechargement : notification vue ne revient pas, semaine 14-20 affichée.
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /14 au 20 décembre 2026/ })).toBeVisible();
  await expect(page.locator('.notif-majeur-item')).toHaveCount(0);
});

test('navigation : onglets gardent leur place, retour téléphone, correction complète', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Actualité' })).toBeVisible();

  // Actualités : période, domaine, fiche.
  await page.getByRole('button', { name: 'Actualités', exact: true }).click();
  await page.getByRole('button', { name: /Juin 2026/ }).click();
  await expect(page.locator('.periode-title')).toContainText('Juin 2026');
  await page.getByRole('button', { name: /Burkina Faso/ }).first().click();
  await expect(page.getByRole('button', { name: /Tous les domaines/ })).toBeVisible();
  await page.locator('.fait-row').first().click();
  await expect(page.getByText('Ce qui s’est passé')).toBeVisible();

  // Bouton retour du téléphone : fiche -> domaine -> domaines -> accueil.
  await page.goBack();
  await expect(page.getByRole('button', { name: /Tous les domaines/ })).toBeVisible();
  await page.goBack();
  await expect(page.locator('.periode-title')).toContainText('Juin 2026');
  await expect(page.getByRole('button', { name: /Tous les domaines/ })).toHaveCount(0);

  // Onglets : partir sur Réviser, revenir sur Actualités, place gardée.
  await page.getByRole('button', { name: /Burkina Faso/ }).first().click();
  await page.getByRole('button', { name: 'Réviser', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Réviser' })).toBeVisible();
  await page.getByRole('button', { name: 'Actualités', exact: true }).click();
  await expect(page.getByRole('button', { name: /Tous les domaines/ })).toBeVisible();
  await expect(page.locator('.periode-title')).toContainText('Juin 2026');
  await page.screenshot({ path: 'captures/navigation-01-onglet-place-gardee.png' });

  // Mise à jour simulée : place restaurée après rechargement.
  await page.evaluate(() => {
    sessionStorage.setItem('actualite-mise-a-jour-en-cours', '1');
  });
  await page.reload();
  await expect(page.getByRole('button', { name: /Tous les domaines/ })).toBeVisible();
  await expect(page.locator('.periode-title')).toContainText('Juin 2026');

  // QCM : correction complète sans tout répondre, stats intactes.
  await page.getByRole('button', { name: 'QCM', exact: true }).click();
  await page.getByRole('button', { name: /Test · Juin 2026/ }).click();
  await expect(page.getByText(/Question 1\//)).toBeVisible();
  const btnCorrection = page.getByRole('button', { name: 'Correction complète de toutes les questions' });
  await expect(btnCorrection).toHaveText('Correction');
  await btnCorrection.scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'captures/navigation-bouton-correction.png' });
  await btnCorrection.click();
  await expect(page.getByText(/ne compteront ni juste ni fausse/)).toBeVisible();
  await page.getByRole('button', { name: 'Voir la correction', exact: true }).click();
  await expect(page.getByText('Correction complète', { exact: true })).toBeVisible();
  await expect(page.getByText(/0 question répondue/)).toBeVisible();
  await expect(page.getByText(/Consultée sans réponse/).first()).toBeVisible();
  await expect(page.getByText(/Réponses justes :/).first()).toBeVisible();
  const stats = await page.evaluate(() => {
    const etat = JSON.parse(localStorage.getItem('actualite-concours-etat-v1') ?? '{}');
    return {
      qcmVues: Object.keys(etat.qcm ?? {}).length,
      testsTermines: etat.testsTermines ?? 0,
      consultation: etat.session?.consultation === true,
    };
  });
  expect(stats).toEqual({ qcmVues: 0, testsTermines: 0, consultation: true });
  await aucunMotInterne(page);
  await pasDeDebordement(page);
  await page.screenshot({ path: 'captures/navigation-02-correction-complete.png' });

  // Retour depuis la correction : on recule, on ne sort pas.
  await page.goBack();
  await expect(page.getByText(/Question 1\//)).toBeVisible();
});

test('QCM par thématique : thèmes comptés, session 10, bilan thème', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Actualité' })).toBeVisible();
  await page.getByRole('button', { name: 'QCM', exact: true }).click();
  await expect(page.getByRole('button', { name: /Par thématique/ })).toBeVisible();
  await expect(page.getByText(/686 questions · 13 thèmes/)).toBeVisible();
  await aucunMotInterne(page);
  await pasDeDebordement(page);
  await page.screenshot({ path: 'captures/thematique-01-entree-qcm.png' });

  await page.getByRole('button', { name: /Par thématique/ }).click();
  await expect(page.getByText('Choisis un thème')).toBeVisible();
  await expect(page.getByRole('button', { name: /Politique et institutions/ })).toBeVisible();
  await expect(page.getByText('131 questions')).toBeVisible();
  await expect(page.getByRole('button', { name: /Sport/ })).toBeVisible();
  await aucunMotInterne(page);
  await pasDeDebordement(page);
  await page.screenshot({ path: 'captures/thematique-02-liste-themes.png' });

  // Retour téléphone : thèmes -> accueil QCM, puis revenir.
  await page.goBack();
  await expect(page.getByRole('button', { name: /Test de la semaine/ })).toBeVisible();
  await page.getByRole('button', { name: /Par thématique/ }).click();
  await expect(page.getByText('Choisis un thème')).toBeVisible();

  await page.getByRole('button', { name: /Sport/ }).click();
  await expect(page.locator('.periode-title')).toHaveText('Sport');
  await expect(page.getByText(/59 questions, tous les mois mélangés/)).toBeVisible();
  await expect(page.getByRole('button', { name: /10 questions/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /20 questions/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Tout le thème · 59 questions/ })).toBeVisible();
  await pasDeDebordement(page);
  await page.screenshot({ path: 'captures/thematique-03-choix-session.png' });

  await page.getByRole('button', { name: /10 questions/ }).click();
  await expect(page.getByText('Question 1/10')).toBeVisible();
  await expect(page.locator('.q-head .q-context')).toHaveText('Sport');
  const btnCorrection = page.getByRole('button', { name: 'Correction complète de toutes les questions' });
  await expect(btnCorrection).toHaveText('Correction');
  await aucunMotInterne(page);
  await pasDeDebordement(page);
  await page.screenshot({ path: 'captures/thematique-04-question.png' });

  // Répondre juste aux 10 via les données réelles, bilan du thème.
  const { readdirSync } = await import('node:fs');
  const bonnes = new Map<string, number[]>();
  for (const f of readdirSync('public/data/editions')) {
    const ed = JSON.parse(readFileSync(`public/data/editions/${f}`, 'utf8'));
    for (const q of ed.qcm) bonnes.set(q.id, q.bonnesReponses);
  }
  for (let i = 0; i < 10; i++) {
    const id = await page.evaluate(() => {
      const etat = JSON.parse(localStorage.getItem('actualite-concours-etat-v1') ?? '{}');
      return etat.session.ids[etat.session.index] as string;
    });
    await cocher(page, bonnes.get(id) ?? []);
    await page.getByRole('button', { name: 'Valider', exact: true }).click();
    await expect(page.getByText(/Bonne réponse/)).toBeVisible();
    await page.getByRole('button', { name: i < 9 ? 'Question suivante' : 'Voir le bilan' }).click();
  }
  await expect(page.getByText('Sport', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('10 sur 10')).toBeVisible();
  await expect(page.getByRole('button', { name: /Refaire ce thème · 10 questions/ })).toBeVisible();
  await aucunMotInterne(page);
  await pasDeDebordement(page);
  await page.screenshot({ path: 'captures/thematique-05-bilan.png' });
});

test('série et records QCM : ligne sobre, record battu, bilan, correction sans effet', async ({ page }) => {
  test.setTimeout(120_000);
  // Progression existante : série 7 en cours, record 12.
  await page.addInitScript(() => {
    if (!localStorage.getItem('actualite-concours-etat-v1')) {
      localStorage.setItem('actualite-concours-etat-v1', JSON.stringify({
        serieQcm: { actuelle: 7, record: 12 },
        nomUtilisateur: 'Albert',
      }));
    }
  });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Actualité' })).toBeVisible();
  await page.getByRole('button', { name: 'QCM', exact: true }).click();
  await expect(page.getByText(/Série en cours : 7 bonnes réponses d’affilée · Ton record : 12/)).toBeVisible();
  await aucunMotInterne(page);
  await pasDeDebordement(page);
  await page.screenshot({ path: 'captures/serie-01-entree-qcm.png' });

  await page.getByRole('button', { name: /Test de la semaine/ }).click();
  await expect(page.getByText('Question 1/28')).toBeVisible();
  await expect(page.getByText('Série 7 · Record 12')).toBeVisible();
  const bonnes = bonnesDe('2026-12-14_20.json');
  // Q1 juste : série 8, toujours sous le record.
  await cocher(page, bonnes[0]);
  await page.getByRole('button', { name: 'Valider', exact: true }).click();
  await expect(page.getByText(/Bonne réponse/)).toBeVisible();
  await expect(page.getByText('Série 8 · Record 12')).toBeVisible();
  await aucunMotInterne(page);
  await pasDeDebordement(page);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: 'captures/serie-02-session-en-cours.png' });

  // Q2 à Q5 justes : série 12, égalité avec l'ancien record.
  for (let i = 1; i < 5; i++) {
    await page.getByRole('button', { name: 'Question suivante' }).click();
    await cocher(page, bonnes[i]);
    await page.getByRole('button', { name: 'Valider', exact: true }).click();
    await expect(page.getByText(/Bonne réponse/)).toBeVisible();
  }
  await expect(page.getByText('Série 12 · Record 12')).toBeVisible();
  await expect(page.getByText(/Nouveau record/)).toHaveCount(0);

  // Q6 juste : 13, ancien record dépassé, réaction courte unique.
  await page.getByRole('button', { name: 'Question suivante' }).click();
  await cocher(page, bonnes[5]);
  await page.getByRole('button', { name: 'Valider', exact: true }).click();
  await expect(page.getByText('Série 13 · Record 13')).toBeVisible();
  await expect(page.getByText(/Nouveau record : 13 bonnes réponses d’affilée/)).toBeVisible();
  await aucunMotInterne(page);
  await pasDeDebordement(page);
  await page.screenshot({ path: 'captures/serie-03-record-battu.png' });

  // Correction complète : les consultées ne cassent ni n'augmentent
  // la série, le bilan montre maximum de session et record.
  await page.getByRole('button', { name: 'Question suivante' }).click();
  const btnCorrection = page.getByRole('button', { name: 'Correction complète de toutes les questions' });
  await btnCorrection.scrollIntoViewIfNeeded();
  await btnCorrection.click();
  await page.getByRole('button', { name: 'Voir la correction', exact: true }).click();
  await expect(page.getByText('Correction complète', { exact: true })).toBeVisible();
  await expect(page.getByText(/6 questions répondue/)).toBeVisible();
  await expect(page.getByText(/Série la plus longue de la session : 13/)).toBeVisible();
  await expect(page.getByText(/Ton record : 13 bonnes réponses d’affilée/)).toBeVisible();
  await expect(page.getByText(/Nouveau record battu pendant cette session/)).toBeVisible();
  const apresCorrection = await page.evaluate(() => {
    const etat = JSON.parse(localStorage.getItem('actualite-concours-etat-v1') ?? '{}');
    return {
      serie: etat.serieQcm,
      serieMax: etat.session?.serieMax,
      qcmVues: Object.keys(etat.qcm ?? {}).length,
    };
  });
  expect(apresCorrection).toEqual({
    serie: { actuelle: 13, record: 13 }, serieMax: 13, qcmVues: 6,
  });
  await expect(page.locator('[data-coach3d="pret"]')).toBeVisible({ timeout: 20_000 });
  await aucunMotInterne(page);
  await pasDeDebordement(page);
  await page.screenshot({ path: 'captures/serie-04-bilan.png' });

  // Nouvelle session, première réponse fausse : série cassée sans
  // punition affichée, record conservé.
  await page.getByRole('button', { name: 'QCM', exact: true }).click();
  await expect(page.getByText(/Série en cours : 13/)).toBeVisible();
  await page.getByRole('button', { name: /Test de la semaine/ }).click();
  const fausse = bonnes[0].length === 0 ? [0] : [[0, 1, 2, 3].find((i) => !bonnes[0].includes(i))!];
  await cocher(page, fausse);
  await page.getByRole('button', { name: 'Valider', exact: true }).click();
  await expect(page.getByText('Record 13', { exact: true })).toBeVisible();
  await expect(page.getByText(/Série 0/)).toHaveCount(0);
  const apresFausse = await page.evaluate(() => {
    const etat = JSON.parse(localStorage.getItem('actualite-concours-etat-v1') ?? '{}');
    return etat.serieQcm;
  });
  expect(apresFausse).toEqual({ actuelle: 0, record: 13 });
});

test('desktop 1440 : navigation gauche, accueil deux colonnes, clavier Réviser, mobile intact', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await expect(page.locator('.semaine-title')).toBeVisible();
  // Navigation à gauche, pleine hauteur, en-tête mobile masqué.
  const nav = await page.locator('nav.bottom').boundingBox();
  expect(nav!.x).toBe(0);
  expect(nav!.width).toBe(232);
  expect(nav!.height).toBeGreaterThanOrEqual(900);
  await expect(page.locator('header.top')).toBeHidden();
  await expect(page.locator('.nav-brand')).toBeVisible();
  // Accueil : coach à gauche, essentiel à droite, même hauteur de départ.
  const coach = await page.locator('main .coach').boundingBox();
  const essentiel = await page.locator('.home-col-essentiel').boundingBox();
  expect(coach!.x).toBeLessThan(essentiel!.x);
  await pasDeDebordement(page);
  await aucunMotInterne(page);
  await page.screenshot({ path: 'captures/desktop-01-accueil.png' });

  // Actualités : trois domaines sur une ligne, période active visible.
  await page.getByRole('button', { name: 'Actualités', exact: true }).click();
  const domaines = page.locator('.domaine-card');
  await expect(domaines).toHaveCount(3);
  const y = await Promise.all([0, 1, 2].map(async (i) => (await domaines.nth(i).boundingBox())!.y));
  expect(Math.max(...y) - Math.min(...y)).toBeLessThan(2);
  await expect(page.getByText(/Période affichée/)).toBeVisible();
  await domaines.first().click();
  await expect(page.locator('.actus-themes')).toBeVisible();
  const themes = page.locator('.theme-block');
  const t0 = await themes.nth(0).boundingBox();
  const t1 = await themes.nth(1).boundingBox();
  expect(t1!.x).toBeGreaterThan(t0!.x);
  await pasDeDebordement(page);

  // Réviser au clavier : Espace révèle, flèche droite note « Je sais ».
  await page.getByRole('button', { name: 'Réviser', exact: true }).click();
  await page.getByRole('button', { name: 'Réviser 10 cartes', exact: true }).click();
  await expect(page.locator('.flash-card')).toBeVisible();
  await expect(page.locator('.clavier-aide')).toBeVisible();
  await page.keyboard.press('Space');
  await expect(page.getByRole('button', { name: 'Je sais', exact: true })).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByText('Carte 2/10')).toBeVisible({ timeout: 10_000 });

  // QCM centré dans la zone de contenu.
  await page.getByRole('button', { name: 'QCM', exact: true }).click();
  await page.locator('.action-row', { hasText: 'Par thématique' }).click();
  await page.locator('.action-row', { hasText: 'Sport' }).first().click();
  await page.locator('.action-row', { hasText: '10 questions' }).click();
  await expect(page.locator('.statement')).toBeVisible();
  const carte = await page.locator('main.view-test .card').first().boundingBox();
  expect(carte!.x).toBeGreaterThan(232);
  expect(carte!.width).toBeLessThanOrEqual(840);
  await pasDeDebordement(page);

  // Retour mobile : navigation basse, en-tête, aucun élément desktop.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.locator('.semaine-title')).toBeVisible();
  const navMobile = await page.locator('nav.bottom').boundingBox();
  expect(navMobile!.width).toBe(390);
  expect(navMobile!.y).toBeGreaterThan(700);
  await expect(page.locator('header.top')).toBeVisible();
  await expect(page.locator('.nav-brand')).toBeHidden();
  await pasDeDebordement(page);
});
