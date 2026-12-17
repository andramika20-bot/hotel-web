"use server";

import { createHmac } from "node:crypto";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import pool from "../lib/db";
import { createSession, destroySession, requireUser } from "../lib/auth";
import { writeActivity } from "../lib/activity";
import { hashPassword, needsPasswordUpgrade, verifyPassword } from "../lib/passwords";
import { isAdminApprovalRequired, isPublicRegistrationEnabled } from "../lib/registration-config";
import { normalizeRegistrationValues, validateRegistration } from "../lib/registration-validation";

const DUPLICATE_ACCOUNT_ERROR = "Username atau email sudah digunakan.";
const REGISTRATION_SERVER_ERROR = "Pendaftaran tidak dapat diproses saat ini. Silakan coba kembali.";

async function consumeRegistrationAttempt(ipHash) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    await connection.execute(
      "INSERT INTO registration_rate_limits (ip_hash, window_started_at, attempt_count) VALUES (?, CURRENT_TIMESTAMP, 1) ON DUPLICATE KEY UPDATE attempt_count = IF(window_started_at <= DATE_SUB(CURRENT_TIMESTAMP, INTERVAL 15 MINUTE), 1, LEAST(attempt_count + 1, 255)), window_started_at = IF(window_started_at <= DATE_SUB(CURRENT_TIMESTAMP, INTERVAL 15 MINUTE), CURRENT_TIMESTAMP, window_started_at)",
      [ipHash],
    );
    const [rows] = await connection.execute(
      "SELECT attempt_count FROM registration_rate_limits WHERE ip_hash = ? FOR UPDATE",
      [ipHash],
    );
    await connection.commit();
    return Number(rows[0]?.attempt_count || 0) <= 5;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function login(_previousState, formData) {
  const username = String(formData.get("username") || "").trim();
  const password = String(formData.get("password") || "");

  if (!username || !password || username.length > 50 || password.length > 255) {
    return { error: "credentials" };
  }

  let rows;
  try {
    [rows] = await pool.execute(
      "SELECT id, nama, username, password, role, status, is_active, session_version FROM users WHERE username = ? LIMIT 1",
      [username],
    );
  } catch (error) {
    console.error("Login could not query the user database.", error);
    return { error: "server" };
  }

  const user = rows[0];
  if (!user) return { error: "credentials" };

  let passwordValid;
  try {
    passwordValid = await verifyPassword(password, user.password);
  } catch (error) {
    console.error("Login could not verify the submitted password.", error);
    return { error: "server" };
  }
  if (!passwordValid) return { error: "credentials" };
  if (user.status === "menunggu") return { error: "pending" };
  if (user.status === "ditolak") return { error: "rejected" };
  if (user.status === "nonaktif" || !user.is_active || user.status !== "aktif") {
    return { error: "inactive" };
  }

  try {
    if (needsPasswordUpgrade(user.password)) {
      const passwordHash = await hashPassword(password);
      const [result] = await pool.execute(
        "UPDATE users SET password = ? WHERE id = ? AND password = ? AND is_active = 1 AND status = 'aktif'",
        [passwordHash, user.id, user.password],
      );
      if (!result.affectedRows) {
        const [latestRows] = await pool.execute(
          "SELECT password, is_active, status FROM users WHERE id = ? LIMIT 1",
          [user.id],
        );
        const latestUser = latestRows[0];
        if (
          !latestUser?.is_active ||
          latestUser.status !== "aktif" ||
          !(await verifyPassword(password, latestUser.password))
        ) {
          return { error: "credentials" };
        }
      }
    }

    await writeActivity(pool, {
      userId: Number(user.id),
      nama: user.nama,
    }, "login", "user", Number(user.id), "Login berhasil");
    await createSession(user);
  } catch (error) {
    console.error("Login could not upgrade credentials, log activity, or create a session.", error);
    return { error: "server" };
  }

  redirect("/dashboard");
}

export async function registerAccount(_previousState, formData) {
  if (!isPublicRegistrationEnabled()) {
    return { error: "Pendaftaran ditutup, hubungi administrator." };
  }
  if (String(formData.get("website") || "").trim()) {
    return { error: "Pendaftaran tidak dapat diproses." };
  }

  const sessionSecret = process.env.SESSION_SECRET;
  if (!sessionSecret || sessionSecret.length < 32) {
    console.error("Public registration requires a valid SESSION_SECRET.");
    return { error: REGISTRATION_SERVER_ERROR };
  }

  const requestHeaders = await headers();
  const ipAddress =
    requestHeaders.get("x-real-ip")?.trim() ||
    requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown";
  const ipHash = createHmac("sha256", sessionSecret).update(ipAddress).digest("hex");

  try {
    if (!(await consumeRegistrationAttempt(ipHash))) {
      return { error: "Terlalu banyak percobaan. Coba lagi dalam 15 menit." };
    }
  } catch (error) {
    console.error("Public registration rate limit failed.", error.code || "unknown database error");
    return { error: REGISTRATION_SERVER_ERROR };
  }

  const values = normalizeRegistrationValues({
    nama: formData.get("nama"),
    username: formData.get("username"),
    email: formData.get("email"),
    password: formData.get("password"),
    konfirmasiPassword: formData.get("konfirmasiPassword"),
  });
  const errors = validateRegistration(values);
  if (Object.keys(errors).length) return { errors };

  const approvalRequired = isAdminApprovalRequired();
  const status = approvalRequired ? "menunggu" : "aktif";
  const isActive = approvalRequired ? 0 : 1;
  const passwordHash = await hashPassword(values.password);
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [existingUsers] = await connection.execute(
      "SELECT id FROM users WHERE username = ? OR email = ? LIMIT 1 FOR UPDATE",
      [values.username, values.email],
    );
    if (existingUsers.length) {
      await connection.rollback();
      return { error: DUPLICATE_ACCOUNT_ERROR };
    }

    const [result] = await connection.execute(
      "INSERT INTO users (nama, username, email, password, role, status, is_active) VALUES (?, ?, ?, ?, 'resepsionis', ?, ?)",
      [values.nama, values.username, values.email, passwordHash, status, isActive],
    );
    await writeActivity(
      connection,
      { userId: null, nama: "Pendaftaran publik" },
      "register",
      "user",
      result.insertId,
      approvalRequired ? "Akun baru menunggu persetujuan" : "Akun langsung aktif setelah registrasi",
    );
    await connection.commit();
    return {
      success: true,
      requiresApproval: approvalRequired,
      message: approvalRequired
        ? "Pendaftaran berhasil. Akun Anda menunggu persetujuan administrator."
        : "Pendaftaran berhasil, silakan masuk",
    };
  } catch (error) {
    await connection.rollback();
    if (error.code === "ER_DUP_ENTRY") {
      return { error: DUPLICATE_ACCOUNT_ERROR };
    }
    console.error("Public account registration failed.", error.code || "unknown database error");
    return { error: REGISTRATION_SERVER_ERROR };
  } finally {
    connection.release();
  }
}

export async function logout() {
  await requireUser();
  await destroySession();
  redirect("/login");
}
