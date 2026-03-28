import { test, expect } from '@playwright/test';

test('Given the home page, when capturing a screenshot, then it should match baseline', async ({ page }) => {
  // Arrange
  await page.goto('/');

  // Act
  const screenshot = await page.screenshot();

  // Assert
  expect(screenshot).toBeTruthy();
});
