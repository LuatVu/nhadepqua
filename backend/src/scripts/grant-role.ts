/**
 * Grants (or revokes) a role to an existing user, found by email:
 *
 *   pnpm role:grant you@example.com ADMIN
 *   pnpm role:grant you@example.com DESIGNER      (also creates the designer profile)
 *   pnpm role:grant you@example.com DESIGNER --revoke
 *
 * The user must have signed in once. Logged in admin_audit_logs as done by the user itself.
 * Needed for the first administrator; after that roles are managed at /admin/nhan-vien (UC-ADMIN-07).
 * The rules (last admin, designer profile) are the admin API's (changeRole).
 */
import { DataSource } from 'typeorm';
import { buildDataSourceOptions, type DatabaseEnv } from '../database/data-source-options.js';
import { changeRole } from '../modules/admin/role-changes.js';
import { ROLES, type Role } from '../modules/users/roles.service.js';

try {
  process.loadEnvFile();
} catch {
  // variables provided by the environment
}

const [email, role, flag] = process.argv.slice(2);
if (!email || !ROLES.includes(role as Role) || (flag && flag !== '--revoke')) {
  console.error(`Usage: pnpm role:grant <email> <${ROLES.join('|')}> [--revoke]`);
  process.exit(1);
}
const revoke = flag === '--revoke';

const ds = new DataSource(buildDataSourceOptions(process.env as unknown as DatabaseEnv));
await ds.initialize();
try {
  const users: { id: string }[] = await ds.query(
    // The account email, or the email of a sign-in method (unverified emails stay off users).
    `SELECT DISTINCT u.id FROM users u
     LEFT JOIN auth_identities i ON i.user_id = u.id
     WHERE (lower(u.email) = lower($1) OR lower(i.email) = lower($1)) AND u.deleted_at IS NULL`,
    [email],
  );
  if (users.length !== 1) {
    console.error(users.length ? `Several users have ${email}; grant by hand.` : `No user with email ${email}. Sign in once first.`);
    process.exitCode = 1;
  } else {
    const userId = users[0].id;
    const changed = await ds.transaction((em) =>
      changeRole(em, { actorId: userId, userId, role: role as Role, revoke, reason: 'pnpm role:grant', fromCli: true }),
    );
    console.log(changed ? `${revoke ? 'Revoked' : 'Granted'} ${role} ${revoke ? 'from' : 'to'} ${email}` : 'Nothing to change.');
  }
} finally {
  await ds.destroy();
}
