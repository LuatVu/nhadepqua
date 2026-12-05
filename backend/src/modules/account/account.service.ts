import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { AppException } from '../../common/exceptions/app.exception.js';
import { AuthService } from '../auth/auth.service.js';
import { SocialVerifierService } from '../auth/social-verifier.service.js';
import { UploadEntity } from '../uploads/upload.entity.js';
import { UploadsService } from '../uploads/uploads.service.js';
import { AuthIdentityEntity, UserEntity } from '../users/user.entities.js';
import type { IdentityDto, UpdateMeBody } from './dto/account.dto.js';

/** Profile (UC-PROFILE-01), sign-in methods (UC-AUTH-05) and deletion (UC-AUTH-08). */
@Injectable()
export class AccountService {
  private readonly logger = new Logger(AccountService.name);

  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly uploads: UploadsService,
    private readonly auth: AuthService,
    private readonly verifier: SocialVerifierService,
  ) {}

  async update(user: UserEntity, body: UpdateMeBody): Promise<UserEntity> {
    const avatar =
      body.avatarUploadId != null
        ? (await this.uploads.requireUsable(user.id, [body.avatarUploadId], 'AVATAR'))[0]
        : undefined;
    return this.db.transaction(async (em) => {
      const current = await em.findOneByOrFail(UserEntity, { id: user.id });
      const changes: Partial<UserEntity> = { updatedAt: new Date() };
      if (body.displayName !== undefined) changes.displayName = body.displayName;
      if (body.phone !== undefined) changes.phone = body.phone;
      if (body.avatarUploadId !== undefined) {
        changes.avatarKey = avatar?.storageKey ?? null;
        if (current.avatarKey && current.avatarKey !== changes.avatarKey) {
          await em.update(UploadEntity, { storageKey: current.avatarKey, userId: user.id }, { status: 'ORPHANED' });
        }
        if (avatar) await em.update(UploadEntity, { id: avatar.id }, { status: 'ATTACHED', attachedAt: new Date() });
      }
      await em.update(UserEntity, { id: user.id }, changes);
      return Object.assign(current, changes);
    });
  }

  async identities(userId: string): Promise<IdentityDto[]> {
    const rows = await this.db.getRepository(AuthIdentityEntity).find({
      where: { userId },
      order: { createdAt: 'ASC' },
    });
    return rows.map((row) => ({
      provider: row.provider,
      email: row.email,
      createdAt: row.createdAt.toISOString(),
      lastUsedAt: row.lastUsedAt?.toISOString() ?? null,
    }));
  }

  /**
   * UC-AUTH-08: revoke Apple, anonymise personal data, hide the user's posts, drop
   * sign-in methods and favourites, end every session. Ledger rows (later) are kept.
   */
  async delete(userId: string): Promise<void> {
    const identities = await this.db.getRepository(AuthIdentityEntity).findBy({ userId });
    for (const identity of identities) {
      if (identity.provider === 'APPLE' && identity.providerRefreshToken) {
        try {
          await this.verifier.revokeApple(this.auth.decryptProviderToken(identity.providerRefreshToken));
        } catch (error) {
          this.logger.warn(`Apple revocation for a deleted account failed: ${String(error)}`);
        }
      }
    }
    await this.db.transaction(async (em) => {
      const now = new Date();
      const result = await em
        .createQueryBuilder()
        .update(UserEntity)
        .set({
          displayName: 'Người dùng đã xoá',
          email: null,
          emailVerified: false,
          phone: null,
          avatarKey: null,
          status: 'DELETED',
          deletedAt: now,
          updatedAt: now,
        })
        .where("id = :userId AND status <> 'DELETED'", { userId })
        .execute();
      if (!result.affected) throw new AppException('NOT_FOUND', 'Không tìm thấy tài khoản.', HttpStatus.NOT_FOUND);
      await em.query(
        `UPDATE posts SET deleted_at = $2, updated_at = $2, contact_phone = '', contact_name = ''
         WHERE user_id = $1 AND deleted_at IS NULL`,
        [userId, now],
      );
      await em.delete(AuthIdentityEntity, { userId });
      await em.query('DELETE FROM post_favorites WHERE user_id = $1', [userId]);
      await em.update(UploadEntity, { userId, status: 'PENDING' }, { status: 'ORPHANED' });
    });
    await this.auth.logoutAll(userId);
  }
}
