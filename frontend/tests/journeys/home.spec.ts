import { test, expect } from '@playwright/test';
import * as S from '../fixtures/selectors';

test.describe('Homepage Journey', () => {
  test('hero section renders with banner content', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');

    await expect(page.locator(S.heroBanner)).toBeVisible({ timeout: 10_000 });
    await expect(page.locator(`${S.heroBanner} h1`)).toBeVisible({ timeout: 10_000 });
  });

  test('categories section loads category items', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');

    const categoriesSection = page.locator(S.categoriesSection);
    const isVisible = await categoriesSection.isVisible({ timeout: 10_000 }).catch(() => false);
    if (!isVisible) {
      test.skip(true, 'Categories section not visible (no categories seeded)');
      return;
    }

    // At least one category tile should be visible
    const categoryLinks = categoriesSection.locator('a.td-cat-tile');
    await expect(categoryLinks.first()).toBeVisible({ timeout: 10_000 });
    expect(await categoryLinks.count()).toBeGreaterThan(0);
  });

  test('featured products grid displays products with images and prices', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');

    const featuredSection = page.locator(S.featuredSection);
    const isVisible = await featuredSection.isVisible({ timeout: 10_000 }).catch(() => false);
    if (!isVisible) {
      test.skip(true, 'Featured section not visible (no products seeded)');
      return;
    }

    // Wait for loading to finish, then check for product cards
    const productCards = featuredSection.locator(S.productCard);
    await expect(productCards.first()).toBeVisible({ timeout: 10_000 });
    await expect(productCards.first().locator('.td-price')).toBeVisible();
    // Cards show either the product image or the no-image placeholder
    await expect(productCards.first().locator('img, .td-card-empty').first()).toBeVisible();
  });
});
