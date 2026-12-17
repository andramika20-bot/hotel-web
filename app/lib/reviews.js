import "server-only";

export async function getPublicRoomReviewSummaries(executor) {
  const [rows] = await executor.execute(
    "SELECT r.id, k.tipe, r.rating, r.komentar, r.nama_tamu, r.dibuat_pada FROM review r JOIN kamar k ON k.id = r.kamar_id WHERE r.status = 'tampil' ORDER BY r.dibuat_pada DESC, r.id DESC",
  );
  const summaries = {};

  for (const review of rows) {
    const summary = summaries[review.tipe] || {
      averageRating: 0,
      reviewCount: 0,
      reviews: [],
      ratingTotal: 0,
    };
    summary.reviewCount += 1;
    summary.ratingTotal += Number(review.rating);
    if (summary.reviews.length < 3) {
      summary.reviews.push(review);
    }
    summary.averageRating = Number((summary.ratingTotal / summary.reviewCount).toFixed(1));
    summaries[review.tipe] = summary;
  }

  for (const summary of Object.values(summaries)) {
    delete summary.ratingTotal;
  }

  return summaries;
}
