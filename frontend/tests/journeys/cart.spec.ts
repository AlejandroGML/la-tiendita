import { test, expect } from '@playwright/test';
import { registerAndLogin, clearTokens, uniqueEmail } from '../fixtures/auth';
import { addFirstProductToCart } from '../fixtures/cart';
import * as S from '../fixtures/selectors';

test.describe('Cart Journey — Item Manipulation', () => {
  test('add to cart from product detail updates badge', async ({ page, request }) => {
    const email = uniqueEmail();
    await registerAndLogin(request, page, email, 'cartBadge1!', 'Badge Tester');

    await addFirstProductToCart(page);

    await expect(page.locator(S.cartBadge)).toBeVisible({ timeout: 5_000 });
    await expect(page.locator(S.cartBadge)).toHaveText('1');

    await clearTokens(page);
  });

  test('update quantity in cart recalculates total', async ({ page, request }) => {
    const email = uniqueEmail();
    await registerAndLogin(request, page, email, 'cartQty1!', 'Qty Tester');
    await addFirstProductToCart(page);

    await page.goto('/carrito');
    await page.waitForLoadState('networkidle');

    const cartItems = page.locator(S.cartItemRows);
    await expect(cartItems.first()).toBeVisible({ timeout: 10_000 });

    const parseSek = (text: string | null) =>
      Number((text ?? '').replace(/[^\d,.-]/g, '').replace(',', '.'));
    const total = page.locator('.td-sum-total span').last();
    const qty = cartItems.first().locator('.td-qty span');

    await expect(qty).toHaveText('1');
    await expect(total).toBeVisible();
    const totalBefore = parseSek(await total.textContent());
    expect(totalBefore).toBeGreaterThan(0);

    const updateResponse = page.waitForResponse(
      (res) => /\/api\/v1\/cart\/[^/]+$/.test(res.url()) && res.request().method() === 'PUT',
    );
    await cartItems.first().locator('.td-qty button').last().click();
    expect((await updateResponse).ok()).toBe(true);

    await expect(qty).toHaveText('2');
    await expect
      .poll(async () => parseSek(await total.textContent()))
      .toBeCloseTo(totalBefore * 2, 2);

    await clearTokens(page);
  });

  test('remove item from cart shows empty state', async ({ page, request }) => {
    const email = uniqueEmail();
    await registerAndLogin(request, page, email, 'cartRemove1!', 'Remove Tester');
    await addFirstProductToCart(page);

    await page.goto('/carrito');
    await page.waitForLoadState('networkidle');

    const cartItems = page.locator(S.cartItemRows);
    await expect(cartItems.first()).toBeVisible({ timeout: 10_000 });

    await page.locator(S.removeItemButton).first().click();
    const removeResponse = page.waitForResponse(
      (res) => /\/api\/v1\/cart\/[^/]+$/.test(res.url()) && res.request().method() === 'DELETE',
    );
    await page.locator('.p-confirmdialog-accept-button').click();
    expect((await removeResponse).ok()).toBe(true);

    await expect(page.locator(S.cartEmpty)).toBeVisible({ timeout: 10_000 });
    await expect(cartItems).toHaveCount(0);

    await clearTokens(page);
  });

  test('login as user preserves cart state', async ({ page, request }) => {
    const email = uniqueEmail();
    const password = 'cartPersist1!';

    // Register, add item, clear session, login again, verify cart still has the item
    await registerAndLogin(request, page, email, password, 'Persist Tester');
    await addFirstProductToCart(page);

    await clearTokens(page);
    await page.goto('/', { waitUntil: 'networkidle' });

    // Login again
    await page.goto('/login');
    await page.locator('input[type="email"]').fill(email);
    await page.locator('input[type="password"]').fill(password);
    await page.locator('button[type="submit"]').click();
    await expect(page).not.toHaveURL(/\/login/);

    await page.goto('/carrito');
    await page.waitForLoadState('networkidle');
    await expect(page.locator(S.cartPage)).toBeVisible({ timeout: 8_000 });
    await expect(page.locator(S.cartItemRows).first()).toBeVisible({ timeout: 10_000 });

    await clearTokens(page);
  });
});
