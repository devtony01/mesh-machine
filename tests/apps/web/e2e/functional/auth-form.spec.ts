import { test, expect } from '@playwright/test';

test('Given the sign-in form, when submitting invalid credentials, then the API responds 400 and UI shows an error', async ({ page }) => {
  // Arrange
  await page.goto('/sign-in');
  await page.getByLabel('Email Address').fill('missing@example.com');
  await page.getByLabel('Password').fill('bad-password');

  // Act
  const responsePromise = page.waitForResponse(
    (response) => response.url().includes('/account/sign-in') && response.request().method() === 'POST',
  );
  await page.getByRole('button', { name: /sign in/i }).click();
  const response = await responsePromise;

  // Assert
  expect(response.status()).toBe(400);
  await expect(page.getByText(/invalid|credentials/i)).toBeVisible();
});
