import { HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import { RefreshTokenError, TokenService, type TokenPair } from '@nestjs/authentication';
import { v7 as uuidv7 } from 'uuid';
import { DataSource, EntityManager } from 'typeorm';
import { AppException } from '../../common/exceptions/app.exception.js';
import { SecretBox } from '../../common/secret-box.js';
import type { Env } from '../../config/env.validation.js';
import { AuthIdentityEntity, UserEntity, type AuthProvider } from '../users/user.entities.js';
import type { SocialProfile } from './social-verifier.service.js';

export interface SignInResult {
  tokens: TokenPair;
  user: UserEntity;
  isNewUser: boolean;
}

const PROVIDER_LABELS: Record<AuthProvider, string> = {
  GOOGLE: 'Google',
  FACEBOOK: 'Facebook',
  APPLE: 'Apple',
  DEV: 'Dev',
};

/** "an***@gmail.com": enough for the person to recognise the account, not to harvest it. */
export function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  return `${local.slice(0, 2)}***@${domain}`;
}

const isUniqueViolation = (error: unknown) =>
  typeof error === 'object' && error !== null && (error as { code?: string }).code === '23505';

/**
 * Sign-in with a verified provider profile, account linking (UC-AUTH-05, option C:
 * an email match never merges silently) and our own tokens (UC-AUTH-06/07).
 */
