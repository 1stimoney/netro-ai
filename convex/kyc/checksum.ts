export function normalizeSha256(value: string): string | null {
  if (/^[a-fA-F0-9]{64}$/.test(value)) {
    return value.toLowerCase();
  }

  const base64 = value.replace(/-/g, '+').replace(/_/g, '/');

  if (!/^[A-Za-z0-9+/]{43}=?$/.test(base64)) {
    return null;
  }

  const alphabet =
    'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

  const bytes: number[] = [];

  let buffer = 0;
  let bits = 0;

  for (const char of base64.replace(/=$/, '')) {
    buffer = (buffer << 6) | alphabet.indexOf(char);
    bits += 6;

    if (bits >= 8) {
      bits -= 8;

      bytes.push((buffer >> bits) & 255);

      buffer &= (1 << bits) - 1;
    }
  }

  if (bytes.length !== 32 || buffer !== 0) {
    return null;
  }

  return bytes.map((byte) => byte.toString(16).padStart(2, '0')).join('');
}
