import { config } from 'dotenv';

config();

import { auth, authPrisma } from '../src/lib/auth/auth.js';
import { Role } from '../src/generated/prisma/enums.js';

const MIN_PASSWORD_LENGTH = 8;

async function main(): Promise<void> {
  const email = process.env.ADMIN_EMAIL?.trim();
  const password = process.env.ADMIN_PASSWORD;
  const name = process.env.ADMIN_NAME?.trim() || 'Admin';

  if (!email) {
    console.error('ADMIN_EMAIL is required to seed the first admin.');
    process.exitCode = 1;
    return;
  }

  if (!password) {
    console.error('ADMIN_PASSWORD is required to seed the first admin.');
    process.exitCode = 1;
    return;
  }

  if (password.length < MIN_PASSWORD_LENGTH) {
    console.error(
      `ADMIN_PASSWORD must be at least ${MIN_PASSWORD_LENGTH} characters.`,
    );
    process.exitCode = 1;
    return;
  }

  const existingAdmin = await authPrisma.user.findFirst({
    where: { role: Role.ADMIN },
    select: { id: true },
  });

  if (existingAdmin) {
    console.log('An admin already exists. Nothing to do.');
    return;
  }

  const existingUser = await authPrisma.user.findUnique({
    where: { email },
    select: { id: true },
  });

  if (existingUser) {
    console.error(
      `ADMIN_EMAIL ${email} already belongs to a non admin user. Choose another email or promote that user through the API.`,
    );
    process.exitCode = 1;
    return;
  }

  let adminId: string;

  try {
    const created = await auth.api.signUpEmail({
      body: { email, password, name },
    });
    adminId = created.user.id;
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    console.error(`Could not create the admin for ${email}: ${reason}`);
    process.exitCode = 1;
    return;
  }

  await authPrisma.user.update({
    where: { id: adminId },
    data: { role: Role.ADMIN, emailVerified: true },
  });

  console.log(`Admin ${email} created. It can sign in now.`);
}

main()
  .catch((error) => {
    console.error(
      `Seed failed: ${error instanceof Error ? error.message : String(error)}`,
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    await authPrisma.$disconnect();
  });
