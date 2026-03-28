import { test, expect } from '@playwright/test';

const randomEmail = (): string => {
  const suffix = Math.random().toString(16).slice(2);
  return `e2e_${Date.now()}_${suffix}@example.com`;
};

const apiUrl = (path: string, baseURL: string): string => {
  if (path.startsWith('/')) return `${baseURL}${path}`;
  return `${baseURL}/${path}`;
};

test('Given a new user, when signing up, then verify email hint is shown in dev', async ({ page }) => {
  // Arrange
  await page.goto('/sign-up');
  const email = randomEmail();

  // Act
  await page.getByLabel('First Name').fill('Test');
  await page.getByLabel('Last Name').fill('User');
  await page.getByLabel('Email Address').fill(email);
  await page.getByLabel('Password').fill('Password123!');
  await page.getByRole('button', { name: /sign up/i }).click();

  // Assert
  await expect(page.getByText('Thanks!')).toBeVisible();
  await expect(page.getByText(/confirm your email/i)).toBeVisible();
  await expect(page.getByRole('link', { name: /verify email/i })).toBeVisible();
});

test('Given a verified user, when signing in, then the user is redirected to dashboard', async ({ page, request }) => {
  // Arrange
  const baseAPI = (test.info().config.metadata as { apiURL?: string })?.apiURL ?? 'http://api:3001';
  const email = randomEmail();
  const password = 'Password123!';

  const signUpResponse = await request.post(apiUrl('/account/sign-up', baseAPI), {
    data: { email, password, firstName: 'Test', lastName: 'User' },
  });
  expect(signUpResponse.status()).toBe(200);
  const signUpBody = await signUpResponse.json();
  const token = signUpBody.emailVerificationToken as string;
  expect(token).toBeTruthy();

  const verifyResponse = await request.get(
    apiUrl(`/account/verify-email?token=${encodeURIComponent(token)}`, baseAPI),
  );
  expect([302, 303, 307, 308]).toContain(verifyResponse.status());

  // Act
  await page.goto('/sign-in');
  await page.getByLabel('Email Address').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: /sign in/i }).click();

  // Assert
  await expect(page).toHaveURL(/dashboard/i);
});
