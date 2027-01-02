import { httpRouter } from 'convex/server';

import { httpAction } from './_generated/server';

import { internal } from './_generated/api';

const http = httpRouter();

const encoder = new TextEncoder();

/* ========================================
   SERVER CONNECTION AUTHENTICATION
======================================== */

async function authorized(request: Request) {
  const expected = process.env.AUTH_BRIDGE_SECRET;

  const supplied = request.headers.get('x-netro-bridge');

  if (
    !expected ||
    !supplied ||
    !/^[a-f0-9]{64}$/.test(expected) ||
    !/^[a-f0-9]{64}$/.test(supplied)
  ) {
    return false;
  }

  const algorithm = {
    name: 'HMAC',
    hash: 'SHA-256',
  };

  const expectedKey = await crypto.subtle.importKey(
    'raw',
    encoder.encode(expected),
    algorithm,
    false,
    ['sign'],
  );

  const suppliedKey = await crypto.subtle.importKey(
    'raw',
    encoder.encode(supplied),
    algorithm,
    false,
    ['verify'],
  );

  const message = encoder.encode('netro-auth-bridge-v1');

  const signature = await crypto.subtle.sign('HMAC', expectedKey, message);

  return crypto.subtle.verify('HMAC', suppliedKey, signature, message);
}

/* ========================================
   PRIVATE JSON RESPONSE
======================================== */

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,

    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
  });
}

/* ========================================
   AUTHENTICATION HTTP GATEWAY
======================================== */

http.route({
  path: '/auth/session',

  method: 'POST',

  handler: httpAction(async (ctx, request): Promise<Response> => {
    if (process.env.AUTH_SESSION_PREVIEW_ENABLED !== 'true') {
      return json({ ok: false, reason: 'unavailable' }, 404);
    }

    if (!(await authorized(request))) {
      return json({ ok: false, reason: 'unauthorized' }, 401);
    }

    try {
      const input: unknown = await request.json();

      if (!input || typeof input !== 'object' || Array.isArray(input)) {
        return json({ ok: false, reason: 'invalid_input' }, 400);
      }

      const body = input as Record<string, unknown>;

      /* REQUEST OR VERIFY OTP */

      if (body.operation === 'request' || body.operation === 'verify') {
        const email = body.email;
        const purpose = body.purpose;

        if (
          typeof email !== 'string' ||
          email.length > 254 ||
          (purpose !== 'register' && purpose !== 'login')
        ) {
          return json({ ok: false, reason: 'invalid_input' }, 400);
        }

        if (body.operation === 'request') {
          const result = await ctx.runAction(internal.auth.otp.requestOtp, {
            email,
            purpose,
          });

          return json(result);
        }

        const challengeId = body.challengeId;
        const code = body.code;
        const sessionTokenHash = body.sessionTokenHash;

        if (
          typeof challengeId !== 'string' ||
          challengeId.length > 64 ||
          typeof code !== 'string' ||
          !/^\d{6}$/.test(code) ||
          typeof sessionTokenHash !== 'string' ||
          !/^[a-f0-9]{64}$/.test(sessionTokenHash)
        ) {
          return json({ ok: false, reason: 'invalid_input' }, 400);
        }

        const result = await ctx.runAction(internal.auth.otp.verifyOtp, {
          email,
          purpose,
          challengeId,
          code,
          sessionTokenHash,

          developmentConsent: body.developmentConsent === true,
        });

        return json(result);
      }

      /* INSPECT OR REVOKE SESSION */

      if (body.operation === 'current' || body.operation === 'logout') {
        const tokenHash = body.tokenHash;

        if (
          typeof tokenHash !== 'string' ||
          !/^[a-f0-9]{64}$/.test(tokenHash)
        ) {
          return json({ ok: false, reason: 'invalid_input' }, 400);
        }

        if (body.operation === 'current') {
          const session = await ctx.runMutation(
            internal.auth.sessions.inspect,
            { tokenHash },
          );

          return json({
            ok: true,
            session,
          });
        }

        await ctx.runMutation(internal.auth.sessions.revoke, { tokenHash });

        return json({ ok: true });
      }

      return json({ ok: false, reason: 'invalid_operation' }, 400);
    } catch {
      return json({ ok: false, reason: 'service_unavailable' }, 503);
    }
  }),
});

/* ========================================
   NETRO AI — PUBLIC VERIFICATION KEYS
======================================== */

http.route({
  path: '/.well-known/jwks.json',

  method: 'GET',

  handler: httpAction(async () => {
    const configured = process.env.AUTH_JWKS_JSON;

    if (!configured) {
      return json({ error: 'Verification keys unavailable.' }, 503);
    }

    try {
      const parsed = JSON.parse(configured);

      const key = parsed.keys?.[0];
      const expectedKeyId = process.env.AUTH_JWT_KEY_ID ?? 'netro-dev-v1';

      if (
        !key ||
        key.kty !== 'RSA' ||
        typeof key.n !== 'string' ||
        typeof key.e !== 'string' ||
        key.kid !== expectedKeyId
      ) {
        throw new Error('Invalid public key.');
      }

      // Explicitly return public fields only.
      return json({
        keys: [
          {
            kty: 'RSA',
            n: key.n,
            e: key.e,
            kid: key.kid,
            alg: 'RS256',
            use: 'sig',
          },
        ],
      });
    } catch {
      return json({ error: 'Verification keys unavailable.' }, 503);
    }
  }),
});

function safeEqual(left: string, right: string) {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index++) {
    difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return difference === 0;
}

/* ========================================
   FLUTTERWAVE PAYMENT WEBHOOK
======================================== */

http.route({
  path: '/flutterwave/webhook',
  method: 'POST',
  handler: httpAction(async (ctx, request): Promise<Response> => {
    const expected = process.env.FLW_SECRET_HASH;
    const supplied = request.headers.get('verif-hash');

    if (!expected || !supplied || !safeEqual(expected, supplied)) {
      return json({ ok: false, reason: 'unauthorized' }, 401);
    }

    let input: unknown;
    try {
      input = await request.json();
    } catch {
      return json({ ok: false, reason: 'invalid_json' }, 400);
    }

    if (!input || typeof input !== 'object' || Array.isArray(input)) {
      return json({ ok: false, reason: 'invalid_payload' }, 400);
    }

    const body = input as Record<string, unknown>;
    if (body.event !== 'charge.completed') {
      return json({ ok: true, ignored: true });
    }

    const data = body.data;
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return json({ ok: true, ignored: true });
    }

    const transaction = data as Record<string, unknown>;
    const transactionId = String(transaction.id ?? '');
    const txRef = transaction.tx_ref;

    if (
      !/^[0-9]{1,24}$/.test(transactionId) ||
      typeof txRef !== 'string' ||
      !/^netro_[A-Za-z0-9]+_[a-f0-9]{32}$/.test(txRef)
    ) {
      return json({ ok: true, ignored: true });
    }

    try {
      await ctx.scheduler.runAfter(
        0,
        internal.payments.flutterwave.processTransaction,
        {
          transactionId,
          txRef,
          source: 'webhook',
        },
      );
      return json({ ok: true, accepted: true });
    } catch {
      return json({ ok: false, reason: 'queue_failed' }, 503);
    }
  }),
});

export default http;
