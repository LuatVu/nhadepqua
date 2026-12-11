import { Injectable } from '@nestjs/common';
import { MailService } from '../modules/notifications/mail.service.js';
import { LeadsService } from '../modules/projects/leads.service.js';

const BATCH = 100;

/** E-mail queue and personal data retention. */
@Injectable()
export class NotificationJobs {
  constructor(
    private readonly mail: MailService,
    private readonly leads: LeadsService,
  ) {}

  /** Sends queued e-mails (T34), retrying failures with growing delays. */
  sendMail(): Promise<number> {
    return this.mail.sendPending(BATCH);
  }

  /** UC-PROJECT-04: consultation requests are kept 12 months, or 30 days after their page is deleted. */
  purgeLeads(): Promise<number> {
    return this.leads.purge(BATCH * 10);
  }
}
