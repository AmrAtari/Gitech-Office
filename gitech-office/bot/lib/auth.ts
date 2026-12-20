// Account sign-in: users, password hashing and sessions.
// Passwords are hashed with scrypt and a per-user salt; sessions are random
// 256-bit tokens stored in the record store (survive a restart, expire after
// SESSION_TTL_MS). The first time the office runs with no accounts, a default
// Admin is seeded so there is always a way in.

import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import type { Role, Session, User } from "./model.ts";
import { createRecord, getRecord, listRecords, putRecord, type FilesLike } from "./store.ts";
import { nowIso } from "./workflow.ts";
import { demoAccounts, isDemo } from "./demo.ts";

export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

const MAX_FAILURES = 10;
const LOCK_MS = 15 * 60 * 1000;
const failures = new Map<string, { count: number; until: number }>();

const minPassword = () => (isDemo() ? 10 : 4);
const USERNAME = /^[a-z0-9._-]{2,32}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** An empty email is allowed (it is optional); otherwise it must look like an address. */
export function cleanEmail(value: string | undefined): string | null {
  const email = (value ?? "").trim().toLowerCase();
  if (!email) return "";
  return email.length <= 254 && EMAIL.test(email) ? email : null;
}

export function hashPassword(password: string, salt: string): string {
  return scryptSync(password, salt, 64).toString("hex");
}

export async function createUser(
  files: FilesLike,
  input: { username: string; name: string; email?: string; role: Role; password: string; createdBy: string },
): Promise<{ ok: boolean; error?: string; user?: User }> {
  const username = input.username.trim().toLowerCase();
  if (!USERNAME.test(username)) return { ok: false, error: "Username must be 2–32 characters (a–z, 0–9, . _ -)" };
  if (!input.name.trim()) return { ok: false, error: "Full name is required" };
  const email = cleanEmail(input.email);
  if (email === null) return { ok: false, error: "That email address is not valid" };
  if (input.password.length < minPassword()) return { ok: false, error: `Password must be at least ${minPassword()} characters` };
  if (await getRecord<User>(files, "users", username)) return { ok: false, error: `Account "${username}" already exists` };
  const salt = randomBytes(16).toString("hex");
  const user: User = {
    username,
    name: input.name.trim(),
    email,
    role: input.role,
    salt,
    hash: hashPassword(input.password, salt),
    disabled: false,
    createdAt: nowIso(),
    createdBy: input.createdBy,
  };
  await createRecord(files, "users", username, user);
  return { ok: true, user };
}

export async function setPassword(files: FilesLike, username: string, password: string): Promise<boolean> {
  if (password.length < minPassword()) return false;
  const user = await getRecord<User>(files, "users", username.toLowerCase());
  if (!user) return false;
  user.salt = randomBytes(16).toString("hex");
  user.hash = hashPassword(password, user.salt);
  await putRecord(files, "users", user.username, user);
  return true;
}

/** Set or clear (empty string) an account's email. False when the account is missing or the address is not valid. */
export async function setEmail(files: FilesLike, username: string, value: string): Promise<boolean> {
  const email = cleanEmail(value);
  const user = await getRecord<User>(files, "users", username.toLowerCase());
  if (email === null || !user) return false;
  user.email = email;
  await putRecord(files, "users", user.username, user);
  return true;
}

/** Digits with the country code (00 or + in front is dropped); empty is allowed; null when it cannot be a phone number. */
export function cleanPhone(value: string | undefined): string | null {
  let digits = (value ?? "").replaceAll(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (!digits) return "";
  return digits.length >= 8 && digits.length <= 15 ? digits : null;
}

/** A user sets their own WhatsApp number (on) or clears it (empty, off). The number must not belong to someone else. */
export async function setOwnPhone(files: FilesLike, username: string, value: string): Promise<{ ok: true; phone: string } | { ok: false; error: string }> {
  const phone = cleanPhone(value);
  if (phone === null || phone.startsWith("0")) return { ok: false, error: "Write the number with the country code, e.g. 9715XXXXXXXX" };
  if (phone && (await listUsers(files)).some((u) => u.username !== username && u.phone === phone)) return { ok: false, error: "Another account already uses this number" };
  return (await setPhone(files, username, phone)) ? { ok: true, phone } : { ok: false, error: "Account not found" };
}

/** Set or clear an account's WhatsApp number. False when the account is missing or the number is not valid. */
export async function setPhone(files: FilesLike, username: string, value: string): Promise<boolean> {
  const phone = cleanPhone(value);
  const user = await getRecord<User>(files, "users", username.toLowerCase());
  if (phone === null || !user) return false;
  user.phone = phone;
  await putRecord(files, "users", user.username, user);
  return true;
}

export async function setDisabled(files: FilesLike, username: string, disabled: boolean): Promise<boolean> {
  const user = await getRecord<User>(files, "users", username.toLowerCase());
  if (!user) return false;
  user.disabled = disabled;
  await putRecord(files, "users", user.username, user);
  return true;
}

export async function verifyLogin(files: FilesLike, username: string, password: string): Promise<User | null> {
  const name = username.trim().toLowerCase();
  // In the public demo, ten wrong passwords lock a name for 15 minutes.
  const failed = isDemo() ? failures.get(name) : undefined;
  if (failed && failed.count >= MAX_FAILURES && Date.now() < failed.until) return null;
  const user = await getRecord<User>(files, "users", name);
  if (user && !user.disabled) {
    const a = Buffer.from(hashPassword(password, user.salt), "hex");
    const b = Buffer.from(user.hash, "hex");
    if (a.length === b.length && timingSafeEqual(a, b)) {
      failures.delete(name);
      return user;
    }
  }
  if (isDemo()) {
    const count = failed && Date.now() < failed.until ? failed.count + 1 : 1;
    failures.set(name, { count, until: Date.now() + LOCK_MS });
  }
  return null;
}

export async function createSession(files: FilesLike, username: string): Promise<Session> {
  const token = randomBytes(32).toString("hex");
  const session: Session = { token, username, createdAt: nowIso(), expiresAt: new Date(Date.now() + SESSION_TTL_MS).toISOString() };
  await putRecord(files, "sessions", token, session);
  return session;
}

/** The user behind a bearer token, or null when missing/expired/disabled. */
export async function sessionUser(files: FilesLike, token: string | null | undefined): Promise<User | null> {
  if (!token) return null;
  const session = await getRecord<Session>(files, "sessions", token);
  if (!session || Date.parse(session.expiresAt) < Date.now()) return null;
  const user = await getRecord<User>(files, "users", session.username);
  return user && !user.disabled ? user : null;
}

export async function logout(files: FilesLike, token: string): Promise<void> {
  const session = await getRecord<Session>(files, "sessions", token);
  if (session) {
    session.expiresAt = new Date(0).toISOString();
    await putRecord(files, "sessions", token, session);
  }
}

export async function listUsers(files: FilesLike): Promise<User[]> {
  return listRecords<User>(files, "users");
}

/** Seed the first Admin account on a fresh store so there is always a way in. */
export async function ensureAdmin(files: FilesLike): Promise<void> {
  // The public demo never gets the default password: only the accounts made by the demo launcher.
  if (isDemo()) {
    for (const account of demoAccounts()) {
      if (await getRecord<User>(files, "users", account.username)) continue;
      await createUser(files, { ...account, role: account.role as Role, createdBy: "system" });
    }
    return;
  }
  if ((await listRecords<User>(files, "users")).length > 0) return;
  await createUser(files, { username: "admin", name: "Administrator", role: "admin", password: "1123", createdBy: "system" });
}
