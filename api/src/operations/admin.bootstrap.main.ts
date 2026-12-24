import { NestFactory } from '@nestjs/core';
import { PasswordResetService } from '@nestjs/authentication';
import { AppModule } from '../app.module.js';
import { AuditService } from '../audit/services/audit.service.js';
import { UsersRepository } from '../identity/users/repositories/users.repository.js';
import { UsersService } from '../identity/users/services/users.service.js';
import { new_uuid_v7 } from '../platform/id/uuid.v7.util.js';

/**
 * Provisions the first administrator: a verified account without a password, promoted to admin, who then
 * receives the normal one-time reset link by mail. Refuses to run once an admin exists.
 * Usage: npm run admin:bootstrap -- <email> "<display name>"
 */
const [email, display_name] = process.argv.slice(2);
if (!email || !display_name) {
  process.stderr.write('usage: admin:bootstrap <email> "<display name>"\n');
  process.exit(1);
}

const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
const repository = app.get(UsersRepository, { strict: false });
if ((await repository.count_active_admins()) > 0) {
  process.stderr.write('an administrator already exists; use the console to manage access\n');
  await app.close();
  process.exit(1);
}

const address = email.trim().toLowerCase();
const existing = await repository.find_by_email(address);
const user = existing ?? (await app.get(UsersService, { strict: false }).create_provider_user({ email: address, display_name: display_name.trim() }));
const promoted = await repository.change_access(user._id, user.version, { role: 'admin', status: 'active' });
if (!promoted) {
  process.stderr.write('the account changed while it was being promoted; run the command again\n');
  await app.close();
  process.exit(1);
}
await app.get(AuditService, { strict: false }).record({
  actor_id: 'operator', action: 'bootstrap_admin', target_type: 'user', target_id: user._id, reason: 'first administrator provisioned by the operator', request_id: new_uuid_v7(),
});
app.get(PasswordResetService, { strict: false }).request(address);
process.stdout.write(`administrator ${user._id} created; a one-time password link was queued for the address\n`);
await app.close();
