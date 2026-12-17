import Link from "next/link";
import pool from "../../lib/db";
import { requirePermission } from "../../lib/auth";

const statusNames = { aktif: "Aktif", selesai: "Selesai", batal: "Batal" };
const paymentNames = { belum_bayar: "Belum bayar", sebagian: "Sebagian", lunas: "Lunas" };
const methods = [
  ["", "Semua metode"],
  ["tunai", "Tunai"],
  ["transfer", "Transfer"],
  ["qris", "QRIS"],
  ["kartu", "Kartu"],
];
const formatDate = (date) => new Date(date).toLocaleDateString("id-ID", { dateStyle: "medium", timeZone: "UTC" });
const formatDateTime = (date) => new Date(date).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" });
const formatCurrency = (amount) => `Rp${Number(amount || 0).toLocaleString("id-ID")}`;

function isValidDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day;
}

export default async function ReportsPage({ searchParams }) {
  await requirePermission("reports:view");
  const filters = await searchParams;
  const today = new Date().toISOString().slice(0, 10);
  const defaultFrom = `${today.slice(0, 8)}01`;
  const from = isValidDate(filters.dari) ? filters.dari : defaultFrom;
  const to = isValidDate(filters.sampai) ? filters.sampai : today;
  const method = methods.some(([value]) => value === filters.metode) ? filters.metode : "";
  const filterError = from > to ? "Tanggal awal tidak boleh melewati tanggal akhir." : "";
  const [[summaryRows], [bookings], paymentSummaryRows, [paymentMethods], [payments]] = await Promise.all([
    pool.execute(
      "SELECT COUNT(*) AS total_booking, SUM(status = ?) AS booking_aktif, SUM(status = ?) AS booking_selesai, SUM(status = ?) AS booking_batal FROM booking",
      ["aktif", "selesai", "batal"],
    ),
    pool.execute(
      "SELECT b.id, b.nama_tamu, b.no_hp, b.tgl_checkin, b.tgl_checkout, b.total_harga, b.status, b.status_pembayaran, b.created_at, k.nomor_kamar, k.tipe, u.nama AS nama_petugas FROM booking b JOIN kamar k ON k.id = b.kamar_id JOIN users u ON u.id = b.dibuat_oleh ORDER BY b.created_at DESC",
    ),
    filterError
      ? Promise.resolve([[{ total_pendapatan: 0, jumlah_transaksi: 0 }]])
      : pool.execute(
        "SELECT COALESCE(SUM(CASE WHEN tipe = 'refund' THEN -jumlah ELSE jumlah END), 0) AS total_pendapatan, COUNT(*) AS jumlah_transaksi FROM pembayaran WHERE DATE(dibuat_pada) BETWEEN ? AND ? AND (? = '' OR metode = ?)",
        [from, to, method, method],
      ),
    filterError
      ? Promise.resolve([[]])
      : pool.execute(
        "SELECT metode, COALESCE(SUM(CASE WHEN tipe = 'refund' THEN -jumlah ELSE jumlah END), 0) AS total_pendapatan, COUNT(*) AS jumlah_transaksi FROM pembayaran WHERE DATE(dibuat_pada) BETWEEN ? AND ? AND (? = '' OR metode = ?) GROUP BY metode ORDER BY metode",
        [from, to, method, method],
      ),
    filterError
      ? Promise.resolve([[]])
      : pool.execute(
        "SELECT p.id, p.booking_id, p.jumlah, p.metode, p.tipe, p.referensi, p.dibuat_pada, b.nama_tamu, k.nomor_kamar, u.nama AS petugas FROM pembayaran p JOIN booking b ON b.id = p.booking_id JOIN kamar k ON k.id = b.kamar_id JOIN users u ON u.id = p.dibuat_oleh WHERE DATE(p.dibuat_pada) BETWEEN ? AND ? AND (? = '' OR p.metode = ?) ORDER BY p.dibuat_pada DESC, p.id DESC LIMIT 200",
        [from, to, method, method],
      ),
  ]);
  const summary = summaryRows[0];
  const paymentSummary = paymentSummaryRows[0]?.[0] || { total_pendapatan: 0, jumlah_transaksi: 0 };
  const query = `dari=${encodeURIComponent(from)}&sampai=${encodeURIComponent(to)}&metode=${encodeURIComponent(method)}`;

  return (
    <>
      <div className="page-heading">
        <div><p className="eyebrow">Analisis operasional</p><h1>Laporan & Pendapatan</h1><p className="subtitle">Pendapatan berdasarkan transaksi pembayaran yang benar-benar diterima, setelah refund.</p></div>
        <div className="heading-actions">
          <Link className="button secondary" href="/api/laporan?jenis=booking">Ekspor booking</Link>
          <Link className="button" href={`/api/laporan?jenis=pembayaran&${query}`}>Ekspor pembayaran</Link>
        </div>
      </div>

      <section className="card report-filter-card">
        <form method="get" className="report-filters">
          <div className="field"><label htmlFor="report-from">Dari tanggal</label><input id="report-from" type="date" name="dari" defaultValue={from} required /></div>
          <div className="field"><label htmlFor="report-to">Sampai tanggal</label><input id="report-to" type="date" name="sampai" defaultValue={to} required /></div>
          <div className="field"><label htmlFor="report-method">Metode pembayaran</label><select id="report-method" name="metode" defaultValue={method}>{methods.map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></div>
          <button type="submit">Terapkan filter</button>
        </form>
        {filterError && <p className="form-error" role="alert">{filterError}</p>}
      </section>

      <section className="card report-summary-card">
        <div className="panel-heading"><div><p className="eyebrow">Periode {formatDate(from)} – {formatDate(to)}</p><h2>Ringkasan pendapatan</h2></div></div>
        <div className="summary-row">
          <div className="summary-tile"><span>Total booking</span><strong>{summary.total_booking}</strong></div>
          <div className="summary-tile"><span>Booking aktif</span><strong>{summary.booking_aktif || 0}</strong></div>
          <div className="summary-tile"><span>Booking selesai</span><strong>{summary.booking_selesai || 0}</strong></div>
          <div className="summary-tile"><span>Booking batal</span><strong>{summary.booking_batal || 0}</strong></div>
        </div>
        <div className="revenue-callout">
          <div><span>Pendapatan bersih pada periode</span><strong>{formatCurrency(paymentSummary.total_pendapatan)}</strong></div>
          <small>{paymentSummary.jumlah_transaksi} transaksi termasuk refund</small>
        </div>
        <div className="payment-method-grid">
          {paymentMethods.map((row) => (
            <article className="summary-tile" key={row.metode}>
              <span>{row.metode}</span>
              <strong>{formatCurrency(row.total_pendapatan)}</strong>
              <small>{row.jumlah_transaksi} transaksi</small>
            </article>
          ))}
          {paymentMethods.length === 0 && <p className="empty-note">Belum ada transaksi pada periode ini.</p>}
        </div>
      </section>

      <section className="card detail-section">
        <div className="panel-heading"><div><p className="eyebrow">Arus kas</p><h2>Transaksi pembayaran</h2></div><span className="table-secondary">Maksimal 200 transaksi terbaru</span></div>
        {payments.length === 0 ? <p className="empty-note">Belum ada pembayaran pada filter yang dipilih.</p> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Waktu</th><th>Booking / tamu</th><th>Kamar</th><th>Jenis</th><th>Metode</th><th>Jumlah bersih</th><th>Petugas</th></tr></thead>
              <tbody>{payments.map((payment) => (
                <tr key={payment.id}>
                  <td>{formatDateTime(payment.dibuat_pada)}</td>
                  <td><Link className="table-primary" href={`/booking/${payment.booking_id}`}>#{payment.booking_id} · {payment.nama_tamu}</Link></td>
                  <td>{payment.nomor_kamar}</td>
                  <td>{payment.tipe}</td>
                  <td>{payment.metode}</td>
                  <td>{payment.tipe === "refund" ? "−" : ""}{formatCurrency(payment.jumlah)}</td>
                  <td>{payment.petugas}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card detail-section">
        <div className="panel-heading"><h2>Semua booking</h2></div>
        {bookings.length === 0 ? <div className="empty-state">Belum ada data booking.</div> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Tamu</th><th>Kamar</th><th>Tanggal</th><th>Total</th><th>Status booking</th><th>Pembayaran</th><th>Petugas</th></tr></thead>
              <tbody>{bookings.map((booking) => (
                <tr key={booking.id}>
                  <td><span className="table-primary">{booking.nama_tamu}</span><span className="table-secondary">{booking.no_hp}</span></td>
                  <td>{booking.nomor_kamar}<span className="table-secondary">{booking.tipe}</span></td>
                  <td>{formatDate(booking.tgl_checkin)} – {formatDate(booking.tgl_checkout)}</td>
                  <td>{formatCurrency(booking.total_harga)}</td>
                  <td><span className={`badge badge-${booking.status}`}>{statusNames[booking.status]}</span></td>
                  <td><span className={`badge badge-payment-${booking.status_pembayaran}`}>{paymentNames[booking.status_pembayaran]}</span></td>
                  <td>{booking.nama_petugas}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
