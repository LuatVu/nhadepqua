import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * The free monthly package is granted lazily, on the first publish or quota read of a
 * Vietnam calendar month: at most one grant per user and month, even under concurrency.
 */
export class FreeMonthlyGrant1765000000005 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
CREATE UNIQUE INDEX uq_user_packages_free_monthly
  ON user_packages (user_id, starts_at) WHERE source = 'FREE_MONTHLY';
`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
DROP INDEX uq_user_packages_free_monthly;
`);
  }
}
