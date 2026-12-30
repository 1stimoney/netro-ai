/* ========================================
   NETRO AI — VERIFICATION EMAIL TYPES
======================================== */

export type VerificationPurpose = 'register' | 'login';

interface VerificationEmailInput {
  code: string;
  purpose: VerificationPurpose;
  expiresInMinutes?: number;
  preview?: boolean;
}

interface VerificationEmailResult {
  subject: string;
  html: string;
  text: string;
}

/* ========================================
   EMAIL CONTENT CONFIGURATION
======================================== */

const content = {
  register: {
    subject: 'Verify your Netro AI email',

    preheader: 'Complete your Netro AI email verification.',

    label: 'YOUR JOURNEY BEGINS',

    title: 'Verify your email.',

    description:
      "You're one step closer to creating your Netro AI account. Enter the verification code below to continue.",

    securityMessage:
      "If you didn't request to create a Netro AI account, you can safely ignore this email.",
  },

  login: {
    subject: 'Your Netro AI sign-in code',

    preheader: 'Complete your secure Netro AI sign-in.',

    label: 'SECURE ACCOUNT ACCESS',

    title: 'Welcome back.',

    description:
      'Use the verification code below to securely sign in to your Netro AI account.',

    securityMessage:
      "If you didn't request this sign-in, do not share this code with anyone.",
  },
};

/* ========================================
   VERIFICATION EMAIL TEMPLATE
======================================== */

