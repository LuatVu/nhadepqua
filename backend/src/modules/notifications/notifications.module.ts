import { Module } from '@nestjs/common';
import { MailService } from './mail.service.js';

/** E-mail (and later push) to users. */
@Module({
  providers: [MailService],
  exports: [MailService],
})
export class NotificationsModule {}
