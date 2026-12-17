"use client";

import Image from "next/image";
import { useEffect, useMemo } from "react";
import { getBookingNights, getRoomAvailabilityReason } from "../lib/booking-availability";
import { getRoomImage, getRoomType } from "../lib/room-types";

const formatCurrency = (amount) => `Rp${Number(amount || 0).toLocaleString("id-ID")}`;

export default function BookingRoomPicker({
  rooms,
  activeBookings,
  checkin,
  checkout,
  today,
  roomId,
  onRoomChange,
  disabled,
}) {
  const datesValid = getBookingNights(checkin, checkout) > 0;
  const availability = useMemo(
    () => rooms.map((room) => ({
      room,
      reason: getRoomAvailabilityReason(room, activeBookings, checkin, checkout, today),
    })),
    [activeBookings, checkin, checkout, rooms, today],
  );
  const availableRoomIds = useMemo(
    () => new Set(
      availability
        .filter(({ reason }) => datesValid && !reason)
        .map(({ room }) => String(room.id)),
    ),
    [availability, datesValid],
  );
  const selectedRoom = rooms.find((room) => String(room.id) === roomId);
  const availableCount = availableRoomIds.size;

  useEffect(() => {
    if (roomId && !availableRoomIds.has(roomId)) onRoomChange("");
  }, [availableRoomIds, onRoomChange, roomId]);

  return (
    <>
      <div className="field full">
        <label htmlFor="kamar_id">Pilih kamar tersedia</label>
        <select
          id="kamar_id"
          name="kamar_id"
          required
          value={roomId}
          onChange={(event) => onRoomChange(event.target.value)}
          disabled={disabled || rooms.length === 0}
        >
          <option value="" disabled>Pilih kamar</option>
          {availability.map(({ room, reason }) => (
            <option
              value={room.id}
              key={room.id}
              disabled={disabled || !datesValid || Boolean(reason)}
            >
              {`${room.nomor_kamar} — ${room.tipe} · ${formatCurrency(room.harga)} / malam${reason ? ` · ${reason}` : ""}`}
            </option>
          ))}
        </select>
        {!rooms.length ? (
          <span className="booking-availability-note">Belum ada kamar yang terdaftar.</span>
        ) : !datesValid ? (
          <span className="booking-availability-note">Pilih tanggal check-in dan check-out yang valid untuk melihat ketersediaan.</span>
        ) : availableCount === 0 ? (
          <span className="booking-availability-note" role="status">Tidak ada kamar yang tersedia pada tanggal tersebut.</span>
        ) : (
          <span className="booking-availability-note" role="status">{availableCount} kamar tersedia pada tanggal tersebut.</span>
        )}
      </div>
      {selectedRoom && (
        <div className="booking-room-preview field full">
          <Image
            src={selectedRoom.foto || getRoomImage(selectedRoom.tipe)}
            alt={getRoomType(selectedRoom.tipe)?.alt || `Kamar ${selectedRoom.nomor_kamar}, tipe ${selectedRoom.tipe}`}
            width={280}
            height={180}
            loading="eager"
            unoptimized
          />
          <div><strong>Kamar {selectedRoom.nomor_kamar} · {selectedRoom.tipe}</strong><span>{formatCurrency(selectedRoom.harga)} per malam</span></div>
        </div>
      )}
    </>
  );
}
