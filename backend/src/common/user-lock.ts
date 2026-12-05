import type { EntityManager } from 'typeorm';

/**
 * Serialises every money and quota change of one user (LedgerService, PackagesService).
 * Always taken first, before the wallet or a package row, so two services never lock
 * in opposite orders.
 */
export async function lockUser(em: EntityManager, userId: string): Promise<void> {
  await em.query('SELECT 1 FROM users WHERE id = $1 FOR UPDATE', [userId]);
}
