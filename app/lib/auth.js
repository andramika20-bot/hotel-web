import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { forbidden, redirect } from "next/navigation";
import pool from "./db";
import { can } from "./permissions";

const COOKIE_NAME = "hotel_session";
const SESSION_DURATION = 8 * 60 * 60;
const ROLES = ["admin", "manager", "resepsionis"];

function getSecret() {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("SESSION_SECRET harus diatur dan memiliki minimal 32 karakter.");
  }
  return secret;
}

function sign(value) {
  return createHmac("sha256", getSecret()).update(value).digest("base64url");
}

export async function createSession(user) {
  const expiresAt = Math.floor(Date.now() / 1000) + SESSION_DURATION;
  const payload = Buffer.from(
    JSON.stringify({
      userId: Number(user.id),
      nama: user.nama,
      username: user.username,
      role: user.role,
      sessionVersion: Number(user.session_version),
      expiresAt,
    }),
  ).toString("base64url");
  const value = `${payload}.${sign(payload)}`;

  (await cookies()).set(COOKIE_NAME, value, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DURATION,
  });
}

export async function getSession() {
  const value = (await cookies()).get(COOKIE_NAME)?.value;
  if (!value) return null;

  const parts = value.split(".");
  if (parts.length !== 2) return null;

  const [payload, signature] = parts;
  const expected = Buffer.from(sign(payload));
  const received = Buffer.from(signature);
  if (expected.length !== received.length || !timingSafeEqual(expected, received)) {
    return null;
  }

  let session;
  try {
    session = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  if (
    !Number.isInteger(session.userId) ||
    typeof session.nama !== "string" ||
    typeof session.username !== "string" ||
    !ROLES.includes(session.role) ||
    !Number.isInteger(session.sessionVersion) ||
    !Number.isInteger(session.expiresAt) ||
    session.expiresAt <= Math.floor(Date.now() / 1000)
  ) {
    return null;
  }

  const [users] = await pool.execute(
    "SELECT id, nama, username, role, status, is_active, session_version FROM users WHERE id = ? LIMIT 1",
    [session.userId],
  );
  const user = users[0];
  if (
    !user ||
    user.status !== "aktif" ||
    !user.is_active ||
    !ROLES.includes(user.role) ||
    Number(user.session_version) !== session.sessionVersion
  ) return null;

  return {
    userId: Number(user.id),
    nama: user.nama,
    username: user.username,
    role: user.role,
    expiresAt: session.expiresAt,
  };
}

export async function requireUser() {
  const session = await getSession();
  if (!session) redirect("/login");
  return session;
}

export async function requirePermission(permission) {
  const user = await requireUser();
  if (!can(user.role, permission)) forbidden();
  return user;
}

export async function destroySession() {
  (await cookies()).delete(COOKIE_NAME);
}
