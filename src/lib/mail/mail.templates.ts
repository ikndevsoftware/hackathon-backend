export interface RenderedMail {
  subject: string;
  html: string;
  text: string;
}

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const greeting = (name?: string) =>
  name && name.trim().length > 0 ? `Hi ${name},` : 'Hi,';

const layout = (bodyHtml: string) => `<!doctype html>
<html>
  <body style="margin:0;padding:24px;background:#f6f6f6;font-family:Arial,Helvetica,sans-serif;color:#1a1a1a;">
    <div style="max-width:520px;margin:0 auto;background:#ffffff;border-radius:8px;padding:32px;">
      ${bodyHtml}
    </div>
  </body>
</html>`;

const button = (url: string, label: string) =>
  `<p style="margin:24px 0;"><a href="${escapeHtml(url)}" style="display:inline-block;padding:12px 20px;background:#1a1a1a;color:#ffffff;text-decoration:none;border-radius:6px;">${escapeHtml(label)}</a></p>`;

export const verificationEmail = (input: {
  name?: string;
  url: string;
}): RenderedMail => {
  const text = [
    greeting(input.name),
    '',
    'Confirm your email address to finish setting up your account:',
    input.url,
    '',
    'If you did not create an account, you can ignore this email.',
  ].join('\n');

  const html = layout(`
    <p>${escapeHtml(greeting(input.name))}</p>
    <p>Confirm your email address to finish setting up your account.</p>
    ${button(input.url, 'Verify my email')}
    <p style="color:#666;">If the button does not work, copy this link into your browser:<br />${escapeHtml(input.url)}</p>
    <p style="color:#666;">If you did not create an account, you can ignore this email.</p>
  `);

  return { subject: 'Verify your email address', html, text };
};

export const resetPasswordEmail = (input: {
  name?: string;
  url: string;
}): RenderedMail => {
  const text = [
    greeting(input.name),
    '',
    'We received a request to reset your password. Use this link to choose a new one:',
    input.url,
    '',
    'If you did not ask for this, you can ignore this email and your password will stay the same.',
  ].join('\n');

  const html = layout(`
    <p>${escapeHtml(greeting(input.name))}</p>
    <p>We received a request to reset your password. Use the button below to choose a new one.</p>
    ${button(input.url, 'Reset my password')}
    <p style="color:#666;">If the button does not work, copy this link into your browser:<br />${escapeHtml(input.url)}</p>
    <p style="color:#666;">If you did not ask for this, you can ignore this email and your password will stay the same.</p>
  `);

  return { subject: 'Reset your password', html, text };
};

export const joinConfirmationEmail = (input: {
  name?: string;
  hackathonName: string;
}): RenderedMail => {
  const text = [
    greeting(input.name),
    '',
    `You are in. Your seat for ${input.hackathonName} is confirmed.`,
    '',
    'Next step: submit your project from the event page before the deadline.',
  ].join('\n');

  const html = layout(`
    <p>${escapeHtml(greeting(input.name))}</p>
    <p>You are in. Your seat for <strong>${escapeHtml(input.hackathonName)}</strong> is confirmed.</p>
    <p>Next step: submit your project from the event page before the deadline.</p>
  `);

  return {
    subject: `You joined ${input.hackathonName}`,
    html,
    text,
  };
};

export const submissionConfirmationEmail = (input: {
  name?: string;
  projectTitle: string;
  hackathonName: string;
}): RenderedMail => {
  const text = [
    greeting(input.name),
    '',
    `Your project "${input.projectTitle}" is now submitted for ${input.hackathonName}.`,
    '',
    'You can still edit it until the deadline.',
  ].join('\n');

  const html = layout(`
    <p>${escapeHtml(greeting(input.name))}</p>
    <p>Your project <strong>${escapeHtml(input.projectTitle)}</strong> is now submitted for <strong>${escapeHtml(input.hackathonName)}</strong>.</p>
    <p>You can still edit it until the deadline.</p>
  `);

  return {
    subject: `Submission received: ${input.projectTitle}`,
    html,
    text,
  };
};

export const adminNewSubmissionEmail = (input: {
  projectTitle: string;
  hackathonName: string;
}): RenderedMail => {
  const text = [
    `A new project was submitted for ${input.hackathonName}.`,
    '',
    `Project: ${input.projectTitle}`,
  ].join('\n');

  const html = layout(`
    <p>A new project was submitted for <strong>${escapeHtml(input.hackathonName)}</strong>.</p>
    <p>Project: <strong>${escapeHtml(input.projectTitle)}</strong></p>
  `);

  return {
    subject: `New submission for ${input.hackathonName}`,
    html,
    text,
  };
};

export const adminEventFullEmail = (input: {
  hackathonName: string;
}): RenderedMail => {
  const text = [
    `${input.hackathonName} is now full.`,
    '',
    'No more participants can join.',
  ].join('\n');

  const html = layout(`
    <p><strong>${escapeHtml(input.hackathonName)}</strong> is now full.</p>
    <p>No more participants can join.</p>
  `);

  return {
    subject: `${input.hackathonName} is full`,
    html,
    text,
  };
};

export const resultsEmail = (input: {
  name?: string;
  hackathonName: string;
  projectTitle: string;
  rank: number | null;
}): RenderedMail => {
  const rankLine =
    input.rank === null
      ? `Your results for ${input.hackathonName} are in. Your project "${input.projectTitle}" is included in the announcement.`
      : `Your project "${input.projectTitle}" finished at rank ${input.rank} in ${input.hackathonName}.`;

  const text = [
    greeting(input.name),
    '',
    rankLine,
    '',
    'Thank you for taking part.',
  ].join('\n');

  const html = layout(`
    <p>${escapeHtml(greeting(input.name))}</p>
    <p>${escapeHtml(rankLine)}</p>
    <p>Thank you for taking part.</p>
  `);

  return {
    subject: `Results for ${input.hackathonName}`,
    html,
    text,
  };
};
