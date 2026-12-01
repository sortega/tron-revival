// The relay's credentials, encrypted with a password so that they can be published with
// the game. No DOM: WebCrypto only, the same in the browser and in the script that makes
// the file. See design/networking.md, "The relay is off until somebody unlocks it".

export interface LockedRelay {
  v: 1;
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  salt: string;   // base64
  iv: string;     // base64
  data: string;   // base64: AES-256-GCM of the ICE servers' JSON
}

export const RELAY_KDF_ITERATIONS = 600_000;
/** A file asking for more rounds than this is not ours (and would hang the browser). */
const MAX_ITERATIONS = 10_000_000;

const toBase64 = (bytes: Uint8Array): string => btoa(String.fromCharCode(...bytes));
function fromBase64(text: string): Uint8Array<ArrayBuffer> {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function deriveKey(password: string, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(password.normalize('NFKC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    material, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'],
  );
}

/** True for something that looks like a file made by `lockRelay`. */
export function isLockedRelay(value: unknown): value is LockedRelay {
  const lock = value as Partial<LockedRelay> | null;
  return !!lock && typeof lock === 'object' && lock.v === 1 && lock.kdf === 'PBKDF2-SHA256' &&
    typeof lock.iterations === 'number' && Number.isInteger(lock.iterations) &&
    lock.iterations >= 1 && lock.iterations <= MAX_ITERATIONS &&
    typeof lock.salt === 'string' && typeof lock.iv === 'string' && typeof lock.data === 'string';
}

/** Encrypt `plaintext` (the JSON of the ICE servers) with a password. */
export async function lockRelay(plaintext: string, password: string, iterations = RELAY_KDF_ITERATIONS): Promise<LockedRelay> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(password, salt, iterations);
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(plaintext));
  return { v: 1, kdf: 'PBKDF2-SHA256', iterations, salt: toBase64(salt), iv: toBase64(iv), data: toBase64(new Uint8Array(data)) };
}

/** The plaintext, or null with a wrong password or a damaged file. */
export async function unlockRelay(lock: LockedRelay, password: string): Promise<string | null> {
  try {
    const key = await deriveKey(password, fromBase64(lock.salt), lock.iterations);
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromBase64(lock.iv) }, key, fromBase64(lock.data));
    return new TextDecoder().decode(plain);
  } catch {
    return null;
  }
}

/** Tells one lock file from another: what was unlocked from an old file is forgotten. */
export function lockId(lock: LockedRelay): string {
  return `${lock.salt}.${lock.iv}`;
}
