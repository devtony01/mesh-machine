import { test, expect } from '@playwright/test';

test('Given the app is running, when loading home, then the title includes Ship', async ({ page }) => {
  // Arrange
  await page.goto('/');
  // Act
  const title = page;
  // Assert
  await expect(title).toHaveTitle(/ship/i);
});
