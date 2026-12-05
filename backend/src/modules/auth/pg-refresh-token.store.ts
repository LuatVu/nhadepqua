import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import {
  AuthenticationStorage,
  type RefreshTokenRecord,
  type RefreshTokenStore,
} from '@nestjs/authentication';
import { DataSource } from 'typeorm';

interface Row {
  token_hash: string;
  family_id: string;
  user_id: string;
  created_at: Date;
  expires_at: Date;
  family_expires_at: Date;
  used_at: Date | null;
  claims: Record<string, unknown> | null;
}

/**
 * Refresh tokens in PostgreSQL (migration AuthTokenStore). Rules of the contract:
 * markRefreshTokenUsed is one conditional UPDATE; a revoked family stays revoked for
 * tokens saved later (separate revocation table); optional fields come back undefined.
 */
@Injectable()
export class PgRefreshTokenStore implements RefreshTokenStore {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    storage: AuthenticationStorage,
  ) {
    storage.registerSource({ refreshTokens: this });
  }

  async getRefreshToken(id: string): Promise<RefreshTokenRecord | undefined> {
    const rows: Row[] = await this.db.query('SELECT * FROM refresh_tokens WHERE token_hash = $1', [id]);
    const row = rows[0];
    if (!row) return undefined;
    return {
      id: row.token_hash,
      familyId: row.family_id,
      userId: row.user_id,
      createdAt: row.created_at,
      expiresAt: row.expires_at,
      familyExpiresAt: row.family_expires_at,
      ...(row.used_at ? { usedAt: row.used_at } : {}),
      ...(row.claims ? { claims: row.claims } : {}),
    };
  }

  async saveRefreshToken(record: RefreshTokenRecord): Promise<void> {
    // Keep the tables bounded: a family past its absolute limit can never be used again.
    await this.db.query('DELETE FROM refresh_tokens WHERE family_expires_at < $1', [record.createdAt]);
    await this.db.query(
      'DELETE FROM refresh_token_family_revocations WHERE family_expires_at < $1',
      [record.createdAt],
    );
    await this.db.query(
      `INSERT INTO refresh_tokens
         (token_hash, family_id, user_id, created_at, expires_at, family_expires_at, used_at, claims)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        record.id,
        record.familyId,
        record.userId,
        record.createdAt,
        record.expiresAt,
        record.familyExpiresAt,
        record.usedAt ?? null,
        record.claims ? JSON.stringify(record.claims) : null,
      ],
    );
  }

  async markRefreshTokenUsed(id: string, at: Date): Promise<boolean> {
    const [, affected]: [unknown, number] = await this.db.query(
      'UPDATE refresh_tokens SET used_at = $2 WHERE token_hash = $1 AND used_at IS NULL',
      [id, at],
    );
    return affected === 1;
  }

  async revokeRefreshTokenFamily(familyId: string): Promise<void> {
    await this.db.query(
      `INSERT INTO refresh_token_family_revocations (family_id, user_id, family_expires_at)
       SELECT $1::text, max(user_id), max(family_expires_at)
       FROM refresh_tokens WHERE family_id = $1
       ON CONFLICT (family_id) DO NOTHING`,
      [familyId],
    );
  }

  async isRefreshTokenFamilyRevoked(familyId: string): Promise<boolean> {
    const rows: unknown[] = await this.db.query(
      'SELECT 1 FROM refresh_token_family_revocations WHERE family_id = $1',
      [familyId],
    );
    return rows.length > 0;
  }

  async revokeUserRefreshTokens(userId: string): Promise<void> {
    await this.db.query(
      `INSERT INTO refresh_token_family_revocations (family_id, user_id, family_expires_at)
       SELECT family_id, $1::text, max(family_expires_at)
       FROM refresh_tokens WHERE user_id = $1 GROUP BY family_id
       ON CONFLICT (family_id) DO NOTHING`,
      [userId],
    );
  }
}
