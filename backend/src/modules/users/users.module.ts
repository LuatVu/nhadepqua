import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MediaUrlService } from '../../common/media-url.service.js';
import { AuthIdentityEntity, UserEntity } from './user.entities.js';
import { RolesGuard } from '../../common/roles.guard.js';
import { RolesService } from './roles.service.js';
import { UserMapper } from './user.mapper.js';

@Module({
  imports: [TypeOrmModule.forFeature([UserEntity, AuthIdentityEntity])],
  providers: [UserMapper, MediaUrlService, RolesService, RolesGuard],
  exports: [TypeOrmModule, UserMapper, RolesService, RolesGuard],
})
export class UsersModule {}
