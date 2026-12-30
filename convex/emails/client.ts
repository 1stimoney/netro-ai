'use node';

import { Resend } from 'resend';

import { getEmailSender, type EmailCategory } from './config';

/* ========================================
   NETRO AI — EMAIL DELIVERY TYPES
======================================== */

export interface SendEmailInput {
  to: string;

  subject: string;

  html: string;

  text: string;

  category?: EmailCategory;

  idempotencyKey?: string;
}

interface EmailResult {
  messageId: string;
}

/* ========================================
   RESEND CLIENT CONFIGURATION
======================================== */

function getResendClient() {
  const apiKey = process.env.RESEND_API_KEY;

  if (!apiKey) {
    throw new Error('RESEND_API_KEY is not configured.');
  }

  return new Resend(apiKey);
}

/* ========================================
   CENTRAL EMAIL DELIVERY SERVICE
======================================== */

export async function sendEmail({
  to,
  subject,
  html,
  text,
  category = 'auth',
  idempotencyKey,
}: SendEmailInput): Promise<EmailResult> {
  const resend = getResendClient();

  const from = getEmailSender(category);

  const { data, error } = await resend.emails.send(
    {
      from,

      to: [to],

      subject,

      html,

      text,

      tags: [
        {
          name: 'application',
          value: 'netro-ai',
        },
        {
          name: 'category',
          value: category,
        },
      ],
    },

    idempotencyKey ? { idempotencyKey } : undefined,
  );

  /* PROVIDER ERROR HANDLING */

  if (error) {
    console.error(
      '[Netro Email] Delivery request rejected:',
      error.name,
      '| Category:',
      category,
    );

    throw new Error('The email provider rejected the request.');
  }

  if (!data?.id) {
    throw new Error('The email provider returned no message ID.');
  }

  return {
    messageId: data.id,
  };
}
