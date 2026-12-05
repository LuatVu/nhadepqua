import { createHmac } from 'node:crypto';
import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwksClient, JwtSigner, JwtVerifier, type JwtClaims } from '@nestjs/authentication';
import { AppException } from '../../common/exceptions/app.exception.js';
import type { Env } from '../../config/env.validation.js';
import type { AuthProvider } from '../users/user.entities.js';

/** What a provider tells us about the person, after its token was verified. */
export interface SocialProfile {
  provider: AuthProvider;
  providerUserId: string;
  email: string | null;
  /** Only a verified, non-relay email may be compared with existing accounts (UC-AUTH-05). */
  emailVerified: boolean;
  emailIsPrivateRelay: boolean;
  displayName: string | null;
  /** Apple: refresh token from the code exchange, kept to revoke on deletion (UC-AUTH-08). */
  providerRefreshToken?: string;
}

export interface SocialCredential {
  provider: 'GOOGLE' | 'FACEBOOK' | 'APPLE';
  /** Google / Apple: id_token. Facebook: user access token. */
  token: string;
  /** Apple: authorization code (first sign-in), exchanged for a refresh token. */
  authorizationCode?: string;
  /** Apple sends the name only to the app, once: the client passes it along. */
  displayName?: string;
}

const GRAPH = 'https://graph.facebook.com/v21.0';
const APPLE = 'https://appleid.apple.com';
const TIMEOUT_MS = 8000;

const invalid = () =>
  new AppException('INVALID_SOCIAL_TOKEN', 'Phiên đăng nhập không hợp lệ, vui lòng thử lại.', HttpStatus.UNAUTHORIZED);
const notConfigured = () =>
  new AppException(
    'PROVIDER_NOT_CONFIGURED',
    'Phương thức đăng nhập này chưa được bật.',
    HttpStatus.SERVICE_UNAVAILABLE,
  );

const list = (value: string) =>
  value
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

/**
 * Verifies a provider token once, at sign-in (UC-AUTH-01..03). After that only our own
 * JWT is used. Tokens are never logged.
 */
@Injectable()
export class SocialVerifierService {
  private readonly logger = new Logger(SocialVerifierService.name);
  private readonly google?: JwtVerifier;
  private readonly apple?: JwtVerifier;
  private readonly appleSigner?: JwtSigner;

  constructor(private readonly config: ConfigService<Env, true>) {
    const googleIds = list(config.get('GOOGLE_CLIENT_IDS'));
    if (googleIds.length) {
      this.google = new JwtVerifier({
        jwks: new JwksClient('https://www.googleapis.com/oauth2/v3/certs'),
        issuer: ['https://accounts.google.com', 'accounts.google.com'],
        audience: googleIds,
        clockTolerance: '30s',
      });
    }
    const appleIds = list(config.get('APPLE_CLIENT_IDS'));
    if (appleIds.length) {
      this.apple = new JwtVerifier({
        jwks: new JwksClient(`${APPLE}/auth/keys`),
        issuer: APPLE,
        audience: appleIds,
        clockTolerance: '30s',
      });
      const key = config.get('APPLE_PRIVATE_KEY').replace(/\\n/g, '\n');
      if (key && config.get('APPLE_TEAM_ID') && config.get('APPLE_KEY_ID')) {
        this.appleSigner = new JwtSigner({
          key,
          alg: 'ES256',
          kid: config.get('APPLE_KEY_ID'),
          issuer: config.get('APPLE_TEAM_ID'),
          audience: APPLE,
          ttl: '5m',
        });
      }
    }
  }

  async verify(credential: SocialCredential): Promise<SocialProfile> {
    switch (credential.provider) {
      case 'GOOGLE':
        return this.verifyGoogle(credential.token);
      case 'FACEBOOK':
        return this.verifyFacebook(credential.token);
      case 'APPLE':
        return this.verifyApple(credential);
    }
  }

  private async verifyGoogle(idToken: string): Promise<SocialProfile> {
    if (!this.google) throw notConfigured();
    const claims = await this.verifyJwt(this.google, idToken);
    return {
      provider: 'GOOGLE',
      providerUserId: claims.sub!,
      email: typeof claims.email === 'string' ? claims.email.toLowerCase() : null,
      emailVerified: claims.email_verified === true,
      emailIsPrivateRelay: false,
      displayName: typeof claims.name === 'string' ? claims.name : null,
    };
  }

