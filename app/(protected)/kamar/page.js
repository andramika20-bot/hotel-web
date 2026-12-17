import Link from "next/link";
import RoomBrowser from "../../components/room-browser";
import pool from "../../lib/db";
import { requirePermission } from "../../lib/auth";
import { can } from "../../lib/permissions";
import { getPublicRoomReviewSummaries } from "../../lib/reviews";
import { ROOM_TYPES } from "../../lib/room-types";

export default async function RoomsPage() {
  const user = await requirePermission("rooms:view");
  const [rooms] = await pool.execute(
    "SELECT id, nomor_kamar, tipe, harga, status, foto FROM kamar ORDER BY nomor_kamar",
  );
  const reviewSummaries = await getPublicRoomReviewSummaries(pool);
  const roomReviews = ROOM_TYPES
    .map((roomType) => ({ ...roomType, summary: reviewSummaries[roomType.type] }))
    .filter((roomType) => roomType.summary?.reviewCount);

  return (
    <>
      <div className="page-heading">
        <div><p className="eyebrow">Inventaris</p><h1>Manajemen Kamar</h1><p className="subtitle">Daftar kamar, tipe, tarif, dan status terkini.</p></div>
        {can(user.role, "rooms:create") && <Link className="button" href="/kamar/tambah">+ Tambah kamar</Link>}
      </div>
      <section className="card review-overview">
        <div className="panel-heading"><div><p className="eyebrow">Suara tamu</p><h2>Review per tipe kamar</h2></div></div>
        {roomReviews.length === 0 ? <p className="empty-note">Belum ada review yang ditampilkan.</p> : (
          <div className="review-type-grid">
            {roomReviews.map(({ type, label, summary }) => (
              <article className="review-type-card" key={type}>
                <div className="review-type-heading">
                  <div><p className="eyebrow">{label}</p><strong className="review-average">★ {summary.averageRating} <small>/ 5</small></strong></div>
                  <span>{summary.reviewCount} review</span>
                </div>
                <div className="review-snippets">
                  {summary.reviews.map((review) => (
                    <blockquote key={review.id}>
                      <p>{review.komentar || "Tamu memberikan penilaian tanpa komentar."}</p>
                      <footer>{review.nama_tamu} · {Number(review.rating)} ★</footer>
                    </blockquote>
                  ))}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
      <section className="card room-list-panel">
        <div className="panel-heading"><div><p className="eyebrow">Inventaris hotel</p><h2>Daftar kamar <span className="table-secondary">({rooms.length} kamar)</span></h2></div></div>
        <RoomBrowser rooms={rooms} userRole={user.role} />
      </section>
    </>
  );
}
