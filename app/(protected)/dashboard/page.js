import Link from "next/link";
import Image from "next/image";
import {
  BedDouble,
  CircleDollarSign,
  ClipboardList,
  DoorOpen,
  Hammer,
  KeyRound,
  Star,
} from "lucide-react";
import pool from "../../lib/db";
import { requirePermission } from "../../lib/auth";
import { can } from "../../lib/permissions";
import {
  getRepresentativeRoomsByType,
  getRoomImage,
  getRoomType,
} from "../../lib/room-types";
const formatCurrency = (value) => `Rp${Number(value || 0).toLocaleString("id-ID")}`;
const formatDate = (date) => new Date(date).toLocaleDateString("id-ID", { dateStyle: "medium", timeZone: "UTC" });

export default async function DashboardPage() {
  const user = await requirePermission("dashboard:view");
  const canSeeRevenue = can(user.role, "reports:view");
  const [[rows], [recentBookings], [rooms], revenueRows, [todayRows], reviewRows] = await Promise.all([
    pool.execute(
      "SELECT (SELECT COUNT(*) FROM kamar) AS total_kamar, (SELECT COUNT(*) FROM kamar WHERE status = ?) AS kamar_tersedia, (SELECT COUNT(*) FROM kamar WHERE status = ?) AS kamar_terisi, (SELECT COUNT(*) FROM kamar WHERE status = ?) AS kamar_maintenance, (SELECT COUNT(*) FROM booking WHERE status = ?) AS booking_aktif",
      ["tersedia", "terisi", "maintenance", "aktif"],
    ),
    pool.execute(
      "SELECT b.id, b.nama_tamu, b.tgl_checkin, b.tgl_checkout, b.total_harga, b.status, b.status_pembayaran, k.nomor_kamar, k.tipe FROM booking b JOIN kamar k ON k.id = b.kamar_id ORDER BY b.created_at DESC LIMIT 5",
    ),
    pool.execute("SELECT id, nomor_kamar, tipe, harga, status, foto FROM kamar"),
    canSeeRevenue
      ? pool.execute("SELECT COALESCE(SUM(CASE WHEN tipe = 'refund' THEN -jumlah ELSE jumlah END), 0) AS total_pendapatan FROM pembayaran")
      : Promise.resolve([[]]),
    pool.execute(
      "SELECT SUM(status = ? AND checked_in_at IS NULL AND tgl_checkin = CURDATE()) AS checkins_today, SUM(status = ? AND checked_in_at IS NOT NULL AND tgl_checkout = CURDATE()) AS checkouts_today FROM booking",
      ["aktif", "aktif"],
    ),
    canSeeRevenue
      ? pool.execute("SELECT COUNT(*) AS review_count, COALESCE(AVG(rating), 0) AS average_rating FROM review WHERE status = 'tampil'")
      : Promise.resolve([[]]),
  ]);
  const counts = rows[0];
  const today = todayRows[0];
  const dashboardRooms = getRepresentativeRoomsByType(rooms);
  const revenue = revenueRows[0]?.[0]?.total_pendapatan || 0;
  const reviewStats = reviewRows[0]?.[0] || {};
  const fullStats = [
    { title: "Total kamar", value: counts.total_kamar, note: "Kamar terdaftar", Icon: BedDouble, tone: "blue" },
    { title: "Kamar tersedia", value: counts.kamar_tersedia, note: "Siap menerima tamu", Icon: DoorOpen, tone: "green" },
    { title: "Kamar terisi", value: counts.kamar_terisi, note: "Sedang digunakan", Icon: KeyRound, tone: "gold" },
    { title: "Perawatan", value: counts.kamar_maintenance, note: "Dalam pemeliharaan", Icon: Hammer, tone: "purple" },
    { title: "Booking aktif", value: counts.booking_aktif, note: "Belum check-out atau batal", Icon: ClipboardList, tone: "teal" },
    ...(canSeeRevenue ? [
      { title: "Pendapatan bersih", value: formatCurrency(revenue), note: "Pembayaran diterima dikurangi refund", Icon: CircleDollarSign, tone: "gold" },
      { title: "Rating tamu", value: Number(reviewStats.review_count || 0) ? `${Number(reviewStats.average_rating).toFixed(1)} / 5` : "—", note: `${Number(reviewStats.review_count || 0)} review tampil`, Icon: Star, tone: "gold" },
    ] : []),
  ];
  const stats = canSeeRevenue ? fullStats : [
    { title: "Check-in hari ini", value: Number(today.checkins_today || 0), note: "Menunggu kedatangan tamu", Icon: ClipboardList, tone: "teal" },
    { title: "Check-out hari ini", value: Number(today.checkouts_today || 0), note: "Tamu yang dijadwalkan pulang", Icon: DoorOpen, tone: "blue" },
    { title: "Kamar tersedia", value: counts.kamar_tersedia, note: "Siap menerima tamu", Icon: BedDouble, tone: "green" },
    { title: "Kamar perawatan", value: counts.kamar_maintenance, note: "Tidak dapat dibooking", Icon: Hammer, tone: "purple" },
  ];
  const quickLinks = [
    { href: "/kamar", title: "Lihat semua kamar", permission: "rooms:view" },
    { href: "/booking", title: "Kelola booking", permission: "bookings:view" },
    { href: "/laporan", title: "Buka laporan booking", permission: "reports:view" },
    { href: "/pengguna", title: "Kelola pengguna", permission: "users:view" },
    { href: "/aktivitas", title: "Lihat log aktivitas", permission: "activity:view" },
    { href: "/review", title: "Lihat review tamu", permission: "reviews:view" },
  ].filter((item) => can(user.role, item.permission));

  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">Ringkasan hotel</p>
          <h1>Selamat datang, {user.nama}</h1>
          <p className="subtitle">Pantau kondisi kamar dan aktivitas booking hotel hari ini.</p>
        </div>
      </div>
      <section className="stats-grid" aria-label="Ringkasan">
        {stats.map(({ title, value, note, Icon, tone }) => (
          <article className="card stat-card" key={title}>
            <div className="stat-top"><span>{title}</span><span className={`stat-icon stat-${tone}`}><Icon size={19} aria-hidden="true" /></span></div>
            <p className="stat-value">{value}</p>
            <span className="stat-note">{note}</span>
          </article>
        ))}
      </section>
      <div className="dashboard-grid dashboard-main-grid">
        <section className="card recent-panel">
          <div className="panel-heading"><div><p className="eyebrow">Aktivitas terbaru</p><h2>Booking terbaru</h2></div></div>
          {recentBookings.length === 0 ? <div className="empty-state">Belum ada booking. Aktivitas baru akan tampil di sini.</div> : (
            <div className="recent-list">
              {recentBookings.map((booking) => (
                <article className="recent-booking" key={booking.id}>
                  <span className="recent-avatar">{booking.nama_tamu.charAt(0).toUpperCase()}</span>
                  <div className="recent-booking-info">
                    <strong>{booking.nama_tamu}</strong>
                    <span>Kamar {booking.nomor_kamar} · {booking.tipe}</span>
                    <small>{formatDate(booking.tgl_checkin)} – {formatDate(booking.tgl_checkout)}</small>
                  </div>
                  <div className="recent-booking-total"><strong>{formatCurrency(booking.total_harga)}</strong><span className={`badge badge-${booking.status}`}>{booking.status}</span><span className={`badge badge-payment-${booking.status_pembayaran}`}>{booking.status_pembayaran.replace("_", " ")}</span></div>
                </article>
              ))}
            </div>
          )}
          {can(user.role, "bookings:view") && <Link className="text-link" href="/booking">Lihat semua booking <span aria-hidden="true">→</span></Link>}
        </section>
        <section className="card quick-panel">
          <div className="panel-heading"><div><p className="eyebrow">Akses cepat</p><h2>Menu utama</h2></div></div>
          <div className="quick-list">
            {quickLinks.map((item) => (
              <Link className="quick-link" href={item.href} key={item.href}>
                <span>{item.title}</span><span aria-hidden="true">→</span>
              </Link>
            ))}
          </div>
        </section>
      </div>
      <section className="card dashboard-rooms">
        <div className="panel-heading"><div><p className="eyebrow">Pilihan akomodasi</p><h2>Kamar hotel</h2></div><Link className="text-link" href="/kamar">Lihat semua <span aria-hidden="true">→</span></Link></div>
        {dashboardRooms.length === 0 ? <div className="empty-state">Belum ada kamar terdaftar.</div> : (
          <div className="dashboard-room-grid">
            {dashboardRooms.map((room, index) => {
              const roomType = getRoomType(room.tipe);
              return (
                <article className="dashboard-room" key={room.id}>
                  <div className="dashboard-room-image">
                    <Image
                      src={room.foto || getRoomImage(room.tipe)}
                      alt={roomType?.alt || `Kamar ${room.nomor_kamar}, tipe ${room.tipe}`}
                      fill
                      sizes="(max-width: 560px) 112px, (max-width: 900px) 30vw, 360px"
                      loading={index === 0 ? "eager" : "lazy"}
                      fetchPriority={index === 0 ? "high" : "auto"}
                    />
                  </div>
                  <div className="dashboard-room-details">
                    <span className="table-secondary">{room.tipe}</span>
                    <strong>Kamar {room.nomor_kamar}</strong>
                    <span className="dashboard-room-price">
                      Mulai {formatCurrency(room.startingPrice)} / malam
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
      <div className="dashboard-grid">
        <section className="card">
          <p className="eyebrow">Akun saat ini</p>
          <h2>{user.nama}</h2>
          <p className="subtitle">Username: {user.username}</p>
          <p className="subtitle">Hak akses: {user.role}</p>
          <p className="notice" style={{ marginTop: 18, marginBottom: 0 }}>
            Data dan menu ditampilkan sesuai hak akses akun Anda.
          </p>
        </section>
      </div>
    </>
  );
}
