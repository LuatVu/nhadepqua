import { Column, Entity, PrimaryColumn } from 'typeorm';

export type UserStatus = 'ACTIVE' | 'LOCKED' | 'DELETED';
export type AuthProvider = 'GOOGLE' | 'FACEBOOK' | 'APPLE' | 'DEV';

@Entity('users')
export class UserEntity {
  @PrimaryColumn('uuid') id: string;
  @Column('text', { name: 'display_name' }) displayName: string;
  @Column('text', { nullable: true }) email: string | null;
  @Column('boolean', { name: 'email_verified' }) emailVerified: boolean;
  /** Contact phone, not verified in the MVP (Q4). */
  @Column('text', { nullable: true }) phone: string | null;
  @Column('text', { name: 'avatar_key', nullable: true }) avatarKey: string | null;
  @Column('text') status: UserStatus;
  @Column('timestamptz', { name: 'last_login_at', nullable: true }) lastLoginAt: Date | null;
  @Column({ type: 'timestamptz', name: 'created_at', insert: false, update: false }) createdAt: Date;
  @Column('timestamptz', { name: 'updated_at' }) updatedAt: Date;
  @Column('timestamptz', { name: 'deleted_at', nullable: true }) deletedAt: Date | null;
}

/** One sign-in method of a user (UC-AUTH-05): unique by (provider, provider_user_id). */
@Entity('auth_identities')
export class AuthIdentityEntity {
  @PrimaryColumn('uuid') id: string;
  @Column('uuid', { name: 'user_id' }) userId: string;
  @Column('text') provider: AuthProvider;
  @Column('text', { name: 'provider_user_id' }) providerUserId: string;
  @Column('text', { nullable: true }) email: string | null;
  @Column('boolean', { name: 'email_is_private_relay' }) emailIsPrivateRelay: boolean;
  /** Apple refresh token, encrypted (SecretBox); used to revoke on account deletion. */
  @Column('text', { name: 'provider_refresh_token', nullable: true })
  providerRefreshToken: string | null;
  @Column({ type: 'timestamptz', name: 'created_at', insert: false, update: false }) createdAt: Date;
  @Column('timestamptz', { name: 'last_used_at', nullable: true }) lastUsedAt: Date | null;
}
