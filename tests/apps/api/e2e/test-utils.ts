const DEFAULT_API_URL = 'http://api:3001';

export const apiBaseUrl = process.env.API_URL ?? DEFAULT_API_URL;

export const toApiUrl = (path: string): string => {
  if (path.startsWith('/')) {
    return `${apiBaseUrl}${path}`;
  }
  return `${apiBaseUrl}/${path}`;
};

export const randomEmail = (): string => {
  const suffix = Math.random().toString(16).slice(2);
  return `e2e_${Date.now()}_${suffix}@example.com`;
};

export const extractCookie = (response: Response): string | null => {
  const setCookie = response.headers.get('set-cookie');
  if (!setCookie) {
    return null;
  }
  return setCookie.split(';')[0];
};

export const assertStatus = (response: Response, expected: number): void => {
  if (response.status !== expected) {
    throw new Error(`Expected status ${expected}, received ${response.status}`);
  }
};
