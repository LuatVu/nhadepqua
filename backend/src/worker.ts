import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { envValidationSchema } from './config/env.validation.js';
import { DatabaseModule } from './database/database.module.js';
import { JobsModule } from './jobs/jobs.module.js';
import { SchedulerService } from './jobs/scheduler.service.js';

/** The worker process (decisions T28): same code as the API, no HTTP, runs scheduled jobs. */
@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true, validationSchema: envValidationSchema }), DatabaseModule, JobsModule],
  providers: [SchedulerService],
})
class WorkerModule {}

const app = await NestFactory.createApplicationContext(WorkerModule);
app.enableShutdownHooks();
