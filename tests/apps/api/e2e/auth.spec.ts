import { assertStatus, extractCookie, randomEmail, toApiUrl } from './test-utils';
import { deleteAllMessages, getMessage, listMessages } from 'tests/helpers/mailpit.client';

const extractTokenFromContent = (content: string | null | undefined): string | null => {
  if (!content) return null;
  const match = content.match(/token=([a-zA-Z0-9._-]+)/);
  return match ? decodeURIComponent(match[1]) : null;
};

const getVerificationTokenFromMailpit = async (): Promise<string | null> => {
  const messages = await listMessages();
  const latest = messages.messages?.[0];
  if (!latest) return null;
  const message = await getMessage(latest.ID);
  return (
    extractTokenFromContent(message.HTML) ??
    extractTokenFromContent(message.Text) ??
    extractTokenFromContent(message.Subject)
  );
};

const createUser = async () => {
  const email = randomEmail();
  const password = 'Test123!@#';

  await deleteAllMessages();

  const signUpResponse = await fetch(toApiUrl('/account/sign-up'), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      email,
      password,
      firstName: 'Test',
      lastName: 'User',
    }),
  });

  assertStatus(signUpResponse, 200);
  const signUpBody = await signUpResponse.json();

  const mailpitToken = await getVerificationTokenFromMailpit();

  return {
    email,
    password,
    verificationToken: (mailpitToken ?? signUpBody.emailVerificationToken) as string,
  };
};

const verifyEmail = async (token: string) => {
  const response = await fetch(toApiUrl(`/account/verify-email?token=${encodeURIComponent(token)}`), {
    redirect: 'manual',
  });
  return response;
};

const signIn = async (email: string, password: string) => {
  const response = await fetch(toApiUrl('/account/sign-in'), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  return response;
};

describe('API auth e2e tests', () => {
  it('Given missing credentials, when signing in, then the API returns 400', async () => {
    // Arrange
    const payload = { email: '', password: '' };

    // Act
    const response = await fetch(toApiUrl('/account/sign-in'), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    });

    // Assert
    assertStatus(response, 400);
  });

  it('Given a new user, when signing up and verifying email, then sign-in succeeds', async () => {
    // Arrange
    const { email, password, verificationToken } = await createUser();
    expect(verificationToken).toBeTruthy();

    // Act: verify email (expect redirect)
    const verifyResponse = await verifyEmail(verificationToken);

    // Assert: redirect on verify + cookie set
    expect([302, 303, 307, 308]).toContain(verifyResponse.status);
    const verifyCookie = extractCookie(verifyResponse);
    expect(verifyCookie).toContain('access_token=');

    // Act: sign in
    const signInResponse = await signIn(email, password);

    // Assert: sign in response + cookie
    assertStatus(signInResponse, 200);
    const accessCookie = extractCookie(signInResponse);
    expect(accessCookie).toContain('access_token=');

    // Act: get current account
    const accountResponse = await fetch(toApiUrl('/account'), {
      headers: { cookie: accessCookie ?? '' },
    });

    // Assert: account response
    assertStatus(accountResponse, 200);
    const accountBody = await accountResponse.json();
    expect(accountBody?.email).toBe(email);
    expect(accountBody).toHaveProperty('_id');
    expect(accountBody).toHaveProperty('firstName');
    expect(accountBody).toHaveProperty('lastName');
    expect(accountBody).not.toHaveProperty('passwordHash');

    // Act: sign out
    const signOutResponse = await fetch(toApiUrl('/account/sign-out'), {
      method: 'POST',
      headers: { cookie: accessCookie ?? '' },
    });

    // Assert: sign out response
    assertStatus(signOutResponse, 204);

    // Act: account after sign out
    const accountAfterSignOut = await fetch(toApiUrl('/account'), {
      headers: { cookie: accessCookie ?? '' },
    });

    // Assert: unauthorized after sign out
    expect([401, 403]).toContain(accountAfterSignOut.status);
  });

  it('Given a verified user, when signing in with wrong password, then the API rejects', async () => {
    // Arrange
    const { email, password, verificationToken } = await createUser();
    await verifyEmail(verificationToken);

    // Act
    const signInResponse = await signIn(email, `${password}_wrong`);

    // Assert
    assertStatus(signInResponse, 400);
  });

  it('Given a signed-out session, when signing out again, then the API remains idempotent', async () => {
    // Arrange
    const signOutResponse = await fetch(toApiUrl('/account/sign-out'), { method: 'POST' });

    // Act
    const secondSignOutResponse = await fetch(toApiUrl('/account/sign-out'), { method: 'POST' });

    // Assert
    assertStatus(signOutResponse, 204);
    assertStatus(secondSignOutResponse, 204);
  });

  it('Given a verified user, when requesting a password reset, then a reset token is returned in dev', async () => {
    // Arrange
    const { email, verificationToken } = await createUser();
    await verifyEmail(verificationToken);

    // Act
    const forgotResponse = await fetch(toApiUrl('/account/forgot-password'), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email }),
    });

    // Assert
    assertStatus(forgotResponse, 200);
    const body = await forgotResponse.json();
    expect(body?.resetPasswordToken).toBeTruthy();
  });

  it('Given a reset token, when resetting password, then sign-in with new password succeeds', async () => {
    // Arrange
    const { email, password, verificationToken } = await createUser();
    await verifyEmail(verificationToken);

    const forgotResponse = await fetch(toApiUrl('/account/forgot-password'), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email }),
    });
    assertStatus(forgotResponse, 200);
    const forgotBody = await forgotResponse.json();

    const newPassword = `${password}_reset`;

    // Act
    const resetResponse = await fetch(toApiUrl('/account/reset-password'), {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        token: forgotBody.resetPasswordToken,
        password: newPassword,
      }),
    });

    // Assert
    assertStatus(resetResponse, 204);

    const signInResponse = await signIn(email, newPassword);
    assertStatus(signInResponse, 200);
  });
});
