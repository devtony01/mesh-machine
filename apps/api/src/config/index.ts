import process from 'node:process';
import { z } from 'zod';

import configUtil from 'utils/config.util';

/**
 * Specify your environment variables schema here.
 * This way you can ensure the app isn't built with invalid env vars.
 */
const schema = z.object({
  APP_ENV: z.enum(['development', 'staging', 'production']),
  IS_DEV: z.preprocess(() => process.env.APP_ENV === 'development', z.boolean()),
  PORT: z.coerce.number().optional().default(3001),
  API_URL: z.string(),
  WEB_URL: z.string(),
  MONGO_URI: z.string(),
  MONGO_DB_NAME: z.string(),
  REDIS_URI: z.string().optional(),
  REDIS_ERRORS_POLICY: z.enum(['throw', 'log']).default('log'),
  RESEND_API_KEY: z.string().optional(),
  MAILPIT_SMTP_URL: z.string().optional(),
  ADMIN_KEY: z.string().optional(),
  MIXPANEL_API_KEY: z.string().optional(),
  CLOUD_STORAGE_ENDPOINT: z.string().optional(),
  CLOUD_STORAGE_PUBLIC_ENDPOINT: z.string().optional(),
  CLOUD_STORAGE_FORCE_PATH_STYLE: z.coerce.boolean().optional(),
  CLOUD_STORAGE_BUCKET: z.string().optional(),
  CLOUD_STORAGE_ACCESS_KEY_ID: z.string().optional(),
  CLOUD_STORAGE_SECRET_ACCESS_KEY: z.string().optional(),
  CLOUD_STORAGE_REGION: z.string().optional(),
  JUICEFS_VOLUME: z.string().optional(),
  JUICEFS_META: z.string().optional(),
  JUICEFS_LIBRARY_PATH: z.string().optional(),
  JUICEFS_ROOT_PREFIX: z.string().optional().default('/users'),
  JUICEFS_IDENTITY_USER: z.string().optional(),
  JUICEFS_IDENTITY_GROUP: z.string().optional(),
  JUICEFS_SUPERUSER: z.string().optional(),
  JUICEFS_SUPERGROUP: z.string().optional(),
  MODAL_ENDPOINT: z.string().optional(),
  MODAL_KEY: z.string().optional(),
  MODAL_SECRET: z.string().optional(),
  AUTORIG_WEBHOOK_SECRET: z.string().optional(),
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  PADDLE_ENV: z.enum(['sandbox', 'production']).optional(),
  PADDLE_API_KEY: z.string().optional(),
  PADDLE_WEBHOOK_SECRET: z.string().optional(),
});

type Config = z.infer<typeof schema>;

const config = configUtil.validateConfig<Config>(schema);

export default config;
