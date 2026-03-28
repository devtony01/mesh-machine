import { test, expect } from '@playwright/test';

test('Given a mobile viewport, when visiting home, then the page renders', async ({ page }) => {
  // Arrange
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  // Act
  const body = page.locator('body');
  // Assert
  await expect(body).toBeVisible();
});
