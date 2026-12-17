"use server";

import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { forbidden, redirect } from "next/navigation";
import pool from "./lib/db";
import { requirePermission } from "./lib/auth";
import { can } from "./lib/permissions";
import { hashPassword } from "./lib/passwords";
import { writeActivity } from "./lib/activity";
import { getRoomType } from "./lib/room-types";
import {
  getBookingPaymentSummary,
  refreshBookingPaymentStatus,
} from "./lib/payments";
import {
  getBookingNights,
  getHotelDateString,
  getRoomAvailabilityReason,
} from "./lib/booking-availability";

class BookingActionError extends Error {}
class PaymentActionError extends Error {}
class ReviewActionError extends Error {}

function readText(formData, name, maxLength) {
  const value = String(formData.get(name) || "").trim();
  if (!value || value.length > maxLength) {
    throw new Error(`Kolom ${name} wajib diisi (maksimal ${maxLength} karakter).`);
  }
  return value;
}

function readPositiveInteger(formData, name) {
  const value = Number(formData.get(name));
  if (!Number.isSafeInteger(value) || value <= 0 || value > 2147483647) {
    throw new Error(`Nilai ${name} harus berupa bilangan bulat lebih dari 0.`);
  }
  return value;
}

function readNonNegativeInteger(formData, name) {
  const value = Number(formData.get(name) || 0);
  if (!Number.isSafeInteger(value) || value < 0 || value > 2147483647) {
    throw new Error(`Nilai ${name} harus berupa bilangan bulat nol atau lebih.`);
  }
  return value;
}

async function saveRoomPhoto(formData) {
  const file = formData.get("foto");
  if (!file || typeof file === "string" || file.size === 0) return null;

  if (file.size > 2 * 1024 * 1024) {
    throw new Error("Foto kamar tidak boleh lebih dari 2 MB.");
  }

  const formats = {
    "image/jpeg": { extension: "jpg", signature: (bytes) => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff },
    "image/png": { extension: "png", signature: (bytes) => bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) },
    "image/webp": { extension: "webp", signature: (bytes) => bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP" },
  };
  const format = formats[file.type];
  if (!format) {
    throw new Error("Format foto harus JPG, PNG, atau WEBP.");
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  if (!format.signature(bytes)) {
    throw new Error("Isi file tidak sesuai dengan format gambar yang dipilih.");
  }

  const filename = `${randomUUID()}.${format.extension}`;
  const directory = path.join(process.cwd(), "public", "images", "rooms");
  await mkdir(directory, { recursive: true });
  await writeFile(path.join(directory, filename), bytes, { flag: "wx" });
  return `/images/rooms/${filename}`;
}

function readDate(formData, name) {
  const value = readText(formData, name, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new Error("Format tanggal tidak valid.");
  }
  const [year, month, day] = value.split("-").map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    throw new Error("Tanggal tidak valid.");
  }
  return value;
}

function getNights(checkin, checkout) {
  const nights = getBookingNights(checkin, checkout);
  if (!nights) {
    throw new Error("Tanggal check-out harus setelah tanggal check-in.");
  }
  return nights;
}

function requireDiscountAccess(user, formData) {
  const submittedValue = formData.get("discount_amount");
  if (submittedValue !== null && !can(user.role, "bookings:apply-discount")) {
    forbidden();
  }
  return submittedValue === null ? null : readNonNegativeInteger(formData, "discount_amount");
}

export async function createRoom(formData) {
  const user = await requirePermission("rooms:create");
  const number = readText(formData, "nomor_kamar", 10);
  const roomType = getRoomType(readText(formData, "tipe", 50));
  if (!roomType) throw new Error("Tipe kamar tidak valid.");
  const type = roomType.type;
  const price = readPositiveInteger(formData, "harga");
  const photo = await saveRoomPhoto(formData);
  const status = "tersedia";

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [result] = await connection.execute(
      "INSERT INTO kamar (nomor_kamar, tipe, harga, status, foto) VALUES (?, ?, ?, ?, ?)",
      [number, type, price, status, photo],
    );
    await writeActivity(connection, user, "create", "room", result.insertId, "Kamar baru ditambahkan");
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
  redirect("/kamar?toast=room-created");
}

