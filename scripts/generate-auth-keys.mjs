import {
  generateKeyPairSync,
  createPrivateKey,
  createPublicKey,
} from 'node:crypto';

import { readFileSync, appendFileSync } from 'node:fs';

/* ========================================
   NETRO AI — JWT KEY GENERATOR
======================================== */

const envPath = '.env.local';

const envContent = readFileSync(envPath, 'utf8');

const existing = envContent.match(
  /^AUTH_JWT_PRIVATE_KEY_B64=([A-Za-z0-9+/=]+)\r?$/m,
);

const configuredKeyId = envContent.split(/\r?\n/).find((line) => line.startsWith('AUTH_JWT_KEY_ID='))?.slice('AUTH_JWT_KEY_ID='.length).trim();
const keyId = configuredKeyId ?? 'netro-dev-v1';

let privateKey;

/* REUSE EXISTING KEY IF CONFIGURED */

if (existing) {
  privateKey = createPrivateKey(
    Buffer.from(existing[1], 'base64').toString('utf8'),
  );
} else {
  if (/^AUTH_JWT_PRIVATE_KEY_B64=/m.test(envContent)) {
    throw new Error('Existing JWT private key has an invalid format.');
  }

  /* GENERATE NEW RSA KEY PAIR */

  const pair = generateKeyPairSync('rsa', {
    modulusLength: 3072,
  });

  privateKey = pair.privateKey;

  const pem = privateKey.export({
    type: 'pkcs8',
    format: 'pem',
  });

  const encodedPrivateKey = Buffer.from(pem).toString('base64');

  /* SAVE PRIVATE KEY LOCALLY */

  appendFileSync(envPath, `\nAUTH_JWT_PRIVATE_KEY_B64=${encodedPrivateKey}\n`);
}

/* DERIVE PUBLIC VERIFICATION KEY */

const publicKey = createPublicKey(privateKey);

const jwk = publicKey.export({
  format: 'jwk',
});

/* PUBLIC JSON WEB KEY SET */

const jwks = {
  keys: [
    {
      kty: jwk.kty,
      n: jwk.n,
      e: jwk.e,

      kid: keyId,
      alg: 'RS256',
      use: 'sig',
    },
  ],
};

// Output only the public key.
process.stdout.write(JSON.stringify(jwks));
