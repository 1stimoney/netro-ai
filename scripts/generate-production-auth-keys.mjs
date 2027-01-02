import { generateKeyPairSync, createPublicKey } from 'node:crypto';

/*
 * Generate a dedicated production RS256 key pair.
 *
 * Run this from a trusted local terminal. The private key is printed once so
 * it can be copied directly into the production secret manager. This script
 * does not write the private key to disk.
 */

const keyId = process.argv[2] ?? 'netro-prod-v1';

if (!/^[A-Za-z0-9._-]{1,64}$/.test(keyId)) {
  throw new Error('Key ID must contain only letters, numbers, dots, underscores or hyphens.');
}

const { privateKey, publicKey } = generateKeyPairSync('rsa', {
  modulusLength: 3072,
  publicKeyEncoding: {
    type: 'spki',
    format: 'pem',
  },
  privateKeyEncoding: {
    type: 'pkcs8',
    format: 'pem',
  },
});

const jwk = createPublicKey(publicKey).export({ format: 'jwk' });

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

const privateKeyB64 = Buffer.from(privateKey, 'utf8').toString('base64');

process.stdout.write(
  [
    '# Store the private key only in the Next.js/Vercel production environment.',
    'AUTH_JWT_KEY_ID=' + keyId,
    'AUTH_JWT_PRIVATE_KEY_B64=' + privateKeyB64,
    '',
    '# Store this public JWKS only in the Convex production environment.',
    'AUTH_JWKS_JSON=' + JSON.stringify(jwks),
    '',
  ].join('\n'),
);
