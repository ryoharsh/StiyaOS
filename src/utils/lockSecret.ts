export type LockMethod = 'password' | 'pattern';
export type LockVerifier = { salt: string; hash: string };

const hex = (bytes: Uint8Array) => Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');

async function derive(secret: string, salt: string) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({
    name: 'PBKDF2', hash: 'SHA-256', iterations: 600000,
    salt: Uint8Array.from(salt.match(/../g)!, pair => parseInt(pair, 16)),
  }, key, 256);
  return hex(new Uint8Array(bits));
}

export async function createVerifier(secret: string): Promise<LockVerifier> {
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
  return { salt, hash: await derive(secret, salt) };
}

export async function matchesVerifier(secret: string, record: LockVerifier) {
  return /^[0-9a-f]{32}$/.test(record.salt) && await derive(secret, record.salt) === record.hash;
}
