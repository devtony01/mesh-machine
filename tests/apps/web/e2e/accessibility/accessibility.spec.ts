import { test, expect } from '@playwright/test';

test('Given the home page loads, when rendered, then the main content is visible', async ({ page }) => {
  // Arrange
  await page.goto('/');
  // Act
  const content = page.locator('main, body');
  // Assert
  await expect(content).toBeVisible();
});

test('Given the home page, when scanning the accessibility tree, then it has nodes', async ({ page }) => {
  // Arrange
  await page.goto('/');
  // Act
  const snapshot = await page.accessibility.snapshot();
  // Assert
  expect(snapshot).toBeTruthy();
  expect(snapshot?.children?.length || 0).toBeGreaterThan(0);
});
