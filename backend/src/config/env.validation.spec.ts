import { envValidationSchema } from './env.validation.js';

const base = {
  DB_HOST: 'localhost',
  DB_NAME: 'x',
  DB_USER: 'x',
  DB_PASSWORD: 'x',
  JWT_ACCESS_SECRET: 'a'.repeat(44),
  TOKEN_ENCRYPTION_KEY: Buffer.alloc(32).toString('base64'),
};

describe('envValidationSchema', () => {
  it('accepts a minimal config with providers off', () => {
    const { error, value } = envValidationSchema.validate(base);
    expect(error).toBeUndefined();
    expect(value).toMatchObject({ GOOGLE_CLIENT_IDS: '', DEV_LOGIN_ENABLED: false });
  });

  it('refuses development sign-in in production and a short JWT secret', () => {
    expect(envValidationSchema.validate({ ...base, NODE_ENV: 'production', DEV_LOGIN_ENABLED: true }).error).toBeDefined();
    expect(envValidationSchema.validate({ ...base, DEV_LOGIN_ENABLED: true }).error).toBeUndefined();
    expect(envValidationSchema.validate({ ...base, JWT_ACCESS_SECRET: 'short' }).error).toBeDefined();
  });
});
