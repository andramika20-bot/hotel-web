import Link from "next/link";
import { notFound } from "next/navigation";
import {
  cancelBooking,
  checkInBooking,
  checkoutBooking,
} from "../../../actions";
import DeleteButton from "../../../components/delete-button";
import PaymentForm from "../../../components/payment-form";
import ReviewForm from "../../../components/review-form";
import pool from "../../../lib/db";
import { requirePermission } from "../../../lib/auth";
import { can } from "../../../lib/permissions";
import { getBookingPaymentSummary } from "../../../lib/payments";

const formatCurrency = (amount) => `Rp${Number(amount || 0).toLocaleString("id-ID")}`;
const formatDate = (date) => new Date(date).toLocaleDateString("id-ID", { dateStyle: "medium", timeZone: "UTC" });
const formatDateTime = (date) => new Date(date).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" });
const paymentNames = { belum_bayar: "Belum bayar", sebagian: "Sebagian", lunas: "Lunas" };
const paymentTypes = { deposit: "Deposit", pelunasan: "Pelunasan", refund: "Refund" };
const paymentMethods = { tunai: "Tunai", transfer: "Transfer", qris: "QRIS", kartu: "Kartu" };

export default async function BookingDetailPage({ params }) {
  const user = await requirePermission("bookings:view");
  const { id: rawId } = await params;
  const id = Number(rawId);
  if (!Number.isSafeInteger(id) || id <= 0) notFound();

  const [[bookings], [payments], [reviews]] = await Promise.all([
    pool.execute(
      "SELECT b.id, b.kamar_id, b.nama_tamu, b.no_hp, b.tgl_checkin, b.tgl_checkout, b.total_harga, b.discount_amount, b.status, b.status_pembayaran, b.checked_in_at, k.nomor_kamar, k.tipe, k.harga FROM booking b JOIN kamar k ON k.id = b.kamar_id WHERE b.id = ? LIMIT 1",
      [id],
    ),
    pool.execute(
      "SELECT p.id, p.jumlah, p.metode, p.tipe, p.referensi, p.catatan, p.dibuat_pada, u.nama AS petugas FROM pembayaran p JOIN users u ON u.id = p.dibuat_oleh WHERE p.booking_id = ? ORDER BY p.dibuat_pada DESC, p.id DESC",
      [id],
    ),
    pool.execute(
      "SELECT id, rating, komentar, nama_tamu, status, dibuat_pada FROM review WHERE booking_id = ? LIMIT 1",
      [id],
    ),
  ]);
  const booking = bookings[0];
  if (!booking) notFound();

  const paymentSummary = await getBookingPaymentSummary(pool, id, booking.total_harga);
  const review = reviews[0];
  const canCreatePayment = can(user.role, "payments:create");
  const canRefund = can(user.role, "payments:refund");
  const canOverrideCheckout = can(user.role, "payments:checkout-override");
  const nights = Math.max(0, Math.round(
    (new Date(`${booking.tgl_checkout}T00:00:00Z`) - new Date(`${booking.tgl_checkin}T00:00:00Z`)) / 86400000,
  ));
  const invoiceHref = `/booking/${id}/invoice`;

  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">Detail reservasi</p>
          <h1>Booking #{booking.id}</h1>
          <p className="subtitle">{booking.nama_tamu} · Kamar {booking.nomor_kamar} ({booking.tipe})</p>
        </div>
        <div className="heading-actions">
          <Link className="button secondary" href={invoiceHref}>Lihat invoice</Link>
          <Link className="text-link" href="/booking">Kembali ke booking</Link>
        </div>
      </div>

      <div className="detail-grid">
        <section className="card">
          <div className="panel-heading"><div><p className="eyebrow">Informasi tamu</p><h2>Ringkasan booking</h2></div></div>
          <dl className="detail-list">
            <div><dt>Nama tamu</dt><dd>{booking.nama_tamu}</dd></div>
            <div><dt>Nomor HP</dt><dd>{booking.no_hp}</dd></div>
            <div><dt>Kamar</dt><dd>{booking.nomor_kamar} · {booking.tipe}</dd></div>
            <div><dt>Menginap</dt><dd>{formatDate(booking.tgl_checkin)} – {formatDate(booking.tgl_checkout)} ({nights} malam)</dd></div>
            <div><dt>Status booking</dt><dd><span className={`badge badge-${booking.status}`}>{booking.status}</span></dd></div>
            <div><dt>Status pembayaran</dt><dd><span className={`badge badge-payment-${paymentSummary.status}`}>{paymentNames[paymentSummary.status]}</span></dd></div>
          </dl>
          {booking.status === "aktif" && (
            <div className="booking-detail-actions">
              {!booking.checked_in_at && can(user.role, "bookings:check-in") && (
                <DeleteButton action={checkInBooking} id={booking.id} label="Check-in" confirmMessage="Konfirmasi check-in tamu ini?" />
              )}
              {booking.checked_in_at && paymentSummary.status === "lunas" && can(user.role, "bookings:check-out") && (
                <DeleteButton action={checkoutBooking} id={booking.id} label="Check-out" confirmMessage="Proses check-out dan ubah status kamar menjadi tersedia?" />
              )}
              {booking.checked_in_at && paymentSummary.status !== "lunas" && canOverrideCheckout && (
                <form action={checkoutBooking} className="override-form">
                  <input type="hidden" name="id" value={booking.id} />
                  <label htmlFor="override-reason">Alasan override check-out</label>
                  <textarea id="override-reason" name="override_reason" maxLength={500} rows={2} required />
                  <button type="submit">Check-out dengan override</button>
                </form>
              )}
              {booking.checked_in_at && paymentSummary.status !== "lunas" && !canOverrideCheckout && (
                <p className="notice">Check-out menunggu pelunasan tagihan.</p>
              )}
              {can(user.role, "bookings:cancel") && (!booking.checked_in_at || can(user.role, "bookings:cancel-checked-in")) && (
                <DeleteButton action={cancelBooking} id={booking.id} label="Batalkan booking" confirmMessage="Batalkan booking ini?" />
              )}
            </div>
          )}
        </section>

        <section className="card">
          <div className="panel-heading"><div><p className="eyebrow">Keuangan</p><h2>Ringkasan tagihan</h2></div></div>
          <dl className="billing-summary">
            <div><dt>Total tagihan</dt><dd>{formatCurrency(paymentSummary.total)}</dd></div>
            {Number(booking.discount_amount) > 0 && <div><dt>Diskon tercatat</dt><dd>−{formatCurrency(booking.discount_amount)}</dd></div>}
            <div><dt>Pembayaran bersih</dt><dd>{formatCurrency(paymentSummary.netPaid)}</dd></div>
            <div className="billing-balance"><dt>Sisa tagihan</dt><dd>{formatCurrency(paymentSummary.remaining)}</dd></div>
          </dl>
          <p className="payment-status-note">Status pembayaran: <strong>{paymentNames[paymentSummary.status]}</strong></p>
        </section>
      </div>

      <section className="card detail-section">
        <div className="panel-heading"><div><p className="eyebrow">Buku kas</p><h2>Riwayat pembayaran</h2></div></div>
        {payments.length === 0 ? <p className="empty-note">Belum ada transaksi pembayaran.</p> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Waktu</th><th>Jenis</th><th>Metode</th><th>Jumlah</th><th>Referensi / catatan</th><th>Petugas</th></tr></thead>
              <tbody>{payments.map((payment) => (
                <tr key={payment.id}>
                  <td>{formatDateTime(payment.dibuat_pada)}</td>
                  <td>{paymentTypes[payment.tipe]}</td>
                  <td>{paymentMethods[payment.metode]}</td>
                  <td className={payment.tipe === "refund" ? "refund-amount" : ""}>{payment.tipe === "refund" ? "−" : ""}{formatCurrency(payment.jumlah)}</td>
                  <td>{payment.referensi || "—"}{payment.catatan && <span className="table-secondary">{payment.catatan}</span>}</td>
                  <td>{payment.petugas}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </section>

      {canCreatePayment && (paymentSummary.remaining > 0 || canRefund) && (
        <section className="card detail-section">
          <div className="panel-heading"><div><p className="eyebrow">Transaksi baru</p><h2>Catat pembayaran</h2></div></div>
          <PaymentForm bookingId={id} remaining={paymentSummary.remaining} canRefund={canRefund} />
        </section>
      )}

      <section className="card detail-section">
        <div className="panel-heading"><div><p className="eyebrow">Pengalaman tamu</p><h2>Review</h2></div></div>
        {review ? (
          <article className="existing-review">
            <div className="review-heading">
              <strong>{review.nama_tamu}</strong>
              <span className="review-stars-display" aria-label={`${review.rating} dari 5 bintang`}>{"★".repeat(Number(review.rating))}{"☆".repeat(5 - Number(review.rating))}</span>
              <span className={`badge ${review.status === "tampil" ? "badge-tersedia" : "badge-maintenance"}`}>{review.status === "tampil" ? "Tampil" : "Disembunyikan"}</span>
            </div>
            {review.komentar && <p>{review.komentar}</p>}
            <small>{formatDateTime(review.dibuat_pada)}</small>
          </article>
        ) : booking.status === "selesai" ? (
          <ReviewForm bookingId={id} />
        ) : (
          <p className="empty-note">Review dapat dibuat setelah booking selesai dan tamu check-out.</p>
        )}
      </section>
    </>
  );
}
