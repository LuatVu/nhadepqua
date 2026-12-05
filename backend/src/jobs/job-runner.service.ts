import { Injectable, Logger } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';

/**
 * Runs one job at most once at a time across every worker (a Postgres advisory lock on
 * top of BullMQ's single delivery, so a slow run never overlaps the next) and records it
 * in job_runs: start, end, rows affected, error (backend/CLAUDE.md).
 */
@Injectable()
export class JobRunner {
  private readonly logger = new Logger(JobRunner.name);

  constructor(@InjectDataSource() private readonly db: DataSource) {}

  async run(name: string, work: () => Promise<number>): Promise<'SUCCESS' | 'FAILED' | 'SKIPPED'> {
    const runner = this.db.createQueryRunner();
    await runner.connect();
    try {
      const [{ locked }]: { locked: boolean }[] = await runner.query(
        'SELECT pg_try_advisory_lock(hashtext($1)) AS locked',
        [`job:${name}`],
      );
      if (!locked) {
        await this.db.query(`INSERT INTO job_runs (job_name, status, finished_at) VALUES ($1, 'SKIPPED', now())`, [name]);
        return 'SKIPPED';
      }
      const [{ id }]: { id: string }[] = await this.db.query(
        'INSERT INTO job_runs (job_name) VALUES ($1) RETURNING id',
        [name],
      );
      try {
        const affected = await work();
        await this.db.query(
          `UPDATE job_runs SET status = 'SUCCESS', finished_at = now(), affected_rows = $2 WHERE id = $1`,
          [id, affected],
        );
        if (affected) this.logger.log(`${name}: ${affected} row(s)`);
        return 'SUCCESS';
      } catch (error) {
        const message = (error as Error).message ?? String(error);
        this.logger.error(`${name} failed: ${message}`);
        await this.db.query(`UPDATE job_runs SET status = 'FAILED', finished_at = now(), error = $2 WHERE id = $1`, [
          id,
          message.slice(0, 2000),
        ]);
        return 'FAILED';
      } finally {
        await runner.query('SELECT pg_advisory_unlock(hashtext($1))', [`job:${name}`]);
      }
    } finally {
      await runner.release();
    }
  }
}
