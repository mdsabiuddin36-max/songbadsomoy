import crypto from 'crypto';
import { db } from './db.ts';

function getOrCreateInternalVaultSecret(): string {
  const envKey = process.env.CREDENTIAL_VAULT_KEY || process.env.JWT_SECRET;
  if (envKey) return envKey;
  const existing = db.prepare("SELECT value FROM settings WHERE key = '_internal_vault_secret'").get() as
    | { value: string }
    | undefined;
  if (existing?.value) return existing.value;
  const generated = crypto.randomBytes(32).toString('hex');
  db.prepare(
    "INSERT INTO settings (key, value) VALUES ('_internal_vault_secret', ?) ON CONFLICT(key) DO NOTHING"
  ).run(generated);
  const row = db.prepare("SELECT value FROM settings WHERE key = '_internal_vault_secret'").get() as
    | { value: string }
    | undefined;
  return row?.value || generated;
}

function getVaultKey(): Buffer {
  return crypto.createHash('sha256').update(getOrCreateInternalVaultSecret()).digest();
}

export function encryptVaultPassword(plain: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getVaultKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptVaultPassword(payload: string): string | null {
  try {
    const parts = payload.split(':');
    if (parts.length !== 3) return null;
    const [ivHex, tagHex, encHex] = parts;
    const decipher = crypto.createDecipheriv('aes-256-gcm', getVaultKey(), Buffer.from(ivHex, 'hex'));
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const decrypted = Buffer.concat([decipher.update(Buffer.from(encHex, 'hex')), decipher.final()]);
    return decrypted.toString('utf8');
  } catch {
    return null;
  }
}
