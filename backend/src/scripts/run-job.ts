import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { envValidationSchema } from '../config/env.validation.js';
import { DatabaseModule } from '../database/database.module.js';
import { BillingJobs } from '../jobs/billing-jobs.service.js';
import { DesignMediaJobs } from '../jobs/design-media-jobs.service.js';
import { JobRunner } from '../jobs/job-runner.service.js';
import { JobsModule } from '../jobs/jobs.module.js';
import { NotificationJobs } from '../jobs/notification-jobs.service.js';
import { scheduledJobs } from '../jobs/scheduler.service.js';

/** Runs one scheduled job now, without Redis: `pnpm job payments.expire-topups`. */
@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true, validationSchema: envValidationSchema }), DatabaseModule, JobsModule],
})
class RunJobModule {}

const name = process.argv[2];
const app = await NestFactory.createApplicationContext(RunJobModule, { logger: ['log', 'warn', 'error'] });
const jobs = scheduledJobs(app.get(BillingJobs), app.get(DesignMediaJobs), app.get(NotificationJobs));
if (!name || !jobs[name]) {
  console.error(`Usage: pnpm job <name>\nJobs: ${Object.keys(jobs).join(', ')}`);
  process.exitCode = 1;
} else {
  const status = await app.get(JobRunner).run(name, jobs[name].run);
  console.log(`${name}: ${status}`);
  if (status === 'FAILED') process.exitCode = 1;
}
await app.close();
