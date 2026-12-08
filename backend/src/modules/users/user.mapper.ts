import { Injectable } from '@nestjs/common';
import { MediaUrlService } from '../../common/media-url.service.js';
import type { MeDto } from '../account/dto/account.dto.js';
import type { UserEntity } from './user.entities.js';

@Injectable()
export class UserMapper {
  constructor(private readonly media: MediaUrlService) {}

  me(user: UserEntity, roles: string[]): MeDto {
    return {
      id: user.id,
      displayName: user.displayName,
      email: user.email,
      phone: user.phone,
      avatarUrl: this.media.url(user.avatarKey),
      createdAt: user.createdAt?.toISOString() ?? new Date().toISOString(),
      roles,
    };
  }
}
