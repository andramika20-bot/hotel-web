const { loadEnvConfig } = require("@next/env");
const mysql = require("mysql2/promise");

async function main() {
  if (process.env.NODE_ENV !== "development") {
    throw new Error("Data ledger contoh hanya boleh dibuat saat NODE_ENV=development.");
  }
  if (process.env.ALLOW_DEV_LEDGER_SEED !== "true") {
    throw new Error("Set ALLOW_DEV_LEDGER_SEED=true untuk mengonfirmasi pengisian data development.");
  }
  loadEnvConfig(process.cwd());

  const host = process.env.DB_HOST || "127.0.0.1";
  const database = process.env.DB_NAME || "web_hotel";
  if (!["localhost", "127.0.0.1", "::1"].includes(host) || database !== "web_hotel") {
    throw new Error("Seed ledger hanya diizinkan untuk database web_hotel pada host lokal.");
  }

  const connection = await mysql.createConnection({
    host,
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASSWORD || "",
    database,
  });

  const samples = [
    {
      name: "Tamu Demo Pembayaran Sebagian",
      phone: "DEV-ARUNIKA-LEDGER-01",
      room: "101",
      checkin: "2040-01-10",
      checkout: "2040-01-12",
      status: "aktif",
      checkedInAt: null,
      paymentPlan: "partial",
      review: null,
    },
    {
      name: "Tamu Demo Review Deluxe",
      phone: "DEV-ARUNIKA-LEDGER-02",
      room: "201",
      checkin: "2020-01-10",
      checkout: "2020-01-12",
      status: "selesai",
      checkedInAt: "2020-01-10 15:00:00",
      paymentPlan: "paid",
      review: { rating: 5, comment: "Kamar nyaman dan pelayanan terasa hangat." },
    },
    {
      name: "Tamu Demo Review Suite",
      phone: "DEV-ARUNIKA-LEDGER-03",
      room: "301",
      checkin: "2020-02-10",
      checkout: "2020-02-12",
      status: "selesai",
      checkedInAt: "2020-02-10 15:00:00",
      paymentPlan: "paid",
      review: { rating: 4, comment: "Suasana tenang dan kamar tertata rapi." },
    },
  ];

  try {
    await connection.beginTransaction();
    const [admins] = await connection.execute(
      "SELECT id FROM users WHERE username = 'admin' AND role = 'admin' AND status = 'aktif' AND is_active = 1 LIMIT 1 FOR UPDATE",
    );
    if (!admins.length) throw new Error("Admin development aktif diperlukan untuk membuat data contoh.");
    const adminId = admins[0].id;
    let inserted = 0;
    let skipped = 0;

    for (const sample of samples) {
      const [existing] = await connection.execute(
        "SELECT id FROM booking WHERE nama_tamu = ? AND no_hp = ? LIMIT 1 FOR UPDATE",
        [sample.name, sample.phone],
      );
      if (existing.length) {
        skipped += 1;
        continue;
      }

      const [rooms] = await connection.execute(
        "SELECT id, harga FROM kamar WHERE nomor_kamar = ? LIMIT 1 FOR UPDATE",
        [sample.room],
      );
      if (!rooms.length) throw new Error(`Kamar ${sample.room} tidak ditemukan.`);
      const nights = Math.round(
        (new Date(`${sample.checkout}T00:00:00Z`) - new Date(`${sample.checkin}T00:00:00Z`)) / 86400000,
      );
      const total = Number(rooms[0].harga) * nights;
      const [bookingResult] = await connection.execute(
        "INSERT INTO booking (kamar_id, nama_tamu, no_hp, tgl_checkin, tgl_checkout, total_harga, status_pembayaran, status, checked_in_at, dibuat_oleh) VALUES (?, ?, ?, ?, ?, ?, 'belum_bayar', ?, ?, ?)",
        [rooms[0].id, sample.name, sample.phone, sample.checkin, sample.checkout, total, sample.status, sample.checkedInAt, adminId],
      );
      const bookingId = bookingResult.insertId;
      let netPaid = 0;
      const firstPayment = Math.floor(total / 2);
      if (sample.paymentPlan === "partial") {
        netPaid = Math.max(1, Math.floor(total * 0.4));
        await connection.execute(
          "INSERT INTO pembayaran (booking_id, jumlah, metode, tipe, referensi, catatan, dibuat_oleh) VALUES (?, ?, 'transfer', 'deposit', ?, 'Data contoh development', ?)",
          [bookingId, netPaid, `DEV-ARUNIKA-DEP-${bookingId}`, adminId],
        );
      } else {
        await connection.execute(
          "INSERT INTO pembayaran (booking_id, jumlah, metode, tipe, referensi, catatan, dibuat_oleh) VALUES (?, ?, 'tunai', 'deposit', ?, 'Data contoh development', ?)",
          [bookingId, firstPayment, `DEV-ARUNIKA-DEP-${bookingId}`, adminId],
        );
        await connection.execute(
          "INSERT INTO pembayaran (booking_id, jumlah, metode, tipe, referensi, catatan, dibuat_oleh) VALUES (?, ?, 'qris', 'pelunasan', ?, 'Data contoh development', ?)",
          [bookingId, total - firstPayment, `DEV-ARUNIKA-PEL-${bookingId}`, adminId],
        );
        netPaid = total;
      }
      const paymentStatus = netPaid >= total ? "lunas" : netPaid > 0 ? "sebagian" : "belum_bayar";
      await connection.execute(
        "UPDATE booking SET status_pembayaran = ? WHERE id = ?",
        [paymentStatus, bookingId],
      );
      if (sample.review) {
        await connection.execute(
          "INSERT INTO review (booking_id, kamar_id, rating, komentar, nama_tamu, status, dibuat_oleh) VALUES (?, ?, ?, ?, ?, 'tampil', ?)",
          [bookingId, rooms[0].id, sample.review.rating, sample.review.comment, sample.name, adminId],
        );
      }
      inserted += 1;
    }

    await connection.commit();
    console.log(`Data contoh berhasil dibuat: ${inserted} booking, ${skipped} dilewati karena sudah ada.`);
    console.log("Tidak ada akun demo yang dibuat, diubah, atau dihapus.");
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    await connection.end();
  }
}

main().catch((error) => {
  console.error("Seed pembayaran dan review gagal:", error.message);
  process.exitCode = 1;
});
