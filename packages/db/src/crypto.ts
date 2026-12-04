import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "node:crypto";

/**
 * Small AES-256-GCM helper for secrets at rest (auth sessions). The key is derived from APP_SECRET.
 * Format: salt.iv.tag.ciphertext, each base64. Never log the plaintext or the blob.
 */
function keyFor(salt: Buffer): Buffer {
  const secret = process.env.APP_SECRET;
  if (!secret) throw new Error("APP_SECRET is not set — it is needed to store authentication sessions.");
  return scryptSync(secret, salt, 32);
}

export const hasAppSecret = (): boolean => !!process.env.APP_SECRET;

export function encryptSecret(plain: string): string {
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyFor(salt), iv);
  const enc = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return [salt, iv, cipher.getAuthTag(), enc].map((b) => b.toString("base64")).join(".");
}

export function decryptSecret(blob: string): string {
  const parts = blob.split(".");
  if (parts.length !== 4) throw new Error("Malformed secret");
  const [salt, iv, tag, enc] = parts.map((p) => Buffer.from(p, "base64"));
  const d = createDecipheriv("aes-256-gcm", keyFor(salt!), iv!);
  d.setAuthTag(tag!);
  return Buffer.concat([d.update(enc!), d.final()]).toString("utf8");
}
