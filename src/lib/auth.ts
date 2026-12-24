import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { connectToDatabase } from "@/lib/mongodb";
import { UserModel } from "@/models";

export const SESSION_COOKIE_NAME = "invitebazar_session";
export const OTP_TTL_SECONDS = 600; // 10 minutes
export const OTP_COOLDOWN_SECONDS = 30;
const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60; // 30 days
const MAX_OTP_ATTEMPTS = 5;

export interface AuthUserProfile {
  _id: string;
  uid: string;
  email: string;
  firstName: string;
  lastName: string;
  phone?: string;
  role: "user" | "admin";
}

interface StoredAuthUser extends AuthUserProfile {
  createdAt: string;
  lastLoginAt: string;
}

const USERS_STORE_FILE = path.join(process.cwd(), "storage", "auth-users.json");

// In-memory rate limits & failed attempt counters (safe fallback per instance)
const sendCooldownMap = new Map<string, number>();
const challengeAttemptMap = new Map<string, number>();

function getAuthSecret(): string {
  const secret =
    process.env.AUTH_SECRET?.trim() ||
    process.env.SMTP_PASS?.replace(/\s+/g, "").trim() ||
    process.env.DODO_PAYMENTS_API_KEY?.trim() ||
    "invitebazar-dev-fallback-secret-change-in-prod";
  return crypto.createHash("sha256").update(`invitebazar-auth:${secret}`).digest("hex");
}

function hmacSign(data: string): string {
  return crypto
    .createHmac("sha256", getAuthSecret())
    .update(data)
    .digest("base64url");
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function normalizeEmail(raw: string): string {
  return String(raw || "").trim().toLowerCase();
}

export function isValidEmail(raw: string): boolean {
  const email = normalizeEmail(raw);
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 254;
}

export function generateSixDigitOtp(): string {
  return String(crypto.randomInt(100000, 1000000));
}

export function checkOtpSendCooldown(emailRaw: string): {
  allowed: boolean;
  retryAfterSeconds: number;
} {
  const email = normalizeEmail(emailRaw);
  const lastSent = sendCooldownMap.get(email) || 0;
  const elapsedMs = Date.now() - lastSent;
  const cooldownMs = OTP_COOLDOWN_SECONDS * 1000;
  if (elapsedMs < cooldownMs) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((cooldownMs - elapsedMs) / 1000)),
    };
  }
  return { allowed: true, retryAfterSeconds: 0 };
}

export function markOtpSent(emailRaw: string): void {
  sendCooldownMap.set(normalizeEmail(emailRaw), Date.now());
}

export function createOtpChallenge(params: {
  email: string;
  otp: string;
  name?: string;
  phone?: string;
}): string {
  const email = normalizeEmail(params.email);
  const exp = Date.now() + OTP_TTL_SECONDS * 1000;
  const nonce = crypto.randomBytes(8).toString("hex");
  const otpHash = hmacSign(`otp:${email}:${params.otp}:${exp}:${nonce}`);

  const payload = {
    e: email,
    h: otpHash,
    exp,
    n: nonce,
    name: params.name?.trim().slice(0, 100) || undefined,
    phone: params.phone?.trim().slice(0, 30) || undefined,
  };

  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = hmacSign(`challenge:${encoded}`);
  return `${encoded}.${sig}`;
}

