const { randomBytes } = require("node:crypto");
const { loadEnvConfig } = require("@next/env");
const bcrypt = require("bcryptjs");
const mysql = require("mysql2/promise");

async function main() {
  if (process.env.NODE_ENV !== "development") {
    throw new Error("Akun demo hanya boleh dibuat saat NODE_ENV=development.");
  }
  if (process.env.ALLOW_DEMO_USER_SEED !== "true") {
    throw new Error("Set ALLOW_DEMO_USER_SEED=true untuk mengonfirmasi database development.");
  }
  loadEnvConfig(process.cwd());

  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || "127.0.0.1",
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASSWORD || "",
    database: process.env.DB_NAME || "web_hotel",
  });

  const accounts = [
    { name: "Administrator Hotel", username: "admin", role: "admin", envKey: "DEMO_ADMIN_PASSWORD" },
    { name: "Manajer Hotel", username: "manager", role: "manager", envKey: "DEMO_MANAGER_PASSWORD" },
    { name: "Resepsionis Hotel", username: "resepsionis", role: "resepsionis", envKey: "DEMO_RESEPSIONIS_PASSWORD" },
  ];

  try {
    for (const account of accounts) {
      const password = process.env[account.envKey] || randomBytes(18).toString("base64url");
      if (password.length < 12 || password.length > 255) {
        throw new Error(`${account.envKey} harus berisi 12–255 karakter.`);
      }
      const passwordHash = await bcrypt.hash(password, 12);
      await connection.execute(
        "INSERT INTO users (nama, username, password, role, status, is_active) VALUES (?, ?, ?, ?, 'aktif', 1) ON DUPLICATE KEY UPDATE password = VALUES(password), role = VALUES(role), status = 'aktif', is_active = 1, session_version = session_version + 1",
        [account.name, account.username, passwordHash, account.role],
      );
      console.log(`${account.username}: ${password}`);
    }
    console.log("Simpan kredensial ini di tempat aman. Script ini mengganti password akun demo setiap kali dijalankan.");
  } finally {
    await connection.end();
  }
}

main().catch((error) => {
  console.error("Gagal membuat akun development:", error.message);
  process.exitCode = 1;
});
