export function getHotelDateString(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
}

export function getBookingNights(checkin, checkout) {
  if (!checkin || !checkout || checkout <= checkin) return 0;
  const firstNight = Date.parse(`${checkin}T00:00:00Z`);
  const lastNight = Date.parse(`${checkout}T00:00:00Z`);
  const nights = (lastNight - firstNight) / 86400000;
  return Number.isInteger(nights) && nights > 0 ? nights : 0;
}

export function getNextDate(date) {
  if (!date) return "";
  const timestamp = Date.parse(`${date}T00:00:00Z`);
  if (!Number.isFinite(timestamp)) return "";
  return new Date(timestamp + 86400000).toISOString().slice(0, 10);
}

export function getRoomAvailabilityReason(room, activeBookings, checkin, checkout, today) {
  if (room.status === "maintenance") {
    // TODO: Replace the permanent block when maintenance start/end dates are stored.
    return "Sedang perawatan";
  }
  if (!getBookingNights(checkin, checkout)) return null;
  if (room.status === "terisi" && checkin <= today && checkout > today) {
    return "Terisi pada tanggal ini";
  }

  const hasOverlap = activeBookings.some((booking) =>
    Number(booking.kamar_id) === Number(room.id) &&
    checkin < String(booking.tgl_checkout).slice(0, 10) &&
    checkout > String(booking.tgl_checkin).slice(0, 10),
  );
  return hasOverlap ? "Terisi pada tanggal ini" : null;
}
