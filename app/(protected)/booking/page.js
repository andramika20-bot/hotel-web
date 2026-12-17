import {
  cancelBooking,
  checkInBooking,
  checkoutBooking,
  updateBooking,
} from "../../actions";
import BookingForm from "../../components/booking-form";
import DeleteButton from "../../components/delete-button";
import pool from "../../lib/db";
import { requirePermission } from "../../lib/auth";
import { can } from "../../lib/permissions";
import { getHotelDateString } from "../../lib/booking-availability";
import Link from "next/link";

const formatCurrency = (amount) => `Rp${Number(amount || 0).toLocaleString("id-ID")}`;
const formatDate = (date) => new Date(date).toLocaleDateString("id-ID", { dateStyle: "medium", timeZone: "UTC" });
const paymentNames = { belum_bayar: "Belum bayar", sebagian: "Sebagian", lunas: "Lunas" };

function getBookingStatus(booking) {
  if (booking.status === "aktif") return booking.checked_in_at ? "Sedang menginap" : "Menunggu check-in";
  if (booking.status === "selesai") return "Selesai";
  return "Batal";
}

export default async function BookingPage() {
  const user = await requirePermission("bookings:view");
  const canApplyDiscount = can(user.role, "bookings:apply-discount");
  const today = getHotelDateString();
  const [[bookings], [rooms], [activeBookings]] = await Promise.all([
    pool.execute(
      "SELECT b.id, b.nama_tamu, b.no_hp, b.tgl_checkin, b.tgl_checkout, b.total_harga, b.discount_amount, b.status, b.status_pembayaran, b.checked_in_at, k.nomor_kamar, k.tipe FROM booking b JOIN kamar k ON k.id = b.kamar_id ORDER BY b.created_at DESC",
    ),
    pool.execute("SELECT id, nomor_kamar, tipe, harga, foto, status FROM kamar ORDER BY CAST(nomor_kamar AS UNSIGNED), nomor_kamar"),
    pool.execute(
      "SELECT kamar_id, tgl_checkin, tgl_checkout FROM booking WHERE status = ?",
      ["aktif"],
    ),
  ]);

  return (
    <>
      <div className="page-heading">
        <div><p className="eyebrow">Layanan tamu</p><h1>Booking</h1><p className="subtitle">Kelola reservasi, check-in, check-out, dan pembatalan.</p></div>
      </div>
      <section className="card form-card" style={{ marginBottom: 20 }}>
        <div className="panel-heading"><div><p className="eyebrow">Reservasi baru</p><h2>Data booking</h2></div></div>
        <BookingForm rooms={rooms} activeBookings={activeBookings} today={today} canApplyDiscount={canApplyDiscount} />
      </section>
      <section className="card">
        <div className="panel-heading"><h2>Semua booking</h2></div>
        {bookings.length === 0 ? <div className="empty-state">Belum ada booking.</div> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Tamu</th><th>Kamar</th><th>Tanggal menginap</th><th>Total</th><th>Status</th><th>Pembayaran</th><th>Aksi</th></tr></thead>
              <tbody>{bookings.map((booking) => {
                const isOpen = booking.status === "aktif";
                const checkedIn = Boolean(booking.checked_in_at);
                const canCancelThisBooking = can(user.role, "bookings:cancel") &&
                  (!checkedIn || can(user.role, "bookings:cancel-checked-in"));

                return (
                  <tr key={booking.id}>
                    <td><span className="table-primary">{booking.nama_tamu}</span><span className="table-secondary">{booking.no_hp}</span></td>
                    <td><span className="table-primary">{booking.nomor_kamar}</span><span className="table-secondary">{booking.tipe}</span></td>
                    <td>{formatDate(booking.tgl_checkin)} – {formatDate(booking.tgl_checkout)}</td>
                    <td>
                      {formatCurrency(booking.total_harga)}
                      {Number(booking.discount_amount) > 0 && <span className="table-secondary">Diskon {formatCurrency(booking.discount_amount)}</span>}
                    </td>
                    <td><span className={`badge badge-${booking.status}`}>{getBookingStatus(booking)}</span></td>
                    <td><span className={`badge badge-payment-${booking.status_pembayaran}`}>{paymentNames[booking.status_pembayaran]}</span></td>
                    <td>
                      <div className="booking-actions">
                        <Link className="button secondary" href={`/booking/${booking.id}`}>Detail</Link>
                        {isOpen && <>
                        {!checkedIn && can(user.role, "bookings:check-in") && (
                          <DeleteButton action={checkInBooking} id={booking.id} label="Check-in" confirmMessage="Konfirmasi check-in tamu ini?" />
                        )}
                        {checkedIn && booking.status_pembayaran === "lunas" && can(user.role, "bookings:check-out") && (
                          <DeleteButton action={checkoutBooking} id={booking.id} label="Check-out" confirmMessage="Proses check-out dan ubah status kamar menjadi tersedia?" />
                        )}
                        {checkedIn && booking.status_pembayaran !== "lunas" && <span className="table-secondary">Lunasi untuk check-out</span>}
                        {canCancelThisBooking && (
                          <DeleteButton action={cancelBooking} id={booking.id} label="Batalkan" confirmMessage="Batalkan booking ini dan ubah status kamar menjadi tersedia?" />
                        )}
                        {!checkedIn && can(user.role, "bookings:edit") && (
                          <details className="booking-edit">
                            <summary>Edit</summary>
                            <form action={updateBooking} className="booking-edit-form">
                              <input type="hidden" name="id" value={booking.id} />
                              <label>Nama tamu<input name="nama_tamu" defaultValue={booking.nama_tamu} required maxLength={100} /></label>
                              <label>Nomor HP<input name="no_hp" defaultValue={booking.no_hp} required maxLength={30} /></label>
                              <label>Tanggal check-in<input type="date" name="tgl_checkin" defaultValue={booking.tgl_checkin} required /></label>
                              <label>Tanggal check-out<input type="date" name="tgl_checkout" defaultValue={booking.tgl_checkout} required /></label>
                              {canApplyDiscount && <label>Diskon (Rp)<input type="number" name="discount_amount" min="0" step="1" defaultValue={booking.discount_amount} /></label>}
                              <button type="submit">Simpan booking</button>
                            </form>
                          </details>
                        )}
                        </>}
                      </div>
                    </td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
