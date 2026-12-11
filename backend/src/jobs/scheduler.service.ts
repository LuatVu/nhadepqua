import { Injectable, Logger, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue, Worker } from 'bullmq';
import { Redis } from 'ioredis';
import type { Env } from '../config/env.validation.js';
import { BillingJobs } from './billing-jobs.service.js';
import { DesignMediaJobs } from './design-media-jobs.service.js';
import { JobRunner } from './job-runner.service.js';
import { NotificationJobs } from './notification-jobs.service.js';

const QUEUE = 'scheduled-jobs';
const MINUTE = 60_000;

export interface ScheduledJob {
  every: number;
  run: () => Promise<number>;
}

/** Every scheduled job and how often it runs. */
export function scheduledJobs(
  billing: BillingJobs,
  designMedia: DesignMediaJobs,
  notifications: NotificationJobs,
): Record<string, ScheduledJob> {
  return {
    'payments.expire-topups': { every: 5 * MINUTE, run: () => billing.expireTopups() },
    'packages.renew-subscriptions': { every: 10 * MINUTE, run: () => billing.renewSubscriptions() },
    'wallet.expire-promo': { every: 60 * MINUTE, run: () => billing.expirePromo() },
    'designs.process-media': { every: MINUTE / 2, run: () => designMedia.processPending() },
    'mail.send': { every: MINUTE, run: () => notifications.sendMail() },
    'leads.purge': { every: 24 * 60 * MINUTE, run: () => notifications.purgeLeads() },
  };
}

/**
 * Scheduled jobs of the worker process (decisions T28): BullMQ job schedulers on Redis
 * hand each tick to exactly one worker; JobRunner adds the overlap lock and history.
 */
@Injectable()
export class SchedulerService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(SchedulerService.name);
  private connection?: Redis;
  private queue?: Queue;
  private worker?: Worker;

  private readonly jobs: Record<string, ScheduledJob>;

  constructor(
    private readonly config: ConfigService<Env, true>,
    private readonly runner: JobRunner,
    billing: BillingJobs,
    designMedia: DesignMediaJobs,
    notifications: NotificationJobs,
  ) {
    this.jobs = scheduledJobs(billing, designMedia, notifications);
  }

  async onApplicationBootstrap(): Promise<void> {
    this.connection = new Redis(this.config.get('REDIS_URL'), { maxRetriesPerRequest: null });
    this.queue = new Queue(QUEUE, { connection: this.connection });
    for (const [name, job] of Object.entries(this.jobs)) {
      await this.queue.upsertJobScheduler(name, { every: job.every }, {
        name,
        opts: { removeOnComplete: 100, removeOnFail: 100 },
      });
    }
    this.worker = new Worker(
      QUEUE,
      async (bullJob) => {
        const job = this.jobs[bullJob.name];
        if (job) await this.runner.run(bullJob.name, job.run);
      },
      { connection: this.connection, concurrency: 1 },
    );
    this.worker.on('error', (error) => this.logger.error(`Worker error: ${error.message}`));
    this.logger.log(`Scheduled: ${Object.keys(this.jobs).join(', ')}`);
  }

  async onApplicationShutdown(): Promise<void> {
    await this.worker?.close();
    await this.queue?.close();
    this.connection?.disconnect();
  }
}
