import { Logger } from '@nestjs/common';
import { Resend } from 'resend';
import { redact } from '../../common/logging/log-fields.js';

const logger = new Logger('MailTransport');

export type MailType =
  | 'verification'
  | 'reset-password'
  | 'join-confirmation'
  | 'submission-confirmation'
  | 'admin-new-submission'
  | 'admin-event-full'
  | 'results';

export interface OutgoingMail {
  type: MailType;
  to: string;
  subject: string;
  html: string;
  text: string;
}

const DEFAULT_FROM_NAME = 'Hackathon';
const DEFAULT_FROM_ADDRESS = 'no-reply@localhost';

const sender = () => {
  const address = process.env.MAIL_FROM ?? DEFAULT_FROM_ADDRESS;
  const name = process.env.MAIL_FROM_NAME ?? DEFAULT_FROM_NAME;

  return `"${name}" <${address}>`;
};

export const assertMailConfigured = () => {
  if (process.env.NODE_ENV === 'production' && !process.env.RESEND_API_KEY) {
    throw new Error(
      'RESEND_API_KEY is required in production so verification, reset, and event emails can be sent.',
    );
  }
};

export const sendMail = async (mail: OutgoingMail): Promise<void> => {
  const apiKey = process.env.RESEND_API_KEY;

  if (!apiKey) {
    logger.log(
      redact({ event: 'mail.console_fallback', mailType: mail.type }),
    );
    return;
  }

  const resend = new Resend(apiKey);
  const replyTo = process.env.MAIL_REPLY_TO;

  const { error } = await resend.emails.send({
    from: sender(),
    to: mail.to,
    subject: mail.subject,
    html: mail.html,
    text: mail.text,
    ...(replyTo ? { replyTo } : {}),
  });

  if (error) {
    throw new Error(error.message);
  }
};

export const sendMailSafely = async (
  mail: OutgoingMail,
  userId: string,
): Promise<void> => {
  try {
    await sendMail(mail);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);

    logger.error(
      redact({
        event: 'mail.failed',
        mailType: mail.type,
        userId,
        error: message,
      }),
    );
  }
};
