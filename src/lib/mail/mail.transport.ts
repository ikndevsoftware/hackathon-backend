import { Resend } from 'resend';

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
    console.log(
      `[mail] console fallback type=${mail.type} to=${mail.to} subject="${mail.subject}"`,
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

    console.error(
      `[mail] failed type=${mail.type} userId=${userId} error=${message}`,
    );
  }
};
