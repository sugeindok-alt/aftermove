/* Passwords are stored as scrypt hashes with a random salt, never in plain text. */
import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

export const PASSWORD_MIN = 6;
export const PASSWORD_MAX = 128;

export function passwordProblem(password: string): string | undefined {
  if (password.length < PASSWORD_MIN) return `Use at least ${PASSWORD_MIN} characters for your password.`;
  if (password.length > PASSWORD_MAX) return "That password is too long.";
}

export function hashPassword(password: string) {
  const salt = randomBytes(16);
  const hash = scryptSync(password.normalize("NFKC"), salt, 64);
  return `scrypt$${salt.toString("hex")}$${hash.toString("hex")}`;
}

export function verifyPassword(password: string, stored?: string) {
  if (!stored) return false;
  const [kind, salt, hash] = stored.split("$");
  if (kind !== "scrypt" || !salt || !hash) return false;
  const expected = Buffer.from(hash, "hex");
  const actual = scryptSync(password.normalize("NFKC"), Buffer.from(salt, "hex"), expected.length);
  return timingSafeEqual(actual, expected);
}
