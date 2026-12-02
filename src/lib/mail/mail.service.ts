import { Injectable } from '@nestjs/common';
import {
  adminEventFullEmail,
  adminNewSubmissionEmail,
  joinConfirmationEmail,
  resetPasswordEmail,
  resultsEmail,
  submissionConfirmationEmail,
  verificationEmail,
} from './mail.templates.js';
import { assertMailConfigured, sendMailSafely } from './mail.transport.js';

interface Recipient {
  id: string;
  email: string;
}

interface ResultsRecipient extends Recipient {
  name?: string;
  projectTitle: string;
  rank: number | null;
}

@Injectable()
export class MailService {
  constructor() {
    assertMailConfigured();
  }

  sendVerificationEmail(input: {
    to: string;
    userId: string;
    name?: string;
    url: string;
  }): void {
    const { subject, html, text } = verificationEmail({
      name: input.name,
      url: input.url,
    });

    void sendMailSafely(
      { type: 'verification', to: input.to, subject, html, text },
      input.userId,
    );
  }

  sendResetPasswordEmail(input: {
    to: string;
    userId: string;
    name?: string;
    url: string;
  }): void {
    const { subject, html, text } = resetPasswordEmail({
      name: input.name,
      url: input.url,
    });

    void sendMailSafely(
      { type: 'reset-password', to: input.to, subject, html, text },
      input.userId,
    );
  }

  sendJoinConfirmation(input: {
    to: string;
    userId: string;
    name?: string;
    hackathonName: string;
  }): void {
    const { subject, html, text } = joinConfirmationEmail({
      name: input.name,
      hackathonName: input.hackathonName,
    });

    void sendMailSafely(
      { type: 'join-confirmation', to: input.to, subject, html, text },
      input.userId,
    );
  }

  sendSubmissionConfirmation(input: {
    to: string;
    userId: string;
    name?: string;
    projectTitle: string;
    hackathonName: string;
  }): void {
    const { subject, html, text } = submissionConfirmationEmail({
      name: input.name,
      projectTitle: input.projectTitle,
      hackathonName: input.hackathonName,
    });

    void sendMailSafely(
      { type: 'submission-confirmation', to: input.to, subject, html, text },
      input.userId,
    );
  }

  notifyAdminsNewSubmission(input: {
    admins: Recipient[];
    projectTitle: string;
    hackathonName: string;
  }): void {
    const { subject, html, text } = adminNewSubmissionEmail({
      projectTitle: input.projectTitle,
      hackathonName: input.hackathonName,
    });

    for (const admin of input.admins) {
      void sendMailSafely(
        { type: 'admin-new-submission', to: admin.email, subject, html, text },
        admin.id,
      );
    }
  }

  notifyAdminsEventFull(input: {
    admins: Recipient[];
    hackathonName: string;
  }): void {
    const { subject, html, text } = adminEventFullEmail({
      hackathonName: input.hackathonName,
    });

    for (const admin of input.admins) {
      void sendMailSafely(
        { type: 'admin-event-full', to: admin.email, subject, html, text },
        admin.id,
      );
    }
  }

  sendResults(input: {
    recipients: ResultsRecipient[];
    hackathonName: string;
  }): void {
    for (const recipient of input.recipients) {
      const { subject, html, text } = resultsEmail({
        name: recipient.name,
        hackathonName: input.hackathonName,
        projectTitle: recipient.projectTitle,
        rank: recipient.rank,
      });

      void sendMailSafely(
        { type: 'results', to: recipient.email, subject, html, text },
        recipient.id,
      );
    }
  }
}
