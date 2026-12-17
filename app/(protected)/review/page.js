import { deleteReview, setReviewVisibility } from "../../actions";
import DeleteButton from "../../components/delete-button";
import pool from "../../lib/db";
import { requirePermission } from "../../lib/auth";
import { can } from "../../lib/permissions";
import { ROOM_TYPES } from "../../lib/room-types";

const formatDate = (date) => new Date(date).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" });
const roomTypeNames = Object.fromEntries(ROOM_TYPES.map(({ type, label }) => [type, label]));

export default async function ReviewPage({ searchParams }) {
  const user = await requirePermission("reviews:view");
  const filters = await searchParams;
  const ratingValue = String(filters.rating || "");
  const rating = /^[1-5]$/.test(ratingValue) ? Number(ratingValue) : null;
  const typeValue = String(filters.tipe || "");
  const type = ROOM_TYPES.some((roomType) => roomType.type === typeValue) ? typeValue : "";
  const conditions = [];
  const values = [];
  if (rating) {
    conditions.push("r.rating = ?");
    values.push(rating);
  }
  if (type) {
    conditions.push("k.tipe = ?");
    values.push(type);
  }
  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  const [[summaryRows], [distribution], [reviews]] = await Promise.all([
    pool.execute(
      "SELECT COUNT(*) AS review_count, COALESCE(AVG(rating), 0) AS average_rating FROM review WHERE status = 'tampil'",
    ),
    pool.execute(
      "SELECT rating, COUNT(*) AS count FROM review WHERE status = 'tampil' GROUP BY rating ORDER BY rating DESC",
    ),
    pool.execute(
      `SELECT r.id, r.booking_id, r.rating, r.komentar, r.nama_tamu, r.status, r.dibuat_pada, k.tipe, k.nomor_kamar, u.nama AS petugas FROM review r JOIN kamar k ON k.id = r.kamar_id JOIN users u ON u.id = r.dibuat_oleh ${where} ORDER BY r.dibuat_pada DESC, r.id DESC LIMIT 300`,
      values,
    ),
  ]);
  const summary = summaryRows[0];
  const ratingCounts = Object.fromEntries(distribution.map((row) => [Number(row.rating), Number(row.count)]));
  const canModerate = can(user.role, "reviews:moderate");
  const canDelete = can(user.role, "reviews:delete");

  return (
    <>
      <div className="page-heading">
        <div><p className="eyebrow">Suara tamu</p><h1>Review</h1><p className="subtitle">Rating dan komentar tamu setelah masa inap selesai.</p></div>
      </div>
      <section className="card review-dashboard-card">
        <div className="review-summary-total">
          <span>Rating rata-rata</span>
          <strong>{Number(summary.review_count) ? `${Number(summary.average_rating).toFixed(1)} / 5` : "—"}</strong>
          <small>{summary.review_count} review tampil</small>
        </div>
        <div className="rating-distribution" aria-label="Distribusi rating">
          {[5, 4, 3, 2, 1].map((stars) => (
            <div className="rating-row" key={stars}>
              <span>{stars} ★</span>
              <span className="rating-track"><span style={{ width: `${summary.review_count ? (Number(ratingCounts[stars] || 0) / Number(summary.review_count)) * 100 : 0}%` }} /></span>
              <strong>{ratingCounts[stars] || 0}</strong>
            </div>
          ))}
        </div>
      </section>
      <section className="card review-list-card">
        <div className="panel-heading"><div><p className="eyebrow">Moderasi</p><h2>Daftar review</h2></div></div>
        <form method="get" className="review-filters">
          <label htmlFor="review-rating">Rating
            <select id="review-rating" name="rating" defaultValue={rating || ""}>
              <option value="">Semua rating</option>
              {[5, 4, 3, 2, 1].map((stars) => <option value={stars} key={stars}>{stars} bintang</option>)}
            </select>
          </label>
          <label htmlFor="review-room-type">Tipe kamar
            <select id="review-room-type" name="tipe" defaultValue={type}>
              <option value="">Semua tipe</option>
              {ROOM_TYPES.map((roomType) => <option value={roomType.type} key={roomType.type}>{roomType.label}</option>)}
            </select>
          </label>
          <button type="submit">Terapkan filter</button>
        </form>
        {reviews.length === 0 ? <p className="empty-note">Belum ada review yang sesuai filter.</p> : (
          <div className="review-list">
            {reviews.map((review) => (
              <article className={`review-list-item${review.status === "disembunyikan" ? " is-hidden" : ""}`} key={review.id}>
                <div className="review-list-main">
                  <div className="review-heading">
                    <strong>{review.nama_tamu}</strong>
                    <span className="review-stars-display" aria-label={`${review.rating} dari 5 bintang`}>{"★".repeat(Number(review.rating))}{"☆".repeat(5 - Number(review.rating))}</span>
                    <span className={`badge ${review.status === "tampil" ? "badge-tersedia" : "badge-maintenance"}`}>{review.status === "tampil" ? "Tampil" : "Disembunyikan"}</span>
                  </div>
                  <p>{review.komentar || "Tanpa komentar."}</p>
                  <small>{roomTypeNames[review.tipe] || review.tipe} · Kamar {review.nomor_kamar} · Booking #{review.booking_id} · {formatDate(review.dibuat_pada)} · {review.petugas}</small>
                </div>
                {(canModerate || canDelete) && (
                  <div className="review-actions">
                    {canModerate && (
                      <form action={setReviewVisibility}>
                        <input type="hidden" name="id" value={review.id} />
                        <input type="hidden" name="status" value={review.status === "tampil" ? "disembunyikan" : "tampil"} />
                        <button className="secondary" type="submit">{review.status === "tampil" ? "Sembunyikan" : "Tampilkan"}</button>
                      </form>
                    )}
                    {canDelete && <DeleteButton action={deleteReview} id={review.id} label="Hapus" confirmMessage="Hapus review ini secara permanen?" />}
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