export async function updateRoom(formData) {
  const user = await requirePermission("rooms:edit");
  const id = readPositiveInteger(formData, "id");
  const number = readText(formData, "nomor_kamar", 10);
  const roomType = getRoomType(readText(formData, "tipe", 50));
  if (!roomType) throw new Error("Tipe kamar tidak valid.");
  const type = roomType.type;
  const price = readPositiveInteger(formData, "harga");
  const status = readText(formData, "status", 20);
  const photo = await saveRoomPhoto(formData);
  if (!["tersedia", "terisi", "maintenance"].includes(status)) {
    throw new Error("Status kamar tidak valid.");
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [rooms] = await connection.execute("SELECT id FROM kamar WHERE id = ? FOR UPDATE", [id]);
    if (!rooms.length) throw new Error("Kamar tidak ditemukan.");
    const [activeBookings] = await connection.execute(
      "SELECT id FROM booking WHERE kamar_id = ? AND status = ? AND checked_in_at IS NOT NULL LIMIT 1 FOR UPDATE",
      [id, "aktif"],
    );
    if (activeBookings.length && status !== "terisi") {
      throw new Error("Kamar memiliki booking aktif dan harus tetap berstatus terisi.");
    }

    await connection.execute(
      "UPDATE kamar SET nomor_kamar = ?, tipe = ?, harga = ?, status = ?, foto = COALESCE(?, foto) WHERE id = ?",
      [number, type, price, status, photo, id],
    );
    await writeActivity(connection, user, "update", "room", id, "Data dan tarif kamar diperbarui");
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
  redirect("/kamar?toast=room-updated");
}

export async function updateRoomStatus(formData) {
  const user = await requirePermission("rooms:update-status");
  const id = readPositiveInteger(formData, "id");
  const status = readText(formData, "status", 20);
  if (!["tersedia", "terisi", "maintenance"].includes(status)) {
    throw new Error("Status kamar tidak valid.");
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [rooms] = await connection.execute("SELECT id FROM kamar WHERE id = ? FOR UPDATE", [id]);
    if (!rooms.length) throw new Error("Kamar tidak ditemukan.");
    const [activeBookings] = await connection.execute(
      "SELECT id FROM booking WHERE kamar_id = ? AND status = ? AND checked_in_at IS NOT NULL LIMIT 1 FOR UPDATE",
      [id, "aktif"],
    );
    if (activeBookings.length && status !== "terisi") {
      throw new Error("Kamar memiliki booking aktif dan harus tetap berstatus terisi.");
    }
    await connection.execute("UPDATE kamar SET status = ? WHERE id = ?", [status, id]);
    await writeActivity(connection, user, "update-status", "room", id, `Status kamar: ${status}`);
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
  redirect("/kamar?toast=room-updated");
}

export async function deleteRoom(formData) {
  const user = await requirePermission("rooms:delete");
  const id = readPositiveInteger(formData, "id");
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [rooms] = await connection.execute("SELECT id FROM kamar WHERE id = ? FOR UPDATE", [id]);
    if (!rooms.length) throw new Error("Kamar tidak ditemukan.");
    const [bookings] = await connection.execute(
      "SELECT id FROM booking WHERE kamar_id = ? LIMIT 1 FOR UPDATE",
      [id],
    );
    if (bookings.length) {
      throw new Error("Kamar yang pernah memiliki booking tidak dapat dihapus.");
    }
    const [result] = await connection.execute("DELETE FROM kamar WHERE id = ?", [id]);
    if (!result.affectedRows) throw new Error("Kamar tidak ditemukan.");
    await writeActivity(connection, user, "delete", "room", id, "Kamar dihapus");
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
  redirect("/kamar?toast=room-deleted");
}

export async function createBooking(previousState, formData) {
  void previousState;
  const user = await requirePermission("bookings:create");
  const discountValue = formData.get("discount_amount");
  if (discountValue !== null && !can(user.role, "bookings:apply-discount")) {
    forbidden();
  }

  let roomId;
  let guestName;
  let phone;
  let checkin;
  let checkout;
  let nights;
  let requestedDiscount;
  try {
    roomId = readPositiveInteger(formData, "kamar_id");
    guestName = readText(formData, "nama_tamu", 100);
    phone = readText(formData, "no_hp", 30);
    checkin = readDate(formData, "tgl_checkin");
    checkout = readDate(formData, "tgl_checkout");
    if (checkin < getHotelDateString()) {
      throw new Error("Tanggal check-in tidak boleh di masa lalu.");
    }
    nights = getNights(checkin, checkout);
    requestedDiscount = discountValue === null ? null : readNonNegativeInteger(formData, "discount_amount");
  } catch (error) {
    if (error instanceof Error) return { error: error.message };
    throw error;
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [rooms] = await connection.execute(
      "SELECT id, nomor_kamar, harga, status FROM kamar WHERE id = ? FOR UPDATE",
      [roomId],
    );
    const room = rooms[0];
    if (!room) {
      throw new BookingActionError("Kamar tidak ditemukan. Silakan pilih kamar lain.");
    }
    const [activeBookings] = await connection.execute(
      "SELECT kamar_id, tgl_checkin, tgl_checkout FROM booking WHERE kamar_id = ? AND status NOT IN (?, ?) AND tgl_checkin < ? AND tgl_checkout > ? FOR UPDATE",
      [roomId, "batal", "selesai", checkout, checkin],
    );
    const unavailableReason = getRoomAvailabilityReason(
      room,
      activeBookings,
      checkin,
      checkout,
      getHotelDateString(),
    );
    if (unavailableReason) {
      const message = unavailableReason === "Sedang perawatan"
        ? `Kamar ${room.nomor_kamar} sedang dalam perawatan dan belum dapat dipesan.`
        : `Kamar ${room.nomor_kamar} sudah terisi pada tanggal tersebut. Silakan pilih kamar atau tanggal lain.`;
      throw new BookingActionError(message);
    }
    const subtotal = room.harga * nights;
    const discount = requestedDiscount || 0;
    if (!Number.isSafeInteger(subtotal) || subtotal > 2147483647 || discount > subtotal) {
      throw new BookingActionError("Diskon tidak boleh melebihi total harga booking.");
    }

    const total = subtotal - discount;
    const paymentStatus = total === 0 ? "lunas" : "belum_bayar";
    const [bookingResult] = await connection.execute(
      "INSERT INTO booking (kamar_id, nama_tamu, no_hp, tgl_checkin, tgl_checkout, total_harga, status_pembayaran, discount_amount, dibuat_oleh) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
      [roomId, guestName, phone, checkin, checkout, total, paymentStatus, discount, user.userId],
    );
    await writeActivity(connection, user, "create", "booking", bookingResult.insertId, "Booking baru dibuat");
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    if (error instanceof BookingActionError) return { error: error.message };
    throw error;
  } finally {
    connection.release();
  }

  redirect("/booking?toast=booking-created");
}

export async function updateBooking(formData) {
  const user = await requirePermission("bookings:edit");
  const id = readPositiveInteger(formData, "id");
  const guestName = readText(formData, "nama_tamu", 100);
  const phone = readText(formData, "no_hp", 30);
  const checkin = readDate(formData, "tgl_checkin");
  const checkout = readDate(formData, "tgl_checkout");
  const nights = getNights(checkin, checkout);
  if (checkin < getHotelDateString()) {
    throw new Error("Tanggal check-in tidak boleh di masa lalu.");
  }
  const requestedDiscount = requireDiscountAccess(user, formData);

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [references] = await connection.execute(
      "SELECT kamar_id FROM booking WHERE id = ?",
      [id],
    );
    if (!references.length) throw new Error("Booking tidak ditemukan.");
    await connection.execute("SELECT id FROM kamar WHERE id = ? FOR UPDATE", [references[0].kamar_id]);
    const [bookings] = await connection.execute(
      "SELECT b.status, b.checked_in_at, b.discount_amount, b.total_harga, b.kamar_id, k.harga, k.status AS room_status, k.nomor_kamar FROM booking b JOIN kamar k ON k.id = b.kamar_id WHERE b.id = ? FOR UPDATE",
      [id],
    );
    const booking = bookings[0];
    if (!booking || booking.status !== "aktif" || booking.checked_in_at) {
      throw new Error("Hanya booking yang belum check-in yang dapat diedit.");
    }

    const [activeBookings] = await connection.execute(
      "SELECT kamar_id, tgl_checkin, tgl_checkout FROM booking WHERE kamar_id = ? AND id <> ? AND status NOT IN (?, ?) AND tgl_checkin < ? AND tgl_checkout > ? FOR UPDATE",
      [booking.kamar_id, id, "batal", "selesai", checkout, checkin],
    );
    const unavailableReason = getRoomAvailabilityReason(
      { id: booking.kamar_id, status: booking.room_status },
      activeBookings,
      checkin,
      checkout,
      getHotelDateString(),
    );
    if (unavailableReason) {
      throw new Error(unavailableReason === "Sedang perawatan"
        ? `Kamar ${booking.nomor_kamar} sedang dalam perawatan.`
        : `Kamar ${booking.nomor_kamar} sudah terisi pada tanggal tersebut.`);
    }

    const subtotal = booking.harga * nights;
    const discount = requestedDiscount === null
      ? Number(booking.discount_amount)
      : requestedDiscount;
    const newTotal = subtotal - discount;
    if (!Number.isSafeInteger(subtotal) || subtotal > 2147483647 || discount > subtotal) {
      throw new Error("Diskon tidak boleh melebihi total harga booking.");
    }
    const paymentSummary = await getBookingPaymentSummary(connection, id, booking.total_harga);
    if (paymentSummary.netPaid > newTotal) {
      throw new Error("Total booking tidak boleh lebih rendah dari pembayaran bersih. Catat refund sebelum mengubah total.");
    }
    const paymentStatus = newTotal === 0 || paymentSummary.netPaid >= newTotal
      ? "lunas"
      : paymentSummary.netPaid > 0
        ? "sebagian"
        : "belum_bayar";

    await connection.execute(
      "UPDATE booking SET nama_tamu = ?, no_hp = ?, tgl_checkin = ?, tgl_checkout = ?, total_harga = ?, status_pembayaran = ?, discount_amount = ? WHERE id = ?",
      [guestName, phone, checkin, checkout, newTotal, paymentStatus, discount, id],
    );
    await writeActivity(connection, user, "update", "booking", id, "Data booking diperbarui");
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
  redirect("/booking?toast=booking-updated");
}

export async function checkInBooking(formData) {
  const user = await requirePermission("bookings:check-in");
  const id = readPositiveInteger(formData, "id");
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [references] = await connection.execute(
      "SELECT kamar_id FROM booking WHERE id = ?",
      [id],
    );
    if (!references.length) throw new Error("Booking tidak ditemukan atau sudah check-in.");
    await connection.execute("SELECT id FROM kamar WHERE id = ? FOR UPDATE", [references[0].kamar_id]);
    const [bookings] = await connection.execute(
      "SELECT id, kamar_id, status, checked_in_at FROM booking WHERE id = ? FOR UPDATE",
      [id],
    );
    const booking = bookings[0];
    if (!booking || booking.status !== "aktif" || booking.checked_in_at) {
      throw new Error("Booking tidak ditemukan atau sudah check-in.");
    }
    await connection.execute(
      "UPDATE booking SET checked_in_at = CURRENT_TIMESTAMP WHERE id = ?",
      [id],
    );
    await connection.execute("UPDATE kamar SET status = ? WHERE id = ?", ["terisi", booking.kamar_id]);
    await writeActivity(connection, user, "check-in", "booking", id, "Tamu check-in");
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
  redirect("/booking?toast=booking-checked-in");
}

async function closeBooking(formData, newStatus) {
  const isCheckout = newStatus === "selesai";
  const user = await requirePermission(isCheckout ? "bookings:check-out" : "bookings:cancel");
  const id = readPositiveInteger(formData, "id");
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [references] = await connection.execute(
      "SELECT kamar_id FROM booking WHERE id = ?",
      [id],
    );
    if (!references.length) throw new Error("Booking tidak ditemukan atau sudah ditutup.");
    await connection.execute("SELECT id FROM kamar WHERE id = ? FOR UPDATE", [references[0].kamar_id]);
    const [bookings] = await connection.execute(
      "SELECT id, kamar_id, status, checked_in_at, total_harga FROM booking WHERE id = ? FOR UPDATE",
      [id],
    );
    const booking = bookings[0];
    if (!booking || booking.status !== "aktif") {
      throw new Error("Booking tidak ditemukan atau sudah ditutup.");
    }
    if (isCheckout && !booking.checked_in_at) {
      throw new Error("Check-in harus diproses sebelum check-out.");
    }
    if (!isCheckout && booking.checked_in_at && !can(user.role, "bookings:cancel-checked-in")) {
      forbidden();
    }
    let checkoutOverrideReason = "";
    if (isCheckout) {
      const paymentSummary = await refreshBookingPaymentStatus(connection, id, booking.total_harga);
      if (paymentSummary.status !== "lunas") {
        checkoutOverrideReason = String(formData.get("override_reason") || "").trim();
        if (!can(user.role, "payments:checkout-override")) forbidden();
        if (!checkoutOverrideReason || checkoutOverrideReason.length > 500) {
          throw new Error("Pembayaran belum lunas. Admin atau Manager harus mengisi alasan override maksimal 500 karakter.");
        }
      }
    }

    await connection.execute("UPDATE booking SET status = ? WHERE id = ?", [newStatus, id]);
    if (booking.checked_in_at) {
      await connection.execute(
        "UPDATE kamar SET status = ? WHERE id = ? AND status = ?",
        ["tersedia", booking.kamar_id, "terisi"],
      );
    }
    await writeActivity(
      connection,
      user,
      isCheckout ? (checkoutOverrideReason ? "check-out-override" : "check-out") : "cancel",
      "booking",
      id,
      isCheckout
        ? (checkoutOverrideReason ? `Check-out dengan override: ${checkoutOverrideReason}` : "Tamu check-out")
        : "Booking dibatalkan",
    );
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
  redirect(isCheckout ? "/booking?toast=booking-finished" : "/booking?toast=booking-cancelled");
}

export async function checkoutBooking(formData) {
  await closeBooking(formData, "selesai");
}

export async function cancelBooking(formData) {
  await closeBooking(formData, "batal");
}

export async function recordPayment(previousState, formData) {
  void previousState;
  const user = await requirePermission("payments:create");
  let bookingId;
  let amount;
  let method;
  let type;
  let reference;
  let notes;
  try {
    bookingId = readPositiveInteger(formData, "booking_id");
    amount = readPositiveInteger(formData, "jumlah");
    method = String(formData.get("metode") || "");
    type = String(formData.get("tipe") || "");
    reference = String(formData.get("referensi") || "").trim();
    notes = String(formData.get("catatan") || "").trim();
    if (!["tunai", "transfer", "qris", "kartu"].includes(method)) {
      throw new PaymentActionError("Metode pembayaran tidak valid.");
    }
    if (!["deposit", "pelunasan", "refund"].includes(type)) {
      throw new PaymentActionError("Tipe transaksi tidak valid.");
    }
    if (amount > 2147483647) {
      throw new PaymentActionError("Jumlah pembayaran melebihi batas yang diizinkan.");
    }
    if (reference.length > 120 || notes.length > 500) {
      throw new PaymentActionError("Referensi maksimal 120 karakter dan catatan maksimal 500 karakter.");
    }
  } catch (error) {
    if (error instanceof PaymentActionError) return { error: error.message };
    if (error instanceof Error) return { error: error.message };
    throw error;
  }
  if (type === "refund" && !can(user.role, "payments:refund")) forbidden();

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [bookings] = await connection.execute(
      "SELECT id, total_harga, status FROM booking WHERE id = ? FOR UPDATE",
      [bookingId],
    );
    const booking = bookings[0];
    if (!booking) throw new PaymentActionError("Booking tidak ditemukan.");
    if (booking.status === "batal" && type !== "refund") {
      throw new PaymentActionError("Booking yang dibatalkan tidak dapat menerima pembayaran baru.");
    }
    const summary = await getBookingPaymentSummary(connection, bookingId, booking.total_harga);
    if (type === "refund" && amount > summary.netPaid) {
      throw new PaymentActionError("Jumlah refund tidak boleh melebihi pembayaran bersih yang telah diterima.");
    }
    if (type !== "refund" && amount > summary.remaining) {
      throw new PaymentActionError("Jumlah pembayaran tidak boleh melebihi sisa tagihan.");
    }
    const [result] = await connection.execute(
      "INSERT INTO pembayaran (booking_id, jumlah, metode, tipe, referensi, catatan, dibuat_oleh) VALUES (?, ?, ?, ?, ?, ?, ?)",
      [bookingId, amount, method, type, reference || null, notes || null, user.userId],
    );
    const updatedSummary = await refreshBookingPaymentStatus(connection, bookingId, booking.total_harga);
    await writeActivity(
      connection,
      user,
      type === "refund" ? "refund" : "payment",
      "payment",
      result.insertId,
      `${type} ${amount} ${method} untuk booking #${bookingId}; status ${updatedSummary.status}`,
    );
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    if (error instanceof PaymentActionError) return { error: error.message };
    throw error;
  } finally {
    connection.release();
  }
  redirect(`/booking/${bookingId}?toast=payment-recorded`);
}

export async function createReview(previousState, formData) {
  void previousState;
  const user = await requirePermission("reviews:create");
  let bookingId;
  let rating;
  let comment;
  try {
    bookingId = readPositiveInteger(formData, "booking_id");
    rating = Number(formData.get("rating"));
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      throw new ReviewActionError("Pilih rating bintang 1 sampai 5.");
    }
    comment = String(formData.get("komentar") || "")
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
      .replace(/<[^>]*>/g, "")
      .trim();
    if (comment.length > 500) {
      throw new ReviewActionError("Komentar maksimal 500 karakter.");
    }
  } catch (error) {
    if (error instanceof ReviewActionError) return { error: error.message };
    if (error instanceof Error) return { error: error.message };
    throw error;
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [bookings] = await connection.execute(
      "SELECT id, kamar_id, nama_tamu, status FROM booking WHERE id = ? FOR UPDATE",
      [bookingId],
    );
    const booking = bookings[0];
    if (!booking || booking.status !== "selesai") {
      throw new ReviewActionError("Review hanya dapat dibuat setelah tamu check-out.");
    }
    const [existingReviews] = await connection.execute(
      "SELECT id FROM review WHERE booking_id = ? LIMIT 1 FOR UPDATE",
      [bookingId],
    );
    if (existingReviews.length) {
      throw new ReviewActionError("Booking ini sudah memiliki review.");
    }
    const [result] = await connection.execute(
      "INSERT INTO review (booking_id, kamar_id, rating, komentar, nama_tamu, dibuat_oleh) VALUES (?, ?, ?, ?, ?, ?)",
      [bookingId, booking.kamar_id, rating, comment || null, booking.nama_tamu, user.userId],
    );
    await writeActivity(connection, user, "create", "review", result.insertId, `Review ${rating} bintang untuk booking #${bookingId}`);
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    if (error instanceof ReviewActionError) return { error: error.message };
    if (error?.code === "ER_DUP_ENTRY") return { error: "Booking ini sudah memiliki review." };
    throw error;
  } finally {
    connection.release();
  }
  redirect(`/booking/${bookingId}?toast=review-created`);
}