export function verifyOtpChallenge(params: {
  challengeToken: string;
  email: string;
  otp: string;
}):
  | { ok: true; email: string; name?: string; phone?: string }
  | { ok: false; error: string } {
  const token = String(params.challengeToken || "").trim();
  const email = normalizeEmail(params.email);
  const otp = String(params.otp || "").replace(/\s+/g, "").trim();

  if (!/^\d{6}$/.test(otp)) {
    return { ok: false, error: "Please enter a valid 6-digit OTP." };
  }

  const parts = token.split(".");
  if (parts.length !== 2) {
    return { ok: false, error: "Invalid verification session. Please request a new OTP." };
  }

  const [encoded, sig] = parts;
  const expectedSig = hmacSign(`challenge:${encoded}`);
  if (!safeEqual(sig, expectedSig)) {
    return { ok: false, error: "Verification token tampered or expired. Please request a new OTP." };
  }

  let payload: {
    e?: string;
    h?: string;
    exp?: number;
    n?: string;
    name?: string;
    phone?: string;
  };
  try {
    payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
  } catch {
    return { ok: false, error: "Malformed verification session. Please request a new OTP." };
  }

  if (!payload.e || !payload.h || !payload.exp || !payload.n) {
    return { ok: false, error: "Invalid verification session. Please request a new OTP." };
  }

  if (Date.now() > payload.exp) {
    return { ok: false, error: "OTP has expired. Please request a new code." };
  }

  if (payload.e !== email) {
    return { ok: false, error: "Email address does not match the OTP request." };
  }

  const attempts = challengeAttemptMap.get(payload.n) || 0;
  if (attempts >= MAX_OTP_ATTEMPTS) {
    return {
      ok: false,
      error: "Too many incorrect OTP attempts. Please request a new code.",
    };
  }

  const candidateHash = hmacSign(`otp:${email}:${otp}:${payload.exp}:${payload.n}`);
  if (!safeEqual(candidateHash, payload.h)) {
    challengeAttemptMap.set(payload.n, attempts + 1);
    const remaining = MAX_OTP_ATTEMPTS - (attempts + 1);
    return {
      ok: false,
      error:
        remaining > 0
          ? `Incorrect OTP. ${remaining} attempt${remaining === 1 ? "" : "s"} remaining.`
          : "Too many incorrect OTP attempts. Please request a new code.",
    };
  }

  challengeAttemptMap.delete(payload.n);
  return {
    ok: true,
    email,
    name: payload.name,
    phone: payload.phone,
  };
}

export function createSessionToken(user: AuthUserProfile): string {
  const exp = Date.now() + SESSION_TTL_SECONDS * 1000;
  const encoded = Buffer.from(JSON.stringify({ user, exp }), "utf8").toString("base64url");
  const sig = hmacSign(`session:${encoded}`);
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token?: string | null): AuthUserProfile | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;

  const [encoded, sig] = parts;
  const expectedSig = hmacSign(`session:${encoded}`);
  if (!safeEqual(sig, expectedSig)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as {
      user?: AuthUserProfile;
      exp?: number;
    };
    if (!parsed.user?.email || !parsed.exp || Date.now() > parsed.exp) {
      return null;
    }
    return parsed.user;
  } catch {
    return null;
  }
}

