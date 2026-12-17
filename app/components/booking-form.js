"use client";

import { useActionState, useState } from "react";
import { createBooking } from "../actions";
import {
  getBookingNights,
  getHotelDateString,
  getNextDate,
  getRoomAvailabilityReason,
} from "../lib/booking-availability";
import BookingRoomPicker from "./booking-room-picker";

const formatCurrency = (amount) => `Rp${Number(amount || 0).toLocaleString("id-ID")}`;

export default function BookingForm({ rooms, activeBookings, today, canApplyDiscount }) {
  const [state, formAction, isPending] = useActionState(createBooking, {});
  const [checkin, setCheckin] = useState("");
  const [checkout, setCheckout] = useState("");
  const [roomId, setRoomId] = useState("");
  const [discount, setDiscount] = useState(0);
  const effectiveToday = today || getHotelDateString();
  const nights = getBookingNights(checkin, checkout);
  const selectedRoom = rooms.find((room) => String(room.id) === roomId);
  const availabilityReason = selectedRoom
    ? getRoomAvailabilityReason(selectedRoom, activeBookings, checkin, checkout, effectiveToday)
    : null;
  const subtotal = selectedRoom && nights ? Number(selectedRoom.harga) * nights : 0;
  const total = Math.max(0, subtotal - Number(discount || 0));

  function updateCheckin(value) {
    setCheckin(value);
    if (checkout && checkout <= value) setCheckout("");
  }

  return (
    <form action={formAction}>
      <div className="form-grid">
        <BookingRoomPicker
          rooms={rooms}
          activeBookings={activeBookings}
          checkin={checkin}
          checkout={checkout}
          today={effectiveToday}
          roomId={roomId}
          onRoomChange={setRoomId}
          disabled={isPending}
        />
        <div className="field">
          <label htmlFor="nama_tamu">Nama tamu</label>
          <input id="nama_tamu" name="nama_tamu" required maxLength={100} disabled={isPending} />
        </div>
        <div className="field">
          <label htmlFor="no_hp">Nomor HP</label>
          <input id="no_hp" name="no_hp" type="tel" required maxLength={30} disabled={isPending} />
        </div>
        <div className="field">
          <label htmlFor="tgl_checkin">Tanggal check-in</label>
          <input
            id="tgl_checkin"
            name="tgl_checkin"
            type="date"
            min={effectiveToday}
            required
            value={checkin}
            onChange={(event) => updateCheckin(event.target.value)}
            disabled={isPending}
          />
        </div>
        <div className="field">
          <label htmlFor="tgl_checkout">Tanggal check-out</label>
          <input
            id="tgl_checkout"
            name="tgl_checkout"
            type="date"
            min={checkin ? getNextDate(checkin) : effectiveToday}
            required
            value={checkout}
            onChange={(event) => setCheckout(event.target.value)}
            disabled={isPending}
          />
        </div>
        {canApplyDiscount && (
          <div className="field">
            <label htmlFor="discount_amount">Diskon (Rp)</label>
            <input
              id="discount_amount"
              name="discount_amount"
              type="number"
              min="0"
              step="1"
              value={discount}
              onChange={(event) => setDiscount(event.target.value)}
              disabled={isPending}
            />
          </div>
        )}
      </div>
      <p className="booking-total" aria-live="polite">
        {nights && selectedRoom
          ? `${nights} malam × ${formatCurrency(selectedRoom.harga)} = ${formatCurrency(subtotal)}${discount ? ` · Total setelah diskon ${formatCurrency(total)}` : ""}`
          : "Total harga akan dihitung setelah kamar dan tanggal dipilih."}
      </p>
      {state?.error && <p className="booking-error" role="alert">{state.error}</p>}
      <div className="form-actions">
        <button type="submit" disabled={isPending || !selectedRoom || !nights || Boolean(availabilityReason)}>
          {isPending ? "Menyimpan..." : "Buat booking"}
        </button>
      </div>
    </form>
  );
}
