import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { AuthenticationRegistry, JwtBearerProvider, type JwtClaims } from '@nestjs/authentication';
import { IsNull, Repository } from 'typeorm';
import { UserEntity } from '../users/user.entities.js';

/**
 * Our own access tokens (`Authorization: Bearer`). The user is loaded on every request,
 * so a locked or deleted account is refused at once, before its token expires.
 */
@Injectable()
export class JwtAuth extends JwtBearerProvider<UserEntity> {
  constructor(
    @InjectRepository(UserEntity) private readonly users: Repository<UserEntity>,
    registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerProvider(this);
  }

  protected validate(claims: JwtClaims): Promise<UserEntity | null> {
    return this.users.findOneBy({ id: claims.sub!, status: 'ACTIVE', deletedAt: IsNull() });
  }
}
