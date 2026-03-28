import { test, expect } from '@playwright/test';

test('Given the app is running, when visiting home, then the shell renders', async ({ page }) => {
  await test.step('Arrange: open home page', async () => {
    await page.goto('/');
  });

  await test.step('Act: locate the body', async () => {
    const body = page.locator('body');
    await expect(body).toBeVisible();
  });
});