function readUsersStore(): Record<string, StoredAuthUser> {
  try {
    if (!fs.existsSync(USERS_STORE_FILE)) return {};
    const parsed = JSON.parse(fs.readFileSync(USERS_STORE_FILE, "utf8"));
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function writeUsersStore(users: Record<string, StoredAuthUser>): void {
  try {
    fs.mkdirSync(path.dirname(USERS_STORE_FILE), { recursive: true });
    const tmp = `${USERS_STORE_FILE}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(users, null, 2), "utf8");
    fs.renameSync(tmp, USERS_STORE_FILE);
  } catch (err) {
    console.warn("[auth] Failed to persist user profile:", err);
  }
}

export async function findAuthUserByEmail(
  emailRaw: string
): Promise<AuthUserProfile | null> {
  const email = normalizeEmail(emailRaw);
  if (!email) return null;

  try {
    const conn = await connectToDatabase();
    if (conn) {
      const doc = await UserModel.findOne({ email }).lean();
      if (doc) {
        return {
          _id: doc.uid,
          uid: doc.uid,
          email: doc.email,
          firstName: doc.firstName,
          lastName: doc.lastName || "",
          phone: doc.phone || "",
          role: doc.role === "admin" ? "admin" : "user",
        };
      }
      return null;
    }
  } catch (err) {
    console.warn("[auth] MongoDB findAuthUserByEmail fallback:", err);
  }

  const store = readUsersStore();
  const existing = store[email];
  if (!existing) return null;
  return {
    _id: existing._id,
    uid: existing.uid,
    email: existing.email,
    firstName: existing.firstName,
    lastName: existing.lastName,
    phone: existing.phone,
    role: existing.role,
  };
}

export async function updateAuthUserProfile(
  emailRaw: string,
  patch: { firstName?: string; lastName?: string; phone?: string }
): Promise<AuthUserProfile | null> {
  const email = normalizeEmail(emailRaw);
  if (!email) return null;

  try {
    const conn = await connectToDatabase();
    if (conn) {
      const updateFields: Record<string, string> = {};
      if (typeof patch.firstName === "string" && patch.firstName.trim()) {
        updateFields.firstName = patch.firstName.trim().slice(0, 80);
      }
      if (typeof patch.lastName === "string") {
        updateFields.lastName = patch.lastName.trim().slice(0, 80);
      }
      if (typeof patch.phone === "string") {
        updateFields.phone = patch.phone.trim().slice(0, 30);
      }

      const doc = await UserModel.findOneAndUpdate(
        { email },
        { $set: updateFields },
        { new: true }
      ).lean();

      if (doc) {
        return {
          _id: doc.uid,
          uid: doc.uid,
          email: doc.email,
          firstName: doc.firstName,
          lastName: doc.lastName || "",
          phone: doc.phone || "",
          role: doc.role === "admin" ? "admin" : "user",
        };
      }
    }
  } catch (err) {
    console.warn("[auth] MongoDB updateAuthUserProfile fallback:", err);
  }

  const store = readUsersStore();
  const existing = store[email];
  if (!existing) return null;
  const updated: StoredAuthUser = {
    ...existing,
    firstName: patch.firstName?.trim() || existing.firstName,
    lastName: patch.lastName !== undefined ? patch.lastName.trim() : existing.lastName,
    phone: patch.phone !== undefined ? patch.phone.trim() : existing.phone,
  };
  store[email] = updated;
  writeUsersStore(store);
  return {
    _id: updated._id,
    uid: updated.uid,
    email: updated.email,
    firstName: updated.firstName,
    lastName: updated.lastName,
    phone: updated.phone,
    role: updated.role,
  };
}

export async function upsertAuthUser(params: {
  email: string;
  name?: string;
  phone?: string;
}): Promise<AuthUserProfile> {
  const email = normalizeEmail(params.email);
  const nameClean = params.name?.trim() || "";
  const nameParts = nameClean ? nameClean.split(/\s+/) : [];
  const defaultFirst =
    (email.split("@")[0] || "User")
      .replace(/[._-]+/g, " ")
      .replace(/\b\w/g, (c) => c.toUpperCase())
      .split(" ")[0] || "User";
  const idHash = crypto.createHash("sha256").update(email).digest("hex").slice(0, 12);
  const generatedUid = `usr_${idHash}`;

  const adminEmail = normalizeEmail(
    process.env.ADMIN_EMAIL || process.env.SMTP_USER || ""
  );
  const isAdminEmail = Boolean(adminEmail && email === adminEmail);

  try {
    const conn = await connectToDatabase();
    if (conn) {
      const existing = await UserModel.findOne({ email }).lean();
      const firstName = nameParts[0] || existing?.firstName || defaultFirst;
      const lastName =
        nameParts.length > 1
          ? nameParts.slice(1).join(" ")
          : nameClean
            ? ""
            : existing?.lastName || "";
      const phone = params.phone?.trim() || existing?.phone || "";
      const role: "user" | "admin" =
        existing?.role === "admin" || isAdminEmail ? "admin" : "user";

      const doc = await UserModel.findOneAndUpdate(
        { email },
        {
          $set: {
            firstName,
            lastName,
            phone,
            role,
            lastLoginAt: new Date(),
          },
          $setOnInsert: {
            uid: generatedUid,
            email,
          },
        },
        { upsert: true, new: true }
      ).lean();

      if (doc) {
        return {
          _id: doc.uid,
          uid: doc.uid,
          email: doc.email,
          firstName: doc.firstName,
          lastName: doc.lastName || "",
          phone: doc.phone || "",
          role: doc.role === "admin" ? "admin" : "user",
        };
      }
    }
  } catch (err) {
    console.warn("[auth] MongoDB upsertAuthUser fallback:", err);
  }

  const store = readUsersStore();
  const existing = store[email];
  const uid = existing?.uid || generatedUid;
  const firstName = nameParts[0] || existing?.firstName || defaultFirst;
  const lastName =
    nameParts.length > 1
      ? nameParts.slice(1).join(" ")
      : nameClean
        ? ""
        : existing?.lastName || "";
  const phone = params.phone?.trim() || existing?.phone || "";
  const nowIso = new Date().toISOString();

  const record: StoredAuthUser = {
    _id: uid,
    uid,
    email,
    firstName,
    lastName,
    phone,
    role: existing?.role === "admin" || isAdminEmail ? "admin" : "user",
    createdAt: existing?.createdAt || nowIso,
    lastLoginAt: nowIso,
  };

  store[email] = record;
  writeUsersStore(store);

  return {
    _id: record._id,
    uid: record.uid,
    email: record.email,
    firstName: record.firstName,
    lastName: record.lastName,
    phone: record.phone,
    role: record.role,
  };
}

export function getSessionCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  };
}
