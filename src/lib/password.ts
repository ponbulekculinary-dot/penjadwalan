import { pbkdf2Sync, randomBytes, timingSafeEqual } from "node:crypto";
export function passwordMatches(password: string, stored: string | null) {
  if (!stored || !/^([a-f0-9]{32}):([a-f0-9]{64})$/.test(stored)) return false;
  const [salt, digest] = stored.split(":");
  return timingSafeEqual(
    Buffer.from(digest, "hex"),
    pbkdf2Sync(password, Buffer.from(salt, "hex"), 310000, 32, "sha256"),
  );
}
export function hashPassword(password: string) {
  const salt = randomBytes(16);
  return (
    salt.toString("hex") +
    ":" +
    pbkdf2Sync(password, salt, 310000, 32, "sha256").toString("hex")
  );
}
