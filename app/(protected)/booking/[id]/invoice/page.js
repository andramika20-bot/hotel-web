import Link from "next/link";
import Logo from "../../../../components/logo";
import PrintButton from "../../../../components/print-button";
import pool from "../../../../lib/db";
import { requirePermission } from "../../../../lib/auth";
import { getBookingPaymentSummary } from "../../../../lib/payments";
import { notFound } from "next/navigation";

const formatCurrency = (amount) => `Rp${Number(amount || 0).toLocaleString("id-ID")}`;
const formatDate = (date) => new Date(date).toLocaleDateString("id-ID", { dateStyle: "long", timeZone: "UTC" });
const formatDateTime = (date) => new Date(date).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" });
const paymentTypes = { deposit: "Deposit", pelunasan: "Pelunasan", refund: "Refund" };

export default async function BookingInvoicePage({ params }) {
  await requirePermission("bookings:view");
  const { id: rawId } = await params;
  const id = Number(rawId);
  if (!Number.isSafeInteger(id) || id <= 0) notFound();
  const [[bookings], [payments]] = await Promise.all([
    pool.execute(
      "SELECT b.id, b.nama_tamu, b.no_hp, b.tgl_checkin, b.tgl_checkout, b.total_harga, b.discount_amount, k.nomor_kamar, k.tipe, k.harga FROM booking b JOIN kamar k ON k.id = b.kamar_id WHERE b.id = ? LIMIT 1",
      [id],
    ),
    pool.execute(
      "SELECT jumlah, tipe, metode, referensi, dibuat_pada FROM pembayaran WHERE booking_id = ? ORDER BY dibuat_pada ASC, id ASC",
      [id],
    ),
  ]);
  const booking = bookings[0];
  if (!booking) notFound();
  const summary = await getBookingPaymentSummary(pool, id, booking.total_harga);
  const nights = Math.max(0, Math.round(
    (new Date(`${booking.tgl_checkout}T00:00:00Z`) - new Date(`${booking.tgl_checkin}T00:00:00Z`)) / 86400000,
  ));
  const gross = Number(booking.total_harga) + Number(booking.discount_amount || 0);

  return (
    <section className="invoice-page">
      <div className="invoice-actions">
        <Link className="button secondary" href={`/booking/${id}`}>Kembali ke detail</Link>
        <PrintButton />
      </div>
      <header className="invoice-header">
        <Logo theme="dark" />
        <div>
          <p className="eyebrow">Invoice</p>
          <h1>INV-{new Date().getFullYear()}-{String(booking.id).padStart(6, "0")}</h1>
          <p className="subtitle">Diterbitkan {formatDate(new Date())}</p>
        </div>
      </header>
      <div className="invoice-parties">
        <div><span>Ditagihkan kepada</span><strong>{booking.nama_tamu}</strong><small>{booking.no_hp}</small></div>
        <div><span>Informasi menginap</span><strong>Kamar {booking.nomor_kamar} · {booking.tipe}</strong><small>{formatDate(booking.tgl_checkin)} – {formatDate(booking.tgl_checkout)}</small></div>
      </div>
      <div className="table-wrap invoice-table">
        <table>
          <thead><tr><th>Rincian</th><th>Jumlah</th><th>Tarif</th><th>Total</th></tr></thead>
          <tbody>
            <tr><td>Akomodasi kamar {booking.nomor_kamar}</td><td>{nights} malam</td><td>{formatCurrency(booking.harga)}</td><td>{formatCurrency(gross)}</td></tr>
          </tbody>
        </table>
      </div>
      <dl className="invoice-totals">
        <div><dt>Subtotal</dt><dd>{formatCurrency(gross)}</dd></div>
        {Number(booking.discount_amount) > 0 && <div><dt>Diskon</dt><dd>−{formatCurrency(booking.discount_amount)}</dd></div>}
        <div><dt>Total tagihan</dt><dd>{formatCurrency(summary.total)}</dd></div>
        <div><dt>Pembayaran bersih</dt><dd>{formatCurrency(summary.netPaid)}</dd></div>
        <div className="invoice-balance"><dt>Sisa tagihan</dt><dd>{formatCurrency(summary.remaining)}</dd></div>
      </dl>
      <section className="invoice-payments">
        <h2>Rincian pembayaran</h2>
        {payments.length === 0 ? <p>Belum ada pembayaran.</p> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Tanggal</th><th>Jenis</th><th>Metode</th><th>Referensi</th><th>Jumlah</th></tr></thead>
              <tbody>{payments.map((payment, index) => (
                <tr key={`${payment.dibuat_pada}-${index}`}>
                  <td>{formatDateTime(payment.dibuat_pada)}</td>
                  <td>{paymentTypes[payment.tipe]}</td>
                  <td>{payment.metode}</td>
                  <td>{payment.referensi || "—"}</td>
                  <td>{payment.tipe === "refund" ? "−" : ""}{formatCurrency(payment.jumlah)}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </section>
      <p className="invoice-footnote">Terima kasih telah memilih Hotel Arunika.</p>
    </section>
  );
}
