// =============================================================================
// Auth: password hashing, signed session cookie, session rows in the database.
// =============================================================================

import { cookies } from "next/headers";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "crypto";
import { prisma } from "./prisma";
import {
  hashPassword as _hashPassword,
  verifyPassword as _verifyPassword,
  signHs256,
  verifyHs256,
} from "./auth-core";
import { jwtSecretKey } from "./jwtSecret";

export { hashPassword, verifyPassword } from "./auth-core";

let _jwtSecret: Uint8Array | null = null;

function getJWTSecret(): Uint8Array {
  if (!_jwtSecret) {
    _jwtSecret = jwtSecretKey();
  }
  return _jwtSecret;
}

/** The table holds a hash of the cookie value, so reading the database does not give out a live session. */
export function hashSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export const SESSION_COOKIE = "pension_session";
const SESSION_DURATION_HOURS = parseInt(process.env.SESSION_DURATION_HOURS || "24", 10);
const SESSION_DURATION = SESSION_DURATION_HOURS * 60 * 60 * 1000;

export interface TokenPayload {
  userId: string;
  email: string;
  role: string;
  [key: string]: unknown;
}

export async function createToken(payload: TokenPayload): Promise<string> {
  return signHs256(payload, getJWTSecret(), {
    expiresIn: `${SESSION_DURATION_HOURS}h`,
    jti: randomBytes(16).toString("hex"),
  });
}

export async function verifyToken(token: string): Promise<TokenPayload | null> {
  try {
    const payload = await verifyHs256(token, getJWTSecret());
    return payload as unknown as TokenPayload;
  } catch {
    return null;
  }
}

export async function createSession(
  userId: string,
  userAgent?: string,
  ipAddress?: string,
): Promise<string> {
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: { email: true, role: true },
  });

  const token = await createToken({ userId, email: user.email, role: user.role });
  const expiresAt = new Date(Date.now() + SESSION_DURATION);

  await prisma.session.create({
    data: { userId, token: hashSessionToken(token), expiresAt, userAgent, ipAddress },
  });

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, token, {
    httpOnly: true,
    // Set COOKIE_SECURE=1 when the app is served over https (behind your own proxy).
    secure: process.env.COOKIE_SECURE === "1",
    sameSite: "lax",
    expires: expiresAt,
    path: "/",
  });

  return token;
}

export interface SessionInfo {
  userId: string;
  user: { id: string; email: string; name: string | null; role: string };
}

export async function getSession(): Promise<SessionInfo | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const payload = await verifyToken(token);
  if (!payload) return null;

  const session = await prisma.session.findUnique({
    where: { token: hashSessionToken(token) },
    include: { user: { select: { id: true, email: true, name: true, role: true, isActive: true } } },
  });

  if (!session || session.expiresAt < new Date() || !session.user.isActive) {
    if (session) await prisma.session.delete({ where: { id: session.id } }).catch(() => undefined);
    return null;
  }

  const { isActive: _isActive, ...user } = session.user;
  void _isActive;
  return { userId: session.userId, user };
}

export async function deleteSession(): Promise<void> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (token) await prisma.session.deleteMany({ where: { token: hashSessionToken(token) } });
  cookieStore.delete(SESSION_COOKIE);
}

// =============================================================================
// Encryption of stored broker keys (AES-256-GCM, key = ENCRYPTION_KEY, 64 hex chars)
// =============================================================================

let _encryptionKey: Buffer | null = null;

function getEncryptionKey(): Buffer {
  if (!_encryptionKey) {
    const key = process.env.ENCRYPTION_KEY;
    if (!key || !/^[0-9a-fA-F]{64}$/.test(key)) {
      throw new Error("ENCRYPTION_KEY must be 64 hex characters");
    }
    _encryptionKey = Buffer.from(key, "hex");
  }
  return _encryptionKey;
}

/** Returns `iv:authTag:ciphertext` (hex). */
export function encryptSensitiveData(plaintext: string): string {
  const iv = randomBytes(16);
  const cipher = createCipheriv("aes-256-gcm", getEncryptionKey(), iv, { authTagLength: 16 });
  let encrypted = cipher.update(plaintext, "utf8", "hex");
  encrypted += cipher.final("hex");
  return `${iv.toString("hex")}:${cipher.getAuthTag().toString("hex")}:${encrypted}`;
}

export function decryptSensitiveData(encrypted: string): string {
  const [ivHex, authTagHex, ciphertext] = encrypted.split(":");
  if (!ivHex || !authTagHex || !ciphertext) throw new Error("Invalid encrypted format");
  const decipher = createDecipheriv("aes-256-gcm", getEncryptionKey(), Buffer.from(ivHex, "hex"), { authTagLength: 16 });
  decipher.setAuthTag(Buffer.from(authTagHex, "hex"));
  let decrypted = decipher.update(ciphertext, "hex", "utf8");
  decrypted += decipher.final("utf8");
  return decrypted;
}

// =============================================================================
// Helpers
// =============================================================================

/** The signed-in user, or null. Routes answer 401 on null. */
export async function verifyAuth(_request?: unknown): Promise<SessionInfo | null> {
  void _request;
  return getSession();
}

export async function getUserByEmail(email: string) {
  return prisma.user.findUnique({ where: { email: email.trim().toLowerCase() } });
}

export async function updateLastLogin(userId: string) {
  return prisma.user.update({ where: { id: userId }, data: { lastLoginAt: new Date() } });
}

/** Change the password and sign out every other session. */
export async function changePassword(
  userId: string,
  currentPassword: string,
  newPassword: string,
): Promise<{ success: boolean; invalidatedSessions: number; error?: string }> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { passwordHash: true } });
  if (!user) return { success: false, invalidatedSessions: 0, error: "User not found" };

  if (!(await _verifyPassword(currentPassword, user.passwordHash))) {
    return { success: false, invalidatedSessions: 0, error: "Current password is incorrect" };
  }

  const newHash = await _hashPassword(newPassword);
  const count = await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id: userId }, data: { passwordHash: newHash } });
    return (await tx.session.deleteMany({ where: { userId } })).count;
  });
  return { success: true, invalidatedSessions: count };
}