@Injectable()
export class AuthService {
  private readonly secrets: SecretBox;

  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly tokens: TokenService,
    config: ConfigService<Env, true>,
  ) {
    this.secrets = new SecretBox(config.get('TOKEN_ENCRYPTION_KEY'));
  }

  async signIn(profile: SocialProfile): Promise<SignInResult> {
    let found: { user: UserEntity; isNewUser: boolean };
    try {
      found = await this.db.transaction((em) => this.findOrCreate(em, profile));
    } catch (error) {
      // Two first sign-ins of the same identity at once: the other one created it.
      if (!isUniqueViolation(error)) throw error;
      found = await this.db.transaction((em) => this.findOrCreate(em, profile));
    }
    const tokens = await this.tokens.issue(found.user.id, { method: profile.provider.toLowerCase() });
    return { tokens, ...found };
  }

  private async findOrCreate(
    em: EntityManager,
    profile: SocialProfile,
  ): Promise<{ user: UserEntity; isNewUser: boolean }> {
    const now = new Date();
    const identity = await em.findOne(AuthIdentityEntity, {
      where: { provider: profile.provider, providerUserId: profile.providerUserId },
    });
    if (identity) {
      const user = await em.findOneByOrFail(UserEntity, { id: identity.userId });
      this.assertActive(user);
      await em.update(AuthIdentityEntity, identity.id, {
        lastUsedAt: now,
        ...(profile.providerRefreshToken
          ? { providerRefreshToken: this.secrets.encrypt(profile.providerRefreshToken) }
          : {}),
      });
      await em.update(UserEntity, user.id, { lastLoginAt: now });
      return { user, isNewUser: false };
    }

    const email = this.matchableEmail(profile);
    if (email) {
      const owner = await em
        .createQueryBuilder(UserEntity, 'u')
        .where("u.status <> 'DELETED'")
        .andWhere(
          `(lower(u.email) = :email OR EXISTS (
             SELECT 1 FROM auth_identities i
             WHERE i.user_id = u.id AND lower(i.email) = :email AND NOT i.email_is_private_relay))`,
          { email },
        )
        .getOne();
      if (owner) {
        const providers = await em.find(AuthIdentityEntity, { where: { userId: owner.id } });
        throw new AppException(
          'ACCOUNT_LINK_REQUIRED',
          `Email ${maskEmail(email)} đã có tài khoản. Hãy đăng nhập bằng ${providers
            .map((p) => PROVIDER_LABELS[p.provider])
            .join(' hoặc ')} rồi liên kết ${PROVIDER_LABELS[profile.provider]} trong trang Tài khoản.`,
          HttpStatus.CONFLICT,
          { email: maskEmail(email), providers: providers.map((p) => p.provider) },
        );
      }
    }

    const user = em.create(UserEntity, {
      id: uuidv7(),
      displayName: this.displayName(profile),
      email,
      emailVerified: Boolean(email),
      phone: null,
      avatarKey: null,
      status: 'ACTIVE',
      lastLoginAt: now,
      updatedAt: now,
      deletedAt: null,
    });
    await em.insert(UserEntity, user);
    await em.insert(AuthIdentityEntity, this.identityRow(user.id, profile, now));
    return { user, isNewUser: true };
  }

  /** Adds a sign-in method to the signed-in user (the "link" step of option C). */
  async link(userId: string, profile: SocialProfile): Promise<void> {
    await this.db.transaction(async (em) => {
      const existing = await em.findOne(AuthIdentityEntity, {
        where: { provider: profile.provider, providerUserId: profile.providerUserId },
      });
      if (existing?.userId === userId) return;
      if (existing) {
        throw new AppException(
          'IDENTITY_IN_USE',
          `Tài khoản ${PROVIDER_LABELS[profile.provider]} này đang dùng cho một tài khoản khác.`,
          HttpStatus.CONFLICT,
        );
      }
      const sameProvider = await em.findOne(AuthIdentityEntity, {
        where: { userId, provider: profile.provider },
      });
      if (sameProvider) {
        throw new AppException(
          'PROVIDER_ALREADY_LINKED',
          `Tài khoản đã liên kết một tài khoản ${PROVIDER_LABELS[profile.provider]} khác.`,
          HttpStatus.CONFLICT,
        );
      }
      await em.insert(AuthIdentityEntity, this.identityRow(userId, profile, new Date()));
      // First verified email becomes the account email (used to detect duplicates later).
      const email = this.matchableEmail(profile);
      if (email) {
        await em
          .createQueryBuilder()
          .update(UserEntity)
          .set({ email, emailVerified: true, updatedAt: new Date() })
          .where('id = :userId AND email IS NULL', { userId })
          .execute();
      }
    });
  }

  async unlink(userId: string, provider: AuthProvider): Promise<void> {
    await this.db.transaction(async (em) => {
      // Lock the user's identities so two unlinks cannot remove the last two together.
      const identities = await em
        .createQueryBuilder(AuthIdentityEntity, 'i')
        .setLock('pessimistic_write')
        .where('i.user_id = :userId', { userId })
        .getMany();
      const target = identities.find((i) => i.provider === provider);
      if (!target) throw new AppException('NOT_FOUND', 'Chưa liên kết phương thức này.', HttpStatus.NOT_FOUND);
      if (identities.length <= 1) {
        throw new AppException(
          'LAST_IDENTITY',
          'Không thể gỡ phương thức đăng nhập duy nhất của tài khoản.',
          HttpStatus.UNPROCESSABLE_ENTITY,
        );
      }
      await em.delete(AuthIdentityEntity, target.id);
    });
  }

  async refresh(refreshToken: string): Promise<TokenPair> {
    try {
      return await this.tokens.refresh(refreshToken);
    } catch (error) {
      if (error instanceof RefreshTokenError) {
        throw new AppException('SESSION_EXPIRED', 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.', HttpStatus.UNAUTHORIZED);
      }
      throw error;
    }
  }

  async logout(refreshToken: string): Promise<void> {
    await this.tokens.revoke(refreshToken).catch(() => false);
  }

  logoutAll(userId: string): Promise<void> {
    return this.tokens.revokeAll(userId);
  }

  decryptProviderToken(sealed: string): string {
    return this.secrets.decrypt(sealed);
  }

  private assertActive(user: UserEntity): void {
    if (user.status === 'LOCKED') {
      throw new AppException('ACCOUNT_LOCKED', 'Tài khoản đang bị khoá. Vui lòng liên hệ hỗ trợ.', HttpStatus.FORBIDDEN);
    }
    if (user.status !== 'ACTIVE') {
      throw new AppException('ACCOUNT_DELETED', 'Tài khoản đã bị xoá.', HttpStatus.FORBIDDEN);
    }
  }

  /** Email that may identify a person across providers: verified, never an Apple relay. */
  private matchableEmail(profile: SocialProfile): string | null {
    return profile.email && profile.emailVerified && !profile.emailIsPrivateRelay ? profile.email : null;
  }

  private displayName(profile: SocialProfile): string {
    const name = profile.displayName?.trim();
    if (name) return name.slice(0, 100);
    if (profile.email && !profile.emailIsPrivateRelay) return profile.email.split('@')[0].slice(0, 100);
    return 'Người dùng';
  }

  private identityRow(userId: string, profile: SocialProfile, now: Date): AuthIdentityEntity {
    return Object.assign(new AuthIdentityEntity(), {
      id: uuidv7(),
      userId,
      provider: profile.provider,
      providerUserId: profile.providerUserId,
      email: profile.email,
      emailIsPrivateRelay: profile.emailIsPrivateRelay,
      providerRefreshToken: profile.providerRefreshToken
        ? this.secrets.encrypt(profile.providerRefreshToken)
        : null,
      lastUsedAt: now,
    });
  }
}
