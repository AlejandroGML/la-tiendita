import { expect, type Page } from '@playwright/test';
import * as S from './selectors';

/**
 * Navigate from the catalog to the first product, choose its first in-stock
 * variant when it has variants, and add one unit to the cart.
 */
export async function addFirstProductToCart(page: Page): Promise<void> {
  await page.goto('/productos');
  await page.waitForLoadState('networkidle');

  const firstCard = page.locator(S.productCard).first();
  await expect(firstCard).toBeVisible({ timeout: 10_000 });
  await firstCard.click();
  await expect(page).toHaveURL(/\/productos\/.+/);
  await expect(page.locator('h1.display').first()).toBeVisible({ timeout: 10_000 });

  const sizeButton = page.locator('.size-btn:not([disabled])').first();
  if ((await sizeButton.count()) > 0) {
    await sizeButton.click();
  }

  const colorSwatch = page.locator('.color-swatch:not([disabled])').first();
  if ((await colorSwatch.count()) > 0) {
    await colorSwatch.click();
  }

  const addButton = page.locator('.td-detail-cta .td-btn-add');
  await expect(addButton).toBeVisible({ timeout: 8_000 });
  await expect(addButton).toBeEnabled({ timeout: 5_000 });

  const addResponse = page.waitForResponse(
    (res) => res.url().includes('/api/v1/cart') && res.request().method() === 'POST',
  );
  await addButton.click();
  const response = await addResponse;
  expect(response.ok()).toBe(true);
}