export async function setReviewVisibility(formData) {
  const user = await requirePermission("reviews:moderate");
  const id = readPositiveInteger(formData, "id");
  const status = String(formData.get("status") || "");
  if (!["tampil", "disembunyikan"].includes(status)) {
    throw new Error("Status review tidak valid.");
  }
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [reviews] = await connection.execute("SELECT id FROM review WHERE id = ? FOR UPDATE", [id]);
    if (!reviews.length) throw new Error("Review tidak ditemukan.");
    await connection.execute("UPDATE review SET status = ? WHERE id = ?", [status, id]);
    await writeActivity(connection, user, status === "tampil" ? "show" : "hide", "review", id, `Review diubah menjadi ${status}`);
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
  redirect("/review?toast=review-updated");
}

export async function deleteReview(formData) {
  const user = await requirePermission("reviews:delete");
  const id = readPositiveInteger(formData, "id");
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [reviews] = await connection.execute("SELECT id FROM review WHERE id = ? FOR UPDATE", [id]);
    if (!reviews.length) throw new Error("Review tidak ditemukan.");
    await writeActivity(connection, user, "delete", "review", id, "Review dihapus");
    await connection.execute("DELETE FROM review WHERE id = ?", [id]);
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
  redirect("/review?toast=review-deleted");
}

