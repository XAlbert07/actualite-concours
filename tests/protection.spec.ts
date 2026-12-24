import { expect, test } from '@playwright/test';

/** Parcours copie de secours Actualité, réseau simulé : le vrai
    serveur est éprouvé à part, casier jetable. */
const CODE = 'NEBILA-ABCDEF-GHJK-MNPQ-RSTV-WXYZ-2345';

test.use({ viewport: { width: 390, height: 844 } });

test.beforeEach(async ({ page }) => {
  let doc: unknown = null;
  let cursor = 0;
  await page.route('**/rest/v1/rpc/**', async (route) => {
    const fn = route.request().url().split('/').pop();
    const body = route.request().postDataJSON() as Record<string, unknown>;
    const json = (data: unknown) => route.fulfill({
      contentType: 'application/json', body: JSON.stringify(data),
    });
    if (fn === 'sync2_create') {
      expect(body.p_app).toBe('actualite');
      return json({ code: CODE, token: 'jeton-test', cursor: 0, doc: null, app: 'actualite' });
    }
    if (fn === 'sync2_push') {
      doc = body.p_doc; cursor += 1;
      return json({ cursor, applied: true, app: 'actualite' });
    }
    if (fn === 'sync2_pull') {
      return json({ cursor, doc, updated_at: null, app: 'actualite', devices: [] });
    }
    if (fn === 'sync2_link') {
      expect(body.p_app).toBe('actualite');
      return json({
        token: 'jeton-lie', cursor: 1, app: 'actualite', updated_at: null,
        devices: [],
        doc: {
          version: 1, app: 'actualite', updatedAt: 1, resetAt: 0,
          meta: { serieEpoch: 0, serieUpdatedAt: 0, recordEpoch: 0 },
          state: {
            lus: ['fait-x'], favoris: [], aRevoir: [], qcm: {}, cartes: {},
            session: null, serieQcm: { actuelle: 3, record: 9 },
            sessionCartes: null, planJour: null, testsTermines: 2,
            derniereEditionVue: null, notificationsVues: [],
            notificationsTelephone: [], coachId: 'robo', nomUtilisateur: '',
            joursActivite: ['2026-12-23', '2026-12-24'],
          },
        },
      });
    }
    if (fn === 'sync2_revoke_self') return json({ revoked: true });
    if (fn === 'sync2_delete_space') return json({ deleted: true, app: 'actualite' });
    if (fn === 'sync2_regenerate') return json({ code: CODE });
    return json({});
  });
});

test('créer sa clé depuis Actualité seule, case obligatoire, état protégé', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Protéger ma série/ }).first().click();
  await expect(page.getByRole('button', { name: /J’ai déjà ma clé Nebila/ })).toBeVisible();
  await page.getByRole('button', { name: 'Créer ma clé' }).click();
  await expect(page.getByText(CODE)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Continuer' })).toBeDisabled();
  await page.getByLabel(/Je l’ai gardée/).check();
  await page.getByRole('button', { name: 'Continuer' }).click();
  await expect(page.getByText('Série protégée')).toBeVisible();
});

test('lier avec la clé Nebila : aperçu avant fusion', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Protéger ma série/ }).first().click();
  await page.getByRole('button', { name: /J’ai déjà ma clé Nebila/ }).click();
  await page.getByLabel('Ta clé de récupération').fill(CODE);
  await page.getByRole('button', { name: 'Lier cet appareil' }).click();
  await expect(page.getByText('Avant de fusionner')).toBeVisible();
  await expect(page.getByText(/record 9/).first()).toBeVisible();
  await page.getByRole('button', { name: /Fusionner/ }).click();
  await expect(page.getByText('Série protégée')).toBeVisible();
});