export function createVerificationEmail({
  code,
  purpose,
  expiresInMinutes = 5,
  preview = false,
}: VerificationEmailInput): VerificationEmailResult {
  /* VALIDATE TEMPLATE INPUT */

  if (!/^\d{6}$/.test(code)) {
    throw new Error('Verification code must contain exactly six digits.');
  }

  if (!Number.isInteger(expiresInMinutes) || expiresInMinutes <= 0) {
    throw new Error('Invalid verification expiration duration.');
  }

  const config = content[purpose];

  const year = new Date().getUTCFullYear();

  const expiryLabel =
    expiresInMinutes === 1 ? '1 minute' : `${expiresInMinutes} minutes`;

  const subject = preview ? `[Preview] ${config.subject}` : config.subject;

  /* ======================================
     HTML EMAIL
  ====================================== */

  const html = `
<!DOCTYPE html>
<html lang="en">

<head>
  <meta charset="UTF-8" />

  <meta
    name="viewport"
    content="width=device-width, initial-scale=1.0"
  />

  <meta
    name="color-scheme"
    content="light"
  />

  <meta
    name="supported-color-schemes"
    content="light"
  />

  <title>${subject}</title>
</head>

<body style="
  margin: 0;
  padding: 0;
  background-color: #f5f5f7;
  font-family: -apple-system, BlinkMacSystemFont,
    'Segoe UI', Arial, Helvetica, sans-serif;
  color: #111827;
  -webkit-text-size-adjust: 100%;
">

  <!-- EMAIL PREHEADER -->

  <div style="
    display: none;
    max-height: 0;
    max-width: 0;
    opacity: 0;
    overflow: hidden;
    mso-hide: all;
  ">
    ${config.preheader}
  </div>

  <!-- OUTER EMAIL CONTAINER -->

  <table
    role="presentation"
    width="100%"
    cellspacing="0"
    cellpadding="0"
    border="0"
    bgcolor="#f5f5f7"
  >
    <tr>
      <td
        align="center"
        style="padding: 36px 12px;"
      >

        <!-- MAIN EMAIL CARD -->

        <table
          role="presentation"
          width="100%"
          cellspacing="0"
          cellpadding="0"
          border="0"
          bgcolor="#ffffff"
          style="
            max-width: 540px;
            background-color: #ffffff;
            border: 1px solid #e5e7eb;
            border-radius: 28px;
          "
        >

          <!-- NETRO AI BRAND HEADER -->

          <tr>
            <td
              align="center"
              style="
                padding: 34px 24px 28px;
                border-bottom: 1px solid #f0f1f5;
              "
            >

              <table
                role="presentation"
                cellspacing="0"
                cellpadding="0"
                border="0"
                align="center"
              >
                <tr>

                  <td
                    width="40"
                    height="40"
                    align="center"
                    valign="middle"
                    bgcolor="#111827"
                    style="
                      width: 40px;
                      height: 40px;
                      border-radius: 13px;
                      color: #ffffff;
                      font-size: 24px;
                      font-weight: 700;
                    "
                  >
                    N
                  </td>

                  <td style="
                    padding-left: 10px;
                    font-size: 29px;
                    font-weight: 700;
                    letter-spacing: -1.8px;
                    color: #111827;
                  ">
                    netro<span style="
                      color: #6366f1;
                    ">ai.</span>
                  </td>

                </tr>
              </table>

            </td>
          </tr>

          <!-- EMAIL BODY -->

          <tr>
            <td
              align="center"
              style="padding: 36px 24px;"
            >

              ${
                preview
                  ? `
                    <p style="
                      margin: 0 0 24px;
                      padding: 12px;
                      border-radius: 12px;
                      background-color: #fffbeb;
                      color: #92400e;
                      font-size: 12px;
                      line-height: 1.6;
                    ">
                      Development preview only.
                      This code cannot authenticate
                      any account.
                    </p>
                  `
                  : ''
              }

              <!-- DIMENSIONAL AUTHENTICATION ICON -->

              <table
                role="presentation"
                cellspacing="0"
                cellpadding="0"
                border="0"
                align="center"
              >
                <tr>
                  <td
                    align="center"
                    valign="middle"
                    width="92"
                    height="92"
                    bgcolor="#eef2ff"
                    style="
                      width: 92px;
                      height: 92px;
                      background-color: #eef2ff;
                      border: 1px solid #e0e7ff;
                      border-radius: 28px;
                    "
                  >

                    <table
                      role="presentation"
                      cellspacing="0"
                      cellpadding="0"
                      border="0"
                      align="center"
                    >
                      <tr>
                        <td
                          align="center"
                          valign="middle"
                          width="64"
                          height="64"
                          bgcolor="#ffffff"
                          style="
                            width: 64px;
                            height: 64px;
                            border-radius: 20px;
                            color: #6366f1;
                            font-size: 32px;
                            font-weight: 600;
                          "
                        >
                          ${purpose === 'register' ? '&#9993;' : '&#128274;'}
                        </td>
                      </tr>
                    </table>

                  </td>
                </tr>
              </table>

              <!-- AUTHENTICATION LABEL -->

              <p style="
                margin: 28px 0 12px;
                font-size: 10px;
                font-weight: 700;
                letter-spacing: 2px;
                color: #4f46e5;
              ">
                ${config.label}
              </p>

              <!-- MAIN HEADLINE -->

              <h1 style="
                margin: 0;
                color: #111827;
                font-size: 34px;
                font-weight: 650;
                line-height: 1.15;
                letter-spacing: -1.5px;
              ">
                ${config.title}
              </h1>

              <!-- MAIN DESCRIPTION -->

              <p style="
                max-width: 400px;
                margin: 18px auto 0;
                font-size: 14px;
                line-height: 1.85;
                color: #6b7280;
              ">
                ${config.description}
              </p>

              <!-- VERIFICATION CODE PANEL -->

              <table
                role="presentation"
                width="100%"
                cellspacing="0"
                cellpadding="0"
                border="0"
                bgcolor="#f5f5f7"
                style="
                  margin-top: 30px;
                  background-color: #f5f5f7;
                  border: 1px solid #e9eaf0;
                  border-radius: 22px;
                "
              >
                <tr>
                  <td
                    align="center"
                    style="padding: 26px 12px;"
                  >

                    <p style="
                      margin: 0 0 18px;
                      font-size: 10px;
                      font-weight: 700;
                      letter-spacing: 1.6px;
                      color: #6b7280;
                    ">
                      YOUR VERIFICATION CODE
                    </p>

                    <!-- SELECTABLE OTP CODE -->

                    <table
                      role="presentation"
                      cellspacing="0"
                      cellpadding="0"
                      border="0"
                      align="center"
                    >
                      <tr>
                        <td
                          align="center"
                          bgcolor="#ffffff"
                          style="
                            padding: 18px 16px;
                            background-color: #ffffff;
                            border: 1px solid #e0e7ff;
                            border-radius: 16px;
                          "
                        >
                          <span style="
                            display: inline-block;
                            font-family: 'Courier New',
                              Courier, monospace;
                            font-size: 32px;
                            line-height: 1.2;
                            font-weight: 700;
                            letter-spacing: 5px;
                            color: #111827;
                            white-space: nowrap;
                            user-select: text;
                            -webkit-user-select: text;
                          ">${code}</span>
                        </td>
                      </tr>
                    </table>

                    <!-- EXPIRATION INFORMATION -->

                    <p style="
                      margin: 18px 0 0;
                      color: #4f46e5;
                      font-size: 12px;
                      font-weight: 600;
                      line-height: 1.6;
                    ">
                      Expires ${expiryLabel}
                      after requesting the code.
                    </p>

                  </td>
                </tr>
              </table>

              <!-- SECURITY INFORMATION -->

              <table
                role="presentation"
                width="100%"
                cellspacing="0"
                cellpadding="0"
                border="0"
                bgcolor="#eef2ff"
                style="
                  margin-top: 24px;
                  background-color: #eef2ff;
                  border: 1px solid #e0e7ff;
                  border-radius: 18px;
                "
              >
                <tr>
                  <td
                    align="left"
                    valign="top"
                    style="padding: 20px;"
                  >

                    <p style="
                      margin: 0;
                      font-size: 13px;
                      font-weight: 700;
                      color: #3730a3;
                    ">
                      Keep your account secure
                    </p>

                    <p style="
                      margin: 8px 0 0;
                      font-size: 12px;
                      line-height: 1.8;
                      color: #4338ca;
                    ">
                      Never share this verification
                      code with anyone, including
                      anyone claiming to represent
                      Netro AI. Our support team
                      will never ask for your
                      authentication code.
                    </p>

                  </td>
                </tr>
              </table>

              <!-- UNSOLICITED REQUEST NOTICE -->

              <p style="
                max-width: 400px;
                margin: 26px auto 0;
                color: #6b7280;
                font-size: 12px;
                line-height: 1.85;
              ">
                ${config.securityMessage}
              </p>

            </td>
          </tr>

          <!-- BRAND SIGNATURE -->

          <tr>
            <td
              align="center"
              style="
                padding: 28px 24px;
                border-top: 1px solid #e5e7eb;
              "
            >

              <p style="
                margin: 0;
                font-size: 15px;
                font-weight: 650;
                letter-spacing: -0.4px;
                color: #111827;
              ">
                Intelligence in motion.
              </p>

              <p style="
                margin: 12px 0 0;
                font-size: 11px;
                line-height: 1.8;
                color: #6b7280;
              ">
                Investing in the intelligence
                of tomorrow.
              </p>

              <p style="
                margin: 18px 0 0;
                font-size: 11px;
                line-height: 1.8;
                color: #9ca3af;
              ">
                &copy; ${year} Netro AI.
                All rights reserved.
              </p>

            </td>
          </tr>

        </table>

        <!-- OUTER EMAIL FOOTER -->

        <p style="
          max-width: 420px;
          margin: 20px auto 0;
          text-align: center;
          font-size: 11px;
          line-height: 1.8;
          color: #6b7280;
        ">
          This is an automated authentication
          email. Please do not reply.
        </p>

      </td>
    </tr>
  </table>

</body>
</html>
`;

  /* ======================================
     PLAIN-TEXT EMAIL ALTERNATIVE
  ====================================== */

  const text = [
    'NETRO AI',
    '',

    ...(preview
      ? [
          'DEVELOPMENT PREVIEW ONLY',
          'This code cannot authenticate any account.',
          '',
        ]
      : []),

    config.title,
    '',
    config.description,
    '',

    `Your verification code: ${code}`,
    '',

    `This code expires ${expiryLabel} after it was requested.`,
    '',

    'Keep your account secure:',
    'Never share this verification code with anyone.',
    'Netro AI support will never ask for your code.',
    '',

    config.securityMessage,
    '',

    'Intelligence in motion.',
    '',
    `Copyright ${year} Netro AI.`,
    'All rights reserved.',
    '',
    'This is an automated authentication email.',
    'Please do not reply.',
  ].join('\n');

  return {
    subject,
    html,
    text,
  };
}