  /** debug_token proves the token was issued to our app; /me reads the profile. */
  private async verifyFacebook(accessToken: string): Promise<SocialProfile> {
    const appId = this.config.get('FACEBOOK_APP_ID');
    const secret = this.config.get('FACEBOOK_APP_SECRET');
    if (!appId || !secret) throw notConfigured();
    const debug = await this.getJson<{ data?: { is_valid?: boolean; app_id?: string; user_id?: string } }>(
      `${GRAPH}/debug_token?${new URLSearchParams({ input_token: accessToken, access_token: `${appId}|${secret}` })}`,
    );
    const data = debug?.data;
    if (!data?.is_valid || data.app_id !== appId || !data.user_id) throw invalid();
    const proof = createHmac('sha256', secret).update(accessToken).digest('hex');
    const me = await this.getJson<{ id?: string; name?: string; email?: string }>(
      `${GRAPH}/me?${new URLSearchParams({ fields: 'id,name,email', access_token: accessToken, appsecret_proof: proof })}`,
    );
    if (!me?.id || me.id !== data.user_id) throw invalid();
    return {
      provider: 'FACEBOOK',
      providerUserId: me.id,
      // Facebook returns only confirmed emails; may be absent when the user declined.
      email: me.email ? me.email.toLowerCase() : null,
      emailVerified: Boolean(me.email),
      emailIsPrivateRelay: false,
      displayName: me.name ?? null,
    };
  }

  private async verifyApple(credential: SocialCredential): Promise<SocialProfile> {
    if (!this.apple) throw notConfigured();
    const claims = await this.verifyJwt(this.apple, credential.token);
    const email = typeof claims.email === 'string' ? claims.email.toLowerCase() : null;
    const relay =
      claims.is_private_email === true ||
      claims.is_private_email === 'true' ||
      Boolean(email?.endsWith('@privaterelay.appleid.com'));
    const profile: SocialProfile = {
      provider: 'APPLE',
      providerUserId: claims.sub!,
      email,
      emailVerified: claims.email_verified === true || claims.email_verified === 'true',
      emailIsPrivateRelay: relay,
      displayName: credential.displayName?.trim() || null,
    };
    if (credential.authorizationCode) {
      const clientId = Array.isArray(claims.aud) ? claims.aud[0] : claims.aud;
      profile.providerRefreshToken = await this.appleExchange(credential.authorizationCode, clientId!);
    }
    return profile;
  }

  /** Exchanges the Apple authorization code for a refresh token (kept to revoke later). */
  private async appleExchange(code: string, clientId: string): Promise<string | undefined> {
    if (!this.appleSigner) return undefined;
    const response = await this.post(`${APPLE}/auth/token`, {
      client_id: clientId,
      client_secret: this.appleSigner.sign({ sub: clientId }),
      code,
      grant_type: 'authorization_code',
    });
    if (!response?.ok) {
      this.logger.warn(`Apple code exchange failed: HTTP ${response?.status ?? 'network'}`);
      return undefined;
    }
    const body = (await response.json()) as { refresh_token?: string };
    return body.refresh_token;
  }

  /** UC-AUTH-08: tells Apple the user deleted the account. Best effort. */
  async revokeApple(refreshToken: string): Promise<boolean> {
    if (!this.appleSigner) return false;
    for (const clientId of list(this.config.get('APPLE_CLIENT_IDS'))) {
      const response = await this.post(`${APPLE}/auth/revoke`, {
        client_id: clientId,
        client_secret: this.appleSigner.sign({ sub: clientId }),
        token: refreshToken,
        token_type_hint: 'refresh_token',
      });
      if (response?.ok) return true;
    }
    this.logger.warn('Apple token revocation failed');
    return false;
  }

  private async verifyJwt(verifier: JwtVerifier, token: string): Promise<JwtClaims> {
    try {
      const claims = await verifier.verify(token);
      if (!claims.sub) throw invalid();
      return claims;
    } catch (error) {
      if (error instanceof AppException) throw error;
      throw invalid();
    }
  }

  private async getJson<T>(url: string): Promise<T | null> {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (!response.ok) return null;
      return (await response.json()) as T;
    } catch {
      throw new AppException(
        'PROVIDER_UNAVAILABLE',
        'Không kết nối được tới nhà cung cấp đăng nhập, vui lòng thử lại.',
        HttpStatus.BAD_GATEWAY,
      );
    }
  }

  private async post(url: string, form: Record<string, string>): Promise<Response | null> {
    try {
      return await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams(form),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch {
      return null;
    }
  }
}
