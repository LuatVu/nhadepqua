/**
 * SQL condition: the owner of a public object (post, design) is an active account.
 * A locked account's content disappears from public pages until it is unlocked
 * (UC-ADMIN-01, A1); the objects themselves keep their status.
 */
export function ownerActive(userIdColumn: string): string {
  return `EXISTS (SELECT 1 FROM users owner WHERE owner.id = ${userIdColumn} AND owner.status = 'ACTIVE')`;
}
