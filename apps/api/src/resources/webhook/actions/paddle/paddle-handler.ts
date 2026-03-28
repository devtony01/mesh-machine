import {
  SubscriptionCanceledEvent,
  SubscriptionCreatedEvent,
  SubscriptionUpdatedEvent,
} from '@paddle/paddle-node-sdk';

import { userService } from 'resources/user';

import { paddleService } from 'services';

import { PaddleCustomData } from 'types';

const updateUserSubscription = async (eventData: SubscriptionCreatedEvent | SubscriptionUpdatedEvent) => {
  const subscription = await paddleService.subscriptions.get(eventData.data.id);
  
  const user = await userService.findOne({ paddleId: subscription.customerId });

  if (user?.subscription?.status === 'paused') {
    await paddleService.subscriptions.resume(subscription.id, {
      effectiveFrom: 'next_billing_period',
    });
  }

  const customData = subscription.items?.[0]?.price?.customData as PaddleCustomData;
  const credits = Number(customData?.credits);

  return userService.atomic.updateOne(
    {
      paddleId: subscription.customerId,
    },
    {
      $set: {
        subscription,
        credits
      },
    },
  );
};

const deleteUserSubscription = async (eventData: SubscriptionCanceledEvent) => {
  const subscription = eventData.data;

  await userService.atomic.updateOne(
    {
      paddleId: subscription.customerId,
    },
    {
      $unset: {
        subscription: '',
        credits: ''
      },
    },
  );
};

export default {
  updateUserSubscription,
  deleteUserSubscription,
};
