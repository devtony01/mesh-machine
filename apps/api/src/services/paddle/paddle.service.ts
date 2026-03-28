import { Environment, Paddle } from '@paddle/paddle-node-sdk';
import { ClientSession } from '@paralect/node-mongo';

import { userService } from 'resources/user';

import config from 'config';

import db from 'db';

import logger from 'logger';

import { User } from 'types';

const apiKey = config.PADDLE_API_KEY || '';
const paddleEnvironment = config.PADDLE_ENV === 'sandbox' ? Environment.sandbox : Environment.production;

const paddle = new Paddle(apiKey, {
  environment: paddleEnvironment,
});

logger.info(`[Paddle] initialized in ${paddleEnvironment} mode`);

const attachPaddleCustomerId = async (userId: string, paddleId: string, session?: ClientSession) =>
  userService.atomic.updateOne(
    {
      _id: userId,
      $or: [{ paddleId: { $exists: false } }, { paddleId: null }, { paddleId: '' }],
    },
    {
      $set: {
        paddleId,
      },
    },
    {},
    { session },
  );

const createAndAttachPaddleAccount = async (user: User, session?: ClientSession): Promise<void | null> => {
  try {
    if (!config.PADDLE_API_KEY) {
      throw new Error('Paddle API key is not provided');
    }

    if (user.paddleId) return null;

    const currentUser = await userService.findOne({ _id: user._id }, {}, session ? { session } : undefined);

    if (!currentUser || currentUser.paddleId) return null;

    const customer = await paddle.customers.create({
      email: currentUser.email,
      name: `${currentUser.firstName} ${currentUser.lastName}`.trim(),
    });

    if (session) {
      const result = await attachPaddleCustomerId(user._id, customer.id, session);

      if (result.matchedCount === 0) {
        logger.warn(`[Paddle] customer ${customer.id} was created but user ${user._id} is already linked`);
      }

      return null;
    }

    await db.withTransaction(async (transactionSession: ClientSession) => {
      const result = await attachPaddleCustomerId(user._id, customer.id, transactionSession);

      if (result.matchedCount === 0) {
        logger.warn(`[Paddle] customer ${customer.id} was created but user ${user._id} is already linked`);
      }
    });

    return null;
  } catch (error) {
    const cause = error instanceof Error && 'cause' in error ? (error as { cause?: unknown }).cause : undefined;

    logger.error(`Error creating paddle account for user ${user._id}`, {
      error,
      cause,
      message: error instanceof Error ? error.message : String(error),
    });
    throw error;
  }
};

export default {
  ...paddle,
  createAndAttachPaddleAccount,
};
