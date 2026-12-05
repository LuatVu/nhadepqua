import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MediaUrlService } from '../../common/media-url.service.js';
import { AuthIdentityEntity, UserEntity } from './user.entities.js';
import { UserMapper } from './user.mapper.js';

@Module({
  imports: [TypeOrmModule.forFeature([UserEntity, AuthIdentityEntity])],
  providers: [UserMapper, MediaUrlService],
  exports: [TypeOrmModule, UserMapper],
})
export class UsersModule {}
