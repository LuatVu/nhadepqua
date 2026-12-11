import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import { type Transporter, createTransport } from 'nodemailer';
import { v7 as uuidv7 } from 'uuid';
import type { DataSource, EntityManager } from 'typeorm';
import type { Env } from '../../config/env.validation.js';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  /** What the e-mail is about, for support (e.g. LEAD + lead id) */
  ref?: { type: string; id: string };
}

/** Attempts before an e-mail is given up (about 1 + 2 + 4 + 8 + 16 minutes apart). */
export const MAX_MAIL_ATTEMPTS = 6;

/** Minutes to wait after the n-th failed attempt. */
export function retryDelayMinutes(attempts: number): number {
  return 2 ** Math.max(0, attempts - 1);
}

interface OutboxRow {
  id: string;
  to_email: string;
  subject: string;
  text_body: string;
  attempts: number;
}

/**
 * Transactional e-mail (T34). Callers add a message to the outbox inside their own
 * transaction, so it is sent only if the business change is saved; the worker sends the
 * queue and retries failures with growing delays. No bulk mail here.
 */
@Injectable()
export class MailService implements OnModuleDestroy {
  private readonly logger = new Logger(MailService.name);
  private transporter?: Transporter;

  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async enqueue(em: EntityManager, message: MailMessage): Promise<void> {
    await em.query(
      `INSERT INTO mail_outbox (id, to_email, subject, text_body, ref_type, ref_id) VALUES ($1, $2, $3, $4, $5, $6)`,
      [uuidv7(), message.to, message.subject, message.text, message.ref?.type ?? null, message.ref?.id ?? null],
    );
  }

  /** Worker job: sends due e-mails one by one; returns how many went out. */
  async sendPending(batch: number): Promise<number> {
    const host = this.config.get('SMTP_HOST', { infer: true });
    const production = this.config.get('NODE_ENV', { infer: true }) === 'production';
    if (!host && production) {
      this.logger.warn('SMTP_HOST is not set: e-mails stay queued');
      return 0;
    }
    let sent = 0;
    for (let i = 0; i < batch; i++) {
      const outcome = await this.db.transaction(async (em) => {
        const [row]: OutboxRow[] = await em.query(
          `SELECT id, to_email, subject, text_body, attempts FROM mail_outbox
           WHERE status = 'PENDING' AND next_attempt_at <= now()
           ORDER BY next_attempt_at LIMIT 1 FOR UPDATE SKIP LOCKED`,
        );
        if (!row) return 'EMPTY' as const;
        try {
          if (host) {
            await this.transport().sendMail({
              from: this.config.get('MAIL_FROM', { infer: true }),
              to: row.to_email,
              subject: row.subject,
              text: row.text_body,
            });
          } else {
            this.logger.log(`E-mail not sent (no SMTP_HOST) to ${row.to_email}: ${row.subject}\n${row.text_body}`);
          }
          await em.query(`UPDATE mail_outbox SET status = 'SENT', sent_at = now(), attempts = attempts + 1, last_error = NULL WHERE id = $1`, [
            row.id,
          ]);
          return 'SENT' as const;
        } catch (error) {
          const attempts = row.attempts + 1;
          const reason = error instanceof Error ? error.message.slice(0, 500) : 'unknown error';
          this.logger.warn(`E-mail ${row.id} failed (attempt ${attempts}): ${reason}`);
          await em.query(
            `UPDATE mail_outbox SET attempts = $2, last_error = $3,
               status = CASE WHEN $2 >= $4 THEN 'FAILED' ELSE 'PENDING' END,
               next_attempt_at = now() + make_interval(mins => $5)
             WHERE id = $1`,
            [row.id, attempts, reason, MAX_MAIL_ATTEMPTS, retryDelayMinutes(attempts)],
          );
          return 'FAILED' as const;
        }
      });
      if (outcome === 'EMPTY') break;
      if (outcome === 'SENT') sent++;
    }
    return sent;
  }

  onModuleDestroy(): void {
    this.transporter?.close();
  }

  private transport(): Transporter {
    this.transporter ??= createTransport({
      host: this.config.get('SMTP_HOST', { infer: true }),
      port: this.config.get('SMTP_PORT', { infer: true }),
      secure: this.config.get('SMTP_SECURE', { infer: true }),
      auth: this.config.get('SMTP_USER', { infer: true })
        ? { user: this.config.get('SMTP_USER', { infer: true }), pass: this.config.get('SMTP_PASSWORD', { infer: true }) }
        : undefined,
    });
    return this.transporter;
  }
}
