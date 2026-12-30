/* ========================================
   NETRO AI — EMAIL IDENTITIES
======================================== */

export type EmailCategory =
  | 'auth'
  | 'notifications'
  | 'security'
  | 'support'
  | 'transactions'
  | 'verification';

/* ========================================
   EMAIL SENDER CONFIGURATION
======================================== */

const senders: Record<
  EmailCategory,
  {
    prefix: string;
    name: string;
  }
> = {
  auth: {
    prefix: 'auth',
    name: 'Netro AI',
  },

  notifications: {
    prefix: 'notifications',
    name: 'Netro AI Notifications',
  },

  security: {
    prefix: 'security',
    name: 'Netro AI Security',
  },

  support: {
    prefix: 'support',
    name: 'Netro AI Support',
  },

  transactions: {
    prefix: 'transactions',
    name: 'Netro AI Transactions',
  },

  verification: {
    prefix: 'verification',
    name: 'Netro AI Verification',
  },
};

/* ========================================
   DYNAMIC SENDER ADDRESS
======================================== */

export function getEmailSender(category: EmailCategory = 'auth') {
  const domain = process.env.EMAIL_DOMAIN?.trim().toLowerCase();

  if (!domain) {
    throw new Error('EMAIL_DOMAIN is not configured.');
  }

  const validDomain =
    /^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i;

  if (!validDomain.test(domain)) {
    throw new Error('EMAIL_DOMAIN contains an invalid domain.');
  }

  const sender = senders[category];

  const name =
    category === 'auth'
      ? process.env.EMAIL_AUTH_NAME?.trim() || sender.name
      : sender.name;

  if (/[\r\n<>]/.test(name)) {
    throw new Error('Invalid email sender name.');
  }

  return `${name} <${sender.prefix}@${domain}>`;
}
