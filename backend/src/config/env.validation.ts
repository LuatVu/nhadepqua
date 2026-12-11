import Joi from 'joi';

/**
 * Every environment variable the backend reads. The app refuses to start when
 * one is missing or invalid (docs/conventions: no scattered process.env reads).
 */
export const envValidationSchema = Joi.object({
  NODE_ENV: Joi.string()
    .valid('development', 'test', 'production')
    .default('development'),
  PORT: Joi.number().port().default(4000),

  DB_HOST: Joi.string().required(),
  DB_PORT: Joi.number().port().default(5432),
  DB_NAME: Joi.string().required(),
  DB_USER: Joi.string().required(),
  DB_PASSWORD: Joi.string().required(),
  DB_SSL: Joi.boolean().default(false),

  SWAGGER_ENABLED: Joi.boolean().default(false),

  // Public base URL of uploaded media (Cloudflare R2 bucket behind the CDN)
  MEDIA_BASE_URL: Joi.string().uri().default('https://images.nhadepqua.com.vn/'),
  // Media uploaded by the old system (province pictures)
  LEGACY_MEDIA_BASE_URL: Joi.string().uri().default('https://images.nhadepqua.com.vn/'),

  // Internal JWT access token (HS256): at least 32 bytes, e.g. `openssl rand -base64 32`
  JWT_ACCESS_SECRET: Joi.string().min(32).required(),
  JWT_ACCESS_TTL: Joi.string().default('15m'),
  JWT_REFRESH_TTL: Joi.string().default('30d'),
  JWT_REFRESH_ABSOLUTE_TTL: Joi.string().default('180d'),
  // Encrypts provider refresh tokens kept in the DB (Apple): 32 bytes, base64
  TOKEN_ENCRYPTION_KEY: Joi.string().base64().required(),

  // Social sign-in. Empty = that provider answers PROVIDER_NOT_CONFIGURED.
  // Comma-separated client IDs accepted as the id_token audience (web, iOS, Android).
  GOOGLE_CLIENT_IDS: Joi.string().allow('').default(''),
  FACEBOOK_APP_ID: Joi.string().allow('').default(''),
  FACEBOOK_APP_SECRET: Joi.string().allow('').default(''),
  // Services ID (web) and bundle ID (iOS), comma-separated
  APPLE_CLIENT_IDS: Joi.string().allow('').default(''),
  APPLE_TEAM_ID: Joi.string().allow('').default(''),
  APPLE_KEY_ID: Joi.string().allow('').default(''),
  // Content of the .p8 key; "\n" may be written as literal \n
  APPLE_PRIVATE_KEY: Joi.string().allow('').default(''),
  // Development sign-in without a provider. Never allowed in production.
  DEV_LOGIN_ENABLED: Joi.boolean().default(false),

  // Object storage (Cloudflare R2, S3 API). Public bucket served at MEDIA_BASE_URL.
  S3_ENDPOINT: Joi.string().uri().allow('').default(''),
  S3_REGION: Joi.string().default('auto'),
  S3_ACCESS_KEY_ID: Joi.string().allow('').default(''),
  S3_SECRET_ACCESS_KEY: Joi.string().allow('').default(''),
  S3_PUBLIC_BUCKET: Joi.string().allow('').default(''),
  // Private bucket: original drawing files, downloaded only with short-lived signed URLs (BR-D1)
  S3_PRIVATE_BUCKET: Joi.string().allow('').default(''),
  // Salt of the anonymous session hash of affiliate clicks (no raw IP is stored)
  CLICK_HASH_SALT: Joi.string().allow('').default(''),

  // Public web address: PayOS sends the buyer back here after paying
  WEB_BASE_URL: Joi.string().uri().default('http://localhost:3000'),
  // Queue and job scheduling for the worker process (decisions T28)
  REDIS_URL: Joi.string().uri({ scheme: ['redis', 'rediss'] }).default('redis://localhost:6379'),

  // PayOS top-up (UC-WALLET-02). Empty = top-up answers PAYMENT_UNAVAILABLE.
  PAYOS_CLIENT_ID: Joi.string().allow('').default(''),
  PAYOS_API_KEY: Joi.string().allow('').default(''),
  PAYOS_CHECKSUM_KEY: Joi.string().allow('').default(''),
  PAYOS_API_URL: Joi.string().uri().default('https://api-merchant.payos.vn'),

  // Transactional e-mail (T34, Google Workspace SMTP relay). Empty SMTP_HOST = e-mails are
  // only written to the log (development); in production they wait until it is set.
  SMTP_HOST: Joi.string().allow('').default(''),
  SMTP_PORT: Joi.number().port().default(587),
  // true for port 465 (TLS from the start); false uses STARTTLS
  SMTP_SECURE: Joi.boolean().default(false),
  SMTP_USER: Joi.string().allow('').default(''),
  SMTP_PASSWORD: Joi.string().allow('').default(''),
  MAIL_FROM: Joi.string().default('Nhà Đẹp Quá <no-reply@nhadepqua.com.vn>'),
}).custom((env: { NODE_ENV: string; DEV_LOGIN_ENABLED: boolean }) => {
  if (env.NODE_ENV === 'production' && env.DEV_LOGIN_ENABLED) {
    throw new Error('DEV_LOGIN_ENABLED must be false in production');
  }
  return env;
});

export interface Env {
  NODE_ENV: 'development' | 'test' | 'production';
  PORT: number;
  DB_HOST: string;
  DB_PORT: number;
  DB_NAME: string;
  DB_USER: string;
  DB_PASSWORD: string;
  DB_SSL: boolean;
  SWAGGER_ENABLED: boolean;
  MEDIA_BASE_URL: string;
  LEGACY_MEDIA_BASE_URL: string;
  JWT_ACCESS_SECRET: string;
  JWT_ACCESS_TTL: string;
  JWT_REFRESH_TTL: string;
  JWT_REFRESH_ABSOLUTE_TTL: string;
  TOKEN_ENCRYPTION_KEY: string;
  GOOGLE_CLIENT_IDS: string;
  FACEBOOK_APP_ID: string;
  FACEBOOK_APP_SECRET: string;
  APPLE_CLIENT_IDS: string;
  APPLE_TEAM_ID: string;
  APPLE_KEY_ID: string;
  APPLE_PRIVATE_KEY: string;
  DEV_LOGIN_ENABLED: boolean;
  S3_ENDPOINT: string;
  S3_REGION: string;
  S3_ACCESS_KEY_ID: string;
  S3_SECRET_ACCESS_KEY: string;
  S3_PUBLIC_BUCKET: string;
  S3_PRIVATE_BUCKET: string;
  CLICK_HASH_SALT: string;
  WEB_BASE_URL: string;
  REDIS_URL: string;
  PAYOS_CLIENT_ID: string;
  PAYOS_API_KEY: string;
  PAYOS_CHECKSUM_KEY: string;
  PAYOS_API_URL: string;
  SMTP_HOST: string;
  SMTP_PORT: number;
  SMTP_SECURE: boolean;
  SMTP_USER: string;
  SMTP_PASSWORD: string;
  MAIL_FROM: string;
}
