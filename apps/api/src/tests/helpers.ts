import app from 'app';
import request from 'supertest';

import { userService } from 'resources/user';

import { securityUtil } from 'utils';

import { User } from 'types';

const DEFAULT_PASSWORD = 'Password123!';

export const createTestUser = async (overrides: Partial<User> = {}) => {
  const passwordHash = await securityUtil.hashPassword(DEFAULT_PASSWORD);
  const now = Date.now();

  return userService.insertOne({
    firstName: `Test${now}`,
    lastName: 'User',
    email: `test+${now}@example.com`,
    passwordHash,
    isEmailVerified: true,
    credits: 5,
    ...overrides,
  });
};

export const createAuthAgent = async (overrides: Partial<User> = {}) => {
  const user = await createTestUser(overrides);
  const agent = request.agent(app.callback());

  await agent
    .post('/account/sign-in')
    .send({ email: user.email, password: DEFAULT_PASSWORD })
    .expect(200);

  return { agent, user };
};
