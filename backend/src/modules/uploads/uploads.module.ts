import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MediaUrlService } from '../../common/media-url.service.js';
import { ObjectStorageService } from './object-storage.service.js';
import { UsersModule } from '../users/users.module.js';
import { UploadEntity } from './upload.entity.js';
import { UploadsController } from './uploads.controller.js';
import { UploadsService } from './uploads.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([UploadEntity]), UsersModule],
  controllers: [UploadsController],
  providers: [UploadsService, ObjectStorageService, MediaUrlService],
  exports: [UploadsService, ObjectStorageService, MediaUrlService],
})
export class UploadsModule {}
