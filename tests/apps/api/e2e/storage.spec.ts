import { assertStatus, extractCookie, randomEmail, toApiUrl } from './test-utils';
import { deleteAllMessages, getMessage, listMessages } from 'tests/helpers/mailpit.client';
import { deleteAllObjects, ensureBucket, listObjects, minioBucket } from 'tests/helpers/minio.client';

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

const createVerifiedUser = async () => {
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
  const verificationToken = (mailpitToken ?? signUpBody.emailVerificationToken) as string;

  const verifyResponse = await fetch(toApiUrl(`/account/verify-email?token=${encodeURIComponent(verificationToken)}`), {
    redirect: 'manual',
  });
  if (![302, 303, 307, 308].includes(verifyResponse.status)) {
    throw new Error(`Unexpected verify status: ${verifyResponse.status}`);
  }

  const signInResponse = await fetch(toApiUrl('/account/sign-in'), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  assertStatus(signInResponse, 200);
  const accessCookie = extractCookie(signInResponse);
  if (!accessCookie) {
    throw new Error('Missing auth cookie');
  }

  return { accessCookie };
};

const getKeyFromUrl = (uri: string): string => {
  const url = new URL(uri);
  const path = url.pathname.replace(/^\/+/, '');
  return path.startsWith(`${minioBucket}/`) ? path.slice(minioBucket.length + 1) : path;
};

describe('Storage e2e tests', () => {
  it('Given an authenticated user, when uploading a mesh, then the file exists in MinIO', async () => {
    await ensureBucket();
    await deleteAllObjects();

    const { accessCookie } = await createVerifiedUser();

    const formData = new FormData();
    const file = new File([new Uint8Array([1, 2, 3, 4])], 'mesh.glb', { type: 'model/gltf-binary' });
    formData.append('mesh', file);

    const uploadResponse = await fetch(toApiUrl('/autorig/uploads'), {
      method: 'POST',
      headers: { cookie: accessCookie },
      body: formData,
    });

    assertStatus(uploadResponse, 200);
    const body = await uploadResponse.json();
    const uri = body?.uris?.[0];
    if (!uri) {
      throw new Error('Expected upload uri');
    }

    const key = getKeyFromUrl(uri);
    const keys = await listObjects();

    expect(keys).toContain(key);
  });
});