export async function createUser(formData) {
  const actor = await requirePermission("users:create");
  const name = readText(formData, "nama", 100);
  const username = readText(formData, "username", 50);
  const password = String(formData.get("password") || "");
  const role = readText(formData, "role", 20);
  if (password.length < 12 || password.length > 255) {
    throw new Error("Password harus berisi 12–255 karakter.");
  }
  if (!["admin", "manager", "resepsionis"].includes(role)) {
    throw new Error("Role pengguna tidak valid.");
  }

  const passwordHash = await hashPassword(password);
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [result] = await connection.execute(
      "INSERT INTO users (nama, username, password, role, status, is_active) VALUES (?, ?, ?, ?, 'aktif', 1)",
      [name, username, passwordHash, role],
    );
    await writeActivity(connection, actor, "create", "user", result.insertId, `Pengguna dibuat dengan role ${role}`);
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
  redirect("/pengguna?toast=user-created");
}

async function lockUsers(connection) {
  const [users] = await connection.execute(
    "SELECT id, role, status, is_active, session_version FROM users FOR UPDATE",
  );
  return users;
}

function ensureActiveAdminRemains(users, targetId, role, isActive) {
  const target = users.find((user) => Number(user.id) === targetId);
  if (!target) throw new Error("Pengguna tidak ditemukan.");
  const targetIsActiveAdmin = target.role === "admin" && target.status === "aktif" && Boolean(target.is_active);
  const remainsAdmin = role === "admin" && isActive;
  const isRemovingAdmin = targetIsActiveAdmin && !remainsAdmin;
  if (!isRemovingAdmin) return;
  const remainingAdmins = users.filter(
    (user) =>
      Number(user.id) !== targetId &&
      user.role === "admin" &&
      user.status === "aktif" &&
      Boolean(user.is_active),
  );
  if (remainingAdmins.length === 0) {
    throw new Error("Sistem harus selalu memiliki minimal satu admin aktif.");
  }
}

