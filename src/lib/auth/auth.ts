import { config } from 'dotenv';

config();

import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../generated/prisma/client.js';
import {
  resetPasswordEmail,
  verificationEmail,
} from '../mail/mail.templates.js';
import { sendMailSafely } from '../mail/mail.transport.js';

export const authPrisma = new PrismaClient({
  adapter: new PrismaPg({
    connectionString: process.env.DATABASE_URL as string,
  }),
});

export const auth = betterAuth({
  database: prismaAdapter(authPrisma, {
    provider: 'postgresql',
  }),
  emailAndPassword: {
    enabled: true,
    sendResetPassword: async ({ user, url }) => {
      const { subject, html, text } = resetPasswordEmail({
        name: user.name,
        url,
      });

      await sendMailSafely(
        { type: 'reset-password', to: user.email, subject, html, text },
        user.id,
      );
    },
  },
  emailVerification: {
    sendOnSignUp: true,
    sendVerificationEmail: async ({ user, url }) => {
      const { subject, html, text } = verificationEmail({
        name: user.name,
        url,
      });

      await sendMailSafely(
        { type: 'verification', to: user.email, subject, html, text },
        user.id,
      );
    },
  },
  user: {
    additionalFields: {
      role: {
        type: 'string',
        required: false,
        defaultValue: 'PARTICIPANT',
        input: false,
      },
    },
  },
});
