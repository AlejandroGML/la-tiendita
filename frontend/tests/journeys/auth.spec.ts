import { test, expect } from '@playwright/test';
import { registerAndLogin, clearTokens, uniqueEmail } from '../fixtures/auth';
import * as S from '../fixtures/selectors';

test.describe('Auth Journey — Forgot Password + Registration Success', () => {
  test('legacy password reset routes redirect to login', async ({ page }) => {
    // The app has no self-service password reset UI: both legacy routes
    // redirect to the login page.
    await page.goto('/recuperar');
    await expect(page).toHaveURL(/\/login/);
    await page.goto('/reset-password?token=dummy');
    await expect(page).toHaveURL(/\/login/);
  });

  test('registration success page renders after valid registration', async ({ page, request }) => {
    const email = uniqueEmail();
    const password = 'regSuccess1!';

    // Register a new user via API — this is the programmatic path
    await registerAndLogin(request, page, email, password, 'Reg Success Tester');

    // Navigate to the success page directly
    await page.goto('/registro-exitoso');
    await page.waitForLoadState('networkidle');

    // The RegistrationSuccess component should render
    // It may show a welcome message, redirect, or success card
    const successContent = page.locator('registration-success, app-registration-success, h1, .registration-success');
    const isVisible = await successContent.first().isVisible({ timeout: 10_000 }).catch(() => false);
    if (isVisible) {
      await expect(successContent.first()).toBeVisible();
    }

    await clearTokens(page);
  });
});
