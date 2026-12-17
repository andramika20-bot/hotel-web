import pool from "../../lib/db";
import { getSession } from "../../lib/auth";
import { can } from "../../lib/permissions";
import { writeActivity } from "../../lib/activity";

function csvCell(value) {
  const text = String(value ?? "");
  const isNumber = typeof value === "number" || (typeof value === "string" && /^-?\d+(?:\.\d+)?$/.test(value));
  const safeText = !isNumber && /^[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safeText.replaceAll('"', '""')}"`;
}

function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) return false;
  const [year, month, day] = value.split("-").map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day;
}

export async function GET(request) {
  const user = await getSession();
  if (!user) return new Response("Silakan masuk terlebih dahulu.", { status: 401 });
  if (!can(user.role, "reports:export")) {
    return new Response("Anda tidak memiliki akses.", { status: 403 });
  }

  const params = new URL(request.url).searchParams;
  if (params.get("jenis") === "pembayaran") {
    const from = params.get("dari") || "";
    const to = params.get("sampai") || "";
    const method = params.get("metode") || "";
    if (!validDate(from) || !validDate(to) || from > to) {
      return new Response("Rentang tanggal ekspor tidak valid.", { status: 400 });
    }
    if (!["", "tunai", "transfer", "qris", "kartu"].includes(method)) {
      return new Response("Metode pembayaran tidak valid.", { status: 400 });
    }
    const [payments] = await pool.execute(
      "SELECT p.id, p.booking_id, b.nama_tamu, k.nomor_kamar, p.tipe, p.metode, p.referensi, p.catatan, CASE WHEN p.tipe = 'refund' THEN -p.jumlah ELSE p.jumlah END AS jumlah_bersih, p.dibuat_pada, u.nama AS petugas FROM pembayaran p JOIN booking b ON b.id = p.booking_id JOIN kamar k ON k.id = b.kamar_id JOIN users u ON u.id = p.dibuat_oleh WHERE DATE(p.dibuat_pada) BETWEEN ? AND ? AND (? = '' OR p.metode = ?) ORDER BY p.dibuat_pada DESC, p.id DESC",
      [from, to, method, method],
    );
    await writeActivity(pool, user, "export", "report", null, `Laporan pembayaran ${from}–${to} diekspor sebagai CSV`);
    const rows = [
      ["ID transaksi", "ID booking", "Nama tamu", "Kamar", "Jenis", "Metode", "Referensi", "Catatan", "Jumlah bersih", "Waktu", "Petugas"],
      ...payments.map((payment) => [
        payment.id,
        payment.booking_id,
        payment.nama_tamu,
        payment.nomor_kamar,
        payment.tipe,
        payment.metode,
        payment.referensi,
        payment.catatan,
        payment.jumlah_bersih,
        payment.dibuat_pada,
        payment.petugas,
      ]),
    ];
    const csv = `\uFEFF${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}`;
    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="laporan-pembayaran.csv"',
        "Cache-Control": "no-store",
      },
    });
  }

  const [bookings] = await pool.execute(
    "SELECT b.id, b.nama_tamu, b.no_hp, b.tgl_checkin, b.tgl_checkout, b.total_harga, b.discount_amount, b.status, k.nomor_kamar, k.tipe, u.nama AS petugas FROM booking b JOIN kamar k ON k.id = b.kamar_id JOIN users u ON u.id = b.dibuat_oleh ORDER BY b.created_at DESC",
  );
  await writeActivity(pool, user, "export", "report", null, "Laporan booking diekspor sebagai CSV");

  const rows = [
    ["ID", "Nama tamu", "Nomor HP", "Kamar", "Tipe", "Check-in", "Check-out", "Total", "Diskon", "Status", "Petugas"],
    ...bookings.map((booking) => [
      booking.id,
      booking.nama_tamu,
      booking.no_hp,
      booking.nomor_kamar,
      booking.tipe,
      booking.tgl_checkin,
      booking.tgl_checkout,
      booking.total_harga,
      booking.discount_amount,
      booking.status,
      booking.petugas,
    ]),
  ];
  const csv = `\uFEFF${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}`;

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="laporan-booking.csv"',
      "Cache-Control": "no-store",
    },
  });
}
