import { EventName } from '@paddle/paddle-node-sdk';
import { Buffer } from 'node:buffer';
import crypto from 'node:crypto';

import { paddleService } from 'services';

import config from 'config';

import logger from 'logger';

import { AppKoaContext, AppRouter } from 'types';

import paddleHandler from './paddle-handler';

const parseSignature = (signatureHeader: string) =>
  signatureHeader.split(';').reduce<Record<string, string>>((acc, part) => {
    const [key, value] = part.split('=');
    if (key && value) acc[key.trim()] = value.trim();
    return acc;
  }, {});

interface RawBodyRequest {
  rawBody?: string | Buffer;
}

const getRawBody = (ctx: AppKoaContext<unknown, RawBodyRequest>) => {
  if (typeof ctx.request.rawBody === 'string') return ctx.request.rawBody;
  if (Buffer.isBuffer(ctx.request.rawBody)) return ctx.request.rawBody.toString('utf-8');
  const unparsed = ctx.request.body?.[Symbol.for('unparsedBody')];
  if (typeof unparsed === 'string') return unparsed;
  if (Buffer.isBuffer(unparsed)) return unparsed.toString('utf-8');
  return null;
};

const verifySignature = (rawBody: string, signatureHeader: string) => {
  const signature = parseSignature(signatureHeader);
  const signedPayload = `${signature.ts}:${rawBody}`;
  const expected = crypto
    .createHmac('sha256', config.PADDLE_WEBHOOK_SECRET!)
    .update(signedPayload)
    .digest('hex');
  const received = signature.h1 || '';

  return received.length === expected.length && crypto.timingSafeEqual(Buffer.from(received), Buffer.from(expected));
};

async function handler(ctx: AppKoaContext<unknown, RawBodyRequest>) {
  const signatureHeader = ctx.get('paddle-signature');
  const rawBody = getRawBody(ctx);

  ctx.assert(config.PADDLE_WEBHOOK_SECRET, 500, 'PADDLE_WEBHOOK_SECRET is not configured.');
  ctx.assert(signatureHeader, 400, 'Missing Paddle signature header.');
  ctx.assert(rawBody, 400, 'Missing raw webhook body.');

  ctx.assert(verifySignature(rawBody, signatureHeader), 401, 'Invalid Paddle signature.');

  const eventData = await paddleService.webhooks.unmarshal(rawBody, config.PADDLE_WEBHOOK_SECRET, signatureHeader);

  switch (eventData.eventType) {
    case EventName.SubscriptionCreated:
    case EventName.SubscriptionUpdated:
      await paddleHandler.updateUserSubscription(eventData);
      break;

    case EventName.SubscriptionCanceled:
      await paddleHandler.deleteUserSubscription(eventData);
      break;

    default:
      logger.info('Unhandled event type', eventData.eventType);
  }

  ctx.status = 204;
}

export default (router: AppRouter) => {
  router.post('/paddle', handler);
};
