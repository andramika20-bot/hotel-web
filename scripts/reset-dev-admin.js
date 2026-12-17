const { randomBytes } = require("node:crypto");
const { loadEnvConfig } = require("@next/env");
const bcrypt = require("bcryptjs");
const mysql = require("mysql2/promise");

async function main() {
  loadEnvConfig(process.cwd());

  if (process.env.NODE_ENV !== "development") {
    throw new Error("Reset admin hanya boleh dijalankan saat NODE_ENV=development.");
  }
  if (process.env.ALLOW_DEV_ADMIN_RESET !== "true") {
    throw new Error("Set ALLOW_DEV_ADMIN_RESET=true untuk mengonfirmasi reset lokal.");
  }

  const host = process.env.DB_HOST || "127.0.0.1";
  const database = process.env.DB_NAME || "web_hotel";
  if (!["localhost", "127.0.0.1", "::1"].includes(host) || database !== "web_hotel") {
    throw new Error("Reset admin hanya diizinkan untuk database web_hotel pada host lokal.");
  }

  const connection = await mysql.createConnection({
    host,
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASSWORD || "",
    database,
  });

  const temporaryPassword = randomBytes(18).toString("base64url");
  const passwordHash = await bcrypt.hash(temporaryPassword, 12);

  try {
    await connection.beginTransaction();
    const [users] = await connection.execute(
      "SELECT id FROM users WHERE username = ? FOR UPDATE",
      ["admin"],
    );
    if (users.length !== 1) {
      throw new Error("Akun admin tidak ditemukan atau hasilnya tidak unik.");
    }

    await connection.execute(
      "UPDATE users SET password = ?, role = 'admin', status = 'aktif', is_active = 1, session_version = session_version + 1 WHERE id = ?",
      [passwordHash, users[0].id],
    );

    const [updatedUsers] = await connection.execute(
      "SELECT role, status, is_active, password FROM users WHERE id = ?",
      [users[0].id],
    );
    const updatedUser = updatedUsers[0];
    if (
      updatedUser.role !== "admin" ||
      updatedUser.status !== "aktif" ||
      !updatedUser.is_active ||
      !(await bcrypt.compare(temporaryPassword, updatedUser.password))
    ) {
      throw new Error("Pemeriksaan hasil reset admin gagal.");
    }

    await connection.commit();
    console.log(`Username: admin\nPassword sementara: ${temporaryPassword}`);
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    await connection.end();
  }
}

main().catch((error) => {
  console.error("Reset admin gagal:", error.message);
  process.exitCode = 1;
});
