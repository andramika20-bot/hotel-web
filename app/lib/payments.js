import "server-only";

export async function getBookingPaymentSummary(executor, bookingId, totalAmount) {
  const [rows] = await executor.execute(
    "SELECT COALESCE(SUM(CASE WHEN tipe = 'refund' THEN -jumlah ELSE jumlah END), 0) AS net_paid FROM pembayaran WHERE booking_id = ?",
    [bookingId],
  );
  const netPaid = Math.max(0, Number(rows[0]?.net_paid || 0));
  const total = Number(totalAmount || 0);
  const remaining = Math.max(0, total - netPaid);
  const status = total <= 0 || netPaid >= total
    ? "lunas"
    : netPaid > 0
      ? "sebagian"
      : "belum_bayar";

  return { total, netPaid, remaining, status };
}

export async function refreshBookingPaymentStatus(executor, bookingId, totalAmount) {
  const summary = await getBookingPaymentSummary(executor, bookingId, totalAmount);
  await executor.execute(
    "UPDATE booking SET status_pembayaran = ? WHERE id = ?",
    [summary.status, bookingId],
  );
  return summary;
}