export async function updateUser(formData) {
  const actor = await requirePermission("users:update");
  const id = readPositiveInteger(formData, "id");
  const name = readText(formData, "nama", 100);
  const username = readText(formData, "username", 50);
  const role = readText(formData, "role", 20);
  const activeValue = String(formData.get("is_active") || "");
  if (!["0", "1"].includes(activeValue)) {
    throw new Error("Status pengguna tidak valid.");
  }
  const isActive = activeValue === "1";
  if (!["admin", "manager", "resepsionis"].includes(role)) {
    throw new Error("Role pengguna tidak valid.");
  }
  if (id === actor.userId && (role !== actor.role || !isActive)) {
    throw new Error("Anda tidak dapat menurunkan role atau menonaktifkan akun sendiri.");
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const users = await lockUsers(connection);
    const target = users.find((account) => Number(account.id) === id);
    if (!target) throw new Error("Pengguna tidak ditemukan.");
    if (target.status === "menunggu") {
      throw new Error("Gunakan aksi persetujuan untuk akun yang masih menunggu.");
    }
    ensureActiveAdminRemains(users, id, role, isActive);
    const status = isActive ? "aktif" : "nonaktif";
    const invalidateSessions =
      target.role !== role ||
      target.status !== status ||
      Boolean(target.is_active) !== isActive;
    await connection.execute(
      "UPDATE users SET nama = ?, username = ?, role = ?, status = ?, is_active = ?, session_version = session_version + ? WHERE id = ?",
      [name, username, role, status, isActive ? 1 : 0, invalidateSessions ? 1 : 0, id],
    );
    await writeActivity(
      connection,
      actor,
      target.role !== role ? "change-role" : "update",
      "user",
      id,
      target.role !== role ? `Role diubah menjadi ${role}` : "Profil atau status pengguna diperbarui",
    );
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
  redirect("/pengguna?toast=user-updated");
}

export async function approveUser(formData) {
  const actor = await requirePermission("users:update");
  const id = readPositiveInteger(formData, "id");
  const role = readText(formData, "role", 20);
  if (!["admin", "manager", "resepsionis"].includes(role)) {
    throw new Error("Role pengguna tidak valid.");
  }
  if (id === actor.userId) {
    throw new Error("Akun yang sedang digunakan tidak dapat disetujui sebagai akun baru.");
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const users = await lockUsers(connection);
    const target = users.find((account) => Number(account.id) === id);
    if (!target || target.status !== "menunggu") {
      throw new Error("Pendaftaran tidak lagi menunggu persetujuan.");
    }
    await connection.execute(
      "UPDATE users SET role = ?, status = 'aktif', is_active = 1, session_version = session_version + 1 WHERE id = ?",
      [role, id],
    );
    await writeActivity(connection, actor, "approve", "user", id, `Pendaftaran disetujui dengan role ${role}`);
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
  redirect("/pengguna?filter=menunggu&toast=user-approved");
}

export async function rejectUser(formData) {
  const actor = await requirePermission("users:update");
  const id = readPositiveInteger(formData, "id");
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const users = await lockUsers(connection);
    const target = users.find((account) => Number(account.id) === id);
    if (!target || target.status !== "menunggu") {
      throw new Error("Pendaftaran tidak lagi menunggu persetujuan.");
    }
    await connection.execute(
      "UPDATE users SET status = 'ditolak', is_active = 0, session_version = session_version + 1 WHERE id = ?",
      [id],
    );
    await writeActivity(connection, actor, "reject", "user", id, "Pendaftaran ditolak");
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
  redirect("/pengguna?filter=menunggu&toast=user-rejected");
}

export async function resetUserPassword(formData) {
  const actor = await requirePermission("users:reset-password");
  const id = readPositiveInteger(formData, "id");
  const password = String(formData.get("password") || "");
  if (password.length < 12 || password.length > 255) {
    throw new Error("Password harus berisi 12–255 karakter.");
  }
  const passwordHash = await hashPassword(password);
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [result] = await connection.execute(
      "UPDATE users SET password = ?, session_version = session_version + 1 WHERE id = ?",
      [passwordHash, id],
    );
    if (!result.affectedRows) throw new Error("Pengguna tidak ditemukan.");
    await writeActivity(connection, actor, "reset-password", "user", id, "Password direset oleh admin");
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
  redirect("/pengguna?toast=user-updated");
}

export async function deleteUser(formData) {
  const actor = await requirePermission("users:delete");
  const id = readPositiveInteger(formData, "id");
  if (id === actor.userId) {
    throw new Error("Akun yang sedang digunakan tidak dapat dihapus.");
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const users = await lockUsers(connection);
    const target = users.find((user) => Number(user.id) === id);
    if (!target) throw new Error("Pengguna tidak ditemukan.");
    if (target.role === "admin" && target.status === "aktif" && target.is_active) {
      ensureActiveAdminRemains(users, id, "resepsionis", false);
    }
    const [createdBookings] = await connection.execute(
      "SELECT id FROM booking WHERE dibuat_oleh = ? LIMIT 1 FOR UPDATE",
      [id],
    );
    let hasLedgerReference = createdBookings.length > 0;
    if (!hasLedgerReference) {
      const [payments] = await connection.execute(
        "SELECT id FROM pembayaran WHERE dibuat_oleh = ? LIMIT 1 FOR UPDATE",
        [id],
      );
      hasLedgerReference = payments.length > 0;
    }
    if (!hasLedgerReference) {
      const [reviews] = await connection.execute(
        "SELECT id FROM review WHERE dibuat_oleh = ? LIMIT 1 FOR UPDATE",
        [id],
      );
      hasLedgerReference = reviews.length > 0;
    }
    if (hasLedgerReference) {
      throw new Error("Pengguna yang memiliki catatan booking, pembayaran, atau review tidak dapat dihapus; nonaktifkan akunnya.");
    }
    await writeActivity(connection, actor, "delete", "user", id, "Pengguna dihapus");
    const [result] = await connection.execute("DELETE FROM users WHERE id = ?", [id]);
    if (!result.affectedRows) throw new Error("Pengguna tidak ditemukan.");
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
  redirect("/pengguna?toast=user-deleted");
}
