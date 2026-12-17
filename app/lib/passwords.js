import { createHash, timingSafeEqual } from "node:crypto";
import bcrypt from "bcryptjs";

const BCRYPT_HASH_PATTERN = /^\$2[aby]\$\d{2}\$/;

export async function hashPassword(password) {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(password, storedHash) {
  if (typeof storedHash !== "string") return false;

  if (BCRYPT_HASH_PATTERN.test(storedHash)) {
    return bcrypt.compare(password, storedHash);
  }

  if (!/^[a-f0-9]{32}$/i.test(storedHash)) return false;
  const expected = Buffer.from(storedHash.toLowerCase(), "hex");
  const actual = createHash("md5").update(password, "utf8").digest();
  return timingSafeEqual(expected, actual);
}

export function needsPasswordUpgrade(storedHash) {
  return !BCRYPT_HASH_PATTERN.test(storedHash || "");
}
