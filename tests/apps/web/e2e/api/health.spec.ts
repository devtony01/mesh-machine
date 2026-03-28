import { test, expect } from '@playwright/test';

test('Given the API is reachable, when requesting health, then status is ok', async ({ request }) => {
  // Arrange
  const response = await request.get('/health');

  // Act
  const status = response.status();

  // Assert
  expect(status).toBe(200);
});
