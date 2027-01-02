const encoder = new TextEncoder();

/**
 * Copy bytes into an owned ArrayBuffer.
 *
 * Newer TypeScript DOM definitions distinguish ArrayBuffer-backed typed
 * arrays from views that may be backed by SharedArrayBuffer. Web Crypto
 * BufferSource parameters require the former.
 */
function toArrayBuffer(value: Uint8Array): ArrayBuffer {
  const buffer = new ArrayBuffer(value.byteLength);
  new Uint8Array(buffer).set(value);
  return buffer;
}

function fail(message: string): never {
  throw new Error(message);
}

function decodeHex(value: string, expectedBytes: number): ArrayBuffer {
  if (
    value.length !== expectedBytes * 2 ||
    !/^[a-f0-9]+$/i.test(value)
  ) {
    fail('Beneficiary cryptographic configuration is invalid.');
  }

  const bytes = new Uint8Array(expectedBytes);

  for (let index = 0; index < expectedBytes; index += 1) {
    bytes[index] = Number.parseInt(
      value.slice(index * 2, index * 2 + 2),
      16,
    );
  }

  return toArrayBuffer(bytes);
}

function encodeHex(value: ArrayBuffer | Uint8Array): string {
  const bytes =
    value instanceof ArrayBuffer ? new Uint8Array(value) : value;

  return Array.from(
    bytes,
    (byte) => byte.toString(16).padStart(2, '0'),
  ).join('');
}

function activeKeyVersion(): number {
  const value = Number(
    process.env.WITHDRAWAL_BENEFICIARY_ENCRYPTION_KEY_VERSION ?? '1',
  );

  if (!Number.isSafeInteger(value) || value < 1 || value > 1000) {
    fail('Beneficiary encryption key version is invalid.');
  }

  return value;
}

async function importEncryptionKey(version: number): Promise<CryptoKey> {
  const secret =
    process.env[`WITHDRAWAL_BENEFICIARY_ENCRYPTION_KEY_V${version}`];

  if (!secret || !/^[a-f0-9]{64}$/i.test(secret)) {
    fail('Beneficiary encryption key is missing or invalid.');
  }

  return await crypto.subtle.importKey(
    'raw',
    decodeHex(secret, 32),
    { name: 'AES-GCM' },
    false,
    ['encrypt', 'decrypt'],
  );
}

async function importLookupKey(): Promise<CryptoKey> {
  const secret = process.env.WITHDRAWAL_BENEFICIARY_LOOKUP_SECRET;

  if (!secret || !/^[a-f0-9]{64}$/i.test(secret)) {
    fail('Beneficiary lookup secret is missing or invalid.');
  }

  return await crypto.subtle.importKey(
    'raw',
    decodeHex(secret, 32),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
}

function additionalData(input: {
  userId: string;
  countryCode: string;
  bankCode: string;
}): ArrayBuffer {
  return toArrayBuffer(
    encoder.encode(
      JSON.stringify([
        'netro-beneficiary-account-v1',
        input.userId,
        input.countryCode,
        input.bankCode,
      ]),
    ),
  );
}

export interface EncryptedBeneficiaryAccount {
  ciphertext: string;
  iv: string;
  keyVersion: number;
}

export async function encryptBeneficiaryAccount(input: {
  accountNumber: string;
  userId: string;
  countryCode: string;
  bankCode: string;
}): Promise<EncryptedBeneficiaryAccount> {
  const keyVersion = activeKeyVersion();
  const key = await importEncryptionKey(keyVersion);
  const iv = toArrayBuffer(crypto.getRandomValues(new Uint8Array(12)));

  const encrypted = await crypto.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv,
      additionalData: additionalData(input),
      tagLength: 128,
    },
    key,
    toArrayBuffer(encoder.encode(input.accountNumber)),
  );

  return {
    ciphertext: encodeHex(encrypted),
    iv: encodeHex(iv),
    keyVersion,
  };
}

export async function decryptBeneficiaryAccount(input: {
  ciphertext: string;
  iv: string;
  keyVersion: number;
  userId: string;
  countryCode: string;
  bankCode: string;
}): Promise<string> {
  const key = await importEncryptionKey(input.keyVersion);

  if (
    input.ciphertext.length < 32 ||
    input.ciphertext.length > 256 ||
    input.ciphertext.length % 2 !== 0 ||
    !/^[a-f0-9]+$/i.test(input.ciphertext)
  ) {
    fail('Stored beneficiary account data is invalid.');
  }

  const decrypted = await crypto.subtle.decrypt(
    {
      name: 'AES-GCM',
      iv: decodeHex(input.iv, 12),
      additionalData: additionalData(input),
      tagLength: 128,
    },
    key,
    decodeHex(input.ciphertext, input.ciphertext.length / 2),
  );

  return new TextDecoder().decode(decrypted);
}

/**
 * A keyed fingerprint supports duplicate detection without storing
 * an unkeyed hash that could be brute-forced from likely account numbers.
 */
export async function fingerprintBeneficiaryAccount(input: {
  accountNumber: string;
  userId: string;
  countryCode: string;
  bankCode: string;
}): Promise<string> {
  const key = await importLookupKey();

  const payload = toArrayBuffer(
    encoder.encode(
      JSON.stringify([
        'netro-beneficiary-fingerprint-v1',
        input.userId,
        input.countryCode,
        input.bankCode,
        input.accountNumber,
      ]),
    ),
  );

  const digest = await crypto.subtle.sign('HMAC', key, payload);

  return encodeHex(digest);
}
