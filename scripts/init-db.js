// Mengimpor database/web_hotel.sql sekali jika tabel belum ada.
// Aman dijalankan setiap start: dilewati jika tabel `users` sudah ada.
const fs = require("fs");
const path = require("path");
const mysql = require("mysql2/promise");
const bcrypt = require("bcryptjs");

// Membuat akun admin awal dari ADMIN_USERNAME/ADMIN_PASSWORD jika belum ada admin.
async function ensureAdmin(conn) {
  const password = process.env.ADMIN_PASSWORD;
  if (!password) return;
  const username = (process.env.ADMIN_USERNAME || "admin").trim();
  if (password.length < 12 || password.length > 255) {
    console.error("init-db: ADMIN_PASSWORD harus 12-255 karakter, admin awal dilewati.");
    return;
  }
  const [admins] = await conn.query("SELECT id FROM users WHERE role = 'admin' LIMIT 1");
  if (admins.length > 0) return;
  const hash = await bcrypt.hash(password, 12);
  await conn.execute(
    "INSERT INTO users (nama, username, password, role, status, is_active) VALUES (?, ?, ?, 'admin', 'aktif', 1) ON DUPLICATE KEY UPDATE password = VALUES(password), role = 'admin', status = 'aktif', is_active = 1, session_version = session_version + 1",
    ["Administrator Hotel", username, hash],
  );
  console.log(`init-db: akun admin awal "${username}" dibuat.`);
}

async function main() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    multipleStatements: true,
    allowPublicKeyRetrieval: true, // MySQL 9 lewat jaringan privat Railway
  });
  try {
    const [rows] = await conn.query("SHOW TABLES LIKE 'users'");
    if (rows.length > 0) {
      console.log("init-db: schema sudah ada, dilewati.");
      await ensureAdmin(conn);
      return;
    }
    const sql = fs
      .readFileSync(path.join(__dirname, "..", "database", "web_hotel.sql"), "utf8")
      .replace(/^\s*CREATE DATABASE[^;]*;/im, "")
      .replace(/^\s*USE\s+\w+;/im, "");
    await conn.query(sql);
    console.log("init-db: schema web_hotel diimpor.");
    await ensureAdmin(conn);
  } finally {
    await conn.end();
  }
}

main().catch((err) => {
  console.error("init-db gagal:", err.message);
  process.exit(1);
});
