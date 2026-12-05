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
}
