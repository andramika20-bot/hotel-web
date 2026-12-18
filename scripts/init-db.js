// Mengimpor database/web_hotel.sql sekali jika tabel belum ada.
// Aman dijalankan setiap start: dilewati jika tabel `users` sudah ada.
const fs = require("fs");
const path = require("path");
const mysql = require("mysql2/promise");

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
      return;
    }
    const sql = fs
      .readFileSync(path.join(__dirname, "..", "database", "web_hotel.sql"), "utf8")
      .replace(/^\s*CREATE DATABASE[^;]*;/im, "")
      .replace(/^\s*USE\s+\w+;/im, "");
    await conn.query(sql);
    console.log("init-db: schema web_hotel diimpor.");
  } finally {
    await conn.end();
  }
}

main().catch((err) => {
  console.error("init-db gagal:", err.message);
  process.exit(1);
});
